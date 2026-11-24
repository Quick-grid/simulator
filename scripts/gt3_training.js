import { BOT_CONFIGS } from '../src/constants.js';
import { BOT_TICK_HZ } from '../src/ai/gt3Driver.js';
import { PILOT_POLICY_LIMITS, validatePilotPolicy } from '../src/ai/pilotPolicy.js';
import { officialPackCases, runOfflineTrial, seededRandom } from './benchmark_gt3_bots.js';
import { canonicalHash } from './gt3_training_store.js';

export const TRAINING_VERSION = 1;
const MAX_CANDIDATES = 8;
const VALIDATION_SLOTS = 2;
const MAX_EVALUATIONS = 95;
const MAX_VEHICLE_TICKS = 3_800_000;
const CRITERIA = Object.freeze({
  minimumLapGain: 0.001, maximumPairLoss: 0.0075, maximumSpreadIncreaseTicks: 45,
  maximumFinalLapLoss: 0.0025, maximumPackProgressLoss: 0.03, packProgressToleranceMetres: 15,
  maximumAdditionalBlockTicks: 120
});

const sum = values => values.reduce((a, b) => a + b, 0);
const mean = values => sum(values) / values.length;
const averageLoss = (reference, challenger) => mean(reference.map((run, i) =>
  (mean(challenger[i].flyingLapTicks) - mean(run.flyingLapTicks)) / mean(run.flyingLapTicks)));

export function trainingCases() {
  const solo = (tracks, seeds) => tracks.flatMap(([trackId, condition]) => seeds.map(seed => ({
    trackId, condition, seed, count: 1, seconds: 240
  })));
  const contexts = [[16, 'dry'], [8, 'wet']];
  return {
    training: solo(contexts, [101, 127]),
    validation: [...solo(contexts, [211, 227]), { trackId: 21, condition: 'dry', count: 19, seed: 503, seconds: 60 }],
    final: [...solo([...contexts, [4, 'dry']], [307, 331]), ...officialPackCases()]
  };
}

export function trainingPlan({ pilotId, seed, candidates, reference, fingerprint }) {
  if (!BOT_CONFIGS.some(bot => bot.pilotId === pilotId)) {
    throw new Error('Unknown Quick-grid pilot');
  }
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff
    || !Number.isInteger(candidates) || candidates < 1 || candidates > MAX_CANDIDATES) {
    throw new Error('Use a uint32 search seed and 1–8 challengers');
  }
  return { version: TRAINING_VERSION, pilotId, seed, candidates, reference, fingerprint,
    simulation: { ticksPerSecond: BOT_TICK_HZ, laps: 2, difficulty: 'pro' },
    cases: trainingCases(), criteria: CRITERIA, budget: { evaluations: MAX_EVALUATIONS, vehicleTicks: MAX_VEHICLE_TICKS } };
}

function bounded(field, value) {
  const [min, max] = PILOT_POLICY_LIMITS[field];
  return Number(Math.max(min, Math.min(max, value)).toFixed(4));
}

export function challengers(champion, seed, count) {
  const pilotSeed = Number.parseInt(canonicalHash(champion.pilotId).slice(0, 8), 16);
  const random = seededRandom(seed ^ pilotSeed);
  const sign = random() < 0.5 ? -1 : 1;
  const phase = random() * 2 * Math.PI;
  const delta = (0.26 + random() * 0.13) * sign;
  const result = [];
  const known = new Set([canonicalHash(champion)]);
  for (let index = 0; index < count + 8 && result.length < count; index++) {
    const candidate = structuredClone(champion);
    switch (index) {
      case 0:
      case 1:
      case 2:
        candidate.offsets = champion.offsets.map((offset, knot) => bounded('offsetMetres', offset +
          (index === 0 ? delta : index === 1 ? -delta : 0.62 * Math.sin(phase + knot * Math.PI / 4))));
        break;
      case 3:
        candidate.brakePreviewTicks = bounded('brakePreviewTicks',
          champion.brakePreviewTicks + (champion.brakePreviewTicks < 1.5 ? 1.25 : -1.25));
        break;
      case 4:
        candidate.entrySpeedScale = bounded('entrySpeedScale',
          champion.entrySpeedScale + (champion.entrySpeedScale > 0.985 ? -0.012 : 0.009));
        break;
      case 5:
        candidate.exitSpeedScale = bounded('exitSpeedScale',
          champion.exitSpeedScale + (champion.exitSpeedScale > 0.985 ? -0.012 : 0.009));
        break;
      case 6:
        candidate.safetyMarginMetres = bounded('safetyMarginMetres',
          champion.safetyMarginMetres + (champion.safetyMarginMetres < 0.18 ? 0.16 : -0.12));
        break;
      default: {
        const wave = random() * 2 * Math.PI;
        candidate.offsets = champion.offsets.map((offset, knot) => bounded('offsetMetres',
          offset + 0.42 * Math.cos(wave + knot * Math.PI / 4)));
      }
    }
    const id = canonicalHash(validatePilotPolicy(candidate, champion.pilotId));
    if (!known.has(id)) {
      known.add(id);
      result.push({ id, policy: candidate });
    }
  }
  if (result.length !== count) throw new Error('Unable to produce enough distinct challengers within budget');
  return result;
}

export function measureTrial(scenario, pilotId, policy) {
  const rosterSlot = BOT_CONFIGS.findIndex(bot => bot.pilotId === pilotId);
  if (rosterSlot < 0) throw new Error('Unknown Quick-grid pilot');
  const slot = rosterSlot % scenario.count;
  const result = runOfflineTrial(scenario, pilotId, policy, slot);
  const car = result.bots[slot];
  return {
    scenario, slot, ticks: result.ticks, simulationHash: result.simulationHash, finish: car.finish,
    lapTicks: car.lapTicks, flyingLapTicks: car.lapTicks.slice(1), sectorTicks: car.sectorTicks.slice(1),
    progressMetres: car.raceMetres, drivenMetres: car.metresDriven,
    medianPackProgressMetres: result.medianRaceDistanceMetres, minPackProgressMetres: result.minRaceDistanceMetres,
    blockedTicks: car.blockedTicks, longestBlockTicks: car.longestBlockTicks,
    longestPackBlockTicks: Math.max(...result.bots.map(bot => bot.longestBlockTicks)),
    stoppedTicks: car.stoppedTicks, passes: car.completed, aborted: car.aborted,
    offTicks: result.offTicks, contacts: result.contacts, overlapTicks: result.contactTicks,
    maxClosingMps: result.maxClosingMps, maxPenetrationMetres: result.maxPenetrationMetres,
    dnf: scenario.count === 1 ? !car.finish : null,
    unfinished: result.bots.filter(bot => !bot.finish).length
  };
}

function safetyFailures(runs) {
  return runs.flatMap((run, index) => run.offTicks || run.contacts || run.overlapTicks
    ? [{ index, offTicks: run.offTicks, contacts: run.contacts, overlapTicks: run.overlapTicks }] : []);
}

export function compareSolo(reference, challenger, minimumGain) {
  if (!reference.length || reference.length !== challenger.length
    || reference.some((run, i) => canonicalHash(run.scenario) !== canonicalHash(challenger[i].scenario)
      || run.scenario.count !== 1)) throw new Error('Solo results require the same paired scenarios');
  const unsafe = safetyFailures(challenger);
  if (unsafe.length) return { passed: false, reason: 'safety', unsafe, gain: null };
  if (safetyFailures(reference).length) return { passed: false, reason: 'reference-safety', gain: null };
  if ([...reference, ...challenger].some(run => run.dnf || !run.flyingLapTicks.length)) {
    return { passed: false, reason: 'incomplete-lap', gain: null };
  }
  const gain = -averageLoss(reference, challenger);
  const losses = reference.map((run, index) =>
    (mean(challenger[index].flyingLapTicks) - mean(run.flyingLapTicks)) / mean(run.flyingLapTicks));
  const contexts = new Map();
  reference.forEach(({ scenario: { trackId, condition } }, index) => {
    const key = `${trackId}/${condition}`;
    const indices = contexts.get(key) ?? [];
    indices.push(index);
    contexts.set(key, indices);
  });
  const spread = (runs, indices) => {
    const lapTimes = indices.flatMap(index => runs[index].flyingLapTicks);
    return Math.max(...lapTimes) - Math.min(...lapTimes);
  };
  const maxSpreadIncrease = Math.max(...[...contexts.values()].map(indices =>
    spread(challenger, indices) - spread(reference, indices)));
  const worstLoss = Math.max(...losses);
  const reason = worstLoss > CRITERIA.maximumPairLoss ? 'paired-regression'
    : maxSpreadIncrease > CRITERIA.maximumSpreadIncreaseTicks ? 'consistency'
    : gain < minimumGain ? 'insufficient-gain' : null;
  return { passed: reason === null, reason, gain, worstLoss, maxSpreadIncrease };
}

export function comparePack(reference, challenger) {
  if (!reference.length || reference.length !== challenger.length
    || reference.some((run, i) => canonicalHash(run.scenario) !== canonicalHash(challenger[i].scenario)
      || run.scenario.count < 2)) throw new Error('Pack results require the same paired scenarios');
  const unsafe = safetyFailures(challenger);
  if (unsafe.length) return { passed: false, reason: 'safety', unsafe };
  if (safetyFailures(reference).length) return { passed: false, reason: 'reference-safety' };
  const regressions = reference.flatMap((run, index) => {
    const candidate = challenger[index];
    const reducedProgress = ['progressMetres', 'minPackProgressMetres', 'medianPackProgressMetres'].some(field =>
      run[field] - candidate[field] > Math.max(CRITERIA.packProgressToleranceMetres, run[field] * CRITERIA.maximumPackProgressLoss));
    const blocking = ['longestBlockTicks', 'longestPackBlockTicks'].some(field =>
      candidate[field] - run[field] > CRITERIA.maximumAdditionalBlockTicks);
    const completion = Boolean(run.finish && !candidate.finish) || candidate.unfinished > run.unfinished;
    return reducedProgress || blocking || completion ? [{ index, reducedProgress, blocking, completion }] : [];
  });
  return { passed: !regressions.length, reason: regressions.length ? 'pack-regression' : null, regressions };
}

export function executeExperiment(plan, environment, champion, simulate = measureTrial) {
  const { pilotId, cases } = plan;
  if (canonicalHash(plan) !== canonicalHash(trainingPlan(plan))
    || environment.fingerprint !== plan.fingerprint || champion.sha256 !== plan.reference
    || champion.data.fingerprint !== plan.fingerprint) throw new Error('Incompatible training plan or reference');
  const baseline = validatePilotPolicy(champion.data.policy, pilotId);
  const used = { evaluations: 0, vehicleTicks: 0 };
  const evaluate = (scenarios, policy) => scenarios.map(scenario => {
    if (used.evaluations >= MAX_EVALUATIONS
      || used.vehicleTicks + scenario.count * scenario.seconds * BOT_TICK_HZ > MAX_VEHICLE_TICKS) {
      throw new Error('Offline resource budget exceeded');
    }
    const result = simulate(scenario, pilotId, policy);
    used.evaluations++;
    used.vehicleTicks += result.ticks * scenario.count;
    return result;
  });
  const trainReference = evaluate(cases.training, baseline);
  const candidates = challengers(baseline, plan.seed, plan.candidates).map(candidate => {
    const runs = evaluate(cases.training, candidate.policy);
    return { ...candidate, runs, comparison: compareSolo(trainReference, runs, CRITERIA.minimumLapGain) };
  });
  const eligible = candidates.filter(candidate => candidate.comparison.gain !== null)
    .sort((a, b) => b.comparison.gain - a.comparison.gain || (a.id < b.id ? -1 : 1)).slice(0, VALIDATION_SLOTS);
  const solo = runs => runs.filter(run => run.scenario.count === 1);
  const pack = runs => runs.filter(run => run.scenario.count > 1);
  const validationReference = evaluate(cases.validation, baseline);
  const validated = eligible.map(({ id, policy, comparison: trainingComparison }) => {
    const runs = evaluate(cases.validation, policy);
    return { id, policy, runs, trainingPassed: trainingComparison.passed,
      comparison: compareSolo(solo(validationReference), solo(runs), CRITERIA.minimumLapGain),
      packComparison: comparePack(pack(validationReference), pack(runs)) };
  });
  const winner = validated.filter(candidate => candidate.trainingPassed && candidate.comparison.passed && candidate.packComparison.passed)
    .sort((a, b) => b.comparison.gain - a.comparison.gain || (a.id < b.id ? -1 : 1))[0];
  // Fix a single winner before any holdout result exists. A failure only vetoes promotion.
  const selected = winner ? { id: winner.id, policy: winner.policy } : null;
  const finalReference = evaluate(cases.final, baseline);
  const finalRuns = selected ? evaluate(cases.final, selected.policy) : [];
  const soloComparison = selected ? compareSolo(solo(finalReference), solo(finalRuns), -CRITERIA.maximumFinalLapLoss) : null;
  const packComparison = selected ? comparePack(pack(finalReference), pack(finalRuns)) : null;
  return {
    kind: 'gt3-offline-experiment', id: canonicalHash(plan), plan, environment, used,
    reference: { revision: champion.data.revision, policy: baseline },
    training: { reference: trainReference, candidates },
    validation: { reference: validationReference, candidates: validated, selected },
    final: { reference: finalReference, runs: finalRuns, policyHash: selected?.id ?? null,
      soloComparison, packComparison, passed: Boolean(soloComparison?.passed && packComparison?.passed) }
  };
}

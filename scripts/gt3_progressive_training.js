import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { BOT_CONFIGS } from '../src/constants.js';
import { BOT_TICK_HZ } from '../src/ai/gt3Driver.js';
import { validatePilotPolicy } from '../src/ai/pilotPolicy.js';
import { challengers, comparePack, compareSolo, trainingCases } from './gt3_training.js';
import { canonicalHash, trainingEnvironment } from './gt3_training_store.js';
import { AdaptiveGt3Search } from './gt3_adaptive_search.js';
import { measureProgressiveTrial, pairedMetrics, policyChanges } from './gt3_progressive_trials.js';

const VERSION = 2;
const REQUIRED_GAIN = 0.001;
const MAX_FINAL_LOSS = 0.0025;
const FINALISTS = 3;
export const PROGRESSIVE_BUDGET = Object.freeze({
  candidates: 16, evaluations: 250, vehicleTicks: 7_000_000, screenSeconds: 35,
  wallSeconds: 420, memoryMiB: 256, recordKiB: 3072
});
const bounds = {
  candidates: [1, 24], evaluations: [1, 350], vehicleTicks: [1, 10_000_000], screenSeconds: [20, 45],
  wallSeconds: [1, 900], memoryMiB: [32, 512], recordKiB: [64, 4000]
};

export async function progressiveEnvironment() {
  const physical = await trainingEnvironment();
  const sources = Object.fromEntries(await Promise.all([
    'gt3_adaptive_search.js', 'gt3_progressive_trials.js', 'gt3_progressive_training.js', 'train_gt3_adaptive.js'
  ].map(async file => {
    const bytes = await readFile(new URL(file, import.meta.url));
    return [file, createHash('sha256').update(bytes).digest('hex')];
  })));
  const protocol = { version: VERSION, physical: physical.fingerprint, sources };
  return { ...physical, protocol, protocolFingerprint: canonicalHash(protocol) };
}

export function progressiveCases(screenSeconds) {
  const base = trainingCases();
  const screen = base.training.filter(run => run.seed === 101).map(run => ({ ...run, seconds: screenSeconds }));
  const trainingPack = [
    { trackId: 21, condition: 'dry', count: 19, seed: 101, seconds: 60 },
    { trackId: 16, condition: 'dry', count: 10, seed: 127, seconds: 60 }
  ];
  return {
    screen, trainingSolo: base.training, trainingPack, validation: base.validation,
    final: [...base.final, { trackId: 14, condition: 'dry', count: 1, seed: 401, seconds: 240 },
      { trackId: 4, condition: 'wet', count: 1, seed: 419, seconds: 240 }]
  };
}

export function assertIndependentCases(cases) {
  const groups = [[...cases.screen, ...cases.trainingSolo, ...cases.trainingPack], cases.validation, cases.final];
  const seen = new Set();
  for (const group of groups) {
    const seeds = new Set(group.map(run => run.seed));
    if ([...seeds].some(seed => seen.has(seed))) throw new Error('Seed leaked across experiment partitions');
    for (const seed of seeds) seen.add(seed);
  }
}

export function progressivePlan({ pilotId, seed, strategy, reference, fingerprint, protocolFingerprint, budget = {} }) {
  if (!BOT_CONFIGS.some(bot => bot.pilotId === pilotId) || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new Error('Use a known pilot and a uint32 seed');
  }
  if (!['adaptive', 'structured'].includes(strategy)) throw new Error('Unknown GT3 search strategy');
  if (Object.keys(budget).some(key => !Object.hasOwn(bounds, key))) throw new Error('Unknown budget field');
  const limits = { ...PROGRESSIVE_BUDGET, ...budget };
  for (const [key, [min, max]] of Object.entries(bounds)) {
    if (!Number.isInteger(limits[key]) || limits[key] < min || limits[key] > max) throw new Error(`Invalid ${key} budget`);
  }
  if (strategy === 'structured' && limits.candidates > 8) throw new Error('Structured comparison is limited to the original eight candidates');
  const cases = progressiveCases(limits.screenSeconds);
  assertIndependentCases(cases);
  return { version: VERSION, pilotId, seed, strategy, reference, fingerprint, protocolFingerprint, budget: limits, cases,
    simulation: { ticksPerSecond: BOT_TICK_HZ, laps: 2, difficulty: 'pro' },
    criteria: { promotionGain: REQUIRED_GAIN, screenSoloLoss: MAX_FINAL_LOSS, finalSoloLoss: MAX_FINAL_LOSS, validationSlots: FINALISTS } };
}

const packRuns = runs => runs.filter(run => run.scenario.count > 1);
const soloRuns = runs => runs.filter(run => run.scenario.count === 1);
const rankCandidates = (a, b) => b.soloComparison.gain - a.soloComparison.gain || (a.id < b.id ? -1 : 1);

function safetyGate(runs) {
  const failures = runs.flatMap((run, index) => run.invalid || run.offTicks || run.contacts || run.overlapTicks
    ? [{ index, invalid: run.invalid ?? null, offTicks: run.offTicks ?? null, contacts: run.contacts ?? null,
      overlapTicks: run.overlapTicks ?? null }] : []);
  return { passed: !failures.length, reason: failures.length ? 'safety' : null, failures };
}

function comparePhase(reference, runs, comparator) {
  const safe = safetyGate(runs);
  if (!safe.passed) return { passed: false, reason: 'safety', gain: null, failures: safe.failures };
  const referenceSafety = safetyGate(reference);
  if (!referenceSafety.passed) return { passed: false, reason: 'reference-safety', gain: null, failures: referenceSafety.failures };
  return comparator(reference, runs);
}

export function executeProgressive(plan, environment, champion, simulate = measureProgressiveTrial) {
  const { budget, cases, pilotId } = plan;
  if (canonicalHash(plan) !== canonicalHash(progressivePlan(plan))
    || environment.fingerprint !== plan.fingerprint || environment.protocolFingerprint !== plan.protocolFingerprint
    || champion.sha256 !== plan.reference || champion.data.fingerprint !== plan.fingerprint) {
    throw new Error('Incompatible progressive plan or champion');
  }
  const base = validatePilotPolicy(champion.data.policy, pilotId);
  const used = { evaluations: 0, vehicleTicks: 0, byStage: {} };
  const start = process.hrtime.bigint();
  function checkResources() {
    if (Number(process.hrtime.bigint() - start) / 1e9 > budget.wallSeconds) throw new Error('Wall-time budget exceeded');
    if (process.memoryUsage().heapUsed > budget.memoryMiB * 1024 ** 2) throw new Error('Heap budget exceeded');
  }
  const evaluate = (stage, scenarios, policy) => scenarios.map(scenario => {
    checkResources();
    if (used.evaluations >= budget.evaluations
      || used.vehicleTicks + scenario.seconds * scenario.count * BOT_TICK_HZ > budget.vehicleTicks) {
      throw new Error('Physical evaluation budget exceeded');
    }
    const result = simulate(scenario, pilotId, policy);
    used.evaluations++;
    used.vehicleTicks += result.ticks * scenario.count;
    used.byStage[stage] = (used.byStage[stage] ?? 0) + 1;
    checkResources();
    return result;
  });
  const reference = (stage, scenarios) => {
    const results = evaluate(stage, scenarios, base);
    if (!safetyGate(results).passed || results.some(run => run.dnf === true && stage !== 'B')) {
      throw new Error(`Champion is unsafe or incomplete at stage ${stage}`);
    }
    return results;
  };

  const screening = reference('B', cases.screen);
  const solo = reference('C', cases.trainingSolo);
  const packs = reference('D', cases.trainingPack);
  const adaptive = plan.strategy === 'adaptive' ? new AdaptiveGt3Search(base, plan.seed) : null;
  const structured = adaptive ? null : challengers(base, plan.seed, budget.candidates);
  const candidates = [];
  for (let index = 0; index < budget.candidates; index++) {
    const proposal = adaptive ? adaptive.propose() : structured[index];
    if (!proposal) break;
    const candidate = { ...proposal, number: index + 1, changes: policyChanges(base, proposal.policy), stages: {},
      soloComparison: null, trainingPassed: false, elimination: null };
    const runStage = (name, scenarios, baseline, compare) => {
      const runs = evaluate(name, scenarios, candidate.policy);
      const gate = comparePhase(baseline, runs, compare);
      candidate.stages[name] = { runs, gate, paired: pairedMetrics(baseline, runs) };
      if (!gate.passed) candidate.elimination = name;
      return gate.passed;
    };
    try {
      validatePilotPolicy(candidate.policy, pilotId);
      candidate.stages.A = { passed: true };
    } catch (error) {
      candidate.stages.A = { passed: false, reason: error.message };
      candidate.elimination = 'A';
    }
    if (!candidate.elimination && runStage('B', cases.screen, screening, (_, runs) => safetyGate(runs))
      && runStage('C', cases.trainingSolo, solo, (old, runs) => compareSolo(old, runs, -MAX_FINAL_LOSS))) {
      candidate.soloComparison = compareSolo(solo, candidate.stages.C.runs, REQUIRED_GAIN);
      runStage('D', cases.trainingPack, packs, comparePack);
      candidate.trainingPassed = !candidate.elimination && candidate.soloComparison.passed;
    }
    if (adaptive) candidate.feedback = adaptive.observe(candidate, candidate.soloComparison?.gain ?? null, !candidate.elimination);
    candidates.push(candidate);
  }
  const shortlisted = candidates.filter(row => !row.elimination).sort(rankCandidates).slice(0, FINALISTS);
  const validationReference = shortlisted.length ? reference('E', cases.validation) : [];
  const validated = shortlisted.map(candidate => {
    const runs = evaluate('E', cases.validation, candidate.policy);
    const comparison = comparePhase(soloRuns(validationReference), soloRuns(runs), (old, trial) => compareSolo(old, trial, REQUIRED_GAIN));
    const packComparison = comparePhase(packRuns(validationReference), packRuns(runs), comparePack);
    return { id: candidate.id, policy: candidate.policy, trainingPassed: candidate.trainingPassed,
      comparison, packComparison, runs, paired: pairedMetrics(validationReference, runs) };
  });
  const winner = validated.filter(row => row.trainingPassed && row.comparison.passed && row.packComparison.passed)
    .sort((a, b) => b.comparison.gain - a.comparison.gain || (a.id < b.id ? -1 : 1))[0];
  const selected = winner ? { id: winner.id, policy: winner.policy } : null;
  // Selection is fixed before any final seed is run, including for the reference.
  const finalReference = selected ? evaluate('F', cases.final, base) : [];
  const finalRuns = selected ? evaluate('F', cases.final, selected.policy) : [];
  const soloComparison = selected ? comparePhase(soloRuns(finalReference), soloRuns(finalRuns),
    (old, trial) => compareSolo(old, trial, -MAX_FINAL_LOSS)) : null;
  const packComparison = selected ? comparePhase(packRuns(finalReference), packRuns(finalRuns), comparePack) : null;
  const data = {
    kind: 'gt3-offline-experiment', id: canonicalHash(plan), plan, environment, used,
    reference: { revision: champion.data.revision, policy: base },
    training: { screening, solo, packs, candidates, restarts: adaptive?.restarts ?? 0 },
    validation: { reference: validationReference, candidates: validated, selected },
    final: { reference: finalReference, runs: finalRuns, policyHash: selected?.id ?? null, soloComparison, packComparison,
      paired: selected ? pairedMetrics(finalReference, finalRuns) : [], passed: Boolean(soloComparison?.passed && packComparison?.passed) }
  };
  if (Buffer.byteLength(JSON.stringify(data)) > budget.recordKiB * 1024) throw new Error('Evidence size budget exceeded');
  return data;
}

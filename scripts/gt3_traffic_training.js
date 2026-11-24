import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { BOT_CONFIGS } from '../src/constants.js';
import { BOT_TICK_HZ } from '../src/ai/gt3Driver.js';
import { AdaptiveGt3Search } from './gt3_adaptive_search.js';
import { comparePack, compareSolo } from './gt3_training.js';
import { canonicalHash } from './gt3_training_store.js';
import { progressiveCases, progressiveEnvironment } from './gt3_progressive_training.js';
import { measureProgressiveTrial, policyChanges } from './gt3_progressive_trials.js';
import { matchesScope, normalizeScope, policyForScenario, scopedPolicy } from './gt3_policy_scope.js';
import { SafetyGt3Search } from './gt3_safety_search.js';
import { trafficCases, runTrafficFixture } from './gt3_traffic_fixtures.js';

const VERSION = 3;
const GAIN = 0.001;
const MAX_MEAN_LOSS = 0.0025;
const MAX_FIXTURE_DEADLOCK_TICKS = 180;
const VALIDATION_SLOTS = 3;
const solo = runs => runs.filter(run => run.scenario.count === 1);
const packs = runs => runs.filter(run => run.scenario.count > 1);

export async function trafficEnvironment() {
  const physical = await progressiveEnvironment();
  const files = ['gt3_traffic_training.js', 'gt3_safety_search.js', 'gt3_policy_scope.js', 'gt3_traffic_fixtures.js', 'train_gt3_traffic.js'];
  const source = Object.fromEntries(await Promise.all(files.map(async file => {
    const bytes = await readFile(new URL(file, import.meta.url));
    return [file, createHash('sha256').update(bytes).digest('hex')];
  })));
  const protocol = { version: VERSION, physical: physical.fingerprint, previous: physical.protocolFingerprint, source };
  return { ...physical, trafficProtocol: protocol, trafficFingerprint: canonicalHash(protocol) };
}

export function assertTrafficPartitions(cases) {
  const partitions = [[...cases.screen, ...cases.trainingFixtures, ...cases.trainingSolo, ...cases.trainingPack],
    [...cases.validationFixtures, ...cases.validation], cases.final];
  const seen = new Set();
  for (const partition of partitions) {
    const seeds = new Set(partition.map(scenario => scenario.seed));
    if ([...seeds].some(seed => seen.has(seed))) throw new Error('Seed leaked across training partitions');
    for (const seed of seeds) seen.add(seed);
  }
}

export function trafficPlan({ pilotId, seed, strategy, reference, fingerprint, trafficFingerprint, scope = 'general', candidates = 12 }) {
  if (!BOT_CONFIGS.some(bot => bot.pilotId === pilotId) || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff
    || !Number.isInteger(candidates) || candidates < 1 || candidates > 18
    || !['adaptive-2.1', 'safety'].includes(strategy)) throw new Error('Invalid pilot, strategy, seed or proposal count');
  const context = normalizeScope(scope);
  const cases = {
    ...progressiveCases(35), trainingFixtures: trafficCases('training'), validationFixtures: trafficCases('validation')
  };
  if (context.kind !== 'general') {
    const { trackId, condition } = context;
    if (!(trackId === 16 && condition === 'dry') && !(trackId === 8 && condition === 'wet')) {
      throw new Error('Current train/validation/holdout coverage supports Monza dry and Monaco wet');
    }
    if (!cases.trainingPack.some(scenario => matchesScope(context, scenario))) {
      cases.trainingPack.push({ trackId, condition, count: 19, seed: 101, seconds: 60 });
    }
    cases.validation.push({ trackId, condition, count: trackId === 16 ? 10 : 19, seed: 503, seconds: 60 });
    for (const key of Object.keys(cases)) cases[key] = cases[key].filter(scenario => matchesScope(context, scenario));
  }
  assertTrafficPartitions(cases);
  return { version: VERSION, pilotId, seed, strategy, reference, fingerprint, trafficFingerprint, scope: context, candidates, cases,
    budget: { evaluations: 410, vehicleTicks: 7_000_000, wallSeconds: 480, heapMiB: 256, recordBytes: 3_500_000 },
    criteria: { gain: GAIN, maxMeanLoss: MAX_MEAN_LOSS, fixtureDeadlockTicks: MAX_FIXTURE_DEADLOCK_TICKS,
      lateSectorLoss: 0.01, lateSectorFloorTicks: 12 } };
}

export function trialCache(fingerprint, trafficFingerprint, simulate) {
  const cache = new Map();
  return (partition, scenario, envelope) => {
    const policy = policyForScenario(envelope, { pilotId: envelope.pilotId, fingerprint, scope: envelope.scope, scenario });
    const key = canonicalHash({ partition, fingerprint, trafficFingerprint, scenario, policy: envelope.id });
    if (cache.has(key)) return { run: cache.get(key), reused: true };
    const run = simulate(scenario, envelope.pilotId, policy);
    if (canonicalHash(run.scenario) !== canonicalHash(scenario)) throw new Error('Measurement scenario does not match its request');
    cache.set(key, run);
    return { run, reused: false };
  };
}

function inspectSafety(runs) {
  const unsafe = runs.flatMap((run, index) => {
    const counters = [run.offTicks, run.contacts, run.overlapTicks, run.logicalDeadlockTicks ?? 0];
    const invalid = run.invalid ?? (counters.every(value => Number.isSafeInteger(value) && value >= 0) ? null : 'Invalid safety counters');
    return invalid || run.offTicks || run.contacts || run.overlapTicks || run.logicalDeadlockTicks >= MAX_FIXTURE_DEADLOCK_TICKS
      ? [{ index, scenario: run.scenario, contacts: run.contacts ?? null, overlaps: run.overlapTicks ?? null,
        offTicks: run.offTicks ?? null, invalid, logicalDeadlockTicks: run.logicalDeadlockTicks ?? null }] : [];
  });
  return { passed: !unsafe.length, reason: unsafe.length ? 'safety' : null, unsafe };
}

export function compareTrafficSolo(reference, runs, minimumGain) {
  const safety = inspectSafety(runs);
  if (!safety.passed) return { ...safety, gain: null };
  if (!inspectSafety(reference).passed) return { passed: false, gain: null, reason: 'reference-safety' };
  const comparison = compareSolo(reference, runs, minimumGain);
  if (comparison.gain === null) return comparison;
  if (runs.some((run, i) => run.flyingSectors.length === 0 || run.flyingSectors.length !== reference[i].flyingSectors.length
    || run.flyingSectors.some((sector, index) => sector.checkpoint !== reference[i].flyingSectors[index].checkpoint
      || sector.lap !== reference[i].flyingSectors[index].lap || !Number.isSafeInteger(sector.ticks) || sector.ticks <= 0))) {
    return { ...comparison, passed: false, reason: 'sector-coverage' };
  }
  const late = run => run.flyingSectors.slice(Math.floor(run.flyingSectors.length / 2)).reduce((sum, row) => sum + row.ticks, 0);
  const subsequent = runs.map((run, i) => ({ baseline: late(reference[i]), trial: late(run) }));
  const regressions = subsequent.flatMap(({ baseline, trial }, index) =>
    trial - baseline > Math.max(12, baseline * 0.01) ? [{ index, deltaTicks: trial - baseline }] : []);
  return regressions.length && comparison.passed
    ? { ...comparison, passed: false, reason: 'late-sectors', regressions } : { ...comparison, regressions };
}

export function compareTrafficPack(reference, runs) {
  const safety = inspectSafety(runs);
  if (!safety.passed) return safety;
  if (!inspectSafety(reference).passed) return { passed: false, reason: 'reference-safety' };
  return comparePack(reference, runs);
}

export function trafficGain(reference, runs) {
  if (!runs.length || reference.length !== runs.length || runs.some(run => run.invalid)) return null;
  return runs.reduce((sum, run, i) => {
    const prior = reference[i];
    const delta = field => (run[field] - prior[field]) / Math.max(1, prior[field]);
    const blocking = (run.longestPackBlockTicks - prior.longestPackBlockTicks) / Math.max(1, run.ticks);
    return sum + 0.6 * delta('progressMetres') + 0.25 * delta('minPackProgressMetres')
      + 0.15 * delta('medianPackProgressMetres') - 0.05 * blocking;
  }, 0) / runs.length;
}

const mean = (a, b) => a === null || b === null ? null : (a + b) / 2;
const metricSort = (a, b) => b.score - a.score || (a.id < b.id ? -1 : 1);
const realTrial = (scenario, pilot, policy) => scenario.fixture
  ? runTrafficFixture(scenario, pilot, policy) : measureProgressiveTrial(scenario, pilot, policy);

export function executeTrafficTraining(plan, environment, champion, simulate = realTrial) {
  const { cases, budget, pilotId, fingerprint, scope } = plan;
  if (canonicalHash(trafficPlan(plan)) !== canonicalHash(plan) || environment.fingerprint !== fingerprint
    || environment.trafficFingerprint !== plan.trafficFingerprint || champion.sha256 !== plan.reference
    || champion.data.fingerprint !== fingerprint) throw new Error('Incompatible traffic training plan or champion');
  const baseline = scopedPolicy(scope, fingerprint, pilotId, champion.data.policy);
  const withSafety = plan.strategy === 'safety';
  const search = withSafety ? new SafetyGt3Search(baseline.policy, plan.seed) : new AdaptiveGt3Search(baseline.policy, plan.seed);
  const used = { evaluations: 0, vehicleTicks: 0, reused: 0, byStage: {} };
  const start = process.hrtime.bigint();
  const lookup = trialCache(fingerprint, plan.trafficFingerprint, simulate);
  function resources() {
    if (Number(process.hrtime.bigint() - start) / 1e9 > budget.wallSeconds
      || process.memoryUsage().heapUsed > budget.heapMiB * 1024 ** 2) throw new Error('Training runtime budget exceeded');
  }
  const evaluate = (stage, scenarios, policy, stopOnUnsafe = false) => {
    const partition = ['E', 'EV'].includes(stage) ? 'validation' : stage === 'F' ? 'final' : 'training';
    const runs = [];
    for (const scenario of scenarios) {
      resources();
      if (used.evaluations >= budget.evaluations
        || used.vehicleTicks + scenario.count * scenario.seconds * BOT_TICK_HZ > budget.vehicleTicks) {
        throw new Error('Training evaluation budget exceeded');
      }
      const { run, reused } = lookup(partition, scenario, policy);
      if (!Number.isInteger(run.ticks) || run.ticks < 1 || run.ticks > scenario.seconds * BOT_TICK_HZ) {
        throw new Error('Measurement tick count is outside its simulation window');
      }
      runs.push(run);
      if (reused) used.reused++;
      else {
        used.evaluations++;
        used.vehicleTicks += run.ticks * scenario.count;
        used.byStage[stage] = (used.byStage[stage] ?? 0) + 1;
      }
      resources();
      if (stopOnUnsafe && !inspectSafety([run]).passed) break;
    }
    return runs;
  };
  const reference = (stage, scenarios, allowIncomplete = false) => {
    const runs = evaluate(stage, scenarios, baseline);
    if (!inspectSafety(runs).passed || (!allowIncomplete && runs.some(run => run.dnf === true))) {
      throw new Error(`Archived champion failed stage ${stage}`);
    }
    return runs;
  };
  const screen = reference('B', cases.screen, true);
  const fixtureReference = reference('T', cases.trainingFixtures);
  const soloReference = reference('C', cases.trainingSolo);
  const packReference = reference('D', cases.trainingPack);
  const candidates = [];
  for (let i = 0; i < plan.candidates; i++) {
    const proposal = search.propose();
    if (!proposal) break;
    const envelope = scopedPolicy(scope, fingerprint, pilotId, proposal.policy);
    if (canonicalHash(proposal.policy) !== proposal.id) throw new Error('Proposal identity mismatch');
    const stages = {};
    const row = { ...proposal, envelopeId: envelope.id, changes: policyChanges(baseline.policy, proposal.policy), stages,
      eliminated: null, trainingPassed: false, soloGain: null, trafficGain: null, score: null };
    function runStage(name, scenarios, compare, early = false) {
      const runs = evaluate(name, scenarios, envelope, early);
      const safety = inspectSafety(runs);
      const gate = safety.passed ? compare(runs) : safety;
      stages[name] = { runs, gate };
      if (!gate.passed) row.eliminated = name;
      return gate.passed;
    }
    if (runStage('B', cases.screen, inspectSafety, true)
      && runStage('T', cases.trainingFixtures, runs => compareTrafficPack(fixtureReference, runs), true)) {
      const fullSoloPassed = runStage('C', cases.trainingSolo, runs => compareTrafficSolo(soloReference, runs, -MAX_MEAN_LOSS), true);
      row.soloGain = stages.C.gate.gain ?? null;
      if (fullSoloPassed && runStage('D', cases.trainingPack, runs => compareTrafficPack(packReference, runs), true)) {
        row.trafficGain = mean(trafficGain(fixtureReference, stages.T.runs), trafficGain(packReference, stages.D.runs));
        row.score = withSafety ? 0.55 * row.soloGain + 0.45 * row.trafficGain : row.soloGain;
        row.trainingPassed = compareTrafficSolo(soloReference, stages.C.runs, GAIN).passed;
      }
    }
    const qualified = !row.eliminated;
    const unsafe = Boolean(row.eliminated && stages[row.eliminated].gate.reason === 'safety');
    row.feedback = withSafety ? search.observe(proposal, { score: row.score, qualified, unsafe })
      : search.observe(proposal, row.score, qualified);
    candidates.push(row);
  }
  const shortlist = candidates.filter(row => !row.eliminated).sort(metricSort).slice(0, VALIDATION_SLOTS);
  const validationFixtures = shortlist.length ? reference('EV', cases.validationFixtures) : [];
  const validationReference = shortlist.length ? reference('E', cases.validation) : [];
  const validation = shortlist.map(row => {
    const envelope = scopedPolicy(scope, fingerprint, pilotId, row.policy);
    const fixtures = evaluate('EV', cases.validationFixtures, envelope);
    const runs = evaluate('E', cases.validation, envelope);
    const comparison = compareTrafficSolo(solo(validationReference), solo(runs), GAIN);
    const fixtureComparison = compareTrafficPack(validationFixtures, fixtures);
    const packComparison = compareTrafficPack(packs(validationReference), packs(runs));
    return { id: row.id, policy: row.policy, envelopeId: envelope.id, trainingPassed: row.trainingPassed,
      comparison, fixtures, fixtureComparison, packComparison: fixtureComparison.passed ? packComparison : fixtureComparison,
      runs, trafficGain: mean(trafficGain(validationFixtures, fixtures), trafficGain(packs(validationReference), packs(runs))) };
  });
  const winner = validation.filter(row => row.trainingPassed && row.comparison.passed && row.packComparison.passed)
    .sort((a, b) => b.comparison.gain - a.comparison.gain || (a.id < b.id ? -1 : 1))[0];
  const selected = winner ? { id: winner.id, policy: winner.policy, envelopeId: winner.envelopeId } : null;
  const finalReference = selected ? evaluate('F', cases.final, baseline) : [];
  const finalRuns = selected ? evaluate('F', cases.final, scopedPolicy(scope, fingerprint, pilotId, selected.policy)) : [];
  const soloComparison = selected ? compareTrafficSolo(solo(finalReference), solo(finalRuns), -MAX_MEAN_LOSS) : null;
  const packComparison = selected ? compareTrafficPack(packs(finalReference), packs(finalRuns)) : null;
  const data = { kind: 'gt3-offline-experiment', id: canonicalHash(plan), plan, environment, used,
    reference: { revision: champion.data.revision, policy: baseline.policy, envelopeId: baseline.id },
    training: { screen, fixtureReference, soloReference, packReference, candidates, sensitivity: withSafety ? search.risk : null },
    validation: { reference: validationReference, fixtureReference: validationFixtures, candidates: validation, selected },
    final: { reference: finalReference, runs: finalRuns, policyHash: selected?.id ?? null, soloComparison, packComparison,
      passed: Boolean(soloComparison?.passed && packComparison?.passed) } };
  if (Buffer.byteLength(JSON.stringify(data)) > budget.recordBytes) throw new Error('Training evidence budget exceeded');
  return data;
}

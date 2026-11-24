import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { state } from '../src/game.js';
import { test } from 'node:test';
import { baselinePolicy, validatePilotPolicy } from '../src/ai/pilotPolicy.js';
import { canonicalHash, trainingRecord } from './gt3_training_store.js';
import { measureProgressiveTrial } from './gt3_progressive_trials.js';
import { normalizeScope, policyForScenario, scopedPolicy, scopedStore } from './gt3_policy_scope.js';
import { SafetyGt3Search } from './gt3_safety_search.js';
import { trafficCases, runTrafficFixture } from './gt3_traffic_fixtures.js';
import { assertTrafficPartitions, compareTrafficPack, compareTrafficSolo, executeTrafficTraining, trafficPlan, trialCache } from './gt3_traffic_training.js';

const pilotId = 'senna';
const base = baselinePolicy(pilotId);
const environment = { fingerprint: 'f'.repeat(64), trafficFingerprint: 'a'.repeat(64) };
const record = trainingRecord({ pilotId, revision: 0, fingerprint: environment.fingerprint, policy: base });
const buildPlan = (options = {}) => trafficPlan({ pilotId, seed: 20261111, strategy: 'safety', reference: record.sha256,
  ...environment, candidates: 4, ...options });

test('all eight paired physical fixtures exercise their traffic situation and restore the simulator', () => {
  const random = Math.random;
  const clock = performance.now;
  const cars = state.cars;
  for (const partition of ['training', 'validation']) {
    const fixtures = trafficCases(partition);
    const results = Object.fromEntries(fixtures.map(c => [c.fixture, runTrafficFixture(c, pilotId, base)]));
    assert.ok(Object.values(results).every(r => r.contacts === 0 && r.overlapTicks === 0 && r.offTicks === 0));
    assert.ok(results.following.followingTicks > 200);
    assert.ok(results.braking.observed.brakingTicks > 0 && results.braking.observed.maxCurvature > 0.07);
    assert.equal(results.straight.positionalPasses, 1);
    assert.equal(results['wide-bend'].observed.curvedPasses, 1);
    assert.ok(results['side-by-side'].observed.alongsideTicks > 0);
    assert.equal(results.dense.observed.closeOpponents, 5);
    assert.ok(results.hairpin.observed.maxCurvature > 0.1 && results.hairpin.progressMetres > 80);
    assert.ok(results.checkered.observed.checkeredAheadTicks > 0);
    assert.deepEqual(runTrafficFixture(fixtures[0], pilotId, base), results.following);
  }
  assert.equal(Math.random, random);
  assert.equal(performance.now, clock);
  assert.equal(state.cars, cars);
});

test('the historical Verstappen contact survives removal of offsets and is rejected at the safety gate', () => {
  const scenario = { trackId: 21, condition: 'dry', count: 19, seed: 503, seconds: 60 };
  const baseline = baselinePolicy('verstappen');
  const reference = measureProgressiveTrial(scenario, 'verstappen', baseline);
  const replay = measureProgressiveTrial(scenario, 'verstappen', { ...baseline, safetyMarginMetres: 0.036 });
  assert.equal(reference.contacts, 0);
  assert.equal(replay.firstFailure.contact.tick, 2028);
  assert.equal(replay.overlapTicks, 7);
  assert.deepEqual(replay.firstFailure.contact.slots, [1, 17]);
  assert.equal(compareTrafficPack([reference], [replay]).reason, 'safety');
  assert.equal(compareTrafficPack([reference], [{ ...reference, logicalDeadlockTicks: 180 }]).reason, 'safety');
});

test('context, pilot, policy digest, physical fingerprint and partition are required for safe reuse', () => {
  const scope = normalizeScope('16:dry');
  const scenario = trafficCases('training')[0];
  const envelope = scopedPolicy(scope, environment.fingerprint, pilotId, base);
  const input = { pilotId, scope, fingerprint: environment.fingerprint, scenario };
  assert.equal(policyForScenario(envelope, input), base);
  assert.throws(() => policyForScenario(envelope, { ...input, scenario: { ...scenario, condition: 'wet' } }), /incompatible/);
  assert.throws(() => policyForScenario(envelope, { ...input, pilotId: 'verstappen' }), /incompatible/);
  assert.throws(() => policyForScenario(envelope, { ...input, fingerprint: '1'.repeat(64) }), /incompatible/);
  assert.throws(() => policyForScenario({ ...envelope, policy: { ...base, safetyMarginMetres: 0.1 } }, input), /incompatible/);
  let calls = 0;
  const get = trialCache(environment.fingerprint, environment.trafficFingerprint, run => ({ scenario: run, serial: ++calls }));
  assert.equal(get('training', scenario, envelope).reused, false);
  assert.equal(get('training', scenario, envelope).reused, true);
  assert.equal(get('training', { ...scenario, seed: 999 }, envelope).reused, false);
  assert.equal(get('validation', scenario, envelope).reused, false);
  assert.equal(calls, 3);
});

test('specialized plans preserve the held-out seed partition and never run the policy in another context', () => {
  const general = buildPlan();
  const specialized = buildPlan({ scope: '16:dry' });
  assert.ok(Object.values(specialized.cases).flat().every(scenario => scenario.trackId === 16 && scenario.condition === 'dry'));
  assert.deepEqual(specialized.cases.final, general.cases.final.filter(scenario => scenario.trackId === 16 && scenario.condition === 'dry'));
  assert.throws(() => assertTrafficPartitions({ ...general.cases,
    final: [{ ...general.cases.final[0], seed: general.cases.trainingFixtures[0].seed }] }), /leaked/);
});

test('unsafe observations contract the affected coordinates while search retains deterministic diversity', () => {
  function sequence() {
    const search = new SafetyGt3Search(base, 20261111);
    const result = [];
    for (let i = 0; i < 12; i++) {
      const candidate = search.propose();
      validatePilotPolicy(candidate.policy, pilotId);
      const feedback = search.observe(candidate, { qualified: i > 1, unsafe: i < 2, score: i / 10_000 });
      if (i < 2) {
        assert.ok(feedback.nextStep < candidate.search.step);
        assert.ok(feedback.sensitivity[candidate.search.field].unsafe > 0);
      }
      result.push([candidate, feedback]);
    }
    assert.equal(new Set(result.map(([candidate]) => candidate.id)).size, result.length);
    assert.ok(result.some(([candidate]) => candidate.search.fields.length === 2));
    return result;
  }
  assert.deepEqual(sequence(), sequence());
});

function fakeTrial(plan, { trainingUnsafe = false, validationUnsafe = false, holdoutUnsafe = false, noGain = false } = {}) {
  const visited = [];
  const stageOf = scenario => Object.entries(plan.cases).find(([, rows]) => rows.includes(scenario))[0];
  const first = new SafetyGt3Search(base, plan.seed).propose().id;
  return { visited, first, simulate(scenario, pilot, policy) {
    assert.equal(pilot, pilotId);
    const id = canonicalHash(policy), stage = stageOf(scenario), baseline = id === canonicalHash(base);
    visited.push({ id, stage });
    const contact = Number(!baseline && ((trainingUnsafe && id === first && stage === 'trainingFixtures')
      || (validationUnsafe && stage === 'validationFixtures') || (holdoutUnsafe && stage === 'final' && scenario.count > 1)));
    const flying = baseline || noGain ? 6000 : 5940;
    return { scenario, ticks: 10, contacts: contact, overlapTicks: contact, offTicks: 0, logicalDeadlockTicks: 0,
      flyingLapTicks: [flying], flyingSectors: [{ ticks: 300 }, { ticks: 300 }], dnf: false, finish: null,
      unfinished: scenario.count, progressMetres: 800, medianPackProgressMetres: 800, minPackProgressMetres: 790,
      longestBlockTicks: 0, longestPackBlockTicks: 0 };
  } };
}

test('early veto skips solo timing, validation veto keeps F sealed, and F veto never switches policies', () => {
  const plan = buildPlan();
  const early = fakeTrial(plan, { trainingUnsafe: true, validationUnsafe: true });
  const stopped = executeTrafficTraining(plan, environment, record, early.simulate);
  assert.equal(stopped.training.candidates[0].eliminated, 'T');
  assert.equal(stopped.training.candidates[0].stages.T.runs.length, 1);
  assert.ok(!early.visited.some(entry => entry.id === early.first && entry.stage === 'trainingSolo'));
  assert.ok(stopped.validation.candidates.length > 0);
  assert.ok(stopped.validation.candidates.every(row => row.packComparison.reason === 'safety'));
  assert.ok(!early.visited.some(entry => entry.stage === 'final'));

  const reserved = fakeTrial(plan, { holdoutUnsafe: true });
  const veto = executeTrafficTraining(plan, environment, record, reserved.simulate);
  assert.ok(veto.validation.selected);
  assert.equal(veto.final.passed, false);
  assert.equal(veto.final.packComparison.reason, 'safety');
  assert.deepEqual(new Set(reserved.visited.filter(entry => entry.stage === 'final').map(entry => entry.id)),
    new Set([veto.validation.selected.id, canonicalHash(base)]));
  assert.deepEqual(veto, executeTrafficTraining(plan, environment, record, fakeTrial(plan, { holdoutUnsafe: true }).simulate));
});

test('late-sector regression vetoes a faster lap', () => {
  const scenario = buildPlan().cases.trainingSolo[0];
  const reference = { scenario, flyingLapTicks: [6000], flyingSectors: [{ ticks: 3000 }, { ticks: 3000 }], dnf: false,
    contacts: 0, overlapTicks: 0, offTicks: 0 };
  const challenger = { ...reference, flyingLapTicks: [5900], flyingSectors: [{ ticks: 2800 }, { ticks: 3100 }] };
  assert.equal(compareTrafficSolo([reference], [challenger], 0.001).reason, 'late-sectors');
  assert.equal(compareTrafficSolo([reference], [{ ...challenger, flyingSectors: [] }], 0.001).reason, 'sector-coverage');
  assert.equal(compareTrafficSolo([reference], [{ ...challenger, contacts: undefined }], 0.001).reason, 'safety');
});

test('promotion stays within the scoped store and champion namespaces remain independent', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'quick-grid-traffic-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const scope = normalizeScope('16:dry');
  const specialized = scopedStore(folder, pilotId, environment.fingerprint, scope);
  const general = scopedStore(folder, pilotId, environment.fingerprint, 'general');
  const rival = scopedStore(folder, 'verstappen', environment.fingerprint, scope);
  const { record: champion } = await specialized.champion();
  const plan = buildPlan({ scope, reference: champion.sha256 });
  const data = executeTrafficTraining(plan, environment, champion, fakeTrial(plan).simulate);
  assert.ok(data.final.passed);
  await specialized.saveExperiment(data);
  assert.equal((await specialized.promote(data.id)).data.revision, 1);
  assert.equal((await general.champion()).record.data.revision, 0);
  assert.equal((await rival.champion()).record.data.revision, 0);
  await assert.rejects(general.experiment(data.id), { code: 'ENOENT' });
  await assert.rejects(general.saveExperiment(data), /policy scope/);
  const otherPlan = buildPlan({ reference: champion.sha256 });
  const other = executeTrafficTraining(otherPlan, environment, champion, fakeTrial(otherPlan).simulate);
  await assert.rejects(specialized.saveExperiment(other), /policy scope/);
});

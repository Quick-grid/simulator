import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Car } from '../src/car.js';
import { baselinePolicy, validatePilotPolicy } from '../src/ai/pilotPolicy.js';
import { AdaptiveGt3Search } from './gt3_adaptive_search.js';
import { measureProgressiveTrial, policyChanges } from './gt3_progressive_trials.js';
import { assertIndependentCases, executeProgressive, progressiveCases, progressivePlan } from './gt3_progressive_training.js';
import { challengers, measureTrial, trainingCases } from './gt3_training.js';
import { canonicalHash, PilotTrainingStore, trainingRecord } from './gt3_training_store.js';

const pilotId = 'senna';
const base = baselinePolicy(pilotId);
const environment = { fingerprint: 'f'.repeat(64), protocolFingerprint: 'e'.repeat(64) };
const policyId = canonicalHash(base);
const initialRecord = trainingRecord({ pilotId, revision: 0, fingerprint: environment.fingerprint, policy: base });
const buildPlan = (budget, reference = initialRecord.sha256) => progressivePlan({
  pilotId, reference, seed: 20261111, strategy: 'structured', budget, ...environment
});

test('search is deterministic, diverse and changes one bounded coordinate per proposal', () => {
  function sequence() {
    const search = new AdaptiveGt3Search(base, 17);
    const history = [];
    for (let i = 0; i < 18; i++) {
      const parent = search.anchor;
      const candidate = search.propose();
      assert.equal(candidate.search.parent, parent.id);
      validatePilotPolicy(candidate.policy, pilotId);
      const changes = policyChanges(parent.policy, candidate.policy);
      assert.deepEqual(Object.keys(changes), [candidate.search.field]);
      if (changes.offsets) assert.equal(changes.offsets.length, 1);
      const feedback = search.observe(candidate, i === 0 ? 0.002 : 0, i === 0);
      history.push({ candidate, feedback });
    }
    assert.ok(search.restarts >= 2);
    assert.equal(new Set(history.map(entry => entry.candidate.id)).size, history.length);
    assert.equal(new Set(history.map(entry => entry.candidate.search.field)).size, 5);
    assert.ok(history[0].feedback.accepted && history[0].feedback.improved);
    assert.ok(history[0].feedback.nextStep >= history[0].candidate.search.step);
    assert.ok(history.some(({ candidate, feedback }) => !feedback.accepted && !feedback.restarted
      && feedback.nextStep < candidate.search.step));
    return history;
  }
  assert.deepEqual(sequence(), sequence());
  const rival = new AdaptiveGt3Search(baselinePolicy('verstappen'), 17).propose();
  assert.notEqual(rival.id, sequence()[0].candidate.id);
});

test('screening can change duration while every reserved configuration stays fixed and disjoint', () => {
  const cases = progressiveCases(35);
  const old = trainingCases();
  assert.deepEqual(cases.validation, old.validation);
  assert.deepEqual(cases.final.slice(0, old.final.length), old.final);
  assert.deepEqual(cases.final.slice(old.final.length).map(run => run.seed), [401, 419]);
  assert.equal(cases.final.filter(run => run.count > 1).length, 16);
  assert.deepEqual(progressiveCases(45).final, cases.final);
  assert.ok(progressiveCases(45).screen.every(run => run.seconds === 45));
  assert.throws(() => assertIndependentCases({ ...cases, final: [{ ...cases.final[0], seed: cases.screen[0].seed }] }), /leaked/);
});

function fixture(plan, flags = {}) {
  const ids = challengers(base, plan.seed, plan.budget.candidates).map(row => row.id);
  const visited = [];
  const partitions = Object.entries(plan.cases);
  function simulate(scenario, pilot, policy) {
    assert.equal(pilot, pilotId);
    const role = partitions.find(([, scenarios]) => scenarios.includes(scenario))[0];
    const id = canonicalHash(policy);
    const index = ids.indexOf(id);
    visited.push({ role, id, index });
    if (flags.eliminate && index === 0 && role === 'screen') return { scenario, ticks: 2, invalid: 'Non-finite fixture' };
    const safety = flags.eliminate && ((index === 1 && role === 'trainingSolo') || (index === 3 && role === 'trainingPack'));
    const finalVeto = flags.vetoFinal && index >= 0 && role === 'final';
    const contacts = Number((safety && role === 'trainingPack') || (finalVeto && scenario.count > 1));
    const offTicks = Number(safety && role === 'trainingSolo');
    const slow = flags.eliminate && ((index === 2 && role === 'trainingSolo') || (index === 4 && role === 'validation'));
    const laps = id === policyId || flags.noGain ? 6000 : slow ? 6100 : 5890 + index * 10;
    return { scenario, ticks: 10, offTicks, contacts, overlapTicks: contacts, dnf: scenario.count === 1 && role === 'screen',
      flyingLapTicks: [laps], flyingSectors: [{ lap: 2, checkpoint: 1, ticks: 400 }],
      finish: null, unfinished: scenario.count, progressMetres: 800, medianPackProgressMetres: 800,
      minPackProgressMetres: 700, longestBlockTicks: 0, longestPackBlockTicks: 0, followingTicks: 10,
      trafficSpeedMps: 10 };
  }
  return { simulate, visited, ids };
}

test('progressive gates stop unsafe candidates, isolate validation, and veto the fixed winner without fallback', () => {
  const plan = buildPlan({ candidates: 7 });
  const { simulate, visited, ids } = fixture(plan, { eliminate: true, vetoFinal: true });
  const data = executeProgressive(plan, environment, initialRecord, simulate);
  assert.deepEqual(data.training.candidates.map(row => row.elimination), ['B', 'C', 'C', 'D', null, null, null]);
  assert.deepEqual(data.validation.candidates.map(row => row.id), ids.slice(4));
  assert.equal(data.validation.candidates[0].comparison.passed, false);
  assert.equal(data.validation.selected.id, ids[5]);
  assert.equal(data.final.passed, false);
  assert.equal(data.final.packComparison.reason, 'safety');
  assert.deepEqual(new Set(visited.filter(row => row.role === 'final').map(row => row.id)), new Set([ids[5], policyId]));
  for (let i = 0; i < 4; i++) assert.ok(visited.every(row => row.index !== i || row.role !== 'validation'));
});

test('safe exploratory candidates below the gain floor never access the holdout', () => {
  const plan = buildPlan({ candidates: 3 });
  const { simulate, visited } = fixture(plan, { noGain: true });
  const data = executeProgressive(plan, environment, initialRecord, simulate);
  assert.equal(data.validation.candidates.length, 3);
  assert.ok(data.validation.candidates.every(row => !row.trainingPassed && row.comparison.reason === 'insufficient-gain'));
  assert.equal(data.validation.selected, null);
  assert.deepEqual(data.final.reference, []);
  assert.ok(visited.every(row => row.role !== 'final'));
  assert.deepEqual(data, executeProgressive(plan, environment, initialRecord, fixture(plan, { noGain: true }).simulate));
});

test('resource budgets and protocol compatibility stop an invalid run', () => {
  const plan = buildPlan({ candidates: 1, evaluations: 1 });
  assert.throws(() => executeProgressive(plan, environment, initialRecord, fixture(plan).simulate), /evaluation budget/);
  assert.throws(() => buildPlan({ candidates: 9 }), /original eight/);
  assert.throws(() => buildPlan({ screenSeconds: 46 }), /screenSeconds/);
  assert.throws(() => buildPlan({ memoryMiB: 31 }), /memoryMiB/);
  assert.throws(() => executeProgressive(plan, { ...environment, protocolFingerprint: 'other' }, initialRecord), /Incompatible/);
});

test('the existing champion store accepts a fully gated result and preserves a failed result separately', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'quick-grid-adaptive-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = new PilotTrainingStore(dir, pilotId, environment.fingerprint);
  const other = new PilotTrainingStore(dir, 'verstappen', environment.fingerprint);
  const { record } = await store.champion();
  const { record: rival } = await other.champion();
  const baselinePath = store.file('champion-0.json');
  const baselineBytes = await readFile(baselinePath);
  const rejectedPlan = buildPlan({ candidates: 1 }, record.sha256);
  const rejected = executeProgressive(rejectedPlan, environment, record, fixture(rejectedPlan, { vetoFinal: true }).simulate);
  await store.saveExperiment(rejected);
  await assert.rejects(store.promote(rejected.id), /independent validation/);
  assert.equal((await store.champion()).record.sha256, record.sha256);
  const acceptedPlan = buildPlan({ candidates: 2 }, record.sha256);
  const accepted = executeProgressive(acceptedPlan, environment, record, fixture(acceptedPlan).simulate);
  assert.equal(accepted.final.passed, true);
  assert.equal((await store.saveExperiment(accepted)).sha256, trainingRecord(accepted).sha256);
  const next = await store.promote(accepted.id);
  assert.equal(next.data.revision, 1);
  assert.equal((await store.champion()).record.sha256, next.sha256);
  assert.deepEqual(await readFile(baselinePath), baselineBytes);
  assert.equal((await other.champion()).record.sha256, rival.sha256);
});

test('instrumented physical replay preserves the hash and counts contact between other slots', () => {
  const scenario = trainingCases().validation.find(run => run.count > 1);
  const policy = challengers(base, 20261111, 8).at(-1).policy;
  const original = Car.prototype.update;
  const expected = measureTrial(scenario, pilotId, policy);
  const run = measureProgressiveTrial(scenario, pilotId, policy, { first: 1660, last: 1662, slots: [0, 2, 4] });
  assert.equal(run.simulationHash, expected.simulationHash);
  assert.equal(Car.prototype.update, original);
  assert.deepEqual(run.firstFailure.contact.slots, [2, 4]);
  assert.equal(run.firstFailure.contact.tick, 1661);
  assert.equal(run.contacts, 1);
  const cars = run.frames.filter(frame => frame.tick === 1661 && run.firstFailure.contact.slots.includes(frame.slot));
  assert.ok(cars.every(frame => frame.controls.brake === 1 && frame.tactical.target === 0));
  assert.equal(run.followingTicks, 0);
  assert.equal(run.trafficSpeedMps, null);
  const following = measureProgressiveTrial(scenario, 'verstappen', baselinePolicy('verstappen'));
  assert.ok(following.followingTicks > 0 && following.trafficSpeedMps > 0);
});

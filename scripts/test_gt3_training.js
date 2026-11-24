import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Car } from '../src/car.js';
import { state } from '../src/game.js';
import { generateTrackPath } from '../src/track.js';
import { mlTelemetryV3 } from '../src/ml/telemetry/index.js';
import { baselinePolicy, policyOffset, validatePilotPolicy } from '../src/ai/pilotPolicy.js';
import { seededRandom } from './benchmark_gt3_bots.js';
import { challengers, comparePack, compareSolo, executeExperiment, measureTrial, trainingCases, trainingPlan } from './gt3_training.js';
import { canonicalHash, PilotTrainingStore } from './gt3_training_store.js';

const pilotId = 'senna';
const baseline = baselinePolicy(pilotId);
const environment = { fingerprint: 'f'.repeat(64) };
const solo = { trackId: 8, condition: 'wet', count: 1, seed: 101, seconds: 100 };

test('policy format is bounded, versioned and scoped to its pilot', () => {
  assert.equal(validatePilotPolicy(baseline, pilotId), baseline);
  assert.throws(() => validatePilotPolicy(baseline, 'verstappen'), /identity or version/);
  assert.throws(() => validatePilotPolicy({ ...baseline, version: 2 }, pilotId), /identity or version/);
  assert.throws(() => validatePilotPolicy({ ...baseline, offsets: Array(16).fill(0.76) }, pilotId), /offsets/);
  assert.throws(() => validatePilotPolicy({ ...baseline, brakePreviewTicks: -1 }, pilotId), /brakePreviewTicks/);
  assert.throws(() => validatePilotPolicy({ ...baseline, entrySpeedScale: 1.01 }, pilotId), /entrySpeedScale/);
  assert.throws(() => validatePilotPolicy({ ...baseline, exitSpeedScale: Infinity }, pilotId), /exitSpeedScale/);
  assert.throws(() => validatePilotPolicy({ ...baseline, safetyMarginMetres: -0.1 }, pilotId), /safetyMarginMetres/);
  const offsets = [0.5, ...Array(15).fill(0)];
  assert.equal(policyOffset({ offsets }, 155, 160), 0.25);
  assert.equal(policyOffset({ offsets }, 160, 160), 0.5);
});

test('the seeded search is reproducible and independently keyed by pilot identity', () => {
  const draws = seed => Array.from({ length: 5 }, seededRandom(seed));
  assert.deepEqual(draws(101), draws(101));
  assert.notDeepEqual(draws(101), draws(102));
  const first = challengers(baseline, 50, 8);
  assert.deepEqual(first, challengers(baseline, 50, 8));
  assert.equal(new Set(first.map(candidate => candidate.id)).size, 8);
  assert.notDeepEqual(first[0].policy.offsets, challengers(baselinePolicy('verstappen'), 50, 8)[0].policy.offsets);
  assert.deepEqual(baseline, baselinePolicy(pilotId));
});

test('each policy dimension changes the physical trace through the existing controller', () => {
  const reference = measureTrial(solo, pilotId, baseline);
  const variants = [
    { offsets: Array(16).fill(0.35) }, { brakePreviewTicks: 3 }, { entrySpeedScale: 0.97 },
    { exitSpeedScale: 0.97 }, { safetyMarginMetres: 0.35 }
  ];
  for (const variant of variants) {
    const policy = { ...baseline, ...variant };
    const run = measureTrial(solo, pilotId, policy);
    assert.notEqual(run.simulationHash, reference.simulationHash, Object.keys(variant)[0]);
  }
  assert.deepEqual(measureTrial(solo, pilotId, baseline), reference);
});

test('the actual physics rejects an unsafe policy from a clean paired pack', () => {
  const scenario = { trackId: 21, condition: 'dry', count: 19, seed: 503, seconds: 60 };
  const reference = measureTrial(scenario, pilotId, baseline);
  const candidate = measureTrial(scenario, pilotId, { ...baseline, offsets: Array(16).fill(0.75) });
  assert.equal(reference.offTicks + reference.contacts + reference.overlapTicks, 0);
  assert.ok(candidate.contacts > 0 && candidate.overlapTicks > 0);
  assert.equal(comparePack([reference], [candidate]).reason, 'safety');
  console.log('Physical negative control', JSON.stringify({
    scenario, reference: reference.simulationHash, challenger: candidate.simulationHash,
    contacts: candidate.contacts, overlaps: candidate.overlapTicks, closingMps: candidate.maxClosingMps,
    penetrationMetres: candidate.maxPenetrationMetres
  }));
});

test('the solo gate rejects safety incidents and incomplete laps before scoring lap improvement', () => {
  const reference = [{ scenario: solo, flyingLapTicks: [4500], dnf: false, offTicks: 0, contacts: 0, overlapTicks: 0 }];
  const compare = patch => compareSolo(reference, [{ ...reference[0], ...patch }], 0.001);
  assert.equal(compare({ flyingLapTicks: [4400], offTicks: 1 }).reason, 'safety');
  assert.equal(compare({ flyingLapTicks: [], dnf: true }).reason, 'incomplete-lap');
  assert.equal(compare({ flyingLapTicks: [4500], sectorTicks: [{ ticks: 12 }] }).reason, 'insufficient-gain');
  assert.equal(compare({ flyingLapTicks: [4490] }).passed, true);
});

test('training, validation and final seeds are disjoint, with the original 16 packs kept in the final split', () => {
  const cases = trainingCases();
  const sets = Object.values(cases).map(partition => new Set(partition.map(scenario => scenario.seed)));
  for (const [index, seeds] of sets.entries()) {
    assert.ok([...seeds].every(seed => !sets.slice(index + 1).some(other => other.has(seed))));
  }
  assert.equal(cases.final.filter(scenario => scenario.count > 1 && scenario.seed === 17).length, 16);
  assert.ok(cases.final.some(scenario => scenario.trackId === 4));
  assert.ok([...cases.training, ...cases.validation].every(scenario => scenario.trackId !== 4));
  assert.throws(() => trainingPlan({ pilotId, seed: 1, candidates: 9, reference: null, fingerprint: environment.fingerprint }), /1–8/);
  assert.equal(measureTrial({ ...solo, count: 10, seconds: 1 }, 'prost', baselinePolicy('prost')).slot, 9);
});

async function storeFixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'quick-grid-gt3-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = new PilotTrainingStore(directory, pilotId, environment.fingerprint);
  const { record } = await store.champion();
  const plan = trainingPlan({ pilotId, seed: 1, candidates: 2, reference: record.sha256, fingerprint: environment.fingerprint });
  return { directory, store, record, plan };
}

function fixtureSimulation(policyHashes, { vetoFinal = false, failValidation = false, worse = false } = {}) {
  const cases = trainingCases();
  const final = new Set(cases.final.map(scenario => scenario.seed));
  const validation = new Set(cases.validation.map(scenario => scenario.seed));
  return (scenario, _, policy) => {
    const id = canonicalHash(policy);
    const index = policyHashes.indexOf(id);
    const base = id === canonicalHash(baseline);
    const lap = base ? 6000 : worse || (failValidation && validation.has(scenario.seed)) ? 6005 : 5900 + 20 * index;
    const contacts = !base && vetoFinal && final.has(scenario.seed) ? 1 : 0;
    return { scenario, ticks: 1, offTicks: 0, contacts, overlapTicks: contacts, dnf: false,
      flyingLapTicks: [lap], finish: null, unfinished: scenario.count, progressMetres: 800,
      medianPackProgressMetres: 800, minPackProgressMetres: 700, longestBlockTicks: 0, longestPackBlockTicks: 0 };
  };
}

test('independent validation gates selection and final failure cannot select another challenger', async t => {
  const { plan, record } = await storeFixture(t);
  const ids = challengers(baseline, plan.seed, plan.candidates).map(candidate => candidate.id);
  const blocked = executeExperiment(plan, environment, record, fixtureSimulation(ids, { failValidation: true }));
  assert.equal(blocked.training.candidates.filter(candidate => candidate.comparison.passed).length, 2);
  assert.equal(blocked.validation.selected, null);
  assert.deepEqual(blocked.final.runs, []);

  const seen = [];
  const simulate = fixtureSimulation(ids, { vetoFinal: true });
  const result = executeExperiment(plan, environment, record, (scenario, pilot, policy) => {
    seen.push([scenario.seed, canonicalHash(policy)]);
    return simulate(scenario, pilot, policy);
  });
  assert.equal(result.validation.selected.id, ids[0]);
  assert.equal(result.final.passed, false);
  assert.equal(result.final.packComparison.reason, 'safety');
  const reserved = new Set(result.plan.cases.final.map(scenario => scenario.seed));
  assert.ok(seen.filter(([seed]) => reserved.has(seed)).every(([, id]) => id === ids[0] || id === canonicalHash(baseline)));
});

test('champions and evidence persist atomically in separate pilot namespaces, and a bad tail is recoverable', async t => {
  const { store, directory, record, plan } = await storeFixture(t);
  const other = new PilotTrainingStore(directory, 'verstappen', environment.fingerprint);
  const otherRecord = (await other.champion()).record;
  const ids = challengers(baseline, plan.seed, plan.candidates).map(candidate => candidate.id);
  const result = executeExperiment(plan, environment, record, fixtureSimulation(ids));
  assert.equal(result.final.passed, true);
  const [saved, concurrent] = await Promise.all([store.saveExperiment(result), store.saveExperiment(result)]);
  assert.deepEqual(concurrent, saved);
  assert.deepEqual(await store.experiment(result.id), saved);
  const promoted = await store.promote(result.id);
  assert.equal(promoted.data.revision, 1);
  assert.equal(promoted.data.reference, record.sha256);
  assert.deepEqual(await store.promote(result.id), promoted);
  assert.deepEqual((await other.champion()).record, otherRecord);
  await assert.rejects(other.experiment(result.id), { code: 'ENOENT' });
  await assert.rejects(store.saveExperiment({ ...result, used: { evaluations: 0, vehicleTicks: 0 } }), { code: 'EEXIST' });

  const file = store.file(`experiment-${result.id}.json`);
  const bytes = await readFile(file, 'utf8');
  await writeFile(file, bytes.replace('"evaluations":', '"evaluations":9'));
  await assert.rejects(store.experiment(result.id), /integrity/);
  const restored = await store.champion();
  assert.deepEqual(restored.record, record);
  assert.equal(restored.recovery.file, 'champion-1.json');
});

test('a run without improvement leaves the previous champion file byte-for-byte unchanged', async t => {
  const { store, plan, record } = await storeFixture(t);
  const filename = store.file('champion-0.json');
  const before = await readFile(filename, 'utf8');
  const result = executeExperiment(plan, environment, record, fixtureSimulation([], { worse: true }));
  await store.saveExperiment(result);
  await assert.rejects(store.promote(result.id), /requires independent validation/);
  assert.equal((await store.history()).records.length, 1);
  assert.equal(await readFile(filename, 'utf8'), before);
});

test('headless policy scope is restored and experimental bots never enter human V3', () => {
  const saved = { ...state };
  const random = Math.random;
  const clock = performance.now;
  mlTelemetryV3.start({ sessionId: 'gt3-training-test' });
  try {
    const candidate = { ...baseline, offsets: Array(16).fill(0.35) };
    measureTrial({ ...solo, seconds: 2 }, pilotId, candidate);
    assert.equal(Math.random, random);
    assert.equal(performance.now, clock);
    assert.equal(state.cars, saved.cars);
    assert.equal(mlTelemetryV3.session.samples.length, 0);

    generateTrackPath(16);
    Object.assign(state, { selectedTrack: 16, botDifficulty: 'pro', trackCondition: 'dry', gameMode: 'race',
      keys: {}, particles: [], skidMarks: [], floatingNotices: [], finishedCarsOrder: [], totalLaps: 2, botField: null });
    const bot = new Car('#000000', 'normal race', true, 0);
    state.cars = [bot];
    const seen = [];
    const plan = bot.brain.planner.plan.bind(bot.brain.planner);
    bot.brain.planner.plan = input => { seen.push(input.safetyMargin); return plan(input); };
    bot.update();
    mlTelemetryV3.update(1000, state);
    assert.deepEqual(seen, [undefined]);
    assert.ok(bot.mlObservationV3);
    assert.equal(mlTelemetryV3.session.samples.length, 0);
  } finally {
    mlTelemetryV3.stop();
    Object.assign(state, saved);
  }
});

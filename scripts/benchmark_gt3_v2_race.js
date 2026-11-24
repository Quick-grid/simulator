import { parseArgs } from 'node:util';
import { performance } from 'node:perf_hooks';
import { PHYSICS_TICK_HZ as HZ } from '../src/physics/v2Parameters.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { createV2Race, V2_RACE_BENCHMARK_VERSION, v2RaceContext } from './gt3_v2_race.js';
import { axisFixtures, CLEAN_LIMITS, finishFixture, performanceFixture, soloFixtures, trafficFixtures } from './gt3_v2_race_fixtures.js';
import { racecraftPerformanceFixture } from './gt3_v2_racecraft_fixtures.js';

const { values } = parseArgs({ options: {
  scenario: { type: 'string' }, group: { type: 'string', default: 'axis' }, seconds: { type: 'string' },
  diagnostics: { type: 'boolean' }, method: { type: 'string', default: 'pursuit' }, calibrated: { type: 'boolean' },
  'planner-audit': { type: 'boolean' }, baseline: { type: 'boolean' }, mode: { type: 'string' }
} });
const method = values.method;
const calibration = values.calibrated ? V2_CALIBRATED : undefined;
if (values.mode && !['A', 'B', 'C'].includes(values.mode)) throw new Error('Unknown planner mode');
const racecraft = values.baseline || values.mode === 'A' ? false : values.mode === 'B' ? 'B' : true;
const durations = values.seconds?.split(',').map(Number);
if (durations?.some(seconds => !Number.isInteger(seconds) || seconds < 1 || seconds > 300)) throw new Error('Use simulation durations between 1 and 300 s');
const groups = { axis: () => axisFixtures, solo: soloFixtures, traffic: trafficFixtures, finish: () => [finishFixture()],
  cost: () => [1, 2, 4, 10, 20].map(performanceFixture),
  'cost-racecraft': () => [1, 2, 4, 10, 20].map(racecraftPerformanceFixture),
  'cost-contact': () => trafficFixtures().filter(fixture => fixture.name === 'late-compression-wet') };
if (!Object.hasOwn(groups, values.group)) throw new Error('Unknown V2 race group');
if (!['stanley', 'pursuit'].includes(method)) throw new Error('Unknown V2 lateral controller');

function raceRun(fixture, checkpoints) {
  const race = createV2Race({ ...fixture, diagnostics: values.diagnostics, lateralMethod: method, calibration, racecraft });
  const out = [];
  for (const seconds of checkpoints) {
    while (race.world.tick < seconds * HZ && (!fixture.stopAtFinish || race.finished < fixture.entrants.length)) race.step();
    const result = race.snapshot();
    const offTicks = result.drivers.reduce((sum, row) => sum + row.statistics.offTicks, 0);
    const projectionJumps = result.drivers.reduce((sum, row) => sum + row.statistics.projectionJumps, 0);
    const cleanReadout = { contacts: result.metrics.contacts, overlaps: result.metrics.overlaps, offTicks, projectionJumps };
    out.push({ seconds, ...result, cleanReadout, cleanPassed: Object.entries(CLEAN_LIMITS).every(([key, limit]) => cleanReadout[key] <= limit),
      passCompleted: fixture.pass ? result.drivers.find(row => row.id === fixture.pass).maneuvers.completed > 0 : null });
  }
  return out;
}

function costRun(fixture, collectContacts, contactProfile) {
  let observedDecisions = 0;
  const setup = () => createV2Race({ ...fixture, collectContacts, diagnostics: contactProfile && collectContacts, calibration, racecraft,
    onDecision: values['planner-audit'] ? () => observedDecisions++ : undefined,
    profileClock: () => performance.now(), lateralMethod: method });
  const warmup = setup(), ticks = 720;
  for (let i = 0; i < 100; i++) warmup.step();
  const runs = contactProfile ? Array.from({ length: 12 }, setup) : [warmup];
  observedDecisions = 0;
  const ai = {}, physics = {};
  let wallMs = 0, cpuMs = 0, contacts = 0;
  const addCosts = (totals, profile, baseline) => {
    for (const [key, ms] of Object.entries(profile)) totals[key] = (totals[key] ?? 0) + ms - baseline[key];
  };
  for (const race of runs) {
    const beforeWorld = { ...race.world.profile }, before = { ...race.profile };
    const beforeContacts = race.world.metrics.contacts;
    const cpu = process.cpuUsage(), start = performance.now();
    for (let i = 0; i < ticks / runs.length; i++) race.step();
    wallMs += performance.now() - start;
    const usage = process.cpuUsage(cpu);
    cpuMs += (usage.user + usage.system) / 1000;
    contacts += race.world.metrics.contacts - beforeContacts;
    addCosts(physics, race.world.profile, beforeWorld);
    addCosts(ai, race.profile, before);
  }
  const simulatedSeconds = ticks / HZ;
  const costs = profile => Object.fromEntries(Object.entries(profile).map(([key, ms]) => [key, ms / simulatedSeconds]));
  return { wallMsPerSimSecond: wallMs / simulatedSeconds, cpuMsPerSimSecond: cpuMs / simulatedSeconds,
    wallUsPerTick: wallMs * 1000 / ticks, wallUsPerSubstep: wallMs * 1000 / (ticks * 8),
    physics: costs(physics), ai: costs(ai), contacts, observedDecisions };
}

const profiling = values.group.startsWith('cost');
if (values['planner-audit'] && !profiling) throw new Error('Use --planner-audit with a cost profile');
const fixtures = values.scenario && !profiling
  ? Object.entries(groups).filter(([key]) => !key.startsWith('cost')).flatMap(([, list]) => list())
    .filter(row => row.name === values.scenario)
  : groups[values.group]().filter(row => !values.scenario || row.name === values.scenario);
if (!fixtures.length) throw new Error('Unknown V2 race scenario');
const results = [];
for (const fixture of fixtures) {
  const context = await v2RaceContext(fixture.track, fixture.wet, method, calibration, racecraft);
  const identity = { name: fixture.name, seed: fixture.seed, wet: fixture.wet, entrants: fixture.entrants,
    context, cleanGate: fixture.clean, passPilot: fixture.pass };
  if (profiling) {
    const runs = [false, true].map(collect => ({
      collect, samples: Array.from({ length: 3 }, () => costRun(fixture, collect, values.group === 'cost-contact'))
    }));
    results.push({ ...identity, runs });
    continue;
  }
  const checkpoints = Array.from(new Set(durations ?? (fixture.durationGrid ? [30, 60, 120, 180, 300] : [fixture.seconds]))).sort((a, b) => a - b);
  results.push({ ...identity, runs: raceRun(fixture, checkpoints) });
}
console.log(JSON.stringify({ version: V2_RACE_BENCHMARK_VERSION, results }, null, 2));

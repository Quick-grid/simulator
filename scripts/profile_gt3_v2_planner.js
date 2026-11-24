import { parseArgs } from 'node:util';
import { performance } from 'node:perf_hooks';
import { createV2Race } from './gt3_v2_race.js';
import { prepareV2Route } from '../src/ai/gt3V2Driver.js';
import { racecraftPerformanceFixture } from './gt3_v2_racecraft_fixtures.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { V2Racecraft } from '../src/ai/gt3V2Racecraft.js';
import { V2RacecraftOptimized } from '../src/ai/gt3V2RacecraftOptimized.js';

const { values } = parseArgs({ options: { modes: { type: 'string', default: 'A,B,C' },
  counts: { type: 'string', default: '1,2,4,10,20' }, levels: { type: 'string', default: 'none,light,full' },
  repeats: { type: 'string', default: '5' }, detailed: { type: 'boolean' } } });
const modes = values.modes.split(','), counts = values.counts.split(',').map(Number), levels = values.levels.split(',');
const repeats = Number(values.repeats);
if (modes.some(x => !['A', 'B', 'C'].includes(x)) || counts.some(x => ![1, 2, 4, 10, 20].includes(x))
  || levels.some(x => !['none', 'light', 'full'].includes(x)) || !Number.isInteger(repeats) || repeats < 1 || repeats > 10) {
  throw new Error('Invalid profile selection');
}
let measurements;
function measure(name, run) {
  const start = performance.now();
  const result = run();
  const metric = measurements[name] ??= { calls: 0, wallMs: 0 };
  metric.calls++;
  metric.wallMs += performance.now() - start;
  return result;
}
if (values.detailed) {
  for (const Planner of [V2Racecraft, V2RacecraftOptimized]) {
    const original = Planner.prototype.opportunity;
    Planner.prototype.opportunity = function (...args) { return measure('opportunity', () => original.apply(this, args)); };
  }
}

function sample(fixture, mode, level) {
  measurements = {};
  let decisions = 0, controls = 0;
  const detailedRecords = [];
  const route = prepareV2Route(fixture.track, fixture.wet);
  if (values.detailed) {
    for (const name of ['sample', 'speedAt', 'curvature']) {
      const original = route[name];
      route[name] = (...args) => measure(`geometry.${name}`, () => original(...args));
    }
  }
  const race = createV2Race({ ...fixture, route, calibration: V2_CALIBRATED,
    racecraft: mode === 'A' ? false : mode === 'B' ? 'B' : true,
    profileClock: values.detailed ? () => performance.now() : undefined,
    diagnostics: level === 'full',
    onDecision: level === 'none' ? undefined : row => { decisions++; if (level === 'full') detailedRecords.push(row); },
    onControl: level === 'full' ? row => { controls++; detailedRecords.push(row); } : undefined });
  for (let tick = 0; tick < 100; tick++) race.step();
  measurements = {};
  detailedRecords.length = 0;
  decisions = 0;
  controls = 0;
  const beforeAi = { ...race.profile }, beforeCalls = { ...race.profileCounts }, beforePhysical = { ...race.world.profile };
  const beforeCache = { ...race.cacheMetrics };
  const beforeProposals = race.snapshot().drivers.reduce((sum, driver) => sum + driver.maneuvers.proposed, 0);
  const memoryBefore = process.memoryUsage(), cpuStart = process.cpuUsage(), started = performance.now();
  let peakHeapBytes = memoryBefore.heapUsed;
  for (let tick = 0; tick < 720; tick++) {
    race.step();
    if (tick % 60 === 0) peakHeapBytes = Math.max(peakHeapBytes, process.memoryUsage().heapUsed);
  }
  const wallMs = performance.now() - started, usage = process.cpuUsage(cpuStart), memoryAfter = process.memoryUsage();
  const snapshotStarted = performance.now(), snapshotCpu = process.cpuUsage();
  const simulation = race.snapshot();
  const snapshotWallMs = performance.now() - snapshotStarted, snapshotUsage = process.cpuUsage(snapshotCpu);
  const serializationCpuStart = process.cpuUsage(), serializationStart = performance.now();
  const serialized = JSON.stringify(level === 'full' ? { simulation, records: detailedRecords } : simulation);
  const serializationWallMs = performance.now() - serializationStart, serializationUsage = process.cpuUsage(serializationCpuStart);
  const delta = (a, b) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v - b[k]]));
  const stages = Object.fromEntries(Object.entries(race.profile).map(([key, total]) => {
    const calls = race.profileCounts[key] - beforeCalls[key], wallMs = total - beforeAi[key];
    return [key, { calls, wallMs, wallUsPerCall: calls ? wallMs * 1000 / calls : null }];
  }));
  return { cpuMsPerSimSecond: (usage.user + usage.system) / 12000, wallMsPerSimSecond: wallMs / 12,
    memory: { heapBeforeBytes: memoryBefore.heapUsed, heapAfterBytes: memoryAfter.heapUsed,
      heapDeltaBytes: memoryAfter.heapUsed - memoryBefore.heapUsed, sampledPeakHeapBytes: peakHeapBytes,
      rssAfterBytes: memoryAfter.rss, serializedBytes: Buffer.byteLength(serialized) },
    serialization: { wallMs: serializationWallMs, cpuMs: (serializationUsage.user + serializationUsage.system) / 1000,
      snapshotWallMs, snapshotCpuMs: (snapshotUsage.user + snapshotUsage.system) / 1000 },
    stages, physicalMs: delta(race.world.profile, beforePhysical), measuredMethods: measurements,
    cache: delta(race.cacheMetrics, beforeCache), decisions, controls, hash: simulation.hash, metrics: simulation.metrics,
    proposals: simulation.drivers.reduce((sum, driver) => sum + driver.maneuvers.proposed, 0) - beforeProposals };
}

const results = [];
for (const count of counts) for (const mode of modes) for (const level of levels) {
  const fixture = racecraftPerformanceFixture(count);
  results.push({ count, mode, level, detailed: Boolean(values.detailed), samples: Array.from({ length: repeats }, () => sample(fixture, mode, level)) });
}
console.log(JSON.stringify({ schema: 1, node: process.version, platform: process.platform, arch: process.arch,
  warmupTicks: 100, measuredTicks: 720, seconds: 12, results }, null, 2));

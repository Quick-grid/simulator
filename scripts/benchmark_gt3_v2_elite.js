import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { prepareV2Route } from '../src/ai/gt3V2Driver.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { createV2RaceRuntime } from '../src/lab/v2Race.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { labGrid, LAB_TRACKS } from '../src/lab/session.js';
import { stableSerialize } from '../src/ml/lineage/baselineManifest.js';

export function runEliteTrial({ name, wet, options = {}, laps = 1, seed = 17, pilotId, trace = false }) {
  const track = createV2TrackGeometry(prepareLabCircuit(LAB_TRACKS[name]).descriptor);
  const route = prepareV2Route(track, wet);
  const samples = [];
  const init = performance.now();
  let latest = null;
  const race = createV2RaceRuntime({
    track, route, wet, laps, entrants: [{ ...labGrid(1, seed)[0], pilotId }], calibration: V2_CALIBRATED,
    competitive: { stabilized: true, ...options },
    onControl: trace ? row => { latest = row; } : undefined
  });
  const initMs = performance.now() - init;
  const started = performance.now();
  while (!race.finished && race.world.tick < 21600 * laps) {
    race.step();
    if (latest && latest.tick % 6 === 0) {
      const { tick, ego, action, plan, effectiveTargetMps, lineError, progressM } = latest;
      samples.push({ tick, lapProgressM: progressM, sM: ego.sM, xM: ego.xM, yM: ego.yM, offsetM: ego.dM,
        speedMps: ego.speedMps, targetMps: effectiveTargetMps ?? plan.speedMps,
        steerRad: ego.steerRad, brake: action.brake, throttle: action.throttle, beta: ego.betaRad,
        yawRateRadS: ego.yawRateRadS, abs: ego.abs, tc: ego.tc, utilization: ego.utilization,
        lineErrorM: lineError, surfaces: ego.surfaces, reason: plan.reason });
    }
  }
  const wallMs = performance.now() - started;
  const { drivers: [driver], metrics, competitive } = race.snapshot();
  const { offTicks, projectionJumps, maxBetaRad } = driver.statistics;
  const clean = driver.finished && metrics.contacts === 0 && metrics.overlaps === 0
    && offTicks === 0 && projectionJumps === 0 && maxBetaRad < .30;
  const line = race.racingLine;
  const points = line?.points() ?? [];
  const errors = samples.map(row => Math.abs(row.lineErrorM ?? 0)).sort((a,b) => a-b);
  return {
    name, wet, options, seed, pilotId, clean, laps: driver.laps, sectors: driver.sectors,
    offTicks, projectionJumps, maxBetaRad, contacts: metrics.contacts, overlaps: metrics.overlaps, initMs, wallMs,
    hash: createHash('sha256').update(stableSerialize(race.hashState())).digest('hex'),
    line: line && { ...competitive.line, policy: competitive.version, version: line.version, shape: line.shape, curvatureCost: line.curvatureCost,
      maxOffsetM: Math.max(...points.map(p => Math.abs(p.offsetM))), p95ErrorM: errors[Math.floor((errors.length - 1) * .95)] },
    ...(trace && { samples, linePoints: points })
  };
}

function rankAtRacePace(shortlist) {
  const validation = [{ seed: 503, pilotId: 'senna' }, { seed: 83, pilotId: 'verstappen' }];
  return shortlist.map(({ name, wet, label, options }) => {
    const trials = validation.map(input => runEliteTrial({ name, wet, options, laps: 2, ...input }));
    const clean = trials.every(trial => trial.clean && trial.laps.length === 2);
    const rollingMeanS = clean ? trials.reduce((sum, trial) => sum + trial.laps[1], 0) / trials.length : null;
    return { label, options, clean, rollingMeanS, trials };
  }).sort((a, b) => (a.rollingMeanS ?? Infinity) - (b.rollingMeanS ?? Infinity));
}

if (import.meta.main) {
  const [output, raw = '{}'] = process.argv.slice(2);
  if (!output) throw Error('Provide a new benchmark JSON path');
  const { names = Object.keys(LAB_TRACKS), conditions = [false, true], trials = [{ label:'baseline' }],
    laps = 1, seed = 17, pilotId, trace = false, qualify = false } = JSON.parse(raw);
  const results = [];
  for (const name of names) for (const wet of conditions) for (const { label, ...options } of trials) {
    const result = runEliteTrial({ name, wet, options, laps, seed, pilotId, trace });
    results.push({ label, ...result });
    console.log(JSON.stringify({ name, wet, label, clean: result.clean, laps: result.laps, off: result.offTicks,
      beta: result.maxBetaRad, estimate: result.line?.estimateS, offset: result.line?.maxOffsetM }));
  }
  const selection = [];
  if (qualify) for (const name of names) for (const wet of conditions) {
    const cases = results.filter(row => row.name === name && row.wet === wet && row.clean);
    const baseline = cases.find(row => row.label === 'baseline');
    if (!baseline) throw new Error(`Missing clean baseline for ${name} (wet: ${wet})`);
    const candidates = cases.filter(row => row.laps[0] < baseline.laps[0])
      .sort((a, b) => a.laps[0] - b.laps[0]).slice(0, 3);
    const ranking = rankAtRacePace([baseline, ...candidates]);
    selection.push({ name, wet, bestClean: ranking.find(row => row.clean)?.label ?? null, ranking });
  }
  writeFileSync(output, JSON.stringify({ results, ...(qualify && { selection }) }, null, 2)+'\n', { flag:'wx' });
}

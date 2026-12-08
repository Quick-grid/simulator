import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { angleDelta, prepareV2Route } from '../src/ai/gt3V2Driver.js';
import { eliteQualificationFor } from '../src/ai/gt3V2EliteQualification.js';
import { prepareCompetitiveLine } from '../src/ai/gt3V2RacingLine.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { INTERLAGOS_HANDLING_CORNERS } from '../src/lab/handlingScenarios.js';
import { labGrid, LAB_TRACKS } from '../src/lab/session.js';
import { createV2RaceRuntime } from '../src/lab/v2Race.js';
import { stableSerialize } from '../src/ml/lineage/baselineManifest.js';
import { V2_CALIBRATED as parameters } from '../src/physics/v2Calibration.js';
import { BODY_LENGTH_M, BODY_WIDTH_M } from '../src/physics/v2CollisionGeometry.js';
import { clamp } from '../src/physics/v2Forces.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';

function referenceDriver(line, tuning) {
  let integral = 0;
  return (pose, sM) => {
    const speedMps = Math.hypot(pose.vxMps, pose.vyMps);
    const here = line.sample(sM);
    const advance = 2.0 + speedMps * tuning.preview;
    const ahead = line.sample(sM + advance);
    const lateralError = (pose.xM - here.xM) * -Math.sin(here.angle) + (pose.yM - here.yM) * Math.cos(here.angle);
    const heading = speedMps > 3 ? Math.atan2(pose.vyMps, pose.vxMps) : pose.yawRad;
    const courseError = angleDelta(here.angle, heading);
    const slip = angleDelta(heading, pose.yawRad);
    const wheelbaseM = parameters.cgToFrontM + parameters.cgToRearM;
    const steerRad = Math.atan(wheelbaseM * ahead.curvature) + .85 * courseError
      - Math.atan2(1.13 * lateralError, speedMps + 5) + .58 * slip
      + .095 * (ahead.curvature * speedMps - pose.yawRateRadS);
    const cap = Math.min(line.speedAt(sM), line.speedAt(sM + speedMps * tuning.braking));
    const targetMps = cap * clamp(1 - .055 * Math.max(0, Math.abs(lateralError) - 1.0), .70, 1);
    const error = targetMps - speedMps;
    integral = clamp(integral + error / 60, -1.25, 1.25);
    const demand = .075 + .00009 * speedMps ** 2 + .44 * error + .15 * integral;
    return {
      targetMps, errorM: lateralError, reason: cap < line.speedAt(sM) - .15 ? 'reference-preview' : 'reference-profile',
      action: { steer: clamp(steerRad / parameters.maxSteerRad, -1, 1),
        brake: clamp(-demand * .76, 0, 1), throttle: clamp(demand, 0, 1) }
    };
  };
}

function clearance(track, pose) {
  const c = Math.cos(pose.yawRad), s = Math.sin(pose.yawRad);
  const edges = [];
  for (const x of [-BODY_LENGTH_M / 2, BODY_LENGTH_M / 2]) for (const y of [-BODY_WIDTH_M / 2, BODY_WIDTH_M / 2]) {
    const dM = track.project({ xM: pose.xM + x * c - y * s, yM: pose.yM + x * s + y * c }).lateralM;
    edges.push(track.leftM - dM, track.rightM + dM);
  }
  return Math.min(...edges);
}

const curvatureOf = (a, b, c) => {
  const u = { x: b.xM - a.xM, y: b.yM - a.yM };
  const v = { x: c.xM - b.xM, y: c.yM - b.yM };
  const chord = Math.hypot(u.x + v.x, u.y + v.y);
  return 2 * (u.x * v.y - u.y * v.x) / Math.max(1e-9, Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y) * chord);
};

export function runTrial({ name, wet, variant = 'qualified', seed = 17, pilotId, laps = 1, trace = false }) {
  const track = createV2TrackGeometry(prepareLabCircuit(LAB_TRACKS[name]).descriptor);
  const route = prepareV2Route(track, wet);
  const entrant = { ...labGrid(1, seed)[0], pilotId };
  const qualified = eliteQualificationFor(track, wet);
  const tuning = {
    reference: { preview: .13, braking: .30, utilization: qualified.utilization },
    referenceConservative: { preview: .19, braking: .36, utilization: Math.min(.76, qualified.utilization) },
    referenceMargin: { preview: .19, braking: .39, utilization: .68 },
    referenceFast: { preview: .16, braking: .27, utilization: Math.min(.84, qualified.utilization + .03) }
  }[variant];
  const independentLine = tuning ? prepareCompetitiveLine(route, parameters, { ...qualified, utilization: tuning.utilization }) : null;
  if (tuning && !independentLine) throw Error('Reference line did not certify');
  const driver = tuning && referenceDriver(independentLine, tuning);
  const samples = [];
  const initial = route.sample(entrant.sM, entrant.offsetM);
  const collect = (ego, tick, action, target, reason, lineError) => {
    if (!trace || tick % 6 !== 0 || ego.finished) return;
    const measured = race.telemetry(entrant.id);
    const pose = race.world.pose(entrant.id);
    const { sM, lateralM, speedKmh, tires, accelerationBody, steerRad, surfaces, betaRad } = measured;
    const line = race.racingLine ?? independentLine;
    const targetLine = line.sample(sM);
    const center = route.sample(sM);
    samples.push({ tick, sM, xM: pose.xM, yM: pose.yM, lateralM, speedKmh, targetKmh: target * 3.6,
      referenceKmh: line.speedAt(sM) * 3.6, localLimitKmh: line.limitAt(sM) * 3.6, action, reason, lineError, surfaces,
      clearanceM: clearance(track, pose), tires, accelerationBody, steerRad, betaRad,
      center: { xM: center.xM, yM: center.yM, curvature: curvatureOf(route.sample(sM - 5), center, route.sample(sM + 5)) },
      planned: { xM: targetLine.xM, yM: targetLine.yM, offsetM: targetLine.offsetM, curvature: targetLine.curvature } });
  };
  const race = createV2RaceRuntime({
    track, route, wet, laps, entrants: [entrant], calibration: parameters,
    competitive: tuning ? undefined : { stabilized: true, ...(variant === 'qualified' && { qualification: true }),
      ...(variant === 'center' && { kind: 'center' }) },
    externalControlKind: 'diagnostic',
    externalControls: driver ? (id, tick) => {
      const pose = race.world.pose(id);
      const command = driver(pose, track.project(pose).sM);
      collect({}, tick, command.action, command.targetMps, command.reason, command.errorM);
      return command.action;
    } : undefined,
    onControl: trace ? ({ tick, ego, action, plan, lineError }) => collect(ego, tick, action, plan.speedMps, plan.reason, lineError) : undefined
  });
  while (!race.finished && race.world.tick < laps * 21600) race.step();
  const { drivers: [result], metrics } = race.snapshot();
  const { offTicks, projectionJumps, maxBetaRad } = result.statistics;
  const clean = result.laps.length === laps && !offTicks && !projectionJumps && !metrics.contacts && !metrics.overlaps && maxBetaRad < .30;
  for (let i = 1; i < samples.length - 1; i++) {
    const row = samples[i];
    row.executedCurvature = curvatureOf(samples[i - 1], row, samples[i + 1]);
  }
  return { name, wet, variant, seed, pilotId, initial, clean, laps: result.laps, sectors: result.sectors,
    offTicks, projectionJumps, maxBetaRad, contacts: metrics.contacts, overlaps: metrics.overlaps,
    hash: createHash('sha256').update(stableSerialize(race.hashState())).digest('hex'),
    ...(trace && { samples, corners: INTERLAGOS_HANDLING_CORNERS }) };
}

if (import.meta.main) {
  const [output, raw = '{}'] = process.argv.slice(2);
  if (!output) throw Error('Provide a new benchmark JSON path');
  const { names = Object.keys(LAB_TRACKS), variants = ['qualified', 'reference', 'referenceConservative', 'referenceFast'],
    laps = 2, seeds = [17], pilots = [undefined], trace = false } = JSON.parse(raw);
  const results = [];
  for (const name of names) for (const wet of [false, true]) for (const variant of variants) {
    for (let i = 0; i < seeds.length; i++) {
      const row = runTrial({ name, wet, variant, laps, seed: seeds[i], pilotId: pilots[i], trace });
      const { clean, laps: lapTimes, offTicks, maxBetaRad, projectionJumps } = row;
      console.log(JSON.stringify({ name, wet, variant, seed: seeds[i], clean, lapTimes, offTicks, maxBetaRad, projectionJumps }));
      results.push(row);
    }
  }
  writeFileSync(output, JSON.stringify({ results }) + '\n', { flag: 'wx' });
}

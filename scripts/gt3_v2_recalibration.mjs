import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { stableSerialize } from '../src/ml/lineage/baselineManifest.js';
import { prepareV2Route } from '../src/ai/gt3V2Driver.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { createPrecisionSteering } from '../src/lab/precisionSteering.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { createV2Calibration, ENGINE_POWER_ANCHOR_W, peakCrankPower, V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { GT3_V2 as p } from '../src/physics/v2Parameters.js';
import { advanceV2Substep, beginV2Tick, bodyVelocity, createV2Vehicle, finishV2Tick, moveV2Pose, stepV2, v2WheelLocations } from '../src/physics/v2Vehicle.js';
import { accelerationTrial, brakingTrial, oversteerTrial } from './gt3_physics_v2_trials.js';

const { values } = parseArgs({ options: {
  protocol: { type: 'string' }, capture: { type: 'string' }, states: { type: 'string' }, reference: { type: 'string' },
  combinations: { type: 'string' }, out: { type: 'string' }
} });
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const sha256 = value => createHash('sha256').update(value).digest('hex');
const protocol = await read(values.protocol);
const captureBytes = await readFile(values.capture);
assert.equal(sha256(captureBytes), protocol.captureSha256);
const capture = JSON.parse(captureBytes);
const { integritySha256, ...payload } = capture;
assert.equal(sha256(stableSerialize(payload)), integritySha256);
const source = await read(values.reference);
assert.equal(source.exact.hash, capture.finalStateSha256);
const recorded = new Map(source.source.rows.map(row => [row.tick, row]));
const states = new Map(await read(values.states));
const variants = [['historical', {}], ...protocol.screening];
if (values.combinations) {
  const combinations = await read(values.combinations);
  assert(combinations.length <= protocol.combinationBudget);
  variants.push(...combinations);
}
assert.equal(new Set(variants.map(([id]) => id)).size, variants.length);
const track = createV2TrackGeometry(prepareLabCircuit(21).descriptor);
const degrees = 180 / Math.PI;
const torqueScale = ENGINE_POWER_ANCHOR_W / peakCrankPower(p).watts;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (a, b) => Math.hypot(a.xM - b.xM, a.yM - b.yM);
let tapeIndex = 0;
const tape = Array.from({ length: capture.tick }, (_, tick) => {
  if (capture.humanCommands[tapeIndex + 1]?.tick === tick) tapeIndex++;
  return capture.humanCommands[tapeIndex];
});

function advance(car, action, wet) {
  let telemetry;
  const frame = beginV2Tick(action, { onSubstep: row => { telemetry = row; } });
  let surfaces;
  for (let substep = 0; substep < frame.substeps; substep++) {
    surfaces = v2WheelLocations(car).map(track.sample);
    advanceV2Substep(car, frame, surfaces, wet, true);
    moveV2Pose(car, frame.dt);
  }
  const physics = finishV2Tick(car, frame);
  const body = bodyVelocity(car);
  const position = track.project(car);
  const utilization = telemetry.tires.map(tire => {
    return Math.hypot(tire.longN / (tire.peakLongN || 1), tire.latN / (tire.peakLatN || 1));
  });
  return { position, body, telemetry, physics, utilization,
    off: surfaces.some(surface => surface.id !== 'TARMAC' && surface.id !== 'KERB') };
}

function metrics(rows) {
  const moving = rows.filter(row => row.speedKmh >= protocol.movingKmh);
  const peak = moving.reduce((best, row) => Math.abs(row.betaDeg) > Math.abs(best.betaDeg) ? row : best, { betaDeg: 0, index: -1 });
  const recover = moving.find(row => row.index > peak.index && rows.slice(row.index, row.index + protocol.recoveryHoldTicks).length === protocol.recoveryHoldTicks
    && rows.slice(row.index, row.index + protocol.recoveryHoldTicks).every(tick => Math.abs(tick.betaDeg) <= protocol.recoveryDeg));
  return { betaPeakDeg: Math.abs(peak.betaDeg), yawPeakRadS: Math.max(...rows.map(row => Math.abs(row.yawRadS))),
    recoveryS: recover ? (recover.index - peak.index) / 60 : null,
    peakLateralM: Math.max(...rows.map(row => Math.abs(row.lateralM))),
    rmsLateralM: Math.sqrt(rows.reduce((sum, row) => sum + row.lateralM ** 2, 0) / rows.length),
    meanSpeedKmh: rows.reduce((sum, row) => sum + row.speedKmh, 0) / rows.length,
    minSpeedKmh: Math.min(...rows.map(row => row.speedKmh)), exitKmh: rows.at(-1).speedKmh,
    offTicks: rows.filter(row => row.off).length,
    saturationTicks: rows.filter(row => row.utilization.some(value => value >= 0.97)).length };
}

function drive({ id, car, wet, ticks, controls, stop, referenceTick }) {
  const rows = [];
  let maxReferenceErrorM = 0;
  for (let index = 0; index < ticks; index++) {
    const action = controls(index, car);
    const { position, body, telemetry, physics, utilization, off } = advance(car, action, wet);
    if (referenceTick !== undefined) {
      const expected = recorded.get(referenceTick + index + 1);
      assert(expected);
      maxReferenceErrorM = Math.max(maxReferenceErrorM, distance(car, expected));
    }
    rows.push({ index, sM: position.sM, xM: car.xM, yM: car.yM, lateralM: position.lateralM,
      speedKmh: physics.speedMps * 3.6, betaDeg: Math.atan2(body.latMps, body.longMps) * degrees,
      yawRadS: car.yawRateRadS, yawMomentNm: telemetry.momentNm, steerRad: car.steerRad, request: action.steer,
      utilization, off, abs: physics.absActive, tc: physics.tcActive });
    if (stop && position.sM >= stop && position.sM - stop < 50) break;
  }
  const completed = stop ? rows.at(-1).sM >= stop && rows.at(-1).sM - stop < 50 : null;
  return { id, wet, completed, maxReferenceErrorM, ...metrics(rows), rows };
}

function closedLoop(route, wet, speedTargetKmh, discrete, offsetM) {
  const keyboard = createPrecisionSteering();
  let direction = 0;
  return (tick, car) => {
    const speed = Math.hypot(car.vxMps, car.vyMps);
    const position = track.project(car);
    const look = clamp(4 + speed * 0.32, 6, 19);
    const target = route.sample(position.sM + look, offsetM);
    const heading = speed > 2 ? Math.atan2(car.vyMps, car.vxMps) : car.yawRad;
    const beta = Math.atan2(Math.sin(heading - car.yawRad), Math.cos(heading - car.yawRad));
    const bearing = Math.atan2(target.yM - car.yM, target.xM - car.xM) - heading;
    const curvature = 2 * Math.sin(bearing) / Math.max(2, distance(car, target));
    const requested = (Math.atan((p.cgToFrontM + p.cgToRearM) * curvature) + 0.65 * beta
      + 0.16 * (speed * curvature - car.yawRateRadS)) / p.maxSteerRad;
    if (tick % protocol.keyboardHoldTicks === 0) direction = Math.abs(requested) < 0.012 ? 0 : Math.sign(requested);
    const { latMps, longMps } = bodyVelocity(car);
    const steer = discrete ? keyboard.at(tick, direction, { wet, speedMps: speed, yawRateRadS: car.yawRateRadS,
      frontFlowRad: Math.atan2(latMps + p.cgToFrontM * car.yawRateRadS, Math.max(2, Math.abs(longMps))) }) : clamp(requested, -1, 1);
    const speedError = speedTargetKmh / 3.6 - speed;
    return { steer, throttle: clamp(0.08 + 0.20 * speedError, 0, 1), brake: clamp(-0.25 * (speedError + 0.3), 0, 1) };
  };
}

function endurance(wet, calibration) {
  const car = createV2Vehicle({ speedMps: 50 }, calibration);
  const start = performance.now();
  let frame;
  for (let tick = 0; tick < 3600; tick++) frame = stepV2(car, { steer: 0, throttle: 1, brake: 0 }, { wet });
  return { kmh: frame.speedMps * 3.6, wallMs: performance.now() - start };
}

const results = [];
for (const [id, overrides] of variants) {
  const calibration = id === 'historical' ? V2_CALIBRATED : createV2Calibration({ torqueScale, ...overrides });
  const fixed = [], feedback = [], envelope = [];
  const startMs = performance.now();
  for (const wet of [false, true]) {
    for (const [name, start, end] of protocol.incidents) {
      const car = Object.assign(createV2Vehicle({}, calibration), structuredClone(states.get(start)));
      const experiment = drive({ id: name, car, wet, ticks: end - start, controls: tick => tape[start + tick],
        referenceTick: id === 'historical' && !wet ? start : undefined });
      if (id === 'historical' && !wet) assert(experiment.maxReferenceErrorM <= 1e-5);
      fixed.push(experiment);
    }
    const route = prepareV2Route(track, wet);
    for (const [name, start, stop, dryKmh, wetKmh, offsetM] of protocol.sections) {
      for (const discrete of [false, true]) {
        const targetKmh = wet ? wetKmh : dryKmh;
        const point = route.sample(start, offsetM);
        const car = createV2Vehicle({ xM: point.xM, yM: point.yM,
          yawRad: point.angle, speedMps: targetKmh / 3.6 }, calibration);
        feedback.push(drive({ id: name + (discrete ? '-keyboard' : '-analog'), car, wet, ticks: 720, stop,
          controls: closedLoop(route, wet, targetKmh, discrete, offsetM) }));
      }
    }
    const launch = accelerationTrial(wet, true, 8, calibration);
    const stop = brakingTrial(160, wet, true, 8, calibration);
    const recovery = oversteerTrial(wet, true, calibration);
    envelope.push({ wet, intermediateS: launch.t200S - launch.t100S, stopM: stop.stop?.distanceM ?? null,
      recoveryS: recovery.firstBelowThresholdS, recoveryPeakDeg: recovery.peakSlipRad * degrees, terminal: endurance(wet, calibration) });
  }
  const keepTrace = id === 'historical' || Boolean(values.combinations);
  const trim = ({ rows, ...summary }) => keepTrace ? { ...summary, rows } : summary;
  results.push({ id, overrides, calibrationSha256: sha256(stableSerialize(calibration)), fixed: fixed.map(trim),
    feedback: feedback.map(trim), envelope, wallMs: performance.now() - startMs });
  console.log(id, 'dry peaks', fixed.filter(row => !row.wet).map(row => row.betaPeakDeg.toFixed(1)).join('/'),
    'feedback clean', feedback.filter(row => row.completed && row.offTicks === 0).length);
}
await writeFile(values.out, JSON.stringify({ protocol, results }) + '\n', { flag: 'wx' });

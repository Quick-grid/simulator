import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { prepareV2Route } from '../src/ai/gt3V2Driver.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { createPrecisionSteering } from '../src/lab/precisionSteering.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { GT3_V2 as p, GRAVITY_MPS2 as g } from '../src/physics/v2Parameters.js';
import { aerodynamicForces, clamp, normalLoads, tireForces } from '../src/physics/v2Forces.js';
import { createV2Calibration, ENGINE_POWER_ANCHOR_W, peakCrankPower, V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { advanceV2Substep, beginV2Tick, bodyVelocity, createV2Vehicle, finishV2Tick, kineticEnergyJ, moveV2Pose, v2WheelLocations } from '../src/physics/v2Vehicle.js';
import { stableSerialize } from '../src/ml/lineage/baselineManifest.js';
import { accelerationTrial, brakingTrial } from './gt3_physics_v2_trials.js';

const { values } = parseArgs({ options: {
  protocol: { type: 'string' }, capture: { type: 'string' }, states: { type: 'string' }, reference: { type: 'string' },
  out: { type: 'string' }, prototype: { type: 'string' }
} });
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const digest = value => createHash('sha256').update(value).digest('hex');
const protocol = await read(values.protocol);
const bytes = await readFile(values.capture);
assert.equal(digest(bytes), protocol.capture.sha256);
const capture = JSON.parse(bytes);
const { integritySha256, ...payload } = capture;
assert.equal(digest(stableSerialize(payload)), integritySha256);
const reference = await read(values.reference);
assert.equal(reference.exact.hash, capture.finalStateSha256);
const saved = new Map(await read(values.states));
const positions = new Map(reference.source.rows.map(row => [row.tick, row]));
const variants = [{ id: 'historical' }];
if (values.prototype) {
  const module = new URL(values.prototype, import.meta.url);
  const { prototype } = await import(module.href);
  variants.push({ ...prototype, sourceSha256: digest(await readFile(module)) });
}
const degrees = 180 / Math.PI;
const track = createV2TrackGeometry(prepareLabCircuit(21).descriptor);
const routes = [prepareV2Route(track, false), prepareV2Route(track, true)];
const asphalt = ['TARMAC', 'TARMAC', 'TARMAC', 'TARMAC'];
const action = (steer = 0, throttle = 0, brake = 0) => ({ steer, throttle, brake });
const torqueScale = ENGINE_POWER_ANCHOR_W / peakCrankPower(p).watts;
const coastCalibration = createV2Calibration({ torqueScale, engineBrakeNm: 0 });
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const contactPoints = [[p.cgToFrontM, p.frontTrackM / 2], [p.cgToFrontM, -p.frontTrackM / 2],
  [-p.cgToRearM, p.rearTrackM / 2], [-p.cgToRearM, -p.rearTrackM / 2]];
const tape = [];
for (let tick = 0, i = 0; tick < capture.tick; tick++) {
  if (capture.humanCommands[i + 1]?.tick === tick) i++;
  tape.push(capture.humanCommands[i]);
}

function simulate({ car, variant, ticks, substeps, wet, control, road, finish, expectedTick, passive = false, fixedSurface = false }) {
  const rows = [];
  let offTicks = 0, saturatedTicks = 0, maxPositionErrorM = 0, oppositeWorkJ = 0, energyGainJ = 0;
  let momentErrorNm = 0, loadErrorN = 0, forceErrorN = 0, maxEllipseUse = 0;
  let suppressedTicks = 0, gripBoundTicks = 0;
  let suppressedWheels = [0, 0, 0, 0], restored = 0;
  for (let i = 0; i < ticks; i++) {
    const cmd = control(i, car);
    let sample, suppressed = false, bounded = false;
    const frame = beginV2Tick(cmd, { substeps: Math.min(substeps, 16), onSubstep: row => { sample = row; } });
    frame.dt = 1 / (60 * substeps);
    frame.substeps = substeps;
    let surfaces;
    for (let j = 0; j < substeps; j++) {
      surfaces = road && !fixedSurface ? v2WheelLocations(car).map(track.sample) : asphalt;
      const before = passive && kineticEnergyJ(car);
      restored += variant.prepare?.(car, frame.controls, frame.dt) ?? 0;
      advanceV2Substep(car, frame, surfaces, wet, true);
      if (passive) energyGainJ += Math.max(0, kineticEnergyJ(car) - before);
      const total = sample.tires.reduce((out, tire, wheel) => {
        const { longN, latN, targetLongN, targetLatN, vMps, peakLongN, peakLatN, steerRad } = tire;
        const cos = Math.cos(steerRad), sin = Math.sin(steerRad);
        maxEllipseUse = Math.max(maxEllipseUse, Math.hypot(longN / (peakLongN || 1), latN / (peakLatN || 1)));
        oppositeWorkJ += Math.max(0, latN * vMps) * frame.dt;
        if (Math.abs(targetLatN) > 50 && targetLatN * vMps > 0 && latN === 0) {
          suppressed = true;
          suppressedWheels[wheel]++;
        }
        bounded ||= Math.abs(longN - targetLongN) > 50 || (targetLatN * vMps <= 0 && Math.abs(latN - targetLatN) > 50);
        const fx = cos * longN - sin * latN, fy = sin * longN + cos * latN;
        const [x, y] = contactPoints[wheel];
        return [out[0] + tire.normalN, out[1] + x * fy - y * fx, out[2] + fx, out[3] + fy,
          out[4] + tire.normalN * (typeof surfaces[wheel] === 'string' ? 0.014 : surfaces[wheel].rollingCoefficient)];
      }, [0, 0, 0, 0, 0]);
      loadErrorN = Math.max(loadErrorN, Math.abs(total[0] - (p.massKg * g + sample.downforceN)));
      momentErrorNm = Math.max(momentErrorNm, Math.abs(total[1] - sample.momentNm));
      const speed = Math.hypot(sample.longMps, sample.latMps);
      const resistance = speed === 0 ? 0 : Math.min(sample.dragN + total[4], p.massKg * speed / frame.dt);
      const ux = speed === 0 ? 0 : sample.longMps / speed, uy = speed === 0 ? 0 : sample.latMps / speed;
      forceErrorN = Math.max(forceErrorN, Math.hypot(total[2] - resistance * ux - p.massKg * sample.ax,
        total[3] - resistance * uy - p.massKg * sample.ay));
      moveV2Pose(car, frame.dt);
    }
    const physical = finishV2Tick(car, frame);
    const body = bodyVelocity(car);
    const pos = road ? track.project(car) : { lateralM: car.yM };
    const speed = physical.speedMps * 3.6;
    const beta = Math.atan2(body.latMps, body.longMps) * degrees;
    const off = surfaces.some(s => typeof s !== 'string' && !['TARMAC', 'KERB'].includes(s.id));
    const tireUse = sample.tires.map(t => Math.hypot(t.longN / (t.peakLongN || 1), t.latN / (t.peakLatN || 1)));
    offTicks += Number(off);
    saturatedTicks += Number(Math.max(...tireUse) >= 0.97);
    suppressedTicks += Number(suppressed);
    gripBoundTicks += Number(bounded);
    rows.push({ tick: i + 1, sM: pos.sM, x: car.xM, y: car.yM, lateralM: pos.lateralM, beta, speed,
      steer: car.steerRad, request: cmd.steer, throttle: cmd.throttle, brake: cmd.brake, yaw: car.yawRateRadS,
      moment: sample.momentNm, ax: physical.ax, ay: physical.ay, off, caps: suppressed, tireUse,
      tires: sample.tires.map(t => [t.normalN, t.longN, t.latN, t.slipRatio, t.slipAngleRad, t.relaxedSlipAngleRad, t.vMps, t.targetLatN]) });
    if (expectedTick !== undefined) {
      const expected = positions.get(expectedTick + i + 1);
      assert(expected);
      maxPositionErrorM = Math.max(maxPositionErrorM, Math.hypot(car.xM - expected.xM, car.yM - expected.yM));
    }
    if (finish?.(pos)) break;
  }
  const peak = rows.reduce((a, b) => b.speed >= 18 && Math.abs(b.beta) > Math.abs(a.beta) ? b : a, { tick: 0, beta: 0 });
  const recovered = Math.abs(peak.beta) > 6 && rows.find(r => r.tick > peak.tick && rows.slice(r.tick - 1, r.tick + 17).length === 18
    && rows.slice(r.tick - 1, r.tick + 17).every(t => Math.abs(t.beta) <= 6));
  assert(maxEllipseUse <= 1 + 1e-12 && oppositeWorkJ === 0 && loadErrorN < 1e-8 && forceErrorN < 1e-8 && momentErrorNm < 1e-8);
  return { rows, peakBetaDeg: Math.abs(peak.beta), recoveryS: recovered ? (recovered.tick - peak.tick) / 60 : null,
    meanSpeed: rows.reduce((sum, r) => sum + r.speed, 0) / rows.length, peakYaw: Math.max(...rows.map(r => Math.abs(r.yaw))),
    rmsLine: Math.sqrt(rows.reduce((sum, r) => sum + r.lateralM ** 2, 0) / rows.length), offTicks, saturatedTicks,
    suppressedTicks, suppressedWheels, gripBoundTicks, restored, maxPositionErrorM, energyGainJ, maxEllipseUse, loadErrorN, forceErrorN, momentErrorNm };
}

function sectionController(wet, speedTarget, discrete) {
  const keyboard = createPrecisionSteering();
  let direction = 0;
  return (tick, car) => {
    const speed = Math.hypot(car.vxMps, car.vyMps);
    const position = track.project(car);
    const point = routes[Number(wet)].sample(position.sM + clamp(5 + speed * 0.38, 7, 22));
    const heading = Math.atan2(car.vyMps, car.vxMps);
    const bearing = Math.atan2(point.yM - car.yM, point.xM - car.xM) - heading;
    const curvature = 2 * Math.sin(bearing) / Math.max(2, Math.hypot(point.xM - car.xM, point.yM - car.yM));
    const requested = (Math.atan((p.cgToFrontM + p.cgToRearM) * curvature) + 0.65 * wrap(heading - car.yawRad)
      + 0.16 * (speed * curvature - car.yawRateRadS)) / p.maxSteerRad;
    if (tick % 6 === 0) direction = Math.abs(requested) < 0.012 ? 0 : Math.sign(requested);
    const body = bodyVelocity(car);
    const steer = discrete ? keyboard.at(tick, direction, { wet, speedMps: speed, yawRateRadS: car.yawRateRadS,
      frontFlowRad: Math.atan2(body.latMps + p.cgToFrontM * car.yawRateRadS, Math.max(2, Math.abs(body.longMps))) }) : requested;
    const error = speedTarget - speed;
    return action(steer, clamp(0.08 + 0.2 * error, 0, 1), clamp(-0.25 * (error + 0.3), 0, 1));
  };
}

const corner = (t, steer, throttle) => action(t >= 30 ? steer : 0, throttle);
const cases = [
  ['step', { speedMps: 28 }, t => corner(t, 0.11, 0.16)],
  ['sine', { speedMps: 27 }, t => action(0.13 * Math.sin(2 * Math.PI * t / 78), 0.16)],
  ['reversal', { speedMps: 29 }, t => action(t < 25 ? 0 : t < 95 ? 0.16 : t < 160 ? -0.20 : 0, 0.17)],
  ['lift-off', { speedMps: 30 }, t => corner(t, 0.17, t < 105 ? 0.56 : 0)],
  ['power', { speedMps: 15 }, t => corner(t, 0.30, t < 95 ? 0.20 : 1)],
  ['trail-brake', { speedMps: 34 }, t => action(t < 36 ? 0 : 0.16, 0, t >= 20 && t < 120 ? (120 - t) / 150 : 0)],
  ['countersteer', { speedMps: 26, lateralMps: 5.5, yawRateRadS: 0.65 }, (t, car) => {
    const b = bodyVelocity(car);
    return action(clamp(0.9 * Math.atan2(b.latMps, b.longMps) - 0.40 * car.yawRateRadS, -0.35, 0.35), 0.10);
  }],
  ['near-zero-passive', { speedMps: 0.12, lateralMps: 0.3, yawRateRadS: 0.4 }, () => action()],
  ['large-slip-passive', { speedMps: -2, lateralMps: 13, yawRateRadS: 1.1 }, () => action()]
];

function circleController(wet) {
  const targetSpeed = wet ? 19.5 : 23, radius = 80;
  return (_tick, car) => {
    const angle = Math.atan2(car.xM, radius - car.yM), look = 11 / radius;
    const targetX = radius * Math.sin(angle + look), targetY = radius * (1 - Math.cos(angle + look));
    const distance = Math.hypot(targetX - car.xM, targetY - car.yM);
    const velocityHeading = Math.atan2(car.vyMps, car.vxMps);
    const k = 2 * Math.sin(Math.atan2(targetY - car.yM, targetX - car.xM) - velocityHeading) / distance;
    const error = targetSpeed - Math.hypot(car.vxMps, car.vyMps);
    return action((Math.atan(2.75 * k) + 0.7 * wrap(velocityHeading - car.yawRad)) / p.maxSteerRad,
      clamp(0.08 + 0.2 * error, 0, 1), clamp(-0.25 * (error + 0.3), 0, 1));
  };
}

const compact = ({ rows, ...metrics }, keep) => {
  const last = rows.at(-1);
  return { ...metrics, last, ...(keep && { rows }) };
};
const result = { protocolSha256: digest(await readFile(values.protocol)), captureSha256: digest(bytes), trackLengthM: track.lengthM,
  baselineCalibrationSha256: digest(stableSerialize(V2_CALIBRATED)), runs: [], capture: [], holdout: [], envelope: [], tireGrid: [] };
for (const variant of variants) {
  for (const wet of [false, true]) {
    const resolutions = variant.prepare ? [8, 32, 64] : protocol.discovery.substeps;
    for (const substeps of resolutions) {
      for (const [id, initial, control] of cases) {
        const passive = id.endsWith('-passive');
        const car = createV2Vehicle(initial, passive ? coastCalibration : V2_CALIBRATED);
        const run = simulate({ car, variant, ticks: 225, substeps, wet, control, passive });
        assert(run.energyGainJ < 1e-8);
        if (id === 'countersteer' && substeps === 8) {
          const duplicate = createV2Vehicle(initial, V2_CALIBRATED);
          assert.deepEqual(simulate({ car: duplicate, variant, ticks: 225, substeps, wet, control }), run);
        }
        result.runs.push({ id, variant: variant.id, wet, substeps, ...compact(run, substeps === 8) });
      }
      const circle = simulate({ car: createV2Vehicle({ speedMps: wet ? 19.5 : 23 }, V2_CALIBRATED), variant, ticks: 480,
        substeps, wet, control: circleController(wet) });
      const steady = circle.rows.slice(-120);
      const [meanRadius, meanLateralG] = steady.reduce(([radius, lateral], r) =>
        [radius + Math.hypot(r.x, 80 - r.y) / steady.length, lateral + r.ay / (g * steady.length)], [0, 0]);
      result.runs.push({ id: 'circle', variant: variant.id, wet, substeps, meanRadius, meanLateralG, ...compact(circle, substeps === 8) });
      for (const [id, start, end] of protocol.capture.windows) {
        const car = Object.assign(createV2Vehicle({}, V2_CALIBRATED), structuredClone(saved.get(start)));
        const expectedTick = variant.prepare || wet || substeps !== 8 ? undefined : start;
        const run = simulate({ car, variant, substeps, wet, ticks: end - start, road: true, expectedTick, control: i => tape[start + i] });
        if (expectedTick !== undefined) assert(run.maxPositionErrorM <= protocol.capture.maximumHistoricalReferencePositionErrorM);
        result.capture.push({ id, variant: variant.id, wet, substeps, ...compact(run, substeps === 8) });
      }
    }
    for (const [id, start, end, drySpeed, wetSpeed] of protocol.holdout) for (const discrete of [false, true]) {
      const targetSpeed = (wet ? wetSpeed : drySpeed) / 3.6;
      const point = routes[Number(wet)].sample(start);
      const car = createV2Vehicle({ xM: point.xM, yM: point.yM, yawRad: point.angle, speedMps: targetSpeed }, V2_CALIBRATED);
      const finish = pos => pos.sM >= end && pos.sM < end + 40;
      const run = simulate({ car, variant, wet, substeps: 8, ticks: 720, road: true, finish, control: sectionController(wet, targetSpeed, discrete) });
      result.holdout.push({ id, variant: variant.id, wet, discrete, completed: finish(run.rows.at(-1)), ...compact(run, false) });
    }
    // In straight symmetric motion the prototype has no lateral state to project.
    const launch = accelerationTrial(wet, true, 8, V2_CALIBRATED);
    const braking = brakingTrial(160, wet, true, 8, V2_CALIBRATED);
    const straight = simulate({ car: createV2Vehicle({ speedMps: 50 }, V2_CALIBRATED), variant,
      wet, substeps: 8, ticks: 3600, control: () => action(0, 1) });
    assert.equal(straight.restored, 0);
    result.envelope.push({ variant: variant.id, wet, from100To200S: launch.t200S - launch.t100S,
      stop160M: braking.stop.distanceM, terminalKmh: straight.rows.at(-1).speed });
  }
}
for (const wet of [false, true]) for (const normalLoadN of [800, 1600, 3200, 4800, 6400]) {
  for (let i = 0; i <= 36; i++) for (let j = 0; j <= 32; j++) {
    const slipAngleRad = i / degrees, slipRatio = j / 100;
    const args = { normalLoadN, slipAngleRad, slipRatio, wet };
    const t = tireForces(args, V2_CALIBRATED);
    const mirror = tireForces({ ...args, slipAngleRad: -slipAngleRad, slipRatio: -slipRatio }, V2_CALIBRATED);
    assert.equal(t.latN + mirror.latN, 0);
    assert.equal(t.longN + mirror.longN, 0);
    result.tireGrid.push({ wet, normalLoadN, slipAngleDeg: i, slipRatio, ...t });
  }
}
result.aero = [0, 100, 150, 200, 250].map(kmh => ({ kmh, ...aerodynamicForces(kmh / 3.6, V2_CALIBRATED) }));
result.loads = { staticN: normalLoads(0, 0, 0), highCombinedN: normalLoads(-1.4 * g, g, result.aero[3].downforceN) };
const [, bStart, bEnd] = protocol.capture.windows.find(window => window[0] === 'B');
result.surfaceIsolationB = [8, 32, 64].map(substeps => {
  const car = Object.assign(createV2Vehicle({}, V2_CALIBRATED), structuredClone(saved.get(bStart)));
  return { substeps, ...compact(simulate({ car, variant: variants[0], ticks: bEnd - bStart, road: true, fixedSurface: true,
    substeps, wet: false, control: i => tape[bStart + i] }), false) };
});
if (variants.length > 1) result.experimental = {
  id: variants[1].id, sourceSha256: variants[1].sourceSha256, supportsTraining: false,
  fingerprint: digest(stableSerialize({ id: variants[1].id, sourceSha256: variants[1].sourceSha256,
    calibrationSha256: result.baselineCalibrationSha256, tickHz: 60, substeps: 8, worldContact: true }))
};
await writeFile(values.out, JSON.stringify(result), { flag: 'wx' });

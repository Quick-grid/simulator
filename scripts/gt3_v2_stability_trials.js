import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { Car } from '../src/car.js';
import { MAX_INTERNAL_SPEED } from '../src/constants.js';
import { integrateOfflineCars, state } from '../src/game.js';
import { createPrecisionSteering } from '../src/lab/precisionSteering.js';
import { createV2Calibration, ENGINE_POWER_ANCHOR_W, peakCrankPower, V2_CALIBRATED as p } from '../src/physics/v2Calibration.js';
import { clamp, tireForces } from '../src/physics/v2Forces.js';
import { GRAVITY_MPS2, GT3_V2, PHYSICS_TICK_HZ as HZ } from '../src/physics/v2Parameters.js';
import { advanceV2Substep, beginV2Tick, bodyVelocity, createV2Vehicle, finishV2Tick, moveV2Pose } from '../src/physics/v2Vehicle.js';
import { seededRandom } from './benchmark_gt3_bots.js';
import { RECALIBRATION_PROBE } from '../src/diagnostics/recalibrationProbe.js';

const [filename, mode] = process.argv.slice(2);
const selectedCalibration = mode === '--recalibration-probe' ? RECALIBRATION_PROBE.calibration : p;
const wheelbase = p.cgToFrontM + p.cgToRearM;
const radius = 60;
const recoveryStart = 0.25;
const angle = n => Math.atan2(Math.sin(n), Math.cos(n));
const peak = (rows, key) => Math.max(...rows.map(row => Math.abs(row[key])));
const at = (time, low, high) => time >= low && time < high;
const withoutEngineBrake = createV2Calibration({
  torqueScale: ENGINE_POWER_ANCHOR_W / peakCrankPower(GT3_V2).watts, engineBrakeNm: 0, tcSlip: selectedCalibration.tcSlip
});
const path = Array.from({ length: 1400 }, (_, i) => ({
  x: i - 400, y: 0, z: 0, angle: 0, normalX: 0, normalY: 1,
  slope: 0, segmentLength: 1, cumulativeDistance: i
}));

// A–L are scheduled before running either engine. Track-edge and wall impacts
// are disabled on the pad. H–J share the same imposed lateral/yaw disturbance.
const scenarios = [
  { id: 'A', speed: 0, seconds: 5, keyboard: true },
  { id: 'B', speed: 140, seconds: 2, keyboard: true },
  ...[60, 100, 140, 180].flatMap(speed => [3, 9].map(tapTicks => ({ id: 'C', speed, tapTicks, seconds: 3, keyboard: true }))),
  { id: 'D', speed: 90, seconds: 7, circle: true },
  { id: 'E', speed: 90, seconds: 5, circle: true },
  { id: 'F', speed: 90, seconds: 5, circle: true },
  { id: 'G', speed: 140, seconds: 4, keyboard: true },
  { id: 'H', speed: 95, seconds: 4, disturb: true, keyboard: true },
  { id: 'I', speed: 95, seconds: 4, disturb: true, keyboard: true },
  { id: 'J', speed: 95, seconds: 4, disturb: true, keyboard: true },
  { id: 'K', speed: 70, seconds: 7, circle: true },
  { id: 'K', speed: 90, seconds: 7, circle: true },
  ...[false, true].map(keyboard => ({ id: 'L', speed: 140, seconds: 5, keyboard }))
];

function command(test, tick, car) {
  const time = tick / HZ;
  const { id } = test;
  let digital = 0, steerRad = 0, throttle = 0, brake = 0;
  if (test.circle) {
    const radiusAt = Math.hypot(car.xM, radius - car.yM);
    const tangent = Math.atan2(car.xM, radius - car.yM);
    steerRad = clamp(Math.atan(wheelbase / radius) + 0.45 * angle(tangent - car.yawRad)
      + 0.009 * (radiusAt - radius), -0.18, 0.18) * Math.min(time * 2, 1);
    const speed = Math.hypot(car.vxMps, car.vyMps);
    throttle = clamp(0.08 + 0.18 * (test.speed / 3.6 - speed), 0, 0.55);
  }
  if (id === 'A') throttle = 1;
  if (id === 'B') brake = Number(time >= 0.25);
  if (id === 'C') digital = Number(tick >= 30 && tick < 30 + test.tapTicks);
  if (id === 'E' && time >= 1.75) { throttle = 0; brake = 0.55; }
  if (id === 'F' && time >= 1.75) { throttle = 1; if (time >= 3.2) steerRad = 0; }
  if (id === 'G') digital = Number(at(time, 0.5, 0.65) || at(time, 1, 1.15)) - Number(at(time, 0.75, 0.9));
  if (id === 'H') { throttle = Number(time < 1.25); digital = throttle; }
  if (id === 'I') digital = -Number(at(time, recoveryStart, 0.55));
  if (id === 'L') {
    digital = Number(at(time, 0.5, 0.8)) - Number(at(time, 1.2, 1.5));
    steerRad = digital * 0.022;
  }
  return { digital, steerRad, throttle, brake };
}

function v2Car(initial, test, wet) {
  const car = createV2Vehicle(initial, test.noEngineBrake ? withoutEngineBrake : selectedCalibration);
  const keyboard = createPrecisionSteering();
  let observation, maxLoadErrorN = 0, maxMomentErrorNm = 0, maxYawError = 0;
  return { pose: () => car, step(tick, control) {
    const body = bodyVelocity(car);
    const steer = test.keyboard ? keyboard.at(tick, control.digital, {
      speedMps: Math.hypot(car.vxMps, car.vyMps), wet, yawRateRadS: car.yawRateRadS,
      frontFlowRad: Math.atan2(body.latMps + car.yawRateRadS * p.cgToFrontM, Math.max(2, Math.abs(body.longMps)))
    }) : control.steerRad / p.maxSteerRad;
    const previousRear = car.wheelRadS.slice(2);
    const frame = beginV2Tick({ ...control, steer }, { substeps: test.substeps, onSubstep(sample) {
      observation = sample;
      const load = sample.tires.reduce((sum, tire) => sum + tire.normalN, 0);
      maxLoadErrorN = Math.max(maxLoadErrorN, Math.abs(load - p.massKg * GRAVITY_MPS2 - sample.downforceN));
      const moment = sample.tires.reduce((sum, tire) => sum + tire.momentNm, 0);
      maxMomentErrorNm = Math.max(maxMomentErrorNm, Math.abs(moment - sample.momentNm));
      maxYawError = Math.max(maxYawError, Math.abs(sample.yawRateAfterRadS - sample.yawRateRadS - sample.yawAccelRadS2 * frame.dt));
    } });
    const surfaces = test.rearPatch && tick < 24 ? ['TARMAC', 'TARMAC', 'GRAVEL', 'GRAVEL'] : Array(4).fill('TARMAC');
    for (let i = 0; i < frame.substeps; i++) {
      if (i === frame.substeps - 1) {
        previousRear[0] = car.wheelRadS[2];
        previousRear[1] = car.wheelRadS[3];
      }
      advanceV2Substep(car, frame, surfaces, wet, true);
      moveV2Pose(car, frame.dt);
    }
    const forces = finishV2Tick(car, frame);
    const tires = observation.tires.map(tire => ({ ...tire, utilization: tire.normalN
      ? Math.hypot(tire.longN / tire.peakLongN, tire.latN / tire.peakLatN) : 0 }));
    // In a rolling driven wheel, angular impulse balances drive, brake and the contact force.
    const rearTorqueNm = control.throttle && observation.longMps > 5 && !control.brake
      ? tires.slice(2).map((tire, i) => (car.wheelRadS[i + 2] - previousRear[i]) * p.wheelInertiaKgM2 / frame.dt
        + tire.longN * p.wheelRadiusM) : null;
    return { requestedRad: steer * p.maxSteerRad, appliedRad: car.steerRad, momentNm: observation.momentNm,
      ax: forces.ax, ay: forces.ay, tires, surfaces, rearTorqueNm, gear: car.gear, abs: forces.absActive, tc: forces.tcActive,
      maxLoadErrorN, maxMomentErrorNm, maxYawError };
  } };
}

function v1Run(initial, test, wet, run) {
  const saved = { ...state }, random = Math.random;
  const clock = Object.getOwnPropertyDescriptor(performance, 'now');
  let seconds = 1;
  try {
    Math.random = seededRandom(17);
    Object.defineProperty(performance, 'now', { configurable: true, value: () => 1000 * seconds });
    Object.assign(state, { trackPath: path, totalTrackLength: path.length, selectedTrackData: { trackWidth: 2000 },
      trackCondition: wet ? 'wet' : 'dry', gameMode: 'race', racePhase: 'racing', isPaused: false, firstFinishedCar: true,
      totalLaps: 999, keys: {}, cars: [], particles: [], skidMarks: [], floatingNotices: [], finishedCarsOrder: [] });
    const car = new Car('#fff', 'V1 skidpad', !test.keyboard, 0);
    Object.assign(car, { x: 0, y: 0, angle: 0, vx: initial.speedMps / HZ, vy: initial.lateralMps / HZ,
      yawRate: initial.yawRateRadS / HZ, pathIndex: 400, gear: Math.min(car.maxGear, 1 + Math.floor(test.speed / 50)),
      tyreTemp: wet ? 62 : 92 });
    state.cars = [car];
    let inputs;
    if (!test.keyboard) car.brain.computeInputs = () => inputs;
    const pose = () => ({ xM: car.x, yM: car.y, yawRad: car.angle, vxMps: car.vx * HZ,
      vyMps: car.vy * HZ, yawRateRadS: car.yawRate * HZ });
    return run({ pose, step(tick, control) {
      const before = pose();
      const range = 0.32 - 0.20 * Math.min(1, Math.hypot(car.vx, car.vy) / MAX_INTERNAL_SPEED);
      state.keys = { KeyW: control.throttle === 1, KeyS: control.brake === 1, KeyA: control.digital < 0, KeyD: control.digital > 0 };
      inputs = { steerInput: clamp(control.steerRad / range, -1, 1), throttleInput: control.throttle, brakeInput: control.brake };
      seconds = 1 + (tick + 1) / HZ;
      integrateOfflineCars();
      const after = pose();
      const dx = HZ * (after.vxMps - before.vxMps), dy = HZ * (after.vyMps - before.vyMps);
      const c = Math.cos(before.yawRad), s = Math.sin(before.yawRad);
      return { requestedRad: test.keyboard ? control.digital * range : control.steerRad,
        appliedRad: car.lastSteerInput * range, ax: c * dx + s * dy, ay: -s * dx + c * dy,
        rearSlipProxy: car.rearSlip, tyreTemp: car.tyreTemp, tyreWear: car.tyreWear,
        gear: car.gear, abs: car.absActive, tc: car.tcActive };
    } });
  } finally {
    Math.random = random;
    if (clock) Object.defineProperty(performance, 'now', clock);
    else delete performance.now;
    Object.assign(state, saved);
  }
}

function runCase(test, engine, wet) {
  const severity = test.disturb ? test.severity ?? 1 : 0;
  const initial = { speedMps: test.speed / 3.6, lateralMps: -4 * severity, yawRateRadS: 0.85 * severity };
  const record = vehicle => Array.from({ length: test.seconds * HZ }, (_, tick) => {
    const control = command(test, tick, vehicle.pose());
    const observed = vehicle.step(tick, control);
    const pose = { ...vehicle.pose() }, body = bodyVelocity(pose);
    const speedMps = Math.hypot(pose.vxMps, pose.vyMps);
    return { tick: tick + 1, time: (tick + 1) / HZ, xM: pose.xM, yM: pose.yM, yawRad: pose.yawRad,
      yawRateRadS: pose.yawRateRadS, ...body, speedMps,
      betaRad: speedMps >= 2 && !(test.id === 'B' && body.longMps < 0) ? Math.atan2(body.latMps, body.longMps) : 0,
      pathErrorM: test.circle ? Math.hypot(pose.xM, radius - pose.yM) - radius : pose.yM, control, ...observed };
  });
  const rows = engine === 'V1' ? v1Run(initial, test, wet, record) : record(v2Car(initial, test, wet));
  const initialPath = test.circle ? rows.slice(HZ, Math.round(1.75 * HZ)) : rows;
  const recovery = rows.findIndex((row, i) => row.time >= 0.55 && row.speedMps >= 5 &&
    i + 30 <= rows.length && rows.slice(i, i + 30).every(sample => Math.abs(sample.betaRad) < 0.05 && Math.abs(sample.yawRateRadS) < 0.12));
  const stop = rows.findIndex(row => row.longMps <= 0.5);
  const front = rows.flatMap(row => row.tires?.slice(0, 2) ?? []);
  const rear = rows.flatMap(row => row.tires?.slice(2) ?? []);
  const tail = rows.slice(-HZ);
  const summary = {
    finalKmh: rows.at(-1).speedMps * 3.6, yawPeak: peak(rows, 'yawRateRadS'), betaPeak: peak(rows, 'betaRad'),
    ayPeak: peak(rows, 'ay'), axPeak: peak(rows, 'ax'), steerPeak: peak(rows, 'appliedRad'),
    pathErrorPeak: peak(rows, 'pathErrorM'), spin: rows.some(row => row.speedMps > 5 && Math.abs(row.betaRad) >= Math.PI / 2),
    recoveryS: test.disturb && recovery >= 0 ? rows[recovery].time : null,
    prePedalPathErrorPeak: test.circle ? peak(initialPath, 'pathErrorM') : null,
    tailRadiusM: test.circle ? radius + tail.reduce((sum, row) => sum + row.pathErrorM, 0) / tail.length : null,
    tailAyMps2: test.circle ? tail.reduce((sum, row) => sum + row.ay, 0) / tail.length : null,
    stoppingDistanceM: test.id === 'B' && stop >= 0 ? rows[stop].xM - rows[14].xM : null,
    frontUsePeak: front.length ? peak(front, 'utilization') : null, rearUsePeak: rear.length ? peak(rear, 'utilization') : null,
    loadErrorN: rows.at(-1).maxLoadErrorN ?? null,
    momentErrorNm: rows.at(-1).maxMomentErrorNm ?? null,
    yawError: rows.at(-1).maxYawError ?? null
  };
  for (const row of rows) assert([row.xM, row.yM, row.yawRateRadS, row.speedMps, row.ax, row.ay].every(Number.isFinite));
  if (engine === 'V2') {
    assert([...front, ...rear].every(tire => tire.utilization <= 1 + 1e-12 && tire.normalN >= 0));
    assert(summary.loadErrorN < 1e-8 && summary.momentErrorNm < 1e-8 && summary.yawError < 1e-12);
  }
  if (test.id === 'A' || test.id === 'B') assert(summary.yawPeak < 1e-8 && summary.pathErrorPeak < 1e-8);
  if (test.id === 'C') assert(!summary.spin && summary.yawPeak < 1.2);
  return { test, engine, wet, summary, rows };
}

const runs = [false, true].flatMap(wet => scenarios.flatMap(test => ['V1', 'V2'].map(engine => runCase(test, engine, wet))));
for (const wet of [false, true]) runs.push(runCase({ ...scenarios.find(test => test.id === 'H'), rearPatch: true }, 'V2', wet));
for (const wet of [false, true]) {
  const release = scenarios.find(test => test.id === 'J');
  for (const substeps of [4, 16]) runs.push(runCase({ ...release, substeps }, 'V2', wet));
  for (const severity of [0.25, 0.5, 0.75]) runs.push(runCase({ ...release, severity }, 'V2', wet));
  runs.push(runCase({ ...release, noEngineBrake: true }, 'V2', wet));
}
const repeat = runs.find(run => run.test.id === 'G' && run.engine === 'V2' && !run.wet);
assert.deepEqual(runCase(repeat.test, repeat.engine, repeat.wet), repeat);
const tires = [1600, 3200, 4800].flatMap(normalLoadN => [false, true].flatMap(wet =>
  [0, 0.12].flatMap(slipRatio => Array.from({ length: 91 }, (_, i) => {
    const slipAngleRad = i * Math.PI / 360;
    const point = { normalLoadN, wet, slipRatio, slipAngleRad };
    const sample = tireForces(point, p);
    const mirrored = tireForces({ ...point, slipRatio: -slipRatio, slipAngleRad: -slipAngleRad }, p);
    assert.equal(sample.latN + mirrored.latN, 0);
    assert.equal(sample.longN + mirrored.longN, 0);
    return { ...point, ...sample };
  }))));

if (filename) await writeFile(filename, JSON.stringify({ radius, runs, tires }), { flag: 'wx' });
console.table(runs.filter(run => !run.wet || run.test.id === 'K').map(({ test, engine, wet, summary }) => ({
  test: [test.id, test.speed, test.tapTicks, test.rearPatch ? 'rear patch' : test.keyboard ? 'keys' : 'analog'].filter(Boolean).join('/'),
  engine, wet, yaw: +summary.yawPeak.toFixed(3), beta: +summary.betaPeak.toFixed(3), lateral: +summary.ayPeak.toFixed(2),
  drift: +summary.pathErrorPeak.toFixed(2), spin: summary.spin, recovery: summary.recoveryS
})));

import { GT3_V2 as p, PHYSICS_TICK_HZ, V2_SUBSTEPS, SURFACES } from './v2Parameters.js';
import { aerodynamicForces, clamp, engineTorqueAtRpm, normalLoads, relaxLateralSlip, tireForces } from './v2Forces.js';
import { assertV2Calibration } from './v2Calibration.js';

const rpmPerRadS = 60 / (2 * Math.PI);
const wheels = [
  { x: p.cgToFrontM, y: p.frontTrackM / 2, front: true },
  { x: p.cgToFrontM, y: -p.frontTrackM / 2, front: true },
  { x: -p.cgToRearM, y: p.rearTrackM / 2, front: false },
  { x: -p.cgToRearM, y: -p.rearTrackM / 2, front: false }
];
const response = (dt, time) => 1 - Math.exp(-dt / time);
const ratioAt = (speed, omega) => (omega * p.wheelRadiusM - speed) / Math.max(Math.abs(speed), p.slipFloorMps);
const vehicleCalibration = new WeakMap();

export function bodyVelocity(state) {
  const c = Math.cos(state.yawRad), s = Math.sin(state.yawRad);
  return { longMps: c * state.vxMps + s * state.vyMps, latMps: -s * state.vxMps + c * state.vyMps };
}

function rollingGear(forwardMps) {
  const index = p.gears.findIndex(ratio => forwardMps / p.wheelRadiusM * ratio * p.finalDrive * rpmPerRadS < p.upshiftRpm);
  return index < 0 ? p.gears.length : index + 1;
}

export function createV2Vehicle({ xM = 0, yM = 0, yawRad = 0, speedMps = 0, lateralMps = 0, yawRateRadS = 0 } = {}, calibration) {
  if (![xM, yM, yawRad, speedMps, lateralMps, yawRateRadS].every(Number.isFinite)) throw new Error('Invalid V2 vehicle state');
  const vehicle = {
    xM, yM, yawRad, yawRateRadS,
    vxMps: speedMps * Math.cos(yawRad) - lateralMps * Math.sin(yawRad),
    vyMps: speedMps * Math.sin(yawRad) + lateralMps * Math.cos(yawRad),
    wheelRadS: Array(4).fill(speedMps / p.wheelRadiusM), lateralSlip: Array(4).fill(0),
    absScale: Array(4).fill(1), brakePressure: 0, steerRad: 0, accelLongMps2: 0, accelLatMps2: 0,
    gear: rollingGear(Math.abs(speedMps)), shiftRemainingS: 0, tick: 0
  };
  if (calibration !== undefined) {
    assertV2Calibration(calibration);
    vehicleCalibration.set(vehicle, calibration);
  }
  return vehicle;
}

export function kineticEnergyJ(state) {
  const body = p.massKg * (state.vxMps ** 2 + state.vyMps ** 2) + p.yawInertiaKgM2 * state.yawRateRadS ** 2;
  return 0.5 * (body + p.wheelInertiaKgM2 * state.wheelRadS.reduce((sum, omega) => sum + omega ** 2, 0));
}

export function v2WheelLocations(state) {
  const c = Math.cos(state.yawRad), s = Math.sin(state.yawRad);
  return wheels.map(wheel => ({ xM: state.xM + c * wheel.x - s * wheel.y,
    yM: state.yM + s * wheel.x + c * wheel.y }));
}

function powertrain(state, throttle, slips, tc, dt, parameters) {
  const rearOmega = (state.wheelRadS[2] + state.wheelRadS[3]) / 2;
  let ratio = p.gears[state.gear - 1] * p.finalDrive;
  const coupledRpm = Math.abs(rearOmega) * ratio * rpmPerRadS;
  state.shiftRemainingS = Math.max(0, state.shiftRemainingS - dt);
  if (!state.shiftRemainingS) {
    const downshiftRpm = coupledRpm * p.gears[Math.max(0, state.gear - 2)] / p.gears[state.gear - 1];
    const change = coupledRpm >= p.upshiftRpm && state.gear < p.gears.length ? 1
      : coupledRpm < p.downshiftRpm && state.gear > 1 && downshiftRpm < p.upshiftRpm ? -1 : 0;
    if (change) {
      state.gear += change;
      state.shiftRemainingS = p.shiftTimeS;
      ratio = p.gears[state.gear - 1] * p.finalDrive;
    }
  }
  const rpm = Math.max(p.idleRpm, Math.abs(rearOmega) * ratio * rpmPerRadS);
  const cut = tc && throttle > 0 ? clamp(1 - p.tcGain * Math.max(0, slips[2] - parameters.tcSlip, slips[3] - parameters.tcSlip), 0.07, 1) : 1;
  const limiter = clamp((p.limiterRpm - rpm) / 400, 0, 1);
  const drive = throttle * engineTorqueAtRpm(rpm, parameters) * limiter * cut;
  const clutch = clamp(Math.abs(rearOmega) * p.wheelRadiusM / 4, 0, 1);
  const engineBrake = (1 - throttle) * parameters.engineBrakeNm * clutch * clamp(rpm / p.upshiftRpm, 0.2, 1) * Math.sign(rearOmega);
  const rearTorqueNm = state.shiftRemainingS ? 0 : (drive - engineBrake) * ratio * p.drivelineEfficiency / 2;
  return { rpm, rearTorqueNm, tcActive: cut < 0.999 };
}

function wheelMotion(wheel, steer, state, body) {
  const u = body.longMps - state.yawRateRadS * wheel.y;
  const v = body.latMps + state.yawRateRadS * wheel.x;
  const c = Math.cos(wheel.front ? steer : 0), s = Math.sin(wheel.front ? steer : 0);
  return { c, s, u: u * c + v * s, v: -u * s + v * c };
}

function brakeScale(state, i, longitudinalSpeed, slip, abs, dt) {
  if (!abs || Math.abs(longitudinalSpeed) < p.absMinSpeedMps || state.brakePressure < 0.001) state.absScale[i] = 1;
  else {
    const locking = -Math.sign(longitudinalSpeed) * slip;
    const rate = locking > p.absReleaseSlip ? -p.absReleasePerS : locking < p.absApplySlip ? p.absApplyPerS : 0;
    state.absScale[i] = clamp(state.absScale[i] + dt * rate, 0, 1);
  }
  return state.absScale[i];
}

// Bound each impulse by the momentum available to reduce its contact slip.
// Four simultaneous contacts share the body mass and yaw inertia.
function stableForce(force, slipVelocity, lever, wheelInverseMass, dt) {
  const inverseMass = 4 * (1 / p.massKg + lever ** 2 / p.yawInertiaKgM2) + wheelInverseMass;
  return Math.sign(force) * Math.min(Math.abs(force), Math.abs(slipVelocity) / (dt * inverseMass));
}

function substep(state, controls, surfaces, wet, aids, dt, observe, worldContact) {
  const parameters = vehicleCalibration.get(state) ?? p;
  const body = bodyVelocity(state);
  const initialYawRate = state.yawRateRadS;
  const speed = Math.hypot(body.longMps, body.latMps);
  const aero = aerodynamicForces(speed, parameters);
  const loads = normalLoads(state.accelLongMps2, state.accelLatMps2, aero.downforceN, parameters);
  const steerError = controls.steer * p.maxSteerRad - state.steerRad;
  state.steerRad += clamp(steerError * response(dt, parameters.steeringResponseS), -p.steerRateRadS * dt, p.steerRateRadS * dt);
  state.brakePressure += (controls.brake - state.brakePressure) * response(dt, p.brakeResponseS);
  const motion = wheels.map(wheel => wheelMotion(wheel, state.steerRad, state, body));
  const slips = motion.map(({ u }, i) => ratioAt(u, state.wheelRadS[i]));
  const drive = powertrain(state, controls.throttle, slips, aids.tc, dt, parameters);
  let fx = 0, fy = 0, moment = 0, absActive = false, rollingN = 0;
  const tireSamples = wheels.map((wheel, i) => {
    const { c, s, u, v } = motion[i];
    const scale = brakeScale(state, i, u, slips[i], aids.abs, dt);
    absActive ||= scale < 0.999;
    const bias = wheel.front ? parameters.frontBrakeShare : 1 - parameters.frontBrakeShare;
    const brakeTorque = parameters.brakeTorqueNm * bias * state.brakePressure * scale / 2;
    const drivenOmega = state.wheelRadS[i] + (wheel.front ? 0 : drive.rearTorqueNm) * dt / p.wheelInertiaKgM2;
    const freeOmega = Math.sign(drivenOmega) * Math.max(0, Math.abs(drivenOmega) - brakeTorque * dt / p.wheelInertiaKgM2);
    const longitudinalSlipMps = p.wheelRadiusM * freeOmega - u;
    const slipRatio = ratioAt(u, freeOmega);
    const geometricSlip = -v / Math.max(Math.abs(u), p.slipFloorMps);
    const slipAngleRad = Math.atan(geometricSlip);
    state.lateralSlip[i] = relaxLateralSlip(state.lateralSlip[i], geometricSlip, u, dt, parameters);
    const relaxedSlipAngleRad = Math.atan(state.lateralSlip[i]);
    const surface = surfaces[i];
    const lateralShape = wheel.front ? parameters.frontLateralShape : parameters.rearLateralShape;
    const tire = tireForces({ slipRatio, slipAngleRad: relaxedSlipAngleRad, normalLoadN: loads[i], surface, wet }, parameters, lateralShape);
    const leverLong = wheel.x * s - wheel.y * c;
    const leverLat = wheel.x * c + wheel.y * s;
    const longN = stableForce(tire.longN, longitudinalSlipMps, leverLong, p.wheelRadiusM ** 2 / p.wheelInertiaKgM2, dt);
    // The world has no elastic contact-patch energy state to return after an impact.
    // Keep its lateral tire impulse dissipative when geometric and relaxed slips disagree.
    const latN = worldContact && tire.latN * v > 0 ? 0 : stableForce(tire.latN, v, leverLat, 0, dt);
    state.wheelRadS[i] = freeOmega - longN * p.wheelRadiusM * dt / p.wheelInertiaKgM2;
    fx += c * longN - s * latN;
    fy += s * longN + c * latN;
    moment += leverLong * longN + leverLat * latN;
    rollingN += (typeof surface === 'string' ? SURFACES[surface] : surface).rollingCoefficient * loads[i];
    const sample = { normalN: loads[i], longN, latN, slipRatio, slipAngleRad, relaxedSlipAngleRad, brakeTorqueNm: brakeTorque };
    if (observe) Object.assign(sample, {
      uMps: u, vMps: v, longitudinalSlipMps, steerRad: wheel.front ? state.steerRad : 0,
      peakLongN: tire.peakLongN, peakLatN: tire.peakLatN,
      targetLongN: tire.longN, targetLatN: tire.latN, demandUtilization: tire.demandUtilization,
      momentNm: leverLong * longN + leverLat * latN, absScale: scale
    });
    return sample;
  });
  if (speed > 0) {
    const resistance = Math.min(aero.dragN + rollingN, p.massKg * speed / dt);
    fx -= resistance * body.longMps / speed;
    fy -= resistance * body.latMps / speed;
  }
  const ax = fx / p.massKg, ay = fy / p.massKg;
  const loadAlpha = response(dt, p.loadResponseS);
  state.accelLongMps2 += (ax - state.accelLongMps2) * loadAlpha;
  state.accelLatMps2 += (ay - state.accelLatMps2) * loadAlpha;
  const c = Math.cos(state.yawRad), s = Math.sin(state.yawRad);
  state.vxMps += (c * ax - s * ay) * dt;
  state.vyMps += (s * ax + c * ay) * dt;
  state.yawRateRadS += moment * dt / p.yawInertiaKgM2;
  if (!worldContact) moveV2Pose(state, dt);
  const result = { ...aero, ax, ay, momentNm: moment, absActive, tcActive: drive.tcActive, rpm: drive.rpm, tires: tireSamples };
  if (observe) observe({ ...result, ...body, steerRequestedRad: controls.steer * p.maxSteerRad, steerAppliedRad: state.steerRad,
    betaRad: Math.atan2(body.latMps, body.longMps), yawRateRadS: initialYawRate,
    yawRateAfterRadS: state.yawRateRadS, yawAccelRadS2: moment / p.yawInertiaKgM2 });
  return result;
}

export function moveV2Pose(state, dt) {
  state.yawRad += state.yawRateRadS * dt;
  state.xM += state.vxMps * dt;
  state.yM += state.vyMps * dt;
}

export function beginV2Tick(input, { substeps = V2_SUBSTEPS, abs = true, tc = true, onSubstep } = {}) {
  if (![4, 8, 16].includes(substeps)) throw new Error('V2 requires 4, 8 or 16 substeps per tick');
  if (![input.steer, input.throttle, input.brake].every(Number.isFinite)) throw new Error('Invalid physics controls');
  const controls = { steer: clamp(input.steer, -1, 1), throttle: clamp(input.throttle, 0, 1), brake: clamp(input.brake, 0, 1) };
  return { controls, substeps, aids: { abs, tc }, onSubstep, dt: 1 / (PHYSICS_TICK_HZ * substeps),
    last: null, longitudinal: 0, lateral: 0, absActive: false, tcActive: false };
}

export function advanceV2Substep(state, tick, surfaces, wet, worldContact = false) {
  const last = substep(state, tick.controls, surfaces, wet, tick.aids, tick.dt, tick.onSubstep, worldContact);
  tick.last = last;
  tick.longitudinal += last.ax;
  tick.lateral += last.ay;
  tick.absActive ||= last.absActive;
  tick.tcActive ||= last.tcActive;
}

export function finishV2Tick(state, { last, longitudinal, lateral, substeps, absActive, tcActive }) {
  state.tick++;
  if (![state.xM, state.yM, state.vxMps, state.vyMps, state.yawRad, state.yawRateRadS,
    ...state.wheelRadS, ...state.lateralSlip].every(Number.isFinite)) {
    throw new Error('Non-finite V2 state');
  }
  const body = bodyVelocity(state);
  const wheelSlipRatio = wheels.map((wheel, i) => ratioAt(wheelMotion(wheel, state.steerRad, state, body).u, state.wheelRadS[i]));
  return { ...last, ax: longitudinal / substeps, ay: lateral / substeps, absActive, tcActive,
    speedMps: Math.hypot(state.vxMps, state.vyMps), energyJ: kineticEnergyJ(state), gear: state.gear, wheelSlipRatio };
}

export function stepV2(state, input, environment = {}, options = {}) {
  const tick = beginV2Tick(input, options);
  const surfaces = environment.surfaces ?? Array(4).fill(environment.surface ?? 'TARMAC');
  if (surfaces.length !== 4 || [...surfaces].some(surface => !Object.hasOwn(SURFACES, surface))) throw new Error('Invalid V2 surfaces');
  for (let i = 0; i < tick.substeps; i++) advanceV2Substep(state, tick, surfaces, environment.wet === true);
  return finishV2Tick(state, tick);
}

// Contact detection belongs to the world adapter. Resolve a normal impulse at a world point.
export function resolveV2StaticContact(state, { xM, yM, normalX, normalY, restitution = 0 }) {
  const norm = Math.hypot(normalX, normalY);
  if (![xM, yM, norm, restitution].every(Number.isFinite) || norm === 0 || restitution < 0 || restitution > 1) {
    throw new Error('Invalid V2 contact');
  }
  const nx = normalX / norm, ny = normalY / norm;
  const lever = (xM - state.xM) * ny - (yM - state.yM) * nx;
  const normalSpeed = state.vxMps * nx + state.vyMps * ny + lever * state.yawRateRadS;
  const impulseNs = Math.max(0, -(1 + restitution) * normalSpeed / (1 / p.massKg + lever ** 2 / p.yawInertiaKgM2));
  state.vxMps += impulseNs * nx / p.massKg;
  state.vyMps += impulseNs * ny / p.massKg;
  state.yawRateRadS += impulseNs * lever / p.yawInertiaKgM2;
  return impulseNs;
}

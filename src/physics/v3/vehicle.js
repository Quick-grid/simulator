import { V3_IDENTITY, V3_PARAMETERS as p, V3_SURFACES } from './parameters.js';
import { solveContact } from './tire.js';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const frontX = p.wheelbaseM * (1 - p.staticFrontShare);
const rearX = -p.wheelbaseM * p.staticFrontShare;
const wheels = [
  [frontX, p.frontTrackM / 2], [frontX, -p.frontTrackM / 2],
  [rearX, p.rearTrackM / 2], [rearX, -p.rearTrackM / 2]
];
const noSurface = () => V3_SURFACES.TARMAC;
const rpmPerRadS = 60 / (2 * Math.PI);

export function createVehicle({ x = 0, y = 0, yaw = 0, forward = 0, lateral = 0, yawRate = 0 } = {}) {
  if (![x, y, yaw, forward, lateral, yawRate].every(Number.isFinite)) throw new TypeError('Invalid V3 initial state');
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    x, y, yaw, vx: c * forward - s * lateral, vy: s * forward + c * lateral, yawRate,
    omega: wheels.map(([,offsetY]) => (forward - yawRate * offsetY) / p.wheelRadiusM),
    steerRad: 0, loadAx: 0, loadAy: 0, tick: 0
  };
}

export function kineticEnergy(state) {
  return 0.5 * (p.massKg * (state.vx ** 2 + state.vy ** 2) + p.yawInertiaKgM2 * state.yawRate ** 2
    + p.wheelInertiaKgM2 * state.omega.reduce((sum, omega) => sum + omega ** 2, 0));
}

export function normalLoads(ax, ay, downforceN) {
  const mg = p.massKg * p.gravityMps2;
  const total = mg + downforceN;
  const front = clamp(mg * p.staticFrontShare + p.aeroFrontShare * downforceN
    - p.massKg * ax * p.cgHeightM / p.wheelbaseM, 0, total);
  const rear = total - front;
  const roll = p.massKg * ay * p.cgHeightM;
  const fl = clamp(front / 2 - roll * p.frontRollShare / p.frontTrackM, 0, front);
  const rl = clamp(rear / 2 - roll * (1 - p.frontRollShare) / p.rearTrackM, 0, rear);
  return [fl, front - fl, rl, rear - rl];
}

export function resolveInput({ steer, throttle, brake }) {
  if (![steer, throttle, brake].every(Number.isFinite)) throw new TypeError('Invalid V3 command');
  return { steer: clamp(steer, -1, 1), throttle: clamp(throttle, 0, 1), brake: clamp(brake, 0, 1) };
}

function actuateWheels(state, input, dt) {
  const driveOmega = Math.max(p.idleRpm / rpmPerRadS, Math.abs(state.omega[2] + state.omega[3]) * p.reduction / 2);
  const rpm = driveOmega * rpmPerRadS;
  const torque = Math.min(p.torqueNm, p.powerW / driveOmega);
  const limiter = clamp((p.limiterRpm - rpm) / p.limiterTaperRpm, 0, 1);
  const drive = input.throttle * torque * limiter * p.reduction * p.efficiency / 2;
  for (let i = 0; i < 4; i++) {
    const front = i < 2;
    const brake = input.brake * p.brakeTorqueNm * (front ? p.frontBrakeShare : 1 - p.frontBrakeShare) / 2;
    const omega = state.omega[i] + (front ? 0 : drive) * dt / p.wheelInertiaKgM2;
    state.omega[i] = Math.sign(omega) * Math.max(0, Math.abs(omega) - brake * dt / p.wheelInertiaKgM2);
  }
  return rpm;
}

function sampleWheels(state, sample, c, s) {
  return wheels.map(([x, y]) => {
    const material = sample(state.x + c * x - s * y, state.y + s * x + c * y);
    if (!material || ![material.longitudinal, material.lateral, material.wetScale, material.rolling]
      .every(coefficient => Number.isFinite(coefficient) && coefficient >= 0)) {
      throw new TypeError('Invalid V3 surface');
    }
    return material;
  });
}

function advance(state, input, sample, wet, dt, observe, index) {
  const c = Math.cos(state.yaw), s = Math.sin(state.yaw);
  const surfaces = sampleWheels(state, sample, c, s);
  const energyBefore = observe ? kineticEnergy(state) : 0;
  const vxBefore = state.vx, vyBefore = state.vy, yawRateBefore = state.yawRate;
  const speed = Math.hypot(vxBefore, vyBefore);
  const q = 0.5 * p.airDensityKgM3 * speed ** 2;
  const downforceN = q * p.downforceAreaM2;
  const loads = normalLoads(state.loadAx, state.loadAy, downforceN);
  const steerError = input.steer * p.maxSteerRad - state.steerRad;
  state.steerRad += clamp(steerError * -Math.expm1(-dt / p.steerResponseS), -p.steerRateRadS * dt, p.steerRateRadS * dt);
  const rpm = actuateWheels(state, input, dt);
  const rollingN = loads.reduce((sum, load, i) => sum + load * surfaces[i].rolling, 0);
  const dragN = q * p.dragAreaM2;
  const resistance = speed > 0 ? Math.min(1, (rollingN + dragN) * dt / (p.massKg * speed)) : 0;
  state.vx *= 1 - resistance;
  state.vy *= 1 - resistance;

  const u = c * state.vx + s * state.vy, v = -s * state.vx + c * state.vy;
  const contactEnergyBefore = observe ? kineticEnergy(state) : 0;
  const steeringCos = Math.cos(state.steerRad), steeringSin = Math.sin(state.steerRad);
  const contacts = observe ? [] : null;
  let bodyJx = 0, bodyJy = 0, yawImpulse = 0;
  for (const [i, [x, y]] of wheels.entries()) {
    const cw = i < 2 ? steeringCos : 1, sw = i < 2 ? steeringSin : 0;
    const uAtWheel = u - state.yawRate * y, vAtWheel = v + state.yawRate * x;
    const wheelU = cw * uAtWheel + sw * vAtWheel, wheelV = -sw * uAtWheel + cw * vAtWheel;
    const leverLong = x * sw - y * cw, leverLat = x * cw + y * sw;
    const contact = solveContact({ u:wheelU, v:wheelV, omega:state.omega[i], leverLong, leverLat,
      loadN:loads[i], material:surfaces[i], wet, dt });
    const jx = cw * contact.jx - sw * contact.jy, jy = sw * contact.jx + cw * contact.jy;
    bodyJx += jx;
    bodyJy += jy;
    yawImpulse += x * jy - y * jx;
    state.omega[i] -= contact.jx * p.wheelRadiusM / p.wheelInertiaKgM2;
    if (contacts) contacts.push({ ...contact, normalN:loads[i], surface:surfaces[i].id, bodyJx:jx, bodyJy:jy,
      forceX:contact.jx / dt, forceY:contact.jy / dt });
  }
  const tireJx = c * bodyJx - s * bodyJy, tireJy = s * bodyJx + c * bodyJy;
  state.vx += tireJx / p.massKg;
  state.vy += tireJy / p.massKg;
  state.yawRate += yawImpulse / p.yawInertiaKgM2;
  const totalJx = tireJx - resistance * vxBefore * p.massKg;
  const totalJy = tireJy - resistance * vyBefore * p.massKg;
  const ax = (c * totalJx + s * totalJy) / (p.massKg * dt);
  const ay = (-s * totalJx + c * totalJy) / (p.massKg * dt);
  const loadAlpha = -Math.expm1(-dt / p.loadResponseS);
  state.loadAx += (ax - state.loadAx) * loadAlpha;
  state.loadAy += (ay - state.loadAy) * loadAlpha;
  state.x += state.vx * dt;
  state.y += state.vy * dt;
  state.yaw += state.yawRate * dt;
  if (observe) observe({ schema:V3_IDENTITY.telemetrySchema, tick:state.tick, substep:index, dt, contacts, rpm, dragN, downforceN, rollingN,
    ax, ay, yawImpulse, yawRateBefore, vxBefore, vyBefore, totalJx, totalJy,
    energyBefore, contactEnergyBefore, energyAfter:kineticEnergy(state) });
}

export function stepVehicle(state, request, { sample = noSurface, wet = false, substeps = V3_IDENTITY.substeps, observe } = {}) {
  if (!Number.isInteger(substeps) || substeps < 1 || substeps > 64) throw new RangeError('Invalid V3 substep count');
  const input = resolveInput(request);
  const dt = 1 / (V3_IDENTITY.tickHz * substeps);
  for (let i = 0; i < substeps; i++) advance(state, input, sample, wet, dt, observe, i);
  state.tick++;
  return state;
}

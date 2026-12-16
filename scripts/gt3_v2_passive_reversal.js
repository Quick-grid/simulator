import { GT3_V2 } from '../src/physics/v2Parameters.js';
import { clamp } from '../src/physics/v2Forces.js';
import { bodyVelocity } from '../src/physics/v2Vehicle.js';

const { cgToFrontM, cgToRearM, frontTrackM, maxSteerRad, steerRateRadS, steeringResponseS } = GT3_V2;
const halfFrontTrack = frontTrackM / 2;

// Diagnostic policy for the historical setup. Release stale lateral deformation
// on a flow reversal because this model has no contact-patch energy reservoir.
// The historical substep immediately rebuilds slip and applies its normal limits.
export function releaseReversedLateralSlip(car, controls, dt) {
  const { longMps, latMps } = bodyVelocity(car);
  const yaw = car.yawRateRadS;
  const steerError = controls.steer * maxSteerRad - car.steerRad;
  const steer = car.steerRad + clamp(steerError * (1 - Math.exp(-dt / steeringResponseS)),
    -steerRateRadS * dt, steerRateRadS * dt);
  const sin = Math.sin(steer), cos = Math.cos(steer);
  const front = (latMps + yaw * cgToFrontM) * cos - longMps * sin;
  const frontDifference = yaw * halfFrontTrack * sin;
  const rear = latMps - yaw * cgToRearM;
  let released = 0;
  if (car.lateralSlip[0] * (front + frontDifference) > 0) { car.lateralSlip[0] = 0; released++; }
  if (car.lateralSlip[1] * (front - frontDifference) > 0) { car.lateralSlip[1] = 0; released++; }
  if (car.lateralSlip[2] * rear > 0) { car.lateralSlip[2] = 0; released++; }
  if (car.lateralSlip[3] * rear > 0) { car.lateralSlip[3] = 0; released++; }
  return released;
}

export const prototype = Object.freeze({
  id: '3.9.8-passive-lateral-reversal',
  supportsTraining: false,
  prepare: releaseReversedLateralSlip
});

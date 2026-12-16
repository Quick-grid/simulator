import { GT3_V2, GRAVITY_MPS2, SURFACES } from './v2Parameters.js';

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function aerodynamicForces(speedMps, p = GT3_V2) {
  const pressure = 0.5 * p.airDensityKgM3 * speedMps ** 2;
  return { dragN: pressure * p.dragAreaM2, downforceN: pressure * p.downforceAreaM2 };
}

// Wheel order is front-left, front-right, rear-left, rear-right.
export function normalLoads(accelLongMps2, accelLatMps2, downforceN, p = GT3_V2) {
  const weight = p.massKg * GRAVITY_MPS2;
  const total = weight + downforceN;
  const wheelbase = p.cgToFrontM + p.cgToRearM;
  const pitchTransfer = p.massKg * accelLongMps2 * p.cgHeightM / wheelbase;
  const front = clamp(weight * p.cgToRearM / wheelbase + downforceN * p.frontAeroShare - pitchTransfer, 0, total);
  const rear = total - front;
  const rollMoment = p.massKg * accelLatMps2 * p.cgHeightM;
  const leftFront = clamp(front / 2 - rollMoment * p.frontRollShare / p.frontTrackM, 0, front);
  const leftRear = clamp(rear / 2 - rollMoment * (1 - p.frontRollShare) / p.rearTrackM, 0, rear);
  return [leftFront, front - leftFront, leftRear, rear - leftRear];
}

function magic(slip, { b, c, e }) {
  const bx = b * slip;
  return Math.sin(c * Math.atan(bx - e * (bx - Math.atan(bx))));
}

// Integrate the first-order lateral slip state in travelled distance.
export function relaxLateralSlip(previous, geometric, speedMps, dt, p = GT3_V2) {
  const distanceM = Math.max(Math.abs(speedMps), p.slipFloorMps) * dt;
  return previous - (geometric - previous) * Math.expm1(-distanceM / p.lateralRelaxationLengthM);
}

export function tireForces({ slipRatio, slipAngleRad, normalLoadN, surface = 'TARMAC', wet = false }, p = GT3_V2, lateralShape = p.lateralShape) {
  const effectiveLoad = p.referenceWheelLoadN * (Math.max(0, normalLoadN) / p.referenceWheelLoadN) ** p.loadExponent;
  const material = typeof surface === 'string' ? SURFACES[surface] : surface;
  const grip = effectiveLoad * material.frictionScale * (wet ? material.wetScale ?? p.wetFrictionScale : 1);
  const normalizedLong = magic(slipRatio, p.longitudinalShape);
  const normalizedLat = magic(slipAngleRad, lateralShape);
  const demandUtilization = Math.hypot(normalizedLong, normalizedLat);
  const utilization = Math.max(1, demandUtilization);
  return {
    longN: normalizedLong * grip * p.dryMuLong / utilization,
    latN: normalizedLat * grip * p.dryMuLateral / utilization,
    peakLongN: grip * p.dryMuLong, peakLatN: grip * p.dryMuLateral, demandUtilization
  };
}

export function engineTorqueAtRpm(rpm, p = GT3_V2) {
  const curve = p.torqueCurve;
  if (rpm <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [endRpm, endTorque] = curve[i];
    if (rpm <= endRpm) {
      const [startRpm, startTorque] = curve[i - 1];
      return startTorque + (endTorque - startTorque) * (rpm - startRpm) / (endRpm - startRpm);
    }
  }
  return curve.at(-1)[1];
}

// Experimental GT3 estimates in SI. Positive lateral displacement is to the left.
export const PHYSICS_V2_VERSION = '3.2.0-gt3-experimental';
export const GRAVITY_MPS2 = 9.80665;
export const PHYSICS_TICK_HZ = 60;
export const V2_SUBSTEPS = 8;
export const SURFACES = Object.freeze({
  TARMAC: Object.freeze({ frictionScale: 1, rollingCoefficient: 0.014 }),
  KERB: Object.freeze({ frictionScale: 0.86, rollingCoefficient: 0.018 }),
  RUNOFF: Object.freeze({ frictionScale: 0.72, rollingCoefficient: 0.025 }),
  GRAVEL: Object.freeze({ frictionScale: 0.44, rollingCoefficient: 0.10 }),
  GRASS: Object.freeze({ frictionScale: 0.34, rollingCoefficient: 0.06 })
});

export const GT3_V2 = Object.freeze({
  massKg: 1300, yawInertiaKgM2: 1550, cgHeightM: 0.33,
  cgToFrontM: 1.44, cgToRearM: 1.31, frontTrackM: 1.67, rearTrackM: 1.65,
  frontRollShare: 0.55, loadResponseS: 0.075,
  wheelRadiusM: 0.335, wheelInertiaKgM2: 1.55,
  maxSteerRad: 0.46, steeringResponseS: 0.10, steerRateRadS: 2.4,
  brakeTorqueNm: 8600, frontBrakeShare: 0.61, brakeResponseS: 0.035,
  idleRpm: 1200, upshiftRpm: 7650, downshiftRpm: 3500, limiterRpm: 8200, shiftTimeS: 0.14,
  gears: Object.freeze([3.10, 2.35, 1.83, 1.47, 1.23, 1.03]),
  finalDrive: 3.70, drivelineEfficiency: 0.90, engineBrakeNm: 72,
  torqueCurve: Object.freeze([[1200, 275], [2600, 405], [4200, 540], [5500, 585],
    [6500, 555], [7500, 503], [8200, 390]].map(point => Object.freeze(point))),
  airDensityKgM3: 1.225, dragAreaM2: 0.94, downforceAreaM2: 1.60, frontAeroShare: 0.43,
  dryMuLong: 1.38, dryMuLateral: 1.42, wetFrictionScale: 0.68,
  referenceWheelLoadN: 3200, loadExponent: 0.89, slipFloorMps: 2,
  lateralRelaxationLengthM: 0.335,
  longitudinalShape: Object.freeze({ b: 11, c: 1.65, e: 0.30 }),
  lateralShape: Object.freeze({ b: 9, c: 1.38, e: 0.35 }),
  absMinSpeedMps: 3, absReleaseSlip: 0.13, absApplySlip: 0.08,
  absReleasePerS: 22, absApplyPerS: 9,
  tcSlip: 0.095, tcGain: 5.5
});

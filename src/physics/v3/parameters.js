export const V3_IDENTITY = Object.freeze({
  physics: 'PHYSICS_V3',
  revision: '4.0.0-planar-passive-1',
  calibration: 'gt3r-992-reference-1',
  lineage: 'quick-grid/experimental/v3',
  inputSchema: 'quick-grid-physics-v3-input/1',
  telemetrySchema: 'quick-grid-physics-v3-observation/1',
  tickHz: 60,
  substeps: 4,
  supportsTraining: false
});

export const V3_PARAMETERS = Object.freeze({
  massKg: 1265, yawInertiaKgM2: 1500, wheelbaseM: 2.507, staticFrontShare: 0.44,
  frontTrackM: 1.67, rearTrackM: 1.65, cgHeightM: 0.33, gravityMps2: 9.80665,
  wheelRadiusM: 0.335, wheelInertiaKgM2: 1.55,
  referenceWheelLoadN: 3200, loadExponent: 0.90, muLong: 1.38, muLat: 1.42, slipSpeedFloorMps: 1.5,
  normalizedStiffness: 12, contactIterations: 24,
  powerW: 416000, torqueNm: 610, reduction: 4.10, efficiency: 0.90, limiterRpm: 9250,
  idleRpm: 1200, limiterTaperRpm: 400,
  brakeTorqueNm: 8600, frontBrakeShare: 0.61,
  maxSteerRad: 0.46, steerRateRadS: 2.4, steerResponseS: 0.10,
  airDensityKgM3: 1.225, dragAreaM2: 0.94, downforceAreaM2: 1.60, aeroFrontShare: 0.43,
  frontRollShare: 0.55, loadResponseS: 0.075
});

const material = (id, mu, wetScale, rolling) => Object.freeze({
  id, longitudinal: mu, lateral: mu, wetScale, rolling
});

// Estimates for the standalone test tracks. A real track adapter may supply
// blended coefficients per wheel through the same interface.
export const V3_SURFACES = Object.freeze({
  TARMAC: material('TARMAC', 1, 0.68, 0.014),
  KERB: material('KERB', 0.86, 0.56, 0.018),
  GRASS: material('GRASS', 0.34, 0.49, 0.060)
});

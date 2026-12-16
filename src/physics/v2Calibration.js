import { GT3_V2 } from './v2Parameters.js';

export const V2_CALIBRATION_ID = '3.4-gt3-power-anchor-preliminary';
export const ENGINE_POWER_ANCHOR_W = 416_000;
const radiansPerMinute = 2 * Math.PI / 60;

// The delivered crank curve includes the V2 limiter taper.
export function peakCrankPower(parameters) {
  let peak = { watts: 0, rpm: 0 };
  const curve = parameters.torqueCurve;
  for (let i = 1; i < curve.length; i++) {
    const [lo, lowTorque] = curve[i - 1], [hi, highTorque] = curve[i];
    const slope = (highTorque - lowTorque) / (hi - lo);
    const intercept = lowTorque - slope * lo;
    const taper = parameters.limiterRpm - 400;
    const upper = Math.min(hi, taper);
    if (upper >= lo) {
      const candidates = [lo, upper];
      if (slope < 0) candidates.push(Math.max(lo, Math.min(upper, -intercept / (2 * slope))));
      for (const rpm of candidates) {
        const watts = (lowTorque + slope * (rpm - lo)) * rpm * radiansPerMinute;
        if (watts > peak.watts) peak = { watts, rpm };
      }
    }
    if (hi > taper) {
      const lower = Math.max(lo, taper), end = Math.min(hi, parameters.limiterRpm);
      if (lower > end) continue;
      // d[(slope*rpm+intercept)*rpm*(limiter-rpm)]/d rpm is quadratic.
      const a = -3 * slope, b = 2 * (slope * parameters.limiterRpm - intercept), c = intercept * parameters.limiterRpm;
      const discriminant = b * b - 4 * a * c;
      const roots = a === 0 ? (b ? [-c / b] : []) : discriminant < 0 ? []
        : [(-b + Math.sqrt(discriminant)) / (2 * a), (-b - Math.sqrt(discriminant)) / (2 * a)];
      for (const rpm of [lower, end, ...roots.filter(rpm => rpm > lower && rpm < end)]) {
        const watts = (lowTorque + slope * (rpm - lo)) * rpm * radiansPerMinute * (parameters.limiterRpm - rpm) / 400;
        if (watts > peak.watts) peak = { watts, rpm };
      }
    }
  }
  return peak;
}

const supported = {
  torqueScale: [0.5, 1.5], dragAreaM2: [0.4, 1.6], downforceAreaM2: [0.5, 3],
  brakeTorqueNm: [4_000, 12_000], frontBrakeShare: [0.48, 0.72], engineBrakeNm: [0, 144],
  dryMuLong: [0.7, 2], dryMuLateral: [0.7, 2], lateralRelaxationLengthM: [0.1, 1],
  frontLateralStiffnessScale: [0.8, 1.2], rearLateralStiffnessScale: [0.8, 1.25],
  rearLateralShapeC: [1.2, 1.5], frontRollShare: [0.48, 0.60],
  frontAeroShare: [0.40, 0.46], loadExponent: [0.83, 0.95],
  tcSlip: [0.078, 0.112], steeringResponseS: [0.075, 0.13]
};
const configurations = new WeakSet();
export function createV2Calibration(overrides) {
  for (const [key, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(supported, key) || !Number.isFinite(value) || value < supported[key][0] || value > supported[key][1]) {
      throw new Error(`Unsupported V2 calibration parameter ${key}`);
    }
  }
  const { torqueScale = 1, frontLateralStiffnessScale, rearLateralStiffnessScale, rearLateralShapeC, ...parameters } = overrides;
  const torqueCurve = torqueScale === 1 ? GT3_V2.torqueCurve
    : Object.freeze(GT3_V2.torqueCurve.map(([rpm, torqueNm]) => Object.freeze([rpm, torqueNm * torqueScale])));
  const shape = GT3_V2.lateralShape;
  const configuration = Object.freeze({ ...GT3_V2, ...parameters, torqueCurve,
    ...(frontLateralStiffnessScale !== undefined && {
      frontLateralShape: Object.freeze({ ...shape, b: shape.b * frontLateralStiffnessScale })
    }),
    ...((rearLateralStiffnessScale !== undefined || rearLateralShapeC !== undefined) && {
      rearLateralShape: Object.freeze({
        ...shape, b: shape.b * (rearLateralStiffnessScale ?? 1) * shape.c / (rearLateralShapeC ?? shape.c),
        c: rearLateralShapeC ?? shape.c
      })
    })
  });
  configurations.add(configuration);
  return configuration;
}

export function assertV2Calibration(configuration) {
  if (!configurations.has(configuration)) throw new Error('Unknown V2 calibration');
}

export const V2_CALIBRATED = createV2Calibration({ torqueScale: ENGINE_POWER_ANCHOR_W / peakCrankPower(GT3_V2).watts });

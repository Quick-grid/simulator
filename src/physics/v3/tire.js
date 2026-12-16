import { V3_PARAMETERS as p } from './parameters.js';

// Resolve J in wheel coordinates. A single unscaled contact has Wb = I/m
// + ll^T/Iz. Four simultaneous body impulses use a block-diagonal bound;
// the rotational inertia of each independent wheel appears only once.
export function solveContact({ u, v, omega, leverLong, leverLat, loadN, material, wet, dt }) {
  const staticLoad = p.referenceWheelLoadN * (loadN / p.referenceWheelLoadN) ** p.loadExponent;
  const grip = staticLoad * (wet ? material.wetScale : 1);
  const capX = grip * p.muLong * material.longitudinal;
  const capY = grip * p.muLat * material.lateral;
  const sx = u - p.wheelRadiusM * omega;
  const speedRef = Math.hypot(u, p.slipSpeedFloorMps);
  const slipRatio = -sx / speedRef;
  const slipAngleRad = Math.atan2(v, speedRef);
  if (capX + capY === 0 || (sx === 0 && v === 0)) {
    return { jx: 0, jy: 0, capX, capY, slipRatio, slipAngleRad, utilization: 0 };
  }

  const scale = (capX + capY) * speedRef / (2 * p.normalizedStiffness);
  const dx = capX * sx / scale, dy = capY * v / scale;
  const axx = dt * capX ** 2 * (4 * (1 / p.massKg + leverLong ** 2 / p.yawInertiaKgM2)
    + p.wheelRadiusM ** 2 / p.wheelInertiaKgM2) / scale;
  const ayy = dt * capY ** 2 * 4 * (1 / p.massKg + leverLat ** 2 / p.yawInertiaKgM2) / scale;
  const axy = dt * capX * capY * 4 * leverLong * leverLat / (p.yawInertiaKgM2 * scale);
  let low = 1, high = Math.hypot(1, dx, dy);
  for (let i = 0; i < p.contactIterations; i++) {
    const lambda = (low + high) / 2;
    const a = lambda + axx, b = lambda + ayy;
    const det = a * b - axy ** 2;
    const nx = (axy * dy - b * dx) / det, ny = (axy * dx - a * dy) / det;
    if (nx ** 2 + ny ** 2 + 1 / lambda ** 2 > 1) low = lambda;
    else high = lambda;
  }
  const a = high + axx, b = high + ayy, det = a * b - axy ** 2;
  const nx = (axy * dy - b * dx) / det, ny = (axy * dx - a * dy) / det;
  return { jx: dt * capX * nx, jy: dt * capY * ny, capX, capY, slipRatio, slipAngleRad, utilization: Math.hypot(nx, ny) };
}

const skinM = 0.0001;
export const BODY_LENGTH_M = 4.8;
export const BODY_WIDTH_M = 1.95;
export const NEAR_DISTANCE_M = 0.25;
export const CONTACT_SKIN_M = skinM;

const dot = (x, y, axis) => x * axis.x + y * axis.y;

export function carCollider(id, car) {
  return { id, car, hx: BODY_LENGTH_M / 2, hy: BODY_WIDTH_M / 2,
    radius: Math.hypot(BODY_LENGTH_M / 2, BODY_WIDTH_M / 2) };
}

export function barrierCollider({ id, a, b, thicknessM = 0.12, provenance }) {
  const dx = b.xM - a.xM, dy = b.yM - a.yM;
  const length = Math.hypot(dx, dy);
  if (!id || !['synthetic', 'surveyed'].includes(provenance) || !Number.isFinite(length) || length <= 1e-6
    || !Number.isFinite(thicknessM) || thicknessM <= 0) throw new Error('Invalid V2 barrier');
  return { id, provenance, hx: length / 2, hy: thicknessM / 2, radius: Math.hypot(length, thicknessM) / 2,
    fixed: frame((a.xM + b.xM) / 2, (a.yM + b.yM) / 2, Math.atan2(dy, dx)) };
}

function frame(x, y, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x, y, axes: [{ x: c, y: s }, { x: -s, y: c }] };
}

function pose(shape, seconds) {
  if (shape.fixed) return shape.fixed;
  const { xM, yM, yawRad, vxMps, vyMps, yawRateRadS } = shape.car;
  return frame(xM + vxMps * seconds, yM + vyMps * seconds, yawRad + yawRateRadS * seconds);
}

function projectedRadius(shape, basis, axis) {
  return shape.hx * Math.abs(dot(axis.x, axis.y, basis.axes[0]))
    + shape.hy * Math.abs(dot(axis.x, axis.y, basis.axes[1]));
}

export function sweptBounds(shape, duration, padding = 0) {
  const start = pose(shape, 0);
  const travelX = (shape.car?.vxMps ?? 0) * duration, travelY = (shape.car?.vyMps ?? 0) * duration;
  const rotationalPad = shape.radius * Math.abs(shape.car?.yawRateRadS ?? 0) * duration;
  const x = shape.hx * Math.abs(start.axes[0].x) + shape.hy * Math.abs(start.axes[1].x) + rotationalPad + padding;
  const y = shape.hx * Math.abs(start.axes[0].y) + shape.hy * Math.abs(start.axes[1].y) + rotationalPad + padding;
  return { minX: start.x + Math.min(0, travelX) - x, maxX: start.x + Math.max(0, travelX) + x,
    minY: start.y + Math.min(0, travelY) - y, maxY: start.y + Math.max(0, travelY) + y };
}

function separation(a, b, seconds = 0) {
  const fa = pose(a, seconds), fb = pose(b, seconds);
  const dx = fb.x - fa.x, dy = fb.y - fa.y;
  let best = { gapM: -Infinity };
  for (const [shape, basis] of [[a, fa], [b, fb]]) {
    for (let axisIndex = 0; axisIndex < 2; axisIndex++) {
      const axis = basis.axes[axisIndex];
      const signed = dot(dx, dy, axis);
      const gapM = Math.abs(signed) - projectedRadius(a, fa, axis) - projectedRadius(b, fb, axis);
      if (gapM <= best.gapM) continue;
      const sign = signed < 0 ? -1 : 1;
      best = { gapM, nx: sign * axis.x, ny: sign * axis.y, referenceA: shape === a, axisIndex, fa, fb };
    }
  }
  return best;
}

export function contactGap(a, b) {
  return separation(a, b).gapM;
}

function face(shape, basis, axisIndex, sign) {
  const axis = basis.axes[axisIndex], tangent = basis.axes[1 - axisIndex];
  const offset = sign * (axisIndex === 0 ? shape.hx : shape.hy);
  return { x: basis.x + axis.x * offset, y: basis.y + axis.y * offset,
    tangent, half: axisIndex === 0 ? shape.hy : shape.hx };
}

function clippedPoints(a, b, sat) {
  const { referenceA, axisIndex, fa, fb, nx, ny } = sat;
  const refFrame = referenceA ? fa : fb, incFrame = referenceA ? fb : fa;
  const normal = { x: referenceA ? nx : -nx, y: referenceA ? ny : -ny };
  const ref = face(referenceA ? a : b, refFrame, axisIndex, Math.sign(dot(normal.x, normal.y, refFrame.axes[axisIndex])));
  const projections = incFrame.axes.map(axis => dot(normal.x, normal.y, axis));
  const i = Math.abs(projections[0]) >= Math.abs(projections[1]) ? 0 : 1;
  const inc = face(referenceA ? b : a, incFrame, i, -Math.sign(projections[i]));
  const base = dot(inc.x - ref.x, inc.y - ref.y, ref.tangent);
  const slope = dot(inc.tangent.x, inc.tangent.y, ref.tangent);
  let min = -inc.half, max = inc.half;
  if (Math.abs(slope) > 1e-12) {
    const lower = (-ref.half - base) / slope, upper = (ref.half - base) / slope;
    min = Math.max(min, Math.min(lower, upper));
    max = Math.min(max, Math.max(lower, upper));
  }
  if (min > max) return [];
  return (max - min > skinM ? [min, max] : [(min + max) / 2]).flatMap(t => {
    const x = inc.x + t * inc.tangent.x, y = inc.y + t * inc.tangent.y;
    const depth = -dot(x - ref.x, y - ref.y, normal);
    return depth >= -skinM ? [{ xM: x + normal.x * depth / 2, yM: y + normal.y * depth / 2 }] : [];
  });
}

export function contactManifold(a, b) {
  const sat = separation(a, b);
  if (sat.gapM > skinM) return null;
  const points = clippedPoints(a, b, sat);
  if (!points.length) return null;
  return { a, b, nx: sat.nx, ny: sat.ny, points, penetrationM: Math.max(0, -sat.gapM) };
}

// A fixed separating axis gives a lower bound on the time to first contact.
// Translation is exact on that axis and each rotating support is Lipschitz bounded by R |omega|.
export function timeOfImpact(a, b, duration) {
  const vx = (b.car?.vxMps ?? 0) - (a.car?.vxMps ?? 0), vy = (b.car?.vyMps ?? 0) - (a.car?.vyMps ?? 0);
  const angular = a.radius * Math.abs(a.car?.yawRateRadS ?? 0) + b.radius * Math.abs(b.car?.yawRateRadS ?? 0);
  let t = 0;
  for (let iteration = 0; iteration < 64; iteration++) {
    const { gapM, nx, ny } = separation(a, b, t);
    if (gapM <= skinM) return t > 0 ? t : null;
    const rate = angular - (vx * nx + vy * ny);
    if (rate <= 0) return null;
    const advance = (gapM - skinM * 0.05) / rate;
    if (advance > duration - t) return null;
    t += advance;
  }
  // Grazing motion can make the forward bound small. Subdivide the remainder
  // and discard intervals only when the separating axis proves them empty.
  function search(lo, hi) {
    const mid = (lo + hi) / 2;
    const { gapM, nx, ny } = separation(a, b, mid);
    const closingBound = Math.abs(vx * nx + vy * ny) + angular;
    if (gapM > closingBound * (hi - lo) / 2 + skinM * 0.05) return null;
    if (closingBound * (hi - lo) <= skinM * 0.5) return mid;
    return search(lo, mid) ?? search(mid, hi);
  }
  return search(t, duration);
}

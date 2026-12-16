export const FINITE_TIMING_GATES = 'finite-timing-gates/1';

export function createTimingGate(route, sM) {
  const origin = route.sample(sM, 0);
  const before = route.sample(sM - 0.5, 0);
  const after = route.sample(sM + 0.5, 0);
  const angle = before.xM === after.xM && before.yM === after.yM
    ? origin.angle : Math.atan2(after.yM - before.yM, after.xM - before.xM);
  return { sM, xM: origin.xM, yM: origin.yM, c: Math.cos(angle), s: Math.sin(angle),
    leftM: route.track.leftM, rightM: route.track.rightM, lengthM: route.lengthM, closed: route.closed };
}

// A timestamp requires forward travel across the finite segment. The body
// can point sideways in a legitimate crossing. Lap validity is a separate check.
export function forwardTimingPassage(gate, before, after, projectedSM) {
  const dx = before.xM - gate.xM, dy = before.yM - gate.yM;
  const ex = after.xM - gate.xM, ey = after.yM - gate.yM;
  const start = dx * gate.c + dy * gate.s, end = ex * gate.c + ey * gate.s;
  if (start >= 0 || end < 0) return null;
  const fraction = -start / (end - start);
  const side = -(dx + fraction * (ex - dx)) * gate.s + (dy + fraction * (ey - dy)) * gate.c;
  if (side < -gate.rightM || side > gate.leftM) return null;
  // Avoid a passage owned by another branch of a nearby hairpin.
  const gap = Math.abs(projectedSM - gate.sM);
  const chainageGap = gate.closed ? Math.min(gap, gate.lengthM - gap) : gap;
  return chainageGap <= Math.max(gate.leftM, gate.rightM) + Math.hypot(ex - dx, ey - dy) ? fraction : null;
}

import { progressGap } from './gt3V2Driver.js';

// Keep the former observation range and add fast closing traffic and spatially close track branches.
export function selectV2Rivals(ego, field, route) {
  const rivals = [];
  for (const other of field) {
    if (other.id === ego.id) continue;
    const gapM = progressGap(route, ego.sM, other.sM);
    const frontReach = Math.max(105, ego.speedMps * 3 + 18, Math.max(0, ego.alongMps - other.alongMps) * 12 + 18);
    const rearReach = Math.max(55, Math.max(0, other.alongMps - ego.alongMps) * 12 + 18);
    const spatiallyNear = Math.hypot(other.xM - ego.xM, other.yM - ego.yM) < 8 + Math.max(ego.speedMps, other.speedMps) * 0.6;
    if ((gapM > frontReach || gapM < -rearReach) && !spatiallyNear) continue;
    rivals.push({ id: other.id, dM: other.dM, alongMps: other.alongMps, acrossMps: other.acrossMps,
      headingErrorRad: other.headingErrorRad, gapM, axMps2: other.axMps2, paceScale: other.paceScale,
      gear: other.gear, intentOffsetM: other.intentOffsetM });
  }
  return rivals;
}

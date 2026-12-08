import { createCompetitiveStrategy } from './gt3V2Competitive.js';
import { progressGap } from './gt3V2Driver.js';
import { eliteQualificationFor } from './gt3V2EliteQualification.js';

export function preparePackQualification(route, calibration, variant) {
  const policy = eliteQualificationFor(route.track, route.wet);
  if (!policy) return null;
  const buffered = variant === 'buffered';
  const strategy = createCompetitiveStrategy(route, calibration, {
    level: 'elite', stabilized: true, ...policy,
    ...(buffered && { utilization: Math.min(.72, policy.utilization) })
  });
  if (!strategy) return null;
  return {
    variant, strategy,
    canUse(ego, field, recovering) {
      if (recovering || ego.finished) return false;
      if (!buffered) return true;
      return field.every(other => {
        if (other.id === ego.id) return true;
        const gap = progressGap(route, ego.sM, other.sM);
        const closure = Math.max(0, Math.sign(gap) * (ego.alongMps - other.alongMps));
        // Hand back to the stabilized free-space controller before opponents
        // enter its tactical window. RacePlanner still owns reserved corridors.
        return Math.abs(gap) > (gap >= 0 ? 145 : 80) + .9 * ego.speedMps + 3 * closure;
      });
    }
  };
}

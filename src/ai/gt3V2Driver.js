import { BODY_LENGTH_M, BODY_WIDTH_M } from '../physics/v2CollisionGeometry.js';
import { clamp } from '../physics/v2Forces.js';
import { GT3_V2, GRAVITY_MPS2, PHYSICS_TICK_HZ } from '../physics/v2Parameters.js';
import { bodyVelocity, v2WheelLocations } from '../physics/v2Vehicle.js';

export const V2_DRIVER_VERSION = 'gt3-v2-control-1';
const wheelbaseM = GT3_V2.cgToFrontM + GT3_V2.cgToRearM;
export const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const progressGap = (route, from, to) => route.closed
  ? ((to - from + 1.5 * route.lengthM) % route.lengthM) - 0.5 * route.lengthM : to - from;

const materialGrip = (material, wet) => material.frictionScale * (wet ? material.wetScale : 1);

export function prepareV2Route(track, wet) {
  const { points } = track.descriptor;
  let distance = 0;
  const segments = points.slice(0, track.closed ? points.length : -1).flatMap((a, index) => {
    const b = points[(index + 1) % points.length];
    const dx = b.xM - a.xM, dy = b.yM - a.yM;
    const length = Math.hypot(dx, dy);
    if (length < 1e-7) return [];
    const row = { a, dx, dy, length, sM: distance, angle: Math.atan2(dy, dx) };
    distance += length;
    return [row];
  });
  function sample(sM, offsetM = 0) {
    const s = track.closed ? ((sM % distance) + distance) % distance : clamp(sM, 0, distance);
    let lo = 0, hi = segments.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (segments[mid].sM <= s) lo = mid;
      else hi = mid - 1;
    }
    const { a, dx, dy, sM: start, length, angle } = segments[lo];
    const t = (s - start) / length;
    return { xM: a.xM + dx * t - dy / length * offsetM, yM: a.yM + dy * t + dx / length * offsetM, angle };
  }
  function curvature(sM) {
    const from = track.closed ? sM - 7 : Math.max(0, sM - 7);
    const to = track.closed ? sM + 7 : Math.min(distance, sM + 7);
    return angleDelta(sample(to).angle, sample(from).angle) / Math.max(1, to - from);
  }
  const roadGrip = wet ? GT3_V2.wetFrictionScale : 1;
  const lateralBudget = Math.min(5.8, 0.50 * GT3_V2.dryMuLateral * GRAVITY_MPS2 * roadGrip);
  const brakeBudget = 0.49 * GT3_V2.dryMuLong * GRAVITY_MPS2 * roadGrip;
  const caps = segments.map(row => Math.min(48, Math.sqrt(lateralBudget / Math.max(0.001, Math.abs(curvature(row.sM))))));
  if (!track.closed) caps[caps.length - 1] = Math.min(caps.at(-1), Math.sqrt(2 * brakeBudget * segments.at(-1).length));
  if (track.closed || segments.length > 1) {
    for (let pass = 0; pass < (track.closed ? 2 : 1); pass++) {
      for (let i = caps.length - (track.closed ? 1 : 2); i >= 0; i--) {
        caps[i] = Math.min(caps[i], Math.sqrt(caps[(i + 1) % caps.length] ** 2 + 2 * brakeBudget * segments[i].length));
      }
    }
  }
  function speedAt(sM) {
    const s = track.closed ? ((sM % distance) + distance) % distance : clamp(sM, 0, distance);
    let lo = 0, hi = segments.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (segments[mid].sM <= s) lo = mid;
      else hi = mid - 1;
    }
    const segment = segments[lo];
    const limit = lo + 1 < caps.length || track.closed ? caps[(lo + 1) % caps.length] : 0;
    const remaining = Math.max(0, segment.sM + segment.length - s);
    return Math.min(caps[lo], Math.sqrt(limit ** 2 + 2 * brakeBudget * remaining));
  }
  return { track, wet, closed: track.closed, lengthM: distance, sample, curvature, speedAt, roadGrip, brakeBudget, lateralBudget };
}

export function observeV2Pilot(id, car, route, last, finished = false, point = route.track.project(car)) {
  const { xM, yM, yawRad, yawRateRadS, vxMps, vyMps, steerRad, gear } = car;
  const tangentX = Math.cos(point.angle), tangentY = Math.sin(point.angle);
  const { longMps, latMps } = bodyVelocity(car);
  const speedMps = Math.hypot(vxMps, vyMps);
  const surfaces = v2WheelLocations(car).map(route.track.sample);
  const grip = Math.min(...surfaces.map(material => materialGrip(material, route.wet)));
  const utilization = last?.tires.map((tire, i) => {
    const nominal = GT3_V2.referenceWheelLoadN * (tire.normalN / GT3_V2.referenceWheelLoadN) ** GT3_V2.loadExponent;
    return nominal > 0 ? Math.hypot(tire.longN / GT3_V2.dryMuLong, tire.latN / GT3_V2.dryMuLateral)
      / (nominal * materialGrip(surfaces[i], route.wet)) : 0;
  }) ?? [0, 0, 0, 0];
  return { id, xM, yM, yawRad, yawRateRadS, vxMps, vyMps, steerRad, gear, finished,
    sM: point.sM, dM: point.lateralM, tangentRad: point.angle, speedMps, longMps, latMps,
    alongMps: vxMps * tangentX + vyMps * tangentY, acrossMps: -vxMps * tangentY + vyMps * tangentX,
    headingErrorRad: angleDelta(yawRad, point.angle), betaRad: Math.atan2(latMps, Math.max(0.2, longMps)),
    axMps2: last?.ax ?? 0, ayMps2: last?.ay ?? 0,
    wheelSlipRatio: last?.wheelSlipRatio.slice() ?? [0, 0, 0, 0],
    slipAngleRad: last?.tires.map(tire => tire.relaxedSlipAngleRad) ?? [0, 0, 0, 0],
    surfaces: surfaces.map(material => material.id), grip, utilization,
    abs: last?.absActive ?? false, tc: last?.tcActive ?? false };
}

export function v2Paces(ego, route) {
  const gripRatio = clamp(ego.grip / route.roadGrip, 0.12, 1);
  const previewM = Math.max(1, ego.speedMps * 0.22);
  const curve = route.curvature(ego.sM + previewM);
  const local = Math.min(route.speedAt(ego.sM), route.speedAt(ego.sM + previewM),
    Math.sqrt(route.lateralBudget * gripRatio / Math.max(0.001, Math.abs(curve))));
  const edge = ego.dM < 0 ? route.track.rightM : route.track.leftM;
  // Use the signed projected lateral speed when the car is already leaving the available road.
  const departing = Math.sign(ego.dM) * ego.acrossMps > 1.4 && Math.abs(ego.dM) > edge - 2.5;
  const off = ego.surfaces.some(id => id !== 'TARMAC' && id !== 'KERB');
  const tireSaturated = Math.max(...ego.utilization) > 0.97;
  const drifting = Math.abs(ego.betaRad) > 0.32 || (tireSaturated && Math.abs(ego.betaRad) > 0.22);
  const recovery = off || drifting || departing;
  const recoveryMps = recovery ? Math.min(local, off ? 9 : 15, Math.max(5, ego.speedMps - 2.5)) : local;
  return { trackMps: local, recoveryMps, recovery, brakeMps2: Math.max(1, route.brakeBudget * gripRatio),
    lateralMps2: route.lateralBudget * gripRatio };
}

export function controlV2Pilot(ego, route, paces, plan, lateralMethod = 'pursuit', timing) {
  const lateralStart = timing?.clock();
  const previewM = clamp(3.5 + ego.speedMps * 0.32, 4, 17);
  const activeOffset = plan.state !== 'recover' && Math.abs(plan.offsetM - ego.dM) > 1.0;
  const lateralLimit = activeOffset ? Math.max(0.4, paces.lateralMps2 * (previewM / Math.max(5, ego.speedMps)) ** 2 * 0.85) : Infinity;
  const offset = clamp(plan.offsetM, ego.dM - lateralLimit, ego.dM + lateralLimit);
  const target = route.sample(ego.sM + previewM, offset);
  const heading = ego.speedMps > 2 ? Math.atan2(ego.vyMps, ego.vxMps) : ego.yawRad;
  const dx = target.xM - ego.xM, dy = target.yM - ego.yM;
  const pursuit = 2 * Math.sin(angleDelta(Math.atan2(dy, dx), heading)) / Math.max(2, Math.hypot(dx, dy));
  const curvature = lateralMethod === 'stanley' ? route.curvature(ego.sM + previewM * 0.55)
    + (angleDelta(target.angle, heading) + Math.atan2(0.7 * (offset - ego.dM), ego.speedMps + 4)) / wheelbaseM : pursuit;
  const slip = angleDelta(heading, ego.yawRad);
  const yawError = ego.speedMps * curvature - ego.yawRateRadS;
  const wheelAngle = Math.atan(wheelbaseM * curvature) + 0.65 * slip + 0.16 * yawError;
  const steer = clamp(wheelAngle / GT3_V2.maxSteerRad, -1, 1);
  const longitudinalStart = timing?.clock();
  if (timing) timing.record('lateralControl', longitudinalStart - lateralStart);
  const desiredMps = Math.min(paces.recoveryMps, plan.speedMps);
  const error = desiredMps - ego.speedMps;
  const brake = clamp((-error - 0.35) * 0.29, 0, 1);
  const throttle = brake > 0 || desiredMps < 0.12 ? 0 : clamp(0.075 + error * 0.16, 0, 1);
  if (timing) timing.record('longitudinalControl', timing.clock() - longitudinalStart);
  return { steer, throttle, brake };
}

export const V2_PILOT_DIMENSIONS = Object.freeze({ lengthM: BODY_LENGTH_M, widthM: BODY_WIDTH_M, tickHz: PHYSICS_TICK_HZ });

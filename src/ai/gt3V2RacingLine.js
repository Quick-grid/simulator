import { GRAVITY_MPS2, GT3_V2 } from '../physics/v2Parameters.js';
import { aerodynamicForces, clamp, engineTorqueAtRpm, normalLoads, tireForces } from '../physics/v2Forces.js';
import { barrierCollider, BODY_LENGTH_M, BODY_WIDTH_M, carCollider, contactGap } from '../physics/v2CollisionGeometry.js';

export const RACING_LINE_VERSION = '3.8-line-1';
export const EXPERIMENTAL_LINE_VERSION = '3.8.1-line-shapes-1';
export const EXPERIMENTAL_LINE_SHAPES = Object.freeze({
  wide: Object.freeze({ spacingM: 5, passes: 1200 }),
  flowing: Object.freeze({ spacingM: 8, passes: 480 }),
  coarse: Object.freeze({ spacingM: 11, passes: 360 })
});
const cache = new Map();
const mod = (n, size) => ((n % size) + size) % size;

// Uniform cubic B-spline. Position and its first and second derivatives
// agree on both sides of every knot, including the seam of a closed course.
function spline(points, stepM, closed, sM) {
  const segments = closed ? points.length : points.length - 1;
  const u = closed ? mod(sM / stepM, segments) : clamp(sM / stepM, 0, segments);
  const i = Math.floor(u), t = u - i, t2 = t * t, t3 = t2 * t;
  const neighbors = [-1, 0, 1, 2].map(j => points[closed
    ? mod(i + j, points.length) : clamp(i + j, 0, points.length - 1)]);
  const basis = [(1 - t) ** 3, 4 - 6 * t2 + 3 * t3, 1 + 3 * t + 3 * t2 - 3 * t3, t3];
  const first = [-3 * (1 - t) ** 2, -12 * t + 9 * t2, 3 + 6 * t - 9 * t2, 3 * t2];
  const second = [6 * (1 - t), -12 + 18 * t, 6 - 18 * t, 6 * t];
  const dot = (weights, name) => neighbors.reduce((sum, p, j) => sum + weights[j] * p[name], 0) / 6;
  const dx = dot(first, 'xM'), dy = dot(first, 'yM');
  return { xM: dot(basis, 'xM'), yM: dot(basis, 'yM'), angle: Math.atan2(dy, dx),
    curvature: (dx * dot(second, 'yM') - dy * dot(second, 'xM')) / Math.max(1e-9, Math.hypot(dx, dy) ** 3),
    offsetM: dot(basis, 'offsetM') };
}

function optimize(center, closed, width, iterations) {
  let offsets = center.map(() => 0);
  const n = center.length;
  for (let pass = 0; pass < iterations; pass++) {
    const world = center.map((p, i) => ({ x: p.xM + p.nx * offsets[i], y: p.yM + p.ny * offsets[i] }));
    offsets = offsets.map((offset, i) => {
      if (!closed && (i < 2 || i >= n - 2)) return 0;
      const at = delta => world[mod(i + delta, n)];
      const p = center[i];
      // Project the gradient of squared second differences onto the
      // road normal. The regularizer limits excursions on long straights.
      const dx = (4 * (at(-1).x + at(1).x) - at(-2).x - at(2).x) / 6 - at(0).x;
      const dy = (4 * (at(-1).y + at(1).y) - at(-2).y - at(2).y) / 6 - at(0).y;
      return clamp(offset + .33 * (dx * p.nx + dy * p.ny - .0008 * offset), -width.right, width.left);
    });
  }
  return offsets;
}

function envelope(speed, ay, wet, p, utilization, material) {
  const { dragN, downforceN } = aerodynamicForces(speed, p);
  const rolling = material.rollingCoefficient * (p.massKg * GRAVITY_MPS2 + downforceN);
  const peaks = ax => normalLoads(ax, ay, downforceN, p)
    .map(normalLoadN => tireForces({ normalLoadN, slipRatio: 0, slipAngleRad: 0, wet, surface: material }, p));
  const braking = peaks(-GRAVITY_MPS2 * .7);
  const driving = peaks(GRAVITY_MPS2 * .35);
  const remaining = tires => {
    const lateralCapacity = tires.reduce((sum, tire) => sum + tire.peakLatN, 0) * utilization;
    return Math.sqrt(Math.max(0, 1 - (p.massKg * Math.abs(ay) / Math.max(1, lateralCapacity)) ** 2));
  };
  const rearGrip = (driving[2].peakLongN + driving[3].peakLongN) * utilization * remaining(driving);
  const brakeGrip = Math.min((braking[0].peakLongN + braking[1].peakLongN) / p.frontBrakeShare,
    (braking[2].peakLongN + braking[3].peakLongN) / (1 - p.frontBrakeShare)) * utilization * remaining(braking);
  const brakeTorque = p.brakeTorqueNm / p.wheelRadiusM;
  const engine = Math.max(0, ...p.gears.map(gear => {
    const ratio = gear * p.finalDrive;
    const rpm = speed / p.wheelRadiusM * ratio * 60 / (2 * Math.PI);
    return rpm > p.upshiftRpm ? 0
      : engineTorqueAtRpm(Math.max(p.idleRpm, rpm), p) * ratio * p.drivelineEfficiency / p.wheelRadiusM;
  }));
  return { braking: (Math.min(brakeTorque, brakeGrip) + dragN + rolling) / p.massKg,
    driving: Math.max(0, (.9 * Math.min(engine, rearGrip) - dragN - rolling) / p.massKg) };
}

function lateralCapacity(speed, ay, wet, p, utilization, material) {
  const { downforceN } = aerodynamicForces(speed, p);
  const loads = normalLoads(0, ay, downforceN, p);
  const effectiveLoad = loads.reduce((sum, load) => sum + p.referenceWheelLoadN * (load / p.referenceWheelLoadN) ** p.loadExponent, 0);
  const grip = material.frictionScale * (wet ? material.wetScale ?? p.wetFrictionScale : 1);
  return effectiveLoad * grip * p.dryMuLateral * utilization / p.massKg;
}

function velocityProfile(rows, closed, wet, p, utilization, speedLimit) {
  const count = rows.length;
  const distance = rows.map((a, i) => {
    const b = rows[(i + 1) % count];
    return Math.hypot(b.xM - a.xM, b.yM - a.yM);
  });
  const curvature = rows.map((_, i) => Math.max(...[-2, -1, 0, 1, 2].map(j =>
    Math.abs(rows[closed ? mod(i + j, count) : clamp(i + j, 0, count - 1)].curvature))));
  const local = rows.map((row, i) => {
    let low = 0, high = speedLimit;
    for (let n = 0; n < 12; n++) {
      const v = (low + high) / 2, ay = v * v * curvature[i];
      if (ay <= lateralCapacity(v, ay, wet, p, utilization, row.material)) low = v;
      else high = v;
    }
    return low;
  });
  const pace = local.slice();
  if (!closed) pace[count - 1] = 0;
  for (let pass = 0; pass < (closed ? 3 : 2); pass++) {
    for (let i = closed ? count - 1 : count - 2; i >= 0; i--) {
      const next = (i + 1) % count, v = pace[next];
      const { braking } = envelope(v, v * v * curvature[i], wet, p, utilization, rows[i].material);
      pace[i] = Math.min(pace[i], Math.sqrt(v * v + 2 * braking * distance[i]));
    }
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const next = (i + 1) % count, v = pace[i];
      const { driving } = envelope(v, v * v * curvature[i], wet, p, utilization, rows[i].material);
      pace[next] = Math.min(pace[next], Math.sqrt(v * v + 2 * driving * distance[i]));
    }
  }
  const timeS = distance.slice(0, closed ? count : count - 1)
    .reduce((seconds, ds, i) => seconds + 2 * ds / Math.max(1, pace[i] + pace[(i + 1) % count]), 0);
  return { pace, local, timeS };
}

function verifyFootprint(track, barriers, point) {
  const c = Math.cos(point.angle), s = Math.sin(point.angle);
  const hl = BODY_LENGTH_M / 2, hw = BODY_WIDTH_M / 2;
  for (const x of [-hl, 0, hl]) for (const y of [-hw, hw]) {
    const surface = track.sample({ xM: point.xM + x * c - y * s, yM: point.yM + x * s + y * c });
    if (surface.id !== 'TARMAC') return false;
  }
  const body = carCollider('line', { ...point, yawRad: point.angle, vxMps: 0, vyMps: 0, yawRateRadS: 0 });
  return barriers.every(barrier => contactGap(body, barrier) >= .4);
}

export function prepareCompetitiveLine(route, p = GT3_V2, { kind = 'time', utilization = .66, shape } = {}) {
  const { track, wet, closed, lengthM } = route;
  if (shape !== undefined && (!closed || kind === 'center' || !Object.hasOwn(EXPERIMENTAL_LINE_SHAPES, shape))) {
    throw new RangeError('Invalid experimental racing line shape');
  }
  const geometry = EXPERIMENTAL_LINE_SHAPES[shape];
  const key = JSON.stringify([track.descriptor, p, wet, kind, utilization, shape]);
  if (cache.has(key)) return cache.get(key);
  const segments = Math.max(6, Math.ceil(lengthM / (geometry?.spacingM ?? 5)));
  const stepM = lengthM / segments;
  const denseCount = geometry ? segments * Math.ceil(stepM / (5 / 3)) : segments * 3;
  const denseStep = lengthM / denseCount;
  const center = Array.from({ length: closed ? segments : segments + 1 }, (_, i) => {
    const { xM, yM } = route.sample(i * stepM);
    const a = route.sample(i * stepM - 8), b = route.sample(i * stepM + 8);
    const angle = Math.atan2(b.yM - a.yM, b.xM - a.xM);
    return { xM, yM, nx: -Math.sin(angle), ny: Math.cos(angle) };
  });
  const marginM = wet ? 3.65 : 3.2;
  const width = { left: Math.max(0, track.leftM - marginM), right: Math.max(0, track.rightM - marginM) };
  const barriers = track.barriers.map(barrierCollider);
  const amplitudes = kind === 'center' ? [0] : kind === 'curvature' ? [1, .75, .4, 0] : [1, .82, .64, .42, .24, 0];
  const offsets = kind === 'center' ? center.map(() => 0) : optimize(center, closed, width, geometry?.passes ?? 240);
  const maxSpeed = p.upshiftRpm * 2 * Math.PI * p.wheelRadiusM / (60 * p.gears.at(-1) * p.finalDrive);
  const candidates = [];
  for (const amplitude of amplitudes) {
    const points = center.map((p, i) => {
      const offsetM = offsets[i] * amplitude;
      return { xM: p.xM + p.nx * offsetM, yM: p.yM + p.ny * offsetM, offsetM };
    });
    const sample = sM => spline(points, stepM, closed, sM);
    const rows = Array.from({ length: closed ? denseCount : denseCount + 1 }, (_, i) => {
      const row = sample(i * denseStep);
      return { ...row, sM: i * denseStep, material: track.sample(row) };
    });
    if (!rows.every(row => verifyFootprint(track, barriers, row))) continue;
    const profile = velocityProfile(rows, closed, wet, p, utilization, maxSpeed);
    const curveCost = rows.reduce((sum, row) => sum + row.curvature ** 2, 0) * denseStep;
    candidates.push({ amplitude, sample, rows, profile, curveCost });
    if (kind !== 'time') break;
  }
  candidates.sort((a, b) => a.profile.timeS - b.profile.timeS);
  const selected = candidates[0];
  // Some very narrow or barrier-constrained fixtures cannot certify even
  // the smoothed centerline. They retain the established planner and controls.
  if (!selected) return null;
  const read = (field, sM) => {
    const values = selected.profile[field];
    const u = closed ? mod(sM / denseStep, denseCount) : clamp(sM / denseStep, 0, denseCount);
    const i = Math.floor(u);
    return values[i] + (values[closed ? (i + 1) % values.length : Math.min(i + 1, values.length - 1)] - values[i]) * (u - i);
  };
  const line = Object.freeze({ version: geometry ? EXPERIMENTAL_LINE_VERSION : RACING_LINE_VERSION,
    ...(geometry && { shape }), kind, amplitude: selected.amplitude,
    estimateS: selected.profile.timeS, curvatureCost: selected.curveCost, utilization,
    sample: selected.sample, speedAt: s => read('pace', s), limitAt: s => read('local', s),
    points: () => selected.rows.map(({ material, ...row }, i) => ({ ...row, targetMps: selected.profile.pace[i] })) });
  if (cache.size >= 30) cache.delete(cache.keys().next().value);
  cache.set(key, line);
  return line;
}

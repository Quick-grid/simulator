import { performance } from 'node:perf_hooks';
import { sampleTrackDistance } from '../src/brakingBoards.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { createV2World } from '../src/physics/v2World.js';
import { kineticEnergyJ, v2WheelLocations } from '../src/physics/v2Vehicle.js';
import { carCollider, barrierCollider, contactGap } from '../src/physics/v2CollisionGeometry.js';
import { canonicalHash } from './gt3_training_store.js';
import { headlessTrack, monzaTestDriver } from './gt3_physics_track.js';
import { signedRaceGap } from '../src/ai/racePlanner.js';

const coast = Object.freeze({ steer: 0, throttle: 0, brake: 0 });
const brake = Object.freeze({ ...coast, brake: 1 });
const pos = (xM, yM) => ({ xM, yM });
const vehicle = (id, xM, yM, speedMps = 0, yawRad = 0) => ({ id, initial: { xM, yM, speedMps, yawRad } });
const wall = (id, x1, y1, x2, y2, thicknessM = 0.12) => ({
  id, a: pos(x1, y1), b: pos(x2, y2), thicknessM, provenance: 'synthetic'
});

export function straightGeometry(barriers = []) {
  return createV2TrackGeometry({ id: 'laboratory-straight', closed: false, points: [pos(-400, 0), pos(800, 0)],
    leftM: 5, rightM: 5, barriers });
}

export const contactScenarios = {
  front: { vehicles: [vehicle('a', -10, 0, 24)], barriers: [wall('wall', 0, -12, 0, 12)], ticks: 65 },
  side: { vehicles: [{ id: 'a', initial: { ...pos(0, -4), speedMps: 8, lateralMps: 12 } }],
    barriers: [wall('wall', -25, 0, 25, 0)], ticks: 70 },
  oblique: { vehicles: [vehicle('a', -9, -3, 28, 0.38)], barriers: [wall('wall', 0, -12, 0, 12)], ticks: 55 },
  slide: { vehicles: [{ id: 'a', initial: { ...pos(-10, -1.05), speedMps: 15, lateralMps: 0.18 } }],
    barriers: [wall('wall', -25, 0, 25, 0)], ticks: 120 },
  crawl: { vehicles: [vehicle('a', -2.49, 0, 0.25)], barriers: [wall('wall', 0, -8, 0, 8)], ticks: 150 },
  fastWall: { vehicles: [vehicle('a', -2.47, 0, 95)], barriers: [wall('wall', 0, -10, 0, 10, 0.01)], ticks: 35 },
  sweptCorner: { vehicles: [{ id: 'a', initial: { ...pos(-2.31, -1.524), yawRad: 0.22,
    speedMps: 95 * Math.cos(0.22), lateralMps: -95 * Math.sin(0.22) } }],
    barriers: [wall('peg', 0, -0.05, 0, 0.05, 0.01)], ticks: 30 },
  lateralTouch: { vehicles: [vehicle('a', 0, -1.2, 15, 0.03), vehicle('b', 0, 0.9, 15)], ticks: 65 },
  rear: { vehicles: [vehicle('a', -9, 0, 28), vehicle('b', 0, 0, 9)], ticks: 85 },
  carOblique: { vehicles: [vehicle('a', -8, -2, 26, 0.22), vehicle('b', 0, 0.4, 5, -0.25)], ticks: 75 },
  parked: { vehicles: [vehicle('a', 0, 0), vehicle('b', 4.8, 0)], ticks: 100 },
  overlapAtRest: { vehicles: [vehicle('a', 0, 0), vehicle('b', 4.75, 0)], ticks: 25 },
  fastPair: { vehicles: [vehicle('a', -2.51, 0, 90), vehicle('b', 2.51, 0, 90, Math.PI)], ticks: 40 },
  alongsideCurve: { vehicles: [vehicle('a', 0, -1.05, 15), vehicle('b', 0, 1.05, 15)],
    action: () => ({ ...coast, steer: 0.09, throttle: 0.09 }), ticks: 95 },
  nearWall: { vehicles: [vehicle('a', -7, 0, 20), vehicle('b', -2, 0, 0)],
    barriers: [wall('wall', 0.46, -8, 0.46, 8)], ticks: 85 },
  chain: { vehicles: [vehicle('a', -8, 0, 23), vehicle('b', 0, 0, 6), vehicle('c', 5.1, 0, 3)], ticks: 100 }
};

export function runContactScenario(name, { collect = true, reversed = false, substeps, calibration, wet = false } = {}) {
  const { vehicles, barriers = [], ticks, action = () => coast } = contactScenarios[name];
  const track = straightGeometry(barriers);
  const events = [];
  const world = createV2World({ track, vehicles: reversed ? [...vehicles].reverse() : vehicles,
    substeps, calibration, wet, onContact: collect ? event => events.push(event) : undefined });
  const ids = vehicles.map(row => row.id);
  const totalEnergy = () => ids.reduce((sum, id) => sum + kineticEnergyJ(world.pose(id)), 0);
  const energyBeforeJ = totalEnergy();
  let maxEnergyGainJ = 0, previousEnergy = energyBeforeJ, maxAbsYaw = 0, maxTickPenetrationM = 0;
  const trace = [];
  for (let i = 0; i < ticks; i++) {
    world.step(action);
    const energy = totalEnergy();
    maxEnergyGainJ = Math.max(maxEnergyGainJ, energy - previousEnergy);
    previousEnergy = energy;
    const states = ids.map(id => world.pose(id));
    maxAbsYaw = Math.max(maxAbsYaw, ...states.map(car => Math.abs(car.yawRateRadS)));
    const shapes = ids.map((id, index) => carCollider(id, states[index]));
    for (const [index, shape] of shapes.entries()) {
      for (const other of [...shapes.slice(index + 1), ...barriers.map(barrierCollider)]) {
        maxTickPenetrationM = Math.max(maxTickPenetrationM, -contactGap(shape, other));
      }
    }
    trace.push(states.map(({ xM, yM, yawRad, vxMps, vyMps, yawRateRadS }) => [xM, yM, yawRad, vxMps, vyMps, yawRateRadS]));
  }
  const state = ids.map(id => [id, world.pose(id)]);
  return { name, energyBeforeJ, energyAfterJ: totalEnergy(), maxEnergyGainJ, maxAbsYaw, maxTickPenetrationM,
    metrics: world.metrics, firstImpact: events.find(event => event.applied) ?? null,
    hash: canonicalHash({ state, trace }), state, events, trace };
}

export function runSurfaceBraking(yM, wet, calibration) {
  const world = createV2World({ track: straightGeometry(), wet, calibration, vehicles: [vehicle('a', 0, yM, 100 / 3.6)] });
  const samples = [];
  const first = v2WheelLocations(world.pose('a')).map(world.track.sample).map(surface => surface.id);
  let stop = null, peakYaw = 0;
  for (let tick = 1; tick <= 600; tick++) {
    const row = world.step(() => brake).a;
    const car = world.pose('a');
    peakYaw = Math.max(peakYaw, Math.abs(car.yawRateRadS));
    if (tick % 15 === 0) samples.push({ tick, xM: car.xM, yM: car.yM, speedMps: row.speedMps, surfaces: row.surfaces });
    if (row.speedMps < 0.25) {
      stop = { seconds: tick / 60, distanceM: car.xM, lateralM: car.yM - yM };
      break;
    }
  }
  return { wet, yM, first, peakYaw, stop, samples };
}

export function runSurfaceExcursion({ calibration, wet = false } = {}) {
  const world = createV2World({ track: straightGeometry(), wet, calibration, vehicles: [vehicle('a', 0, 0, 11, 0.40)] });
  const trace = [];
  const encountered = new Set();
  for (let tick = 0; tick < 1000; tick++) {
    const car = world.pose('a');
    const target = tick < 340 ? 12 : 0;
    const yawTarget = Math.max(-0.42, Math.min(0.42, (target - car.yM) * 0.25));
    const yawError = Math.atan2(Math.sin(yawTarget - car.yawRad), Math.cos(yawTarget - car.yawRad));
    const row = world.step(() => ({ ...coast, steer: Math.max(-0.7, Math.min(0.7, yawError * 1.8)),
      throttle: Math.max(0, Math.min(0.62, 0.14 + (11 - Math.hypot(car.vxMps, car.vyMps)) * 0.20)) })).a;
    for (const material of row.surfaces) encountered.add(material);
    if (tick % 10 === 0) trace.push({ tick, xM: car.xM, yM: car.yM, surfaces: row.surfaces });
  }
  return { encountered: [...encountered], last: trace.at(-1), metrics: world.metrics, trace, hash: canonicalHash(world.pose('a')) };
}

export function runContactStress(count = 300) {
  const seed = 32382;
  let rng = seed;
  const random = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const track = straightGeometry([wall('stress-wall', 15, -8, 15, 8, 0.04)]);
  const hashes = [];
  let maxResidualM = 0, maxContactEnergyGainJ = 0, relevant = 0, maxSweepPasses = 0;
  for (let scenario = 0; scenario < count; scenario++) {
    const vehicles = Array.from({ length: 4 }, (_, index) => ({ id: String(index), initial: {
      xM: -17 + index * 8, yM: (index % 2 ? 1 : -1) * 2.2,
      yawRad: (random() - 0.5) * 4, speedMps: 8 + random() * 85,
      lateralMps: (random() - 0.5) * 13, yawRateRadS: (random() - 0.5) * 3
    } }));
    const world = createV2World({ track, vehicles });
    for (let tick = 0; tick < 55; tick++) world.step(() => coast);
    const stats = world.metrics;
    maxResidualM = Math.max(maxResidualM, stats.maxResidualM);
    maxContactEnergyGainJ = Math.max(maxContactEnergyGainJ, stats.maxContactEnergyGainJ);
    maxSweepPasses = Math.max(maxSweepPasses, stats.maxSweepPasses);
    relevant += stats.relevant;
    hashes.push(canonicalHash(vehicles.map(({ id }) => world.pose(id))));
  }
  return { seed, count, maxResidualM, maxContactEnergyGainJ, relevant, maxSweepPasses, hash: canonicalHash(hashes) };
}

export const circuitIds = Object.freeze({ Monza: 16, Monaco: 8, Interlagos: 21, Spa: 14 });

export function circuitGeometry(id, barriers = []) {
  const track = headlessTrack(id);
  const isStreet = ['walls', 'barriers'].includes(track.trackData.escapeType);
  const bands = [{ material: 'KERB', widthM: 1.6 }, { material: 'RUNOFF', widthM: isStreet ? 1.4 : 3.4 }];
  if (!isStreet) bands.push({ material: 'GRAVEL', widthM: 6 });
  const geometry = createV2TrackGeometry({ id: `quick-grid-${id}`, leftM: track.widthM / 2, rightM: track.widthM / 2,
    provenance: 'quick-grid-centerline-experimental-bands', bands,
    points: track.path.map(({ x, y }) => pos(x, y)), barriers });
  return { track, geometry };
}

export function runCircuit(id, wet) {
  const { track, geometry } = circuitGeometry(id);
  const start = sampleTrackDistance(track.path, 0);
  const driver = monzaTestDriver(track);
  const world = createV2World({ track: geometry, wet, vehicles: [vehicle('a', start.x, start.y, 0, start.angle)] });
  const frames = [];
  let progressM = 0, point = geometry.project(world.pose('a')), offTicks = 0, peakKmh = 0, maxOffsetM = 0;
  for (let i = 0; i < 360 * 60 && progressM < track.lengthM; i++) {
    const car = world.pose('a');
    const action = driver(car, point);
    const row = world.step(() => action).a;
    const next = geometry.project(car);
    progressM += signedRaceGap(point.sM, next.sM, track.lengthM);
    point = next;
    peakKmh = Math.max(peakKmh, row.speedMps * 3.6);
    maxOffsetM = Math.max(maxOffsetM, Math.abs(point.lateralM));
    offTicks += Number(row.surfaces.some(surface => !['TARMAC', 'KERB'].includes(surface)));
    frames.push([car.xM, car.yM, car.vxMps, car.vyMps, car.yawRad, car.yawRateRadS, ...row.surfaces]);
  }
  return { id, name: track.trackData.name, wet, completed: progressM >= track.lengthM, seconds: world.tick / 60,
    lengthM: track.lengthM, progressM, offTicks, maxOffsetM, peakKmh, metrics: world.metrics,
    hash: canonicalHash({ frames, state: world.pose('a') }) };
}

export function runCircuitBarrierFixture() {
  const { track } = circuitGeometry(circuitIds.Monaco);
  const curve = track.path.reduce((best, row) => row.smoothedCurvature > best.smoothedCurvature ? row : best);
  const point = (forward, lateral) => pos(
    curve.x + Math.cos(curve.angle) * forward + curve.normalX * lateral,
    curve.y + Math.sin(curve.angle) * forward + curve.normalY * lateral
  );
  const a = point(-6, 8), b = point(6, 8), start = point(0, 1);
  const barriers = [wall('monaco-lab-segment', a.xM, a.yM, b.xM, b.yM)];
  const { geometry } = circuitGeometry(circuitIds.Monaco, barriers);
  const events = [];
  const world = createV2World({ track: geometry,
    vehicles: [vehicle('a', start.xM, start.yM, 12, curve.angle + Math.PI / 2)], onContact: event => events.push(event) });
  for (let tick = 0; tick < 100; tick++) world.step(() => coast);
  return { circuit: geometry.id, provenance: barriers[0].provenance, trackSM: curve.cumulativeDistance,
    firstImpact: events.find(event => event.relevant), metrics: world.metrics, hash: canonicalHash(world.pose('a')) };
}

export function runMonzaSurfaceFixture() {
  const { track, geometry } = circuitGeometry(circuitIds.Monza);
  const center = sampleTrackDistance(track.path, 120);
  const normalX = -Math.sin(center.angle), normalY = Math.cos(center.angle);
  return [false, true].flatMap(wet => [0, 0.2].map(offsetM => {
    const lateral = offsetM === 0 ? 0 : geometry.leftM + offsetM;
    const x = center.x + normalX * lateral, y = center.y + normalY * lateral;
    const world = createV2World({ track: geometry, wet, vehicles: [vehicle('a', x, y, 180 / 3.6, center.angle)] });
    const initialSurfaces = v2WheelLocations(world.pose('a')).map(geometry.sample).map(surface => surface.id);
    const surfaces = new Set(initialSurfaces);
    let stop = null;
    for (let tick = 1; tick <= 600; tick++) {
      const result = world.step(() => brake).a;
      for (const surface of result.surfaces) surfaces.add(surface);
      if (result.speedMps < 0.25) {
        const car = world.pose('a');
        stop = { distanceM: Math.hypot(car.xM - x, car.yM - y), seconds: tick / 60 };
        break;
      }
    }
    return { wet, lateral, stop, initialSurfaces, surfaces: [...surfaces], hash: canonicalHash(world.pose('a')) };
  }));
}

function benchmarkWorld(count, collect, ticks, warmup) {
  const { geometry } = circuitGeometry(circuitIds.Monza);
  const start = sampleTrackDistance(headlessTrack(circuitIds.Monza).path, 30);
  const c = Math.cos(start.angle), s = Math.sin(start.angle);
  const vehicles = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / 2), lateral = (i % 2 ? 1 : -1) * 1.02, along = -row * 5.02;
    return vehicle(String(i).padStart(2, '0'), start.x + c * along - s * lateral, start.y + s * along + c * lateral,
      12 + row * 0.18, start.angle);
  });
  let eventCount = 0;
  const world = createV2World({ track: geometry, vehicles, profileClock: () => performance.now(),
    onContact: collect ? event => { eventCount += Number(event.version === 1); } : undefined });
  for (let i = 0; i < warmup; i++) world.step(() => coast);
  const profileBefore = { ...world.profile };
  const eventsBefore = eventCount, candidatesBefore = world.metrics.broadPairs;
  const cpu = process.cpuUsage(), startMs = performance.now();
  for (let i = 0; i < ticks; i++) world.step(() => coast);
  const wallMs = performance.now() - startMs;
  const { user, system } = process.cpuUsage(cpu);
  const profileMs = Object.fromEntries(Object.entries(world.profile).map(([key, value]) => [key, value - profileBefore[key]]));
  const cpuMs = (user + system) / 1000;
  return { count, collect, ticks, wallMs, cpuMs, wallMsPerSimSecond: wallMs / (ticks / 60),
    cpuMsPerSimSecond: cpuMs / (ticks / 60), wallUsPerTick: wallMs * 1000 / ticks, wallUsPerSubstep: wallMs * 1000 / (ticks * 8),
    broadPairs: world.metrics.broadPairs - candidatesBefore, events: eventCount - eventsBefore, profileMs };
}

export function benchmarkWorldScaling() {
  return [1, 2, 4, 10, 20].flatMap(count => [false, true].map(collect => ({
    count, collect, runs: Array.from({ length: 3 }, () => benchmarkWorld(count, collect, 720, 100))
  })));
}

import { PHYSICS_TICK_HZ, V2_SUBSTEPS } from './v2Parameters.js';
import { advanceV2Substep, beginV2Tick, createV2Vehicle, finishV2Tick, kineticEnergyJ, moveV2Pose, v2WheelLocations } from './v2Vehicle.js';
import { barrierCollider, carCollider, contactGap, contactManifold, CONTACT_SKIN_M, NEAR_DISTANCE_M, sweptBounds,
  timeOfImpact } from './v2CollisionGeometry.js';
import { CONTACT_EVENT_VERSION, CONTACT_TOLERANCE_M, correctV2Penetration, solveV2Contacts, v2ContactVelocityChanges } from './v2Contacts.js';

const MAX_IMPACTS_PER_SUBSTEP = 512;
const POSITION_PASSES = 16;
const CONTACT_HOLD_M = 0.002;
const STATIC_CELL_M = 24;
const idOrder = (a, b) => a < b ? -1 : a > b ? 1 : 0;

function forCells(bounds, visit) {
  for (let x = Math.floor(bounds.minX / STATIC_CELL_M); x <= Math.floor(bounds.maxX / STATIC_CELL_M); x++) {
    for (let y = Math.floor(bounds.minY / STATIC_CELL_M); y <= Math.floor(bounds.maxY / STATIC_CELL_M); y++) visit(`${x},${y}`);
  }
}

function staticGrid(barriers) {
  const cells = new Map();
  for (const shape of barriers) {
    const entry = { shape, ...sweptBounds(shape, 0) };
    forCells(entry, key => {
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(entry);
    });
  }
  return cells;
}

function candidatePairs(cars, barriers, duration, padding) {
  if (cars.length < 2 && !barriers.size) return [];
  const entries = cars.map(shape => ({ shape, ...sweptBounds(shape, duration, padding) }));
  entries.sort((a, b) => a.minX - b.minX || idOrder(a.shape.id, b.shape.id));
  const pairs = [];
  for (let i = 0; i < entries.length; i++) {
    const a = entries[i];
    for (let j = i + 1; j < entries.length && entries[j].minX <= a.maxX; j++) {
      const b = entries[j];
      if (b.minY > a.maxY || a.minY > b.maxY) continue;
      pairs.push(idOrder(a.shape.id, b.shape.id) < 0 ? [a.shape, b.shape] : [b.shape, a.shape]);
    }
    if (barriers.size) {
      const local = new Set();
      forCells(a, key => {
        for (const b of barriers.get(key) ?? []) {
          if (b.minX > a.maxX || a.minX > b.maxX || b.minY > a.maxY || a.minY > b.maxY) continue;
          local.add(b.shape);
        }
      });
      for (const barrier of local) pairs.push([a.shape, barrier]);
    }
  }
  return pairs.sort(([a, b], [c, d]) => idOrder(a.id, c.id) || idOrder(b.id, d.id));
}

export function createV2World({ track, vehicles, wet = false, substeps = V2_SUBSTEPS, onContact, profileClock, calibration } = {}) {
  if (!track || !Array.isArray(vehicles) || !vehicles.length || ![4, 8, 16].includes(substeps)) throw new Error('Invalid V2 world');
  const ids = [...vehicles, ...track.barriers].map(entry => entry.id);
  if (ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length) throw new Error('V2 world requires unique IDs');
  const cars = vehicles.map(({ id, initial }) => carCollider(id, createV2Vehicle(initial, calibration))).sort((a, b) => idOrder(a.id, b.id));
  const barriers = staticGrid(track.barriers.map(barrierCollider));
  const dt = 1 / (PHYSICS_TICK_HZ * substeps);
  const profile = { surface: 0, forces: 0, detection: 0, resolution: 0, instrumentation: 0 };
  const metrics = { broadPairs: 0, proximity: 0, overlaps: 0, contacts: 0, impulses: 0, relevant: 0,
    sweptContacts: 0, maxPenetrationM: 0, maxResidualM: 0, maxContactEnergyGainJ: 0, maxSweepPasses: 0 };
  const timed = profileClock ? (key, run) => {
    const start = profileClock();
    const value = run();
    profile[key] += profileClock() - start;
    return value;
  } : (_key, run) => run();
  const wheelSurfaces = new Map();
  const surfaceIDs = car => v2WheelLocations(car).map(track.sample).map(surface => surface.id);
  let tick = 0;

  function advance(seconds) {
    for (const shape of cars) moveV2Pose(shape.car, seconds);
  }

  function reportContact(contact, substep, timeS, swept) {
    const { a, b, constraints, nx, ny, penetrationM } = contact;
    const normalNs = constraints.reduce((sum, point) => sum + point.normalNs, 0);
    const tangentNs = constraints.reduce((sum, point) => sum + point.tangentNs, 0);
    const approachMps = Math.max(...constraints.map(point => point.approachMps));
    const applied = normalNs > 1e-8;
    const relevant = approachMps >= 0.75 && normalNs >= 80;
    metrics.contacts++;
    metrics.impulses += Number(applied);
    metrics.relevant += Number(relevant);
    metrics.sweptContacts += Number(swept);
    metrics.maxPenetrationM = Math.max(metrics.maxPenetrationM, penetrationM);
    if (!onContact) return;
    timed('instrumentation', () => {
      onContact({ version: CONTACT_EVENT_VERSION, tick, substep, timeS, type: b.car ? 'vehicle' : 'barrier',
        participants: [a.id, b.id], barrierProvenance: b.provenance ?? null, swept,
        normal: [nx, ny], penetrationM, approachMps, normalNs, tangentNs, applied, relevant,
        points: constraints.map(point => ({ ...point.point, approachMps: point.approachMps,
          normalNs: point.normalNs, tangentNs: point.tangentNs })),
        velocityChanges: v2ContactVelocityChanges(contact),
        surfaces: [surfaceIDs(a.car), b.car ? surfaceIDs(b.car) : null] });
    });
  }

  function resolve(manifolds, substep, elapsed, swept) {
    if (!manifolds.length) return;
    const reports = [];
    timed('resolution', () => {
      const participants = new Set(manifolds.flatMap(({ a, b }) => b.car ? [a.car, b.car] : [a.car]));
      const energy = () => [...participants].reduce((sum, car) => sum + kineticEnergyJ(car), 0);
      const before = energy();
      solveV2Contacts(manifolds, contact => reports.push(contact));
      metrics.maxContactEnergyGainJ = Math.max(metrics.maxContactEnergyGainJ, energy() - before);
    });
    for (const contact of reports) reportContact(contact, substep, (tick * substeps + substep) * dt + elapsed, swept);
    timed('resolution', () => { for (const manifold of manifolds) correctV2Penetration(manifold); });
  }

  function manifoldsAt(padding, countProximity = false) {
    const result = [];
    for (const [a, b] of candidatePairs(cars, barriers, 0, padding)) {
      const manifold = contactManifold(a, b);
      if (manifold) result.push(manifold);
      if (countProximity) {
        if (manifold?.penetrationM > CONTACT_SKIN_M) metrics.overlaps++;
        if (!manifold && contactGap(a, b) <= NEAR_DISTANCE_M) metrics.proximity++;
      }
    }
    return result;
  }

  function auditPenetration(manifolds) {
    for (const row of manifolds) metrics.maxPenetrationM = Math.max(metrics.maxPenetrationM, row.penetrationM);
  }

  function advanceContacts(substep) {
    if (cars.length < 2 && !barriers.size) {
      timed('forces', () => advance(dt));
      return;
    }
    resolve(timed('detection', () => manifoldsAt(0, true)), substep, 0, false);
    let remaining = dt;
    for (let pass = 0; remaining > 1e-10; pass++) {
      if (pass === MAX_IMPACTS_PER_SUBSTEP) throw new Error(`V2 collision sweep limit at tick ${tick}, substep ${substep}`);
      metrics.maxSweepPasses = Math.max(metrics.maxSweepPasses, pass + 1);
      const { earliest, hold } = timed('detection', () => {
        const pairs = candidatePairs(cars, barriers, remaining, CONTACT_SKIN_M);
        metrics.broadPairs += pairs.length;
        let first = null;
        let hold = remaining;
        for (const [a, b] of pairs) {
          const gap = contactGap(a, b);
          if (gap <= CONTACT_SKIN_M) {
            // A separating or resting contact needs no subdivision. Cap the
            // displacement when rotation can push a corner into a neighbor.
            const angularSpeed = a.radius * Math.abs(a.car.yawRateRadS) + b.radius * Math.abs(b.car?.yawRateRadS ?? 0);
            const relativeSpeed = Math.hypot(a.car.vxMps - (b.car?.vxMps ?? 0), a.car.vyMps - (b.car?.vyMps ?? 0));
            if (angularSpeed * remaining > CONTACT_HOLD_M) hold = Math.min(hold, CONTACT_HOLD_M / (relativeSpeed + angularSpeed));
            continue;
          }
          const time = timeOfImpact(a, b, first ?? remaining);
          if (time !== null && (first === null || time < first)) first = time;
        }
        return { earliest: first, hold };
      });
      const travel = Math.min(earliest ?? remaining, hold);
      const reachedEnd = travel === remaining;
      timed('forces', () => advance(travel));
      remaining -= travel;
      if (reachedEnd && earliest === null) break;
      const atContact = timed('detection', () => manifoldsAt(CONTACT_SKIN_M));
      auditPenetration(atContact);
      resolve(atContact, substep, dt - remaining, earliest !== null && earliest === travel);
    }
    const final = timed('detection', () => manifoldsAt(CONTACT_SKIN_M));
    auditPenetration(final);
    const overlapping = final.filter(row => row.penetrationM > CONTACT_TOLERANCE_M);
    if (overlapping.length) resolve(overlapping, substep, dt, false);
    let residual = overlapping;
    for (let pass = 0; residual.length && pass < POSITION_PASSES; pass++) {
      residual = timed('detection', () => manifoldsAt(CONTACT_SKIN_M).filter(row => row.penetrationM > CONTACT_TOLERANCE_M));
      timed('resolution', () => { for (const row of residual) correctV2Penetration(row); });
    }
    const remainingOverlap = overlapping.length ? timed('detection', () => manifoldsAt(CONTACT_SKIN_M)) : final;
    for (const row of remainingOverlap) metrics.maxResidualM = Math.max(metrics.maxResidualM, row.penetrationM);
  }

  return {
    track, metrics, profile,
    pose: id => cars.find(shape => shape.id === id)?.car,
    get tick() { return tick; },
    step(controlsFor) {
      const frames = cars.map(shape => beginV2Tick(controlsFor(shape.id), { substeps }));
      for (let i = 0; i < substeps; i++) {
        timed('surface', () => {
          for (const { id, car } of cars) wheelSurfaces.set(id, v2WheelLocations(car).map(track.sample));
        });
        timed('forces', () => {
          for (const [index, shape] of cars.entries()) {
            advanceV2Substep(shape.car, frames[index], wheelSurfaces.get(shape.id), wet, true);
          }
        });
        advanceContacts(i);
      }
      tick++;
      return Object.fromEntries(cars.map(({ id, car }, index) => [id,
        { ...finishV2Tick(car, frames[index]), surfaces: wheelSurfaces.get(id).map(surface => surface.id) }]));
    }
  };
}

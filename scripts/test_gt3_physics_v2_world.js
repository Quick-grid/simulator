import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { createV2World } from '../src/physics/v2World.js';
import { fixedStepRunner } from '../src/physics/fixedStep.js';
import { createV2Vehicle, beginV2Tick, advanceV2Substep, moveV2Pose } from '../src/physics/v2Vehicle.js';
import { barrierCollider, carCollider, contactGap } from '../src/physics/v2CollisionGeometry.js';
import { GT3_V2 } from '../src/physics/v2Parameters.js';
import { assertPolicyPhysics, PHYSICS_V2, physicsTrainingContext } from './gt3_physics_environment.js';
import { circuitIds, contactScenarios, runCircuit, runCircuitBarrierFixture, runContactScenario, runContactStress, runMonzaSurfaceFixture,
  runSurfaceBraking, runSurfaceExcursion, straightGeometry } from './gt3_physics_v2_world_trials.js';

const coast = () => ({ steer: 0, throttle: 0, brake: 0 });
const geometry = straightGeometry();
const results = Object.fromEntries(Object.keys(contactScenarios).map(name => [name, runContactScenario(name)]));
const near = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is outside ${expected} ± ${tolerance}`);

test('world-space materials blend continuously and retain distinct wet grip', () => {
  let previous;
  for (let i = 0; i <= 600; i++) {
    const row = geometry.sample({ xM: 0, yM: i * 0.03 });
    assert.ok(row.wetScale > 0 && row.wetScale < 1);
    if (previous) assert.ok(Math.abs(row.frictionScale - previous.frictionScale) < 0.03);
    previous = row;
  }
  const names = [0, 5.8, 8, 12, 20].map(yM => geometry.sample({ xM: 0, yM }).id);
  assert.deepEqual(names, ['TARMAC', 'KERB', 'RUNOFF', 'GRAVEL', 'GRASS']);
  assert.equal(geometry.barriers.length, 0);
});

test('world coordinates distinguish parallel branches, hairpin and the closed seam', () => {
  const loop = createV2TrackGeometry({ id: 'hairpin', leftM: 2, rightM: 2, points: [
    { xM: 0, yM: 0 }, { xM: 60, yM: 0 }, { xM: 64, yM: 5 }, { xM: 60, yM: 10 }, { xM: 0, yM: 10 }
  ] });
  assert.equal(loop.project({ xM: 30, yM: 0.2 }).index, 0);
  assert.equal(loop.project({ xM: 30, yM: 9.8 }).index, 3);
  assert.equal(loop.project({ xM: 63.9, yM: 5.1 }).index, 2);
  assert.ok(loop.project({ xM: 0, yM: 0.1 }).sM > loop.lengthM - 0.2);
  assert.ok(loop.project({ xM: 0.1, yM: 0 }).sM < 0.2);
  assert.equal(loop.sample({ xM: -1, yM: -1 }).id, 'TARMAC');
  assert.notEqual(loop.sample({ xM: 30, yM: 5 }).id, 'TARMAC');
});

test('four wheels brake through asphalt, zebra, runoff, gravel and grass forces', () => {
  for (const wet of [false, true]) {
    const [asphalt, split, runoff, gravel, grass] = [0, 5.2, 9, 13, 22].map(yM => runSurfaceBraking(yM, wet));
    assert.deepEqual(asphalt.first, Array(4).fill('TARMAC'));
    assert.deepEqual(split.first, ['KERB', 'TARMAC', 'KERB', 'TARMAC']);
    assert.ok(split.peakYaw > 0.05 && asphalt.peakYaw === 0);
    assert.ok(asphalt.stop.distanceM < split.stop.distanceM && split.stop.distanceM < runoff.stop.distanceM);
    assert.ok(runoff.stop.distanceM < gravel.stop.distanceM && gravel.stop.distanceM < grass.stop.distanceM);
    assert.ok((wet ? asphalt.stop.distanceM > 40 : asphalt.stop.distanceM < 30));
  }
  const excursion = runSurfaceExcursion();
  assert.deepEqual(excursion.encountered, ['TARMAC', 'KERB', 'RUNOFF', 'GRAVEL']);
  assert.deepEqual(excursion.last.surfaces, Array(4).fill('TARMAC'));
  assert.equal(excursion.metrics.contacts, 0);
});

test('frontal, lateral and oblique wall impacts generate consistent impulses and yaw', () => {
  const front = results.front.firstImpact;
  const side = results.side.firstImpact;
  const oblique = results.oblique.firstImpact;
  near(front.normalNs, GT3_V2.massKg * front.approachMps * 1.06, 1e-5);
  near(front.velocityChanges[0][2], 0, 1e-10);
  assert.ok(Math.abs(side.tangentNs) > 100 && Math.abs(oblique.velocityChanges[0][2]) > 1);
  assert.ok(Math.abs(side.tangentNs) <= 0.45 * side.normalNs + 1e-8);
  assert.ok(results.slide.state[0][1].xM > 10 && results.slide.metrics.relevant === 0);
  assert.ok(results.crawl.metrics.impulses > 0 && results.crawl.metrics.relevant === 0);
  assert.ok(Math.abs(results.crawl.state[0][1].vxMps) < 0.002);
});

test('CCD catches a thin barrier, a closing pair and a corner missed at discrete endpoints', () => {
  const { fastWall, fastPair, sweptCorner } = results;
  assert.ok(fastWall.firstImpact.swept && fastWall.firstImpact.approachMps > 94);
  assert.ok(fastPair.firstImpact.swept && fastPair.firstImpact.approachMps > 179);
  assert.ok(fastWall.trace.every(([a]) => a[0] < 0));
  assert.ok(fastPair.trace.every(([a, b]) => a[0] < b[0]));
  const fixture = contactScenarios.sweptCorner;
  const probe = createV2Vehicle(fixture.vehicles[0].initial);
  const car = carCollider('a', probe), wall = barrierCollider(fixture.barriers[0]);
  assert.ok(contactGap(car, wall) > 0.01);
  const step = beginV2Tick(coast());
  advanceV2Substep(probe, step, Array(4).fill('TARMAC'), false, true);
  moveV2Pose(probe, step.dt);
  assert.ok(contactGap(car, wall) > 0.001);
  assert.ok(sweptCorner.firstImpact.swept && sweptCorner.firstImpact.timeS < step.dt);
  for (const substeps of [4, 16]) {
    const alternate = runContactScenario('sweptCorner', { substeps });
    assert.ok(alternate.firstImpact.swept && alternate.maxTickPenetrationM < 0.003);
  }
});

test('vehicle contacts conserve linear impulse and transfer angular momentum', () => {
  const rear = results.rear.firstImpact;
  const oblique = results.carOblique.firstImpact;
  assert.ok(rear.velocityChanges[0][0] < 0 && rear.velocityChanges[1][0] > 0);
  for (const impact of [rear, oblique]) {
    near(impact.velocityChanges[0][0] + impact.velocityChanges[1][0], 0, 1e-10);
    near(impact.velocityChanges[0][1] + impact.velocityChanges[1][1], 0, 1e-10);
  }
  assert.ok(Math.abs(oblique.velocityChanges[1][2]) > 1);
  assert.ok(results.lateralTouch.metrics.impulses > 0);
  assert.ok(results.nearWall.events.some(row => row.type === 'barrier' && row.applied));
  assert.ok(results.chain.events.some(row => row.participants.join('') === 'ab' && row.relevant));
  assert.ok(results.chain.events.some(row => row.participants.join('') === 'bc' && row.relevant));
});

test('parked contact, geometric penetration and proximity have separate meanings', () => {
  assert.ok(results.parked.metrics.contacts > 0 && results.parked.metrics.impulses === 0);
  assert.equal(results.parked.energyAfterJ, 0);
  assert.ok(results.overlapAtRest.metrics.overlaps > 0 && results.overlapAtRest.metrics.impulses === 0);
  assert.equal(results.overlapAtRest.energyAfterJ, 0);
  assert.ok(results.alongsideCurve.metrics.proximity > 0 && results.alongsideCurve.metrics.contacts === 0);
});

test('all integrated impacts stay finite, bounded and dissipative', () => {
  for (const row of Object.values(results)) {
    assert.ok(row.trace.every(tick => tick.every(car => car.every(Number.isFinite))), row.name);
    assert.ok(row.maxTickPenetrationM < 0.003 && row.metrics.maxResidualM < 0.003, row.name);
    assert.ok(row.metrics.maxContactEnergyGainJ < 1e-6, row.name);
    if (row.name !== 'alongsideCurve') assert.ok(row.maxEnergyGainJ < 1e-6, row.name);
  }
});

test('seeded four-car collisions with a barrier stay within the residual tolerance', () => {
  const stress = runContactStress();
  assert.ok(stress.relevant > 100 && stress.maxResidualM < 0.003);
  assert.ok(stress.maxContactEnergyGainJ < 1e-6);
});

test('event collection, initial ordering and render rate preserve the physical state', () => {
  const base = results.chain;
  for (const settings of [{ collect: false, reversed: true }, { collect: true }]) {
    const replay = runContactScenario('chain', settings);
    assert.equal(replay.hash, base.hash);
    assert.deepEqual(replay.metrics, base.metrics);
    if (settings.collect) assert.deepEqual(replay.events, base.events);
  }
  assert.equal(base.firstImpact.version, 1);
  assert.equal(base.firstImpact.surfaces[0].length, 4);
  const fixture = contactScenarios.fastPair;
  const replay = hz => {
    const world = createV2World({ track: geometry, vehicles: fixture.vehicles });
    const clock = fixedStepRunner(() => world.step(coast));
    for (let i = 1; i <= hz; i++) clock.advanceTo(i / hz, coast);
    return [world.tick, world.pose('a'), world.pose('b'), world.metrics];
  };
  assert.deepEqual(replay(30), replay(60));
  assert.deepEqual(replay(60), replay(144));
});

test('circuit adapters run clean laps, split braking and explicitly synthetic wall contact', () => {
  for (const id of Object.values(circuitIds)) {
    const row = runCircuit(id, id === circuitIds.Monaco);
    assert.ok(row.completed, row.name);
    assert.equal(row.offTicks + row.metrics.contacts, 0, row.name);
  }
  const braking = runMonzaSurfaceFixture();
  assert.equal(braking.length, 4);
  assert.ok(braking.every(row => row.stop));
  assert.deepEqual(braking[1].initialSurfaces, ['KERB', 'TARMAC', 'KERB', 'TARMAC']);
  const barrier = runCircuitBarrierFixture();
  assert.equal(barrier.firstImpact.barrierProvenance, 'synthetic');
  assert.ok(barrier.metrics.maxResidualM < 0.003);
});

test('world geometry and event schema are versioned separately from V1 policies', async () => {
  const historical = await physicsTrainingContext();
  const v2 = await physicsTrainingContext(PHYSICS_V2, { worldGeometry: geometry.descriptor });
  const different = await physicsTrainingContext(PHYSICS_V2, { worldGeometry: { ...geometry.descriptor, rightM: 4 } });
  assert.equal(v2.contactEventsVersion, 1);
  assert.equal(v2.supportsTraining, false);
  assert.notEqual(v2.fingerprint, different.fingerprint);
  assert.throws(() => assertPolicyPhysics(v2, { data: { fingerprint: historical.fingerprint } }), /different physics/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { V2_DRIVER_VERSION, controlV2Pilot, observeV2Pilot, prepareV2Route, v2Paces } from '../src/ai/gt3V2Driver.js';
import { followV2Speed, V2RacePlanner } from '../src/ai/gt3V2RacePlanner.js';
import { createV2Vehicle } from '../src/physics/v2Vehicle.js';
import { assertPolicyPhysics, physicsTrainingContext } from './gt3_physics_environment.js';
import { BLOCKED_WINDOW_TICKS, createV2Race, v2RaceContext } from './gt3_v2_race.js';
import { axisFixtures, finishFixture, soloFixtures, trafficFixtures } from './gt3_v2_race_fixtures.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} vs ${expected}`);
const traffic = trafficFixtures();
const fixture = name => [...axisFixtures, ...traffic].find(row => row.name === name);
function run(row, seconds = row.seconds, options = {}) {
  const race = createV2Race({ ...row, ...options });
  while (race.world.tick < seconds * 60 && (!row.stopAtFinish || race.finished < row.entrants.length)) race.step();
  return race.snapshot();
}
function assertClean(result) {
  assert.equal(result.metrics.contacts, 0);
  assert.equal(result.metrics.overlaps, 0);
  assert.ok(result.drivers.every(x => x.statistics.offTicks === 0 && x.statistics.projectionJumps === 0));
}

test('SI observation has read-only data by value and positive yaw steers left', () => {
  const route = prepareV2Route(fixture('straight-braking').track, false);
  const vehicle = createV2Vehicle({ xM: 28, yM: -0.7, yawRad: 0, speedMps: 25, lateralMps: -1.5, yawRateRadS: 0.12 });
  const ego = observeV2Pilot('a', vehicle, route);
  near(ego.alongMps, 25);
  near(ego.acrossMps, -1.5);
  near(ego.yawRateRadS, 0.12);
  near(ego.dM, -0.7);
  const before = structuredClone(vehicle), paces = v2Paces(ego, route);
  const command = controlV2Pilot(ego, route, paces, { offsetM: 0, speedMps: 8, state: 'follow' });
  assert.ok(command.steer > 0 && command.brake > 0 && command.throttle === 0);
  for (const key of ['steer', 'brake', 'throttle']) assert.ok(Math.abs(command[key]) <= 1);
  ego.xM = 999;
  ego.wheelSlipRatio[0] = 999;
  assert.deepEqual(vehicle, before);
});

test('track and traffic speed limits respond to moisture, curvature and closing distance', () => {
  const track = fixture('tight-corner').track;
  const dry = prepareV2Route(track, false), wet = prepareV2Route(track, true);
  assert.ok(dry.speedAt(135) < dry.speedAt(25));
  assert.ok(wet.speedAt(135) < dry.speedAt(135));
  assert.ok(dry.speedAt(110) < dry.speedAt(80));
  assert.ok(followV2Speed(20, 9, 12, 5) > followV2Speed(20, 9, 3, 5));
  assert.equal(followV2Speed(20, 0, 1, 5), 0);
});

test('candidate feasibility rejects insufficient width, friction, obstruction and time gaps', () => {
  const route = prepareV2Route(fixture('pass-wide-bend').track, false);
  const planner = new V2RacePlanner(route);
  const start = route.sample(139);
  const ego = observeV2Pilot('a', createV2Vehicle({ ...start, yawRad: start.angle, speedMps: 18 }), route);
  const paces = v2Paces(ego, route);
  assert.equal(planner.candidate(ego, [], paces, 20, 18), 'geometry');
  assert.equal(planner.candidate(ego, [], { ...paces, lateralMps2: 2 }, 3, 30), 'envelope');
  assert.equal(planner.candidate(ego, [{ ...ego, id: 'b', gapM: 1, dM: 0 }], paces, 0, 18), 'conflict');
  const barrierRoute = prepareV2Route(fixture('barrier-stop').track, false);
  const blocker = new V2RacePlanner(barrierRoute);
  assert.equal(blocker.candidate({ ...ego, sM: 66 }, [], paces, 0, 18), 'barrier');
});

test('synthetic steering, braking, grip recovery and an explicit barrier run through V2', () => {
  for (const row of axisFixtures) {
    const result = run(row, row.seconds, { diagnostics: true });
    assertClean(result);
    const pilot = result.drivers[0];
    assert.ok(pilot.lastProgressM > row.entrants[0].sM + 30);
    assert.ok(pilot.statistics.maxLateralM < 1.2);
    if (row.name === 'barrier-stop') {
      assert.ok(pilot.lastProgressM < 89 && pilot.samples.at(-1).actualMps < 0.4);
      assert.ok(pilot.statistics.limitationTicks.barrier > 0);
    }
    if (row.name === 'recover-slide') assert.ok(pilot.statistics.states.recover > 0);
  }
});

test('four circuits are completed in both conditions with timed sectors and no incidents', () => {
  for (const row of soloFixtures()) {
    const result = run(row);
    assertClean(result);
    const pilot = result.drivers[0];
    assert.ok(pilot.finished && pilot.finishSeconds < 300);
    assert.equal(pilot.sectors.length, 3);
    assert.equal(pilot.laps.length, 1);
    near(pilot.sectors.reduce((sum, sector) => sum + sector, 0), pilot.laps[0]);
  }
});

test('straight and curved passes finish on real physics, following and side-by-side stay clean', () => {
  for (const row of traffic.filter(row => row.clean && !row.durationGrid)) {
    const result = run(row);
    assertClean(result);
    if (row.pass) {
      const driver = result.drivers.find(row => row.id === 'chaser');
      assert.ok(driver.maneuvers.completed > 0, row.name);
      if (row.name === 'pass-wide-bend') {
        const route = prepareV2Route(row.track, false);
        assert.ok(Math.abs(route.curvature(driver.lastPass.sM)) > 0.008, 'pass must finish inside bend');
      }
    } else if (['follow', 'closing'].includes(row.name)) {
      const follower = result.drivers.find(row => row.id === 'chaser');
      assert.ok(follower.statistics.states.follow > 0);
      assert.equal(follower.maneuvers.completed, 0);
    }
  }
});

test('contact events from the compressed wet pack reach race statistics', () => {
  const row = fixture('late-compression-wet');
  const result = run(row, row.seconds, { diagnostics: true });
  assert.ok(result.metrics.impulses > 0 && result.contacts.some(row => row.type === 'vehicle' && row.applied));
  assert.ok(result.drivers.some(row => row.statistics.maxImpactMps > 1 && row.statistics.maxImpulseNs > 80));
  assert.ok(result.metrics.maxResidualM < 0.003);
});

test('clean 10-car races and 20-car stress grids advance through 30 s without prolonged blockage', () => {
  for (const row of traffic.filter(row => row.durationGrid)) {
    const result = run(row, 30);
    if (row.clean) assertClean(result);
    assert.ok(result.drivers.every(row => row.distanceM > 100 && row.statistics.maxBlockedTicks < BLOCKED_WINDOW_TICKS));
  }
});

test('classification freezes at the line while finished cars continue to drive and collide normally', () => {
  const race = createV2Race(finishFixture());
  while (race.finished < 2 && race.world.tick < 1600) race.step();
  const finished = race.snapshot();
  assert.equal(finished.drivers.filter(row => row.finished).length, 2);
  for (let i = 0; i < 400; i++) race.step();
  const cooled = race.snapshot();
  assertClean(cooled);
  assert.deepEqual(cooled.drivers.map(row => [row.id, row.position, row.finishSeconds, row.raceDistanceM]),
    finished.drivers.map(row => [row.id, row.position, row.finishSeconds, row.raceDistanceM]));
  assert.ok(cooled.drivers.every((row, i) => row.lastProgressM > finished.drivers[i].lastProgressM + 55
    && row.statistics.states.cooldown > 200));
});

test('30, 60 and 144 Hz, diagnostics and reversed input order replay the same race', () => {
  const f = fixture('pass-wide-bend');
  const replay = (hz, diagnostics, reverse) => {
    const race = createV2Race({ ...f, diagnostics, entrants: reverse ? f.entrants.slice().reverse() : f.entrants });
    for (let i = 1; i <= hz * 5; i++) race.advanceTo(i / hz);
    return race.snapshot();
  };
  const base = replay(60, false, false);
  assert.equal(base.ticks, 300);
  assert.equal(base.hash, replay(30, true, true).hash);
  assert.equal(base.hash, replay(144, false, false).hash);
  const impact = fixture('late-compression-wet');
  assert.equal(run(impact).hash, run(impact, impact.seconds, { diagnostics: true }).hash);
});

test('physics, geometry and driver contexts distinguish future policies and reject V1 champions', async () => {
  const track = fixture('pass-straight').track;
  const dry = await v2RaceContext(track, false), wet = await v2RaceContext(track, true);
  assert.equal(dry.driver, V2_DRIVER_VERSION);
  assert.notEqual(dry.fingerprint, wet.fingerprint);
  assert.equal(dry.supportsTraining, false);
  assert.throws(() => assertPolicyPhysics(dry, { data: { fingerprint: 'v1' } }), /different physics/);
  const legacy = await physicsTrainingContext();
  assert.notEqual(legacy.physicsFingerprint, dry.physicsFingerprint);
});

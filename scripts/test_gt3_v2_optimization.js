import assert from 'node:assert/strict';
import { test } from 'node:test';
import { V2PredictionFrame } from '../src/ai/gt3V2PredictionFrame.js';
import { V2RacecraftOptimized } from '../src/ai/gt3V2RacecraftOptimized.js';
import { selectV2Rivals } from '../src/ai/gt3V2Relevance.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { createV2Race } from './gt3_v2_race.js';
import { prepareV2Route, observeV2Pilot, v2Paces } from '../src/ai/gt3V2Driver.js';
import { v2Traffic } from '../src/ai/gt3V2RacePlanner.js';
import { racecraftFixtures, racecraftPerformanceFixture } from './gt3_v2_racecraft_fixtures.js';
import { finishFixture } from './gt3_v2_race_fixtures.js';

const straight = racecraftPerformanceFixture(2).track;
const observation = (id, sM, speedMps, dM = 0) => ({ id, sM, speedMps, longMps: speedMps,
  alongMps: speedMps, dM, acrossMps: 0, headingErrorRad: 0, axMps2: 0, gear: 2, paceScale: 1,
  ...prepareV2Route(straight, false).sample(sM, dM) });

test('one-tick prediction cache reuses samples between candidates and participants', () => {
  const route = prepareV2Route(straight, false), field = [observation('a', 140, 18), observation('b', 170, 16)];
  const frame = new V2PredictionFrame(route, field, V2_CALIBRATED, 120);
  const path = frame.path(field[1], route.brakeBudget, Infinity);
  const first = frame.sample(path, 12), size = path.samples.length;
  assert.equal(frame.path(field[1], route.brakeBudget, Infinity), path);
  assert.equal(frame.sample(path, 12), first);
  assert.equal(path.samples.length, size);
  assert.ok(frame.hits >= 2 && frame.misses === 1);
  assert.notEqual(frame.path(field[1], route.brakeBudget * 0.6, Infinity), path);
});

test('braking, lane intention, surface budget and a new observation invalidate the corresponding prediction', () => {
  const route = prepareV2Route(straight, false), initial = observation('b', 170, 26);
  const frame = new V2PredictionFrame(route, [initial], V2_CALIBRATED, 120);
  const old = frame.sample(frame.path(initial, route.brakeBudget, Infinity), 10);
  const braking = { ...initial, sM: 171, alongMps: 12, axMps2: -7, intentOffsetM: -3 };
  const next = new V2PredictionFrame(route, [braking], V2_CALIBRATED, 121);
  const actual = next.sample(next.path(braking, route.brakeBudget * 0.68, Infinity), 10);
  assert.ok(actual.sM < old.sM - 15 && next.field.get('b').intentOffsetM === -3);
  assert.equal(frame.field.get('b'), initial);
  assert.equal(next.tick, 121);
});

test('relevance retains fast rear traffic outside the earlier fixed range', () => {
  const route = prepareV2Route(straight, false);
  const ego = observation('ego', 300, 10), fast = observation('fast', 180, 40), distant = observation('slow', 170, 10);
  assert.ok(!v2Traffic(ego, [ego, fast, distant], route).some(p => p.id === 'fast'));
  const chosen = selectV2Rivals(ego, [ego, fast, distant], route);
  assert.ok(chosen.some(p => p.id === 'fast'));
  assert.ok(!chosen.some(p => p.id === 'slow'));
});

test('the immediate longitudinal guard reacts to braking between two strategic ticks', () => {
  const commands = [];
  const race = createV2Race({ track: straight, calibration: V2_CALIBRATED,
    entrants: [{ id: 'a', sM: 95, speedMps: 14, hardBrakeTick: 1 }, { id: 'b', sM: 77, speedMps: 18 }],
    onControl: row => { if (row.ego.id === 'b') commands.push(row); } });
  for (let i = 0; i < 6; i++) race.step();
  assert.ok(commands.slice(2).some(row => row.followingMps < commands[0].followingMps));
  assert.ok(commands.slice(2).some(row => row.action.brake > commands[0].action.brake));
  assert.equal(race.snapshot().metrics.contacts, 0);
});

test('profiling changes timings only and retains a deterministic replay', () => {
  const fixture = racecraftFixtures().find(row => row.name === 'A-straight');
  const run = profileClock => {
    const race = createV2Race({ ...fixture, calibration: V2_CALIBRATED, profileClock });
    for (let i = 0; i < 600; i++) race.step();
    return race;
  };
  const ordinary = run(undefined), profiled = run(() => performance.now());
  assert.equal(ordinary.snapshot().hash, profiled.snapshot().hash);
  assert.equal(profiled.profileCounts.longitudinalControl, 1200);
  assert.equal(profiled.profileCounts.lateralControl, 1200);
  assert.ok(profiled.cacheMetrics.hits > 0 && profiled.cacheMetrics.frames === 100);
});

test('a stale frame is bypassed when an observed rival changes before the next strategic update', () => {
  const route = prepareV2Route(straight, false);
  const race = createV2Race({ track: straight, calibration: V2_CALIBRATED,
    entrants: [{ id: 'ego', sM: 120, speedMps: 22 }, { id: 'rival', sM: 160, speedMps: 10 }] });
  const ego = observeV2Pilot('ego', race.world.pose('ego'), route);
  const other = observeV2Pilot('rival', race.world.pose('rival'), route);
  const planner = new V2RacecraftOptimized(route, 0, V2_CALIBRATED);
  planner.setFrame(new V2PredictionFrame(route, [ego, other], V2_CALIBRATED, 0));
  const changed = { ...ego, grip: ego.grip * 0.5 };
  const rivals = selectV2Rivals(changed, [changed, other], route);
  const result = planner.opportunity(changed, rivals, v2Paces(changed, route), rivals[0], -3);
  const fresh = new V2RacecraftOptimized(route, 0, V2_CALIBRATED)
    .opportunity(changed, rivals, v2Paces(changed, route), rivals[0], -3);
  assert.deepEqual(result, fresh);
});

test('formation positioning keeps a stable chosen lane when the immediate leader leaves the corridor', () => {
  const route = prepareV2Route(straight, false);
  const race = createV2Race({ track: straight, calibration: V2_CALIBRATED,
    entrants: [{ id: 'a', sM: 200, speedMps: 20, offsetM: 1.1 }, { id: 'b', sM: 240, speedMps: 15, offsetM: -1.1 }] });
  const ego = observeV2Pilot('a', race.world.pose('a'), route);
  const other = observeV2Pilot('b', race.world.pose('b'), route);
  const planner = new V2RacecraftOptimized(route, 1.1, V2_CALIBRATED);
  planner.setFrame(new V2PredictionFrame(route, [ego, other], V2_CALIBRATED, 0));
  planner.update(ego, selectV2Rivals(ego, [ego, other], route), v2Paces(ego, route), 0);
  assert.equal(planner.preferredM, 1.7);
  const next = { ...ego };
  planner.setFrame(new V2PredictionFrame(route, [next], V2_CALIBRATED, 6));
  const held = planner.update(next, [], v2Paces(next, route), 6);
  assert.equal(held.offsetM, 1.7);
});

test('cooldown keeps its lower pace while merging and checks the destination corridor before crossing it', () => {
  const samples = [];
  const race = createV2Race({ ...finishFixture(), calibration: V2_CALIBRATED,
    onControl: row => { if (row.ego.finished) samples.push(row); } });
  for (let i = 0; i < 1800; i++) race.step();
  assert.equal(race.finished, 2);
  assert.ok(samples.length > 0);
  assert.ok(samples.every(row => row.paces.recoveryMps <= row.paces.trackMps * 0.84 + 1e-9));
  assert.ok(samples.some(row => row.plan.mergeRisk));
  assert.equal(race.snapshot().metrics.contacts, 0);
});

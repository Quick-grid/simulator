import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createV2Race, v2RaceContext } from './gt3_v2_race.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { V2_TACTICAL_SCHEMA, v2Risk } from '../src/ai/gt3V2Racecraft.js';
import { V2_OPTIMIZED_PLANNER_VERSION } from '../src/ai/gt3V2RacecraftOptimized.js';
import { createRacecraftAudit } from './gt3_v2_racecraft_audit.js';
import { racecraftFixtures, racecraftPerformanceFixture } from './gt3_v2_racecraft_fixtures.js';
import { carCollider, contactGap } from '../src/physics/v2CollisionGeometry.js';

const fixtures = racecraftFixtures();
const row = name => fixtures.find(f => f.name === name);
const run = (f, extra = {}) => {
  const audit = createRacecraftAudit(f);
  const race = createV2Race({ ...f, calibration: V2_CALIBRATED, ...extra,
    onDecision: audit.onDecision, onControl: audit.onControl });
  audit.bind(race);
  for (let i = 0; i < f.seconds * 60; i++) race.step();
  return { state: race.snapshot(), audit: audit.result() };
};
const clean = s => {
  assert.equal(s.metrics.contacts, 0);
  assert.equal(s.metrics.overlaps, 0);
  assert.ok(s.drivers.every(p => p.statistics.offTicks === 0 && p.statistics.projectionJumps === 0));
};

test('opportunities on a straight, bend, wet surface and behind two opponents become maintained passes', () => {
  for (const f of fixtures.filter(f => f.expectation === 'maintained-pass')) {
    const { state, audit } = run(f);
    clean(state);
    const pilot = state.drivers.find(p => p.id === 'chaser');
    assert.ok(pilot.maneuvers.completed > 0, f.name);
    assert.ok(pilot.lastPass.maintained && pilot.lastPass.tick >= pilot.lastPass.clearTick + 60);
    const id = pilot.lastPass.maneuverId;
    const attempt = audit.attempts.find(m => m.id === id);
    assert.ok(attempt.laneTick !== null && attempt.alongsideTick !== null && attempt.maintainedTick !== null, f.name);
    assert.ok(attempt.minimumGapM < -7.6);
    assert.equal(new Set(audit.attempts.map(m => m.id)).size, audit.attempts.length);
  }
});

test('hairpin, side-by-side, dense traffic and an impossible narrow corridor preserve physical margins', () => {
  for (const name of ['C-hairpin', 'E-side-by-side', 'I-dense-10', 'J-no-opportunity']) {
    const { state } = run(row(name));
    clean(state);
    assert.ok(state.drivers.every(p => p.statistics.maxBlockedTicks < 180), name);
    if (name === 'J-no-opportunity') assert.ok(state.drivers.every(p => p.maneuvers.accepted === 0));
  }
});

test('rear traffic can invalidate an opening and a commitment can abort without switching sides through a car', () => {
  for (const name of ['F-lost-opportunity', 'G-abort']) {
    const { state, audit } = run(row(name));
    clean(state);
    assert.ok(audit.attempts.some(m => m.result === 'conflict'), name);
    assert.ok(audit.opportunities.some(p => p.rejection === 'conflict'), name);
    for (const attempt of audit.attempts) {
      const plans = audit.decisions.filter(d => d.commitment?.id === attempt.id);
      assert.ok(new Set(plans.map(d => d.commitment.offsetM)).size <= 1);
    }
  }
});

test('wet risk is measured from a viable earlier start and from scripted braking through the V2 integrator', () => {
  for (const name of ['risk-earlier-wet', 'risk-propagation-wet']) {
    const { state, audit } = run(row(name));
    clean(state);
    assert.ok(audit.risks.some(r => r.brake > 0 && r.stopM > 0));
    assert.ok(audit.risks.some(r => r.closingMps > 0 && r.gapM > 15));
  }
  const ego = { speedMps: 22, alongMps: 22, dM: 0, headingErrorRad: 0 };
  const risk = v2Risk(ego, [{ id: 'queue', gapM: 31, alongMps: 0, acrossMps: 0, dM: 0, headingErrorRad: 0 }], { brakeMps2: 4.51 });
  assert.ok(risk.marginM < 0 && risk.timeToConflictS < 2 && risk.safeMps < 12);
});

test('the unrecoverable wet initial compression retains both physical impulses', () => {
  const { state } = run(row('late-compression-wet'), { diagnostics: true });
  const impacts = state.contacts.filter(c => c.applied);
  assert.equal(impacts.length, 2);
  assert.ok(impacts[0].approachMps > 14 && impacts[1].approachMps > 10);
  assert.ok(state.metrics.maxResidualM < 0.003);
});

test('replays preserve result at 30, 60 and 144 Hz under reversed order and mutated observer copies', () => {
  const fixture = row('A-straight');
  const hashes = [30, 60, 144].map((hz, i) => {
    const race = createV2Race({ ...fixture, calibration: V2_CALIBRATED,
      entrants: i ? fixture.entrants.slice().reverse() : fixture.entrants,
      diagnostics: i === 0,
      onDecision: i === 0 ? r => { r.offsetM = 900; if (r.commitment) r.commitment.offsetM = 900; } : undefined,
      onControl: i === 0 ? r => { r.ego.alongMps = 0; r.action.throttle = 0; r.plan.speedMps = 0; } : undefined });
    for (let frame = 1; frame <= hz * 10; frame++) race.advanceTo(frame / hz);
    const s = race.snapshot();
    clean(s);
    return s.hash;
  });
  assert.equal(new Set(hashes).size, 1);
});

test('tactical identity distinguishes the fallback while retaining the calibrated physics fingerprint', async () => {
  const f = row('A-straight');
  const current = await v2RaceContext(f.track, false, 'pursuit', V2_CALIBRATED);
  const prior = await v2RaceContext(f.track, false, 'pursuit', V2_CALIBRATED, false);
  assert.equal(current.planner, V2_OPTIMIZED_PLANNER_VERSION);
  assert.equal(current.physicsFingerprint, '2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db');
  assert.equal(current.physicsFingerprint, prior.physicsFingerprint);
  assert.notEqual(current.fingerprint, prior.fingerprint);
  assert.equal(current.supportsTraining, false);
  const { state, audit } = run(f, { diagnostics: true });
  assert.ok(state.tacticalEvents.length > 0 && state.tacticalEvents.every(e => e.schema === V2_TACTICAL_SCHEMA));
  assert.ok(audit.decisions.every(e => e.schema === V2_TACTICAL_SCHEMA));
});

test('forecast scaling grids begin at distinct physical positions and exercise predictions without contacts', () => {
  const fixture = racecraftPerformanceFixture(20);
  const race = createV2Race({ ...fixture, calibration: V2_CALIBRATED });
  const shapes = fixture.entrants.map(p => {
    const pose = race.world.pose(p.id);
    assert.ok(Math.abs(pose.xM - p.sM) < 1e-10);
    return carCollider(p.id, pose);
  });
  for (let i = 0; i < shapes.length; i++) for (let j = i + 1; j < shapes.length; j++) {
    assert.ok(contactGap(shapes[i], shapes[j]) > 0);
  }
  for (let i = 0; i < 120; i++) race.step();
  const result = race.snapshot();
  clean(result);
  assert.ok(result.drivers.some(p => p.maneuvers.proposed > 0));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GT3_V2 } from '../src/physics/v2Parameters.js';
import { createV2Calibration, peakCrankPower, V2_CALIBRATED, ENGINE_POWER_ANCHOR_W, V2_CALIBRATION_ID } from '../src/physics/v2Calibration.js';
import { createV2Vehicle, stepV2 } from '../src/physics/v2Vehicle.js';
import { brakingTrial, accelerationTrial } from './gt3_physics_v2_trials.js';
import { runContactScenario, runSurfaceBraking } from './gt3_physics_v2_world_trials.js';
import { createV2Race, v2RaceContext } from './gt3_v2_race.js';
import { trafficFixtures } from './gt3_v2_race_fixtures.js';

test('GT3 power anchor applies only to an immutable selected torque curve', () => {
  const baseline = peakCrankPower(GT3_V2);
  const preliminary = peakCrankPower(V2_CALIBRATED);
  assert.ok(baseline.watts > 395_000 && baseline.watts < 395_100);
  assert.ok(Math.abs(preliminary.watts - ENGINE_POWER_ANCHOR_W) < 1e-7);
  assert.equal(preliminary.rpm, baseline.rpm);
  for (const key of Object.keys(GT3_V2).filter(key => key !== 'torqueCurve')) assert.equal(V2_CALIBRATED[key], GT3_V2[key]);
  assert.throws(() => { V2_CALIBRATED.torqueCurve[0][1] = 0; }, TypeError);
  assert.throws(() => createV2Calibration({ massKg: 900 }), /Unsupported V2/);
  assert.throws(() => createV2Vehicle({}, { ...V2_CALIBRATED }), /Unknown V2/);
  const a = createV2Vehicle({ speedMps: 38 }), b = createV2Vehicle({ speedMps: 38 }, V2_CALIBRATED);
  const controls = { steer: 0, throttle: 1, brake: 0 };
  for (let i = 0; i < 90; i++) {
    stepV2(a, controls);
    stepV2(b, controls);
  }
  assert.ok(b.vxMps > a.vxMps);
});

test('independent full-input braking and split surface runs preserve physical results', () => {
  for (const wet of [false, true]) {
    for (const abs of [false, true]) {
      assert.deepEqual(brakingTrial(180, wet, abs, 8, V2_CALIBRATED), brakingTrial(180, wet, abs));
    }
    assert.deepEqual(runSurfaceBraking(5.2, wet, V2_CALIBRATED), runSurfaceBraking(5.2, wet));
    const run = accelerationTrial(wet, true, 8, V2_CALIBRATED);
    assert.ok(run.t200S > run.t100S && run.t200S < 15);
  }
  for (const wet of [false, true]) {
    const result = runContactScenario('fastWall', { calibration: V2_CALIBRATED, wet });
    assert.ok(result.firstImpact.swept && result.metrics.maxResidualM < 0.003);
  }
});

test('calibrated replay is identical at 30, 60 and 144 Hz with diagnostics enabled or disabled', async () => {
  const fixture = trafficFixtures().find(row => row.name === 'pass-wide-bend');
  const runs = [[30, true], [60, false], [144, false]].map(([hz, diagnostic]) => {
    const counters = { decisions: 0, controls: 0 };
    const race = createV2Race({ ...fixture, calibration: V2_CALIBRATED, diagnostics: diagnostic,
      onDecision: diagnostic ? () => counters.decisions++ : undefined,
      onControl: diagnostic ? row => { row.action.throttle = 0; counters.controls++; } : undefined });
    for (let i = 1; i <= hz * 5; i++) race.advanceTo(i / hz);
    if (diagnostic) assert.ok(counters.decisions > 0 && counters.controls === 600);
    return race.snapshot();
  });
  assert.equal(new Set(runs.map(run => run.hash)).size, 1);
  assert.ok(runs.every(run => run.metrics.contacts === 0 && run.drivers.some(row => row.maneuvers.completed === 1)));
  const base = await v2RaceContext(fixture.track, fixture.wet);
  const calibrated = await v2RaceContext(fixture.track, fixture.wet, 'pursuit', V2_CALIBRATED);
  assert.equal(calibrated.physicsVersion, V2_CALIBRATION_ID);
  assert.notEqual(calibrated.physicsFingerprint, base.physicsFingerprint);
  assert.notEqual(calibrated.vehicleFingerprint, base.vehicleFingerprint);
  assert.equal(calibrated.geometryFingerprint, base.geometryFingerprint);
  assert.equal(calibrated.supportsTraining, false);
});

import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RECALIBRATION_PROBE } from '../src/diagnostics/recalibrationProbe.js';
import { historicalReplayEnvironment } from '../src/diagnostics/historicalReplayEnvironment.js';
import { stableSerialize } from '../src/ml/lineage/baselineManifest.js';
import { createV2Calibration, V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { tireForces } from '../src/physics/v2Forces.js';
import { PHYSICS_V2, physicsTrainingContext } from './gt3_physics_environment.js';

const digest = value => createHash('sha256').update(stableSerialize(value)).digest('hex');

test('recalibration has a separate immutable identity and the original calibration still hashes exactly', () => {
  assert.equal(digest(V2_CALIBRATED), '82025541c61933da8f5fd2f70d261713fc24f646aa2088d31ec6ace1c2d56179');
  assert.equal(digest(RECALIBRATION_PROBE.calibration), RECALIBRATION_PROBE.calibrationSha256);
  assert.notEqual(digest(V2_CALIBRATED), RECALIBRATION_PROBE.calibrationSha256);
  assert.equal(RECALIBRATION_PROBE.supportsTraining, false);
  assert(Object.isFrozen(RECALIBRATION_PROBE.calibration));
});

test('axle shape sensitivity retains the original combined-slip ceiling', () => {
  const modified = createV2Calibration({ rearLateralStiffnessScale: 1.25, rearLateralShapeC: 1.2 });
  const input = { slipRatio: 0.10, slipAngleRad: 0.25, normalLoadN: 3200 };
  const original = tireForces(input, modified);
  const experiment = tireForces(input, modified, modified.rearLateralShape);
  assert.notEqual(original.latN, experiment.latN);
  assert.equal(original.peakLatN, experiment.peakLatN);
  assert.equal(original.peakLongN, experiment.peakLongN);
  assert(Math.hypot(experiment.longN / experiment.peakLongN, experiment.latN / experiment.peakLatN) <= 1 + 1e-12);
  assert.throws(() => createV2Calibration({ rearLateralStiffnessScale: 2 }), /Unsupported/);
});

test('historical replay aliases require the exact audited build and matching timing policy', () => {
  const actual = { sourceSha256: '088f64944a89a5474c5b21e673f6d17093d23489a4e78cdcee3d6d643d4ed613' };
  const previous = 'f775797594a6c03c805eb309ce0a116df9b274fbc29bd80e9d89850ef5a6cd8f';
  const legacy = '9f37118390e7c45a280cfcf854a5424850197b1f1b51a710479f3dcc825a2edc';
  assert.equal(historicalReplayEnvironment(actual, previous, true).sourceSha256, previous);
  assert.equal(historicalReplayEnvironment(actual, legacy).sourceSha256, legacy);
  assert.equal(historicalReplayEnvironment(actual, legacy, true), actual);
  const mismatch = { sourceSha256: 'unreviewed' };
  assert.equal(historicalReplayEnvironment(mismatch, previous), mismatch);
});

test('Node lineage retains the canonical historical physics fingerprint and versions the probe separately', async () => {
  const historical = await physicsTrainingContext(PHYSICS_V2, { calibration: V2_CALIBRATED });
  const probe = await physicsTrainingContext(PHYSICS_V2, { calibration: RECALIBRATION_PROBE.calibration });
  assert.equal(historical.physicsFingerprint, '2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db');
  assert.equal(probe.physicsVersion, RECALIBRATION_PROBE.id);
  assert.notEqual(probe.physicsFingerprint, historical.physicsFingerprint);
  assert.notEqual(probe.fingerprint, historical.fingerprint);
  assert.equal(probe.supportsTraining, false);
});

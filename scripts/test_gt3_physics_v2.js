import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixedStepRunner } from '../src/physics/fixedStep.js';
import { GT3_V2, GRAVITY_MPS2 } from '../src/physics/v2Parameters.js';
import { aerodynamicForces, engineTorqueAtRpm, normalLoads, tireForces } from '../src/physics/v2Forces.js';
import { createV2Vehicle, kineticEnergyJ, resolveV2StaticContact, stepV2 } from '../src/physics/v2Vehicle.js';
import { assertPolicyPhysics, createHeadlessSession, PHYSICS_V1, PHYSICS_V2, physicsTrainingContext } from './gt3_physics_environment.js';
import { accelerationTrial, brakingTrial, circleTrial, energyTrials, monzaLap, oversteerTrial, renderReplay, slalomTrial } from './gt3_physics_v2_trials.js';
import { trainingEnvironment } from './gt3_training_store.js';

const controls = { steer: 0, throttle: 1, brake: 0 };
const near = (actual, expected, tolerance) => assert.ok(Math.abs(actual - expected) <= tolerance,
  `Expected ${actual} within ${tolerance} of ${expected}`);

test('the tire has a force peak, load sensitivity, and a combined-slip envelope', () => {
  const base = { slipRatio: 0.15, slipAngleRad: 0.18, normalLoadN: 3200 };
  const grip = tireForces(base);
  const reversed = tireForces({ ...base, slipRatio: -base.slipRatio, slipAngleRad: -base.slipAngleRad });
  assert.ok(grip.longN > 0 && grip.latN > 0);
  near(grip.longN, -reversed.longN, 1e-10);
  near(grip.latN, -reversed.latN, 1e-10);
  assert.ok(Math.hypot(grip.longN / grip.peakLongN, grip.latN / grip.peakLatN) <= 1 + 1e-12);
  const loaded = tireForces({ ...base, normalLoadN: 6400 });
  assert.ok(loaded.peakLongN > grip.peakLongN && loaded.peakLongN < 2 * grip.peakLongN);
  const unloaded = tireForces({ ...base, normalLoadN: 0 });
  assert.equal(unloaded.longN + unloaded.latN, 0);
  assert.equal(tireForces({ ...base, slipRatio: 0, slipAngleRad: 0 }).longN, 0);
  assert.ok(tireForces({ ...base, wet: true }).longN < grip.longN);
  assert.ok(tireForces({ ...base, surface: 'GRAVEL' }).longN < grip.longN);
  assert.ok(tireForces({ ...base, slipRatio: 1, slipAngleRad: 0 }).longN
    < tireForces({ ...base, slipAngleRad: 0 }).longN);
});

test('normal loads balance gravity and aero, and transfer in the expected direction', () => {
  const base = normalLoads(0, 0, 0);
  const driven = normalLoads(8, 0, 0);
  const cornering = normalLoads(-9, 12, 1500);
  const unloaded = normalLoads(0, 80, 0);
  near(base.reduce((a, b) => a + b), GT3_V2.massKg * GRAVITY_MPS2, 1e-9);
  near(cornering.reduce((a, b) => a + b), GT3_V2.massKg * GRAVITY_MPS2 + 1500, 1e-9);
  assert.ok(driven[0] < base[0] && driven[2] > base[2]);
  assert.ok(cornering[1] > cornering[0] && cornering[3] > cornering[2] && cornering[0] + cornering[1] > base[0] + base[1]);
  assert.ok(unloaded.every(load => load >= 0) && unloaded.includes(0));
  assert.deepEqual(aerodynamicForces(0), { dragN: 0, downforceN: 0 });
  const at20 = aerodynamicForces(20), at40 = aerodynamicForces(40);
  near(at40.dragN, 4 * at20.dragN, 1e-9);
  near(at40.downforceN, 4 * at20.downforceN, 1e-9);
  near(engineTorqueAtRpm(4850), (540 + 585) / 2, 1e-9);
});

test('straight acceleration uses multiple gears, and TC reduces driven-wheel spin', () => {
  const dry = accelerationTrial(false, true);
  const wet = accelerationTrial(true, true);
  const wetWithoutTC = accelerationTrial(true, false);
  assert.ok(dry.t100S > 3 && dry.t100S < 7 && dry.t200S > dry.t100S && dry.t200S < 18);
  assert.ok(wet.t100S > dry.t100S && wet.t100S < wetWithoutTC.t100S);
  assert.ok(wet.activeTicks > 0 && wet.launchPeakDrivenSlip < wetWithoutTC.launchPeakDrivenSlip);
  assert.ok(dry.gears.length >= 5 && dry.finalKmh < 310);
  assert.ok(dry.peakAccelerationMps2 < 10 && wet.peakAccelerationMps2 < dry.peakAccelerationMps2);
  for (const row of dry.samples) {
    near(row.yM, 0, 1e-9);
    near(row.yawRateRadS, 0, 1e-9);
    assert.ok([row.speedMps, row.axMps2, row.rpm, ...row.wheelSlipRatio].every(Number.isFinite));
  }
});

test('ABS shortens stops at both entry speeds and removes sustained wheel lock', () => {
  for (const speed of [100, 180]) {
    const dry = brakingTrial(speed, false, true);
    const wet = brakingTrial(speed, true, true);
    assert.ok(wet.stop.distanceM > dry.stop.distanceM);
    for (const aided of [dry, wet]) {
      const locked = brakingTrial(speed, aided.wet, false);
      assert.ok(aided.stop.distanceM < locked.stop.distanceM);
      assert.ok(aided.lockTicks === 0 && locked.lockTicks > 0 && aided.activeTicks > 0);
      assert.ok(aided.peakDecelerationMps2 > 8 && aided.peakDecelerationMps2 < 20);
      assert.equal(aided.energyIncreaseTicks + locked.energyIncreaseTicks, 0);
    }
  }
  const low = brakingTrial(100, false, true, 8).stop.distanceM;
  const high = brakingTrial(100, false, true, 16).stop.distanceM;
  near(low, high, high * 0.01);
});

test('steady cornering satisfies centripetal acceleration and nominal slalom reverses yaw', () => {
  for (const wet of [false, true]) {
    const circle = circleTrial(wet);
    near(circle.radiusM, circle.targetRadiusM, 1);
    near(circle.lateralMps2, circle.speedMps ** 2 / circle.radiusM, 0.1);
    const slalom = slalomTrial(wet);
    assert.ok(slalom.responses.every(row => row.yawResponseS > 0 && row.yawResponseS < 0.6));
  }
});

test('scripted countersteer recovers from induced oversteer on both surfaces', () => {
  for (const wet of [false, true]) {
    const neutral = oversteerTrial(wet, false);
    const corrected = oversteerTrial(wet, true);
    assert.ok(corrected.firstBelowThresholdS > 0 && corrected.firstBelowThresholdS < 1);
    assert.ok(corrected.finalSlipRad < 0.01 && corrected.peakSlipRad < neutral.peakSlipRad);
  }
});

test('passive energy decays, rest is exact, and a braked crawl settles', () => {
  const energy = energyTrials();
  assert.ok(energy.finalJ > 0 && energy.finalJ < energy.initialJ);
  assert.equal(energy.increases, 0);
  assert.equal(energy.parkedDistanceM, 0);
  assert.equal(energy.parkedYawRad, 0);
  assert.ok(energy.crawlingFinalMps < 1e-6);
});

test('static contact exchanges translation and yaw without adding kinetic energy', () => {
  const elastic = createV2Vehicle({ speedMps: 15 });
  const initial = kineticEnergyJ(elastic);
  const wall = { xM: 2, yM: 0.5, normalX: -1, normalY: 0 };
  assert.ok(resolveV2StaticContact(elastic, { ...wall, restitution: 1 }) > 0);
  assert.ok(elastic.yawRateRadS > 0);
  near(kineticEnergyJ(elastic), initial, 1e-8);
  assert.equal(resolveV2StaticContact(elastic, wall), 0);
  const dissipative = createV2Vehicle({ speedMps: 15 });
  resolveV2StaticContact(dissipative, wall);
  assert.ok(kineticEnergyJ(dissipative) < initial);
  assert.throws(() => resolveV2StaticContact(dissipative, { ...wall, restitution: 1.1 }), /Invalid V2 contact/);
});

test('fixed ticks reproduce the same replay across render rates and Monza across runs', () => {
  const replay = renderReplay(60);
  assert.equal(replay.ticks, 480);
  assert.deepEqual(renderReplay(30), replay);
  assert.deepEqual(renderReplay(144), replay);
  const dry = monzaLap({ physics: PHYSICS_V2 });
  const wet = monzaLap({ physics: PHYSICS_V2, condition: 'wet' });
  assert.ok(dry.finishedLap && wet.finishedLap);
  assert.equal(dry.offTicks + wet.offTicks, 0);
  assert.equal(dry.simulationHash, monzaLap({ physics: PHYSICS_V2 }).simulationHash);
  assert.notEqual(dry.simulationHash, wet.simulationHash);
});

test('V1 defaults to its historical fingerprint and V2 policies stay isolated', async () => {
  const v1 = createHeadlessSession();
  assert.equal(v1.physics, PHYSICS_V1);
  assert.ok(v1.step(controls).speedMps > 0);
  const v2 = createHeadlessSession({ physics: PHYSICS_V2 });
  assert.equal(v2.step(controls).surfaces.length, 4);
  const historical = await physicsTrainingContext();
  assert.deepEqual(historical, { ...await trainingEnvironment(), physics: PHYSICS_V1, supportsTraining: true });
  const v1Policy = { data: { fingerprint: historical.fingerprint } };
  assert.doesNotThrow(() => assertPolicyPhysics(historical, v1Policy));
  const experimental = await physicsTrainingContext(PHYSICS_V2);
  const alternative = await physicsTrainingContext(PHYSICS_V2, { substeps: 16 });
  assert.equal(experimental.physicsFingerprint, alternative.physicsFingerprint);
  assert.notEqual(experimental.fingerprint, alternative.fingerprint);
  assert.throws(() => assertPolicyPhysics(experimental, v1Policy), /different physics environment/);
  assert.throws(() => assertPolicyPhysics(experimental, { data: { fingerprint: experimental.fingerprint } }), /scripted controls/);
});

test('invalid inputs fail at the experimental boundaries', () => {
  assert.throws(() => createHeadlessSession({ physics: 'other' }), /Unknown physics engine/);
  assert.throws(() => createHeadlessSession({ condition: 'snow' }), /Unknown track condition/);
  assert.throws(() => createV2Vehicle({ speedMps: Infinity }), /Invalid V2 vehicle state/);
  const vehicle = createV2Vehicle();
  assert.throws(() => stepV2(vehicle, { ...controls, steer: NaN }), /Invalid physics controls/);
  assert.throws(() => stepV2(vehicle, controls, { surfaces: ['TARMAC'] }), /Invalid V2 surfaces/);
  assert.throws(() => stepV2(vehicle, controls, {}, { substeps: 3 }), /V2 requires/);
  const clock = fixedStepRunner(() => {});
  clock.advanceTo(0.1, () => controls);
  assert.throws(() => clock.advanceTo(0, () => controls), /must be monotonic/);
});

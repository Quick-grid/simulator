import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GT3_V2 as p, PHYSICS_V2_VERSION } from '../src/physics/v2Parameters.js';
import { relaxLateralSlip } from '../src/physics/v2Forces.js';
import { createV2Vehicle, kineticEnergyJ, stepV2 } from '../src/physics/v2Vehicle.js';
import { PHYSICS_V2, physicsTrainingContext } from './gt3_physics_environment.js';
import { runManeuver, runTransientTrials } from './gt3_physics_v2_transients.js';

const near = (actual, expected, tolerance) => assert.ok(Math.abs(actual - expected) <= tolerance,
  `Expected ${actual} within ${tolerance} of ${expected}`);
const cases = runTransientTrials();
const at = (kind, wet, entryMps, frequencyHz) => cases.maneuvers.find(row =>
  row.kind === kind && row.wet === wet && row.entryMps === entryMps && row.frequencyHz === frequencyHz);

test('relaxation reaches 63 percent after one length and is independent of step partition', () => {
  const target = 0.12, speed = 20, dt = p.lateralRelaxationLengthM / speed;
  const single = relaxLateralSlip(0, target, speed, dt);
  near(single, target * (1 - Math.exp(-1)), 1e-15);
  const half = relaxLateralSlip(0, target, speed, dt / 2);
  near(relaxLateralSlip(half, target, speed, dt / 2), single, 1e-15);
  assert.ok(relaxLateralSlip(single, -target, speed, dt / 10) < single);
  assert.ok(relaxLateralSlip(single, 0, 0, dt) < single);
});

test('the transient state produces no force at rest and does not energize a coasting weave', () => {
  const parked = createV2Vehicle();
  parked.lateralSlip.fill(0.1);
  stepV2(parked, { throttle: 0, brake: 1, steer: 1 });
  assert.equal(kineticEnergyJ(parked), 0);
  assert.ok(parked.lateralSlip.every(slip => slip < 0.1));
  for (const wet of [false, true]) {
    const car = createV2Vehicle({ speedMps: 16, lateralMps: 2, yawRateRadS: 0.2 });
    let previous = kineticEnergyJ(car);
    for (let tick = 0; tick < 600; tick++) {
      const { energyJ } = stepV2(car, { throttle: 0, brake: 0, steer: 0.14 * Math.sin(tick / 10) }, { wet });
      assert.ok(energyJ <= previous + 1e-6);
      previous = energyJ;
    }
  }
});

test('left and right inputs reflect the yaw and lateral response, with the wheels exchanged', () => {
  const left = createV2Vehicle({ speedMps: 18 }), right = createV2Vehicle({ speedMps: 18 });
  for (let tick = 0; tick < 240; tick++) {
    const steer = 0.12 * Math.sin(tick / 26);
    const a = stepV2(left, { throttle: 0.08, brake: 0, steer }, { wet: true });
    const b = stepV2(right, { throttle: 0.08, brake: 0, steer: -steer }, { wet: true });
    near(left.xM, right.xM, 1e-9);
    near(left.yM, -right.yM, 1e-9);
    near(a.momentNm, -b.momentNm, 1e-8);
    near(a.tires[0].normalN, b.tires[1].normalN, 1e-8);
    near(a.tires[2].latN, -b.tires[3].latN, 1e-8);
  }
});

test('steering maneuvers settle at moderate input and respect the combined tire envelope', () => {
  assert.equal(cases.maneuvers.length, 30);
  for (const row of cases.maneuvers) {
    assert.ok(row.rows.every(sample => Object.values(sample).every(value => typeof value !== 'number' || Number.isFinite(value))));
    assert.ok(row.audit.minNormalLoadN >= 0 && row.audit.maxNormalLoadResidualN < 1e-8);
    assert.ok(row.audit.maxYawResidualRadS < 1e-12 && row.audit.maxMomentResidualNm < 1e-8);
    assert.ok(row.audit.maxUtilization <= 1 + 1e-12);
    if (row.kind === 'step') {
      assert.ok(row.rise90S > 0 && row.settle5S >= row.rise90S && row.settle5S < 1);
      assert.ok(row.yawPeakRadS < row.yawMeanRadS * 1.12);
    }
  }
  const ramp = at('ramp', true, 23);
  assert.ok(ramp.peakLateralMps2 < ramp.kinematicDemandMps2 / 2 && ramp.audit.saturatedWheelSubsteps > 0);
  const circle = at('circle', true, 23);
  near(circle.meanLateralMps2, circle.meanSpeedMps ** 2 / circle.actualRadiusM, 0.2);
  assert.ok(circle.steeringExcessRad > at('circle', false, 23).steeringExcessRad);
  const brake = at('cornerBrake', true, 23);
  assert.ok(brake.initialBrakeAyMps2 < brake.brakeEntryAyMps2 && brake.peakDecelMps2 > 5);
  assert.ok(brake.audit.combinedClipsDuringBraking > 0 && brake.absTicks > 0);
});

test('phase lag grows with excitation frequency and converges at eight substeps', () => {
  for (const wet of [false, true]) {
    const slow = at('sine', wet, 23, 0.5), fast = at('sine', wet, 23, 1.5);
    assert.ok(fast.phaseLagFromRackDeg > slow.phaseLagFromRackDeg && fast.yawAmplitudeRadS < slow.yawAmplitudeRadS);
    const finer = runManeuver({ kind: 'sine', wet, speedMps: 23, frequencyHz: 1.5, substeps: 16 });
    near(fast.phaseLagFromRackDeg, finer.phaseLagFromRackDeg, 1);
    near(fast.gainPerS, finer.gainPerS, 0.03);
  }
});

test('lane changes track the corridor at nominal speed and expose wet saturation at higher speed', () => {
  for (const wet of [false, true]) {
    for (const speed of [14, 23]) {
      const row = at('lane', wet, speed);
      assert.ok(row.reachedExit && row.peakYM > 3 && row.peakAbsErrorM < 1);
      assert.ok(Math.abs(row.exitY) < 0.2);
    }
  }
  const fastDry = at('lane', false, 30), fastWet = at('lane', true, 30);
  assert.equal(fastDry.corridorExcursionTicks, 0);
  assert.ok(fastWet.corridorExcursionTicks > 0 && fastWet.audit.saturatedWheelSubsteps > 0);
});

test('the aggressive wet slalom preserves the physical limit through countersteering', () => {
  const car = createV2Vehicle({ speedMps: 23 });
  const unobserved = createV2Vehicle({ speedMps: 23 });
  let sample;
  for (let tick = 0; tick < 108; tick++) {
    const steer = tick < 30 ? 0 : tick < 90 ? 0.25 : -0.25;
    const action = { throttle: 0.08, brake: 0, steer };
    stepV2(car, action, { wet: true }, { onSubstep: row => { sample = row; } });
    stepV2(unobserved, action, { wet: true });
  }
  assert.deepEqual(car, unobserved);
  assert.ok(sample.steerAppliedRad < -0.09 && sample.betaRad < -0.25 && sample.yawRateRadS > 0);
  assert.ok(sample.tires.slice(0, 2).every(tire => tire.slipAngleRad > 0 && tire.latN > 0));
  const front = sample.tires[0].momentNm + sample.tires[1].momentNm;
  const rear = sample.tires[2].momentNm + sample.tires[3].momentNm;
  assert.ok(front > 7000 && rear < -7000 && Math.abs(front + rear) < 0.05 * front);
});

test('transient replay is deterministic across render rates and repeated maneuvers', async () => {
  const { 30: at30, 60: at60, 144: at144 } = cases.renderReplay;
  assert.equal(at30.ticks, 480);
  assert.deepEqual(at30, at60);
  assert.deepEqual(at30, at144);
  const options = { kind: 'lane', wet: true, speedMps: 23 };
  assert.equal(runManeuver(options).hash, at('lane', true, 23).hash);
  const context = await physicsTrainingContext(PHYSICS_V2);
  assert.equal(context.physicsVersion, PHYSICS_V2_VERSION);
  assert.equal(context.supportsTraining, false);
});

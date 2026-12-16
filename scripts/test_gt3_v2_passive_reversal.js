import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createV2Vehicle, advanceV2Substep, beginV2Tick, kineticEnergyJ } from '../src/physics/v2Vehicle.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { prototype, releaseReversedLateralSlip } from './gt3_v2_passive_reversal.js';

const command = { steer: 0, throttle: 0, brake: 0 };
const surfaces = ['TARMAC', 'TARMAC', 'TARMAC', 'TARMAC'];

test('projection releases only deformation that would act along the lateral flow', () => {
  const car = createV2Vehicle({ speedMps: 20, lateralMps: 0.2 }, V2_CALIBRATED);
  car.lateralSlip = [0.3, -0.25, 0.12, -0.10];
  const original = structuredClone(car);
  assert.equal(releaseReversedLateralSlip(car, command, 1 / 480), 2);
  assert.deepEqual(car, { ...original, lateralSlip: [0, -0.25, 0, -0.10] });
  assert.equal(kineticEnergyJ(car), kineticEnergyJ(original));
  assert.equal(prototype.supportsTraining, false);
});

test('opposite flows restore opposite lateral force without losing determinism', () => {
  function drive(lateralMps) {
    const car = createV2Vehicle({ speedMps: 20, lateralMps }, V2_CALIBRATED);
    car.lateralSlip.fill(Math.sign(lateralMps) * 0.15);
    const frame = beginV2Tick(command);
    assert.equal(releaseReversedLateralSlip(car, frame.controls, frame.dt), 4);
    advanceV2Substep(car, frame, surfaces, false, true);
    return { car, forces: frame.last.tires.map(tire => tire.latN) };
  }
  const positive = drive(0.6), negative = drive(-0.6);
  assert.deepEqual(drive(0.6), positive);
  assert(positive.forces.every(force => force < 0));
  assert.deepEqual(positive.forces, negative.forces.map(force => -force));
});

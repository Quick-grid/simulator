import assert from 'node:assert/strict';
import test from 'node:test';
import { createLabInput } from '../src/lab/input.js';
import { createPrecisionSteering } from '../src/lab/precisionSteering.js';
import { createKeyboardSteering, keyboardSteerLimitRad } from '../src/lab/steering.js';
import { createLabClock, createLabSession } from '../src/lab/session.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { GT3_V2 as parameters } from '../src/physics/v2Parameters.js';
import { runCornerTrial, runSteeringRecoveryTrial } from './gt3_v2_handling_trials.js';

const press = (code, repeat = false) => ({ code, repeat, preventDefault() {} });
const EPSILON = 1e-12;

test('precision taps are mirrored and finer at speed, then hold reaches the full envelope', () => {
  for (const wet of [false, true]) {
    const left = createPrecisionSteering(), right = createPrecisionSteering();
    const old = createKeyboardSteering();
    const context = { speedMps: 160 / 3.6, wet };
    const first = right.at(0, 1, context);
    assert.equal(left.at(0, -1, context), -first);
    assert(first > 0 && first < old.at(0, 1, context));
    assert.equal(right.at(0, 1, context), first);
    for (let tick = 1; tick < 12; tick++) {
      assert.equal(right.at(tick, 1, context), -left.at(tick, -1, context));
    }
    assert(Math.abs(right.at(12, 1, context) * parameters.maxSteerRad
      - keyboardSteerLimitRad(context.speedMps, wet)) < EPSILON);
    for (let tick = 13; tick < 21; tick++) right.at(tick, 0, context);
    assert.equal(right.at(21, 0, context), 0);
  }
  const hairpin = createPrecisionSteering();
  for (let tick = 0; tick < 30; tick++) hairpin.at(tick, 1, { speedMps: 4 });
  assert.equal(hairpin.at(30, 1, { speedMps: 4 }), 1);
});

test('opposite keys neutralize, direction changes are bounded and pause clears late key repeat', () => {
  const input = createLabInput({ steeringMode: 'precision' });
  const context = { speedMps: 40 };
  input.down(press('KeyA'));
  input.down(press('KeyD'));
  assert.equal(input.at(0, context).steer, 0);
  let previous = 0;
  for (let tick = 1; tick <= 30; tick++) {
    const left = tick % 2 === 0;
    input.up(press(left ? 'KeyD' : 'KeyA'));
    input.down(press(left ? 'KeyA' : 'KeyD'));
    const command = input.at(tick, context).steer;
    assert(Number.isFinite(command));
    assert(Math.abs(command - previous) * parameters.maxSteerRad <= parameters.steerRateRadS / 60 + EPSILON);
    previous = command;
  }
  input.clear();
  assert.equal(input.latest.request, 0);
  input.down(press('KeyD', true));
  assert.equal(input.at(31, context).steer, 0);
  input.down(press('KeyD'));
  assert(input.at(32, context).steer > 0);
  const restarted = createLabInput({ steeringMode: 'precision' });
  assert.equal(restarted.at(0, context).steer, 0);
});

test('fixed input ticks give the same tape and physical hash at 30, 60 and 144 Hz', async () => {
  const hashes = [];
  for (const hz of [30, 60, 144]) {
    const input = createLabInput({ steeringMode: 'precision' });
    const keys = new Map([[1, 'KeyA'], [11, 'KeyD'], [60, 'KeyA']]);
    const releases = new Map([[4, 'KeyA'], [12, 'KeyD'], [79, 'KeyA']]);
    const session = createLabSession({
      descriptor: prepareLabCircuit(21).descriptor,
      entrants: [{ id: '01', sM: 5, speedMps: 38 }],
      humanId: '01', countdownTicks: 0,
      controlsAt: (tick, context) => input.at(tick, context)
    });
    const clock = createLabClock(() => {
      if (keys.has(session.tick)) input.down(press(keys.get(session.tick)));
      if (releases.has(session.tick)) input.up(press(releases.get(session.tick)));
      session.step();
    });
    for (let frame = 0; frame <= hz * 2; frame++) clock.frame(frame * 1000 / hz);
    assert.equal(session.tick, 120);
    hashes.push([await session.hash(), input.tape]);
  }
  assert.deepEqual(hashes[0], hashes[1]);
  assert.deepEqual(hashes[1], hashes[2]);
});

test('explicit countersteer still recovers the disturbance in dry and wet', () => {
  for (const wet of [false, true]) {
    const { recoveredS: previous } = runSteeringRecoveryTrial(createKeyboardSteering, wet);
    const { recoveredS: current } = runSteeringRecoveryTrial(createPrecisionSteering, wet);
    assert(current !== null && current <= previous + 2 / 60, `${wet}: ${previous} → ${current}`);
  }
});

test('precision controller completes the two dry diagnostic lines and retains wet grip limits', () => {
  for (const [corner, kmh, offsetM, throttleBias, wet, expected] of [
    ['C1', 90, 6, .12, false, true], ['C3', 160, 0, .08, false, true],
    ['C3', 160, 0, .08, true, false], ['C6', 80, 0, .08, true, true]
  ]) {
    const mapper = createPrecisionSteering();
    const result = runCornerTrial({
      corner, kmh, offsetM, throttleBias, wet, mode: 'keyboard', observe: false,
      mapSteering: (x, context) => mapper.at(context.tick, x, context)
    });
    assert.equal(result.clean, expected, `${corner}/${kmh}/wet=${wet}`);
  }
});

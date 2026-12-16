import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareV2Route } from '../src/ai/gt3V2Driver.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { labGrid } from '../src/lab/session.js';
import { createTimingGate, FINITE_TIMING_GATES, forwardTimingPassage } from '../src/lab/timingGates.js';
import { createV2RaceRuntime } from '../src/lab/v2Race.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';

const track = createV2TrackGeometry(prepareLabCircuit(21).descriptor);
const route = prepareV2Route(track, false);
const gates = [0, 1, 2].map(n => createTimingGate(route, n * route.lengthM / 3));

function position(gate, forward, lateral) {
  return { xM: gate.xM + gate.c * forward - gate.s * lateral, yM: gate.yM + gate.s * forward + gate.c * lateral };
}

test('finish segment rejects grass and a projected crossing owned by another branch', () => {
  const gate = gates[0];
  assert.equal(forwardTimingPassage(gate, position(gate, -1, -69), position(gate, 1, -69), 0.4), null);
  assert.equal(forwardTimingPassage(gate, position(gate, -1, 0), position(gate, 1, 0), 3000), null);
  assert.equal(forwardTimingPassage(gate, position(gate, 1, 0), position(gate, -1, 0), gate.lengthM - 1), null);
});

test('a diagonal slide across the bounded finish is a forward passage', () => {
  const gate = gates[0];
  const fraction = forwardTimingPassage(gate, position(gate, -1, -10), position(gate, 1, 10), 1);
  assert(Math.abs(fraction - 0.5) < 1e-12);
});

function fixture() {
  const laps = [];
  const race = createV2RaceRuntime({ track, route, entrants: labGrid(1, 17), calibration: V2_CALIBRATED,
    timingRevision: FINITE_TIMING_GATES, externalControls: () => ({ steer: 0, brake: 0, throttle: 0 }),
    observeLapId: '01', onLap: (lap, valid) => laps.push({ lap, valid }) });
  // Put the car on the approach to the relevant segment, then use a real
  // physics tick and the normal race progress and lap validity callbacks.
  function pass(index, offset = 0, direction = 1) {
    const gate = gates[index], speed = 30 * direction;
    const car = race.world.pose('01');
    Object.assign(car, position(gate, -direction * 0.2, offset), {
      vxMps: gate.c * speed, vyMps: gate.s * speed, yawRad: Math.atan2(gate.s, gate.c), yawRateRadS: 0,
      wheelRadS: Array(4).fill(speed / V2_CALIBRATED.wheelRadiusM), lateralSlip: Array(4).fill(0)
    });
    race.step();
  }
  return { race, laps, pass };
}

test('cutting past a sector or traversing grass cannot advance the expected gate', () => {
  const { race, pass } = fixture();
  pass(2);
  pass(1, 60);
  pass(0);
  assert.equal(race.readout()[0].gate, 1);
  assert.equal(race.finished, 0);
});

test('wrong-way and out-of-bounds finishes are ignored; an invalid lap can still finish in bounds', () => {
  const { race, laps, pass } = fixture();
  pass(1);
  pass(2);
  assert.equal(race.readout()[0].gate, 3);
  pass(0, 0, -1);
  pass(0, -69);
  assert.equal(race.finished, 0);
  assert.deepEqual(laps, []);
  pass(0);
  assert.equal(race.finished, 1);
  assert.equal(laps.length, 1);
  assert.equal(laps[0].valid, false);
});

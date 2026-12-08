import assert from 'node:assert/strict';
import test from 'node:test';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { createV2RaceRuntime } from '../src/lab/v2Race.js';

const track = createV2TrackGeometry(prepareLabCircuit(21).descriptor);
const entrant = (id, sM, offsetM = 0) => ({ id, sM, offsetM, speedMps: 15 });
const run = (entrants, options, externalControls) => {
  const samples = [];
  const race = createV2RaceRuntime({
    track, entrants, calibration: V2_CALIBRATED, externalControls,
    competitive: { stabilized: true, ...options },
    onControl: ({ qualifiedLine, plan }) => samples.push({ qualifiedLine, state: plan.state })
  });
  for (let t = 0; t < 180; t++) race.step();
  return { physical: race.renderableState(), hash: race.hashState(), samples };
};

test('experimental pack line activates on an empty section and repeats with stable identity ordering', () => {
  const entrants = [entrant('01', 100), entrant('02', 500)];
  const options = { packQualification: 'buffered' };
  const a = run(entrants, options);
  const b = run([...entrants].reverse(), options);
  assert(a.samples.some(row => row.qualifiedLine));
  assert.deepEqual(a.hash, b.hash);
  assert(a.samples.every(row => !row.qualifiedLine || row.state === 'racing-line'));
});

test('nearby rivals and external controls retain the stabilized commands', () => {
  const entrants = [entrant('01', 100, -2), entrant('02', 104, 2)];
  const options = { packQualification: 'free' };
  const a = run(entrants, {});
  const b = run(entrants, options);
  assert(b.samples.every(row => !row.qualifiedLine));
  assert.deepEqual(a.physical, b.physical);
  const manual = id => id === '01' ? { steer: 0, throttle: .45, brake: 0 } : undefined;
  assert.deepEqual(run(entrants, {}, manual).hash, run(entrants, options, manual).hash);
});

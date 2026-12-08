import assert from 'node:assert/strict';
import test from 'node:test';
import { ELITE_QUALIFICATION_VERSION } from '../src/ai/gt3V2EliteQualification.js';
import { STABILIZED_COMPETITIVE_VERSION } from '../src/ai/gt3V2Competitive.js';
import { createLabSession, labGrid } from '../src/lab/session.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { runEliteTrial } from './benchmark_gt3_v2_elite.js';

const descriptor = prepareLabCircuit(21).descriptor;
const baseline = { level: 'elite', stabilized: true };
const qualified = { ...baseline, qualification: true };

test('Elite qualification keeps the stabilized policy and trajectory when interacting with others', async () => {
  const cases = [
    { entrants: labGrid(2, 17) },
    { entrants: labGrid(1, 17), humanId: '01', controlsAt: () => ({ throttle: .7 }) },
    { entrants: labGrid(1, 17), descriptor: { ...descriptor, id: 'unqualified-circuit' } }
  ];
  for (const setup of cases) {
    const sessions = [baseline, qualified].map(competitive =>
      createLabSession({ descriptor, countdownTicks: 0, ...setup, competitive }));
    for (const session of sessions) for (let tick = 0; tick < 180; tick++) session.step();
    assert.equal(sessions[1].snapshot().competitive.version, STABILIZED_COMPETITIVE_VERSION);
    assert.equal(await sessions[0].hash(), await sessions[1].hash());
  }
});

test('Elite qualification completes repeatable clean laps faster in Interlagos', () => {
  const input = { name: 'Interlagos', wet: false, seed: 611, pilotId: 'senna' };
  const reference = runEliteTrial(input);
  const a = runEliteTrial({ ...input, options: { qualification: true } });
  const b = runEliteTrial({ ...input, options: { qualification: true }, trace: true });
  assert.equal(a.line.policy, ELITE_QUALIFICATION_VERSION);
  assert(a.clean && b.clean && reference.clean);
  assert.equal(a.hash, b.hash);
  assert.equal(a.laps[0], b.laps[0]);
  assert(a.laps[0] < reference.laps[0]);
  assert(b.samples.some(row => row.throttle >= .99));
  assert(b.samples.some(row => row.brake > .5));
});

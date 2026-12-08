import assert from 'node:assert/strict';
import test from 'node:test';
import { QUICK_RACE_RELEASE, selectQuickRaceEngine } from '../src/lab/quickRaceRelease.js';
import { STABILIZED_COMPETITIVE_VERSION } from '../src/ai/gt3V2Competitive.js';
import { createLabSession, labGrid } from '../src/lab/session.js';

test('promotion stays disabled and a future default can be rolled back without player storage', () => {
  assert(Object.isFrozen(QUICK_RACE_RELEASE));
  assert.equal(selectQuickRaceEngine(), 'v1');
  const future = { ...QUICK_RACE_RELEASE, defaultPhysics: 'v2' };
  assert.equal(selectQuickRaceEngine({ release: future }), 'v2');
  assert.equal(selectQuickRaceEngine({ requested: 'v1', release: future }), 'v1');
  assert.equal(selectQuickRaceEngine({ requested: 'v2' }), 'v2');
  assert.equal(QUICK_RACE_RELEASE.packPolicy, STABILIZED_COMPETITIVE_VERSION);
});

test('multiplayer always chooses V1 and experimental pack policies cannot be promoted implicitly', () => {
  const future = { ...QUICK_RACE_RELEASE, defaultPhysics: 'v2' };
  assert.equal(selectQuickRaceEngine({ requested: 'v2', online: true, release: future }), 'v1');
  for (const packPolicy of ['buffered', 'free', undefined]) {
    assert.throws(() => selectQuickRaceEngine({ release: { ...future, packPolicy } }), /política/);
  }
  assert.throws(() => selectQuickRaceEngine({ release: { ...future, planner: 'experimental' } }), /planejador/);
  assert.throws(() => selectQuickRaceEngine({ requested: 'v3' }), /física/);
});

test('profiling counters do not change physical state or controls', async () => {
  const descriptor = { id: 'promotion-profiling', points: [{ xM: 0, yM: 0 }, { xM: 500, yM: 0 }],
    closed: false, leftM: 8, rightM: 8 };
  const options = { descriptor, entrants: [{ id: '01', sM: 20, speedMps: 10 }], humanId: '01',
    controlsAt: () => ({ throttle: .5, brake: 0, steer: .02 }), countdownTicks: 0 };
  for (const scenario of [options, { ...options, entrants: labGrid(20, 17),
    competitive: { level: 'pro', stabilized: true } }]) {
    const plain = createLabSession(scenario);
    let clock = 0;
    const profiled = createLabSession({ ...scenario, profileClock: () => ++clock });
    for (let tick = 0; tick < 600; tick++) { plain.step(); profiled.step(); }
    assert.equal(await plain.hash(), await profiled.hash());
    assert.deepEqual(plain.snapshot(), profiled.snapshot());
    plain.dispose(); profiled.dispose();
  }
});

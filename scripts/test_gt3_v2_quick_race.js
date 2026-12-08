import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareQuickRaceV2, quickRaceEntrants, quickRaceResult, QUICK_RACE_COUNTDOWN_TICKS } from '../src/lab/quickRaceV2.js';
import { createLabSession } from '../src/lab/session.js';

const settings = { trackId: 21, condition: 'wet', mode: 'race', transmission: 'auto', laps: 3, opponents: 19, difficulty: 'pro' };
const descriptor = { id: 'quick-race-test', points: [{ xM: 0, yM: 0 }, { xM: 2000, yM: 0 }],
  closed: false, leftM: 8, rightM: 8 };

test('quick race pins an offline engine, tracks, transmission, difficulty and player position at launch', () => {
  const config = prepareQuickRaceV2(settings);
  const entrants = quickRaceEntrants(config);
  assert.equal(config.count, 20);
  assert.equal(config.botLevel, 'pro');
  assert.equal(entrants[0].id, '01');
  assert.notEqual(entrants[0].sM, Math.max(...entrants.map(row => row.sM)));
  assert.equal(entrants[1].pilotId, 'senna');
  assert.equal(new Set(entrants.map(row => row.id)).size, config.count);
  const solo = prepareQuickRaceV2({ ...settings, mode: 'ghost', opponents: 19 });
  assert.equal(solo.count, 1);
  assert.equal(solo.mode, 'solo');
  for (const invalid of [{ trackId: 4 }, { transmission: 'manual' }, { mode: 'online' }, { opponents: 20 }, { laps: 81 }]) {
    assert.throws(() => prepareQuickRaceV2({ ...settings, ...invalid }));
  }
});

test('quick race countdown and checkered DNF use simulation ticks without changing the laboratory default', () => {
  const entrants = [{ id: '01', sM: 0 }, { id: '02', sM: 1800, speedMps: 52 }];
  const session = createLabSession({ descriptor, entrants, humanId: '01', laps: 1,
    countdownTicks: QUICK_RACE_COUNTDOWN_TICKS,
    raceRules: { maxCountdownTicks: QUICK_RACE_COUNTDOWN_TICKS, finishWindowSeconds: 2 } });
  for (let t = 0; t < QUICK_RACE_COUNTDOWN_TICKS; t++) assert.equal(session.step(), false);
  assert.equal(session.tick, 0);
  for (let t = 0; t < 800 && !session.ended; t++) session.step();
  const result = session.snapshot();
  assert.equal(result.ending, 'checkered-timeout');
  assert.deepEqual(result.results.map(row => [row.id, row.status]), [['02', 'FINISHED'], ['01', 'DNF']]);
  assert.equal(session.remainingAfterFinish, 0);
  const tick = session.tick;
  session.dispose();
  assert.equal(session.step(), false);
  assert.equal(session.tick, tick);
  assert.throws(() => createLabSession({ descriptor, entrants, countdownTicks: QUICK_RACE_COUNTDOWN_TICKS }));
});

test('V2 exports only completed offline results in its own schema with a distinct configuration hash', async () => {
  const config = prepareQuickRaceV2({ ...settings, mode: 'ghost' });
  const entrants = quickRaceEntrants(config);
  const finalStateSha256 = 'c'.repeat(64);
  const fields = { config, descriptor, entrants, stateHash: Promise.resolve(finalStateSha256) };
  await assert.rejects(quickRaceResult({ ...fields, snapshot: { ending: null } }), /terminar/);
  const snapshot = { ending: 'timeout', ticks: 240, results: [
    { id: '01', position: 1, status: 'DNF', finishSeconds: null, laps: [], sectors: [] }
  ] };
  const a = await quickRaceResult({ ...fields, snapshot });
  const b = await quickRaceResult({ ...fields, config: { ...config, wet: false }, snapshot });
  assert.equal(a.schema, 'quick-grid-v2-quick-race-result/1');
  assert.equal(a.finalStateSha256, finalStateSha256);
  assert.equal(a.policies.steering, '3.7.1-keyboard-precision-1');
  assert.match(a.configurationSha256, /^[a-f0-9]{64}$/);
  assert.notEqual(a.configurationSha256, b.configurationSha256);
  assert.deepEqual(a.results, snapshot.results);
});

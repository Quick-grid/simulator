import assert from 'node:assert/strict';
import test from 'node:test';
import { createLabSession } from '../src/lab/session.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { captureQuickRaceInitial, createQuickRaceReplayStream, quickRaceReplayIdentity,
  validateQuickRaceReplay } from '../src/lab/quickRaceReplay.js';
import { prepareQuickRaceV2, quickRaceResult } from '../src/lab/quickRaceV2.js';
import { quickRaceRecordIdentity, saveV2BestLap } from '../src/lab/quickRaceStorage.js';
import { replayDigest } from '../src/lab/replayContract.js';

const descriptor = createV2TrackGeometry({ id: 'fixture', points: [{ xM: 0, yM: 0 }, { xM: 500, yM: 0 }],
  closed: false, leftM: 8, rightM: 8 }).descriptor;
const config = prepareQuickRaceV2({ trackId: 21, condition: 'dry', mode: 'race', laps: 3,
  transmission: 'auto', opponents: 1, difficulty: 'pro' });
const entrants = [{ id: '01', sM: 0, speedMps: 28, offsetM: 1 }, { id: '02', sM: 38, offsetM: -3 }];
const identity = () => quickRaceReplayIdentity({ config, descriptor, entrants, sourceSha256: 'f'.repeat(64),
  environment: { runtime: 'test', version: '1', engine: 'V8', platform: process.platform, mathProbeSha256: '1'.repeat(64) } });
const fullThrottle = { throttle: 1, brake: 0, steer: 0 };

test('only the observed human lap carries its per-lap validity; the observer does not change physics', async () => {
  for (const offsetM of [0, 11]) {
    const laps = [];
    const options = { descriptor, entrants: [{ id: '01', sM: 0, offsetM, speedMps: 28 }],
      humanId: '01', controlsAt: () => fullThrottle, countdownTicks: 0, timeoutSeconds: 40 };
    const observed = createLabSession({ ...options, onHumanLap: (...lap) => laps.push(lap) });
    const reference = createLabSession(options);
    while (!observed.ended) { observed.step(); reference.step(); }
    assert.equal(laps.length, 1);
    assert.equal(laps[0][0], observed.snapshot().drivers[0].laps[0]);
    assert.equal(laps[0][1], offsetM === 0);
    assert.equal(await observed.hash(), await reference.hash());
  }
});

test('lap identities isolate wet, dry, geometry and race mode; invalid and V1 times cannot write', async () => {
  const a = await quickRaceRecordIdentity(config, descriptor);
  assert.notDeepEqual(a, await quickRaceRecordIdentity({ ...config, wet: true }, descriptor));
  assert.notDeepEqual(a, await quickRaceRecordIdentity({ ...config, mode: 'solo' }, descriptor));
  assert.notDeepEqual(a, await quickRaceRecordIdentity(config, { ...descriptor, leftM: 9 }));
  assert.equal(await saveV2BestLap(a, { valid: false, lapSeconds: 1 }), false);
  assert.equal(await saveV2BestLap(a, { valid: true, lapSeconds: 0 }), false);
  assert.equal(await saveV2BestLap({ ...a, physics: { family: 'Physics V1' } }, { valid: true, lapSeconds: 1 }), false);
});

async function run(playback) {
  const stream = createQuickRaceReplayStream(config.count, playback);
  const session = createLabSession({ descriptor, entrants, humanId: '01', laps: config.laps,
    countdownTicks: 2, timeoutSeconds: 61,
    competitive: { level: config.botLevel, stabilized: true },
    controlsAt: tick => stream.human(tick, tick < 30 ? fullThrottle : { brake: 1 }),
    onCommand: stream.command });
  const initial = playback ? null : captureQuickRaceInitial(session, identity());
  while (!session.ended) if (session.step()) stream.checkpoint(session);
  const snapshot = session.snapshot();
  const result = await quickRaceResult({ config, descriptor, entrants, snapshot, stateHash: session.hash() });
  return stream.finish(result, initial, config);
}

test('persistent tape exactly reproduces human and regenerated bot commands across checkpoints', async () => {
  const tape = await run();
  const persisted = JSON.parse(JSON.stringify(tape));
  assert.equal(persisted.checkpoints.length, 2);
  assert.deepEqual(persisted.humanCommands.map(row => row.tick), [0, 30]);
  assert.deepEqual(await validateQuickRaceReplay(persisted, identity), config);
  await run(persisted);

  const damaged = structuredClone(persisted);
  damaged.humanCommands[0].brake = 1;
  await assert.rejects(validateQuickRaceReplay(damaged, identity), /corrompidos/);
  const { integritySha256: _, ...payload } = damaged;
  damaged.integritySha256 = await replayDigest(payload);
  await validateQuickRaceReplay(damaged, identity);
  await assert.rejects(run(damaged), /divergente/);
  await assert.rejects(validateQuickRaceReplay(persisted, async () => {
    const meta = await identity();
    return { ...meta, environment: { ...meta.environment, version: '2' } };
  }), /incompatível/);
  await assert.rejects(validateQuickRaceReplay(persisted.result, identity), /incompatível/);
});

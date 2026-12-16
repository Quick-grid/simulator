import { stableSerialize } from '../ml/lineage/baselineManifest.js';
import { V2_CALIBRATED } from '../physics/v2Calibration.js';
import { PRECISION_STEERING } from './precisionSteering.js';
import { V2_SESSION_PHYSICS } from './quickRaceV2.js';
import { replayDigest } from './replayContract.js';

export const V2_LOCAL_DB = 'quick-grid-physics-v2-local';
export const V2_LAP_RECORD = 'quick-grid-v2-lap-record/1';
export const V2_LAP_VALIDITY = 'v2-clean-tick-lap/1';

export async function quickRaceRecordIdentity(config, descriptor) {
  return {
    physics: V2_SESSION_PHYSICS,
    calibrationSha256: await replayDigest(V2_CALIBRATED),
    trackId: descriptor.id,
    geometryVersion: descriptor.version,
    geometrySha256: await replayDigest(descriptor),
    vehicle: 'GT3',
    condition: config.wet ? 'wet' : 'dry',
    mode: config.mode,
    assists: { transmission: 'auto', abs: true, tc: true, steering: PRECISION_STEERING.version },
    validityPolicy: V2_LAP_VALIDITY
  };
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStores(names, mode, operation) {
  const open = indexedDB.open(V2_LOCAL_DB, 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore('bestLaps', { keyPath: 'id' });
    open.result.createObjectStore('replays', { keyPath: 'id' });
    open.result.createObjectStore('replayIndex', { keyPath: 'id' });
  };
  const db = await requestResult(open);
  try {
    const tx = db.transaction(names, mode);
    const finished = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error ?? Error('Gravação local interrompida.'));
    });
    const stores = names.map(name => tx.objectStore(name));
    const [result] = await Promise.all([operation(...stores), finished]);
    return result;
  } finally { db.close(); }
}

export async function saveV2BestLap(identity, { lapSeconds, valid }) {
  if (valid !== true || !Number.isFinite(lapSeconds) || lapSeconds <= 0
      || identity.physics.version !== V2_SESSION_PHYSICS.version
      || identity.physics.family !== V2_SESSION_PHYSICS.family) return false;
  const id = stableSerialize(identity);
  return withStores(['bestLaps'], 'readwrite', async store => {
    const best = await requestResult(store.get(id));
    if (best?.schema === V2_LAP_RECORD && best.valid && best.lapSeconds <= lapSeconds) return false;
    await requestResult(store.put({ id, schema: V2_LAP_RECORD, ...identity, lapSeconds, valid,
      savedAt: new Date().toISOString() }));
    return true;
  });
}

export function saveV2Replay(replay) {
  const id = replay.integritySha256;
  const entry = { id, savedAt: new Date().toISOString(), trackId: replay.config.trackId,
    wet: replay.config.wet, count: replay.config.count, ticks: replay.result.ticks };
  return withStores(['replays', 'replayIndex'], 'readwrite', (data, index) => Promise.all([
    requestResult(data.put({ id, replay })), requestResult(index.put(entry))
  ]));
}

export async function loadV2Replay(id) {
  const stored = await withStores(['replays'], 'readonly', store => requestResult(store.get(id)));
  if (!stored) throw Error('Replay local indisponível.');
  return stored.replay;
}

export function listV2LocalData() {
  return withStores(['bestLaps', 'replayIndex'], 'readonly', async (laps, index) => {
    const [records, replays] = await Promise.all([requestResult(laps.getAll()), requestResult(index.getAll())]);
    return { records: records.filter(row => row.schema === V2_LAP_RECORD && row.valid === true),
      replays: replays.sort((a, b) => b.savedAt.localeCompare(a.savedAt)) };
  });
}

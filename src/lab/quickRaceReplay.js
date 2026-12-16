import { stableSerialize } from '../ml/lineage/baselineManifest.js';
import { V2_CALIBRATED } from '../physics/v2Calibration.js';
import { createReplayEnvelope, REPLAY_CONTRACT, replayDigest } from './replayContract.js';
import { prepareQuickRaceV2, QUICK_RACE_V2_RESULT, V2_SESSION_PHYSICS } from './quickRaceV2.js';
import { sanitizeCommand } from './session.js';

export const QUICK_RACE_V2_REPLAY = 'quick-grid-v2-quick-race-replay/1';
const CHECKPOINT_TICKS = 3600;
const SHA256 = /^[a-f0-9]{64}$/;
const equal = (a, b) => stableSerialize(a) === stableSerialize(b);

export async function quickRaceReplayIdentity({ config, descriptor, entrants, sourceSha256, environment }) {
  return {
    environment,
    context: {
      physicsHz: V2_SESSION_PHYSICS.tickHz, substeps: V2_SESSION_PHYSICS.substeps, sourceSha256,
      calibrationSha256: await replayDigest(V2_CALIBRATED),
      scenarioSha256: await replayDigest({ config, descriptor, entrants, physics: V2_SESSION_PHYSICS })
    }
  };
}

export function createQuickRaceReplayStream(count, playback = null) {
  const tape = playback?.humanCommands ?? [];
  const checks = [];
  const commands = new Uint8Array(CHECKPOINT_TICKS * count * 3 * Float64Array.BYTES_PER_ELEMENT);
  const commandView = new DataView(commands.buffer);
  let used = 0, index = 0, error = null;

  return {
    get error() { return error; },
    human(tick, requested) {
      if (playback) {
        while (index + 1 < tape.length && tape[index + 1].tick <= tick) index++;
        return tape[index];
      }
      const command = sanitizeCommand(requested);
      const last = tape.at(-1);
      if (!last || command.steer !== last.steer || command.throttle !== last.throttle || command.brake !== last.brake) {
        tape.push({ tick, ...command });
      }
      return command;
    },
    command(_id, steer, throttle, brake) {
      commandView.setFloat64(used, steer, true);
      commandView.setFloat64(used + 8, throttle, true);
      commandView.setFloat64(used + 16, brake, true);
      used += 24;
    },
    checkpoint(session) {
      const tick = session.tick;
      if (!session.ended && tick % CHECKPOINT_TICKS !== 0) return;
      const expected = playback?.checkpoints[checks.length];
      const commandsDigest = crypto.subtle.digest('SHA-256', commands.subarray(0, used));
      used = 0;
      const checked = Promise.all([session.hash(), commandsDigest]).then(([stateSha256, digest]) => {
        const commandsSha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
        const actual = { tick, stateSha256, commandsSha256 };
        if (playback && (!expected || !equal(actual, expected))) {
          error ??= Error(`Replay divergente no tick ${tick}.`);
        }
        return actual;
      }).catch(cause => { error ??= cause; });
      checks.push(checked);
    },
    async finish(result, initial, config) {
      const checkpoints = await Promise.all(checks);
      if (error) throw error;
      if (playback) {
        if (checkpoints.length !== playback.checkpoints.length || !equal(result, playback.result)) {
          throw Error('O resultado reproduzido diverge do replay salvo.');
        }
        return;
      }
      const data = { schema: QUICK_RACE_V2_REPLAY, config, initial: await initial, humanCommands: tape,
        checkpoints, result };
      return { ...data, integritySha256: await replayDigest(data) };
    }
  };
}

export function captureQuickRaceInitial(session, identity) {
  const state = session.stateForComparison(), snapshot = session.snapshot(), hash = session.hash();
  return Promise.all([hash, identity]).then(([initialHash, metadata]) =>
    createReplayEnvelope({ tick: 0, hash: initialHash, state, snapshot }, metadata));
}

export async function validateQuickRaceReplay(replay, resolveIdentity) {
  if (replay?.schema !== QUICK_RACE_V2_REPLAY || replay.initial?.contract !== REPLAY_CONTRACT) {
    throw Error('Formato de replay incompatível.');
  }
  const { config, initial, result, integritySha256, humanCommands, checkpoints } = replay;
  if (!config || result?.schema !== QUICK_RACE_V2_RESULT || !result.physics) {
    throw Error('Configuração ou resultado ausente no replay.');
  }
  const canonical = prepareQuickRaceV2({ trackId: config.trackId, condition: config.wet ? 'wet' : 'dry',
    mode: config.mode === 'solo' ? 'ghost' : 'race', transmission: 'auto', laps: config.laps,
    opponents: config.count - 1, difficulty: config.difficulty });
  if (!equal(canonical, config) || !equal(result?.physics, V2_SESSION_PHYSICS)) {
    throw Error('Configuração ou versão física do replay incompatível.');
  }
  const { ticks } = result;
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > config.laps * 360 * V2_SESSION_PHYSICS.tickHz
      || !Array.isArray(humanCommands) || humanCommands[0]?.tick !== 0 || humanCommands.length > ticks
      || !humanCommands.every((row, i) => row && Number.isInteger(row.tick) && row.tick < ticks
        && (i === 0 || row.tick > humanCommands[i - 1].tick)
        && equal(row, { tick: row.tick, ...sanitizeCommand(row) }))
      || !Array.isArray(checkpoints) || checkpoints.length !== Math.ceil(ticks / CHECKPOINT_TICKS)
      || !checkpoints.every((row, i) => row && row.tick === Math.min((i + 1) * CHECKPOINT_TICKS, ticks)
        && SHA256.test(row.stateSha256) && SHA256.test(row.commandsSha256))
      || initial.tick !== 0 || checkpoints.at(-1).stateSha256 !== result.finalStateSha256) {
    throw Error('Fita ou checkpoints do replay inválidos.');
  }
  const { integritySha256: _, ...payload } = replay;
  if (await replayDigest(payload) !== integritySha256 || await replayDigest(initial.state) !== initial.rawHash) {
    throw Error('Dados do replay corrompidos.');
  }
  const { environment, context } = await resolveIdentity(canonical);
  if (!equal(initial.environment, environment) || !equal(initial.context, context)) {
    throw Error('Replay incompatível com este navegador, pista ou calibração.');
  }
  return canonical;
}

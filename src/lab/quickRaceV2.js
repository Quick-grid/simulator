import { BOT_CONFIGS } from '../constants.js';
import { MAX_LAPS, MIN_LAPS } from '../raceSettings.js';
import { stableSerialize } from '../ml/lineage/baselineManifest.js';
import { PHYSICS_TICK_HZ, PHYSICS_V2_VERSION, V2_SUBSTEPS } from '../physics/v2Parameters.js';
import { V2_CALIBRATED, V2_CALIBRATION_ID } from '../physics/v2Calibration.js';
import { STABILIZED_COMPETITIVE_VERSION } from '../ai/gt3V2Competitive.js';
import { V2_OPTIMIZED_PLANNER_VERSION } from '../ai/gt3V2RacecraftOptimized.js';
import { PRECISION_STEERING } from './precisionSteering.js';
import { LAB_TRACKS, labGrid } from './session.js';

export const QUICK_RACE_V2_RESULT = 'quick-grid-v2-quick-race-result/1';
export const QUICK_RACE_COUNTDOWN_TICKS = 6 * PHYSICS_TICK_HZ;
export const QUICK_RACE_FINISH_WINDOW_SECONDS = 45;
export const V2_SESSION_PHYSICS = Object.freeze({ family: 'Physics V2', version: PHYSICS_V2_VERSION,
  calibration: V2_CALIBRATION_ID, tickHz: PHYSICS_TICK_HZ, substeps: V2_SUBSTEPS });
const difficultyLevels = Object.freeze({ easy: 'beginner', medium: 'intermediate', pro: 'pro' });
const seed = 17;
const supportedTracks = new Set(Object.values(LAB_TRACKS));

export function prepareQuickRaceV2({ trackId, condition, mode, transmission, laps, opponents, difficulty }) {
  if (!supportedTracks.has(trackId)) throw Error('Escolha Interlagos, Monza, Mônaco ou Spa para correr com a V2.');
  if (!['race', 'ghost'].includes(mode)) throw Error('A corrida candidata está disponível apenas offline.');
  if (transmission !== 'auto') throw Error('Selecione câmbio automático para correr com a V2.');
  if (!['dry', 'wet'].includes(condition) || !Number.isInteger(laps) || laps < MIN_LAPS || laps > MAX_LAPS) {
    throw Error('Confira a condição da pista e a distância da corrida.');
  }
  const solo = mode === 'ghost';
  if (!solo && (!Number.isInteger(opponents) || opponents < 1 || opponents > 19 || !Object.hasOwn(difficultyLevels, difficulty))) {
    throw Error('Selecione de 1 a 19 adversários e uma dificuldade disponível.');
  }
  return Object.freeze({
    trackId, wet: condition === 'wet', count: solo ? 1 : opponents + 1, laps, seed,
    botLevel: solo ? 'legacy' : difficultyLevels[difficulty],
    mode: solo ? 'solo' : 'race', difficulty: solo ? null : difficulty, planner: V2_OPTIMIZED_PLANNER_VERSION
  });
}

export function quickRaceEntrants({ count, seed }) {
  const grid = labGrid(count, seed);
  const player = { ...grid.at(-1), id: grid[0].id };
  return [player, ...grid.slice(0, -1).map((slot, index) => ({
    ...slot, id: grid[index + 1].id, pilotId: BOT_CONFIGS[index % BOT_CONFIGS.length].pilotId
  }))];
}

const digest = async value => {
  const bytes = new TextEncoder().encode(stableSerialize(value));
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
};

export async function quickRaceResult({ config, descriptor, entrants, snapshot, stateHash }) {
  if (!['completed', 'timeout', 'checkered-timeout'].includes(snapshot.ending)) {
    throw Error('A corrida precisa terminar para exportar os resultados.');
  }
  const physics = V2_SESSION_PHYSICS;
  const timing = { countdownTicks: QUICK_RACE_COUNTDOWN_TICKS, finishWindowSeconds: QUICK_RACE_FINISH_WINDOW_SECONDS,
    sessionLimitSeconds: config.laps * 360 };
  const configurationSha256 = await digest({ physics, parameters: V2_CALIBRATED, descriptor, config, entrants,
    timing, steering: PRECISION_STEERING.version, planner: V2_OPTIMIZED_PLANNER_VERSION,
    competitive: config.count > 1 ? STABILIZED_COMPETITIVE_VERSION : null });
  const grid = entrants.map(({ id, pilotId, sM, offsetM }) => ({ id, sM, offsetM, pilotId: pilotId ?? null }));
  return {
    schema: QUICK_RACE_V2_RESULT, physics, configurationSha256, finalStateSha256: await stateHash,
    track: { id: descriptor.id, wet: config.wet, geometryVersion: descriptor.version },
    race: { mode: config.mode, laps: config.laps, seed: config.seed, difficulty: config.difficulty, grid, timing },
    policies: { steering: PRECISION_STEERING.version, planner: V2_OPTIMIZED_PLANNER_VERSION,
      competitive: snapshot.competitive?.version ?? null },
    reason: snapshot.ending, ticks: snapshot.ticks,
    results: snapshot.results.map(({ id, position, status, finishSeconds, laps, sectors }) =>
      ({ id, position, status, finishSeconds, laps, sectors }))
  };
}

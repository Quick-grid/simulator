import { STABILIZED_COMPETITIVE_VERSION } from '../ai/gt3V2Competitive.js';
import { V2_OPTIMIZED_PLANNER_VERSION } from '../ai/gt3V2RacecraftOptimized.js';

// Local candidate only. Changing this file cannot enable V2 in production:
// its entry point remains behind import.meta.env.DEV in main.js.
// A future promotion is a reviewed source change, never a player-data flag.
export const QUICK_RACE_RELEASE = Object.freeze({
  defaultPhysics: 'v1',
  packPolicy: STABILIZED_COMPETITIVE_VERSION,
  planner: V2_OPTIMIZED_PLANNER_VERSION
});

export function selectQuickRaceEngine({ requested, online = false, release = QUICK_RACE_RELEASE } = {}) {
  if (online) return 'v1';
  const engine = requested ?? release.defaultPhysics;
  if (!['v1', 'v2'].includes(engine)) throw Error('Versão física inválida.');
  if (engine === 'v2' && (release.packPolicy !== STABILIZED_COMPETITIVE_VERSION
    || release.planner !== V2_OPTIMIZED_PLANNER_VERSION)) {
    throw Error('A candidata exige a política de pelotão estabilizada e o planejador qualificado.');
  }
  return engine;
}

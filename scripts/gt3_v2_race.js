import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { GT3_V2, PHYSICS_TICK_HZ as HZ } from '../src/physics/v2Parameters.js';
import { TRACK_MATERIALS } from '../src/physics/v2TrackGeometry.js';
import { V2_DRIVER_VERSION, V2_PILOT_DIMENSIONS, controlV2Pilot, observeV2Pilot, prepareV2Route, progressGap, v2Paces } from '../src/ai/gt3V2Driver.js';
import { V2_PLANNER_VERSION, V2_PLANNING_TICKS, V2RacePlanner, v2Leader, v2Traffic, followV2Speed, mergeV2Speed } from '../src/ai/gt3V2RacePlanner.js';
import { V2Racecraft, V2_RACECRAFT_VERSION, v2Risk } from '../src/ai/gt3V2Racecraft.js';
import { V2RacecraftOptimized, V2_OPTIMIZED_PLANNER_VERSION } from '../src/ai/gt3V2RacecraftOptimized.js';
import { PHYSICS_V2, physicsTrainingContext } from './gt3_physics_environment.js';
import { canonicalHash } from './gt3_training_store.js';

import { createV2RaceRuntime, V2_RACE_BENCHMARK_VERSION, BLOCKED_WINDOW_TICKS } from '../src/lab/v2Race.js';
export { V2_RACE_BENCHMARK_VERSION, BLOCKED_WINDOW_TICKS };

export async function v2RaceContext(track, wet, lateralMethod = 'pursuit', calibration, racecraft = true) {
  const physical = await physicsTrainingContext(PHYSICS_V2, { worldGeometry: track.descriptor, calibration });
  const source = {};
  for (const file of ['../src/ai/gt3V2Driver.js', '../src/ai/gt3V2RacePlanner.js', '../src/ai/gt3V2Racecraft.js',
    '../src/ai/gt3V2RacecraftOptimized.js', '../src/ai/gt3V2PredictionFrame.js', '../src/ai/gt3V2Relevance.js',
    '../src/lab/v2Race.js', './gt3_v2_race.js', './gt3_v2_race_fixtures.js']) {
    source[file] = createHash('sha256').update(await readFile(new URL(file, import.meta.url))).digest('hex');
  }
  const context = {
    environmentFingerprint: physical.fingerprint, physicsFingerprint: physical.physicsFingerprint,
    physicsVersion: physical.physicsVersion, geometryFingerprint: physical.trackGeometryFingerprint,
    materialsFingerprint: canonicalHash(TRACK_MATERIALS),
    vehicleFingerprint: canonicalHash({ parameters: calibration ?? GT3_V2, dimensions: V2_PILOT_DIMENSIONS }),
    carId: physical.carId, driver: V2_DRIVER_VERSION, lateralMethod, planner: !racecraft ? V2_PLANNER_VERSION
      : racecraft === 'B' ? V2_RACECRAFT_VERSION : V2_OPTIMIZED_PLANNER_VERSION,
    tickHz: HZ, plannerHz: HZ / V2_PLANNING_TICKS, substeps: physical.substeps, wet, source,
    supportsTraining: false
  };
  return { ...context, fingerprint: canonicalHash(context) };
}

export function createV2Race(options) {
  return createV2RaceRuntime({ ...options, hashState: canonicalHash });
}

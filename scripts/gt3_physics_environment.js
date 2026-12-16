import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Car } from '../src/car.js';
import { state, integrateOfflineCars, handleCarCollisions } from '../src/game.js';
import { MAX_INTERNAL_SPEED } from '../src/constants.js';
import { sampleTrackDistance } from '../src/brakingBoards.js';
import { fixedStepRunner } from '../src/physics/fixedStep.js';
import { CONTACT_EVENT_VERSION } from '../src/physics/v2Contacts.js';
import { GT3_V2, PHYSICS_TICK_HZ, PHYSICS_V2_VERSION, V2_SUBSTEPS } from '../src/physics/v2Parameters.js';
import { V2_CALIBRATION_ID, V2_CALIBRATED, assertV2Calibration } from '../src/physics/v2Calibration.js';
import { createV2Vehicle, stepV2, v2WheelLocations, resolveV2StaticContact } from '../src/physics/v2Vehicle.js';
import { RECALIBRATION_PROBE } from '../src/diagnostics/recalibrationProbe.js';
import { canonicalHash, trainingEnvironment } from './gt3_training_store.js';
import { historicalV2PhysicsFingerprint } from './gt3_v2_physics_fingerprint.js';
import { seededRandom } from './benchmark_gt3_bots.js';
import { MONZA_ID, monzaTrack, projectOnTrack, surfaceAt } from './gt3_physics_track.js';

export const PHYSICS_V1 = 'PHYSICS_V1';
export const PHYSICS_V2 = 'PHYSICS_V2';

function v1Headless(track, initial, condition) {
  const context = { ...state, trackPath: track.path, totalTrackLength: track.lengthM, selectedTrackData: track.trackData,
    rawWaypoints: track.waypoints, selectedTrack: MONZA_ID, trackCondition: condition, botDifficulty: 'pro',
    totalLaps: 2, firstFinishedCar: true, gameMode: 'race', racePhase: 'racing', keys: {},
    cars: [], finishedCarsOrder: [], particles: [], skidMarks: [], floatingNotices: [] };
  let tick = 0, input;
  const rng = seededRandom(17);
  function withContext(run) {
    const previous = { ...state };
    const clock = Object.getOwnPropertyDescriptor(performance, 'now');
    const random = Math.random;
    try {
      Object.assign(state, context);
      Math.random = rng;
      Object.defineProperty(performance, 'now', { configurable: true, value: () => 1000 + tick * 1000 / PHYSICS_TICK_HZ });
      return run();
    } finally {
      Object.assign(context, state);
      Object.assign(state, previous);
      Math.random = random;
      if (clock) Object.defineProperty(performance, 'now', clock);
      else delete performance.now;
    }
  }
  const car = withContext(() => {
    const driver = new Car('#ffffff', 'V1 headless', true, 0);
    Object.assign(driver, {
      x: initial.xM, y: initial.yM, angle: initial.yawRad, vx: 0, vy: 0,
      pathIndex: 0, participantId: 'v1-headless', raceStartTime: performance.now(), lapStartTime: performance.now()
    });
    driver.brain.computeInputs = () => {
      const speed = Math.hypot(driver.vx, driver.vy);
      const range = 0.32 - 0.20 * Math.min(1, speed / MAX_INTERNAL_SPEED);
      return { steerInput: Math.max(-1, Math.min(1, input.steer * GT3_V2.maxSteerRad / range)),
        throttleInput: input.throttle, brakeInput: input.brake };
    };
    state.cars = [driver];
    return driver;
  });
  return {
    pose: () => ({ xM: car.x, yM: car.y, yawRad: car.angle, vxMps: car.vx * PHYSICS_TICK_HZ,
      vyMps: car.vy * PHYSICS_TICK_HZ, yawRateRadS: car.yawRate * PHYSICS_TICK_HZ }),
    step(controls) {
      input = controls;
      tick++;
      withContext(() => { integrateOfflineCars(); handleCarCollisions(); });
      return { speedMps: Math.hypot(car.vx, car.vy) * PHYSICS_TICK_HZ, gear: car.gear, surface: car.currentSurface };
    }
  };
}

function v2Headless(track, initial, condition, substeps) {
  const vehicle = createV2Vehicle(initial);
  let hint = 0;
  return {
    pose: () => vehicle,
    step(controls) {
      const position = projectOnTrack(track, vehicle, hint);
      hint = position.index;
      const surfaces = v2WheelLocations(vehicle).map(point => surfaceAt(track, projectOnTrack(track, point, hint)));
      return { ...stepV2(vehicle, controls, { surfaces, wet: condition === 'wet' }, { substeps }), surfaces };
    },
    contact: contact => resolveV2StaticContact(vehicle, contact)
  };
}

const engines = Object.freeze({ [PHYSICS_V1]: v1Headless, [PHYSICS_V2]: v2Headless });

function select(mode) {
  if (!Object.hasOwn(engines, mode)) throw new Error(`Unknown physics engine: ${mode}`);
  return engines[mode];
}

export function createHeadlessSession({ physics = PHYSICS_V1, condition = 'dry', substeps } = {}) {
  const engine = select(physics);
  if (!['dry', 'wet'].includes(condition)) throw new Error('Unknown track condition');
  if (substeps !== undefined && (physics === PHYSICS_V1 || ![4, 8, 16].includes(substeps))) throw new Error('Invalid physics substeps');
  const track = monzaTrack();
  const start = sampleTrackDistance(track.path, 0);
  const { pose, step, contact } = engine(track, { xM: start.x, yM: start.y, yawRad: start.angle }, condition, substeps ?? V2_SUBSTEPS);
  return { physics, condition, track, pose, step, contact, clock: fixedStepRunner(step) };
}

export async function physicsTrainingContext(physics = PHYSICS_V1, { substeps, worldGeometry, calibration } = {}) {
  select(physics);
  if (substeps !== undefined && (physics === PHYSICS_V1 || ![4, 8, 16].includes(substeps))) throw new Error('Invalid physics substeps');
  if (physics === PHYSICS_V1) {
    if (worldGeometry || calibration !== undefined) throw new Error('V2 configuration requires PHYSICS_V2');
    return { ...await trainingEnvironment(), physics, supportsTraining: true };
  }
  if (calibration !== undefined) assertV2Calibration(calibration);
  const paths = ['../src/physics/v2Parameters.js', '../src/physics/v2Calibration.js', '../src/physics/v2Forces.js', '../src/physics/v2Vehicle.js', '../src/physics/fixedStep.js',
    '../src/physics/v2TrackGeometry.js', '../src/physics/v2CollisionGeometry.js', '../src/physics/v2Contacts.js',
    '../src/physics/v2World.js', './gt3_physics_track.js', './gt3_physics_environment.js'];
  const source = Object.fromEntries(await Promise.all(paths.map(async file => [file,
    createHash('sha256').update(await readFile(new URL(file, import.meta.url))).digest('hex')])));
  const track = monzaTrack();
  const geometry = { id: MONZA_ID, widthM: track.widthM, points: track.path.map(({ x, y, z, segmentLength }) => [x, y, z ?? 0, segmentLength]) };
  const version = calibration === undefined ? PHYSICS_V2_VERSION
    : calibration === V2_CALIBRATED ? V2_CALIBRATION_ID
      : calibration === RECALIBRATION_PROBE.calibration ? RECALIBRATION_PROBE.id : '3.4-gt3-sensitivity';
  const computedFingerprint = canonicalHash({ version, parameters: calibration ?? GT3_V2, source });
  const physicsFingerprint = historicalV2PhysicsFingerprint(computedFingerprint);
  const environment = {
    physics, physicsVersion: version, physicsFingerprint,
    trackGeometryFingerprint: canonicalHash(worldGeometry ?? geometry),
    ...(worldGeometry && { contactEventsVersion: CONTACT_EVENT_VERSION, world: worldGeometry.id }),
    carId: 'gt3-v2-prototype', tickHz: PHYSICS_TICK_HZ, substeps: substeps ?? V2_SUBSTEPS,
    node: process.versions.node, arch: process.arch, platform: process.platform
  };
  return { ...environment, fingerprint: canonicalHash(environment), supportsTraining: false };
}

export function assertPolicyPhysics(context, record) {
  if (record?.data?.fingerprint !== context.fingerprint) throw new Error('Policy belongs to a different physics environment');
  if (!context.supportsTraining) throw new Error('Experimental physics currently accepts scripted controls only');
}

import * as v2 from '../src/physics/v2Vehicle.js';
import { GT3_V2, GRAVITY_MPS2, PHYSICS_TICK_HZ as HZ, SURFACES } from '../src/physics/v2Parameters.js';
import { createV2Calibration, peakCrankPower, V2_CALIBRATED, ENGINE_POWER_ANCHOR_W } from '../src/physics/v2Calibration.js';
import { aerodynamicForces } from '../src/physics/v2Forces.js';
import { accelerationTrial, brakingTrial, oversteerTrial } from './gt3_physics_v2_trials.js';
import { runManeuver, runTransientTrials } from './gt3_physics_v2_transients.js';
import { runContactScenario, runSurfaceBraking, runSurfaceExcursion } from './gt3_physics_v2_world_trials.js';
import { PHYSICS_V2, physicsTrainingContext } from './gt3_physics_environment.js';

const compact = ({ samples, ...trial }) => trial;
function motion(calibration, wet, speedMps, throttle, durationS) {
  const car = v2.createV2Vehicle({ speedMps }, calibration);
  const action = { throttle, steer: 0, brake: 0 };
  const speeds = [];
  let last;
  for (let tick = 0; tick < durationS * HZ; tick++) {
    last = v2.stepV2(car, action, { wet });
    if (tick % HZ === HZ - 1) speeds.push(last.speedMps);
  }
  const speed = last.speedMps;
  const drag = aerodynamicForces(speed, calibration);
  const rollingN = SURFACES.TARMAC.rollingCoefficient * (GT3_V2.massKg * GRAVITY_MPS2 + drag.downforceN);
  return { seconds: durationS, speedsMps: speeds, finalKmh: speed * 3.6, rpm: last.rpm, gear: last.gear,
    meanFinalAxMps2: (speed - speeds.at(-6)) / 5, dragN: drag.dragN, rollingN, downforceN: drag.downforceN,
    opposingPowerKw: speed * (rollingN + drag.dragN) / 1000 };
}

function regime(calibration) {
  const engine = { ...v2, createV2Vehicle: options => v2.createV2Vehicle(options, calibration) };
  return {
    peakCrankPower: peakCrankPower(calibration ?? GT3_V2),
    acceleration: [false, true].flatMap(wet => [true, false].map(tc => compact(accelerationTrial(wet, tc, 8, calibration)))),
    topSpeed: [false, true].map(wet => ({ wet, ...motion(calibration, wet, 50, 1, 100) })),
    braking: [false, true].flatMap(wet => [100, 180].flatMap(kmh => [true, false]
      .map(abs => compact(brakingTrial(kmh, wet, abs, 8, calibration))))),
    maneuvers: runTransientTrials(engine),
    countersteer: [false, true].map(wet => compact(oversteerTrial(wet, true, calibration))),
    surfaceBraking: [false, true].flatMap(wet => [0, 5.2, 9, 13, 22].map(y => compact(runSurfaceBraking(y, wet, calibration)))),
    surfaceTransitions: [false, true].map(wet => ({ wet, ...runSurfaceExcursion({ calibration, wet }) })),
    contacts: [false, true].flatMap(wet => ['fastWall', 'carOblique', 'chain'].map(name => {
      const { events, trace, state, ...row } = runContactScenario(name, { calibration, wet });
      return { wet, ...row };
    }))
  };
}

function sensitivity() {
  const torqueScale = ENGINE_POWER_ANCHOR_W / peakCrankPower(GT3_V2).watts;
  const make = patch => createV2Calibration({ torqueScale, ...patch });
  const variant = (parameter, values, measure) => ({ parameter,
    results: values.map(value => ({ value, output: measure(make({ [parameter]: value })) })) });
  const braking = params => [false, true].map(wet => compact(brakingTrial(180, wet, true, 8, params)));
  return [
    variant('engineBrakeNm', [54, 72, 90], params => motion(params, false, 50, 0, 5).finalKmh),
    variant('brakeTorqueNm', [7740, 8600, 9460], braking),
    variant('frontBrakeShare', [0.57, 0.61, 0.65], braking),
    variant('dragAreaM2', [0.846, 0.94, 1.034], params => motion(params, false, 50, 1, 100).finalKmh),
    variant('downforceAreaM2', [1.28, 1.6, 1.92], braking),
    variant('dryMuLong', [1.242, 1.38, 1.518], braking),
    variant('dryMuLateral', [1.278, 1.42, 1.562], params => {
      const engine = { ...v2, createV2Vehicle: options => v2.createV2Vehicle(options, params) };
      const { rows, ...trial } = runManeuver({ kind: 'lane', speedMps: 30, wet: true }, engine);
      return trial;
    }),
    variant('lateralRelaxationLengthM', [0.24, 0.335, 0.45], params => {
      const engine = { ...v2, createV2Vehicle: options => v2.createV2Vehicle(options, params) };
      const { rows, ...trial } = runManeuver({ kind: 'sine', speedMps: 23, wet: true, frequencyHz: 1.5 }, engine);
      return trial;
    })
  ];
}

const baseline = await physicsTrainingContext(PHYSICS_V2);
const calibrated = await physicsTrainingContext(PHYSICS_V2, { calibration: V2_CALIBRATED });
console.log(JSON.stringify({ schema: 1, baseline, calibrated, anchorW: ENGINE_POWER_ANCHOR_W,
  before: regime(), after: regime(V2_CALIBRATED), sensitivity: sensitivity() }, null, 2));

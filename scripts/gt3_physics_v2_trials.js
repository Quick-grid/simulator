import { fixedStepRunner } from '../src/physics/fixedStep.js';
import { aerodynamicForces, clamp } from '../src/physics/v2Forces.js';
import { GT3_V2, PHYSICS_TICK_HZ as HZ } from '../src/physics/v2Parameters.js';
import { bodyVelocity, createV2Vehicle, kineticEnergyJ, stepV2 } from '../src/physics/v2Vehicle.js';
import { signedRaceGap } from '../src/ai/racePlanner.js';
import { canonicalHash } from './gt3_training_store.js';
import { createHeadlessSession } from './gt3_physics_environment.js';
import { monzaTestDriver, projectOnTrack } from './gt3_physics_track.js';

const controls = (throttle = 0, brake = 0, steer = 0) => ({ throttle, brake, steer });
const speedKmh = speed => speed * 3.6;
const speedMps = kmh => kmh / 3.6;

function sample(tick, car, row) {
  return { tick, seconds: tick / HZ, xM: car.xM, yM: car.yM, speedMps: row.speedMps,
    axMps2: row.ax ?? null, ayMps2: row.ay ?? null, yawRateRadS: car.yawRateRadS,
    steerRad: car.steerRad ?? null, gear: row.gear, rpm: row.rpm ?? null,
    wheelSlipRatio: row.wheelSlipRatio ?? null, slipAngleRad: row.tires?.map(tire => tire.slipAngleRad) ?? null,
    ...(row.tires?.[0]?.relaxedSlipAngleRad !== undefined && { relaxedSlipAngleRad: row.tires.map(tire => tire.relaxedSlipAngleRad) }),
    normalLoadsN: row.tires?.map(tire => tire.normalN) ?? null,
    abs: row.absActive ?? null, tc: row.tcActive ?? null };
}

export function accelerationTrial(wet, tc, substeps = 8, calibration) {
  const car = createV2Vehicle({}, calibration);
  const samples = [], gears = new Set();
  let t100S = null, t200S = null, peakAccelerationMps2 = 0, launchPeakDrivenSlip = 0, activeTicks = 0, row;
  for (let tick = 1; tick <= 25 * HZ; tick++) {
    row = stepV2(car, controls(1), { wet }, { tc, substeps });
    gears.add(row.gear);
    if (row.speedMps >= speedMps(100)) t100S ??= tick / HZ;
    if (row.speedMps >= speedMps(200)) t200S ??= tick / HZ;
    if (tick <= 3 * HZ) launchPeakDrivenSlip = Math.max(launchPeakDrivenSlip, ...row.wheelSlipRatio.slice(2));
    peakAccelerationMps2 = Math.max(peakAccelerationMps2, row.ax);
    activeTicks += Number(row.tcActive);
    if (tick % 12 === 0) samples.push(sample(tick, car, row));
  }
  return { wet, tc, substeps, t100S, t200S, finalKmh: speedKmh(row.speedMps), peakAccelerationMps2, launchPeakDrivenSlip,
    activeTicks, gears: [...gears], samples };
}

export function brakingTrial(startKmh, wet, abs, substeps = 8, calibration, surface) {
  const car = createV2Vehicle({ speedMps: speedMps(startKmh) }, calibration);
  const samples = [];
  let previousEnergy = kineticEnergyJ(car);
  let peakDecelerationMps2 = 0, energyIncreaseTicks = 0, activeTicks = 0, lockTicks = 0, stop = null;
  for (let tick = 1; tick <= 15 * HZ; tick++) {
    const row = stepV2(car, controls(0, 1), { wet, surface }, { abs, substeps });
    peakDecelerationMps2 = Math.max(peakDecelerationMps2, -row.ax);
    energyIncreaseTicks += Number(row.energyJ > previousEnergy + 1e-6);
    previousEnergy = row.energyJ;
    activeTicks += Number(row.absActive);
    lockTicks += Number(row.speedMps > 5 && row.wheelSlipRatio.some(ratio => ratio < -0.8));
    if (tick % 6 === 0 || row.speedMps <= 0.25) samples.push(sample(tick, car, row));
    if (row.speedMps <= 0.25) {
      stop = { seconds: tick / HZ, distanceM: car.xM, finalMps: row.speedMps };
      break;
    }
  }
  return { startKmh, wet, abs, substeps, stop, peakDecelerationMps2, lockTicks, activeTicks, energyIncreaseTicks, samples };
}

export function circleTrial(wet, calibration) {
  const targetRadiusM = 42, targetMps = 12;
  const car = createV2Vehicle({ speedMps: targetMps }, calibration);
  const steer = Math.atan((GT3_V2.cgToFrontM + GT3_V2.cgToRearM) / targetRadiusM) / GT3_V2.maxSteerRad;
  const samples = [];
  let radius = 0, accel = 0, yaw = 0, speed = 0;
  for (let tick = 1; tick <= 10 * HZ; tick++) {
    const throttle = clamp(0.08 + (targetMps - bodyVelocity(car).longMps) * 0.1, 0, 1);
    const row = stepV2(car, controls(throttle, 0, steer), { wet });
    if (tick > 8 * HZ) {
      radius += row.speedMps / car.yawRateRadS;
      accel += row.ay;
      yaw += car.yawRateRadS;
      speed += row.speedMps;
    }
    if (tick % 12 === 0) samples.push(sample(tick, car, row));
  }
  return { wet, targetRadiusM, radiusM: radius / (2 * HZ), lateralMps2: accel / (2 * HZ),
    yawRadS: yaw / (2 * HZ), speedMps: speed / (2 * HZ), samples };
}

export function slalomTrial(wet, amplitude = 0.12) {
  const car = createV2Vehicle({ speedMps: 23 });
  const samples = [];
  const responses = [0.5, 1.5, 2.5, 3.5].map((at, index) => ({
    at, steer: index % 2 === 0 ? amplitude : -amplitude, yawResponseS: null
  }));
  let peakYawRadS = 0, peakLatMps2 = 0;
  for (let tick = 1; tick <= 5 * HZ; tick++) {
    const time = (tick - 1) / HZ;
    const command = responses.findLast(entry => entry.at <= time);
    const row = stepV2(car, controls(0.08, 0, command?.steer ?? 0), { wet });
    if (command && Math.sign(car.yawRateRadS) === Math.sign(command.steer) && Math.abs(car.yawRateRadS) > 0.04) {
      command.yawResponseS ??= tick / HZ - command.at;
    }
    peakYawRadS = Math.max(peakYawRadS, Math.abs(car.yawRateRadS));
    peakLatMps2 = Math.max(peakLatMps2, Math.abs(row.ay));
    if (tick % 6 === 0) samples.push(sample(tick, car, row));
  }
  return { wet, amplitude, responses, peakYawRadS, peakLatMps2, samples };
}

export function oversteerTrial(wet, countersteer, calibration) {
  const car = createV2Vehicle({ speedMps: 23, lateralMps: -4.5, yawRateRadS: 0.68 }, calibration);
  const slip = () => {
    const velocity = bodyVelocity(car);
    return Math.atan2(velocity.latMps, velocity.longMps);
  };
  const initialSlipRad = Math.abs(slip()), samples = [];
  let firstBelowThresholdS = null, peakSlipRad = initialSlipRad;
  for (let tick = 1; tick <= 4 * HZ; tick++) {
    const steer = countersteer ? clamp((0.85 * slip() - 0.08 * car.yawRateRadS) / GT3_V2.maxSteerRad, -1, 1) : 0;
    const row = stepV2(car, controls(0, 0, steer), { wet });
    const current = Math.abs(slip());
    if (current < 0.045 && Math.abs(car.yawRateRadS) < 0.2) firstBelowThresholdS ??= tick / HZ;
    peakSlipRad = Math.max(peakSlipRad, current);
    if (tick % 6 === 0) samples.push(sample(tick, car, row));
  }
  return { wet, countersteer, initialSlipRad, peakSlipRad, finalSlipRad: Math.abs(slip()), finalYawRadS: car.yawRateRadS,
    firstBelowThresholdS, samples };
}

export function energyTrials() {
  const coast = createV2Vehicle({ speedMps: 45 });
  const parked = createV2Vehicle();
  const crawling = createV2Vehicle({ speedMps: 0.03 });
  const initialJ = kineticEnergyJ(coast);
  let prior = initialJ, increases = 0;
  for (let tick = 0; tick < 8 * HZ; tick++) {
    const row = stepV2(coast, controls());
    increases += Number(row.energyJ > prior + 1e-6);
    prior = row.energyJ;
    stepV2(parked, controls(0, 1, 1));
    stepV2(crawling, controls(0, 1));
  }
  return { initialJ, finalJ: prior, increases, parkedDistanceM: Math.hypot(parked.xM, parked.yM),
    parkedYawRad: parked.yawRad, crawlingFinalMps: Math.hypot(crawling.vxMps, crawling.vyMps) };
}

export function renderReplay(frameHz) {
  const car = createV2Vehicle({ speedMps: 15 });
  const input = time => controls(time < 4 ? 0.45 : 0, time >= 5 ? 0.6 : 0, 0.12 * Math.sin(time * 1.7));
  const runner = fixedStepRunner(action => stepV2(car, action));
  for (let frame = 1; frame <= frameHz * 8; frame++) runner.advanceTo(frame / frameHz, input);
  return { ticks: runner.tick, hash: canonicalHash(car) };
}

export function monzaLap(options = {}) {
  const session = createHeadlessSession(options);
  const { track } = session;
  const drive = monzaTestDriver(track);
  let projection = projectOnTrack(track, session.pose());
  let progressM = 0, peakMps = 0, maxLateralM = 0, offTicks = 0, tick = 0;
  const samples = [];
  const hashFrames = [];
  for (let next = 1; next <= (options.seconds ?? 240) * HZ; next++) {
    const row = session.step(drive(session.pose(), projection));
    const car = session.pose();
    const point = projectOnTrack(track, car, projection.index);
    progressM += signedRaceGap(projection.sM, point.sM, track.lengthM);
    projection = point;
    tick = next;
    peakMps = Math.max(peakMps, row.speedMps);
    maxLateralM = Math.max(maxLateralM, Math.abs(point.lateralM));
    const surfaces = row.surfaces ?? [row.surface];
    offTicks += Number(surfaces.some(surface => surface === 'RUNOFF' || surface === 'GRAVEL'));
    hashFrames.push([car.xM, car.yM, car.vxMps, car.vyMps, car.yawRad, car.yawRateRadS, car.wheelRadS ?? null, row.gear, ...surfaces,
      ...(car.lateralSlip ?? [])]);
    if (tick % 30 === 0 || progressM >= track.lengthM) {
      samples.push({ ...sample(tick, car, row), trackS: point.sM, lateralM: point.lateralM, surfaces });
    }
    if (progressM >= track.lengthM) break;
  }
  return { physics: session.physics, condition: session.condition, track: 'Monza', trackLengthM: track.lengthM,
    ticks: tick, seconds: tick / HZ, finishedLap: progressM >= track.lengthM, progressM, maxLateralM,
    peakKmh: speedKmh(peakMps), offTicks, simulationHash: canonicalHash(hashFrames), samples };
}

function performanceTrial(substeps) {
  const tickCount = 7200;
  const car = createV2Vehicle({ speedMps: 20 });
  const action = controls(0.25, 0, 0.035);
  const start = process.hrtime.bigint(), cpu = process.cpuUsage();
  for (let tick = 0; tick < tickCount; tick++) stepV2(car, action, {}, { substeps });
  const wallSeconds = Number(process.hrtime.bigint() - start) / 1e9;
  const cpuSeconds = Object.values(process.cpuUsage(cpu)).reduce((sum, value) => sum + value, 0) / 1e6;
  return { substeps, tickCount, wallSeconds, cpuSeconds, cpuUsPerTick: cpuSeconds * 1e6 / tickCount };
}

export function runV2Trials() {
  return {
    acceleration: [false, true].flatMap(wet => [true, false].map(tc => accelerationTrial(wet, tc))),
    braking: [100, 180].flatMap(kmh => [false, true].flatMap(wet => [true, false].map(abs => brakingTrial(kmh, wet, abs)))),
    circle: [false, true].map(circleTrial),
    slalom: [0.12, 0.25].flatMap(amplitude => [false, true].map(wet => slalomTrial(wet, amplitude))),
    oversteer: [false, true].flatMap(wet => [true, false].map(aid => oversteerTrial(wet, aid))),
    energy: energyTrials(), aero: [0, 20, 40, 60].map(speed => ({ speedMps: speed, ...aerodynamicForces(speed) })),
    renderReplay: Object.fromEntries([30, 60, 144].map(hz => [hz, renderReplay(hz)])),
    convergence: [4, 8, 16].map(substeps => {
      const { stop, peakDecelerationMps2 } = brakingTrial(100, false, true, substeps);
      return { substeps, stop, peakDecelerationMps2 };
    }),
    performance: [4, 8, 16].map(performanceTrial)
  };
}

import * as currentEngine from '../src/physics/v2Vehicle.js';
import { fixedStepRunner } from '../src/physics/fixedStep.js';
import { clamp } from '../src/physics/v2Forces.js';
import { GT3_V2 as p, GRAVITY_MPS2, PHYSICS_TICK_HZ as HZ, V2_SUBSTEPS } from '../src/physics/v2Parameters.js';
import { canonicalHash } from './gt3_training_store.js';

const wheelbaseM = p.cgToFrontM + p.cgToRearM;
const radiusM = 60;
const brakeStartS = 2.5;
const angle = radians => Math.atan2(Math.sin(radians), Math.cos(radians));
const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;

function laneY(x) {
  const transition = start => {
    const t = clamp((x - start) / 25, 0, 1);
    return t ** 3 * (10 + t * (-15 + 6 * t));
  };
  return 3.5 * (transition(20) - transition(65));
}

function laneSteering(car, speed) {
  const preview = clamp(4 + 0.32 * speed, 5, 15);
  const lateralError = laneY(car.xM + preview) - car.yM;
  const heading = Math.atan2(car.vyMps, car.vxMps);
  const error = angle(Math.atan2(lateralError, preview) - heading);
  const curvature = 2 * Math.sin(error) / Math.hypot(preview, lateralError);
  return Math.atan(wheelbaseM * curvature) + 0.65 * angle(heading - car.yawRad)
    + 0.16 * (speed * curvature - car.yawRateRadS);
}

function maneuverControl(kind, speedMps, frequencyHz, time, car) {
  const speed = Math.hypot(car.vxMps, car.vyMps);
  const t = Math.max(0, time - 0.75);
  const circularSteer = Math.atan(wheelbaseM / radiusM) * clamp(t / 0.7, 0, 1);
  let steerRad;
  switch (kind) {
    case 'step': steerRad = time < 0.75 ? 0 : 0.024; break;
    case 'ramp': steerRad = 0.15 * clamp(t / 2, 0, 1); break;
    case 'sine': steerRad = 0.022 * Math.sin(2 * Math.PI * frequencyHz * t); break;
    case 'lane': steerRad = laneSteering(car, speed); break;
    case 'circle':
    case 'cornerBrake': steerRad = circularSteer; break;
    default: throw new Error(`Unknown maneuver: ${kind}`);
  }
  const braking = kind === 'cornerBrake' && time >= brakeStartS;
  return { steer: clamp(steerRad / p.maxSteerRad, -1, 1),
    throttle: braking ? 0 : clamp(0.08 + 0.22 * (speedMps - speed), 0, 1),
    brake: braking ? 0.65 : 0 };
}

function sineResponse(rows, frequencyHz) {
  const window = rows.slice(-Math.round(3 * HZ / frequencyHz));
  const harmonic = key => {
    let real = 0, imaginary = 0;
    for (const row of window) {
      const phase = 2 * Math.PI * frequencyHz * (row.seconds - 0.75);
      real += row[key] * Math.cos(phase);
      imaginary -= row[key] * Math.sin(phase);
    }
    return { amplitude: 2 * Math.hypot(real, imaginary) / window.length, phase: Math.atan2(imaginary, real) };
  };
  const requested = harmonic('requestedRad'), applied = harmonic('appliedRad'), yaw = harmonic('yawRateRadS');
  return { frequencyHz, yawAmplitudeRadS: yaw.amplitude, appliedAmplitudeRad: applied.amplitude,
    gainPerS: yaw.amplitude / applied.amplitude,
    phaseLagFromCommandDeg: angle(requested.phase - yaw.phase) * 180 / Math.PI,
    phaseLagFromRackDeg: angle(applied.phase - yaw.phase) * 180 / Math.PI };
}

function summarize(kind, rows, frequencyHz, speedMps, finishX) {
  const tail = rows.slice(-HZ);
  const yawMean = average(tail.map(row => row.yawRateRadS));
  const yawPeakRadS = Math.max(...rows.map(row => Math.abs(row.yawRateRadS)));
  const peakLateralMps2 = Math.max(...rows.map(row => Math.abs(row.ayMps2)));
  const peakBetaRad = Math.max(...rows.map(row => Math.abs(row.betaRad)));
  const common = { yawPeakRadS, peakLateralMps2, peakBetaRad };
  if (kind === 'step') {
    const threshold = rows.find(row => row.seconds >= 0.75 && row.yawRateRadS >= yawMean * 0.9);
    const outsideBand = rows.findLast(row => row.seconds >= 0.75 && Math.abs(row.yawRateRadS - yawMean) > 0.05 * yawMean);
    const settled = outsideBand ? rows[rows.indexOf(outsideBand) + 1] : rows.find(row => row.seconds >= 0.75);
    return { ...common, yawMeanRadS: yawMean, rise90S: threshold ? threshold.seconds - 0.75 : null,
      settle5S: settled ? settled.seconds - 0.75 : null };
  }
  if (kind === 'ramp') {
    return { ...common, appliedAtEndRad: rows.at(-1).appliedRad,
      kinematicDemandMps2: speedMps ** 2 * Math.tan(0.15) / wheelbaseM };
  }
  if (kind === 'sine') return { ...common, ...sineResponse(rows, frequencyHz) };
  if (kind === 'lane') {
    const exit = rows.at(-1);
    return { ...common, reachedExit: exit.xM >= finishX, exitX: exit.xM, exitY: exit.yM,
      peakAbsErrorM: Math.max(...rows.map(row => Math.abs(row.laneErrorM))),
      peakYM: Math.max(...rows.map(row => row.yM)), corridorExcursionTicks: rows.filter(row => Math.abs(row.laneErrorM) > 1).length };
  }
  if (kind === 'circle') {
    const meanSpeed = average(tail.map(row => row.speedMps));
    const actualRadiusM = meanSpeed / yawMean;
    const meanAy = average(tail.map(row => row.ayMps2));
    return { ...common, targetRadiusM: radiusM, actualRadiusM, meanSpeedMps: meanSpeed,
      meanLateralMps2: meanAy, steeringExcessRad: average(tail.map(row => row.appliedRad)) - Math.atan(wheelbaseM / actualRadiusM),
      yawTailSpanRadS: Math.max(...tail.map(row => row.yawRateRadS)) - Math.min(...tail.map(row => row.yawRateRadS)) };
  }
  const before = rows.filter(row => row.seconds > brakeStartS - 0.2 && row.seconds <= brakeStartS);
  const braking = rows.filter(row => row.seconds > brakeStartS && row.speedMps > 5);
  const first = braking.slice(0, HZ / 4);
  return { ...common, brakeEntryMps: before.at(-1).speedMps, brakeEntryAyMps2: average(before.map(row => row.ayMps2)),
    initialBrakeAyMps2: average(first.map(row => row.ayMps2)),
    peakDecelMps2: Math.max(...braking.map(row => -row.axMps2)),
    absTicks: braking.filter(row => row.abs).length,
    speedAtEndMps: rows.at(-1).speedMps };
}

export function runManeuver({ kind, wet, speedMps, frequencyHz = 0.5, substeps = V2_SUBSTEPS }, engine = currentEngine) {
  const car = engine.createV2Vehicle({ speedMps });
  const seconds = kind === 'sine' ? 0.75 + 6 / frequencyHz : kind === 'lane' ? 18 : 5;
  const finishX = 110;
  const rows = [];
  const audit = { maxUtilization: 0, saturatedWheelSubsteps: 0, combinedClips: 0, combinedClipsDuringBraking: 0,
    maxMomentResidualNm: 0, maxYawResidualRadS: 0, maxNormalLoadResidualN: 0, minNormalLoadN: Infinity };
  const dt = 1 / (HZ * substeps);
  let commandedBrake = 0;
  function observe(row) {
    let totalLoad = 0, moment = 0;
    for (const tire of row.tires) {
      const utilization = tire.normalN > 0 ? Math.hypot(tire.longN / tire.peakLongN, tire.latN / tire.peakLatN) : 0;
      audit.maxUtilization = Math.max(audit.maxUtilization, utilization);
      audit.saturatedWheelSubsteps += Number(utilization >= 0.98);
      const combinedClip = tire.demandUtilization > 1 && Math.abs(tire.targetLatN) > 1 && Math.abs(tire.targetLongN) > 1;
      audit.combinedClips += Number(combinedClip);
      audit.combinedClipsDuringBraking += Number(combinedClip && commandedBrake > 0);
      totalLoad += tire.normalN;
      moment += tire.momentNm;
      audit.minNormalLoadN = Math.min(audit.minNormalLoadN, tire.normalN);
    }
    audit.maxNormalLoadResidualN = Math.max(audit.maxNormalLoadResidualN,
      Math.abs(totalLoad - p.massKg * GRAVITY_MPS2 - row.downforceN));
    audit.maxMomentResidualNm = Math.max(audit.maxMomentResidualNm, Math.abs(moment - row.momentNm));
    audit.maxYawResidualRadS = Math.max(audit.maxYawResidualRadS,
      Math.abs(row.yawRateAfterRadS - row.yawRateRadS - dt * moment / p.yawInertiaKgM2));
  }
  for (let tick = 0; tick < Math.round(seconds * HZ); tick++) {
    const action = maneuverControl(kind, speedMps, frequencyHz, tick / HZ, car);
    commandedBrake = action.brake;
    const row = engine.stepV2(car, action, { wet }, { substeps, onSubstep: observe });
    const body = engine.bodyVelocity(car);
    rows.push({ seconds: (tick + 1) / HZ, xM: car.xM, yM: car.yM, speedMps: row.speedMps,
      requestedRad: action.steer * p.maxSteerRad, appliedRad: car.steerRad, yawRateRadS: car.yawRateRadS,
      axMps2: row.ax, ayMps2: row.ay, betaRad: Math.atan2(body.latMps, body.longMps), abs: row.absActive,
      ...(kind === 'lane' && { targetYM: laneY(car.xM), laneErrorM: car.yM - laneY(car.xM) }) });
    if (kind === 'lane' && car.xM >= finishX) break;
  }
  const { combinedClips, combinedClipsDuringBraking, ...balances } = audit;
  const measurements = { ...balances, combinedClips: car.lateralSlip ? combinedClips : null,
    combinedClipsDuringBraking: car.lateralSlip ? combinedClipsDuringBraking : null };
  return { kind, wet, entryMps: speedMps, substeps, ...summarize(kind, rows, frequencyHz, speedMps, finishX),
    audit: measurements, hash: canonicalHash(rows), rows };
}

export function transientReplay(frameHz, engine = currentEngine) {
  const car = engine.createV2Vehicle({ speedMps: 23 });
  const input = time => maneuverControl('sine', 23, 1.5, time, car);
  const clock = fixedStepRunner(action => engine.stepV2(car, action, { wet: true }));
  for (let frame = 1; frame <= frameHz * 8; frame++) clock.advanceTo(frame / frameHz, input);
  return { ticks: clock.tick, hash: canonicalHash(car) };
}

export function measureTransientCost(engine = currentEngine) {
  const tickCount = 14400, warmupTicks = 1200;
  const update = (car, tick) => engine.stepV2(car, { throttle: 0.12, brake: 0,
    steer: 0.06 * Math.sin(tick / 35) }, { wet: true });
  const warmup = engine.createV2Vehicle({ speedMps: 23 });
  for (let tick = 0; tick < warmupTicks; tick++) update(warmup, tick);
  const car = engine.createV2Vehicle({ speedMps: 23 });
  globalThis.gc?.();
  const before = process.memoryUsage(), peak = { rss: before.rss, heapUsed: before.heapUsed };
  const cpuStart = process.cpuUsage(), wallStart = process.hrtime.bigint();
  for (let tick = 0; tick < tickCount; tick++) {
    update(car, tick);
    if (tick % 120 === 0) {
      const sample = process.memoryUsage();
      peak.rss = Math.max(peak.rss, sample.rss);
      peak.heapUsed = Math.max(peak.heapUsed, sample.heapUsed);
    }
  }
  const wallSeconds = Number(process.hrtime.bigint() - wallStart) / 1e9;
  const { user, system } = process.cpuUsage(cpuStart);
  const cpuSeconds = (user + system) / 1e6;
  globalThis.gc?.();
  const after = process.memoryUsage();
  return { tickCount, substeps: V2_SUBSTEPS, wallSeconds, cpuSeconds, cpuPerSimSecond: cpuSeconds / (tickCount / HZ),
    cpuUsPerSubstep: (user + system) / (tickCount * V2_SUBSTEPS),
    memoryBytes: { rss: [before.rss, peak.rss, after.rss], heapUsed: [before.heapUsed, peak.heapUsed, after.heapUsed] },
    manualGC: Boolean(globalThis.gc) };
}

export function runTransientTrials(engine = currentEngine) {
  const kinds = ['step', 'ramp', 'sine', 'lane', 'circle', 'cornerBrake'];
  return {
    maneuvers: [false, true].flatMap(wet => [
      ...[14, 23].flatMap(speedMps => kinds.flatMap(kind => (kind === 'sine' ? [0.5, 1.5] : [undefined])
        .map(frequencyHz => runManeuver({ kind, wet, speedMps, frequencyHz }, engine)))),
      runManeuver({ kind: 'lane', wet, speedMps: 30 }, engine)
    ]),
    renderReplay: Object.fromEntries([30, 60, 144].map(hz => [hz, transientReplay(hz, engine)]))
  };
}

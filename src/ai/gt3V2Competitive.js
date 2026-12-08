import { angleDelta, progressGap } from './gt3V2Driver.js';
import { prepareCompetitiveLine } from './gt3V2RacingLine.js';
import { clamp, engineTorqueAtRpm } from '../physics/v2Forces.js';
import { PHYSICS_TICK_HZ } from '../physics/v2Parameters.js';

export const COMPETITIVE_VERSION = '3.8-competitive-1';
export const STABILIZED_COMPETITIVE_VERSION = '3.8-competitive-2';
export const COMPETITIVE_LEVELS = Object.freeze({
  beginner: Object.freeze({ kind: 'center', utilization: .46, previewS: .46, brakeLeadS: .42 }),
  intermediate: Object.freeze({ kind: 'curvature', utilization: .54, previewS: .43, brakeLeadS: .37 }),
  advanced: Object.freeze({ kind: 'curvature', utilization: .59, previewS: .40, brakeLeadS: .34 }),
  pro: Object.freeze({ kind: 'time', utilization: .63, previewS: .38, brakeLeadS: .31 }),
  elite: Object.freeze({ kind: 'time', utilization: .67, previewS: .36, brakeLeadS: .30 })
});

export function competitivePilotStyle(pilotId = '') {
  // Stable variation in command timing, independent of grid position or the human.
  const styles = [
    { name: 'fluido', previewDeltaS: .035, brakeDeltaS: .025, throttleGain: .39 },
    { name: 'antecipado', previewDeltaS: .015, brakeDeltaS: .045, throttleGain: .42 },
    { name: 'direto', previewDeltaS: 0, brakeDeltaS: 0, throttleGain: .49 }
  ];
  if (!pilotId) return styles[2];
  let index = 0;
  for (const char of pilotId) index = (index * 31 + char.codePointAt(0)) >>> 0;
  return styles[index % styles.length];
}

export function createCompetitiveStrategy(route, parameters, options) {
  const level = options.level ?? 'elite';
  if (!Object.hasOwn(COMPETITIVE_LEVELS, level)) throw Error('Unknown V2 difficulty');
  const settings = { ...COMPETITIVE_LEVELS[level], ...options };
  if (!['center', 'curvature', 'time'].includes(settings.kind)
    || !Number.isFinite(settings.utilization) || settings.utilization <= 0 || settings.utilization > .85) {
    throw Error('Invalid V2 competitive envelope');
  }
  const line = prepareCompetitiveLine(route, parameters, settings);
  if (!line) return null;
  return { line, settings, level, parameters };
}

// The historical planner owns the absolute lateral corridors in traffic.
// Switch to its safety envelope before closing the stopping gap.
export function needsTacticalControl(ego, field, route, tick, pilot) {
  let constrained = ego.finished;
  for (const other of field) {
    if (other.id === ego.id) continue;
    const gap = progressGap(route, ego.sM, other.sM);
    const closing = Math.max(0, ego.alongMps - other.alongMps);
    const rearClosing = Math.max(0, other.alongMps - ego.alongMps);
    const front = Math.max(110, ego.speedMps * 3 + 24, 35 + closing * 2.4 + closing ** 2 / 7);
    const rear = Math.max(55, rearClosing * 3 + 24);
    if ((gap >= -rear && gap <= front)
      || Math.hypot(other.xM - ego.xM, other.yM - ego.yM) < 18) {
      constrained = true;
      break;
    }
  }
  if (constrained) pilot.tacticalUntil = tick + 2 * PHYSICS_TICK_HZ;
  return constrained || tick < pilot.tacticalUntil || Boolean(pilot.planner.commitment);
}

export function controlCompetitivePilot(ego, route, strategy, style, legacyPaces, paceScale) {
  const { line, settings, parameters: p } = strategy;
  const speed = ego.speedMps;
  const lookM = clamp(4.5 + speed * (settings.previewS + style.previewDeltaS), 5, 24);
  const local = line.sample(ego.sM);
  const target = line.sample(ego.sM + lookM);
  const heading = speed > 2 ? Math.atan2(ego.vyMps, ego.vxMps) : ego.yawRad;
  const dx = target.xM - ego.xM, dy = target.yM - ego.yM;
  const pursuit = 2 * Math.sin(angleDelta(Math.atan2(dy, dx), heading)) / Math.max(2, Math.hypot(dx, dy));
  const wheelBase = p.cgToFrontM + p.cgToRearM;
  const steerRad = Math.atan(wheelBase * pursuit) + .65 * angleDelta(heading, ego.yawRad)
    + .11 * (speed * pursuit - ego.yawRateRadS);
  const preview = Math.max(1, speed * (settings.brakeLeadS + style.brakeDeltaS));
  const speedHere = line.speedAt(ego.sM);
  const speedAhead = line.speedAt(ego.sM + preview);
  const lineError = (ego.xM - local.xM) * -Math.sin(local.angle) + (ego.yM - local.yM) * Math.cos(local.angle);
  const headingError = Math.abs(angleDelta(local.angle, heading));
  const grip = clamp(ego.grip / route.roadGrip, .12, 1);
  const gripLimit = Math.sqrt(grip);
  const trackingScale = clamp(1 - .045 * Math.max(0, Math.abs(lineError) - .9)
    - .38 * Math.max(0, headingError - .12), .55, 1);
  const desired = Math.min(speedHere, speedAhead) * gripLimit * trackingScale * paceScale;
  const targetSpeed = legacyPaces.recovery ? Math.min(desired, legacyPaces.recoveryMps) : desired;
  const error = targetSpeed - speed;
  const brake = clamp((-.4 - error) * .33, 0, 1);
  const coast = .11 + speed * speed * .000095;
  const accelerationLookM = Math.max(5, speed * .36);
  const accelerationSpeed = line.speedAt(ego.sM + accelerationLookM);
  const plannedAccel = Math.max(0, (accelerationSpeed ** 2 - speedHere ** 2) / (2 * accelerationLookM));
  const gear = p.gears[clamp(ego.gear - 1, 0, p.gears.length - 1)] * p.finalDrive;
  const rpm = Math.max(p.idleRpm, speed * gear * 60 / (2 * Math.PI * p.wheelRadiusM));
  const driveAccel = engineTorqueAtRpm(rpm, p) * gear * p.drivelineEfficiency / (p.wheelRadiusM * p.massKg);
  const pedalLead = settings.feedForward === false || legacyPaces.recovery || speedAhead < speedHere - .1
    ? 0 : clamp(plannedAccel / Math.max(1, driveAccel) * .82, 0, .8);
  const action = { steer: clamp(steerRad / p.maxSteerRad, -1, 1), brake,
    throttle: brake > 0 || targetSpeed < .12 ? 0
    : clamp(coast + pedalLead + style.throttleGain * error, 0, 1)
  };
  if (settings.stabilized && route.closed && !legacyPaces.recovery && speedAhead >= speedHere - .1) {
    applyAccelerationReserve(action, ego, p, targetSpeed, plannedAccel);
  }
  return {
    action,
    targetSpeed, targetOffsetM: target.offsetM, lineError,
    reason: legacyPaces.recovery ? 'recovery' : trackingScale < .99 ? 'line-tracking'
      : speedAhead < speedHere - .15 ? 'line-braking' : 'line-envelope'
  };
}

// Request available torque only while the target is pulling away and the
// current tire state has reserve. The existing TC still governs wheel slip.
function applyAccelerationReserve(action, ego, p, targetSpeed, plannedAccel) {
  if (action.brake > 0 || action.throttle === 0 || ego.tc || ego.abs || ego.speedMps < 4
    || Math.abs(ego.betaRad) > .13 || ego.surfaces.some(surface => surface !== 'TARMAC')) return;
  const deficit = targetSpeed - ego.speedMps;
  if (deficit <= .32) return;
  const utilization = Math.max(...ego.utilization);
  const reserve = clamp((.89 - utilization) / .23, 0, 1);
  const gear = p.gears[clamp(ego.gear - 1, 0, p.gears.length - 1)] * p.finalDrive;
  const rpm = ego.speedMps * gear * 60 / (2 * Math.PI * p.wheelRadiusM);
  const engineAccel = engineTorqueAtRpm(Math.max(p.idleRpm, rpm), p) * gear * p.drivelineEfficiency / (p.wheelRadiusM * p.massKg);
  const drive = plannedAccel / Math.max(1, engineAccel) + Math.max(0, deficit - .32) * .9;
  action.throttle = clamp(action.throttle + drive * reserve, 0, 1);
}

export function accelerateTacticalPilot(action, ego, route, strategy, paces, plan, rivals) {
  let target = Math.min(paces.recoveryMps, plan.speedMps);
  if (ego.finished || paces.recovery
    || !['cruise', 'follow', 'position', 'rejoin'].includes(plan.state)
    || Math.abs(plan.offsetM - ego.dM) > .7) return target;
  // A fixed corridor is still owned by the tactical planner. Give its pedal
  // authority back only if projected closing leaves room for that corridor.
  const follow = plan.state === 'follow' && plan.reason === 'traffic';
  const front = follow ? Math.max(13, .62 * ego.speedMps + 4) : Math.max(22, 1.15 * ego.speedMps);
  if (rivals.some(rival => rival.gapM >= -7 && rival.gapM < front
    + Math.max(0, ego.alongMps - rival.alongMps) ** 2 / (2 * paces.brakeMps2)
    && Math.abs(rival.dM - ego.dM) < 3.8
    && (!follow || rival.gapM < 13 || rival.axMps2 < -.7 || target > rival.alongMps + .8))) return target;
  const preview = Math.max(6, ego.speedMps * .34);
  const speedAhead = route.speedAt(ego.sM + preview) * ego.paceScale;
  if (speedAhead < target - .25) return target;
  if (plan.reason === 'track' && target >= paces.trackMps - .08
    && Math.abs(ego.betaRad) < .10 && Math.abs(ego.headingErrorRad) < .12) {
    const curvature = Math.max(Math.abs(route.curvature(ego.sM)), Math.abs(route.curvature(ego.sM + preview)),
      Math.abs(route.curvature(ego.sM + 2 * preview)));
    const curveReserve = clamp((.014 - curvature) / .008, 0, 1);
    const lineCap = Math.min(strategy.line.speedAt(ego.sM), strategy.line.speedAt(ego.sM + 2 * preview)) * ego.paceScale;
    // Up to 1 m/s on settled, low-curvature stretches, bounded by the
    // forward racing-line envelope. A traffic or merge cap is never lifted.
    const cap = Math.min(target + curveReserve, lineCap);
    if (cap > target) {
      target = cap;
      const error = target - ego.speedMps;
      action.brake = clamp((-.35 - error) * .29, 0, 1);
      action.throttle = action.brake > 0 ? 0 : clamp(.11 + ego.speedMps ** 2 * .000095 + .45 * error, 0, 1);
    }
  }
  const planAccel = Math.max(0, (speedAhead ** 2 - target ** 2) / (2 * preview));
  applyAccelerationReserve(action, ego, strategy.parameters, target, planAccel);
  return target;
}

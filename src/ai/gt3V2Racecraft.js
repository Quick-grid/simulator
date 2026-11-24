import { GT3_V2 } from '../physics/v2Parameters.js';
import { BODY_LENGTH_M as length, BODY_WIDTH_M as width, carCollider, contactGap, timeOfImpact } from '../physics/v2CollisionGeometry.js';
import { v2WheelLocations } from '../physics/v2Vehicle.js';
import { aerodynamicForces, clamp, engineTorqueAtRpm } from '../physics/v2Forces.js';
import { V2RacePlanner, followV2Speed, mergeV2Speed, v2Leader } from './gt3V2RacePlanner.js';
import { angleDelta } from './gt3V2Driver.js';

export const V2_RACECRAFT_VERSION = 'gt3-v2-racecraft-2';
export const V2_TACTICAL_SCHEMA = 'gt3-v2-tactical-1';
const marginM = 2.8, sampleS = 0.2, maxHorizonS = 12;
const separationM = width + 1.05;

function sweptBox(id, start, end) {
  const box = carCollider(id, { ...start, vxMps: (end.xM - start.xM) / sampleS,
    vyMps: (end.yM - start.yM) / sampleS, yawRateRadS: angleDelta(end.yawRad, start.yawRad) / sampleS });
  box.hx += 0.275;
  box.hy += 0.275;
  box.radius = Math.hypot(box.hx, box.hy);
  return box;
}

function laneAt(from, to, seconds, duration) {
  const t = clamp(seconds / duration, 0, 1);
  return from + (to - from) * t ** 3 * (10 - 15 * t + 6 * t ** 2);
}

function lateralRate(from, to, seconds, duration) {
  const t = clamp(seconds / duration, 0, 1);
  return (to - from) * 30 * t ** 2 * (1 - t) ** 2 / duration;
}

function lateralAcceleration(from, to, seconds, duration) {
  const t = clamp(seconds / duration, 0, 1);
  return (to - from) * 60 * t * (1 - t) * (1 - 2 * t) / duration ** 2;
}

// Net acceleration for prediction only. All commands still pass through the V2 powertrain.
export function availableV2Acceleration(ego, parameters = GT3_V2) {
  let gear = Math.max(0, (ego.gear ?? 1) - 1);
  const rpmAt = index => Math.max(parameters.idleRpm, Math.max(0, ego.longMps) / parameters.wheelRadiusM
    * parameters.gears[index] * parameters.finalDrive * 60 / (2 * Math.PI));
  while (gear < parameters.gears.length - 1 && rpmAt(gear) > parameters.upshiftRpm) gear++;
  const ratio = parameters.gears[gear] * parameters.finalDrive;
  const rpm = rpmAt(gear);
  const limiter = clamp((parameters.limiterRpm - rpm) / 400, 0, 1);
  const driveN = engineTorqueAtRpm(rpm, parameters) * limiter * ratio * parameters.drivelineEfficiency / parameters.wheelRadiusM;
  const { dragN } = aerodynamicForces(ego.speedMps, parameters);
  return clamp((driveN * 0.75 - dragN) / parameters.massKg, 0, 3.5);
}

export function v2Risk(ego, rivals, paces) {
  let risk = null;
  const extent = heading => ({
    along: (length * Math.abs(Math.cos(heading)) + width * Math.abs(Math.sin(heading))) / 2,
    across: (width * Math.abs(Math.cos(heading)) + length * Math.abs(Math.sin(heading))) / 2
  });
  const own = extent(ego.headingErrorRad);
  for (const other of rivals) {
    const rivalSize = extent(other.headingErrorRad);
    const lateral = own.across + rivalSize.across + 0.43 + Math.min(0.6, Math.abs(other.acrossMps) * 0.5);
    if (other.gapM <= 0 || Math.abs(other.dM - ego.dM) > lateral) continue;
    const gapM = other.gapM - own.along - rivalSize.along;
    const closingMps = Math.max(0, ego.alongMps - other.alongMps);
    const requiredM = 1.7 + ego.speedMps * 0.58
      + Math.max(0, ego.speedMps ** 2 - Math.max(0, other.alongMps) ** 2) / (2 * paces.brakeMps2);
    const safeMps = followV2Speed(ego.speedMps, other.alongMps, gapM, paces.brakeMps2);
    if (!risk || safeMps < risk.safeMps) risk = { rival: other.id, gapM, closingMps, requiredM,
      marginM: gapM - requiredM, timeToConflictS: closingMps > 0 ? Math.max(0, gapM) / closingMps : null, safeMps };
  }
  return risk;
}

export class V2Racecraft extends V2RacePlanner {
  constructor(route, preferredM = 0, parameters = GT3_V2) {
    super(route, preferredM);
    this.parameters = parameters;
    this.serial = 0;
    this.cooldown = 0;
    this.lastEvaluation = null;
    this.events = [];
  }

  // The whole exit, pass, clearance, hold and return must fit into one prediction.
  opportunity(ego, rivals, paces, rival, offsetM) {
    if (this.bounded(offsetM) !== offsetM) return { rejection: 'geometry' };
    const gain = paces.recoveryMps - rival.alongMps;
    if (gain < 1.2 && ego.alongMps - rival.alongMps < 1.7) return { rejection: 'pace' };
    const durationS = clamp(Math.sqrt(6 * Math.abs(offsetM - ego.dM) / Math.max(0.5, paces.lateralMps2 * 0.45)), 1.3, 4);
    const lateralBudget = paces.lateralMps2 * 1.55;
    const accel = availableV2Acceleration(ego, this.parameters);
    const motion = rivals.map(row => {
      const point = this.route.sample(ego.sM + row.gapM, row.dM);
      return { ...row, travel: row.gapM, speed: Math.max(0, row.alongMps),
        point: { ...point, yawRad: point.angle + row.headingErrorRad } };
    });
    let previousOwn = { xM: ego.xM, yM: ego.yM, yawRad: ego.yawRad };
    let sM = ego.sM, speed = Math.max(0, ego.alongMps), clearS = null, returnS = null;
    let minGapM = Infinity, minimumReturnGapM = Infinity, maxDemandMps2 = 0;
    const trajectory = [];
    for (let i = 1; i <= maxHorizonS / sampleS; i++) {
      const time = i * sampleS;
      const cap = Math.min(paces.recoveryMps, this.route.speedAt(sM) * (ego.paceScale ?? 1));
      const nextSpeed = Math.max(0, speed + clamp(cap - speed, -paces.brakeMps2 * sampleS, accel * sampleS));
      const longitudinalDemand = (nextSpeed - speed) / sampleS;
      sM += (speed + nextSpeed) * 0.5 * sampleS;
      speed = nextSpeed;
      for (const row of motion) {
        const rivalCap = this.route.speedAt(ego.sM + row.travel) * (row.paceScale ?? 1);
        const a = Math.max(availableV2Acceleration({ speedMps: row.speed, longMps: row.speed,
          gear: row.gear ?? ego.gear }, this.parameters), clamp((row.axMps2 ?? 0) + 0.35, 0, 3.5));
        const next = Math.max(0, row.speed + clamp(rivalCap - row.speed, -paces.brakeMps2 * sampleS, a * sampleS));
        row.travel += (row.speed + next) * 0.5 * sampleS;
        row.speed = next;
      }
      const opponent = motion.find(row => row.id === rival.id);
      const travel = sM - ego.sM;
      const relativeGap = opponent.travel - travel;
      minGapM = Math.min(minGapM, relativeGap);
      if (relativeGap < -length - marginM && time >= durationS) clearS ??= time;
      const blockedReturn = motion.some(row => Math.abs(row.dM - this.preferredM) < width + 0.87
        && row.travel - travel > -length - marginM
        && row.travel - travel < length + marginM + speed * 0.58 + Math.max(0, speed - row.speed) * durationS);
      if (clearS !== null && time >= clearS + 1 && !blockedReturn) returnS ??= time;
      const returning = returnS !== null;
      const elapsed = returning ? time - returnS : time;
      const from = returning ? offsetM : ego.dM, to = returning ? this.bounded(this.preferredM) : offsetM;
      const dM = laneAt(from, to, elapsed, durationS);
      const dd = lateralRate(from, to, elapsed, durationS);
      const curve = this.route.curvature(sM);
      const demand = Math.abs(speed ** 2 * curve / Math.max(0.55, 1 - curve * dM)
        + lateralAcceleration(from, to, elapsed, durationS));
      maxDemandMps2 = Math.max(maxDemandMps2, demand);
      const point = this.route.sample(sM, dM), yaw = Math.atan2(dd, Math.max(2, speed));
      const ownPose = { ...point, yawRad: point.angle + yaw };
      const grip = Math.min(...v2WheelLocations(ownPose).map(position => {
        const material = this.route.track.sample(position);
        return material.frictionScale * (this.route.wet ? material.wetScale : 1);
      }));
      const gripRatio = Math.min(1, grip / ego.grip);
      if (Math.hypot(demand / (lateralBudget * gripRatio), longitudinalDemand / (paces.brakeMps2 * 1.55 * gripRatio)) > 1) {
        return { rejection: 'envelope', maxDemandMps2 };
      }
      const across = (length * Math.abs(Math.sin(yaw)) + width * Math.abs(Math.cos(yaw))) / 2;
      if (dM + across > this.route.track.leftM - 0.35 || -dM + across > this.route.track.rightM - 0.35) return { rejection: 'geometry' };
      const own = carCollider(ego.id, ownPose);
      const sweptOwn = sweptBox(ego.id, previousOwn, ownPose);
      for (const row of motion) {
        const rivalD = row.intentOffsetM === undefined ? row.dM + clamp(row.acrossMps * time, -0.9, 0.9)
          : laneAt(row.dM, row.intentOffsetM, time, durationS);
        // Retain the previous longitudinal and lateral margins, including uncertainty growth.
        const otherPoint = this.route.sample(ego.sM + row.travel, rivalD);
        const otherPose = { ...otherPoint, yawRad: otherPoint.angle + row.headingErrorRad };
        const sweptOther = sweptBox(row.id, row.point, otherPose);
        const relativeTravelM = Math.hypot((sweptOwn.car.vxMps - sweptOther.car.vxMps) * sampleS,
          (sweptOwn.car.vyMps - sweptOther.car.vyMps) * sampleS);
        row.point = otherPose;
        if (Math.hypot(ownPose.xM - otherPose.xM, ownPose.yM - otherPose.yM) > length + width + 2 + relativeTravelM) continue;
        const other = carCollider(row.id, otherPose);
        if (contactGap(own, other) < 0.55) return { rejection: 'conflict', conflict: row.id, atS: time };
        if (contactGap(sweptOwn, sweptOther) < 0 || timeOfImpact(sweptOwn, sweptOther, sampleS) !== null) {
          return { rejection: 'conflict', conflict: row.id, atS: time, swept: true };
        }
        if (Math.abs(row.travel - travel) < length + 0.85
          && Math.abs(rivalD - dM) < width + 0.35 + Math.min(0.52, time * 0.2)) {
          return { rejection: 'conflict', conflict: row.id, atS: time };
        }
        if (returning) minimumReturnGapM = Math.min(minimumReturnGapM, contactGap(own, other));
      }
      if (this.barriers.some(barrier => contactGap(own, barrier) < 0.55)) return { rejection: 'barrier' };
      if (this.barriers.some(barrier => timeOfImpact(sweptOwn, barrier, sampleS) !== null)) return { rejection: 'barrier' };
      previousOwn = ownPose;
      if (i % 3 === 0) trajectory.push({ timeS: time, sM, dM, speedMps: speed });
      if (returnS !== null && time >= returnS + durationS) return { rejection: null, clearS, durationS,
        completionS: time, minGapM, minimumReturnGapM, maxDemandMps2, trajectory };
    }
    return { rejection: 'no-longitudinal-clearance', minGapM, durationS };
  }

  update(ego, rivals, paces, tick, report) {
    const leader = v2Leader(ego, rivals);
    const pace = paces.recoveryMps;
    const follow = leader ? followV2Speed(ego.speedMps, leader.alongMps, leader.bumperGapM, paces.brakeMps2) : pace;
    const proposals = [];
    let abortReason = null;
    const control = (state, offsetM, speedMps, reason) => {
      const risk = v2Risk(ego, rivals, paces);
      const barrierMps = this.barrierPace(ego, offsetM, paces.brakeMps2);
      this.plan = { state, offsetM: this.bounded(offsetM), speedMps: Math.min(speedMps, barrierMps),
        reason: barrierMps < speedMps ? 'barrier' : reason,
        rival: this.commitment?.rival ?? leader?.id ?? null, risk,
        schema: V2_TACTICAL_SCHEMA, maneuverId: this.commitment?.id ?? null,
        side: this.commitment ? Math.sign(this.commitment.offsetM - this.commitment.initialD) : 0 };
      if (report) report(structuredClone({ tick, id: ego.id, ...this.plan, targetMps: this.plan.speedMps,
        commitment: this.commitment && structuredClone(this.commitment), abortReason, proposals,
        corridor: [], gate: proposals.length ? 'evaluated' : 'hold', completed: this.lastPass?.tick === tick,
        dM: ego.dM, betaRad: ego.betaRad, trajectoryTick: this.commitment?.started ?? null,
        trajectory: this.lastEvaluation?.trajectory ?? [] }));
      return this.plan;
    };
    const abort = reason => {
      this.counts.aborted++;
      abortReason = reason;
      this.abortReason = reason;
      this.events.push({ schema: V2_TACTICAL_SCHEMA, type: 'aborted', id: this.commitment.id, tick, reason });
      this.commitment = null;
      this.lastEvaluation = null;
      this.holdM = this.bounded(ego.dM);
      this.abortUntil = tick + 85;
    };
    if (paces.recovery) {
      if (this.commitment) abort('recovery');
      const target = this.bounded(this.preferredM);
      const rejection = this.candidate(ego, rivals, paces, target, Math.min(follow, pace));
      return control('recover', rejection ? ego.dM : target, Math.min(follow, pace), 'grip');
    }
    if (ego.finished && this.commitment) abort('finish');
    if (this.commitment) {
      const m = this.commitment, other = rivals.find(row => row.id === m.rival);
      const gap = other?.gapM;
      const separated = other && Math.abs(ego.dM - other.dM) >= width + 0.68;
      if (!other) abort('out-of-range');
      else {
        m.bestGapM = Math.min(m.bestGapM, gap);
        if (gap < -length - marginM && m.clearTick === null) {
          m.clearTick = tick;
          m.clearSM = ego.sM;
        } else if (gap >= -length - marginM) m.clearTick = null;
        if (m.clearTick !== null && tick - m.clearTick >= 60) {
          this.counts.completed++;
          this.lastPass = { tick, sM: m.clearSM, maintainedAtSM: ego.sM, clearTick: m.clearTick,
            rival: m.rival, gapM: gap, maneuverId: m.id, maintained: true };
          this.events.push({ schema: V2_TACTICAL_SCHEMA, type: 'maintained', id: m.id, tick, rival: m.rival });
          this.commitment = null;
          this.lastEvaluation = null;
          this.holdM = m.offsetM;
          this.cooldown = tick + 60;
          return control('clear', m.offsetM, Math.min(pace, follow), 'clearance');
        }
        const target = Math.min(pace, separated ? pace : mergeV2Speed(ego, leader, follow));
        const rejection = this.candidate(ego, rivals, paces, m.offsetM, target);
        if (rejection || tick >= m.expires) abort(rejection ?? 'no-progress');
        else {
          const state = m.clearTick !== null ? 'clear' : Math.abs(gap) < length + 1 ? 'side_by_side'
            : Math.abs(ego.dM - m.offsetM) < 0.5 ? 'commit' : 'prepare';
          return control(state, m.offsetM, target, separated ? 'pass' : 'merge');
        }
      }
    }
    const target = leader ?? rivals.find(row => row.gapM > 0 && row.gapM < 40 && Math.abs(row.dM - ego.dM) < 4.1);
    if (!ego.finished && tick >= Math.max(this.abortUntil, this.cooldown) && ego.speedMps > 5 && target
      && target.gapM > length + 3.8 && target.gapM < 48
      && (pace - target.alongMps > 1.2 || ego.alongMps - target.alongMps > 1.7)) {
      const offsets = [-1, 1].map(side => this.bounded(target.dM + side * separationM))
        .sort((a, b) => Math.abs(a - ego.dM) - Math.abs(b - ego.dM) || a - b);
      if (Math.abs(ego.dM - target.dM) >= width + 0.68) offsets.unshift(this.holdM);
      for (const offsetM of [...new Set(offsets)]) {
        this.counts.proposed++;
        const evaluation = this.opportunity(ego, rivals, paces, target, offsetM);
        proposals.push({ id: `${ego.id}:${tick}:${proposals.length}`, rival: target.id, offsetM, ...evaluation });
        if (evaluation.rejection) {
          this.counts[evaluation.rejection] = (this.counts[evaluation.rejection] ?? 0) + 1;
          continue;
        }
        this.lastEvaluation = evaluation;
        this.commitment = { id: `${ego.id}:${++this.serial}:${target.id}`, rival: target.id, offsetM,
          initialD: ego.dM, started: tick, expires: tick + Math.ceil((evaluation.completionS + 2) * 60),
          clearTick: null, bestGapM: target.gapM };
        this.counts.accepted++;
        return control('prepare', offsetM, Math.min(pace, mergeV2Speed(ego, leader, follow)), 'merge');
      }
    }
    const aborting = tick < this.abortUntil;
    const desiredLane = this.bounded(ego.finished ? -Math.min(3.7, this.route.track.rightM - 1.7) : this.preferredM);
    const beside = rivals.some(row => Math.abs(row.gapM) < length + 3.5);
    const rear = rivals.some(row => row.gapM < -length && row.gapM > -24 && row.alongMps > ego.alongMps + 1.8
      && Math.abs(row.dM - ego.dM) < separationM);
    let rejoin = false;
    if (!aborting && !beside && !rear && Math.abs(this.holdM - desiredLane) > 0.25
      && !this.candidate(ego, rivals, paces, desiredLane, Math.min(pace, follow))) {
      this.holdM = desiredLane;
      rejoin = true;
    }
    const offset = beside && Math.abs(this.holdM - ego.dM) > 0.45 ? this.bounded(ego.dM) : this.holdM;
    return control(ego.finished ? 'cooldown' : aborting ? 'abort' : rejoin || Math.abs(ego.dM - this.holdM) > 0.5 ? 'rejoin' : leader ? 'follow' : rear ? 'defend' : 'cruise',
      offset, Math.min(pace, follow), leader ? 'traffic' : aborting ? `abort-${this.abortReason}` : 'track');
  }
}

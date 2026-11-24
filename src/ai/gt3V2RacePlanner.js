import { BODY_LENGTH_M, BODY_WIDTH_M, barrierCollider, carCollider, contactGap } from '../physics/v2CollisionGeometry.js';
import { clamp } from '../physics/v2Forces.js';
import { angleDelta, progressGap } from './gt3V2Driver.js';

export const V2_PLANNER_VERSION = 'gt3-v2-race-planner-1';
export const V2_PLANNING_TICKS = 6;
const width = BODY_WIDTH_M, length = BODY_LENGTH_M;
const horizonS = 3;
const edgeMarginM = 0.65;
const laneSeparationM = width + 1.05;

export function v2Traffic(ego, field, route) {
  const rivals = [];
  const aheadM = Math.max(105, ego.speedMps * horizonS + 18);
  for (const { id, sM, dM, alongMps, acrossMps, headingErrorRad } of field) {
    if (id === ego.id) continue;
    const gapM = progressGap(route, ego.sM, sM);
    if (gapM <= aheadM && gapM >= -55) rivals.push({ id, dM, alongMps, acrossMps, headingErrorRad, gapM });
  }
  return rivals;
}

function extents(heading) {
  return { along: (length * Math.abs(Math.cos(heading)) + width * Math.abs(Math.sin(heading))) / 2,
    across: (length * Math.abs(Math.sin(heading)) + width * Math.abs(Math.cos(heading))) / 2 };
}

export function followV2Speed(egoMps, leaderMps, bumperGapM, brakingMps2) {
  const marginM = 1.7;
  const timeS = 0.58;
  const paceMps = Math.max(0, leaderMps);
  const headway = marginM + timeS * Math.max(0, egoMps);
  const smooth = paceMps + (bumperGapM - headway) * 0.65;
  const reactionMps = brakingMps2 * timeS;
  const emergency = Math.sqrt(Math.max(0, paceMps ** 2 + 2 * brakingMps2 * (bumperGapM - marginM) + reactionMps ** 2)) - reactionMps;
  return Math.max(0, Math.min(smooth, emergency));
}

export function mergeV2Speed(ego, leader, follow) {
  if (!leader) return Infinity;
  const closing = Math.max(0, ego.alongMps - leader.alongMps);
  // While a checked pass is still moving sideways, retain the independent near-contact guard.
  return leader.bumperGapM > Math.max(6, 2.8 + 0.95 * closing) ? Math.max(follow, ego.alongMps - 0.45) : follow;
}

export function v2Leader(ego, rivals) {
  const own = extents(ego.headingErrorRad);
  return rivals.reduce((nearest, other) => {
    const rival = extents(other.headingErrorRad);
    const gapM = other.gapM - own.along - rival.along;
    const adjacent = Math.abs(other.dM - ego.dM) < own.across + rival.across + 0.43;
    if (other.gapM < -0.05 || !adjacent || (nearest && gapM >= nearest.bumperGapM)) return nearest;
    return { ...other, bumperGapM: gapM };
  }, null);
}

function deltaAtTime(from, to, t, duration) {
  const x = clamp(t / duration, 0, 1);
  return from + (to - from) * x * x * (3 - 2 * x);
}

export class V2RacePlanner {
  constructor(route, preferredM = 0) {
    this.route = route;
    this.preferredM = preferredM;
    this.barriers = route.track.barriers.map(barrierCollider);
    this.commitment = null;
    this.holdM = preferredM;
    this.abortUntil = 0;
    this.lastPass = null;
    this.abortReason = null;
    this.plan = { state: 'cruise', offsetM: preferredM, reason: 'track' };
    this.counts = { proposed: 0, accepted: 0, completed: 0, aborted: 0, geometry: 0, envelope: 0, conflict: 0, barrier: 0 };
  }

  bounded(offset) {
    const track = this.route.track;
    return clamp(offset, -track.rightM + width / 2 + edgeMarginM, track.leftM - width / 2 - edgeMarginM);
  }

  candidate(ego, rivals, paces, offsetM, targetMps, geometricOnly = false) {
    const { route } = this;
    if (this.bounded(offsetM) !== offsetM) return 'geometry';
    const laneDelta = Math.abs(offsetM - ego.dM);
    const duration = clamp(Math.sqrt(6 * laneDelta / Math.max(0.5, paces.lateralMps2 * 0.65)), 1, 2.8);
    const proposedLateral = laneDelta < 0.35 ? 0 : 6 * laneDelta / duration ** 2;
    const forwardSpeed = Math.max(0, ego.alongMps);
    const acceleration = clamp((targetMps - forwardSpeed) / 0.8, -paces.brakeMps2, 3.5);
    const adjustmentS = acceleration === 0 ? 0 : (targetMps - forwardSpeed) / acceleration;
    for (let step = 1; step <= 12; step++) {
      const time = step * horizonS / 12;
      const adjusting = Math.min(time, adjustmentS);
      const laneSpeed = forwardSpeed + acceleration * adjusting;
      const travel = forwardSpeed * adjusting + 0.5 * acceleration * adjusting ** 2 + laneSpeed * (time - adjusting);
      const s = ego.sM + travel;
      const d = deltaAtTime(ego.dM, offsetM, time, duration);
      const curve = route.curvature(s);
      const turn = Math.abs(curve) / Math.max(0.55, 1 - curve * d);
      const changingLane = laneDelta > 0.35 && time < duration;
      if (!geometricOnly && changingLane && laneSpeed ** 2 * turn + proposedLateral > paces.lateralMps2 * 1.55) return 'envelope';
      const future = route.sample(s, d);
      const nextD = deltaAtTime(ego.dM, offsetM, time + 0.10, duration);
      const bodyAngle = Math.atan2((nextD - d) * 10, Math.max(2, laneSpeed));
      const own = extents(bodyAngle);
      if ((!paces.recovery || Math.abs(d) >= Math.abs(ego.dM))
        && (d + own.across > route.track.leftM - 0.35 || -d + own.across > route.track.rightM - 0.35)) return 'geometry';
      for (const rival of rivals) {
        const extra = Math.min(0.52, time * 0.2);
        const rivalD = rival.dM + clamp(rival.acrossMps * time, -0.9, 0.9);
        const rivalS = rival.gapM + Math.max(0, rival.alongMps) * time;
        const dimensions = extents(rival.headingErrorRad);
        if (Math.abs(rivalS - travel) < own.along + dimensions.along + 0.85
          && Math.abs(rivalD - d) < own.across + dimensions.across + 0.35 + extra) return 'conflict';
      }
      if (this.barriers.length) {
        const car = carCollider(ego.id, { ...future, yawRad: future.angle + bodyAngle, vxMps: 0, vyMps: 0, yawRateRadS: 0 });
        if (this.barriers.some(barrier => contactGap(car, barrier) < 0.55)) return 'barrier';
      }
    }
    return null;
  }

  barrierPace(ego, offsetM, brakingMps2) {
    if (!this.barriers.length) return Infinity;
    const horizon = Math.max(24, ego.speedMps ** 2 / (2 * brakingMps2) + ego.speedMps * 0.42 + 9);
    for (let travel = 0; travel <= horizon; travel += 1.5) {
      const future = this.route.sample(ego.sM + travel, offsetM);
      const vehicle = carCollider(ego.id, { ...future, yawRad: future.angle, vxMps: 0, vyMps: 0, yawRateRadS: 0 });
      if (this.barriers.some(barrier => contactGap(vehicle, barrier) < 0.85)) {
        return Math.sqrt(2 * brakingMps2 * Math.max(0, travel - 3 - ego.speedMps * 0.30));
      }
    }
    return Infinity;
  }

  update(ego, rivals, paces, tick, report) {
    const leader = v2Leader(ego, rivals);
    const pace = paces.recoveryMps;
    const crowded = rivals.filter(row => Math.abs(row.gapM) < 46).length >= 3;
    const proposals = report && [];
    let abortReason = null;
    const passLeader = leader ?? rivals.reduce((nearest, row) => row.gapM > length + 3.8
      && Math.abs(ego.dM - row.dM) < 4.1 && (!nearest || row.gapM < nearest.gapM) ? row : nearest, undefined);
    const closingMps = passLeader ? ego.alongMps - passLeader.alongMps : null;
    const gain = passLeader ? pace - passLeader.alongMps : 0;
    const offsets = rival => [-1, 1].map(side => rival.dM + side * laneSeparationM)
      .sort((a, b) => Math.abs(a - ego.dM) - Math.abs(b - ego.dM) || a - b);
    const gate = () => {
      if (ego.finished) return 'finished';
      if (paces.recovery) return 'recovery';
      if (!passLeader || passLeader.gapM <= length + 3.8 || passLeader.gapM >= 48) return 'gap';
      if (gain <= 3 || closingMps <= 1.7 || ego.speedMps <= 5) return 'pace';
      if (crowded) return 'crowded';
      if (tick < this.abortUntil) return 'hysteresis';
      return 'open';
    };
    const control = (state, offsetM, speedMps, reason) => {
      const offset = this.bounded(offsetM);
      const barrierMps = this.barrierPace(ego, offset, paces.brakeMps2);
      this.plan = { state, offsetM: offset, speedMps: Math.min(speedMps, barrierMps),
        reason: barrierMps < speedMps ? 'barrier' : reason, rival: this.commitment?.rival ?? leader?.id ?? null };
      if (report) {
        const passingGate = gate();
        const corridor = (passingGate === 'crowded' || passingGate === 'open') && passLeader
          ? offsets(passLeader).map(target => {
            const speed = Math.min(pace, mergeV2Speed(ego, leader, follow));
            const rejection = this.candidate(ego, rivals, paces, target, speed);
            return { target, rejection, geometricRejection: rejection === 'envelope'
              ? this.candidate(ego, rivals, paces, target, speed, true) : rejection };
          }) : [];
        report({ tick, id: ego.id, state, reason: this.plan.reason, gate: passingGate, crowded, proposals,
          abortReason, commitment: this.commitment && { ...this.commitment }, corridor,
          completed: this.lastPass?.tick === tick,
          relative: passLeader ? { id: passLeader.id, gapM: passLeader.gapM,
            closingMps, gainMps: gain } : null,
          grip: ego.grip, brakeMps2: paces.brakeMps2, lateralMps2: paces.lateralMps2,
          dM: ego.dM, offsetM: offset, targetMps: this.plan.speedMps, betaRad: ego.betaRad });
      }
      return this.plan;
    };
    const follow = leader ? followV2Speed(ego.speedMps, leader.alongMps, leader.bumperGapM, paces.brakeMps2) : pace;
    const evaluate = (offset, speed) => {
      this.counts.proposed++;
      const rejection = this.candidate(ego, rivals, paces, offset, speed);
      if (rejection) this.counts[rejection]++;
      if (report) proposals.push({ offsetM: offset, speedMps: speed, rejection });
      return rejection;
    };
    const abort = reason => {
      this.counts.aborted++;
      abortReason = reason;
      this.abortReason = reason;
      this.commitment = null;
      this.holdM = this.bounded(ego.dM);
      this.abortUntil = tick + 85;
    };
    if (paces.recovery) {
      if (this.commitment) abort('recovery');
      const returnM = this.bounded(this.preferredM);
      const rejoin = this.candidate(ego, rivals, paces, returnM, Math.min(follow, pace));
      return control('recover', rejoin ? ego.dM : returnM, Math.min(follow, rejoin === 'barrier' ? 0 : pace), rejoin ?? 'grip');
    }
    if (ego.finished && this.commitment) abort('finish');
    if (this.commitment) {
      const { rival, offsetM, expires } = this.commitment;
      const opponent = rivals.find(row => row.id === rival);
      if (opponent && opponent.gapM < -length - 2.8) {
        this.counts.completed++;
        this.lastPass = { tick, sM: ego.sM, rival, gapM: opponent.gapM };
        this.commitment = null;
        this.holdM = offsetM;
      } else {
        const alongside = opponent && Math.abs(ego.dM - opponent.dM) >= width + 0.68;
        const target = Math.min(pace, alongside ? pace : mergeV2Speed(ego, leader, follow));
        const rejection = !opponent ? 'out-of-range' : tick >= expires ? 'timeout' : this.candidate(ego, rivals, paces, offsetM, target);
        if (!rejection) {
          return control(alongside ? 'overtake' : 'prepare', offsetM, target, alongside ? 'pass' : 'merge');
        }
        abort(rejection);
      }
    }
    // A stationary traffic queue still permits a pass if a checked moving corridor exists.
    if (gate() === 'open') {
      const candidates = offsets(passLeader);
      const alongside = !leader && Math.abs(ego.dM - passLeader.dM) >= width + 0.68;
      if (alongside) candidates.unshift(this.holdM);
      for (const offsetM of candidates) {
        const preparePace = Math.min(pace, mergeV2Speed(ego, leader, follow));
        if (evaluate(offsetM, preparePace)) continue;
        this.commitment = { offsetM, rival: passLeader.id, expires: tick + 420 };
        this.counts.accepted++;
        return control(alongside ? 'overtake' : 'prepare', offsetM, preparePace, alongside ? 'pass' : 'merge');
      }
    }
    const aborting = tick < this.abortUntil;
    const sideTraffic = rivals.some(row => Math.abs(row.gapM) < length + 3.5);
    const rear = rivals.some(row => row.gapM < -length && row.gapM > -24 && row.alongMps > ego.alongMps + 1.8
      && Math.abs(row.dM - ego.dM) < laneSeparationM);
    const desiredLane = this.bounded(ego.finished ? -Math.min(3.7, this.route.track.rightM - 1.7) : this.preferredM);
    if (!aborting && !sideTraffic && !rear && Math.abs(this.holdM - desiredLane) > 0.25) {
      if (!this.candidate(ego, rivals, paces, desiredLane, Math.min(follow, pace))) this.holdM = desiredLane;
    }
    let offsetM = this.holdM;
    if (sideTraffic && Math.abs(offsetM - ego.dM) > 0.45) offsetM = this.bounded(ego.dM);
    return control(ego.finished ? 'cooldown' : aborting ? 'abort' : leader ? 'follow' : rear ? 'defend' : 'cruise',
      offsetM, Math.min(follow, pace), leader ? 'traffic' : aborting ? `abort-${this.abortReason}` : 'track');
  }
}

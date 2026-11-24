import { BODY_LENGTH_M as length, BODY_WIDTH_M as width, carCollider, contactGap, timeOfImpact } from '../physics/v2CollisionGeometry.js';
import { clamp } from '../physics/v2Forces.js';
import { v2WheelLocations } from '../physics/v2Vehicle.js';
import { V2Racecraft } from './gt3V2Racecraft.js';
import { angleDelta, progressGap } from './gt3V2Driver.js';
import { v2Leader } from './gt3V2RacePlanner.js';
import { V2PredictionFrame, PREDICTION_STEP_S as stepS, PREDICTION_STEPS } from './gt3V2PredictionFrame.js';

export const V2_OPTIMIZED_PLANNER_VERSION = 'gt3-v2-racecraft-3.5.1';
const move = (a, b, t) => a + (b - a) * t ** 3 * (10 - 15 * t + 6 * t ** 2);
const rate = (a, b, t, duration) => (b - a) * 30 * t ** 2 * (1 - t) ** 2 / duration;
const acceleration = (a, b, t, duration) => (b - a) * 60 * t * (1 - t) * (1 - 2 * t) / duration ** 2;

function pose(sample, dM, headingErrorRad = 0) {
  const c = sample.cos ?? Math.cos(sample.center.angle), s = sample.sin ?? Math.sin(sample.center.angle);
  return { xM: sample.center.xM - s * dM, yM: sample.center.yM + c * dM,
    yawRad: sample.center.angle + headingErrorRad };
}

function swept(id, start, end) {
  const box = carCollider(id, { ...start, vxMps: (end.xM - start.xM) / stepS,
    vyMps: (end.yM - start.yM) / stepS, yawRateRadS: angleDelta(end.yawRad, start.yawRad) / stepS });
  box.hx += 0.275;
  box.hy += 0.275;
  box.radius = Math.hypot(box.hx, box.hy);
  return box;
}

function predictionSample(frame, path, index) {
  const cached = path.samples[index];
  if (cached) { frame.hits++; return cached; }
  return frame.sample(path, index);
}

export class V2RacecraftOptimized extends V2Racecraft {
  constructor(...args) {
    super(...args);
    this.wheelReachM = Math.max(Math.hypot(this.parameters.cgToFrontM, this.parameters.frontTrackM / 2),
      Math.hypot(this.parameters.cgToRearM, this.parameters.rearTrackM / 2));
    this.asphaltInteriorM = Math.min(this.route.track.leftM, this.route.track.rightM) - 0.25;
  }

  setFrame(frame) { this.frame = frame; }

  opportunity(ego, rivals, paces, rival, offsetM) {
    if (this.bounded(offsetM) !== offsetM) return { rejection: 'geometry' };
    if (paces.recoveryMps - rival.alongMps < 1.2 && ego.alongMps - rival.alongMps < 1.7) return { rejection: 'pace' };
    const unchanged = this.frame && this.frame.field.get(ego.id) === ego && rivals.every(row => {
      const observed = this.frame.field.get(row.id);
      return observed && ['dM', 'alongMps', 'acrossMps', 'headingErrorRad', 'axMps2', 'paceScale', 'gear', 'intentOffsetM']
        .every(key => observed[key] === row[key])
        && Math.abs(progressGap(this.route, ego.sM, observed.sM) - row.gapM) < 1e-9;
    });
    const frame = unchanged ? this.frame
      : new V2PredictionFrame(this.route, [ego, ...rivals.map(row => ({ ...row, sM: ego.sM + row.gapM }))], this.parameters, -1);
    const durationS = clamp(Math.sqrt(6 * Math.abs(offsetM - ego.dM) / Math.max(0.5, paces.lateralMps2 * 0.45)), 1.3, 4);
    const ownPath = frame.path(ego, paces.brakeMps2, paces.recoveryMps, true);
    const paths = rivals.map(row => ({ row, path: frame.path(frame.field.get(row.id), paces.brakeMps2, Infinity),
      offsetBoundM: row.intentOffsetM === undefined ? Math.abs(row.dM) + Math.min(0.9, Math.abs(row.acrossMps) * 12)
        : Math.max(Math.abs(row.dM), Math.abs(row.intentOffsetM)) }));
    const target = paths.find(row => row.row.id === rival.id);
    let clearS = null, returnS = null, minimumGapM = Infinity, minimumReturnGapM = Infinity, maxDemandMps2 = 0;
    let previousOwn = { xM: ego.xM, yM: ego.yM, yawRad: ego.yawRad };
    const trajectory = [];
    for (let index = 1; index <= PREDICTION_STEPS; index++) {
      const seconds = index * stepS;
      const own = predictionSample(frame, ownPath, index);
      const opponent = predictionSample(frame, target.path, index);
      const gapM = rival.gapM + opponent.sM - target.path.samples[0].sM - (own.sM - ego.sM);
      minimumGapM = Math.min(minimumGapM, gapM);
      if (gapM < -length - 2.8 && seconds >= durationS) clearS ??= seconds;
      const blockedReturn = paths.some(({ row, path }) => {
        if (Math.abs(row.dM - this.preferredM) >= width + 0.87) return false;
        const future = predictionSample(frame, path, index);
        const relative = row.gapM + future.sM - path.samples[0].sM - (own.sM - ego.sM);
        return relative > -length - 2.8 && relative < length + 2.8 + own.speedMps * 0.58
          + Math.max(0, own.speedMps - future.speedMps) * durationS;
      });
      if (clearS !== null && seconds >= clearS + 1 && !blockedReturn) returnS ??= seconds;
      const elapsed = returnS === null ? seconds : seconds - returnS;
      const from = returnS === null ? ego.dM : offsetM;
      const to = returnS === null ? offsetM : this.bounded(this.preferredM);
      const t = clamp(elapsed / durationS, 0, 1);
      const dM = move(from, to, t), dd = rate(from, to, t, durationS);
      const demand = Math.abs(own.speedMps ** 2 * own.curvature / Math.max(0.55, 1 - own.curvature * dM)
        + acceleration(from, to, t, durationS));
      maxDemandMps2 = Math.max(maxDemandMps2, demand);
      const yaw = Math.atan2(dd, Math.max(2, own.speedMps)), ownPose = pose(own, dM, yaw);
      const certifiedAsphalt = this.route.track.descriptor.version === 1 && Math.abs(dM) + this.wheelReachM < this.asphaltInteriorM;
      const grip = certifiedAsphalt && !frame.instrumented ? this.route.roadGrip : frame.measure('physicalFeasibility', () => {
        // In geometry v1 every point closer than min(widths)-0.25 m to any known centreline point is asphalt.
        if (certifiedAsphalt) return this.route.roadGrip;
        return Math.min(...v2WheelLocations(ownPose).map(point => {
          const material = this.route.track.sample(point);
          return material.frictionScale * (this.route.wet ? material.wetScale : 1);
        }));
      });
      const gripRatio = Math.min(1, grip / ego.grip);
      if (Math.hypot(demand / (paces.lateralMps2 * 1.55 * gripRatio),
        own.axMps2 / (paces.brakeMps2 * 1.55 * gripRatio)) > 1) return { rejection: 'envelope', maxDemandMps2 };
      const across = (length * Math.abs(Math.sin(yaw)) + width * Math.abs(Math.cos(yaw))) / 2;
      if (dM + across > this.route.track.leftM - 0.35 || -dM + across > this.route.track.rightM - 0.35) return { rejection: 'geometry' };
      let ownBox, ownSweep;
      const ownTravelM = Math.hypot(ownPose.xM - previousOwn.xM, ownPose.yM - previousOwn.yM);
      const conflict = frame.measure('conflicts', () => {
        for (const { row, path, offsetBoundM } of paths) {
          const future = predictionSample(frame, path, index);
          const previous = path.samples[index - 1];
          // The triangle inequality bounds both endpoint offsets and the rival's motion.
          // Only pairs outside this superset can skip the original exact broad phase.
          const conservativeReachM = length + width + 2 + ownTravelM + future.centerTravelM + 3 * offsetBoundM + 1e-8;
          const centerDx = ownPose.xM - future.center.xM, centerDy = ownPose.yM - future.center.yM;
          if (centerDx ** 2 + centerDy ** 2 > conservativeReachM ** 2) continue;
          const rivalD = row.intentOffsetM === undefined ? row.dM + clamp(row.acrossMps * seconds, -0.9, 0.9)
            : move(row.dM, row.intentOffsetM, clamp(seconds / durationS, 0, 1));
          const otherPose = pose(future, rivalD, row.headingErrorRad);
          const previousD = row.intentOffsetM === undefined ? row.dM + clamp(row.acrossMps * (seconds - stepS), -0.9, 0.9)
            : move(row.dM, row.intentOffsetM, clamp((seconds - stepS) / durationS, 0, 1));
          const previousPose = pose(previous, previousD, row.headingErrorRad);
          const relativeTravelM = Math.hypot(ownPose.xM - previousOwn.xM - otherPose.xM + previousPose.xM,
            ownPose.yM - previousOwn.yM - otherPose.yM + previousPose.yM);
          const reachM = length + width + 2 + relativeTravelM;
          if (Math.hypot(ownPose.xM - otherPose.xM, ownPose.yM - otherPose.yM) > reachM) continue;
          ownBox ??= carCollider(ego.id, ownPose);
          ownSweep ??= swept(ego.id, previousOwn, ownPose);
          const otherSweep = swept(row.id, previousPose, otherPose);
          const otherBox = carCollider(row.id, otherPose);
          if (contactGap(ownBox, otherBox) < 0.55 || contactGap(ownSweep, otherSweep) < 0
            || timeOfImpact(ownSweep, otherSweep, stepS) !== null) return { rejection: 'conflict', conflict: row.id, atS: seconds };
          const relative = row.gapM + future.sM - path.samples[0].sM - (own.sM - ego.sM);
          if (Math.abs(relative) < length + 0.85 && Math.abs(rivalD - dM) < width + 0.35 + Math.min(0.52, seconds * 0.2)) {
            return { rejection: 'conflict', conflict: row.id, atS: seconds };
          }
          if (returnS !== null) minimumReturnGapM = Math.min(minimumReturnGapM, contactGap(ownBox, otherBox));
        }
        return null;
      });
      if (conflict) return conflict;
      if (this.barriers.length) {
        ownBox ??= carCollider(ego.id, ownPose);
        ownSweep ??= swept(ego.id, previousOwn, ownPose);
      }
      if (this.barriers.some(barrier => contactGap(ownBox, barrier) < 0.55
        || timeOfImpact(ownSweep, barrier, stepS) !== null)) return { rejection: 'barrier' };
      previousOwn = ownPose;
      if (index % 3 === 0) trajectory.push({ timeS: seconds, sM: own.sM, dM, speedMps: own.speedMps });
      if (returnS !== null && seconds >= returnS + durationS) return { rejection: null, clearS, durationS,
        completionS: seconds, minGapM: minimumGapM, minimumReturnGapM, maxDemandMps2, trajectory };
    }
    return { rejection: 'no-longitudinal-clearance', minGapM: minimumGapM, durationS };
  }

  update(ego, rivals, paces, tick, report) {
    let observation;
    const plan = super.update(ego, rivals, paces, tick, report ? row => { observation = row; } : undefined);
    const leader = v2Leader(ego, rivals);
    const side = Math.sign(this.preferredM);
    const target = this.bounded(side * Math.max(Math.abs(this.preferredM), 1.7));
    const observedField = this.frame?.field.values() ?? rivals;
    const uniformPace = [...observedField].every(row => Math.abs((row.paceScale ?? 1) - (ego.paceScale ?? 1)) < 1e-9);
    if (!this.commitment && !ego.finished && !paces.recovery && tick >= this.abortUntil && leader && side
      && uniformPace
      && ego.speedMps > 5 && paces.trackMps > leader.alongMps + 1.2 && Math.abs(target - this.holdM) > 0.25
      && !this.candidate(ego, rivals, paces, target, plan.speedMps)) {
      this.holdM = target;
      this.preferredM = target;
      plan.offsetM = target;
      plan.state = 'position';
    }
    if (report) report({ ...observation, state: plan.state, offsetM: plan.offsetM });
    return plan;
  }
}

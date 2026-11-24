import { observeV2Pilot, progressGap } from '../src/ai/gt3V2Driver.js';

export function createRacecraftAudit(fixture) {
  const active = new Map(), attempts = [], opportunities = [], decisions = [], risks = [];
  let race;
  const bind = instance => { race = instance; };
  const onDecision = row => {
    const current = active.get(row.id);
    const rival = row.commitment?.rival;
    const key = rival && (row.commitment.id ?? `${row.id}:${row.tick}:${rival}`);
    if (current && (row.abortReason || row.completed || !rival || rival !== current.rival)) {
      current.endTick = row.tick;
      current.result = row.completed ? 'clear' : row.abortReason ?? 'ended';
      if (row.completed && current.clearTick !== null && row.tick - current.clearTick >= 60) current.maintainedTick = row.tick;
      active.delete(row.id);
    }
    if (rival && !active.has(row.id)) {
      const attempt = { id: key, pilot: row.id, rival, startTick: row.tick, endTick: null,
        result: 'active', laneTick: null, alongsideTick: null, clearTick: null, maintainedTick: null,
        minimumGapM: Infinity, maximumAdvanceM: 0, nearContactBrakeTicks: 0,
        maxLateralErrorM: 0, maxHeadingErrorRad: 0, maxSteer: 0, absTicks: 0, tcTicks: 0,
        saturatedTicks: 0, sumSpeedErrorMps: 0, controlTicks: 0, trace: [] };
      active.set(row.id, attempt);
      attempts.push(attempt);
    }
    if (row.proposals?.length || row.abortReason || row.completed) decisions.push(row);
    for (const proposal of row.proposals ?? []) opportunities.push({ tick: row.tick, pilot: row.id, ...proposal });
  };
  const onControl = ({ tick, ego, plan, leader, paces, action, progressM }) => {
    const current = active.get(ego.id);
    if (current) {
      const other = observeV2Pilot(current.rival, race.world.pose(current.rival), race.route);
      const gapM = progressGap(race.route, ego.sM, other.sM);
      current.minimumGapM = Math.min(current.minimumGapM, gapM);
      current.maximumAdvanceM = Math.max(current.maximumAdvanceM, -gapM);
      if (Math.abs(ego.dM - plan.offsetM) < 0.5) current.laneTick ??= tick;
      if (Math.abs(gapM) < 4.8) current.alongsideTick ??= tick;
      if (gapM < -7.6) current.clearTick ??= tick;
      if (current.clearTick !== null && gapM < -7.6 && tick >= current.clearTick + 60) current.maintainedTick ??= tick;
      current.nearContactBrakeTicks += Number(action.brake > 0 && leader?.id === current.rival);
      current.maxLateralErrorM = Math.max(current.maxLateralErrorM, Math.abs(ego.dM - plan.offsetM));
      current.maxHeadingErrorRad = Math.max(current.maxHeadingErrorRad, Math.abs(ego.headingErrorRad));
      current.maxSteer = Math.max(current.maxSteer, Math.abs(action.steer));
      current.absTicks += Number(ego.abs);
      current.tcTicks += Number(ego.tc);
      current.saturatedTicks += Number(Math.max(...ego.utilization) > 0.97);
      current.sumSpeedErrorMps += Math.min(paces.recoveryMps, plan.speedMps) - ego.speedMps;
      current.controlTicks++;
      if (tick % 12 === 0) current.trace.push({ tick, gapM, dM: ego.dM, laneM: plan.offsetM,
        headingErrorRad: ego.headingErrorRad, actualMps: ego.speedMps, targetMps: plan.speedMps,
        rivalMps: other.alongMps, axMps2: ego.axMps2, state: plan.state, reason: plan.reason,
        steer: action.steer, brake: action.brake, throttle: action.throttle });
    }
    if (fixture.recordRisk && tick % 6 === 0) risks.push({ tick, id: ego.id, progressM,
      speedMps: ego.speedMps, gapM: leader?.bumperGapM, closingMps: leader && ego.alongMps - leader.alongMps,
      stopM: ego.speedMps ** 2 / (2 * paces.brakeMps2) + ego.speedMps * 0.58 + 1.7,
      risk: plan.risk, reason: plan.reason, brake: action.brake, abs: ego.abs });
  };
  const result = () => ({ schema: 'gt3-v2-racecraft-audit-1', attempts, opportunities, decisions, risks,
    funnel: { proposed: opportunities.length, accepted: attempts.length,
      reachedLane: attempts.filter(row => row.laneTick !== null).length,
      alongside: attempts.filter(row => row.alongsideTick !== null).length,
      cleared: attempts.filter(row => row.clearTick !== null).length,
      maintained: attempts.filter(row => row.maintainedTick !== null).length } });
  return { bind, onDecision, onControl, result };
}

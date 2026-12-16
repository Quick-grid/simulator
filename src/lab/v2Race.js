import { fixedStepRunner } from '../physics/fixedStep.js';
import { handlingReadout } from './handlingReadout.js';
import { planarRenderState } from './renderState.js';
import { GT3_V2, PHYSICS_TICK_HZ as HZ } from '../physics/v2Parameters.js';
import { TRACK_MATERIALS } from '../physics/v2TrackGeometry.js';
import { createV2World } from '../physics/v2World.js';
import { barrierCollider, carCollider, contactGap, CONTACT_SKIN_M } from '../physics/v2CollisionGeometry.js';
import { V2_DRIVER_VERSION, V2_PILOT_DIMENSIONS, controlV2Pilot, observeV2Pilot, prepareV2Route, progressGap, v2Paces } from '../ai/gt3V2Driver.js';
import { V2_PLANNER_VERSION, V2_PLANNING_TICKS, V2RacePlanner, v2Leader, v2Traffic, followV2Speed, mergeV2Speed } from '../ai/gt3V2RacePlanner.js';
import { V2Racecraft, V2_RACECRAFT_VERSION, v2Risk } from '../ai/gt3V2Racecraft.js';
import { V2RacecraftOptimized, V2_OPTIMIZED_PLANNER_VERSION } from '../ai/gt3V2RacecraftOptimized.js';
import { V2PredictionFrame } from '../ai/gt3V2PredictionFrame.js';
import { selectV2Rivals } from '../ai/gt3V2Relevance.js';
import { COMPETITIVE_VERSION, STABILIZED_COMPETITIVE_VERSION, accelerateTacticalPilot, competitivePilotStyle, controlCompetitivePilot, createCompetitiveStrategy, needsTacticalControl } from '../ai/gt3V2Competitive.js';
import { ELITE_QUALIFICATION_VERSION, eliteQualificationFor } from '../ai/gt3V2EliteQualification.js';
import { preparePackQualification } from '../ai/gt3V2PackQualification.js';
import { V2_CALIBRATED } from '../physics/v2Calibration.js';
import { createTimingGate, FINITE_TIMING_GATES, forwardTimingPassage } from './timingGates.js';

export const V2_RACE_BENCHMARK_VERSION = 1;
export const BLOCKED_WINDOW_TICKS = 3 * HZ;
const initialMetrics = () => ({
  distanceM: 0, maxLateralM: 0, maxHeadingErrorRad: 0, peakMps: 0, maxYawRadS: 0, maxBetaRad: 0,
  speedSumMps: 0, targetSpeedSumMps: 0, sampleTicks: 0,
  saturatedTicks: 0, absTicks: 0, tcTicks: 0, offTicks: 0, boundaryTicks: 0, projectionJumps: 0,
  contacts: 0, barrierContacts: 0, overlaps: 0, appliedImpulses: 0, relevant: 0,
  maxImpactMps: 0, maxImpulseNs: 0, maxPenetrationM: 0, maxResidualM: 0,
  blockedTicks: 0, maxBlockedTicks: 0, blockedRival: null, limitationTicks: {}, states: {}
});
const addCount = (object, key) => { object[key] = (object[key] ?? 0) + 1; };

export function createV2RaceRuntime({ track, wet = false, entrants, laps = 1, diagnostics = false, lateralMethod = 'pursuit',
  profileClock, collectContacts = true, route = prepareV2Route(track, wet), calibration, onDecision, onControl, onCommand,
  observeLapId, onLap, racecraft = true, externalControls, externalControlKind='human', competitive, hashState = () => null, timingRevision }) {
  if(!['human','diagnostic'].includes(externalControlKind))throw Error('Unknown external control origin');
  if (!['pursuit', 'stanley'].includes(lateralMethod)) throw new Error('Unknown V2 lateral controller');
  if (timingRevision !== undefined && timingRevision !== FINITE_TIMING_GATES) throw Error('Unknown V2 timing revision');
  const timingGates = timingRevision && [0, route.lengthM / 3, 2 * route.lengthM / 3].map(sM => createTimingGate(route, sM));
  const { qualification, packQualification, ...settings } = competitive ?? {};
  const soloElite = qualification && settings.stabilized && (settings.level ?? 'elite') === 'elite'
    && entrants.length === 1 && !externalControls && calibration === V2_CALIBRATED;
  const qualified = soloElite ? eliteQualificationFor(track, wet) : null;
  const qualificationStrategy = qualified
    ? createCompetitiveStrategy(route, calibration, { level: 'elite', stabilized: true, ...qualified }) : null;
  const strategy = qualificationStrategy ?? (competitive ? createCompetitiveStrategy(route, calibration ?? GT3_V2, settings) : null);
  const pack = (packQualification === 'free' || packQualification === 'buffered') && strategy
    && settings.stabilized && (settings.level ?? 'elite') === 'elite'
    && entrants.length > 1 && !externalControls && calibration === V2_CALIBRATED
    ? preparePackQualification(route, calibration, packQualification) : null;
  const competitiveVersion = qualificationStrategy ? ELITE_QUALIFICATION_VERSION
    : settings.stabilized ? STABILIZED_COMPETITIVE_VERSION : COMPETITIVE_VERSION;
  const usePedalReserve = strategy?.settings.stabilized && route.closed;
  const pilots = entrants.map(entrant => {
    if (entrant.paceScale !== undefined && (!Number.isFinite(entrant.paceScale) || entrant.paceScale < 0.5 || entrant.paceScale > 1)) {
      throw new Error('Invalid fixed V2 pilot pace scale');
    }
    if (entrant.hardBrakeTick !== undefined && (!Number.isInteger(entrant.hardBrakeTick) || entrant.hardBrakeTick < 0)) {
      throw new Error('Invalid scripted V2 braking tick');
    }
    const point = route.sample(entrant.sM, entrant.offsetM ?? 0);
    const initial = { xM: point.xM, yM: point.yM, yawRad: point.angle + (entrant.headingErrorRad ?? 0),
      speedMps: entrant.speedMps ?? 0, lateralMps: entrant.lateralMps ?? 0, yawRateRadS: entrant.yawRateRadS ?? 0 };
    const Planner = !racecraft ? V2RacePlanner : racecraft === 'B' ? V2Racecraft : V2RacecraftOptimized;
    return { ...entrant, initial, planner: new Planner(route, entrant.offsetM ?? 0, calibration), progressM: entrant.sM,
      lastS: entrant.sM, metrics: initialMetrics(), sectors: [], laps: [], gate: 1,
      lapStartedTick: entrant.sM < 0 ? null : 0, sectorStartedTick: entrant.sM < 0 ? null : 0,
      blocked: 0, log: [], plan: null, odometerM: 0,
      ...(strategy && { style: competitivePilotStyle(entrant.pilotId), tacticalUntil: 0 }) };
  }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const byId = new Map(pilots.map(pilot => [pilot.id, pilot]));
  const contacts = [], finish = [], touched = new Map();
  const profile = { observation: 0, preparation: 0, traffic: 0, planner: 0, control: 0, instrumentation: 0,
    ownTrajectory: 0, opponentPrediction: 0, conflicts: 0, physicalFeasibility: 0,
    longitudinalControl: 0, lateralControl: 0, safety: 0 };
  const profileCounts = Object.fromEntries(Object.keys(profile).map(key => [key, 0]));
  const timed = profileClock ? (key, run) => {
    const begun = profileClock();
    const value = run();
    profile[key] += profileClock() - begun;
    profileCounts[key]++;
    return value;
  } : (_key, run) => run();
  const controlTiming = profileClock ? { clock: profileClock, record(key, milliseconds) {
    profile[key] += milliseconds;
    profileCounts[key]++;
  } } : undefined;
  const cacheMetrics = { hits: 0, misses: 0, frames: 0 };
  const onContact = event => timed('instrumentation', () => {
    for (const id of event.participants) {
      const pilot = byId.get(id);
      if (!pilot) continue;
      const m = pilot.metrics;
      m.contacts++;
      m.barrierContacts += Number(event.type === 'barrier');
      m.overlaps += Number(event.penetrationM > CONTACT_SKIN_M);
      m.appliedImpulses += Number(event.applied);
      m.relevant += Number(event.relevant);
      m.maxImpactMps = Math.max(m.maxImpactMps, event.approachMps);
      m.maxImpulseNs = Math.max(m.maxImpulseNs, event.normalNs);
      m.maxPenetrationM = Math.max(m.maxPenetrationM, event.penetrationM);
    }
    touched.set(JSON.stringify(event.participants), event.participants);
    if (diagnostics) contacts.push(event);
  });
  const world = createV2World({ track, wet, vehicles: pilots.map(({ id, initial }) => ({ id, initial })),
    profileClock, calibration, onContact: collectContacts ? onContact : undefined });
  let previous = {};
  const poses = pilots.map(pilot => world.pose(pilot.id));
  const bodies = new Map(pilots.map((pilot, i) => [pilot.id, carCollider(pilot.id, poses[i])]));
  for (const barrier of track.barriers) bodies.set(barrier.id, barrierCollider(barrier));
  const actions = new Map();
  const rivalCounts = new Map();
  const controlsFor = onCommand ? id => {
    const action = actions.get(id);
    onCommand(id, action.steer, action.throttle, action.brake);
    return action;
  } : id => actions.get(id);
  let lapValid = true, lapIncidents = 0;
  let recent = [];

  function observeLap(pilot, previousLapStart, tick) {
    const { offTicks, boundaryTicks, projectionJumps, contacts } = pilot.metrics;
    const incidents = offTicks + boundaryTicks + projectionJumps + contacts;
    const { lateralM } = pilot.projection;
    const cleanTick = incidents === lapIncidents && lateralM >= -track.rightM && lateralM <= track.leftM
      && previous[pilot.id].surfaces.every(surface => surface === 'TARMAC' || surface === 'KERB');
    lapIncidents = incidents;
    lapValid &&= cleanTick;
    // A crossing within a tick conservatively attributes an incident to both laps.
    if (pilot.lapStartedTick !== previousLapStart) {
      if (previousLapStart !== null) {
        onLap(pilot.laps.at(-1), lapValid, tick);
      }
      lapValid = cleanTick;
    }
  }

  function updateTrack(pilot, sM, speedMps, tick, before, after) {
    const travel = progressGap(route, pilot.lastS, sM);
    const earlier = pilot.progressM;
    if (Math.abs(travel) <= Math.max(3, speedMps / HZ * 2.6)) pilot.progressM += travel;
    else pilot.metrics.projectionJumps++;
    pilot.lastS = sM;
    const sector = route.lengthM / 3;
    if (timingGates && pilot.lapStartedTick === null) {
      const start = forwardTimingPassage(timingGates[0], before, after, sM);
      if (start === null) return;
      pilot.lapStartedTick = tick - 1 + start;
      pilot.sectorStartedTick = pilot.lapStartedTick;
    }
    while (pilot.gate <= laps * 3 && (timingGates || pilot.progressM >= pilot.gate * sector)) {
      const fraction = timingGates
        ? forwardTimingPassage(timingGates[pilot.gate % 3], before, after, sM)
        : (pilot.gate * sector - earlier) / (pilot.progressM - earlier);
      if (fraction === null) break;
      const crossing = tick - 1 + fraction;
      if (pilot.sectorStartedTick !== null) pilot.sectors.push((crossing - pilot.sectorStartedTick) / HZ);
      pilot.sectorStartedTick = crossing;
      if (pilot.gate % 3 === 0 && pilot.lapStartedTick !== null) {
        pilot.laps.push((crossing - pilot.lapStartedTick) / HZ);
        pilot.lapStartedTick = crossing;
      }
      pilot.gate++;
      if (pilot.gate > laps * 3) finish.push({ id: pilot.id, crossing, distanceM: laps * route.lengthM });
      if (timingGates) break;
    }
    if (pilot.lapStartedTick === null && earlier < 0 && pilot.progressM >= 0) {
      pilot.lapStartedTick = tick - 1 - earlier / (pilot.progressM - earlier);
      pilot.sectorStartedTick = pilot.lapStartedTick;
    }
  }

  function writeMetrics(pilot, ego, paces, plan, tick) {
    const m = pilot.metrics;
    m.distanceM = pilot.progressM - pilot.sM;
    m.maxLateralM = Math.max(m.maxLateralM, Math.abs(ego.dM));
    m.maxHeadingErrorRad = Math.max(m.maxHeadingErrorRad, Math.abs(ego.headingErrorRad));
    m.peakMps = Math.max(m.peakMps, ego.speedMps);
    m.speedSumMps += ego.speedMps;
    m.targetSpeedSumMps += Math.min(paces.recoveryMps, plan.speedMps);
    m.sampleTicks++;
    m.maxYawRadS = Math.max(m.maxYawRadS, Math.abs(ego.yawRateRadS));
    m.maxBetaRad = Math.max(m.maxBetaRad, Math.abs(ego.betaRad));
    m.saturatedTicks += Number(Math.max(...ego.utilization) > 0.97);
    m.absTicks += Number(ego.abs);
    m.tcTicks += Number(ego.tc);
    m.offTicks += Number(ego.surfaces.some(id => id !== 'TARMAC' && id !== 'KERB'));
    if (Math.abs(ego.dM) > (ego.dM < 0 ? track.rightM : track.leftM)) m.boundaryTicks++;
    const blocked = ego.speedMps < 1.5 && paces.trackMps > 8 && ['traffic', 'merge', 'barrier'].includes(plan.reason);
    pilot.blocked = blocked ? pilot.blocked + 1 : 0;
    m.blockedTicks += Number(blocked);
    if (pilot.blocked > m.maxBlockedTicks) {
      m.maxBlockedTicks = pilot.blocked;
      m.blockedRival = plan.rival;
    }
    addCount(m.limitationTicks, plan.reason);
    addCount(m.states, plan.state);
    if (diagnostics && (tick % 12 === 0 || pilot.log.length === 0)) {
      pilot.log.push({ tick, progressM: pilot.progressM, dM: ego.dM, headingErrorRad: ego.headingErrorRad,
        actualMps: ego.speedMps, trackMps: paces.trackMps, recoveryMps: paces.recoveryMps, trafficMps: plan.speedMps,
        state: plan.state, reason: plan.reason, rival: plan.rival, gapM: plan.gapM, relativeMps: plan.relativeMps,
        blockedTicks: pilot.blocked, laneM: plan.offsetM, surfaces: ego.surfaces, abs: ego.abs, tc: ego.tc,
        utilization: ego.utilization });
    }
  }

  function step() {
    const tick = world.tick;
    // Read all participants before producing commands, in stable order.
    const field = timed('observation', () => pilots.map((pilot, i) => ({
      ...observeV2Pilot(pilot.id, poses[i], route, previous[pilot.id], pilot.gate > laps * 3, pilot.projection),
      paceScale: pilot.paceScale ?? 1,
      intentOffsetM: pilot.planner.commitment?.offsetM })));
    const fieldById = timed('preparation', () => new Map(field.map(row => [row.id, row])));
    const prediction = racecraft && racecraft !== 'B' && tick % V2_PLANNING_TICKS === 0
      ? new V2PredictionFrame(route, field, calibration ?? GT3_V2, tick, profileClock ? timed : undefined) : null;
    for (const [i, pilot] of pilots.entries()) {
      const ego = field[i];
      const manual = !ego.finished && externalControls?.(pilot.id, tick);
      if (manual) {
        const unit = (value, min, max) => Math.max(min, Math.min(max, Number.isFinite(value) ? value : 0));
        const action = { steer: unit(manual.steer, -1, 1), throttle: unit(manual.throttle, 0, 1), brake: unit(manual.brake, 0, 1) };
        pilot.plan = { state: externalControlKind, reason: externalControlKind, offsetM: ego.dM, speedMps: ego.speedMps, rival: null };
        actions.set(pilot.id, action);
        timed("instrumentation", () => writeMetrics(pilot, ego, v2Paces(ego, route), pilot.plan, tick));
        continue;
      }
      const paces = v2Paces(ego, route);
      paces.trackMps *= ego.paceScale;
      paces.recoveryMps *= ego.paceScale;
      const canRaceLine = strategy && !needsTacticalControl(ego, field, route, tick, pilot);
      if (canRaceLine) {
        const qualifiedLine = pack?.canUse(ego, field, paces.recovery);
        const freeStrategy = qualifiedLine ? pack.strategy : strategy;
        const command = timed('control', () => controlCompetitivePilot(ego, route, freeStrategy, pilot.style, paces, ego.paceScale));
        const plan = { state: 'racing-line', reason: command.reason, offsetM: command.targetOffsetM,
          speedMps: command.targetSpeed, rival: null };
        const linePaces = { ...paces, trackMps: command.targetSpeed, recoveryMps: command.targetSpeed };
        pilot.plan = plan;
        pilot.displayTargetMps = command.targetSpeed;
        rivalCounts.set(pilot.id, 0);
        actions.set(pilot.id, command.action);
        if (onControl) onControl(structuredClone({ tick, ego, paces: linePaces, plan,
          action: command.action, rivalCount: 0, progressM: pilot.progressM, lineError: command.lineError,
          ...(pack && { qualifiedLine }) }));
        timed('instrumentation', () => writeMetrics(pilot, ego, linePaces, plan, tick));
        continue;
      }
      if (ego.finished && (racecraft && racecraft !== 'B'
        || Math.abs(ego.dM - pilot.planner.plan.offsetM) < 0.5 && pilot.planner.plan.state === 'cooldown')) {
        paces.recoveryMps *= 0.84;
      }
      const rivals = timed('traffic', () => pilots.length > 1 ? racecraft && racecraft !== 'B'
        ? selectV2Rivals(ego, field, route) : v2Traffic(ego, field, route).map(row => {
        const observation = fieldById.get(row.id);
        return { ...row, axMps2: observation.axMps2, paceScale: observation.paceScale,
          gear: observation.gear, intentOffsetM: observation.intentOffsetM };
      }) : []);
      rivalCounts.set(pilot.id, rivals.length);
      let plan = pilot.plan;
      if (tick % V2_PLANNING_TICKS === 0 || !plan || plan.state === externalControlKind || plan.state === 'racing-line' || (paces.recovery && plan.state !== 'recover')) {
        if (prediction) pilot.planner.setFrame(prediction);
        plan = pilot.plan = timed('planner', () => pilot.planner.update(ego, rivals, paces, tick, onDecision));
      }
      const leader = timed('traffic', () => v2Leader(ego, rivals));
      const following = leader ? followV2Speed(ego.speedMps, leader.alongMps, leader.bumperGapM, paces.brakeMps2) : Infinity;
      const trafficMps = ['prepare', 'commit'].includes(plan.state) && leader?.id === plan.rival ? mergeV2Speed(ego, leader, following) : following;
      const risk = timed('safety', () => racecraft ? v2Risk(ego, rivals, paces) : null);
      const anticipatoryMps = risk && risk.rival !== leader?.id && risk.marginM < 0 ? risk.safeMps : Infinity;
      const mergeRisk = racecraft && racecraft !== 'B' && ego.finished && Math.abs(plan.offsetM - ego.dM) > 0.4
        ? timed('safety', () => v2Risk({ ...ego, dM: plan.offsetM }, rivals, paces)) : null;
      const mergeMps = mergeRisk ? mergeRisk.safeMps : Infinity;
      const adjusted = { ...plan, speedMps: Math.min(plan.speedMps, trafficMps, anticipatoryMps, mergeMps),
        ...(mergeRisk && { mergeRisk }),
        gapM: leader?.bumperGapM ?? null, relativeMps: leader ? leader.alongMps - ego.alongMps : null };
      if (anticipatoryMps < Math.min(plan.speedMps, trafficMps)) adjusted.reason = 'anticipated-compression';
      if (mergeMps < Math.min(plan.speedMps, trafficMps, anticipatoryMps)) adjusted.reason = 'merge-braking';
      if (trafficMps < plan.speedMps && plan.reason === 'track') adjusted.reason = 'traffic';
      const action = timed('control', () => controlV2Pilot(ego, route, paces, adjusted, lateralMethod, controlTiming));
      if (strategy) pilot.displayTargetMps = usePedalReserve
        ? timed('control', () => accelerateTacticalPilot(action, ego, route, strategy, paces, adjusted, rivals))
        : Math.min(paces.recoveryMps, adjusted.speedMps);
      if (pilot.hardBrakeTick !== undefined && tick >= pilot.hardBrakeTick) {
        action.throttle = 0;
        action.brake = 1;
      }
      actions.set(pilot.id, action);
      if (onControl) onControl(structuredClone({ tick, ego, leader, paces, plan: adjusted, action,
        rivalCount: rivals.length, plannedMps: plan.speedMps, followingMps: trafficMps,
        anticipatoryMps, progressM: pilot.progressM,
        ...(usePedalReserve && { effectiveTargetMps: pilot.displayTargetMps }) }));
      timed('instrumentation', () => writeMetrics(pilot, ego, paces, adjusted, tick));
    }
    if (prediction) {
      cacheMetrics.hits += prediction.hits;
      cacheMetrics.misses += prediction.misses;
      cacheMetrics.frames++;
    }
    const xys = poses.map(({ xM, yM }) => ({ xM, yM }));
    previous = world.step(controlsFor);
    if (touched.size) timed('instrumentation', () => {
      for (const [a, b] of touched.values()) {
        const residual = Math.max(0, -contactGap(bodies.get(a), bodies.get(b)));
        for (const id of [a, b]) {
          const stats = byId.get(id)?.metrics;
          if (stats) stats.maxResidualM = Math.max(stats.maxResidualM, residual);
        }
      }
      touched.clear();
    });
    for (const [i, pilot] of pilots.entries()) {
      const car = poses[i];
      pilot.odometerM += Math.hypot(car.xM - xys[i].xM, car.yM - xys[i].yM);
      pilot.projection = track.project(car);
      const gate = pilot.gate, lapStart = pilot.lapStartedTick;
      updateTrack(pilot, pilot.projection.sM, Math.hypot(car.vxMps, car.vyMps), tick + 1, xys[i], car);
      if (onLap && pilot.id === observeLapId && gate <= laps * 3) observeLap(pilot, lapStart, tick + 1);
    }
    recent = field;
  }

  function snapshot() {
    const finished = finish.slice().sort((a, b) => a.crossing - b.crossing || a.id.localeCompare(b.id, 'en'));
    const order = [...finished.map(row => row.id), ...pilots.filter(pilot => pilot.gate <= laps * 3)
      .sort((a, b) => b.progressM - a.progressM).map(pilot => pilot.id)];
    const drivers = order.map((id, i) => {
      const pilot = byId.get(id), record = finished.find(row => row.id === id);
      const { speedSumMps, targetSpeedSumMps, sampleTicks, ...statistics } = pilot.metrics;
      return { id, position: i + 1, finished: Boolean(record), finishSeconds: record ? record.crossing / HZ : null,
        raceDistanceM: record?.distanceM ?? pilot.progressM, distanceM: pilot.odometerM, lastProgressM: pilot.progressM,
        statistics: { ...statistics, meanActualMps: speedSumMps / Math.max(1, sampleTicks), meanTargetMps: targetSpeedSumMps / Math.max(1, sampleTicks) },
        laps: pilot.laps, sectors: pilot.sectors, maneuvers: pilot.planner.counts, lastPass: pilot.planner.lastPass,
        ...(strategy && { style: pilot.style.name }),
        ...(diagnostics && { samples: pilot.log }) };
    });
    const state = pilots.map((pilot, i) => ({ id: pilot.id, physical: poses[i], progressM: pilot.progressM, gate: pilot.gate,
      plan: pilot.plan, commitment: pilot.planner.commitment, holdM: pilot.planner.holdM,
      ...(racecraft && racecraft !== 'B' && { preferredM: pilot.planner.preferredM }),
      abortUntil: pilot.planner.abortUntil, blocked: pilot.blocked }));
    return structuredClone({ ticks: world.tick, drivers, metrics: world.metrics, hash: hashState({ state, finished }),
      ...(competitive && { competitive: { version: competitiveVersion, level: competitive.level ?? 'elite',
        line: strategy ? { kind: strategy.line.kind, estimateS: strategy.line.estimateS, amplitude: strategy.line.amplitude } : null } }),
      ...(diagnostics && { contacts, tacticalEvents: pilots.flatMap(pilot => pilot.planner.events ?? []) }) });
  }
  const clock = fixedStepRunner(step);
  return { step, snapshot, advanceTo: seconds => clock.advanceTo(seconds, () => undefined), world, profile, profileCounts, cacheMetrics, route,
    racingLine: strategy?.line,
    lapSeconds(id){const start=byId.get(id)?.lapStartedTick;return start==null?0:(world.tick-start)/HZ;},
    telemetry(id){const index=pilots.findIndex(p=>p.id===id);if(index<0)throw Error('Unknown handling pilot');
      return handlingReadout({id,physical:poses[index],forces:previous[id],command:actions.get(id),tick:world.tick,route,parameters:calibration??GT3_V2});},
    renderableState(){return pilots.map((pilot,i)=>planarRenderState(pilot.id,poses[i]));},
    get observation() { return recent; }, get finished() { return finish.length; },
    hashState() { return structuredClone({ state: pilots.map((pilot, i) => ({ id: pilot.id, physical: poses[i], progressM: pilot.progressM, gate: pilot.gate,
      plan: pilot.plan, commitment: pilot.planner.commitment, holdM: pilot.planner.holdM,
      ...(racecraft && racecraft !== 'B' && { preferredM: pilot.planner.preferredM }),
      ...(strategy && { tacticalUntil: pilot.tacticalUntil, style: pilot.style.name }),
      abortUntil: pilot.planner.abortUntil, blocked: pilot.blocked })),
      ...(strategy && { competitive: { version: competitiveVersion, line: strategy.line.version, settings: strategy.settings,
        ...(pack && { pack: { variant: pack.variant, line: pack.strategy.line.version, settings: pack.strategy.settings } }) } }),
      finished: finish.slice().sort((a,b) => a.crossing-b.crossing || a.id.localeCompare(b.id, 'en')) }); },
    readout() { return pilots.map((pilot,i) => { const p=poses[i], t=previous[pilot.id], a=actions.get(pilot.id);
      return { id:pilot.id, x:p.xM, y:p.yM, angle:p.yawRad, vx:p.vxMps/60, vy:p.vyMps/60,
        kmh:Math.hypot(p.vxMps,p.vyMps)*3.6, yawRate:p.yawRateRadS, gear:p.gear, rpm:t?.rpm ?? 1000,
        abs:t?.absActive ?? false, tc:t?.tcActive ?? false, surfaces:t?.surfaces ?? [],
        beta:Math.atan2(-p.vxMps*Math.sin(p.yawRad)+p.vyMps*Math.cos(p.yawRad), p.vxMps*Math.cos(p.yawRad)+p.vyMps*Math.sin(p.yawRad)),
        steer:a?.steer ?? 0, brake:a?.brake ?? 0, state:pilot.plan?.state ?? 'grid',
        reason:pilot.plan?.reason ?? 'grid', progressM:pilot.progressM, gate:pilot.gate,
        ...(strategy && { targetMps: pilot.displayTargetMps ?? 0 }),
        grip:recent[i]?.grip ?? null, rivals:rivalCounts.get(pilot.id) ?? 0, finished:pilot.gate>laps*3 };
    }); } };
}

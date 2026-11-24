import { parseArgs } from 'node:util';
import { BODY_LENGTH_M, BODY_WIDTH_M } from '../src/physics/v2CollisionGeometry.js';
import { GT3_V2, PHYSICS_TICK_HZ as HZ } from '../src/physics/v2Parameters.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { brakingTrial } from './gt3_physics_v2_trials.js';
import { createV2Race, v2RaceContext } from './gt3_v2_race.js';
import { trafficFixtures } from './gt3_v2_race_fixtures.js';

const { values } = parseArgs({ options: {
  scenario: { type: 'string' }, calibrated: { type: 'boolean' }, seconds: { type: 'string' }
} });
const calibration = values.calibrated ? V2_CALIBRATED : undefined;
const bump = (map, key) => { map[key] = (map[key] ?? 0) + 1; };
const makeStats = () => ({ decisions: 0, gates: {}, aborts: {}, candidateRejections: {}, candidates: 0, accepted: 0,
  opportunities: 0, geometricallyClear: 0, viable: 0, viableWhileCrowded: 0, noViableUnderModel: 0,
  positiveClosingSamples: 0, relativeSamples: 0, sumClosingMps: 0, maxClosingMps: 0,
  followTicks: 0, defensiveBrakeTicks: 0, peakLateralErrorDuringCommitM: 0, committedTicks: 0 });

function diagnose(fixture, seconds) {
  const { name } = fixture;
  const stress = name === 'late-compression-wet';
  const stats = makeStats(), pilots = Object.fromEntries(fixture.entrants.map(row => [row.id, makeStats()]));
  const maneuvers = [], impactApproach = [];
  const execution = [], active = new Map();
  const race = createV2Race({ ...fixture, calibration, diagnostics: stress,
    onDecision(row) {
      const geometricallyClear = row.corridor.some(option => option.geometricRejection === null);
      const viable = row.corridor.some(option => option.rejection === null);
      for (const counters of [stats, pilots[row.id]]) {
        counters.decisions++;
        bump(counters.gates, row.gate);
        if (row.abortReason) bump(counters.aborts, row.abortReason);
        if (row.relative) {
          counters.relativeSamples++;
          counters.sumClosingMps += row.relative.closingMps;
          counters.maxClosingMps = Math.max(counters.maxClosingMps, row.relative.closingMps);
          counters.positiveClosingSamples += Number(row.relative.closingMps > 1.7);
        }
        if (row.corridor.length) {
          counters.opportunities++;
          counters.geometricallyClear += Number(geometricallyClear);
          counters.viable += Number(viable);
          counters.viableWhileCrowded += Number(viable && row.gate === 'crowded');
          counters.noViableUnderModel += Number(geometricallyClear && !viable);
        }
        for (const proposal of row.proposals) {
          counters.candidates++;
          if (proposal.rejection) bump(counters.candidateRejections, proposal.rejection);
          else counters.accepted++;
        }
      }
      const current = active.get(row.id);
      if (current && (!row.commitment || row.abortReason || row.completed)) {
        const { startTick, ...observation } = current;
        execution.push({ ...observation, id: row.id, startTick, endTick: row.tick, durationS: (row.tick - startTick) / HZ,
          result: row.completed ? 'completed' : row.abortReason ?? 'ended' });
        active.delete(row.id);
      }
      if (row.commitment && !active.has(row.id)) {
        active.set(row.id, { startTick: row.tick, startingOffsetErrorM: Math.abs(row.offsetM - row.dM),
          minimumOffsetErrorM: Math.abs(row.offsetM - row.dM), reachedLaneTick: null, maxAbsBetaRad: Math.abs(row.betaRad) });
      }
      if (row.abortReason || row.proposals.some(option => !option.rejection)) maneuvers.push(row);
    },
    onControl({ tick, ego, leader, paces, plan, action, progressM }) {
      for (const counters of [stats, pilots[ego.id]]) {
        counters.followTicks += Number(plan.reason === 'traffic' || plan.state === 'follow');
        counters.defensiveBrakeTicks += Number(action.brake > 0 && (plan.reason === 'traffic' || plan.state === 'defend'
          || plan.state === 'prepare'));
        if (plan.state === 'prepare' || plan.state === 'overtake') {
          counters.committedTicks++;
          counters.peakLateralErrorDuringCommitM = Math.max(counters.peakLateralErrorDuringCommitM, Math.abs(ego.dM - plan.offsetM));
        }
      }
      const current = active.get(ego.id);
      if (current) {
        const error = Math.abs(ego.dM - plan.offsetM);
        current.minimumOffsetErrorM = Math.min(current.minimumOffsetErrorM, error);
        current.maxAbsBetaRad = Math.max(current.maxAbsBetaRad, Math.abs(ego.betaRad));
        if (error < 0.5) current.reachedLaneTick ??= tick;
      }
      if (stress && tick <= HZ) impactApproach.push({ tick, id: ego.id, progressM, actualMps: ego.speedMps,
        dM: ego.dM, gapM: leader?.bumperGapM ?? null, leader: leader?.id ?? null, alongMps: ego.alongMps,
        grip: ego.grip, surfaces: ego.surfaces, abs: ego.abs, tc: ego.tc, axMps2: ego.axMps2,
        brakeBudgetMps2: paces.brakeMps2, plan, action });
    }
  });
  for (let tick = 0; tick < seconds * HZ; tick++) race.step();
  const result = race.snapshot();
  const cleanRoom = (fixture.track.leftM + fixture.track.rightM) / 2 - BODY_WIDTH_M / 2 - 0.65;
  return { name, seconds, stats, pilots, maneuvers, execution, hash: result.hash, metrics: result.metrics,
    drivers: result.drivers.map(({ samples, ...row }) => row),
    ...(stress && { impactApproach, impacts: result.contacts.filter(event => event.applied),
      nominalBodyLengthM: BODY_LENGTH_M, maxOffsetFromCentreM: cleanRoom,
      observedStopFrom16Mps: brakingTrial(16 * 3.6, true, true, 8, calibration).stop,
      wetLongitudinalMuReference: GT3_V2.dryMuLong * GT3_V2.wetFrictionScale }) };
}

const fixtures = trafficFixtures();
for (const name of ['pass-straight', 'pass-wide-bend']) {
  const fixture = fixtures.find(row => row.name === name);
  const lead = fixture.entrants[0];
  fixtures.push({ ...fixture, name: `${name}-three-cars`, entrants: [...fixture.entrants,
    { id: 'third', sM: lead.sM + 31, offsetM: -4.8, speedMps: 15 }] });
}
const chosen = values.scenario ? fixtures.filter(fixture => fixture.name === values.scenario)
  : fixtures.filter(fixture => fixture.durationGrid || fixture.pass || fixture.name === 'late-compression-wet');
if (!chosen.length) throw new Error('Unknown competition scenario');
const results = [];
for (const fixture of chosen) {
  const duration = values.seconds === undefined ? fixture.seconds : Number(values.seconds);
  if (!Number.isInteger(duration) || duration < 1 || duration > 300) throw new Error('Invalid duration');
  const context = await v2RaceContext(fixture.track, fixture.wet, 'pursuit', calibration);
  results.push({ context, ...diagnose(fixture, duration) });
}
console.log(JSON.stringify({ schema: 1, results }, null, 2));

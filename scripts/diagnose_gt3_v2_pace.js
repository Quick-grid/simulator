import { parseArgs } from 'node:util';
import { createV2Race } from './gt3_v2_race.js';
import { trafficFixtures } from './gt3_v2_race_fixtures.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';

const { values } = parseArgs({ options: { mode: { type: 'string', default: 'B' },
  seconds: { type: 'string', default: '30' }, scenario: { type: 'string', default: 'Spa-20-dry' } } });
if (!['A', 'B', 'C'].includes(values.mode)) throw new Error('Unknown planner mode');
const fixture = trafficFixtures().find(row => row.name === values.scenario);
if (!fixture) throw new Error('Unknown traffic fixture');
const seconds = Number(values.seconds);
if (!Number.isInteger(seconds) || seconds < 1 || seconds > 300) throw new Error('Invalid duration');
const records = [], decisions = [];
const race = createV2Race({ ...fixture, calibration: V2_CALIBRATED, racecraft: values.mode === 'A' ? false : values.mode === 'B' ? 'B' : true,
  onDecision: row => { if (row.proposals.length || row.abortReason) decisions.push(row); },
  onControl: ({ tick, ego, paces, leader, plan, action, progressM, rivalCount, plannedMps, followingMps, anticipatoryMps }) => {
    records.push({ tick, id: ego.id, progressM, sM: ego.sM, dM: ego.dM, actualMps: ego.speedMps,
      targetMps: plan.speedMps, trackMps: paces.trackMps, recoveryMps: paces.recoveryMps,
      rivalCount, plannedMps, followingMps, anticipatoryMps,
      gapM: leader?.bumperGapM ?? null, leader: leader?.id ?? null, leaderMps: leader?.alongMps ?? null,
      reason: plan.reason, state: plan.state, laneM: plan.offsetM, risk: plan.risk,
      headingErrorRad: ego.headingErrorRad, utilization: Math.max(...ego.utilization),
      abs: ego.abs, tc: ego.tc, steer: action.steer, throttle: action.throttle, brake: action.brake });
  } });
for (let tick = 0; tick < seconds * 60; tick++) race.step();
console.log(JSON.stringify({ schema: 1, mode: values.mode, name: fixture.name, seconds,
  records, decisions, result: race.snapshot() }, null, 2));

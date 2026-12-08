import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { createLabSession, labGrid } from '../src/lab/session.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { BODY_LENGTH_M, BODY_WIDTH_M } from '../src/physics/v2CollisionGeometry.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { prepareV2Route } from '../src/ai/gt3V2Driver.js';
import { prepareCompetitiveLine } from '../src/ai/gt3V2RacingLine.js';
import { COMPETITIVE_LEVELS, accelerateTacticalPilot, competitivePilotStyle, createCompetitiveStrategy } from '../src/ai/gt3V2Competitive.js';
import { racecraftFixtures } from './gt3_v2_racecraft_fixtures.js';
import { createV2RaceRuntime } from '../src/lab/v2Race.js';

const descriptor = prepareLabCircuit(21).descriptor;
const track = createV2TrackGeometry(descriptor);
const dry = prepareV2Route(track, false);
const wet = prepareV2Route(track, true);
const prepare = (route, settings) => prepareCompetitiveLine(route, V2_CALIBRATED, settings);

test('closed racing line is deterministic, periodic through second derivative and inside asphalt', () => {
  const line = prepare(dry, { kind:'time' });
  assert.equal(prepare(dry, { kind:'time' }), line);
  const a = line.sample(-1e-5), b = line.sample(track.lengthM-1e-5), c = line.sample(1e-5);
  assert(Math.hypot(a.xM-b.xM,a.yM-b.yM) < 1e-8);
  assert(Math.hypot(a.xM-c.xM,a.yM-c.yM) < 1e-3);
  assert(Math.abs(a.curvature-c.curvature) < 1e-4);
  assert(Math.abs(Math.sin(a.angle-c.angle)) < 1e-4);
  const center = prepare(dry,{kind:'center'});
  assert(line.curvatureCost < center.curvatureCost);
  assert(line.estimateS < center.estimateS);
  assert(line.points().some(p=>Math.abs(p.offsetM) > 1));
  for(const point of line.points()){
    const x=Math.cos(point.angle),y=Math.sin(point.angle);
    for (const forward of [-BODY_LENGTH_M/2,BODY_LENGTH_M/2]) for(const left of [-BODY_WIDTH_M/2,BODY_WIDTH_M/2]){
      assert.equal(track.sample({xM:point.xM+x*forward-y*left,yM:point.yM+y*forward+x*left}).id,'TARMAC');
    }
    assert(line.speedAt(point.sM)<=line.limitAt(point.sM)+1e-9);
  }
});

test('wet envelope and difficulty use the same physical parameters and carry braking upstream', () => {
  const dryStrategy=createCompetitiveStrategy(dry,V2_CALIBRATED,{level:'elite'});
  const wetStrategy=createCompetitiveStrategy(wet,V2_CALIBRATED,{level:'elite'});
  const easy=createCompetitiveStrategy(dry,V2_CALIBRATED,{level:'beginner'});
  for (const strategy of [dryStrategy,wetStrategy,easy]) assert.equal(strategy.parameters,V2_CALIBRATED);
  assert(wetStrategy.line.estimateS > dryStrategy.line.estimateS);
  assert(easy.line.estimateS > dryStrategy.line.estimateS);
  assert(dryStrategy.line.points().some(p=>dryStrategy.line.limitAt(p.sM)-p.targetMps>3));
  assert.equal(Object.keys(COMPETITIVE_LEVELS).length,5);
  assert.throws(()=>createCompetitiveStrategy(dry,V2_CALIBRATED,{level:'unknown'}),/difficulty/);
  assert.throws(()=>createCompetitiveStrategy(dry,V2_CALIBRATED,{utilization:1.1}),/envelope/);
});

test('identity and difficulty change commands deterministically without changing start physics', async () => {
  const make = (botId,level) => createLabSession({descriptor,entrants:[{...labGrid(1,17)[0],pilotId:botId}],
    competitive:{level},countdownTicks:0});
  const a=make('senna','elite'), b=make('senna','elite'), c=make('hamilton','elite'), d=make('senna','beginner');
  assert.notEqual(competitivePilotStyle('senna').name,competitivePilotStyle('hamilton').name);
  assert.deepEqual(a.renderableState(),d.renderableState());
  for(const session of [a,b,c,d])for(let tick=0;tick<1800;tick++)session.step();
  assert.equal(await a.hash(),await b.hash());
  assert.notDeepEqual(a.renderableState(),c.renderableState());
  assert.notDeepEqual(a.renderableState(),d.renderableState());
  assert(a.snapshot().drivers[0].lastProgressM > d.snapshot().drivers[0].lastProgressM);
  assert(a.snapshot().drivers[0].statistics.offTicks===0);
});

test('tactical mode preserves a qualified straight pass and both intentional contacts', () => {
  const cases=racecraftFixtures().filter(f=>['A-straight','late-compression-wet'].includes(f.name));
  assert.equal(cases.length,2);
  for (const f of cases) {
    const race=createV2RaceRuntime({track:f.track,wet:f.wet,entrants:f.entrants,calibration:V2_CALIBRATED,competitive:{}});
    for(let tick=0;tick<f.seconds*60;tick++)race.step();
    const result=race.snapshot();
    if(f.name==='A-straight'){
      assert.equal(result.metrics.contacts,0);
      assert(result.drivers.some(d=>d.maneuvers.completed>0));
    } else assert.equal(result.metrics.contacts,2);
  }
});

test('tactical pedal uses reserve behind a steady leader but yields to braking, gaps and active passes', () => {
  const route = { speedAt: () => 28 };
  const paces = { trackMps: 25, recoveryMps: 25, brakeMps2: 5, recovery: false };
  const ego = { sM: 15, speedMps: 18, alongMps: 18, paceScale: 1, dM: 0, betaRad: .05, gear: 3,
    surfaces: Array(4).fill('TARMAC'), utilization: [.46, .51, .55, .6], abs: false, tc: false };
  const plan = { state: 'follow', reason: 'traffic', offsetM: 0, speedMps: 20 };
  const leader = { gapM: 20, dM: 0, alongMps: 20, axMps2: 0 };
  const base = { steer: .02, throttle: .25, brake: 0 };
  const run = (pilot = {}, rival = {}, maneuver = {}, action = {}) => {
    const output = { ...base, ...action };
    const target = accelerateTacticalPilot(output, { ...ego, ...pilot }, route,
      { parameters: V2_CALIBRATED }, paces, { ...plan, ...maneuver }, [{ ...leader, ...rival }]);
    return { output, target };
  };
  assert.equal(run().target, plan.speedMps);
  assert(run().output.throttle > base.throttle);
  assert.deepEqual(run({}, { gapM: 14, axMps2: -1 }).output, base);
  assert.deepEqual(run({}, { gapM: 10 }).output, base);
  assert.deepEqual(run({ tc: true }).output, base);
  assert.deepEqual(run({}, {}, { state: 'commit' }).output, base);
  assert.deepEqual(run({}, {}, {}, { throttle: 0, brake: .5 }).output,
    { ...base, throttle: 0, brake: .5 });
});

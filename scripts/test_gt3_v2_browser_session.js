import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLabClock, createLabSession, labGrid, sanitizeCommand } from '../src/lab/session.js';
import { createLabInput } from '../src/lab/input.js';
import { replayLab } from '../src/lab/replay.js';
import { road, grid, finishFixture } from './gt3_v2_race_fixtures.js';
import { createV2Race } from './gt3_v2_race.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { canonicalHash } from './gt3_training_store.js';
import { saveBindings, ARROW_BINDINGS, DEFAULT_BINDINGS } from '../src/controlBindings.js';
const descriptor=road({id:'browser-input-road',width:30}).descriptor;
const entrants=[{id:'01',sM:0,speedMps:0}];

test('the compacted workspace reuses exactly the seeded historical V2 grid',()=>{
  for(const count of [1,2,4,10,20])assert.deepEqual(labGrid(count,17),grid(count,17,count===20?8:10));
});
test('human pedals and steering use exclusively physical commands and preserve observer isolation',()=>{
  let action={throttle:1,steer:0,brake:0};
  const s=createLabSession({descriptor,entrants,humanId:'01',countdownTicks:0,controlsAt:()=>action});
  for(let i=0;i<180;i++)s.step();const moving=s.poses()[0];assert(moving.kmh>30);
  action={throttle:0,brake:1,steer:-.2};for(let i=0;i<90;i++)s.step();
  assert(s.poses()[0].kmh<moving.kmh);assert(s.poses()[0].angle<0);
  const pose=s.poses()[0];pose.x=Infinity;assert(Number.isFinite(s.poses()[0].x));
  pose.surfaces[0]='OBSERVER_WRITE';assert.notEqual(s.poses()[0].surfaces[0],'OBSERVER_WRITE');
  assert.equal(s.snapshot().drivers[0].maneuvers.accepted,0);s.dispose();
});
test('input adapter honors rebound keys, clears held input and excludes boost and manual shifts',()=>{
  const input=createLabInput(),event=code=>({code,preventDefault(){}});
  input.down(event('KeyW'));input.down(event('KeyA'));assert.deepEqual(input.at(2),{steer:-1,throttle:1,brake:0});
  assert.equal(input.down(event('Space')),false);input.clear();assert.deepEqual(input.at(3),{steer:0,throttle:0,brake:0});
  const tape=input.tape;tape[0].throttle=99;assert.equal(input.tape[0].throttle,1);
  saveBindings(ARROW_BINDINGS,{setItem(){}});input.clear();input.down(event('ArrowUp'));
  assert.equal(input.at(4).throttle,1);saveBindings(DEFAULT_BINDINGS,{setItem(){}});
});
test('nonfinite and out-of-range input cannot enter the integrator',()=>{
  assert.deepEqual(sanitizeCommand({steer:Infinity,throttle:4,brake:-1}),{steer:0,throttle:1,brake:0});
});
test('60 Hz physics is independent of 30, 60, 120, 144 and irregular presentation',async()=>{
  const params={descriptor,entrants,checkpoints:[60,240],humanId:'01',tape:[{tick:0,throttle:1},{tick:120,brake:1}]};
  const baseline=await replayLab(params);
  for(const extra of [{hz:30},{hz:120},{hz:144},{irregular:true,profiling:true}]){
    const result=await replayLab({...params,...extra});assert.deepEqual(result.map(r=>r.hash),baseline.map(r=>r.hash));
  }
});
test('shared browser core reproduces the headless authority including SHA-256 state',async()=>{
  const track=road({id:'browser-parity-road',width:16}),entrants=labGrid(4,83);
  // Negative progress on an open road would overlap, so use a spaced positive grid.
  entrants.forEach((e,i)=>{e.sM=100-i*12;});
  const old=createV2Race({track,entrants,calibration:V2_CALIBRATED});for(let i=0;i<300;i++)old.step();
  const s=createLabSession({descriptor:track.descriptor,entrants,countdownTicks:0});for(let i=0;i<300;i++)s.step();
  assert.equal(await s.hash(),old.snapshot().hash);assert.equal(canonicalHash(s.stateForComparison()),old.snapshot().hash);
});
test('countdown applies no pre-start forces and ended sessions cannot keep integrating',()=>{
  const s=createLabSession({descriptor,entrants,humanId:'01',controlsAt:()=>({throttle:1}),countdownTicks:180,timeoutSeconds:1});
  for(let i=0;i<180;i++)s.step();assert.equal(s.tick,0);assert.equal(s.poses()[0].kmh,0);
  for(let i=0;i<60;i++)s.step();assert(s.ended);assert.equal(s.snapshot().results[0].status,'DNF');
  s.step();assert.equal(s.tick,60);
});
test('suspended tabs pause without accumulating catch-up debt and resume explicitly',()=>{
  let ticks=0,reason;const c=createLabClock(()=>ticks++,{onPause:r=>reason=r});
  c.frame(0);c.frame(100);assert.equal(ticks,6);c.frame(10000);assert.equal(reason,'suspended');assert(c.paused);
  c.frame(20000);assert.equal(ticks,6);c.resume();c.frame(21000);c.frame(21100);assert.equal(ticks,12);
  c.dispose();c.frame(21200);assert.equal(ticks,12);
});
test('classification freezes finish order while cars continue physically until the race ends',()=>{
  const f=finishFixture();
  for(const laps of [1,2]){const s=createLabSession({descriptor:f.track.descriptor,entrants:f.entrants,laps,countdownTicks:0});
    for(let i=0;i<30000&&!s.ended;i++)s.step();const r=s.snapshot();assert(s.ended);assert.equal(r.ending,'completed');
    assert(r.results.every(x=>x.status==='FINISHED'));assert(r.drivers.every(x=>x.statistics.contacts===0));
    assert(r.drivers.every(x=>x.laps.length===laps&&x.sectors.length===3*laps));}
});

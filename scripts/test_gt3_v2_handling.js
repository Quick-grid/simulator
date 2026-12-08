import test from 'node:test';
import assert from 'node:assert/strict';
import {createKeyboardSteering,keyboardSteerLimitRad} from '../src/lab/steering.js';
import {createLabInput} from '../src/lab/input.js';
import {createLabSession} from '../src/lab/session.js';
import {handlingEntrants} from '../src/lab/handlingScenarios.js';
import {GT3_V2 as p} from '../src/physics/v2Parameters.js';
import {createV2Vehicle,beginV2Tick,advanceV2Substep,finishV2Tick,bodyVelocity,stepV2} from '../src/physics/v2Vehicle.js';
import {V2_CALIBRATED} from '../src/physics/v2Calibration.js';
import {createV2Calibration} from '../src/physics/v2Calibration.js';
import {createV2RaceRuntime} from '../src/lab/v2Race.js';
import {runCornerTrial,handlingCircuit,runDiagnosticPassage} from './gt3_v2_handling_trials.js';
const key=code=>({code,preventDefault(){}});
test('keyboard range follows speed and wet condition without changing physical parameters',()=>{
 const snapshot=JSON.stringify(p),values=[0,10,20,30,50].map(v=>keyboardSteerLimitRad(v));
 assert.equal(values[0],p.maxSteerRad);assert(values.every((x,i)=>i===0||x<values[i-1]));
 assert(keyboardSteerLimitRad(25,true)<keyboardSteerLimitRad(25,false));assert.equal(JSON.stringify(p),snapshot);
});
test('keyboard samples use fixed ticks, duplicate reads are idempotent and reset clears input history',()=>{
 const a=createKeyboardSteering();let old=0;
 for(let tick=0;tick<20;tick++){const value=a.at(tick,1,{speedMps:25});assert(Math.abs((value-old)*p.maxSteerRad)<=p.steerRateRadS/60+1e-12);assert.equal(a.at(tick,1,{speedMps:25}),value);old=value;}
 assert.throws(()=>a.at(0,1));assert.throws(()=>a.at(20,NaN));a.reset();assert.equal(a.at(0,0),0);
});
test('legacy keyboard remains available and progressive input records the actual physics commands',()=>{
 const raw=createLabInput(),mapped=createLabInput({steeringMode:'progressive'});raw.down(key('KeyD'));mapped.down(key('KeyD'));
 assert.equal(raw.at(0).steer,1);const c=mapped.at(0,{speedMps:80/3.6});assert(c.steer>0&&c.steer<.3);
 assert.equal(mapped.tape[0].steer,c.steer);mapped.clear();assert.equal(mapped.at(1,{speedMps:25}).steer,0);
 const tape=mapped.tape;tape[0].steer=99;assert.notEqual(mapped.tape[0].steer,99);
});
test('repeatable corner sessions validate initial conditions without mutating an active pose',()=>{
 assert.throws(()=>handlingEntrants('C8',70));assert.throws(()=>handlingEntrants('C1',Infinity));
 assert.equal(handlingEntrants('C6',100)[0].speedMps,100/3.6);
});
test('instrumentation and planar render snapshots have no mutable references or effect on physical replay',async()=>{
 const {track}=handlingCircuit(false),params={descriptor:track.descriptor,entrants:handlingEntrants('C1',70),humanId:'01',countdownTicks:0,controlsAt:()=>({throttle:.1,steer:0,brake:0})};
 const a=createLabSession(params),b=createLabSession(params);
 for(let i=0;i<120;i++){
  a.step();b.step();const t=b.telemetry(),render=b.renderableState();
  assert.equal(t.humanV3,false);assert.equal(t.tires.length,4);assert.equal(t.surfaces.length,4);assert(render[0].planar);
  t.tires[0].fxN=Infinity;render[0].position.xM=Infinity;
 }
 assert.equal(await a.hash(),await b.hash());assert(Number.isFinite(b.renderableState()[0].position.xM));
});
test('mapped keyboard resolves measured dry C1 and C6 held-key instability within the observed envelope',()=>{
 for(const [corner,kmh]of [['C1',70],['C1',80],['C6',80],['C6',100]]){
  const before=runCornerTrial({corner,kmh,mode:'keyboard',observe:false}),mapper=createKeyboardSteering();
  const after=runCornerTrial({corner,kmh,mode:'keyboard',observe:false,mapSteering:(x,c)=>mapper.at(c.tick,x,c)});
  assert(before.peakBetaRad>1);assert(after.clean,`${corner}/${kmh}`);assert(after.peakBetaRad<.2);assert(after.minCornerKmh>.95*kmh);
 }
});
test('handling tire utilization uses the selected experimental calibration',()=>{
 const {track}=handlingCircuit(),calibration=createV2Calibration({dryMuLateral:.8});
 const race=createV2RaceRuntime({track,calibration,entrants:[{id:'01',sM:100,speedMps:20}],externalControls:()=>({steer:0,throttle:0,brake:0})});
 race.step();for(const tire of race.telemetry('01').tires){
  const expected=p.referenceWheelLoadN*(tire.normalN/p.referenceWheelLoadN)**p.loadExponent*.8;
  assert(Math.abs(tire.peakLatN-expected)<1e-9);
 }
});
test('wet scenarios remain distinct and excessive corner entry can still exceed the physical envelope',()=>{
 const a=createKeyboardSteering(),b=createKeyboardSteering();
 const wet=runCornerTrial({corner:'C1',kmh:80,wet:true,mode:'keyboard',observe:false,mapSteering:(x,c)=>a.at(c.tick,x,c)});
 const dry=runCornerTrial({corner:'C1',kmh:80,wet:false,mode:'keyboard',observe:false,mapSteering:(x,c)=>b.at(c.tick,x,c)});
 assert(dry.clean);assert(!wet.clean);assert(!runCornerTrial({corner:'C1',kmh:100,mode:'analog',observe:false}).clean);
});
test('zero road grip preserves world travel direction and dissipates translation only through modeled drag',()=>{
 const car=createV2Vehicle({speedMps:20,lateralMps:5,yawRateRadS:.5},V2_CALIBRATED);
 const direction=Math.atan2(car.vyMps,car.vxMps),initialSpeed=Math.hypot(car.vxMps,car.vyMps);
 const zero=Array.from({length:4},()=>({frictionScale:0,wetScale:1,rollingCoefficient:0}));
 for(let tick=0;tick<120;tick++){
  const step=beginV2Tick({steer:1,throttle:0,brake:0});for(let j=0;j<8;j++)advanceV2Substep(car,step,zero,false);finishV2Tick(car,step);
 }
 const speed=Math.hypot(car.vxMps,car.vyMps);assert(speed<initialSpeed&&speed>.95*initialSpeed);
 assert(Math.abs(Math.atan2(car.vyMps,car.vxMps)-direction)<1e-12);assert.equal(car.yawRateRadS,.5);
});
test('countersteering range requires an explicit opposing driver request and never exceeds the rack',()=>{
 const s=createKeyboardSteering(),context={speedMps:23,wet:true,frontFlowRad:-.3,yawRateRadS:.7};
 assert.equal(s.at(0,0,context),0);assert.equal(s.status.countersteer,false);
 for(let tick=1;tick<20;tick++)s.at(tick,-1,context);
 assert(s.status.countersteer);assert(s.status.limitRad>.3);assert(s.status.limitRad<=p.maxSteerRad);
 const old=createKeyboardSteering({recoveryAuthority:false});for(let tick=0;tick<20;tick++)old.at(tick,-1,context);
 assert(Math.abs(s.requestRad)>Math.abs(old.requestRad));
});
test('requested countersteering can recover the measured wet disturbance with unchanged tire physics',()=>{
 const recover=(wet,recoveryAuthority)=>{
  const car=createV2Vehicle({speedMps:23,lateralMps:-4.5,yawRateRadS:.68},V2_CALIBRATED),mapper=createKeyboardSteering({recoveryAuthority});let digital=0,recovered=null;
  for(let tick=0;tick<240;tick++){
   const b=bodyVelocity(car),beta=Math.atan2(b.latMps,b.longMps),desired=.85*beta-.08*car.yawRateRadS;
   if(tick%6===0)digital=Math.abs(beta)<.025&&Math.abs(car.yawRateRadS)<.15?0:Math.sign(desired);
   const steer=mapper.at(tick,digital,{speedMps:Math.hypot(car.vxMps,car.vyMps),wet,yawRateRadS:car.yawRateRadS,
    frontFlowRad:Math.atan2(b.latMps+car.yawRateRadS*p.cgToFrontM,Math.max(2,Math.abs(b.longMps)))});
   stepV2(car,{steer,throttle:0,brake:0},{wet});const v=bodyVelocity(car);
   if(Math.abs(Math.atan2(v.latMps,v.longMps))<.045&&Math.abs(car.yawRateRadS)<.2)recovered??=(tick+1)/60;
  }return recovered;
 };
 assert.equal(recover(true,false),null);assert(recover(true,true)<1.5);assert(recover(false,true)<1.5);
});
test('handling telemetry stays finite for unloaded model wheels and does not report slip at rest',()=>{
 const {track}=handlingCircuit(),race=createV2RaceRuntime({track,calibration:V2_CALIBRATED,entrants:[{id:'01',sM:100,speedMps:0}],externalControls:()=>({steer:0,throttle:0,brake:0})});
 const car=race.world.pose('01');car.accelLatMps2=35;race.step();const t=race.telemetry('01');
 assert.equal(t.betaRad,0);assert(t.tires.some(t=>t.unloaded));assert(t.tires.every(t=>Number.isFinite(t.utilization)));
});
test('the unchanged physical circuit joins continuously at the lap boundary',()=>{
 const {track,route}=handlingCircuit(),a=route.sample(0),b=route.sample(track.lengthM-1e-7);
 assert(Math.hypot(a.xM-b.xM,a.yM-b.yM)<1e-6);assert(Math.abs(track.lengthM-4311.832514622237)<1e-8);
 for(const s of [0,track.lengthM,100,1988]){const point=route.sample(s);assert.equal(track.sample(point).id,'TARMAC');}
});

test('single-car diagnostic control has an explicit origin, detached context and a fixed physical endpoint',async()=>{
 const {track}=handlingCircuit(),params={descriptor:track.descriptor,entrants:handlingEntrants('C3',160),countdownTicks:0,diagnosticId:'01',experimentEndM:476};
 assert.throws(()=>createLabSession({...params,humanId:'01',diagnosticControlsAt:()=>({})}));
 assert.throws(()=>createLabSession({...params,diagnosticControlsAt:null}));
 const a=createLabSession({...params,diagnosticControlsAt:()=>({throttle:.1})}),b=createLabSession({...params,diagnosticControlsAt:(_tick,c)=>{c.xM=Infinity;c.vxMps=Infinity;return {throttle:.1};}});
 while(!a.ended){a.step();b.step();assert.equal(a.poses()[0].state,'diagnostic');}
 assert.equal(a.snapshot().ending,'experiment');assert.equal(a.snapshot().results[0].status,'EXPERIMENT_END');
 assert.equal(await a.hash(),await b.hash());const hash=await a.hash();assert.equal(a.step(),false);assert.equal(await a.hash(),hash);
});

test('diagnostic C1 and C3 passages report actual speeds, remain clean and reproduce without telemetry collection',async()=>{
 for(const [corner,kmh,min,apex]of [['C1',90,83,85],['C3',160,147,148]]){
  const a=await runDiagnosticPassage({corner,kmh}),b=await runDiagnosticPassage({corner,kmh,observe:false});
  assert(a.clean,`${corner}: ${JSON.stringify({...a,samples:undefined})}`);assert.equal(a.hash,b.hash);assert.equal(a.offTicks,0);
  assert(a.minKmh>=min&&a.apexKmh>=apex);assert(a.apexKmh<kmh);assert.equal(a.metrics.contacts,0);
 }
});

test('diagnostic driver cannot bypass wet tire limits to force a requested speed',async()=>{
 const wet=await runDiagnosticPassage({corner:'C3',kmh:160,wet:true,observe:false});
 assert(!wet.clean);assert(wet.offTicks>0||wet.peakBetaRad>.45);
});

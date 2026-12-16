import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { experimentDigest, experimentIdentity, runTape } from '../src/physics/v3/experiment.js';
import { V3_PARAMETERS as p, V3_IDENTITY } from '../src/physics/v3/parameters.js';
import { createVehicle, stepVehicle } from '../src/physics/v3/vehicle.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { createV2Vehicle, v2WheelLocations, beginV2Tick, advanceV2Substep, moveV2Pose, finishV2Tick } from '../src/physics/v2Vehicle.js';
import { GT3_V2 } from '../src/physics/v2Parameters.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { Car } from '../src/car.js';
import { MAX_INTERNAL_SPEED } from '../src/constants.js';
import { integrateOfflineCars, state as game } from '../src/game.js';
import { seededRandom } from './benchmark_gt3_bots.js';

const { values } = parseArgs({ options: { out:{ type:'string' }, browserTape:{ type:'string' } } });
const sourceNames = ['experiment.js','parameters.js','tire.js','vehicle.js'];
const sources = await Promise.all(sourceNames.map(async name => [name,
  await readFile(new URL('../src/physics/v3/' + name, import.meta.url),'utf8')]));
const identity = await experimentIdentity(await experimentDigest(sources));
const interlagos = createV2TrackGeometry(prepareLabCircuit(21).descriptor);
assert(Math.abs(interlagos.lengthM-4309)/4309 < 0.001);
const striped = createV2TrackGeometry({ id:'v3-pad', points:[{ xM:-500,yM:0 },{ xM:1000,yM:0 }],
  closed:false,leftM:6,rightM:6,bands:[{ material:'KERB',widthM:1.6 }] });
const sample = (x,y) => {
  const m = striped.sample({ xM:x,yM:y });
  return { id:m.id, longitudinal:m.frictionScale, lateral:m.frictionScale, wetScale:m.wetScale, rolling:m.rollingCoefficient };
};
const HZ = 60;
const rad = Math.PI / 180;
const clip = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
const wrap = x => Math.atan2(Math.sin(x),Math.cos(x));
const cmd = (steer=0,throttle=0,brake=0) => ({ steer,throttle,brake });
const cases = [
  { id:'rest', seconds:2, initial:{}, controls:() => cmd(), passive:true },
  { id:'launch', seconds:24, initial:{}, controls:() => cmd(0,1) },
  { id:'brake160', seconds:8, initial:{forward:160/3.6}, controls:() => cmd(0,0,1) },
  { id:'coast', seconds:5, initial:{forward:48}, controls:() => cmd(), passive:true },
  { id:'terminal', seconds:90, initial:{forward:50}, controls:() => cmd(0,1) },
  { id:'circle', seconds:8, initial:{forward:20}, controls:(_t, s) => {
    const radius = Math.hypot(s.x,70-s.y), tangent = Math.atan2(s.x,70-s.y);
    const steer = Math.atan(p.wheelbaseM/70)+0.55*wrap(tangent-s.yaw)+0.007*(radius-70);
    return cmd(clip(steer/p.maxSteerRad,-0.4,0.4),clip(0.08+0.21*(20-Math.hypot(s.vx,s.vy)),0,1));
  } },
  { id:'step', seconds:4, initial:{forward:27}, controls:t => cmd(t<30 ? 0 : 0.11,0.18) },
  { id:'reversal', seconds:4, initial:{forward:27}, controls:t => cmd(t<30 ? 0 : t<120 ? 0.15 : t<185 ? -0.15 : 0,0.18) },
  { id:'trail-brake', seconds:4, initial:{forward:33}, controls:t => cmd(t<45 ? 0 : 0.16,0,t>18&&t<135 ? (135-t)/165 : 0) },
  { id:'power-turn', seconds:4, initial:{forward:14}, controls:t => cmd(t<30 ? 0 : 0.27,t<95 ? 0.18 : 1) },
  { id:'understeer', seconds:4, initial:{forward:34}, controls:t => cmd(t<30 ? 0 : 0.42,0.18) },
  { id:'oversteer', seconds:4, initial:{forward:24,lateral:5.5,yawRate:0.72}, controls:() => cmd(0.03,0.25) },
  { id:'recovery', seconds:4, initial:{forward:24,lateral:5.5,yawRate:0.72}, controls:(_t,s) => {
    const beta = wrap(Math.atan2(s.vy,s.vx)-s.yaw);
    return cmd(clip((1.2*beta-0.34*s.yawRate)/p.maxSteerRad,-0.6,0.6),0.08);
  } },
  { id:'crossing', seconds:3, initial:{y:1,forward:27,yaw:0.37}, controls:() => cmd(), striped:true, passive:true },
  { id:'crossing-slow', seconds:4, initial:{y:2,forward:12,yaw:0.44}, controls:() => cmd(), striped:true, passive:true },
  { id:'split-brake', seconds:4, initial:{y:6,forward:27}, controls:t => cmd(0,0,t>=20 ? 0.65 : 0), striped:true }
];
const convergenceCases = new Set(['coast','step','reversal','power-turn','crossing']);
const runs = [];
function row(state, observation) {
  const speed = Math.hypot(state.vx,state.vy);
  return {x:state.x,y:state.y,yaw:state.yaw,r:state.yawRate,speed,
    beta:speed>0.5 ? wrap(Math.atan2(state.vy,state.vx)-state.yaw) : 0, ...observation};
}
function v3(test,wet,substeps) {
  const car = createVehicle(test.initial);
  const rows=[], commands=[];
  let obs, worstContactEnergyJ=0, worstPassiveStepJ=0, maxUse=0, loadErrorN=0, momentumErrorNs=0, maxYawErrorNms=0;
  const observe = s => {
    obs=s;
    worstContactEnergyJ=Math.max(worstContactEnergyJ,s.energyAfter-s.contactEnergyBefore);
    if (test.passive) worstPassiveStepJ=Math.max(worstPassiveStepJ,s.energyAfter-s.energyBefore);
    maxUse=Math.max(maxUse,...s.contacts.map(t => t.utilization));
    loadErrorN=Math.max(loadErrorN,Math.abs(s.contacts.reduce((n,t) => n+t.normalN,0)-p.massKg*p.gravityMps2-s.downforceN));
    momentumErrorNs=Math.max(momentumErrorNs,Math.hypot(s.totalJx-p.massKg*(car.vx-s.vxBefore),s.totalJy-p.massKg*(car.vy-s.vyBefore)));
    maxYawErrorNms=Math.max(maxYawErrorNms,Math.abs(s.yawImpulse-p.yawInertiaKgM2*(car.yawRate-s.yawRateBefore)));
  };
  for (let t=0;t<test.seconds*HZ;t++) {
    const input=test.controls(t,car);
    commands.push(input);
    stepVehicle(car,input,{ wet, substeps, sample:test.striped ? sample : undefined, observe });
    const forces=obs.contacts.map(q => ({ fx:q.forceX,fy:q.forceY,load:q.normalN,slipRatio:q.slipRatio,
      slipAngleRad:q.slipAngleRad,use:q.utilization,surface:q.surface }));
    rows.push(row(car,{ ax:obs.ax,ay:obs.ay,moment:obs.yawImpulse/obs.dt,energy:obs.energyAfter,forces,steer:car.steerRad }));
  }
  assert(worstContactEnergyJ<=1e-7 && worstPassiveStepJ<=1e-7 && maxUse<=1+1e-12
    && loadErrorN<1e-8 && momentumErrorNs<1e-8 && maxYawErrorNms<1e-8);
  return {engine:'V3', id:test.id, wet,substeps,rows,commands,final:car,
    invariants:{ worstContactEnergyJ,worstPassiveStepJ,maxUse,loadErrorN,momentumErrorNs,maxYawErrorNms }};
}

function v2(test,wet,commands,substeps=8) {
  const { x,y,yaw,forward,lateral,yawRate } = test.initial;
  const state=createV2Vehicle({ xM:x,yM:y,yawRad:yaw,speedMps:forward,lateralMps:lateral,yawRateRadS:yawRate },V2_CALIBRATED);
  const rows=[];
  for (const input of commands) {
    const frame=beginV2Tick({ ...input,steer:input.steer*p.maxSteerRad/GT3_V2.maxSteerRad },{ substeps:Math.min(16,substeps) });
    frame.substeps=substeps;
    frame.dt=1/(HZ*substeps);
    for (let i=0;i<frame.substeps;i++) {
      const surfaces=test.striped ? v2WheelLocations(state).map(striped.sample) : ['TARMAC','TARMAC','TARMAC','TARMAC'];
      advanceV2Substep(state,frame,surfaces,wet,true);
      moveV2Pose(state,frame.dt);
    }
    const r=finishV2Tick(state,frame);
    rows.push(row({x:state.xM,y:state.yM,yaw:state.yawRad,vx:state.vxMps,vy:state.vyMps,yawRate:state.yawRateRadS},
      {ax:r.ax,ay:r.ay,steer:state.steerRad}));
  }
  return {engine:'V2',id:test.id,wet,substeps,rows};
}

const path=Array.from({length:10500},(_,i) => ({ x:i-100,y:0,z:0,angle:0,normalX:0,normalY:1,slope:0,segmentLength:1,cumulativeDistance:i }));
function v1(test,wet,commands) {
  const saved={ ...game }, rng=Math.random, clock=Object.getOwnPropertyDescriptor(performance,'now');
  let tick=0, inputs;
  try {
    Math.random=seededRandom(17);
    Object.defineProperty(performance,'now',{configurable:true,value:() => 1000+tick*1000/HZ});
    Object.assign(game,{ trackPath:path,totalTrackLength:path.length,selectedTrackData:{trackWidth:2000},
      trackCondition:wet?'wet':'dry',gameMode:'race',racePhase:'racing',isPaused:false,firstFinishedCar:true,
      totalLaps:999,keys:{},particles:[],skidMarks:[],floatingNotices:[],finishedCarsOrder:[] });
    const car=new Car('#fff','V1 comparison',true,0);
    const initial=createVehicle(test.initial);
    Object.assign(car,{x:initial.x,y:initial.y,angle:initial.yaw,vx:initial.vx/HZ,vy:initial.vy/HZ,yawRate:initial.yawRate/HZ,
      pathIndex:100,gear:Math.min(car.maxGear,1+Math.floor((test.initial.forward??0)*3.6/50)),tyreTemp:wet?62:92});
    game.cars=[car];
    car.brain.computeInputs=() => inputs;
    const rows=[];
    for (const input of commands) {
      const beforeX=car.vx*HZ, beforeY=car.vy*HZ, yaw=car.angle;
      const range=0.32-0.20*Math.min(1,Math.hypot(car.vx,car.vy)/MAX_INTERNAL_SPEED);
      inputs={steerInput:clip(input.steer*p.maxSteerRad/range,-1,1),throttleInput:input.throttle,brakeInput:input.brake};
      tick++;
      integrateOfflineCars();
      const dx=(car.vx*HZ-beforeX)*HZ, dy=(car.vy*HZ-beforeY)*HZ;
      rows.push(row({x:car.x,y:car.y,yaw:car.angle,vx:car.vx*HZ,vy:car.vy*HZ,yawRate:car.yawRate*HZ},
        {ax:Math.cos(yaw)*dx+Math.sin(yaw)*dy,ay:-Math.sin(yaw)*dx+Math.cos(yaw)*dy}));
    }
    return {engine:'V1',id:test.id,wet,substeps:null,rows};
  } finally {
    Math.random=rng;
    if (clock) Object.defineProperty(performance,'now',clock);
    else delete performance.now;
    Object.assign(game,saved);
  }
}

for (const wet of [false,true]) {
  for (const test of cases) {
    const base=v3(test,wet,4);
    runs.push(base);
    if (test.id!=='rest') runs.push(v2(test,wet,base.commands));
    if (!test.striped && test.id!=='rest') runs.push(v1(test,wet,base.commands));
    if (convergenceCases.has(test.id) || test.striped || ['trail-brake','recovery'].includes(test.id)) {
      for (const substeps of [8,16,32]) runs.push(v3(test,wet,substeps));
    }
    if (convergenceCases.has(test.id)) {
      for (const substeps of [4,16,32]) runs.push(v2(test,wet,base.commands,substeps));
    }
  }
}

const rms=(a,b,delta) => Math.sqrt(a.reduce((sum,r,i) => sum+delta(r,b[i])**2,0)/a.length);
const summaries=runs.map(r => {
  const { rows,id,engine,wet,substeps,invariants }=r, final=rows.at(-1);
  const moving=rows.filter(q => q.speed>=5);
  const cross=kmh => { const i=rows.findIndex(q => q.speed>=kmh/3.6); return id!=='launch'||i<0 ? null : (i+1)/HZ; };
  const stop=id==='brake160'||id==='split-brake' ? rows.findIndex(q => q.speed<0.5) : -1;
  const finite=rows.every(q => [q.x,q.y,q.speed,q.yaw,q.r,q.beta,q.ax,q.ay].every(Number.isFinite));
  assert(finite);
  return { id,engine,wet,substeps,invariants, t100:cross(100),t200:cross(200),
    finalKmh:final.speed*3.6,terminalAx:rows.slice(-300).reduce((sum,q) => sum+q.ax,0)/Math.min(300,rows.length),
    peakYaw:Math.max(...rows.map(q=>Math.abs(q.r))),peakBetaDeg:Math.max(0,...moving.map(q=>Math.abs(q.beta/rad))),
    peakAyG:Math.max(...rows.map(q=>Math.abs(q.ay)/p.gravityMps2)),
    finalBetaDeg:final.beta/rad, stopM:stop<0 ? null : rows[stop].x,
    recoveryS:id==='recovery' ? (rows.findIndex(q => Math.abs(q.beta/rad)<6)+1)/HZ : null,
    meanCircleRadiusM:id==='circle' ? rows.slice(-120).reduce((sum,q)=>sum+Math.hypot(q.x,70-q.y),0)/120 : null,
    splitTicks:rows.filter(q=>q.forces&&new Set(q.forces.map(f=>f.surface)).size>1).length,
    frontUse:Math.max(0,...rows.flatMap(q=>q.forces?.slice(0,2).map(f=>f.use)??[])),
    rearUse:Math.max(0,...rows.flatMap(q=>q.forces?.slice(2).map(f=>f.use)??[])) };
});

const convergence=[];
for (const ref of runs.filter(r=>r.substeps===32)) for (const base of runs.filter(r=>
  r.engine===ref.engine && r.id===ref.id && r.wet===ref.wet && r.substeps!==32)) {
  convergence.push({id:ref.id,engine:ref.engine,wet:ref.wet,n:base.substeps,group:convergenceCases.has(ref.id),
    positionRmsM:rms(base.rows,ref.rows,(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)),
    yawRmsRad:rms(base.rows,ref.rows,(a,b)=>wrap(a.yaw-b.yaw)),yawRateRms:rms(base.rows,ref.rows,(a,b)=>a.r-b.r)});
}
const averages=Object.fromEntries(['V3','V2'].map(engine=>[engine,[4,8,16].map(n=>{
  const subset=convergence.filter(r=>r.engine===engine&&r.group&&r.n===n);
  return subset.reduce((sum,r)=>sum+r.positionRmsM,0)/subset.length;
})]));
const average=averages.V3;
const get=(id,wet=false)=>summaries.find(r=>r.id===id&&r.wet===wet&&r.engine==='V3'&&r.substeps===4);
const launch=get('launch'), terminal=get('terminal'), recovery=get('recovery');
const gates={
  convergence:average[0]>average[1]&&average[1]>average[2]&&convergence.filter(r=>r.engine==='V3'&&r.group&&r.n===4).every(r=>r.positionRmsM<=1),
  straightEnvelope:launch.t100>=3&&launch.t100<=12&&launch.t200!==null&&launch.t200<=27
    && get('brake160').stopM>=45&&get('brake160').stopM<=150
    && terminal.finalKmh>=220&&terminal.finalKmh<=290&&Math.abs(terminal.terminalAx)<=0.1,
  recovery:Math.abs(recovery.finalBetaDeg)<=0.5*recovery.peakBetaDeg&&recovery.recoveryS>0,
  splitGrip:get('split-brake').splitTicks>0&&get('crossing',true).splitTicks>0
};

const repeat=runs.find(r=>r.id==='reversal'&&r.wet&&r.engine==='V3'&&r.substeps===4);
const tape={ schema:V3_IDENTITY.inputSchema,fingerprint:identity.fingerprint,wet:true,substeps:4,surface:'TARMAC',
  initial:cases.find(t=>t.id==='reversal').initial,commands:repeat.commands };
assert.deepEqual(await runTape(tape,identity),repeat.final);
assert.deepEqual(v3(cases.find(t=>t.id==='reversal'),true,4),repeat);
const proof={ tape,identity,sourceNames,stateSha256:await experimentDigest(repeat.final),state:repeat.final };
await writeFile(values.browserTape,JSON.stringify(proof),{flag:'wx'});
await writeFile(values.out,gzipSync(JSON.stringify({ identity,trackLengthM:interlagos.lengthM, runs, summaries, convergence, averages, gates })),{flag:'wx'});
console.log(JSON.stringify({ cases:runs.length, numericGates:gates,averages,fingerprint:identity.fingerprint }));

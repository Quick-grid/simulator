import { Session } from 'node:inspector/promises';
import { writeFile } from 'node:fs/promises';
import { V3_IDENTITY, V3_SURFACES } from '../src/physics/v3/parameters.js';
import { createVehicle, stepVehicle } from '../src/physics/v3/vehicle.js';
import { createV2Vehicle, stepV2, v2WheelLocations, beginV2Tick, advanceV2Substep, moveV2Pose, finishV2Tick } from '../src/physics/v2Vehicle.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { Car } from '../src/car.js';
import { state as game } from '../src/game.js';
import { seededRandom } from './benchmark_gt3_bots.js';

const grid=Array.from({length:46},(_,i)=>({xM:80*i-200,yM:0}));
const track=createV2TrackGeometry({id:'benchmark',points:grid,closed:false,leftM:12,rightM:12});
const material=(x,y)=>{
  const m=track.sample({xM:x,yM:y});
  return {id:m.id,longitudinal:m.frictionScale,lateral:m.frictionScale,wetScale:m.wetScale,rolling:m.rollingCoefficient};
};
const controls=Array.from({length:900},(_,i)=>({steer:0.06*Math.sin(i/13),throttle:0.18,brake:0}));
const substeps={V3:V3_IDENTITY.substeps,V2:8,V1:1};
function build(engine, count, kind, profileSurface=false) {
  let detectionMs=0, lookups=0;
  const clocked=(x,y)=>{
    const start=performance.now();
    const found=material(x,y);
    detectionMs+=performance.now()-start;
    lookups++;
    return found;
  };
  const selected=kind==='track' ? profileSurface ? clocked : material : ()=>V3_SURFACES.TARMAC;
  const v3=engine==='V3';
  const cars=Array.from({length:count},(_,i)=>v3 ? createVehicle({ x:5*i,y:i%3,forward:27 })
    : createV2Vehicle({ xM:5*i,yM:i%3,speedMps:27 },V2_CALIBRATED));
  function step(i) {
    const input=controls[i];
    for (const car of cars) {
      if (v3) stepVehicle(car,input,{sample:selected});
      else if (kind==='uniform') stepV2(car,input);
      else {
        const frame=beginV2Tick(input);
        for (let s=0;s<frame.substeps;s++) {
          advanceV2Substep(car,frame,v2WheelLocations(car).map(track.sample),false,true);
          moveV2Pose(car,frame.dt);
        }
        finishV2Tick(car,frame);
      }
    }
  }
  return {step,stats:()=>({detectionMs,lookups})};
}
function measure(engine,count,kind) {
  if (engine==='V1') return measureV1(count);
  const {step}=build(engine,count,kind);
  for (let i=0;i<300;i++) step(i);
  const timings=[];
  const cpu=process.cpuUsage();
  for (let i=300;i<900;i++) { const start=performance.now(); step(i); timings.push(performance.now()-start); }
  const elapsed=process.cpuUsage(cpu);
  return {engine,count,kind,timings,cpuMs:(elapsed.user+elapsed.system)/1000};
}
const straight=Array.from({length:1100},(_,i)=>({x:i-100,y:0,z:0,slope:0,angle:0,normalX:0,normalY:1,segmentLength:1,cumulativeDistance:i}));
function measureV1(count) {
  const saved={...game}, random=Math.random;
  try {
    Math.random=seededRandom(17);
    Object.assign(game,{trackPath:straight,totalTrackLength:straight.length,selectedTrackData:{trackWidth:2000},
      trackCondition:'dry',gameMode:'race',racePhase:'racing',isPaused:false,firstFinishedCar:true,
      totalLaps:999,keys:{},particles:[],skidMarks:[],floatingNotices:[],finishedCarsOrder:[]});
    let inputs;
    const cars=game.cars=Array.from({length:count},(_,i)=>{
      const car=new Car('#fff','V1 cost comparison',true,0);
      Object.assign(car,{x:5*i,y:i%3,angle:0,vx:27/60,vy:0,yawRate:0,pathIndex:100+5*i,gear:2,tyreTemp:92});
      car.brain.computeInputs=()=>inputs;
      return car;
    });
    function step(i) {
      inputs={steerInput:controls[i].steer,throttleInput:controls[i].throttle,brakeInput:0};
      for (const car of cars) car.update();
    }
    for (let i=0;i<300;i++) step(i);
    const timings=[],cpu=process.cpuUsage();
    for (let i=300;i<900;i++) { const start=performance.now(); step(i); timings.push(performance.now()-start); }
    const elapsed=process.cpuUsage(cpu);
    return {engine:'V1',count,kind:'uniform',timings,cpuMs:(elapsed.user+elapsed.system)/1000};
  } finally { Math.random=random; Object.assign(game,saved); }
}
const cells=[...['V3','V2'].flatMap(engine=>[1,10,20].flatMap(count=>['uniform','track'].map(kind=>[engine,count,kind]))),
  ...[1,10,20].map(count=>['V1',count,'uniform'])];
const raw=[];
for (let repeat=0;repeat<3;repeat++) for (const cell of (repeat%2 ? cells.slice().reverse() : cells)) raw.push({ repeat,...measure(...cell) });
const rows=cells.map(([engine,count,kind])=>{
  const samples=raw.filter(r=>r.engine===engine&&r.count===count&&r.kind===kind).flatMap(r=>r.timings).sort((a,b)=>a-b);
  const q=p=>samples[Math.ceil(p*samples.length)-1], median=q(0.5);
  return {engine,count,kind,p50Ms:median,p95Ms:q(0.95),medianVehicleSubstepUs:1000*median/(count*substeps[engine])};
});

const session=new Session();
session.connect();
const diagnostic=[];
try {
  for (const kind of ['uniform','track']) {
    const { step,stats }=build('V3',10,kind,true);
    for (let i=0;i<300;i++) step(i);
    const starting=stats();
    await session.post('HeapProfiler.startSampling',{ samplingInterval:16384,includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true });
    for (let i=300;i<900;i++) step(i);
    const {profile}=await session.post('HeapProfiler.stopSampling');
    const end=stats();
    diagnostic.push({kind,carCount:10,ticks:600,detected:end.lookups-starting.lookups,
      detectionMs:end.detectionMs-starting.detectionMs,
      sampledBytesPerTick:profile.samples.reduce((sum,s)=>sum+s.size,0)/600});
  }
} finally { session.disconnect(); }
await writeFile(process.argv[2],JSON.stringify({ node:process.version,rows,raw,diagnostic,
  budget:rows.find(r=>r.engine==='V3'&&r.kind==='track'&&r.count===10).p95Ms<=1
    && rows.find(r=>r.engine==='V3'&&r.kind==='track'&&r.count===20).p95Ms<=4 }),{flag:'wx'});

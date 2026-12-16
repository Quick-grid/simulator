import { Session } from 'node:inspector/promises';
import { writeFile } from 'node:fs/promises';
import { createVehicle,stepVehicle } from '../src/physics/v3/vehicle.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { gripReserve } from './gt3_v3_grip_reserve.js';

const points=Array.from({length:46},(_,i)=>({xM:80*i-200,yM:0}));
const track=createV2TrackGeometry({id:'benchmark',points,closed:false,leftM:12,rightM:12});
const controls=Array.from({length:900},(_,i)=>({steer:0.06*Math.sin(i/13),throttle:0.18,brake:0}));
const modes=['original','observed','reserve'];
function grid(count,mode,profile=false) {
  let surfaceMs=0,lookups=0,policyMs=0,calls=0;
  const cars=Array.from({length:count},(_,i)=>{
    const state=createVehicle({x:5*i,y:i%3,forward:27});
    const car={state,policy:mode==='reserve'?gripReserve.create():null,options:{}};
    car.options.sample=(x,y)=>{
      const start=profile?performance.now():0;
      const m=track.sample({xM:x,yM:y});
      const surface={id:m.id,longitudinal:m.frictionScale,lateral:m.frictionScale,wetScale:m.wetScale,rolling:m.rollingCoefficient};
      if (profile) {surfaceMs+=performance.now()-start;lookups++;}
      return surface;
    };
    if (mode!=='original') car.options.observe=o=>{car.observation=o;};
    return car;
  });
  function step(tick) {
    const command=controls[tick];
    for (const car of cars) {
      let input=command;
      if (car.policy) {
        const start=profile?performance.now():0;
        input=car.policy(car.state,command,car.observation);
        if (profile) {policyMs+=performance.now()-start;calls++;}
      }
      stepVehicle(car.state,input,car.options);
    }
  }
  return {step,stats:()=>({surfaceMs,lookups,policyMs,calls})};
}
function measure(count,mode) {
  const {step}=grid(count,mode);
  for (let i=0;i<300;i++) step(i);
  const samples=[];
  for (let i=300;i<900;i++) {const start=performance.now();step(i);samples.push(performance.now()-start);}
  return samples;
}
const conditions=[1,10,20].flatMap(count=>modes.map(mode=>({count,mode,samples:[]})));
for (let i=0;i<3;i++) for (const c of i%2?conditions.slice().reverse():conditions) c.samples.push(...measure(c.count,c.mode));
const timings=conditions.map(({count,mode,samples})=>{
  const a=samples.slice().sort((x,y)=>x-y),p50=a[Math.ceil(a.length*0.5)-1],p95=a[Math.ceil(a.length*0.95)-1];
  return {count,mode,p50,p95,vehicleSubstepUs:p50*1000/(count*4)};
});
const session=new Session(),diagnostic=[];
session.connect();
try {
  for (const mode of modes) {
    const trial=grid(10,mode,true);
    for (let i=0;i<300;i++) trial.step(i);
    const before=trial.stats();
    await session.post('HeapProfiler.startSampling',{samplingInterval:16384,includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true});
    for (let i=300;i<900;i++) trial.step(i);
    const {profile}=await session.post('HeapProfiler.stopSampling');
    const after=trial.stats();
    diagnostic.push({mode,...Object.fromEntries(Object.keys(after).map(key=>[key,after[key]-before[key]])),
      sampledBytesPerTick:profile.samples.reduce((sum,s)=>sum+s.size,0)/600});
  }
} finally {session.disconnect();}
const pass=timings.filter(r=>r.count>=10).every(r=>r.p95<=(r.count===10?1:4));
await writeFile(process.argv[2],JSON.stringify({node:process.version,timings,diagnostic,conditions,pass}),{flag:'wx'});

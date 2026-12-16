import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { V3_PARAMETERS as p, V3_SURFACES as m } from '../src/physics/v3/parameters.js';
import { createVehicle, stepVehicle } from '../src/physics/v3/vehicle.js';
import { experimentDigest, experimentIdentity } from '../src/physics/v3/experiment.js';
import { solveContact } from '../src/physics/v3/tire.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';

const { values }=parseArgs({options:{
  prior:{type:'string'}, protocol:{type:'string'}, out:{type:'string'}, prototype:{type:'string'}
}});
const previous=JSON.parse(gunzipSync(await readFile(values.prior)));
const protocol=JSON.parse(await readFile(values.protocol,'utf8'));
const sourceNames=['experiment.js','parameters.js','tire.js','vehicle.js'];
const texts=await Promise.all(sourceNames.map(async name=>[name,await readFile(new URL('../src/physics/v3/'+name, import.meta.url),'utf8')]));
const identity=await experimentIdentity(await experimentDigest(texts));
assert.equal(identity.fingerprint,protocol.historicalFingerprint);
assert.equal(previous.identity.fingerprint,identity.fingerprint);
const prototypeUrl=values.prototype&&new URL(values.prototype,import.meta.url);
const variant=prototypeUrl ? (await import(prototypeUrl.href)).gripReserve : null;
const experimental=variant ? {
  ...variant.identity, parent:identity.fingerprint,
  sourceSha256:await experimentDigest(await readFile(prototypeUrl,'utf8')), supportsTraining:false
} : null;
if (experimental) experimental.fingerprint=await experimentDigest(experimental);
const events=protocol.events, limits=protocol.tolerances, HZ=protocol.tickHz;
const deg=180/Math.PI;
const clip=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const command=(steer=0,throttle=0,brake=0)=>({steer,throttle,brake});
const striped=createV2TrackGeometry({id:'v3-pad',points:[{xM:-500,yM:0},{xM:1000,yM:0}],closed:false,
  leftM:6,rightM:6,bands:[{material:'KERB',widthM:1.6}]});
const strip=(x,y)=>{
  const s=striped.sample({xM:x,yM:y});
  return {id:s.id,longitudinal:s.frictionScale,lateral:s.frictionScale,wetScale:s.wetScale,rolling:s.rollingCoefficient};
};
const split=(side,factor)=>(_x,y)=>side*y>0 ? m.TARMAC
  : {id:'LOW',longitudinal:factor,lateral:factor,wetScale:m.TARMAC.wetScale,rolling:m.TARMAC.rolling};
const originalCases=[
  {id:'power-turn',initial:{forward:14},ticks:240,drive:t=>command(t<30 ? 0 : 0.27,t<95 ? 0.18 : 1)},
  {id:'split-brake',initial:{y:6,forward:27},ticks:240,drive:t=>command(0,0,t>=20 ? 0.65 : 0),sample:strip}
];
const out={identity,experimental,baselineExact:[],runs:[],convergence:[],grid:[]};

function simulate(fixture,{wet=false,n=4,mode='historical'}={}) {
  const {id,initial,ticks,drive,sample}=fixture;
  const state=createVehicle(initial), rows=[], first={}, interventions={count:0,throttle:0,brake:0};
  const lockedTicks=[0,0,0,0], saturationTicks=[0,0,0,0], axleImpulses=[0,0,0,0];
  const contact={energyGainJ:0, loadErrorN:0, momentumErrorNs:0, yawErrorNms:0, ellipse:0};
  const policy=mode==='reserve' ? variant.create() : null;
  let observation, pathM=0, brakingStartM=null, brakingDistanceM=null, decelMin=0;
  for (let tick=0;tick<ticks;tick++) {
    const original=drive(tick,state);
    let applied=original;
    if (mode==='lower-demand') applied={...original,throttle:Math.min(original.throttle,0.45),brake:Math.min(original.brake,0.35)};
    if (mode==='memory-reset') { state.loadAx=0; state.loadAy=0; }
    if (policy) applied=policy(state,original,observation);
    interventions.count+=Number(applied.throttle!==original.throttle||applied.brake!==original.brake);
    interventions.throttle+=original.throttle-applied.throttle;
    interventions.brake+=original.brake-applied.brake;
    const x0=state.x,y0=state.y;
    stepVehicle(state,applied,{wet,substeps:n,sample:mode==='uniform' ? undefined : sample,observe:s=>{
      observation=s;
      const time=(tick+(s.substep+1)/n)/HZ;
      contact.energyGainJ=Math.max(contact.energyGainJ,s.energyAfter-s.contactEnergyBefore);
      contact.loadErrorN=Math.max(contact.loadErrorN,Math.abs(s.contacts.reduce((a,b)=>a+b.normalN,0)-p.massKg*p.gravityMps2-s.downforceN));
      contact.momentumErrorNs=Math.max(contact.momentumErrorNs,Math.hypot(s.totalJx-p.massKg*(state.vx-s.vxBefore),s.totalJy-p.massKg*(state.vy-s.vyBefore)));
      contact.yawErrorNms=Math.max(contact.yawErrorNms,Math.abs(s.yawImpulse-p.yawInertiaKgM2*(state.yawRate-s.yawRateBefore)));
      const speed=Math.hypot(state.vx,state.vy), beta=Math.abs(wrap(Math.atan2(state.vy,state.vx)-state.yaw))*deg;
      if (speed>=events.minSpeedMps) {
        if (beta>=events.sideslipDeg) first.sideslip??=time;
        if (beta>=events.spinDeg) first.spin??=time;
      }
      decelMin=Math.min(decelMin,s.ax);
      for (const [i,t] of s.contacts.entries()) {
        contact.ellipse=Math.max(contact.ellipse,t.utilization);
        axleImpulses[i]+=t.jx;
        if (t.utilization>=events.saturation) first[i<2?'frontSaturation':'rearSaturation']??=time;
        if (applied.brake>0&&speed>=events.minSpeedMps&&Math.abs(state.omega[i])<events.lockedOmegaRadS) first.lock??=time;
      }
    }});
    pathM+=Math.hypot(state.x-x0,state.y-y0);
    if (original.brake>0&&brakingStartM===null) brakingStartM=pathM-Math.hypot(state.x-x0,state.y-y0);
    const speed=Math.hypot(state.vx,state.vy);
    if (brakingStartM!==null&&speed<0.5&&brakingDistanceM===null) brakingDistanceM=pathM-brakingStartM;
    const {contacts,ax,ay,yawImpulse,dt,energyAfter}=observation;
    const forces=contacts.map((q,i)=>{
      saturationTicks[i]+=Number(q.utilization>=events.saturation);
      lockedTicks[i]+=Number(applied.brake>0&&speed>=events.minSpeedMps&&Math.abs(state.omega[i])<events.lockedOmegaRadS);
      return {fx:q.forceX,fy:q.forceY,load:q.normalN,slipRatio:q.slipRatio,slipAngleRad:q.slipAngleRad,use:q.utilization,surface:q.surface,
        capX:q.capX,capY:q.capY,bodyJx:q.bodyJx,bodyJy:q.bodyJy};
    });
    rows.push({x:state.x,y:state.y,yaw:state.yaw,r:state.yawRate,speed,
      beta:speed>0.5?wrap(Math.atan2(state.vy,state.vx)-state.yaw):0,
      ax,ay,moment:yawImpulse/dt,energy:energyAfter,forces,steer:state.steerRad,
      omega:state.omega.slice(), loadAx:state.loadAx,loadAy:state.loadAy,
      vx:state.vx,vy:state.vy, original,applied});
  }
  assert(contact.energyGainJ<=limits.energyJ&&contact.loadErrorN<=limits.loadN&&contact.momentumErrorNs<=limits.impulseNs
    &&contact.yawErrorNms<=limits.impulseNs&&contact.ellipse<=1+limits.ellipse);
  assert(rows.every(r=>[r.x,r.y,r.yaw,r.r,r.speed,r.beta,r.energy].every(Number.isFinite)));
  const final=rows.at(-1), peak=rows.reduce((best,r,i)=>r.speed>=events.minSpeedMps&&Math.abs(r.beta)>Math.abs(rows[best].beta)?i:best,0);
  const recovered=first.sideslip===undefined ? -1 : rows.findIndex((r,i)=>i>peak&&i+events.recoveryTicks<=rows.length
    &&rows.slice(i,i+events.recoveryTicks).every(q=>q.speed>=events.minSpeedMps&&Math.abs(q.beta)*deg<=events.recoveryDeg));
  const summary={id,wet,n,mode,first,contact,axleImpulses,lockedTicks,saturationTicks,interventions,brakingDistanceM,decelMin,
    peakBeta:Math.abs(rows[peak].beta)*deg,peakYaw:Math.max(...rows.map(r=>Math.abs(r.r))),peakMoment:Math.max(...rows.map(r=>Math.abs(r.moment))),
    peakAy:Math.max(...rows.map(r=>Math.abs(r.ay))),exitKmh:final.speed*3.6,pathM,recoveryS:recovered<0?null:(recovered-peak)/HZ,
    maxLateralM:Math.max(...rows.map(r=>Math.abs(r.y-(initial.y??0)))),
    rmsRadiusM:fixture.radius ? Math.sqrt(rows.reduce((sum,r)=>sum+(Math.hypot(r.x,fixture.radius-r.y)-fixture.radius)**2,0)/rows.length) : null};
  return {summary,rows,final:state};
}
function record(fixture,opts,keep=false) {
  const run=simulate(fixture,opts);
  out.runs.push(keep ? run : {summary:run.summary});
  return run;
}
function mirror(a,b) {
  let error=0;
  for (const [i,q] of a.rows.entries()) {
    const r=b.rows[i];
    const z=[q.x-r.x,q.y+r.y,q.r+r.r,q.yaw+r.yaw,q.speed-r.speed,q.beta+r.beta,q.moment+r.moment];
    for (let i=0;i<4;i++) {
      const l=q.forces[i], f=r.forces[i^1];
      z.push(l.fx-f.fx,l.fy+f.fy,l.load-f.load);
    }
    error=Math.max(error,...z.map(Math.abs));
  }
  return error;
}

for (const fixture of originalCases) for (const wet of [false,true]) {
  const run=record(fixture,{wet},true);
  const old=previous.runs.find(q=>q.engine==='V3'&&q.id===fixture.id&&q.wet===wet&&q.substeps===4);
  assert.deepEqual(run.final,old.final);
  for (const [i,r] of run.rows.entries()) {
    const {omega,loadAx,loadAy,vx,vy,original,applied,...comparable}=r;
    assert.deepEqual({...comparable,forces:r.forces.map(({capX,capY,bodyJx,bodyJy,...t})=>t)},old.rows[i]);
    assert.deepEqual(original,old.commands[i]);
  }
  out.baselineExact.push({id:fixture.id,wet,ticks:run.rows.length});
  for (const mode of ['lower-demand','memory-reset',...(fixture.sample?['uniform']:[]),...(variant?['reserve']:[])]) {
    record(fixture,{wet,mode},true);
  }
}

const circle=(speed,radius,pedal)=>{
  const drive=(t,s)=>{
    const tang=Math.atan2(s.x,radius-s.y);
    const steer=(Math.atan(p.wheelbaseM/radius)+0.38*wrap(tang-s.yaw)+0.006*(Math.hypot(s.x,radius-s.y)-radius))/p.maxSteerRad;
    const speedError=speed-Math.hypot(s.vx,s.vy);
    const cruise=clip(0.08+0.22*speedError,0,0.4);
    const demand=t<90 ? cruise : pedal==='coast' ? 0 : pedal==='ramp' ? 0.12+0.68*clip((t-90)/105)
      : pedal==='release' ? t<135 ? 0.78 : 0 : 1;
    return command(clip(steer,-0.65,0.65),demand);
  };
  return {id:`corner-${speed}-${pedal}`,initial:{forward:speed},ticks:240,drive,radius};
};
const modes=variant ? ['historical','reserve'] : ['historical'];
for (const mode of modes) for (const wet of [false,true]) {
  for (const [i,speed] of protocol.validation.cornerSpeedMps.entries()) {
    for (const pedal of ['coast','ramp','step','release']) {
      const fixture=circle(speed,protocol.validation.cornerRadiiM[i],pedal);
      record(fixture,{wet,mode},speed===23&&['step','release'].includes(pedal));
    }
  }
  for (const speed of protocol.validation.splitSpeedsMps) for (const factor of protocol.validation.splitWeakSideFactors) {
    for (const brake of protocol.validation.brakeCommands) for (const curvature of [0,0.075]) {
      const pair=[1,-1].map(side=>{
        const fixture={id:`split-${speed}-${factor}-${brake}-${curvature ? 'curve':'straight'}-${side}`,
          initial:{forward:speed},ticks:480,sample:split(side,factor),drive:t=>command(curvature*side,0,t>=20 ? brake : 0)};
        return record(fixture,{wet,mode},speed===42&&factor===0.62&&brake===0.65&&curvature===0.075);
      });
      const error=mirror(...pair);
      assert(error<=limits.mirror,`split mirror residual ${error}`);
      if (error>(out.maxMirrorError??0)) out.maxMirrorError=error;
    }
  }
  record({id:'crossing-brake',initial:{forward:24,yaw:0.18},ticks:360,sample:strip,
    drive:t=>command(0,0,t>=95?0.55:0)},{wet,mode},true);
}

function replayFixture(run) {
  const preset={
    coast:{forward:48},step:{forward:27},reversal:{forward:27},'power-turn':{forward:14},
    crossing:{y:1,forward:27,yaw:0.37},'split-brake':{y:6,forward:27},'trail-brake':{forward:33},
    recovery:{forward:24,lateral:5.5,yawRate:0.72},'crossing-slow':{y:2,forward:12,yaw:0.44}
  };
  return {id:run.id,initial:preset[run.id],ticks:run.rows.length,drive:t=>run.commands[t],
    sample:['crossing','crossing-slow','split-brake'].includes(run.id) ? strip : undefined};
}
const saved=previous.runs.filter(r=>r.engine==='V3'&&r.substeps===4&&['coast','step','reversal','power-turn','crossing','split-brake','trail-brake','recovery','crossing-slow'].includes(r.id));
const rms=(a,b,f)=>Math.sqrt(a.reduce((sum,q,i)=>sum+f(q,b[i])**2,0)/a.length);
for (const old of saved) for (const mode of modes) {
  const fixture=replayFixture(old), wet=old.wet;
  const runs=protocol.substeps.map(n=>simulate(fixture,{wet,mode,n}));
  const fine=runs.at(-1);
  for (const r of runs.slice(0,-1)) {
    out.convergence.push({id:old.id,wet,mode,n:r.summary.n,position:rms(r.rows,fine.rows,(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)),
      orientation:rms(r.rows,fine.rows,(a,b)=>wrap(a.yaw-b.yaw)),yaw:rms(r.rows,fine.rows,(a,b)=>a.r-b.r),
      longitudinal:rms(r.rows,fine.rows,(a,b)=>Math.cos(a.yaw)*a.vx+Math.sin(a.yaw)*a.vy-Math.cos(b.yaw)*b.vx-Math.sin(b.yaw)*b.vy),
      lateral:rms(r.rows,fine.rows,(a,b)=>-Math.sin(a.yaw)*a.vx+Math.cos(a.yaw)*a.vy+Math.sin(b.yaw)*b.vx-Math.cos(b.yaw)*b.vy),
      force:rms(r.rows,fine.rows,(a,b)=>Math.hypot(...a.forces.flatMap((q,i)=>[q.fx-b.forces[i].fx,q.fy-b.forces[i].fy]))),
      energy:rms(r.rows,fine.rows,(a,b)=>a.energy-b.energy),impulse:Math.hypot(...r.summary.axleImpulses.map((j,i)=>j-fine.summary.axleImpulses[i])),
      surfaceMismatchTicks:r.rows.filter((q,i)=>q.forces.some((t,j)=>t.surface!==fine.rows[i].forces[j].surface)).length});
  }
}
const cohort=new Set(['coast','step','reversal','power-turn','crossing']);
out.convergenceGates=Object.fromEntries(modes.map(mode=>{
  const rows=out.convergence.filter(r=>r.mode===mode&&cohort.has(r.id));
  const avg=[4,8,16].map(n=>{const selected=rows.filter(r=>r.n===n);return selected.reduce((s,r)=>s+r.position,0)/selected.length;});
  return [mode,{ avg,pass:avg[0]>avg[1]&&avg[1]>avg[2]&&rows.filter(r=>r.n===4).every(r=>r.position<=limits.maxHistoricalGroupRmsM) }];
}));
for (const wet of [false,true]) for (const material of Object.values(m)) for (const load of [1600,3200,4800,6400]) {
  for (const n of [4,32]) for (let k=0;k<=24;k++) for (let a=0;a<=30;a++) {
    const u=24,speed=Math.hypot(u,p.slipSpeedFloorMps),kappa=k/100,alpha=a/deg,dt=1/(HZ*n);
    const q=solveContact({u,v:Math.tan(alpha)*speed,omega:(u+kappa*speed)/p.wheelRadiusM,
      loadN:load,material,wet,dt,leverLong:0.835,leverLat:1.4});
    out.grid.push([material.id,wet,load,n,kappa,a,q.jx/dt,q.jy/dt,q.capX,q.capY,q.utilization]);
  }
}
assert(out.runs.length+saved.length*modes.length*protocol.substeps.length<=protocol.maxDynamicRuns);
await writeFile(values.out,gzipSync(JSON.stringify(out)),{flag:'wx'});
console.log(JSON.stringify({baselineExact:out.baselineExact,runs:out.runs.length,experimental,convergence:out.convergenceGates,maxMirrorError:out.maxMirrorError}));

import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createVehicle,stepVehicle } from '../src/physics/v3/vehicle.js';
import { experimentDigest,experimentIdentity,runTape } from '../src/physics/v3/experiment.js';
import { gripReserve } from './gt3_v3_grip_reserve.js';

const [fixture,out]=process.argv.slice(2);
const proof=JSON.parse(await readFile(fixture,'utf8'));
const probeText=await readFile(new URL('./gt3_v3_grip_reserve.js',import.meta.url),'utf8');
const trace=(proof,core,policy)=>{
  // Numeric functions evaluated on the fixture arguments and at the first
  // tick. Capture exact values without changing Math or the simulation.
  const dt=1/(60*proof.tape.substeps);
  const math={sin:Math.sin(0.36),cos:Math.cos(0.36),expm1:Math.expm1(-dt/0.075),
    hypot:Math.hypot(27,1.5),power:(3200/3191)**0.9,atan2:Math.atan2(0.1,27)};
  const state=core.createVehicle(proof.tape.initial), rows=[];
  let observation;
  for (const input of proof.tape.commands) {
    const applied=policy?policy(state,input,observation):input;
    core.stepVehicle(state,applied,{wet:proof.tape.wet,substeps:proof.tape.substeps,observe:o=>{observation=o;}});
    rows.push({state:{...state,omega:state.omega.slice()},contact:observation.contacts,applied});
  }
  return {math,rows};
};
const core={createVehicle,stepVehicle};
const node=trace(proof,core,null), nodeProbe=trace(proof,core,gripReserve.create());
const activeProof={...proof,tape:{...proof.tape,initial:{forward:14},
  commands:Array.from({length:240},(_,tick)=>({steer:tick<30?0:0.27,throttle:tick<95?0.18:1,brake:0}))}};
const nodeActive=trace(activeProof,core,gripReserve.create());
assert.deepEqual(node,trace(proof,core,null));
assert.deepEqual(nodeProbe,trace(proof,core,gripReserve.create()));
assert.deepEqual(nodeActive,trace(activeProof,core,gripReserve.create()));
assert(nodeActive.rows.some(r=>r.applied.throttle<0.99));
assert.deepEqual(node.rows.at(-1).state,await runTape(proof.tape,await experimentIdentity(proof.identity.sourceSha256)));
const browser=await chromium.launch({channel:'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
try {
  const page=await browser.newPage();
  const url='http://127.0.0.1:5192/__v3_grip_runtime';
  await page.route(url,route=>route.fulfill({body:'<!doctype html><title>V3 runtime</title>',contentType:'text/html'}));
  await page.goto(url);
  const result=await page.evaluate(async ({proof,activeProof,traceText})=>{
    const core=await import('/src/physics/v3/vehicle.js');
    const exp=await import('/src/physics/v3/experiment.js');
    const {gripReserve}=await import('/scripts/gt3_v3_grip_reserve.js');
    const raw=await Promise.all(proof.sourceNames.map(async name=>[name,(await import('/src/physics/v3/'+name+'?raw')).default]));
    const text=(await import('/scripts/gt3_v3_grip_reserve.js?raw')).default;
    const identity=await exp.experimentIdentity(await exp.experimentDigest(raw));
    const probe={...gripReserve.identity,parent:identity.fingerprint,sourceSha256:await exp.experimentDigest(text),supportsTraining:false};
    const trace=new Function('return ('+traceText+')')();
    const baseline=trace(proof,core,null), experimental=trace(proof,core,gripReserve.create());
    const active=trace(activeProof,core,gripReserve.create());
    return {identity:identity.fingerprint,probe:await exp.experimentDigest(probe),probeSource:probe.sourceSha256,baseline,experimental,active,
      historicalRepeat:JSON.stringify(baseline)===JSON.stringify(trace(proof,core,null)),
      experimentalRepeat:JSON.stringify(experimental)===JSON.stringify(trace(proof,core,gripReserve.create())),
      activeRepeat:JSON.stringify(active)===JSON.stringify(trace(activeProof,core,gripReserve.create()))};
  },{proof,activeProof,traceText:trace.toString()});
  assert.equal(result.identity,proof.identity.fingerprint);
  assert.equal(result.probeSource,await experimentDigest(probeText));
  assert(result.historicalRepeat&&result.experimentalRepeat&&result.activeRepeat);
  const compare=(a,b)=>{
    const firstTick=a.rows.findIndex((r,i)=>JSON.stringify(r.state)!==JSON.stringify(b.rows[i].state));
    const left=firstTick>=0?a.rows[firstTick].state:null,right=firstTick>=0?b.rows[firstTick].state:null;
    const fields=left?Object.keys(left).filter(key=>JSON.stringify(left[key])!==JSON.stringify(right[key]))
      .map(key=>({key,node:left[key],chrome:right[key]})):[];
    const firstObservation=a.rows.findIndex((r,i)=>JSON.stringify(r.contact)!==JSON.stringify(b.rows[i].contact));
    const contactFields=firstObservation<0?[]:a.rows[firstObservation].contact.flatMap((t,i)=>Object.keys(t)
      .filter(key=>t[key]!==b.rows[firstObservation].contact[i][key])
      .map(key=>({wheel:i,key,node:t[key],chrome:b.rows[firstObservation].contact[i][key]})));
    return {firstStateTick:firstTick<0?null:firstTick+1,fields,firstObservationTick:firstObservation<0?null:firstObservation+1,
      contactFields,
      maxPositionM:Math.max(...a.rows.map((r,i)=>Math.hypot(r.state.x-b.rows[i].state.x,r.state.y-b.rows[i].state.y)))};
  };
  const {baseline,experimental,active,...meta}=result;
  const summary={...meta,chrome:browser.version(),node:process.version,
    baseline:compare(node,baseline),experimental:compare(nodeProbe,experimental),active:compare(nodeActive,active),
    activeInterventions:nodeActive.rows.filter((r,i)=>r.applied.throttle<activeProof.tape.commands[i].throttle).length,
    math:{node:node.math,chrome:baseline.math}};
  await writeFile(out,JSON.stringify(summary,null,2),{flag:'wx'});
  console.log(JSON.stringify(summary));
} finally { await browser.close(); }

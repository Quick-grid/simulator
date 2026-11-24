import { stableSerialize } from '../ml/lineage/baselineManifest.js';

// Validation-only contract. Never feeds rounded/tolerated values into physics,
// never replaces the historical raw state hash, and is unrelated to human V3.
export const REPLAY_CONTRACT = 'gt3-v2-browser-replay-1';
export const REPLAY_TOLERANCES = Object.freeze({positionM:1e-5,velocityMps:1e-5,angleRad:1e-8,
  angularVelocityRadS:1e-6,wheelAngularVelocityRadS:1e-4,normalizedState:1e-8,
  accelerationMps2:1e-5,progressM:1e-5,finishSeconds:1e-5,impulseNs:.001});
export async function replayDigest(value) {
  const data=new TextEncoder().encode(stableSerialize(value));
  return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
}
function validateMetadata(context,environment) {
  if(context?.physicsHz!==60||context?.substeps!==8)throw Error('Invalid replay timestep');
  for(const key of ['sourceSha256','calibrationSha256','scenarioSha256'])
    if(!/^[a-f0-9]{64}$/.test(context[key]))throw Error(`Missing replay identity: ${key}`);
  for(const key of ['runtime','version','engine','platform','mathProbeSha256'])
    if(typeof environment?.[key]!=='string'||!environment[key])throw Error(`Missing replay environment: ${key}`);
  if(!/^[a-f0-9]{64}$/.test(environment.mathProbeSha256))throw Error('Invalid replay Math probe');
}
export async function createReplayEnvelope(record,{context,environment}) {
  validateMetadata(context,environment);
  if(!Number.isInteger(record.tick)||record.tick<0||record.snapshot?.ticks!==record.tick)throw Error('Invalid replay tick');
  const rawHash=await replayDigest(record.state);
  if(rawHash!==record.hash)throw Error('Raw replay hash mismatch');
  return structuredClone({contract:REPLAY_CONTRACT,context,environment,tick:record.tick,rawHash,state:record.state,
    outcome:{drivers:record.snapshot.drivers,metrics:record.snapshot.metrics,contacts:record.snapshot.contacts??null}});
}
const unitTolerance=path=>{
  if(/\.contacts\.\d+\.normal\.\d+$/.test(path)||/\.utilization\.\d+$/.test(path))return REPLAY_TOLERANCES.normalizedState;
  if(/\.contacts\.\d+\.points\.\d+\.(x|y)$/.test(path))return REPLAY_TOLERANCES.positionM;
  if(/\.velocityChanges\.\d+\.[01]$/.test(path))return REPLAY_TOLERANCES.velocityMps;
  if(/\.velocityChanges\.\d+\.2$/.test(path))return REPLAY_TOLERANCES.angularVelocityRadS;
  if(/\.physical\.wheelRadS\.\d+$/.test(path))return REPLAY_TOLERANCES.wheelAngularVelocityRadS;
  if(/\.physical\.(lateralSlip|absScale)\.\d+$/.test(path)||/\.physical\.brakePressure$/.test(path))return REPLAY_TOLERANCES.normalizedState;
  const key=path.split('.').at(-1);
  if(key==='progressM'||key==='lastProgressM')return REPLAY_TOLERANCES.progressM;
  if(/Mps2$/.test(key))return REPLAY_TOLERANCES.accelerationMps2;
  if(/Mps$/.test(key))return REPLAY_TOLERANCES.velocityMps;
  if(/RadS$/.test(key))return REPLAY_TOLERANCES.angularVelocityRadS;
  if(/Rad$/.test(key))return REPLAY_TOLERANCES.angleRad;
  if(/Ns$/.test(key))return REPLAY_TOLERANCES.impulseNs;
  if(/M$/.test(key))return REPLAY_TOLERANCES.positionM;
  if(/Seconds$/.test(key)||key==='shiftRemainingS'||key==='timeS'||/\.(laps|sectors)\.\d+$/.test(path))return REPLAY_TOLERANCES.finishSeconds;
  if(key==='crossing')return REPLAY_TOLERANCES.finishSeconds*60;
  // Unknown fields and all counters/ticks remain exact, including new fields.
  return 0;
};
export async function compareReplayEnvelopes(a,b) {
  for(const e of [a,b]){
    if(e.contract!==REPLAY_CONTRACT)throw Error('Unsupported replay contract');
    validateMetadata(e.context,e.environment);
    if(await replayDigest(e.state)!==e.rawHash)throw Error('Corrupted raw replay state');
  }
  if(stableSerialize(a.context)!==stableSerialize(b.context)||a.tick!==b.tick)
    return {passed:false,mode:'incompatible-context',rawHashEqual:a.rawHash===b.rawHash};
  const sameEnvironment=stableSerialize(a.environment)===stableSerialize(b.environment);
  const failures=[],advisoryDifferences=[],maxima={};
  const walk=(x,y,path)=>{
    if(typeof x==='number'&&!Number.isFinite(x)||typeof y==='number'&&!Number.isFinite(y)){
      failures.push({path,reason:'nonfinite'});return;
    }
    if(Object.is(x,y))return;
    if(typeof x==='number'&&typeof y==='number') {
      if(!Number.isFinite(x)||!Number.isFinite(y)){failures.push({path,reason:'nonfinite'});return;}
      const delta=Math.abs(x-y);
      // TTC is ill-conditioned at zero closing speed. Preserve and report it;
      // compare the actual speed/gap/decision and physical state separately.
      if(!sameEnvironment&&path.endsWith('.plan.risk.timeToConflictS')){advisoryDifferences.push({path,left:x,right:y,delta});return;}
      const tolerance=sameEnvironment?0:unitTolerance(path);
      const group=path.includes('.physical.')?'physical':path.includes('.plan.')?'planner':'outcome';
      maxima[group]=Math.max(maxima[group]??0,delta);
      if(delta>tolerance)failures.push({path,left:x,right:y,delta,tolerance});
      return;
    }
    if(x&&y&&typeof x==='object'&&typeof y==='object'&&Array.isArray(x)===Array.isArray(y)){
      const left=Object.keys(x).sort(),right=Object.keys(y).sort();
      if(stableSerialize(left)!==stableSerialize(right)){failures.push({path,reason:'shape'});return;}
      for(const key of left)walk(x[key],y[key],path+'.'+key);
    }else failures.push({path,left:x,right:y,reason:'discrete'});
  };
  walk(a.state,b.state,'state');walk(a.outcome,b.outcome,'outcome');
  const rawHashEqual=a.rawHash===b.rawHash;
  return {passed:failures.length===0&&(!sameEnvironment||rawHashEqual),mode:sameEnvironment?'exact-same-environment':'bounded-cross-environment',
    rawHashEqual,failures,advisoryDifferences,maxima};
}

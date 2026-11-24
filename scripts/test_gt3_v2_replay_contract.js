import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { replayLab } from '../src/lab/replay.js';
import { road } from './gt3_v2_race_fixtures.js';
import { createReplayEnvelope,compareReplayEnvelopes,replayDigest,REPLAY_TOLERANCES } from '../src/lab/replayContract.js';
const sha='a'.repeat(64),context={physicsHz:60,substeps:8,sourceSha256:sha,calibrationSha256:sha,scenarioSha256:sha};
const environment={runtime:'Node',version:process.version,engine:process.versions.v8,platform:process.platform,mathProbeSha256:sha};
const [record]=await replayLab({descriptor:road({id:'replay-contract-test',width:30}).descriptor,entrants:[{id:'01',sM:20,speedMps:10}],checkpoints:[60]});
const envelope=()=>createReplayEnvelope(record,{context,environment});
const cross=async()=>{const b=await envelope();b.environment.runtime='Chrome';return b;};
const rehash=async b=>{b.rawHash=await replayDigest(b.state);return b;};
test('the followup tolerances equal the preregistered validation contract',async()=>{
  const criteria=JSON.parse(await readFile(new URL('../docs/gt3_physics_v2_phase_3_6_followup_criteria.json',import.meta.url)));
  assert.deepEqual(REPLAY_TOLERANCES,criteria.crossEnvironmentTolerances);
});
test('collecting detailed diagnostics does not change the raw physical replay',async()=>{
  const [d]=await replayLab({descriptor:road({id:'replay-contract-test',width:30}).descriptor,
    entrants:[{id:'01',sM:20,speedMps:10}],checkpoints:[60],diagnostics:true,profiling:true});
  assert.equal(d.hash,record.hash);assert(d.snapshot.drivers[0].samples.length>0);
});
test('same-environment replay remains exact and observer envelopes are isolated',async()=>{
  const a=await envelope(),b=await envelope();assert((await compareReplayEnvelopes(a,b)).passed);
  b.state.state[0].physical.xM+=1e-9;await rehash(b);assert(!(await compareReplayEnvelopes(a,b)).passed);
  assert.equal(record.state.state[0].physical.xM,a.state.state[0].physical.xM);
});
test('cross-engine physical equivalence never hides raw hash differences',async()=>{
  const a=await envelope(),b=await cross();b.state.state[0].physical.xM+=1e-9;await rehash(b);
  const r=await compareReplayEnvelopes(a,b);assert(r.passed);assert.equal(r.rawHashEqual,false);
  b.state.state[0].physical.xM+=1e-3;await rehash(b);assert(!(await compareReplayEnvelopes(a,b)).passed);
});
test('physics/source/scenario identity mismatch cannot qualify',async()=>{
  const a=await envelope(),b=await cross();b.context.scenarioSha256='b'.repeat(64);
  assert.equal((await compareReplayEnvelopes(a,b)).mode,'incompatible-context');
});
test('discrete tactics, incidents and new unknown numeric fields must match exactly',async()=>{
  for(const mutate of [b=>b.state.state[0].gate++,b=>b.state.state[0].plan.state='abort',b=>b.outcome.metrics.contacts++,
    b=>{b.state.state[0].physical.newField=1;}]){
    const a=await envelope(),b=await cross();mutate(b);await rehash(b);assert(!(await compareReplayEnvelopes(a,b)).passed);
  }
});
test('corrupted state or missing environment cannot be accepted',async()=>{
  const a=await envelope(),b=await cross();b.state.state[0].physical.xM++;
  await assert.rejects(compareReplayEnvelopes(a,b),/Corrupted/);
  await assert.rejects(createReplayEnvelope(record,{context,environment:{}}),/environment/);
});
test('even matching nonfinite physical values are rejected',async()=>{
  const a=await envelope(),b=await cross();a.state.state[0].physical.xM=NaN;b.state.state[0].physical.xM=NaN;
  await rehash(a);await rehash(b);assert(!(await compareReplayEnvelopes(a,b)).passed);
});

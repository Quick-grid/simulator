import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {laboratory} from '../server.mjs';
const evidence=JSON.parse(readFileSync('docs/gt3_physics_v3_phase_4_7_2_evidence.json','utf8'));
const sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
for(const [file,digest] of Object.entries(evidence.files))assert.equal(sha(file),digest,file);
const lab=await laboratory();
try{assert.deepEqual(lab.identity,evidence.identity)}finally{await lab.close()}
assert.equal(evidence.status.DEFAULT_PHYSICS,'V1');
assert.equal(evidence.status.V3_LEVEL_B,'BLOCKED');
assert.equal(evidence.status.V3_COMPLEMENTARY_PERFORMANCE_GATE,'NOT_AUTHORIZED');
assert(evidence.driving.brakes.every(b=>b.split!==b.pass));
assert.equal(evidence.driving.trials[0].hash,evidence.driving.trials.at(-1).hash);
assert.equal(evidence.raf.missing.length,0);
for(const row of Object.values(evidence.raf.scenarios)){
 assert.equal(row.windows.length,3);
 assert(row.raf.p95>16.7);
}
assert(evidence.race.players.every(p=>p.lap.valid));
assert.equal(evidence.replay.reduce((n,x)=>n+x.checks,0),39266);
assert(evidence.network.every(x=>x.diff===0&&x.age95<=300&&x.ageAtPoll95<=300));
assert.equal(evidence.race.mismatches,0);
assert.equal(evidence.regressions.v1Sha256,'9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3');
console.log('Verified',Object.keys(evidence.files).length,'file hashes and 4.7.2 summary invariants');

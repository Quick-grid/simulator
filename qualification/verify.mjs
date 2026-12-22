import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const file='docs/gt3_physics_v3_phase_4_7_1_evidence.json';
const root='.harness/logs/phase-4-7-1/';
const json=f=>JSON.parse(readFileSync(f,'utf8'));
const sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
const evidence=json(file),continuity=json(root+'continuity.json');
assert.equal(sha(file),continuity.evidenceSha256);
for(const [path,expected] of Object.entries(evidence.files))assert.equal(sha(path),expected,path);
assert.equal(sha(root+'v1-historical.json'),'9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3');
assert.equal(evidence.status.V3_LEVEL_B,'BLOCKED');
assert.equal(evidence.priorManifest.observed,null);
for(const item of Object.values(evidence.controls)){
 assert.equal(item.windows.length,3);assert(item.trace.foreground&&!item.trace.end.dataLossOccurred);
 const intervals=item.windows.flatMap(([key])=>json(root+key+'.json').raw.rows.map(r=>r.intervalMs)).sort((a,b)=>a-b);
 assert.equal(item.raf.p95,intervals[Math.floor(.95*(intervals.length-1))]);
}
for(const hz of [2,4,8])for(const delay of [150,250,350]){
 const k=json(root+'keys-'+hz+'-'+delay+'.json');
 assert(k.verified&&k.peak<=hz&&k.raw.length===24);
}
const matrix=json(root+'matrix/matrix.json');
assert(matrix.passed&&matrix.rows.length===24&&matrix.alternations.length===6&&matrix.lifecycle.active===0);
assert(json(root+'persistence.json').passed);
const browser=json(root+'foundation-chrome.json');
assert.equal(browser.first,browser.second);
console.log('Verified',Object.keys(evidence.files).length,'files. Local evidence SHA-256',sha(file));

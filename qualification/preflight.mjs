// Read-only preflight. Matching a manifest alone cannot approve access.
import {existsSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=resolve(process.argv[2]??'.');
const git=(...args)=>{
 const r=spawnSync('git',['--no-optional-locks','-C',root,...args],{encoding:'utf8'});
 return r.status===0?r.stdout.trim():null;
};
const docs=['completion_plan','subsystem_qualification','integrated_validation','multiplayer_architecture','multiplayer_validation','performance_final','test_coverage','human_acceptance_guide','release_readiness','final_evidence'];
const targets=['AGENTS.md','PROJECT_STATE.md','.harness/logs/v3-completion/continuity.json',...docs.map(d=>'docs/gt3_physics_v3_'+d+(d==='final_evidence'?'.json':'.md'))];
const expected='c219d970c517d93caa19a237b8889c3daeaefcd51f91f1c4118fc58869ae519c';
const hashes=Object.fromEntries(targets.map(f=>[f,existsSync(join(root,f))?createHash('sha256').update(readFileSync(join(root,f))).digest('hex'):null]));
const head=git('rev-parse','--verify','HEAD'),branch=git('branch','--show-current');
const matchingManifest=hashes[targets.at(-1)]===expected;
const eligibleForInspection=Boolean(matchingManifest&&head?.startsWith('61a82bd')&&branch==='codex/gt3-physics-v3-phase-4-2-0'&&Object.values(hashes).every(Boolean));
console.log(JSON.stringify({head,branch,hashes,expected,matchingManifest,eligibleForInspection},null,2));
if(!eligibleForInspection)process.exitCode=2;

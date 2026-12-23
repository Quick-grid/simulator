import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {car,advance,measure,contact} from '../race.mjs';
import {laboratory} from '../server.mjs';
import {distribution} from '../../scripts/browser_pacing_probe.js';
const root=process.argv[2];
const read=f=>JSON.parse(gunzipSync(readFileSync(root+'/'+f+'.json.gz')));
const report=JSON.parse(readFileSync(root+'/real.json'));
const s=await laboratory(),id=s.identity;await s.close();
const sessions=[0,1,2].map(i=>{
 const data=read('session-'+i);
 assert.deepEqual(data.identity,id);
 assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'),report.players[i].sha);
 return data;
});
assert.equal(sessions[1].run,sessions[2].run);
assert.notEqual(sessions[1].account,sessions[2].account);
const summary=[];
for(const team of [[sessions[0]],sessions.slice(1)]){
 const cars=team.map((_,i)=>car(i,team.length===1?0:i===0?-3:3));
 let checks=0;
 for(let t=0;t<Math.max(...team.map(x=>x.frames.length));t++){
  cars.forEach((c,i)=>{if(!c.done)advance(c,team[i].frames[t].raw,team[i].config)});
  if(cars.length===2)contact(...cars);
  for(const [i,c] of cars.entries()){
   if(!team[i].frames[t])continue;
   const {others,...frame}=team[i].frames[t];
   assert.equal(JSON.stringify(measure(c)),JSON.stringify(frame));checks++;
  }
 }
 const {stats,states}=read('wire-'+(team.length-1));
 const samples=states.filter(m=>m.phase==='race');
 const ids=samples.map(m=>m.order[0]);
 summary.push({checks,players:team.length,physicsMs:distribution(stats.physics),serializationMs:distribution(stats.serialization),
  backlogs:stats.backlog.length,maxDue:Math.max(0,...stats.backlog.map(r=>r[1])),
  firstLeadChangeTick:samples.find(m=>m.order[0]!==ids[0])?.tick,
  interarrivalMs:distribution(samples.slice(1).map((m,i)=>m.recv-samples[i].recv)),
  ageMs:distribution(samples.map(m=>m.recv-m.stamp))});
}
console.log(JSON.stringify(summary));writeFileSync(root+'/replay.json',JSON.stringify(summary,null,2));

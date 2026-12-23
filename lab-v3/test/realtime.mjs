import {laboratory} from '../server.mjs';
import {tapes} from './tapes.mjs';
import {until,account,pair,config} from './client.mjs';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const out=process.argv[2];
const plans=[tapes([24],[0]),tapes()];
const s=await laboratory(),timers=[];
try{
 const solo=await account(s),[a,b]=await pair(s);
 const clients=[solo,a,b],keys=[plans[0].tapes[0],...plans[1].tapes];
 assert.equal(new Set(clients.map(c=>c.events[0].account)).size,3);
 a.send({op:'ready'});b.send({op:'ready'});await until(()=>a.state.players.every(p=>p.ready));
 solo.send({op:'solo',config});a.send({op:'start'});
 await until(()=>clients.every(c=>c.state?.phase==='countdown'));
 const start=Date.now();
 for(const [i,c] of clients.entries()){
  let seq=0,mark=false;
  timers.push(setInterval(()=>{
   const m=c.state;if(m.phase==='finished'||m.cars[c.state.slot]?.done)return;
   if(m.tick>=120&&!mark){c.send({op:'mark'});mark=true}
   while(seq<keys[i].length&&seq*2<=m.tick+18){
    c.send({op:'input',keys:keys[i][seq],seq,at:seq*2,run:m.run});seq++;
   }
  },16));
 }
 for(let j=0;j<330;j++){
  if(clients.every(c=>c.state.phase==='finished'))break;
  if(j%15===0)console.log(j,clients.map(c=>[c.state.tick,Math.round(c.state.cars[c.state.slot].progress),c.state.cars[c.state.slot].invalid,c.errors.length]));
  await new Promise(ok=>setTimeout(ok,1000));
 }
 timers.forEach(clearInterval);
 const elapsed=(Date.now()-start)/1000;
 const states=new Map(a.states.filter(m=>m.phase==='race'||m.phase==='finished').map(m=>[m.tick,m.cars]));
 let compared=0,mismatches=0;
 for(const m of b.states)if(states.has(m.tick)){compared++;if(JSON.stringify(states.get(m.tick))!==JSON.stringify(m.cars))mismatches++}
 const report={elapsed,compared,mismatches,plans:plans.map(p=>p.result),overtake:a.states.some(m=>m.order[0]===1)&&a.states.some(m=>m.order[0]===0),players:[]};
 console.log(JSON.stringify(clients.map(c=>c.state.cars[c.state.slot])));
 for(const [i,c] of clients.entries()){
  const m=c.state,x=m.cars[m.slot],stats=s.stats(m.code);
  const session=await (await c.post('export')).json();
  const {frames}=session;
  const bytes=JSON.stringify(session);
  writeFileSync(out+'/session-'+i+'.json.gz',gzipSync(bytes));
  writeFileSync(out+'/wire-'+i+'.json.gz',gzipSync(JSON.stringify({states:c.states,stats})));
  const ages=c.states.map(m=>m.recv-m.stamp).sort((x,y)=>x-y);
  report.players.push({slot:m.slot,done:x.done,lap:x.laps[0],hits:x.hits,phase:m.phase,age95:ages[Math.floor(.95*(ages.length-1))],
    frames:frames.length,marks:session.incidents,errors:c.errors,sha:createHash('sha256').update(bytes).digest('hex')});
 }
 writeFileSync(out+'/real.json',JSON.stringify(report,null,2));
 assert(compared>3000&&mismatches===0&&report.overtake);
 assert(report.players.every(p=>p.done&&p.lap.valid&&p.phase==='finished'&&p.marks.length===1&&p.frames===p.done&&!p.errors.length));
 a.send({op:'lobby'});await until(()=>b.state.phase==='lobby');
 a.send({op:'leave'});await until(()=>b.events.some(e=>e.op==='closed'));
 report.lobby=true;report.closed=true;
 writeFileSync(out+'/real.json',JSON.stringify(report,null,2));
 console.log('PASS',elapsed,compared);
}finally{timers.forEach(clearInterval);await s.close()}

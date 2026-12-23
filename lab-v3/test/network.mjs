import {laboratory} from '../server.mjs';
import {pair,until} from './client.mjs';
import {zero} from '../race.mjs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const s=await laboratory(),results=[];
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
const p95=a=>a.slice().sort((x,y)=>x-y)[Math.floor(.95*(a.length-1))];
try{
 const [a,b]=await pair(s);
 a.send({op:'ready'});b.send({op:'ready'});await until(()=>a.state.players.every(q=>q.ready));
 a.send({op:'start'});await until(()=>a.state.phase==='race');
 let seq=0,passes=0;
 for(const rtt of [0,30,60,100,150]){
  const ages=[],echo=[],arrival=[],corrections=[];
  let last=null,seen=0,dropped=0,received=0;
  const lag=i=>Math.max(0,rtt/2+10*Math.sin(19.17*i));
  const on=buf=>{
   const m=JSON.parse(buf);if(m.op!=='state')return;
   if(++seen%20===0){dropped++;return}
   setTimeout(()=>{
    const time=Date.now();const x=m.cars[1];received++;
    ages.push(time-m.stamp);arrival.push(time);
    if(last){
     const dt=(time-last.time)/1000;
     corrections.push(Math.hypot(x.x-last.x.x-Math.cos(last.x.yaw)*last.x.speed*dt,x.y-last.x.y-Math.sin(last.x.yaw)*last.x.speed*dt));
    }
    last={x,time,stamp:m.stamp};
   },lag(seen));
  };
  b.ws.on('message',on);
  const initial=b.states.length;
  for(let i=0;i<120;i++){
   const n=seq++,at=b.state.tick;
   if(i%20!==19)setTimeout(()=>b.send({op:'input',run:b.state.run,seq:n,at,keys:{...zero(),w:i<20&&rtt===0}}),lag(i+2));
   await sleep(1000/30);
   if(last)echo.push(Date.now()-last.stamp);
  }
  b.ws.off('message',on);await sleep(105);
  const map=new Map(a.states.map(m=>[m.tick,JSON.stringify(m.cars)]));
  const matched=b.states.slice(initial).filter(m=>map.has(m.tick));
  const diff=matched.filter(m=>map.get(m.tick)!==JSON.stringify(m.cars)).length;
  const row={rtt,seen,dropped,received,age95:p95(ages),ageAtPoll95:p95(echo),correction95:p95(corrections),compared:matched.length,diff,ages,echo,arrival,corrections};
  results.push(row);console.log(rtt,row.age95,row.ageAtPoll95,row.correction95,row.compared,diff);
  writeFileSync(process.argv[2],JSON.stringify(results));
  assert(matched.length>50&&!diff&&row.age95<=300&&row.ageAtPoll95<=300);
  if(a.state.cars[1].hits)passes++;
 }
 console.log('collision profiles',passes,'input rejections',b.errors.length);
}finally{await s.close()}

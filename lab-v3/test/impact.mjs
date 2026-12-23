import {laboratory} from '../server.mjs';
import {pair,until} from './client.mjs';
import {zero} from '../race.mjs';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const s=await laboratory();let timer;
try{
 const [a,b]=await pair(s);a.send({op:'ready'});b.send({op:'ready'});
 await until(()=>a.state.players.every(x=>x.ready));a.send({op:'start'});
 await until(()=>b.state.phase==='countdown');
 let seq=0;
 timer=setInterval(()=>{
  while(seq*2<=b.state.tick+12){
   b.send({op:'input',at:seq*2,seq,run:b.state.run,keys:{...zero(),w:true,a:seq*2>=12&&seq*2<100}});seq++;
  }
 },25);
 await until(()=>a.state.cars[0].hits>0&&b.state.cars[1].hits>0,9000);
 const x=a.states.find(m=>m.cars[0]?.hits),y=b.states.find(m=>m.tick===x.tick);
 assert.deepEqual(x.cars,y.cars);
 const summary={tick:x.tick,hits:x.cars.map(v=>v.hits),equal:true,errors:[...a.errors,...b.errors]};
 console.log(summary);writeFileSync(process.argv[2],JSON.stringify(summary));
}finally{clearInterval(timer);await s.close()}

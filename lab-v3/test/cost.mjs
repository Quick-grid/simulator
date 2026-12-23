import {car,advance,zero} from '../race.mjs';
import {point,length} from '../track.mjs';
import {writeFileSync} from 'node:fs';
const results=[],reference=process.argv.includes('--reference');
for(const n of [10,20]){
 const cars=Array.from({length:n},(_,i)=>car(i));
 cars.forEach((c,i)=>Object.assign(c.v,point(i*length/n)));
 const key={...zero(),w:true},config={wet:false,laps:1};
 const times=[];
 for(let t=-120;t<720;t++){
  if(t%90===0)cars.forEach((c,i)=>{const start=car(i);Object.assign(c,start);Object.assign(c.v,point(i*length/n))});
  const a=performance.now();
  for(const c of cars)advance(c,key,config,reference);
  const b=performance.now();if(t>=0)times.push(b-a);
 }
 const sorted=times.slice().sort((a,b)=>a-b);
 const stats={n,reference,p50:sorted[359],p95:sorted[683],p99:sorted[711],max:sorted.at(-1)};
 results.push({...stats,times});console.log(stats);
}
writeFileSync(process.argv[2],JSON.stringify(results));

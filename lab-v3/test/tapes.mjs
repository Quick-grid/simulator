import {pilot} from './pilot.mjs';
import {advance,car,snapshot,zero,contact} from '../race.mjs';
export function tapes(targets=[22,26],offsets=[-3,3]){
 const cars=targets.map((_,i)=>car(i,offsets[i])),drivers=targets.map((t,i)=>pilot(8,0,offsets[i],t));
 const tapes=targets.map(()=>[]);let hits=0;
 for(let t=0;t<18000&&cars.some(c=>!c.done);t++){
  for(const c of cars){
   const k=tapes[c.id];
   if(!(t%2))k.push(drivers[c.id].drive(t,snapshot(c)));
   advance(c,k.at(-1),{wet:false,manual:false,laps:1});
  }
  if(cars.length===2&&contact(...cars))hits++;
 }
 return {tapes,hits,result:cars.map(c=>[c.done,c.laps[0]?.valid,c.exits,c.progress])};
}

import {car,advance,zero} from '../race.mjs';
import {point} from '../track.mjs';
import {createVehicle} from '../vehicle.mjs';
import {writeFileSync} from 'node:fs';
const runs=[];
for(const wet of [false,true])for(const scenario of ['countersteer','return','hard-slide']){
 const side=scenario==='return'?13:0;
 const c=car(0);c.v=createVehicle({...point(25,side),forward:scenario==='return'?10:17,
  lateral:scenario==='hard-slide'?8:scenario==='return'?0:2,yawRate:scenario==='return'?0:.25});
 c.previous=25;c.progress=25;c.started=1;
 const rows=[];
 for(let t=0;t<240;t++){
  const k=zero();
  if(scenario==='return'){k.a=t<22;k.d=t>=65&&t<87;k.w=t>110&&t<125}
  else{k.a=t<10;k.d=t>=18&&t<26}
  advance(c,k,{wet,laps:1});rows.push([t,c.lateral,c.beta,c.v.yawRate,c.speed,c.off,k]);
 }
 const recovered=Math.abs(c.beta)<.08&&Math.abs(c.v.yawRate)<.2&&!c.off&&c.speed>3;
 const summary={wet,scenario,recovered,peakBeta:Math.max(...rows.map(r=>Math.abs(r[2]))),finalLateral:c.lateral,finalSpeed:c.speed,exits:c.exits};
 console.log(JSON.stringify(summary));runs.push({summary,rows});
}
writeFileSync(process.argv[2],JSON.stringify(runs));

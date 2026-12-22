import {car,advance,snapshot,zero} from '../race.mjs';
import {pilot} from './pilot.mjs';
import {createVehicle,stepVehicle} from '../vehicle.mjs';
import {V3_SURFACES as mat} from '../../src/physics/v3/parameters.js';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const out=process.argv[2];
const brakes=[];
for(const wet of [false,true])for(const split of [false,true]){
 const v=createVehicle({forward:27});let beta=0;
 while(v.tick<600&&Math.hypot(v.vx,v.vy)>.5){
  stepVehicle(v,{throttle:0,steer:0,brake:1},{wet,sample:(x,y)=>split&&y>0?mat.GRASS:mat.TARMAC});
  if(v.vx>5)beta=Math.max(beta,Math.abs(Math.atan2(v.vy,v.vx)-v.yaw)*180/Math.PI);
 }
 const pass=v.tick<600&&v.x>0&&v.x<(split?(wet?70:55):(wet?50:35))&&Math.abs(v.y)<=3&&beta<=10&&Math.abs(v.yaw)<Math.PI/2;
 brakes.push({wet,split,pass,x:v.x,y:v.y,beta,yaw:v.yaw,ticks:v.tick});
}
console.log(brakes);
const trials=[];
for(const [hz,delay,target,wet,slow] of [[8,0,24,false,false],[4,0,23,false,false],[2,0,20,false,false],[8,150,23,false,false],[4,250,21,false,false],[2,350,20,false,false],[8,0,20,true,false],[8,0,24,false,true]]){
 const c=car(0),p=pilot(hz,delay,0,target),raw=[],hash=createHash('sha256');
 let k=zero(),maxBeta=0;
 for(let t=0;t<21600&&!c.done;t++){
  if(t%2===0)k=p.drive(t,snapshot(c));
  advance(c,k,{wet,laps:1},slow);
  const row=[t,c.v.x,c.v.y,c.v.yaw,c.speed,c.lateral,c.beta,c.off,k];
  hash.update(JSON.stringify(row));raw.push(row);
  if(c.speed>5)maxBeta=Math.max(maxBeta,Math.abs(c.beta));
  if(Math.abs(c.lateral)>30)break;
 }
 const result={hz,delay,target,wet,slow,hash:hash.digest('hex'),maxBeta,edges:p.edges.length,peak:c.peak*3.6,
  ticks:c.v.tick,progress:c.progress,exits:c.exits,lap:c.laps[0],mean:c.progress*216/c.v.tick};
 trials.push(result);console.log(JSON.stringify(result));
 if(out)writeFileSync(out+'/drive-'+[hz,delay,target,wet,slow].join('-')+'.gz',gzipSync(JSON.stringify(raw)));
}
if(out)writeFileSync(out+'/handling.json',JSON.stringify({brakes,trials},null,2));

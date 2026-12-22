// Automation only. Uses the published pose, progress, map and speed.
import {point} from '../track.mjs';
import {zero} from '../race.mjs';
export function pilot(hz=8,delay=0,offset=0,target=24){
 let key=zero(),next=0;
 const history=[],edges=[];
 function drive(tick,state){
  history.push(state);
  const index=Math.max(0,history.length-1-Math.round(delay*.03)),v=history[index];
  const past=history[Math.max(0,index-3)],rate=(v.yaw-past.yaw)*10;
  let limit=target;
  for(let ds=0;ds<100;ds+=5){
   const diff=point(v.progress+ds+10).yaw-point(v.progress+ds-10).yaw;
   const curvature=Math.abs(Math.atan2(Math.sin(diff),Math.cos(diff)))/20;
   limit=Math.min(limit,Math.sqrt(4.5/Math.max(.0001,curvature)+7*Math.max(0,ds-13)));
  }
  const aim=point(v.progress+Math.max(8,v.speed*.94),offset);
  const angle=Math.atan2(aim.y-v.y,aim.x-v.x)-v.yaw-rate*.19;
  const err=Math.atan2(Math.sin(angle),Math.cos(angle));
  const prev=+key.d-+key.a;
  const dead=hz<=2?.105:hz<=4?.055:.025;
  const dir=Math.abs(err)<dead?0:Math.sign(err);
  const k={...key,w:v.speed<limit-.7,s:v.speed>limit+.8};
  if(tick>=next&&dir!==prev){
   k.d=dir===1&&!prev;k.a=dir===-1&&!prev;
   next=tick+Math.ceil(60/hz);edges.push(tick);
  }
  key=k;return k;
 }
 return {drive,edges};
}

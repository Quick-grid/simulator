import {createVehicle,stepVehicle} from './vehicle.mjs';
import {length,point,project,sample,slowSample,width} from './track.mjs';
export const zero=()=>({w:false,a:false,s:false,d:false,shift:0});
export function car(id,side=0){
 const start=-6-5*id;
 const v=createVehicle(point(start,side));
 return {id,v,progress:start,previous:length+start,started:0,laps:[],invalid:false,done:0,off:false,exits:0,hits:0,
  raw:zero(),controls:{steer:0,throttle:0,brake:0},wheels:[],path:[],peak:0};
}
export function advance(c,keys,config,slow=false){
 if(c.done)return;
 const v=c.v,u=c.controls;
 const speed=Math.hypot(v.vx,v.vy);
 // Keyboard rack travel decreases smoothly with road speed. No yaw or trajectory feedback.
 const rack=(Number(keys.d)-Number(keys.a))/(1+.019*speed*speed);
 u.steer+=(rack-u.steer)*.23;
 u.throttle+=(Number(keys.w&&!keys.s)-u.throttle)*.13;
 u.brake+=(Number(keys.s)-u.brake)*.22;
 u.manual=config.manual;u.shift=keys.shift;c.raw=keys;
 stepVehicle(v,u,{sample:slow?slowSample:sample,wet:config.wet,observe:r=>{
  c.wheels=r.contacts.map(t=>[t.surface,t.forceX,t.forceY,t.normalN,t.slipRatio,t.slipAngleRad]);
  c.aero=[r.dragN,r.downforceN];
 }});
 const p=project(v.x,v.y,slow);
 let delta=p.sM-c.previous;
 if(delta>length/2)delta-=length;
 if(delta< -length/2)delta+=length;
 if(Math.abs(delta)>5){c.invalid=true;delta=0}
 c.progress+=delta;c.previous=p.sM;c.lateral=p.lateralM;c.angle=p.angle;
 const off=Math.abs(c.lateral)>width;
 if(off&&!c.off)c.exits++;
 if(off)c.invalid=true;
 c.off=off;
 c.speed=Math.hypot(v.vx,v.vy);
 c.peak=Math.max(c.peak,c.speed);
 c.beta=Math.atan2(v.vy*Math.cos(v.yaw)-v.vx*Math.sin(v.yaw),Math.max(.5,Math.abs(v.vx*Math.cos(v.yaw)+v.vy*Math.sin(v.yaw))));
 if(!c.started&&c.progress>=0){c.started=v.tick;c.invalid=off}
 if(c.started&&c.progress>=length*(c.laps.length+1)){
  c.laps.push({ticks:v.tick-c.started,valid:!c.invalid&&!off&&delta>0});
  c.invalid=off;c.started=v.tick;
  if(c.laps.length>=config.laps)c.done=v.tick;
 }
}
export function contact(a,b){
 if(a.done||b.done)return false;
 const p=a.v,q=b.v;
 // Two overlapping discs per car, frictionless equal-mass normal impulse.
 for(const i of [-1.14,1.14])for(const j of [-1.14,1.14]){
  const dx=q.x+j*Math.cos(q.yaw)-p.x-i*Math.cos(p.yaw),dy=q.y+j*Math.sin(q.yaw)-p.y-i*Math.sin(p.yaw);
  const d=Math.hypot(dx,dy);
  if(d>=2)continue;
  const x=d?dx/d:1,y=d?dy/d:0;
  const impulse=Math.max(0,((p.vx-q.vx)*x+(p.vy-q.vy)*y)*.56);
  p.vx-=x*impulse;p.vy-=y*impulse;q.vx+=x*impulse;q.vy+=y*impulse;
  const gap=(2-d)/2;
  p.x-=x*gap;p.y-=y*gap;q.x+=x*gap;q.y+=y*gap;
  if(impulse>.1){a.hits++;b.hits++;return true}
 }
 return false;
}
export function snapshot(c){
 const {v}=c;
 return {id:c.id,x:v.x,y:v.y,yaw:v.yaw,speed:c.speed||0,progress:c.progress,lateral:c.lateral||0,
  rpm:v.drive.rpm||1200,gear:v.drive.gear,tc:v.drive.tc,slip:v.drive.slip||0,torque:v.drive.torque||0,
  started:c.started,off:c.off,invalid:c.invalid,laps:c.laps.slice(),done:c.done,hits:c.hits};
}
export function measure(c){
 const v=c.v;
 return {...snapshot(c),tick:v.tick,raw:c.raw,resolved:{...c.controls},rack:v.steerRad,vx:v.vx,vy:v.vy,
  omega:v.omega.slice(),beta:c.beta,yawRate:v.yawRate,wheels:c.wheels,brakeNm:v.drive.brakeNm,aero:c.aero,exits:c.exits};
}

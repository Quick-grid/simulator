import {V3_PARAMETERS as p} from '../src/physics/v3/parameters.js';
export const rpm=60/(2*Math.PI), inertia=.22;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
// Experimental shaft torque. Maximum power is an envelope, not a speed cap.
const curve=[[0,170],[1200,235],[3500,370],[5400,455],[7200,508],
 [8400,416000*rpm/8400],[9000,423],[9250,382]];
export function torque(n){
 const i=curve.findIndex(([x])=>x>=n);
 if(i<=0)return i===0?curve[0][1]:0;
 const [a,u]=curve[i-1],[b,v]=curve[i];
 return Math.min(416000*rpm/n,u+(v-u)*(n-a)/(b-a));
}
export function engine(n=1200){return {w:n/rpm,pedal:0,cut:false}}
export function dyno(e,request,load,dt){
 const n=e.w*rpm;
 e.pedal+=(clamp(request,0,1)-e.pedal)*-Math.expm1(-dt/.075);
 if(n>=9250)e.cut=true;
 if(n<9020)e.cut=false;
 const loss=18+.0039*n;
 const idle=clamp((1200-n)*.42+loss,0,110);
 const gross=e.cut?0:Math.max(idle,e.pedal*(torque(n)+loss)*clamp((9250-n)/150,0,1));
 const old=e.w;
 e.w=Math.max(0,e.w+dt*(gross-loss-load)/inertia);
 const arc=(e.w+old)*dt/2;
 return {torque:gross-loss,gross,loss,work:(gross-loss-load)*arc,delta:.5*inertia*(e.w**2-old**2)};
}
// Estimated ratios, shaft inertia, clutch capacity and differential preload.
const gears=[0,2.91,2.12,1.65,1.34,1.13,.96],finalDrive=3.78;
const ratio=g=>finalDrive*(g<0?-2.85:gears[g]);
export function drivetrain(){return {engine:engine(),gear:1,shift:0,lastShift:0,tc:0,brake:0,clutch:0}}
export function drive(s,input,dt){
 const d=s.drive,e=d.engine,w=s.omega,J=p.wheelInertiaKgM2;
 const mean=(w[2]+w[3])/2, n=e.w*rpm;
 const speed=Math.cos(s.yaw)*s.vx+Math.sin(s.yaw)*s.vy;
 const manual=input.manual,cmd=input.shift||0;
 let next=d.gear;
 if(d.shift<=0){
  if(manual&&cmd!==d.lastShift)next+=cmd;
  if(!manual)next=n>8660?d.gear+1:n<5050&&d.gear>1?d.gear-1:d.gear;
  next=clamp(next,-1,6);
  if(next!==d.gear&&Math.abs(mean*ratio(next))*rpm<9180&&
     (next===0||Math.sign(next)*speed>-.5)){
   d.gear=next;d.shift=.14;d.clutch=0;
  }
 }
 d.lastShift=cmd;
 const r=ratio(d.gear),sync=mean*r;
 const slip=Math.max(0,(Math.max(w[2]*Math.sign(r),w[3]*Math.sign(r))*p.wheelRadiusM-Math.abs(speed))/Math.max(5,Math.abs(speed)));
 d.tc+=(clamp((slip-.09)*6,0,1)-d.tc)*-Math.expm1(-dt/(slip>.09?.015:.16));
 const target=d.shift>0?clamp((sync-e.w)*.008,0,.8):input.throttle*(1-d.tc);
 const result=dyno(e,target,0,dt);
 d.shift=Math.max(0,d.shift-dt);
 const engagement=r&&d.shift===0?clamp((e.w*rpm-950)/850,0,1):0;
 d.clutch+=clamp(engagement-d.clutch,-12*dt,6*dt);
 // Friction impulse approaches synchronous speed without crossing it.
 const delta=e.w-sync, efficiency=delta>=0?.94:1/.94;
 const impulse=clamp(delta/(1/inertia+r*r*efficiency/(2*J)),-620*d.clutch*dt,620*d.clutch*dt);
 e.w-=impulse/inertia;
 const axle=impulse*r*efficiency;
 const lock=clamp((w[2]-w[3])*J/2,-18*dt-.12*Math.abs(axle),18*dt+.12*Math.abs(axle));
 w[2]+=(axle/2-lock)/J;w[3]+=(axle/2+lock)/J;
 d.brake+=(input.brake-d.brake)*-Math.expm1(-dt/.075);
 const brakeNm=d.brake*(input.wet?2910:4450);
 for(let i=0;i<4;i++){
  const b=brakeNm*(i<2?.6:.4)/2;
  w[i]=Math.sign(w[i])*Math.max(0,Math.abs(w[i])-b*dt/J);
 }
 d.rpm=e.w*rpm;d.torque=result.torque;d.slip=slip;d.brakeNm=brakeNm;
 d.shaftNm=impulse/dt;d.axleNm=axle/dt;d.lockNm=lock/dt;
 return d.rpm;
}

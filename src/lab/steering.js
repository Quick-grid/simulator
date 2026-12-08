import { GT3_V2, GRAVITY_MPS2 } from '../physics/v2Parameters.js';
import { clamp } from '../physics/v2Forces.js';

export const HUMAN_STEERING_VERSION='3.7-keyboard-wheel-request-2';
// Ergonomic input settings, not changes to tire grip or vehicle dynamics.
// The vehicle already models a 100 ms rack response. Adding another slow filter
// made 200 ms correction intervals unstable, so no second time constant is used.
export const KEYBOARD_STEERING=Object.freeze({applySeconds:0,returnSeconds:0,rateRadS:GT3_V2.steerRateRadS,
 lateralReferenceFraction:.90,slipReferenceFraction:.25});
const shape=GT3_V2.lateralShape;
const forceFraction=angle=>{const b=shape.b*angle;return Math.sin(shape.c*Math.atan(b-shape.e*(b-Math.atan(b))));};
let lo=0,hi=.2;
for(let i=0;i<48;i++){const mid=(lo+hi)/2;if(forceFraction(mid)<KEYBOARD_STEERING.slipReferenceFraction)lo=mid;else hi=mid;}
const slipReferenceRad=(lo+hi)/2;
export function keyboardSteerLimitRad(speedMps,wet=false){
 const speed=Number.isFinite(speedMps)?Math.abs(speedMps):0;
 const ay=KEYBOARD_STEERING.lateralReferenceFraction*GT3_V2.dryMuLateral*GRAVITY_MPS2*(wet?GT3_V2.wetFrictionScale:1);
 return Math.min(GT3_V2.maxSteerRad,Math.atan((GT3_V2.cgToFrontM+GT3_V2.cgToRearM)*ay/Math.max(1,speed*speed))+slipReferenceRad);
}
export function countersteerLimitRad(digital, frontFlowRad, yawRateRadS, baseLimitRad) {
 if (!Number.isFinite(frontFlowRad) || !Number.isFinite(yawRateRadS)
   || digital * frontFlowRad <= 0 || digital * yawRateRadS >= 0) return baseLimitRad;
 return Math.min(GT3_V2.maxSteerRad, Math.max(baseLimitRad, Math.abs(frontFlowRad) + slipReferenceRad));
}
export function createKeyboardSteering({recoveryAuthority=true}={}){
 let requestRad=0,lastTick=null,last=0,status={countersteer:false,limitRad:GT3_V2.maxSteerRad};
 return {
  reset(){requestRad=0;lastTick=null;last=0;status={countersteer:false,limitRad:GT3_V2.maxSteerRad};},
  at(tick,digital,{speedMps=0,wet=false,frontFlowRad=0,yawRateRadS=0}={}){
   if(!Number.isInteger(tick)||tick<0||!Number.isFinite(digital))throw Error('Invalid keyboard steering sample');
   if(lastTick!==null&&tick<lastTick)throw Error('Keyboard steering tick moved backwards');
   if(tick===lastTick)return last;
   let limit=keyboardSteerLimitRad(speedMps,wet);
   // Only the player's countersteering request may expand the range. Align the
   // front wheel with its contact velocity plus the small slip allowance;
   // do not choose a steering direction, apply a moment or modify a pose.
   const countersteer=recoveryAuthority&&Number.isFinite(frontFlowRad)&&Number.isFinite(yawRateRadS)
     &&digital*frontFlowRad>0&&digital*yawRateRadS<0;
   if(countersteer)limit=countersteerLimitRad(digital,frontFlowRad,yawRateRadS,limit);
   status={countersteer,limitRad:limit};
   const target=clamp(digital,-1,1)*limit;
   const tau=digital===0?KEYBOARD_STEERING.returnSeconds:KEYBOARD_STEERING.applySeconds;
   const change=(target-requestRad)*(tau?(-Math.expm1(-1/(60*tau))):1);
   requestRad+=clamp(change,-KEYBOARD_STEERING.rateRadS/60,KEYBOARD_STEERING.rateRadS/60);
   lastTick=tick;last=clamp(requestRad/GT3_V2.maxSteerRad,-1,1);return last;
  },
  get requestRad(){return requestRad;},
  get status(){return {...status};}
 };
}

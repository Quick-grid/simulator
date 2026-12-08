import {GT3_V2 as p} from '../physics/v2Parameters.js';
import {clamp} from '../physics/v2Forces.js';
import {prepareV2Route,angleDelta} from '../ai/gt3V2Driver.js';
import {createKeyboardSteering} from './steering.js';
export const DIAGNOSTIC_DRIVER_VERSION='3.7-scripted-handling-probe-2';
// A single-car scripted physical feasibility test. Not a racing policy, planner
// replacement, learned driver or velocity setter. The original world is used.
export function diagnosticOffset(corner){return corner==='C1'?6:0;}
export function createPassageMeasurement(bounds){
 let result={ticks:0,entryKmh:null,minKmh:null,apexKmh:null,exitKmh:null,peakBetaRad:0,offTicks:0,completed:false},apexDistance=Infinity;
 return {
  sample(t){
   if(result.completed)return;
   result.ticks++;result.entryKmh??=t.speedKmh;
   result.minKmh=result.minKmh===null?t.speedKmh:Math.min(result.minKmh,t.speedKmh);
   if(Math.abs(t.sM-bounds.apexM)<apexDistance){apexDistance=Math.abs(t.sM-bounds.apexM);result.apexKmh=t.speedKmh;}
   result.peakBetaRad=Math.max(result.peakBetaRad,Math.abs(t.betaRad));
   result.offTicks+=Number(t.surfaces.some(s=>!['TARMAC','KERB'].includes(s)));
   if(t.sM>=bounds.endM){result.completed=true;result.exitKmh=t.speedKmh;}
  },
  read(){return {...result,clean:result.completed&&result.offTicks===0&&result.peakBetaRad<.45};}
 };
}
export function createDiagnosticDriver(track,{corner,targetKmh,wet=false}){
 if(!['C1','C3','C6'].includes(corner)||!Number.isFinite(targetKmh)||targetKmh<20||targetKmh>180)throw Error('Invalid diagnostic driver');
 const route=prepareV2Route(track,wet),offset=diagnosticOffset(corner),keyboard=createKeyboardSteering();let digital=0;
 return (tick,c)=>{
  const position=track.project({xM:c.xM,yM:c.yM}),speed=c.speedMps;
  const look=clamp(3.5+speed*.30,5,18),target=route.sample(position.sM+look,offset);
  const heading=speed>2?Math.atan2(c.vyMps,c.vxMps):c.yawRad;
  const error=angleDelta(Math.atan2(target.yM-c.yM,target.xM-c.xM),heading);
  const curvature=2*Math.sin(error)/Math.max(2,Math.hypot(target.xM-c.xM,target.yM-c.yM));
  const slip=angleDelta(heading,c.yawRad),yawError=speed*curvature-c.yawRateRadS;
  const ideal=clamp((Math.atan((p.cgToFrontM+p.cgToRearM)*curvature)+.65*slip+.16*yawError)/p.maxSteerRad,-1,1);
  // C3 reproduces the measured sign-only keyboard probe, held for 200 ms.
  // C1/C6 use analog commands. Neither mode is human driving or a race policy.
  if(tick%12===0)digital=Math.abs(ideal)<.005?0:Math.sign(ideal);
  const steer=corner==='C3'?keyboard.at(tick,digital,{...c,wet}):ideal;
  const errorMps=targetKmh/3.6-speed;
  return {steer,throttle:clamp((corner==='C1'?.12:.08)+.20*errorMps,0,1),brake:clamp(-.25*(errorMps+.3),0,1)};
 };
}

import { bodyVelocity, v2WheelLocations } from '../physics/v2Vehicle.js';
import { tireForces } from '../physics/v2Forces.js';
import { V2_CALIBRATED } from '../physics/v2Calibration.js';
export const HANDLING_SAMPLE_VERSION='gt3-v2-human-handling/1';
export function handlingReadout({id,physical,forces,command,tick,route,parameters=V2_CALIBRATED}){
 const velocity=bodyVelocity(physical),projection=route.track.project(physical);
 const surfaces=v2WheelLocations(physical).map(route.track.sample),speedMps=Math.hypot(physical.vxMps,physical.vyMps);
 const betaRad=speedMps>.5?Math.atan2(velocity.latMps,velocity.longMps):0;
 const tires=(forces?.tires??[]).map((t,i)=>{
  const peak=tireForces({slipRatio:0,slipAngleRad:0,normalLoadN:t.normalN,surface:surfaces[i],wet:route.wet},parameters);
  return {normalN:t.normalN,fxN:t.longN,fyN:t.latN,slipRatio:t.slipRatio,slipAngleRad:t.slipAngleRad,relaxedSlipAngleRad:t.relaxedSlipAngleRad,
   peakLongN:peak.peakLongN,peakLatN:peak.peakLatN,unloaded:t.normalN<=1e-6,
   utilization:Math.hypot(peak.peakLongN>0?t.longN/peak.peakLongN:0,peak.peakLatN>0?t.latN/peak.peakLatN:0)};
 });
 const indicators=[];
 if(surfaces.some(s=>!['TARMAC','KERB'].includes(s.id)))indicators.push('reduced-grip-surface');
 if(Math.abs(betaRad)>.35)indicators.push('large-sideslip');
 if(tires.some(t=>t.utilization>.98))indicators.push('tire-force-saturation');
 if(tires.some(t=>t.unloaded))indicators.push('zero-model-wheel-load');
 return {schema:HANDLING_SAMPLE_VERSION,id,tick,simulationSeconds:tick/60,sM:projection.sM,lateralM:projection.lateralM,
  speedKmh:Math.hypot(physical.vxMps,physical.vyMps)*3.6,steerRad:physical.steerRad,command:{...command},
  longitudinalMps:velocity.longMps,lateralMps:velocity.latMps,betaRad,yawRateRadS:physical.yawRateRadS,
  accelerationBody:{longMps2:forces?.ax??0,latMps2:forces?.ay??0},surfaces:surfaces.map(s=>s.id),tires,
  indicators,indicatorInterpretation:'Observed symptoms, not an independently proven cause',experimental:true,humanV3:false};
}

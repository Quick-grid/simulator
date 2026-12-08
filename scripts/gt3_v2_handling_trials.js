import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { createV2World } from '../src/physics/v2World.js';
import { bodyVelocity, createV2Vehicle, stepV2 } from '../src/physics/v2Vehicle.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { GT3_V2 as p } from '../src/physics/v2Parameters.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { prepareV2Route, angleDelta } from '../src/ai/gt3V2Driver.js';
import { clamp } from '../src/physics/v2Forces.js';
import { INTERLAGOS_HANDLING_CORNERS } from '../src/lab/handlingScenarios.js';
import { handlingEntrants } from '../src/lab/handlingScenarios.js';
import { createLabSession } from '../src/lab/session.js';
import { createDiagnosticDriver,createPassageMeasurement,diagnosticOffset,DIAGNOSTIC_DRIVER_VERSION } from '../src/lab/diagnosticDriver.js';

export const HANDLING_TRIAL_VERSION='3.7-handling-trials-2';
// Measured chainage on Quick-grid's experimental geometry, not surveyed apexes.
export const INTERLAGOS_CORNERS=INTERLAGOS_HANDLING_CORNERS;
export function handlingCircuit(wet=false){
 const track=createV2TrackGeometry(prepareLabCircuit(21).descriptor);
 return {track,route:prepareV2Route(track,wet)};
}
export function runCornerTrial({corner='C1',kmh=70,wet=false,mode='analog',offsetM=0,mapSteering=x=>x,
 observe=true,sampleEvery=3,substeps=8,throttleInCurve=null,throttleBias=.08,longitudinalAt,keyboardDecisionTicks=12,endM,boundsOverride,circuit=handlingCircuit(wet)}={}){
 const base=boundsOverride??INTERLAGOS_CORNERS[corner],bounds=base&&{...base,endM:endM??base.endM};
 if(!bounds||![bounds.startM,bounds.apexM,bounds.endM].every(Number.isFinite)||bounds.endM<=bounds.startM||!['analog','progressive','keyboard'].includes(mode))throw Error('Unknown handling trial');
 const {track,route}=circuit,start=route.sample(bounds.startM,offsetM);
 const world=createV2World({track,wet,substeps,calibration:V2_CALIBRATED,vehicles:[{id:'01',initial:{...start,yawRad:start.angle,speedMps:kmh/3.6}}]});
 const car=world.pose('01'),samples=[];let peakBetaRad=0,peakYawRadS=0,peakLateralM=0,offTicks=0,progressive=0,last;
 let entryKmh=null,exitKmh=null,saturationTicks=0,firstLoss=null,steps=0,travelM=0,completed=false,digital=0,minCornerKmh=Infinity,apex=null,apexDistance=Infinity;
 const maxTicks=Math.ceil(60*Math.max(20,1.8*(bounds.endM-bounds.startM)/(kmh/3.6)));
 for(let tick=0;tick<maxTicks;tick++){
  const proj=track.project(car),body=bodyVelocity(car),speed=Math.hypot(car.vxMps,car.vyMps);
  const look=clamp(3.5+speed*.30,5,18),target=route.sample(proj.sM+look,offsetM);
  const heading=speed>2?Math.atan2(car.vyMps,car.vxMps):car.yawRad;
  const beta=angleDelta(heading,car.yawRad),error=angleDelta(Math.atan2(target.yM-car.yM,target.xM-car.xM),heading);
  const curvature=2*Math.sin(error)/Math.max(2,Math.hypot(target.xM-car.xM,target.yM-car.yM));
  const wheelAngle=Math.atan((p.cgToFrontM+p.cgToRearM)*curvature)+.65*beta+.16*(speed*curvature-car.yawRateRadS);
  const ideal=clamp(wheelAngle/p.maxSteerRad,-1,1);
  progressive+=clamp(ideal-progressive,-.04,.04);
  // A scripted sign-only keyboard follower, never presented as human driving.
  if(tick%Math.max(1,keyboardDecisionTicks)===0)digital=Math.abs(ideal)<.005?0:Math.sign(ideal);
  const raw=mode==='analog'?ideal:mode==='progressive'?progressive:digital;
  const steer=mapSteering(raw,{tick,speedMps:speed,wet,yawRateRadS:car.yawRateRadS,
   frontFlowRad:Math.atan2(body.latMps+car.yawRateRadS*p.cgToFrontM,Math.max(2,Math.abs(body.longMps))),car});
  const speedError=kmh/3.6-speed;
  const longitudinal=longitudinalAt?.({tick,sM:proj.sM,speedMps:speed})??{
   throttle:throttleInCurve??clamp(throttleBias+.20*speedError,0,1),brake:clamp(-.25*(speedError+.3),0,1)};
  const action={...longitudinal,steer};
  const previous={xM:car.xM,yM:car.yM};last=world.step(()=>action)['01'];steps++;
  travelM+=Math.hypot(car.xM-previous.xM,car.yM-previous.yM);
  const pos=track.project(car),b=bodyVelocity(car),betaRad=Math.atan2(b.latMps,b.longMps);
  if(Math.abs(pos.sM-bounds.apexM)<apexDistance){apexDistance=Math.abs(pos.sM-bounds.apexM);apex={tick:tick+1,sM:pos.sM,speedKmh:last.speedMps*3.6,betaRad,steerRad:car.steerRad,ay:last.ay,command:action,surfaces:last.surfaces};}
  const outside=last.surfaces.some(id=>!['TARMAC','KERB'].includes(id));
  if(pos.sM>=bounds.apexM-45&&pos.sM<=bounds.endM)minCornerKmh=Math.min(minCornerKmh,last.speedMps*3.6);
  offTicks+=Number(outside);peakBetaRad=Math.max(peakBetaRad,Math.abs(betaRad));peakYawRadS=Math.max(peakYawRadS,Math.abs(car.yawRateRadS));peakLateralM=Math.max(peakLateralM,Math.abs(pos.lateralM-offsetM));
  const saturated=last.tires.some(t=>Math.hypot(t.longN/t.peakLongN,t.latN/t.peakLatN)>.98);saturationTicks+=Number(saturated);
  if(entryKmh===null&&pos.sM>=bounds.startM+20)entryKmh=last.speedMps*3.6;
  if(!firstLoss&&(outside||Math.abs(betaRad)>.45))firstLoss={tick:tick+1,sM:pos.sM,betaRad,surfaces:last.surfaces,reason:outside?'surface-excursion':'large-sideslip',speedKmh:last.speedMps*3.6};
  if(observe&&tick%sampleEvery===0)samples.push({tick:tick+1,sM:pos.sM,lateralM:pos.lateralM,speedKmh:last.speedMps*3.6,raw,ideal,steer,appliedRad:car.steerRad,betaRad,yawRateRadS:car.yawRateRadS,latMps:b.latMps,ay:last.ay,
   xM:car.xM,yM:car.yM,longMps:b.longMps,requestedRad:steer*p.maxSteerRad,lateralErrorM:pos.lateralM-offsetM,
   edgeClearanceM:Math.min(track.descriptor.leftM-pos.lateralM,track.descriptor.rightM+pos.lateralM),
   throttle:action.throttle,brake:action.brake,surfaces:last.surfaces,tires:last.tires.map(t=>({loadN:t.normalN,fx:t.longN,fy:t.latN,slip:t.slipRatio,alpha:t.relaxedSlipAngleRad,utilization:Math.hypot(t.peakLongN>0?t.longN/t.peakLongN:0,t.peakLatN>0?t.latN/t.peakLatN:0)}))});
  if(pos.sM>=bounds.endM&&pos.sM<bounds.endM+80){completed=true;exitKmh=last.speedMps*3.6;break;}
  if(Math.abs(betaRad)>Math.PI/2||Math.abs(pos.lateralM)>35||tick>300&&last.speedMps<.5)break;
 }
 return {corner,kmh,wet,mode,offsetM,throttleBias,endM:bounds.endM,timeLimitS:maxTicks/60,keyboardDecisionTicks,entryKmh,apex,exitKmh,minCornerKmh:Number.isFinite(minCornerKmh)?minCornerKmh:null,completed,steps,travelM,peakBetaRad,peakYawRadS,peakLateralM,offTicks,saturationTicks,firstLoss,
  clean:completed&&offTicks===0&&peakBetaRad<.45,metrics:world.metrics,state:structuredClone(car),samples};
}
export function runCornerMatrix(options={}){
 return [false,true].flatMap(wet=>{const circuit=handlingCircuit(wet);return Object.entries(INTERLAGOS_CORNERS).flatMap(([corner,c])=>c.speedsKmh.flatMap(kmh=>['analog','progressive','keyboard'].map(mode=>runCornerTrial({...options,circuit,corner,kmh,wet,mode}))));});
}

export function runSteeringRecoveryTrial(makeMapper, wet, decisionTicks = 6) {
 const car = createV2Vehicle({ speedMps: 23, lateralMps: -4.5, yawRateRadS: .68 }, V2_CALIBRATED);
 const mapper = makeMapper();
 const samples = [];
 let digital = 0;
 let recoveredS = null;
 for (let tick = 0; tick < 240; tick++) {
  const body = bodyVelocity(car);
  const beta = Math.atan2(body.latMps, body.longMps);
  if (tick % decisionTicks === 0) {
   digital = Math.abs(beta) < .025 && Math.abs(car.yawRateRadS) < .15
    ? 0 : Math.sign(.85 * beta - .08 * car.yawRateRadS);
  }
  const steer = mapper.at(tick, digital, {
   speedMps: Math.hypot(car.vxMps, car.vyMps), wet, yawRateRadS: car.yawRateRadS,
   frontFlowRad: Math.atan2(body.latMps + car.yawRateRadS * p.cgToFrontM,
    Math.max(2, Math.abs(body.longMps)))
  });
  stepV2(car, { steer, throttle: 0, brake: 0 }, { wet });
  const result = bodyVelocity(car);
  const betaRad = Math.atan2(result.latMps, result.longMps);
  samples.push({ tick: tick + 1, digital, steer, appliedRad: car.steerRad, betaRad, yawRateRadS: car.yawRateRadS });
  if (Math.abs(betaRad) < .045 && Math.abs(car.yawRateRadS) < .2) recoveredS ??= (tick + 1) / 60;
 }
 return { wet, decisionTicks, recoveredS, samples };
}
export async function runDiagnosticPassage({corner,kmh,wet=false,observe=true,sampleEvery=6}){
 const {track}=handlingCircuit(wet),bounds=INTERLAGOS_CORNERS[corner];
 if(!bounds)throw Error('Unknown diagnostic corner');
 const session=createLabSession({descriptor:track.descriptor,entrants:handlingEntrants(corner,kmh,{offsetM:diagnosticOffset(corner)}),
  wet,countdownTicks:0,diagnosticId:'01',diagnosticControlsAt:createDiagnosticDriver(track,{corner,targetKmh:kmh,wet}),
  experimentEndM:bounds.endM,timeoutSeconds:60});
 const measurement=createPassageMeasurement(bounds),samples=[];
 while(!session.ended){
  session.step();
  const t=session.telemetry();
  measurement.sample(t);
  if(observe&&session.tick%sampleEvery===0){
   const pose=session.poses()[0];
   samples.push({...t,xM:pose.x,yM:pose.y,lateralErrorM:t.lateralM-diagnosticOffset(corner),
    edgeClearanceM:Math.min(track.leftM-t.lateralM,track.rightM+t.lateralM),requestedRad:t.command.steer*p.maxSteerRad});
  }
 }
 return {version:DIAGNOSTIC_DRIVER_VERSION,corner,kmh,wet,offsetM:diagnosticOffset(corner),...measurement.read(),
  ending:session.snapshot().ending,metrics:session.snapshot().metrics,hash:await session.hash(),samples};
}

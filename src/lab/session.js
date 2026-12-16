import { createV2RaceRuntime } from './v2Race.js';
import { createV2TrackGeometry } from '../physics/v2TrackGeometry.js';
import { V2_CALIBRATED } from '../physics/v2Calibration.js';
import { GT3_V2 } from '../physics/v2Parameters.js';
import { bodyVelocity } from '../physics/v2Vehicle.js';
import { stableSerialize } from '../ml/lineage/baselineManifest.js';

export const LAB_VERSION = '3.6-browser-lab-2';
export const LAB_TRACKS = Object.freeze({ Monza:16, Monaco:8, Interlagos:21, Spa:14 });
export function labGrid(count, seed, spacing = count === 20 ? 8 : 10) {
  let state=seed>>>0;
  return Array.from({length:count},(_,i)=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return {id:String(i+1).padStart(2,'0'),sM:-i*spacing,speedMps:0,
      offsetM:(i%2?-1:1)*(1.1+(state/2**32-0.5)*0.15)};
  });
}
export const sanitizeCommand = value => ({
  steer: Math.max(-1,Math.min(1,Number.isFinite(value?.steer)?value.steer:0)),
  throttle: Math.max(0,Math.min(1,Number.isFinite(value?.throttle)?value.throttle:0)),
  brake: Math.max(0,Math.min(1,Number.isFinite(value?.brake)?value.brake:0))
});
export function createLabSession({descriptor,entrants,wet=false,laps=1,humanId=null,controlsAt=()=>({}),
  diagnosticId=null,diagnosticControlsAt,experimentEndM=null,
  timeoutSeconds=360*laps, countdownTicks=180, profileClock, stopWhenAllFinished=true, diagnostics=false, competitive,
  raceRules, racecraft, onCommand, onHumanLap, timingRevision, calibration=V2_CALIBRATED}={}) {
  const maxLaps=raceRules?.maxLaps??5, maxCountdown=raceRules?.maxCountdownTicks??180;
  const finishWindow=raceRules?.finishWindowSeconds??null;
  if(!Number.isInteger(laps)||laps<1||laps>maxLaps||!Number.isInteger(timeoutSeconds)||timeoutSeconds<1||timeoutSeconds>360*maxLaps
    || !Number.isInteger(countdownTicks)||countdownTicks<0||countdownTicks>maxCountdown
    || finishWindow!==null&&(!Number.isInteger(finishWindow)||finishWindow<1)) throw Error('Invalid laboratory session');
  const track=createV2TrackGeometry(descriptor);
  if(humanId && !entrants.some(e=>e.id===humanId)) throw Error('Unknown human pilot');
  if(diagnosticId && (humanId||entrants.length!==1||entrants[0].id!==diagnosticId||typeof diagnosticControlsAt!=='function'))throw Error('Invalid diagnostic pilot');
  if(experimentEndM!==null&&(!diagnosticId||!Number.isFinite(experimentEndM)||experimentEndM<=entrants[0].sM||experimentEndM>=track.lengthM))throw Error('Invalid experiment endpoint');
  const controlledId=diagnosticId??humanId,controller=diagnosticId?diagnosticControlsAt:controlsAt;
  const race=createV2RaceRuntime({track,entrants,wet,laps,calibration,profileClock,diagnostics,racecraft,competitive:diagnosticId?undefined:competitive,
    onCommand, observeLapId:humanId, onLap:onHumanLap, timingRevision,
    externalControlKind:diagnosticId?'diagnostic':'human',
    externalControls:controlledId?(id,tick)=>{if(id!==controlledId)return undefined;
      const p=race.world.pose(id),v=bodyVelocity(p);return sanitizeCommand(controller(tick,{xM:p.xM,yM:p.yM,yawRad:p.yawRad,vxMps:p.vxMps,vyMps:p.vyMps,speedMps:Math.hypot(p.vxMps,p.vyMps),yawRateRadS:p.yawRateRadS,
        frontFlowRad:Math.atan2(v.latMps+p.yawRateRadS*GT3_V2.cgToFrontM,Math.max(2,Math.abs(v.longMps)))}));}:undefined});
  let countdown=countdownTicks, ended=false, disposed=false, ending=null, firstFinishTick=null;
  let previous=race.readout(),current=previous;
  return {
    get tick(){return race.world.tick;}, get countdown(){return countdown;}, get ended(){return ended;}, get lengthM(){return track.lengthM;},
    get remainingAfterFinish(){
      return firstFinishTick===null?null:Math.max(0,finishWindow-(race.world.tick-firstFinishTick)/60);
    },
    get profile(){return {ai:{...race.profile},physics:{...race.world.profile},cache:{...race.cacheMetrics}};},
    step() {
      if(disposed||ended)return false;
      if(countdown>0){countdown--;return false;}
      previous=current; race.step(); current=race.readout();
      if(stopWhenAllFinished&&race.finished===entrants.length||race.world.tick>=timeoutSeconds*60){ended=true;ending=race.finished===entrants.length?'completed':'timeout';}
      if(finishWindow!==null&&race.finished>0&&firstFinishTick===null)firstFinishTick=race.world.tick;
      if(!ended&&firstFinishTick!==null&&race.world.tick-firstFinishTick>=finishWindow*60){ended=true;ending='checkered-timeout';}
      if(experimentEndM!==null){const sM=track.project(race.world.pose(diagnosticId)).sM;
        if(sM>=experimentEndM&&sM<experimentEndM+80){ended=true;ending='experiment';}}
      return true;
    },
    poses(alpha=1) {
      const t=Math.max(0,Math.min(1,alpha));
      return current.map((p,i)=>{let d=p.angle-previous[i].angle;d=Math.atan2(Math.sin(d),Math.cos(d));
        return {...p,surfaces:p.surfaces.slice(),x:previous[i].x+(p.x-previous[i].x)*t,y:previous[i].y+(p.y-previous[i].y)*t,angle:previous[i].angle+d*t};});
    },
    snapshot() {
      const s=race.snapshot();
      return {...s,version:LAB_VERSION,ending,countdown,
        results:s.drivers.map(d=>({...d,status:d.finished?'FINISHED':ending==='experiment'?'EXPERIMENT_END':ended?'DNF':'RACING'}))};
    },
    async hash() {
      const data=new TextEncoder().encode(stableSerialize(race.hashState()));
      return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
    },
    stateForComparison(){return race.hashState();},
    telemetry(id=controlledId){return race.telemetry(id);},
    lapSeconds(id){return race.lapSeconds(id);},
    racingGuide(){
      if(!race.racingLine)return null;
      const {route,racingLine}=race;
      const line=racingLine.points();
      const sample=(offset)=>line.filter((_,i)=>i%3===0).map(p=>route.sample(p.sM,offset));
      return {line,center:sample(0),left:sample(track.leftM),right:sample(-track.rightM),closed:track.closed};
    },
    renderableState(){return race.renderableState();},
    dispose(){disposed=true;}
  };
}

// Render cadence never enters the physical state. A suspended frame pauses and
// discards wall-time debt; the user must explicitly resume.
export function createLabClock(step,{onPause=()=>{},maxGapMs=250}={}) {
  let last=null,elapsed=0,processed=0,paused=false,disposed=false;
  return {
    get paused(){return paused;}, get elapsedMs(){return elapsed;},
    frame(now){
      if(disposed||paused)return {ticks:0,alpha:0};
      if(last===null){last=now;return {ticks:0,alpha:0};}
      const delta=now-last;last=now;
      if(!Number.isFinite(delta)||delta<0||delta>maxGapMs){this.pause('suspended');return {ticks:0,alpha:0};}
      elapsed+=delta;
      const target=Math.floor(elapsed*60/1000+1e-7),count=target-processed;
      while(processed<target){step();processed++;}
      return {ticks:count,alpha:Math.max(0,Math.min(1,elapsed*60/1000-processed))};
    },
    pause(reason='manual'){if(disposed||paused)return;paused=true;last=null;onPause(reason);},
    resume(){if(disposed)return;paused=false;last=null;},
    dispose(){disposed=true;paused=true;last=null;}
  };
}

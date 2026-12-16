import './lab.css';
import { state, backToMenu } from '../game.js';
import { canvas, ctx } from '../canvas.js';
import { generateTrackPath, drawTrack } from '../track.js';
import { mainCamera } from '../camera.js';
import { drawCarAppearance, getCarSprite, CAR_VISUAL_SCALE } from '../carAppearance.js';
import { BODY_LENGTH_M, BODY_WIDTH_M } from '../physics/v2CollisionGeometry.js';
import { drawMinimap } from '../minimap.js';
import { BOT_CONFIGS } from '../constants.js';
import { prepareLabCircuit } from './circuit.js';
import { createLabInput, LAB_STEERING_MODES } from './input.js';
import { HUMAN_STEERING_VERSION } from './steering.js';
import { PRECISION_STEERING } from './precisionSteering.js';
import { handlingEntrants, INTERLAGOS_HANDLING_CORNERS } from './handlingScenarios.js';
import { createDiagnosticDriver, createPassageMeasurement, diagnosticOffset, DIAGNOSTIC_DRIVER_VERSION } from './diagnosticDriver.js';
import { createV2TrackGeometry } from '../physics/v2TrackGeometry.js';
import { LAB_TRACKS, LAB_VERSION, createLabClock, createLabSession, labGrid } from './session.js';
import { COMPETITIVE_LEVELS, competitivePilotStyle } from '../ai/gt3V2Competitive.js';
import { createRacingLineOverlay } from './racingLineOverlay.js';
import { getPilotName } from '../auth.js';
import { MAX_LAPS } from '../raceSettings.js';
import { renderStartLights } from '../raceStart.js';
import { PHYSICS_TICK_HZ } from '../physics/v2Parameters.js';
import { QUICK_RACE_COUNTDOWN_TICKS, QUICK_RACE_FINISH_WINDOW_SECONDS, V2_SESSION_PHYSICS, quickRaceEntrants, quickRaceResult } from './quickRaceV2.js';
import { createQuickRaceResults, mountQuickRaceV2Settings } from './quickRaceV2View.js';
import { V2_OPTIMIZED_PLANNER_VERSION } from '../ai/gt3V2RacecraftOptimized.js';
import { captureQuickRaceInitial, createQuickRaceReplayStream, quickRaceReplayIdentity, validateQuickRaceReplay } from './quickRaceReplay.js';
import { loadV2Replay, quickRaceRecordIdentity, saveV2BestLap, saveV2Replay } from './quickRaceStorage.js';
import { historicalReplayEnvironment } from '../diagnostics/historicalReplayEnvironment.js';
import { RECALIBRATION_PROBE } from '../diagnostics/recalibrationProbe.js';

export const labAllowed = () => Boolean(import.meta.env.DEV && ['localhost','127.0.0.1','[::1]'].includes(location.hostname));
const byId=id=>document.getElementById(id);
const setText=(id,value)=>{const n=byId(id);if(n&&n.textContent!==String(value))n.textContent=String(value);};
const percentile=(a,q)=>a.length?[...a].sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor((a.length-1)*q))]:0;
// Fit only the existing opaque artwork (~5.4 x 2.2 m before its art scale) to
// the V2 body envelope. Transparent sprite padding never defines a collider.
const artworkScale=Math.min(BODY_LENGTH_M/(5.4*CAR_VISUAL_SCALE),BODY_WIDTH_M/(2.2*CAR_VISUAL_SCALE));
const spriteOrigin=Object.freeze({x:0,y:0,angle:0});

export function initV2Lab() {
  if(!labAllowed()||byId('v2-lab-launch'))return;
  const replayIdentity=async (config,descriptor,entrants,historicalSource)=>{
    const {browserReplayEnvironment}=await import('./quickRaceReplayEnvironment.js');
    return quickRaceReplayIdentity({config,descriptor,entrants,
      ...historicalReplayEnvironment(await browserReplayEnvironment(),historicalSource)});
  };
  const quickRaceMenu=mountQuickRaceV2Settings(async id=>{
    const replay=await loadV2Replay(id);
    const config=await validateQuickRaceReplay(replay,validated=>
      replayIdentity(validated,prepareLabCircuit(validated.trackId).descriptor,quickRaceEntrants(validated),replay.initial?.context?.sourceSha256));
    return ()=>start(config,config,replay);
  });
  let current=null,starts=0,disposals=0;
  const launch=document.createElement('button');
  launch.id='v2-lab-launch';launch.type='button';launch.className='v2-lab-launch';launch.textContent='Physics V2 — Laboratório';
  byId('start-race').insertAdjacentElement('afterend',launch);
  const dialog=document.createElement('dialog');dialog.id='v2-lab-dialog';dialog.className='v2-lab-dialog';
  dialog.setAttribute('aria-labelledby','v2-lab-title');
  dialog.innerHTML=`<form method="dialog"><h2 id="v2-lab-title">Physics V2 — Laboratório</h2>
    <p>Experimento local. Câmbio automático, ABS e TC físicos. Recordes e telemetria competitiva não são gravados.</p>
    <label for="v2-lab-track">Circuito</label><select id="v2-lab-track">${Object.entries(LAB_TRACKS).map(([n,id])=>`<option value="${id}">${n}</option>`).join('')}</select>
    <label for="v2-lab-condition">Pista</label><select id="v2-lab-condition"><option value="dry">Seca</option><option value="wet">Molhada</option></select>
    <label for="v2-lab-mode">Participação</label><select id="v2-lab-mode"><option value="drive">Dirigir</option><option value="watch">Observar bots</option><option value="diagnostic">Bot de diagnóstico — curva isolada</option></select>
    <label for="v2-lab-count">Carros no grid</label><select id="v2-lab-count">${[1,2,4,10,20].map(n=>`<option>${n}</option>`).join('')}</select>
    <label for="v2-lab-bots">IA dos adversários</label><select id="v2-lab-bots">
      <option value="legacy">3.7.1 — referência</option><option value="beginner">3.8 — Iniciante</option><option value="intermediate">3.8 — Intermediário</option>
      <option value="advanced">3.8 — Avançado</option><option value="pro">3.8 — Profissional</option><option value="elite">3.8 — Elite</option></select>
    <label for="v2-lab-laps">Voltas</label><input id="v2-lab-laps" type="number" min="1" max="5" value="1">
    <label for="v2-lab-steering">Direção por teclado</label><select id="v2-lab-steering"><option value="precision">Precisão 3.7.1</option><option value="progressive">Progressiva 3.7 — comparação</option><option value="bounded">Progressiva anterior — comparação</option><option value="raw">Original 3.6 — comparação</option></select>
    <label for="v2-lab-experiment">Sessão</label><select id="v2-lab-experiment"><option value="race">Corrida</option><option value="C1">Repetir curva 1 — Interlagos</option><option value="C3">Repetir curva 3 — Curva do Sol</option><option value="C6">Repetir curva 6 — Interlagos</option></select>
    <label for="v2-lab-entry-speed">Velocidade inicial do ensaio (km/h)</label><input id="v2-lab-entry-speed" type="number" min="20" max="180" value="70">
    <p>Ensaios de curva iniciam uma nova sessão com um carro em Interlagos. R reinicia o mesmo ensaio. A direção progressiva reduz a amplitude na entrada e libera curso quando você contraesterça. Não escolhe a direção nem corrige posição ou guinada por conta própria.</p>
    <p>O bot de diagnóstico usa acelerador, freio e direção físicos em uma curva isolada; não é o bot competitivo. A velocidade inicial também é seu alvo, sem garantia da velocidade durante a curva. O ensaio termina ao sair do trecho.</p>
    <label class="v2-check"><input id="v2-lab-telemetry" type="checkbox"> Telemetria de dirigibilidade local (exportação opcional)</label>
    <label class="v2-check"><input id="v2-lab-profile" type="checkbox"> Coletar tempos e abrir diagnóstico</label>
    <label class="v2-check"><input id="v2-lab-line" type="checkbox"> Mostrar racing line da IA 3.8</label>
    <p id="v2-lab-error" role="status"></p><div class="v2-actions"><button value="cancel">Voltar</button><button id="v2-lab-start" type="button">Entrar no laboratório</button></div></form>`;
  document.body.append(dialog);
  launch.addEventListener('click',()=>{setText('v2-lab-error','');byId('v2-lab-track').value=Object.values(LAB_TRACKS).includes(state.selectedTrack)?state.selectedTrack:21;dialog.showModal();});
  byId('v2-lab-start').addEventListener('click',()=>{
    try { start({trackId:Number(byId('v2-lab-track').value),wet:byId('v2-lab-condition').value==='wet',
      count:Number(byId('v2-lab-count').value),human:byId('v2-lab-mode').value==='drive',diagnostic:byId('v2-lab-mode').value==='diagnostic',laps:Number(byId('v2-lab-laps').value),
      profiling:byId('v2-lab-profile').checked,steeringMode:byId('v2-lab-steering').value,
      botLevel:byId('v2-lab-bots').value,lineOverlay:byId('v2-lab-line').checked,
      corner:byId('v2-lab-experiment').value,entryKmh:Number(byId('v2-lab-entry-speed').value),telemetry:byId('v2-lab-telemetry').checked});dialog.close(); }
    catch(error){setText('v2-lab-error',error.message);}
  });
  function start(options={},quickRace=null,playback=null) {
    const requestedAt=performance.now();
    if(!labAllowed()||state.onlineSession||quickRace&&(state.isRunning||state.racePhase==='loading'))throw Error('A Physics V2 exige uma sessão local offline.');
    const config={trackId:21,wet:false,count:1,human:true,laps:1,seed:17,profiling:false,steeringMode:'precision',corner:'race',entryKmh:70,telemetry:false,botLevel:'legacy',lineOverlay:false,...options};
    if(config.experimentalProbe&&(config.human||config.diagnostic||!config.profiling||quickRace||playback)) {
      throw Error('A sonda de recalibração exige uma sessão automatizada de perfil no laboratório.');
    }
    if(!LAB_STEERING_MODES.includes(config.steeringMode)||!['race','C1','C3','C6'].includes(config.corner))throw Error('Configuração de dirigibilidade inválida.');
    if(config.botLevel!=='legacy'&&!Object.hasOwn(COMPETITIVE_LEVELS,config.botLevel))throw Error('Dificuldade V2 inválida.');
    const steeringVersion = {
      precision: PRECISION_STEERING.version, progressive: HUMAN_STEERING_VERSION,
      bounded: 'progressiva anterior', raw: 'original 3.6'
    }[config.steeringMode];
    if(config.diagnostic&&config.corner==='race')throw Error('Escolha uma curva isolada para o bot de diagnóstico.');
    if(config.corner!=='race'){handlingEntrants(config.corner,config.entryKmh);Object.assign(config,{trackId:21,count:1,human:!config.diagnostic});}
    if(config.diagnostic)config.telemetry=true;
    if((!quickRace&&![1,2,4,10,20].includes(config.count))||!Object.values(LAB_TRACKS).includes(config.trackId))throw Error('Grid ou circuito inválido.');
    current?.dispose();backToMenu();
    const prepared=config.fixture?{descriptor:config.fixture.descriptor}:prepareLabCircuit(config.trackId);
    const input=createLabInput({steeringMode:config.steeringMode,recordTape:!quickRace}),controller=new AbortController(),signal=controller.signal;
    const handlingSamples=[];let handlingDropped=0,lastHandlingTick=-1;
    const telemetryCorners=quickRace?.trackId===LAB_TRACKS.Interlagos?Object.entries(INTERLAGOS_HANDLING_CORNERS):null;
    const sampleKeys=['frames','frameWork','render','canvas','hud','ticks'];
    const madeAt=performance.now(),samples={...Object.fromEntries(sampleKeys.map(key=>[key,[]])),longFrames:0,startedAt:madeAt,initMs:0};
    const droppedSamples=Object.fromEntries(sampleKeys.map(key=>[key,0]));
    const competitive=config.botLevel!=='legacy'&&config.corner==='race'&&(!config.human||config.count>1)
      ? {level:config.botLevel,stabilized:true,
        ...(config.botLevel==='elite'&&config.count===1&&!config.human&&!config.fixture&&{qualification:true})} : undefined;
    const grid=quickRace?quickRaceEntrants(quickRace):config.fixture?.entrants??(config.corner==='race'?labGrid(config.count,config.seed):handlingEntrants(config.corner,config.entryKmh,{offsetM:config.diagnostic?diagnosticOffset(config.corner):0}));
    const entrants=competitive&&!quickRace?grid.map((entrant,i)=>({...entrant,pilotId:entrant.pilotId??BOT_CONFIGS[i%BOT_CONFIGS.length].pilotId})):grid;
    if(entrants.length!==config.count)throw Error('Grid de ensaio incompatível.');
    const replayStream=quickRace&&(playback||options.recordReplay)?createQuickRaceReplayStream(config.count,playback):null;
    let recordIdentity, replayError=null, replayReady=!playback;
    const recordLap=async (lapSeconds,valid)=>{
      if(!valid)return;
      try {
        recordIdentity??=quickRaceRecordIdentity(quickRace,prepared.descriptor);
        if(await saveV2BestLap(await recordIdentity,{lapSeconds,valid})&&!signal.aborted) {
          setText('quick-race-v2-lap-status',`Recorde V2 salvo · ${lapSeconds.toFixed(3)} s`);
        }
      } catch {
        if(!signal.aborted)setText('quick-race-v2-lap-status','Não foi possível salvar o recorde local.');
      }
    };
    const session=createLabSession({...prepared,entrants,wet:config.wet,laps:config.laps,
      humanId:config.human?'01':null,controlsAt:(tick,context)=>playback?replayStream.human(tick):
        replayStream?replayStream.human(tick,input.at(tick,{...context,wet:config.wet})):input.at(tick,{...context,wet:config.wet}),
      onCommand:replayStream?.command,onHumanLap:quickRace&&!playback?recordLap:undefined,
      ...(quickRace&&{countdownTicks:QUICK_RACE_COUNTDOWN_TICKS,
        racecraft:quickRace.planner===V2_OPTIMIZED_PLANNER_VERSION,
        raceRules:{maxLaps:MAX_LAPS,maxCountdownTicks:QUICK_RACE_COUNTDOWN_TICKS,finishWindowSeconds:QUICK_RACE_FINISH_WINDOW_SECONDS}}),
      ...(config.diagnostic?{diagnosticId:'01',diagnosticControlsAt:createDiagnosticDriver(createV2TrackGeometry(prepared.descriptor),{corner:config.corner,targetKmh:config.entryKmh,wet:config.wet}),experimentEndM:INTERLAGOS_HANDLING_CORNERS[config.corner].endM}:{}),
      profileClock:config.profiling?()=>performance.now():undefined,competitive,timingRevision:config.timingRevision,
      calibration:config.experimentalProbe?RECALIBRATION_PROBE.calibration:undefined});
    const replayInitial=replayStream&&!playback?captureQuickRaceInitial(session,replayIdentity(quickRace,prepared.descriptor,entrants))
      .catch(error=>{replayError=error;}):null;
    const guide=config.lineOverlay?session.racingGuide():null;
    const overlay=guide?createRacingLineOverlay(guide):null;
    const focusIndex=config.human?1:0;
    let overlayTick=-1;
    const passage=config.diagnostic?createPassageMeasurement(INTERLAGOS_HANDLING_CORNERS[config.corner]):null;
    const inputOrigin=config.diagnostic?DIAGNOSTIC_DRIVER_VERSION:'keyboard events; human or automation must be declared separately';
    const savedCamera={...mainCamera};
    const savedTrack={selectedTrack:state.selectedTrack,trackCondition:state.trackCondition,trackPath:state.trackPath,
      selectedTrackData:state.selectedTrackData,rawWaypoints:state.rawWaypoints,totalTrackLength:state.totalTrackLength};
    state.selectedTrack=config.trackId;state.trackCondition=config.wet?'wet':'dry';generateTrackPath(config.trackId);
    if(config.fixture) {
      let distance=0;const points=prepared.descriptor.points;
      state.trackPath=points.map((p,i)=>{const b=points[(i+1)%points.length],dx=b.xM-p.xM,dy=b.yM-p.yM,len=Math.hypot(dx,dy)||1;
        const row={x:p.xM,y:p.yM,z:0,angle:Math.atan2(dy,dx),normalX:-dy/len,normalY:dx/len,segmentLength:len,cumulativeDistance:distance,curvature:0,slope:0};distance+=len;return row;});
      state.totalTrackLength=session.lengthM;state.rawWaypoints=state.trackPath;
      state.selectedTrackData={...state.selectedTrackData,id:'v2-synthetic',name:'Ensaio sintético',location:'Laboratório — geometria sintética',lengthKm:`${(session.lengthM/1000).toFixed(2)} km`,
        trackWidth:prepared.descriptor.leftM+prepared.descriptor.rightM,escapeType:'runoff'};
    }
    const hudIds=['top-pos','top-lap','top-time','player-name','wake-status','speed-val','gear-val','mode-tag','tyre-status','assist-status','shift-text'];
    const savedHud=hudIds.map(id=>({id,text:byId(id).textContent,style:byId(id).style.cssText}));
    const previousLeaderboard=byId('hud-leaderboard').innerHTML;
    const boostDisplay=byId('boost-hud').style.display,rpmStyle=byId('rpm-bar').style.cssText;
    byId('boost-hud').style.display='none';byId('menu').style.display='none';
    document.body.classList.add('v2-lab-active');
    const toolbar=document.createElement('section');toolbar.id='v2-lab-toolbar';toolbar.className='v2-lab-toolbar';toolbar.setAttribute('aria-label',quickRace?'Controles da corrida candidata':'Controles do laboratório');
    toolbar.innerHTML='<strong>Physics V2 — Laboratório</strong><span id="v2-lab-status" role="status"></span><div class="v2-actions"><button id="v2-lab-pause">Pausar</button><button id="v2-lab-restart">Reiniciar</button><button id="v2-lab-tech" aria-pressed="false">Diagnóstico</button><button id="v2-lab-exit">Menu</button></div>';
    const tech=document.createElement('pre');tech.id='v2-lab-technical';tech.className='v2-lab-technical';tech.hidden=!config.profiling;tech.setAttribute('aria-label','Diagnóstico físico');
    document.body.append(toolbar,tech);
    if(quickRace){
      toolbar.querySelector('strong').textContent=playback?'Physics V2 — Replay':'Physics V2 — Corrida rápida';
      setText('v2-lab-exit','Voltar à V1');
      const status=document.createElement('span');status.id='quick-race-v2-lap-status';status.setAttribute('role','status');
      toolbar.querySelector('.v2-actions').before(status);
    }
    if(config.telemetry){const download=document.createElement('button');download.id='v2-lab-export';download.textContent='Exportar telemetria local';
      toolbar.querySelector('.v2-actions').append(download);download.addEventListener('click',()=>{
        const data={schema:'gt3-v2-human-handling-session/1',physics:V2_SESSION_PHYSICS,steeringVersion:config.human?steeringVersion:null,config,
          inputOrigin,passage:passage?.read(),humanV3:false,supportsTraining:false,droppedSamples:handlingDropped,samples:handlingSamples};
        const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`quick-grid-v2-handling-${config.corner}-${Date.now()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      },{signal});}
    const cars=[...entrants].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map((e,i)=>{
      const human=config.human&&i===0;
      const bot=BOT_CONFIGS[(quickRace&&!human?i-1:i)%BOT_CONFIGS.length];
      return {id:e.id,participantId:`v2_${i}`,name:config.diagnostic?'DIAGNÓSTICO':human?(quickRace?getPilotName():'PILOTO'):bot.name,
        color:human?'#ff2222':bot.color,isBot:!human};
    });
    cars.forEach(getCarSprite);
    const restart=()=>start(config,quickRace,playback);
    const exit=()=>{dispose();backToMenu();if(quickRace)quickRaceMenu.restoreV1();else launch.focus();};
    const exportResult=()=>quickRaceResult({config:quickRace,descriptor:prepared.descriptor,entrants,
      snapshot:session.snapshot(),stateHash:session.hash()});
    const persistReplay=replayStream&&!playback?async ()=>{
      await replayInitial;
      if(replayError)throw replayError;
      await saveV2Replay(await replayStream.finish(await exportResult(),replayInitial,quickRace));
    }:null;
    const results=quickRace?createQuickRaceResults({signal,names:new Map(cars.map(car=>[car.id,car.name])),
      restart,exit,exportResult,persistReplay,playback}):null;
    let raf=null,disposed=false,lastFrame=null,lastHud=-Infinity,snapshot=session.snapshot(),techEnabled=config.profiling||config.telemetry||Boolean(overlay);
    tech.hidden=!techEnabled;
    const record=(key,value)=>{const array=samples[key];array.push(value);if(array.length>3600){array.shift();droppedSamples[key]++;}};
    const measure=(array,fn)=>{const begun=performance.now();const value=fn();record(sampleKeys.find(key=>samples[key]===array),performance.now()-begun);return value;};
    function physicalTick(){
      if(playback&&(replayError||replayStream.error))return;
      const advanced=measure(samples.ticks,()=>session.step());
      if(advanced&&replayStream){
        replayStream.checkpoint(session);
        if(playback&&session.tick>=playback.result.ticks&&!session.ended)replayError=Error('O replay não terminou no tick esperado.');
      }
      if(advanced&&passage)passage.sample(session.telemetry());
      if(config.telemetry&&(config.human||config.diagnostic)&&session.tick>0&&session.tick%6===0&&session.tick!==lastHandlingTick){lastHandlingTick=session.tick;
        const data=session.telemetry();
        const corner=telemetryCorners?.find(([,range])=>data.sM>=range.startM&&data.sM<=range.endM)?.[0];
        const sample={...data,keyboard:config.human?input.latest:null,inputOrigin,...(telemetryCorners&&{corner:corner??null})};
        if(!telemetryCorners||corner){
          if(handlingSamples.length<12000)handlingSamples.push(sample);else handlingDropped++;
        }
      }
    }
    const clock=createLabClock(physicalTick,{onPause:reason=>{
      input.clear();cancelAnimationFrame(raf);raf=null;
      const now=performance.now(),poses=present(now,1);hud(now,poses);lastHud=now;
      setText('v2-lab-status',reason==='manual'?'Pausado':'Pausado — retome para continuar');setText('v2-lab-pause','Retomar');
    }});
    function hud(now,poses) {
      snapshot=session.snapshot();const car=poses[0],driver=snapshot.drivers.find(r=>r.id===car.id);
      const remaining=Math.max(0,session.countdown/60);
      if(quickRace)renderStartLights({phase:remaining?'countdown':'racing',lights:remaining?Math.floor((QUICK_RACE_COUNTDOWN_TICKS-session.countdown)/PHYSICS_TICK_HZ):0,releasedAt:0},
        session.tick/PHYSICS_TICK_HZ*1000);
      const finishTime=session.remainingAfterFinish;
      setText('v2-lab-status',session.ended?(snapshot.ending==='experiment'?'Ensaio encerrado — consulte as velocidades medidas':snapshot.ending.endsWith('timeout')?'Encerrada por tempo — veja DNF na classificação':'Bandeirada — corrida encerrada'):
        remaining?`Largada em ${Math.ceil(remaining)}…`:playback?'Replay · comandos gravados':finishTime!==null?`Bandeirada · ${Math.ceil(finishTime)} s para concluir`:car.finished?'Bandeirada — controle automático pós-chegada':config.diagnostic?'Bot de diagnóstico · curva isolada':config.human?'Teclado · câmbio automático':'Bots autônomos');
      setText('top-pos',`POS: ${driver.position}º / ${config.count}`);setText('top-lap',`VOLTA: ${Math.min(config.laps,1+Math.floor(Math.max(0,car.progressM)/sessionLength))} / ${config.laps}`);
      const lapSeconds=quickRace?session.lapSeconds(car.id):session.tick/60-driver.laps.reduce((sum,seconds)=>sum+seconds,0);
      setText('top-time',`${(driver.finished?driver.finishSeconds:lapSeconds).toFixed(2)} s`);setText('player-name',cars[0].name);setText('speed-val',Math.round(car.kmh));
      setText('gear-val',car.gear);setText('mode-tag','AUTO V2');setText('shift-text',`${Math.round(car.rpm)} RPM`);
      byId('rpm-bar').style.transform=`scaleX(${Math.max(0,Math.min(1,(car.rpm-1000)/7500))})`;
      setText('tyre-status',car.surfaces.join(' / '));setText('assist-status',car.abs?'ABS ATUANDO':car.tc?'TC ATUANDO':'ABS / TC');
      setText('wake-status',`${config.wet?'MOLHADA':'SECA'} · V2`);
      byId('hud-leaderboard').textContent=snapshot.results.slice(0,20).map(r=>`${r.position}. ${cars.find(c=>c.id===r.id).name} · ${r.status==='DNF'?'DNF':r.finished?r.finishSeconds.toFixed(2)+' s':Math.floor(r.lastProgressM)+' m'}`).join('\n');
      if(techEnabled){const p=session.profile;tech.textContent=[`${LAB_VERSION} · física 3.4 preliminar · 60 Hz × 8`,
        ...(snapshot.competitive?[`IA ${snapshot.competitive.version} · ${config.botLevel} · ${snapshot.competitive.line?.kind??'referência'}`,
          `Estilo de ${cars[focusIndex].name}: ${competitivePilotStyle(entrants.find(e=>e.id===cars[focusIndex].id).pilotId).name}`]:[]),
        ...(overlay?[`Linha central clara · bordas amarelas · trajetória real em roxo`,
          `Velocidade planejada do azul ao laranja · pontos: freio vermelho, ápice branco, aceleração verde`,
          `Alvo ${(3.6*poses[focusIndex].targetMps).toFixed(0)} km/h · pneus ${session.telemetry(cars[focusIndex].id).tires.map(t=>(100*t.utilization).toFixed(0)+'%').join(' / ')}`]:[]),
        ...(passage?[`Bot de diagnóstico · alvo ${config.entryKmh} km/h (não é velocidade garantida)`,
          `Medido: entrada ${passage.read().entryKmh?.toFixed(1)??'—'} · mínimo ${passage.read().minKmh?.toFixed(1)??'—'} · ápice ${passage.read().apexKmh?.toFixed(1)??'—'} · saída ${passage.read().exitKmh?.toFixed(1)??'—'} km/h`,
          `Saídas: ${passage.read().offTicks} ticks · β máximo ${(passage.read().peakBetaRad*180/Math.PI).toFixed(1)}° · ${passage.read().completed?(passage.read().clean?'passagem limpa':'passagem com perda de controle'):'em andamento'}`]:[]),
        `FPS ${samples.frames.length?Math.round(1000/Math.max(1,percentile(samples.frames,.5))):'— (sem amostra RAF)'} · tick p95 ${percentile(samples.ticks,.95).toFixed(2)} ms`,
        config.profiling?`RacePlanner ${p.ai.planner.toFixed(1)} ms acum. · ${car.rivals} adversários previstos`:`Tempos de IA não coletados · ${car.rivals} adversários previstos`,
        `Estado ${car.state} · segurança ${car.reason}`,`β ${(car.beta*180/Math.PI).toFixed(2)}° · yaw ${car.yawRate.toFixed(3)} rad/s`,
        `Última volta ${driver.laps.at(-1)?.toFixed(2) ?? '—'} s · checkpoint ${car.gate-1}/${config.laps*3}`,
        `Superfícies ${car.surfaces.join(', ')} · aderência relativa ${car.grip?.toFixed(2) ?? '—'}`,
        config.fixture?'Ensaio sintético identificado':`Circuito experimental; ${prepared.descriptor.barriers.length} barreiras documentadas`,
        `Contatos ${snapshot.metrics.contacts} · impulsos ${snapshot.metrics.impulses} · sobreposições ${snapshot.metrics.overlaps}`,
        `${config.human?`Direção ${steeringVersion}`:'Controle automático'} · ensaio ${config.corner}`,
        ...(config.telemetry&&handlingSamples.length?[`Esterço ${(handlingSamples.at(-1).steerRad*180/Math.PI).toFixed(2)}° · lateral ${handlingSamples.at(-1).lateralMps.toFixed(2)} m/s`,
          `Pneus: ${handlingSamples.at(-1).tires.map(t=>(100*t.utilization).toFixed(0)+'%').join(' / ')}`,
          `Contraesterço ampliado: ${handlingSamples.at(-1).keyboard?.countersteer?'solicitado pelo piloto':'inativo'}`,
          `Indicadores: ${handlingSamples.at(-1).indicators.join(', ')||'sem alerta amostrado'} · ${handlingSamples.length} amostras; ${handlingDropped} descartadas`]:[]),
        input.labels,'Pausa: Esc · reiniciar: R · sem boost ou políticas V1'].join('\n');}
    }
    // Descriptor lengths come from the physical projection, never screen scale.
    const sessionLength=session.lengthM;
    const initial=session.poses()[0];mainCamera.x=initial.x;mainCamera.y=initial.y;mainCamera.rotation=-(initial.angle+Math.PI/2);
    function present(now,alpha=1) {
      const poses=session.poses(alpha);
      if(overlay&&session.tick!==overlayTick&&session.tick%12===0){
        overlayTick=session.tick;
        overlay.record(poses[focusIndex]);
      }
      measure(samples.render,()=>{
        mainCamera.update(poses[0],canvas);ctx.fillStyle='#060a08';ctx.fillRect(0,0,canvas.width,canvas.height);
        measure(samples.canvas,()=>{mainCamera.apply(ctx,canvas);drawTrack(canvas);
          overlay?.draw(ctx);
          for(const barrier of prepared.descriptor.barriers){ctx.beginPath();ctx.moveTo(barrier.a.xM,barrier.a.yM);ctx.lineTo(barrier.b.xM,barrier.b.yM);ctx.lineWidth=barrier.thicknessM;ctx.strokeStyle='#e8bc68';ctx.stroke();}
          for(const [i,pose]of poses.entries()) {const car=cars[i];car.steerAmount=pose.steer;car.brakePressure=pose.brake;car.currentSurface=pose.surfaces[0];
            ctx.save();ctx.translate(pose.x,pose.y);ctx.rotate(pose.angle);ctx.save();ctx.scale(artworkScale,artworkScale);drawCarAppearance(ctx,car,spriteOrigin);ctx.restore();
            if(techEnabled){ctx.strokeStyle='#ffd45a99';ctx.lineWidth=.08;ctx.strokeRect(-BODY_LENGTH_M/2,-BODY_WIDTH_M/2,BODY_LENGTH_M,BODY_WIDTH_M);}ctx.restore();}
          mainCamera.restore(ctx);drawMinimap(ctx,canvas,{...state,cars:poses.map((pose,i)=>({...cars[i],...pose})),gameMode:'race'});
        });
        if(now-lastHud>=100){measure(samples.hud,()=>hud(now,poses));lastHud=now;}
      });
      return poses;
    }
    function frame(now) {measure(samples.frameWork,()=>renderFrame(now));}
    function finishPresentation(){
      setText('v2-lab-pause','Encerrada');
      byId('v2-lab-pause').disabled=true;
      results?.show(snapshot,playback?()=>exportResult().then(result=>replayStream.finish(result)):null);
    }
    function stopDivergentReplay(){
      const error=replayError??replayStream?.error;
      if(!playback||!error)return false;
      pause();setText('v2-lab-status',error.message);byId('v2-lab-pause').disabled=true;return true;
    }
    function renderFrame(now) {
      raf=null;if(disposed)return;
      if(lastFrame!==null){const dt=now-lastFrame;record('frames',dt);if(dt>50)samples.longFrames++;}lastFrame=now;
      const {alpha}=clock.frame(now);if(clock.paused||stopDivergentReplay())return;
      const poses=present(now,alpha);
      if(!session.ended&&!disposed)raf=requestAnimationFrame(frame);else {hud(now,poses);finishPresentation();}
    }
    function pause(){clock.pause('manual');}
    function resume(){if(disposed||!replayReady||session.ended||document.hidden||stopDivergentReplay())return;input.clear();clock.resume();lastFrame=null;setText('v2-lab-pause','Pausar');cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);}
    function dispose(){if(disposed)return;disposed=true;controller.abort();clock.dispose();session.dispose();input.clear();cancelAnimationFrame(raf);raf=null;toolbar.remove();tech.remove();
      results?.dispose();if(quickRace)renderStartLights({phase:'idle',lights:0});
      for(const n of savedHud){byId(n.id).textContent=n.text;byId(n.id).style.cssText=n.style;}
      byId('hud-leaderboard').innerHTML=previousLeaderboard;byId('boost-hud').style.display=boostDisplay;byId('rpm-bar').style.cssText=rpmStyle;
      Object.assign(state,savedTrack);Object.assign(mainCamera,savedCamera);document.body.classList.remove('v2-lab-active');state.experimentalSession=null;current=null;disposals++;byId('menu').style.display='block';}
    window.addEventListener('keydown',e=>{if(e.target.closest?.('input,select,textarea,dialog'))return;
      if(e.code==='Escape'){e.preventDefault();clock.paused?resume():pause();}
      else if(e.code==='KeyR'&&!e.repeat){e.preventDefault();restart();}
      else if(!playback&&!clock.paused&&!session.ended)input.down(e);},{signal});
    window.addEventListener('keyup',e=>input.up(e),{signal});window.addEventListener('blur',()=>clock.pause('blur'),{signal});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)clock.pause('hidden');},{signal});
    document.addEventListener('freeze',()=>clock.pause('frozen'),{signal});
    window.addEventListener('pagehide',()=>clock.pause('hidden'),{signal});
    byId('v2-lab-pause').addEventListener('click',()=>{clock.paused?resume():pause();canvas.focus();},{signal});
    byId('v2-lab-restart').addEventListener('click',restart,{signal});byId('v2-lab-exit').addEventListener('click',exit,{signal});
    byId('v2-lab-tech').addEventListener('click',()=>{techEnabled=!techEnabled;tech.hidden=!techEnabled;byId('v2-lab-tech').setAttribute('aria-pressed',String(techEnabled));},{signal});
    samples.initMs=performance.now()-requestedAt;
    let profileBaseline=session.profile,startTick=session.tick;
    const profileDelta=()=>Object.fromEntries(Object.entries(session.profile).map(([group,values])=>[group,Object.fromEntries(Object.entries(values).map(([key,value])=>[key,value-profileBaseline[group][key]]))]));
    current={dispose,pause,resume,config,...(quickRace&&{quickRace,exportResult}),hash:()=>session.hash(),snapshot:()=>session.snapshot(),inputTape:()=>input.tape,
      handlingTelemetry:()=>structuredClone({schema:'gt3-v2-human-handling-session/1',physics:V2_SESSION_PHYSICS,steeringVersion:config.human?steeringVersion:null,inputOrigin,passage:passage?.read(),humanV3:false,supportsTraining:false,config,samples:handlingSamples,droppedSamples:handlingDropped}),
      renderableState:()=>session.renderableState(),
      // Local deterministic integration harness, excluded from FPS measurements.
      advanceForTest(ticks){if(disposed||!replayReady||!Number.isInteger(ticks)||ticks<0||ticks>108000)throw Error('Invalid harness advance');
        pause();for(let i=0;i<ticks&&!session.ended;i++)physicalTick();const poses=present(performance.now());hud(performance.now(),poses);
        if(!stopDivergentReplay()&&session.ended)finishPresentation();return session.snapshot();},
      stats:()=>({initMs:samples.initMs,frames:samples.frames.length,fpsMedian:1000/percentile(samples.frames,.5),fpsMinimum:1000/Math.max(1,...samples.frames),
        p50:percentile(samples.frames,.5),p95:percentile(samples.frames,.95),p99:percentile(samples.frames,.99),longFrames:samples.longFrames,
        frameWorkP95:percentile(samples.frameWork,.95),renderP95:percentile(samples.render,.95),canvasP95:percentile(samples.canvas,.95),hudP95:percentile(samples.hud,.95),tickP95:percentile(samples.ticks,.95),
        profile:session.profile,profileSinceReset:profileDelta(),measuredSimSeconds:(session.tick-startTick)/60,heap:performance.memory?.usedJSHeapSize??null}),
      resetStats(){for(const key of sampleKeys){samples[key].length=0;droppedSamples[key]=0;}samples.longFrames=0;profileBaseline=session.profile;startTick=session.tick;},
      takeProfileWindow(){const window={stats:this.stats(),samples:Object.fromEntries(sampleKeys.map(key=>[key,samples[key].slice()])),droppedSamples:{...droppedSamples}};this.resetStats();return window;},
      // Read-only stage counters let collectors avoid sorting every retained
      // frame just to obtain timing totals. Returned groups are copied.
      get profile(){return session.profile;},
      get paused(){return clock.paused;},get tick(){return session.tick;},get poses(){return session.poses();}};
    state.experimentalSession=current;starts++;canvas.focus({preventScroll:true});
    if(playback){
      setText('v2-lab-status','Verificando estado inicial…');byId('v2-lab-pause').disabled=true;
      session.hash().then(hash=>{
        if(disposed)return;
        if(hash!==playback.initial.rawHash)throw Error('O estado inicial do replay é incompatível.');
        replayReady=true;byId('v2-lab-pause').disabled=false;resume();
      }).catch(error=>{if(!disposed){replayError=error;stopDivergentReplay();}});
    }else raf=requestAnimationFrame(frame);
    return current;
  }
  // Local-only inspection surface: no position setters, persistence or upload.
  window.__quickGridV2Lab={start,get current(){return current;},get lifecycle(){return {starts,disposals,active:Number(Boolean(current))};}};
  return ()=>{
    if(!quickRaceMenu.selected())return;
    const config=quickRaceMenu.read();
    return start({...config,...quickRaceMenu.options()},config);
  };
}

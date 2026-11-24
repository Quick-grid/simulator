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
import { createLabInput } from './input.js';
import { LAB_TRACKS, LAB_VERSION, createLabClock, createLabSession, labGrid } from './session.js';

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
    <label for="v2-lab-mode">Participação</label><select id="v2-lab-mode"><option value="drive">Dirigir</option><option value="watch">Observar bots</option></select>
    <label for="v2-lab-count">Carros no grid</label><select id="v2-lab-count">${[1,2,4,10,20].map(n=>`<option>${n}</option>`).join('')}</select>
    <label for="v2-lab-laps">Voltas</label><input id="v2-lab-laps" type="number" min="1" max="5" value="1">
    <label class="v2-check"><input id="v2-lab-profile" type="checkbox"> Coletar tempos e abrir diagnóstico</label>
    <p id="v2-lab-error" role="status"></p><div class="v2-actions"><button value="cancel">Voltar</button><button id="v2-lab-start" type="button">Entrar no laboratório</button></div></form>`;
  document.body.append(dialog);
  launch.addEventListener('click',()=>{byId('v2-lab-track').value=Object.values(LAB_TRACKS).includes(state.selectedTrack)?state.selectedTrack:21;dialog.showModal();});
  byId('v2-lab-start').addEventListener('click',()=>{
    try { start({trackId:Number(byId('v2-lab-track').value),wet:byId('v2-lab-condition').value==='wet',
      count:Number(byId('v2-lab-count').value),human:byId('v2-lab-mode').value==='drive',laps:Number(byId('v2-lab-laps').value),
      profiling:byId('v2-lab-profile').checked});dialog.close(); }
    catch(error){setText('v2-lab-error',error.message);}
  });
  function start(options={}) {
    const requestedAt=performance.now();
    if(!labAllowed()||state.onlineSession)throw Error('O laboratório exige desenvolvimento local offline.');
    const config={trackId:21,wet:false,count:1,human:true,laps:1,seed:17,profiling:false,...options};
    if(![1,2,4,10,20].includes(config.count)||!Object.values(LAB_TRACKS).includes(config.trackId))throw Error('Grid ou circuito inválido.');
    current?.dispose();backToMenu();
    const prepared=config.fixture?{descriptor:config.fixture.descriptor}:prepareLabCircuit(config.trackId);
    const input=createLabInput(),controller=new AbortController(),signal=controller.signal;
    const sampleKeys=['frames','frameWork','render','canvas','hud','ticks'];
    const madeAt=performance.now(),samples={...Object.fromEntries(sampleKeys.map(key=>[key,[]])),longFrames:0,startedAt:madeAt,initMs:0};
    const droppedSamples=Object.fromEntries(sampleKeys.map(key=>[key,0]));
    const entrants=config.fixture?.entrants??labGrid(config.count,config.seed);
    if(entrants.length!==config.count)throw Error('Grid de ensaio incompatível.');
    const session=createLabSession({...prepared,entrants,wet:config.wet,laps:config.laps,
      humanId:config.human?'01':null,controlsAt:tick=>input.at(tick),profileClock:config.profiling?()=>performance.now():undefined});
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
    const toolbar=document.createElement('section');toolbar.id='v2-lab-toolbar';toolbar.className='v2-lab-toolbar';toolbar.setAttribute('aria-label','Controles do laboratório');
    toolbar.innerHTML='<strong>Physics V2 — Laboratório</strong><span id="v2-lab-status" role="status"></span><div class="v2-actions"><button id="v2-lab-pause">Pausar</button><button id="v2-lab-restart">Reiniciar</button><button id="v2-lab-tech" aria-pressed="false">Diagnóstico</button><button id="v2-lab-exit">Menu</button></div>';
    const tech=document.createElement('pre');tech.id='v2-lab-technical';tech.className='v2-lab-technical';tech.hidden=!config.profiling;tech.setAttribute('aria-label','Diagnóstico físico');
    document.body.append(toolbar,tech);
    const cars=[...entrants].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map((e,i)=>({id:e.id,participantId:`v2_${i}`,name:config.human&&i===0?'PILOTO':BOT_CONFIGS[i%BOT_CONFIGS.length].name,
      color:config.human&&i===0?'#ff2222':BOT_CONFIGS[i%BOT_CONFIGS.length].color,isBot:!config.human||i>0}));
    cars.forEach(getCarSprite);
    let raf=null,disposed=false,lastFrame=null,lastHud=-Infinity,snapshot=session.snapshot(),techEnabled=config.profiling;
    const record=(key,value)=>{const array=samples[key];array.push(value);if(array.length>3600){array.shift();droppedSamples[key]++;}};
    const measure=(array,fn)=>{const begun=performance.now();const value=fn();record(sampleKeys.find(key=>samples[key]===array),performance.now()-begun);return value;};
    const clock=createLabClock(()=>{measure(samples.ticks,()=>session.step());},{onPause:reason=>{
      input.clear();cancelAnimationFrame(raf);raf=null;
      const now=performance.now(),poses=present(now,1);hud(now,poses);lastHud=now;
      setText('v2-lab-status',reason==='manual'?'Pausado':'Pausado — retome para continuar');setText('v2-lab-pause','Retomar');
    }});
    function hud(now,poses) {
      snapshot=session.snapshot();const car=poses[0],driver=snapshot.drivers.find(r=>r.id===car.id);
      const remaining=Math.max(0,session.countdown/60);
      setText('v2-lab-status',session.ended?(snapshot.ending==='timeout'?'Encerrada por tempo — veja DNF na classificação':'Bandeirada — corrida encerrada'):
        remaining?`Largada em ${Math.ceil(remaining)}…`:car.finished?'Bandeirada — controle automático pós-chegada':config.human?'Teclado · câmbio automático':'Bots autônomos');
      setText('top-pos',`POS: ${driver.position}º / ${config.count}`);setText('top-lap',`VOLTA: ${Math.min(config.laps,1+Math.floor(Math.max(0,car.progressM)/sessionLength))} / ${config.laps}`);
      const lapSeconds=session.tick/60-driver.laps.reduce((sum,seconds)=>sum+seconds,0);
      setText('top-time',`${(driver.finished?driver.finishSeconds:lapSeconds).toFixed(2)} s`);setText('player-name',cars[0].name);setText('speed-val',Math.round(car.kmh));
      setText('gear-val',car.gear);setText('mode-tag','AUTO V2');setText('shift-text',`${Math.round(car.rpm)} RPM`);
      byId('rpm-bar').style.transform=`scaleX(${Math.max(0,Math.min(1,(car.rpm-1000)/7500))})`;
      setText('tyre-status',car.surfaces.join(' / '));setText('assist-status',car.abs?'ABS ATUANDO':car.tc?'TC ATUANDO':'ABS / TC');
      setText('wake-status',`${config.wet?'MOLHADA':'SECA'} · V2`);
      byId('hud-leaderboard').textContent=snapshot.results.slice(0,20).map(r=>`${r.position}. ${cars.find(c=>c.id===r.id).name} · ${r.status==='DNF'?'DNF':r.finished?r.finishSeconds.toFixed(2)+' s':Math.floor(r.lastProgressM)+' m'}`).join('\n');
      if(techEnabled){const p=session.profile;tech.textContent=[`${LAB_VERSION} · física 3.4 preliminar · 60 Hz × 8`,
        `FPS ${Math.round(1000/Math.max(1,percentile(samples.frames,.5)))} · tick p95 ${percentile(samples.ticks,.95).toFixed(2)} ms`,
        config.profiling?`RacePlanner ${p.ai.planner.toFixed(1)} ms acum. · ${car.rivals} adversários previstos`:`Tempos de IA não coletados · ${car.rivals} adversários previstos`,
        `Estado ${car.state} · segurança ${car.reason}`,`β ${(car.beta*180/Math.PI).toFixed(2)}° · yaw ${car.yawRate.toFixed(3)} rad/s`,
        `Última volta ${driver.laps.at(-1)?.toFixed(2) ?? '—'} s · checkpoint ${car.gate-1}/${config.laps*3}`,
        `Superfícies ${car.surfaces.join(', ')} · aderência relativa ${car.grip?.toFixed(2) ?? '—'}`,
        config.fixture?'Ensaio sintético identificado':`Circuito experimental; ${prepared.descriptor.barriers.length} barreiras documentadas`,
        `Contatos ${snapshot.metrics.contacts} · impulsos ${snapshot.metrics.impulses} · sobreposições ${snapshot.metrics.overlaps}`,
        input.labels,'Pausa: Esc · reiniciar: R · sem boost ou políticas V1'].join('\n');}
    }
    // Descriptor lengths come from the physical projection, never screen scale.
    const sessionLength=session.lengthM;
    const initial=session.poses()[0];mainCamera.x=initial.x;mainCamera.y=initial.y;mainCamera.rotation=-(initial.angle+Math.PI/2);
    function present(now,alpha=1) {
      const poses=session.poses(alpha);
      measure(samples.render,()=>{
        mainCamera.update(poses[0],canvas);ctx.fillStyle='#060a08';ctx.fillRect(0,0,canvas.width,canvas.height);
        measure(samples.canvas,()=>{mainCamera.apply(ctx,canvas);drawTrack(canvas);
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
    function renderFrame(now) {
      raf=null;if(disposed)return;
      if(lastFrame!==null){const dt=now-lastFrame;record('frames',dt);if(dt>50)samples.longFrames++;}lastFrame=now;
      const {alpha}=clock.frame(now);if(clock.paused)return;
      const poses=present(now,alpha);
      if(!session.ended&&!disposed)raf=requestAnimationFrame(frame);else {hud(now,poses);setText('v2-lab-pause','Encerrada');byId('v2-lab-pause').disabled=true;}
    }
    function pause(){clock.pause('manual');}
    function resume(){if(disposed||session.ended||document.hidden)return;input.clear();clock.resume();lastFrame=null;setText('v2-lab-pause','Pausar');cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);}
    function dispose(){if(disposed)return;disposed=true;controller.abort();clock.dispose();session.dispose();input.clear();cancelAnimationFrame(raf);raf=null;toolbar.remove();tech.remove();
      for(const n of savedHud){byId(n.id).textContent=n.text;byId(n.id).style.cssText=n.style;}
      byId('hud-leaderboard').innerHTML=previousLeaderboard;byId('boost-hud').style.display=boostDisplay;byId('rpm-bar').style.cssText=rpmStyle;
      Object.assign(state,savedTrack);Object.assign(mainCamera,savedCamera);document.body.classList.remove('v2-lab-active');state.experimentalSession=null;current=null;disposals++;byId('menu').style.display='block';}
    window.addEventListener('keydown',e=>{if(e.target.closest?.('input,select,textarea,dialog'))return;
      if(e.code==='Escape'){e.preventDefault();clock.paused?resume():pause();}
      else if(e.code==='KeyR'&&!e.repeat){e.preventDefault();start(config);}
      else if(!clock.paused&&!session.ended)input.down(e);},{signal});
    window.addEventListener('keyup',e=>input.up(e),{signal});window.addEventListener('blur',()=>clock.pause('blur'),{signal});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)clock.pause('hidden');},{signal});
    document.addEventListener('freeze',()=>clock.pause('frozen'),{signal});
    window.addEventListener('pagehide',()=>clock.pause('hidden'),{signal});
    byId('v2-lab-pause').addEventListener('click',()=>{clock.paused?resume():pause();canvas.focus();},{signal});
    byId('v2-lab-restart').addEventListener('click',()=>start(config),{signal});byId('v2-lab-exit').addEventListener('click',()=>{dispose();backToMenu();launch.focus();},{signal});
    byId('v2-lab-tech').addEventListener('click',()=>{techEnabled=!techEnabled;tech.hidden=!techEnabled;byId('v2-lab-tech').setAttribute('aria-pressed',String(techEnabled));},{signal});
    samples.initMs=performance.now()-requestedAt;
    let profileBaseline=session.profile,startTick=session.tick;
    const profileDelta=()=>Object.fromEntries(Object.entries(session.profile).map(([group,values])=>[group,Object.fromEntries(Object.entries(values).map(([key,value])=>[key,value-profileBaseline[group][key]]))]));
    current={dispose,pause,resume,config,hash:()=>session.hash(),snapshot:()=>session.snapshot(),inputTape:()=>input.tape,
      // Local deterministic integration harness, excluded from FPS measurements.
      advanceForTest(ticks){if(!Number.isInteger(ticks)||ticks<0||ticks>108000)throw Error('Invalid harness ticks');
        pause();for(let i=0;i<ticks&&!session.ended;i++)session.step();const poses=present(performance.now());hud(performance.now(),poses);
        if(session.ended){setText('v2-lab-pause','Encerrada');byId('v2-lab-pause').disabled=true;}return session.snapshot();},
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
    state.experimentalSession=current;starts++;canvas.focus({preventScroll:true});raf=requestAnimationFrame(frame);return current;
  }
  // Local-only inspection surface: no position setters, persistence or upload.
  window.__quickGridV2Lab={start,get current(){return current;},get lifecycle(){return {starts,disposals,active:Number(Boolean(current))};}};
}

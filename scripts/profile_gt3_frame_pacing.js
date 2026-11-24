import assert from 'node:assert/strict';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { parseArgs } from 'node:util';
import { cpus,totalmem } from 'node:os';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { installPacingProbe,distribution } from './browser_pacing_probe.js';

const {values}=parseArgs({allowNegative:true,options:{mode:{type:'string',default:'matrix'},label:{type:'string',default:'before'},
  headed:{type:'boolean',default:false},track:{type:'string',default:'21'},count:{type:'string',default:'10'},
  profiling:{type:'boolean',default:true},overlay:{type:'boolean',default:true},seconds:{type:'string',default:'10'},
  trace:{type:'boolean',default:false},kind:{type:'string',default:'V2'},interactive:{type:'boolean',default:false},traceWindows:{type:'string',default:''},
  traceDetail:{type:'string',default:'rich'}}});
assert(['rich','light'].includes(values.traceDetail));
const plannedWindows=values.traceWindows?values.traceWindows.split(',').map(spec=>{
  const [start,seconds]=spec.split(':').map(Number);assert(Number.isFinite(start)&&start>=0&&Number.isFinite(seconds)&&seconds>0&&seconds<=30);
  return {start,seconds};}):[];
assert(!plannedWindows.length||values.trace&&values.mode==='lap','Trace windows require a traced lap');
for(let i=1;i<plannedWindows.length;i++)assert(plannedWindows[i].start>=plannedWindows[i-1].start+plannedWindows[i-1].seconds);
const startTraceWithCountdown=values.trace&&(!plannedWindows.length||plannedWindows[0].start===0);
const out=resolve('../Quick-grid-validation/gt3-phase-3-6-1');await mkdir(out,{recursive:true});
const name=`${values.mode}-${values.label}-${values.headed?'headed':'headless'}`;
const report={schema:1,method:'unaltered RAF timestamps; native RAF observer plus wrapped application callbacks; no physical acceleration',
  options:values,cpu:cpus()[0].model,logicalCores:cpus().length,ramGiB:totalmem()/2**30,node:process.version,nodeV8:process.versions.v8,
  viewport:{width:1280,height:720,deviceScaleFactor:1},source:{},runs:[]};
for(const file of ['src/lab/browserV2.js','src/lab/session.js','src/lab/v2Race.js','src/game.js','src/trackTileCache.js',
  'scripts/browser_pacing_probe.js','scripts/profile_gt3_frame_pacing.js','scripts/browser_pacing_interactive.js',
  'docs/gt3_physics_v2_phase_3_6_1_criteria.json'])report.source[file]=createHash('sha256').update(await readFile(file)).digest('hex');
const save=()=>writeFile(join(out,`${name}.json`),JSON.stringify(report,null,2)+'\n');
// Refuse to overwrite a previous experiment, including failed attempts.
await writeFile(join(out,`${name}.json`),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const browser=await chromium.launch({channel:'chrome',headless:!values.headed,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
report.browser=browser.version();
const context=await browser.newContext({viewport:report.viewport,deviceScaleFactor:1});await context.addInitScript(installPacingProbe);
const page=await context.newPage(),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method()))writes.push(new URL(r.url()).pathname);});
const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
async function load(config){
  if(['empty','canvas'].includes(config.kind)){
    await page.goto('about:blank');
    if(config.kind==='canvas')await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1280;c.height=720;document.body.append(c);const ctx=c.getContext('2d');
      function basicCanvasFrame(now){ctx.fillStyle='#060a08';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#ffd45a';ctx.fillRect((now/8)%1200,340,60,30);requestAnimationFrame(basicCanvasFrame);}requestAnimationFrame(basicCanvasFrame);});
  }else{
    await page.goto('http://127.0.0.1:5173');await page.waitForFunction(()=>Boolean(window.__quickGridV2Lab));
    if(values.headed)await page.evaluate(()=>{document.title='Quick-grid — TESTE AUTOMÁTICO em andamento';});
    if(config.kind==='V1'){
      await page.evaluate(async()=>{await window.startGame({gameMode:'race',transMode:'auto',trackCondition:'dry',trackSelect:21,botDifficulty:'pro',botCount:9,lapCount:5});});
      if(startTraceWithCountdown)await tracingStart();
      await page.waitForFunction(async()=>(await import('/src/game.js')).state.racePhase==='racing');
    }else{
      await page.evaluate(config=>{const c=window.__quickGridV2Lab.start({trackId:config.trackId??21,wet:config.wet??false,count:config.count,human:false,profiling:config.profiling??true});
        if(!document.getElementById('v2-lab-technical').hidden!==config.overlay)document.getElementById('v2-lab-tech').click();
        window.__pacingProbe.setTickReader(()=>window.__quickGridV2Lab.current?.tick??null);},config);
      if(startTraceWithCountdown)await tracingStart();
      await page.waitForFunction(()=>window.__quickGridV2Lab.current.tick>0);
    }
  }
}
let traceActive=false,traceIndex=0,traceStartedAt=0;report.traceOperations=[];
async function tracingStart(){
  const localBefore=await page.evaluate(()=>performance.now()),started=Date.now();
  await cdp.send('Tracing.start',{traceConfig:{recordMode:values.mode==='lap'&&!plannedWindows.length?'recordContinuously':'recordUntilFull',traceBufferSizeInKb:values.mode==='lap'&&!plannedWindows.length?65536:262144,
    includedCategories:values.traceDetail==='light'?['devtools.timeline','blink.user_timing','v8','gpu']:
      ['devtools.timeline','v8','v8.execute','blink.user_timing','cc','gpu','viz',
        'disabled-by-default-v8.gc','disabled-by-default-v8.cpu_profiler','disabled-by-default-devtools.timeline'],
    excludedCategories:['disabled-by-default-devtools.screenshot']},bufferUsageReportingInterval:1000,transferMode:'ReturnAsStream'});traceActive=true;traceStartedAt=Date.now();
  report.traceOperations.push({type:'start',localBefore,localAfter:await page.evaluate(()=>performance.now()),wallMs:Date.now()-started});
}
async function tracingEnd(){
  await page.evaluate(()=>{const now=performance.now();performance.mark('qg-trace-window-end',{startTime:now,detail:{localNow:now}});});
  const done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));await cdp.send('Tracing.end');const {stream,dataLossOccurred}=await done;
  const parts=[];while(true){const r=await cdp.send('IO.read',{handle:stream});parts.push(Buffer.from(r.data,r.base64Encoded?'base64':'utf8'));if(r.eof)break;}
  await cdp.send('IO.close',{handle:stream});traceActive=false;const bytes=Buffer.concat(parts),fileName=values.mode==='lap'?`${name}-segment-${traceIndex++}-trace.json.gz`:`${name}-trace.json.gz`;
  await writeFile(join(out,fileName),gzipSync(bytes));return {fileName,bytes:bytes.length,dataLossOccurred,
    scope:plannedWindows.length?'complete scheduled diagnostic window; not a full-lap trace':values.mode==='lap'?'bounded recent ring; not a continuous full-lap trace':'complete short diagnostic trace'};
}
try{
  report.chrome=await cdp.send('Browser.getVersion');
  const browserCdp=await browser.newBrowserCDPSession();report.hardware=await browserCdp.send('SystemInfo.getInfo');await browserCdp.detach();
  if(values.interactive){assert(values.headed,'Interactive checks require a visible browser');
    const {interactiveChecks}=await import('./browser_pacing_interactive.js');report.interactive={};await interactiveChecks({page,context,count:Number(values.count),out,name,result:report.interactive});}
  const configs=values.mode==='matrix'?Array.from({length:3},(_,repeat)=>[
    {kind:'empty',repeat},{kind:'canvas',repeat},{kind:'V1',repeat},
    ...[1,10,20].map(count=>({kind:'V2',count,repeat,profiling:true,overlay:true}))]).flat():
    values.mode==='overhead'?Array.from({length:3},(_,repeat)=>[
      {kind:'V2',count:20,repeat,profiling:false,overlay:false},
      {kind:'V2',count:20,repeat,profiling:true,overlay:false},
      {kind:'V2',count:20,repeat,profiling:true,overlay:true}]).flat():[
      {kind:values.kind,count:Number(values.count),trackId:Number(values.track),wet:Number(values.track)===14,profiling:values.profiling,overlay:values.overlay}];
  for(const config of configs){
    await load(config);if(['matrix','overhead'].includes(values.mode))await page.waitForTimeout(3000);
    const run={config,windows:[]};report.runs.push(run);
    if(config.kind==='V2')run.before=await page.evaluate(()=>window.__quickGridV2Lab.current.stats());
    if(values.trace&&!traceActive&&!plannedWindows.length)await tracingStart();
    const before=await cdp.send('Performance.getMetrics');
    await page.evaluate(trace=>window.__pacingProbe.start({marks:trace}),values.trace);
    const begun=Date.now();let ended=false;
    if(values.mode==='lap'){
      const seenSpikes=new Set();run.traceSegments=[];
      const schedule=plannedWindows.map((w,i)=>({...w,started:traceActive&&i===0&&w.start===0,finished:false}));
      while(!ended&&Date.now()-begun<385000){await page.waitForTimeout(1000);
        const w=await page.evaluate(()=>{const start=performance.now(),c=window.__quickGridV2Lab.current,s=c.snapshot();
          return {tick:c.tick,paused:c.paused,ending:s.ending,finished:s.drivers.filter(d=>d.finished).length,metrics:s.metrics,
            profile:c.profile,spikes:window.__pacingProbe.recentSpikes(c.config.trackId===14?50:32,20),collectorMs:performance.now()-start};});
        run.windows.push(w);assert(!w.paused);ended=Boolean(w.ending);
        const unseen=w.spikes.filter(s=>!seenSpikes.has(`${s.type}:${s.timestamp}`));for(const s of w.spikes)seenSpikes.add(`${s.type}:${s.timestamp}`);
        if(plannedWindows.length&&!ended){
          const active=schedule.find(w=>w.started&&!w.finished);
          if(active&&w.tick/60>=active.start+active.seconds){run.traceSegments.push({...await tracingEnd(),trigger:'scheduled',plannedWindow:active,tick:w.tick});active.finished=true;}
          const next=schedule.find(w=>!w.started);if(!traceActive&&next&&w.tick/60>=next.start){await tracingStart();next.started=true;}
        }else if(values.trace&&!ended&&unseen.length&&run.traceSegments.length<3&&Date.now()-traceStartedAt>10000){
          run.traceSegments.push({...await tracingEnd(),trigger:unseen,tick:w.tick});await tracingStart();}
        if(run.windows.length%30===0){console.log(JSON.stringify({name,seconds:w.tick/60,finished:w.finished}));await save();}
      }assert(ended,'Real-time race did not end');
    }else await page.waitForTimeout(Number(values.seconds)*1000);
    run.wallSeconds=(Date.now()-begun)/1000;
    run.raw=await page.evaluate(()=>window.__pacingProbe.stop());
    const after=await cdp.send('Performance.getMetrics');run.cdpDelta=Object.fromEntries(after.metrics.map(m=>[m.name,m.value-(before.metrics.find(b=>b.name===m.name)?.value??0)]));
    assert.equal(run.raw.overflow,0);
    run.intervals=distribution(run.raw.rows.map(r=>r.intervalMs));run.callbackDelay=distribution(run.raw.rows.map(r=>r.delayMs));
    run.work=distribution(run.raw.callbacks.map(r=>r.workMs));run.missedSlotsAreEstimates=true;
    run.appArrival=distribution(run.raw.callbacks.slice(1).map((r,i)=>r.start-run.raw.callbacks[i].start));
    run.appDelay=distribution(run.raw.callbacks.map(r=>r.start-r.timestamp));
    run.window=await page.evaluate(()=>({innerWidth,innerHeight,dpr:devicePixelRatio,visibility:document.visibilityState,focused:document.hasFocus()}));
    if(config.kind==='V2')run.final=await page.evaluate(async()=>{const c=window.__quickGridV2Lab.current;return {snapshot:c.snapshot(),stats:c.stats(),hash:await c.hash(),paused:c.paused};});
    if(values.mode==='lap'){assert.equal(run.final.snapshot.ending,'completed');assert(run.final.snapshot.drivers.every(d=>d.finished));
      assert.equal(run.final.snapshot.metrics.contacts,0);assert.equal(run.final.snapshot.metrics.overlaps,0);
      assert(run.final.snapshot.drivers.every(d=>d.statistics.offTicks===0&&d.statistics.projectionJumps===0));}
    if(config.kind==='V2'){assert(!run.final.paused,'Suspended matrix cannot qualify');
      if(['matrix','overhead'].includes(values.mode))assert(run.final.snapshot.ticks-run.raw.callbacks[0].before>=570,'All cars must simulate at least 9.5 seconds');}
    if(values.trace){if(traceActive){report.trace=await tracingEnd();if(values.mode==='lap')run.traceSegments.push({...report.trace,trigger:'end-of-race'});}
      else report.trace=run.traceSegments.at(-1);}
    if(values.mode==='lap')run.collectorComparison=await page.evaluate(async()=>{const c=window.__quickGridV2Lab.current,before=await c.hash(),pairs=[];
      for(let i=0;i<20;i++){let at=performance.now();window.__pacingOldSink=c.stats().profile;const previousMs=performance.now()-at;at=performance.now();
        const sink=[];for(let j=0;j<100;j++)sink.push(c.profile);window.__pacingDirectSink=sink;
        const directMs=(performance.now()-at)/100;pairs.push({previousMs,directMs,checksum:sink.reduce((sum,p)=>sum+p.ai.planner,0)});}
      return {method:'paired materialized reads on identical ended session; direct getter batch of 100, retained globally and consumed',pairs,before,after:await c.hash()};});
    await save();console.log(JSON.stringify({name,config,intervals:run.intervals,work:run.work}));
    if(values.mode!=='matrix')await page.screenshot({path:join(out,`${name}.png`)});
    if(config.kind==='V2')await page.evaluate(()=>window.__quickGridV2Lab.current.dispose());
    if(config.kind==='V1')await page.evaluate(()=>window.backToMenu());
  }
  report.errors=errors;report.writes=writes;assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);report.collectionCompleted=true;
}catch(error){report.failure={message:error.message,stack:error.stack};report.collectionCompleted=false;process.exitCode=1;console.error(error.stack);
  try{report.failureObservation=await page.evaluate(()=>({raw:window.__pacingProbe?.stop(),
    snapshot:window.__quickGridV2Lab?.current?.snapshot(),paused:window.__quickGridV2Lab?.current?.paused,
    status:document.getElementById('v2-lab-status')?.textContent}));}catch(observationError){report.observationError=observationError.message;}
  if(traceActive)try{report.trace=await tracingEnd();}catch(traceError){report.traceError=traceError.message;}}
finally{await save();await context.close();await browser.close();}

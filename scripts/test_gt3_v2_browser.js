import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { cpus, totalmem } from 'node:os';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { racecraftFixtures, racecraftRaces, variedPaceRaces } from './gt3_v2_racecraft_fixtures.js';
import { trafficFixtures, road, finishFixture } from './gt3_v2_race_fixtures.js';
import { replayLab } from '../src/lab/replay.js';
import { prepareLabCircuit } from '../src/lab/circuit.js';
import { labGrid } from '../src/lab/session.js';
import { canonicalHash } from './gt3_training_store.js';
import { createV2Race } from './gt3_v2_race.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';

const {values}=parseArgs({options:{group:{type:'string',default:'functional'},url:{type:'string',default:'http://127.0.0.1:5173'},out:{type:'string',default:'../Quick-grid-validation/gt3-phase-3-6'}}});
const out=resolve(values.out);await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
const page=await context.newPage();
const errors=[],posts=[],consoleErrors=[];page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
page.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method()))posts.push(new URL(r.url()).pathname);});
const report={schema:1,group:values.group,browser:browser.version(),headless:true,cpu:cpus()[0].model,logicalCores:cpus().length,
  ramGiB:totalmem()/2**30,nodeV8:process.versions.v8,viewport:{width:1280,height:720,deviceScaleFactor:1},results:[]};
const sourceFiles=['src/main.js','src/game.js','src/lab/v2Race.js','src/lab/session.js','src/lab/circuit.js','src/lab/input.js','src/lab/browserV2.js','src/lab/lab.css','src/lab/replay.js','scripts/test_gt3_v2_browser.js'];
report.source=Object.fromEntries(await Promise.all(sourceFiles.map(async name=>[name,createHash('sha256').update(await readFile(new URL('../'+name,import.meta.url))).digest('hex')])));
const save=async()=>writeFile(join(out,`browser-${values.group}.json`),JSON.stringify(report,null,2)+'\n');
function differences(a,b,p='',rows=[]) {
  if(Object.is(a,b))return rows;
  if(typeof a==='number'&&typeof b==='number'){rows.push({path:p,node:a,browser:b,absolute:Math.abs(a-b)});return rows;}
  if(a&&b&&typeof a==='object'&&typeof b==='object')for(const key of new Set([...Object.keys(a),...Object.keys(b)]))differences(a[key],b[key],p+'.'+key,rows);
  else rows.push({path:p,node:a,browser:b});
  return rows;
}
async function load(){await page.goto(values.url);if(values.group!=='production')await page.waitForFunction(()=>Boolean(window.__quickGridV2Lab),{timeout:15000});}
const lab=(fn,arg)=>page.evaluate(fn,arg);
async function listenerCounts(){const cdp=await context.newCDPSession(page),counts={};for(const key of ['window','document']){
  const {result}=await cdp.send('Runtime.evaluate',{expression:key});const {listeners}=await cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId});
  counts[key]=Object.fromEntries([...new Set(listeners.map(l=>l.type))].map(type=>[type,listeners.filter(l=>l.type===type).length]));}await cdp.detach();return counts;}
try {
  await load();report.userAgent=await page.evaluate(()=>navigator.userAgent);
  if(values.group==='control') {
    report.initialization=[];
    for(const count of [1,2,4,10,20]){
      await lab(count=>{window.__labRequestedAt=performance.now();window.__quickGridV2Lab.start({trackId:21,count,human:false});},count);
      await page.waitForFunction(()=>window.__quickGridV2Lab.current.tick>0);
      report.initialization.push(await lab(count=>{const c=window.__quickGridV2Lab.current;const value={count,gridReadyMs:c.stats().initMs,playableObservedMs:performance.now()-window.__labRequestedAt};c.dispose();return value;},count));
    }
    await page.goto('about:blank');
    report.results.push(await page.evaluate(async()=>{const frames=[];let previous;const start=performance.now();
      await new Promise(resolve=>{const frame=t=>{if(previous!==undefined)frames.push(t-previous);previous=t;if(performance.now()-start<5000)requestAnimationFrame(frame);else resolve();};requestAnimationFrame(frame);});
      const sorted=frames.sort((a,b)=>a-b),q=p=>sorted[Math.floor((sorted.length-1)*p)];
      return {name:'empty-page-native-RAF',frames:frames.length,p50:q(.5),p95:q(.95),p99:q(.99),fpsMedian:1000/q(.5)};}));
  } else if(values.group==='production') {
    assert.equal(await lab(()=>Boolean(window.__quickGridV2Lab)),false);
    assert.equal(await page.locator('#v2-lab-launch').count(),0);
    await page.goto(values.url+'/?physics=v2');assert.equal(await lab(()=>Boolean(window.__quickGridV2Lab)),false);
    await lab(()=>window.startGame({physics:'v2',gameMode:'ghost',transMode:'auto',trackCondition:'dry',trackSelect:21,botDifficulty:'pro',botCount:0,lapCount:3}));
    assert.equal(await page.locator('#v2-lab-toolbar').count(),0);assert.equal(await page.textContent('#mode-tag'),'AUTO');
    await lab(()=>window.backToMenu());report.results.push({name:'production-removes-lab-and-query-cannot-enable-it',passed:true});
    assert.deepEqual(errors,[]);
  } else if(values.group==='functional') {
    const baselineListeners=await listenerCounts(),storage=await page.evaluate(()=>JSON.stringify(localStorage));
    await lab(async()=>{await window.startGame({gameMode:'ghost',transMode:'auto',trackCondition:'dry',trackSelect:21,botDifficulty:'pro',botCount:0,lapCount:3});});
    assert.equal(await lab(async()=>{const {state}=await import('/src/game.js');return state.isRunning&&!state.experimentalSession&&state.cars.length===1;}),true);
    await lab(()=>window.backToMenu());report.results.push({name:'default-V1-session',passed:true});
    const cameraBeforeLab=await lab(async()=>({...((await import('/src/camera.js')).mainCamera)}));
    const baselineConsoleErrors=consoleErrors.length;
    await page.click('#tab-race');await page.click('#v2-lab-launch');await page.selectOption('#v2-lab-track','16');
    await page.click('#v2-lab-start');await page.waitForFunction(()=>window.__quickGridV2Lab.current?.tick>0,{timeout:10000});
    await page.keyboard.down('KeyW');await page.waitForTimeout(1800);await page.keyboard.up('KeyW');
    const moving=await lab(()=>window.__quickGridV2Lab.current.poses[0]);assert(moving.kmh>10);
    await page.keyboard.down('KeyA');await page.waitForTimeout(120);await page.keyboard.up('KeyA');
    const turned=await lab(()=>window.__quickGridV2Lab.current.poses[0]);assert(turned.angle<moving.angle);
    await page.keyboard.down('KeyS');await page.waitForTimeout(900);await page.keyboard.up('KeyS');
    const braked=await lab(()=>window.__quickGridV2Lab.current.poses[0]);assert(braked.kmh<moving.kmh);
    assert(Math.abs(Number(await page.textContent('#speed-val'))-braked.kmh)<8);assert((await page.textContent('#shift-text')).includes('RPM'));
    const camera=await lab(async()=>{const {mainCamera}=await import('/src/camera.js');return {x:mainCamera.x,y:mainCamera.y};});
    assert(Math.hypot(camera.x-braked.x,camera.y-braked.y)<100);
    report.results.push({name:'real-keyboard-throttle-steer-brake-camera-HUD',passed:true,moving,turned,braked,camera});
    await page.screenshot({path:join(out,'browser-human.png')});
    await lab(()=>window.__quickGridV2Lab.current.pause());const frozen=await lab(()=>window.__quickGridV2Lab.current.tick);
    await page.waitForTimeout(250);assert.equal(await lab(()=>window.__quickGridV2Lab.current.tick),frozen);
    const frozenHash=await lab(()=>window.__quickGridV2Lab.current.hash());await page.click('#v2-lab-tech');
    assert.equal(await lab(()=>window.__quickGridV2Lab.current.hash()),frozenHash);
    await page.keyboard.press('Escape');await page.waitForTimeout(120);assert(await lab(()=>window.__quickGridV2Lab.current.tick)>frozen);
    const cdp=await context.newCDPSession(page);
    await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
    const background=await context.newPage();await background.goto('about:blank');await background.bringToFront();
    await cdp.send('Page.setWebLifecycleState',{state:'frozen'});await page.waitForTimeout(500);await cdp.send('Page.setWebLifecycleState',{state:'active'});
    await page.bringToFront();await background.close();
    await page.waitForTimeout(200);assert.equal(await lab(()=>window.__quickGridV2Lab.current.paused),true);await cdp.detach();
    report.results.push({name:'pause-resume-and-real-page-freeze-no-catch-up',passed:true});
    await lab(()=>window.__quickGridV2Lab.current.dispose());
    for(const trackId of [16,8,21,14])for(const wet of [false,true]) {
      const result=await lab(({trackId,wet})=>{const c=window.__quickGridV2Lab.start({trackId,wet,count:2,human:false,profiling:true});const s=c.advanceForTest(360);return {s,poses:c.poses};},{trackId,wet});
      assert.equal(result.s.metrics.contacts,0);assert.equal(result.s.metrics.overlaps,0);assert(result.poses.every(p=>p.kmh>0));
      report.results.push({name:'rendered-circuit',trackId,wet,tick:result.s.ticks,passed:true});
    }
    const complete=await lab(()=>{const c=window.__quickGridV2Lab.start({trackId:21,count:4,human:false});return c.advanceForTest(22000);});
    assert.equal(complete.ending,'completed');assert(complete.results.every(r=>r.status==='FINISHED'));assert.equal(complete.metrics.contacts,0);
    await page.screenshot({path:join(out,'browser-finish.png')});report.results.push({name:'four-car-full-physical-race-and-classification',passed:true,results:complete.results});
    const short=finishFixture();
    const twoLaps=await lab(f=>{const c=window.__quickGridV2Lab.start({count:f.entrants.length,human:false,laps:2,profiling:true,fixture:f});return c.advanceForTest(30000);},
      {descriptor:short.track.descriptor,entrants:short.entrants});
    assert.equal(twoLaps.ending,'completed');assert(twoLaps.drivers.every(d=>d.laps.length===2&&d.sectors.length===6));
    assert((await page.textContent('#v2-lab-technical')).includes('Última volta'));report.results.push({name:'two-lap-timing-and-checkpoints',passed:true,drivers:twoLaps.drivers});
    const dnf=await lab(()=>{const c=window.__quickGridV2Lab.start({trackId:21,count:1,human:true});return c.advanceForTest(22000);});
    assert.equal(dnf.ending,'timeout');assert.equal(dnf.results[0].status,'DNF');report.results.push({name:'human-timeout-DNF',passed:true});
    const wall=road({id:'browser-synthetic-barrier',barrier:true}).descriptor;
    await lab(descriptor=>window.__quickGridV2Lab.start({trackId:16,count:1,human:true,profiling:true,fixture:{descriptor,entrants:[{id:'01',sM:30,speedMps:30}]}}),wall);
    await page.waitForFunction(()=>window.__quickGridV2Lab.current.snapshot().metrics.contacts>0,{timeout:15000});
    const impact=await lab(()=>{const c=window.__quickGridV2Lab.current;c.pause();return c.snapshot();});
    assert(impact.metrics.contacts>0);assert(impact.metrics.impulses>0);assert(impact.metrics.maxResidualM<=.03);
    await page.screenshot({path:join(out,'browser-synthetic-barrier.png')});report.results.push({name:'rendered-synthetic-barrier-physical-impact',passed:true,metrics:impact.metrics});
    await lab(()=>{window.__oldLab=window.__quickGridV2Lab.current;window.__quickGridV2Lab.current.dispose();});
    const oldTick=await lab(()=>window.__oldLab.tick);await page.waitForTimeout(120);assert.equal(await lab(()=>window.__oldLab.tick),oldTick);
    assert.equal(await lab(()=>document.querySelectorAll('#v2-lab-toolbar').length),0);
    assert.deepEqual(await listenerCounts(),baselineListeners);
    assert.deepEqual(await lab(async()=>({...((await import('/src/camera.js')).mainCamera)})),cameraBeforeLab);
    assert.equal(await lab(()=>JSON.stringify(localStorage))===storage,true,'Laboratory changed persistent storage');
    assert.equal(await lab(async()=>{const {mlTelemetry,mlTelemetryV3}=await import('/src/ml/telemetry/index.js');return mlTelemetry.enabled||mlTelemetryV3.enabled;}),false);
    assert.equal(posts.length,0);report.results.push({name:'lifecycle-listeners-storage-no-upload',passed:true,posts,listenerCounts:baselineListeners});
    report.consoleErrorCounts={beforeLab:baselineConsoleErrors,newDuringLab:consoleErrors.length-baselineConsoleErrors};
    assert.equal(report.consoleErrorCounts.newDuringLab,0);
    assert.deepEqual(errors,[]);
  } else if(['numeric','numeric-long'].includes(values.group)) {
    const f=values.group==='numeric'?racecraftFixtures().find(r=>r.name==='A-straight'):racecraftRaces()[0];
    const params={descriptor:f.track.descriptor,entrants:f.entrants,checkpoints:values.group==='numeric'?[1,2,3,4,5,10,30,60,120,300,600]:[18000,21600]};
    const a=await replayLab(params),b=await lab(async params=>(await import('/src/lab/replay.js')).replayLab(params),params);
    for(let i=0;i<a.length;i++){const delta=differences(a[i].state,b[i].state);report.results.push({tick:a[i].tick,nodeHash:a[i].hash,browserHash:b[i].hash,
      differences:delta.length,maxAbsolute:Math.max(0,...delta.map(d=>d.absolute??0)),first:delta.slice(0,8),largest:delta.filter(d=>d.absolute!==undefined).sort((a,b)=>b.absolute-a.absolute).slice(0,12),nonnumeric:delta.filter(d=>d.absolute===undefined)});}
    await writeFile(join(out,`${values.group}-states.json`),JSON.stringify({node:a,browser:b},null,2));
    const commands=[];const race=createV2Race({...f,calibration:V2_CALIBRATED,onControl:r=>commands.push(r)});race.step();
    const browserCommands=await lab(async p=>{const {createV2RaceRuntime}=await import('/src/lab/v2Race.js'),{V2_CALIBRATED}=await import('/src/physics/v2Calibration.js'),{createV2TrackGeometry}=await import('/src/physics/v2TrackGeometry.js');
      const rows=[],r=createV2RaceRuntime({track:createV2TrackGeometry(p.descriptor),entrants:p.entrants,calibration:V2_CALIBRATED,onControl:v=>rows.push(v)});r.step();return rows;},params);
    report.initialCommandDifferences=differences(commands,browserCommands);
    const mathProbe=()=>{const values=[1/480,0.1,0.3,1.5,-0.1,-0.3,Math.PI/7,5.829822,1e-5];return values.flatMap(value=>['sin','cos','atan','tan','exp','tanh','sqrt'].map(name=>({value,name,result:Math[name](value)})));};
    const nodeMath=mathProbe(),browserMath=await page.evaluate(mathProbe);
    report.mathDifferences=nodeMath.flatMap((row,i)=>Object.is(row.result,browserMath[i].result)?[]:[{...row,browser:browserMath[i].result}]);
    const cdp=await context.newCDPSession(page);report.chromeVersion=await cdp.send('Browser.getVersion');await cdp.detach();
  } else if(values.group==='determinism') {
    for(const trackId of [16,8,21,14]) {
      const node=prepareLabCircuit(trackId).descriptor;
      const descriptor=await lab(async id=>(await import('/src/lab/circuit.js')).prepareLabCircuit(id).descriptor,trackId);
      assert.equal(canonicalHash(descriptor),canonicalHash(node),'browser geometry');
    }
    const f=racecraftFixtures().find(r=>r.name==='A-straight');
    const base={descriptor:f.track.descriptor,entrants:f.entrants,checkpoints:[60,300,600],wet:f.wet};
    const node=await replayLab(base);
    let reference;
    for(const schedule of [{hz:30},{hz:60},{hz:120},{hz:144},{irregular:true,profiling:true}]) {
      const browser=await lab(async params=>(await import('/src/lab/replay.js')).replayLab(params),{...base,...schedule});
      if(!reference)reference=browser.map(r=>r.hash);assert.deepEqual(browser.map(r=>r.hash),reference);
      const diff=browser.flatMap((row,i)=>differences(node[i].state,row.state));assert(diff.every(d=>d.absolute!==undefined));
      report.results.push({name:'browser-render-invariance',schedule,hashes:browser.map(r=>r.hash),nodeHashes:node.map(r=>r.hash),
        exactNode:browser.every((r,i)=>r.hash===node[i].hash),maxNumericDifference:Math.max(0,...diff.map(d=>d.absolute)),passed:true});
    }
    const human={descriptor:road({id:'human-browser-replay',width:30}).descriptor,entrants:[{id:'01',sM:0,speedMps:0}],
      humanId:'01',tape:[{tick:0,throttle:1},{tick:120,steer:-.1,throttle:.4},{tick:140,brake:1}],checkpoints:[60,120,240]};
    const a=await replayLab(human),b=await lab(async params=>(await import('/src/lab/replay.js')).replayLab(params),human);
    const diff=b.flatMap((row,i)=>differences(a[i].state,row.state));assert(diff.every(d=>d.absolute!==undefined));
    report.results.push({name:'human-input-tape-node-browser',passed:true,exactNode:b.every((r,i)=>r.hash===a[i].hash),
      hashes:b.map(r=>r.hash),nodeHashes:a.map(r=>r.hash),maxNumericDifference:Math.max(0,...diff.map(d=>d.absolute))});
  } else if(values.group==='races') {
    const groups={historical:trafficFixtures().filter(r=>r.durationGrid),scenarios:racecraftFixtures(),races:racecraftRaces(),varied:variedPaceRaces()};
    for(const [group,fixtures]of Object.entries(groups)) {
      const archived=JSON.parse(await readFile(resolve(`../Quick-grid-validation/gt3-phase-3-5-1/${group}-C2-final.json`),'utf8'));
      for(const f of fixtures) {
        const seconds=f.seconds,points=[30,60,120,180,300,seconds].filter((s,i,a)=>s<=seconds&&a.indexOf(s)===i).sort((a,b)=>a-b).map(s=>s*60);
        const params={descriptor:f.track.descriptor,entrants:f.entrants,wet:f.wet,laps:1,checkpoints:points};
        const node=await replayLab(params);
        const rows=await lab(async params=>(await import('/src/lab/replay.js')).replayLab(params),params);
        const old=archived.results.find(r=>r.name===f.name);
        for(const [i,row] of rows.entries()){const previous=old.checkpoints.find(c=>c.ticks===row.tick);if(previous)assert.equal(node[i].hash,previous.hash,`${f.name} Node @${row.tick}`);}
        const last=rows.at(-1);report.results.push({name:f.name,group,wet:f.wet,seed:f.seed,hash:last.hash,passed:true,
          checkpoints:rows.map((r,i)=>{const delta=differences(node[i].state,r.state);return {tick:r.tick,hash:r.hash,nodeHash:node[i].hash,
            maxNumericDifference:Math.max(0,...delta.map(d=>d.absolute??0)),nonnumeric:delta.filter(d=>d.absolute===undefined).slice(0,8)};}),metrics:last.snapshot.metrics,drivers:last.snapshot.drivers});
        assert.equal(last.snapshot.metrics.contacts,node.at(-1).snapshot.metrics.contacts,'contacts');
        assert.equal(last.snapshot.metrics.overlaps,node.at(-1).snapshot.metrics.overlaps,'overlaps');
        assert.equal(last.snapshot.drivers.reduce((s,d)=>s+d.statistics.offTicks,0),node.at(-1).snapshot.drivers.reduce((s,d)=>s+d.statistics.offTicks,0),'off track');
        assert.equal(last.snapshot.drivers.reduce((s,d)=>s+d.maneuvers.completed,0),node.at(-1).snapshot.drivers.reduce((s,d)=>s+d.maneuvers.completed,0),'maintained passes');
        await save();console.log(JSON.stringify({scenario:f.name,group,passed:true,contacts:last.snapshot.metrics.contacts}));
      }
    }
  } else if(values.group==='performance') {
    const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
    for(const count of [1,2,4,10,20])for(let repeat=0;repeat<3;repeat++){
      await lab(count=>window.__quickGridV2Lab.start({trackId:21,count,human:false,profiling:true}),count);
      await page.waitForFunction(()=>window.__quickGridV2Lab.current.tick>0);await page.waitForTimeout(3000);await lab(()=>window.__quickGridV2Lab.current.resetStats());
      const before=await cdp.send('Performance.getMetrics');
      await page.waitForTimeout(10000);const after=await cdp.send('Performance.getMetrics');
      const data=await lab(()=>{const c=window.__quickGridV2Lab.current;c.pause();return {...c.stats(),tick:c.tick,snapshot:c.snapshot()};});
      assert.equal(data.snapshot.drivers.length,count);assert(data.measuredSimSeconds>=9.5,'Every car must remain active throughout the measured window');
      const delta=Object.fromEntries(after.metrics.map(m=>[m.name,m.value-(before.metrics.find(b=>b.name===m.name)?.value??0)]));
      report.results.push({count,repeat,...data,cdp:delta});await save();console.log(JSON.stringify({count,repeat,fps:data.fpsMedian,p95:data.p95,tickP95:data.tickP95}));
    }
    await page.screenshot({path:join(out,'browser-20-car-profile.png')});await cdp.detach();
    const traceClient=await context.newCDPSession(page);
    await lab(()=>window.__quickGridV2Lab.start({trackId:21,count:10,human:false,profiling:true}));
    await page.waitForFunction(()=>window.__quickGridV2Lab.current.tick>=60);
    const traceDone=new Promise(resolve=>traceClient.once('Tracing.tracingComplete',resolve));
    await traceClient.send('Tracing.start',{categories:'devtools.timeline,v8,v8.execute,disabled-by-default-v8.gc,blink.user_timing',transferMode:'ReturnAsStream'});
    await page.waitForTimeout(5000);await traceClient.send('Tracing.end');const {stream}=await traceDone;
    const chunks=[];while(true){const part=await traceClient.send('IO.read',{handle:stream});chunks.push(Buffer.from(part.data,part.base64Encoded?'base64':'utf8'));if(part.eof)break;}
    await traceClient.send('IO.close',{handle:stream});const raw=Buffer.concat(chunks);await writeFile(join(out,'browser-devtools-trace.json.gz'),gzipSync(raw));
    const events=JSON.parse(raw).traceEvents;
    report.trace={events:events.length,bytes:raw.length,gc:events.filter(e=>['MinorGC','MajorGC','V8.GCScavenger','V8.GCCompactor'].includes(e.name)&&e.ph==='X').map(e=>({name:e.name,durationMs:e.dur/1000})),
      eventCounts:Object.fromEntries([...new Set(events.filter(e=>/GC|Collect/.test(e.name)).map(e=>e.name))].map(name=>[name,events.filter(e=>e.name===name).length]))};
    await lab(()=>window.__quickGridV2Lab.current.dispose());await traceClient.detach();
    await page.goto('about:blank');
    report.emptyPageControl=await page.evaluate(async()=>{
      const frames=[];let previous;const start=performance.now();
      await new Promise(resolve=>{const frame=t=>{if(previous!==undefined)frames.push(t-previous);previous=t;if(performance.now()-start<5000)requestAnimationFrame(frame);else resolve();};requestAnimationFrame(frame);});
      const sorted=frames.sort((a,b)=>a-b),q=p=>sorted[Math.floor((sorted.length-1)*p)];
      return {frames:frames.length,p50:q(.5),p95:q(.95),p99:q(.99),fpsMedian:1000/q(.5)};
    });
  } else throw Error('Unknown browser validation group');
  if(values.group==='performance')report.acceptance={maximumP95FrameMs10Cars:16.7,tenCarTargetMet:report.results.filter(r=>r.count===10).every(r=>r.p95<=16.7+1e-7),measurementCompleted:true};
  report.errors=errors;report.passed=values.group==='performance'?report.acceptance.tenCarTargetMet:true;
  await save();console.log(JSON.stringify({group:values.group,passed:report.passed,checks:report.results.length}));
}catch(error){report.passed=false;report.failure={message:error.message,stack:error.stack};report.errors=errors;await save();console.error(error.stack);process.exitCode=1;
  await page.screenshot({path:join(out,`browser-${values.group}-failure.png`)}).catch(()=>{});
}finally{await context.close();await browser.close();}

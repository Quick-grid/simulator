import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { cpus } from 'node:os';
import { chromium } from 'playwright';
import { parseArgs } from 'node:util';

// Real RAF only. Never calls advanceForTest or changes the physical clock.
const out=resolve('../Quick-grid-validation/gt3-phase-3-6-continuation');
await mkdir(out,{recursive:true});
const criteria=JSON.parse(await readFile('docs/gt3_physics_v2_phase_3_6_followup_criteria.json','utf8'));
const {values}=parseArgs({options:{track:{type:'string'}}});
const selected=values.track?criteria.fullLapProfiles.filter(c=>String(c.trackId)===values.track):criteria.fullLapProfiles;
assert(selected.length>0,'Unknown profile circuit');
const fileName=values.track?`full-lap-performance-${values.track}.json`:'full-lap-performance.json';
const report={schema:1,method:'one complete race, real RAF, all samples retained in atomic 1-second windows',
  criteria,headless:true,cpu:cpus()[0].model,viewport:{width:1280,height:720,deviceScaleFactor:1},source:{},runs:[]};
for(const name of ['src/lab/browserV2.js','src/lab/session.js','src/lab/v2Race.js',
  'scripts/profile_gt3_v2_browser_lap.js','docs/gt3_physics_v2_phase_3_6_followup_criteria.json'])
  report.source[name]=createHash('sha256').update(await readFile(name)).digest('hex');
const save=()=>writeFile(join(out,fileName),JSON.stringify(report,null,2)+'\n');
const quantiles=values=>{const a=values.slice().sort((x,y)=>x-y),q=p=>a.length?a[Math.floor((a.length-1)*p)]:null;
  return {samples:a.length,p50:q(.5),p95:q(.95),p99:q(.99),maximum:a.at(-1)??null};};
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
report.browser=browser.version();
const context=await browser.newContext({viewport:report.viewport,deviceScaleFactor:1}),page=await context.newPage();
const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method()))writes.push(new URL(r.url()).pathname);});
try {
  await page.goto('http://127.0.0.1:5173');await page.waitForFunction(()=>Boolean(window.__quickGridV2Lab));
  const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
  for(const config of selected) {
    const run={config,windows:[]};report.runs.push(run);
    await page.evaluate(config=>window.__quickGridV2Lab.start({...config,human:false,profiling:true,laps:1}),config);
    await page.waitForFunction(()=>window.__quickGridV2Lab.current.tick>0);
    await page.evaluate(()=>window.__quickGridV2Lab.current.resetStats());
    const before=await cdp.send('Performance.getMetrics'),begun=Date.now();
    let ended=false;
    while(!ended&&Date.now()-begun<(config.maximumSeconds+20)*1000) {
      await page.waitForTimeout(1000);
      const window=await page.evaluate(()=>{const c=window.__quickGridV2Lab.current,s=c.snapshot();
        return {...c.takeProfileWindow(),tick:c.tick,paused:c.paused,ending:s.ending,drivers:s.drivers.map(d=>({id:d.id,finished:d.finished,progressM:d.lastProgressM})),metrics:s.metrics};});
      run.windows.push(window);assert(!window.paused,'A suspended/backgrounded run cannot qualify');
      assert(Object.values(window.droppedSamples).every(n=>n===0),'No quantile may silently discard older samples');
      assert.equal(window.drivers.length,config.count);ended=Boolean(window.ending);
      if(run.windows.length%30===0){await save();console.log(JSON.stringify({track:config.trackId,wet:config.wet,count:config.count,tick:window.tick,seconds:window.tick/60,finished:window.drivers.filter(d=>d.finished).length}));}
    }
    assert(ended,'The real-time race did not finish within the wall-time guard');
    const after=await cdp.send('Performance.getMetrics');
    run.wallSeconds=(Date.now()-begun)/1000;
    run.cdpDelta=Object.fromEntries(after.metrics.map(m=>[m.name,m.value-(before.metrics.find(b=>b.name===m.name)?.value??0)]));
    run.distribution=Object.fromEntries(['frames','frameWork','render','canvas','hud','ticks'].map(key=>[key,quantiles(run.windows.flatMap(w=>w.samples[key]))]));
    run.final=await page.evaluate(async()=>{const c=window.__quickGridV2Lab.current;return {snapshot:c.snapshot(),hash:await c.hash(),poses:c.poses};});
    run.simSeconds=run.final.snapshot.ticks/60;
    assert.equal(run.final.snapshot.ending,'completed');assert(run.final.snapshot.drivers.every(d=>d.finished));
    assert.equal(run.final.snapshot.metrics.contacts,0);assert.equal(run.final.snapshot.metrics.overlaps,0);
    assert(run.final.snapshot.drivers.every(d=>d.statistics.offTicks===0&&d.statistics.projectionJumps===0));
    run.originalPresentationTargetMet=config.count===10?run.distribution.frames.p95<=criteria.originalMaximumP95PresentationMs10Cars+1e-7:null;
    run.passedSafety=true;await page.screenshot({path:join(out,`full-lap-${config.trackId}-${config.wet?'wet':'dry'}-${config.count}.png`)});
    await page.evaluate(()=>window.__quickGridV2Lab.current.dispose());await save();
    console.log(JSON.stringify({completed:config,simSeconds:run.simSeconds,frames:run.distribution.frames,frameWork:run.distribution.frameWork}));
  }
  await page.goto('about:blank');
  report.emptyPage=await page.evaluate(async()=>{const values=[];let prior;const start=performance.now();
    await new Promise(resolve=>{const frame=now=>{if(prior!==undefined)values.push(now-prior);prior=now;
      if(now-start<5000)requestAnimationFrame(frame);else resolve();};requestAnimationFrame(frame);});return values;});
  report.emptyPageDistribution=quantiles(report.emptyPage);report.errors=errors;report.writes=writes;
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);report.collectionCompleted=true;
}catch(error){report.failure={message:error.message,stack:error.stack};report.collectionCompleted=false;process.exitCode=1;console.error(error.stack);}
finally{await save();await context.close();await browser.close();}

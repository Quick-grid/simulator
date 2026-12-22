// Run from an isolated git archive of 643156c9 with its locked dependencies.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const out = resolve(process.argv[2]);
mkdirSync(out,{recursive:true});
const save=(name,data)=>writeFileSync(join(out,name),JSON.stringify(data),{flag:'wx'});
const mod = file => pathToFileURL(resolve(file)).href;
const requireRef=createRequire(mod('package.json'));
const {chromium}=requireRef('playwright');
const {distribution,installPacingProbe}=await import(mod('scripts/browser_pacing_probe.js'));
const source=readFileSync('scripts/profile_gt3_v2_quick_race.js','utf8');
const digest=s=>createHash('sha256').update(s).digest('hex');
assert.equal(digest(source),'4d912ec1b6dda8eb41d6d4be4a289a019f7e62f23df8eab533ca2dcdc8ea203d');
assert.equal(digest(readFileSync('scripts/browser_pacing_probe.js')),'0ff2f9ff770b13b08519ac8ed1ad437cd0167e9f510a6fa8126a4ac3d2a0aa7b');
const browser=await chromium.launch({channel:'chrome',headless:false,args:[
 '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'
]});
try {
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
 await context.addInitScript(installPacingProbe);
 const page=await context.newPage();
 const cdp=await context.newCDPSession(page);
 const info=await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
 const {devices,auxAttributes:a,featureStatus}=info.gpu;
 save('browser.json',{chrome:browser.version(),devices,featureStatus,renderer:a.glRenderer,backend:a.glImplementationParts,display:a.displayType});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 // No server, auth middleware, sockets or Vite listener. Resolve only local assets.
 const url='http://127.0.0.1:5173/';
 await context.route('**/*',async r=>{
   const req=r.request(), u=new URL(req.url());
   if(u.origin!==new URL(url).origin || req.method()!=='GET')return r.abort();
   const path=decodeURIComponent(u.pathname);
   if(path.includes('..')||path.includes('\\')||path.includes(':'))return r.abort();
   if(path==='/')return r.fulfill({path:'index.html'});
   if(path.startsWith('/api/'))return r.fulfill({status:401,json:{}});
   const file=path.startsWith('/src/')?path.slice(1):'public'+path;
   try{
    if(u.search==='?raw')return r.fulfill({contentType:'text/plain',body:readFileSync(file)});
    if(file.endsWith('.js')){
     const body=readFileSync(file,'utf8').replaceAll('import.meta.env','({DEV:true})')
      .replace(/import\.meta\.glob\(\[([\s\S]*?)\], \{ query: '\?raw', import: 'default' \}\)/g,(_,list)=>{
       const paths=Array.from(list.matchAll(/'([^']+)'/g),m=>m[1]).flatMap(p=>{
        if(!p.endsWith('*.js'))return [p];
        const dir=p.slice(0,-4);
        return readdirSync(join('src/lab',dir)).filter(f=>f.endsWith('.js')).map(f=>dir+f);
       });
       return '({'+paths.map(p=>JSON.stringify(p)+':async()=>{const r=await fetch(new URL('+JSON.stringify(p+'?raw')+',import.meta.url));if(!r.ok)throw Error("raw asset");return r.text()}').join(',')+'})';
      })
      .replace(/^import ['"]([^'"]+\.css)['"];/gm,(_,p)=>'{const l=document.createElement("link");l.rel="stylesheet";l.href=new URL('+JSON.stringify(p)+',import.meta.url);document.head.append(l);}');
     return r.fulfill({contentType:'application/javascript',body});
    }
    return await r.fulfill({path:file});
   }catch{return r.fulfill({status:404,body:''})}
 });
 await cdp.send('Performance.enable');
 const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
 const view=()=>page.evaluate(()=>({at:Date.now(),focus:document.hasFocus(),visibility:document.visibilityState,dpr:devicePixelRatio,screen:[screen.width,screen.height],inner:[innerWidth,innerHeight]}));
 const load=async kind=>{
   await page.goto(kind==='empty'?'about:blank':url);
   await page.bringToFront();
   if(kind==='empty')return;
   await page.waitForFunction(()=>!!window.__quickGridV2Lab,null,{timeout:10000});
   if(kind==='v1'){
     await page.evaluate(()=>window.startGame({gameMode:'race',transMode:'auto',trackCondition:'dry',trackSelect:21,botDifficulty:'pro',botCount:9,lapCount:3}));
     await page.waitForFunction(async()=> (await import('/src/game.js')).state.racePhase==='racing');
   }else{
     await page.evaluate(()=>window.__quickGridV2Lab.start({trackId:21,count:10,human:false,botLevel:'legacy',laps:3,profiling:true,lineOverlay:true}));
     await page.waitForFunction(()=>window.__quickGridV2Lab.current?.tick>0);
     await page.evaluate(()=>window.__pacingProbe.setTickReader(()=>window.__quickGridV2Lab.current?.tick??null));
   }
 };
 const orders=[['empty','v1','historical'],['historical','empty','v1'],['v1','historical','empty']];
 for(const [i,order] of orders.entries())for(const kind of order){
  if(process.argv.includes('--only-v2')&&(i!==2||kind!=='historical'))continue;
  if(process.argv.includes('--recover-focus')&&(i!==2||kind==='v1'))continue;
  for(let attempt=1;attempt<=2;attempt++){
   const key=[i+1,kind,attempt].join('-');
   await load(kind);
   await page.waitForTimeout(3000);
   const before=await metrics(), first=await view();
   const start=await page.evaluate(()=>{window.__quickGridV2Lab?.current?.resetStats();window.__pacingProbe.start();return performance.now()});
   await page.waitForTimeout(10000);
   const obs=await page.evaluate(()=>{const c=window.__quickGridV2Lab?.current;return {end:performance.now(),raw:window.__pacingProbe.stop(),lab:c?.takeProfileWindow(),paused:c?.paused}});
   const last=await view(), after=await metrics(), elapsed=obs.end-start;
   const raf=distribution(obs.raw.rows.map(x=>x.intervalMs));
   const work=distribution(obs.raw.callbacks.filter(x=>x.name===(kind==='v1'?'gameLoop':'frame')).map(x=>x.workMs));
   const valid= !obs.paused && !obs.raw.overflow && raf.samples>=300 && elapsed>=9970 &&
     [first,last].every(x=>x.focus&&x.visibility==='visible')&&!obs.raw.lifecycle.length&&!errors.length&&(kind==='empty'||work.samples>0);
   save(key+'.json',{kind,key,elapsed,first,last,start,before,after,valid,raf,work,errors,...obs});
   console.log(key,valid,raf.samples,raf.p95,work.p95,first.focus,last.focus,obs.raw.lifecycle.length);
   if(!i&&attempt===1)await page.screenshot({path:join(out,kind+'.png')});
   if(valid)break;
  }
 }
 // Profiling is outside the nine clean windows. Keep CPU samples and GC/presentation events.
 for(const kind of (process.argv.includes('--only-v2')?[]:orders[0])){
  await load(kind);await page.waitForTimeout(3000);
  await cdp.send('Profiler.enable');
  const events=[];
  const record=({value})=>{for(const {name,ts,dur,pid,tid,ph} of value)if(/GC|Present|DroppedFrame|FrameDisplayed|SwapBuffers|DrawFrame/.test(name))events.push({name,ts,dur,pid,tid,ph})};
  cdp.on('Tracing.dataCollected',record);
  await cdp.send('Tracing.start',{categories:'devtools.timeline,v8,cc,viz,gpu,disabled-by-default-v8.gc',transferMode:'ReportEvents'});
  await cdp.send('Profiler.start');
  const first=await view();await page.waitForTimeout(10000);const last=await view();
  const {profile}=await cdp.send('Profiler.stop');
  const done=new Promise(ok=>cdp.once('Tracing.tracingComplete',ok));
  await cdp.send('Tracing.end');const end=await done;
  cdp.off('Tracing.dataCollected',record);
  save('profile-'+kind+'.json',{profile,events,first,last,end});
  console.log('profile',kind,events.length,end.dataLossOccurred);
 }
}finally{await browser.close()}

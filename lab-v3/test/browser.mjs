import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {installPacingProbe,distribution} from '../../scripts/browser_pacing_probe.js';
import {laboratory} from '../server.mjs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(resolve(process.env.QG_TEST_DEPS||'.','package.json'))('playwright');
const out=process.argv[2],save=(f,o)=>writeFileSync(join(out,f+'.json'),JSON.stringify(o),{flag:'wx'});
const browser=await chromium.launch({channel:'chrome',headless:false,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const info=await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
save('gpu',{chrome:browser.version(),gpu:info.gpu.featureStatus,backend:info.gpu.auxAttributes.glRenderer});
const viewport={width:1280,height:720},errors=[];
async function open(s,kind){
 const context=await browser.newContext({viewport,deviceScaleFactor:1});
 await context.addInitScript(installPacingProbe);
 const page=await context.newPage();
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)});
 if(kind==='empty')await page.goto('about:blank');
 else if(kind==='v1'){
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

  await page.goto(url);await page.waitForFunction(()=>!!window.__quickGridV2Lab);
  await page.evaluate(()=>window.startGame({gameMode:'race',transMode:'auto',trackCondition:'dry',trackSelect:21,botDifficulty:'pro',botCount:9,lapCount:3}));
  await page.waitForFunction(async()=> (await import('/src/game.js')).state.racePhase==='racing');
 }else{
  await page.goto(s.origin+'/#'+s.invite());
  await page.waitForFunction(()=>document.querySelector('#connection').textContent.includes('ONLINE'));
 }
 return page;
}
async function race(kind,round,trace=false){
 const s=await laboratory(),pages=[];
 try{
  const first=await open(s,kind);pages.push(first);
  let code;
  if(kind==='solo'){
   if(round===1)await first.screenshot({path:join(out,'menu.png'),mask:[first.locator('#connection')]});
   await first.click('#solo');
  }
  if(kind==='p1'||kind==='p2'){
   const other=await open(s,kind);pages.push(other);
   await first.click('#create');await first.waitForSelector('#room:visible');
   code=(await first.textContent('#room')).split(' ')[1];
   await other.fill('#code',code);await other.click('#join');await other.click('#ready');
   await first.click('#ready');await first.click('#start');
  }
  const page=pages[kind==='p2'?1:0];await page.bringToFront();
  const game=!['empty','v1'].includes(kind);
  if(game){
   await page.waitForFunction(()=>!document.querySelector('#race').hidden&&document.querySelector('#lights').textContent==='3');
   await page.waitForFunction(()=>document.querySelector('#lights').textContent==='');
   await page.waitForTimeout(3150);
   await page.keyboard.down('w');
  }
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  await page.waitForTimeout(3000);
  const before=await metrics(),events=[];
  if(trace){
   cdp.on('Tracing.dataCollected',({value})=>{for(const {name,ts,dur,ph} of value)if(['Display::FrameDisplayed','MinorGC','MajorGC','DroppedFrame'].includes(name))events.push({name,ts,dur,ph})});
   await cdp.send('Tracing.start',{categories:'devtools.timeline,v8,cc,viz,gpu',transferMode:'ReportEvents'});
  }
  const start=await page.evaluate(()=>{window.__pacingProbe.start();return {at:Date.now(),focus:document.hasFocus(),visible:!document.hidden}});
  if(game){
   await page.waitForTimeout(1300);await page.keyboard.up('w');await page.keyboard.down('s');
   await page.waitForTimeout(2500);await page.keyboard.up('s');await page.waitForTimeout(6200);
  }else await page.waitForTimeout(10000);
  const {raw,end}=await page.evaluate(()=>({raw:window.__pacingProbe.stop(),end:{at:Date.now(),focus:document.hasFocus(),visible:!document.hidden}}));
  const after=await metrics();
  let result;
  if(trace){const done=new Promise(ok=>cdp.once('Tracing.tracingComplete',ok));await cdp.send('Tracing.end');result=await done}
  const raf=distribution(raw.rows.map(r=>r.intervalMs)),work=distribution(raw.callbacks.filter(r=>r.name===(kind==='v1'?'gameLoop':'frame')).map(r=>r.workMs));
  const valid=raf.samples>=300&&!raw.overflow&&!raw.lifecycle.length&&start.focus&&end.focus&&start.visible&&end.visible&&end.at-start.at>=9970&&!errors.length;
  const key=round+'-'+kind;
  save(key,{kind,round,trace,result,events,start,end,before,after,raw,raf,work,valid,errors,stats:code?s.stats(code):undefined});
  console.log(key,valid,raf.p95,work.p95,raw.lifecycle.length,errors.length);
  if(round===1&&game){
   await page.screenshot({path:join(out,kind+'.png')});
   await page.click('#mark');await page.waitForTimeout(100);
   for(const [i,p] of pages.entries()){
    const pending=p.waitForEvent('download');await p.click('#save');
    const data=JSON.parse(readFileSync(await (await pending).path(),'utf8'));
    assert(data.frames.length>300&&data.slot===i&&data.network.length>50);
    save('download-'+kind+i,{frames:data.frames.length,slot:data.slot,network:data.network,incidents:data.incidents});
   }
   if(kind==='solo'){
    await page.click('#pause');await page.waitForFunction(()=>document.querySelector('#lights').textContent==='PAUSA');
    await page.click('#replay');await page.waitForFunction(()=>document.querySelector('#lights').textContent==='REPLAY');
    await page.click('#restart');await page.waitForFunction(()=>document.querySelector('#lights').textContent==='3');
   }
  }
 }finally{for(const p of pages)await p.context().close();await s.close()}
}
try{
 const list=['empty','v1','solo','p1','p2'];
 if(process.env.QG_REPEAT){
  for(const name of process.env.QG_REPEAT.split(',')){const [round,kind]=name.split('-');await race(kind,+round,+round===4)}
 }else{
  for(let r=0;r<3;r++)for(let i=0;i<5;i++)await race(list[(i+2*r)%5],r+1);
  for(const k of list)await race(k,4,true);
 }
}finally{await browser.close()}

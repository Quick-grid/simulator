import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {installPacingProbe} from '../../scripts/browser_pacing_probe.js';
import {laboratory} from '../server.mjs';
import {tapes} from './tapes.mjs';
const {chromium}=createRequire(resolve(process.env.QG_TEST_DEPS||'.','package.json'))('playwright');
const out=process.argv[2],plans=tapes();
const browser=await chromium.launch({channel:'chrome',headless:false,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const s=await laboratory(),pages=[],errors=[];
try{
 for(const tape of plans.tapes){
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
  pages.push(page);page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(installPacingProbe);
  // Test driver only. Supply recorded binary commands to the real socket.
  // The service, simulation clock, snapshots and rendering remain unmodified.
  await page.addInitScript(keys=>{
   const Base=window.WebSocket;
   window.WebSocket=class extends Base{
    constructor(...args){
     super(...args);
     let seq=0;
     window.rejections=0;
     this.addEventListener('message',e=>{
      const m=JSON.parse(e.data);
      if(m.op==='error')window.rejections++;
      if(m.op!=='state')return;
      window.raceState=m;
      if(!['countdown','race'].includes(m.phase))return;
      while(seq<keys.length&&2*seq<=m.tick+18){
       super.send(JSON.stringify({op:'input',keys:keys[seq],seq,at:2*seq,run:m.run}));seq++;
      }
     });
    }
    send(data){if(JSON.parse(data).op!=='input')super.send(data)}
   };
  },tape);
  await page.goto(s.origin+'/#'+s.invite());
  await page.waitForFunction(()=>document.querySelector('#connection').textContent.includes('ONLINE'));
 }
 const [a,b]=pages;
 await a.click('#create');await a.waitForSelector('#room:visible');
 const code=(await a.textContent('#room')).split(' ')[1];
 await b.fill('#code',code);await b.click('#join');await b.click('#ready');
 await a.bringToFront();await a.click('#ready');await a.click('#start');
 await a.waitForFunction(()=>window.raceState?.phase==='countdown'&&window.raceState.remaining<2000&&document.hasFocus());
 const start=await a.evaluate(()=>{window.__pacingProbe.start();return {at:Date.now(),focus:document.hasFocus(),visible:!document.hidden}});
 await a.waitForFunction(()=>window.raceState?.phase==='finished',null,{timeout:330000});
 const {raw,end}=await a.evaluate(()=>({raw:window.__pacingProbe.stop(),end:{at:Date.now(),focus:document.hasFocus(),visible:!document.hidden}}));
 const results=await Promise.all(pages.map(p=>p.evaluate(()=>({errors:window.rejections,order:window.raceState.order,
  cars:window.raceState.cars.map(c=>({done:c.done,laps:c.laps,hits:c.hits}))}))));
 const valid=!raw.overflow&&!raw.lifecycle.length&&start.focus&&end.focus&&start.visible&&end.visible&&!errors.length;
 writeFileSync(join(out,'5-p1.json'),JSON.stringify({start,end,raw,valid,kind:'p1',round:5,errors,results}),{flag:'wx'});
 console.log(JSON.stringify({valid,results,errors,n:raw.rows.length}));
 assert.deepEqual(results[0],results[1]);assert.equal(results[0].errors,0);
 assert(results[0].cars.every((c,i)=>c.laps[0]?.valid&&c.done===plans.result[i][0]));
}finally{await browser.close();await s.close()}

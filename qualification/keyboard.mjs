import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
const {chromium}=createRequire(resolve('package.json'))('playwright');
const browser=await chromium.launch({channel:'chrome',headless:false});
try {
 const page=await browser.newPage();
 await page.goto('about:blank');
 await page.bringToFront();
 await page.evaluate(()=>{
   document.title='Quick-grid | verificação de entradas';
   document.body.style='background:#111827;color:white;font:28px system-ui;padding:8%';
   window.events=[];
   for(const type of ['keydown','keyup'])addEventListener(type,e=>{
    if(/^Key[WASD]$/.test(e.code))events.push({t:performance.now(),code:e.code,type,trusted:e.isTrusted,repeat:e.repeat,focus:document.hasFocus(),visible:!document.hidden});
   });
 });
 for(const hz of [2,4,8]){
  const gap=Math.ceil(1000/hz)+8;
  for(const delay of [150,250,350]){
   const cue=await page.evaluate(({hz,delay})=>new Promise(done=>{
    events.length=0;
    document.body.innerText='Quick-grid  /  Ensaio de teclado sem veículo\n\n'+hz+' transições/s   ·   atraso '+delay+' ms';
    requestAnimationFrame(()=>done(performance.now()));
   }),{hz,delay});
   // Open-loop tape. Opposite steering passes through neutral. No car state is read.
   const schedule=[];
   function hold(key,t,ms){schedule.push([t,key,'down'],[t+ms,key,'up'])}
   for(const [i,d] of [60,140,240,800].entries())hold('w',i*320,d);
   hold('a',200,gap);
   hold('d',200+2*gap,2*gap);
   hold('a',200+5*gap,gap);
   hold('d',200+7*gap,gap);
   for(const [i,d] of [70,170,270,600].entries())hold('s',1900+320*i,d);
   schedule.sort((a,b)=>a[0]-b[0]);
   let lastSteer=-Infinity;
   const start=performance.now()+delay;
   for(const [t,key,edge] of schedule){
    const steer=key==='a'||key==='d';
    const target=Math.max(start+t,steer?lastSteer+gap:0);
    while(performance.now()<target)await wait(Math.max(1,target-performance.now()));
    await page.keyboard[edge](key);
    if(steer)lastSteer=performance.now();
   }
   const raw=await page.evaluate(()=>events);
   const turns=raw.filter(e=>/^Key[AD]$/.test(e.code));
   const peak=Math.max(...turns.map(e=>turns.filter(f=>f.t>=e.t&&f.t<e.t+1000).length));
   const minGap=Math.min(...turns.slice(1).map((e,i)=>e.t-turns[i].t));
   const verified=raw.length===schedule.length&&raw.every((e,i)=>e.trusted&&!e.repeat&&e.focus&&e.visible&&e.type==='key'+schedule[i][2]&&e.code==='Key'+schedule[i][1].toUpperCase())&&peak<=hz&&minGap>=1000/hz&&raw[0].t-cue>=delay;
   const data={target:'blank-input-transport-only',hz,delay,cue,observedDelay:raw[0].t-cue,minGap,peak,verified,schedule,raw};
   writeFileSync(join(process.argv[2],'keys-'+hz+'-'+delay+'.json'),JSON.stringify(data),{flag:'wx'});
   console.log(hz,delay,peak,minGap,verified);
   assert(verified);
  }
 }
}finally{await browser.close()}

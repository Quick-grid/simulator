import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=process.argv[2],dir=join(root,'run2');
const files=[],os=[];
const repair=join(root,'run3');
const read=f=>JSON.parse(readFileSync(join(repair,f),'utf8'));
for(const run of ['run2','run3','run4']){
 const folder=join(root,run);
 os.push(...readFileSync(join(folder,'os.jsonl'),'utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x)));
 for(const f of readdirSync(folder).filter(f=>/^\d-.*\.json$/.test(f))){
   const w=JSON.parse(readFileSync(join(folder,f),'utf8'));
   const fg=os.filter(t=>t.at>=w.first.at&&t.at<w.last.at);
   w.key=run+'/'+w.key;
   w.valid=w.valid&&fg.length>=3&&fg.every(t=>t.fg==='chrome');
   files.push(w);
 }
}
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
const stats=a=>{
 if(!a.length)return null;
 const x=[...a].sort((a,b)=>a-b),p=q=>x[Math.floor((x.length-1)*q)];
 return {n:a.length,p50:p(.5),p95:p(.95),p99:p(.99),max:x.at(-1)};
};
const report={};
for(const kind of ['empty','v1','historical']){
 const windows=files.filter(f=>f.kind===kind&&f.valid);
 assert.deepEqual(windows.map(f=>f.key.split("/")[1][0]),['1','2','3']);
 const system=os.filter(t=>windows.some(w=>t.at>=w.first.at&&t.at<w.last.at));
 assert(system.length>0&&system.every(t=>t.fg==='chrome'));
 const samples=windows.flatMap(f=>f.raw.rows), periods=samples.map(s=>s.intervalMs);
 const callbacks=windows.flatMap(f=>f.raw.callbacks.filter(x=>x.name===(kind==='v1'?'gameLoop':'frame')).map(x=>x.workMs));
 const hist={};for(const t of periods){const bin=t.toFixed(1);hist[bin]=(hist[bin]||0)+1}
 const cpu=system.map(t=>t.cpuPct),gpu=system.map(t=>Math.max(0,...t.gpuEngines.map(e=>e.pct)));
 const row=report[kind]={windows:windows.map(w=>[w.key,w.raf.p95,w.raf.maximum,w.work.p95]),raf:stats(periods),hist,
  frequencyHz:windows.map(w=>1000/avg(w.raw.rows.map(r=>r.intervalMs))),work:stats(callbacks),
  slots60:periods.reduce((s,t)=>s+Math.max(0,Math.round(t*60/1000)-1),0),over2periods:periods.filter(x=>x>2000/60).length,
  lag:stats(samples.map(s=>s.delayMs)),longTasks:windows.reduce((s,w)=>s+w.raw.longTasks.length,0),
  loaf:windows.reduce((s,w)=>s+w.raw.longAnimations.length,0),cpu:stats(cpu),gpuBusiest:stats(gpu),
  heapMiB:stats(windows.flatMap(w=>[w.before,w.after]).map(m=>m.JSHeapUsedSize/1048576)),
  render:stats(windows.flatMap(w=>w.lab?.samples.render??[])),ticks:stats(windows.flatMap(w=>w.lab?.samples.ticks??[])),
  physicsBucketsMs:windows.map(w=>w.lab?.stats.profileSinceReset.physics??null)};
 const profileName='profile-'+kind+'.json';
 if(!readdirSync(repair).includes(profileName))continue;
 const {profile,events,end,first,last}=read(profileName);
 const counts={};for(const e of events)counts[e.name]=(counts[e.name]||0)+1;
 const parents=new Map(),nodes=new Map(profile.nodes.map(n=>[n.id,n.callFrame]));
 for(const n of profile.nodes)for(const child of n.children??[])parents.set(child,n.id);
 const ms={};
 for(const [i,id] of profile.samples.entries()){
   let bucket='other';
   for(let cur=id;cur;cur=parents.get(cur)){
    const {functionName:f,url:u}=nodes.get(cur);
    if(f==='(idle)'){bucket='idle';break}
    if(f==='(garbage collector)'){bucket='gc';break}
    if(['updateHUD','drawMinimap'].includes(f)){bucket='hud';break}
    if(/\/(ai|botBrain|racePlanner)\.js|\/ai\//i.test(u)){bucket='ai';break}
    if(/^(drawTrack|drawGhosts|drawCarAppearance|draw)$/.test(f)||/\/(camera|carAppearance|trackTileCache)\.js/.test(u)){bucket='render';break}
    if(/^(integrateOfflineCars|handleCarCollisions|updatePhysics)$/.test(f)){bucket='physics';break}
   }
   ms[bucket]=(ms[bucket]||0)+profile.timeDeltas[i]/1000;
 }
 const display=events.filter(e=>e.name==='Display::FrameDisplayed').map(e=>e.ts).sort((x,y)=>x-y);
 const focus=os.filter(t=>t.at>=first.at&&t.at<last.at);
 row.trace={present:display.length>100?stats(display.slice(1).map((x,i)=>(x-display[i])/1000)):null,foreground:focus.length>=3&&focus.every(t=>t.fg==='chrome'),counts,first,last,end,ms,gc:stats(events.filter(e=>['MajorGC','MinorGC'].includes(e.name)&&e.ph==='X').map(e=>e.dur/1000))};
}
writeFileSync(join(root,'summary.json'),JSON.stringify(report,null,2));
for(const [k,v] of Object.entries(report))console.log(k,JSON.stringify({...v,trace:v.trace?.ms,physicsBucketsMs:undefined},(k,x)=>typeof x==='number'?+x.toFixed(4):x));

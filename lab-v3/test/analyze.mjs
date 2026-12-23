import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const [root,...dirs]=process.argv.slice(2);
const read=f=>readFileSync(f,'utf8').replace(/^\uFEFF/,'');
const stats=values=>{
 const a=values.filter(Number.isFinite).sort((x,y)=>x-y);
 if(!a.length)return null;
 const at=p=>+a[Math.floor((a.length-1)*p)].toFixed(5);
 return {n:a.length,p50:at(.5),p95:at(.95),p99:at(.99),max:at(1)};
};
const report={attempts:[],scenarios:{}},selected=new Map();
for(const dir of dirs){
 const folder=join(root,dir);
 const os=read(join(folder,'os.jsonl')).trim().split(/\r?\n/).map(l=>JSON.parse(l));
 for(const file of readdirSync(folder).filter(f=>/^\d-.*\.json$/.test(f))){
  const w=JSON.parse(read(join(folder,file))),key=file.slice(0,-5);
  const samples=os.filter(s=>s.at>=w.start.at&&s.at<w.end.at);
  const focus=samples.length>=3&&samples.every(s=>s.fg==='chrome');
  const valid=!!(focus&&w.valid&&!w.result?.dataLossOccurred);
  const firstBuild=dir==='visual'&&/^1-(solo|p1|p2)$/.test(key);
  report.attempts.push({dir,key,valid,firstBuild,focus,os:samples.length,document:w.valid,traceLoss:w.result?.dataLossOccurred,raf95:stats(w.raw.rows.map(x=>x.intervalMs))?.p95});
  if(valid&&!firstBuild&&!selected.has(key))selected.set(key,{...w,samples,dir});
  if(w.round===5&&!report.endurance?.valid)report.endurance={valid,results:w.results,...summarize([w],samples),blocks:blocks(w)};
 }
}
function timing(rows,hz){
 const dt=rows.map(r=>r.intervalMs),skips=dt.reduce((sum,x)=>sum+Math.max(0,Math.round(x*hz/1000)-1),0);
 return {raf:stats(dt),skips,missPct:100*skips/(dt.length+skips),over100:dt.filter(x=>x>=100).length,over250:dt.filter(x=>x>=250).length};
}
function blocks(w){
 const rows=w.raw.rows,start=rows[0].timestamp,result=[];
 for(let t=start;t<=rows.at(-1).timestamp;t+=60000)result.push(timing(rows.filter(r=>r.timestamp>=t&&r.timestamp<t+60000),59.978));
 return result;
}
function summarize(windows,samples){
 const hz=stats(samples.filter(x=>x.dwm[0]===0).map(x=>x.dwm[1]/x.dwm[2]));
 const rows=windows.flatMap(w=>w.raw.rows);
 return {...timing(rows,hz?.p50??59.978),dwmHz:hz,observedHz:1000*rows.length/rows.reduce((a,r)=>a+r.intervalMs,0),
  callbackMs:stats(windows.flatMap(w=>w.raw.callbacks.filter(r=>r.name===(w.kind==='v1'?'gameLoop':'frame')).map(r=>r.workMs))),
  // WMI can report out-of-range utilization after counter resets. Keep the raw extrema.
  cpuSystemRaw:stats(samples.map(x=>x.cpuPct)),gpuBusiestRaw:stats(samples.map(x=>Math.max(0,...x.gpuEngines.map(e=>e.pct)))),
  cpuInvalid:samples.filter(x=>x.cpuPct<0||x.cpuPct>100).length,
  gpuInvalid:samples.filter(x=>x.gpuEngines.some(e=>e.pct<0||e.pct>100)).length,
  heapMiB:stats(windows.flatMap(w=>[w.before,w.after].map(m=>m?.JSHeapUsedSize/1048576))),
  longTasks:windows.reduce((n,w)=>n+w.raw.longTasks.length,0),longAnimations:windows.reduce((n,w)=>n+w.raw.longAnimations.length,0)};
}
const missing=[];
for(const k of ['empty','v1','solo','p1','p2']){
 const ws=[1,2,3,4].map(r=>{const key=r+'-'+k;if(!selected.has(key))missing.push(key);return selected.get(key)});
 const windows=ws.slice(0,3).filter(Boolean);
 if(!windows.length)continue;
 const row=report.scenarios[k]={windows:windows.map(w=>[w.dir,w.round,w.raf.p95]),...summarize(windows,windows.flatMap(w=>w.samples))};
 if(ws[3]){
  const events=ws[3].events,ts=events.filter(e=>e.name==='Display::FrameDisplayed').map(e=>e.ts).sort((a,b)=>a-b);
  row.trace={presentMs:ts.length>100?stats(ts.slice(1).map((x,i)=>(x-ts[i])/1000)):null,
   gcMs:stats(events.filter(e=>e.ph==='X'&&['MajorGC','MinorGC'].includes(e.name)).map(e=>e.dur/1000)),
   droppedEvents:events.filter(e=>e.name==='DroppedFrame').length};
 }
 console.log(k,windows.length,row.raf,row.callbackMs?.p95,row.missPct);
}
report.missing=missing;
console.log('repeat',missing.join(','),'long',report.endurance?.valid);
writeFileSync(join(root,'analysis.json'),JSON.stringify(report,null,2));

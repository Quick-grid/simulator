// Test-page instrumentation only: no simulation commands, timestamps or Math
// functions are replaced. The RAF timestamp passed to the app is unchanged.
export function installPacingProbe() {
  const nativeRAF=window.requestAnimationFrame.bind(window);
  const rows=[],callbacks=[],longTasks=[],longAnimations=[],inputs=[],lifecycle=[];
  let active=false,last=null,observerId=null,tickReader=()=>null,marks=false,overflow=0,markerCount=0;
  const cap=40000;
  const push=(array,value)=>{if(array.length<cap)array.push(value);else overflow++;};
  window.requestAnimationFrame=callback=>nativeRAF(timestamp=>{
    const start=performance.now(),before=active?tickReader():null;
    try{return callback(timestamp);}finally{
      const end=performance.now();
      if(active){push(callbacks,{timestamp,start,end,workMs:end-start,name:callback.name||'anonymous',before,after:tickReader()});
        if(marks&&(markerCount===0||end-start>=1000/60)){
          performance.measure('qg-app-callback',{start,end,detail:{name:callback.name||'anonymous',before,after:tickReader()}});markerCount++;}}
    }
  });
  function observe(timestamp){if(!active)return;
    const started=performance.now();
    if(last!==null)push(rows,{timestamp,intervalMs:timestamp-last,delayMs:started-timestamp});last=timestamp;
    observerId=nativeRAF(observe);
  }
  for(const [type,target]of [['longtask',longTasks],['long-animation-frame',longAnimations]]){
    if(PerformanceObserver.supportedEntryTypes.includes(type)){
      const observer=new PerformanceObserver(list=>{if(active)for(const entry of list.getEntries())push(target,entry.toJSON());});
      observer.observe({type,buffered:false});
    }
  }
  window.addEventListener('keydown',event=>{if(active&&['KeyW','KeyA','KeyS','KeyD','KeyR','Escape'].includes(event.code)
    &&!event.target?.closest?.('input,textarea,[contenteditable="true"]'))
    push(inputs,{code:event.code,trusted:event.isTrusted,timestamp:event.timeStamp,handledAt:performance.now()});},{capture:true});
  for(const type of ['blur','focus','pagehide','freeze','visibilitychange'])window.addEventListener(type,()=>{
    if(active)push(lifecycle,{type,now:performance.now(),hidden:document.hidden});},{capture:true});
  window.__pacingProbe={
    start(options={}){rows.length=callbacks.length=longTasks.length=longAnimations.length=inputs.length=lifecycle.length=0;
      last=null;overflow=0;markerCount=0;marks=Boolean(options.marks);active=true;cancelAnimationFrame(observerId);observerId=nativeRAF(observe);
      if(marks){const now=performance.now();performance.mark('qg-probe-origin',{startTime:now,detail:{localNow:now}});}},
    stop(){active=false;cancelAnimationFrame(observerId);return {rows,callbacks,longTasks,longAnimations,inputs,lifecycle,overflow,markerCount,timeOrigin:performance.timeOrigin};},
    recentSpikes(intervalMs=32,workMs=20){return [...rows.slice(-120).filter(r=>r.intervalMs>intervalMs).map(r=>({type:'interval',timestamp:r.timestamp,valueMs:r.intervalMs})),
      ...callbacks.slice(-120).filter(r=>r.workMs>workMs).map(r=>({type:'work',timestamp:r.timestamp,valueMs:r.workMs}))];},
    setTickReader(reader){tickReader=reader;},get active(){return active;}
  };
}

export function distribution(values,periodMs=1000/60) {
  const a=values.slice().sort((a,b)=>a-b),q=p=>a.length?a[Math.floor((a.length-1)*p)]:null;
  const over=p=>values.filter(v=>v>p).length;
  return {samples:a.length,p50:q(.5),p95:q(.95),p99:q(.99),maximum:a.at(-1)??null,
    overTwoPeriods:over(2*periodMs),fractionOverTwoPeriods:a.length?over(2*periodMs)/a.length:0,
    over50ms:over(50),estimatedMissedSlots:values.reduce((n,v)=>n+Math.max(0,Math.round(v/periodMs)-1),0)};
}

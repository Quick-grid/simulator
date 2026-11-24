import { createLabSession, createLabClock } from './session.js';

// A real-browser and Node harness; schedules are synthetic only in this module.
// Physical commands and all eight substeps still run at precisely 60 Hz.
export async function replayLab({descriptor,entrants,wet=false,laps=1,checkpoints=[600],humanId=null,tape=[],hz=60,
  irregular=false,profiling=false,diagnostics=false}) {
  const maximum=Math.max(...checkpoints),records=[];
  const session=createLabSession({descriptor,entrants,wet,laps,humanId,diagnostics,countdownTicks:0,stopWhenAllFinished:false,
    timeoutSeconds:Math.max(1,Math.ceil(maximum/60)+1),profileClock:profiling?()=>performance.now():undefined,
    controlsAt:tick=>tape.findLast(row=>row.tick<=tick)??{}});
  const clock=createLabClock(()=>{
    if(session.tick>=maximum)return;
    session.step();
    if(checkpoints.includes(session.tick))records.push({tick:session.tick,snapshot:session.snapshot(),state:session.stateForComparison()});
  });
  let ms=0,frame=0;clock.frame(ms);
  while(session.tick<maximum){ms+=irregular?[7,24,11,33,9,18][frame++%6]:1000/hz;clock.frame(ms);
    // Exercise interpolation and a mutated observer copy on every presentation.
    const visual=session.poses(.37);if(visual.length)visual[0].x=NaN;
  }
  const {stableSerialize}=await import('../ml/lineage/baselineManifest.js');
  for(const record of records){const bytes=new TextEncoder().encode(stableSerialize(record.state));
    record.hash=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');}
  session.dispose();clock.dispose();return records;
}

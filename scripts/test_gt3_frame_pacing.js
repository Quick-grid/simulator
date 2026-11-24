import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
import {installPacingProbe,distribution} from './browser_pacing_probe.js';
import {createLabSession,createLabClock} from '../src/lab/session.js';
import {road} from './gt3_v2_race_fixtures.js';
function fakeBrowser(probe=true){
  let id=0,time=0,calls=0;const pending=new Map();
  const window={requestAnimationFrame(fn){pending.set(++id,fn);return id;},addEventListener(){}};
  const cancelAnimationFrame=id=>pending.delete(id);
  const context=vm.createContext({window,cancelAnimationFrame,performance:{now:()=>time+calls++/1e6,measure(){},mark(){}},PerformanceObserver:{supportedEntryTypes:[]}});
  if(probe)vm.runInContext(`(${installPacingProbe.toString()})()`,context);
  return {window,cancelAnimationFrame,frame(now){time=now;calls=0;const batch=[...pending.values()];pending.clear();for(const fn of batch)fn(now);}};
}
test('the RAF diagnostic preserves raw V2 hashes with unchanged irregular timestamps',async()=>{
  const hashes=[];
  for(const withProbe of [false,true]){
    const fake=fakeBrowser(withProbe),s=createLabSession({descriptor:road({id:'pacing-determinism',width:30}).descriptor,
      entrants:[{id:'01',sM:20,speedMps:10}],humanId:'01',countdownTicks:0,controlsAt:()=>({throttle:1})});
    const clock=createLabClock(()=>s.step());
    function appFrame(now){clock.frame(now);fake.window.requestAnimationFrame(appFrame);}
    if(withProbe){fake.window.__pacingProbe.setTickReader(()=>s.tick);fake.window.__pacingProbe.start();}
    fake.window.requestAnimationFrame(appFrame);let now=0;
    for(let i=0;i<180;i++){fake.frame(now);now+=[7,24,11,33,9,18][i%6];}
    hashes.push(await s.hash());s.dispose();clock.dispose();
  }
  assert.equal(hashes[0],hashes[1]);
});
test('native cancellation and callback timestamps are preserved',()=>{
  const fake=fakeBrowser(),seen=[];
  const canceled=fake.window.requestAnimationFrame(t=>seen.push(t));fake.cancelAnimationFrame(canceled);
  fake.window.requestAnimationFrame(t=>seen.push(t));fake.frame(17.123456);assert.deepEqual(seen,[17.123456]);
});
test('exceptions propagate while diagnostic records the failed callback',()=>{
  const fake=fakeBrowser();fake.window.__pacingProbe.start();
  fake.window.requestAnimationFrame(()=>{throw Error('sentinel');});assert.throws(()=>fake.frame(0),/sentinel/);
  assert.equal(fake.window.__pacingProbe.stop().callbacks.length,1);
});
test('percentiles are computed from pooled raw observations, with explicit deadlines',()=>{
  const pooled=distribution([...Array(100).fill(16),...Array(3).fill(50)]);
  assert.equal(pooled.p95,16);assert.equal(pooled.p99,50);assert.equal(pooled.overTwoPeriods,3);
  assert.equal(pooled.over50ms,0);assert.equal(pooled.estimatedMissedSlots,6);
});
test('bounded instrumentation reports overflow instead of silently rewriting evidence',()=>{
  const fake=fakeBrowser();fake.window.__pacingProbe.start();for(let i=0;i<40005;i++)fake.frame(i*1000/60);
  const r=fake.window.__pacingProbe.stop();assert.equal(r.rows.length,40000);assert(r.overflow>0);
});

import assert from 'node:assert/strict';
import { readFile,writeFile } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { chromium } from 'playwright';
import { racecraftFixtures } from './gt3_v2_racecraft_fixtures.js';
import { road } from './gt3_v2_race_fixtures.js';
import { replayLab } from '../src/lab/replay.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { createReplayEnvelope,compareReplayEnvelopes,replayDigest } from '../src/lab/replayContract.js';

const out=resolve('../Quick-grid-validation/gt3-phase-3-6-continuation');
const report={schema:1,checks:[],replays:[]},errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1}),page=await context.newPage();
page.on('pageerror',e=>errors.push(e.message));
const probe=()=>[Math.cos(.1),Math.tanh(.3),Math.exp(-.1),Math.sin(Math.PI/7)];
try{
  await page.goto('http://127.0.0.1:5173');await page.waitForFunction(()=>Boolean(window.__quickGridV2Lab));
  const cdp=await context.newCDPSession(page),version=await cdp.send('Browser.getVersion');await cdp.detach();
  const snapshot=JSON.parse(await readFile(join(out,'snapshot-manifest.json'),'utf8'));
  const names=Object.keys(snapshot.files).filter(p=>p.startsWith('src/physics/')||p.startsWith('src/ai/gt3V2')||['src/lab/circuit.js','src/lab/session.js','src/lab/v2Race.js'].includes(p));
  const sources={};for(const name of names)sources[name]=await replayDigest(await readFile(name,'utf8'));
  assert(names.length>10,'Replay physics identities must be inventoried');
  const identity={physicsHz:60,substeps:8,sourceSha256:await replayDigest(sources),calibrationSha256:await replayDigest(V2_CALIBRATED)};
  const environments={node:{runtime:'Node',version:process.version,engine:process.versions.v8,platform:process.platform,mathProbeSha256:await replayDigest(probe())},
    browser:{runtime:'Chrome',version:version.product,engine:version.jsVersion,platform:await page.evaluate(()=>navigator.platform),mathProbeSha256:await replayDigest(await page.evaluate(probe))}};
  report.identity=identity;report.sources=sources;report.environments=environments;
  for(const name of ['A-straight','B-wide-bend','risk-earlier-wet','late-compression-wet']){
    const f=racecraftFixtures().find(f=>f.name===name);assert(f,`Missing fixture ${name}`);
    const params={descriptor:f.track.descriptor,entrants:f.entrants,wet:f.wet,diagnostics:true,checkpoints:[60,300,600]};
    const node=await replayLab(params);
    const chrome=await page.evaluate(async p=>(await import('/src/lab/replay.js')).replayLab(p),params);
    const repeat=await page.evaluate(async p=>(await import('/src/lab/replay.js')).replayLab({...p,irregular:true,profiling:true}),params);
    const metadata={...identity,scenarioSha256:await replayDigest(params)};
    for(let i=0;i<node.length;i++){
      const a=await createReplayEnvelope(node[i],{context:metadata,environment:environments.node});
      const b=await createReplayEnvelope(chrome[i],{context:metadata,environment:environments.browser});
      const b2=await createReplayEnvelope(repeat[i],{context:metadata,environment:environments.browser});
      const same=await compareReplayEnvelopes(b,b2),cross=await compareReplayEnvelopes(a,b);
      report.replays.push({name,tick:a.tick,nodeHash:a.rawHash,browserHash:b.rawHash,same,cross});
      assert(same.passed,`Exact Chrome replay ${name}/${a.tick}`);
      assert(cross.passed,`Bounded Node/Chrome replay ${name}/${a.tick}: ${JSON.stringify(cross.failures.slice(0,3))}`);
    }
  }
  // Re-evaluate preserved long observations under the NEW validation contract;
  // never overwrite or relabel the original raw hashes as bit-exact parity.
  const historic=JSON.parse(await readFile('../Quick-grid-validation/gt3-phase-3-6/numeric-long-states.json','utf8'));
  const historicMetadata=JSON.parse(await readFile('../Quick-grid-validation/gt3-phase-3-6/browser-numeric-long.json','utf8'));
  const historicEnvironments={node:{runtime:'Node',version:'not-recorded-in-this-evidence',engine:historicMetadata.nodeV8,platform:'Windows (recorded user-agent)',
    mathProbeSha256:await replayDigest(historicMetadata.mathDifferences.map(({value,name,result})=>({value,name,result})))},
    browser:{runtime:'Chrome',version:historicMetadata.browser,engine:historicMetadata.chromeVersion.jsVersion,platform:'Windows (recorded user-agent)',
      mathProbeSha256:await replayDigest(historicMetadata.mathDifferences.map(({value,name,browser})=>({value,name,result:browser})))}};
  report.historicEnvironments=historicEnvironments;
  const historicIdentity={...identity,sourceSha256:await replayDigest(JSON.parse(await readFile('../Quick-grid-validation/gt3-phase-3-6/delivery-manifest.json','utf8')).source),
    scenarioSha256:await replayDigest({fixture:'Monza-10-dry',checkpoints:historic.node.map(r=>r.tick)})};
  report.historicLong=[];
  for(let i=0;i<historic.node.length;i++){
    const a=await createReplayEnvelope(historic.node[i],{context:historicIdentity,environment:historicEnvironments.node});
    const b=await createReplayEnvelope(historic.browser[i],{context:historicIdentity,environment:historicEnvironments.browser});
    const comparison=await compareReplayEnvelopes(a,b);report.historicLong.push({tick:a.tick,nodeHash:a.rawHash,browserHash:b.rawHash,comparison});
    assert(comparison.passed,`Preserved long replay ${a.tick}: ${JSON.stringify(comparison.failures.slice(0,3))}`);
  }
  // Real frame rendering + synchronous paused readout; no mutation of physics.
  const fixture={descriptor:road({id:'followup-open-600m',width:30}).descriptor,entrants:[{id:'01',sM:20,speedMps:12}]};
  await page.evaluate(f=>window.__quickGridV2Lab.start({count:1,human:true,profiling:false,fixture:f}),fixture);
  await page.waitForFunction(()=>window.__quickGridV2Lab.current.tick>3);
  await page.click('#v2-lab-tech');
  await page.waitForFunction(()=>document.getElementById('v2-lab-technical').textContent.includes('Tempos de IA não coletados'));
  assert((await page.textContent('#v2-lab-technical')).includes('Tempos de IA não coletados'));
  const paused=await page.evaluate(async()=>{const c=window.__quickGridV2Lab.current;c.pause();const hash=await c.hash(),before=c.tick,w=c.takeProfileWindow();
    return {hash,hashAfter:await c.hash(),before,after:c.tick,w,speed:c.poses[0].kmh,hud:document.getElementById('speed-val').textContent,
      length:(await import('/src/game.js')).state.totalTrackLength};});
  assert.equal(paused.hash,paused.hashAfter);assert.equal(paused.before,paused.after);
  assert.equal(Number(paused.hud),Math.round(paused.speed));assert.equal(paused.length,600);
  assert(paused.w.samples.frameWork.length>0);assert(Object.values(paused.w.droppedSamples).every(n=>n===0));
  report.checks.push({name:'paused-HUD-authoritative-pose-physical-length-and-passive-profile-window',passed:true,paused});
  await page.screenshot({path:join(out,'followup-paused-readout.png')});
  await page.evaluate(()=>window.__quickGridV2Lab.current.dispose());
  assert.deepEqual(errors,[]);report.passed=true;
}catch(error){report.passed=false;report.failure={message:error.message,stack:error.stack};console.error(error.stack);process.exitCode=1;}
finally{report.errors=errors;await writeFile(join(out,'browser-followup.json'),JSON.stringify(report,null,2)+'\n');await context.close();await browser.close();}
console.log(JSON.stringify({passed:report.passed,checks:report.checks.length,replayChecks:report.replays.length}));

import assert from 'node:assert/strict';
import { readFile,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [fixture,out]=process.argv.slice(2);
const proof=JSON.parse(await readFile(fixture,'utf8'));
const browser=await chromium.launch({ channel:'chrome', args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
try {
  const page=await browser.newPage();
  const url='http://127.0.0.1:5192/__v3_standalone';
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Physics V3 standalone verification</title>'}));
  await page.goto(url);
  const result=await page.evaluate(async proof=>{
    const experiment=await import('/src/physics/v3/experiment.js');
    const sources=await Promise.all(proof.sourceNames.map(async name=>{
      const {default:source}=await import('/src/physics/v3/'+name+'?raw');
      return [name,source];
    }));
    const actual=await experiment.experimentIdentity(await experiment.experimentDigest(sources));
    const a=await experiment.runTape(proof.tape,actual);
    const b=await experiment.runTape(proof.tape,actual);
    const first=await experiment.experimentDigest(a),second=await experiment.experimentDigest(b);
    return { fingerprint:actual.fingerprint, first,second, tick:a.tick, state:a, hasGame:!!window.__quickGridV2Lab };
  },proof);
  assert.equal(result.first,result.second);
  assert.equal(result.fingerprint,proof.identity.fingerprint);
  assert.equal(result.tick,proof.tape.commands.length);
  assert.equal(result.hasGame,false);
  const { state,...summary }=result;
  await writeFile(out,JSON.stringify({...summary,browser:browser.version(),nodeSha256:proof.stateSha256,
    nodeExact:proof.stateSha256===result.first, positionErrorM:Math.hypot(state.x-proof.state.x,state.y-proof.state.y)}),{flag:'wx'});
} finally { await browser.close(); }

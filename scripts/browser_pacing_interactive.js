import assert from 'node:assert/strict';
import {join} from 'node:path';
import {road} from './gt3_v2_race_fixtures.js';

// Playwright/CDP keyboard input in visible Chrome. No human participation is
// claimed, and no headless/accelerated ticks are used for these checks.
export async function interactiveChecks({page,context,count,out,name,result={}}) {
  await page.goto('http://127.0.0.1:5173');await page.waitForFunction(()=>Boolean(window.__quickGridV2Lab));
  const report=Object.assign(result,{inputMethod:'automated trusted browser keyboard events; visible Chrome',count,checks:[]});
  await page.evaluate(count=>window.__quickGridV2Lab.start({trackId:16,count,human:true,profiling:true}),count);
  await page.waitForFunction(()=>window.__quickGridV2Lab.current.tick>0);
  await page.evaluate(()=>{window.__pacingProbe.setTickReader(()=>window.__quickGridV2Lab.current?.tick??null);window.__pacingProbe.start();});
  await page.keyboard.down('KeyW');await page.waitForTimeout(1400);await page.keyboard.up('KeyW');
  const moving=await page.evaluate(()=>window.__quickGridV2Lab.current.poses[0]);assert(moving.kmh>10);
  await page.keyboard.down('KeyA');await page.waitForTimeout(120);await page.keyboard.up('KeyA');
  const turning=await page.evaluate(()=>window.__quickGridV2Lab.current.poses[0]);assert(turning.angle<moving.angle);
  await page.keyboard.down('KeyS');await page.waitForTimeout(700);await page.keyboard.up('KeyS');
  const braking=await page.evaluate(()=>window.__quickGridV2Lab.current.poses[0]);assert(braking.kmh<moving.kmh);
  // Enough declared automated inputs to report dispatch latency percentiles.
  for(let i=0;i<20;i++){await page.keyboard.down('KeyW');await page.waitForTimeout(40);await page.keyboard.up('KeyW');await page.waitForTimeout(40);}
  const input=await page.evaluate(()=>({raw:window.__pacingProbe.stop(),tape:window.__quickGridV2Lab.current.inputTape()}));
  report.input=input;report.moving=moving;report.turning=turning;report.braking=braking;
  report.checks.push('throttle-steering-brake');
  await page.keyboard.press('Escape');
  const paused=await page.evaluate(async()=>{const c=window.__quickGridV2Lab.current;return {tick:c.tick,hash:await c.hash(),kmh:c.poses[0].kmh,hud:document.getElementById('speed-val').textContent};});
  await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>window.__quickGridV2Lab.current.tick),paused.tick);
  assert.equal(Number(paused.hud),Math.round(paused.kmh));
  const isolated=await page.evaluate(async()=>{const c=window.__quickGridV2Lab.current,before=await c.hash(),copy=c.profile;
    const timing=copy.ai.planner;copy.ai.planner=Infinity;return {before,after:await c.hash(),timing,unchanged:c.profile.ai.planner===timing};});
  assert.equal(isolated.before,isolated.after);assert(isolated.unchanged);report.readonlyProfile=isolated;
  await page.keyboard.press('Escape');await page.waitForTimeout(150);assert(await page.evaluate(()=>window.__quickGridV2Lab.current.tick)>paused.tick);
  report.checks.push('pause-resume-HUD');
  const camera=await page.evaluate(async()=>{const {mainCamera}=await import('/src/camera.js');return {x:mainCamera.x,y:mainCamera.y,pose:window.__quickGridV2Lab.current.poses[0]};});
  assert(Math.hypot(camera.x-camera.pose.x,camera.y-camera.pose.y)<100);report.camera=camera;report.checks.push('camera');
  const focusCdp=await context.newCDPSession(page);await focusCdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  const background=await context.newPage();await background.goto('about:blank');await background.bringToFront();await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>window.__quickGridV2Lab.current.paused),true);
  const focusTick=await page.evaluate(()=>window.__quickGridV2Lab.current.tick);await page.waitForTimeout(150);
  assert.equal(await page.evaluate(()=>window.__quickGridV2Lab.current.tick),focusTick);
  await page.bringToFront();await background.close();await focusCdp.detach();await page.click('#v2-lab-pause');report.checks.push('real-tab-focus-change-explicit-resume');
  await page.evaluate(()=>window.__oldLabForLifecycle=window.__quickGridV2Lab.current);
  await page.keyboard.press('KeyR');await page.waitForFunction(()=>window.__quickGridV2Lab.current!==window.__oldLabForLifecycle);
  const oldTick=await page.evaluate(()=>window.__oldLabForLifecycle.tick);await page.waitForTimeout(150);
  assert.equal(await page.evaluate(()=>window.__oldLabForLifecycle.tick),oldTick);
  report.lifecycle=await page.evaluate(()=>window.__quickGridV2Lab.lifecycle);assert.equal(report.lifecycle.active,1);
  report.checks.push('restart-disposes-old-physical-loop');
  await page.evaluate(()=>window.__quickGridV2Lab.current.dispose());assert.equal(await page.locator('#v2-lab-toolbar').count(),0);
  // An explicitly synthetic initial state, followed only by the real physics.
  const fixture={descriptor:road({id:'visible-contact-fixture',width:30,barrier:true}).descriptor,
    entrants:[{id:'01',sM:30,speedMps:30}]};
  await page.evaluate(f=>window.__quickGridV2Lab.start({trackId:16,count:1,human:true,profiling:true,fixture:f}),fixture);
  await page.waitForFunction(()=>window.__quickGridV2Lab.current.snapshot().metrics.impulses>0,{timeout:10000});
  await page.waitForTimeout(150);await page.evaluate(()=>window.__quickGridV2Lab.current.pause());
  report.contact=await page.evaluate(()=>window.__quickGridV2Lab.current.snapshot());assert(report.contact.metrics.contacts>0);
  await page.screenshot({path:join(out,`${name}-visible-contact.png`)});report.checks.push('integrated-visible-barrier-contact');
  await page.evaluate(()=>window.__quickGridV2Lab.current.dispose());
  assert.equal(await page.locator('#v2-lab-toolbar').count(),0);assert.equal(await page.evaluate(()=>window.__quickGridV2Lab.lifecycle.active),0);
  report.checks.push('resource-disposal');report.passed=true;return report;
}

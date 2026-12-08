import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5173/' },
  out: { type: 'string', default: '.harness/logs/phase-3-9-1/browser-matrix' }
} });
await mkdir(values.out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
const cdp = await page.context().newCDPSession(page);
const report = { schema: 1, origin: 'automated keyboard; deterministic full races; not human acceptance',
  browser: browser.version(), rows: [], alternations: [], errors: [], dataWrites: [] };
page.on('pageerror', error => report.errors.push(error.message));
page.on('request', request => {
  if (/\/api\/(?:v\d+\/)?(?:records|telemetry|champions)(?:\/|$)/i.test(new URL(request.url()).pathname)
    && request.method() !== 'GET') report.dataWrites.push({ path: new URL(request.url()).pathname, method: request.method() });
});
await page.addInitScript(() => {
  const raf = requestAnimationFrame.bind(window), cancel = cancelAnimationFrame.bind(window), pending = new Set();
  window.requestAnimationFrame = callback => {
    const id = raf(time => { pending.delete(id); callback(time); });
    pending.add(id); return id;
  };
  window.cancelAnimationFrame = id => { pending.delete(id); cancel(id); };
  window.__pendingRafCount = () => pending.size;
});
const evaluate = (fn, arg) => page.evaluate(fn, arg);
async function listeners() {
  const counts = {};
  for (const expression of ['window', 'document']) {
    const { result } = await cdp.send('Runtime.evaluate', { expression });
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
    counts[expression] = listeners.map(row => row.type).sort();
    await cdp.send('Runtime.releaseObject', { objectId: result.objectId });
  }
  return counts;
}
async function choose({ track, wet, difficulty, count }) {
  await evaluate(config => {
    for (const [id, value] of Object.entries({ trackSelect: config.track, trackCondition: config.wet ? 'wet' : 'dry',
      botDifficulty: config.difficulty, botCount: config.count - 1, lapCount: 3, transMode: 'auto', gameMode: 'race' })) {
      const field = document.getElementById(id); field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, { track, wet, difficulty, count });
  await page.selectOption('#quick-race-physics', 'v2');
  await page.click('#start-race');
}
async function exit() {
  await evaluate(() => { window.__disposedSession = window.__quickGridV2Lab.current; });
  const results = page.locator('#quick-race-v2-results');
  if (await results.isVisible()) await results.getByRole('button', { name: 'Voltar à V1' }).click();
  else await page.click('#v2-lab-exit');
  const tick = await evaluate(() => window.__disposedSession.tick);
  await page.waitForTimeout(80);
  assert.equal(await evaluate(() => window.__disposedSession.tick), tick);
  assert.equal(await evaluate(() => window.__pendingRafCount()), 0);
  assert.equal(await page.inputValue('#quick-race-physics'), 'v1');
  assert(await evaluate(() => {
    try { window.__disposedSession.advanceForTest(1); return false; } catch { return true; }
  }));
}
try {
  await page.goto(values.url);
  await page.waitForSelector('#quick-race-physics', { state: 'attached' });
  await page.click('#tab-race');
  await evaluate(() => { window.__initialPlayerData = JSON.stringify(localStorage); });
  const baselineListeners = await listeners();
  for (const track of [21, 16, 8, 14]) for (const wet of [false, true]) {
    for (const [difficulty, count] of [['easy', 2], ['medium', 10], ['pro', 20]]) {
      await choose({ track, wet, difficulty, count });
      await evaluate(() => { const c = window.__quickGridV2Lab.current; c.advanceForTest(360); c.resume(); });
      // Browser keyboard events use the normal input adapter; they are automation.
      await page.keyboard.down('KeyW');
      await page.waitForFunction(() => window.__quickGridV2Lab.current.poses[0].kmh > 12);
      await page.keyboard.down('KeyA');
      await page.waitForTimeout(150);
      const input = await evaluate(() => {
        const c = window.__quickGridV2Lab.current;
        return { speed: c.poses[0].kmh, tick: c.tick, config: c.quickRace,
          mode: document.getElementById('mode-tag').textContent,
          physics: c.handlingTelemetry().physics, steering: c.handlingTelemetry().steeringVersion,
          state: c.snapshot() };
      });
      await page.keyboard.up('KeyA'); await page.keyboard.up('KeyW');
      assert(input.speed > 10);
      assert.equal(input.mode, 'AUTO V2');
      assert.equal(input.steering, '3.7.1-keyboard-precision-1');
      assert.equal(input.physics.family, 'Physics V2');
      assert.equal(input.physics.tickHz, 60);
      assert.equal(input.physics.substeps, 8);
      assert.equal(typeof input.physics.version, 'string');
      assert.equal(input.config.wet, wet);
      assert.equal(input.state.drivers.length, count);
      assert.equal(input.state.competitive.version, '3.8-competitive-2');
      assert(input.tick > 0);
      // Every circuit/condition completes a normal-distance two-car session.
      let finish;
      if (count === 2) {
        finish = await evaluate(() => {
          const c = window.__quickGridV2Lab.current;
          const snapshot = c.advanceForTest(67400);
          return { snapshot };
        });
        // Read the asynchronous export separately from the snapshot.
        finish.exported = await evaluate(() => window.__quickGridV2Lab.current.exportResult());
        assert(['checkered-timeout', 'timeout', 'completed'].includes(finish.snapshot.ending));
        assert(finish.snapshot.results.some(row => row.status === 'FINISHED'));
        assert.equal(finish.exported.physics.family, 'Physics V2');
        assert.equal(finish.exported.schema, 'quick-grid-v2-quick-race-result/1');
        assert.equal(finish.exported.race.difficulty, difficulty);
        assert.equal(finish.exported.track.wet, wet);
        const [download] = await Promise.all([page.waitForEvent('download'),
          page.locator('#quick-race-v2-results').getByRole('button', { name: 'Exportar JSON' }).click()]);
        assert.deepEqual(JSON.parse(await readFile(await download.path(), 'utf8')), JSON.parse(JSON.stringify(finish.exported)));
        await writeFile(`${values.out}/result-${track}-${wet ? 'wet' : 'dry'}.json`, JSON.stringify(finish.exported, null, 2));
      }
      report.rows.push({ track, wet, difficulty, count, speed: input.speed, tick: input.tick,
        ending: finish?.snapshot.ending, finished: finish?.snapshot.results.filter(row => row.status === 'FINISHED').length,
        dnf: finish?.snapshot.results.filter(row => row.status === 'DNF').length });
      await exit();
      assert.deepEqual(await listeners(), baselineListeners);
      await writeFile(`${values.out}/matrix.json`, JSON.stringify(report, null, 2));
    }
  }
  for (let repeat = 0; repeat < 6; repeat++) {
    await page.selectOption('#quick-race-physics', 'v1');
    await page.click('#start-race');
    await page.locator('#race-shortcuts').waitFor({ state: 'visible' });
    assert(await evaluate(async () => {
      const { state } = await import('/src/game.js'); return state.isRunning && !state.experimentalSession;
    }));
    assert.equal(await evaluate(() => window.__quickGridV2Lab.lifecycle.active), 0);
    await evaluate(() => window.backToMenu());
    await choose({ track: 21, wet: repeat % 2 === 1, difficulty: 'pro', count: 20 });
    assert(await evaluate(async () => {
      const { state } = await import('/src/game.js'); return !state.isRunning && Boolean(state.experimentalSession);
    }));
    await evaluate(() => window.__quickGridV2Lab.current.advanceForTest(540));
    await page.click('#v2-lab-restart');
    assert.equal(await evaluate(() => window.__quickGridV2Lab.current.tick), 0);
    await exit();
    assert.deepEqual(await listeners(), baselineListeners);
    report.alternations.push({ repeat, passed: true });
  }
  report.lifecycle = await evaluate(() => window.__quickGridV2Lab.lifecycle);
  assert.equal(report.lifecycle.starts, report.lifecycle.disposals);
  assert.equal(report.lifecycle.active, 0);
  assert(await evaluate(() => window.__initialPlayerData === JSON.stringify(localStorage)));
  assert.deepEqual(report.errors, []); assert.deepEqual(report.dataWrites, []);
  report.passed = true;
} catch (error) {
  report.passed = false; report.error = error.stack;
  await page.screenshot({ path: `${values.out}/failure.png` });
  throw error;
} finally {
  await writeFile(`${values.out}/matrix.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify({ passed: report.passed, rows: report.rows.length, alternations: report.alternations.length }));

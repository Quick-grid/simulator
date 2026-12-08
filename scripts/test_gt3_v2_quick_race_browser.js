import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5173/' },
  out: { type: 'string', default: '.harness/logs/phase-3-9-0' },
  production: { type: 'boolean', default: false }
} });
await mkdir(values.out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'
] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
const report = { browser: browser.version(), origin: 'automated Chrome keyboard and deterministic advance', results: [] };
const errors = [], dataRequests = [];
page.on('pageerror', error => errors.push(error.message));
page.on('request', request => {
  const path = new URL(request.url()).pathname;
  if (/\/api\/(?:v\d+\/)?(?:records|telemetry)(?:\/|$)/i.test(path)) dataRequests.push({ path, method: request.method() });
});
const lab = (action, arg) => page.evaluate(action, arg);
const choose = async ({ track = 21, mode = 'race', condition = 'dry', bots = 1, difficulty = 'pro', transmission = 'auto' } = {}) => {
  await lab(config => {
    const fields = { trackSelect: config.track, gameMode: config.mode, trackCondition: config.condition,
      botCount: config.bots, botDifficulty: config.difficulty, transMode: config.transmission, lapCount: 3 };
    for (const [id, value] of Object.entries(fields)) {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, { track, mode, condition, bots, difficulty, transmission });
  await page.selectOption('#quick-race-physics', 'v2');
};
const result = name => report.results.push({ name, passed: true });

try {
  await page.goto(values.production ? new URL('?physics=v2', values.url).href : values.url);
  if (values.production) {
    assert.equal(await page.locator('#quick-race-physics').count(), 0);
    assert.equal(await page.locator('#v2-lab-launch').count(), 0);
    assert.equal(await lab(() => Boolean(window.__quickGridV2Lab)), false);
    await lab(() => window.startGame({ physics: 'v2', gameMode: 'ghost', transMode: 'auto',
      trackCondition: 'dry', trackSelect: 21, botDifficulty: 'pro', botCount: 1, lapCount: 3 }));
    assert.equal(await page.locator('#mode-tag').textContent(), 'AUTO');
    assert.equal(await page.locator('#v2-lab-toolbar').count(), 0);
    result('production cannot enter V2, including URL or programmatic override');
  } else {
    await page.waitForFunction(() => window.__quickGridV2Lab && document.getElementById('quick-race-physics'));
    await page.click('#tab-race');
    assert.equal(await page.inputValue('#quick-race-physics'), 'v1');
    const cdp = await page.context().newCDPSession(page);
    async function listenerCounts() {
      const counts = {};
      for (const target of ['window', 'document']) {
        const { result } = await cdp.send('Runtime.evaluate', { expression: target });
        try {
          const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
          counts[target] = listeners.map(row => row.type).sort();
        } finally { await cdp.send('Runtime.releaseObject', { objectId: result.objectId }); }
      }
      return counts;
    }
    const before = await listenerCounts();
    await lab(() => { window.__testStorage = JSON.stringify(localStorage); });
    await choose({ track: 4 });
    assert.match(await page.textContent('#quick-race-physics-help'), /Escolha Interlagos/);
    await page.click('#start-race');
    assert.equal(await lab(() => window.__quickGridV2Lab.lifecycle.active), 0);
    await choose({ transmission: 'manual' });
    assert.match(await page.textContent('#quick-race-physics-help'), /automático/);
    await page.click('#start-race');
    assert.equal(await lab(() => window.__quickGridV2Lab.lifecycle.active), 0);
    result('unsupported configurations fail before start');

    await choose({ mode: 'ghost' });
    assert.match(await page.textContent('#gameMode-option-1'), /Treino solo/);
    await page.click('#start-race');
    assert.equal(await lab(() => window.__quickGridV2Lab.current.snapshot().drivers.length), 1);
    await page.waitForFunction(() => !document.getElementById('race-start').hidden);
    const starting = await lab(() => ({ tick: window.__quickGridV2Lab.current.tick, pose: window.__quickGridV2Lab.current.poses[0] }));
    assert.equal(starting.tick, 0);
    assert.equal(starting.pose.kmh, 0);
    await page.waitForFunction(() => window.__quickGridV2Lab.current.tick > 0, undefined, { timeout: 15000 });
    await page.keyboard.down('KeyW');
    try { await page.waitForFunction(() => window.__quickGridV2Lab.current.poses[0].kmh > 10, undefined, { timeout: 8000 }); }
    finally { await page.keyboard.up('KeyW'); }
    let angle = await lab(() => window.__quickGridV2Lab.current.poses[0].angle);
    await page.keyboard.down('KeyA');
    try { await page.waitForFunction(a => window.__quickGridV2Lab.current.poses[0].angle < a - .01, angle); }
    finally { await page.keyboard.up('KeyA'); }
    const speed = await lab(() => window.__quickGridV2Lab.current.poses[0].kmh);
    await page.keyboard.down('KeyS');
    try { await page.waitForFunction(v => window.__quickGridV2Lab.current.poses[0].kmh < v - 2, speed); }
    finally { await page.keyboard.up('KeyS'); }
    await page.click('#v2-lab-pause');
    const frozen = await lab(() => window.__quickGridV2Lab.current.tick);
    await page.waitForTimeout(250);
    assert.equal(await lab(() => window.__quickGridV2Lab.current.tick), frozen);
    await page.click('#v2-lab-pause');
    await page.waitForFunction(tick => window.__quickGridV2Lab.current.tick > tick, frozen);
    assert.equal(await page.textContent('#mode-tag'), 'AUTO V2');
    assert.equal(await lab(() => Object.values(window.__quickGridV2Lab.current.profile.ai).every(value => value === 0)
      && Object.values(window.__quickGridV2Lab.current.profile.physics).every(value => value === 0)), true);
    assert.equal(await lab(() => window.__quickGridV2Lab.current.handlingTelemetry().steeringVersion), '3.7.1-keyboard-precision-1');
    await lab(() => { window.__oldCandidate = window.__quickGridV2Lab.current; });
    await page.click('#v2-lab-restart');
    assert.equal(await lab(() => window.__quickGridV2Lab.current.tick), 0);
    assert.equal(await lab(() => window.__quickGridV2Lab.current.poses[0].kmh), 0);
    assert.equal(await lab(() => {
      try { window.__oldCandidate.advanceForTest(1); return false; } catch { return true; }
    }), true);
    await page.click('#v2-lab-exit');
    assert.equal(await page.inputValue('#quick-race-physics'), 'v1');
    result('solo, start lights, keyboard, HUD, pause, resume, restart and rollback');

    for (const test of [{ bots: 1, track: 21, difficulty: 'easy' }, { bots: 3, track: 16, condition: 'wet', difficulty: 'medium' },
      { bots: 9, track: 8, difficulty: 'pro' }, { bots: 19, track: 14, condition: 'wet', difficulty: 'pro' }]) {
      await choose(test);
      await page.click('#start-race');
      const grid = await lab(() => {
        const c = window.__quickGridV2Lab.current;
        const s = c.advanceForTest(540);
        return { quick: c.quickRace, s, steering: c.handlingTelemetry().steeringVersion };
      });
      assert.equal(grid.s.results.length, test.bots + 1);
      assert.equal(grid.s.competitive.version, '3.8-competitive-2');
      assert.equal(grid.quick.difficulty, test.difficulty);
      assert.equal(grid.quick.wet, test.condition === 'wet');
      assert.equal(grid.s.results.at(-1).id, '01');
      assert.equal(grid.steering, '3.7.1-keyboard-precision-1');
      await page.click('#v2-lab-exit');
      result(`${test.bots + 1}-car grid · ${test.condition ?? 'dry'} · ${test.difficulty}`);
    }

    await choose({ bots: 1 });
    await page.click('#start-race');
    const finish = await lab(() => window.__quickGridV2Lab.current.advanceForTest(67400));
    assert.equal(finish.ending, 'checkered-timeout');
    assert.equal(finish.results[0].status, 'FINISHED');
    assert.equal(finish.results[0].laps.length, 3);
    assert.equal(finish.results[1].id, '01');
    assert.equal(finish.results[1].status, 'DNF');
    const results = page.locator('#quick-race-v2-results');
    await results.waitFor({ state: 'visible' });
    assert.match(await results.textContent(), /A\. Senna.*DNF/s);
    const [download] = await Promise.all([
      page.waitForEvent('download'), results.getByRole('button', { name: 'Exportar JSON' }).click()
    ]);
    assert.match(download.suggestedFilename(), /^quick-grid-v2-result-[a-f0-9]{12}\.json$/);
    const exported = await lab(() => window.__quickGridV2Lab.current.exportResult());
    assert.equal(exported.schema, 'quick-grid-v2-quick-race-result/1');
    assert.equal(exported.policies.competitive, '3.8-competitive-2');
    assert.equal(exported.race.grid[0].pilotId, null);
    assert.equal(exported.race.grid[1].pilotId, 'senna');
    assert.match(exported.configurationSha256, /^[a-f0-9]{64}$/);
    await results.getByRole('button', { name: 'Reiniciar' }).click();
    const replay = await lab(() => {
      const c = window.__quickGridV2Lab.current;
      c.advanceForTest(67400);
      return c.exportResult();
    });
    assert.deepEqual(replay, exported);
    await results.getByRole('button', { name: 'Voltar à V1' }).click();
    assert.equal(await page.inputValue('#quick-race-physics'), 'v1');
    const lifecycle = await lab(() => window.__quickGridV2Lab.lifecycle);
    assert.deepEqual(lifecycle, { starts: lifecycle.starts, disposals: lifecycle.starts, active: 0 });
    assert.deepEqual(await listenerCounts(), before);
    assert.equal(await lab(() => window.__testStorage === JSON.stringify(localStorage)), true);
    assert.deepEqual(dataRequests, []);
    result('checkered, DNF, result export, exact restart, storage and listener isolation');

    await choose({ mode: 'ghost' });
    await lab(async () => { const { state } = await import('/src/game.js'); state.onlineSession = { diagnostics: () => ({}) }; });
    await page.click('#start-race');
    assert.equal(await lab(() => window.__quickGridV2Lab.lifecycle.active), 0);
    await lab(async () => { const { state } = await import('/src/game.js'); state.onlineSession = null; });
    await page.selectOption('#quick-race-physics', 'v1');
    await page.click('#start-race');
    await page.waitForFunction(async () => {
      const { state } = await import('/src/game.js');
      return state.isRunning && !state.experimentalSession && state.cars.length === 1;
    });
    assert.equal(await page.locator('#v2-lab-toolbar').count(), 0);
    await lab(() => window.backToMenu());
    result('online-session exclusion and normal V1 after rollback');
    await cdp.detach();
  }
  assert.deepEqual(errors, []);
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.error = error.stack;
  await page.screenshot({ path: `${values.out}/quick-race-failure.png` }).catch(() => {});
  throw error;
} finally {
  const suffix = values.production ? 'production' : 'functional';
  await writeFile(`${values.out}/quick-race-${suffix}.json`, JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
console.log(JSON.stringify({ passed: report.passed, checks: report.results.length }));

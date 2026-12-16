import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({ options: { url: { type: 'string', default: 'http://127.0.0.1:5173/' },
  out: { type: 'string' } } });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const report = { browser: browser.version(), errors: [], dataWrites: [], checks: [] };
page.on('pageerror', error => report.errors.push(error.message));
page.on('request', request => {
  if (request.method() !== 'GET' && /\/(records|telemetry|champions)\b/.test(new URL(request.url()).pathname)) {
    report.dataWrites.push(new URL(request.url()).pathname);
  }
});
const session = () => window.__quickGridV2Lab.current;
const readLocal = () => page.evaluate(async () => {
  const data = await import('/src/lab/quickRaceStorage.js');
  return data.listV2LocalData();
});
async function menu() {
  await page.click('#tab-race');
  await page.selectOption('#quick-race-physics', 'v2');
}
const result = page.locator('#quick-race-v2-results');
const library = page.getByRole('dialog', { name: 'Recordes e replays V2' });

try {
  await page.goto(values.url);
  await page.waitForSelector('#quick-race-physics', { state: 'attached' });
  await page.evaluate(() => localStorage.setItem('cr_f1_t21_l3_best_lap_time', '123.456'));
  const v1 = await page.evaluate(() => JSON.stringify(localStorage));
  await menu();
  await page.evaluate(() => {
    for (const [id, value] of Object.entries({ trackSelect: 21, gameMode: 'race',
      trackCondition: 'dry', botCount: 1, botDifficulty: 'easy', transMode: 'auto', lapCount: 3 })) {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await page.check('#quick-race-v2-record-replay');
  await page.click('#start-race');
  await page.evaluate(() => window.__quickGridV2Lab.current.advanceForTest(360));
  await page.click('#v2-lab-pause');
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__quickGridV2Lab.current.poses[0].kmh > 12);
  await page.keyboard.up('KeyW');
  const original = await page.evaluate(async () => {
    const c = window.__quickGridV2Lab.current;
    c.advanceForTest(65000);
    return c.exportResult();
  });
  await result.getByRole('button', { name: 'Salvar replay local' }).click();
  await result.getByText('Replay salvo neste navegador.', { exact: true }).waitFor({ timeout: 30000 });
  report.replay = await page.evaluate(async () => {
    const data = await import('/src/lab/quickRaceStorage.js');
    const { replays } = await data.listV2LocalData();
    const replay = await data.loadV2Replay(replays[0].id);
    return { count: replays.length, ticks: replay.result.ticks, commandChanges: replay.humanCommands.length,
      checkpoints: replay.checkpoints.length, bytes: new TextEncoder().encode(JSON.stringify(replay)).byteLength };
  });
  assert.equal(report.replay.count, 1);
  assert(report.replay.commandChanges > 1);
  assert.equal((await readLocal()).records.length, 0);
  await result.getByRole('button', { name: 'Voltar à V1' }).click();
  await page.reload();
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), v1);

  // Exercise concurrent read/compare/write on the actual browser store.
  const stored = await page.evaluate(async () => {
    const s = await import('/src/lab/quickRaceStorage.js');
    const { prepareLabCircuit } = await import('/src/lab/circuit.js');
    const dry = await s.quickRaceRecordIdentity({ wet: false, mode: 'solo' }, prepareLabCircuit(21).descriptor);
    const wet = { ...dry, condition: 'wet' };
    await Promise.all([
      s.saveV2BestLap(dry, { lapSeconds: 155, valid: true }),
      s.saveV2BestLap(dry, { lapSeconds: 142, valid: true }),
      s.saveV2BestLap(dry, { lapSeconds: 150, valid: true }),
      s.saveV2BestLap(dry, { lapSeconds: 99, valid: false }),
      s.saveV2BestLap(wet, { lapSeconds: 170, valid: true })
    ]);
    return (await s.listV2LocalData()).records.map(row => [row.condition, row.lapSeconds]);
  });
  assert.deepEqual(Object.fromEntries(stored), { dry: 142, wet: 170 });
  await menu();
  await page.click('#quick-race-v2-library-open');
  await library.getByText('Interlagos · seco · solo · 2:22.000').waitFor();
  await library.getByRole('button', { name: 'Reproduzir' }).click();
  await page.waitForSelector('#v2-lab-toolbar strong:text("Physics V2 — Replay")');
  await page.waitForFunction(() => !document.getElementById('v2-lab-pause').disabled);
  await page.evaluate(() => window.__quickGridV2Lab.current.advanceForTest(65000));
  await result.getByText('Replay verificado.', { exact: true }).waitFor();
  const reproduced = await page.evaluate(async () => window.__quickGridV2Lab.current.exportResult());
  assert.deepEqual(reproduced, original);
  await result.getByRole('button', { name: 'Voltar à V1' }).click();
  assert.equal(await page.evaluate(session), null);
  assert.equal(await page.inputValue('#quick-race-physics'), 'v1');
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), v1);
  assert.equal((await readLocal()).records.length, 2);
  report.checks.push('indexeddb-record-minimum-and-weather-isolation', 'invalid-lap-refused', 'saved-replay-after-reload',
    'exact-result-after-playback', 'v1-storage-isolation', 'v1-rollback');
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.dataWrites, []);
  report.passed = true;
} catch (error) {
  report.failure = error.message;
  throw error;
} finally {
  if (values.out) await writeFile(values.out, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  else console.log(JSON.stringify(report));
  await browser.close();
}

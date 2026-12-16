import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5192/' },
  out: { type: 'string' }
} });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1280, height: 800 } });
const errors = [], writes = [];
page.on('pageerror', error => errors.push(error.message));
page.on('request', request => { if (request.method() !== 'GET') writes.push(request.url()); });

try {
  await page.goto(values.url);
  await page.click('#tab-race');
  await page.click('#v2-lab-launch');
  await page.waitForSelector('#v2-incident-start');
  await page.selectOption('#v2-lab-track', '21');
  await page.click('#v2-incident-start');
  await page.waitForSelector('#v2-incident-export');
  await page.evaluate(() => window.__quickGridV2Lab.current.advanceForTest(180));
  await page.click('#v2-lab-pause');
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__quickGridV2Lab.current.tick >= 120);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => window.__quickGridV2Lab.current.tick >= 140);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('KeyW');
  const download = page.waitForEvent('download');
  await page.click('#v2-incident-export');
  const bytes = await readFile(await (await download).path());
  const data = JSON.parse(bytes);
  assert(data.tick >= 140);
  assert.equal(data.snapshot.ending, null);
  assert.equal(data.snapshot.drivers[0].laps.length, 0);
  assert(data.humanCommands.some(command => command.steer > 0));
  assert(data.telemetry.samples.some(sample => sample.tires.length === 4));
  assert.equal(data.supportsTraining, false);
  assert.equal(await page.evaluate(() => window.__quickGridV2Lab.current.paused), true);
  await page.keyboard.press('KeyR');
  await page.waitForFunction(() => window.__quickGridV2Lab.current.tick === 0);
  await page.waitForSelector('#v2-incident-export');
  await page.click('#v2-lab-exit');
  await page.reload();
  await page.click('#tab-race');
  await page.click('#v2-lab-launch');
  const fileInput = page.locator('#v2-incident-file');
  const status = page.locator('#v2-incident-status');
  await fileInput.setInputFiles({ name: 'incident.json', mimeType: 'application/json', buffer: bytes });
  await status.getByText(`Incidente verificado · tick ${data.tick} · ${data.telemetry.samples.length} amostras físicas idênticas.`, { exact: true }).waitFor();
  data.humanCommands[0].steer = -0.1;
  await fileInput.setInputFiles({ name: 'alterado.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await status.getByText('Arquivo de incidente corrompido.', { exact: true }).waitFor();
  const localData = await page.evaluate(async () => (await import('/src/lab/quickRaceStorage.js')).listV2LocalData());
  assert.deepEqual(localData, { records: [], replays: [] });
  assert.deepEqual(errors, []);
  assert.deepEqual(writes, []);
  if (values.out) await writeFile(values.out, bytes, { flag: 'wx' });
  console.log(JSON.stringify({ passed: true, tick: data.tick,
    samples: data.telemetry.samples.length, finalStateSha256: data.finalStateSha256, bytes: bytes.length }));
} finally {
  await browser.close();
}

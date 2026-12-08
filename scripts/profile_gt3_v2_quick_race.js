import assert from 'node:assert/strict';
import { cpus, totalmem } from 'node:os';
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { distribution, installPacingProbe } from './browser_pacing_probe.js';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5173/' },
  out: { type: 'string', default: '.harness/logs/phase-3-9-1/performance.json' },
  mode: { type: 'string', default: 'clean' },
  'candidate-profile': { type: 'boolean', default: false },
  kinds: { type: 'string', default: 'empty,v1,lab,candidate' },
  repeats: { type: 'string', default: '3' }
} });
assert(['clean', 'trace', 'crossover'].includes(values.mode));
const selected = values.kinds.split(',');
const repeats = Number(values.repeats);
assert(Number.isInteger(repeats) && repeats > 0);
const viewport = { width: 1280, height: 720 };
const report = { schema: 1, viewport, headless: false, cpu: cpus()[0].model, cores: cpus().length,
  ramGiB: totalmem() / 2 ** 30, warmupMs: 3000, windowMs: 10000, mode: values.mode, samples: [], v1CpuProfile: [], traces: [], source: {} };
for (const name of ['src/lab/browserV2.js', 'src/lab/session.js', 'src/lab/v2Race.js', 'src/lab/quickRaceRelease.js', 'scripts/profile_gt3_v2_quick_race.js']) {
  report.source[name] = createHash('sha256').update(await readFile(name)).digest('hex');
}
const save = () => writeFile(values.out, JSON.stringify(report, null, 2) + '\n');
await writeFile(values.out, JSON.stringify(report), { flag: 'wx' });
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: [
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'
] });
const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
await context.addInitScript(installPacingProbe);
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await cdp.send('Performance.enable');
const heap = async () => {
  const { metrics } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(metrics.filter(row => ['JSHeapUsedSize', 'JSHeapTotalSize', 'Nodes', 'JSEventListeners',
    'LayoutCount', 'LayoutDuration', 'RecalcStyleCount', 'RecalcStyleDuration', 'TaskDuration'].includes(row.name))
    .map(row => [row.name, row.value]));
};

async function load(kind, count) {
  await page.goto(kind === 'empty' ? 'about:blank' : values.url);
  await page.bringToFront();
  if (kind === 'empty') return;
  await page.waitForFunction(() => Boolean(window.__quickGridV2Lab));
  await page.evaluate(() => { document.title = 'Quick-grid — aferição automatizada de desempenho'; });
  if (kind === 'candidate') {
    await page.click('#tab-race');
    await page.evaluate(n => {
      const bots = document.getElementById('botCount');
      bots.value = n - 1;
      bots.dispatchEvent(new Event('change', { bubbles: true }));
    }, count);
    await page.selectOption('#quick-race-physics', 'v2');
    await page.click('#start-race');
    if (values['candidate-profile']) await page.evaluate(() => {
      const c = window.__quickGridV2Lab.current;
      window.__quickGridV2Lab.start({ ...c.config, profiling: true }, c.quickRace);
    });
  } else if (kind === 'lab' || kind === 'historical') {
    await page.evaluate(({ n, historical }) => {
      window.__quickGridV2Lab.start({ trackId: 21, count: n, human: !historical,
        botLevel: historical ? 'legacy' : 'pro', laps: 3, profiling: true, lineOverlay: historical });
      if (!historical) document.getElementById('v2-lab-tech').click();
    }, { n: count, historical: kind === 'historical' });
  } else {
    await page.evaluate(n => window.startGame({ gameMode: 'race', transMode: 'auto', trackCondition: 'dry',
      trackSelect: 21, botDifficulty: 'pro', botCount: n - 1, lapCount: 3 }), count);
    await page.waitForFunction(async () => (await import('/src/game.js')).state.racePhase === 'racing');
    return;
  }
  await page.waitForFunction(() => window.__quickGridV2Lab.current?.tick > 0);
  await page.evaluate(() => window.__pacingProbe.setTickReader(() => window.__quickGridV2Lab.current?.tick ?? null));
}

async function measure(kind, count, repeat, attempt) {
  await load(kind, count);
  await page.waitForTimeout(report.warmupMs);
  const heapBefore = await heap();
  const start = await page.evaluate(() => {
    window.__quickGridV2Lab?.current?.resetStats();
    window.__pacingProbe.start();
    return performance.now();
  });
  await page.waitForTimeout(report.windowMs);
  const observation = await page.evaluate(() => {
    const candidate = window.__quickGridV2Lab?.current;
    return { end: performance.now(), raw: window.__pacingProbe.stop(), lab: candidate?.takeProfileWindow(), paused: candidate?.paused };
  });
  const windowMs = observation.end - start;
  const intervals = observation.raw.rows.map(row => row.intervalMs);
  const callbacks = observation.raw.callbacks.filter(row => row.name === (kind === 'v1' ? 'gameLoop' : 'frame'));
  const valid = !observation.paused && observation.raw.overflow === 0 && intervals.length >= 300 && windowMs >= report.windowMs - 30;
  const summary = { kind, count, repeat, attempt, valid, windowMs, raf: distribution(intervals),
    work: distribution(callbacks.map(row => row.workMs)), heapBefore, heapAfter: await heap(), ...observation };
  report.samples.push(summary);
  await save();
  console.log(JSON.stringify({ kind, count, repeat, attempt, valid, raf: summary.raf, work: summary.work,
    paused: observation.paused }));
  return valid;
}

// CPU sampling is a separate pass. Buckets use the deepest scoped frame,
// so AI called from Car.update does not also count as vehicle physics.
function v1Breakdown(profile) {
  const parents = new Map();
  const nodes = new Map(profile.nodes.map(node => [node.id, node.callFrame]));
  for (const node of profile.nodes) for (const child of node.children ?? []) parents.set(child, node.id);
  const totals = { physics: 0, ai: 0, render: 0, hud: 0, other: 0, idle: 0 };
  for (const [index, id] of (profile.samples ?? []).entries()) {
    let bucket = 'other';
    for (let cursor = id; cursor; cursor = parents.get(cursor)) {
      const frame = nodes.get(cursor);
      const fn = frame.functionName;
      const url = frame.url;
      if (fn === '(idle)') { bucket = 'idle'; break; }
      if (fn === 'updateHUD' || fn === 'drawMinimap') { bucket = 'hud'; break; }
      if (/\/(?:ai|botBrain|racePlanner)\.js(?:\?|$)/i.test(url) || /\/ai\//i.test(url)) { bucket = 'ai'; break; }
      if (/^(?:drawTrack|drawGhosts|drawCarAppearance|draw)$/.test(fn) || /\/(?:camera|carAppearance|trackTileCache)\.js/.test(url)) { bucket = 'render'; break; }
      if (/^(?:integrateOfflineCars|handleCarCollisions|updatePhysics)$/.test(fn)) { bucket = 'physics'; break; }
    }
    totals[bucket] += (profile.timeDeltas?.[index] ?? 0) / 1000;
  }
  return totals;
}

async function trace(kind, count) {
  await load(kind, count);
  await page.waitForTimeout(report.warmupMs);
  const categories = ['devtools.timeline', 'v8', 'v8.execute', 'blink.user_timing', 'cc', 'gpu', 'viz',
    'disabled-by-default-v8.gc', 'disabled-by-default-devtools.timeline'];
  const before = await heap();
  await cdp.send('Tracing.start', { traceConfig: { recordMode: 'recordUntilFull', traceBufferSizeInKb: 262144,
    includedCategories: categories, excludedCategories: ['disabled-by-default-devtools.screenshot'] }, transferMode: 'ReturnAsStream' });
  await cdp.send('Profiler.start');
  await page.evaluate(() => { window.__quickGridV2Lab?.current?.resetStats(); window.__pacingProbe.start({ marks: true }); });
  await page.waitForTimeout(report.windowMs);
  const observation = await page.evaluate(() => ({ raw: window.__pacingProbe.stop(),
    lab: window.__quickGridV2Lab?.current?.takeProfileWindow(), paused: window.__quickGridV2Lab?.current?.paused }));
  const { profile } = await cdp.send('Profiler.stop');
  const done = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  const { stream, dataLossOccurred } = await done;
  const parts = [];
  while (true) {
    const row = await cdp.send('IO.read', { handle: stream });
    parts.push(Buffer.from(row.data, row.base64Encoded ? 'base64' : 'utf8'));
    if (row.eof) break;
  }
  await cdp.send('IO.close', { handle: stream });
  const file = `${values.out}.${kind}-${count}.trace.json.gz`;
  await writeFile(file, gzipSync(Buffer.concat(parts)), { flag: 'wx' });
  await writeFile(`${values.out}.${kind}-${count}.cpu.json`, JSON.stringify(profile), { flag: 'wx' });
  report.traces.push({ kind, count, file, dataLossOccurred, before, after: await heap(), ...observation });
  await save();
  console.log(JSON.stringify({ kind, count, trace: file, paused: observation.paused, dataLossOccurred }));
}

try {
  report.browser = browser.version();
  const browserCdp = await browser.newBrowserCDPSession();
  report.hardware = await browserCdp.send('SystemInfo.getInfo');
  await browserCdp.detach();
  await cdp.send('Profiler.enable');
  const matrix = [['empty', 0], ['v1', 10], ['lab', 10], ['candidate', 10],
    ['v1', 20], ['lab', 20], ['candidate', 20], ['historical', 10]].filter(([kind]) => selected.includes(kind));
  if (values.mode === 'trace') {
    for (const [kind, count] of matrix) await trace(kind, count);
    report.completed = true;
  } else if (values.mode === 'crossover') {
    // Alternate the same candidate with/without detailed clocks in one Chrome
    // session. This diagnoses counter overhead; it does not replace the gate.
    for (const count of [10, 20]) for (let repeat = 1; repeat <= 3; repeat++) {
      for (const profiled of repeat % 2 ? [true, false] : [false, true]) {
        values['candidate-profile'] = profiled;
        assert(await measure('candidate', count, repeat, 1));
        report.samples.at(-1).detailedProfiling = profiled;
        await save();
      }
    }
    report.completed = true;
  } else {
  for (const [kind, count] of matrix) {
    for (let repeat = 1; repeat <= repeats; repeat++) {
      let valid = false;
      for (let attempt = 1; attempt <= 2 && !valid; attempt++) valid = await measure(kind, count, repeat, attempt);
      if (!valid) console.log(JSON.stringify({ kind, count, repeat, incomplete: true }));
    }
  }
  await cdp.send('Profiler.enable');
  for (const count of selected.includes('v1') ? [10, 20] : []) {
    await load('v1', count);
    await page.waitForTimeout(report.warmupMs);
    await cdp.send('Profiler.start');
    await page.waitForTimeout(report.windowMs);
    const { profile } = await cdp.send('Profiler.stop');
    report.v1CpuProfile.push({ count, bucketMs: v1Breakdown(profile), durationMs: (profile.endTime - profile.startTime) / 1000,
      sampleCount: profile.samples.length });
    await save();
  }
  report.aggregate = Array.from(new Set(report.samples.map(row => `${row.kind}/${row.count}`))).map(key => {
    const rows = report.samples.filter(row => row.valid && `${row.kind}/${row.count}` === key);
    return { key, windows: rows.length, raf: distribution(rows.flatMap(row => row.raw.rows.map(sample => sample.intervalMs))) };
  });
  const historical = report.aggregate.find(row => row.key === 'candidate/10')
    ?? report.aggregate.find(row => row.key === 'historical/10');
  report.historicalRafGate = { maximumP95Ms: 16.7, result: historical?.windows === 3 && historical.raf.p95 <= 16.7 ? 'PASS' : 'FAIL' };
  assert.deepEqual(errors, []);
  report.completed = true;
  }
} finally {
  report.errors = errors;
  await save();
  await browser.close();
}

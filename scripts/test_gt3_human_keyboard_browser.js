import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5192/' }, out: { type: 'string' },
  straight: { type: 'boolean', default: false }
} });
// Absolute times after launch. The exact same tape runs in each engine and weather.
const steeringTape = [
  [0, 'KeyW', true],
  [1050, 'KeyA', true], [1120, 'KeyA', false],
  [1630, 'KeyD', true], [1700, 'KeyD', false],
  [2050, 'KeyA', true], [2190, 'KeyA', false], [2190, 'KeyD', true], [2330, 'KeyD', false],
  [4800, 'KeyW', false], [5200, 'KeyS', true], [5950, 'KeyS', false],
  [6350, 'KeyW', true], [8750, 'KeyW', false], [8750, 'KeyS', true],
  [9170, 'KeyA', true], [9690, 'KeyS', false], [9880, 'KeyA', false],
  [10080, 'KeyD', true], [10320, 'KeyD', false], [11000, 'KeyW', true],
  [11200, 'KeyD', true], [11400, 'KeyD', false], [12050, 'KeyW', false],
  [12500, 'KeyS', true], [15300, 'KeyS', false]
];
const tape = values.straight ? [[0, 'KeyW', true], [1500, 'KeyW', false],
  [1850, 'KeyS', true], [2400, 'KeyS', false]] : steeringTape;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'
] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const result = { browser: browser.version(), tape, output: [], passed: false };
const percentile = (data, q) => data.slice().sort((a, b) => a - b)[Math.floor((data.length - 1) * q)];

try {
  for (const wet of [false, true]) for (const engine of ['v1', 'v2']) {
    await page.goto(values.url);
    await page.waitForSelector('#quick-race-physics', { state: 'attached' });
    await page.click('#tab-race');
    await page.evaluate(condition => {
      for (const [id, value] of Object.entries({ trackSelect: 21, trackCondition: condition,
        gameMode: 'ghost', transMode: 'auto', lapCount: 3 })) {
        const control = document.getElementById(id);
        control.value = value;
        control.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, wet ? 'wet' : 'dry');
    await page.selectOption('#quick-race-physics', engine);
    await page.click('#start-race');
    await page.evaluate(async () => {
      const { state } = await import('/src/game.js');
      window.keyboardTrialPhase = () => state.racePhase;
    });
    await page.waitForFunction(engine => engine === 'v2' ? window.__quickGridV2Lab.current?.tick > 0
      : window.keyboardTrialPhase() === 'racing', engine);
    await page.evaluate(async engine => {
      const { state } = await import('/src/game.js');
      const { MAX_INTERNAL_SPEED, MAX_SPEED_KMH } = await import('/src/constants.js');
      const { prepareLabCircuit } = await import('/src/lab/circuit.js');
      const { createV2TrackGeometry } = await import('/src/physics/v2TrackGeometry.js');
      const track = createV2TrackGeometry(prepareLabCircuit(21).descriptor);
      const samples = [], events = [];
      const started = performance.now();
      const keyEvent = e => events.push({ time: performance.now() - started, code: e.code,
        down: e.type === 'keydown', trusted: e.isTrusted });
      for (const event of ['keydown', 'keyup']) window.addEventListener(event, keyEvent, true);
      let id;
      const loop = timestamp => {
        const v2 = window.__quickGridV2Lab.current;
        const car = engine === 'v2' ? v2.poses[0] : state.cars[0];
        const speed = Math.hypot(car.vx, car.vy);
        const projection = track.project({ xM: car.x, yM: car.y });
        samples.push({ time: performance.now() - started, timestamp, tick: v2?.tick, paused: v2?.paused ?? state.isPaused,
          x: car.x, y: car.y, yaw: car.angle, speedKmh: v2 ? car.kmh : speed / MAX_INTERNAL_SPEED * MAX_SPEED_KMH,
          steer: v2 ? car.steer : car.steerAmount, yawRate: car.yawRate,
          brakeCommand: v2 ? car.brake : car.lastBrakeInput,
          forwardMps: (car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle)) * 60,
          beta: v2 ? car.beta : speed > 0.015 ? Math.atan2(
            -car.vx * Math.sin(car.angle) + car.vy * Math.cos(car.angle),
            car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle)) : 0,
          surfaces: v2 ? car.surfaces : [car.currentSurface], sM: projection.sM, lateralM: projection.lateralM });
        id = requestAnimationFrame(loop);
      };
      id = requestAnimationFrame(loop);
      window.readKeyboardTrial = () => {
        cancelAnimationFrame(id);
        for (const event of ['keydown', 'keyup']) window.removeEventListener(event, keyEvent, true);
        return { samples, events, v2Stats: window.__quickGridV2Lab.current?.stats() };
      };
    }, engine);
    const started = performance.now();
    for (const [offset, key, down] of tape) {
      const remaining = offset - (performance.now() - started);
      if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
      if (down) await page.keyboard.down(key);
      else await page.keyboard.up(key);
    }
    await new Promise(resolve => setTimeout(resolve, 500));
    const row = await page.evaluate(() => window.readKeyboardTrial());
    result.output.push({ engine, wet, ...row });
    assert.deepEqual(row.events.map(event => [event.code, event.down]), tape.map(([, key, down]) => [key, down]));
    assert(row.events.every(event => event.trusted));
    assert(row.samples.length > (values.straight ? 60 : 300) && row.samples.every(sample => !sample.paused));
    for (const sample of row.samples) assert(Number.isFinite(sample.speedKmh) && Number.isFinite(sample.steer));
    const segment = (start, end) => row.samples.filter(sample =>
      sample.time >= row.events[0].time + start && sample.time <= row.events[0].time + end);
    const intervals = row.samples.slice(1).map((sample, index) => sample.timestamp - row.samples[index].timestamp);
    const nearest = (offset, mode) => {
      const time = row.events[0].time + offset;
      return (mode === 'before' ? row.samples.findLast(s => s.time <= time) : row.samples.find(s => s.time >= time));
    };
    if (values.straight) {
      const launch = row.samples[0];
      const before = nearest(1850, 'before');
      const after = nearest(2400, 'after');
      assert(segment(1900, 2300).some(sample => sample.brakeCommand > 0.9));
      assert(row.samples.every(sample => Math.abs(sample.steer) < 1e-8));
      assert(before.speedKmh > 12 && after.speedKmh < before.speedKmh);
      const summary = { engine, wet, launchLateralM: launch.lateralM, speedBeforeBrake: before.speedKmh,
        speedAfterBrake: after.speedKmh, distanceDuringBrakeM: after.sM - before.sM,
        maxLateralChangeM: Math.max(...row.samples.map(sample => Math.abs(sample.lateralM - launch.lateralM))),
        rafP95Ms: percentile(intervals, 0.95) };
      result.output.at(-1).summary = summary;
      console.log(JSON.stringify(summary));
      continue;
    }
    const earlyLeft = segment(1050, 1300), earlyRight = segment(1650, 1870);
    assert(earlyLeft.some(sample => sample.steer < 0) && earlyRight.some(sample => sample.steer > 0));
    const speedBeforeBrake = nearest(5200, 'before').speedKmh;
    const speedAfterBrake = nearest(5950, 'after').speedKmh;
    assert(segment(5300, 5800).some(sample => sample.brakeCommand > 0.9));
    assert(segment(6100, 6300).every(sample => sample.brakeCommand === 0));
    const firstTurn = row.events.find(event => event.code === 'KeyA' && event.down);
    const response = row.samples.find(sample => sample.time >= firstTurn.time && sample.steer < -0.001);
    row.summary = {
      rafP95Ms: percentile(intervals, 0.95), rafMaxMs: Math.max(...intervals), visibleSteeringResponseMs: response.time - firstTurn.time,
      speedBeforeBrake, speedAfterBrake,
      leftTap: Math.min(...earlyLeft.map(sample => sample.steer)),
      rightTap: Math.max(...earlyRight.map(sample => sample.steer)),
      maxAbsBetaForwardRad: Math.max(...row.samples.filter(sample => sample.forwardMps > 3)
        .map(sample => Math.abs(sample.beta))),
      nonRoadSamples: row.samples.filter(sample => sample.surfaces.some(surface => !['TARMAC', 'KERB'].includes(surface))).length,
      maxAbsLateralM: Math.max(...row.samples.map(sample => Math.abs(sample.lateralM))),
      curveEntrySM: nearest(9170, 'before').sM, curveEntryKmh: nearest(9170, 'before').speedKmh,
      speedWithThrottleAndSteer: Math.max(...segment(11200, 11400).map(sample => sample.speedKmh)),
      minimumForwardMpsUnderBrake: Math.min(...segment(12500, 15300).map(sample => sample.forwardMps))
    };
    result.output.at(-1).summary = row.summary;
    console.log(JSON.stringify({ engine, wet, ...row.summary }));
  }
  result.passed = true;
} catch (error) {
  result.error = error.stack;
  throw error;
} finally {
  if (values.out) await writeFile(values.out, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  await browser.close();
}

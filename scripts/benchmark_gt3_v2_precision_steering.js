import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createPrecisionSteering, PRECISION_STEERING } from '../src/lab/precisionSteering.js';
import { createKeyboardSteering } from '../src/lab/steering.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { prepareV2Route } from '../src/ai/gt3V2Driver.js';
import { GT3_V2 as parameters } from '../src/physics/v2Parameters.js';
import { createV2Vehicle, stepV2 } from '../src/physics/v2Vehicle.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { runCornerTrial, runDiagnosticPassage, runSteeringRecoveryTrial } from './gt3_v2_handling_trials.js';

const makeRaw = () => ({ at: (_tick, digital) => digital });
const mappers = { raw: makeRaw, phase37: createKeyboardSteering, precision: createPrecisionSteering };
const cornerRows = [];
for (const wet of [false, true]) {
  const cases = [
    ['C1', 90, 6, .12], ['C1', 90, 0, .12],
    ['C3', 160, 0, .08], ['C6', wet ? 80 : 100, 0, .08]
  ];
  for (const [corner, kmh, offsetM, throttleBias] of cases) {
    for (const type of [...Object.keys(mappers), 'analog']) {
      const mapper = mappers[type]?.();
      const row = runCornerTrial({
        corner, kmh, wet, offsetM, throttleBias, sampleEvery: 1,
        mode: mapper ? 'keyboard' : 'analog',
        mapSteering: (value, context) => mapper ? mapper.at(context.tick, value, context) : value
      });
      cornerRows.push({ type, ...row });
    }
  }
}

const diagnostic = [];
for (const wet of [false, true]) {
  for (const [corner, kmh] of [['C1', 90], ['C3', 160], ['C6', wet ? 80 : 100]]) {
    diagnostic.push(await runDiagnosticPassage({ corner, kmh, wet, sampleEvery: 1 }));
  }
}

function road(points, id, wet) {
  const track = createV2TrackGeometry({ id, points, closed: false, leftM: 7, rightM: 7, barriers: [] });
  return { track, route: prepareV2Route(track, wet) };
}

const line = length => Array.from({ length: length + 1 }, (_, xM) => ({ xM, yM: 0 }));
const curve = (radius, radians) => {
  const count = Math.ceil(radius * radians);
  return Array.from({ length: count + 1 }, (_, i) => {
    const angle = i * radians / count;
    return { xM: radius * Math.sin(angle), yM: radius * (1 - Math.cos(angle)) };
  });
};

const slalom = line(230).map(({ xM }) => ({ xM, yM: 1.75 * (1 - Math.cos(xM * Math.PI / 22)) }));
const laneChange = line(170).map(({ xM }) => {
  const phase = Math.min(1, Math.max(0, (xM - 20) / 75));
  return { xM, yM: 1.8 * (1 - Math.cos(2 * Math.PI * phase)) };
});
const synthetic = [];
for (const wet of [false, true]) {
  for (const [name, points, dryKmh, wetKmh, longitudinalAt, fixedEndM] of [
    ['reta', line(260), 160, 130],
    ['raio-constante', curve(60, 2.8), 85, 68],
    ['slalom', slalom, 70, 55],
    ['hairpin', curve(14, 3.3), 38, 32],
    ['curva-longa', curve(145, 2.8), 140, 115],
    ['dupla-mudanca-de-faixa', laneChange, 80, 65],
    ['freio-em-curva', curve(70, 2.8), 90, 75,
      ({ tick }) => ({ throttle: 0, brake: tick >= 24 && tick < 100 ? .25 : 0 }), 85],
    ['aceleracao-na-saida', curve(70, 2.8), 65, 55,
      ({ sM }) => ({ throttle: sM >= 90 ? .45 : .1, brake: 0 })]
  ]) {
    const circuit = road(points, name, wet);
    const endM = fixedEndM ?? circuit.track.lengthM - 18;
    const boundsOverride = { startM: 12, apexM: (12 + endM) / 2, endM };
    for (const type of ['phase37', 'precision']) {
      const mapper = mappers[type]();
      const result = runCornerTrial({
        wet, kmh: wet ? wetKmh : dryKmh, circuit, boundsOverride, sampleEvery: 1,
        mode: 'keyboard', longitudinalAt, mapSteering: (x, c) => mapper.at(c.tick, x, c)
      });
      synthetic.push({ name, type, ...result });
    }
  }
}

const recovery = [];
for (const wet of [false, true]) for (const decisionTicks of [6, 12]) {
  for (const type of ['phase37', 'precision']) {
    recovery.push({ type, ...runSteeringRecoveryTrial(mappers[type], wet, decisionTicks) });
  }
}

const response = [];
for (const speedKmh of [18, 90, 160]) {
  for (const type of Object.keys(mappers)) {
    const mapper = mappers[type]();
    const car = createV2Vehicle({ speedMps: speedKmh / 3.6 }, V2_CALIBRATED);
    const samples = [];
    // Fixed speed context isolates the map. The physical car remains free to move.
    for (let tick = 0; tick < 105; tick++) {
      const digital = tick < 45 ? 1 : tick < 78 ? -1 : 0;
      const steer = mapper.at(tick, digital, { speedMps: speedKmh / 3.6 });
      stepV2(car, { steer, brake: 0, throttle: 0 });
      samples.push({ tick, digital, steer, requestedRad: steer * parameters.maxSteerRad, appliedRad: car.steerRad });
    }
    response.push({ type, speedKmh, samples });
  }
}

const performanceRows = [];
let checksum = 0;
function measure(type) {
  const mapper = mappers[type]();
  const started = performance.now();
  for (let tick = 0; tick < 1_000_000; tick++) {
    checksum += mapper.at(tick, Math.floor(tick / 19) % 3 - 1, {
      speedMps: 10 + (tick % 220) / 5, wet: tick % 997 > 500,
      frontFlowRad: Math.sin(tick % 13) * .16, yawRateRadS: .2
    });
  }
  return (performance.now() - started) / 1000;
}
measure('phase37');
measure('precision');
for (let repeat = 0; repeat < 5; repeat++) {
  const order = repeat % 2 ? ['precision', 'phase37'] : ['phase37', 'precision'];
  for (const type of order) performanceRows.push({ type, repeat, wallUsPerCall: measure(type) });
}

if (!process.argv[2]) throw Error('Provide a new JSON evidence file');
writeFileSync(process.argv[2], JSON.stringify({
  settings: PRECISION_STEERING, cornerRows, diagnostic, synthetic, recovery, response,
  performance: { rows: performanceRows, checksum }
}), { flag: 'wx' });

import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';
import { circuitGeometry, circuitIds } from './gt3_physics_v2_world_trials.js';
import { seededRandom } from './benchmark_gt3_bots.js';

export const CLEAN_LIMITS = Object.freeze({ contacts: 0, overlaps: 0, offTicks: 0, projectionJumps: 0 });
const circuits = new Map();
export function namedCircuit(name) {
  if (!circuits.has(name)) circuits.set(name, circuitGeometry(circuitIds[name]).geometry);
  return circuits.get(name);
}

export function road({ id, width = 16, bend = 0, radius = 40, barrier = false }) {
  const points = Array.from({ length: 61 }, (_, i) => ({ xM: 2 * i, yM: 0 }));
  const count = Math.ceil(radius * Math.abs(bend) / 1.8);
  for (let i = 1; i <= count; i++) {
    const q = Math.abs(bend) * i / count;
    points.push({ xM: 120 + radius * Math.sin(q), yM: Math.sign(bend) * radius * (1 - Math.cos(q)) });
  }
  const end = points.at(-1);
  for (let i = 1; i <= 240; i++) points.push({
    xM: end.xM + 2 * i * Math.cos(bend), yM: end.yM + 2 * i * Math.sin(bend)
  });
  const barriers = barrier ? [{ id: 'lab-stop', a: { xM: 92, yM: -width / 2 }, b: { xM: 92, yM: width / 2 },
    thicknessM: 0.2, provenance: 'synthetic' }] : [];
  return createV2TrackGeometry({ id, points, closed: false, leftM: width / 2, rightM: width / 2, barriers });
}

const entry = (id, sM, speedMps, offsetM = 0) => ({ id, sM, speedMps, offsetM });
const straight = road({ id: 'race-straight' });
const narrow = road({ id: 'race-narrow', width: 5.4 });
const wide = road({ id: 'race-wide-bend', bend: 1.14, radius: 62 });
const hairpin = road({ id: 'race-hairpin', bend: Math.PI - 0.12, radius: 11, width: 8.6 });
const blocker = road({ id: 'race-barrier', barrier: true });
const sweep = createV2TrackGeometry({ id: 'race-direction-change', leftM: 5, rightM: 5, closed: false,
  points: Array.from({ length: 291 }, (_, i) => ({ xM: 2 * i, yM: i < 16 ? 0 : 3.6 * Math.sin((i - 16) * 0.15) })) });

export const grid = (count, seed, spacing = 10) => {
  const random = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => entry(String(i + 1).padStart(2, '0'),
    -i * spacing, 0, (i % 2 ? -1 : 1) * (1.1 + (random() - 0.5) * 0.15)));
};

function row(name, track, entrants, options = {}) {
  return { name, track, entrants, seed: options.seed ?? 17, wet: options.wet ?? false, seconds: options.seconds ?? 30,
    clean: options.clean ?? true, pass: options.pass ?? null, durationGrid: options.durationGrid ?? false,
    stopAtFinish: options.stopAtFinish ?? false, ...options };
}

export const axisFixtures = [
  row('straight-braking', straight, [entry('pilot', 480, 29)], { seconds: 8 }),
  row('constant-radius', wide, [entry('pilot', 120, 15)], { seconds: 7 }),
  row('tight-corner', hairpin, [entry('pilot', 84, 15)], { seconds: 11 }),
  row('direction-change', sweep, [entry('pilot', 15, 12)], { seconds: 12 }),
  row('recover-slide', straight, [{ ...entry('pilot', 18, 13), lateralMps: -3.6, yawRateRadS: 0.55 }], { wet: true, seconds: 7 }),
  row('barrier-stop', blocker, [entry('pilot', 30, 18)], { seconds: 12 })
];

export function soloFixtures() {
  return Object.keys(circuitIds).flatMap(name => [false, true].map(wet =>
    row(`${name}-solo-${wet ? 'wet' : 'dry'}`, namedCircuit(name), [entry('pilot', 0, 0)], { wet, seconds: 300, stopAtFinish: true })));
}

export function trafficFixtures() {
  return [
    row('follow', narrow, [entry('leader', 40, 12), entry('chaser', 16, 19)], { seconds: 14 }),
    row('closing', narrow, [entry('leader', 47, 10), entry('chaser', 15, 23)], { wet: true, seconds: 14 }),
    row('pass-straight', straight, [entry('leader', 59, 5), entry('chaser', 26, 23, 1.1)], { seconds: 14, pass: 'chaser' }),
    row('pass-wide-bend', wide, [entry('leader', 135, 4), entry('chaser', 124, 18, 3.1)], { seconds: 13, pass: 'chaser' }),
    row('side-by-side', wide, [entry('left', 111, 15, 1.7), entry('right', 111, 15, -1.7)], { seconds: 10 }),
    row('pack-braking', hairpin, [entry('a', 102, 8), entry('b', 85, 16), entry('c', 64, 23)], { wet: true, seconds: 15 }),
    row('hairpin-traffic', hairpin, [entry('a', 123, 8), entry('b', 109, 12), entry('c', 93, 14)], { seconds: 15 }),
    row('three-wide', straight, [entry('a', 39, 18, -3.3), entry('b', 41, 16, 0), entry('c', 41, 17, 3.3)], { seconds: 12 }),
    row('late-compression-wet', narrow, [entry('a', 42, 0), entry('b', 35.4, 16), entry('c', 25.3, 21)],
      { wet: true, clean: false, seconds: 10 }),
    row('Interlagos-10-dry', namedCircuit('Interlagos'), grid(10, 17), { durationGrid: true, seconds: 300 }),
    row('Monza-10-wet', namedCircuit('Monza'), grid(10, 83), { wet: true, seed: 83, durationGrid: true, seconds: 300 }),
    row('Monaco-20-wet', namedCircuit('Monaco'), grid(20, 503, 8), { wet: true, seed: 503, clean: false, durationGrid: true, seconds: 300 }),
    row('Spa-20-dry', namedCircuit('Spa'), grid(20, 17, 8), { clean: false, durationGrid: true, seconds: 300 })
  ];
}

export function performanceFixture(count) {
  const random = seededRandom(17);
  const entrants = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / 2);
    return entry(String(i).padStart(2, '0'), 30 - row * 5.02, 12 + row * 0.18,
      (i % 2 ? 1 : -1) * 1.02 + (random() - 0.5) * 0.002);
  });
  return row(`scaling-${count}`, namedCircuit('Monza'), entrants);
}

export function finishFixture() {
  const points = Array.from({ length: 260 }, (_, i) => {
    const angle = i * 2 * Math.PI / 260;
    return { xM: 40 * Math.cos(angle), yM: 40 * Math.sin(angle) };
  });
  const track = createV2TrackGeometry({ id: 'cooldown-ring', points, leftM: 8, rightM: 8 });
  return row('cooldown-ring', track, [entry('a', 0, 13), entry('b', -18, 13)], { seconds: 28 });
}

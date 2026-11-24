import { grid, namedCircuit, road, trafficFixtures } from './gt3_v2_race_fixtures.js';

const entry = (id, sM, speedMps, offsetM = 0, paceScale = 1) => ({ id, sM, speedMps, offsetM, paceScale });
const straight = road({ id: 'racecraft-long-straight', width: 16 });
const bend = road({ id: 'racecraft-wide-bend', width: 16, bend: 1.4, radius: 80 });
const hairpin = road({ id: 'racecraft-hairpin', width: 13, bend: Math.PI - 0.12, radius: 16 });
const narrow = road({ id: 'racecraft-narrow', width: 5.4 });
const row = (name, track, entrants, options = {}) => ({ name, track, entrants, wet: false, seed: 17,
  seconds: 16, clean: true, expectation: 'safe', ...options });

export function racecraftFixtures() {
  return [
    row('A-straight', straight, [entry('leader', 65, 16, 0, 0.58), entry('chaser', 40, 24, 0)],
      { expectation: 'maintained-pass', rationale: 'Piloto líder usa teto de ritmo fixo de 58% desde a largada' }),
    row('B-wide-bend', bend, [entry('leader', 150, 9, 0, 0.62), entry('chaser', 127, 17, 3.1)],
      { expectation: 'maintained-pass', rationale: 'Faixa lateral livre e líder com perfil fixo de 62%' }),
    row('C-hairpin', hairpin, [entry('leader', 95, 12, -1, 0.64), entry('chaser', 70, 18, 2.5)],
      { seconds: 24, expectation: 'safe', rationale: 'Avalia preparação e retorno na retomada da curva fechada' }),
    row('D-three-cars', straight, [entry('front', 87, 18, 0, 0.66), entry('leader', 65, 16, 0, 0.58), entry('chaser', 40, 24)],
      { seconds: 20, expectation: 'maintained-pass', rationale: 'Dois adversários consecutivos na faixa central' }),
    row('E-side-by-side', bend, [entry('left', 120, 15, 1.7), entry('right', 120, 15, -1.7)]),
    row('F-lost-opportunity', straight, [entry('leader', 65, 13, 0, 0.65), entry('chaser', 40, 23),
      entry('rear-left', 17, 31, 3.1), entry('rear-right', 17, 31, -3.1)],
      { expectation: 'reject-or-abort', rationale: 'Corredores ocupados por dois carros que se aproximam por trás' }),
    row('G-abort', bend, [entry('leader', 147, 10, 0, 0.64), entry('chaser', 121, 22, 2.8),
      entry('rival', 101, 23, -3.3)], { seconds: 20, expectation: 'safe', rationale: 'Revalidação diante de rival em aproximação' }),
    row('H-wet', straight, [entry('leader', 75, 13, 0, 0.58), entry('chaser', 42, 21, 1.1)],
      { wet: true, seconds: 22, expectation: 'maintained-pass' }),
    row('I-dense-10', straight, Array.from({ length: 10 }, (_, i) => entry(String(i).padStart(2, '0'),
      170 - i * 14, 12, 0, i < 7 ? 0.65 : 1)), { seconds: 22 }),
    row('J-no-opportunity', narrow, [entry('leader', 52, 12), entry('chaser', 26, 21)],
      { expectation: 'no-pass', rationale: 'Largura insuficiente para o corredor com margens' }),
    row('risk-earlier-wet', narrow, [entry('a', 115, 0), entry('b', 50, 16), entry('c', 14, 21)],
      { wet: true, seconds: 14, recordRisk: true, rationale: 'Novo estado inicial anterior com margem de frenagem, sem alegar prehistórico do fixture legado' }),
    row('risk-propagation-wet', narrow, [{ ...entry('a', 95, 15), hardBrakeTick: 120 }, entry('b', 59, 18), entry('c', 18, 21)],
      { wet: true, seconds: 12, recordRisk: true, rationale: 'Líder freia integralmente após 2 s por comandos, preservando integração e aderência' }),
    ...trafficFixtures().filter(row => row.name === 'late-compression-wet').map(f => ({ ...f, recordRisk: true, expectation: 'intentional-contact' }))
  ];
}

export function racecraftRaces() {
  return [['Monza', false, 10, 83], ['Monaco', true, 20, 503], ['Interlagos', false, 10, 17], ['Spa', true, 20, 17]]
    .map(([name, wet, count, seed]) => row(`${name}-${count}-${wet ? 'wet' : 'dry'}`, namedCircuit(name),
      grid(count, seed, count === 20 ? 8 : 10), { seed, wet, seconds: 360 }));
}

export function variedPaceRaces() {
  return racecraftRaces().map(f => ({ ...f, name: `${f.name}-fixed-pace`, entrants: f.entrants.map((p, i) => ({
    ...p, paceScale: i % 4 === 0 ? 0.83 : 1 })) }));
}

export function racecraftPerformanceFixture(count) {
  const track = createV2TrackGeometry({ id: 'racecraft-performance-road', closed: false, leftM: 8, rightM: 8,
    points: Array.from({ length: 1001 }, (_, i) => ({ xM: 2 * i, yM: 0 })) });
  const startM = Math.max(170, 30 + (count - 1) * 14);
  return row(`forecast-scaling-${count}`, track, Array.from({ length: count }, (_, i) => entry(
    String(i).padStart(2, '0'), startM - i * 14, 12, 0, i < Math.max(1, count - 3) ? 0.65 : 1)));
}
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';

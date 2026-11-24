import { createHash } from 'node:crypto';
import { Car } from '../src/car.js';
import { state, integrateOfflineCars, handleCarCollisions } from '../src/game.js';
import { generateTrackPath } from '../src/track.js';
import { sampleTrackDistance } from '../src/brakingBoards.js';
import { BOT_TICK_HZ, racePosition } from '../src/ai/gt3Driver.js';
import { signedRaceGap } from '../src/ai/racePlanner.js';
import { validatePilotPolicy } from '../src/ai/pilotPolicy.js';
import { seededRandom } from './benchmark_gt3_bots.js';

// [longitudinal distance, lateral offset, initial speed, optional pace cap, checkered].
const scenes = {
  following: { trackId: 16, condition: 'dry', seconds: 5, start: 60, cars: [[0, 0, 24], [12, 0, 22, 22]] },
  braking: { trackId: 16, condition: 'dry', seconds: 6, start: 515, cars: [[0, 0, 49], [42, 0, 28, 28]] },
  straight: { trackId: 16, condition: 'dry', seconds: 6, start: 45, cars: [[0, 0, 40], [41, 0, 29, 29]] },
  'wide-bend': { trackId: 16, condition: 'dry', seconds: 7, start: 4774, cars: [[0, 0, 40], [28, 0, 26, 26]] },
  'side-by-side': { trackId: 16, condition: 'dry', seconds: 4, start: 115, cars: [[0, -2.8, 30], [0, 2.8, 30, 30]] },
  dense: { trackId: 16, condition: 'dry', seconds: 6, start: 100,
    cars: [[0, 0, 27], [13, 0, 23, 23], [9, -4.5, 24, 24], [9, 4.5, 24, 24], [23, -4.5, 23, 23], [23, 4.5, 23, 23]] },
  hairpin: { trackId: 8, condition: 'wet', seconds: 8, start: 1171, cars: [[0, 0, 18], [22, 0, 16, 16]] },
  checkered: { trackId: 16, condition: 'dry', seconds: 5, start: 180, cars: [[0, 0, 59], [31, 0, 51, null, true]] }
};

export function trafficCases(partition) {
  const seed = partition === 'training' ? 701 : partition === 'validation' ? 801 : null;
  if (seed === null) throw new Error('Invalid fixture partition');
  return Object.entries(scenes).map(([fixture, { trackId, condition, seconds, cars }], i) =>
    ({ fixture, trackId, condition, seconds, count: cars.length, seed: seed + i }));
}

function prepareCars(scene, policy, variation) {
  const { trackPath } = state;
  return scene.cars.map(([distance, offset, speed, cap, checkered], slot) => {
    const car = new Car('#ff0000', 'GT3 traffic fixture', true, slot);
    const pose = sampleTrackDistance(trackPath, scene.start + distance + variation);
    const velocity = (speed + variation * 0.15) / BOT_TICK_HZ;
    const pathIndex = trackPath.findLastIndex(point => point.cumulativeDistance <= pose.distance);
    Object.assign(car, {
      x: pose.x - Math.sin(pose.angle) * offset, y: pose.y + Math.cos(pose.angle) * offset,
      z: trackPath[pathIndex].z ?? 0, angle: pose.angle, pathIndex, participantId: `fixture-slot-${slot}`,
      vx: Math.cos(pose.angle) * velocity, vy: Math.sin(pose.angle) * velocity,
      raceStartTime: performance.now(), lapStartTime: performance.now()
    });
    if (!slot) {
      const drive = car.brain.computeInputs.bind(car.brain);
      car.brain.computeInputs = projection => drive(projection, policy);
    } else if (cap) {
      const plan = car.brain.planner.plan.bind(car.brain.planner);
      car.brain.planner.plan = input => plan({ ...input, desiredSpeed: Math.min(input.desiredSpeed, cap) });
    }
    if (checkered) car.classifyFinish();
    return car;
  });
}

export function runTrafficFixture(scenario, pilotId, policy) {
  validatePilotPolicy(policy, pilotId);
  const scene = scenes[scenario.fixture];
  if (!scene || scenario.trackId !== scene.trackId || scenario.condition !== scene.condition
    || scenario.count !== scene.cars.length || scenario.seconds !== scene.seconds || !Number.isInteger(scenario.seed)) {
    throw new Error('Fixture configuration does not match its definition');
  }
  const previous = { ...state };
  const random = Math.random;
  const clock = Object.getOwnPropertyDescriptor(performance, 'now');
  let tick = 0;
  try {
    Math.random = seededRandom(scenario.seed);
    // Explicit partition-specific initial-state variation. Everything after grid placement uses normal physics.
    const variation = (scenario.seed < 800 ? -1 : 1) * (0.3 + Math.random() * 0.3);
    Object.defineProperty(performance, 'now', { configurable: true, value: () => 1000 + tick * 1000 / BOT_TICK_HZ });
    generateTrackPath(scenario.trackId);
    Object.assign(state, {
      selectedTrack: scenario.trackId, trackCondition: scenario.condition, botDifficulty: 'pro',
      gameMode: 'race', totalLaps: 2, firstFinishedCar: true, keys: {}, particles: [], skidMarks: [],
      floatingNotices: [], finishedCarsOrder: []
    });
    state.cars = prepareCars(scene, policy, variation);
    return measureFixture(scenario, state.cars, () => ++tick);
  } finally {
    Math.random = random;
    if (clock) Object.defineProperty(performance, 'now', clock);
    else delete performance.now;
    Object.assign(state, previous);
  }
}

function measureFixture(scenario, cars, advanceClock) {
  const { trackPath, totalTrackLength } = state;
  const hash = createHash('sha256');
  const traces = [];
  const progress = cars.map(() => 0);
  const blocking = cars.map(() => 0);
  const deadlock = cars.map(() => 0);
  let field = cars.map(car => racePosition(car, trackPath));
  const relativeLeads = field.map(position => signedRaceGap(field[0].s, position.s, totalTrackLength));
  const passed = new Set();
  let overlapping = new Set();
  const result = {
    scenario, ticks: 0, contacts: 0, overlapTicks: 0, offTicks: 0, maxClosingMps: 0, maxPenetrationMetres: 0,
    firstFailure: { contact: null, offTrack: null }, longestPackBlockTicks: 0, longestBlockTicks: 0,
    logicalDeadlockTicks: 0, followingTicks: 0, blockedTicks: 0, trafficTicks: 0, passes: 0, aborted: 0,
    observed: { brakingTicks: 0, alongsideTicks: 0, overtakingTicks: 0, curvedPasses: 0,
      closeOpponents: 0, checkeredAheadTicks: 0, maxCurvature: 0 }
  };
  let trafficSpeed = 0;
  cars.forEach((car, slot) => { car.brain.raceTrace = trace => { traces[slot] = trace; }; });
  for (let frame = 0; frame < scenario.seconds * BOT_TICK_HZ; frame++) {
    const tick = advanceClock();
    result.ticks = tick;
    traces.fill(undefined);
    integrateOfflineCars();
    if (cars.some(car => ![car.x, car.y, car.vx, car.vy, car.angle, car.lastBrakeInput, car.lastThrottleInput,
      car.lastSteerInput].every(Number.isFinite))) return { scenario, ticks: tick, invalid: 'Non-finite vehicle state' };
    const nextOverlap = new Set();
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy);
        const penetration = a.radius + b.radius - distance;
        if (penetration <= 0) continue;
        const pair = i * cars.length + j;
        nextOverlap.add(pair);
        const closing = -BOT_TICK_HZ * ((b.vx - a.vx) * dx + (b.vy - a.vy) * dy) / (distance || 1);
        result.maxClosingMps = Math.max(result.maxClosingMps, closing);
        result.maxPenetrationMetres = Math.max(result.maxPenetrationMetres, penetration);
        result.overlapTicks++;
        if (!overlapping.has(pair)) {
          result.contacts++;
          result.firstFailure.contact ??= { tick, slots: [i, j], closing, penetration };
        }
      }
    }
    overlapping = nextOverlap;
    handleCarCollisions();
    const next = cars.map(car => racePosition(car, trackPath));
    for (const [slot, car] of cars.entries()) {
      const trace = traces[slot];
      const advance = signedRaceGap(field[slot].s, next[slot].s, totalTrackLength);
      progress[slot] += advance;
      if (car.currentSurface === 'GRAVEL' || car.currentSurface === 'RUNOFF') {
        result.offTicks++;
        result.firstFailure.offTrack ??= { tick, slot, surface: car.currentSurface };
      }
      const blocked = !car.finished && tick > BOT_TICK_HZ && Math.hypot(car.vx, car.vy) * BOT_TICK_HZ < 2
        && trace?.envelopeSpeed > 6;
      blocking[slot] = blocked ? blocking[slot] + 1 : 0;
      const stalled = blocked && Math.abs(advance) < 0.02 && trace?.blockReason === 'no-checked-corridor';
      deadlock[slot] = stalled ? deadlock[slot] + 1 : 0;
      result.longestPackBlockTicks = Math.max(result.longestPackBlockTicks, blocking[slot]);
      result.logicalDeadlockTicks = Math.max(result.logicalDeadlockTicks, deadlock[slot]);
      if (slot === 0) {
        result.longestBlockTicks = Math.max(result.longestBlockTicks, blocking[slot]);
        result.blockedTicks += Number(blocked);
        result.followingTicks += Number(trace?.action === 'follow');
        if (trace?.leader && ['traffic-pace', 'traffic-stop'].includes(trace.limit)) {
          result.trafficTicks++;
          trafficSpeed += trace.speed;
        }
        result.passes += trace?.passEvents.filter(event => event === 'completed').length ?? 0;
        result.aborted += trace?.passEvents.filter(event => event === 'aborted').length ?? 0;
        const view = result.observed;
        view.overtakingTicks += Number(trace?.action === 'overtake');
        view.brakingTicks += Number(car.lastBrakeInput > 0.5);
        view.alongsideTicks += Number(next.slice(1).some(other => Math.abs(signedRaceGap(next[0].s, other.s, totalTrackLength)) < 4));
        view.checkeredAheadTicks += Number(cars.some((other, i) => other.finished && i !== 0
          && signedRaceGap(next[0].s, next[i].s, totalTrackLength) > 0
          && signedRaceGap(next[0].s, next[i].s, totalTrackLength) < 55));
        view.closeOpponents = Math.max(view.closeOpponents, trace?.opponents.filter(other => Math.abs(other.gap) < 30).length ?? 0);
        view.maxCurvature = Math.max(view.maxCurvature, trace?.curvature ?? 0);
      }
    }
    for (let slot = 1; slot < cars.length; slot++) {
      const gap = relativeLeads[slot] + progress[slot] - progress[0];
      if (relativeLeads[slot] > 5 && gap < -5 && !passed.has(slot)) {
        passed.add(slot);
        result.observed.curvedPasses += Number((traces[0]?.curvature ?? 0) >= 0.004);
      }
    }
    hash.update(JSON.stringify(cars.map(car => [car.x, car.y, car.vx, car.vy, car.angle, car.lastBrakeInput,
      car.lastSteerInput, car.lastThrottleInput, car.currentSurface, car.classification])));
    field = next;
  }
  const ordered = progress.toSorted((a, b) => a - b);
  return {
    ...result, simulationHash: hash.digest('hex'), progressMetres: progress[0],
    minPackProgressMetres: ordered[0], medianPackProgressMetres: ordered[Math.floor(ordered.length / 2)],
    finish: null, unfinished: cars.filter(car => !car.finished).length, dnf: null,
    trafficSpeedMps: result.trafficTicks ? trafficSpeed / result.trafficTicks : null,
    positionalPasses: passed.size
  };
}

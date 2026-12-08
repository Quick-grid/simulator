import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { racecraftFixtures, racecraftRaces, variedPaceRaces } from './gt3_v2_racecraft_fixtures.js';
import { trafficFixtures } from './gt3_v2_race_fixtures.js';
import { createV2RaceRuntime } from '../src/lab/v2Race.js';
import { labGrid } from '../src/lab/session.js';
import { INTERLAGOS_HANDLING_CORNERS } from '../src/lab/handlingScenarios.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { stableSerialize } from '../src/ml/lineage/baselineManifest.js';

const groups = {
  tactical: racecraftFixtures(),
  historical: trafficFixtures().filter(row => row.durationGrid),
  clean: racecraftRaces(),
  varied: variedPaceRaces(),
  added: [2, 4].map(count => {
    const base = racecraftRaces().find(row => row.name.startsWith('Interlagos'));
    return { ...base, name: `Interlagos-${count}-dry`, entrants: labGrid(count, 17), seconds: 360 };
  })
};

const sha = race => createHash('sha256').update(stableSerialize(race.hashState())).digest('hex');
const median = values => {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted.length ? (sorted[Math.floor(sorted.length / 2)] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2 : null;
};

function runPack(group, fixture, competitive, identity) {
  const { track, wet, seed, name } = fixture;
  const entrants = identity ? fixture.entrants.map((entrant, i) => i === 1 ? { ...entrant, pilotId: identity } : entrant)
    : fixture.entrants;
  const timing = { throttle: 0, pedalSamples: 0, full: 0, following: 0, altLine: 0, line: 0 };
  const corners = Object.fromEntries(Object.keys(INTERLAGOS_HANDLING_CORNERS).map(corner => [corner, []]));
  const curveSpeeds = [];
  const begins = performance.now();
  const race = createV2RaceRuntime({
    track, entrants, wet, competitive, diagnostics: true, calibration: V2_CALIBRATED,
    profileClock: () => performance.now(),
    onControl({ tick, ego, action, plan, leader, followingMps, qualifiedLine }) {
      if (ego.finished) return;
      timing.altLine += Number(Boolean(qualifiedLine));
      timing.line += Number(plan.state === 'racing-line');
      timing.following += Number(Boolean(leader) && followingMps <= plan.speedMps + 1e-6);
      if (tick % 6 !== 0) return;
      timing.pedalSamples++;
      timing.throttle += action.throttle;
      timing.full += Number(action.throttle >= .99);
      if (Math.abs(race.route.curvature(ego.sM)) >= .015) curveSpeeds.push(ego.speedMps * 3.6);
      if (track.id !== 'quick-grid-21') return;
      for (const [key, corner] of Object.entries(INTERLAGOS_HANDLING_CORNERS)) {
        if (Math.abs(ego.sM - corner.apexM) < 4) corners[key].push(ego.speedMps * 3.6);
      }
    }
  });
  const initMs = performance.now() - begins;
  const checkpoints = [];
  const seconds = fixture.seconds ?? Math.max(...fixture.durationGrid);
  const wall = performance.now();
  const cpu = process.cpuUsage();
  for (let t = 1; t <= seconds * 60; t++) {
    race.step();
    if (t === seconds * 60 || [1800, 3600, 7200, 10800, 18000, 21600].includes(t)) {
      checkpoints.push({ seconds: t / 60, hash: sha(race) });
    }
  }
  const usage = process.cpuUsage(cpu);
  const wallMs = performance.now() - wall;
  const snapshot = race.snapshot();
  const drivers = snapshot.drivers.map(({ samples, ...driver }) => driver);
  const events = snapshot.tacticalEvents.filter(event => ['maintained', 'aborted'].includes(event.type));
  return {
    group, name, wet, seed, seconds, count: entrants.length, checkpoints, drivers, events, metrics: snapshot.metrics,
    ...(identity && { identity, subject: entrants[1].id }),
    finished: drivers.filter(driver => driver.finished).length,
    medianLapS: median(drivers.flatMap(driver => driver.laps)),
    sectorMedianS: [0, 1, 2].map(index => median(drivers.filter(driver => driver.finished)
      .map(driver => driver.sectors[index]).filter(Number.isFinite))),
    passes: drivers.reduce((sum, driver) => sum + driver.maneuvers.completed, 0),
    offTicks: drivers.reduce((sum, driver) => sum + driver.statistics.offTicks, 0),
    jumps: drivers.reduce((sum, driver) => sum + driver.statistics.projectionJumps, 0),
    blockedCarS: drivers.reduce((sum, driver) => sum + driver.statistics.blockedTicks, 0) / 60,
    followingCarS: timing.following / 60, candidateLineCarS: timing.altLine / 60, allLineCarS: timing.line / 60,
    meanThrottle: timing.throttle / timing.pedalSamples, fullThrottle: timing.full / timing.pedalSamples,
    curveMedianKmh: median(curveSpeeds),
    cornerMedianKmh: Object.fromEntries(Object.entries(corners).map(([key, values]) => [key, median(values)])),
    initMs, wallMs, cpuMs: (usage.user + usage.system) / 1000, aiMs: race.profile, physicsMs: race.world.profile
  };
}

const [output, raw = '{}'] = process.argv.slice(2);
if (!output) throw Error('Provide a new benchmark JSON path');
const { options = {}, selected = ['clean', 'varied'], filter = '', identities = [null] } = JSON.parse(raw);
const results = [];
for (const group of selected) for (const fixture of groups[group]) for (const identity of identities) {
  if (!fixture.name.includes(filter)) continue;
  const row = runPack(group, fixture, { stabilized: true, ...options }, identity);
  results.push(row);
  const { name, medianLapS, passes, offTicks, jumps, metrics, cpuMs, candidateLineCarS } = row;
  console.log(JSON.stringify({ group, name, identity, medianLapS, passes, offTicks, jumps, contacts: metrics.contacts,
    overlaps: metrics.overlaps, cpuMs, candidateLineCarS }));
}
writeFileSync(output, JSON.stringify({ options, results }, null, 2) + '\n', { flag: 'wx' });

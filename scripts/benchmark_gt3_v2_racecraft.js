import { parseArgs } from 'node:util';
import { createV2Race, v2RaceContext } from './gt3_v2_race.js';
import { trafficFixtures } from './gt3_v2_race_fixtures.js';
import { V2_CALIBRATED } from '../src/physics/v2Calibration.js';
import { createRacecraftAudit } from './gt3_v2_racecraft_audit.js';
import { canonicalHash } from './gt3_training_store.js';
import { racecraftFixtures, racecraftRaces, variedPaceRaces } from './gt3_v2_racecraft_fixtures.js';

const { values } = parseArgs({ options: { scenario: { type: 'string' }, seconds: { type: 'string' },
  group: { type: 'string', default: 'historical' }, audit: { type: 'boolean', default: true }, baseline: { type: 'boolean' },
  mode: { type: 'string' }, diagnostics: { type: 'boolean' } } });
if (values.mode && !['A', 'B', 'C'].includes(values.mode)) throw new Error('Unknown planner mode');
const racecraft = values.baseline || values.mode === 'A' ? false : values.mode === 'B' ? 'B' : true;
const groups = { historical: () => trafficFixtures().filter(row => row.durationGrid),
  scenarios: racecraftFixtures, races: racecraftRaces, varied: variedPaceRaces };
if (!groups[values.group]) throw new Error('Unknown racecraft group');
const fixtures = groups[values.group]().filter(row => !values.scenario || row.name === values.scenario);
if (!fixtures.length) throw new Error('Unknown racecraft fixture');
const results = [];
for (const fixture of fixtures) {
  const seconds = Number(values.seconds ?? fixture.seconds);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 360) throw new Error('Invalid duration');
  const audit = createRacecraftAudit(fixture);
  const race = createV2Race({ ...fixture, calibration: V2_CALIBRATED, racecraft, diagnostics: values.diagnostics,
    onDecision: values.audit ? audit.onDecision : undefined, onControl: values.audit ? audit.onControl : undefined });
  audit.bind(race);
  const checkpoints = [];
  for (let i = 0; i < seconds * 60; i++) {
    race.step();
    if ([30, 60, 120, 180, 300].includes((i + 1) / 60) || i + 1 === seconds * 60) checkpoints.push(race.snapshot());
  }
  results.push({ name: fixture.name, seed: fixture.seed, wet: fixture.wet, seconds,
    scenarioFingerprint: canonicalHash({ name: fixture.name, seed: fixture.seed, wet: fixture.wet, seconds,
      entrants: fixture.entrants, geometry: fixture.track.descriptor }),
    entrants: fixture.entrants, expectation: fixture.expectation, rationale: fixture.rationale,
    context: await v2RaceContext(fixture.track, fixture.wet, 'pursuit', V2_CALIBRATED, racecraft),
    checkpoints, ...(values.audit && { audit: audit.result() }) });
}
console.log(JSON.stringify({ schema: 1, results }, null, 2));

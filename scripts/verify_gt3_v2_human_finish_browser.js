import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({ options: {
  capture: { type: 'string' }, url: { type: 'string', default: 'http://127.0.0.1:5192/' }, out: { type: 'string' }
} });
assert(values.capture, 'Provide the original human incident with --capture');
const bytes = await readFile(values.capture);
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const runnerUrl = new URL('/__verify_human_finish', values.url).href;
  await page.route(runnerUrl, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>V2 replay verification</title>' }));
  await page.goto(runnerUrl, { waitUntil: 'domcontentloaded' });
  const result = await page.evaluate(async data => {
    const { replayIncident, incidentConfig, sealIncident } = await import('/src/diagnostics/incidentReplay.js');
    const { browserReplayEnvironment } = await import('/src/lab/quickRaceReplayEnvironment.js');
    const { prepareLabCircuit } = await import('/src/lab/circuit.js');
    const { createLabSession, labGrid } = await import('/src/lab/session.js');
    const { FINITE_TIMING_GATES } = await import('/src/lab/timingGates.js');
    const legacy = await replayIncident(data);
    const environment = await browserReplayEnvironment();
    const config = incidentConfig(data.config.trackId, data.config.wet, FINITE_TIMING_GATES);
    function session(timingRevision) {
      let index = 0;
      const laps = [], samples = [];
      const run = createLabSession({ ...prepareLabCircuit(config.trackId), entrants: labGrid(1, config.seed),
        wet: config.wet, laps: config.laps, humanId: '01', timingRevision,
        onHumanLap: (lap, valid, tick) => laps.push({ lap, valid, tick }),
        controlsAt(tick) {
          if (data.humanCommands[index + 1]?.tick === tick) index++;
          return data.humanCommands[index];
        }
      });
      const initial = run.hash();
      while (run.countdown) run.step();
      while (run.tick < data.tick && run.step()) {
        if (run.tick % 6 === 0) samples.push(run.telemetry());
      }
      const { ticks, ending, drivers } = run.snapshot();
      const [{ finished, lastProgressM, finishSeconds, sectors }] = drivers;
      return { run, initial, laps, samples, ticks, ending, finished, lastProgressM, finishSeconds, sectors,
        state: run.stateForComparison().state[0] };
    }
    const before = session(undefined), after = session(FINITE_TIMING_GATES);
    const candidateData = await sealIncident({ config, environment, tick: after.ticks, snapshot: after.run.snapshot(),
      initialStateSha256: await after.initial, finalStateSha256: await after.run.hash(),
      humanCommands: data.humanCommands, telemetry: { samples: after.samples } });
    const candidate = await replayIncident(candidateData);
    const summary = ({ run, initial, state, samples, ...row }) => ({ ...row, gate: state.gate });
    before.run.dispose();
    after.run.dispose();
    return { legacy, candidate, sourceSha256: environment.sourceSha256,
      before: summary(before), after: summary(after),
      samePhysicalState: JSON.stringify(before.state.physical) === JSON.stringify(after.state.physical),
      sameSamples: JSON.stringify(before.samples) === JSON.stringify(after.samples) };
  }, JSON.parse(bytes));
  assert.equal(result.legacy.tick, result.candidate.tick);
  assert.equal(result.before.ending, 'completed');
  assert.deepEqual(result.before.laps.map(lap => lap.valid), [false]);
  assert.equal(result.before.gate, 4);
  assert.equal(result.after.ending, null);
  assert.equal(result.after.gate, 3);
  assert.equal(result.after.sectors.length, 2);
  assert.deepEqual(result.after.laps, []);
  assert(result.samePhysicalState && result.sameSamples);
  const summary = { inputSha256: createHash('sha256').update(bytes).digest('hex'), ...result };
  if (values.out) await writeFile(values.out, JSON.stringify(summary, null, 2), { flag: 'wx' });
  console.log(JSON.stringify(summary));
} finally {
  await browser.close();
}

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { comparePack } from './gt3_training.js';
import { PilotTrainingStore, trainingEnvironment } from './gt3_training_store.js';
import { measureProgressiveTrial, pairedMetrics, policyChanges } from './gt3_progressive_trials.js';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: node scripts/diagnose_gt3_phase_2_0.js EVIDENCE_DIRECTORY');
const summary = JSON.parse(await readFile(join(directory, 'experiment.json'), 'utf8'));
const environment = await trainingEnvironment();
assert.equal(environment.fingerprint, summary.fingerprint);

const diagnostics = [];
let incident, interactions;
for (const recorded of summary.results) {
  const { pilotId } = recorded;
  const store = new PilotTrainingStore(join(directory, 'store'), pilotId, environment.fingerprint);
  const record = await store.experiment(recorded.experimentId);
  assert.equal(record.sha256, recorded.sha256);
  const data = record.data;
  const base = data.reference.policy;
  const replay = (oldRuns, policy) => oldRuns.map(old => {
    const run = measureProgressiveTrial(old.scenario, pilotId, policy);
    assert.equal(run.simulationHash, old.simulationHash);
    return run;
  });
  const trainingBase = replay(data.training.reference, base);
  const validationBase = replay(data.validation.reference, base);
  const evaluate = (reference, candidates) => candidates.map(({ id, policy, runs, comparison, packComparison }) => {
    const measured = replay(runs, policy);
    return { id, changes: policyChanges(base, policy), comparison, packComparison: packComparison ?? null,
      paired: pairedMetrics(reference, measured), measured };
  });
  diagnostics.push({ pilotId, experimentSha256: record.sha256,
    training: { reference: trainingBase, candidates: evaluate(trainingBase, data.training.candidates) },
    validation: { reference: validationBase, candidates: evaluate(validationBase, data.validation.candidates) } });

  if (pilotId === 'senna') {
    const candidate = data.validation.candidates.find(entry => entry.packComparison.reason === 'safety');
    const trial = candidate.runs.find(run => run.contacts > 0);
    const reproduction = replay([trial], candidate.policy)[0];
    const contact = reproduction.firstFailure.contact;
    const slots = [...new Set([...contact.slots, reproduction.slot])];
    const capture = { slots, first: Math.max(1, contact.tick - 90), last: contact.tick + 10 };
    const reference = measureProgressiveTrial(trial.scenario, pilotId, base, capture);
    const challenger = measureProgressiveTrial(trial.scenario, pilotId, candidate.policy, capture);
    assert.equal(challenger.simulationHash, trial.simulationHash);
    assert.equal(reference.simulationHash, validationBase.find(run => run.scenario.count > 1).simulationHash);
    incident = { policyId: candidate.id, changes: policyChanges(base, candidate.policy), contact,
      gate: comparePack([reference], [challenger]), reference, challenger };
    interactions = trainingBase.filter(run => run.scenario.seed === 101).map(({ scenario }) => {
      const factorial = Array.from({ length: 8 }, (_, mask) => {
        const policy = { ...base, ...(mask & 1 && { offsets: candidate.policy.offsets }),
          ...(mask & 2 && { brakePreviewTicks: 1.25 }), ...(mask & 4 && { exitSpeedScale: 0.988 }) };
        return { mask, changes: policyChanges(base, policy), run: measureProgressiveTrial(scenario, pilotId, policy) };
      });
      const laps = factorial.map(entry => entry.run.flyingLapTicks[0]);
      const effect = mask => laps[mask] - laps[0];
      return { scenario, factorial, interactionTicks: {
        lineBrake: effect(3) - effect(1) - effect(2), lineExit: effect(5) - effect(1) - effect(4),
        brakeExit: effect(6) - effect(2) - effect(4), allVersusAdditive: effect(7) - effect(1) - effect(2) - effect(4)
      } };
    });
  }
}
console.log(JSON.stringify({ environment: environment.fingerprint, diagnostics, incident, interactions }, null, 2));

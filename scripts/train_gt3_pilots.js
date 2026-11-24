import { PilotTrainingStore, trainingEnvironment, trainingRecord } from './gt3_training_store.js';
import { executeExperiment, trainingPlan } from './gt3_training.js';

async function main(args) {
  const options = {};
  for (const arg of args) {
    const match = /^--(store|pilots|seed|candidates|replay)=(.+)$/.exec(arg);
    if (!match || Object.hasOwn(options, match[1])) throw new Error(`Invalid option: ${arg}`);
    options[match[1]] = match[2];
  }
  if (!options.store) throw new Error('Usage: npm run train:ai:gt3 -- --store=PATH [--pilots=senna,verstappen] [--seed=20261111] [--candidates=8]');
  const pilots = (options.pilots ?? 'senna,verstappen').split(',');
  if (pilots.length > 2 || new Set(pilots).size !== pilots.length
    || (options.replay && (!options.pilots || pilots.length !== 1 || options.seed || options.candidates))) {
    throw new Error('Use up to two distinct pilots, or one explicit pilot with --replay=EXPERIMENT_ID');
  }
  const environment = await trainingEnvironment();
  const results = [];
  for (const pilotId of pilots) {
    const store = new PilotTrainingStore(options.store, pilotId, environment.fingerprint);
    if (options.replay) {
      const stored = await store.experiment(options.replay);
      const { records } = await store.history();
      const reference = records.find(record => record.sha256 === stored.data.plan.reference);
      if (!reference) throw new Error('Experiment reference could not be recovered from champion history');
      const replay = trainingRecord(executeExperiment(stored.data.plan, environment, reference));
      if (stored.sha256 !== replay.sha256) throw new Error('Replay diverged from the recorded experiment');
      results.push({ pilotId, experimentId: stored.data.id, sha256: stored.sha256, replay: 'identical' });
      continue;
    }
    // Validate options before touching the champion store.
    const input = { pilotId, seed: Number(options.seed ?? 20261111), candidates: Number(options.candidates ?? 8),
      fingerprint: environment.fingerprint };
    trainingPlan({ ...input, reference: null });
    const { record, recovery } = await store.champion();
    if (recovery) throw new Error(`Recovered champion ${record.data.revision}; inspect ${recovery.file} before training`);
    const data = executeExperiment(trainingPlan({ ...input, reference: record.sha256 }), environment, record);
    const saved = await store.saveExperiment(data);
    const current = data.final.passed ? await store.promote(data.id) : record;
    results.push({
      pilotId, experimentId: data.id, sha256: saved.sha256, used: data.used,
      referenceRevision: record.data.revision, championRevision: current.data.revision,
      training: data.training.candidates.map(({ id, comparison }) => ({ id, ...comparison })),
      validation: data.validation.candidates.map(({ id, trainingPassed, comparison, packComparison }) =>
        ({ id, trainingPassed, solo: comparison, pack: packComparison })),
      selected: data.validation.selected?.id ?? null,
      holdout: { solo: data.final.soloComparison, pack: data.final.packComparison, passed: data.final.passed }
    });
  }
  console.log(JSON.stringify({ fingerprint: environment.fingerprint, results }, null, 2));
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

import { parseArgs } from 'node:util';
import { PilotTrainingStore, trainingRecord } from './gt3_training_store.js';
import { executeProgressive, progressiveEnvironment, progressivePlan } from './gt3_progressive_training.js';

const budgetOptions = {
  candidates: 'candidates', evaluations: 'evaluations', 'vehicle-ticks': 'vehicleTicks',
  'screen-seconds': 'screenSeconds', 'wall-seconds': 'wallSeconds', 'memory-mib': 'memoryMiB', 'record-kib': 'recordKiB'
};

function summary(data) {
  return {
    experimentId: data.id, used: data.used, restarts: data.training.restarts,
    candidates: data.training.candidates.map(({ number, id, elimination, stages, soloComparison, trainingPassed }) => ({
      number, id, elimination, reason: elimination === 'A' ? stages.A.reason : stages[elimination]?.gate.reason ?? null,
      gain: soloComparison?.gain ?? stages.C?.gate.gain ?? null, trainingPassed,
      evaluations: Object.values(stages).reduce((sum, stage) => sum + (stage.runs?.length ?? 0), 0),
      vehicleTicks: Object.values(stages).flatMap(stage => stage.runs ?? [])
        .reduce((sum, run) => sum + run.scenario.count * run.ticks, 0)
    })),
    validation: data.validation.candidates.map(({ id, trainingPassed, comparison, packComparison }) =>
      ({ id, trainingPassed, solo: comparison, pack: packComparison })),
    selected: data.validation.selected?.id ?? null,
    final: { passed: data.final.passed, solo: data.final.soloComparison, pack: data.final.packComparison }
  };
}

async function main(args) {
  const { values } = parseArgs({ args, options: Object.fromEntries(
    ['store', 'pilots', 'seed', 'strategy', 'replay', ...Object.keys(budgetOptions)].map(key => [key, { type: 'string' }])
  ) });
  if (!values.store) throw new Error('Usage: npm run train:ai:gt3:adaptive -- --store=PATH [--strategy=adaptive|structured] [--candidates=16]');
  const pilots = (values.pilots ?? 'senna,verstappen').split(',');
  if (pilots.length > 2 || new Set(pilots).size !== pilots.length || pilots.some(pilot => !pilot)) {
    throw new Error('Use one or two distinct pilots');
  }
  if (values.replay && (!values.pilots || pilots.length !== 1
    || Object.keys(values).some(key => !['store', 'pilots', 'replay'].includes(key)))) {
    throw new Error('Replay requires one explicit pilot and uses its archived plan');
  }
  const budget = Object.fromEntries(Object.entries(budgetOptions).filter(([key]) => Object.hasOwn(values, key))
    .map(([key, field]) => [field, Number(values[key])]));
  const strategy = values.strategy ?? 'adaptive';
  if (strategy === 'structured' && budget.candidates === undefined) budget.candidates = 8;
  const environment = await progressiveEnvironment();
  const { fingerprint, protocolFingerprint } = environment;
  const results = [];
  for (const pilotId of pilots) {
    const elapsedStart = process.hrtime.bigint();
    const cpuStart = process.cpuUsage();
    const cost = () => ({ elapsedSeconds: Number(process.hrtime.bigint() - elapsedStart) / 1e9,
      cpuSeconds: Object.values(process.cpuUsage(cpuStart)).reduce((a, b) => a + b, 0) / 1e6 });
    const store = new PilotTrainingStore(values.store, pilotId, fingerprint);
    if (values.replay) {
      const stored = await store.experiment(values.replay);
      const { records } = await store.history();
      const reference = records.find(record => record.sha256 === stored.data.plan.reference);
      if (!reference) throw new Error('Experiment reference not found in the champion chain');
      const replay = trainingRecord(executeProgressive(stored.data.plan, environment, reference));
      if (replay.sha256 !== stored.sha256) throw new Error('Progressive replay diverged');
      results.push({ pilotId, experimentId: stored.data.id, sha256: stored.sha256, replay: 'identical', cost: cost() });
      continue;
    }
    const input = { pilotId, seed: Number(values.seed ?? 20261111), strategy, fingerprint, protocolFingerprint, budget };
    progressivePlan({ ...input, reference: null });
    const { record, recovery } = await store.champion();
    if (recovery) throw new Error(`Inspect ${recovery.file} before resuming training from revision ${record.data.revision}`);
    const data = executeProgressive(progressivePlan({ ...input, reference: record.sha256 }), environment, record);
    const saved = await store.saveExperiment(data);
    const current = data.final.passed ? await store.promote(data.id) : record;
    results.push({ pilotId, ...summary(data), sha256: saved.sha256, reference: record.sha256,
      referenceRevision: record.data.revision, championRevision: current.data.revision, cost: cost() });
  }
  console.log(JSON.stringify({ fingerprint, protocolFingerprint, results }, null, 2));
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

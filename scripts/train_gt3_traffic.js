import { parseArgs } from 'node:util';
import { normalizeScope, scopedStore } from './gt3_policy_scope.js';
import { executeTrafficTraining, trafficEnvironment, trafficPlan } from './gt3_traffic_training.js';
import { trainingRecord } from './gt3_training_store.js';

async function main(args) {
  const { values } = parseArgs({ args, options: Object.fromEntries(
    ['store', 'pilots', 'seed', 'strategy', 'scope', 'candidates', 'replay'].map(name => [name, { type: 'string' }])
  ) });
  if (!values.store) throw new Error('Usage: npm run train:ai:gt3:traffic -- --store=PATH [--strategy=safety|adaptive-2.1] [--scope=general|16:dry]');
  const pilots = (values.pilots ?? 'senna,verstappen').split(',');
  if (pilots.length > 2 || new Set(pilots).size !== pilots.length || pilots.some(pilot => !pilot)) {
    throw new Error('Use one or two distinct pilots');
  }
  if (values.replay && (!values.pilots || pilots.length !== 1
    || Object.keys(values).some(key => !['store', 'pilots', 'replay', 'scope'].includes(key)))) {
    throw new Error('Replay requires one explicit pilot and its original scope');
  }
  const scope = normalizeScope(values.scope ?? 'general');
  const environment = await trafficEnvironment();
  const { fingerprint, trafficFingerprint } = environment;
  const results = [];
  for (const pilotId of pilots) {
    const start = process.hrtime.bigint();
    const cpu = process.cpuUsage();
    const cost = () => ({ wallSeconds: Number(process.hrtime.bigint() - start) / 1e9,
      cpuSeconds: Object.values(process.cpuUsage(cpu)).reduce((sum, value) => sum + value, 0) / 1e6 });
    const store = scopedStore(values.store, pilotId, fingerprint, scope);
    if (values.replay) {
      const stored = await store.experiment(values.replay);
      const reference = (await store.history()).records.find(row => row.sha256 === stored.data.plan.reference);
      if (!reference) throw new Error('Archived reference could not be recovered');
      const replay = trainingRecord(executeTrafficTraining(stored.data.plan, environment, reference));
      if (replay.sha256 !== stored.sha256) throw new Error('Traffic replay diverged');
      results.push({ pilotId, experimentId: stored.data.id, sha256: stored.sha256, replay: 'identical', cost: cost() });
      continue;
    }
    const input = { pilotId, scope, fingerprint, trafficFingerprint, seed: Number(values.seed ?? 20261111),
      strategy: values.strategy ?? 'safety', candidates: Number(values.candidates ?? 12) };
    trafficPlan({ ...input, reference: null });
    const { record, recovery } = await store.champion();
    if (recovery) throw new Error(`Champion chain recovery is needed at ${recovery.file}`);
    const data = executeTrafficTraining(trafficPlan({ ...input, reference: record.sha256 }), environment, record);
    const saved = await store.saveExperiment(data);
    const current = data.final.passed ? await store.promote(data.id) : record;
    results.push({
      pilotId, experimentId: data.id, sha256: saved.sha256, reference: record.sha256, scope,
      revision: current.data.revision, cost: cost(), used: data.used, sensitivity: data.training.sensitivity,
      candidates: data.training.candidates.map(row => ({ id: row.id, eliminated: row.eliminated,
        reason: row.eliminated ? row.stages[row.eliminated].gate.reason : null,
        soloGain: row.soloGain, trafficGain: row.trafficGain, trainingPassed: row.trainingPassed })),
      validation: data.validation.candidates.map(row => ({ id: row.id, trainingPassed: row.trainingPassed,
        solo: row.comparison, pack: row.packComparison, trafficGain: row.trafficGain })),
      selected: data.validation.selected?.id ?? null, finalPassed: data.final.passed
    });
  }
  console.log(JSON.stringify({ fingerprint, trafficFingerprint, results }, null, 2));
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

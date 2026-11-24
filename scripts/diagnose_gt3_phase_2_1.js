import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { measureProgressiveTrial, policyChanges } from './gt3_progressive_trials.js';
import { PilotTrainingStore, trainingEnvironment } from './gt3_training_store.js';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: node scripts/diagnose_gt3_phase_2_1.js EVIDENCE_DIRECTORY');
const { fingerprint } = await trainingEnvironment();
const prior = JSON.parse(await readFile(join(directory, 'adaptive-16.json'), 'utf8'));
assert.equal(prior.fingerprint, fingerprint);

async function loadPair(storeDir, pilot, id, candidatePrefix) {
  const store = new PilotTrainingStore(join(directory, storeDir), pilot, fingerprint);
  const record = await store.experiment(id);
  const data = record.data;
  const candidate = data.validation.candidates.find(row => row.id.startsWith(candidatePrefix));
  const rejected = candidate.runs.find(run => run.contacts > 0);
  const original = data.validation.reference.find(run => run.scenario.count > 1);
  const base = data.reference.policy;
  const probe = measureProgressiveTrial(rejected.scenario, pilot, candidate.policy);
  assert.equal(probe.simulationHash, rejected.simulationHash);
  const contact = probe.firstFailure.contact;
  const capture = { first: Math.max(1, contact.tick - 100), last: contact.tick + 20,
    slots: [...new Set([probe.slot, ...contact.slots])] };
  const champion = measureProgressiveTrial(rejected.scenario, pilot, base, capture);
  const challenger = measureProgressiveTrial(rejected.scenario, pilot, candidate.policy, capture);
  assert.equal(champion.simulationHash, original.simulationHash);
  assert.equal(challenger.simulationHash, probe.simulationHash);
  const changes = policyChanges(base, candidate.policy);
  const differences = [
    ...((changes.offsets?.length ?? 0) > 3 ? [['offsets', null]]
      : (changes.offsets ?? []).map(({ index }) => ['offsets', index])),
    ...Object.keys(changes).filter(field => field !== 'offsets').map(field => [field, null])
  ];
  const ablations = Array.from({ length: 2 ** differences.length }, (_, mask) => {
    const policy = structuredClone(base);
    for (const [i, [field, knot]] of differences.entries()) {
      if (!(mask & (1 << i))) continue;
      if (knot === null) policy[field] = candidate.policy[field];
      else policy[field][knot] = candidate.policy[field][knot];
    }
    return { mask, changes: policyChanges(base, policy), run: measureProgressiveTrial(rejected.scenario, pilot, policy) };
  });
  assert.equal(ablations.at(-1).run.simulationHash, probe.simulationHash);
  return { pilot, experiment: id, candidateId: candidate.id, contact, champion, challenger, changes, differences, ablations };
}

const verstappen = prior.results.find(row => row.pilotId === 'verstappen');
const old = JSON.parse(await readFile(join(directory, 'phase-2-0', 'experiment.json'), 'utf8'));
const senna = old.results.find(row => row.pilotId === 'senna');
console.log(JSON.stringify({
  verstappen: await loadPair('store-adaptive-16', 'verstappen', verstappen.experimentId, 'dfbe7029'),
  senna: await loadPair('phase-2-0/store', 'senna', senna.experimentId, '6587f448')
}, null, 2));

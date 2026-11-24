import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, open, readFile, readdir, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { stableSerialize } from '../src/ml/lineage/baselineManifest.js';
import { baselinePolicy, validatePilotPolicy } from '../src/ai/pilotPolicy.js';
import { pilotContext } from '../src/ai/pilotMemory.js';

export const TRAINING_STORE_VERSION = 1;
const MAX_RECORD_BYTES = 4 * 1024 * 1024;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const canonicalHash = value => sha256(stableSerialize(value));
const isHash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const sourceFiles = [
  'src/constants.js', 'src/car.js', 'src/game.js', 'src/track.js', 'src/f1Tracks.js', 'src/startingGrid.js',
  'src/aerodynamics.js', 'src/boost.js', 'src/raceSettings.js', 'src/brakingBoards.js', 'src/particles.js', 'src/ai.js',
  'src/ai/gt3Driver.js', 'src/ai/racePlanner.js', 'src/ai/pilotPolicy.js', 'src/ai/pilotMemory.js',
  'scripts/benchmark_gt3_bots.js', 'scripts/gt3_training_store.js', 'scripts/gt3_training.js'
];

export async function trainingEnvironment() {
  const source = Object.fromEntries(await Promise.all(sourceFiles.map(async file => {
    const bytes = await readFile(new URL('../' + file, import.meta.url));
    return [file, sha256(bytes)];
  })));
  const { physicsVersion, physicsFingerprint, trackGeometryVersion, driverVersion, carId } = pilotContext('', {});
  const environment = {
    physicsVersion, physicsFingerprint, trackGeometryVersion, driverVersion, carId,
    policyControllerVersion: 'gt3-phase2-policy-v1', node: process.versions.node, arch: process.arch,
    platform: process.platform, source
  };
  return { ...environment, fingerprint: canonicalHash(environment) };
}

export const trainingRecord = data => ({ version: TRAINING_STORE_VERSION, sha256: canonicalHash(data), data });

class InvalidTrainingRecord extends Error {}

async function readRecord(file) {
  const stream = await open(file, 'r');
  try {
    const { size } = await stream.stat();
    if (size > MAX_RECORD_BYTES) throw new InvalidTrainingRecord('Training record exceeds size limit');
    const bytes = await stream.readFile('utf8');
    let record;
    try { record = JSON.parse(bytes); } catch { throw new InvalidTrainingRecord('Invalid training JSON'); }
    if (!record?.data || record.version !== TRAINING_STORE_VERSION
      || record.sha256 !== canonicalHash(record.data) || bytes !== stableSerialize(record) + '\n') {
      throw new InvalidTrainingRecord('Training record integrity check failed');
    }
    return record;
  } finally {
    await stream.close();
  }
}

async function publishRecord(file, record) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  const body = stableSerialize(record) + '\n';
  if (Buffer.byteLength(body) > MAX_RECORD_BYTES) throw new Error('Training record exceeds size limit');
  const handle = await open(temporary, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(body);
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      // Publish a fully written file without replacing a concurrent writer.
      await link(temporary, file);
    } catch (error) {
      if (error.code !== 'EEXIST' || (await readRecord(file)).sha256 !== record.sha256) throw error;
    }
    return record;
  } finally {
    await unlink(temporary);
  }
}

export class PilotTrainingStore {
  constructor(root, pilotId, fingerprint) {
    validatePilotPolicy(baselinePolicy(pilotId), pilotId);
    if (!isHash(fingerprint)) throw new Error('Invalid training environment fingerprint');
    this.pilotId = pilotId;
    this.fingerprint = fingerprint;
    this.directory = resolve(root, pilotId, fingerprint);
  }

  file(name) { return join(this.directory, name); }

  async history() {
    let names;
    try { names = await readdir(this.directory); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return { records: [], recovery: null };
    }
    const revisions = names.map(name => /^champion-(0|[1-9]\d*)\.json$/.exec(name))
      .filter(Boolean).map(([, revision]) => Number(revision)).sort((a, b) => a - b);
    const records = [];
    for (const revision of revisions) {
      const name = `champion-${revision}.json`;
      try {
        const record = await readRecord(this.file(name));
        const { data } = record;
        const reference = records.at(-1)?.sha256 ?? null;
        if (data.kind !== 'offline-champion' || data.revision !== records.length || revision !== records.length
          || data.pilotId !== this.pilotId || data.fingerprint !== this.fingerprint || data.reference !== reference
          || (revision === 0 ? data.experimentId !== null || canonicalHash(data.policy) !== canonicalHash(baselinePolicy(this.pilotId))
            : !isHash(data.experimentId))) throw new InvalidTrainingRecord('Invalid champion chain');
        try { validatePilotPolicy(data.policy, this.pilotId); } catch (error) {
          throw new InvalidTrainingRecord(error.message);
        }
        if (revision > 0) {
          const approval = await this.approval(data.experimentId);
          if (approval.reference !== reference || approval.policyHash !== canonicalHash(data.policy)) {
            throw new InvalidTrainingRecord('Champion does not match its approval');
          }
        }
        records.push(record);
      } catch (error) {
        if (!(error instanceof InvalidTrainingRecord)) throw error;
        return { records, recovery: { file: name, reason: error.message } };
      }
    }
    return { records, recovery: null };
  }

  async champion() {
    const history = await this.history();
    const latest = history.records.at(-1);
    if (latest) return { record: latest, recovery: history.recovery };
    if (history.recovery) throw new Error(`Baseline champion needs recovery: ${history.recovery.file}`);
    await mkdir(this.directory, { recursive: true });
    const record = await publishRecord(this.file('champion-0.json'), trainingRecord({
      kind: 'offline-champion', revision: 0, pilotId: this.pilotId, fingerprint: this.fingerprint,
      policy: baselinePolicy(this.pilotId), reference: null, experimentId: null
    }));
    return { record, recovery: null };
  }

  async experiment(id) {
    if (!isHash(id)) throw new Error('Invalid experiment ID');
    const record = await readRecord(this.file(`experiment-${id}.json`));
    this.checkExperiment(record.data);
    if (record.data.id !== id) throw new InvalidTrainingRecord('Experiment filename does not match ID');
    return record;
  }

  checkExperiment(data) {
    if (data?.kind !== 'gt3-offline-experiment' || !isHash(data.id) || data.plan?.pilotId !== this.pilotId
      || data.plan.fingerprint !== this.fingerprint || canonicalHash(data.plan) !== data.id) {
      throw new InvalidTrainingRecord('Experiment identity or environment does not match');
    }
  }

  async saveExperiment(data) {
    this.checkExperiment(data);
    await mkdir(this.directory, { recursive: true });
    return publishRecord(this.file(`experiment-${data.id}.json`), trainingRecord(data));
  }

  async approval(experimentId) {
    let data;
    try { ({ data } = await this.experiment(experimentId)); } catch (error) {
      if (error.code === 'ENOENT') throw new InvalidTrainingRecord('Missing experiment evidence');
      throw error;
    }
    const selected = data.validation?.selected;
    const validated = data.validation?.candidates?.find(candidate => candidate.id === selected?.id);
    const policyHash = selected && canonicalHash(selected.policy);
    if (!selected || selected.id !== policyHash || !validated?.trainingPassed || !validated.comparison?.passed || !validated.packComparison?.passed
      || !data.final?.passed || !data.final.soloComparison?.passed || !data.final.packComparison?.passed
      || data.final.policyHash !== policyHash) {
      throw new InvalidTrainingRecord('Offline promotion requires independent validation and a passing final evaluation');
    }
    return { reference: data.plan.reference, policy: selected.policy, policyHash };
  }

  async promote(experimentId) {
    const approval = await this.approval(experimentId);
    const { record, recovery } = await this.champion();
    if (recovery) throw new Error(`Champion history needs recovery: ${recovery.file}`);
    if (record.data.experimentId === experimentId) return record;
    if (record.sha256 !== approval.reference) throw new Error('Champion changed during the experiment');
    const policy = validatePilotPolicy(approval.policy, this.pilotId);
    const revision = record.data.revision + 1;
    return publishRecord(this.file(`champion-${revision}.json`), trainingRecord({
      kind: 'offline-champion', revision, pilotId: this.pilotId, fingerprint: this.fingerprint,
      policy, reference: record.sha256, experimentId
    }));
  }
}

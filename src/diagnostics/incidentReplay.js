import { prepareLabCircuit } from '../lab/circuit.js';
import { PRECISION_STEERING } from '../lab/precisionSteering.js';
import { V2_SESSION_PHYSICS } from '../lab/quickRaceV2.js';
import { quickRaceReplayIdentity } from '../lab/quickRaceReplay.js';
import { browserReplayEnvironment } from '../lab/quickRaceReplayEnvironment.js';
import { replayDigest } from '../lab/replayContract.js';
import { createLabSession, LAB_TRACKS, labGrid, sanitizeCommand } from '../lab/session.js';
import { FINITE_TIMING_GATES } from '../lab/timingGates.js';
import { historicalReplayEnvironment } from './historicalReplayEnvironment.js';

const SCHEMA = 'quick-grid-v2-solo-incident/1';
const COUNTDOWN = 180;
const SEED = 17;
const MAX_TICKS = 360 * V2_SESSION_PHYSICS.tickHz;
const SHA256 = /^[a-f0-9]{64}$/;
const equal = async (a, b) => await replayDigest(a) === await replayDigest(b);

export function incidentConfig(trackId, wet, timingRevision) {
  if (!Object.values(LAB_TRACKS).includes(trackId) || typeof wet !== 'boolean') {
    throw Error('Circuito ou condição inválida.');
  }
  if (timingRevision !== undefined && timingRevision !== FINITE_TIMING_GATES) throw Error('Revisão de cronometragem inválida.');
  return { trackId, wet, seed: SEED, laps: 1, count: 1, human: true, steeringMode: 'precision',
    ...(timingRevision && { timingRevision }) };
}

function scenario(config) {
  return { descriptor: prepareLabCircuit(config.trackId).descriptor, entrants: labGrid(1, SEED) };
}

function identity(config, setup, environment) {
  return quickRaceReplayIdentity({ ...setup, ...environment,
    config: { ...config, countdownTicks: COUNTDOWN, steeringVersion: PRECISION_STEERING.version } });
}

export async function sealIncident({ config, environment, initialStateSha256, finalStateSha256, tick, snapshot, humanCommands, telemetry }) {
  // Hash the exported representation. Optional readout fields can be undefined in memory.
  const payload = JSON.parse(JSON.stringify({ schema: SCHEMA, config,
    identity: await identity(config, scenario(config), environment),
    initialStateSha256, finalStateSha256, tick, snapshot, humanCommands, telemetry, supportsTraining: false }));
  return { ...payload, integritySha256: await replayDigest(payload) };
}

export async function replayIncident(data, environment = browserReplayEnvironment) {
  if (data?.schema !== SCHEMA || data.supportsTraining !== false || !data.config ||
      !Number.isInteger(data.tick) || data.tick < 1 || data.tick > MAX_TICKS ||
      !SHA256.test(data.initialStateSha256) || !SHA256.test(data.finalStateSha256) ||
      !Array.isArray(data.humanCommands) || data.humanCommands[0]?.tick !== 0 || data.humanCommands.length > data.tick ||
      !Array.isArray(data.telemetry?.samples) || data.telemetry.samples.length !== Math.floor(data.tick / 6)) {
    throw Error('Formato de incidente incompatível.');
  }
  const { integritySha256, ...payload } = data;
  if (await replayDigest(payload) !== integritySha256) throw Error('Arquivo de incidente corrompido.');
  const { humanCommands: tape } = data;
  if (!tape.every((row, i) => row && Number.isInteger(row.tick) && row.tick >= 0 && row.tick < data.tick &&
      (i === 0 || row.tick > tape[i - 1].tick) && Object.entries(sanitizeCommand(row)).every(([key, value]) => row[key] === value))) {
    throw Error('Fita de comandos inválida.');
  }
  const config = incidentConfig(data.config.trackId, data.config.wet, data.config.timingRevision);
  const setup = scenario(config);
  const actual = await environment();
  const compatible = historicalReplayEnvironment(actual, data.identity?.context?.sourceSha256, Boolean(config.timingRevision));
  if (!await equal(config, data.config) || !await equal(await identity(config, setup, compatible), data.identity)) {
    throw Error('Incidente incompatível com este navegador ou com os arquivos da simulação.');
  }
  let index = 0;
  const session = createLabSession({ ...setup, wet: config.wet, laps: 1, countdownTicks: COUNTDOWN, humanId: '01',
    timingRevision: config.timingRevision,
    controlsAt(tick) {
      if (tape[index + 1]?.tick === tick) index++;
      return tape[index];
    }
  });
  try {
    if (await session.hash() !== data.initialStateSha256) throw Error('Estado inicial divergente.');
    while (session.countdown) session.step();
    const samples = [];
    for (let tick = 1; tick <= data.tick; tick++) {
      if (!session.step()) throw Error('Incidente terminou antes do tick gravado.');
      if (tick % 6 === 0) samples.push(session.telemetry());
      if (tick % 300 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    const recordedSamples = data.telemetry.samples.map(({ keyboard, inputOrigin, ...sample }) => sample);
    const hash = await session.hash();
    if (hash !== data.finalStateSha256 || !await equal(session.snapshot(), data.snapshot) || !await equal(samples, recordedSamples)) {
      throw Error('Estado final ou telemetria física divergente.');
    }
    return { tick: session.tick, hash, samples: samples.length };
  } finally {
    session.dispose();
  }
}

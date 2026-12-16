import { V3_IDENTITY, V3_PARAMETERS, V3_SURFACES } from './parameters.js';
import { createVehicle, stepVehicle } from './vehicle.js';

export async function experimentDigest(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function experimentIdentity(sourceSha256) {
  if (typeof sourceSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sourceSha256)) throw new Error('Invalid V3 source digest');
  const manifest = { ...V3_IDENTITY, sourceSha256, parameters:V3_PARAMETERS, surfaces:V3_SURFACES };
  return Object.freeze({ ...manifest, fingerprint:await experimentDigest(manifest) });
}

export async function runTape(tape, identity, { observe } = {}) {
  const expected = await experimentIdentity(identity.sourceSha256);
  if (tape.schema !== V3_IDENTITY.inputSchema || tape.fingerprint !== expected.fingerprint
    || identity.fingerprint !== expected.fingerprint || identity.supportsTraining !== false
    || tape.surface !== 'TARMAC' || typeof tape.wet !== 'boolean'
    || !Array.isArray(tape.commands)) throw new Error('Incompatible V3 tape');
  const state = createVehicle(tape.initial);
  for (const command of tape.commands) stepVehicle(state, command, { wet:tape.wet, substeps:tape.substeps, observe });
  return state;
}

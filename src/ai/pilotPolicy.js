import { NUM_CHECKPOINTS } from '../constants.js';

export const PILOT_POLICY_VERSION = 1;
export const PILOT_POLICY_LIMITS = Object.freeze({
  offsetMetres: Object.freeze([-0.75, 0.75]),
  brakePreviewTicks: Object.freeze([0, 3]),
  entrySpeedScale: Object.freeze([0.97, 1]),
  exitSpeedScale: Object.freeze([0.97, 1]),
  safetyMarginMetres: Object.freeze([0, 0.35])
});

export function baselinePolicy(pilotId) {
  return {
    version: PILOT_POLICY_VERSION, pilotId, offsets: Array(NUM_CHECKPOINTS).fill(0),
    brakePreviewTicks: 0, entrySpeedScale: 1, exitSpeedScale: 1, safetyMarginMetres: 0
  };
}

export function validatePilotPolicy(policy, pilotId) {
  if (typeof pilotId !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(pilotId) || !policy
    || policy.pilotId !== pilotId || policy.version !== PILOT_POLICY_VERSION) {
    throw new Error('Incompatible pilot policy identity or version');
  }
  const expected = Object.keys(baselinePolicy(pilotId)).sort();
  if (Object.keys(policy).sort().join(',') !== expected.join(',')) throw new Error('Invalid pilot policy fields');
  const inRange = (value, [min, max]) => Number.isFinite(value) && value >= min && value <= max;
  if (!Array.isArray(policy.offsets) || policy.offsets.length !== NUM_CHECKPOINTS
    || [...policy.offsets].some(offset => !inRange(offset, PILOT_POLICY_LIMITS.offsetMetres))) {
    throw new Error('Invalid pilot policy offsets');
  }
  for (const [field, limits] of Object.entries(PILOT_POLICY_LIMITS)) {
    if (field !== 'offsetMetres' && !inRange(policy[field], limits)) throw new Error(`Invalid pilot policy ${field}`);
  }
  return policy;
}

export function policyOffset(policy, distance, trackLength) {
  const coordinate = ((distance / trackLength % 1 + 1) % 1) * policy.offsets.length;
  const section = Math.floor(coordinate);
  const start = policy.offsets[section];
  return start + (policy.offsets[(section + 1) % policy.offsets.length] - start) * (coordinate - section);
}

import { join } from 'node:path';
import { validatePilotPolicy } from '../src/ai/pilotPolicy.js';
import { canonicalHash, PilotTrainingStore } from './gt3_training_store.js';

export function normalizeScope(scope) {
  if (scope === 'general' || (scope?.kind === 'general' && Object.keys(scope).length === 1)) return { kind: 'general' };
  const match = typeof scope === 'string' && /^(\d+):(dry|wet)$/.exec(scope);
  const context = match ? { kind: 'track-condition', trackId: Number(match[1]), condition: match[2] } : scope;
  if (context?.kind !== 'track-condition' || !Number.isInteger(context.trackId) || context.trackId < 1
    || !['dry', 'wet'].includes(context.condition) || Object.keys(context).length !== 3) {
    throw new Error('Use scope general or TRACK_ID:dry|wet');
  }
  return { kind: 'track-condition', trackId: context.trackId, condition: context.condition };
}

export function matchesScope(scope, scenario) {
  return scope.kind === 'general' || (scope.trackId === scenario.trackId && scope.condition === scenario.condition);
}

export function scopedPolicy(scope, fingerprint, pilotId, policy) {
  const data = { version: 1, scope: normalizeScope(scope), fingerprint, pilotId, policy: validatePilotPolicy(policy, pilotId) };
  return { ...data, id: canonicalHash(data) };
}

export function policyForScenario(record, { pilotId, fingerprint, scope, scenario }) {
  if (!record || record.pilotId !== pilotId || record.fingerprint !== fingerprint || record.version !== 1
    || canonicalHash(record.scope) !== canonicalHash(normalizeScope(scope))
    || record.id !== scopedPolicy(record.scope, fingerprint, pilotId, record.policy).id || !matchesScope(record.scope, scenario)) {
    throw new Error('Policy is incompatible with the pilot, simulator or scenario');
  }
  return record.policy;
}

export function scopedStore(root, pilotId, fingerprint, scope) {
  const normalized = normalizeScope(scope);
  const scopeHash = canonicalHash(normalized);
  class ScopedStore extends PilotTrainingStore {
    checkExperiment(data) {
      super.checkExperiment(data);
      if (normalized.kind === 'general' && data.plan.version < 3 && !data.plan.scope) return;
      if (data.plan.version !== 3 || !data.plan.scope || canonicalHash(normalizeScope(data.plan.scope)) !== scopeHash) {
        throw new Error('Experiment does not belong to the policy scope');
      }
    }
  }
  const directory = normalized.kind === 'general' ? root : join(root, 'scopes', scopeHash);
  return new ScopedStore(directory, pilotId, fingerprint);
}

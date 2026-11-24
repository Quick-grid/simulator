import { PILOT_POLICY_LIMITS, validatePilotPolicy } from '../src/ai/pilotPolicy.js';
import { AdaptiveGt3Search } from './gt3_adaptive_search.js';
import { canonicalHash } from './gt3_training_store.js';

const COORDINATED_FIELDS = new Set(['offsets', 'entrySpeedScale', 'exitSpeedScale']);
const STEP_FLOORS = { offsets: 0.025, brakePreviewTicks: 0.05, entrySpeedScale: 0.0005,
  exitSpeedScale: 0.0005, safetyMarginMetres: 0.01 };
const round = number => Number(number.toFixed(4));

export class SafetyGt3Search {
  constructor(champion, seed) {
    this.adaptive = new AdaptiveGt3Search(champion, seed);
    this.emitted = new Set();
    this.risk = Object.fromEntries(Object.keys(STEP_FLOORS).map(field => [field, { tested: 0, unsafe: 0 }]));
  }

  propose() {
    const candidate = this.adaptive.propose();
    if (!candidate) return null;
    const fields = [candidate.search.field];
    const policy = structuredClone(candidate.policy);
    let id = candidate.id;
    if (this.emitted.size % 3 === 2 && COORDINATED_FIELDS.has(fields[0])) {
      const secondary = fields[0] === 'exitSpeedScale' ? 'brakePreviewTicks' : 'exitSpeedScale';
      const step = secondary === 'brakePreviewTicks' ? 0.15 : -0.001;
      const [min, max] = PILOT_POLICY_LIMITS[secondary];
      policy[secondary] = round(Math.max(min, Math.min(max, policy[secondary] + step)));
      const coupledId = canonicalHash(policy);
      if (coupledId !== id && !this.adaptive.seen.has(coupledId)) {
        id = coupledId;
        fields.push(secondary);
        this.adaptive.seen.add(id);
      }
    }
    this.emitted.add(id);
    return { ...candidate, id, policy: validatePilotPolicy(fields.length === 1 ? candidate.policy : policy, policy.pilotId),
      search: { ...candidate.search, fields } };
  }

  observe(candidate, { score, qualified, unsafe }) {
    for (const field of candidate.search.fields) {
      this.risk[field].tested++;
      this.risk[field].unsafe += Number(unsafe);
    }
    const feedback = this.adaptive.observe(candidate, score, qualified);
    if (unsafe) {
      for (const field of candidate.search.fields) {
        this.adaptive.steps[field] = round(Math.max(STEP_FLOORS[field], this.adaptive.steps[field] * 0.55));
        this.adaptive.visits[field]++;
      }
    }
    return { ...feedback, nextStep: this.adaptive.steps[candidate.search.field],
      sensitivity: Object.fromEntries(candidate.search.fields.map(field => [field, { ...this.risk[field] }])) };
  }
}

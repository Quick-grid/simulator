import { PILOT_POLICY_LIMITS, validatePilotPolicy } from '../src/ai/pilotPolicy.js';
import { seededRandom } from './benchmark_gt3_bots.js';
import { canonicalHash } from './gt3_training_store.js';

const coordinates = Object.freeze({
  offsets: { initial: 0.12, min: 0.025, max: 0.20, limits: PILOT_POLICY_LIMITS.offsetMetres },
  brakePreviewTicks: { initial: 0.35, min: 0.05, max: 0.6, limits: PILOT_POLICY_LIMITS.brakePreviewTicks },
  entrySpeedScale: { initial: 0.004, min: 0.0005, max: 0.007, limits: PILOT_POLICY_LIMITS.entrySpeedScale },
  exitSpeedScale: { initial: 0.004, min: 0.0005, max: 0.007, limits: PILOT_POLICY_LIMITS.exitSpeedScale },
  safetyMarginMetres: { initial: 0.05, min: 0.01, max: 0.09, limits: PILOT_POLICY_LIMITS.safetyMarginMetres }
});
const fields = Object.keys(coordinates);
const MIN_LOCAL_GAIN = 0.00005;
const RESTART_AFTER = 6;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const round = value => Number(value.toFixed(4));

export class AdaptiveGt3Search {
  constructor(champion, seed) {
    validatePilotPolicy(champion, champion.pilotId);
    const pilotSeed = Number.parseInt(canonicalHash(champion.pilotId).slice(0, 8), 16);
    this.random = seededRandom(seed ^ pilotSeed);
    this.champion = { id: canonicalHash(champion), policy: champion, gain: 0 };
    this.anchor = this.champion;
    this.bestGain = 0;
    this.safe = [];
    this.seen = new Set([this.anchor.id]);
    this.visits = Object.fromEntries(fields.map(field => [field, 0]));
    this.steps = Object.fromEntries(fields.map(field => [field, coordinates[field].initial]));
    this.stagnation = 0;
    this.restarts = 0;
    this.index = 0;
    this.preferredField = null;
  }

  propose() {
    const rotation = Math.floor(this.random() * fields.length);
    const ranked = fields.slice(rotation).concat(fields.slice(0, rotation))
      .sort((a, b) => this.visits[a] - this.visits[b]);
    if (this.preferredField && this.index % 3 === 2) {
      ranked.unshift(...ranked.splice(ranked.indexOf(this.preferredField), 1));
    }
    for (let attempt = 0; attempt < 80; attempt++) {
      const field = ranked[attempt % ranked.length];
      const knot = field === 'offsets' ? Math.floor(this.random() * this.anchor.policy.offsets.length) : null;
      const value = knot === null ? this.anchor.policy[field] : this.anchor.policy.offsets[knot];
      const firstSign = this.random() < 0.5 ? -1 : 1;
      const step = this.steps[field];
      for (const direction of [firstSign, -firstSign]) {
        const changed = round(clamp(value + direction * step, ...coordinates[field].limits));
        if (changed === value) continue;
        const policy = structuredClone(this.anchor.policy);
        if (knot === null) policy[field] = changed;
        else policy.offsets[knot] = changed;
        const id = canonicalHash(policy);
        if (this.seen.has(id)) continue;
        this.seen.add(id);
        this.visits[field]++;
        this.index++;
        return { id, policy, search: { field, knot, from: value, to: changed, step,
          parent: this.anchor.id, restart: this.restarts } };
      }
    }
    return null;
  }

  observe(candidate, gain, qualified) {
    const { field } = candidate.search;
    const limits = coordinates[field];
    if (qualified) this.safe.push({ id: candidate.id, policy: candidate.policy, gain });
    const accepted = qualified && gain >= this.anchor.gain + MIN_LOCAL_GAIN;
    if (accepted) {
      this.anchor = { id: candidate.id, policy: candidate.policy, gain };
      this.preferredField = field;
    }
    const improved = accepted && gain >= this.bestGain + MIN_LOCAL_GAIN;
    if (improved) this.bestGain = gain;
    this.steps[field] = round(clamp(this.steps[field] * (accepted ? 1.15 : 0.72), limits.min, limits.max));
    this.stagnation = improved ? 0 : this.stagnation + 1;
    let restarted = false;
    if (this.stagnation >= RESTART_AFTER) {
      const alternatives = this.safe.filter(row => row.id !== this.anchor.id && row.gain > 0)
        .sort((a, b) => b.gain - a.gain || (a.id < b.id ? -1 : 1));
      this.anchor = this.restarts % 2 === 0 && alternatives.length ? alternatives[0] : this.champion;
      for (const coordinate of fields) this.steps[coordinate] = round(coordinates[coordinate].initial * 0.75);
      this.stagnation = 0;
      this.restarts++;
      this.preferredField = null;
      restarted = true;
    }
    return { accepted, improved, restarted, nextAnchor: this.anchor.id, nextStep: this.steps[field] };
  }
}

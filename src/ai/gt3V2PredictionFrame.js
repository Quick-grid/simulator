import { clamp } from '../physics/v2Forces.js';
import { availableV2Acceleration } from './gt3V2Racecraft.js';

export const PREDICTION_STEP_S = 0.2;
export const PREDICTION_STEPS = 60;

// A frame belongs to one immutable beginning-of-tick observation. It never survives a physics tick.
export class V2PredictionFrame {
  constructor(route, field, parameters, tick, measure) {
    this.route = route;
    this.field = new Map(field.map(row => [row.id, Object.freeze(row)]));
    this.parameters = parameters;
    this.tick = tick;
    this.instrumented = Boolean(measure);
    this.measure = measure ?? ((_name, run) => run());
    this.paths = new Map();
    this.hits = 0;
    this.misses = 0;
  }

  path(observation, brakeMps2, capMps, own = false) {
    const key = `${observation.id}:${brakeMps2}:${capMps}:${own}`;
    const cached = this.paths.get(key);
    if (cached) { this.hits++; return cached; }
    this.misses++;
    const row = this.field.get(observation.id) ?? observation;
    const initial = { sM: row.sM, speedMps: Math.max(0, row.alongMps), axMps2: 0,
      center: this.route.sample(row.sM), curvature: this.route.curvature(row.sM) };
    const path = { row, brakeMps2, capMps, own, samples: [initial], acceleration: own
      ? availableV2Acceleration(row, this.parameters) : null };
    this.paths.set(key, path);
    return path;
  }

  sample(path, index) {
    if (index < path.samples.length) { this.hits++; return path.samples[index]; }
    return this.measure(path.own ? 'ownTrajectory' : 'opponentPrediction', () => {
      while (path.samples.length <= index) {
        const previous = path.samples.at(-1);
        const cap = Math.min(path.capMps, this.route.speedAt(previous.sM) * (path.row.paceScale ?? 1));
        let acceleration = path.acceleration;
        if (!path.own) acceleration = cap <= previous.speedMps ? 0 : Math.max(
          availableV2Acceleration({ speedMps: previous.speedMps, longMps: previous.speedMps, gear: path.row.gear }, this.parameters),
          clamp((path.row.axMps2 ?? 0) + 0.35, 0, 3.5));
        const speedMps = Math.max(0, previous.speedMps + clamp(cap - previous.speedMps,
          -path.brakeMps2 * PREDICTION_STEP_S, acceleration * PREDICTION_STEP_S));
        const sM = previous.sM + (previous.speedMps + speedMps) * 0.5 * PREDICTION_STEP_S;
        const center = this.route.sample(sM);
        path.samples.push({ sM, speedMps, axMps2: (speedMps - previous.speedMps) / PREDICTION_STEP_S,
          centerTravelM: Math.hypot(center.xM - previous.center.xM, center.yM - previous.center.yM),
          center, cos: Math.cos(center.angle), sin: Math.sin(center.angle), curvature: this.route.curvature(sM) });
      }
      return path.samples[index];
    });
  }
}

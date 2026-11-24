import { Car } from '../src/car.js';
import { BOT_CONFIGS } from '../src/constants.js';
import { runOfflineTrial } from './benchmark_gt3_bots.js';

class NonFiniteTrial extends Error {}

export function measureProgressiveTrial(scenario, pilotId, policy, capture = null) {
  const rosterSlot = BOT_CONFIGS.findIndex(bot => bot.pilotId === pilotId);
  if (rosterSlot < 0) throw new Error('Unknown Quick-grid pilot');
  if (capture && (capture.first < 1 || capture.last < capture.first || capture.last - capture.first > 120)) {
    throw new Error('Diagnostic capture must span at most 121 ticks');
  }
  const slot = rosterSlot % scenario.count;
  let tick = 0, samples = 0, followingTicks = 0, trafficTicks = 0, trafficSpeed = 0;
  let speed = 0, target = 0, brake = 0, throttle = 0, steer = 0, offset = 0;
  const frames = [];
  const original = Car.prototype.update;
  // The synchronous benchmark already captures the planner's actual decision.
  // Extend that observer for this offline run and restore it even on failure.
  Car.prototype.update = function (...args) {
    if (this.gridSlot === 0) tick++;
    const captured = capture && tick >= capture.first && tick <= capture.last && capture.slots.includes(this.gridSlot);
    const observed = this.gridSlot === slot || captured;
    const brain = this.brain;
    const prior = brain?.raceTrace;
    let trace;
    if (observed && brain) brain.raceTrace = value => { trace = value; prior?.(value); };
    try {
      const result = original.apply(this, args);
      if (![this.x, this.y, this.vx, this.vy, this.angle, this.lastSteerInput,
        this.lastBrakeInput, this.lastThrottleInput, trace?.targetSpeed].every(value => value === undefined || Number.isFinite(value))) {
        throw new NonFiniteTrial(`Non-finite state at tick ${tick}, slot ${this.gridSlot}`);
      }
      if (trace && this.gridSlot === slot) {
        samples++;
        followingTicks += Number(trace.action === 'follow');
        if (trace.leader && (trace.limit === 'traffic-pace' || trace.limit === 'traffic-stop')) {
          trafficTicks++;
          trafficSpeed += trace.speed;
        }
        speed += trace.speed;
        target += trace.targetSpeed;
        brake += this.lastBrakeInput;
        throttle += this.lastThrottleInput;
        steer += Math.abs(this.lastSteerInput);
        offset += this.currentLaneOffset;
      }
      if (captured) {
        frames.push({
          tick, slot: this.gridSlot, lap: this.currentLap, surface: this.currentSurface,
          before: trace ? { s: trace.position.s, d: trace.position.d, x: trace.position.x, y: trace.position.y,
            speed: trace.speed, heading: trace.position.angle } : null,
          after: { x: this.x, y: this.y, vx: this.vx, vy: this.vy, heading: this.angle },
          controls: { brake: this.lastBrakeInput ?? 0, throttle: this.lastThrottleInput ?? 0, steer: this.lastSteerInput ?? 0 },
          tactical: trace ? {
            action: trace.action, blockReason: trace.blockReason, target: trace.targetSpeed, envelope: trace.envelopeSpeed,
            limit: trace.limit, plannedOffset: this.targetOffset, leader: trace.leader ?? null,
            opponents: trace.opponents.filter(other => capture.slots.includes(other.order)).map(other => ({
              slot: other.order, gap: other.gap, d: other.d, speed: other.speed
            })),
            proposals: trace.proposals
          } : null
        });
      }
      return result;
    } finally {
      if (observed && brain) brain.raceTrace = prior;
    }
  };

  let result;
  try {
    result = runOfflineTrial(scenario, pilotId, policy, slot);
  } catch (error) {
    if (!(error instanceof NonFiniteTrial)) throw error;
    return { scenario, slot, ticks: tick, invalid: error.message };
  } finally {
    Car.prototype.update = original;
  }
  const car = result.bots[slot];
  return {
    scenario, slot, ticks: result.ticks, simulationHash: result.simulationHash, finish: car.finish,
    lapTicks: car.lapTicks, flyingLapTicks: car.lapTicks.slice(1),
    flyingSectors: car.sectorTicks.filter(sector => sector.lap > 1 && sector.lap <= car.lapTicks.length),
    progressMetres: car.raceMetres, drivenMetres: car.metresDriven,
    medianPackProgressMetres: result.medianRaceDistanceMetres, minPackProgressMetres: result.minRaceDistanceMetres,
    blockedTicks: car.blockedTicks, longestBlockTicks: car.longestBlockTicks,
    longestPackBlockTicks: Math.max(...result.bots.map(bot => bot.longestBlockTicks)),
    stoppedTicks: car.stoppedTicks, passes: car.completed, aborted: car.aborted,
    offTicks: result.offTicks, contacts: result.contacts, overlapTicks: result.contactTicks,
    maxClosingMps: result.maxClosingMps, maxPenetrationMetres: result.maxPenetrationMetres,
    firstFailure: result.firstFailure, dnf: scenario.count === 1 ? !car.finish : null,
    unfinished: result.bots.filter(bot => !bot.finish).length, followingTicks, trafficTicks,
    trafficSpeedMps: trafficTicks ? trafficSpeed / trafficTicks : null,
    controls: { samples, speedMps: speed / samples, targetMps: target / samples, brake: brake / samples,
      throttle: throttle / samples, absoluteSteer: steer / samples, offsetMetres: offset / samples },
    ...(capture && { frames })
  };
}

export function policyChanges(reference, policy) {
  const round = value => Number(value.toFixed(4));
  const changes = Object.fromEntries(['brakePreviewTicks', 'entrySpeedScale', 'exitSpeedScale', 'safetyMarginMetres']
    .filter(field => reference[field] !== policy[field]).map(field => [field, round(policy[field] - reference[field])]));
  const offsets = policy.offsets.flatMap((value, index) => value === reference.offsets[index] ? []
    : [{ index, metres: round(value - reference.offsets[index]) }]);
  return offsets.length ? { ...changes, offsets } : changes;
}

export function pairedMetrics(reference, challenger) {
  return challenger.map((run, i) => {
    const base = reference[i];
    const paired = { scenario: run.scenario };
    if (run.invalid || base.invalid) return { ...paired, invalid: true };
    const lapDeltaTicks = run.flyingLapTicks.map((ticks, lap) => ticks - base.flyingLapTicks[lap]);
    const baselineSectors = new Map(base.flyingSectors.map(sector => [`${sector.lap}/${sector.checkpoint}`, sector.ticks]));
    const sectors = run.flyingSectors.flatMap(({ lap, checkpoint, ticks }) => {
      const previous = baselineSectors.get(`${lap}/${checkpoint}`);
      return previous === undefined ? [] : [{ lap, checkpoint, deltaTicks: ticks - previous }];
    });
    return { ...paired, lapDeltaTicks: lapDeltaTicks.filter(Number.isFinite), sectors,
      progressDeltaMetres: run.progressMetres - base.progressMetres,
      followingDeltaTicks: run.followingTicks - base.followingTicks,
      trafficPaceDeltaMps: run.trafficSpeedMps === null || base.trafficSpeedMps === null
        ? null : run.trafficSpeedMps - base.trafficSpeedMps };
  });
}

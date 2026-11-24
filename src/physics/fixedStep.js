import { PHYSICS_TICK_HZ } from './v2Parameters.js';

export function fixedStepRunner(step) {
  let tick = 0;
  let lastTime = 0;
  return {
    get tick() { return tick; },
    advanceTo(elapsedSeconds, controlsAt) {
      if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < lastTime) throw new Error('Physics time must be monotonic');
      const targetTick = Math.floor(elapsedSeconds * PHYSICS_TICK_HZ + 1e-8);
      if (!Number.isSafeInteger(targetTick)) throw new Error('Invalid physics time');
      lastTime = elapsedSeconds;
      while (tick < targetTick) {
        step(controlsAt(tick / PHYSICS_TICK_HZ, tick));
        tick++;
      }
      return tick;
    }
  };
}

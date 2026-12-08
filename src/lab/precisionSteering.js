import { clamp } from '../physics/v2Forces.js';
import { GT3_V2, PHYSICS_TICK_HZ } from '../physics/v2Parameters.js';
import { countersteerLimitRad, keyboardSteerLimitRad } from './steering.js';

export const PRECISION_STEERING = Object.freeze({
  version: '3.7.1-keyboard-precision-1',
  onsetSeconds: 0.05,
  highSpeedInitialFraction: 0.75,
  blendStartMps: 11,
  blendEndMps: 23,
  requestRateRadS: GT3_V2.steerRateRadS
});

export function createPrecisionSteering() {
  const settings = PRECISION_STEERING;
  const maxChange = settings.requestRateRadS / PHYSICS_TICK_HZ;
  let angle = 0;
  let previousDirection = 0;
  let lastTick = -1;
  let pressTick = 0;
  let status = { countersteer: false, limitRad: GT3_V2.maxSteerRad, targetRad: 0 };

  return {
    reset() {
      angle = 0;
      previousDirection = 0;
      lastTick = -1;
      pressTick = 0;
      status = { countersteer: false, limitRad: GT3_V2.maxSteerRad, targetRad: 0 };
    },
    at(tick, digital, { speedMps = 0, wet = false, frontFlowRad = 0, yawRateRadS = 0 } = {}) {
      if (!Number.isInteger(tick) || tick < 0 || ![-1, 0, 1].includes(digital)) {
        throw Error('Invalid precision steering sample');
      }
      if (tick < lastTick) throw Error('Precision steering tick moved backwards');
      if (tick === lastTick) return angle / GT3_V2.maxSteerRad;

      if (digital !== previousDirection) pressTick = tick;
      const speed = Number.isFinite(speedMps) ? Math.abs(speedMps) : 0;
      const speedBlend = clamp((speed - settings.blendStartMps)
        / (settings.blendEndMps - settings.blendStartMps), 0, 1);
      const hold = clamp((tick - pressTick) / PHYSICS_TICK_HZ / settings.onsetSeconds, 0, 1);
      const gain = 1 - speedBlend * (1 - settings.highSpeedInitialFraction) * (1 - hold);
      const baseLimit = keyboardSteerLimitRad(speed, wet);
      const limitRad = countersteerLimitRad(digital, frontFlowRad, yawRateRadS, baseLimit);
      const countersteer = limitRad > baseLimit;
      // An intentional countersteer bypasses the tap attenuation. Release has
      // a zero target immediately. The requested and physical racks remain rate limited.
      const targetRad = digital * (countersteer ? limitRad : baseLimit * gain);
      angle += clamp(targetRad - angle, -maxChange, maxChange);
      status = { countersteer, limitRad, targetRad };
      lastTick = tick;
      previousDirection = digital;
      return angle / GT3_V2.maxSteerRad;
    },
    get status() { return { ...status }; }
  };
}

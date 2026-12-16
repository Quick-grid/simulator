import { v2WheelLocations } from '../src/physics/v2Vehicle.js';

// Sample the real material law at a predicted midpoint. The force update
// itself still uses the historical state and the original substep duration.
export function sampleMidpointWheelSurfaces(track, car, dt) {
  const half = dt / 2;
  const predicted = {
    xM: car.xM + half * car.vxMps,
    yM: car.yM + half * car.vyMps,
    yawRad: car.yawRad + half * car.yawRateRadS
  };
  return v2WheelLocations(predicted).map(track.sample);
}

export const prototype = Object.freeze({
  id: '3.9.9-midpoint-wheel-surface',
  supportsTraining: false,
  sample: sampleMidpointWheelSurfaces
});

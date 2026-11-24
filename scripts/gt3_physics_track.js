import { state } from '../src/game.js';
import { generateTrackPath } from '../src/track.js';
import { sampleTrackDistance } from '../src/brakingBoards.js';
import { GT3_V2 } from '../src/physics/v2Parameters.js';
import { clamp } from '../src/physics/v2Forces.js';

export const MONZA_ID = 16;
const angleDelta = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export function headlessTrack(trackId) {
  const previous = { ...state };
  try {
    generateTrackPath(trackId);
    if (state.selectedTrackData.id !== trackId) throw new Error('Unknown headless track');
    return {
      path: state.trackPath, lengthM: state.totalTrackLength, widthM: state.selectedTrackData.trackWidth,
      trackData: state.selectedTrackData, waypoints: state.rawWaypoints
    };
  } finally {
    Object.assign(state, previous);
  }
}

export const monzaTrack = () => headlessTrack(MONZA_ID);

export function projectOnTrack(track, position, hint = 0) {
  const { path } = track;
  let closest;
  const scan = (start, count) => {
    for (let offset = 0; offset < count; offset++) {
      const index = (start + offset + path.length) % path.length;
      const a = path[index], b = path[(index + 1) % path.length];
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = clamp(((position.xM - a.x) * dx + (position.yM - a.y) * dy) / (dx ** 2 + dy ** 2), 0, 1);
      const rx = position.xM - (a.x + t * dx), ry = position.yM - (a.y + t * dy);
      const squared = rx ** 2 + ry ** 2;
      if (!closest || squared < closest.squared) closest = { index, squared,
        sM: a.cumulativeDistance + t * a.segmentLength, lateralM: (-dy * rx + dx * ry) / a.segmentLength };
    }
  };
  scan(hint - 28, 57);
  if (closest.squared > 45 ** 2) scan(0, path.length);
  return closest;
}

export function surfaceAt(track, projection) {
  const distance = Math.sqrt(projection.squared), half = track.widthM / 2;
  if (distance <= half) return 'TARMAC';
  if (distance <= half + 2) return 'KERB';
  return distance <= half + 6 ? 'RUNOFF' : 'GRAVEL';
}

export function monzaTestDriver(track, { maxSpeedMps = 43, lateralMps2 = 4.8, brakeMps2 = 5.2 } = {}) {
  const { path } = track;
  const speedProfile = path.map(point => {
    const before = sampleTrackDistance(path, point.cumulativeDistance - 7);
    const after = sampleTrackDistance(path, point.cumulativeDistance + 7);
    const curvature = Math.abs(angleDelta(after.angle - before.angle)) / 14;
    return Math.min(maxSpeedMps, Math.sqrt(lateralMps2 / Math.max(curvature, 0.001)));
  });
  // Back-propagate a conservative braking envelope, including across the start line.
  for (let i = 2 * path.length - 1; i >= 0; i--) {
    const index = i % path.length;
    const exit = speedProfile[(index + 1) % path.length];
    speedProfile[index] = Math.min(speedProfile[index], Math.sqrt(exit ** 2 + 2 * brakeMps2 * path[index].segmentLength));
  }
  return (vehicle, projection) => {
    const speed = Math.hypot(vehicle.vxMps, vehicle.vyMps);
    const previewM = clamp(3.5 + speed * 0.32, 4, 17);
    const target = sampleTrackDistance(path, projection.sM + previewM);
    const dx = target.x - vehicle.xM, dy = target.y - vehicle.yM;
    const heading = speed > 2 ? Math.atan2(vehicle.vyMps, vehicle.vxMps) : vehicle.yawRad;
    const slip = angleDelta(heading - vehicle.yawRad);
    const error = angleDelta(Math.atan2(dy, dx) - heading);
    const curvature = 2 * Math.sin(error) / Math.max(2, Math.hypot(dx, dy));
    const yawError = speed * curvature - vehicle.yawRateRadS;
    const wheelAngle = Math.atan((GT3_V2.cgToFrontM + GT3_V2.cgToRearM) * curvature) + 0.65 * slip + 0.16 * yawError;
    const steer = clamp(wheelAngle / GT3_V2.maxSteerRad, -1, 1);
    const speedError = speedProfile[projection.index] - speed;
    return { steer, throttle: clamp(0.075 + speedError * 0.16, 0, 1), brake: clamp((-speedError - 0.4) * 0.26, 0, 1) };
  };
}

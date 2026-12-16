import { createV2Calibration, ENGINE_POWER_ANCHOR_W, peakCrankPower } from '../physics/v2Calibration.js';
import { GT3_V2 } from '../physics/v2Parameters.js';

export const RECALIBRATION_PROBE = Object.freeze({
  id: '3.9.7-gt3-tc-078',
  calibrationSha256: 'f449459096f4da8fc49ace80e75ee32039cb87f5709f8d75eb6d3661c179786d',
  supportsTraining: false,
  calibration: createV2Calibration({
    torqueScale: ENGINE_POWER_ANCHOR_W / peakCrankPower(GT3_V2).watts,
    tcSlip: 0.078
  })
});

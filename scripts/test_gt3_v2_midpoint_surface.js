import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleMidpointWheelSurfaces, prototype } from './gt3_v2_midpoint_surface.js';
import { v2WheelLocations } from '../src/physics/v2Vehicle.js';
import { createV2TrackGeometry } from '../src/physics/v2TrackGeometry.js';

test('midpoint sampling predicts translation and yaw without changing the integrated state', () => {
  const car = { xM: 1, yM: 2, yawRad: 0.1, vxMps: 24, vyMps: -4, yawRateRadS: 0.8 };
  const result = sampleMidpointWheelSurfaces({ sample: point => point }, car, 0.01);
  assert.deepEqual(result, v2WheelLocations({ xM: 1.12, yM: 1.98, yawRad: 0.10400000000000001 }));
  assert.equal(car.xM, 1);
  assert.equal(car.yawRad, 0.1);
  assert.equal(prototype.supportsTraining, false);
});

test('midpoint sampling retains the original materials and permits split exposure by wheel', () => {
  const track = createV2TrackGeometry({ id:'strip', points:[{ xM:-100, yM:0 }, { xM:100, yM:0 }],
    closed:false, leftM:6, rightM:6, bands:[{ material:'KERB', widthM:1.6 }] });
  const car = { xM:0, yM:6, yawRad:0, vxMps:20, vyMps:0, yawRateRadS:0 };
  const start = v2WheelLocations(car).map(track.sample);
  const mid = sampleMidpointWheelSurfaces(track,car,1/480);
  assert.deepEqual(mid,start);
  assert.deepEqual(mid.map(row => row.id),['KERB','TARMAC','KERB','TARMAC']);
});

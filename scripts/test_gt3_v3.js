import assert from 'node:assert/strict';
import { test } from 'node:test';
import { V3_IDENTITY, V3_PARAMETERS as p, V3_SURFACES as surfaces } from '../src/physics/v3/parameters.js';
import { createVehicle, kineticEnergy, normalLoads, stepVehicle } from '../src/physics/v3/vehicle.js';
import { solveContact } from '../src/physics/v3/tire.js';
import { experimentIdentity, runTape } from '../src/physics/v3/experiment.js';

const neutral = { steer:0, throttle:0, brake:0 };
test('rest and normal load budget', () => {
  const state = createVehicle();
  for (let i = 0; i < 60; i++) stepVehicle(state, neutral);
  assert.deepEqual(state, { ...createVehicle(), tick:60 });
  for (const x of [-40,0,40]) for (const y of [-40,0,40]) {
    const loads = normalLoads(x,y,3000);
    assert(loads.every(n => n >= 0));
    assert(Math.abs(loads.reduce((a,b) => a+b) - p.massKg * p.gravityMps2 - 3000) < 1e-8);
  }
});

test('contact is continuous through reversal and limited at large combined slip', () => {
  const solve = (u,v,loadN = 3200) => solveContact({ u, v, loadN, omega:0, leverLong:0.8, leverLat:1.2,
    material:surfaces.TARMAC, wet:false, dt:1/240 });
  const near = solve(0,1e-8), opposite = solve(0,-1e-8);
  assert(Math.abs(near.jy) < 1e-6 && near.jy < 0 && opposite.jy > 0);
  assert.equal(near.jy, -opposite.jy);
  const sliding = solve(15,1000);
  assert(sliding.utilization <= 1 && sliding.utilization > 0.99);
  assert.equal(solve(5,5,0).jx,0);
});

test('four contacts are dissipative and close the momentum budget under split grip', () => {
  for (const wet of [false,true]) for (const substeps of [1,4,8,32]) {
    const state = createVehicle({ forward:0.8, lateral:1.2, yawRate:0.7 });
    let energy = kineticEnergy(state);
    const observe = o => {
      assert(o.contacts.every(t => t.utilization <= 1+1e-12));
      assert(o.energyAfter - o.contactEnergyBefore <= 1e-7);
      assert(o.energyAfter - o.energyBefore <= 1e-7);
      assert(Math.abs(o.totalJx - p.massKg * (state.vx - o.vxBefore)) <= 1e-8);
      assert(Math.abs(o.totalJy - p.massKg * (state.vy - o.vyBefore)) <= 1e-8);
      assert(Math.abs(o.yawImpulse - p.yawInertiaKgM2 * (state.yawRate - o.yawRateBefore)) <= 1e-8);
    };
    for (let i = 0; i < 90; i++) {
      stepVehicle(state,{ ...neutral, steer:Math.sin(i/12)*0.5 },{ wet, substeps,
        sample:(_x,y) => y > 0 ? surfaces.GRASS : surfaces.TARMAC, observe });
      assert(kineticEnergy(state) - energy <= 1e-7);
      energy = kineticEnergy(state);
    }
  }
});

test('replicated tape is exact and incompatible input lineage fails closed', async () => {
  const identity = await experimentIdentity('a'.repeat(64));
  const tape = { schema:V3_IDENTITY.inputSchema, fingerprint:identity.fingerprint, substeps:4, wet:true, surface:'TARMAC',
    initial:{ forward:20 }, commands:Array.from({ length:240 },(_,i) => ({ ...neutral, steer:i<120 ? 0.11 : -0.11 })) };
  assert.deepEqual(await runTape(tape,identity),await runTape(tape,identity));
  await assert.rejects(runTape({ ...tape, schema:'gt3-v2-browser-replay-1' },identity), /Incompatible/);
  await assert.rejects(runTape({ ...tape, surface:'KERB' },identity), /Incompatible/);
  await assert.rejects(runTape(tape,{ ...identity, sourceSha256:'b'.repeat(64) }), /Incompatible/);
});

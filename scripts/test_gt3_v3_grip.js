import assert from 'node:assert/strict';
import { test } from 'node:test';
import { solveContact } from '../src/physics/v3/tire.js';
import { normalLoads } from '../src/physics/v3/vehicle.js';
import { V3_PARAMETERS as p,V3_SURFACES as surfaces } from '../src/physics/v3/parameters.js';
import { gripReserve } from './gt3_v3_grip_reserve.js';

const solve=(variation={})=>solveContact({
  u:24,v:2,omega:79,leverLong:-0.835,leverLat:1.4,loadN:3200,
  material:surfaces.TARMAC,wet:false,dt:1/240,...variation
});

test('traction and braking share the lateral reserve and preserve mirror symmetry',()=>{
  const pure=solve({omega:24/p.wheelRadiusM,leverLong:0});
  const drive=solve({omega:110,leverLong:0}), brake=solve({omega:35,leverLong:0});
  assert(drive.jx>0&&brake.jx<0);
  assert(Math.abs(drive.jy)<Math.abs(pure.jy)&&Math.abs(brake.jy)<Math.abs(pure.jy));
  const a=solve(), b=solve({v:-2,leverLong:0.835});
  assert.equal(a.jx,b.jx);
  assert.equal(a.jy,-b.jy);
  assert(a.utilization<=1&&b.utilization<=1);
});

test('load follows the configured exponent and adverse materials lower the grip ceiling',()=>{
  assert(Math.abs(solve({loadN:6400}).capX/solve().capX-2**p.loadExponent)<1e-12);
  assert(solve({material:surfaces.KERB}).capY<solve().capY);
  assert(solve({material:surfaces.KERB,wet:true}).capX<solve({wet:true}).capX);
  const staticLoads=normalLoads(0,0,0);
  const accelerate=normalLoads(7,0,0), brake=normalLoads(-7,0,0), corner=normalLoads(0,8,2000);
  assert(accelerate[0]<staticLoads[0]&&accelerate[2]>staticLoads[2]);
  assert(brake[0]>staticLoads[0]&&brake[2]<staticLoads[2]);
  assert(corner[0]<corner[1]&&corner[2]<corner[3]);
  assert(Math.abs(corner.reduce((a,b)=>a+b)-p.massKg*p.gravityMps2-2000)<1e-8);
});

test('the diagnostic controller only reduces the requested pedals and does not steer',()=>{
  const create=gripReserve.create;
  const request={steer:0.12,throttle:0.82,brake:0.65}, state={vx:26,vy:0,omega:[74,74,74,74]};
  const wheel={capX:900,capY:1000,forceY:975};
  const obs={contacts:Array(4).fill(wheel)};
  const control=create(), fresh=create();
  assert.deepEqual(control(state,request),request);
  const applied=control(state,request,obs);
  assert.deepEqual(applied,fresh(state,request,obs));
  assert.equal(applied.steer,request.steer);
  assert(applied.throttle>=0&&applied.throttle<request.throttle);
  assert(applied.brake>=0&&applied.brake<request.brake);
  const next=control(state,request,{contacts:Array(4).fill({capX:4900,capY:4900,forceY:0})});
  assert(next.throttle-applied.throttle<=gripReserve.identity.releasePerTick+1e-12);
  assert(next.brake-applied.brake<=gripReserve.identity.releasePerTick+1e-12);
});

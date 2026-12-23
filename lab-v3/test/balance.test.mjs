import test from 'node:test';
import assert from 'node:assert/strict';
import {engine,drive,inertia} from '../drive.mjs';
import {createVehicle,stepVehicle} from '../vehicle.mjs';
import {V3_PARAMETERS as p} from '../../src/physics/v3/parameters.js';

test('shaft coupling, final drive and differential do not add rotational energy',()=>{
 const dt=1/240, J=p.wheelInertiaKgM2;
 let samples=0,worst=-Infinity;
 for(const gear of [-1,0,1,2,3,4,5,6])for(const n of [1250,4700,8100]){
  for(const speed of [0,8,24,44])for(const split of [-14,0,14]){
   const v=createVehicle({forward:gear<0?-speed:speed}),d=v.drive;
   d.gear=gear;d.engine=engine(n);d.clutch=1;v.omega[2]+=split;v.omega[3]-=split;
   const wheels=()=>J*(v.omega[2]**2+v.omega[3]**2)/2;
   const before=wheels(),w=d.engine.w;
   drive(v,{manual:true,brake:0,throttle:.5,shift:0},dt);
   const free=w+d.torque*dt/inertia;
   const delta=wheels()-before+inertia*(d.engine.w**2-free**2)/2;
   worst=Math.max(worst,delta);samples++;
   assert(delta<=1e-7);assert(Math.abs(d.engine.w-free+d.shaftNm*dt/inertia)<1e-10);
  }
 }
 console.log({samples,worst});
});

test('coupled launch converges with successively smaller timesteps',()=>{
 const positions=[2,4,8,16,32].map(substeps=>{
  const v=createVehicle();
  for(let t=0;t<120;t++)stepVehicle(v,{manual:true,throttle:.4,steer:0,brake:0,shift:0},{substeps});
  return v.x;
 });
 const error=positions.slice(0,-1).map(x=>Math.abs(x-positions.at(-1)));
 console.log({positions,error});
 assert(error.every((e,i)=>i===0||e<error[i-1]));
});

test('manual shift opens the clutch, synchronizes and reapplies torque progressively',()=>{
 const v=createVehicle({forward:21});v.drive.engine=engine(6600);v.drive.clutch=1;
 const request={manual:true,steer:0,throttle:.5,brake:0,shift:1};
 let last=0;
 for(let t=0;t<35;t++){
  stepVehicle(v,request);
  assert.equal(v.drive.gear,2);
  if(t<8)assert.equal(v.drive.shaftNm,0);
  assert(v.drive.clutch-last<=.101);
  assert(Math.abs(v.drive.shaftNm)<=620+1e-8);
  last=v.drive.clutch;
 }
 assert.equal(last,1);
});

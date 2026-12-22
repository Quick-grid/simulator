import test from 'node:test';
import assert from 'node:assert/strict';
import {torque,engine,drive,dyno,inertia,rpm,drivetrain} from '../drive.mjs';
import {createVehicle,stepVehicle,normalLoads} from '../vehicle.mjs';
import {V3_PARAMETERS as p} from '../../src/physics/v3/parameters.js';
import {point,project,sample,slowSample,length,width} from '../track.mjs';
import {car,advance,zero,contact} from '../race.mjs';
test('shaft power and torque envelope',()=>{
 assert.equal(torque(7200),508);assert.equal(torque(8400)*8400/rpm,416000);
 for(let n=1;n<=9250;n+=10)assert(torque(n)<=508&&torque(n)*n/rpm<=416000.0001);
});
function bench(rate){
 const e=engine(7400);let residual=0;
 for(let j=0;j<rate*3;j++){
  const x=dyno(e,[.42,.35,.52][Math.floor(j/rate)],[205,130,170][Math.floor(j/rate)],1/rate);
  residual+=Math.abs(x.delta-x.work);
 }
 return {residual,rpm:e.w*rpm};
}
test('independent bench energy, partial load, convergence and repeatability',()=>{
 const b=[240,480,960].map(bench);console.log(b);
 assert(b.every(q=>q.residual<1e-6));assert.deepEqual(b[0],bench(240));
 assert(Math.abs(b[2].rpm-b[1].rpm)<Math.abs(b[1].rpm-b[0].rpm));
});
test('idle, engine braking and limiter',()=>{
 const e=engine();dyno(e,0,0,.001);assert.equal(e.w*rpm,1200);
 for(let j=0;j<2400;j++)dyno(e,1,0,1/240);
 assert(e.w*rpm<=9300&&e.w*rpm>9000);
 for(let j=0;j<120;j++)dyno(e,0,0,1/240);
 assert(e.w*rpm<9000);
});
test('six gears, manual neutral and reverse, no overspeed downshift',()=>{
 const v=createVehicle(),move=shift=>stepVehicle(v,{manual:true,shift,steer:0,brake:0,throttle:0});
 move(-1);assert.equal(v.drive.gear,0);
 for(let i=0;i<12;i++)move(0);move(-1);assert.equal(v.drive.gear,-1);
 for(let i=0;i<120;i++)stepVehicle(v,{manual:true,shift:0,steer:0,throttle:.3,brake:0});
 assert(v.vx<0);
 const w=createVehicle({forward:60});w.drive.gear=4;
 drive(w,{manual:true,shift:-1,throttle:0,brake:0},1/240);
 assert.equal(w.drive.gear,4);
});
test('axle balance, passive lock and TC',()=>{
 const v=createVehicle({forward:15});v.omega[2]+=40;v.drive.engine=engine(7000);
 const before=v.omega.slice(),dt=1/240;
 drive(v,{throttle:1,brake:0},dt);
 const d=v.drive;
 assert(d.tc>0&&d.lockNm>0);
 assert(Math.abs((v.omega[2]+v.omega[3]-before[2]-before[3])*p.wheelInertiaKgM2-d.axleNm*dt)<1e-10);
 assert(Math.abs(d.axleNm-2.91*3.78*.94*d.shaftNm)<1e-8);
});
test('automatic up/down, finite dynamics and braking',()=>{
 const v=createVehicle(),gears=new Set();
 for(let j=0;j<2400;j++){
  stepVehicle(v,{throttle:1,brake:0,steer:0});gears.add(v.drive.gear);
  assert(Number.isFinite(v.vx)&&v.drive.rpm<9600);
 }
 console.log([...gears],v.vx);assert(gears.size>=5);
 for(let j=0;j<600;j++)stepVehicle(v,{throttle:0,brake:1,steer:0});
 assert.equal(v.drive.gear,1);
});
test('aero force quadratic, axle distribution and normal load',()=>{
 const q=n=>{let a;stepVehicle(createVehicle({forward:n}),{steer:0,throttle:0,brake:0},{substeps:1,observe:t=>a=t});return a};
 const a=q(20),b=q(40);assert.equal(b.dragN,4*a.dragN);assert.equal(b.downforceN,4*a.downforceN);
 const [f,,r]=normalLoads(0,0,b.downforceN);
 assert(Math.abs(2*(f+r)-p.massKg*p.gravityMps2-b.downforceN)<1e-9);
 assert(Math.abs(2*f-p.massKg*p.gravityMps2*p.staticFrontShare-b.downforceN*p.aeroFrontShare)<1e-9);
});
test('44k projections and material transitions vs original geometry',()=>{
 const counts={};
 for(let j=0;j<44000;j++){
  const a=[0,width-.25,width,width+.25,width+1.6,width+5,width+11,26,8,15,45][j%11];
  const {x,y}=point(length*((j*7919)%44000)/44000,(j%2?1:-1)*(a+Math.sin(j)*.27));
  const t=sample(x,y);counts[t.id]=(counts[t.id]||0)+1;
  assert.deepEqual(t,slowSample(x,y));assert.deepEqual(project(x,y),project(x,y,true));
 }
 console.log(counts);assert.equal(Object.keys(counts).length,5);
});
test('contact exchanges momentum and separates bodies',()=>{
 const a=car(0),b=car(1);Object.assign(a.v,{x:0,y:0,yaw:0,vx:10});Object.assign(b.v,{x:4,y:0,yaw:0});
 assert(contact(a,b));assert.equal(a.v.vx+b.v.vx,10);assert(b.v.vx>0&&a.v.vx<10);
});

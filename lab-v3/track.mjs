import {prepareLabCircuit} from '../src/lab/circuit.js';
import {createV2TrackGeometry} from '../src/physics/v2TrackGeometry.js';
export const descriptor=prepareLabCircuit(21).descriptor;
const ref=createV2TrackGeometry(descriptor);
export const points=descriptor.points,length=ref.lengthM,width=ref.leftM;
let distance=0;
const segments=points.map(({xM:x,yM:y},i)=>{
 const b=points[(i+1)%points.length],dx=b.xM-x,dy=b.yM-y,l=Math.hypot(dx,dy);
 const row={x,y,dx,dy,l,l2:l*l,s:distance,i,nx:-dy/l,ny:dx/l};
 distance+=l;return row;
});
export function point(s,offset=0){
 s=(s%length+length)%length;
 let a=0,b=segments.length;
 while(a+1<b){const m=(a+b)>>1;if(segments[m].s<=s)a=m;else b=m}
 const q=segments[a],t=(s-q.s)/q.l;
 return {x:q.x+q.dx*t+offset*q.nx,y:q.y+q.dy*t+offset*q.ny,yaw:Math.atan2(q.dy,q.dx)};
}
// A segment farther than d(center,road) + 2*cellRadius cannot win anywhere in the cell.
const size=4,grid=new Map();
function dist2(q,x,y){
 const u=x-q.x,v=y-q.y,t=Math.max(0,Math.min(1,(u*q.dx+v*q.dy)/q.l2));
 return (u-t*q.dx)**2+(v-t*q.dy)**2;
}
for(const q of segments){
 const ix=Math.floor(q.x/size),iy=Math.floor(q.y/size);
 for(let j=iy-7;j<=iy+7;j++)for(let i=ix-7;i<=ix+7;i++){
  const key=i*65536+j;
  if(!grid.has(key))grid.set(key,{x:(i+.5)*size,y:(j+.5)*size,best:Infinity,list:[]});
  const cell=grid.get(key),d=dist2(q,cell.x,cell.y);
  cell.best=Math.min(cell.best,d);cell.list.push(q);
 }
}
for(const [key,cell] of grid){
 const max=Math.sqrt(cell.best)+size*Math.SQRT2;
 if(max>26)grid.delete(key);
 else grid.set(key,cell.list.filter(q=>dist2(q,cell.x,cell.y)<=max*max+1e-9));
}
export function project(x,y,slow=false){
 const list=!slow&&grid.get(Math.floor(x/size)*65536+Math.floor(y/size));
 if(!list)return ref.project({xM:x,yM:y});
 let best=Infinity,q,t,rx,ry;
 for(let i=0;i<list.length;i++){
  const a=list[i],u=x-a.x,v=y-a.y,b=Math.min(1,Math.max(0,(u*a.dx+v*a.dy)/a.l2));
  const dx=u-b*a.dx,dy=v-b*a.dy,d=dx*dx+dy*dy;
  if(d<best){q=a;best=d;t=b;rx=dx;ry=dy}
 }
 let side=(x-q.x)*q.nx+(y-q.y)*q.ny;
 if(t===0||t===1){
  const z=segments[(q.i+(t===0?-1:1)+segments.length)%segments.length];
  side=rx*(q.nx+z.nx)+ry*(q.ny+z.ny);
 }
 const s=q.s+t*q.l;
 return {sM:s>=length?0:s,lateralM:(side<0?-1:1)*Math.sqrt(best),index:q.i,squared:best,angle:Math.atan2(q.dy,q.dx)};
}
function material(x,y){
 const a=ref.sample({xM:x,yM:y});
 return {id:a.id,longitudinal:a.frictionScale,lateral:a.frictionScale,wetScale:a.wetScale,rolling:a.rollingCoefficient};
}
const asphalt=material(points[0].xM,points[0].yM);
export function sample(x,y){
 const list=grid.get(Math.floor(x/size)*65536+Math.floor(y/size));
 if(list)for(let i=0;i<list.length;i++)if(dist2(list[i],x,y)<(width-.25)**2)return asphalt;
 return material(x,y);
}
export const slowSample=material;

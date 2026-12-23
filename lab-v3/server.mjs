import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync,realpathSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {car,advance,zero,snapshot,measure,contact} from './race.mjs';
import {descriptor,length} from './track.mjs';
const here=path=>new URL(path,import.meta.url);
const require=createRequire(import.meta.url);
const installed=realpathSync(require.resolve('ws'));
if(installed!==fileURLToPath(here('node_modules/ws/index.js'))||
 require('ws/package.json').version!=='8.23.4')throw Error('Isolated ws installation required');
process.env.WS_NO_BUFFER_UTIL='1';
process.env.WS_NO_UTF_8_VALIDATE='1';
const {WebSocketServer}=require('ws');
const digest=data=>createHash('sha256').update(data).digest('hex');
const source=['drive.mjs','track.mjs','vehicle.mjs','race.mjs','../src/physics/v3/parameters.js','../src/physics/v3/tire.js','../src/physics/v2TrackGeometry.js','../src/physics/v2Parameters.js'];
const identity={protocol:472,revision:'4.7.2-rebuilt-1',calibration:'992-estimates-no-abs-1',supportsTraining:false,
 track:digest(JSON.stringify(descriptor)),fingerprint:digest(JSON.stringify(source.map(f=>[f,digest(readFileSync(here(f)))])))};
// Only presentation modules are shared. No conventional game loop or persistence.
const views=new Set('track canvas f1Tracks camera renderGeometry trackAppearance trackTileCache trackScenery startingGrid brakingBoards carAppearance minimap'.split(' ').map(name=>'/view/'+name+'.js'));
const styles=new Set('main paddock race raceSetup hud'.split(' ').map(name=>'/styles/'+name+'.css'));
const secret=()=>randomBytes(24).toString('base64url');
const cookieName='qg472';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const validConfig=c=>c&&Object.keys(c).sort().join()==='laps,manual,wet'&&typeof c.wet==='boolean'&&typeof c.manual==='boolean'&&[1,2].includes(c.laps);
const validKeys=k=>k&&Object.keys(k).sort().join()==='a,d,s,shift,w'&&['a','d','s','w'].every(f=>typeof k[f]==='boolean')&&[-1,0,1].includes(k.shift);
const now=()=>performance.now();
const send=(p,o)=>{if(p.socket?.readyState===1&&p.socket.bufferedAmount<262144)p.socket.send(JSON.stringify(o))};
function limit(bucket,max){
 const t=now();if(t-bucket.start>=1000){bucket.start=t;bucket.n=0}
 return ++bucket.n<=max;
}
const bucket=()=>({start:now(),n:0});
export async function laboratory({port=0,lifetime=3600000}={}){
 const sessions=new Map(),invites=new Map(),rooms=new Map(),httpRate=bucket(),assetRate=bucket(),upgradeRate=bucket();
 const wss=new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:2048});
 let origin;
 function user(req){
  const cookie=req.headers.cookie?.split(/; */).find(c=>c.startsWith(cookieName+'='));
  const p=sessions.get(cookie?.slice(cookieName.length+1));
  if(p?.expires>Date.now())return p;
 }
 const http=createServer({requestTimeout:5000,headersTimeout:5000},(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; connect-src 'self' "+origin.replace('http:','ws:'));
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  const reply=(status,data,type='application/json')=>{res.writeHead(status,{'Content-Type':type});res.end(typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data))};
  if(req.headers.host!==origin.slice(7)||!(req.method==='GET'?limit(assetRate,80):limit(httpRate,50)))return reply(403,{});
  if(req.method==='GET'){
   if(req.url==='/view/game.js')return reply(200,'export const state={};','text/javascript');
   if(req.url==='/view/constants.js')return reply(200,'export const MAX_INTERNAL_SPEED=1.35;','text/javascript');
   if(views.has(req.url))return reply(200,readFileSync(here('../src/'+req.url.slice(6))),'text/javascript');
   if(styles.has(req.url))return reply(200,readFileSync(here('../src'+req.url)),'text/css');
   if(req.url==='/images/paddock-gt3.png')return reply(200,readFileSync(here('../public/images/paddock-gt3.png')),'image/png');
   const file=new Map([['/',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript']],['/style.css',['style.css','text/css']] ]).get(req.url);
   if(file){try{return reply(200,readFileSync(here('web/'+file[0])),file[1])}catch{return reply(404,{})}}
  }
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-qg']!=='472')return reply(403,{});
  if(req.url==='/session'){
   const key=req.headers['x-invite'];
   if(invites.get(key)>Date.now()&&sessions.size<8){
    invites.delete(key);
    const id=secret(),p={id,expires:Date.now()+lifetime,account:randomBytes(5).toString('hex'),rate:bucket()};
    sessions.set(id,p);res.setHeader('Set-Cookie',cookieName+'='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+Math.ceil(lifetime/1000));
   }else if(!user(req))return reply(401,{});
   return reply(200,{identity,descriptor,length});
  }
  const p=user(req);if(!p)return reply(401,{});
  if(req.url==='/ticket'){
   p.ticket=secret();p.deadline=Date.now()+15000;
   return reply(200,{ticket:p.ticket});
  }
  if(req.url==='/export'&&p.frames)return reply(200,{identity,config:p.config,account:p.account,slot:p.slot,run:p.run,
   schema:'quick-grid/472/session-1',wheelFields:['material','FxN','FyN','FzN','slipRatio','slipAngleRad'],
   incidents:p.incidents,frames:p.frames});
  return reply(404,{});
 });
 http.on('upgrade',(req,socket,head)=>{
  const p=user(req);
  if(!p||!limit(upgradeRate,15)||req.headers.host!==origin.slice(7)||req.headers.origin!==origin||
     req.url!=='/race'||!p.ticket||p.deadline<Date.now()||req.headers['sec-websocket-protocol']!=='qg.'+p.ticket)return socket.destroy();
  p.ticket=null;
  wss.handleUpgrade(req,socket,head,ws=>{
   p.socket?.close(4000,'replaced');p.socket=ws;p.active=false;p.lastSeen=now();p.disconnected=null;
   ws.on('error',()=>ws.terminate());
   ws.on('close',()=>{if(ws===p.socket){p.disconnected=now();p.active=false;p.keys=zero();p.queue?.clear();p.ready=false}});
   ws.on('message',(raw,binary)=>{
    if(p.socket!==ws||p.expires<=Date.now()||binary||!limit(p.rate,55))return ws.close(4001,'invalid');
    try{handle(p,JSON.parse(raw.toString()))}catch{send(p,{op:'error',reason:'invalid'})}
   });
  });
 });
 function publish(r){
  const start=now();
  const cars=r.cars?.map(snapshot)??[];
  const order=cars.slice().sort((a,b)=>a.done&&b.done?a.done-b.done:b.progress-a.progress).map(c=>c.id);
  const packet={op:'state',phase:r.phase,tick:r.tick,stamp:Date.now(),run:r.run,code:r.code,config:r.config,
   remaining:Math.max(0,r.start-now()),players:r.players.map(p=>({id:p.slot,ready:p.ready,connected:p.active})),cars,order};
  for(const p of r.players)if(p.active)send(p,{...packet,slot:p.slot,seq:p.seq});
  if(r.stats)r.stats.serialization.push(now()-start);
 }
 function end(r){
  rooms.delete(r.code);
  for(const p of r.players){p.room=null;p.ready=false;send(p,{op:'closed'})}
 }
 function start(r){
  r.tick=0;r.start=now()+3000;r.phase='countdown';r.run=secret().slice(0,16);
  r.stats={physics:[],serialization:[],backlog:[]};
  r.cars=r.players.map((p,i)=>{
   Object.assign(p,{frames:[],incidents:[],config:r.config,run:r.run,seq:-1,keys:zero(),queue:new Map(),lastInput:-100});
   return car(i,r.solo?0:i===0?-3:3);
  });
  publish(r);
 }
 function handle(p,m){
  const fail=reason=>send(p,{op:'error',reason});
  if(!m||typeof m.op!=='string')return fail('format');
  if(m.op==='hello'){
   if(!same(m.identity,identity)||p.active)return p.socket.close(4003,'version');
   p.active=true;send(p,{op:'hello',account:p.account});if(p.room)publish(p.room);return;
  }
  if(!p.active)return fail('handshake');
  if(m.op==='ping')return send(p,{op:'pong',t:Number(m.t)});
  const r=p.room;
  if(!r){
   if(!['create','join','solo'].includes(m.op)||!validConfig(m.config))return fail('config');
   let room;
   if(m.op==='join'){
    room=rooms.get(m.code);
    if(!room||room.solo||room.phase!=='lobby'||room.players.length!==1||!same(room.config,m.config))return fail('entry');
   }else{
    const code=randomBytes(6).toString('hex').toUpperCase();
    room={code,config:m.config,players:[],solo:m.op==='solo',phase:'lobby',start:0,tick:0};
    rooms.set(code,room);
   }
   p.room=room;p.slot=room.players.length;p.ready=false;room.players.push(p);
   if(room.solo)start(room);else publish(room);return;
  }
  if(m.op==='leave'){end(r);return}
  if(m.op==='ready'&&r.phase==='lobby'){p.ready=true;publish(r);return}
  if(m.op==='start'&&p.slot===0&&r.phase==='lobby'&&r.players.length===2&&r.players.every(x=>x.ready&&x.active))return start(r);
  if(m.op==='lobby'&&r.phase==='finished'&&p.slot===0){
   r.phase='lobby';r.cars=null;for(const q of r.players)q.ready=false;publish(r);return;
  }
  if(m.op==='restart'&&r.solo)return start(r);
  if(m.op==='pause'&&r.solo&&['race','paused'].includes(r.phase)){
   if(r.phase==='race')r.phase='paused';else{r.start=now()-r.tick*1000/60;r.phase='race'}
   p.keys=zero();p.queue.clear();publish(r);return;
  }
  if(m.op==='mark'&&p.incidents&&p.incidents.length<100){p.incidents.push(r.tick);return}
  if(m.op!=='input'||!['race','countdown'].includes(r.phase)||m.run!==r.run||!validKeys(m.keys)||
    !Number.isSafeInteger(m.seq)||m.seq<=p.seq||!Number.isInteger(m.at)||m.at<r.tick-12||m.at>r.tick+24)return fail('input');
  if(!limit(p.inputs??=bucket(),36))return fail('rate');
  p.seq=m.seq;p.queue.set(Math.max(r.tick,m.at),m.keys);
 }
 function update(r,t){
  if(r.players.some(p=>p.disconnected!=null&&t-p.disconnected>30000))return end(r);
  if(r.phase==='countdown'&&t>=r.start)r.phase='race';
  if(r.phase!=='race')return;
  const due=Math.floor((t-r.start)*.06);
  if(due-r.tick>3)r.stats.backlog.push([r.tick,due-r.tick]);
  for(let i=0;i<12&&r.tick<due;i++){
   const before=now();
   for(const p of r.players){
    if(p.queue.has(r.tick)){p.keys=p.queue.get(r.tick);p.queue.delete(r.tick);p.lastInput=r.tick}
    if(r.tick-p.lastInput>15)p.keys=zero();
    advance(r.cars[p.slot],p.keys,r.config);
   }
   if(!r.solo)contact(...r.cars);
   r.tick++;
   for(const p of r.players){
    const c=r.cars[p.slot];
    if(c.done&&c.done<r.tick)continue;
    p.frames.push({...measure(c),others:r.cars.filter(v=>v!==c).map(snapshot)});
   }
   r.stats.physics.push(now()-before);
   if(r.cars.every(c=>c.done)||r.tick>=36000){r.phase='finished';publish(r);break}
   if(r.tick%3===0)publish(r);
  }
 }
 const timer=setInterval(()=>{
  const t=now();
  for(const r of rooms.values())update(r,t);
  for(const [id,p] of sessions){
   if(p.expires<=Date.now()){if(p.room)end(p.room);p.socket?.terminate();sessions.delete(id)}
   else if(!p.active&&p.socket?.readyState===1&&t-p.lastSeen>5000)p.socket.terminate();
  }
 },4);
 const countdown=setInterval(()=>{for(const r of rooms.values())if(r.phase==='countdown')publish(r)},100);
 await new Promise((ok,fail)=>{http.once('error',fail);http.listen(port,'127.0.0.1',ok)});
 origin='http://127.0.0.1:'+http.address().port;
 return {origin,identity,invite(){const k=secret();invites.set(k,Date.now()+120000);return k},
  stats:code=>rooms.get(code)?.stats,
  async close(){clearInterval(timer);clearInterval(countdown);for(const s of wss.clients)s.terminate();
   wss.close();http.closeAllConnections();await new Promise(ok=>http.close(ok))}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 console.error('Nível B bloqueado. Serviço experimental desligado.');process.exitCode=1;
}

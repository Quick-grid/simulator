const $=id=>document.getElementById(id);
const canvas=$('track'),g=canvas.getContext('2d'),map=document.createElement('canvas');
let ws,identity,state,previous,received=0,seq=0,replay=null,net=[],rtt=0,age=0,keys=neutral(),lastRun;
function neutral(){return {w:false,a:false,s:false,d:false,shift:0}}
function toast(text){$('notice').textContent=text}
async function post(path,extra={}){
 const res=await fetch('/'+path,{method:'POST',headers:{'x-qg':'472',...extra}});
 if(!res.ok)throw Error('Sessão indisponível. Verifique o convite privado.');
 return res.json();
}
function terrain(points){
 map.width=2400;map.height=3600;
 const c=map.getContext('2d');c.scale(3,3);c.translate(-235,-225);
 c.fillStyle='#466c45';c.fillRect(235,225,800,1200);
 const path=new Path2D();points.forEach(p=>path.lineTo(p.xM,p.yM));path.closePath();
 c.lineJoin='round';
 for(const [color,w,dash] of [['#a49878',46],['#636e73',34],['#ece8da',27.2],['#b53c33',27.2,[3,3]],['#38434b',24],['#ece9dd',23.5],['#303940',23]]){
  c.strokeStyle=color;c.setLineDash(dash||[]);c.lineWidth=w;c.stroke(path);
 }
 const [a,b]=points;c.translate(a.xM,a.yM);c.rotate(Math.atan2(b.yM-a.yM,b.xM-a.xM));
 for(let i=-12;i<12;i++)for(let j=0;j<2;j++){c.fillStyle=(i+j)%2?'white':'black';c.fillRect(j,i,1,1)}
}
function send(op,data={}){if(ws?.readyState===1)ws.send(JSON.stringify({op,...data}))}
function lobby(m){
 const menu=m.phase==='lobby';
 $('menu').hidden=!menu;$('race').hidden=menu;$('setup').hidden=true;$('lobby').hidden=false;
 if(menu){
  $('room').textContent='Sala '+m.code+' · '+m.players.filter(p=>p.ready).length+'/2 prontos';
  $('start').disabled=!!m.slot||m.players.length!==2||!m.players.every(p=>p.ready&&p.connected);
  $('ready').disabled=m.players[m.slot].ready;
 }
 for(const id of ['manual','wet','laps'])$(id).disabled=true;
 const solo=m.players.length===1;
 $('restart').hidden=$('pause').hidden=!solo;
 $('back').hidden=m.phase!=='finished'||!!m.slot||solo;
 $('pause').textContent=m.phase==='paused'?'Continuar':'Pausar';
 $('replay').disabled=!['finished','paused'].includes(m.phase);
}
function receive(m){
 if(m.op==='hello'){$('connection').textContent='PILOTO '+m.account+' · ONLINE';toast('');return}
 if(m.op==='error'){toast('Ação recusada · '+m.reason);return}
 if(m.op==='pong'){rtt=Date.now()-m.t;return}
 if(m.op==='closed'){location.reload();return}
 if(m.op!=='state')return;
 if(m.run!==lastRun){seq=0;lastRun=m.run;net=[];state=null;replay=null;keys=neutral()}
 if(m.phase!==state?.phase||m.phase==='lobby')lobby(m);
 const arrival=performance.now(),delta=arrival-received;
 previous=state;state=m;received=arrival;seq=Math.max(seq,(m.seq??-1)+1);
 if(m.phase==='race'&&previous?.phase==='race'){
  const v=m.cars[m.slot],p=previous.cars[m.slot];
  const correction=Math.hypot(v.x-p.x-Math.cos(p.yaw)*p.speed*delta/1000,v.y-p.y-Math.sin(p.yaw)*p.speed*delta/1000);
  net.push({tick:m.tick,rttMs:rtt,jitterMs:Math.abs(delta-50),correctionM:correction,interarrivalMs:delta});
 }
}
async function connect(){
 const {ticket}=await post('ticket');
 ws=new WebSocket('ws://'+location.host+'/race','qg.'+ticket);
 ws.onopen=()=>send('hello',{identity});
 ws.onmessage=e=>receive(JSON.parse(e.data));
 ws.onclose=e=>{
  keys=neutral();$('connection').textContent='DESCONECTADO';
  if(e.code===1006)setTimeout(()=>connect().catch(e=>toast(e.message)),1200);
 };
}
for(const id of ['create','join','solo'])$(id).onclick=()=>send(id,{config:{wet:!!+$('wet').value,manual:!!+$('manual').value,laps:+$('laps').value},code:$('code').value.trim().toUpperCase()});
for(const id of ['ready','start','pause','restart','leave','mark'])$(id).onclick=()=>{replay=null;send(id);if(id==='mark')toast('Incidente marcado')};
$('cancel').onclick=()=>send('leave');$('back').onclick=()=>{replay=null;send('lobby')};
$('save').onclick=async()=>{
 try{
  const data=await post('export');
  const url=URL.createObjectURL(new Blob([JSON.stringify({...data,network:net})],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='quick-grid-v3-'+data.run+'-P'+(data.slot+1)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }catch(e){toast(e.message)}
};
$('replay').onclick=async()=>{
 if(replay){replay=null;return}
 const data=await post('export');if(data.run===state.run&&data.frames.length)replay={frames:data.frames,begin:performance.now()};
};
function input(e){
 if(!state||state.phase!=='race'||e.repeat)return;
 const k=e.code.slice(3).toLowerCase();
 if(['w','a','s','d'].includes(k))keys[k]=e.type==='keydown';
 if(k==='q'||k==='e')keys.shift=e.type==='keydown'?(k==='e'?1:-1):0;
}
addEventListener('keydown',input);addEventListener('keyup',input);addEventListener('blur',()=>{keys=neutral()});
setInterval(()=>{if(state?.phase==='race')send('input',{keys,seq:++seq,run:state.run,at:state.tick})},1000/30);
setInterval(()=>send('ping',{t:Date.now()}),1000);
function resize(){canvas.width=innerWidth;canvas.height=innerHeight}
addEventListener('resize',resize);resize();
function drawCar(v){
 g.save();g.translate(v.x,v.y);g.rotate(v.yaw);
 g.fillStyle='#12171e';g.fillRect(-2.45,-1.1,4.9,2.2);
 g.fillStyle=v.id?'#477dff':'#f0443c';g.fillRect(-2.3,-.98,4.6,1.96);
 g.fillStyle='#101928';g.fillRect(-1.4,-.8,2.35,1.6);
 g.fillStyle='#e6e9ec';g.fillRect(-.8,-.76,.95,1.52);
 g.fillRect(1.92,-.91,.32,.48);g.fillRect(1.92,.43,.32,.48);
 g.fillStyle='#05080f';g.fillRect(-2.32,-1.14,.32,2.28);
 g.restore();
}
function text(id,value){if($(id).textContent!==value)$(id).textContent=value}
function frame(t){
 requestAnimationFrame(frame);
 if(!state?.cars.length)return;
 let tick=state.tick,cars=state.cars;
 if(replay){
  const row=replay.frames[Math.floor((t-replay.begin)*.06)];
  if(row){cars=[row,...row.others];tick=row.tick}else replay=null;
 }else if(previous?.phase==='race'&&state.phase==='race'){
  const f=Math.max(0,Math.min(1,(t-received)/50));
  cars=cars.map((v,i)=>{const p=previous.cars[i];return {...v,x:p.x+f*(v.x-p.x),y:p.y+f*(v.y-p.y),yaw:p.yaw+f*(v.yaw-p.yaw)}});
 }
 const me=cars.find(v=>v.id===state.slot);
 const scale=Math.min(canvas.width/80,canvas.height/62);
 g.setTransform(1,0,0,1,0,0);g.fillStyle='#466c45';g.fillRect(0,0,canvas.width,canvas.height);
 g.translate(canvas.width/2,canvas.height*.61);g.scale(scale,scale);g.rotate(-Math.PI/2-me.yaw);g.translate(-me.x,-me.y);
 g.drawImage(map,235,225,800,1200);cars.forEach(drawCar);
 if(t-age<80)return;age=t;
 text('position','P'+(state.order.indexOf(me.id)+1)+' / '+cars.length+'   ·   INTERLAGOS');
 text('time','Volta '+Math.min(me.laps.length+1,state.config.laps)+' / '+state.config.laps+'   ·   '+((me.done&&me.laps.length?me.laps.at(-1).ticks:Math.max(0,tick-me.started))/60).toFixed(2)+' s');
 text('valid',me.off?'Fora da pista':me.invalid||me.laps.at(-1)?.valid===false?'Volta inválida':'Pista livre');
 text('lights',replay?'REPLAY':state.phase==='countdown'?String(Math.ceil(state.remaining/1000)):state.phase==='paused'?'PAUSA':me.done?'CHEGADA':state.phase==='finished'?'FIM':'');
 text('kmh',String(Math.round(me.speed*3.6)));text('gear',me.gear<0?'R':String(me.gear||'N'));
 $('rpm').value=me.rpm;text('engine',Math.round(me.rpm)+' rpm · '+Math.round(me.torque)+' N·m');
 text('grip','Slip '+(me.slip*100).toFixed(1)+'% · TC '+Math.round(me.tc*100)+'% · '+rtt+' ms');
}
requestAnimationFrame(frame);
const invite=location.hash.slice(1);history.replaceState(null,'','/');
try{
 const data=await post('session',{'x-invite':invite});identity=data.identity;
 if(identity.fingerprint!=='85e0a517c81e6a8eaf3c1fc9adb125ce05162a9e839381b5fa5e4f675a950683'||identity.track!=='7ad019e3789de3e44aa89f47c0d93d4733387f6cd6b6446ec7ca2dd597947103'||identity.protocol!==472||identity.revision!=='4.7.2-rebuilt-1'||identity.calibration!=='992-estimates-no-abs-1')throw Error('Versão incompatível');
 terrain(data.descriptor.points);await connect();
}catch(e){$('connection').textContent='ACESSO BLOQUEADO';toast(e.message)}

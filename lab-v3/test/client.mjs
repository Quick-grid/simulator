import WebSocket from 'ws';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
export const config={wet:false,manual:false,laps:1};
export async function until(fn,ms=5000){
 const end=Date.now()+ms;while(!fn()){if(Date.now()>end)throw Error('Timeout '+fn);await wait(10)}
}
export async function account(server){
 const origin=server.origin;
 const headers={origin,'x-qg':'472'};
 const post=(path,extra={})=>fetch(origin+'/'+path,{method:'POST',headers:{...headers,...extra}});
 const res=await post('session',{'x-invite':server.invite()});
 if(!res.ok)throw Error('auth');
 const {identity}=await res.json();
 headers.cookie=res.headers.get('set-cookie').split(';')[0];
 const c={post,cookie:headers.cookie,identity,states:[],errors:[],events:[],send:m=>c.ws.send(JSON.stringify(m))};
 c.open=async(id=identity)=>{
  const {ticket}=await (await post('ticket')).json();
  c.ticket=ticket;
  c.ws=new WebSocket(origin.replace('http','ws')+'/race','qg.'+ticket,{headers});
  c.ws.on('message',buf=>{
   const m=JSON.parse(buf);m.recv=Date.now();
   if(m.op==='state'){c.state=m;c.states.push(m)}
   else if(m.op==='error')c.errors.push(m.reason);
   else c.events.push(m);
  });
  await once(c.ws,'open');c.send({op:'hello',identity:id});
 };
 await c.open();await until(()=>c.events.length);
 return c;
}
export async function pair(s){
 const a=await account(s),b=await account(s);
 a.send({op:'create',config});await until(()=>a.state);
 b.send({op:'join',config,code:a.state.code});await until(()=>b.state);
 return [a,b];
}

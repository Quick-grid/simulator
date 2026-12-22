// Reuse the unmodified assertions of the browser suites, intercepting assets before navigation.
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
const runner=readFileSync(new URL('reference.mjs',import.meta.url),'utf8');
const routes=runner.slice(runner.indexOf(' const url='),runner.indexOf(" await cdp.send('Performance.enable'"));
const preview=`
 await context.route('**/*', async r=>{
   const u=new URL(r.request().url());
   if(u.origin!=='http://127.0.0.1:5173'||r.request().method()!=='GET'||u.pathname.includes('..'))return r.abort();
   if(u.pathname.startsWith('/api/'))return r.fulfill({status:401,json:{}});
   try{return await r.fulfill({path:'dist'+(u.pathname==='/'?'/index.html':u.pathname)})}
   catch{return r.fulfill({status:404,body:''})}
 });`;
for(const mode of (process.argv.includes('--persistence')?['persistence']:['preview','functional','matrix'])){
 const fn=mode==='persistence'?'test_gt3_v2_persistence_browser':mode==='matrix'?'test_gt3_v2_promotion_browser':'test_gt3_v2_quick_race_browser';
 const src=readFileSync('scripts/'+fn+'.js','utf8');
 const injected="import {readFileSync,readdirSync} from 'node:fs';import {join} from 'node:path';\n"+src.replace(/(const page = await browser.newPage\(.*?\);)/,'$1\nconst context=page.context();\n'+(mode==='preview'?preview:routes));
 const script='isolated-'+mode+'.mjs';
 writeFileSync(script,injected,{flag:'wx'});
 const result=spawnSync(process.execPath,[script,'--out',join(process.argv[2],mode==='persistence'?'persistence.json':mode),...(mode==='preview'?['--production']:[])],{encoding:'utf8',timeout:900000});
 console.log(mode,result.status,result.stdout,result.stderr);
 if(result.status!==0)process.exitCode=1;
}

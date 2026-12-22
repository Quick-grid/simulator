import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
const original=readFileSync('scripts/gt3_v3_browser.js','utf8');
const adapter=`
  await page.route('**/src/physics/v3/*.js*',async route=>{
    const url=new URL(route.request().url());
    if(!/^\\/src\\/physics\\/v3\\/[a-zA-Z]+\\.js$/.test(url.pathname))return route.abort();
    const source=await readFile('.'+url.pathname,'utf8');
    return route.fulfill({contentType:'application/javascript',body:url.search==='?raw'?'export default '+JSON.stringify(source):source});
  });`;
const script='isolated-foundation.mjs';
writeFileSync(script,original.replace("  const url=",adapter+"\n  const url="),{flag:'wx'});
const r=spawnSync(process.execPath,[script,join(process.argv[2],'foundation-tape.json'),join(process.argv[2],'foundation-chrome.json')],{stdio:'inherit'});
process.exitCode=r.status??1;

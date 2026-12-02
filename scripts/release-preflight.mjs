// Run from the repository root on a network-enabled development computer.
// No application credentials, remote databases, deployment or Git mutations.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'trojan-release-'));
const allowed=['PATH','Path','HOME','USERPROFILE','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','APPDATA','LOCALAPPDATA','LANG','LC_ALL','CI','PLAYWRIGHT_BROWSERS_PATH','BROWSER_EXECUTABLE'];
const env=Object.fromEntries(allowed.filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
env.CI='true';env.TROJAN_SCREENSHOTS=join(dir,'screens');
const node=process.execPath,npm=process.platform==='win32'?'npm.cmd':'npm',python=process.platform==='win32'?'python':'python3';
const results=[];
const coreFiles=['tests/event-hub-projection.test.mjs','tests/event-menu-engine.test.mjs','tests/event-shopping-engine.test.mjs','tests/event-finance-engine.test.mjs','tests/event-ops-engine.test.mjs','tests/event-delivery-engine.test.mjs','tests/event-os-security.test.mjs','tests/fixture-http.test.mjs'];
const requiredFiles=['package.json','package-lock.json','tests/test_event_import.py','scripts/import-event-plan.py','api/index.js','public/index.html','tests/fixture.mjs','tests/event-os-fixture.mjs','tests/browser.mjs','tests/event-os-browser.mjs',...coreFiles];
const missing=requiredFiles.filter(p=>!existsSync(join(root,p)));
if(missing.length){
 writeFileSync(join(dir,'summary.json'),JSON.stringify({pass:false,node:process.version,results,missing},null,2));
 console.error('NO-GO: incomplete source checkout:',missing.join(', '),'\nLogs:',dir);process.exit(1);
}
function step(label,cmd,args){
 const x=spawnSync(cmd,args,{cwd:root,env,encoding:'utf8',maxBuffer:32*1024*1024,shell:process.platform==='win32'&&cmd===npm});
 writeFileSync(join(dir,label+'.log'),(x.stdout||'')+(x.stderr||'')+(x.error?String(x.error):''));
 results.push({label,exitCode:x.status,error:x.error?.code||null});
 console.log(label,x.status===0?'PASS':'FAIL',x.status??x.error?.code);
 return x.status===0;
}
const major=Number(process.versions.node.split('.')[0]);
if(major<22)throw new Error('Node.js >=22 required');
step('importer',python,['tests/test_event_import.py']);
step('core',node,['--test',...coreFiles]);
if(step('install',npm,['ci'])){
 step('integration',npm,['test']);
 step('build',npm,['run','check']);
 if(!env.BROWSER_EXECUTABLE)step('browser-install',npm,['exec','--','playwright','install','chromium']);
 step('browser',npm,['run','test:browser']);
 step('audit',npm,['audit','--omit=dev']);
}
const required=['importer','core','install','integration','build','browser','audit'];
const pass=required.every(k=>results.some(x=>x.label===k&&x.exitCode===0))&&results.every(x=>x.exitCode===0);
writeFileSync(join(dir,'summary.json'),JSON.stringify({pass,node:process.version,results},null,2));
console.log('Logs:',dir,'; preflight:',pass?'PASS':'NO-GO');
process.exitCode=pass?0:1;

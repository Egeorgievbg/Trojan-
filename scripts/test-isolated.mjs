// Test subprocess receives no application/provider credentials from the build environment.
import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
const allowed=new Set(['PATH','HOME','USERPROFILE','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','APPDATA','LOCALAPPDATA','LANG','LC_ALL']);
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>allowed.has(key.toUpperCase())));
env.CI='true';
const files=readdirSync('tests').filter(name=>name.endsWith('.test.mjs')).sort().map(name=>'tests/'+name);
if(!files.includes('tests/live-menu.test.mjs')||files.length<5)throw Error('Incomplete test checkout');
const result=spawnSync(process.execPath,['--experimental-test-module-mocks','--test','--test-concurrency=1',...files],{env,stdio:'inherit',timeout:120000});
if(result.error)console.error(result.error.message);
process.exitCode=result.status??1;

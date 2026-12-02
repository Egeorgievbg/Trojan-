import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,webkit} from 'playwright';
import {startFixtureHTTP} from './fixture-http.mjs';
import {eventOSFixture} from './event-os-fixture.mjs';
const tabs=['overview','menu','recipes','shopping','contributions','budget','tasks','timeline','inventory','equipment','program','chat','inbox','decisions','exports','family'];
test('synthetic Event Hub all modules, real HTTP sessions and mobile layout', {timeout:180000}, async t=>{
 const s=await startFixtureHTTP({root:fileURLToPath(new URL('../dist/',import.meta.url)),initialize:eventOSFixture});t.after(s.close);
 const engine=process.env.TROJAN_BROWSER==='webkit'?webkit:chromium,browser=await engine.launch({executablePath:process.env.BROWSER_EXECUTABLE});t.after(()=>browser.close());
 const errors=[],screens=process.env.TROJAN_SCREENSHOTS;if(screens)await mkdir(screens,{recursive:true});
 for(const role of ['guest','admin']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});t.after(()=>ctx.close());
  const page=await ctx.newPage();page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(role+': '+e.message));page.on('response',r=>{if(r.url().startsWith(s.origin+'/api/')&&r.status()>=500)errors.push(role+': '+r.status()+' '+new URL(r.url()).pathname);});
  await page.goto(s.origin+'/');
  if(role==='guest'){
   const status=await page.evaluate(async invite=>{const r=await fetch('/api/v2/guest/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({familyId:'household-a',invite})});return r.status;},s.fixture.invites['household-a']);assert.equal(status,200);
   assert.equal(await page.evaluate(async()=>{return (await fetch('/api/v2/admin/event-hub')).status;}),401);
   await page.goto(s.origin+'/#event');
  }else await page.goto(s.adminURL);
  await page.locator('.event-hub-nav').waitFor();
  assert.equal(await page.locator('.event-hub-nav [data-hub-tab]').count(),tabs.length);
  for(const tab of tabs){
   const nav=page.locator('.event-hub-nav [data-hub-tab="'+tab+'"]');
   await nav.click();await page.waitForFunction(id=>document.querySelector('.event-hub-nav [data-hub-tab="'+id+'"]')?.getAttribute('aria-pressed')==='true'&&!!document.querySelector('.event-hub-body h2')&&!document.querySelector('.event-hub-body [data-hub-action$="-load"]'),tab);
   if(role==='guest')assert.doesNotMatch(await page.locator('.event-hub-body').innerText(),/PRIVATE-FIXTURE-SOURCE/);
   for(const width of [360,390,430,768,1440]){
    await page.setViewportSize({width,height:844});
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);assert.ok(overflow<=1,role+' '+tab+' at '+width+'px overflow '+overflow);
   }
   await page.setViewportSize({width:390,height:844});if(screens)await page.screenshot({path:join(screens,'event-os-'+role+'-'+tab+'.png'),animations:'disabled'});
  }
  await ctx.close();
 }
 assert.deepEqual(errors,[]);
});

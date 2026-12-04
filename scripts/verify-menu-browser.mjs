// Runs only in the ephemeral remote build container. One browser, one page, no real API calls.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,rm,mkdtemp} from 'node:fs/promises';
import {resolve,extname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const root=resolve('dist'),out=join(root,'menu/qa');await mkdir(out,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'trojan-live-menu-'));
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json'};
const server=createServer(async(req,res)=>{try{let path=new URL(req.url,'http://localhost').pathname;if(path.endsWith('/'))path+='index.html';const file=resolve(root,'.'+path);if(!file.startsWith(root+'/')){res.statusCode=403;return res.end();}res.setHeader('content-type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
let ctx;const errors=[],checks=[];
try{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 ctx=await chromium.launchPersistentContext(profile,{headless:true,args:['--no-sandbox'],viewport:{width:390,height:844},reducedMotion:'reduce'});
 const page=ctx.pages()[0];page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/menu/',{waitUntil:'networkidle'});
 for(const day of ['31','01','02','03']){
  await page.locator('[data-day-button="'+day+'"]').click();
  const panel=page.locator('.day-panel[data-day="'+day+'"]');assert.ok(await panel.isVisible());
  assert.deepEqual(await panel.locator('.day-part>h4').allTextContents(),['Сутрин','Обяд','Следобед','Вечер']);
  checks.push({day,parts:4,dishes:await panel.locator('.dish-card').count()});
 }
 await page.locator('[data-day-button="01"]').click();
 await page.locator('[data-day="01"] .dish-card').first().click();assert.ok(await page.locator('dialog').isVisible());
 assert.match(await page.locator('#dialog-title').innerText(),/Палачинки/);await page.keyboard.press('Escape');assert.equal(await page.locator('dialog').isVisible(),false);
 await page.locator('#nugget-scenario').selectOption('baseline');assert.match(await page.locator('[data-budget-total]').first().innerText(),/439,45/);
 await page.locator('#nugget-scenario').selectOption('full');assert.match(await page.locator('[data-budget-total]').first().innerText(),/490,27/);
 await page.locator('#include-alcohol').uncheck();assert.match(await page.locator('[data-budget-total]').first().innerText(),/407,11/);await page.locator('#include-alcohol').check();
 await page.locator('.shopping-details').evaluate(e=>e.open=true);await page.locator('#shopping-search').fill('несъществуващ продукт');assert.ok(await page.locator('#shopping-empty').isVisible());await page.locator('#shopping-search').fill('');
 await page.locator('.shopping-details').evaluate(e=>e.open=false);
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:width===390?844:900});await page.evaluate(()=>scrollTo(0,0));
  for(let y=0;y<await page.evaluate(()=>document.documentElement.scrollHeight);y+=800)await page.evaluate(y=>scrollTo(0,y),y);
  await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(300);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert.ok(overflow<=1,'horizontal overflow '+width+': '+overflow);
  await page.screenshot({path:join(out,width+'.png'),fullPage:true});checks.push({width,overflow});
 }
 assert.deepEqual(errors,[]);await writeFile(join(out,'results.json'),JSON.stringify({pass:true,checks,errors},null,2));
 console.log('LIVE_MENU_BROWSER_PASS '+JSON.stringify(checks));
}finally{if(ctx)await ctx.close();server.closeAllConnections();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true});}

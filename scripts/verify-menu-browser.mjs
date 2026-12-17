// Local-only browser smoke check for the published menu and brochure pages.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,rm,mkdtemp} from 'node:fs/promises';
import {resolve,extname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const root=resolve('dist'),out=join(root,'menu/qa');await mkdir(out,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'trojan-live-menu-'));
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json','.csv':'text/csv'};
const server=createServer(async(req,res)=>{try{let path=new URL(req.url,'http://localhost').pathname;if(path.endsWith('/'))path+='index.html';const file=resolve(root,'.'+path);if(!file.startsWith(root+'/')){res.statusCode=403;return res.end();}res.setHeader('content-type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
let ctx;const errors=[],checks=[];
try{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 ctx=await chromium.launchPersistentContext(profile,{headless:true,args:['--no-sandbox'],viewport:{width:390,height:844},reducedMotion:'reduce'});
 const page=ctx.pages()[0];page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
 const origin='http://127.0.0.1:'+server.address().port;
 await page.route('**/api/v2/menu/votes',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({householdCount:4,votingHouseholds:4,menuOnlyBallots:0,groups:[{id:'dinner',title:'Основни ястия',prompt:'Избери предложения',limit:3}],options:[],votes:[{id:'kyufte',group:'dinner',title:'Кюфтета',votes:3}]})}));
 await page.goto(origin+'/menu/',{waitUntil:'networkidle'});
 assert.match(await page.locator('#vote-summary').innerText(),/3\/4/);
 for(const day of ['31','01','02','03']){
  await page.locator('[data-day-button="'+day+'"]').click();
  const panel=page.locator('.day-panel[data-day="'+day+'"]');assert.ok(await panel.isVisible());
  assert.deepEqual(await panel.locator('.day-part>h4').allTextContents(),['Сутрин','Обяд','Следобед','Вечер']);
  checks.push({day,parts:4,dishes:await panel.locator('.dish-card').count()});
 }
 await page.locator('[data-day-button="01"]').click();
 await page.locator('[data-day="01"] .dish-card').first().click();assert.ok(await page.locator('dialog').isVisible());
 assert.match(await page.locator('#dialog-title').innerText(),/Палачинки/);await page.keyboard.press('Escape');assert.equal(await page.locator('dialog').isVisible(),false);
 assert.equal(await page.locator('#shopping-items .shopping-item').count(),26);
 assert.match(await page.locator('#budget-subtotal').innerText(),/88,43/);
 assert.match(await page.locator('#budget-reserve').innerText(),/8,85/);
 assert.match(await page.locator('#budget-total').innerText(),/97,28/);
 assert.match(await page.locator('#family-total').innerText(),/24,32/);
 assert.equal(await page.locator('#budget-pending-dishes .pending-card').count(),7);
 assert.match(await page.locator('#nugget-scenario').innerText(),/8,37/);
 assert.match(await page.locator('#shopping-items .shopping-item').filter({hasText:'Свински врат на скара'}).innerText(),/BILLA Card/);
 const download=page.waitForEvent('download');await page.locator('#download-shopping').click();
 assert.equal((await download).suggestedFilename(),'budget-estimate.csv');
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:width===390?844:900});await page.evaluate(()=>scrollTo(0,0));
  for(let y=0;y<await page.evaluate(()=>document.documentElement.scrollHeight);y+=800)await page.evaluate(y=>scrollTo(0,y),y);
  await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(300);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert.ok(overflow<=1,'horizontal overflow '+width+': '+overflow);
  await page.screenshot({path:join(out,width+'.png'),fullPage:true});checks.push({width,overflow});
 }
 await page.goto(origin+'/offers.html',{waitUntil:'networkidle'});
 const pork=page.locator('#list .offer-row').filter({hasText:'Свински врат на скара'});
 assert.equal(await pork.count(),1,'current-week list shows BILLA pork offer once');
 assert.match(await pork.first().innerText(),/BILLA/);assert.match(await pork.first().innerText(),/17–22\.12/);assert.match(await pork.first().innerText(),/8,65/);
 assert.match(await page.locator('#books').innerText(),/Kaufland/);assert.match(await page.locator('#books').innerText(),/Lidl/);assert.match(await page.locator('#books').innerText(),/METRO/);assert.match(await page.locator('#books').innerText(),/BILLA/);
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:width===390?844:900});
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert.ok(overflow<=1,'offers horizontal overflow '+width+': '+overflow);
  checks.push({offersWidth:width,overflow});
 }
 assert.deepEqual(errors,[]);await writeFile(join(out,'results.json'),JSON.stringify({pass:true,checks,errors},null,2));
 console.log('LIVE_MENU_BROWSER_PASS '+JSON.stringify(checks));
}finally{if(ctx)await ctx.close();server.closeAllConnections();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true});}

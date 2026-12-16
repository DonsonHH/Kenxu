import {chromium,firefox} from 'playwright';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {openStore} from '../src/store.mjs';
import {createApp} from '../src/app.mjs';

const engine=process.env.KENXU_LAYOUT_ENGINE||'edge';assert.ok(['edge','firefox'].includes(engine));
const dir=await mkdtemp(path.join(tmpdir(),'kenxu-login-layout-')),out=path.resolve('../.agents/kenxu-login-layout-20261023',engine),store=openStore(dir),servers=[],measurements=[],errors=[];
let browser;
try{
 await mkdir(out,{recursive:true});await writeFile(path.join(out,'results.json'),JSON.stringify({passed:false,status:'running',at:new Date().toISOString()}));
 const origins={};for(const role of ['user','admin']){let app;const server=http.createServer((req,res)=>app(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origins[role]='http://127.0.0.1:'+server.address().port;app=createApp({store,origin:origins[role],admin:role==='admin'});servers.push(server);}
 browser=await(engine==='edge'?chromium:firefox).launch({headless:true,...(engine==='edge'?{channel:process.env.PLAYWRIGHT_CHANNEL||'msedge'}:{executablePath:process.env.PLAYWRIGHT_FIREFOX_EXECUTABLE})});
 for(const role of ['user','admin']){
  const page=await browser.newPage({viewport:{width:1912,height:924},reducedMotion:'reduce'});page.setDefaultTimeout(6500);page.on('pageerror',e=>errors.push(e.message));await page.goto(origins[role]);await page.waitForFunction(()=>!document.body.classList.contains('booting'));
  const sky=page.locator('#sky'),pause=page.locator('.topbar #sky-motion');
  const sample=()=>sky.evaluate(canvas=>{
   const thumb=document.createElement('canvas');thumb.width=160;thumb.height=80;
   thumb.getContext('2d').drawImage(canvas,0,0,160,80);
   return thumb.toDataURL();
  });
  assert.ok(await sky.isVisible(),'The login page shares the workspace background before authentication');
  assert.equal(await pause.isVisible(),false);
  const fixed=await sample();
  await page.waitForTimeout(240);
  assert.equal(await sample()===fixed,true,'Reduced motion leaves the guest canvas still');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await pause.waitFor();
  await page.waitForFunction(()=>document.querySelector('#sky').width>320);
  const playing=await sample();
  await page.waitForTimeout(420);
  assert.notEqual(await sample()===playing,true,'The guest canvas animates without pointer input');
  await pause.click();
  assert.equal(await pause.getAttribute('aria-label'),'播放动态背景');
  const paused=await sample();
  await page.waitForTimeout(250);
  assert.ok(await sample()===paused,'The header pause button stops guest animation');
  await pause.click();
  await pause.focus();
  await page.emulateMedia({reducedMotion:'reduce'});
  await pause.waitFor({state:'hidden'});
  assert.ok(await page.locator('#theme-choice').evaluate(e=>e===document.activeElement),'Focus stays on a visible login control');
  await page.emulateMedia({forcedColors:'active'});
  await sky.waitFor({state:'hidden'});
  await page.emulateMedia({forcedColors:'none'});
  await sky.waitFor();
  for(const [width,height]of [[1912,924],[1440,900],[1366,768],[1024,768],[851,690],[2560,1440],[390,844],[320,700]])for(const theme of ['light','dark']){
   await page.setViewportSize({width,height});await page.getByLabel('外观模式').selectOption(theme);await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
   const geometry=await page.evaluate(()=>{const input=document.querySelector('#login-form [name=password]'),field=input.closest('.password-field'),label=field.querySelector('label'),frame=field.querySelector('.password-input'),toggle=field.querySelector('button'),account=document.querySelector('#login-form [name=username]');const r=e=>e.getBoundingClientRect();return {gap:r(frame).top-r(label).bottom,labelMargin:getComputedStyle(label).marginBlockStart,passwordWidth:r(frame).width,accountWidth:r(account).width,toggleCenter:r(toggle).top+r(toggle).height/2,inputCenter:r(frame).top+r(frame).height/2,footerBottom:r(document.querySelector('footer')).bottom,documentHeight:document.documentElement.scrollHeight,viewport:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,offenders:[...document.querySelectorAll('.topbar *')].filter(el=>el.getBoundingClientRect().right>innerWidth).map(el=>({tag:el.tagName,id:el.id,className:el.className})).slice(0,6),cardHeight:r(document.querySelector('.login-card')).height};});
   measurements.push({role,width,height,theme,...geometry});
   const entry=await page.evaluate(()=>{
    const scene=document.querySelector('#login-scene'),intro=scene.closest('.intro');
    const title=document.querySelector('.guest-brand span');
    return {scene:scene.offsetHeight,frame:intro.clientHeight,titleFits:title.scrollWidth<=title.clientWidth+1,
     themeVisible:getComputedStyle(document.querySelector('#theme-choice')).opacity!=='0'};
   });
   assert.ok(Math.abs(entry.scene-entry.frame)<=1,'The panorama fills its frame even on short displays');
   if(width>850)assert.ok(entry.themeVisible,'The workspace drawer breakpoint must not hide the sign-in theme label');
   assert.ok(entry.titleFits,'The default portal name fits the login header');
   if(width===1912&&theme==='dark')await page.screenshot({path:path.join(out,role+'-1912-dark.png')});
   assert.ok(geometry.gap>=6&&geometry.gap<=12,'Password label/input gap must match the 8px account rhythm: '+JSON.stringify(measurements.at(-1)));
   assert.equal(geometry.labelMargin,'0px','A standalone password label must not inherit spacing for a label containing its input');
   assert.ok(Math.abs(geometry.passwordWidth-geometry.accountWidth)<=1,'Account/password controls must align');assert.ok(Math.abs(geometry.toggleCenter-geometry.inputCenter)<=1,'Visibility toggle must stay vertically centered');assert.equal(geometry.overflow,false);
   if(width>=1024)assert.ok(geometry.footerBottom<=height+1,'Desktop footer must not be pushed below the viewport: '+JSON.stringify(measurements.at(-1)));
   if(width===390&&theme==='dark'){await page.locator('#login-form').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,role+'-mobile-dark.png')});}
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await pause.waitFor({state:'visible'});
  const controls=await page.evaluate(()=>{
   const rect=q=>document.querySelector(q).getBoundingClientRect();
   const button=rect('#sky-motion'),theme=rect('#theme-choice'),brand=rect('.guest-brand');
   return {fits:button.left>brand.right&&button.right<theme.left&&theme.right<=innerWidth,
    clear:button.bottom<=rect('.intro').top+52};
  });
  assert.ok(controls.fits&&controls.clear,'Phone controls should clear the wordmark and the balloon');
  const password=page.locator('#login-form [name=password]'),toggle=page.locator('#login-form [data-password-toggle]');await password.fill('fictional-layout-check');await toggle.click();assert.equal(await password.getAttribute('type'),'text');assert.equal(await password.inputValue(),'fictional-layout-check');await toggle.click();assert.equal(await password.getAttribute('type'),'password');await password.fill('');await page.close();
 }
 // A privacy setting disabling canvas must leave a usable login form.
 const blocked=await browser.newPage({viewport:{width:1024,height:768}});
 blocked.on('pageerror',e=>errors.push(e.message));
 await blocked.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){
   if(this.id==='sky')throw new DOMException('Canvas unavailable','SecurityError');
   return original.apply(this,args);
  };
 });
 await blocked.goto(origins.user);
 await blocked.locator('#login-form').waitFor();
 assert.equal(await blocked.locator('#sky-motion').isVisible(),false);
 assert.ok(await blocked.locator('#login-form .primary').isEnabled());
 assert.notEqual(await blocked.locator('#sky').evaluate(e=>getComputedStyle(e).backgroundImage),'none');
 await blocked.close();
 assert.deepEqual(errors,[]);await writeFile(path.join(out,'results.json'),JSON.stringify({passed:true,measurements,errors,browser:browser.version(),at:new Date().toISOString()},null,2));console.log(JSON.stringify({passed:true,realmThemeViewportCases:measurements.length,passwordGapRange:[Math.min(...measurements.map(r=>r.gap)),Math.max(...measurements.map(r=>r.gap))],desktopFootersFit:true,visibilityTogglePreserved:true}));
}catch(error){await writeFile(path.join(out,'results.json'),JSON.stringify({passed:false,measurements,error:error.message,at:new Date().toISOString()},null,2));throw error;}
finally{await browser?.close();for(const server of servers){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}await store.aiStatus.stop();store.close();assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('kenxu-login-layout-'));await rm(dir,{recursive:true,force:true});}

// 手機遙控器一屏驗收（2026-12-08）：?role=remote 在 390×844 與 390×700（iPhone 實際可視高度）整支按鍵區不用捲動；
// 量 43 鍵熱區尺寸、頁首／主電源／改用單機收進「⋯」、按鍵回饋、斷線時提示重按、重新連線後提示。投影幕走同瀏覽器 BroadcastChannel。
// Usage: node remote-phonefit.cjs [remoteURL] [shotDir]   (PW_CORE / PW_CHROME as in remote-peer.cjs)
const {chromium}=require(process.env.PW_CORE||'playwright-core');
// 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
{const _l=chromium.launch.bind(chromium);chromium.launch=async o=>{const b=await _l(o),nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.addInitScript(()=>{try{localStorage.setItem('clinic.2d.exam-mode.v1','guided');}catch{}});return c;};return b;};}const fs=require('fs');
const BASE=process.argv[2]||'http://127.0.0.1:9046/modes/remote.html',SHOTS=process.argv[3]||'E:/主控台/報告/phonefit截圖/',CODE='604213';fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const report=[],errors=[],out={sizes:{}};const log=s=>{report.push(s);console.log(s);};
 const b=await chromium.launch(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{});
 try{
 const ctx=await b.newContext({viewport:{width:1280,height:900}});
 let screen=await ctx.newPage();screen.on('pageerror',e=>errors.push('screen: '+e.message));await screen.goto(BASE+'?role=screen&code='+CODE);
 const phone=await ctx.newPage();phone.on('pageerror',e=>errors.push('phone: '+e.message));
 await phone.setViewportSize({width:390,height:844});await phone.goto(BASE+'?role=remote&code='+CODE);
 await phone.waitForFunction(()=>window.remoteLink?.connected,null,{timeout:15000});log('phone linked over BroadcastChannel');
 const measure=()=>phone.evaluate(()=>{const vh=innerHeight,keys=[...document.querySelectorAll('#remote-host [data-key]')].map(k=>{const r=k.getBoundingClientRect();return {k:k.dataset.key,w:r.width,h:r.height,top:r.top,bottom:r.bottom,left:r.left,right:r.right};});
  const vis=sel=>{const e=document.querySelector(sel);return !!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';};
  const photo=document.querySelector('.remote-photo').getBoundingClientRect();
  return {vh,scrollH:document.documentElement.scrollHeight,scrollW:document.documentElement.scrollWidth,photo:{w:photo.width,h:photo.height,bottom:photo.bottom},keys:keys.length,allIn:keys.every(k=>k.top>=0&&k.bottom<=vh&&k.left>=0&&k.right<=innerWidth),
   minW:Math.min(...keys.map(k=>k.w)),minH:Math.min(...keys.map(k=>k.h)),maxW:Math.max(...keys.map(k=>k.w)),maxH:Math.max(...keys.map(k=>k.h)),
   overlap:keys.some((a,i)=>keys.some((c,j)=>j>i&&a.left<c.right-0.5&&c.left<a.right-0.5&&a.top<c.bottom-0.5&&c.top<a.bottom-0.5)),
   header:vis('header'),power:vis('#main-power'),solo:vis('a[href="remote.html"]'),nav:vis('a[href="index.html"]'),more:vis('#remote-more>summary'),rg:vis('[data-key="rg"]'),down:vis('[data-key="down"]'),single:vis('[data-key="single"]')};});
 for(const h of [844,700]){await phone.setViewportSize({width:390,height:h});await phone.waitForTimeout(300);const m=await measure();out.sizes[h]=m;
  const fail=[];if(m.keys!==43)fail.push('keys '+m.keys);if(!m.allIn)fail.push('a key is outside the viewport');if(m.scrollH>m.vh+1)fail.push('page scrolls vertically '+m.scrollH+'>'+m.vh);if(m.scrollW>390+2)fail.push('horizontal overflow');
  if(m.overlap)fail.push('hit areas overlap');if(m.header||m.power||m.solo||m.nav)fail.push('header/power/solo/nav still visible');if(!m.more)fail.push('⋯ menu missing');if(m.minW<44||m.minH<44)fail.push('hit area below 44px');
  if(fail.length)throw Error(h+': '+fail.join('; '));
  await phone.screenshot({path:SHOTS+`01-remote-390x${h}.png`});
  log(`390×${h}: 43 keys all on screen, no scroll (doc ${m.scrollH}px ≤ ${m.vh}px); photo ${m.photo.w.toFixed(0)}×${m.photo.h.toFixed(0)}; hit area ${m.minW.toFixed(1)}–${m.maxW.toFixed(1)} × ${m.minH.toFixed(1)}–${m.maxH.toFixed(1)} px, no overlap`);}
 // Feedback on press (700 high).
 await phone.locator('[data-key="chart:5"]').click();const sent=await phone.evaluate(()=>document.querySelector('[data-key="chart:5"]').classList.contains('sent'));
 await screen.waitForFunction(()=>remoteModel.chart===5,null,{timeout:5000});if(!sent)throw Error('no .sent flash on press');
 await phone.screenshot({path:SHOTS+'02-press-feedback-390x700.png'});log('press: key flashes (.sent) and the screen switches to chart 5');
 // Menu holds main power, nav, standalone link.
 await phone.locator('#remote-more>summary').click();for(const s of ['#main-power','a[href="remote.html"]','a[href="index.html"]','a[href="refraction.html"]'])if(!await phone.locator('#remote-more '+s).isVisible())throw Error('menu misses '+s);
 await phone.screenshot({path:SHOTS+'03-menu-open-390x700.png'});await phone.locator('#remote-more .remote-more-close').click();
 if(await phone.locator('#main-power').isVisible())throw Error('menu did not close');log('⋯ menu: main power, nav links, 改用單機模式 inside; closes again');
 // Disconnect: close the screen, wait past the 5 s link timeout, press.
 await screen.close();await phone.waitForFunction(()=>!remoteLink.connected,null,{timeout:12000});
 await phone.locator('[data-key="rg"]').click();await phone.waitForTimeout(150);
 const lost=await phone.evaluate(()=>({cls:document.querySelector('[data-key="rg"]').classList.contains('lost'),text:document.getElementById('remote-notice').textContent,shown:!document.getElementById('remote-notice').hidden}));
 if(!lost.cls||!lost.shown||!/重按/.test(lost.text))throw Error('disconnected press not flagged '+JSON.stringify(lost));
 await phone.screenshot({path:SHOTS+'04-disconnected-press-390x700.png'});log('disconnected press: red flash + 「'+lost.text+'」');
 screen=await ctx.newPage();screen.on('pageerror',e=>errors.push('screen2: '+e.message));await screen.goto(BASE+'?role=screen&code='+CODE);
 await phone.waitForFunction(()=>remoteLink.connected&&/重新連線/.test(document.getElementById('remote-notice').textContent),null,{timeout:15000});
 const back=await phone.locator('#remote-notice').textContent();await phone.screenshot({path:SHOTS+'05-reconnected-390x700.png'});log('reconnected: 「'+back+'」');
 if(await screen.evaluate(()=>remoteModel.rg))throw Error('lost press must not be replayed');
 // Code-entry page also fits and flags presses.
 const lone=await ctx.newPage();await lone.setViewportSize({width:390,height:700});await lone.goto(BASE+'?role=remote');
 const le=await lone.evaluate(()=>({input:!!document.getElementById('link-code-input').getClientRects().length,scroll:document.documentElement.scrollHeight<=innerHeight+1,bottom:document.querySelector('[data-key="down"]').getBoundingClientRect().bottom<=innerHeight}));
 if(!le.input||!le.scroll||!le.bottom)throw Error('code-entry layout '+JSON.stringify(le));await lone.screenshot({path:SHOTS+'06-enter-code-390x700.png'});log('code-entry page fits 390×700');
 if(errors.length)throw Error('page errors: '+errors.join(' | '));
 fs.writeFileSync(SHOTS+'phonefit-result.json',JSON.stringify({pass:true,report,...out},null,1));console.log('PASS');
 }catch(e){fs.writeFileSync(SHOTS+'phonefit-result.json',JSON.stringify({pass:false,error:String(e),report,errors,...out},null,1));console.error('FAIL',e.message);process.exitCode=1;}
 finally{await b.close();}})();

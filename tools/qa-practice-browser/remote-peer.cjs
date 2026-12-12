// Stage 1 acceptance: two independent Chromium processes (separate profiles, no shared BroadcastChannel) paired through the PeerJS public broker.
// Usage: node remote-peer.cjs [baseURL] [shotDir]   (needs playwright-core; set PW_CORE to its path if not resolvable)
const {chromium}=require(process.env.PW_CORE||'playwright-core');
// 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
{const _l=chromium.launch.bind(chromium);chromium.launch=async o=>{const b=await _l(o),nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.addInitScript(()=>{try{localStorage.setItem('clinic.2d.exam-mode.v1','guided');}catch{}});return c;};return b;};}
const BASE=(process.argv[2]||'http://127.0.0.1:9046/modes/remote.html'),SHOTS=(process.argv[3]||'E:/主控台/報告/remote1截圖/');
const fs=require('fs');fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{
 const report=[],errors=[],browsers=[];const t0=Date.now();const log=s=>{report.push(s);console.log('['+((Date.now()-t0)/1000).toFixed(1)+'s] '+s);};
 const launch=async(args=[])=>{const b=await chromium.launch({args,...(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{})});browsers.push(b);return b;};
 // Record RTCPeerConnections so the test can cut the live link like a phone lock does.
 const tap=()=>{const P=window.RTCPeerConnection;window.__pcs=[];window.RTCPeerConnection=function(...a){const pc=new P(...a);window.__pcs.push(pc);return pc;};window.RTCPeerConnection.prototype=P.prototype;};
 const open=async(b,url,phone,name)=>{const ctx=await b.newContext(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:{viewport:{width:1280,height:900}});await ctx.addInitScript(tap);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(name+': '+e.message));if(url)await p.goto(url);return p;};
 const until=async(p,fn,arg,msg,timeout=20000)=>{try{await p.waitForFunction(fn,arg,{timeout});}catch{throw Error('Timeout: '+msg+' | lamp text: '+await p.locator('#link-text').textContent().catch(()=>'?'));}};
 const overflow=p=>p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);
 const key=(p,k)=>p.locator(`[data-key="${k}"]`).tap();
 try{
  // 0. Standalone page has a clear entry and still works without network services.
  const bS=await launch(),screen=await open(bS,BASE,false,'screen');
  if(!await screen.locator('#start-link').isVisible())throw Error('開始連動 entry missing in standalone');
  await screen.locator('[data-key="chart:5"]').click();if(await screen.evaluate(()=>remoteModel.chart)!==5)throw Error('standalone chart failed');
  await screen.evaluate(()=>scrollTo(0,0));await screen.screenshot({path:SHOTS+'00-standalone-entry-1280.png'});log('Standalone: 開始連動 entry visible, chart key works');
  // 1. Screen: 開始連動 -> code + QR from the public broker.
  await screen.locator('#start-link').click();await until(screen,()=>window.remoteLink?.netState==='ready',null,'screen registers on PeerJS broker',30000);
  const {code,joinURL}=await screen.evaluate(()=>({code:remoteLink.code,joinURL:remoteLink.joinURL}));
  if(!/^\d{6}$/.test(code)||!/[?&]k=[0-9a-f]{32}/.test(joinURL))throw Error('bad code/joinURL '+code+' '+joinURL);
  const qrSame=await screen.evaluate(u=>{const q=qrcode(0,'M');q.addData(u);q.make();return document.querySelector('#link-qr svg')?.outerHTML===new DOMParser().parseFromString(q.createSvgTag({cellSize:4,margin:3,scalable:true,alt:'遙控器連線 QR 碼'}),'text/html').body.firstChild.outerHTML;},joinURL);
  if(!qrSame||!await screen.locator('#link-qr').isVisible())throw Error('QR does not encode joinURL');
  await screen.screenshot({path:SHOTS+'01-screen-waiting-qr-1280.png'});log(`Screen registered on broker; code ${code}; QR visible and encodes ${joinURL.replace(/k=\w+/,'k=…')}`);
  // 2. Phone (second independent browser) opens the QR URL.
  const bR=await launch();let phone=await open(bR,joinURL,true,'phone');
  await until(phone,()=>remoteLink.connected&&remoteLink.peerOpen,null,'phone connects via PeerJS',30000);await until(screen,()=>!!remoteLink.peer,null,'screen sees phone');
  if(await phone.evaluate(()=>!!window.BroadcastChannel&&remoteLink.transport)!=='BroadcastChannel+PeerJS')throw Error('transport label');
  log('QR URL in second browser process connected over PeerJS (lamps on both sides)');
  const both=async(fn,label)=>{await until(screen,`(()=>{const s=ACP8Link.stateMessage(remoteModel).state;return (${fn})(s);})()`,null,'screen '+label,8000);await until(phone,`(()=>{const s=remoteLink.state;return !!s&&(${fn})(s);})()`,null,'phone mirror '+label,8000);};
  const rtts=[];for(const id of [2,7,12,18,23,30,1]){await key(phone,'chart:'+id);await both(`s=>s.chart===${id}`,'chart '+id);rtts.push(await phone.evaluate(()=>remoteLink.lastRtt));}
  await key(phone,'chart:28');await both('s=>s.chart===28','chart 28');for(const m of ['horizontal','vertical','single']){await key(phone,m);await both(`s=>s.mask==='${m}'`,m);}
  await key(phone,'right');await both('s=>s.col===1','right');await key(phone,'down');await both('s=>s.row===1','down');
  await key(phone,'chart:6');await key(phone,'rg');await both('s=>s.chart===6&&s.rg','rg');
  // 2026-12-08 phone fit: main power is inside the ⋯ menu on the phone remote (anti-mistouch).
  await phone.locator('#remote-more>summary').tap();await phone.locator('#main-power').tap();await both('s=>!s.power','power off');await phone.locator('#main-power').tap();await both('s=>s.power&&s.chart===1','power on');await phone.locator('#remote-more .remote-more-close').tap();
  await key(phone,'chart:12');await both('s=>s.chart===12','chart 12');
  log(`Commands over PeerJS: 8 charts, 3 masks, arrows, R/G, main power all applied on screen and mirrored back; round trip ms ${rtts.join('/')} (max ${Math.max(...rtts)})`);
  await screen.screenshot({path:SHOTS+'02-screen-linked-1280.png'});await phone.screenshot({path:SHOTS+'03-phone-linked-390.png',fullPage:true});
  if(await overflow(phone))throw Error('phone remote overflows at 390');
  // 3. Link drop (like phone lock): cut the RTCPeerConnection; screen changes chart meanwhile; phone must reconnect and back-fill state.
  await phone.evaluate(()=>window.__pcs.forEach(pc=>pc.close()));const tDrop=Date.now();
  await until(phone,()=>!remoteLink.peerOpen,null,'drop detected',10000);
  await screen.locator('details:has(#chart-list) summary').click();await screen.locator('#chart-list [data-chart="20"]').click();
  await until(phone,()=>remoteLink.connected&&remoteLink.peerOpen&&remoteLink.state?.chart===20,null,'phone reconnects and back-fills chart 20',20000);
  log(`Data link cut on phone; screen changed to chart 20 meanwhile; phone auto-reconnected and shows chart 20 after ${((Date.now()-tDrop)/1000).toFixed(1)} s`);
  await key(phone,'chart:9');await both('s=>s.chart===9','chart 9 after reconnect');
  // 4. Phone page reload (tab killed): new page reconnects with QR token and receives current state.
  await phone.reload();await until(phone,()=>remoteLink.connected&&remoteLink.state?.chart===9,null,'reloaded phone back-fills chart 9',25000);
  await phone.screenshot({path:SHOTS+'04-phone-after-reconnect-390.png',fullPage:true});log('Phone page reload: reconnected automatically and restored chart 9 from screen');
  // 5. Third browser tries to join while phone is active -> busy.
  const bX=await launch(),intruder=await open(bX,BASE+'?role=remote&code='+code,true,'intruder');
  await until(intruder,()=>document.getElementById('link-text').textContent.includes('另一個遙控器'),null,'second phone told busy',25000);
  if(await screen.evaluate(()=>remoteModel.chart)!==9)throw Error('busy phone changed chart');log('Third browser with the same code is refused as busy while the first phone is linked');
  await intruder.context().close();
  // 6. Manual code entry needs 允許 on the screen.
  await phone.context().close();await screen.waitForTimeout(6000);
  const bM=await launch(),manual=await open(bM,BASE+'?role=remote',true,'manual');
  await manual.fill('#link-code-input',code);await manual.locator('#link-join button').tap();
  await until(manual,()=>window.remoteLink?.pending===true,null,'manual phone waits for allow',30000);await until(screen,()=>!document.getElementById('link-request').hidden,null,'screen shows allow',5000);
  await manual.screenshot({path:SHOTS+'05-phone-manual-waiting-allow-390.png',fullPage:true});await screen.evaluate(()=>scrollTo(0,0));await screen.screenshot({path:SHOTS+'06-screen-allow-request-1280.png'});
  await key(manual,'chart:3');await screen.waitForTimeout(800);if(await screen.evaluate(()=>remoteModel.chart)!==9)throw Error('unallowed phone changed chart');
  await screen.locator('#link-allow').click();await until(manual,()=>remoteLink.connected&&remoteLink.hasToken&&location.search.includes('k='),null,'allowed manual phone connects',10000);
  await key(manual,'chart:3');await until(screen,()=>remoteModel.chart===3,null,'manual chart 3',8000);
  log('Manual 6-digit code: phone waits, key ignored until 允許; after 允許 it controls the screen and keeps a token for reconnects');
  await manual.context().close();
  // 7. Failures: unknown code, broker blocked, library missing -> clear Chinese message + standalone still usable.
  const bF=await launch();
  const lost=await open(bF,BASE+'?role=remote&code='+String((+code+500000)%1e6).padStart(6,'0'),true,'lost');
  await until(lost,()=>remoteLink.netState==='no-screen',null,'unknown code message',30000);if(await overflow(lost))throw Error('error state overflows 390');
  await lost.screenshot({path:SHOTS+'07-phone-no-screen-390.png',fullPage:true});const lostText=await lost.locator('#link-text').textContent();
  // WebSockets bypass page.route, so this browser resolves the PeerJS broker to a dead local port (simulates the public service being down).
  const bDown=await launch(['--host-resolver-rules=MAP *.peerjs.com 127.0.0.1:9']);const fctx=await bDown.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const blocked=await fctx.newPage();blocked.on('pageerror',e=>errors.push('blocked: '+e.message));
  await blocked.goto(BASE+'?role=screen');await until(blocked,()=>remoteLink.netState==='service',null,'broker blocked message',30000);if(await overflow(blocked))throw Error('screen error overflows 390');
  await blocked.screenshot({path:SHOTS+'08-screen-service-down-390.png',fullPage:true});const blockedText=await blocked.locator('#link-text').textContent();
  await blocked.locator('.link-panel a[href="remote.html"]').tap();await blocked.waitForURL(/remote\.html$/);await blocked.locator('[data-key="chart:4"]').tap();if(await blocked.evaluate(()=>remoteModel.chart)!==4)throw Error('standalone after failure');
  if(await overflow(blocked))throw Error('standalone overflows 390');await blocked.evaluate(()=>scrollTo(0,0));await blocked.waitForTimeout(150);await blocked.screenshot({path:SHOTS+'09-standalone-after-fallback-390.png',fullPage:true});
  const lctx=await bF.newContext();await lctx.route(/vendor\/peerjs/,r=>r.abort());const nolib=await lctx.newPage();await nolib.goto(BASE+'?role=remote&code=123456');await until(nolib,()=>remoteLink.netState==='failed',null,'library failed message',10000);const nolibText=await nolib.locator('#link-text').textContent();
  log('Failure messages: unknown code「'+lostText+'」; broker blocked「'+blockedText+'」; library missing「'+nolibText+'」; 改用單機模式 link → standalone works at 390');
  // 8. 390 px for the screen role too.
  await screen.setViewportSize({width:390,height:844});await screen.waitForTimeout(200);if(await overflow(screen))throw Error('screen overflows at 390');await screen.screenshot({path:SHOTS+'10-screen-390.png',fullPage:true});
  log('390x844: screen, phone remote, manual entry, error states and standalone have no horizontal overflow');
  const pageText=await (await fetch(BASE)).text();if(/<script[^>]+src=["']https?:/i.test(pageText))throw Error('external script tag');
  log('remote.html loads no script from another site (PeerJS/QR served from docs/modes/vendor)');
 }catch(e){errors.push('FAIL: '+e.message);}
 for(const b of browsers)await b.close().catch(()=>{});
 const out={ok:!errors.length,errors,report,at:new Date().toISOString()};fs.writeFileSync(SHOTS+'result.json',JSON.stringify(out,null,1));console.log(JSON.stringify(out,null,1));process.exit(out.ok?0:1);
})();

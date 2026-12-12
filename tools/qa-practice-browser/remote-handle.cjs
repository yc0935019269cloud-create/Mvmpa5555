// 手機當檢影鏡握把驗收（手機遙控連動計畫 階段四，2026-12-08）：2D 驗光頁開遙控練習模式當主機，手機（390×844／390×700）用同一個配對，
// 在「⋯」選單切到檢影鏡握把：轉套筒 → 電腦光條角度一致；連續滑動 → 電腦光條跟著走、不明顯落後；拖過瞳孔中央才記一次掃描；
// 切回遙控器後照片按鍵照常可用、一屏不捲動；握把畫面也一屏；全程不出現順／逆動字樣。
// Usage: node remote-handle.cjs [refractionURL] [shotDir] [bc|peer]   (bc = same browser, BroadcastChannel; peer = two browser processes over PeerJS)
const {chromium}=require(process.env.PW_CORE||'playwright-core');
// 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
{const _l=chromium.launch.bind(chromium);chromium.launch=async o=>{const b=await _l(o),nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.addInitScript(()=>{try{localStorage.setItem('clinic.2d.exam-mode.v1','guided');}catch{}});return c;};return b;};}const fs=require('fs');
const URL0=process.argv[2]||'http://127.0.0.1:9046/modes/refraction.html',SHOTS=process.argv[3]||'E:/主控台/報告/retino24截圖/',MODE=process.argv[4]||'bc';fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const t0=Date.now(),report=[],errors=[],browsers=[];const log=s=>{report.push(s);console.log('['+((Date.now()-t0)/1000).toFixed(1)+'s] '+(typeof s==='string'?s:JSON.stringify(s)));};
 const launch=async()=>{const b=await chromium.launch(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{});browsers.push(b);return b;};
 const watch=(p,name)=>{p.on('pageerror',e=>errors.push(name+': '+e.message));};
 try{
 const bA=await launch(),ctxA=await bA.newContext({viewport:{width:1366,height:768}}),doc=await ctxA.newPage();watch(doc,'doctor');doc.setDefaultTimeout(20000);
 await doc.goto(URL0);await doc.getByRole('button',{name:'設定完成，開始驗光',exact:true}).click();
 await doc.locator('#remote-practice-toggle').check();await doc.waitForFunction(()=>window.remotePracticeLink&&document.getElementById('rp-code').textContent);
 const {code,joinURL}=await doc.evaluate(()=>({code:remotePracticeLink.code,joinURL:remotePracticeLink.joinURL}));log('practice mode on, code '+code);
 if(MODE==='peer')await doc.waitForFunction(()=>remotePracticeLink.netState==='ready',null,{timeout:30000});
 const ctxB=MODE==='peer'?await(await launch()).newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}):ctxA;const phone=await ctxB.newPage();watch(phone,'phone');phone.setDefaultTimeout(20000);
 if(MODE!=='peer')await phone.setViewportSize({width:390,height:844});
 await phone.goto(joinURL);await phone.waitForFunction(()=>window.remoteLink?.connected,null,{timeout:45000});await doc.waitForFunction(()=>remotePracticeLink.connected,null,{timeout:15000});log('phone linked via '+MODE);
 if(MODE!=='peer')await doc.bringToFront();
 await phone.waitForFunction(()=>window.retinoHandle,null,{timeout:10000});
 // 遙控器模式：畫面與原本相同（握把區隱藏、照片可見、選單裡多一顆切換鈕）
 const r0=await phone.evaluate(()=>({handle:!document.getElementById('retino-handle').hidden,photo:!!document.querySelector('.remote-photo')?.getBoundingClientRect().height,sw:!!document.querySelector('#remote-more #rh-switch'),scroll:document.documentElement.scrollHeight-innerHeight}));
 if(r0.handle||!r0.photo||!r0.sw||r0.scroll>1)throw Error('remote mode changed '+JSON.stringify(r0));log('remote mode unchanged; switch lives in ⋯ menu');
 // 切到握把
 await phone.locator('#remote-more>summary').click();await phone.locator('#rh-switch').click();
 await phone.waitForFunction(()=>!document.getElementById('retino-handle').hidden&&document.getElementById('rh-status').textContent.includes('已連線'),null,{timeout:8000});
 const lay=async()=>phone.evaluate(()=>{const r=id=>{const b=document.getElementById(id).getBoundingClientRect();return [Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)];};return {photoHidden:!document.querySelector('.remote-photo').getBoundingClientRect().height,scroll:document.documentElement.scrollHeight-innerHeight,overX:document.documentElement.scrollWidth-innerWidth,back:r('rh-back'),sleeve:r('rh-sleeve'),turn:r('rh-turn'),pad:r('rh-pad'),vh:innerHeight,status:document.getElementById('rh-status').textContent};});
 let L1=await lay();if(!L1.photoHidden||L1.scroll>1||L1.overX>1||L1.pad[3]<300||L1.sleeve[3]<44||L1.back[3]<44||L1.pad[1]+L1.pad[3]>L1.vh)throw Error('handle layout 390x844 '+JSON.stringify(L1));log({handle390x844:L1});
 await phone.screenshot({path:SHOTS+'remote4-handle-390x844.png'});
 // 套筒：拖曳 → 電腦角度一致
 const sb=L1.sleeve,sy=sb[1]+sb[3]/2;const angles=[];
 for(const dx of [40,-80]){await phone.mouse.move(sb[0]+sb[2]/2,sy);await phone.mouse.down();await phone.mouse.move(sb[0]+sb[2]/2+dx,sy,{steps:10});await phone.mouse.up();
  const pa=await phone.evaluate(()=>retinoHandle.angle);await doc.waitForFunction(a=>RetinoControl.get().angle===a,pa,{timeout:3000});const da=await doc.evaluate(()=>({a:RetinoControl.get().angle,input:document.getElementById('streak-angle').value}));if(String(pa)!==da.input)throw Error('angle mismatch '+pa+' vs '+JSON.stringify(da));angles.push([pa,da.a]);}
 await phone.locator('#rh-turn').click();const pt=await phone.evaluate(()=>retinoHandle.angle);await doc.waitForFunction(a=>RetinoControl.get().angle===a,pt,{timeout:3000});angles.push([pt,pt]);
 log({sleeveAngles_phone_vs_pc:angles});
 // 回到 90°（垂直光條，左右滑掃描）
 await doc.evaluate(()=>RetinoControl.set({angle:90}));await phone.waitForFunction(()=>retinoHandle.angle===90,null,{timeout:4000});
 // 掃描區：只在一側滑（不算）、拖過中央（加一）；邊滑邊取樣電腦與手機的光條位置
 const pad=L1.pad,cx=pad[0]+pad[2]/2,cy=pad[1]+pad[3]/2,h=Math.min(pad[2],pad[3])/2;
 const n0=await doc.evaluate(()=>RetinoControl.get().sweepCount);
 await phone.mouse.move(cx+0.2*h,cy);await phone.mouse.down();await phone.mouse.move(cx+0.9*h,cy,{steps:8});await phone.mouse.up();await phone.waitForTimeout(300);
 const n1=await doc.evaluate(()=>RetinoControl.get().sweepCount);if(n1!==n0)throw Error('one-side swipe counted');
 await phone.waitForTimeout(900);
 const samples=[];await phone.mouse.move(cx-0.9*h,cy);await phone.mouse.down();
 for(let i=1;i<=24;i++){const x=cx+(-0.9+1.8*i/24)*h;await phone.mouse.move(x,cy);await phone.waitForTimeout(16);if(i%4===0){const ps=await phone.evaluate(()=>retinoHandle.sweep);await phone.waitForTimeout(60);const ds=await doc.evaluate(()=>RetinoControl.get().sweep);samples.push([+ps.toFixed(2),+ds.toFixed(2)]);}}
 await phone.mouse.up();await phone.waitForTimeout(300);
 const n2=await doc.evaluate(()=>RetinoControl.get().sweepCount),scans=await doc.evaluate(()=>RetinoControl.get().scans);
 if(n2!==n1+1)throw Error('swipe across pupil should add 1: '+n1+'→'+n2);
 const worst=Math.max(...samples.map(([a,b])=>Math.abs(a-b)));if(worst>0.12)throw Error('pc streak lags phone by '+worst+' '+JSON.stringify(samples));
 log({swipe:{counted:n2-n1,scans,samples_phone_vs_pc_after60ms:samples,worstGap:+worst.toFixed(3)}});
 // 延遲：手機送出到電腦套用的時間（10 次）
 const lat=[];for(let i=0;i<10;i++){const x=(i%2?0.6:-0.6);const t=Date.now();await phone.evaluate(x=>remoteLink.send({type:'retino',x,y:0,phase:'move'}),x);await doc.waitForFunction(v=>Math.abs(RetinoControl.get().sweep-v)<0.02,-1.2*x,{timeout:3000,polling:5});/* 光條 90°：s = -1.2·x */lat.push(Date.now()-t);}
 log({latencyMs:lat,max:Math.max(...lat)});
 await doc.screenshot({path:SHOTS+'remote4-host-1366.png'});
 // 不出現順／逆動字樣
 for(const [p,n] of [[phone,'phone'],[doc,'doctor']]){const t=await p.locator('body').innerText();if(/順動|逆動/.test(t))throw Error(n+' shows with/against text');}
 // 390×700 也一屏
 // 同一瀏覽器時手機頁在背景（resize 事件要等畫面更新才送）；實機手機頁本來就在前景，所以量版面前先切到前景。
 if(MODE!=='peer')await phone.bringToFront();await phone.setViewportSize({width:390,height:700});await phone.waitForTimeout(400);const L2=await lay();if(L2.scroll>1||L2.pad[3]<220||L2.pad[1]+L2.pad[3]>L2.vh)throw Error('handle layout 390x700 '+JSON.stringify(L2));log({handle390x700:L2});
 await phone.screenshot({path:SHOTS+'remote4-handle-390x700.png'});
 // 非檢影步驟：顯示提示
 if(MODE!=='peer')await doc.bringToFront();
 await doc.evaluate(()=>RetinoControl.set({on:false}));await phone.waitForFunction(()=>document.getElementById('rh-status').textContent.includes('收起'),null,{timeout:4000});await doc.evaluate(()=>RetinoControl.set({on:true}));log('host lowered → phone says 已收起');
 // 切回遙控器：照片按鍵照常（一屏）
 await phone.locator('#rh-back').click();await phone.waitForTimeout(300);
 const r1=await phone.evaluate(()=>({handle:!document.getElementById('retino-handle').hidden,photo:document.querySelector('.remote-photo').getBoundingClientRect().height,scroll:document.documentElement.scrollHeight-innerHeight}));
 if(r1.handle||r1.photo<300||r1.scroll>1)throw Error('back to remote '+JSON.stringify(r1));
 await phone.locator('#remote-host [data-key="chart:5"]').click();await doc.waitForFunction(()=>RemotePractice.model.chart===5,null,{timeout:4000});log('back to remote: photo '+Math.round(r1.photo)+'px, chart key 5 reached the PC');
 await phone.screenshot({path:SHOTS+'remote4-back-to-remote-390x700.png'});
 if(errors.length)throw Error('page errors: '+errors.join(' | '));
 console.log('RESULT '+JSON.stringify({ok:true,mode:MODE,seconds:Math.round((Date.now()-t0)/1000)}));
 }catch(e){console.log('FAIL '+(e.stack||e));process.exitCode=1;}finally{fs.writeFileSync(SHOTS+'remote4-'+MODE+'-result.json',JSON.stringify({report,errors},null,1));for(const b of browsers)await b.close().catch(()=>{});}
})();

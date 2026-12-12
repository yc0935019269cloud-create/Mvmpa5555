// 自由驗光室驗收（2026-12-12）：預設自由模式；問診所有題任何步驟都能問，回答依目前鏡片狀態（霧視前後 0.7）；
// 步驟只是參考（下一步不檢查缺項）、本步工具列一直在；切到引導模式恢復原本灰掉；選擇記在 localStorage；
// 手機遙控器（同瀏覽器 BroadcastChannel 配對）的問診輪盤同樣不灰掉，在檢影步驟問視力也有回答。
// Usage: node free-room.cjs [baseURL] [shotDir]   needs playwright-core (PW_CORE) and optionally PW_CHROME.
const {chromium}=require(process.env.PW_CORE||'playwright-core');const fs=require('fs');
const BASE=process.argv[2]||'http://127.0.0.1:9147/modes/',SHOTS=process.argv[3]||'./free-shots/';fs.mkdirSync(SHOTS,{recursive:true});
const proof=[],errors=[];const ok=(c,m)=>{if(!c)throw new Error('FAIL: '+m);proof.push('✓ '+m);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const noVoice=ctx=>ctx.addInitScript(()=>{Object.defineProperty(window,'speechSynthesis',{value:{speak(){},cancel(){},getVoices(){return [];}},configurable:true});window.SpeechSynthesisUtterance=function(t){this.text=t;};});
async function start(page){await page.goto(BASE+'refraction.html');await page.getByRole('button',{name:'設定完成，開始驗光',exact:true}).click();await page.waitForSelector('#instrument-host .aw-face',{state:'attached'});}
const caption=page=>page.evaluate(()=>document.getElementById('jcc-sequence').textContent);
const tap=async(page,cat)=>{await page.locator(`#instrument-host [data-aw-cat="${cat}"]:visible`).first().click();await sleep(150);return caption(page);};
const askKey=async(page,k)=>{const r=await page.evaluate(k=>AskWheel.ask(k),k);await sleep(120);return {r,c:await caption(page)};};
(async()=>{const br=await chromium.launch({args:['--mute-audio'],...(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{})});let pass=false;
 try{
 const ctx=await br.newContext({viewport:{width:1366,height:768}});await noVoice(ctx);const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);await start(page);
 ok((await page.locator('#exam-mode-toggle').textContent()).includes('自由驗光室'),'預設模式＝自由驗光室（頁首切換鈕）');
 ok(await page.evaluate(()=>refractionGame.free===true&&document.body.classList.contains('free-room')),'模型 game.free 打開');
 ok(await page.evaluate(()=>refractionGame.def.phase==='ret'),'起始參考步驟仍是檢影（STEP 01）');
 ok(/^自由驗光室 · 參考 STEP/.test(await page.locator('#phase-counter').textContent()),'STEP 標示改為「自由驗光室 · 參考」');
 const avail=await page.evaluate(()=>AskWheel.availMap());ok(Object.values(avail).every(v=>v===''),`檢影步驟：輪盤 ${Object.keys(avail).length} 題全部可問（沒有灰掉）`);
 ok(await page.evaluate(()=>[...document.querySelectorAll('#instrument-host .aw-face [data-aw-cat]')].every(b=>!b.classList.contains('aw-off'))),'六顆類別按鈕都不是灰色');
 // 本步工具列在檢影步驟也一直在
 const tools=await page.evaluate(()=>[...document.querySelectorAll('#phase-tools [data-action]')].filter(b=>!b.disabled&&b.offsetParent).map(b=>b.dataset.action));
 ok(['wd','fog','read','sphere','duo'].every(a=>tools.includes(a)),'檢影步驟就能用：扣工作距離、霧視、核對 VA、比較球面、問紅綠（'+tools.join(',')+'）');
 ok(await page.locator('#record').isVisible()&&(await page.locator('#advance').textContent()).includes('參考'),'「記錄目前度數」顯示、「完成此步」改為「下一步（參考）」');
 // 雙眼開放時問視力 → 雙眼 VA（不再是「不適合問」）
 let c=await tap(page,'va');ok(/病患/.test(c)&&!/不適合/.test(c),'檢影步驟短按「視力」得到病患回答：'+c.replace(/\n/g,' '));
 // 0.7 依實際鏡片：右眼放最終處方 → 看得到；加 +1.00 霧視 → 看不到
 await page.evaluate(()=>{const g=refractionGame;Object.assign(g.phoro.OD,g.truth.OD);g.setTestEye('OD');});
 let r=await askKey(page,'fog07');let va=await page.evaluate(()=>refractionGame.acuity('OD'));
 ok(va>=.7&&/看得到/.test(r.c)&&r.c.includes('目前 VA '+va.toFixed(1)),`沒霧視（右眼戴最終處方）問 0.7 → 看得到（VA ${va.toFixed(1)}）`);
 await page.evaluate(()=>{const g=refractionGame;g.stepSph('OD',1);});
 r=await askKey(page,'fog07');va=await page.evaluate(()=>refractionGame.acuity('OD'));
 ok(va<.7&&/看不到/.test(r.c),`加 +1.00 霧視後問 0.7 → 看不到（VA ${va.toFixed(2)}）`);
 // 霧視按鈕：不在 MPMVA 步也能按，參考步驟跟到右眼第一次 MPMVA，不自動改遮蓋
 const occ0=await page.evaluate(()=>JSON.stringify(refractionGame.phoro.occ));
 await page.locator('#phase-tools [data-action="fog"]').click();await sleep(100);
 ok(await page.evaluate(()=>refractionGame.def.id==='OD.mp1'),'檢影步驟按「霧視」→ 參考步驟跟到右眼第一次 MPMVA');
 ok(occ0===await page.evaluate(()=>JSON.stringify(refractionGame.phoro.occ)),'跟步驟時不自動改遮蓋');
 // JCC 沒放入就問 → 病患照實說
 r=await askKey(page,'jcc');ok(r.r.ok&&/前面沒有翻轉的鏡片/.test(r.c),'JCC 沒放入就問 → 病患：「前面沒有翻轉的鏡片…」');
 // 放入 JCC 再問 → 正常比較回答
 await page.evaluate(()=>{const g=refractionGame;Object.assign(g.phoro.OD,g.truth.OD);g.setJccInserted(true);});
 r=await askKey(page,'jcc');await page.waitForFunction(()=>!Practice2DUI.busy,null,{timeout:15000});c=await caption(page);ok(/第一片|第二片|差不多/.test(c),'放入 JCC 後問 → 一／二面比較回答');
 await page.evaluate(()=>refractionGame.setJccInserted(false));
 // 紅綠：任何步驟都能問，自動換紅綠視標
 r=await askKey(page,'duo');await page.waitForFunction(()=>!Practice2DUI.busy,null,{timeout:15000});c=await caption(page);
 ok(/紅色|綠色|差不多/.test(c)&&await page.evaluate(()=>Practice2DUI.chart==='duo'),'問紅綠 → 換成紅綠視標並回答：'+c.replace(/\n/g,' '));
 // 雙眼題（未做平衡）：雙眼開放看到一個
 await page.evaluate(()=>{const g=refractionGame;g.setOcc('OS',false);g.setOcc('OD',false);});
 r=await askKey(page,'two');ok(/只有一個/.test(r.c),'未做雙眼平衡問「看到幾個」→ 只有一個');
 // 下一步（參考）不檢查缺項
 const st0=await page.evaluate(()=>refractionGame.stage);await page.locator('#advance').click();await sleep(100);
 ok(await page.evaluate(s=>refractionGame.stage===s+1,st0),'「下一步（參考）」缺項也能前進，只在字幕列出略過的項目');
 // 雙眼平衡開始鈕不需先完成 mp2
 ok(await page.evaluate(()=>{const b=document.querySelector('#balance-host [data-pb="start-vpd"]');return !!b&&!b.disabled;}),'雙眼平衡開始鈕可按（不必先完成兩眼第二次 MPMVA）');
 // 沒有任何按鈕因步驟而停用（工作距離鎖定除外）
 const dis=await page.evaluate(()=>[...document.querySelectorAll('#practice button')].filter(b=>b.disabled&&b.offsetParent&&!b.dataset.wd).map(b=>b.textContent.trim()));ok(!dis.length,'畫面上沒有被停用的按鈕'+(dis.length?'：'+dis.join('、'):''));
 await page.evaluate(()=>{scrollTo(0,0);});await tap(page,'va');await sleep(100);await page.screenshot({path:SHOTS+'free-desktop.png'});
 // 切到引導 → 原本灰掉；重新整理後記住
 await page.locator('#exam-mode-toggle').click();ok(await page.evaluate(()=>refractionGame.free===false&&localStorage.getItem('clinic.2d.exam-mode.v1')==='guided'),'切到引導模式並記住');
 await page.evaluate(()=>{const g=refractionGame;g.stage=0;g.enter();g.emit();});c=await tap(page,'va');ok(/現在不適合問/.test(c),'引導模式檢影步驟問視力 → 照舊灰掉說明原因');
 await page.reload();await page.getByRole('button',{name:'設定完成，開始驗光',exact:true}).click();await page.waitForSelector('#instrument-host .aw-face',{state:'attached'});
 ok((await page.locator('#exam-mode-toggle').textContent()).includes('引導')&&await page.evaluate(()=>!refractionGame.free),'重新整理後仍是引導模式');
 await page.locator('#exam-mode-toggle').click();ok(await page.evaluate(()=>refractionGame.free===true),'切回自由驗光室');
 ok(!JSON.parse(await page.evaluate(()=>JSON.stringify(refractionGame.serialize()))).state.hasOwnProperty('free'),'game.free 不寫進病例存檔');
 await ctx.close();
 // ---------- 390 寬 ----------
 const m=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});await noVoice(m);const mp=await m.newPage();mp.on('pageerror',e=>errors.push(e.message));mp.setDefaultTimeout(15000);await start(mp);
 await mp.locator('#instrument-host .aw-row').scrollIntoViewIfNeeded();c=await tap(mp,'va');ok(/病患/.test(c),'390 寬：檢影步驟點「視力」得到回答');
 const over=await mp.evaluate(()=>document.documentElement.scrollWidth-innerWidth);ok(over<=1,'390 寬頁首加入模式鈕後沒有橫向溢出（'+over+'px）');
 await mp.evaluate(()=>scrollTo(0,0));await mp.screenshot({path:SHOTS+'free-390-top.png'});
 await mp.locator('#instrument-host .aw-row').scrollIntoViewIfNeeded();await mp.evaluate(()=>scrollBy(0,-140));await mp.screenshot({path:SHOTS+'free-390.png'});
 await m.close();
 // ---------- 手機遙控器 ----------
 const rc=await br.newContext({viewport:{width:1366,height:768}});await noVoice(rc);const host=await rc.newPage();host.on('pageerror',e=>errors.push(e.message));await start(host);
 await host.locator('#remote-practice-toggle').check();await host.waitForSelector('#rp-code');await host.waitForFunction(()=>/\d{6}/.test(document.getElementById('rp-code').textContent));const code=(await host.locator('#rp-code').textContent()).match(/\d{6}/)[0];
 const phone=await rc.newPage();phone.on('pageerror',e=>errors.push(e.message));await phone.setViewportSize({width:390,height:844});await phone.goto(BASE+'remote.html?role=remote&code='+code);
 await phone.waitForSelector('#ask-remote:not([hidden])',{timeout:15000});await sleep(400);
 ok(await phone.evaluate(()=>[...document.querySelectorAll('#ask-remote [data-aw-cat]')].every(b=>!b.classList.contains('aw-off'))),'遙控器：檢影步驟六類問診按鈕都不灰');
 await phone.locator('#ask-remote [data-aw-cat="va"]').click();
 await host.waitForFunction(()=>/病患/.test(document.getElementById('jcc-sequence').textContent),null,{timeout:8000});ok(true,'遙控器在檢影步驟點「視力」→ 驗光頁出現病患回答：'+(await caption(host)).replace(/\n/g,' '));
 await phone.waitForFunction(()=>/病患/.test(document.querySelector('#ask-remote .aw-reply').textContent),null,{timeout:8000});ok(true,'遙控器收到回答');
 await phone.screenshot({path:SHOTS+'free-remote-390.png'});
 await rc.close();
 pass=!errors.length;if(errors.length)proof.push('✗ page errors: '+errors.join(' | '));
 }catch(e){proof.push('✗ '+e.message);}finally{await br.close();}
 console.log(proof.join('\n'));console.log(pass?'FREE-ROOM PASS':'FREE-ROOM FAIL');process.exitCode=pass?0:1;})();

// 問診按鈕＋長按輪盤驗收（2026-12-12）：桌機滑鼠長按出輪盤、拖選發問；VA／JCC／0.7 霧視三題回答與模型一致；
// 不合時機的題灰掉只說明原因；按鈕不蓋住 CYL/AXIS 轉盤、A/P、JCC；390 寬觸控長按（CDP 觸控事件）出輪盤且頁面不捲動；
// 手機遙控器頁（同瀏覽器 BroadcastChannel 配對）長按輪盤送題到驗光頁並收到回答。
// Usage: node ask-wheel.cjs [baseURL] [shotDir]   needs playwright-core (PW_CORE) and optionally PW_CHROME.
const {chromium}=require(process.env.PW_CORE||'playwright-core');
// 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
{const _l=chromium.launch.bind(chromium);chromium.launch=async o=>{const b=await _l(o),nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.addInitScript(()=>{try{localStorage.setItem('clinic.2d.exam-mode.v1','guided');}catch{}});return c;};return b;};}const fs=require('fs');
const BASE=process.argv[2]||'http://127.0.0.1:9147/modes/',SHOTS=process.argv[3]||'./wheel-shots/';fs.mkdirSync(SHOTS,{recursive:true});
const proof=[],errors=[];const ok=(c,m)=>{if(!c)throw new Error('FAIL: '+m);proof.push('✓ '+m);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function start(page){await page.goto(BASE+'refraction.html');await page.evaluate(()=>{localStorage.clear();sessionStorage.clear();});await page.goto(BASE+'refraction.html');
 await page.getByRole('button',{name:'設定完成，開始驗光',exact:true}).click();await page.waitForSelector('#instrument-host .aw-face',{state:'attached'});}
// 直接把流程推進到某一步（以模型操作代替旋鈕）
const toStage=(page,id)=>page.evaluate(id=>{const g=refractionGame,S=RefractionPractice.stages;for(const e of ['OD','OS']){g.records[e].ret={rx:g.trueRx(e)};}
 g.wdApplied=true;for(const e of ['OD','OS']){Object.assign(g.phoro[e],g.trueRx(e));}g.stage=S.findIndex(s=>s.id===id);g.enter();g.emit();},id);
const caption=page=>page.evaluate(()=>document.getElementById('jcc-sequence').textContent);
async function wheelPick(page,cat,key,{touch=null}={}){const b=await page.locator(`#instrument-host [data-aw-cat="${cat}"]:visible`).first().boundingBox();const x=b.x+b.width/2,y=b.y+b.height/2;
 if(touch){await touch('touchStart',x,y);}else{await page.mouse.move(x,y);await page.mouse.down();}
 await sleep(520);const w=await page.evaluate(()=>{const el=document.getElementById('ask-wheel');const r=el.getBoundingClientRect();return {shown:!el.hidden,cx:r.left+r.width/2,cy:r.top+r.height/2,keys:[...el.querySelectorAll('[data-k]')].map(g=>g.dataset.k)};});
 ok(w.shown,`長按「${cat}」${touch?'（觸控）':'（滑鼠）'}約 0.5 秒出現輪盤：${w.keys.join('、')}`);
 const i=w.keys.indexOf(key),n=w.keys.length,a=-Math.PI/2+i*2*Math.PI/n,tx=w.cx+70*Math.cos(a),ty=w.cy+70*Math.sin(a);
 if(touch){await touch('touchMove',(x+tx)/2,(y+ty)/2);await touch('touchMove',tx,ty);}else{await page.mouse.move((x+tx)/2,(y+ty)/2);await page.mouse.move(tx,ty,{steps:4});}
 const sel=await page.evaluate(()=>document.querySelector('#ask-wheel .aw-sel')?.dataset.k);ok(sel===key,`拖到「${key}」時該格反白`);
 if(touch)await touch('touchEnd');else await page.mouse.up();await sleep(150);ok(await page.evaluate(()=>document.getElementById('ask-wheel').hidden),'放開後輪盤關閉');}
(async()=>{const br=await chromium.launch(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{});let pass=false;
 try{
 // ---------- 桌機 ----------
 const ctx=await br.newContext({viewport:{width:1366,height:768}});await ctx.addInitScript(()=>{Object.defineProperty(window,'speechSynthesis',{value:{speak(){},cancel(){},getVoices(){return [];}},configurable:true});window.SpeechSynthesisUtterance=function(t){this.text=t;};});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);await start(page);
 // 不蓋住轉盤、A/P、JCC
 const hit=await page.evaluate(()=>{const host=document.getElementById('instrument-host'),bs=[...host.querySelectorAll('.aw-face button')].map(b=>b.getBoundingClientRect());const out=[];
  for(const el of host.querySelectorAll('.pfsvg [data-k]')){const r=el.getBoundingClientRect();if(!r.width)continue;for(const b of bs)if(b.left<r.right&&b.right>r.left&&b.top<r.bottom&&b.bottom>r.top)out.push(el.dataset.k+(el.dataset.e||''));}
  return {n:bs.length,out:[...new Set(out)]};});
 ok(hit.n===6,'綠圈區有 6 顆類別按鈕');ok(!hit.out.length,'類別按鈕不與任何可操作旋鈕（CYL/AXIS、A/P、JCC…）重疊'+(hit.out.length?'：'+hit.out.join(','):''));
 // 檢影步驟：視力類全灰，短按只說明原因
 await page.locator('#instrument-host .aw-face [data-aw-cat="va"]').click();ok(/現在不適合問/.test(await caption(page)),'檢影步驟問 VA：灰掉並只說明原因，不給受測者回答');
 // 1st MPMVA：VA（短按預設題）
 await toStage(page,'OD.mp1');await page.locator('#instrument-host .aw-face [data-aw-cat="va"]').click();await sleep(150);
 let c=await caption(page),va=await page.evaluate(()=>refractionGame.acuity());ok(/驗光師：請讀出看得到最小的一行/.test(c)&&c.includes('目前 VA '+va.toFixed(1)),`短按「視力」＝問 VA，回答 VA ${va.toFixed(1)} 與模型一致`);
 // 0.7 霧視確認（未霧視→看得到；霧視 +0.75→看不到）
 await wheelPick(page,'va','fog07');c=await caption(page);va=await page.evaluate(()=>refractionGame.acuity());ok(/看得到 0.7 這一行嗎/.test(c)&&(va>=.7?/「看得到/.test(c):/「看不到/.test(c)),`0.7 霧視確認（未霧視 VA ${va}）：${c.split('\n').pop()}`);
 await page.evaluate(()=>{refractionGame.fog();refractionGame.stepSph('OD',.5);});va=await page.evaluate(()=>refractionGame.acuity());
 await wheelPick(page,'va','fog07');c=await caption(page);ok(va<.7&&/「看不到/.test(c),`霧到看不到 0.7（VA ${va}）時回答「看不到」：${c.split('\n').pop()}`);
 await page.screenshot({path:SHOTS+'wheel-desktop-answer.png'});
 // 截一張輪盤開著的桌機圖
 {const b=await page.locator('#instrument-host .aw-face [data-aw-cat="cmp"]').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await sleep(520);const w=await page.locator('#ask-wheel').boundingBox();await page.mouse.move(w.x+w.width/2+60,w.y+w.height/2-30,{steps:3});await sleep(100);await page.screenshot({path:SHOTS+'wheel-desktop.png'});
  await page.mouse.move(w.x+w.width+80,w.y+w.height+60,{steps:3});await page.mouse.up();await sleep(150);const before=await page.evaluate(()=>refractionGame.events.length);ok(await page.evaluate(()=>document.getElementById('ask-wheel').hidden),'拖出輪盤外放開＝取消（輪盤關閉）');
  ok(before===await page.evaluate(()=>refractionGame.events.length),'取消時沒有發問');}
 // 不合時機：MPMVA 步驟拖選紅綠 → 灰格放開只說明原因
 await wheelPick(page,'rg','duo');ok(/紅綠視標在「紅綠檢查」步驟才出現/.test(await caption(page)),'MPMVA 步驟選紅綠（灰格）放開：只說明原因');
 // MPMVA 變小變黑
 await wheelPick(page,'cmp','darker');ok(/病患：「(比較清楚|只是變小|差不多|反而)/.test(await caption(page)),'MPMVA 加減片：「比較清楚還是只是變小變黑」有回答');
 // JCC
 await toStage(page,'OD.jcc');await page.evaluate(()=>refractionGame.setJccInserted(true,'OD'));const n0=await page.evaluate(()=>refractionGame.h.jccN);
 await wheelPick(page,'ast','jcc');await page.waitForFunction(()=>!document.body.classList.contains('jcc-busy'),null,{timeout:8000});await sleep(200);c=await caption(page);
 ok(/這是 1/.test(c)&&/這是 2/.test(c)&&/病患：(第一片比較清楚|第二片比較清楚|兩片差不多清楚)/.test(c)&&await page.evaluate(n=>refractionGame.h.jccN===n+1,n0),'JCC 一或二：翻面動畫＋病患回答，askJCC 計數 +1');
 // 其他類：近點（近似）
 await wheelPick(page,'etc','npa');ok(/公分開始模糊/.test(await caption(page))&&/近似/.test(await caption(page)),'近點 NPA：簡單回答並註明近似');
 await wheelPick(page,'bino','worth');ok(/近似/.test(await caption(page)),'Worth 4 dot：回答並註明近似');
 await ctx.close();
 // ---------- 390 寬觸控 ----------
 const m=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const mp=await m.newPage();mp.on('pageerror',e=>errors.push(e.message));mp.setDefaultTimeout(15000);await start(mp);
 ok(await mp.locator('#instrument-host .aw-row').isVisible()&&!(await mp.locator('#instrument-host .aw-face').isVisible()),'390 寬：類別按鈕移到儀器圖正下方一列（綠圈區留空）');
 const rowH=await mp.evaluate(()=>Math.min(...[...document.querySelectorAll('#instrument-host .aw-row button')].map(b=>b.getBoundingClientRect().height)));ok(rowH>=44,'390 寬按鈕高 ≥ 44px：'+rowH);
 await toStage(mp,'OD.mp1');await mp.locator('#instrument-host .aw-row').scrollIntoViewIfNeeded();await sleep(200);
 const cdp=await m.newCDPSession(mp);let tp={x:0,y:0};const touch=async(type,x=tp.x,y=tp.y)=>{tp={x,y};await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});};
 const sy0=await mp.evaluate(()=>scrollY);
 // 截圖：輪盤開著
 {const b=await mp.locator('#instrument-host .aw-row [data-aw-cat="va"]').boundingBox();await touch('touchStart',b.x+b.width/2,b.y+b.height/2);await sleep(520);await touch('touchMove',b.x+b.width/2+30,b.y+b.height/2-90);await sleep(120);await mp.screenshot({path:SHOTS+'wheel-390.png'});await touch('touchEnd');await sleep(150);}
 await wheelPick(mp,'va','read',{touch});c=await caption(mp);ok(/病患：目前 VA/.test(c),'觸控長按拖選「讀最小一行」得到回答');
 ok(Math.abs(await mp.evaluate(()=>scrollY)-sy0)<2,'觸控拖曳時頁面沒有捲動');
 await m.close();
 // ---------- 手機遙控器（同瀏覽器 BroadcastChannel） ----------
 const r=await br.newContext({viewport:{width:1366,height:768}});const host=await r.newPage();host.on('pageerror',e=>errors.push(e.message));await start(host);await toStage(host,'OD.mp1');
 await host.locator('#remote-practice-toggle').check();await host.waitForSelector('#rp-code');await host.waitForFunction(()=>/\d{6}/.test(document.getElementById('rp-code').textContent));const code=(await host.locator('#rp-code').textContent()).match(/\d{6}/)[0];
 const phone=await r.newPage();phone.on('pageerror',e=>errors.push(e.message));await phone.setViewportSize({width:390,height:844});await phone.goto(BASE+'remote.html?role=remote&code='+code);
 await phone.waitForSelector('#ask-remote:not([hidden])',{timeout:15000});ok(true,'手機遙控器連上驗光頁後出現問診按鈕列');
 const pb=await phone.locator('#ask-remote [data-aw-cat="va"]').boundingBox();await phone.mouse.move(pb.x+pb.width/2,pb.y+pb.height/2);await phone.mouse.down();await sleep(520);
 const pw=await phone.evaluate(()=>{const el=document.getElementById('ask-wheel'),r=el.getBoundingClientRect();return {shown:!el.hidden,cx:r.left+r.width/2,cy:r.top+r.height/2,keys:[...el.querySelectorAll('[data-k]')].map(g=>g.dataset.k)};});ok(pw.shown,'遙控器長按「視力」出現輪盤');
 const i=pw.keys.indexOf('read'),a=-Math.PI/2+i*2*Math.PI/pw.keys.length;await phone.mouse.move(pw.cx+70*Math.cos(a),pw.cy+70*Math.sin(a),{steps:4});await phone.mouse.up();
 // 遙控練習模式下回答依投影幕上的視標（起始 K 卡）而定，所以只查問句＋病患回答。
 await host.waitForFunction(()=>/請讀出看得到最小的一行[\s\S]*病患/.test(document.getElementById('jcc-sequence').textContent),null,{timeout:8000}).catch(async e=>{throw new Error(e.message+' host caption='+await caption(host)+' phone='+await phone.locator('#ask-remote .aw-reply').textContent());});ok(true,'遙控器拖選的題目在驗光頁發問並出現回答字幕：'+(await caption(host)).replace(/\n/g,' '));
 await phone.waitForFunction(()=>/病患/.test(document.querySelector('#ask-remote .aw-reply').textContent),null,{timeout:8000});ok(true,'遙控器收到回答：'+(await phone.locator('#ask-remote .aw-reply').textContent()).replace(/\n/g,' '));
 await phone.screenshot({path:SHOTS+'wheel-remote-390.png'});
 await r.close();
 pass=!errors.length;if(errors.length)proof.push('✗ page errors: '+errors.join(' | '));
 }catch(e){proof.push('✗ '+e.message);}finally{await br.close();}
 console.log(proof.join('\n'));console.log(pass?'ASK-WHEEL PASS':'ASK-WHEEL FAIL');process.exitCode=pass?0:1;})();

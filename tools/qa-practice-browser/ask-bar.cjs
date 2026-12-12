// 問答列＋字幕＋語音驗收（2026-12-08）：13 步＋雙眼平衡（VPD）＋雙眼 MPMVA，步驟操作與問受測者全部只按儀器圖下方的 #ask-bar；
// 鏡片仍用儀器上的旋鈕（這裡以模型的 stepSph／stepCyl／stepAxis 代替拖曳），JCC 放入用問答列。
// 另查：字幕在儀器上方、問答列在儀器下方且不蓋住旋鈕、語音（zh-TW）只唸病患的話、開關記住、遙控練習起始 K 與選 E 後的回答、390px 不跑版。
// Usage: node ask-bar.cjs [refractionURL] [shotDir]   needs playwright-core (PW_CORE) and optionally PW_CHROME.
const {chromium}=require(process.env.PW_CORE||'playwright-core');
// 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
{const _l=chromium.launch.bind(chromium);chromium.launch=async o=>{const b=await _l(o),nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.addInitScript(()=>{try{localStorage.setItem('clinic.2d.exam-mode.v1','guided');}catch{}});return c;};return b;};}const fs=require('fs');
const URL0=process.argv[2]||'http://127.0.0.1:9046/modes/refraction.html',SHOTS=process.argv[3]||'./ask-shots/';fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const b=await chromium.launch(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{});const proof=[],errors=[];let ok=false;
 const ctx=await b.newContext({viewport:{width:1366,height:768}});
 // 記錄語音：用假的 speechSynthesis 收下每次要唸的句子與語言（headless 沒有喇叭）。
 await ctx.addInitScript(()=>{window.__spoken=[];const fake={speak(u){window.__spoken.push({text:u.text,lang:u.lang});},cancel(){},getVoices(){return [{lang:'zh-TW',name:'fake-tw'},{lang:'en-US',name:'fake-en'}];}};
  Object.defineProperty(window,'speechSynthesis',{value:fake,configurable:true});window.SpeechSynthesisUtterance=function(t){this.text=t;this.lang='';};});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
 try{
 await page.goto(URL0);await page.evaluate(()=>{localStorage.clear();sessionStorage.clear();});await page.goto(URL0);
 await page.getByRole('button',{name:'設定完成，開始驗光',exact:true}).click();
 const g=()=>page.evaluate(()=>({eye:refractionGame.activeEye,phase:refractionGame.def.phase,stage:refractionGame.stage,truth:refractionGame.truth,ret:{OD:refractionGame.trueRx('OD'),OS:refractionGame.trueRx('OS')},wd:refractionGame.wdD,missing:refractionGame.missing(),msg:refractionGame.message,jcc:refractionGame.phoro.jcc.mode,balance:!!refractionGame.balance}));
 const keys=()=>page.evaluate(()=>[...document.querySelectorAll('#ask-bar [data-ask]')].map(b=>b.dataset.ask));
 const idle=()=>page.waitForFunction(()=>!Practice2DUI.busy);
 async function ask(k){await page.locator(`#ask-bar [data-ask="${k}"]`).click();await idle();await page.waitForTimeout(30);}
 async function setRx(t){await page.evaluate(t=>{const x=refractionGame,e=x.activeEye;let l=x.lens(e);for(let i=0;i<80&&l.a!==t.a;i++){x.stepAxis(e,Math.sign(((t.a-l.a+270)%180)-90)||1);l=x.lens(e);}
  for(let i=0;i<40&&Math.abs(l.c-t.c)>1e-6;i++){x.stepCyl(e,t.c<l.c?-.25:.25);l=x.lens(e);}for(let i=0;i<120&&Math.abs(l.s-t.s)>1e-6;i++){x.stepSph(e,t.s<l.s?-.25:.25);l=x.lens(e);}},t);}
 async function expectKeys(want,label){const k=await keys();for(const w of want)if(!k.includes(w))throw Error(label+': ask bar lacks '+w+' → '+k.join(','));proof.push(label+': '+k.join(' '));return k;}
 // 版面：字幕在儀器上方、問答列在儀器 SVG 正下方（不重疊，旋鈕不被蓋住）、水平置中。
 async function layout(label){const r=await page.evaluate(()=>{const R=s=>{const b=document.querySelector(s).getBoundingClientRect();return {t:b.top,b:b.bottom,l:b.left,r:b.right};};return {cap:R('#ask-caption'),svg:R('#instrument-host .pface'),bar:R('#ask-bar'),sw:document.documentElement.scrollWidth,iw:innerWidth};});
  if(r.cap.b>r.svg.t+1)throw Error(label+': subtitle overlaps instrument '+JSON.stringify(r));if(r.bar.t<r.svg.b-1)throw Error(label+': ask bar overlaps instrument '+JSON.stringify(r));
  const mid=(r.svg.l+r.svg.r)/2,bmid=(r.bar.l+r.bar.r)/2;if(Math.abs(mid-bmid)>4)throw Error(label+': ask bar not centred under instrument '+JSON.stringify(r));if(r.sw>r.iw+1)throw Error(label+': horizontal overflow '+r.sw+'>'+r.iw);return r;}
 // ---------- 1–2 檢影（儀器上的檢影鏡；記錄與完成此步用問答列） ----------
 for(const e of ['OD','OS']){const s=await g();await expectKeys(['record','advance'],e+' ret');if((await keys()).some(k=>['read','sphere','duo','jcc'].includes(k)))throw Error('ret shows subjective questions');
  await setRx({...s.ret[e],s:s.ret[e].s+s.wd});await page.locator('#scan').click();await page.locator('#streak-turn').click();await page.locator('#scan').click();await ask('record');await ask('advance');}
 await expectKeys(['wd','advance'],'wd');await ask('wd');await ask('advance');
 await expectKeys(['advance'],'va');await ask('advance');
 // ---------- 每眼：MPMVA1、紅綠、JCC、MPMVA2 ----------
 for(const e of ['OD','OS']){const target=(await g()).truth[e];
  await expectKeys(['read','sphere','fog','record','advance'],e+' mp1');await ask('fog');await ask('read');
  const sub=await page.locator('#jcc-sequence').innerText();if(!sub.includes('驗光師：看得到哪一行？')||!sub.includes('病患'))throw Error('subtitle lacks question/answer: '+sub);
  const said=await page.evaluate(()=>window.__spoken.at(-1));if(!said||said.lang!=='zh-TW'||/病患|驗光師|「/.test(said.text))throw Error('speech wrong '+JSON.stringify(said));proof.push({mp1Subtitle:sub,spoken:said});
  if(e==='OD'){await layout('mp1 1366');await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:SHOTS+'ask-mp1-1366.png'});
   // 1366×768：捲到字幕頂端時，字幕＋整台儀器＋問答列要同一屏（錄影構圖）。
   const one=await page.evaluate(()=>{const c=document.getElementById('ask-caption');scrollTo(0,c.getBoundingClientRect().top+scrollY-8);const q=s=>document.querySelector(s).getBoundingClientRect();return {scrollY,cap:Math.round(q('#ask-caption').top),bar:Math.round(q('#ask-bar').bottom)};});
   if(one.cap<0||one.bar>768)throw Error('caption + instrument + ask bar not on one 1366x768 screen '+JSON.stringify(one));proof.push({oneScreen1366:one});await page.screenshot({path:SHOTS+'ask-mp1-1366-oneScreen.png'});await page.evaluate(()=>scrollTo(0,0));}
  await setRx({...(await page.evaluate(()=>refractionGame.lens())),s:target.s});await ask('sphere');if(!(await page.locator('#jcc-sequence').innerText()).includes('哪一片'))throw Error('sphere question missing');await ask('read');await ask('record');await ask('advance');
  await expectKeys(['duo','read','record','advance'],e+' duo');await ask('duo');if(!(await page.locator('#jcc-sequence').innerText()).includes('紅色和綠色'))throw Error('duo subtitle missing');await ask('record');await ask('advance');
  await expectKeys(['jcc','jcc-place','record','advance'],e+' jcc');await ask('jcc-place');if((await g()).jcc==='off')throw Error('jcc-place did not insert');await expectKeys(['jcc-retract'],e+' jcc placed');
  await ask('jcc');const jt=await page.locator('#jcc-sequence').innerText();if(!jt.includes('這是 1')||!jt.includes('這是 2')||!jt.includes('病患'))throw Error('JCC transcript '+jt);
  if(e==='OD'){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:SHOTS+'ask-jcc-1366.png'});const n=await page.locator('#jcc-sequence').count();if(n!==1)throw Error('JCC subtitle duplicated: '+n);}
  await setRx(target);await page.evaluate(()=>refractionGame.selectJccMode('P'));await ask('jcc');await ask('jcc-retract');if((await g()).jcc!=='off')throw Error('jcc-retract failed');await ask('record');await ask('advance');
  await expectKeys(['fog','read','record','advance'],e+' mp2');await ask('fog');await ask('read');await setRx(target);await ask('read');await ask('record');await ask('advance');}
 let s=await g();if(s.stage!==12)throw Error('13 steps not finished: '+JSON.stringify(s));
 // ---------- 雙眼平衡（垂直稜鏡）＋雙眼 MPMVA，全用問答列 ----------
 await expectKeys(['start-vpd','start-pdd','download'],'done');await ask('start-vpd');await expectKeys(['bal-open','bal-prism','two','compare','check07'],'vpd');
 for(const k of ['bal-open','check07','bal-prism','two','compare'])await ask(k);const vsub=await page.locator('#jcc-sequence').innerText();proof.push({vpdSubtitle:vsub});
 await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:SHOTS+'ask-balance-1366.png'});
 for(const k of ['bal-record','bal-remove','ou-fog','ou-read','ou-minus','ou-compare','ou-duo','ou-record'])await ask(k);
 const rec=await page.evaluate(()=>({bal:refractionGame.records.OD.bal&&refractionGame.records.OS.bal?1:0,ou:refractionGame.records.OD.ou&&refractionGame.records.OS.ou?1:0}));if(!rec.ou)throw Error('OU MPMVA not recorded from ask bar '+JSON.stringify(rec));proof.push({balanceRecords:rec});
 // ---------- 語音開關記住 ----------
 const n0=await page.evaluate(()=>window.__spoken.length);await page.locator('#ask-voice').click();if(await page.locator('#ask-voice').getAttribute('aria-pressed')!=='false')throw Error('voice toggle');
 await ask('ou-read');if(await page.evaluate(()=>window.__spoken.length)!==n0)throw Error('spoke while muted');
 await page.reload();await page.getByRole('button',{name:'繼續上次練習',exact:true}).click();if(await page.locator('#ask-voice').getAttribute('aria-pressed')!=='false')throw Error('voice setting not remembered');
 await page.locator('#ask-voice').click();proof.push('voice toggle remembered across reload ('+await page.evaluate(()=>localStorage.getItem('clinic.2d.ask-voice.v1'))+')');
 // ---------- 放大儀器：字幕與問答列跟著進對話框 ----------
 await page.locator('#face-zoom').click();const inDlg=await page.evaluate(()=>!!document.querySelector('#zoom-dialog #ask-bar')&&!!document.querySelector('#zoom-dialog #ask-caption'));await page.locator('#close-zoom').click();await page.waitForFunction(()=>!!document.querySelector('#instrument-host #ask-bar'),null,{timeout:3000}).catch(()=>{});
 const back=await page.evaluate(()=>!!document.querySelector('#instrument-host #ask-bar')&&!!document.querySelector('#instrument-host #ask-caption'));if(!inDlg||!back)throw Error('zoom move '+inDlg+' '+back);
 // ---------- 遙控練習模式：起始 K，選 E 後回答方向 ----------
 await page.locator('#new-case').click();await page.getByRole('button',{name:'設定完成，開始驗光',exact:true}).click();
 await page.locator('#remote-practice-toggle').check();await page.waitForFunction(()=>window.RemotePractice?.model);const chart=await page.evaluate(()=>({id:RemotePractice.model.chart,name:ACP8_CHARTS.find(c=>c.id===RemotePractice.model.chart).name}));if(chart.id!==1)throw Error('remote practice start chart '+JSON.stringify(chart));proof.push({remoteStartChart:chart});
 await page.evaluate(()=>RemotePractice.model.press('chart:27'));
 await page.evaluate(()=>{const x=refractionGame;x.stage=4;x.enter();x.emit();});
 await page.evaluate(()=>{const x=refractionGame;x.setOcc(x.activeEye==='OD'?'OS':'OD',true);});await ask('read');const eAnswer=await page.locator('#jcc-sequence').innerText();if(!eAnswer.includes('方向'))throw Error('E answer lacks direction: '+eAnswer);proof.push({remoteEAnswer:eAnswer});
 await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:SHOTS+'ask-remote-E-1366.png'});
 // ---------- 390px 手機 ----------
 await page.locator('#remote-practice-toggle').uncheck();await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200);const r390=await layout('390');
 await page.locator('#ask-bar').scrollIntoViewIfNeeded();await page.evaluate(()=>scrollBy(0,-260));await page.screenshot({path:SHOTS+'ask-mp1-390.png'});
 await page.screenshot({path:SHOTS+'ask-mp1-390-full.png',fullPage:true});proof.push({layout390:r390});
 await page.locator('#face-zoom').click();await page.waitForTimeout(150);await page.screenshot({path:SHOTS+'ask-zoom-390.png'});await page.locator('#close-zoom').click();await page.waitForFunction(()=>!!document.querySelector('#instrument-host #ask-bar'),null,{timeout:3000}).catch(()=>{});
 if(errors.length)throw Error('page errors: '+errors.join(' | '));ok=true;
 }catch(e){proof.push('FAIL '+e.message);try{await page.screenshot({path:SHOTS+'ask-fail.png'});}catch{}}
 finally{await b.close();fs.writeFileSync(SHOTS+'ask-bar-result.json',JSON.stringify({ok,errors,proof},null,1));console.log('RESULT',JSON.stringify({ok,errors:errors.length}));if(!ok)console.log(proof.at(-1));process.exitCode=ok?0:1;}})();

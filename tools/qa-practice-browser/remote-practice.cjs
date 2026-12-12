// 遙控練習模式驗收（2026-12-08）：驗光頁（1366×768）當投影幕主機，另一個獨立 Chromium（390×844，手機）開 remote.html?role=remote 換視標。
// 全程點畫面按鈕：13 步＋雙眼平衡（VPD）＋雙眼 MPMVA，只靠手機遙控器叫視標；每階段先故意叫錯一次，確認病患照實描述、不算數。
// Usage: node remote-practice.cjs [refractionURL] [shotDir] [peer|bc]   (peer = two browser processes over PeerJS; bc = two tabs, BroadcastChannel)
// Needs playwright-core (PW_CORE) and a Chromium (PW_CHROME) if not resolvable.
const {chromium}=require(process.env.PW_CORE||'playwright-core');
// 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
{const _l=chromium.launch.bind(chromium);chromium.launch=async o=>{const b=await _l(o),nc=b.newContext.bind(b);b.newContext=async(...a)=>{const c=await nc(...a);await c.addInitScript(()=>{try{localStorage.setItem('clinic.2d.exam-mode.v1','guided');}catch{}});return c;};return b;};}const fs=require('fs');
const URL0=process.argv[2]||'http://127.0.0.1:9046/modes/refraction.html',SHOTS=process.argv[3]||'E:/主控台/報告/practice截圖/',MODE=process.argv[4]||'peer';fs.mkdirSync(SHOTS,{recursive:true});
(async()=>{const t0=Date.now(),report=[],errors=[],browsers=[];const log=s=>{report.push(s);console.log('['+((Date.now()-t0)/1000).toFixed(1)+'s] '+s);};
 const launch=async()=>{const b=await chromium.launch(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{});browsers.push(b);return b;};
 const watch=(p,name)=>{p.on('pageerror',e=>errors.push(name+': '+e.message));};
 try{
 const bA=await launch(),ctxA=await bA.newContext({viewport:{width:1366,height:768}}),doc=await ctxA.newPage();watch(doc,'doctor');doc.setDefaultTimeout(20000);
 await doc.goto(URL0);await doc.getByRole('button',{name:'設定完成，開始驗光',exact:true}).click();
 // Mode off first: same page as before (E chart buttons, no link panel).
 const offBefore=await doc.evaluate(()=>({rp:!!document.getElementById('rp-link'),buttons:document.querySelectorAll('[data-chart]').length,cls:document.body.className}));if(offBefore.rp||offBefore.cls)throw Error('mode off should not change the page '+JSON.stringify(offBefore));
 await doc.locator('#remote-practice-toggle').check();await doc.waitForFunction(()=>window.remotePracticeLink&&document.getElementById('rp-code').textContent);
 const {code,joinURL}=await doc.evaluate(()=>({code:remotePracticeLink.code,joinURL:remotePracticeLink.joinURL}));log('practice mode on, code '+code);
 if(MODE==='peer')await doc.waitForFunction(()=>remotePracticeLink.netState==='ready',null,{timeout:30000});
 await doc.screenshot({path:SHOTS+'B01-host-waiting-1366.png'});
 const ctxB=MODE==='peer'?await(await launch()).newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}):ctxA;const phone=await ctxB.newPage();watch(phone,'phone');phone.setDefaultTimeout(20000);
 if(MODE!=='peer')await phone.setViewportSize({width:390,height:844});
 await phone.goto(joinURL);await phone.waitForFunction(()=>window.remoteLink?.connected,null,{timeout:45000});await doc.waitForFunction(()=>remotePracticeLink.connected,null,{timeout:15000});log('phone linked via '+MODE);
 await phone.screenshot({path:SHOTS+'B02-phone-linked-390.png'});if(MODE!=='peer')await doc.bringToFront();// same-browser tabs: keep the doctor page in front (background tabs throttle rAF)
 // ---------- helpers ----------
 const g=()=>doc.evaluate(()=>{const G=refractionGame;return {eye:G.activeEye,phase:G.def.phase,stage:G.stage,OD:G.lens('OD'),OS:G.lens('OS'),truth:G.truth,ret:{OD:G.trueRx('OD'),OS:G.trueRx('OS')},wd:G.wdD,missing:G.missing(),h:G.hist[G.activeEye],msg:G.message,acp:RemotePractice.model.snapshot()};});
 const key=async k=>{await phone.locator(`#remote-host [data-key="${k}"]`).click();};
 async function show(chart,mask='open',row=0){await key('chart:'+chart);await doc.waitForFunction(c=>RemotePractice.model.chart===c&&RemotePractice.model.mask==='open',chart);
  if(mask!=='open'){await key(mask);for(let i=0;i<row;i++)await key('down');await doc.waitForFunction(([m,r])=>RemotePractice.model.mask===m&&RemotePractice.model.row===r,[mask,row]);}
  await doc.waitForFunction(c=>document.getElementById('rp-status').textContent.includes(c),(await doc.evaluate(c=>ACP8_CHARTS.find(x=>x.id===c).name,chart)));}
 const btn=sel=>doc.locator(sel).click();const idle=()=>doc.waitForFunction(()=>!Practice2DUI.busy);const resp=()=>doc.locator('#response').innerText();
 async function expect(text,what){const r=await resp();if(!r.includes(text))throw Error(what+': expected 「'+text+'」 got 「'+r+'」');return r;}
 async function adjust(k,target){const s=await g(),unit=k==='a'?5:.25,diff=Math.round((target-s[s.eye][k])/unit),dir=diff<0?-1:1;for(let i=0;i<Math.abs(diff);i++)await btn(`[data-lens="${k}"][data-d="${dir}"]`);}
 const rx=async t=>{await adjust('a',t.a);await adjust('c',t.c);await adjust('s',t.s);};
 async function next(){const s=await g();if(s.missing.length)throw Error('missing '+JSON.stringify(s.missing)+' at '+s.phase);await btn('#advance');}
 const charted=async c=>{const s=await g();if(s.acp.chart!==c)throw Error('page changed the chart by itself: '+s.acp.chart+' ≠ '+c);};
 const proof=[];
 // ---------- 1–2 retinoscopy (patient fixates the big K) ----------
 await charted(1);
 await show(27);
 // 手機版隱藏主電源按鈕，直接觸發原有處理函式以測試重開機協定。
 const togglePower=()=>phone.locator('#main-power').evaluate(button=>button.click());
 await togglePower();await doc.waitForFunction(()=>!RemotePractice.model.power);
 await togglePower();await doc.waitForFunction(()=>RemotePractice.model.power);
 await charted(1);
 for(const e of ['OD','OS']){const s=await g();await rx({...s.ret[e],s:s.ret[e].s+s.wd});await btn('#scan');await btn('#streak-turn');await btn('#scan');await btn('#record');await next();}
 log('retinoscopy both eyes recorded');
 // ---------- 3–4 ----------
 await btn('[data-action="wd"]');await next();await next();
 for(const e of ['OD','OS']){const target=(await g()).truth[e];
  // MPMVA 1: wrong chart first (dots) → describes, not counted.
  await show(9);await btn('[data-action="read"]');const w1=await expect('沒有一行一行的字可以念',e+' mp1 wrong chart');if((await g()).h.reads!==0)throw Error('wrong chart counted as VA read');
  await show(7,'horizontal',0);await btn('[data-action="fog"]');await btn('[data-action="read"]');const fogged=await resp();await adjust('s',target.s);await btn('[data-action="sphere"]');const cmp=await resp();await btn('[data-action="read"]');const best=await expect('病患：「',e+' reads the 1.2 row (cylinder not refined yet)');
  if(e==='OD'){await doc.evaluate(()=>scrollTo(0,0));await doc.screenshot({path:SHOTS+'B03-mp1-read-1366.png'});const r=await doc.evaluate(()=>['#patient-chart','#response','#instrument-host','[data-action="read"]'].map(s=>{const b=document.querySelector(s).getBoundingClientRect();return s+' '+Math.round(b.top)+'–'+Math.round(b.bottom);}));proof.push({sameScreenMP1:r});if(r.some(x=>+x.split('–')[1]>768&&!x.startsWith('#instrument')))throw Error('mp1 not on one screen '+r);}await btn('#record');await next();await charted(7);
  // Red-green: page must not switch the chart; letters only → describes.
  await btn('[data-action="duo"]');await idle();const w2=await expect('沒有看到紅色和綠色',e+' duo wrong chart');if((await g()).h.duo)throw Error('wrong chart counted as duo');await charted(7);
  await show(8);await btn('[data-action="duo"]');await idle();const duo=await resp();if(!/清楚/.test(duo))throw Error('duo answer '+duo);if(e==='OD')await doc.screenshot({path:SHOTS+'B04-duo-1366.png'});await btn('#record');await next();
  // JCC: wrong chart (still red-green) → describes; dots → normal answers.
  await btn('#jcc-place');await btn('[data-global-jcc-mode="A"]');await btn('#jcc-question');await idle();const w3=await expect('不知道要比較什麼',e+' jcc wrong chart');if((await g()).h.jccA)throw Error('wrong chart counted as JCC');
  await show(9);await btn('#jcc-question');await idle();const jccBefore=await resp();await rx(target);await btn('[data-global-jcc-mode="P"]');await btn('#jcc-question');await idle();const jccAfter=await resp();
  if(e==='OD')await doc.screenshot({path:SHOTS+'B05-jcc-dots-1366.png'});await btn('#jcc-retract');await btn('#record');await next();
  // MPMVA 2
  await show(7,'horizontal',0);await btn('[data-action="fog"]');await btn('[data-action="read"]');await rx(target);await btn('[data-action="read"]');await expect('1.2',e+' mp2 VA');await btn('#record');await next();
  proof.push({eye:e,wrongMP:w1,fogged,compare:cmp,best,wrongDuo:w2,duo,wrongJCC:w3,jccBefore,jccAfter});log(e+' subjective done');}
 const s12=await g();if(s12.stage!==12)throw Error('13 steps not finished: stage '+s12.stage);const result=await doc.evaluate(()=>refractionGame.result());if(!result.every(r=>r.pass))throw Error('endpoint mismatch '+JSON.stringify(result));log('13 steps done, endpoints pass');
 // ---------- binocular balance (equal VA → VPD) ----------
 const bal=[];await btn('[data-pb="start-vpd"]');await btn('[data-pb="open"]');
 await show(9);await btn('[data-pb="check07"]');bal.push(await expect('白色圓裡一群黑點','check07 wrong chart'));if(await doc.evaluate(()=>refractionGame.balance.checked07))throw Error('wrong chart counted as 0.7 check');
 await show(5,'horizontal',2);await btn('[data-pb="check07"]');bal.push(await resp());if(!await doc.evaluate(()=>refractionGame.balance.checked07))throw Error('0.7 row check not counted');
 await btn('[data-pb="preset"]');await btn('[data-pb="two"]');bal.push(await expect('一個在上、一個在下','see two'));
 const images=await doc.locator('#patient-chart [data-rp-image]').count();if(images!==2)throw Error('prism dissociation should draw 2 images, got '+images);
 const dy=await doc.evaluate(()=>[...document.querySelectorAll('#patient-chart [data-rp-image]')].map(g=>g.style.transform));bal.push('images '+dy.join(' / '));
 await doc.evaluate(()=>scrollTo(0,0));await doc.screenshot({path:SHOTS+'B06-balance-two-images-1366.png'});
 await key('chart:5');await doc.waitForFunction(()=>RemotePractice.model.mask==='open');await btn('[data-pb="compare"]');bal.push(await expect('分不出哪一行是哪一行','compare on the full chart'));
 await show(5,'horizontal',2);
 for(let i=0;i<6;i++){await btn('[data-pb="compare"]');const B=await doc.evaluate(()=>refractionGame.balance.answers.at(-1));bal.push(await resp());if(B.ans==='equal')break;const added=await doc.evaluate(e=>refractionGame.lens(e).s-refractionGame.balance.base[e],B.eye);
  if(added>=.5)await btn(`[data-bstep="-.25"][data-eye="${B.eye==='OD'?'OS':'OD'}"]`);else await btn(`[data-bstep=".25"][data-eye="${B.eye}"]`);}
 await btn('[data-pb="record"]');await btn('[data-pb="remove"]');
 await show(9);await btn('[data-pb="ou-read"]');bal.push(await expect('沒有一行一行的字可以念','OU read wrong chart'));
 await show(7,'horizontal',0);await btn('[data-pb="ou-fog"]');await btn('[data-pb="ou-read"]');bal.push(await resp());for(let i=0;i<16;i++){await btn('[data-ou="-.25"]');await btn('[data-pb="ou-read"]');if((await resp()).includes('都念得出來'))break;}bal.push(await resp());await btn('[data-pb="ou-compare"]');bal.push(await resp());if((await resp()).includes('第一片比較清楚'))throw Error('OU endpoint compare should keep the current lens: '+await resp());
 await btn('[data-pb="ou-record"]');const ou=await doc.evaluate(()=>({OD:refractionGame.records.OD.ou,OS:refractionGame.records.OS.ou,bal:refractionGame.records.OD.bal}));if(!ou.OD||!ou.bal)throw Error('balance / OU MPMVA not recorded');
 await doc.evaluate(()=>scrollTo(0,0));await doc.screenshot({path:SHOTS+'B07-balance-done-1366.png'});await phone.screenshot({path:SHOTS+'B08-phone-end-390.png'});log('balance + OU MPMVA recorded');
 // ---------- same-screen check at 1366×768 (subjective step) ----------
 const dock=await doc.evaluate(()=>{scrollTo(0,0);const r=s=>{const b=document.querySelector(s).getBoundingClientRect();return [Math.round(b.top),Math.round(b.bottom)];};return {chart:r('#patient-chart'),response:r('#response'),instrument:r('#instrument-host')};});
 if(dock.chart[1]>768||dock.response[1]>768)throw Error('chart / response not on the first screen '+JSON.stringify(dock));
 // ---------- mode off again: original chart and answers ----------
 await doc.locator('#remote-practice-toggle').uncheck();const off=await doc.evaluate(()=>({vb:document.querySelector('#patient-chart svg').getAttribute('viewBox'),rp:!!document.getElementById('rp-link'),acp:'remoteAcp' in refractionGame,buttons:getComputedStyle(document.querySelector('#subjective-panel>.row')).display}));
 if(off.vb!=='0 0 330 220'||off.rp||off.acp||off.buttons==='none')throw Error('mode off did not restore '+JSON.stringify(off));
 if(errors.length)throw Error(errors.join('\n'));
 const out={ok:true,mode:MODE,code,proof,balance:bal,ou:{OD:ou.OD.rx,OS:ou.OS.rx,va:ou.OD.vaText},sameScreen1366:dock,modeOff:off,report,seconds:Math.round((Date.now()-t0)/1000)};fs.writeFileSync(SHOTS+'B-result-'+MODE+'.json',JSON.stringify(out,null,1));console.log('RESULT',JSON.stringify({ok:true,mode:MODE,seconds:out.seconds}));
 }catch(e){console.log('FAIL',e.stack||e);fs.writeFileSync(SHOTS+'B-result-'+MODE+'.json',JSON.stringify({ok:false,mode:MODE,error:String(e.stack||e),errors,report},null,1));process.exitCode=1;}
 finally{for(const b of browsers)await b.close().catch(()=>{});}
})();

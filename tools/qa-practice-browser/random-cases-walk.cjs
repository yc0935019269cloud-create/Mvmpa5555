async (page)=>{
  // 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
  await page.evaluate(()=>window.ExamMode?.set('guided')).catch(()=>{});
 // 兩個隨機病例（垂直稜鏡／紅綠稜鏡各一），全程點畫面按鈕，依病患回答調鏡走到雙眼 MPMVA。
 await page.setViewportSize({width:1366,height:900});const out='work/';const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const S=()=>page.evaluate(()=>{const g=refractionGame;return {eye:g.activeEye,phase:g.def.phase,stage:g.stage,lens:g.lens(g.activeEye),ret:{OD:g.trueRx('OD'),OS:g.trueRx('OS')},wd:g.wdD,missing:g.missing(),jcc:g.phoro.jcc,searching:g.jccSearching(),search:g.h.jccFlow?.searchAngle};});
 const click=async sel=>{await page.locator(sel).first().click();await page.waitForFunction(()=>!window.Practice2DUI||!Practice2DUI.busy);};
 const btn=async name=>{await page.getByRole('button',{name,exact:true}).click();await page.waitForFunction(()=>!Practice2DUI.busy);};
 const resp=()=>page.locator('#response').innerText();
 const sd=(a,b)=>((b-a)%180+270)%180-90;
 async function setStep(v){await page.locator('#axis-step').selectOption(String(v));}
 async function lens(k,d,n=1){for(let i=0;i<n;i++)await click(`#lens-controls [data-lens="${k}"][data-d="${d}"]`);}
 async function adjust(k,target){const s=await S(),unit=k==='a'?5:.25;if(k==='a')await setStep(5);let diff=Math.round((target-s.lens[k])/unit);await lens(k,diff<0?-1:1,Math.abs(diff));if(k==='a'){const r=(await S()).lens.a,rest=Math.round(sd(r,target));if(rest){await setStep(1);await lens('a',rest<0?-1:1,Math.abs(rest));}}}
 async function next(){const s=await S();if(s.missing.length)throw Error('missing '+JSON.stringify(s));await btn('完成此步 →');}
 async function readVA(){await click('[data-action="read"]');const m=(await resp()).match(/VA ([\d.]+)/);return m?+m[1]:0;}
 async function reducePlus(read,step){let best=await read(),back=0,fails=0;for(let i=0;i<24&&fails<2;i++){await step(-1);const w=await read();if(w>best){best=w;back=0;fails=0;}else{back++;fails++;}}for(let i=0;i<back;i++)await step(1);await read();}
 async function mpmva(){await click('[data-action="fog"]');await reducePlus(readVA,d=>lens('s',d));}
 async function duo(){let prev='';for(let i=0;i<8;i++){await click('[data-action="duo"]');const t=await resp();if(t.includes('差不多'))break;if(t.includes('紅')){if(prev==='g')break;await lens('s',-1);prev='r';}else{if(prev==='r'){await lens('s',1);break;}await lens('s',1);prev='g';}}}
 // 學生從儀器看到紅點：A 模式鏡片 1 紅點在軸 +45°，P 模式在軸（搜尋時在搜尋方向）。
 async function ask(){await click('#jcc-question');const t=await resp(),s=await S();if(t.includes('差不多'))return null;const ref=s.searching?s.search:s.lens.a,r1=s.jcc.mode==='P'?ref:(ref+45)%180;return t.includes('第一')?r1:(r1+90)%180;}
 let cylAcc=0;async function comp(dc){cylAcc+=dc;while(cylAcc<=-.5){await lens('s',1);cylAcc+=.5;}while(cylAcc>=.5){await lens('s',-1);cylAcc-=.5;}}
 async function jAxis(){await click('[data-global-jcc-mode="A"]');let step=Math.abs((await S()).lens.c)>=1?10:15,last=0;for(let i=0;i<30;i++){const pr=await ask();if(pr===null)break;const a=(await S()).lens.a,dir=Math.sign(sd(a,pr))||1;if(last&&dir!==last){if(step<=1)break;step=Math.max(1,Math.round(step/2));}last=dir;await setStep([45,10,5,1].includes(step)?step:(step>=10?10:step>=5?5:1));const st=+(await page.locator('#axis-step').inputValue());step=st;await lens('a',dir);}}
 async function jPower(){await click('[data-global-jcc-mode="P"]');let last=0;for(let i=0;i<16;i++){const l=(await S()).lens,pr=await ask();if(pr===null)break;const dir=Math.abs(sd(l.a,pr))<45?-1:1;if(last&&dir!==last){if(dir===1){await lens('c',1);await comp(.25);}break;}if(dir===1&&l.c>=0)break;last=dir;await lens('c',dir);await comp(dir*.25);if((await S()).lens.c===0)break;}}
 async function jcc(){cylAcc=0;await click('#jcc-place');if(Math.abs((await S()).lens.c)<.75){let best=null;for(const a of [180,45,90,135]){await click(`[data-search-angle="${a}"]`);const pr=await ask();if(pr!==null&&Math.abs(sd(a,pr))<1){best=a;break;}}await click('[data-flow="follow"]');if(best!==null&&(await S()).lens.c===0){await adjust('a',best);await lens('c',-1);await comp(-.25);}if((await S()).lens.c){await jPower();await jAxis();await jPower();}}else{await jAxis();await jPower();await jAxis();}await click('#jcc-retract');}
 async function walk(kind){
  if(await page.getByRole('button',{name:'新病例',exact:true}).isVisible())await btn('新病例');
  let tries=0,b;do{await btn('隨機雙眼數值');b=await page.evaluate(()=>({OD:+document.getElementById('OD-bcva').value,OS:+document.getElementById('OS-bcva').value,seed:+document.getElementById('case-seed').value}));tries++;}while((kind==='vpd')!==(b.OD===b.OS)&&tries<40);
  await page.screenshot({path:out+`B-${kind}-setup.png`});await btn('設定完成，開始驗光');
  for(const e of ['OD','OS']){const s=await S();const t=s.ret[e];await adjust('a',t.a);await adjust('c',t.c);await adjust('s',t.s+s.wd);await btn('自動掃 2 秒');await btn('旋轉 90°');await btn('自動掃 2 秒');await btn('記錄目前度數');await next();}
  await click('[data-action="wd"]');await next();await next();
  for(const e of ['OD','OS']){await mpmva();await btn('記錄目前度數');await next();await duo();await btn('記錄目前度數');await next();await jcc();await btn('記錄目前度數');await next();await mpmva();await btn('記錄目前度數');await next();}
  const mono=await page.evaluate(()=>refractionGame.result().map(r=>({eye:r.eye,target:r.target,net:r.records.net.rx,final:r.final,error:+r.error.toFixed(3),pass:r.pass,va:r.records.mp2.va})));
  // 雙眼平衡（按鈕）
  const method=await page.evaluate(()=>refractionGame.balanceMethodFor());await page.locator('#balance-host').scrollIntoViewIfNeeded();
  await click(`[data-pb="start-${method}"]`);await click('[data-pb="open"]');const talk=[await resp()];
  if(method==='vpd'){await click('[data-pb="check07"]');talk.push(await resp());await click('[data-pb="preset"]');await click('[data-pb="two"]');talk.push(await resp());let prev=null;for(let i=0;i<6;i++){await click('[data-pb="compare"]');const t=await resp();talk.push(t);if(t.includes('一樣清楚'))break;const o=await page.evaluate(()=>refractionGame.verticalOrder()),eye=t.includes('上面比較')?o.top:o.bottom;if(prev&&prev!==eye)break;prev=eye;await click(`[data-bstep=".25"][data-eye="${eye}"]`);}await click('[data-pb="record"]');await click('[data-pb="remove"]');}
  else{await click('[data-pb="preset"]');await click('[data-pb="two"]');talk.push(await resp());const fix=async pos=>{let prev='';for(let i=0;i<6;i++){await click(`[data-pb="rg-${pos}"]`);const t=await resp();talk.push(t);if(t.includes('差不多'))return;const o=await page.evaluate(()=>refractionGame.verticalOrder()),eye=o[pos],red=t.includes('紅色那邊');if(prev&&prev!==(red?'r':'g')){await click(`[data-bstep="${red?'-.25':'.25'}"][data-eye="${eye}"]`);return;}prev=red?'r':'g';await click(`[data-bstep="${red?'-.25':'.25'}"][data-eye="${eye}"]`);}};await fix('bottom');await fix('top');await fix('bottom');await click('[data-pb="record"]');}
  talk.push(await resp());if(method==='pdd')await click('[data-pb="ou-fog"]');const ouRead=async()=>{await click('[data-pb="ou-read"]');return +((await resp()).match(/VA ([\d.]+)/)||[])[1];};await reducePlus(ouRead,d=>click(`[data-ou="${d<0?'-.25':'.25'}"]`));await click('[data-pb="ou-record"]');talk.push(await resp());
  await page.locator('#records-inline').evaluate(el=>{el.hidden=false;});await page.locator('#records-inline').scrollIntoViewIfNeeded();await page.screenshot({path:out+`B-${kind}-final.png`,fullPage:false});
  const recs=await page.evaluate(()=>Object.fromEntries(['OD','OS'].map(e=>[e,Object.fromEntries(Object.entries(refractionGame.records[e]).map(([k,r])=>[k,ClinicLegacy.fmtRx(r.rx)+(r.va!=null?' VA '+(r.vaText||r.va):'')]))])));
  return {kind,seed:b.seed,bcva:{OD:b.OD,OS:b.OS},method,randomizeClicks:tries,mono,records:recs,balanceTalk:talk};}
 const r1=await walk('vpd'),r2=await walk('pdd');if(errors.length)throw Error(errors.join('\n'));
 if(r1.method!=='vpd'||r2.method!=='pdd')throw Error('balance method mismatch '+r1.method+'/'+r2.method);if(![...r1.mono,...r2.mono].every(m=>m.pass))throw Error('final Rx mismatch '+JSON.stringify([r1.mono,r2.mono]));
 return {status:'passed',cases:[r1,r2],pageErrors:errors.length};}

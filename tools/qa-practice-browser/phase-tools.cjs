async (page) => {
  // 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
  await page.evaluate(()=>window.ExamMode?.set('guided')).catch(()=>{});
 // 2026-12-08 A：#phase-tools 操作鈕（扣工作距離、霧視、核對 VA、比較鏡片、問紅綠）在 1366×768 不捲動就看得到、點得到；
 // 教學提示（#guidance、#requirements）維持隱藏。13 步全部用畫面按鈕手動完成。
 await page.setViewportSize({width:1366,height:768});const errors=[];page.on('pageerror',e=>errors.push(e.message));const proof=[];
 if(await page.locator('#new-case').isVisible())await page.locator('#new-case').click();
 await page.getByRole('button',{name:'設定完成，開始驗光',exact:true}).click();
 const g=()=>page.evaluate(()=>({eye:refractionGame.activeEye,phase:refractionGame.def.phase,stage:refractionGame.stage,OD:refractionGame.lens('OD'),OS:refractionGame.lens('OS'),truth:refractionGame.truth,ret:{OD:refractionGame.trueRx('OD'),OS:refractionGame.trueRx('OS')},wd:refractionGame.wdD,missing:refractionGame.missing()}));
 async function inView(sel){await page.evaluate(()=>scrollTo(0,0));const l=page.locator(sel).first();if(!await l.isVisible())throw Error(sel+' hidden');const b=await l.boundingBox();if(!b||b.y<0||b.y+b.height>768||b.x+b.width>1366)throw Error(sel+' outside 1366x768 viewport '+JSON.stringify(b));return [Math.round(b.x),Math.round(b.y)];}
 async function hints(){for(const id of ['#guidance','#requirements'])if(await page.locator(id).isVisible())throw Error(id+' should stay hidden');}
 async function adjust(k,target){const state=await g(),eye=state.eye,unit=k==='a'?5:.25;const diff=Math.round((target-state[eye][k])/unit),dir=diff<0?-1:1;for(let i=0;i<Math.abs(diff);i++)await page.locator(`[data-lens="${k}"][data-d="${dir}"]`).click();}
 async function rx(t){await adjust('a',t.a);await adjust('c',t.c);await adjust('s',t.s);}
 async function next(){const s=await g();if(s.missing.length)throw Error(JSON.stringify(s));await page.locator('#advance').click();}
 const rec=()=>page.locator('#record').click();
 for(const e of ['OD','OS']){const s=await g();await rx({...s.ret[e],s:s.ret[e].s+s.wd});await page.locator('#scan').click();await page.locator('#streak-turn').click();await page.locator('#scan').click();await rec();await next();}
 proof.push({step:'wd',button:await inView('[data-action="wd"]'),advance:await inView('#advance')});await hints();
 await page.locator('[data-action="wd"]').click();await next();await next();
 for(const e of ['OD','OS']){const target=(await g()).truth[e];
  proof.push({step:e+' mp1',fog:await inView('[data-action="fog"]'),read:await inView('[data-action="read"]'),sphere:await inView('[data-action="sphere"]'),record:await inView('#record')});await hints();
  await page.locator('[data-action="fog"]').click();await page.locator('[data-action="read"]').click();await adjust('s',target.s);await page.locator('[data-action="sphere"]').click();await page.locator('[data-action="read"]').click();await rec();await next();
  proof.push({step:e+' duo',duo:await inView('[data-action="duo"]'),read:await inView('[data-action="read"]')});await hints();
  await page.locator('[data-action="duo"]').click();await page.waitForFunction(()=>!Practice2DUI.busy);await rec();await next();
  await page.locator('#jcc-place').click();await page.locator('[data-global-jcc-mode="A"]').click();await page.locator('#jcc-question').click();await page.waitForFunction(()=>!Practice2DUI.busy);await rx(target);await page.locator('[data-global-jcc-mode="P"]').click();await page.locator('#jcc-question').click();await page.waitForFunction(()=>!Practice2DUI.busy);await page.locator('#jcc-retract').click();await rec();await next();
  proof.push({step:e+' mp2',fog:await inView('[data-action="fog"]'),read:await inView('[data-action="read"]')});await hints();
  await page.locator('[data-action="fog"]').click();await page.locator('[data-action="read"]').click();await rx(target);await page.locator('[data-action="read"]').click();await rec();await next();}
 const s=await g();if(s.stage!==12)throw Error('did not finish 13 steps: '+s.stage);await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'work/phase-tools-done-1366.png'});
 if(errors.length)throw Error(errors.join('\n'));return JSON.stringify({status:'passed',stage:s.stage,proof});
}

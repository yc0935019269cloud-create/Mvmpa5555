// 檢影鏡階段四（抽成可外部控制的模組）驗收（2026-12-08）：主控台一行 RetinoControl.set({angle:45}) 就能轉光條，
// 套筒、輸入框、畫布同步；on() 狀態變了會通知；外部 point 拖過瞳孔中央才算掃描；可收起／拿起、切換眼別；非檢影步驟不接受掃描。
async (page) => {
  // 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
  await page.evaluate(()=>window.ExamMode?.set('guided')).catch(()=>{});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const proof=[];
 await page.setViewportSize({width:1366,height:768});
 if(await page.getByRole('button',{name:'新病例',exact:true}).isVisible())await page.getByRole('button',{name:'新病例',exact:true}).click();
 await page.getByRole('button',{name:'設定完成，開始驗光',exact:true}).click();
 // 一行指令轉角度
 const st=await page.evaluate(()=>RetinoControl.set({angle:45}));
 const ui=await page.evaluate(()=>({input:document.getElementById('streak-angle').value,label:document.getElementById('streak-value').textContent,aria:document.getElementById('streak-dial').getAttribute('aria-valuenow')}));
 if(st.angle!==45||ui.input!=='45'||ui.label!=='45°'||ui.aria!=='45')throw Error('set angle failed '+JSON.stringify({st,ui}));proof.push('RetinoControl.set({angle:45}) → state, input, sleeve label all 45');
 const z=await page.evaluate(()=>RetinoControl.set({angle:0}).angle);if(z!==180)throw Error('angle 0 should normalise to 180, got '+z);
 // on() 通知：手動轉套筒也會通知
 await page.evaluate(()=>{window.__rc=[];window.__off=RetinoControl.on(s=>__rc.push(s.angle));});
 await page.locator('#streak-turn').click();await page.waitForTimeout(50);
 let seen=await page.evaluate(()=>__rc.slice());if(!seen.includes(90))throw Error('on() not notified of sleeve turn: '+JSON.stringify(seen));proof.push('on() notified after clicking 旋轉 90°: '+JSON.stringify(seen));
 // 外部掃描：先在一側（不算），再拖過中央（加一）
 const before=await page.evaluate(()=>RetinoControl.get());
 await page.evaluate(()=>{RetinoControl.set({point:[-0.8,0],fresh:true});RetinoControl.set({point:[-0.3,0]});RetinoControl.set({release:true});});
 let mid=await page.evaluate(()=>RetinoControl.get());if(mid.sweepCount!==before.sweepCount)throw Error('one-side external drag counted');
 await page.evaluate(()=>{RetinoControl.set({point:[-0.8,0],fresh:true});for(let x=-0.6;x<=0.81;x+=0.2)RetinoControl.set({point:[x,0]});RetinoControl.set({release:true});});
 let after=await page.evaluate(()=>RetinoControl.get());if(after.sweepCount!==before.sweepCount+1||after.scans<1)throw Error('external sweep across pupil should add 1 '+JSON.stringify({before,after}));
 proof.push({externalSweep:{before:before.sweepCount,after:after.sweepCount,scans:after.scans,sweep:after.sweep}});
 // 收起／拿起、切換眼別
 await page.evaluate(()=>RetinoControl.set({on:false}));if(!(await page.locator('#retino-tool').isHidden()))throw Error('on:false should hide retinoscope');
 let off=await page.evaluate(()=>RetinoControl.get());if(off.on||off.active)throw Error('state should be off');
 const blocked=await page.evaluate(()=>{const n=RetinoControl.get().sweepCount;RetinoControl.set({point:[-0.8,0],fresh:true});RetinoControl.set({point:[0.8,0]});return RetinoControl.get().sweepCount-n;});if(blocked)throw Error('sweep accepted while retinoscope lowered');
 await page.evaluate(()=>RetinoControl.set({on:true}));if(await page.locator('#retino-tool').isHidden())throw Error('on:true should show retinoscope');
 const eye=await page.evaluate(()=>RetinoControl.set({eye:'OS'}).eye);if(eye!=='OS')throw Error('eye switch failed');await page.evaluate(()=>RetinoControl.set({eye:'OD'}));
 proof.push('on:false hides & blocks sweeps, on:true restores, eye OD→OS→OD');
 // 非檢影步驟：角度仍同步，掃描不接受
 for(let i=0;i<2;i++){await page.evaluate(()=>{const g=refractionGame,e=g.activeEye,t=g.trueRx(e);g.phoro[e].s=t.s+g.wdD;g.phoro[e].c=t.c;g.phoro[e].a=t.a;g.emit();});
  await page.locator('#scan').click();await page.locator('#streak-turn').click();await page.locator('#scan').click();await page.locator('#record').click();
  const miss=await page.evaluate(()=>refractionGame.missing());if(miss.length)throw Error('cannot finish retinoscopy step: '+JSON.stringify(miss));await page.getByRole('button',{name:'完成此步 →',exact:true}).click();}
 const p2=await page.evaluate(()=>{const n=RetinoControl.get().sweepCount;RetinoControl.set({point:[-0.8,0],fresh:true});RetinoControl.set({point:[0.8,0]});const a=RetinoControl.set({angle:30});return {phase:a.phase,active:a.active,angle:a.angle,d:a.sweepCount-n};});
 if(p2.phase==='ret'||p2.active||p2.d||p2.angle!==30)throw Error('outside retinoscopy: '+JSON.stringify(p2));proof.push({outsideRet:p2});
 await page.evaluate(()=>__off());
 if(errors.length)throw Error('page errors: '+errors.join(' | '));
 return {status:'passed',proof};
}

async (page) => {
  // 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
  await page.evaluate(()=>window.ExamMode?.set('guided')).catch(()=>{});
 // Stage 0: ?role=screen + ?role=remote in two windows of one browser, linked through BroadcastChannel.
 const BASE='http://127.0.0.1:9046/modes/remote.html',SHOTS='E:/主控台/報告/remote0截圖/',CODE='482913';
 const report=[],errors=[];const ctx=page.context();page.on('pageerror',e=>errors.push('solo/screen: '+e.message));
 const until=async(p,fn,arg,msg)=>{try{await p.waitForFunction(fn,arg,{timeout:3000});}catch{throw Error('Timeout: '+msg);}};
 const overflow=p=>p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);
 // 1. Standalone page keeps the old behaviour.
 await page.setViewportSize({width:1440,height:1100});await page.goto(BASE);
 if(await page.locator('#link-panel').isVisible())throw Error('Link panel visible in standalone mode');
 if(await page.evaluate(()=>document.body.className))throw Error('Standalone body got a role class');
 if(await page.locator('#remote-host [data-key]').count()!==43)throw Error('Standalone keys missing');
 await page.locator('[data-key="chart:5"]').click();if(await page.evaluate(()=>remoteModel.chart)!==5)throw Error('Standalone chart key failed');
 if(!(await page.locator('#projector-screen').isVisible()&&await page.locator('#remote-host').isVisible()))throw Error('Standalone must show both projector and remote');
 await page.screenshot({path:SHOTS+'00-standalone-1440.png'});report.push('Standalone: no link panel, projector + remote on one page, chart key works');
 // 2. Two linked windows.
 const screen=page;await screen.goto(BASE+'?role=screen&code='+CODE);await screen.setViewportSize({width:960,height:900});
 const remote=await ctx.newPage();remote.on('pageerror',e=>errors.push('remote: '+e.message));await remote.setViewportSize({width:420,height:900});await remote.goto(BASE+'?role=remote&code='+CODE);
 if(await screen.locator('#remote-host').isVisible())throw Error('Screen role shows the remote');
 if(await remote.locator('#projection').isVisible())throw Error('Remote role shows the projector');
 await until(remote,()=>remoteLink.connected,null,'remote connects');await until(screen,()=>!!remoteLink.peer,null,'screen sees remote');
 if(!(await screen.locator('#link-lamp.on').count()&&await remote.locator('#link-lamp.on').count()))throw Error('Status lamps not on');
 report.push('Roles split: screen hides remote, remote hides projector; both lamps on via '+await screen.evaluate(()=>remoteLink.transport));
 const both=async(fn,label)=>{await until(screen,`(()=>{const s=ACP8Link.stateMessage(remoteModel).state;return (${fn})(s);})()`,null,'screen '+label);await until(remote,`(()=>{const s=remoteLink.state;return !!s&&(${fn})(s);})()`,null,'remote mirror '+label);};
 const lat=[];
 for(let id=1;id<=30;id++){const t=Date.now();await remote.locator(`[data-key="chart:${id}"]`).click();await both(`s=>s.chart===${id}&&s.mask==='open'`,'chart '+id);lat.push(Date.now()-t);}
 report.push('All 30 chart keys on remote window changed the screen window and came back to the remote (max round trip incl. click '+Math.max(...lat)+' ms)');
 // Masks and arrows.
 await remote.locator('[data-key="chart:28"]').click();await both('s=>s.chart===28','chart 28');
 for(const m of ['horizontal','vertical','single']){await remote.locator(`[data-key="${m}"]`).click();await both(`s=>s.mask==='${m}'`,'mask '+m);}await remote.locator('[data-key="chart:28"]').click();await both("s=>s.mask==='open'",'reselect chart opens mask');
 report.push('Four masks synced (horizontal, vertical, single; open = reselect chart, the physical remote has no open key)');
 await remote.locator('[data-key="single"]').click();await both(`s=>s.mask==='single'&&s.row===0&&s.col===0`,'single reset');
 await remote.locator('[data-key="right"]').click();await both('s=>s.col===1','right');
 await remote.locator('[data-key="left"]').click();await both('s=>s.col===0','left');
 await remote.locator('[data-key="down"]').click();await both('s=>s.row===1','down');
 await remote.locator('[data-key="up"]').click();await both('s=>s.row===0','up');
 await remote.locator('[data-key="horizontal"]').click();for(let i=0;i<3;i++)await remote.locator('[data-key="down"]').click();await both('s=>s.chart===29&&s.row===0','mask crosses to next E chart');
 report.push('Arrow keys up/down/left/right synced, mask crosses into next E chart');
 await remote.locator('[data-key="chart:6"]').click();await both('s=>s.chart===6&&!s.rg','chart 6');await remote.locator('[data-key="rg"]').click();await both('s=>s.rg','rg on');
 await remote.locator('[data-key="rg"]').click();await both('s=>!s.rg','rg off');report.push('R/G toggled on and off');
 // Program: begin programming from remote, write 2 steps, then step forward/backward.
 // 2026-12-08 phone fit: program settings are inside the ⋯ menu on ?role=remote.
 await remote.locator('#remote-more>summary').click();await remote.getByText('操作與程序設定',{exact:true}).click();await remote.locator('#edit-program').click();await both('s=>s.armed','armed');await remote.locator('#remote-more .remote-more-close').click();
 for(const k of ['program-next','chart:2','program-next','chart:9','program-next','reset'])await remote.locator(`[data-key="${k}"]`).click();
 await both('s=>!s.editing&&!s.armed&&s.steps===2','program written');
 await remote.locator('[data-key="program-next"]').click();await both('s=>s.chart===2&&s.step===0','program step 1');
 await remote.locator('[data-key="program-next"]').click();await both('s=>s.chart===9&&s.step===1','program step 2');
 await remote.locator('[data-key="program-prev"]').click();await both('s=>s.chart===2&&s.step===0','program back');
 report.push('Program written from remote (2 steps); PROGRAM ▲/▼ stepped forward and back on screen');
 await remote.locator('[data-key="light"]').click();await both('s=>!s.lamp','light off');await remote.locator('[data-key="chart:3"]').click();await both('s=>s.lamp&&s.chart===3','light wake');
 // 2026-12-08 phone fit: on ?role=remote the main power lives in the ⋯ menu (anti-mistouch); open it, then close it before using keys.
 await remote.locator('#remote-more>summary').click();await remote.locator('#main-power').click();await both('s=>!s.power','power off');await remote.locator('#remote-more .remote-more-close').click();await remote.locator('[data-key="chart:7"]').click();await screen.waitForTimeout(300);if(await screen.evaluate(()=>remoteModel.chart)!==3)throw Error('Remote operated while power off');
 await remote.locator('#remote-more>summary').click();await remote.locator('#main-power').click();await both('s=>s.power&&s.chart===1','power on');await remote.locator('#remote-more .remote-more-close').click();report.push('LIGHT and main power commands synced; keys ignored while power off');
 // Whitelist and single-remote rules.
 await remote.evaluate(c=>{const ch=new BroadcastChannel('clinic.acp8.remote.v1.'+c);ch.postMessage({v:1,from:remoteLink.id,seq:999,type:'press',key:'chart:99'});ch.postMessage({v:1,from:remoteLink.id,type:'eval',code:'alert(1)'});ch.postMessage({v:2,from:remoteLink.id,type:'press',key:'chart:5'});ch.postMessage('chart:5');ch.close();},CODE);
 await screen.waitForTimeout(400);if(await screen.evaluate(()=>remoteModel.chart)!==1)throw Error('Screen accepted a non-whitelisted command');
 const busy=await remote.evaluate(c=>new Promise(r=>{const ch=new BroadcastChannel('clinic.acp8.remote.v1.'+c);ch.onmessage=e=>{if(e.data?.type==='busy'&&e.data.to==='intruder'){ch.close();r(true);}};ch.postMessage({v:1,from:'intruder',seq:1,type:'press',key:'chart:6'});setTimeout(()=>{ch.close();r(false);},1500);}),CODE);
 if(!busy||await screen.evaluate(()=>remoteModel.chart)!==1)throw Error('Second remote was not rejected');
 report.push('Invalid key/type/version/raw string ignored; a second remote id gets "busy" and cannot change the chart');
 // Side-by-side evidence screenshots.
 await remote.locator('[data-key="chart:12"]').click();await both('s=>s.chart===12','chart 12');
 await screen.screenshot({path:SHOTS+'01-screen-960.png'});await remote.screenshot({path:SHOTS+'02-remote-420.png'});
 // 390 px phone width for both roles and standalone.
 for(const [p,name] of [[remote,'remote'],[screen,'screen']]){await p.setViewportSize({width:390,height:844});await p.waitForTimeout(150);if(await overflow(p))throw Error(name+' overflows at 390px');await p.screenshot({path:SHOTS+`03-${name}-390.png`,fullPage:true});}
 await remote.locator('[data-key="chart:18"]').click();await both('s=>s.chart===18','chart 18 at 390');report.push('390x844: screen and remote roles have no horizontal overflow; key still syncs');
 // Remote without code asks for one; closing the screen marks the remote disconnected.
 const lone=await ctx.newPage();lone.on('pageerror',e=>errors.push('lone: '+e.message));await lone.setViewportSize({width:390,height:844});await lone.goto(BASE+'?role=remote');if(!await lone.locator('#link-code-input').isVisible())throw Error('Code input missing');if(await overflow(lone))throw Error('Code entry overflows');await lone.screenshot({path:SHOTS+'04-remote-enter-code-390.png'});
 await lone.fill('#link-code-input',CODE);await lone.locator('#link-join button').click();await until(lone,()=>location.search.includes('code=482913'),null,'code join navigates');await lone.waitForTimeout(800);
 if(!(await lone.locator('#link-text').textContent()).includes('另一個遙控器'))throw Error('Second remote window not told the screen is busy');await lone.close();report.push('Remote without code shows a 6-digit entry; joining while another remote is active shows busy');
 await screen.goto('about:blank');await remote.waitForTimeout(300);if(await remote.evaluate(()=>remoteLink.connected))throw Error('Remote still connected after screen closed');await remote.screenshot({path:SHOTS+'05-remote-after-screen-closed.png'});report.push('Closing the screen window turns the remote lamp off');
 const solo=await ctx.newPage();solo.on('pageerror',e=>errors.push('solo390: '+e.message));await solo.setViewportSize({width:390,height:844});await solo.goto(BASE);if(await overflow(solo))throw Error('Standalone overflows at 390');await solo.locator('[data-key="chart:18"]').click();if(await solo.evaluate(()=>remoteModel.chart)!==18)throw Error('Standalone 390 failed');await solo.screenshot({path:SHOTS+'06-standalone-390.png'});report.push('Standalone 390x844 unchanged and operable');
 await remote.close();await solo.close();
 if(errors.length)throw Error(errors.join('\n'));return report;
}

// 檢影鏡階段二（操作手感）驗收（2026-12-08）：只點一下畫布不算掃描、拖過瞳孔中央才加一；鍵盤左右鍵可掃；
// 光條角度統一 1–180（不出現 0）；兩指旋轉可轉光條；眨眼開關；勾選框放大；舊圓形轉輪樣式已清掉；不出現順／逆動字樣。
// 用法（playwright-cli 風格）：async (page)=>{
  // 2026-12-12 自由驗光室上線後預設為自由模式；本腳本驗的是引導模式，開頁前先選定引導（不改任何斷言）。
  await page.evaluate(()=>window.ExamMode?.set('guided')).catch(()=>{});...}，先開 modes/refraction.html。
async (page) => {
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const proof=[];
 await page.setViewportSize({width:1366,height:768});
 if(await page.getByRole('button',{name:'新病例',exact:true}).isVisible())await page.getByRole('button',{name:'新病例',exact:true}).click();
 await page.getByRole('button',{name:'設定完成，開始驗光',exact:true}).click();
 const sweeps=()=>page.evaluate(()=>refractionGame.events.filter(e=>e.text.startsWith('檢影掃描')).length);
 const cv=page.locator('#retino-canvas');await cv.scrollIntoViewIfNeeded();const box=await cv.boundingBox();
 const cx=box.x+box.width/2,cy=box.y+box.height/2,k=box.width/520;
 // 1) 只點一下（中央、左側、右側）不加
 let n0=await sweeps();
 for(const dx of [0,-60,60]){await page.mouse.click(cx+dx*k,cy);await page.waitForTimeout(120);}
 let n1=await sweeps();if(n1!==n0)throw Error('tap counted as sweep: '+n0+'→'+n1);proof.push('3 taps on canvas: sweeps stay '+n0);
 // 2) 只在瞳孔同一側拖，沒跨過中央，不加
 await page.waitForTimeout(900);
 await page.mouse.move(cx+40*k,cy);await page.mouse.down();await page.mouse.move(cx+110*k,cy,{steps:8});await page.mouse.up();
 let n2=await sweeps();if(n2!==n1)throw Error('one-side drag counted');proof.push('drag on one side only: not counted');
 // 3) 拖過瞳孔中央（光條 90° → 左右掃）加一；同一手勢來回只算一次
 await page.waitForTimeout(900);
 await page.mouse.move(cx-90*k,cy);await page.mouse.down();await page.mouse.move(cx+90*k,cy,{steps:12});await page.mouse.move(cx-90*k,cy,{steps:12});await page.mouse.up();
 let n3=await sweeps();if(n3!==n2+1)throw Error('drag across pupil should add exactly 1: '+n2+'→'+n3);proof.push('drag across pupil (there and back, one gesture): +1');
 // 4) 鍵盤：聚焦畫布後左右鍵掃過瞳孔
 await page.waitForTimeout(900);await cv.focus();
 for(let i=0;i<12;i++)await page.keyboard.press('ArrowRight');
 let n4=await sweeps();if(n4!==n3+1)throw Error('keyboard sweep across pupil should add 1: '+n3+'→'+n4);proof.push('keyboard ArrowRight x12 across pupil: +1');
 const scrolled=await page.evaluate(()=>document.activeElement.id);if(scrolled!=='retino-canvas')throw Error('canvas lost focus');
 // 5) 角度 1–180：90 轉 90° → 180（不是 0）；輸入 0 自動變 180；滾輪往下從 5 → 180
 await page.locator('#streak-turn').click();let a=await page.locator('#streak-angle').inputValue();if(a!=='180')throw Error('90+90 should be 180, got '+a);
 await page.locator('#streak-angle').fill('0');await page.locator('#streak-angle').dispatchEvent('input');a=await page.locator('#streak-angle').inputValue();if(a!=='180')throw Error('typed 0 should become 180, got '+a);
 await page.locator('#streak-angle').fill('5');await page.locator('#streak-angle').dispatchEvent('input');
 const dial=await page.locator('#streak-dial').boundingBox();await page.mouse.move(dial.x+dial.width/2,dial.y+dial.height/2);await page.mouse.wheel(0,120);await page.waitForTimeout(80);
 a=await page.locator('#streak-angle').inputValue();if(a!=='180')throw Error('wheel down from 5 should give 180, got '+a);
 await page.locator('#streak-dial').focus();await page.keyboard.press('ArrowRight');a=await page.locator('#streak-angle').inputValue();if(a!=='5')throw Error('dial key 180→5, got '+a);
 const minAttr=await page.locator('#streak-angle').getAttribute('min'),vmin=await page.locator('#streak-dial').getAttribute('aria-valuemin');if(minAttr!=='1'||vmin!=='1')throw Error('min should be 1');
 proof.push('angle range 1–180: turn 90→180, typed 0→180, wheel 5→180, key 180→5');
 // 6) 兩指旋轉（CDP 觸控）：兩指連線逆時針轉約 30°，光條角度跟著變
 await page.locator('#streak-angle').fill('90');await page.locator('#streak-angle').dispatchEvent('input');
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await cv.scrollIntoViewIfNeeded();const b2=await cv.boundingBox(),tx=b2.x+b2.width/2,ty=b2.y+b2.height/2,r=60*k,pt=(deg,id)=>{const t=deg*Math.PI/180;return {x:tx+Math.cos(t)*r*(id?1:-1),y:ty-Math.sin(t)*r*(id?1:-1),id};};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt(0,0),pt(0,1)]});
 for(let d=3;d<=30;d+=3){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[pt(d,0),pt(d,1)]});await page.waitForTimeout(16);}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(80);
 a=+await page.locator('#streak-angle').inputValue();if(Math.abs(a-120)>6)throw Error('two-finger twist +30° from 90 should be ~120, got '+a);proof.push('two-finger twist +30°: angle 90→'+a);
 const n6=await sweeps();if(n6!==n4)throw Error('two-finger twist must not count as sweep');
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 // 7) 眨眼開關、勾選框尺寸、套筒樣式、無順逆動字樣
 const blink=page.locator('#blink-toggle');if(!(await blink.isChecked()))throw Error('blink default should be on');await blink.uncheck();if(await blink.isChecked())throw Error('blink toggle');
 const sizes=await page.evaluate(()=>['auto-scan','blink-toggle','work-lens'].map(id=>{const i=document.getElementById(id).getBoundingClientRect(),l=document.getElementById(id).closest('label').getBoundingClientRect();return {id,box:Math.round(i.width),label:Math.round(l.height)};}));
 for(const s of sizes)if(s.box<22||s.label<40)throw Error('checkbox too small '+JSON.stringify(s));proof.push({checkboxes:sizes});
 const dialCss=await page.evaluate(()=>{const s=getComputedStyle(document.getElementById('streak-dial'));return {w:s.width,h:s.height,radius:s.borderRadius,needle:getComputedStyle(document.getElementById('streak-needle')).display};});
 if(dialCss.w!=='150px'||dialCss.h!=='48px'||dialCss.radius!=='15px'||dialCss.needle!=='none')throw Error('sleeve style changed '+JSON.stringify(dialCss));proof.push({sleeve:dialCss});
 const cssLeft=await page.evaluate(()=>[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules];}catch{return [];}}).filter(r=>/streak-dial/.test(r.selectorText||'')&&/50%/.test(r.style?.borderRadius||'')).length);if(cssLeft)throw Error('old round dial rule still present');
 const text=await page.locator('#practice').innerText();if(/順動|逆動/.test(text))throw Error('with/against hint text visible');
 await page.screenshot({path:'E:/主控台/報告/retino24截圖/stage2-1366.png'});
 // 8) 手機 390×844：不溢出，閒置提示可見（截圖）
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);await cv.scrollIntoViewIfNeeded();await page.waitForTimeout(1900);
 const over=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(over>1)throw Error('390px overflow '+over);
 await page.screenshot({path:'E:/主控台/報告/retino24截圖/stage2-390-idle.png'});
 if(errors.length)throw Error('page errors: '+errors.join(' | '));
 return {status:'passed',proof};
}

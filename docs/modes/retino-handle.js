// 手機當檢影鏡握把（手機遙控連動計畫 階段四，2026-12-08）。只在 remote.html?role=remote 由 remote.js 載入。
// 與投影機遙控器共用同一個配對（同一條連線、同一個序號）；「⋯」選單可切換「遙控器／檢影鏡握把」，遙控器畫面不變。
// 送出：{type:'retino', angle?:1–180, x?,y?:-1..1（掃描區手指位置，右、下為正）, phase?:'start'|'move'|'end'}。
// 電腦端（2D 驗光頁遙控練習模式）把 x,y 投影到光條掃動方向，就像直接在檢影畫布上拖曳；不顯示任何順／逆動提示。
(()=>{'use strict';
const L=globalThis.remoteLink;if(!L||L.role!=='remote'||typeof L.send!=='function')return;
const $=id=>document.getElementById(id),KEY='clinic.acp8.handle-mode';
const norm=a=>((Math.round(+a||0)-1)%180+180)%180+1;
const ss=(k,v)=>{try{if(v===undefined)return sessionStorage.getItem(k);if(v===null)sessionStorage.removeItem(k);else sessionStorage.setItem(k,v);}catch{}return null;};
let angle=90,hostAngleAt=0,mode='remote',host=null,sleeve=null,pad=null,raf=0,pending=null,s=0.45;
// ---------- 畫面 ----------
const box=document.createElement('section');box.id='retino-handle';box.hidden=true;box.setAttribute('aria-label','檢影鏡握把');
box.innerHTML='<div class="rh-top"><button type="button" id="rh-back">← 回遙控器</button><span id="rh-status" role="status" aria-live="polite"></span></div>'
 +'<div class="rh-sleeve-row"><span class="rh-dir" aria-hidden="true">← 減</span><div id="rh-sleeve" role="slider" tabindex="0" aria-label="檢影鏡光條旋轉套筒：左右拖曳" aria-valuemin="1" aria-valuemax="180" aria-valuenow="90"><span id="rh-angle">90°</span></div><span class="rh-dir" aria-hidden="true">加 →</span><button type="button" id="rh-turn">轉 90°</button></div>'
 +'<div id="rh-pad" role="application" aria-label="掃描區：手指在這裡滑動，電腦上的光條跟著掃"><svg viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><circle class="rh-iris" r="62"/><circle class="rh-pupil" r="25"/><g id="rh-streak-g"><rect id="rh-streak" x="-9" y="-160" width="18" height="320"/></g></svg><p class="rh-pad-hint">手指在這裡滑動掃描（垂直光條左右滑、水平光條上下滑）</p></div>';
$('remote-host').after(box);
const sw=document.createElement('button');sw.type='button';sw.id='rh-switch';sw.textContent='切換成檢影鏡握把';
const menu=document.querySelector('#remote-more .remote-more-body');if(menu)menu.prepend(sw);
// ---------- 狀態顯示 ----------
function drawStreak(){$('rh-angle').textContent=angle+'°';$('rh-sleeve').setAttribute('aria-valuenow',angle);
 const phi=(angle+90)*Math.PI/180,ux=Math.cos(phi),uy=-Math.sin(phi),k=100/1.2;
 $('rh-streak-g').setAttribute('transform',`translate(${(ux*s*k).toFixed(1)} ${(uy*s*k).toFixed(1)}) rotate(${-angle+90})`);}
function status(){const r=host?.retino,on=L.connected;let t;
 if(!on)t='未連上電腦：轉套筒與掃描不會送出。';
 else if(!r)t='這個投影幕沒有檢影鏡：請在電腦的 2D 驗光頁開「遙控練習模式」後再配對。';
 else if(r.phase!=='ret')t='電腦目前不在檢影步驟（套筒角度仍會同步）。';
 else if(!r.on)t='電腦上的檢影鏡已收起，請先在電腦按「拿起檢影鏡」。';
 else t=(r.eye==='OS'?'左眼 OS':'右眼 OD')+' · 光條 '+r.angle+'° · 已連線';
 $('rh-status').textContent=t;box.classList.toggle('rh-off',!on||!r||r.phase!=='ret'||!r.on);}
addEventListener('acp8:state',e=>{host=e.detail;const r=host?.retino;
 // 套筒沒在轉、而且 0.6 秒內沒有自己送出角度時，才採用電腦端的角度（避免來回拉扯）
 if(r&&Number.isInteger(r.angle)&&!sleeve&&performance.now()-hostAngleAt>600&&r.angle!==angle){angle=norm(r.angle);drawStreak();}
 status();});
setInterval(status,1000);
// ---------- 送出 ----------
function sendAngle(a){a=norm(a);if(a===angle)return;angle=a;hostAngleAt=performance.now();drawStreak();L.send({type:'retino',angle});}
function flush(){raf=0;if(!pending)return;const m=pending;pending=null;L.send({type:'retino',...m});}
function queue(m){if(m.phase!=='move'){if(raf){cancelAnimationFrame(raf);raf=0;}pending=null;L.send({type:'retino',...m});return;}pending=m;if(!raf)raf=requestAnimationFrame(flush);}
// 套筒：左右拖曳（與電腦上的套筒同向，往右加角度），5° 一格；方向鍵也可以
const sl=$('rh-sleeve');
sl.addEventListener('pointerdown',e=>{sleeve={x:e.clientX,a:angle};sl.setPointerCapture(e.pointerId);e.preventDefault();});
sl.addEventListener('pointermove',e=>{if(!sleeve)return;const dx=e.clientX-sleeve.x;sl.style.setProperty('--sleeve-offset',dx+'px');sendAngle(Math.round((sleeve.a+dx*1.2)/5)*5);});
const endSleeve=()=>{sleeve=null;hostAngleAt=performance.now();};sl.addEventListener('pointerup',endSleeve);sl.addEventListener('pointercancel',endSleeve);
sl.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();sendAngle(angle+(['ArrowLeft','ArrowDown'].includes(e.key)?-5:5));});
$('rh-turn').onclick=()=>sendAngle(angle+90);
// 掃描區：手指位置（以掃描區中心為原點，正方形範圍 -1..1）
const pd=$('rh-pad');
const at=e=>{const r=pd.getBoundingClientRect(),h=Math.min(r.width,r.height)/2;const c=v=>Math.max(-1,Math.min(1,v));return {x:+c((e.clientX-r.left-r.width/2)/h).toFixed(3),y:+c((e.clientY-r.top-r.height/2)/h).toFixed(3)};};
const local=p=>{const phi=(angle+90)*Math.PI/180;s=Math.max(-1.1,Math.min(1.1,(p.x*Math.cos(phi)-p.y*Math.sin(phi))*1.2));drawStreak();};
pd.addEventListener('pointerdown',e=>{if(pad)return;pad=e.pointerId;pd.setPointerCapture(e.pointerId);e.preventDefault();const p=at(e);local(p);queue({...p,phase:'start'});});
pd.addEventListener('pointermove',e=>{if(e.pointerId!==pad)return;const p=at(e);local(p);queue({...p,phase:'move'});});
const endPad=e=>{if(e.pointerId!==pad)return;pad=null;const p=at(e);queue({...p,phase:'end'});};pd.addEventListener('pointerup',endPad);pd.addEventListener('pointercancel',endPad);
// ---------- 切換 ----------
function fit(){if(box.hidden)return;const vv=Math.min(innerHeight,globalThis.visualViewport?.height||innerHeight),top=pd.getBoundingClientRect().top+scrollY;pd.style.height=Math.max(200,vv-top-10).toFixed(0)+'px';}
const refit=()=>{fit();requestAnimationFrame(fit);};
function setMode(m){mode=m==='handle'?'handle':'remote';const h=mode==='handle';box.hidden=!h;document.body.classList.toggle('handle-mode',h);sw.textContent=h?'切換回遙控器':'切換成檢影鏡握把';ss(KEY,h?'1':null);
 const more=$('remote-more');if(more)more.open=false;fit();dispatchEvent(new Event('resize'));requestAnimationFrame(fit);if(h){drawStreak();status();}}
sw.onclick=()=>setMode(mode==='handle'?'remote':'handle');$('rh-back').onclick=()=>setMode('remote');
addEventListener('resize',refit);globalThis.visualViewport?.addEventListener('resize',refit);if(globalThis.ResizeObserver)new ResizeObserver(refit).observe(document.documentElement);
drawStreak();if(ss(KEY)==='1')setMode('handle');
globalThis.retinoHandle={get mode(){return mode;},setMode,get angle(){return angle;},get sweep(){return s;}};
})();

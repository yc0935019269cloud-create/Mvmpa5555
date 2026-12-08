// UI for loose prisms, binocular patient view and the binocular balance flow.
(()=>{'use strict';const $=id=>document.getElementById(id),api=window.Practice2DUI,O=ClinicLegacy,eyes=['OD','OS'];let detach;
const g=()=>api.game,esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const uiDir={OD:{v:'BU',h:'BI'},OS:{v:'BD',h:'BI'}};let showHint=false;// 2026-10-27 rule: no adjustment advice unless the student asks for it.
const E='<path d="M-14-14H14V-8H-8V-3H10V3H-8V8H14V14H-14Z" fill="#111"/>';
function symbols(kind){if(kind==='line'){let s='<text x="62" y="116" font-size="11" fill="#666" font-family="Arial">0.7</text>';[0,90,270,180,90].forEach((a,i)=>{s+=`<g transform="translate(${101+i*32},110) rotate(${a}) scale(.55)">${E}</g>`;});return s;}
 if(kind==='duo')return '<rect x="90" y="82" width="75" height="56" fill="#df1937"/><rect x="165" y="82" width="75" height="56" fill="#009e52"/><g fill="#111" font-family="Arial" font-weight="bold" font-size="26"><text x="108" y="120">E 3</text><text x="183" y="120">E 3</text></g>';
 if(kind==='dots'){let s='';for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)if(x*x+y*y<=5)s+=`<circle cx="${165+x*12}" cy="${110+y*12}" r="3.5" fill="#111"/>`;return s;}
 let s='';[0,90,270,180,90].forEach((a,i)=>{s+=`<g transform="translate(${69+i*48},110) rotate(${a}) scale(.8)">${E}</g>`;});return s;}
function handles(game){return game.hasLoosePrism()||!!game.balance;}
function chartKind(game,chart){const B=game.balance;if(B)return B.method==='vpd'?'line':'duo';return chart==='duo'?'duo':chart==='dots'?'dots':'E';}
function renderChart(game,chart){if(!handles(game))return false;const v=game.viewState(),kind=chartKind(game,chart),both=v.mode!=='mono'&&v.mode!=='none';
 const va=e=>e==='OU'?Math.max(game.binocularEyeVA('OD'),game.binocularEyeVA('OS')):both?game.binocularEyeVA(e):game.continuousVA(e);
 let defs='',imgs='';for(const im of v.images){const blur=Math.max(0,(1.2-va(im.eye))*3),dx=Math.max(-150,Math.min(150,im.dx)),dy=Math.max(-95,Math.min(95,im.dy));defs+=`<filter id="pb-blur-${im.eye}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${blur.toFixed(2)}"/></filter>`;imgs+=`<g data-prism-image="${im.eye}" transform="translate(${dx.toFixed(1)} ${dy.toFixed(1)})" filter="url(#pb-blur-${im.eye})">${symbols(kind)}</g>`;}
 $('patient-chart').innerHTML=`<svg viewBox="0 0 330 220" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs><rect width="330" height="220" fill="${v.mode==='none'?'#030606':'#fff'}"/>${imgs}</svg>`;
 const o=game.verticalOrder(),pt=eyes.map(e=>e+' '+game.prismText(e)).join('／');
 $('current-va').textContent=v.mode==='none'?'雙眼都被遮住。':v.mode==='mono'?`單眼 ${v.images[0].eye} · 稜鏡 ${game.prismText(v.images[0].eye)} · 影像往稜鏡頂點方向位移`:v.mode==='diplopia'?`雙眼開放 · ${pt} · 影像分離${o?`：上 ${o.top==='OS'?'左眼 OS':'右眼 OD'}／下 ${o.bottom==='OS'?'左眼 OS':'右眼 OD'}`:'（水平）'}`:`雙眼開放 · ${pt} · 仍融像成單一影像`;
 return true;}
function prismRow(e,axis){const p=g().prismOf(e),val=p[axis],dirs=axis==='v'?['BU','BD']:['BI','BO'],cur=val?(axis==='v'?(val>0?'BU':'BD'):(val>0?'BO':'BI')):uiDir[e][axis];
 return `<div class="prism-row"><div class="seg" role="group" aria-label="${e} ${axis==='v'?'垂直':'水平'}基底方向">${dirs.map(d=>`<button data-pdir="${d}" data-eye="${e}" aria-pressed="${d===cur}">${d}</button>`).join('')}</div><button data-pstep="-1" data-axis="${axis}" data-eye="${e}" aria-label="${e} ${cur} 減少">−</button><output>${Math.abs(val)}Δ</output><button data-pstep="1" data-axis="${axis}" data-eye="${e}" aria-label="${e} ${cur} 增加">＋</button></div>`;}
function render(){const game=g();if(!game)return;if(game.balanceAutoOpen?.())return;// say() re-emits and re-renders
 $('prism-controls').innerHTML=eyes.map(e=>`<div class="prism-eye"><strong>${e==='OD'?'右眼 OD':'左眼 OS'}</strong>${prismRow(e,'v')}${prismRow(e,'h')}</div>`).join('')+'<div class="prism-actions"><button data-prism-act="preset">OD 3Δ BU／OS 3Δ BD</button><button data-prism-act="clear">移開全部稜鏡</button></div>';
 const B=game.balance,ready=game.balanceReady();let h='';
 if(!B){h=`<p class="pb-intro">${esc(game.balanceIntro())}</p><div class="pb-grid"><button data-pb="start-vpd" ${ready?'':'disabled'}>垂直稜鏡分離法</button><button data-pb="start-pdd" ${ready?'':'disabled'}>紅綠視標稜鏡分離法</button></div>`;}
 else{const vpd=B.method==='vpd';h=`<div class="row"><strong style="margin-right:auto">${vpd?'垂直稜鏡分離法 VPD':'紅綠視標稜鏡分離法 PDD'}</strong><span class="badge">主利眼 ${game.dominantEye()}</span></div><ol class="pb-steps">${game.balanceSteps().map(([t,ok])=>`<li class="${ok?'ok':''}">${ok?'✓ ':''}${esc(t)}</li>`).join('')}</ol>`;
  h+='<div class="pb-grid">'+(vpd?'<button data-pb="open">雙眼打開 +1.00D 霧視</button><button data-pb="check07">確認 0.7 單行</button>':'<button data-pb="open" class="full">雙眼打開、紅綠視標</button>')+'<button data-pb="preset">放 OD 3Δ BU／OS 3Δ BD</button><button data-pb="two">問：看到兩個嗎？</button>'+(vpd?'<button data-pb="compare" class="full">問：上下哪行清楚？</button>':'<button data-pb="rg-bottom">問下面紅綠</button><button data-pb="rg-top">問上面紅綠</button>')+'</div>';
  h+='<div class="pb-lens">'+eyes.map(e=>`<span>${e} ${O.fmtSph(game.lens(e).s)}</span><button data-bstep="-.25" data-eye="${e}">${e} −0.25</button><button data-bstep=".25" data-eye="${e}">${e} +0.25</button>`).join('')+'</div>';
  h+=`<label class="pb-toggle"><input type="checkbox" data-pb-hint ${showHint?'checked':''}>顯示判斷提示（依期末考規則）</label>`;if(showHint&&B.hint)h+=`<p class="pb-hint">提示：${esc(B.hint)}</p>`;
  h+='<div class="pb-grid">'+(vpd?'<button data-pb="record">記錄平衡度數</button><button data-pb="remove">移開稜鏡</button>':'<button data-pb="record" class="full">移開稜鏡、記錄度數</button>')+'</div>';
  h+='<p class="pb-sub">雙眼 MPMVA</p><div class="pb-grid"><button data-pb="ou-fog">雙眼 +0.75D 霧視</button><button data-pb="ou-read">雙眼核對 VA</button><button data-ou="-.25">雙眼 −0.25</button><button data-ou=".25">雙眼 +0.25</button><button data-pb="ou-compare" class="full">比較雙眼 1／2（−0.25D／目前）</button><button data-pb="ou-duo" class="full">雙眼問紅綠</button><button data-pb="ou-record" class="primary">記錄雙眼 MPMVA</button><button data-pb="ou-quick">雙眼 MPMVA 完</button><button data-pb="cancel" class="full">離開平衡</button></div>';}
 $('balance-host').innerHTML=h;
 // Readouts and keep the patient view visible while prisms are in.
 for(const e of eyes){const el=$('readout-'+e),p=game.prismText(e);el.textContent=el.textContent.replace(/ · 稜鏡 [^\n]*$/,'')+(p!=='無'?' · 稜鏡 '+p:'');}if(handles(game))$('subjective-panel').hidden=false;
 overlay(game);}
// ---------- Risley rotary prisms (always visible, top corners of the face; examiner's view: OD on the left) ----------
// Same state as the prism panel (game.prismOf / setPrism). The zero mark shows the axis like a real Risley:
// zero at 12 o'clock → BI/BO (nasal = BI, temporal = BO); zero on the NASAL side (toward screen centre) → BU/BD,
// which is the default position of a real phoropter Risley. The needle swings toward the base direction.
// Angles: 0 = up, +90 = right (screen). OD sits on the left, so its nasal side is +90; OS nasal is −90.
const RIS={OD:{x:78,y:72},OS:{x:922,y:72}},RIS_R=60,DEG_PER_PRISM=7,risAxis={OD:'v',OS:'v'},risSeen={OD:{v:0,h:0},OS:{v:0,h:0}};
const risCoef=(e,axis)=>axis==='h'?(e==='OD'?-1:1):(e==='OD'?-1:1),risZero=(e,axis)=>axis==='h'?0:(e==='OD'?90:-90);
const risDir=(e,axis,val)=>axis==='v'?(val>0?'BU':val<0?'BD':'BU/BD'):(val>0?'BO':val<0?'BI':'BI/BO');
// Follow changes made elsewhere (panel, balance preset): show the axis that changed; if both changed, the non-zero one.
function risSync(game){for(const e of eyes){const p=game.prismOf(e),s=risSeen[e],dv=p.v!==s.v,dh=p.h!==s.h;const pick=a=>{const o=a==='v'?'h':'v';risAxis[e]=!p[a]&&p[o]?o:a;};if(dv&&!dh)pick('v');else if(dh&&!dv)pick('h');else if(dv&&dh)pick(p.v||!p.h?'v':'h');risSeen[e]={v:p.v,h:p.h};}}
function risleySVG(game,e){const {x,y}=RIS[e],tx=x+(e==="OD"?-26:26),R=RIS_R,axis=risAxis[e],val=game.prismOf(e)[axis],z=risZero(e,axis),c=risCoef(e,axis),pt=(a,r)=>[x+Math.sin(a*Math.PI/180)*r,y-Math.cos(a*Math.PI/180)*r].map(v=>v.toFixed(1));
 let ticks='';for(let d=-20;d<=20;d+=2){const a=z+d*DEG_PER_PRISM,[x1,y1]=pt(a,R-9-(d%10===0?7:3)),[x2,y2]=pt(a,R-9);ticks+=`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${d?'#d9ded5':'#ffd36b'}" stroke-width="${d%10===0?2.4:1.2}"/>`;}
 // Base-direction words at the two scale ends (positive / negative swing).
 const lab=(sgn)=>{const [lx,ly]=pt(z+sgn*c*12*DEG_PER_PRISM,R-23);return `<text x="${lx}" y="${(+ly+4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="bold" fill="#f0d79a">${risDir(e,axis,sgn)}</text>`;};
 const na=z+c*val*DEG_PER_PRISM,[nx,ny]=pt(na,R-8),[bx1,by1]=pt(na-90,7),[bx2,by2]=pt(na+90,7),txt=val?Math.abs(val)+'Δ':'0Δ',dir=val?risDir(e,axis,val):(axis==='v'?'BU/BD':'BI/BO');
 return `<g data-risley="${e}" data-cx="${x}" data-cy="${y}"><title>${e} 旋轉稜鏡（Risley）：繞圈拖曳轉動改度數，指針指向基底方向；點一下轉盤或下方標籤切換 BU/BD ⇄ BI/BO；滾輪上＝加量、下＝減量</title>`
 +`<path d="M${x} ${y+R-4}V${y+R+10}" stroke="#58695c" stroke-width="8"/>`
 +`<g data-risley-knob="${e}" style="cursor:grab;touch-action:none"><circle cx="${x}" cy="${y}" r="${R}" fill="url(#chrome)" stroke="#d8bd80" stroke-width="3" filter="url(#shadow)"/><circle cx="${x}" cy="${y}" r="${R-8}" fill="#182523" stroke="#4f5653" stroke-width="2"/>${ticks}${lab(1)}${lab(-1)}`
 +`<polygon points="${nx},${ny} ${bx1},${by1} ${bx2},${by2}" fill="#d82d2b" stroke="#f2c3b6" stroke-width="1"/><circle cx="${x}" cy="${y}" r="24" fill="url(#metal-centre)" stroke="#737c79"/>`
 +`<text x="${x}" y="${y+1}" text-anchor="middle" font-size="19" font-weight="bold" font-family="Arial" fill="#102722">${txt}</text><text x="${x}" y="${y+16}" text-anchor="middle" font-size="11" font-weight="bold" font-family="Arial" fill="#102722">${dir}</text><circle cx="${x}" cy="${y}" r="${R+2}" fill="transparent"/></g>`
 +`<g data-risley-axis="${e}" style="cursor:pointer"><rect x="${tx-38}" y="${y+R+4}" width="76" height="24" rx="10" fill="#102722eb" stroke="#d8bd80" stroke-width="1.5"/><text x="${tx}" y="${y+R+21}" text-anchor="middle" font-size="12" font-family="Arial" fill="#f4e3b0">${e} ${axis==='v'?'BU/BD':'BI/BO'} ⇄</text></g></g>`;}
function hosts(){return ['instrument-host','zoom-host'].map(id=>$(id)?.querySelector('svg')).filter(Boolean);}
// Visible prism in front of each sight hole on the instrument (examiner's view: OD on the left).
function overlay(game){risSync(game);for(const svg of hosts())overlayOn(game,svg);}
function overlayOn(game,svg){svg.querySelector('#risley-overlay')?.remove();const rEl=document.createElementNS('http://www.w3.org/2000/svg','g');rEl.id='risley-overlay';rEl.innerHTML=eyes.map(e=>risleySVG(game,e)).join('');svg.append(rEl);
 svg.querySelector('#prism-overlay')?.remove();if(!game.hasLoosePrism())return;let s='';
 for(const e of eyes){const p=game.prismOf(e);if(!p.v&&!p.h)continue;const k=e==='OD'?-1:1,ax=500+k*(200+(game.phoro.pd-63)*2),ay=330,bx=(e==='OD'?-1:1)*p.h,by=-p.v,ang=Math.atan2(bx,-by)*180/Math.PI,t=game.prismText(e);
  // The sight hole itself is covered by the retinoscope canvas, so the prism (base drawn thick) sits in a tag under it.
  const w=Math.max(124,t.length*11+56);s+=`<g data-prism-eye="${e}"><rect x="${ax-w/2}" y="${ay+54}" width="${w}" height="36" rx="6" fill="#102722eb" stroke="#d8bd80" stroke-width="2"/><g transform="translate(${ax-w/2+22} ${ay+72}) rotate(${ang.toFixed(1)})"><path d="M-12-9H12L0 12Z" fill="#d8bd80" fill-opacity=".55" stroke="#f0d79a" stroke-width="2"/><path d="M-13-9H13" stroke="#fff3c4" stroke-width="4"/></g><text x="${ax-w/2+40}" y="${ay+79}" font-size="19" font-family="Arial" fill="#f4e3b0">${esc(t)}</text></g>`;}
 const gEl=document.createElementNS('http://www.w3.org/2000/svg','g');gEl.id='prism-overlay';gEl.setAttribute('pointer-events','none');gEl.innerHTML=s;svg.append(gEl);}
$('prism-controls').onclick=e=>{const b=e.target.closest('button');if(!b||!g()||api.busy)return;const game=g(),eye=b.dataset.eye;
 if(b.dataset.pdir){const d=b.dataset.pdir,axis=['BU','BD'].includes(d)?'v':'h';uiDir[eye][axis]=d;const val=game.prismOf(eye)[axis];if(val)game.setPrismDir(eye,d,Math.abs(val));else render();return;}
 if(b.dataset.pstep){const axis=b.dataset.axis,val=game.prismOf(eye)[axis],dir=val?(axis==='v'?(val>0?'BU':'BD'):(val>0?'BO':'BI')):uiDir[eye][axis],mag=Math.max(0,Math.min(20,Math.abs(val)+ +b.dataset.pstep));uiDir[eye][axis]=dir;game.setPrismDir(eye,dir,mag);game.say(`${eye} 稜鏡：${game.prismText(eye)}`);return;}
 if(b.dataset.prismAct==='preset')game.balPlacePrism();else if(b.dataset.prismAct==='clear')game.balRemovePrism();};
$('balance-host').onchange=e=>{if(e.target.matches('[data-pb-hint]')){showHint=e.target.checked;render();}};
$('balance-host').onclick=e=>{const b=e.target.closest('button');if(!b||!g()||api.busy)return;const game=g();
 if(b.dataset.bstep)return game.balStep(b.dataset.eye,+b.dataset.bstep);if(b.dataset.ou)return game.ouStep(+b.dataset.ou);
 const f={'start-vpd':()=>game.startBalance('vpd'),'start-pdd':()=>game.startBalance('pdd'),open:()=>game.balOpen(),check07:()=>game.balCheck07(),preset:()=>game.balPlacePrism(),two:()=>game.balAskTwo(),compare:()=>game.balCompare(),'rg-bottom':()=>game.balAskRG('bottom'),'rg-top':()=>game.balAskRG('top'),record:()=>game.balRecord(),remove:()=>game.balRemovePrism(),'ou-fog':()=>game.ouFog(),'ou-read':()=>game.ouReadVA(),'ou-compare':()=>game.ouCompare(),'ou-duo':()=>game.ouAskDuo(),'ou-record':()=>game.ouRecord(),'ou-quick':()=>game.quickOU(),cancel:()=>game.cancelBalance()};f[b.dataset.pb]?.();};
// The phoropter face re-renders its SVG on the next animation frame; re-attach the prism after it.
const reattach=()=>{const game=g();if(!game)return;for(const svg of hosts())if(!svg.querySelector('#risley-overlay'))overlayOn(game,svg);};
for(const id of ['instrument-host','zoom-host']){const host=$(id);if(!host)continue;new MutationObserver(reattach).observe(host,{childList:true,subtree:true});bindRisley(host);}
// Direct manipulation of the Risley dial. Listeners sit on the host in the capture phase so the phoropter
// face's own knob drag never sees these pointers; pointer capture on the host survives the face re-render.
let lastToggle=0;function toggleAxis(e){if(!g()||api.busy)return;lastToggle=Date.now();risAxis[e]=risAxis[e]==='v'?'h':'v';render();}
function bindRisley(host){let drag=null;
 const svgPoint=(svg,x,y)=>{const p=svg.createSVGPoint();p.x=x;p.y=y;return p.matrixTransform(svg.getScreenCTM());};
 host.addEventListener('pointerdown',ev=>{const t=ev.target.closest?.('[data-risley-knob],[data-risley-axis]');if(!t)return;ev.stopImmediatePropagation();ev.preventDefault();if(!g()||api.busy)return;
  const e=t.dataset.risleyKnob||t.dataset.risleyAxis,svg=t.ownerSVGElement,c=svgPoint(svg,RIS[e].x,RIS[e].y);
  drag={e,axisTab:!!t.dataset.risleyAxis,cx:c.x,cy:c.y,x0:ev.clientX,y0:ev.clientY,turned:0,last:Math.atan2(ev.clientY-c.y,ev.clientX-c.x),acc:0,id:ev.pointerId};try{host.setPointerCapture(ev.pointerId);}catch{}window.__pfDrag=true;},true);
 host.addEventListener('pointermove',ev=>{if(!drag||ev.pointerId!==drag.id)return;ev.stopImmediatePropagation();if(drag.axisTab)return;const a=Math.atan2(ev.clientY-drag.cy,ev.clientX-drag.cx);let da=(a-drag.last)*180/Math.PI;if(da>180)da-=360;if(da<-180)da+=360;drag.last=a;drag.acc+=da;drag.turned+=Math.abs(da);
  const step=DEG_PER_PRISM/2,n=Math.trunc(drag.acc/step);if(!n)return;drag.acc-=n*step;drag.moved=true;const game=g(),e=drag.e,axis=risAxis[e],cur=game.prismOf(e)[axis],next=Math.max(-20,Math.min(20,cur+risCoef(e,axis)*n*.5));if(next!==cur){game.setPrism(e,axis,next);}},true);
 const end=ev=>{if(!drag||ev.pointerId!==drag.id)return;ev.stopImmediatePropagation();const d=drag,game=g();drag=null;window.__pfDrag=false;try{host.releasePointerCapture(ev.pointerId);}catch{}if(!game||ev.type==='pointercancel')return;
  const tap=!d.moved&&d.turned<6&&Math.hypot(ev.clientX-d.x0,ev.clientY-d.y0)<8;if(d.axisTab||tap){toggleAxis(d.e);return;}if(d.moved)game.say(`${d.e} 旋轉稜鏡：${game.prismText(d.e)}`);};
 host.addEventListener('pointerup',end,true);host.addEventListener('pointercancel',end,true);
 // iOS Safari: keep the page from scrolling while a finger turns the dial.
 host.addEventListener('touchstart',ev=>{if(ev.target.closest?.('[data-risley-knob]'))ev.preventDefault();},{capture:true,passive:false});
 // Fallback for the axis tab when no pointer tap reached it (e.g. touch retargeting); skip if pointerup just toggled.
 host.addEventListener('click',ev=>{const t=ev.target.closest?.('[data-risley-axis]');if(!t)return;ev.stopImmediatePropagation();if(Date.now()-lastToggle>500)toggleAxis(t.dataset.risleyAxis);},true);
 host.addEventListener('touchmove',ev=>{if(drag)ev.preventDefault();},{capture:true,passive:false});
 host.addEventListener('wheel',ev=>{const t=ev.target.closest?.('[data-risley-knob]');if(!t||!g()||api.busy)return;ev.preventDefault();ev.stopImmediatePropagation();const e=t.dataset.risleyKnob,axis=risAxis[e],game=g(),cur=game.prismOf(e)[axis];game.setPrism(e,axis,(cur<0?-1:1)*Math.max(0,Math.abs(cur)+(ev.deltaY<0?.5:-.5)));game.say(`${e} 旋轉稜鏡：${game.prismText(e)}`);},{capture:true,passive:false});}
window.addEventListener('clinic2d:mount',()=>{detach?.();detach=g().on(render);render();api.chart=api.chart;});
window.PrismBalanceUI={renderChart,handles};
})();

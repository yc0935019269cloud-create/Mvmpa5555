// 2026-12-08 問答列：把「問受測者」與本步操作（記錄、完成此步、扣工作距離、霧視、比較鏡片、雙眼平衡…）集中在綜合驗光儀圖的中間下方，
// 錄影時全程只看儀器圖即可操作。每顆按鈕只是轉按右側面板上同一顆原按鈕（行為、檢查條件完全相同），面板按鈕照舊保留。
// 依目前步驟只顯示面板上此刻看得到、可按的那些。錄影用選擇器：#ask-bar [data-ask="<key>"]。
(()=>{'use strict';const $=id=>document.getElementById(id),api=window.Practice2DUI;let detach,sig='';
const g=()=>api.game;
// [key, 標籤（null＝沿用原按鈕文字）, 原按鈕選擇器, q＝問受測者／op＝操作, 字幕上的問句, 額外條件]
const PT='#phase-tools ',BH='#balance-host ';
const ITEMS=[
 ['read','看得到哪一行？',PT+'[data-action="read"]','q','看得到哪一行？'],
 ['sphere','1、2 哪片清楚？',PT+'[data-action="sphere"]','q','第一片、第二片，哪一片比較清楚？'],
 ['duo','紅、綠哪邊清楚？',PT+'[data-action="duo"]','q',''],
 ['jcc','JCC 一或二？','#jcc-question','q','',x=>(x.free||x.def.phase==='jcc')&&!x.balance],
 ['check07','0.7 清不清楚？',BH+'[data-pb="check07"]','q',''],
 ['two','看到兩個嗎？',BH+'[data-pb="two"]','q',''],
 ['compare','上下哪行清楚？',BH+'[data-pb="compare"]','q',''],
 ['rg-top','上面紅綠？',BH+'[data-pb="rg-top"]','q',''],
 ['rg-bottom','下面紅綠？',BH+'[data-pb="rg-bottom"]','q',''],
 ['ou-read','雙眼看得到哪行？',BH+'[data-pb="ou-read"]','q','兩眼一起看，看得到哪一行？'],
 ['ou-compare','雙眼 1、2 哪片清楚？',BH+'[data-pb="ou-compare"]','q','兩眼一起看，第一片、第二片哪一片比較清楚？'],
 ['ou-duo','雙眼紅綠？',BH+'[data-pb="ou-duo"]','q',''],
 ['wd',null,PT+'[data-action="wd"]','op'],
 ['fog',null,PT+'[data-action="fog"]','op'],
 ['jcc-place','放入 JCC','#jcc-place','op','',x=>(x.free||x.def.phase==='jcc')&&!x.balance&&x.phoro.jcc.mode==='off'],
 ['jcc-retract','收回 JCC','#jcc-retract','op','',x=>(x.free||x.def.phase==='jcc')&&!x.balance&&x.phoro.jcc.mode!=='off'],
 ['start-vpd','雙眼平衡 · 垂直稜鏡',BH+'[data-pb="start-vpd"]','op'],
 ['start-pdd','雙眼平衡 · 紅綠稜鏡',BH+'[data-pb="start-pdd"]','op'],
 ['bal-open',null,BH+'[data-pb="open"]','op'],
 ['bal-prism','放 3Δ 分離',BH+'[data-pb="preset"]','op'],
 ['bal-record',null,BH+'[data-pb="record"]','op'],
 ['bal-remove','移開稜鏡',BH+'[data-pb="remove"]','op'],
 ['ou-fog','雙眼霧視',BH+'[data-pb="ou-fog"]','op'],
 ['ou-minus','雙眼 −0.25',BH+'[data-ou="-.25"]','op'],
 ['ou-plus','雙眼 +0.25',BH+'[data-ou=".25"]','op'],
 ['ou-record','記錄雙眼 MPMVA',BH+'[data-pb="ou-record"]','op'],
 ['bal-cancel','離開平衡',BH+'[data-pb="cancel"]','op'],
 ['record','記錄','#record','op','',x=>!x.balance],
 ['advance','完成此步 ▶','#advance','op','',x=>!x.balance],
 ['download',null,PT+'[data-action="record-download"]','op','',x=>!x.balance]];
const BAL=new Set(['check07','two','compare','rg-top','rg-bottom','ou-read','ou-compare','ou-duo','bal-open','bal-prism','bal-record','bal-remove','ou-fog','ou-minus','ou-plus','ou-record','bal-cancel']);
const usable=el=>!!el&&!el.disabled&&!el.hidden&&!el.closest('[hidden]');
function items(){const x=g();if(!x)return [];return ITEMS.filter(([k,,sel,,,cond])=>{if(!!x.balance!==BAL.has(k))return false;if(cond&&!cond(x))return false;return usable(document.querySelector(sel));}).map(([k,label,sel,kind,q])=>({k,label:(x.free&&k==='advance'?'下一步（參考）▶':label)||document.querySelector(sel).textContent.trim(),sel,kind,q:q??''}));}
function render(){const bar=$('ask-bar');if(!bar||!g()||api.busy)return;const list=items(),s=JSON.stringify(list.map(i=>[i.k,i.label]));if(s===sig&&bar.childElementCount)return;sig=s;
 const qs=list.filter(i=>i.kind==='q'),ops=list.filter(i=>i.kind==='op'),btn=i=>`<button type="button" data-ask="${i.k}" class="ask-${i.kind}">${i.label.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])}</button>`;
 bar.innerHTML=(qs.length?`<div class="ask-group ask-questions" aria-label="問受測者"><span class="ask-tag">問受測者</span>${qs.map(btn).join('')}</div>`:'')+(ops.length?`<div class="ask-group ask-ops" aria-label="本步操作">${ops.map(btn).join('')}</div>`:'');bar.hidden=!list.length;}
const schedule=()=>queueMicrotask(render);
document.addEventListener('click',e=>{const b=e.target.closest?.('#ask-bar [data-ask]');if(!b||!g()||api.busy)return;const it=ITEMS.find(i=>i[0]===b.dataset.ask);if(!it)return;const t=document.querySelector(it[2]);if(!usable(t))return schedule();
 if(it[3]==='q'&&it[4])api.ask(it[4]);try{t.click();}finally{api.ask('');}schedule();});
window.addEventListener('clinic2d:mount',()=>{detach?.();sig='';detach=g().on(schedule);schedule();});
// JCC 動畫期間按鈕會暫時停用；結束後再整理一次。
new MutationObserver(()=>{if(!document.body.classList.contains('jcc-busy'))schedule();}).observe(document.body,{attributes:true,attributeFilter:['class']});
window.AskBar={render,items};
})();

// 2026-12-12 自由驗光室模式（預設）。使用者：「問診按鈕自由可以問，整體像在驗光室自行自由操作，不用一步一步指引」。
// 頁首「模式」鈕切換 自由驗光室／引導模式，存在 localStorage（clinic.2d.exam-mode.v1，預設 free）。引導模式維持原本逐步流程，完全不受影響。
// 自由模式：
// - 模型旗標 game.free（預設 false，只由這支 UI 打開；不存進病例存檔）。所有模型修補都只在 game.free 時生效。
// - 不檢查「目前流程是哪一眼」；步驟只是參考，「參考步驟」跟著操作移動（問紅綠、放 JCC、霧視、記錄），用來決定紀錄寫到哪一格。
//   跟步驟時不自動遮另一眼、不把輔助鏡歸 O（2026-10-27「不自動遮另一眼」）。
// - 「完成此步」改為「下一步（參考）」：不檢查缺項，只在字幕列出略過的項目。
// - 本步工具列一律顯示：扣工作距離（未扣時）、霧視、核對 VA、比較球面、問紅綠；「記錄目前度數」與病患視標面板一直顯示。
// - 雙眼平衡不必先完成兩眼第二次 MPMVA；兩種方法都能開始，方法和目前兩眼 VA 不合時只提醒、不擋。
// - 問診輪盤（ask-wheel.js）所有題目任何時候都能問，病患依目前鏡片／遮蓋／稜鏡／JCC／視標回答。
(()=>{'use strict';
const KEY='clinic.2d.exam-mode.v1',RP=globalThis.RefractionPractice;if(!RP)return;const {Practice,stages}=RP,O=globalThis.ClinicLegacy,eyes=['OD','OS'],P=Practice.prototype;
const $=id=>document.getElementById(id);
let mode='free';try{mode=localStorage.getItem(KEY)==='guided'?'guided':'free';}catch{}
const idx=(e,phase)=>stages.findIndex(s=>s.eye===e&&s.phase===phase);
// ---------- 模型修補（只在 game.free 時生效） ----------
// 參考步驟跟到 e 眼的 phase：只移動指標並初始化該步的計數，不動遮蓋、輔助鏡、JCC。
P.freeFollow=function(e,phase){const i=idx(e,phase);if(i<0)return;this.activeEye=e;if(this.stage===i)return;this.stage=i;const h=this.hist[e];
 if(phase==='mp1'||phase==='mp2'){h.reads=0;h.entry[phase]=O.toVec(this.lens(e)).M;this.compAcc[e]=0;}if(phase==='jcc')this.initJccFlow(true);this.log('（參考步驟）'+stages[i].title);};
// 這一眼接下來最可能在做的步驟（給「記錄」「霧視」用）
P.freeNextPhase=function(e,list=['mp1','duo','jcc','mp2']){const r=this.records[e];return list.find(p=>!r[p])||list[list.length-1];};
const block0=P.block;P.block=function(kind){if(!this.free)return block0.call(this,kind);const a=this.assisted;this.assisted=true;try{return block0.call(this,kind);}finally{this.assisted=a;}};
const fog0=P.fog;P.fog=function(){if(this.free&&!['mp1','mp2'].includes(this.def.phase)){const e=this.activeEye;this.freeFollow(e,this.records[e].mp1?'mp2':'mp1');}return fog0.call(this);};
const begin0=P.beginAssistedPhase;P.beginAssistedPhase=function(e,phase){if(!this.free)return begin0.call(this,e,phase);this.assisted=true;this.freeFollow(e,phase);};
// 快速紅綠在引導模式靠 beginAssistedPhase 遮好另一眼；自由模式不自動遮，所以先照目前遮蓋判斷看不看得到。
const quickDuo0=P.quickDuo;P.quickDuo=function(e){if(this.free){const b=this.block();if(b){this.say(b);return {answer:null};}}return quickDuo0.call(this,e);};
const jccIns0=P.setJccInserted;P.setJccInserted=function(on,e=this.activeEye){if(!this.free)return jccIns0.call(this,on,e);this.assisted=true;if(on&&this.def.phase==='ret'){this.freeFollow(e,'jcc');}return jccIns0.call(this,on,e);};
const record0=P.record;P.record=function(){if(this.free){const e=this.activeEye,d=this.def;if(['wd','va','done'].includes(d.phase))this.freeFollow(e,this.freeNextPhase(e));else if(d.eye&&d.eye!==e)this.freeFollow(e,d.phase);}return record0.call(this);};
const advance0=P.advance;P.advance=function(){if(!this.free)return advance0.call(this);if(this.done)return;const m=this.missing(),prev=this.def.title;this.stage++;const d=this.def;
 if(d.eye){this.activeEye=d.eye;const h=this.hist[d.eye];if(d.phase==='mp1'||d.phase==='mp2'){h.reads=0;h.entry[d.phase]=O.toVec(this.lens(d.eye)).M;}if(d.phase==='jcc')this.initJccFlow(true);}
 if(d.phase==='done')this.finished=Date.now();this.say(`（參考步驟）現在：${d.title}。`+(m.length?`「${prev}」略過：${m.join('、')}。`:''));};
// 雙眼平衡：自由模式不必先完成兩眼 mp2；方法依紀錄（沒有就依目前 VA）判斷，只提醒不擋。
const ready0=P.balanceReady;P.balanceReady=function(){return this.free?true:ready0.call(this);};
const vaNow=(g,e)=>{const r=g.records[e].mp2;return r&&Number.isFinite(r.va)?r.va:g.acuity(e);};
const method0=P.balanceMethodFor;P.balanceMethodFor=function(){if(!this.free||eyes.every(e=>this.records[e].mp2))return method0.call(this);return Math.abs(vaNow(this,'OD')-vaNow(this,'OS'))<.001?'vpd':'pdd';};
const intro0=P.balanceIntro;P.balanceIntro=function(){if(!this.free||eyes.every(e=>this.records[e].mp2))return intro0.call(this);const m=this.balanceMethodFor(),f=v=>v.toFixed(1);
 return `自由驗光室：兩種方法都可直接開始。目前 OD VA ${f(vaNow(this,'OD'))}、OS VA ${f(vaNow(this,'OS'))} → 視力${m==='vpd'?'相等，通常用垂直稜鏡分離法':'不相等，通常用紅綠視標稜鏡分離法'}。`;};
const start0=P.startBalance;P.startBalance=function(method){if(!this.free)return start0.call(this,method);if(!['vpd','pdd'].includes(method))return;const right=this.balanceMethodFor();
 this.balanceMethodFor=()=>method;try{start0.call(this,method);}finally{delete this.balanceMethodFor;}
 if(this.balance&&method!==right)this.say(this.message+`（提醒：目前兩眼 VA ${right==='vpd'?'相等，通常用垂直稜鏡分離法':'不相等，通常用紅綠視標稜鏡分離法'}；仍照你選的方法進行。）`);};
const ser0=P.serialize;P.serialize=function(){const out=ser0.call(this);if(out?.state)delete out.state.free;return out;};
// ---------- 頁面 ----------
const api=()=>window.Practice2DUI,game=()=>api()?.game;
function freeToolsHTML(g){const e=g.activeEye,p=g.def.phase,fogAmt=p==='mp1'?'+0.75':p==='mp2'?'+0.50':g.records[e].mp1?'+0.50':'+0.75';
 return `<div class="phase-buttons free-tools" data-free-tools="1">${g.wdApplied?'':`<button data-action="wd" style="grid-column:1/-1">雙眼球面扣除 ${g.wdD.toFixed(2)}D</button>`}<button data-action="fog">加 ${fogAmt}D 霧視</button><button data-action="read">直接核對 VA</button><button data-action="sphere">比較球面 1／2</button><button data-action="duo">問紅綠</button>${p==='done'?'<button data-action="record-download" style="grid-column:1/-1">下載完整紀錄</button>':''}</div>`;}
let lastSig='',detach=null;
function sync(){const g=game();if(!g)return;const free=!!g.free;document.body.classList.toggle('free-room',free);
 if(!free)return;const sig=[g.stage,g.wdApplied,g.activeEye,!!g.records[g.activeEye].mp1,g.workLens].join('|'),host=$('phase-tools');
 if(sig!==lastSig||!host.querySelector('[data-free-tools]')){lastSig=sig;host.innerHTML=freeToolsHTML(g);}
 $('record').hidden=false;$('advance').hidden=g.done;$('advance').textContent='下一步（參考）→';$('subjective-panel').hidden=false;
 const pc=$('phase-counter');if(pc&&!pc.textContent.startsWith('自由驗光室'))pc.textContent='自由驗光室 · 參考 '+pc.textContent;
 const wd=host.querySelector('[data-action="wd"]');if(wd&&g.workLens)wd.textContent='已用工作鏡片：確認淨檢影（不再扣除）';}
function apply(){const g=game();const free=mode==='free';const b=$('exam-mode-toggle');if(b){b.textContent=free?'模式：自由驗光室':'模式：引導';b.setAttribute('aria-pressed',String(free));
 b.title=free?'自由驗光室：問診與按鈕任何時候都能用，步驟只是參考。點一下改用逐步引導。':'引導模式：照步驟一步一步做。點一下改回自由驗光室。';}
 document.body.classList.toggle('free-room',free);if(!g)return;g.free=free;if(free)g.assisted=true;lastSig='';api().refreshPhase?.();sync();window.AskBar?.render?.();}
// 頁首切換鈕（放在「遙控練習模式」前）
const nav=document.querySelector('header nav');if(nav){const b=document.createElement('button');b.type='button';b.id='exam-mode-toggle';b.className='exam-mode-toggle';
 b.onclick=()=>{mode=mode==='free'?'guided':'free';try{localStorage.setItem(KEY,mode);}catch{}apply();const g=game();if(g)g.say(mode==='free'?'已切換到自由驗光室：問診與操作不再受步驟限制，步驟只是參考。':'已切換到引導模式：照步驟逐一完成。');};
 nav.insertBefore(b,nav.querySelector('.rp-toggle')||nav.firstChild);}
addEventListener('clinic2d:mount',()=>{detach?.();lastSig='';const g=game();g.free=mode==='free';if(g.free)g.assisted=true;detach=g.on(sync);apply();});
window.ExamMode={get free(){return mode==='free';},get mode(){return mode;},set(m){if(m!=='free'&&m!=='guided')return;mode=m;try{localStorage.setItem(KEY,m);}catch{}apply();}};
apply();
})();

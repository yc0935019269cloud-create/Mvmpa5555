// 2026-12-08 隨機病例驗證用「考生機器人」：只依病患回答（VA、紅綠、JCC、雙眼平衡）調鏡，不讀答案。
// Node（tools/verify-random-cases.mjs）與瀏覽器（Playwright 注入）共用。
(()=>{'use strict';
const eyes=['OD','OS'],O=()=>globalThis.ClinicLegacy;
const ans=t=>(String(t).match(/病患：「([^」]+)」/)||[])[1]||String(t);
const sd=(a,b)=>((b-a)%180+270)%180-90; // signed shortest axis difference a→b, −90..90
function compensate(g,e,st,dc){st.cyl+=dc;while(st.cyl<=-.5+1e-9){g.stepSph(e,.25);st.cyl+=.5;}while(st.cyl>=.5-1e-9){g.stepSph(e,-.25);st.cyl-=.5;}}
// MPMVA：霧視後逐格減正；連兩格 VA 沒進步就停，退回 VA 最好且最偏正的那一格（重霧視時視力表會有同一行的平台）。
function reducePlus(read,step){let best=read(),back=0,fails=0,n=0;while(n++<24&&fails<2){step(-.25);const w=read();if(w>best+1e-9){best=w;back=0;fails=0;}else{back++;fails++;}}if(back)step(.25*back);read();return best;}
function mpmva(g,e){g.fog();reducePlus(()=>g.readVA(),d=>g.stepSph(e,d));}
// 紅綠：紅清加負、綠清加正；回答翻轉時停在偏正那一格。
function duo(g,e){let prev='',n=0;while(n++<8){const a=ans(g.askDuo());if(a.includes('差不多'))break;if(a.includes('紅')){if(prev==='green')break;g.stepSph(e,-.25);prev='red';}else{if(prev==='red'){g.stepSph(e,.25);break;}g.stepSph(e,.25);prev='green';}}}
function prefRed(text){const m=String(text).match(/鏡片 1 紅點 (\d+)°/);if(!m)return null;const a=ans(text);if(a.includes('差不多'))return null;return a.includes('第一')?+m[1]:(+m[1]+90)%180;}
function jccAxis(g,e){let step=Math.abs(g.lens(e).c)>=1?10:15,last=0,n=0;g.setJccMode('A');while(n++<30){const pr=prefRed(g.askJCC());if(pr===null)break;const dir=Math.sign(sd(g.lens(e).a,pr))||1;if(last&&dir!==last){if(step<=1)break;step=Math.max(1,Math.round(step/2));}last=dir;g.stepAxis(e,dir*step);}}
function jccPower(g,e,st){let last=0,n=0;g.setJccMode('P');while(n++<16){const l=g.lens(e),pr=prefRed(g.askJCC());if(pr===null)break;const more=Math.abs(sd(l.a,pr))<45;const dir=more?-1:1;if(last&&dir!==last){if(dir===1){g.stepCyl(e,.25);compensate(g,e,st,.25);}break;}if(dir===1&&l.c>=0)break;last=dir;g.stepCyl(e,dir*.25);compensate(g,e,st,dir*.25);if(g.lens(e).c===0)break;}}
// 低柱面（<0.75DC）先在 180／45／90／135 四軸搜尋。
function jccSearch(g,e,st){g.initJccFlow(true);let best=null;for(const a of [180,45,90,135]){g.setJccSearchAngle(a);g.phoro.jcc.mode='P';const pr=prefRed(g.askJCC());if(pr!==null&&Math.abs(sd(a,pr))<1){best=a;break;}}g.setJccSearchAngle(null);if(best!==null&&g.lens(e).c===0){g.stepAxis(e,sd(g.lens(e).a,best));g.stepCyl(e,-.25);compensate(g,e,st,-.25);}}
function jcc(g,e){const st={cyl:0};if(Math.abs(g.lens(e).c)<.75){jccSearch(g,e,st);if(g.lens(e).c){jccPower(g,e,st);jccAxis(g,e);jccPower(g,e,st);}}else{jccAxis(g,e);jccPower(g,e,st);jccAxis(g,e);}g.setJccMode('off');}
// 走完 13 步（檢影以中和到病例的檢影終點模擬）。log 收集每步度數。
function monocular(g,log=[]){const L=(t)=>log.push(t);
 for(const e of eyes){const t=g.trueRx(e);g.setActiveEye(e);g.phoro[e]={...g.phoro[e],...t,s:t.s+g.wdD};g.registerSweep(0);g.registerSweep(90);g.record();g.advance();}
 g.subtractWD();g.advance();g.advance();for(const e of eyes)L(`${e} 淨檢影 ${O().fmtRx(g.records[e].net.rx)}`);
 for(const e of eyes){mpmva(g,e);g.record();g.advance();L(`${e} 1st MPMVA ${O().fmtRx(g.lens(e))}`);duo(g,e);g.record();g.advance();L(`${e} 紅綠後 ${O().fmtRx(g.lens(e))}`);jcc(g,e);g.record();g.advance();L(`${e} JCC 後 ${O().fmtRx(g.lens(e))}`);mpmva(g,e);g.record();g.advance();L(`${e} 2nd MPMVA ${O().fmtRx(g.lens(e))} VA ${g.records[e].mp2.va}`);}
 return log;}
function balance(g,log=[]){const L=(t)=>log.push(t),m=g.balanceMethodFor();g.startBalance(m);L(g.message);g.balOpen();L(g.message);
 if(m==='vpd'){g.balCheck07();L(g.message);g.balPlacePrism();g.balAskTwo();L(g.message);let n=0;while(n++<6){g.balCompare();L(g.message);const a=g.balance.answers.at(-1);if(a.ans==='equal')break;const h=g.balance.hint;if(h.includes('度數不動'))break;if(h.includes('退回上一步')){const prev=g.balance.answers.at(-2);if(prev)g.balStep(a.eye,-.25);break;}if(h.includes('−0.25D')){const o=a.eye==='OD'?'OS':'OD';g.balStep(o,-.25);}else g.balStep(a.eye,.25);}g.balRecord();g.balRemovePrism();}
 else{g.balPlacePrism();g.balAskTwo();L(g.message);const fix=pos=>{let n=0,prev='';while(n++<6){g.balAskRG(pos);L(g.message);const a=g.balance.answers.at(-1);if(a.ans==='equal')return;if(prev&&prev!==a.ans){g.balStep(a.eye,a.ans==='red'?-.25:.25);g.balAskRG(pos);return;}prev=a.ans;g.balStep(a.eye,a.ans==='red'?-.25:.25);}};fix('bottom');fix('top');fix('bottom');g.balRecord();}
 L(g.message);if(m==='pdd')g.ouFog();reducePlus(()=>g.ouReadVA(),d=>g.ouStep(d));g.ouRecord();L(g.message);return {method:m,log};}
globalThis.CaseBot={monocular,balance,mpmva,duo,jcc};
})();

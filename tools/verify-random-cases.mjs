// 2026-12-08 隨機病例驗證：兩種雙眼平衡比例、檢影偏差範圍、靠 MPMVA／紅綠／JCC 修正回最終處方、舊存檔讀取。
// 用法：node tools/verify-random-cases.mjs [統計 Markdown 輸出路徑] [抽樣數，預設 20]
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'..');
function context(modelSource){const ctx={console,Date,Math,setTimeout,clearTimeout,performance};ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
 for(const f of ['assets/legacy-instruments.js','refraction-model.js','practice-assist-model.js','prism-balance-model.js']){const src=f==='refraction-model.js'&&modelSource?modelSource:fs.readFileSync(path.join(root,'docs/modes',f),'utf8');vm.runInContext(src,ctx,{filename:f});}
 vm.runInContext(fs.readFileSync(path.join(root,'tools/case-bot.js'),'utf8'),ctx,{filename:'case-bot.js'});return ctx;}
const ctx=context(),{Practice,randomCase}=ctx.RefractionPractice,O=ctx.ClinicLegacy,Bot=ctx.CaseBot,eyes=['OD','OS'];
let checks=0;const check=(v,s)=>{assert.ok(v,s);checks++;};
const fmt=r=>O.fmtRx(r),sign=x=>(x>0?'+':x<0?'−':'±')+Math.abs(x).toFixed(2);
const axDiff=(a,b)=>((b-a)%180+270)%180-90;
function makeCase(seed,variability='realistic'){const rc=randomCase(seed);return new Practice({seed,truth:{OD:rc.OD,OS:rc.OS},bcva:rc.bcva,variability});}
function run(seed,variability){const g=makeCase(seed,variability),expected=Math.abs(g.bcva.OD-g.bcva.OS)<1e-9?'vpd':'pdd';
 const dev=Object.fromEntries(eyes.map(e=>{const t=g.truth[e],r=g.trueRx(e);return [e,{s:r.s-t.s,c:r.c-t.c,a:(t.c&&r.c)?axDiff(t.a,r.a):null}];}));
 const log=Bot.monocular(g);const res=g.result();const mono=res.every(r=>r.pass),exact=eyes.every(e=>{const f=g.records[e].mp2.rx,t=g.truth[e];return f.s===t.s&&f.c===t.c&&(!t.c||Math.abs(axDiff(f.a,t.a))<=2);});
 const bal=Bot.balance(g,log);const ou=Object.fromEntries(eyes.map(e=>[e,g.records[e].ou?.rx]));
 return {seed,bcva:g.bcva,expected,method:bal.method,truth:g.truth,ret:{OD:g.trueRx('OD'),OS:g.trueRx('OS')},dev,final:{OD:g.records.OD.mp2.rx,OS:g.records.OS.mp2.rx},error:res.map(r=>r.error),mono,exact,ou,ouDone:!!g.records.OD.ou,log};}
const inRange=r=>eyes.every(e=>{const d=r.dev[e];return Math.abs(d.s)>=.25-1e-9&&Math.abs(d.s)<=.75+1e-9&&Math.abs(d.c)<=.25+1e-9&&(d.a===null||Math.abs(d.a)<=10)&&(d.c!==0||(d.a!==null&&d.a!==0))&&!(d.s===0&&d.c===0&&!d.a);});
// 1) 抽樣（模擬「隨機雙眼數值」：種子由固定序列產生，可重現）
const N=+(process.argv[3]||20),seeds=[];let x=20261208;for(let i=0;i<N;i++){x=(Math.imul(x,1103515245)+12345)>>>0;seeds.push(x%99999999+1);}
const sample=seeds.map(s=>run(s,'realistic'));
for(const r of sample){check(r.method===r.expected,`seed ${r.seed} balance method follows BCVA`);check(inRange(r),`seed ${r.seed} retinoscopy deviation in range`);check(r.mono,`seed ${r.seed} MPMVA/duo/JCC reach final Rx (power-vector error ≤ 0.26D)`);check(r.ouDone,`seed ${r.seed} binocular balance and OU MPMVA recorded`);check(eyes.every(e=>r.ou[e]&&Math.abs(r.ou[e].s-r.final[e].s)<=.25+1e-9&&r.ou[e].c===r.final[e].c),`seed ${r.seed} OU MPMVA within 0.25D of the monocular endpoint`);}
const nV=sample.filter(r=>r.method==='vpd').length,nP=sample.filter(r=>r.method==='pdd').length;check(nV>=5&&nP>=5,'both balance methods appear often in the sample');
// 2) 大量：1000 例比例與範圍；challenging 也要能修回
const big=[];for(let s=1;s<=1000;s++)big.push(run(s,'realistic'));const bigV=big.filter(r=>r.method==='vpd').length;
check(bigV>350&&bigV<650,'1000 cases: VPD/PDD roughly balanced');check(big.every(inRange),'1000 cases: every retinoscopy deviation in range');const bigPass=big.filter(r=>r.mono).length,bigExact=big.filter(r=>r.exact).length;check(bigPass>=990,'1000 cases: ≥99% corrected back to final Rx');const bigOU=big.filter(r=>eyes.every(e=>r.ou[e]&&Math.abs(r.ou[e].s-r.final[e].s)<=.25+1e-9)).length;check(bigOU>=990,'1000 cases: OU MPMVA within 0.25D of monocular endpoint');
const hard=[];for(let s=1;s<=300;s++)hard.push(run(s,'challenging'));const hardPass=hard.filter(r=>r.mono).length;check(hardPass>=290,'challenging: ≥ 96.7% corrected back');
const ideal=new Practice({seed:3,truth:{OD:{s:-2,c:-1,a:180},OS:{s:-1,c:0,a:180}},variability:'ideal'});check(eyes.every(e=>JSON.stringify(ideal.trueRx(e))===JSON.stringify(ideal.truth[e])),'ideal variability keeps zero bias');
// 3) BCVA 上限：最佳矯正時 VA 等於 BCVA
for(const r of sample.slice(0,6)){const g=makeCase(r.seed);for(const e of eyes){g.phoro[e]={...g.phoro[e],...g.truth[e]};check(Math.abs(g.acuity(e)-g.bcva[e])<1e-9&&g.vaDetail(e).text===(g.bcva[e]<.1?g.bcva[e].toFixed(2):g.bcva[e].toFixed(1)),`seed ${r.seed} ${e} best VA equals BCVA`);}}
// 4) 舊存檔：用 origin/main 的模型產生存檔，再以新模型讀取
let oldSrc=null;try{oldSrc=execSync('git show 9b0035b:docs/modes/refraction-model.js',{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']});}catch{}
let oldNote='未測（取不到 9b0035b 版模型）';
if(oldSrc){const oc=context(oldSrc),og=new oc.RefractionPractice.Practice({seed:26026,truth:{OD:{s:-2,c:-1,a:180},OS:{s:-1.5,c:-.75,a:90}}});for(const e of eyes){const t=og.trueRx(e);og.setActiveEye(e);og.phoro[e]={...og.phoro[e],...t,s:t.s+og.wdD};og.registerSweep(0);og.registerSweep(90);og.record();og.advance();}og.subtractWD();og.advance();og.advance();og.fog();og.readVA();
 const save=JSON.parse(JSON.stringify(og.serialize()));check(!('bcva' in save.state),'old save has no bcva field');const ng=Practice.restore(save);check(ng.stage===og.stage&&ng.def.phase==='mp1','old save restores at the same step');check(JSON.stringify(ng.trueRx('OD'))===JSON.stringify(og.trueRx('OD'))&&JSON.stringify(ng.records.OD.net)===JSON.stringify(og.records.OD.net),'old save keeps its retinoscopy targets and records');check(ng.vaCap('OD')===1.2&&ng.acuity('OD')===og.acuity('OD'),'old save keeps the old VA curve');
 const back=Practice.restore(JSON.parse(JSON.stringify(ng.serialize())));check(back.stage===ng.stage&&back.bcva===null,'old save survives a second save/restore');oldNote='通過（9b0035b 模型做到 MPMVA 存檔 → 新模型讀回，階段、檢影目標、紀錄、VA 曲線不變）';}
const ng2=makeCase(seeds[0]),round=Practice.restore(JSON.parse(JSON.stringify(ng2.serialize())));check(JSON.stringify(round.bcva)===JSON.stringify(ng2.bcva),'new save keeps BCVA');
// 輸出
const out=process.argv[2];
if(out){const L=[];L.push('# 隨機病例統計（2D 驗光，feat/cases）','',`產生：${new Date().toLocaleString('zh-TW')}；工具 \`node tools/verify-random-cases.mjs\`（考生機器人只依病患回答調鏡，不讀答案）。`,'',
 `## 20 例抽樣（自然差異 realistic）`,'',`- 雙眼平衡：垂直稜鏡分離法（VA 相同）${nV} 例；紅綠視標稜鏡分離法（VA 不同）${nP} 例。方法與 2nd MPMVA VA 判定一致：${sample.filter(r=>r.method===r.expected).length}/${N}。`,
 `- 檢影偏差在範圍內（球面 ±0.25～0.75D、柱面 ≤0.25D、軸 ≤10°）：${sample.filter(inRange).length}/${N}；檢影＝答案的病例 0。`,`- MPMVA／紅綠／JCC 修回最終處方（功率向量差 ≤0.26D）：${sample.filter(r=>r.mono).length}/${N}；度數完全相同 ${sample.filter(r=>r.exact).length}/${N}。雙眼平衡＋雙眼 MPMVA 完成：${sample.filter(r=>r.ouDone).length}/${N}。`,'',
 '| 種子 | BCVA OD/OS | 平衡法 | 眼 | 最終處方 | 檢影（淨） | 偏差 球/柱/軸 | 2nd MPMVA | 雙眼 MPMVA |','|---|---|---|---|---|---|---|---|---|');
 for(const r of sample)for(const e of eyes){const d=r.dev[e];L.push(`| ${e==='OD'?r.seed:''} | ${e==='OD'?r.bcva.OD.toFixed(1)+'/'+r.bcva.OS.toFixed(1):''} | ${e==='OD'?(r.method==='vpd'?'垂直稜鏡':'紅綠稜鏡'):''} | ${e} | ${fmt(r.truth[e])} | ${fmt(r.ret[e])} | ${sign(d.s)} / ${sign(d.c)} / ${d.a===null?'—':(d.a>0?'+':'')+d.a+'°'} | ${fmt(r.final[e])} | ${r.ou[e]?fmt(r.ou[e]):'—'} |`);}
 L.push('',`## 大量檢查`,'',`- 1000 例 realistic：垂直稜鏡 ${bigV}、紅綠稜鏡 ${1000-bigV}；偏差全部在範圍內 ${big.filter(inRange).length}/1000；修回最終處方 ${bigPass}/1000（度數完全相同 ${bigExact}/1000）；雙眼 MPMVA 與單眼終點差 ≤0.25D ${bigOU}/1000。`,
 `- 300 例 challenging（柱面偏差可到 0.50D、軸 15°）：修回 ${hardPass}/300。ideal 模式維持無偏差（教學選項）。`,`- 舊存檔：${oldNote}。`,'',`共 ${checks} 項斷言通過。`,'',
 '註：雙眼 MPMVA 欄含模型內建的雙眼調節差（0 或 ±0.25D，原有設計），平衡後可與單眼終點差 0.25D。檢影以「中和到病例的檢影終點」模擬，未模擬學生判讀誤差。');
 fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,L.join('\n')+'\n');}
fs.writeFileSync(path.join(root,'.workers/qa/random-cases.json'),JSON.stringify({checks,nV,nP,bigV,bigPass,bigExact,hardPass,sample:sample.map(({log,...r})=>r),failures:big.filter(r=>!r.mono).map(r=>({seed:r.seed,truth:r.truth,final:r.final,error:r.error})).slice(0,20)},null,1));
console.log(`${checks} random-case checks passed: sample VPD ${nV} / PDD ${nP}; 1000 cases VPD ${bigV}, corrected ${bigPass}, exact ${bigExact}; challenging ${hardPass}/300.`);

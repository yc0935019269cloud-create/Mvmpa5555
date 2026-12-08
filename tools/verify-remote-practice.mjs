// 遙控練習模式病患回答的模型檢查（2026-12-08）：30 張圖卡 × 各步驟動作，對照 Documentation/REMOTE_PRACTICE_ANSWERS.md。
// 視標對 → 原回答且計數；視標錯 → 照實描述、不計數、不提到正確圖卡；沒有 remoteAcp 時與原模型逐字相同。
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),ctx={console,Date,Math,setTimeout,clearTimeout};ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
const files=['assets/legacy-instruments.js','refraction-model.js','practice-assist-model.js','prism-balance-model.js','assets/chart-data.js','remote.js'];
for(const f of files)vm.runInContext(fs.readFileSync(path.join(root,'docs/modes',f),'utf8'),ctx,{filename:f});
// Reference copy of the original answers before the practice wrappers are installed.
const {Practice}=ctx.RefractionPractice,eyes=['OD','OS'],P=Practice.prototype,orig={};
for(const k of ['readVA','compareSphere','askDuo','quickDuo','askJCC','balCheck07','balAskTwo','balCompare','balAskRG','ouReadVA','ouCompare','ouAskDuo'])orig[k]=P[k];
vm.runInContext(fs.readFileSync(path.join(root,'docs/modes/remote-practice-model.js'),'utf8'),ctx,{filename:'remote-practice-model.js'});
const M=ctx.RemotePracticeModel,CH=ctx.ACP8_CHARTS;let count=0;const check=(v,s)=>{assert.ok(v,s);count++;};
check(CH.length===30,'30 ACP-8 charts');
const truth={OD:{s:-2,c:-1,a:180},OS:{s:-1.5,c:-.75,a:90}};
function setRx(g,e,t){g.stepSph(e,t.s-g.lens(e).s);g.stepCyl(e,t.c-g.lens(e).c);g.stepAxis(e,t.a-g.lens(e).a);g.stepSph(e,t.s-g.lens(e).s);}
function game(phase,eye='OD'){const g=new Practice({seed:26026,truth,variability:'ideal'});g.stage=ctx.RefractionPractice.stages.findIndex(s=>s.phase===phase&&(!s.eye||s.eye===eye));g.enter();for(const e of eyes)setRx(g,e,truth[e]);return g;}
let acp={chart:1,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};
const attach=g=>{Object.defineProperty(g,'remoteAcp',{value:()=>acp,configurable:true,writable:true,enumerable:false});return g;};
const families=CH.filter(c=>c.family).map(c=>c.id),special=CH.filter(c=>!c.family).map(c=>c.id);
check(families.length===18&&special.length===12,'18 acuity charts + 12 special charts');
check(JSON.stringify(families)===JSON.stringify([1,2,3,5,6,7,19,20,21,22,23,24,25,26,27,28,29,30]),'acuity ids match the table');
const kind=id=>M.view({chart:id,mask:'open',row:0,col:0,rg:false,power:true,lamp:true}).kind;
check([8,11].every(i=>kind(i)==='RG')&&kind(9)==='D'&&kind(4)==='X'&&kind(14)==='F'&&[10,12,13,15,16,17,18].every(i=>kind(i)==='S'),'special chart classes match the table');
check(M.view({chart:5,mask:'open',power:false,lamp:true}).kind==='OFF'&&M.view({chart:5,mask:'open',power:true,lamp:false}).kind==='OFF','lamp / power off → nothing seen');
// --- no remoteAcp: identical to the original model ---
for(const [phase,act] of [['mp1','readVA'],['mp1','compareSphere'],['duo','askDuo'],['jcc','askJCC']]){const a=game(phase),b=game(phase);if(act==='askJCC'){a.setJccInserted(true);b.setJccInserted(true);}a[act]();orig[act].call(b);check(a.message===b.message,'mode off: '+act+' answer unchanged');}
const noLeak=g=>{const s=JSON.stringify(g.serialize());return !s.includes('remoteAcp');};check(noLeak(attach(game('mp1'))),'remoteAcp is not saved');
// --- per chart × action ---
const masks=['open','horizontal','vertical','single'],says=(g,t)=>g.message.includes(t),noHint=g=>!/應該|請換|換成|紅綠視標|點群|遙控|圖卡/.test(g.message.replace(/^.*?病患/,''));
for(const c of CH){const fam=!!c.family;for(const mask of fam?masks:['open'])for(const rg of fam?[false,true]:[false]){acp={chart:c.id,mask,row:fam?c.rows.length-1:0,col:0,rg,power:true,lamp:true};const tag=`chart ${c.id} ${mask}${rg?'+RG':''}`;
 // MPMVA read / compare
 let g=attach(game('mp1'));const r0=g.h.reads;g.readVA();if(fam){check(g.h.reads===r0+1&&says(g,'病患：「'),tag+': VA read counted');}else check(g.h.reads===r0&&says(g,'沒有一行一行的字可以念')&&noHint(g),tag+': VA read describes, not counted');
 g=attach(game('mp1'));g.compareSphere();check(fam?/鏡片 1：.*病患：「/.test(g.message):says(g,'沒有字可以比較')&&g.h.reads===0,tag+': sphere compare');
 // red-green
 g=attach(game('duo'));g.askDuo();const rgOK=c.id===8||c.id===11||(fam&&rg);check(rgOK?g.h.duo===1&&/紅色那邊|綠色那邊|兩邊差不多/.test(g.message):g.h.duo===0&&says(g,'沒有看到紅色和綠色')&&noHint(g),tag+': red-green');
 g=attach(game('duo'));const q=g.quickDuo('OD');check(rgOK?q.answer!==null&&!!g.records.OD.duo:q.answer===null&&!g.records.OD.duo&&g.hist.OD.duo===0,tag+': quick red-green');
 // JCC
 g=attach(game('jcc'));g.setJccInserted(true);g.askJCC();const jOK=c.id===9||(fam&&(mask==='horizontal'||mask==='single'));check(jOK?g.h.jccN===1||says(g,'字太小太糊'):g.h.jccN===0&&(says(g,'不知道要比較什麼')||says(g,'不知道要看哪一個'))&&noHint(g),tag+': JCC');}}
// isolated row that is too small for JCC
acp={chart:7,mask:'horizontal',row:2,col:0,rg:false,power:true,lamp:true};{const g=attach(game('jcc'));g.setJccInserted(true);g.askJCC();check(says(g,'字太小太糊')&&g.h.jccN===0,'JCC on an unreadable 2.0 row: both blurred, not counted');}
// --- reading only the rows on screen ---
{const g=attach(game('mp1'));acp={chart:6,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};g.readVA();check(says(g,'都念得出來')&&says(g,'1.0'),'best-corrected 1.2 eye reads the whole 0.8–1.0 chart, reports smallest line 1.0');
 acp={chart:7,mask:'horizontal',row:1,col:0,rg:false,power:true,lamp:true};g.readVA();check(says(g,'念不出來')&&!says(g,'都念得出來'),'1.5 row is beyond 1.2: not read');
 acp={chart:7,mask:'horizontal',row:0,col:0,rg:false,power:true,lamp:true};g.readVA();check(says(g,'這一行都念得出來')&&says(g,'1.2'),'1.2 row fully read at the endpoint');
 acp={chart:7,mask:'single',row:0,col:2,rg:false,power:true,lamp:true};g.readVA();check(says(g,'念得出來')&&says(g,'這個字'),'single letter answered as one letter');
 g.stepSph('OD',.75);acp={chart:7,mask:'horizontal',row:0,col:0,rg:false,power:true,lamp:true};g.readVA();check(says(g,'念不出來')||says(g,'只念對'),'fogged +0.75: 1.2 row not fully read');
 acp={chart:3,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};g.readVA();check(says(g,'都念得出來')||says(g,'最後全對'),'fogged: big letters still read');
 acp={chart:7,mask:'horizontal',row:0,col:0,rg:false,power:true,lamp:false};g.readVA();check(says(g,'前面一片暗'),'lamp off: sees nothing');}
// compare on a chart whose smallest line is easy under both lenses
{const g=attach(game('mp1'));g.stepSph('OD',.25);acp={chart:3,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};g.compareSphere();check(says(g,'兩片都看得清楚，差不多'),'big letters cannot discriminate 0.25D');
 acp={chart:7,mask:'horizontal',row:0,col:0,rg:false,power:true,lamp:true};g.compareSphere();check(says(g,'第一片比較清楚'),'1.2 row discriminates the +0.25D under-minus');}
// occlusion and block messages still come first
{const g=attach(game('mp1'));g.setOcc('OD',true);acp={chart:9,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};g.readVA();check(says(g,'這隻眼睛被遮住了'),'occluded eye message precedes chart check');}
// --- binocular balance ---
function balance(method){const g=attach(new Practice({seed:26026,truth,variability:'ideal',bcva:method==='vpd'?{OD:1.2,OS:1.2}:{OD:1.2,OS:1}}));for(const e of eyes){setRx(g,e,truth[e]);g.quickMPMVA(e,2);}g.startBalance(method);return g;}
{const g=balance('vpd');g.balOpen();acp={chart:9,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};g.balCheck07();check(!g.balance.checked07&&says(g,'白色圓裡一群黑點'),'VPD 0.7 check on dots: describes, not counted');
 acp={chart:6,mask:'horizontal',row:0,col:0,rg:false,power:true,lamp:true};g.balCheck07();check(!g.balance.checked07&&says(g,'一行字'),'VPD 0.7 check on the 0.8 row: describes, not counted');
 acp={chart:5,mask:'horizontal',row:2,col:0,rg:false,power:true,lamp:true};g.balCheck07();check(g.balance.checked07,'VPD 0.7 row counted');
 g.balPlacePrism();acp={chart:5,mask:'horizontal',row:2,col:0,rg:false,power:true,lamp:false};g.balAskTwo();check(!g.balance.sawTwo&&says(g,'前面一片暗'),'lamp off: cannot see two');
 acp={chart:9,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};g.balAskTwo();check(g.balance.sawTwo&&says(g,'一個在上、一個在下'),'any lit chart doubles under vertical prism');
 acp={chart:5,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};let n=g.balance.answers.length;g.balCompare();check(g.balance.answers.length===n&&says(g,'分不出哪一行是哪一行'),'VPD compare on full chart: not counted');
 acp={chart:8,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};g.balCompare();check(g.balance.answers.length===n&&says(g,'沒有字可以比較'),'VPD compare on red-green: not counted');
 acp={chart:5,mask:'horizontal',row:2,col:0,rg:false,power:true,lamp:true};g.balCompare();check(g.balance.answers.length===n+1,'VPD compare on single row counted');
 g.balRecord();g.balRemovePrism();acp={chart:9,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};const before=g.balance.ouReads;g.ouReadVA();check(g.balance.ouReads===before&&says(g,'病患（雙眼）'),'OU read on dots: not counted');
 acp={chart:7,mask:'horizontal',row:0,col:0,rg:false,power:true,lamp:true};g.ouReadVA();check(g.balance.ouReads===before+1,'OU read counted on acuity row');g.ouCompare();check(says(g,'雙眼鏡片 1'),'OU compare answered');
 acp={chart:7,mask:'horizontal',row:0,col:0,rg:false,power:true,lamp:true};g.ouAskDuo();check(says(g,'沒有看到紅色和綠色'),'OU duo needs red-green');acp={...acp,rg:true};g.ouAskDuo();check(/紅色那邊|綠色那邊|兩邊差不多/.test(g.message),'OU duo on R/G filter answered');}
{const g=balance('pdd');g.balOpen();g.balPlacePrism();acp={chart:8,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};g.balAskTwo();
 acp={chart:7,mask:'horizontal',row:0,col:0,rg:false,power:true,lamp:true};const n=g.balance.answers.length;g.balAskRG('bottom');check(g.balance.answers.length===n&&says(g,'沒有看到紅色和綠色'),'PDD red-green question on letters: not counted');
 acp={chart:8,mask:'open',row:0,col:0,rg:false,power:true,lamp:true};g.balAskRG('bottom');check(g.balance.answers.length===n+1,'PDD on red-green chart counted');
 acp={chart:5,mask:'horizontal',row:1,col:0,rg:true,power:true,lamp:true};g.balAskRG('top');check(g.balance.answers.length===n+2,'PDD on a row with R/G filter counted');}
// --- full 13-step walk + VPD using only charts a student would call ---
{const g=attach(new Practice({seed:26026,truth,variability:'realistic'}));const call=(chart,mask='open',row=0,rg=false)=>{acp={chart,mask,row,col:0,rg,power:true,lamp:true};};
 for(const e of eyes){g.setActiveEye(e);setRx(g,e,{...g.trueRx(e),s:g.trueRx(e).s+g.wdD});g.registerSweep(0);g.registerSweep(90);g.record();g.advance();}
 g.subtractWD();g.advance();g.advance();
 for(const e of eyes){const t=truth[e];call(7,'horizontal',0);g.fog();g.readVA();setRx(g,e,{...g.lens(e),s:t.s});g.readVA();g.record();g.advance();
  call(8);g.askDuo();g.record();g.advance();call(9);g.setJccInserted(true);g.selectJccMode('A');g.askJCC();setRx(g,e,t);g.selectJccMode('P');g.askJCC();g.setJccInserted(false);g.record();g.advance();
  call(7,'horizontal',0);g.fog();g.readVA();setRx(g,e,t);g.readVA();g.record();g.advance();}
 check(g.stage===12&&g.result().every(r=>r.pass),'13 steps finish with remote-called charts and pass the endpoint');}
console.log(`${count} remote-practice checks passed: 30 charts × MPMVA / red-green / JCC, balance VPD/PDD, OU MPMVA, mode-off identity.`);

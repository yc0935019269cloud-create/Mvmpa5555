// Model checks for loose prisms and the binocular balance flow (VPD / PDD) in the 2D refraction mode.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),ctx={console,Date,Math,setTimeout,clearTimeout};ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
for(const f of ['assets/legacy-instruments.js','refraction-model.js','practice-assist-model.js','prism-balance-model.js'])vm.runInContext(fs.readFileSync(path.join(root,'docs/modes',f),'utf8'),ctx,{filename:f});
let count=0;function check(v,s){assert.ok(v,s);count++;}
const {Practice}=ctx.RefractionPractice,eyes=['OD','OS'];
function setRx(g,e,t){g.stepSph(e,t.s-g.lens(e).s);g.stepCyl(e,t.c-g.lens(e).c);g.stepAxis(e,t.a-g.lens(e).a);g.stepSph(e,t.s-g.lens(e).s);}
// --- prisms and image displacement ---
const p=new Practice({seed:11,truth:{OD:{s:-2,c:-1,a:180},OS:{s:-2,c:-1,a:180}}});
for(const e of eyes){const pr=p.prismOf(e);check(pr.v===0&&pr.h===0,e+' starts without loose prism');}
check(!p.hasLoosePrism(),'no prism by default');
for(const [dir,axis,sign] of [['BU','v',1],['BD','v',-1],['BO','h',1],['BI','h',-1]])for(const e of eyes){p.clearPrisms();p.setPrismDir(e,dir,4);check(p.prismOf(e)[axis]===4*sign&&p.prismText(e)==='4Δ '+dir,e+' accepts '+dir);}
p.clearPrisms();p.setPrismDir('OD','BU',3);check(p.prismShift('OD').dy>0&&p.prismShift('OD').dx===0,'BU moves image down (toward apex)');
p.setPrismDir('OS','BD',3);check(p.prismShift('OS').dy<0,'BD moves image up');
p.clearPrisms();p.setPrismDir('OD','BO',6);p.setPrismDir('OS','BO',6);check(p.prismShift('OD').dx<0&&p.prismShift('OS').dx>0,'BO moves each image nasally');
p.clearPrisms();p.setPrismDir('OD','BI',3);check(p.prismShift('OD').dx>0,'OD BI moves image temporally');
p.setPrismDir('OD','BU',25);check(p.prismOf('OD').v===20,'prism amount is clamped to 20Δ');
// binocular dissociation
p.clearPrisms();p.openBothEyes();p.setPrismDir('OD','BU',3);p.setPrismDir('OS','BD',3);let v=p.viewState();check(v.mode==='diplopia'&&v.vertical&&v.images.length===2,'OD 3BU / OS 3BD dissociates both images');
const o=p.verticalOrder();check(o.top==='OS'&&o.bottom==='OD','right eye image below, left eye image above');
p.clearPrisms();p.setPrismDir('OD','BU',1);p.setPrismDir('OS','BD',1);check(p.viewState().mode==='fused','2Δ total vertical prism stays fused');
p.clearPrisms();p.setPrismDir('OD','BI',5);p.setPrismDir('OS','BI',5);check(p.viewState().mode==='diplopia'&&p.viewState().horizontal,'10Δ total BI exceeds distance divergence');
p.clearPrisms();p.setPrismDir('OD','BU',3);p.setOcc('OS',true);v=p.viewState();check(v.mode==='mono'&&v.images[0].eye==='OD'&&v.images[0].dy>0,'monocular view still shows prism displacement');
p.setOcc('OS',false);p.clearPrisms();
// serialisation
p.setPrismDir('OS','BO',2);const restored=Practice.restore(JSON.parse(JSON.stringify(p.serialize())));check(restored.prismOf('OS').h===2,'loose prism survives save/restore');
const old=p.serialize();delete old.state.phoro.prism;check(Practice.restore(old).prismOf('OD').v===0,'older saves without prism still restore');
// --- balance needs both 2nd MPMVA results ---
function ready(truth,lens,seed=5,variability='realistic'){const g=new Practice({seed,truth,variability});for(const e of eyes)setRx(g,e,lens[e]);g.quickMPMVA('OD',2);g.quickMPMVA('OS',2);return g;}
const early=new Practice({seed:3,truth:{OD:{s:-1,c:0,a:180},OS:{s:-1,c:0,a:180}}});early.startBalance('vpd');check(!early.balance,'balance is refused before both 2nd MPMVA');
// VPD branch (equal VA)
let found=null;for(let seed=1;seed<400&&!found;seed++){const g=ready({OD:{s:-1.75,c:-.5,a:180},OS:{s:-1.75,c:-.5,a:180}},{OD:{s:0,c:-.5,a:180},OS:{s:0,c:-.5,a:180}},seed);if(g.balanceMethodFor()==='vpd'&&(g.binocularBias('OD')||g.binocularBias('OS')))found=g;}
check(found,'a seeded equal-VA case exists with a binocular imbalance');const vpd=found;
vpd.startBalance('pdd');check(!vpd.balance&&/選錯方法/.test(vpd.message),'wrong method is rejected with the reason');
vpd.startBalance('vpd');check(vpd.balance?.method==='vpd','equal VA starts vertical prism dissociation');
const before={OD:vpd.lens('OD').s,OS:vpd.lens('OS').s};vpd.balOpen();check(vpd.lens('OD').s===before.OD+1&&vpd.lens('OS').s===before.OS+1&&eyes.every(e=>vpd.eyeOpen(e)),'both eyes open and fogged +1.00D');
vpd.balCheck07();check(/0\.7/.test(vpd.message)&&vpd.balance.checked07,'0.7 single line is checked');check(/有點模糊/.test(vpd.message),'after +1.00D fog the 0.7 line is blurred but legible');
vpd.balAskTwo();check(!vpd.balance.sawTwo,'without prism the patient sees one line');
vpd.balPlacePrism();check(/請閉上眼睛/.test(vpd.message)&&vpd.prismOf('OD').v===3&&vpd.prismOf('OS').v===-3,'OD 3Δ BU / OS 3Δ BD placed');
vpd.balAskTwo();check(vpd.balance.sawTwo&&/一個在上/.test(vpd.message),'patient confirms two lines');
let guard=0;while(guard++<8){vpd.balCompare();const a=vpd.balance.answers.at(-1);if(a.ans==='equal'||/記錄/.test(vpd.balance.hint))break;const m=vpd.balance.hint.match(/(OD|OS) ([+−])0\.25D/);check(m,'hint names an eye and a step: '+vpd.balance.hint);vpd.balStep(m[1],m[2]==='+'?.25:-.25);}
check(guard<8,'VPD reaches an end point by following the course rule');
const clearEye=vpd.balance.answers[0].eye;check(clearEye&&vpd.balance.answers[0].ans!=='equal','first comparison reports a clearer line');
vpd.balRecord();check(vpd.records.OD.bal&&vpd.records.OS.bal&&vpd.hasLoosePrism(),'VPD records balance before prism removal');
vpd.ouReadVA();check(/移開稜鏡/.test(vpd.message),'OU MPMVA is blocked while prism is in');
vpd.balRemovePrism();check(!vpd.hasLoosePrism(),'prism removed');
const fogVA=vpd.binocularVA();vpd.quickOU();check(vpd.records.OD.ou&&vpd.binocularVA()>=fogVA&&vpd.balance.done,'OU MPMVA recorded with improved VA');
check(vpd.balanceSteps().every(s=>s[1]),'all VPD steps are checked off');
check(vpd.records.OD.ou.rx.s-vpd.records.OD.bal.rx.s===vpd.records.OS.ou.rx.s-vpd.records.OS.bal.rx.s,'OU MPMVA changes both eyes equally');
// rule: same eye +0.50D and still clearer → other eye −0.25D
const r=ready({OD:{s:-1,c:0,a:180},OS:{s:-1,c:0,a:180}},{OD:{s:0,c:0,a:180},OS:{s:0,c:0,a:180}},9,'ideal');r.phoro.OS.s-=.75;r.startBalance('vpd');r.balOpen();r.balPlacePrism();r.balAskTwo();r.balCompare();r.balStep('OS',.25);r.balStep('OS',.25);r.balCompare();check(/改在 OD 給 −0\.25D/.test(r.balance.hint),'after +0.50D on the same eye the hint switches to the other eye −0.25D');
// PDD branch (unequal VA)
const pdd=ready({OD:{s:2,c:0,a:180},OS:{s:2,c:-2,a:90}},{OD:{s:0,c:0,a:180},OS:{s:0,c:0,a:180}},21);
check(pdd.balanceMethodFor()==='pdd','unequal VA selects red-green prism dissociation');pdd.startBalance('vpd');check(!pdd.balance,'VPD is refused when VA differs');
pdd.startBalance('pdd');const s0={OD:pdd.lens('OD').s,OS:pdd.lens('OS').s};pdd.balOpen();check(pdd.lens('OD').s===s0.OD&&pdd.lens('OS').s===s0.OS,'PDD opens both eyes without fog');
pdd.balPlacePrism();pdd.balAskTwo();check(pdd.balance.sawTwo&&/2 個紅綠/.test(pdd.message),'patient sees two red-green targets');
pdd.phoro.OD.s+=.5;pdd.phoro.OS.s-=.5;// introduce an imbalance to work through
for(const pos of ['bottom','top','bottom']){let n=0;while(n++<10){pdd.balAskRG(pos);const a=pdd.balance.answers.at(-1);check(a.eye===(pos==='bottom'?'OD':'OS'),pos+' target belongs to '+(pos==='bottom'?'OD':'OS'));if(a.ans==='equal')break;pdd.balStep(a.eye,a.ans==='red'?-.25:.25);}check(n<10,'PDD '+pos+' reaches equal red-green');}
check(pdd.pddComplete(),'PDD bottom → top → bottom recheck completes');
pdd.balRecord();check(!pdd.hasLoosePrism()&&pdd.records.OS.bal,'PDD removes prism and records');
pdd.ouFog();pdd.quickOU();check(pdd.records.OS.ou&&pdd.balanceSteps().every(s=>s[1]),'PDD OU MPMVA recorded and all steps checked off');
// existing flows are untouched by default
const plain=new Practice({seed:26026,truth:{OD:{s:-2,c:-1,a:180},OS:{s:-1.5,c:-.75,a:90}}});check(!plain.balance&&!plain.hasLoosePrism()&&plain.missing().length>0,'new cases start with no balance or prism state');
// --- patient answers (2026-12-08 answers fix): 1/2 comparison never leads past the endpoint ---
{const {stages}=ctx.RefractionPractice,T={OD:{s:-2,c:-1,a:180},OS:{s:-1.5,c:-.75,a:90}};
 const mono=(stage)=>{const g=new Practice({seed:5,truth:T,variability:'ideal'});g.stage=stages.findIndex(s=>s.id===stage);g.enter();return g;};
 let g=mono('OD.mp2');setRx(g,'OD',T.OD);g.compareSphere();check(/鏡片 1：−2\.25.*鏡片 2：−2\.00/.test(g.message),'monocular compare: lens 1 = 0.25D more minus, lens 2 = current');
 check(/第一片變黑、變小/.test(g.message),'at the monocular endpoint the more-minus lens is darker/smaller (keep current)');
 setRx(g,'OD',{...T.OD,s:-1.75});g.compareSphere();check(/第一片比較清楚/.test(g.message),'0.25D under-minus: the more-minus lens 1 is clearer');
 setRx(g,'OD',{...T.OD,s:1});g.compareSphere();check(!/變黑/.test(g.message)&&/看不太清楚/.test(g.message),'heavy fog never reports darker/smaller');
 setRx(g,'OD',T.OD);const clear=g.acuity();g.setJccMode('A');check(g.acuity()<clear,'a JCC left in front of the eye lowers VA');g.setJccMode('off');
 g=mono('OD.jcc');setRx(g,'OD',{s:-1,c:-1,a:175});g.setJccMode('A');check(/都很模糊/.test(g.askJCC())&&g.hist.OD.jccA===0,'JCC while fogged ≥0.75D: patient cannot judge, comparison not counted');
 const ou=new Practice({seed:9,truth:T,variability:'ideal',bcva:{OD:1.2,OS:1.2}});for(const e of eyes){setRx(ou,e,T[e]);ou.phoro.occ[e]=false;ou.phoro[e].aux='O';}
 ou.ouCompare();check(/各 −0\.25D/.test(ou.message)&&/第一片變黑、變小/.test(ou.message),'OU compare at the endpoint: more-minus lens darker/smaller');
 ou.ouStep(.25);ou.ouCompare();check(/第一片比較清楚/.test(ou.message),'OU compare 0.25D plus of endpoint: more-minus lens clearer');ou.ouStep(-.25);
 ou.ouAskDuo();check(/差不多/.test(ou.message),'OU red-green at the endpoint is equal');ou.ouStep(.5);ou.ouAskDuo();check(/紅色/.test(ou.message),'OU red-green with excess plus: red clearer');ou.ouStep(-.5);
 ou.setPrism('OD','v',3);ou.ouAskDuo();check(/移開稜鏡/.test(ou.message),'OU red-green blocked while prism is in');ou.clearPrisms();
 const b=new Practice({seed:9,truth:T,variability:'ideal',bcva:{OD:1.2,OS:1.2}});for(const e of eyes){setRx(b,e,T[e]);b.records[e].mp2={rx:b.lens(e),va:b.acuity(e)};}b.startBalance('vpd');b.balOpen();
 b.setPrism('OD','h',10);b.setPrism('OS','h',10);b.balAskTwo();check(/一左一右/.test(b.message)&&!b.balance.sawTwo,'horizontal diplopia is reported as side by side, not two rows');b.clearPrisms();
 b.balPlacePrism();b.setOcc('OD',true);b.setOcc('OS',true);b.balAskTwo();check(/看不到/.test(b.message)&&!b.balance.sawTwo,'both eyes occluded: patient sees nothing');}
console.log(`${count} prism/balance checks passed.`);

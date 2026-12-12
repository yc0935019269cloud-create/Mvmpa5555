// 手機期末考紀錄單：VA／度數解析與對答案規則檢查（2026-12-12）。node tools/verify-phone-sheet.mjs
import {createRequire} from 'module';const require=createRequire(import.meta.url);const M=require('../docs/modes/phone-sheet-model.js');
let n=0,f=0;const t=(name,cond)=>{n++;if(!cond){f++;console.log('FAIL',name);}};const near=(a,b)=>Math.abs(a-b)<1e-9;
const va=s=>M.parseVA(s);
t('1.0',va('1.0').ok&&near(va('1.0').logMAR,0));t('1.0+2',va('1.0+2').n===2&&near(va('1.0+2').logMAR,-.04));t('1.0-2',va('1.0-2').n===-2&&near(va('1.0-2').logMAR,.04));
t('0.8',near(va('0.8').dec,.8));t('20/20',near(va('20/20').dec,1));t('20/25+1',near(va('20/25+1').dec,.8)&&va('20/25+1').n===1);t('fullwidth',va('１．０＋２').n===2);t('minus sign −',va('1.0−2').n===-2);
t('reject 10',!!va('10').error);t('reject text',!!va('abc').error);t('empty',va('').empty);
t('1.0+2 vs 1.0 ok',M.compareVA('1.0+2',1).state==='ok'&&M.compareVA('1.0+2',1).d===2);t('0.9 vs 1.0 ok',M.compareVA('0.9',1).state==='ok');t('0.8 vs 1.0 near',M.compareVA('0.8',1).state==='near');t('0.6 vs 1.0 bad',M.compareVA('0.6',1).state==='bad');
const rx=(s,c,a)=>M.parseRx({s,c,a});
t('PL DS',rx('PL','DS').ok&&rx('PL','DS').rx.s===0&&rx('PL','DS').rx.c===0);t('plus cyl transposed',(()=>{const r=rx('-2','+1','90').rx;return r.s===-1&&r.c===-1&&r.a===180;})());
t('cyl needs axis',!!rx('-2','-1','').error);t('unsigned noted',rx('2','','').notes.length===1);t('axis 0 -> 180',rx('-1','-1','0').rx.a===180);t('axis 181 bad',!!rx('-1','-1','181').error);
const st={id:'mp2'},ret={id:'net',ret:true};
t('rx within .25 ok',M.compareRx({s:'-2.25',c:'-1',a:'176'},{s:-2,c:-1,a:180},st).state==='ok');t('axis 7deg cyl1 near',M.compareRx({s:'-2',c:'-1',a:'173'},{s:-2,c:-1,a:180},st).state==='near');
t('axis 8deg cyl.5 ok',M.compareRx({s:'-2',c:'-.5',a:'8'},{s:-2,c:-.5,a:180},st).state==='ok');t('sph .75 off bad',M.compareRx({s:'-2.75',c:'-1',a:'180'},{s:-2,c:-1,a:180},st).state==='bad');
t('ret .50 ok',M.compareRx({s:'-1.5',c:'-1',a:'180'},{s:-2,c:-1,a:180},ret).state==='ok');
const key={v:1,wdCm:67,dominant:'OD',ouVA:1.2,eyes:{OD:{net:{rx:{s:-2,c:-1,a:180},va:1},mp1:{rx:{s:-2,c:-1,a:180},va:1.2},jcc:{rx:{s:-2,c:-1,a:180}},mp2:{rx:{s:-2,c:-1,a:180},va:1.2},bal:{rx:{s:-2,c:-1,a:180}},ou:{rx:{s:-2,c:-1,a:180}},gross:{rx:{s:-.5,c:-1,a:180}}},OS:{}}};
const g=M.gradeSheet({cells:{wd:'67',dom:'OS','OD.mp2.s':'-2','OD.mp2.c':'-1','OD.mp2.a':'180','OD.mp2.va':'1.0+2','ou.va':'20/16'}},key);
t('sheet wd ok',g.cells.wd.state==='ok');t('sheet dom bad',g.cells.dom.state==='bad');t('sheet mp2 ok',g.cells['OD.mp2.rx'].state==='ok');t('sheet mp2 va ok',g.cells['OD.mp2.va'].state==='ok');t('ou va 20/16 ok',g.cells['ou.va'].state==='ok');t('blank counted',g.summary.blank>0);t('gross skipped when empty',!g.cells['OD.gross.rx']);
console.log(`${n-f}/${n} passed`);process.exit(f?1:0);

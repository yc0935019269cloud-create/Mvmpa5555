// 手機期末考紀錄單：欄位、VA／度數解析與對答案（2026-12-12）。純函式，瀏覽器與 node 共用（tools/verify-phone-sheet.mjs）。
// 欄位依 Eyeeeeee 期末考「什麼時候要寫紀錄」：RET＋工作距離→度數＋VA、1st MPMVA→度數＋VA、JCC→度數、2nd MPMVA→度數＋最佳 VA、
// 期末另加雙眼平衡度數、OU MPMVA 度數＋VA、主利眼 OD/OS。期末考不記紅綠後度數（「紀錄寫的不是綠色第一片清楚那片」），故不列；
// 檢影 Gross 不在期末紀錄要求內，保留為選填。
(function(root){'use strict';
const STEPS=[
 {id:'gross',title:'檢影 Gross（選填）',rx:true,va:false,ret:true},
 {id:'net',title:'淨檢影（扣工作距離）',rx:true,va:true,ret:true},
 {id:'mp1',title:'1st MPMVA',rx:true,va:true},
 {id:'jcc',title:'JCC',rx:true,va:false},
 {id:'mp2',title:'2nd MPMVA',rx:true,va:true},
 {id:'bal',title:'雙眼平衡',rx:true,va:false},
 {id:'ou',title:'雙眼 MPMVA',rx:true,va:false,ouVA:true}];
const EYES=['OD','OS'];
// 全形與各種負號統一成半形。
const norm=s=>String(s??'').replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)).replace(/[＋]/g,'+').replace(/[－−–—]/g,'-').replace(/[．。]/g,'.').replace(/[／]/g,'/').replace(/\s+/g,'').trim();
const q=v=>Math.round(v*100)/100;
const sign=v=>(v>0?'+':v<0?'-':'')+Math.abs(v).toFixed(2);
// ---------- VA ----------
// 寫法：1.0、0.8、1.0+2、1.0-2、20/20、20/25+1、6/6；小數 1. 或 .8 也可。增減字數 ±1～±9。
// 換算：logMAR = −log10(小數視力) − 0.02 × 字數（每字 0.02 logMAR，一行 5 字 = 0.1）。1.0+2 = 1.0 那行全對再多 2 字，比 1.0 好 2 字；1.0−2 = 1.0 那行錯 2 字。
function parseVA(raw){const s=norm(raw).toLowerCase();if(!s)return {empty:true};
 let m=s.match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)(?:([+-])(\d))?$/),dec,n=0,base;
 if(m){const a=+m[1],b=+m[2];if(!(a>0&&b>0))return {error:'分數視力的分子分母要大於 0'};dec=a/b;base=`${m[1]}/${m[2]}`;}
 else{m=s.match(/^(\d*\.?\d+|\d+\.)(?:([+-])(\d))?$/);if(!m)return {error:'看不懂：VA 可寫 1.0、1.0+2、1.0-2、20/25+1'};dec=+m[1];if(m[1].indexOf('.')<0&&dec>2)return {error:'小數視力要有小數點（例 0.8、1.0），或寫成 20/25'};base=dec.toFixed(dec<.1?2:1);m=[m[0],null,null,m[2],m[3]];}
 if(!(dec>0&&dec<=3))return {error:'小數視力要在 0～3 之間'};
 if(m[3])n=(m[3]==='-'?-1:1)*+m[4];
 const logMAR=-Math.log10(dec)-.02*n;return {ok:true,dec,n,base,logMAR,text:base+(n?(n>0?'+':'-')+Math.abs(n):'')};}
// 參考 VA 是小數（行值）。差幾個字 = (參考 logMAR − 填寫 logMAR) / 0.02；正值 = 填得比參考好。±3 字內 ✓（1.0+2 對 1.0 算對；0.9 對 1.0 約差 2 字也算對），±7 字內 △，再多 ✗。
function compareVA(raw,refDec){const v=parseVA(raw);if(v.empty)return {state:'blank',text:'未填'};if(!v.ok)return {state:'bad',text:v.error};if(!(refDec>0))return {state:'na',text:'無參考值'};
 const d=Math.round((-Math.log10(refDec)-v.logMAR)/.02),ad=Math.abs(d),state=ad<=3?'ok':ad<=7?'near':'bad';
 return {state,d,text:d===0?'與參考相同':`比參考${d>0?'好':'差'} ${ad} 字${ad>=5?`（約 ${(ad/5).toFixed(ad%5?1:0)} 行）`:''}`};}
// ---------- 度數 ----------
// 球面：+1.25、-2、−2.5、PL（平光 = 0）；沒寫正負號視為 +（另外提醒）。柱面：-0.75、DS／空白 = 沒有散光；寫成正柱面會自動換成負柱面比對。軸：1～180（0 視為 180）。
function num(raw,kind){const s=norm(raw).toUpperCase();if(!s)return {empty:true};
 if(kind==='s'&&(s==='PL'||s==='PLANO'||s==='0'||s==='0.00'))return {ok:true,v:0};
 if(kind==='c'&&(s==='DS'||s==='SPH'))return {ok:true,v:0,ds:true};
 const m=s.match(/^([+-]?)(\d*\.?\d+|\d+\.)$/);if(!m)return {error:kind==='a'?'軸要寫 1～180 的整數':'看不懂：度數寫 -2.25、+1.00 或 PL'};
 let v=+m[2];if(m[1]==='-')v=-v;
 if(kind==='a'){if(!Number.isInteger(v)||v<0||v>180)return {error:'軸要寫 0～180 的整數'};return {ok:true,v:v||180};}
 if(Math.abs(v)>25)return {error:'度數超出 ±25D'};
 return {ok:true,v,unsigned:!m[1]&&v!==0,offStep:Math.abs(v*4-Math.round(v*4))>1e-6};}
function parseRx(f){const s=num(f?.s,'s'),c=num(f?.c,'c'),a=num(f?.a,'a');
 if(s.empty&&c.empty&&a.empty)return {empty:true};
 for(const [k,x] of [['球面',s],['柱面',c],['軸',a]])if(x.error)return {error:k+'：'+x.error};
 if(s.empty)return {error:'沒填球面（平光請寫 PL）'};
 let rx={s:s.v,c:c.empty?0:c.v,a:a.empty?180:a.v};const notes=[];
 if(s.unsigned)notes.push('球面沒寫正負號，當成 +');if(s.offStep||c.offStep)notes.push('不是 0.25D 的倍數');
 if(rx.c&&a.empty)return {error:'有柱面就要寫軸'};
 if(rx.c>0){rx={s:q(rx.s+rx.c),c:-rx.c,a:rx.a>90?rx.a-90:rx.a+90};notes.push('正柱面已換算成負柱面');}
 if(!rx.c)rx.a=180;return {ok:true,rx,notes};}
const fmtRx=r=>!r?'—':(r.s===0?'PL':sign(r.s))+(r.c?` ${sign(r.c)} × ${Math.round(r.a)}`:' DS');
const vec=r=>{const t=r.a*Math.PI/90;return {M:r.s+r.c/2,J0:-r.c/2*Math.cos(t),J45:-r.c/2*Math.sin(t)};};
const blur=(a,b)=>{const x=vec(a),y=vec(b);return Math.hypot(x.M-y.M,x.J0-y.J0,x.J45-y.J45);};
// 容差：主覺 ±0.25D ✓、±0.50D △；檢影 ±0.50D ✓、±0.75D △。軸：參考柱面 ≥1.00D 時 ±5°，<1.00D 時 ±10°；△ 為兩倍。參考或填寫柱面為 0 時不比軸。
function tol(step){return step.ret?{d:.5,near:.75}:{d:.25,near:.5};}
function grade(diff,t,near){const a=Math.abs(diff);return a<=t+1e-9?'ok':a<=near+1e-9?'near':'bad';}
function compareRx(f,ref,step,opts={}){const p=parseRx(f);if(p.empty)return {state:'blank',text:'未填'};if(p.error)return {state:'bad',text:p.error};if(!ref)return {state:'na',text:'無參考值'};
 const t=tol(step),r=p.rx,ds=q(r.s-ref.s),dc=q(r.c-ref.c),parts=[];
 const sState=opts.skipS?'na':grade(ds,opts.sTol??t.d,opts.sNear??t.near),cState=grade(dc,t.d,t.near);
 let aState='na',da=null;if(r.c&&ref.c){da=((r.a-ref.a)%180+270)%180-90;const at=Math.abs(ref.c)>=1-1e-9?5:10;aState=grade(da,at,at*2);}
 else if(!r.c&&!ref.c)aState='na';
 parts.push({k:'S',state:sState,text:sState==='na'?'不評':ds?sign(ds)+'D':'✓'});parts.push({k:'C',state:cState,text:dc?sign(dc)+'D':'✓'});parts.push({k:'A',state:aState,text:da===null?'—':da?(da>0?'+':'')+Math.round(da)+'°':'✓'});
 const states=parts.map(x=>x.state).filter(x=>x!=='na'),state=states.includes('bad')?'bad':states.includes('near')?'near':'ok';
 return {state,parts,rx:r,notes:p.notes,blur:q(blur(r,ref)),text:fmtRx(r)};}
// sheet：{v:1,cells:{'OD.net.s':'-2.00',…,'wd':'67','dom':'OD','ou.va':'1.0+2'}}；key：電腦端送來的參考答案。
function grade_sheet(sheet,key){const c=sheet?.cells||{},out={cells:{},summary:{ok:0,near:0,bad:0,blank:0}},add=(id,r)=>{out.cells[id]=r;if(out.summary[r.state]!==undefined)out.summary[r.state]++;};
 if(!key)return out;
 {const v=norm(c.wd);if(!v)add('wd',{state:'blank',text:'未填'});else{const cm=+v.replace(/cm$/i,'');add('wd',Number.isFinite(cm)&&cm>0?{state:Math.abs(cm-key.wdCm)<.5?'ok':'bad',text:Math.abs(cm-key.wdCm)<.5?'對':`參考 ${key.wdCm} cm`}:{state:'bad',text:'寫公分數字，例 67'});}}
 for(const step of STEPS)for(const e of EYES){const ref=key.eyes?.[e]?.[step.id],f={s:c[`${e}.${step.id}.s`],c:c[`${e}.${step.id}.c`],a:c[`${e}.${step.id}.a`]};
  // JCC 欄：柱面／軸對參考終點；球面照 JCC 前（1st MPMVA）參考，容差放寬到 ±0.50D（JCC 不自動補球面）。
  const opts=step.id==='jcc'?{sTol:.5,sNear:.75}:{};
  if(step.id!=='gross'||[f.s,f.c,f.a].some(x=>norm(x)))add(`${e}.${step.id}.rx`,compareRx(f,ref?.rx,step,opts));
  if(step.va)add(`${e}.${step.id}.va`,compareVA(c[`${e}.${step.id}.va`],ref?.va));}
 add('ou.va',compareVA(c['ou.va'],key.ouVA));
 {const d=norm(c.dom).toUpperCase();add('dom',!d?{state:'blank',text:'未填'}:d===key.dominant?{state:'ok',text:'對'}:{state:'bad',text:'參考 '+key.dominant});}
 return out;}
const api={STEPS,EYES,norm,parseVA,compareVA,parseRx,compareRx,fmtRx,gradeSheet:grade_sheet,blur};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PhoneSheetModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);

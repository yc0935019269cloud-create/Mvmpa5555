// Loose prisms (BU/BD/BI/BO per eye) and binocular balance after both 2nd MPMVA results.
// Flow follows the course final-exam sheet: equal VA → vertical prism dissociation (VPD),
// unequal VA → red-green prism dissociation (PDD), then remove prism and do OU MPMVA.
(()=>{'use strict';const {Practice}=RefractionPractice,O=ClinicLegacy,eyes=['OD','OS'],P=Practice.prototype;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),q=x=>Math.round(x*4)/4,half=x=>Math.round(x*2)/2;
const other=e=>e==='OD'?'OS':'OD',name=e=>e==='OD'?'右眼':'左眼';
const PX_PER_PRISM=10,VERT_FUSION=3,BI_BREAK=8,BO_BREAK=20;
function rng(seed){let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
// ---------- prisms ----------
// v > 0 = base up, v < 0 = base down; h > 0 = base out, h < 0 = base in (prism diopters).
P.prismOf=function(e){const p=this.phoro.prism??={OD:{v:0,h:0},OS:{v:0,h:0}};return p[e]??={v:0,h:0};};
P.setPrism=function(e,axis,signed){if(!eyes.includes(e)||!['v','h'].includes(axis)||!Number.isFinite(signed))return;this.prismOf(e)[axis]=clamp(half(signed),-20,20);this.emit();};
P.setPrismDir=function(e,dir,amount){const axis=['BU','BD'].includes(dir)?'v':['BI','BO'].includes(dir)?'h':null;if(!axis)return;this.setPrism(e,axis,(['BU','BO'].includes(dir)?1:-1)*Math.abs(amount));};
P.clearPrisms=function(){for(const e of eyes){const p=this.prismOf(e);p.v=0;p.h=0;}this.emit();};
P.hasLoosePrism=function(e){const es=e?[e]:eyes;return es.some(x=>{const p=this.prismOf(x);return !!(p.v||p.h);});};
// The 2D auxiliary dial has no prism positions (O/OC/PH/RG/+.12), so only loose prisms count.
P.totalPrism=function(e){const p=this.prismOf(e);return {v:p.v,h:p.h};};
P.prismText=function(e){const p=this.prismOf(e),t=[];if(p.v)t.push(Math.abs(p.v)+'Δ '+(p.v>0?'BU':'BD'));if(p.h)t.push(Math.abs(p.h)+'Δ '+(p.h>0?'BO':'BI'));return t.join(' · ')||'無';};
// Image moves toward the prism apex. Patient's view: +x right, +y down; OD nasal side is on the left.
P.prismShift=function(e){const t=this.totalPrism(e);return {dx:(e==='OD'?-1:1)*t.h*PX_PER_PRISM,dy:t.v*PX_PER_PRISM};};
P.eyeOpen=function(e){return this.phoro.aperture&&!this.phoro.occ[e]&&this.phoro[e].aux!=='OC';};
P.viewState=function(){const open=eyes.filter(e=>this.eyeOpen(e)),shift=e=>({eye:e,...this.prismShift(e)});if(open.length<2)return {mode:open.length?'mono':'none',images:open.map(shift)};
 const a=this.totalPrism('OD'),b=this.totalPrism('OS'),dv=a.v-b.v,bo=a.h+b.h,vert=Math.abs(dv)>=VERT_FUSION,horiz=bo>=BO_BREAK||bo<=-BI_BREAK;
 if(vert||horiz)return {mode:'diplopia',vertical:vert,horizontal:horiz,images:eyes.map(shift)};const s=eyes.map(shift);return {mode:'fused',images:[{eye:'OU',dx:(s[0].dx+s[1].dx)/2,dy:(s[0].dy+s[1].dy)/2}]};};
// Which eye's image is on top / bottom in a vertical dissociation.
P.verticalOrder=function(){const v=this.viewState();if(v.mode!=='diplopia'||!v.vertical)return null;const [a,b]=v.images;return a.dy<b.dy?{top:a.eye,bottom:b.eye}:{top:b.eye,bottom:a.eye};};
// ---------- binocular patient model ----------
// Teaching approximation: under binocular viewing each eye may hold a small accommodative
// difference from its monocular endpoint (seeded, 0 or ±0.25D), so balance has something to find.
P.binocularBias=function(e){if(!this.balanceBiasCache){const u=rng(this.seed*31+977),b={OD:0,OS:0};if(this.variability!=='ideal'&&u()<.65){b[u()<.5?'OD':'OS']=u()<.5?.25:-.25;}this.balanceBiasCache=b;}return this.balanceBiasCache[e];};
P.binocularResidual=function(e,lens=this.lens(e)){const r=O.subVec(this.effective(e,lens),O.toVec(this.truth[e]));return {...r,M:r.M-this.binocularBias(e)};};
P.binocularBlur=function(e,lens=this.lens(e)){const r=this.binocularResidual(e,lens);return Math.hypot(r.M<0?r.M*.1:r.M,r.J0,r.J45);};
P.binocularEyeVA=function(e,lens=this.lens(e)){return this.vaCap(e)*Math.pow(10,-Math.max(0,this.binocularBlur(e,lens)-.08)*.65);};
const rows=[.05,.1,.2,.3,.4,.5,.6,.7,.8,.9,1,1.2],row=v=>rows.filter(x=>x<=v+1e-6).at(-1)||.05,fmt=v=>v<.1?v.toFixed(2):v.toFixed(1);
P.binocularVA=function(lensOD=this.lens('OD'),lensOS=this.lens('OS')){return row(Math.max(this.binocularEyeVA('OD',lensOD),this.binocularEyeVA('OS',lensOS)));};
P.dominantEye=function(){if(!this.dominant){const u=rng(this.seed*13+71);this.dominant=u()<.7?'OD':'OS';}return this.dominant;};
// ---------- balance flow ----------
const vaOf=r=>r?(Number.isFinite(r.va)?r.va:0):null,vaTextOf=r=>r?(r.vaText||fmt(r.va)):'—';
P.balanceReady=function(){return eyes.every(e=>this.records[e].mp2);};
P.balanceMethodFor=function(){if(!this.balanceReady())return null;return Math.abs(vaOf(this.records.OD.mp2)-vaOf(this.records.OS.mp2))<.001?'vpd':'pdd';};
P.balanceIntro=function(){if(!this.balanceReady())return '完成雙眼第二次 MPMVA 後才能做雙眼平衡。';const m=this.balanceMethodFor();return `2nd MPMVA：OD VA ${vaTextOf(this.records.OD.mp2)}、OS VA ${vaTextOf(this.records.OS.mp2)} → 視力${m==='vpd'?'相等，用垂直稜鏡分離法':'不相等，用紅綠視標稜鏡分離法'}。`;};
P.startBalance=function(method){if(!['vpd','pdd'].includes(method))return;if(!this.balanceReady())return this.say('請先完成雙眼第二次 MPMVA（逐步流程或左側「雙眼第二次 MPMVA 完」）。');const right=this.balanceMethodFor();
 if(method!==right){this.balanceWarn=(this.balanceWarn||0)+1;return this.say(`選錯方法：${this.balanceIntro()}`);}
 this.phoro.jcc={...this.phoro.jcc,mode:'off',pos:1};this.balance={method,start:{OD:{...this.lens('OD')},OS:{...this.lens('OS')}},base:null,opened:false,checked07:false,sawTwo:false,answers:[],recorded:false,removed:false,ouFogged:false,ouReads:0,done:false,hint:''};
 for(const e of eyes)delete this.records[e].bal,delete this.records[e].ou;this.dominantEye();
 return this.say('驗光師：「我要平衡您兩隻眼睛的調節。」'+(method==='vpd'?'（垂直稜鏡分離法）':'（紅綠視標稜鏡分離法）'));};
P.cancelBalance=function(){this.balance=null;this.say('已離開雙眼平衡。稜鏡與鏡片維持目前位置。');};
P.openBothEyes=function(){for(const e of eyes){this.phoro.occ[e]=false;if(this.phoro[e].aux==='OC'||this.phoro[e].aux==='PH'||this.phoro[e].aux==='RG')this.phoro[e].aux='O';}this.phoro.aperture=true;};
P.balOpen=function(){const B=this.balance;if(!B)return;this.openBothEyes();if(B.method==='vpd'){if(B.opened)return this.say('已經霧視過；再加會過度霧視。');for(const e of eyes)this.phoro[e].s=clamp(q(this.phoro[e].s+1),-20,20);B.opened=true;B.base={OD:this.lens('OD').s,OS:this.lens('OS').s};return this.say('驗光師：「請兩眼都張開。」雙眼打開，兩眼各加 +1.00D 霧視。');}
 B.opened=true;B.base={OD:this.lens('OD').s,OS:this.lens('OS').s};return this.say('驗光師：「請兩眼都張開，看紅綠視標。」雙眼打開、不霧視，給最佳視力上一行大小的紅綠視標。');};
// The same "open both eyes (+1.00D fog for VPD)" done by hand on the instrument drawing counts as balOpen.
P.balanceAutoOpen=function(){const B=this.balance;if(!B||B.opened)return false;if(!this.phoro.aperture||!eyes.every(e=>!this.phoro.occ[e]&&!['OC','PH','RG'].includes(this.phoro[e].aux)))return false;
 if(B.method==='vpd'&&!eyes.every(e=>this.lens(e).s>=B.start[e].s+1-1e-6))return false;B.opened=true;B.base={OD:this.lens('OD').s,OS:this.lens('OS').s};
 this.say(B.method==='vpd'?'已在儀器上雙眼打開並各加 +1.00D 霧視。':'已在儀器上雙眼打開。');return true;};
P.balCheck07=function(){const B=this.balance;if(!B||B.method!=='vpd')return;if(!B.opened)return this.say('請先雙眼打開並加 +1.00D 霧視。');const open=eyes.filter(e=>this.eyeOpen(e));if(!open.length)return this.say('驗光師：「看得到 0.7 這一行嗎？」病患：「兩眼都被遮住，什麼都看不到。」');
 // Only eyes that are actually open contribute (an occluded unfogged eye must not make the line "very clear").
 B.checked07=true;const v=Math.max(...open.map(e=>this.binocularEyeVA(e)));
 // The shared VA curve puts +1.00D fog near 0.3; the course expects the 0.7 line to be blurred but still
 // legible at that fog, so legibility of this one line is judged from ~0.25 upward.
 return this.say('驗光師：「看得到 0.7 這一行嗎？」病患：「'+(v>=.7?'很清楚。':v>=.25?'有點模糊，但還認得出來。':'太模糊了，看不出來。')+'」');};
P.balPlacePrism=function(){const B=this.balance;this.setPrism('OD','v',3);this.setPrism('OS','v',-3);this.prismOf('OD').h=0;this.prismOf('OS').h=0;if(B)B.sawTwo=false;return this.say('驗光師：「請閉上眼睛。」右眼放 3Δ BU、左眼放 3Δ BD。');};
P.balPrismPlaced=function(){const a=this.prismOf('OD'),b=this.prismOf('OS');return a.v>0&&b.v<0;};
P.balAskTwo=function(){const B=this.balance;if(!B)return;const v=this.viewState(),q=B.method==='vpd'?'驗光師：「請睜開眼睛，是否看到兩行視標？」':'驗光師：「請睜開眼睛，是否看到 2 個紅綠視標？」';
 if(v.mode==='diplopia'&&v.vertical){B.sawTwo=true;return this.say(q+'病患：「'+(v.horizontal?'有兩個，一個在上、一個在下，但也左右錯開。':'有，一個在上、一個在下。')+'」');}
 if(v.mode==='diplopia')return this.say(q+'病患：「看到兩個，但是一左一右，不是上下。」');
 if(v.mode==='none')return this.say(q+'病患：「兩眼都被遮住，什麼都看不到。」');
 return this.say(q+'病患：「只看到一個。」');};
const clarityAnswer=d=>Math.abs(d)<.12?'equal':d<0?'first':'second';
P.balCompare=function(){const B=this.balance;if(!B||B.method!=='vpd')return;const o=this.verticalOrder();if(!B.sawTwo||!o)return this.say('先確認病患看到上下兩行（雙眼打開、放垂直稜鏡）。');
 const d=this.binocularBlur(o.top)-this.binocularBlur(o.bottom),a=clarityAnswer(d),ans=a==='equal'?'equal':a==='first'?'top':'bottom',clear=ans==='top'?o.top:ans==='bottom'?o.bottom:null;
 B.answers.push({kind:'vpd',ans,eye:clear,rx:{OD:this.lens('OD').s,OS:this.lens('OS').s}});B.hint=this.vpdHint();
 return this.say('驗光師：「上面那行和下面那行，哪一行比較清楚，還是一樣？」病患：「'+(ans==='equal'?'差不多一樣清楚。':ans==='top'?'上面比較清楚。':'下面比較清楚。')+'」');};
// Course rule: clearer eye +0.25D; same eye already +0.50D and still clearer → other eye −0.25D;
// cannot equalise → keep the dominant eye slightly clearer.
P.vpdHint=function(){const B=this.balance,last=B.answers.at(-1);if(!last)return '';if(last.ans==='equal')return '一樣清楚 → 記錄平衡度數。';const e=last.eye,added=q(this.lens(e).s-B.base[e]),prev=B.answers.at(-2);
 if(prev&&prev.ans!=='equal'&&prev.eye!==e){const dom=this.dominantEye();return dom===e?`回答翻轉、無法一樣清楚：目前較清楚的是主利眼 ${e} → 度數不動，記錄。`:`回答翻轉、無法一樣清楚：退回上一步，讓主利眼 ${dom} 稍微清楚，再記錄。`;}
 if(added>=.5)return `${e} 已加 +0.50D 仍較清楚 → 改在 ${other(e)} 給 −0.25D。`;return `${last.ans==='top'?'上面':'下面'}（${e}）較清楚 → ${e} +0.25D。`;};
P.balAskRG=function(pos){const B=this.balance;if(!B||B.method!=='pdd'||!['top','bottom'].includes(pos))return;const o=this.verticalOrder();if(!B.sawTwo||!o)return this.say('先確認病患看到上下 2 個紅綠視標（雙眼打開、放垂直稜鏡）。');
 const e=o[pos],m=this.binocularResidual(e).M,ans=m>.13?'red':m<-.13?'green':'equal';B.answers.push({kind:'pdd',pos,eye:e,ans,rx:{OD:this.lens('OD').s,OS:this.lens('OS').s}});
 B.hint=ans==='equal'?(pos==='bottom'?(B.answers.some(a=>a.pos==='top'&&a.ans==='equal')?'上下都一樣 → 移開稜鏡、記錄度數。':`下面（${e}）一樣 → 換看上面視標。`):`上面（${e}）一樣 → 回頭確認下面視標仍一樣。`):`${pos==='top'?'上面':'下面'}（${e}）${ans==='red'?'紅較清楚 → '+e+' −0.25D':'綠較清楚 → '+e+' +0.25D'}。`;
 return this.say(`驗光師：「請看${pos==='top'?'上面':'下面'}那個視標，紅色和綠色哪一邊的字比較清楚？」病患：「${ans==='equal'?'兩邊差不多清楚。':ans==='red'?'紅色那邊比較清楚。':'綠色那邊比較清楚。'}」`);};
P.balStep=function(e,d){if(!eyes.includes(e))return;this.phoro[e].s=clamp(q(this.phoro[e].s+d),-20,20);this.say(`${e} ${d>0?'+':'−'}0.25D → ${O.fmtRx(this.lens(e))}`);};
P.pddComplete=function(){const B=this.balance;if(!B)return false;const a=B.answers,last=(pos)=>a.filter(x=>x.pos===pos).at(-1),cur=x=>x&&x.rx.OD===this.lens('OD').s&&x.rx.OS===this.lens('OS').s;const t=last('top'),b=last('bottom');return !!(t&&b&&t.ans==='equal'&&b.ans==='equal'&&cur(t)&&cur(b)&&a.indexOf(b)>a.indexOf(t));};
P.balRecord=function(){const B=this.balance;if(!B)return;if(!B.answers.length)return this.say('先問病患比較清晰度，再記錄平衡度數。');
 if(B.method==='pdd'){this.clearPrisms();B.removed=true;}
 const va=this.binocularVA();for(const e of eyes)this.records[e].bal={rx:this.lens(e),va,vaText:fmt(va),at:Date.now(),method:B.method};B.recorded=true;
 return this.say(`${B.method==='pdd'?'已移開稜鏡。':''}雙眼平衡度數已記錄：OD ${O.fmtRx(this.lens('OD'))}；OS ${O.fmtRx(this.lens('OS'))}。`);};
P.balRemovePrism=function(){const B=this.balance;this.clearPrisms();if(B)B.removed=true;return this.say('已移開雙眼稜鏡。');};
// ---------- OU MPMVA ----------
P.ouStep=function(d){for(const e of eyes)this.phoro[e].s=clamp(q(this.phoro[e].s+d),-20,20);this.say(`雙眼各 ${d>0?'+':'−'}${Math.abs(d).toFixed(2)}D：OD ${O.fmtSph(this.lens('OD').s)}／OS ${O.fmtSph(this.lens('OS').s)}`);};
P.ouFog=function(){const B=this.balance;if(B)B.ouFogged=true;this.openBothEyes();for(const e of eyes)this.phoro[e].s=clamp(q(this.phoro[e].s+.75),-20,20);this.say('雙眼各加 +0.75D 霧視，再逐格減正。');};
P.ouBlocked=function(){if(this.hasLoosePrism())return '請先移開稜鏡，再做雙眼 MPMVA。';if(this.viewState().mode!=='fused')return '請雙眼都打開再做雙眼 MPMVA。';return '';};
P.ouReadVA=function(){const b=this.ouBlocked();if(b)return this.say(b);if(this.balance)this.balance.ouReads++;const v=this.binocularVA();this.say(`病患（雙眼）：目前 VA ${fmt(v)}。`);return v;};
P.ouCompare=function(){const b=this.ouBlocked();if(b)return this.say(b);if(this.balance)this.balance.ouReads++;const L=e=>this.lens(e),sh=(d)=>[{...L('OD'),s:L('OD').s+d},{...L('OS'),s:L('OS').s+d}],l1=sh(-.25),v1=this.binocularVA(...l1),v2=this.binocularVA();
 // Same rule as the monocular compare (2026-12-08 fix): lens 1 = both eyes −0.25D, lens 2 = current.
 const over=eyes.some((e,i)=>this.binocularResidual(e,l1[i]).M< -.1),best=Math.max(...eyes.map(e=>this.vaCap(e)));
 const ans=v1>v2+1e-9?'第一片比較清楚。':v2>v1+1e-9?'第二片比較清楚。':over?'兩片讀到一樣多；第一片變黑、變小，沒有比較清楚。':v2>=best-1e-9?'兩片差不多清楚。':'兩片差不多，都還看不太清楚。';
 return this.say(`雙眼鏡片 1：各 −0.25D；鏡片 2：目前度數。病患：「${ans}」`);};
// OU MPMVA endpoint option on the course sheet: binocular red-green (both eyes open, no prism).
P.ouAskDuo=function(){const b=this.ouBlocked();if(b)return this.say(b);const m=eyes.reduce((t,e)=>t+this.binocularResidual(e).M,0)/2,ans=m>.13?'紅色那邊比較清楚。':m<-.13?'綠色那邊比較清楚。':'兩邊差不多清楚。';return this.say('驗光師：「兩眼一起看，紅色和綠色哪一邊的字比較清楚？」病患：「'+ans+'」');};
P.ouRecord=function(){const b=this.ouBlocked();if(b)return this.say(b);const B=this.balance;if(B&&!B.recorded)return this.say('請先記錄雙眼平衡度數。');const v=this.binocularVA();for(const e of eyes)this.records[e].ou={rx:this.lens(e),va:v,vaText:fmt(v),at:Date.now()};if(B)B.done=true;return this.say(`雙眼 MPMVA 已記錄：OD ${O.fmtRx(this.lens('OD'))}；OS ${O.fmtRx(this.lens('OS'))} · 雙眼 VA ${fmt(v)}。`);};
// Assisted: most plus equal shift for both eyes that keeps the best binocular VA.
P.quickOU=function(){const b=this.ouBlocked();if(b)return this.say(b);const L=e=>this.lens(e);let best=-1,shift=0;for(let i=-16;i<=16;i++){const d=i/4,v=this.binocularVA({...L('OD'),s:L('OD').s+d},{...L('OS'),s:L('OS').s+d});if(v>best+1e-9||(Math.abs(v-best)<1e-9&&d>shift)){best=v;shift=d;}}
 for(const e of eyes)this.phoro[e].s=clamp(q(this.phoro[e].s+shift),-20,20);if(this.balance)this.balance.ouReads=Math.max(this.balance.ouReads,2);return this.ouRecord();};
P.balanceSteps=function(){const B=this.balance;if(!B)return [];const placed=this.balPrismPlaced(),r=!!this.records.OD.bal,ou=!!this.records.OD.ou,last=B.answers.at(-1);
 if(B.method==='vpd')return [['雙眼打開，兩眼 +1.00D 霧視',B.opened],['確認 0.7 單行視標有點模糊但可辨識',B.checked07],['「請閉上眼睛」OD 3Δ BU、OS 3Δ BD',placed||B.removed],['「請睜開眼睛」確認看到兩行',B.sawTwo],['比較上下，較清楚眼 +0.25D 到一樣',!!last&&(last.ans==='equal'||r)],['記錄平衡度數',r],['移開稜鏡',r&&!this.hasLoosePrism()],['雙眼 MPMVA，記錄度數與 VA',ou]];
 const ans=(pos)=>B.answers.some(a=>a.pos===pos&&a.ans==='equal');
 return [['雙眼打開（不霧視），紅綠視標',B.opened],['「請閉上眼睛」OD 3Δ BU、OS 3Δ BD',placed||B.removed],['「請睜開眼睛」確認看到 2 個紅綠視標',B.sawTwo],['下面（右眼）紅綠一樣',ans('bottom')],['上面（左眼）紅綠一樣',ans('top')],['回頭確認下面仍一樣',this.pddComplete()||r],['移開稜鏡、記錄度數',r],['雙眼 MPMVA，記錄度數與 VA',ou]];};
})();

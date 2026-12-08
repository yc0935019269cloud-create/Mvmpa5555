// 遙控練習模式的病患回答（2026-12-08）。只在 game.remoteAcp（不可列舉，不存檔）存在時生效；否則完全走原本的回答。
// 規則與對照表：Documentation/REMOTE_PRACTICE_ANSWERS.md。視標對 → 原光學模型（只讀畫面上有的行）；視標錯 → 照實描述、不算數、不提示答案。
(()=>{'use strict';const {Practice}=RefractionPractice,P=Practice.prototype,eyes=['OD','OS'];
const charts=()=>globalThis.ACP8_CHARTS||[],fmt=v=>Math.round(v*100)%10?v.toFixed(2):v.toFixed(1),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const SPECIAL={4:['X','像時鐘的圓，線條從中間放射出去'],8:['RG','左邊紅、右邊綠，上面有黑色的數字和圓圈'],9:['D','白色圓裡一群黑點'],10:['S','圓框裡三行字母'],11:['RG','紅色和綠色的方塊，上面有數字'],12:['S','圓裡一個方框，中間一個小圈'],13:['S','圓裡一個方框，中間一個小圈'],14:['F','黑底中間一個白點'],15:['S','一個十字'],16:['S','十字中間一個小圈'],17:['S','上下兩組直線，中間一個白點'],18:['S','一個紅色菱形、兩個綠色十字和一個白點']};
const MASK_DESC={open:'一整張大小不同的字',horizontal:'一行字',vertical:'一直排的字',single:'一個字'};
// What the patient is looking at. acp = {chart,mask,row,col,rg,power,lamp} from the ACP-8 model.
function view(acp){if(!acp)return null;const c=charts().find(x=>x.id===acp.chart);if(!acp.power||!acp.lamp||!c)return {kind:'OFF',desc:'',rows:[],rg:false};
 if(c.family){const mask=acp.mask||'open',isolated=mask==='horizontal'||mask==='single',rows=isolated?[c.rows[acp.row]]:c.rows.slice(),counts=isolated?[c.counts[acp.row]]:c.counts.slice();const isE=c.family==='E';return {kind:'A',id:c.id,family:c.family,mask,rows,counts,rg:!!acp.rg,isolated,desc:(acp.rg?'左紅右綠底上的':'')+(isE?MASK_DESC[mask].replace(/字$/,' E 字'):MASK_DESC[mask])};}
 const s=SPECIAL[c.id]||['S',c.name];return {kind:s[0],id:c.id,mask:'open',rows:[],rg:s[0]==='RG',isolated:false,desc:s[1]};}
const isRG=v=>v.kind==='RG'||(v.kind==='A'&&v.rg);
// Read only the rows on screen. c = continuous VA (decimal). Partial letters follow vaDetail (0.02 logMAR per letter).
function readRows(v,c){const rows=[...v.rows].sort((a,b)=>a-b);let last=null,next=null;for(const r of rows){if(r<=c+.015)last=r;else{next=r;break;}}
 const letters=next===null||v.mask==='single'||v.mask==='vertical'?1:(v.counts?.[v.rows.indexOf(next)]||5),n=letters>1?clamp(Math.round((5-Math.log10(next/c)/.02)*letters/5),0,letters-1):0,all=next===null,none=last===null&&!n;
 const score=(last===null?0:rows.indexOf(last)+1)*10+n;let text;
 if(none)text=v.mask==='single'?'病患：「這個字太模糊，念不出來。」':'病患：「字太模糊，都念不出來。」';
 else if(all)text=v.mask==='single'?`病患：「念得出來。」這個字（${fmt(last)}）對。`:rows.length===1?`病患：「這一行都念得出來。」${fmt(last)} 全對。`:`病患：「都念得出來。」畫面最小一行 ${fmt(last)} 全對。`;
 else if(last===null)text=rows.length>1?`病患：「${fmt(next)} 那行只念對 ${n} 個。」`:`病患：「這一行只念對 ${n} 個。」`;
 else text=n?`病患：「${fmt(next)} 那行只念對 ${n} 個。」最後全對一行 ${fmt(last)}。`:`病患：「${fmt(next)} 那行念不出來。」最後全對一行 ${fmt(last)}。`;
 // E 字視標（2026-12-08）：受測者是指出開口方向，不是念字；只換措辭，判讀與計分不變。
 if(v.family==='E')text=text.replace(/都念得出來/g,'方向都看得出來').replace(/念得出來/g,'看得出方向').replace(/念不出來/g,'看不出方向').replace(/只念對/g,'只看對').replace(/這個字/g,'這個 E').replace(/字太模糊/g,'E 太模糊');
 return {last,next,n,all,none,score,text,va:last||0};}
// Clarity of the smallest optotype on screen (used when 0.7 is not on screen in the VPD check).
function clarity(v,c){const r=Math.max(...v.rows);return c>=r?'很清楚':c>=r*.357?'有點模糊，但還認得出來':'太模糊了，看不出來';}
// Same wording rules as compareSphere / ouCompare, judged on the rows that are on screen.
function compareAnswer(v,c1,c2,over,best){const a=readRows(v,c1),b=readRows(v,c2);if(a.score>b.score)return '第一片比較清楚。';if(b.score>a.score)return '第二片比較清楚。';
 if(over)return '兩片讀到一樣多；第一片變黑、變小，沒有多看清楚。';if(a.all&&b.all)return '兩片都看得清楚，差不多。';if(a.none&&b.none)return '兩片都看不清楚。';return c2>=best-1e-9?'兩片差不多清楚。':'兩片差不多，都還看不太清楚。';}
const on=g=>typeof g.remoteAcp==='function',seen=g=>view(g.remoteAcp());
const said=(v,tail)=>v.kind==='OFF'?'病患：「前面一片暗，什麼都看不到。」':`病患：「我看到${v.desc}${tail?'，'+tail:''}。」`;
const ph=g=>g.phoro[g.activeEye].aux==='PH';
// ---------- monocular ----------
const readVA0=P.readVA;P.readVA=function(){if(!on(this))return readVA0.call(this);const b=this.block();if(b)return this.say(b);const v=seen(this);if(v.kind!=='A'){this.say(said(v,'沒有一行一行的字可以念'));return 0;}
 this.h.reads++;const r=readRows(v,this.continuousVA(this.activeEye,this.lens(),ph(this)));this.say(r.text+(ph(this)?'（針孔）':''));return r.va;};
const compare0=P.compareSphere;P.compareSphere=function(){if(!on(this))return compare0.call(this);const b=this.block();if(b)return this.say(b);const v=seen(this);if(v.kind!=='A')return this.say(said(v,'沒有字可以比較'));
 const e=this.activeEye,r=this.lens(e),a={...r,s:r.s-.25},bb={...r};this.h.reads++;const ans=compareAnswer(v,this.continuousVA(e,a,ph(this)),this.continuousVA(e,bb,ph(this)),this.residual(e,a).M< -.1,this.vaCap(e));
 return this.say(`鏡片 1：${ClinicLegacy.fmtRx(a)}；鏡片 2：${ClinicLegacy.fmtRx(bb)}。病患：「${ans}」`);};
const duo0=P.askDuo;P.askDuo=function(){if(!on(this))return duo0.call(this);const b=this.block();if(b||this.phoro.jcc.mode!=='off')return duo0.call(this);const v=seen(this);if(!isRG(v))return this.say(said(v,'沒有看到紅色和綠色'));return duo0.call(this);};
const quickDuo0=P.quickDuo;P.quickDuo=function(e){if(!on(this))return quickDuo0.call(this,e);const v=seen(this);if(!isRG(v)){this.beginAssistedPhase(e,'duo');this.say(e+' '+said(v,'沒有看到紅色和綠色'));return {answer:null,greenStreak:this.hist[e].greenStreak||0};}return quickDuo0.call(this,e);};
const jcc0=P.askJCC;P.askJCC=function(){if(!on(this))return jcc0.call(this);const b=this.block('jcc');if(b||this.phoro.jcc.mode==='off')return jcc0.call(this);const v=seen(this);
 if(v.kind==='D')return jcc0.call(this);
 if(v.kind==='A'&&v.isolated){if(readRows(v,this.continuousVA(this.activeEye,this.lens(),false)).none)return this.say('病患：「字太小太糊，兩片都看不清楚。」');return jcc0.call(this);}
 return this.say(said(v,v.kind==='A'?'整張都是字，不知道要看哪一個':'不知道要比較什麼'));};
// ---------- binocular balance ----------
const q07='驗光師：「看得到 0.7 這一行嗎？」';
const check070=P.balCheck07;P.balCheck07=function(){if(!on(this))return check070.call(this);const B=this.balance,open=eyes.filter(e=>this.eyeOpen(e));if(!B||B.method!=='vpd'||!B.opened||!open.length)return check070.call(this);const v=seen(this);
 if(v.kind==='A'&&v.mask!=='vertical'&&v.rows.some(r=>Math.abs(r-.7)<1e-6))return check070.call(this);
 if(v.kind!=='A')return this.say(q07+said(v,''));const c=Math.max(...open.map(e=>this.binocularEyeVA(e)));return this.say(q07+said(v,clarity(v,c)));};
const two0=P.balAskTwo;P.balAskTwo=function(){if(!on(this))return two0.call(this);const B=this.balance;if(!B)return two0.call(this);const v=seen(this);if(v.kind!=='OFF')return two0.call(this);
 return this.say((B.method==='vpd'?'驗光師：「請睜開眼睛，是否看到兩行視標？」':'驗光師：「請睜開眼睛，是否看到 2 個紅綠視標？」')+said(v));};
const qTop='驗光師：「上面那行和下面那行，哪一行比較清楚，還是一樣？」';
const vpd0=P.balCompare;P.balCompare=function(){if(!on(this))return vpd0.call(this);const B=this.balance;if(!B||B.method!=='vpd'||!B.sawTwo||!this.verticalOrder())return vpd0.call(this);const v=seen(this);
 if(v.kind==='A'&&v.isolated)return vpd0.call(this);return this.say(qTop+(v.kind==='A'?said(v,'上下兩張疊在一起，分不出哪一行是哪一行'):said(v,'沒有字可以比較')));};
const rg0=P.balAskRG;P.balAskRG=function(pos){if(!on(this))return rg0.call(this,pos);const B=this.balance;if(!B||B.method!=='pdd'||!['top','bottom'].includes(pos)||!B.sawTwo||!this.verticalOrder())return rg0.call(this,pos);const v=seen(this);
 if(isRG(v))return rg0.call(this,pos);return this.say(`驗光師：「請看${pos==='top'?'上面':'下面'}那個視標，紅色和綠色哪一邊的字比較清楚？」`+said(v,'沒有看到紅色和綠色'));};
// ---------- OU MPMVA ----------
const ouVA=(g,l=[g.lens('OD'),g.lens('OS')])=>Math.max(g.binocularEyeVA('OD',l[0]),g.binocularEyeVA('OS',l[1]));
const ouRead0=P.ouReadVA;P.ouReadVA=function(){if(!on(this))return ouRead0.call(this);if(this.ouBlocked())return ouRead0.call(this);const v=seen(this);if(v.kind!=='A'){this.say(said(v,'沒有一行一行的字可以念').replace('病患：','病患（雙眼）：'));return 0;}
 if(this.balance)this.balance.ouReads++;const r=readRows(v,ouVA(this));this.say(r.text.replace('病患：','病患（雙眼）：'));return r.va;};
const ouCmp0=P.ouCompare;P.ouCompare=function(){if(!on(this))return ouCmp0.call(this);if(this.ouBlocked())return ouCmp0.call(this);const v=seen(this);if(v.kind!=='A')return this.say(said(v,'沒有字可以比較').replace('病患：','病患（雙眼）：'));
 if(this.balance)this.balance.ouReads++;const L=e=>this.lens(e),l1=[{...L('OD'),s:L('OD').s-.25},{...L('OS'),s:L('OS').s-.25}],over=eyes.some((e,i)=>this.binocularResidual(e,l1[i]).M< -.1),best=Math.max(...eyes.map(e=>this.vaCap(e)));
 const ans=compareAnswer(v,ouVA(this,l1),ouVA(this),over,best);return this.say(`雙眼鏡片 1：各 −0.25D；鏡片 2：目前度數。病患：「${ans}」`);};
const ouDuo0=P.ouAskDuo;P.ouAskDuo=function(){if(!on(this))return ouDuo0.call(this);if(this.ouBlocked())return ouDuo0.call(this);const v=seen(this);if(isRG(v))return ouDuo0.call(this);
 return this.say('驗光師：「兩眼一起看，紅色和綠色哪一邊的字比較清楚？」'+said(v,'沒有看到紅色和綠色'));};
globalThis.RemotePracticeModel={view,readRows,isRG,compareAnswer,SPECIAL};
})();

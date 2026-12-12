// 2026-12-12 問診按鈕＋長按輪盤（radial menu）。
// 驗光頁：兩眼下方、左右 CYL/AXIS 轉盤之間放 6 顆類別按鈕（視力／比較／紅綠／散光／雙眼／其他）；手機寬度 ≤600px 改放在儀器圖正下方一列。
// 短按＝問這類上次問過的題（沒問過就問該類預設題）；長按約 400ms 彈出輪盤，按住拖到選項放開＝問；拖出輪盤外或回到中心放開＝取消。
// 只有一題的類別直接點就問。不合時機的題灰掉，放開時只說明原因，不給受測者回答。
// 手機遙控器頁（remote.html?role=remote）用同一套輪盤；問題經既有配對通道送 {type:'ask',key}，電腦端照同一流程問，回答與灰掉狀態隨 state 回傳。
// 受測者回答沿用驗光頁的字幕＋語音（Practice2DUI.ask 先登記問句，再呼叫既有的病患模型）。
// 沒有現成模型的題（Worth 4 dot、近點 NPA／NPC、遮眼確認、固視）給簡單合理的回答並在字幕註明「近似」。
// 2026-12-12 自由驗光室（free-room.js，預設）：game.free 時 reason() 一律可問（只剩「正在回答上一題」），
// 原本灰掉的情況改由 freeAnswer() 依目前遮蓋／雙眼開放／稜鏡／JCC／輔助鏡回答；引導模式行為不變。
(()=>{'use strict';
const $=id=>document.getElementById(id),eyesName={OD:'右眼 OD',OS:'左眼 OS'};
// ---------- 題目 ----------
// cat：類別；w：輪盤上短標籤；q：字幕上的問句
const CATS=[{id:'va',label:'視力'},{id:'cmp',label:'比較'},{id:'rg',label:'紅綠'},{id:'ast',label:'散光'},{id:'bino',label:'雙眼'},{id:'etc',label:'其他'}];
const Q={
 'read':{cat:'va',w:'讀最小一行',q:'請讀出看得到最小的一行。'},
 'fog07':{cat:'va',w:'看得到 0.7？',q:'看得到 0.7 這一行嗎？'},
 'pinhole':{cat:'va',w:'針孔較清楚？',q:'從小孔看，有沒有比較清楚？'},
 'ou-read':{cat:'va',w:'雙眼讀最小行',q:'兩眼一起看，看得到哪一行？'},
 'sphere':{cat:'cmp',w:'一、二哪片清楚',q:'第一片、第二片，哪一片比較清楚？'},
 'darker':{cat:'cmp',w:'清楚或變小變黑',q:'加了這片，是比較清楚，還是只是變小、變黑？'},
 'plus25':{cat:'cmp',w:'加 +0.25 變糊？',q:'加這片 +0.25，有沒有變模糊？'},
 'ou-compare':{cat:'cmp',w:'雙眼一、二',q:'兩眼一起看，第一片、第二片哪一片比較清楚？'},
 'duo':{cat:'rg',w:'紅綠哪邊清楚',q:''},
 'ou-duo':{cat:'rg',w:'雙眼紅綠',q:''},
 'rg-top':{cat:'rg',w:'上面紅綠',q:''},
 'rg-bottom':{cat:'rg',w:'下面紅綠',q:''},
 'jcc':{cat:'ast',w:'JCC 一或二',q:''},
 'clock':{cat:'ast',w:'放射線哪條黑',q:'看這個鐘面（放射線），哪一條線最黑、最清楚？'},
 'two':{cat:'bino',w:'看到幾個',q:''},
 'bal-compare':{cat:'bino',w:'上下哪行清楚',q:''},
 'check07':{cat:'bino',w:'0.7 單行',q:''},
 'align':{cat:'bino',w:'對齊／哪條在上',q:'兩行有沒有上下對齊？左右有沒有錯開？'},
 'worth':{cat:'bino',w:'Worth 4 點',q:'戴著紅綠眼鏡，看到幾個點？什麼顏色？'},
 'fix':{cat:'etc',w:'看遠方視標',q:'請看遠方那個大 E，眼睛不要看我的光。'},
 'cover':{cat:'etc',w:'遮眼確認',q:'這隻眼睛現在看得到視標嗎？'},
 'npa':{cat:'etc',w:'近點 NPA',q:'這張小卡慢慢靠近，字一變模糊就告訴我。'},
 'npc':{cat:'etc',w:'聚合近點 NPC',q:'看著筆尖慢慢靠近，變成兩個就告訴我。'}};
const KEYS=Object.keys(Q),itemsOf=c=>KEYS.filter(k=>Q[k].cat===c);
const lastByCat={};let lastKey='';
// ---------- 驗光頁：何時可問、怎麼回答 ----------
const api=()=>window.Practice2DUI,game=()=>api()?.game;
const PT='#phase-tools ',BH='#balance-host ';
const usable=el=>!!el&&!el.disabled&&!el.hidden&&!el.closest('[hidden]');
const press=sel=>{const b=document.querySelector(sel);if(!usable(b))return false;b.click();return true;};
const mono=g=>{if(g.balance)return '雙眼平衡中：請改用雙眼的題目（或先離開平衡）。';const p=g.def.phase;if(p==='ret'||p==='wd')return '檢影／扣工作距離時還不做主觀問答。';return '';};
// 回傳 '' 表示可以問；否則是灰掉的原因（不是受測者的回答）
function reason(k,g=game()){if(!g)return '請先開始病例。';if(api()?.busy)return '受測者正在回答上一題。';if(g.free)return Q[k]?'':'未知的問題。';const B=g.balance,p=g.def.phase;
 switch(k){
 case 'read':return mono(g);
 case 'fog07':if(B)return B.method==='vpd'?'':'紅綠稜鏡分離法不用 0.7 單行，請問上面／下面紅綠。';return mono(g);
 case 'pinhole':return mono(g)||(g.phoro[g.activeEye].aux==='PH'?'':'先把測試眼的輔助鏡轉到 PH（針孔）。');
 case 'ou-read':case 'ou-compare':case 'ou-duo':return B?'':'開始雙眼平衡（完成 13 步後）才做雙眼的題目。';
 case 'sphere':case 'darker':case 'plus25':case 'clock':return mono(g);
 case 'duo':if(B)return '雙眼平衡中：請用「雙眼紅綠」或上面／下面紅綠。';return p==='duo'?'':'紅綠視標在「紅綠檢查」步驟才出現。';
 case 'rg-top':case 'rg-bottom':return B?.method==='pdd'?'':'上面／下面紅綠只用在紅綠視標稜鏡分離法（PDD）。';
 case 'jcc':if(B)return '雙眼平衡中不做 JCC。';if(p!=='jcc')return 'JCC 在「JCC」步驟才問。';return g.phoro.jcc.mode==='off'?'先把 JCC 放到窺孔前（拖支桿或按「放入 JCC」）。':'';
 case 'two':return B?'':'開始雙眼平衡並放稜鏡後才問。';
 case 'bal-compare':case 'check07':return B?.method==='vpd'?'':'這題只用在垂直稜鏡分離法（VPD）。';
 case 'align':return B||g.hasLoosePrism?.()?'':'先放稜鏡（例如開始雙眼平衡後放 3Δ），再問有沒有對齊。';
 case 'worth':case 'cover':case 'npa':case 'npc':return p==='ret'?'檢影時受測者要看遠方，先不做這題。':'';
 case 'fix':return '';}return '未知的問題。';}
const quote=t=>`病患：「${t}」`;
// 2026-12-12 自由驗光室：題目不再因步驟灰掉，原本「不合時機」的情況改由病患依目前狀態回答（遮蓋、雙眼開放、稜鏡複視、沒放 PH／JCC…）。
// 回傳 true＝已回答；false＝照原本的回答流程。
function freeAnswer(k,g){const e=g.activeEye,B=g.balance,P=g.phoro,v=g.viewState?.()||{mode:'mono',images:[]},fmt=x=>x.toFixed(x<.1?2:1);
 const noBoth=()=>{g.say(quote('兩眼都被遮住，看不到。'));return true;},two=()=>{g.say(quote('看到兩個，影像分開了。'));return true;};
 const ou=fn=>{if(v.mode==='none')return noBoth();if(v.mode==='diplopia')return two();if(v.mode==='fused'&&!g.hasLoosePrism?.()){fn();return true;}return false;};
 const otherOpen=!P.occ[e==='OD'?'OS':'OD']&&P[e==='OD'?'OS':'OD'].aux!=='OC'&&P.aperture;
 switch(k){
 case 'read':if(B||!otherOpen)return false;return ou(()=>g.ouReadVA());
 case 'fog07':{if(B)return false;if(!otherOpen)return false;if(v.mode==='none')return noBoth();if(v.mode==='diplopia')return two();const va=g.binocularVA();g.say(quote(va>=.7-1e-9?'看得到，0.7 那一行還讀得出來。':'看不到，0.7 那一行糊掉了，讀不出來。')+`（雙眼開放，目前 VA ${fmt(va)}）`);return true;}
 case 'pinhole':if(P[e].aux==='PH')return false;{const b=g.block();if(b){g.say(b);return true;}const va=g.acuity(e);g.say(quote('前面沒有小孔，看起來跟剛才一樣。')+`（輔助鏡 ${P[e].aux}，目前 VA ${fmt(va)}）`);return true;}
 case 'ou-read':if(B)return false;return ou(()=>g.ouReadVA())||(g.readVA(),true);
 case 'ou-compare':if(B)return false;return ou(()=>g.ouCompare())||(g.compareSphere(),true);
 case 'ou-duo':if(B)return false;return ou(()=>g.ouAskDuo())||(press(PT+'[data-action="duo"]')||api().askDuo(e),true);
 case 'duo':if(B){answer('ou-duo',g);return true;}return false;
 case 'rg-top':case 'rg-bottom':{if(B?.method==='pdd')return false;if(v.mode==='none')return noBoth();if(v.mode!=='diplopia'){g.say(quote('只看到一組，沒有上下兩組。'));return true;}
  const o=g.verticalOrder();if(!o){g.say(quote('左右分開成兩組，沒有上下。'));return true;}const eye=k==='rg-top'?o.top:o.bottom,d=g.effective(eye).M-O().toVec(g.truth[eye]).M;
  g.say(quote(d>.13?'紅色那邊比較清楚。':d<-.13?'綠色那邊比較清楚。':'兩邊差不多清楚。')+`（${k==='rg-top'?'上面':'下面'}那組屬於${eyesName[eye]}）`);return true;}
 case 'jcc':if(B||P.jcc.mode==='off'){g.say(quote('前面沒有翻轉的鏡片，看不出第一面、第二面。')+'（JCC 未放入）');return true;}return false;
 case 'two':if(B)return false;g.say(quote(v.mode==='none'?'什麼都看不到。':v.mode==='diplopia'?'看到兩個。':'只有一個。'));return true;
 case 'check07':{if(B?.method==='vpd')return false;if(v.mode==='none')return noBoth();if(v.mode==='diplopia')return two();const both=v.mode==='fused',b=both?'':g.block();if(b){g.say(b);return true;}const va=both?g.binocularVA():g.acuity(e);
  g.say(quote(va>=.7-1e-9?'0.7 那一行看得清楚。':'0.7 那一行有點糊，看不清楚。')+`（${both?'雙眼開放':eyesName[e]}，目前 VA ${fmt(va)}）`);return true;}
 case 'bal-compare':{if(B?.method==='vpd')return false;if(v.mode!=='diplopia'){g.say(quote(v.mode==='none'?'什麼都看不到。':'只看到一行。'));return true;}const o=g.verticalOrder();if(!o){g.say(quote('左右分開成兩行，沒有上下。'));return true;}
  const a=g.acuity(o.top),b=g.acuity(o.bottom);g.say(quote(a>b+1e-9?'上面那行比較清楚。':b>a+1e-9?'下面那行比較清楚。':'上下差不多清楚。')+`（上：${eyesName[o.top]} VA ${fmt(a)}；下：${eyesName[o.bottom]} VA ${fmt(b)}）`);return true;}}
 return false;}
const O=()=>window.ClinicLegacy;
function answer(k,g){if(g.free&&freeAnswer(k,g))return;const e=g.activeEye,l=g.lens(e),blocked=()=>{const b=g.block();if(b){g.say(b);return true;}return false;};
 const fmt=v=>v.toFixed(v<.1?2:1);
 switch(k){
 case 'read':return g.readVA();
 case 'fog07':{if(g.balance)return g.balCheck07();if(blocked())return;const va=g.acuity(e);g.h.reads++;
  return g.say(quote(va>=.7-1e-9?'看得到，0.7 那一行還讀得出來。':'看不到，0.7 那一行糊掉了，讀不出來。')+`（目前 VA ${fmt(va)}）`);}
 case 'pinhole':{if(blocked())return;const ph=g.acuity(e,l,true),no=g.acuity(e,l,false);return g.say(quote(ph>no+1e-9?'從小孔看比較清楚。':'差不多，沒有比較清楚。')+`（針孔 VA ${fmt(ph)}；不加針孔 ${fmt(no)}）`);}
 case 'ou-read':return press(BH+'[data-pb="ou-read"]')||g.ouReadVA();
 case 'ou-compare':return press(BH+'[data-pb="ou-compare"]')||g.ouCompare();
 case 'ou-duo':return press(BH+'[data-pb="ou-duo"]')||g.ouAskDuo();
 case 'rg-top':return press(BH+'[data-pb="rg-top"]')||g.balAskRG('top');
 case 'rg-bottom':return press(BH+'[data-pb="rg-bottom"]')||g.balAskRG('bottom');
 case 'two':return press(BH+'[data-pb="two"]')||g.balAskTwo();
 case 'bal-compare':return press(BH+'[data-pb="compare"]')||g.balCompare();
 case 'check07':return press(BH+'[data-pb="check07"]')||g.balCheck07();
 case 'sphere':return g.compareSphere();
 // MPMVA 減正（加 −0.25）之後問：與上一格（+0.25）比是多看到一行，還是只是變小變黑。
 case 'darker':{if(blocked())return;const prev={...l,s:l.s+.25},a=g.acuity(e,l),b=g.acuity(e,prev),m=g.residual(e,l).M;g.h.reads++;
  const t=a>b+1e-9?'比較清楚，多看到一行。':a<b-1e-9?'反而比較模糊。':m< -.1?'只是變小、變黑，沒有比較清楚。':'差不多，沒有比較清楚。';return g.say(quote(t)+`（目前 VA ${fmt(a)}；少 −0.25 時 ${fmt(b)}）`);}
 case 'plus25':{if(blocked())return;const a=g.acuity(e,l),b=g.acuity(e,{...l,s:l.s+.25});g.h.reads++;return g.say(quote(b<a-1e-9?'有，加上去變模糊了。':'沒有變模糊，差不多。')+`（目前 VA ${fmt(a)}；加 +0.25 時 ${fmt(b)}）`);}
 case 'duo':return press(PT+'[data-action="duo"]')||api().askDuo(e);
 case 'jcc':return press('#jcc-question')||api().askJCC();
 // 散光鐘面：殘餘散光（需要的負柱面軸）× 30 法則 → 最黑的線；未霧視時調節會讓答案不可靠。
 case 'clock':{if(blocked())return;const O=window.ClinicLegacy,r=g.residual(e,l),need=O.fromVec({M:-r.M,J0:-r.J0,J45:-r.J45}),c=Math.abs(need.c);
  if(c<.37)return g.say(quote('每一條線看起來都差不多黑。')+'（殘餘散光 < 0.50D）');
  const ax=need.a,h=Math.round(ax/30)%6||6,line=`${h} 點鐘到 ${h+6} 點鐘`;
  return g.say(quote(`${line}那條線最黑、最清楚。`)+(r.M<.2?'（尚未霧視：調節會讓鐘面答案不可靠，近似）':`（30 法則：約 ${h*30}° 負柱面軸，殘餘約 −${c.toFixed(2)}D）`));}
 case 'align':{const v=g.viewState();if(v.mode==='none')return g.say(quote('兩眼都被遮住，看不到。'));if(v.mode!=='diplopia')return g.say(quote(v.mode==='mono'?'只看到一個，另一眼被遮住了。':'只有一個，沒有分開。'));
  const [a,b]=v.images,dx=Math.abs(a.dx-b.dx),o=g.verticalOrder();if(!o)return g.say(quote('左右分開成兩個，高度差不多。'));
  return g.say(quote(dx<8?'上下分開，左右是對齊的。':'上下分開，可是左右也錯開了。')+`（上方影像屬於${eyesName[o.top]}）`);}
 case 'worth':{const v=g.viewState(),seen=v.mode==='none'?'什麼都看不到。':v.mode==='mono'?(v.images[0].eye==='OD'?'兩個紅點。':'三個綠點。'):v.mode==='diplopia'?'五個點，兩紅三綠。':'四個點，上面紅的、兩旁綠的、下面白的。';
  return g.say(quote(seen)+'（近似：紅鏡在右眼、假設融像正常，本模型未模擬抑制）');}
 case 'fix':return g.say(quote('好，我看著遠方的 E。'));
 case 'cover':{const P=g.phoro,b=!P.aperture||P.occ[e]||P[e].aux==='OC';return g.say(quote(b?'看不到，被遮住了。':'看得到。')+`（${eyesName[e]}）`);}
 case 'npa':{const cm=8+g.seed%5;return g.say(quote(`大概 ${cm} 公分開始模糊。`)+'（近似：本模型未模擬調節幅度）');}
 case 'npc':{const cm=5+g.seed%4;return g.say(quote(`大概 ${cm} 公分變成兩個。`)+'（近似：本模型未模擬聚合）');}}}
const PHASE_DEFAULT={va:g=>g.balance?'ou-read':'read',cmp:g=>g.balance?'ou-compare':['mp1','mp2'].includes(g.def.phase)&&g.h?.reads?'darker':'sphere',rg:g=>g.balance?(g.balance.method==='pdd'?'rg-bottom':'ou-duo'):'duo',ast:g=>'jcc',bino:g=>g.balance?.sawTwo&&g.balance.method==='vpd'?'bal-compare':'two',etc:g=>g.def.phase==='ret'?'fix':'cover'};
function defaultKey(cat,g=game()){const list=itemsOf(cat);if(lastByCat[cat]&&!reason(lastByCat[cat],g))return lastByCat[cat];const d=g?PHASE_DEFAULT[cat](g):list[0];if(!reason(d,g))return d;return list.find(k=>!reason(k,g))||d;}
// 發問。回傳 {ok, text}
function ask(k,from='page'){const g=game(),A=api();if(!Q[k])return {ok:false,text:'未知的問題。'};const why=reason(k,g);
 if(why){A?.note?.(`（${Q[k].w}：現在不適合問）${why}`);return {ok:false,text:why};}
 lastByCat[Q[k].cat]=k;lastKey=k;if(Q[k].q)A.ask(Q[k].q);try{answer(k,g);}finally{A.ask('');}notify();return {ok:true};}
const subs=new Set();const notify=()=>{for(const f of subs)try{f();}catch(e){console.error(e);}};
function availMap(){const g=game(),m={};for(const k of KEYS)m[k]=reason(k,g);return m;}
function remoteState(){const t=$('jcc-sequence');return {avail:availMap(),text:t?t.textContent:'',defaults:Object.fromEntries(CATS.map(c=>[c.id,game()?defaultKey(c.id):'']))};}
// ---------- 共用 UI：類別按鈕＋輪盤 ----------
const LONG=400,MOVE_CANCEL=10,R=104,R0=30;
let wheel=null;
function wheelEl(){if(wheel)return wheel;wheel=document.createElement('div');wheel.id='ask-wheel';wheel.hidden=true;wheel.setAttribute('role','menu');
 wheel.innerHTML='<svg viewBox="-110 -110 220 220" aria-hidden="true"></svg><div class="aw-tip" aria-live="polite"></div>';document.body.append(wheel);return wheel;}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
function wrap(t){if(t.length<=5)return [t];const i=Math.ceil(t.length/2);let cut=t.lastIndexOf(' ',i+1);if(cut<2)cut=i;return [t.slice(0,cut).trim(),t.slice(cut).trim()];}
function drawWheel(keys,avail,sel){const n=keys.length,svg=wheelEl().querySelector('svg'),span=2*Math.PI/n;let s='';
 keys.forEach((k,i)=>{const a0=-Math.PI/2-span/2+i*span,a1=a0+span,P=(r,a)=>`${(r*Math.cos(a)).toFixed(1)} ${(r*Math.sin(a)).toFixed(1)}`,big=span>Math.PI?1:0;
  const d=n===1?`M0 ${-R}A${R} ${R} 0 1 1 -.1 ${-R}ZM0 ${-R0}A${R0} ${R0} 0 1 0 .1 ${-R0}Z`:`M${P(R0,a0)}L${P(R,a0)}A${R} ${R} 0 ${big} 1 ${P(R,a1)}L${P(R0,a1)}A${R0} ${R0} 0 ${big} 0 ${P(R0,a0)}Z`;
  const am=a0+span/2,rm=n===1?(R+R0)/2:(R+R0)/2+4,lines=wrap(Q[k].w),off=avail[k]?' aw-off':'',on=sel===i?' aw-sel':'';
  s+=`<g class="aw-item${off}${on}" data-k="${k}"><path d="${d}" fill-rule="evenodd"/><text x="${(rm*Math.cos(am)).toFixed(1)}" y="${(rm*Math.sin(am)-(lines.length-1)*7+4).toFixed(1)}">${lines.map((t,j)=>`<tspan x="${(rm*Math.cos(am)).toFixed(1)}" dy="${j?14:0}">${esc(t)}</tspan>`).join('')}</text></g>`;});
 s+=`<circle class="aw-hub${sel<0?' aw-sel':''}" r="${R0-2}"/><text class="aw-hub-t" y="4">${sel<0?'取消':'✕'}</text>`;svg.innerHTML=s;}
// 提示框跟著輪盤，但靠近畫面邊緣時往內推，整句都看得到。
function tip(text,bad){const w=wheelEl(),t=w.querySelector('.aw-tip');t.textContent=text;t.classList.toggle('bad',!!bad);const cx=parseFloat(w.style.left)||0,half=t.offsetWidth/2,vw=innerWidth;
 const shift=Math.max(0,6-(cx-half))+Math.min(0,vw-6-(cx+half));t.style.transform=`translateX(calc(-50% + ${shift.toFixed(0)}px))`;}
// 一組類別按鈕。opts: {avail():map, pick(key), defaultFor(cat)}
function bindButtons(root,opts){let st=null;
 const close=()=>{if(st?.timer)clearTimeout(st.timer);if(st?.open){wheel.hidden=true;document.body.classList.remove('aw-open');}st=null;};
 const keysFor=cat=>itemsOf(cat);
 function open(){const m=opts.avail(),keys=keysFor(st.cat),vw=innerWidth,vh=innerHeight,cx=Math.min(vw-R-6,Math.max(R+6,st.x)),cy=Math.min(vh-R-40,Math.max(R+44,st.y));
  st.open=true;st.cx=cx;st.cy=cy;st.keys=keys;st.avail=m;st.sel=-1;const w=wheelEl();w.style.left=cx+'px';w.style.top=cy+'px';w.hidden=false;document.body.classList.add('aw-open');drawWheel(keys,m,-1);tip('拖到選項放開＝問；拖出輪盤外放開＝取消');try{navigator.vibrate?.(10);}catch{}}
 function track(x,y){const dx=x-st.cx,dy=y-st.cy,r=Math.hypot(dx,dy),n=st.keys.length;let sel=-1;if(r>=R0&&r<=R+36){let a=Math.atan2(dy,dx)+Math.PI/2+Math.PI/n;a=((a%(2*Math.PI))+2*Math.PI)%(2*Math.PI);sel=Math.floor(a/(2*Math.PI/n))%n;}
  if(sel!==st.sel){st.sel=sel;drawWheel(st.keys,st.avail,sel);}const k=st.keys[sel];if(sel<0)tip(r>R+36?'放開＝取消（在輪盤外）':'放開＝取消');else if(st.avail[k])tip('不能問：'+st.avail[k],true);else tip((Q[k].q||Q[k].w)+'（放開就問）');}
 function tap(cat){const k=opts.defaultFor(cat);if(k)opts.pick(k);}
 root.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-aw-cat]');if(!b||e.button>0)return;e.preventDefault();e.stopPropagation();close();
  st={cat:b.dataset.awCat,btn:b,x:e.clientX,y:e.clientY,id:e.pointerId,open:false};try{b.setPointerCapture(e.pointerId);}catch{}
  if(keysFor(st.cat).length>1)st.timer=setTimeout(()=>{if(st&&!st.open)open();},LONG);});
 root.addEventListener('pointermove',e=>{if(!st||e.pointerId!==st.id)return;e.preventDefault();if(st.open)return track(e.clientX,e.clientY);if(Math.hypot(e.clientX-st.x,e.clientY-st.y)>MOVE_CANCEL){clearTimeout(st.timer);st.moved=true;}});
 const up=e=>{if(!st||e.pointerId!==st.id)return;e.preventDefault();e.stopPropagation();const s=st;if(s.open){if(e.type==='pointerup')track(e.clientX,e.clientY);const k=s.keys[s.sel];close();if(e.type!=='pointerup'||s.sel<0)return;if(s.avail[k]){opts.blocked?.(k,s.avail[k]);return;}opts.pick(k);return;}
  close();if(e.type==='pointerup'&&!s.moved)tap(s.cat);};
 root.addEventListener('pointerup',up);root.addEventListener('pointercancel',up);
 root.addEventListener('contextmenu',e=>{if(e.target.closest('[data-aw-cat]'))e.preventDefault();});
 root.addEventListener('touchstart',e=>{if(e.target.closest('[data-aw-cat]'))e.preventDefault();},{passive:false});
 root.addEventListener('touchmove',e=>{if(st)e.preventDefault();},{passive:false});
 // 鍵盤：Enter／空白＝短按；方向鍵下＝開輪盤，左右選，Enter 問，Esc 取消
 root.addEventListener('click',e=>{const b=e.target.closest('[data-aw-cat]');if(b&&e.detail===0&&!st)tap(b.dataset.awCat);});
 root.addEventListener('keydown',e=>{const b=e.target.closest('[data-aw-cat]');if(!b)return;
  if(!st?.open&&e.key==='ArrowDown'&&keysFor(b.dataset.awCat).length>1){e.preventDefault();const r=b.getBoundingClientRect();st={cat:b.dataset.awCat,btn:b,x:r.left+r.width/2,y:r.top+r.height/2,id:-1};open();st.kb=true;return;}
  if(!st?.open)return;const n=st.keys.length;if(['ArrowLeft','ArrowRight','ArrowUp'].includes(e.key)){e.preventDefault();st.sel=((st.sel<0?(e.key==='ArrowLeft'?0:-1):st.sel)+(e.key==='ArrowLeft'?-1:1)+n)%n;drawWheel(st.keys,st.avail,st.sel);const k=st.keys[st.sel];tip(st.avail[k]?'不能問：'+st.avail[k]:(Q[k].q||Q[k].w)+'（Enter 問）',!!st.avail[k]);}
  else if(e.key==='Escape'){e.preventDefault();close();}else if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();const s=st,k=s.keys[s.sel];close();if(s.sel<0)return;if(s.avail[k])opts.blocked?.(k,s.avail[k]);else opts.pick(k);}});
 return {close,refresh(){const m=opts.avail();for(const b of root.querySelectorAll('[data-aw-cat]')){const c=b.dataset.awCat,ok=itemsOf(c).some(k=>!m[k]);b.classList.toggle('aw-off',!ok);const d=opts.defaultFor(c);b.title=ok?`${CATS.find(x=>x.id===c).label}：點一下＝${Q[d]?.w||''}；按住拖曳選題`:'現在沒有可問的題目';}}};}
function buttonsHTML(cls){return `<div class="${cls}" role="toolbar" aria-label="問診：點一下問預設題，按住拖曳選題">${CATS.map(c=>`<button type="button" data-aw-cat="${c.id}" aria-haspopup="menu">${c.label}</button>`).join('')}</div>`;}
// ---------- 驗光頁 ----------
function mountPage(){const A=api();if(!A)return;let detach=null,groups=[];const flash=(k,why)=>A.note?.(`（${Q[k].w}：現在不適合問）${why}`);
 const opts={avail:availMap,pick:k=>ask(k),defaultFor:c=>defaultKey(c),blocked:flash};
 const refresh=()=>groups.forEach(x=>x.refresh());
 function place(){const host=$('instrument-host');if(!host)return;groups.forEach(x=>x.close());groups=[];host.querySelectorAll('.aw-face,.aw-row').forEach(el=>el.remove());
  const inner=host.querySelector('.pfinner');if(inner){inner.insertAdjacentHTML('beforeend',buttonsHTML('aw-face'));groups.push(bindButtons(inner.querySelector('.aw-face'),opts));}
  const face=host.querySelector('.pface');if(face){face.insertAdjacentHTML('afterend',buttonsHTML('aw-row'));groups.push(bindButtons(face.nextElementSibling,opts));}refresh();}
 addEventListener('clinic2d:mount',()=>{detach?.();place();detach=game().on(()=>queueMicrotask(refresh));});
 new MutationObserver(()=>{if(!document.body.classList.contains('jcc-busy'))refresh();}).observe(document.body,{attributes:true,attributeFilter:['class']});
 if(game())place();}
// ---------- 手機遙控器頁 ----------
function mountRemote(){const L=globalThis.remoteLink;if(!L)return;let st=null,lastText='',bar=null,grp=null;
 const host=$('remote-host');bar=document.createElement('div');bar.id='ask-remote';bar.hidden=true;bar.innerHTML='<div class="aw-remote-head">問診 <small>點＝問預設題；按住拖曳選題</small></div>'+buttonsHTML('aw-rrow')+'<p class="aw-reply" aria-live="polite"></p>';host.after(bar);
 const send=k=>{if(!L.connected){bar.querySelector('.aw-reply').textContent='未連上驗光頁：這題沒有送出，連上後請重按。';return;}L.send({type:'ask',key:k});bar.querySelector('.aw-reply').textContent='已送出：'+(Q[k].q||Q[k].w)+'…';};
 grp=bindButtons(bar.querySelector('.aw-rrow'),{avail:()=>st?.avail||{},pick:send,defaultFor:c=>st?.defaults?.[c]||itemsOf(c)[0],blocked:(k,why)=>{bar.querySelector('.aw-reply').textContent='現在不適合問：'+why;}});
 addEventListener('acp8:state',e=>{const a=e.detail?.ask;if(!a||typeof a!=='object'){if(!bar.hidden){bar.hidden=true;dispatchEvent(new Event('resize'));}return;}st=a;const show=bar.hidden;bar.hidden=false;grp.refresh();if(show)dispatchEvent(new Event('resize'));
  if(typeof a.text==='string'&&a.text&&a.text!==lastText){lastText=a.text;bar.querySelector('.aw-reply').textContent=a.text;}});}
window.AskWheel={CATS,Q,ask,reason,availMap,remoteState,defaultKey,subscribe(f){subs.add(f);return()=>subs.delete(f);},get last(){return lastKey;}};
if(window.Practice2DUI)mountPage();else if(globalThis.remoteLink?.role==='remote')mountRemote();
})();

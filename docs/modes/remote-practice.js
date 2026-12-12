// 2D 驗光頁「遙控練習模式」（2026-12-08）：驗光頁自己當 ACP-8 投影幕主機（配對碼／QR，沿用 remote.js 的 ACP8Link 連線層與協定），
// 手機開 remote.html?role=remote 換視標。開關關閉時不載入任何額外程式，畫面與回答完全照舊。
(()=>{'use strict';const $=id=>document.getElementById(id),api=window.Practice2DUI,V='20261214-2';
const PREF='clinic.2d.remote-practice.on',CODE_KEY='clinic.2d.remote-practice.code',ACP_KEY='clinic.2d.remote-practice.acp',PROG_KEY='clinic.acp8.programs.v1';
const ss=(k,v)=>{try{if(v===undefined)return sessionStorage.getItem(k);if(v===null)sessionStorage.removeItem(k);else sessionStorage.setItem(k,v);}catch{}return null;};
const toggle=$('remote-practice-toggle');let active=false,model=null,host=null,detach=null,libs=null,dock=null,homes=[];
const load=src=>new Promise(r=>{const s=document.createElement('script');s.src=src;s.onload=()=>r(true);s.onerror=()=>r(false);document.head.append(s);});
function ensureLibs(){return libs??=(async()=>{if(!globalThis.ACP8_CHARTS)await load('assets/chart-data.js?v='+V);if(!globalThis.ACP8)await load('remote.js?v='+V);if(!globalThis.RemotePracticeModel)await load('remote-practice-model.js?v='+V);const ok=!!(globalThis.ACP8&&globalThis.ACP8Link&&globalThis.RemotePracticeModel);if(!ok)libs=null;return ok;})();}
const rand=n=>{const a=new Uint8Array(n);crypto.getRandomValues(a);return [...a].map(b=>b.toString(16).padStart(2,'0')).join('');};
const acpState=()=>({...model.snapshot(),power:model.power,lamp:model.lamp});
// ---------- projection (patient's view of the ACP-8 plate) ----------
// The plate references the 1.7 MB catalogue SVG, so it is painted only when the ACP-8 state or image count changes. Each image is its
// own composited layer: lens / prism changes only update CSS blur and translate, which the compositor applies without repainting.
let shown={key:null};
function projection(game){const vs=game.viewState(),c=ACP8_CHARTS.find(x=>x.id===model.chart),lit=model.power&&model.lamp,white=lit&&!(c.round||model.mask!=='open'),both=vs.mode!=='mono';
 const va=e=>e==='OU'?Math.max(game.binocularEyeVA('OD'),game.binocularEyeVA('OS')):both?game.binocularEyeVA(e):game.continuousVA(e,game.lens(e),game.phoro[e].aux==='PH');
 const params=vs.images.map(im=>({eye:im.eye,blur:lit?Math.min(7,Math.max(0,(1.2-va(im.eye))*2.6)):0,t:`translate(${(Math.max(-120,Math.min(120,im.dx))/3.3).toFixed(2)}%,${(Math.max(-110,Math.min(110,im.dy))/2.7).toFixed(2)}%)`}));
 const key=JSON.stringify([model.snapshot(),lit,vs.mode==='none',params.map(p=>p.eye)]);return {key,params,build(){
  const label=vs.mode==='none'?'病患雙眼都被遮住':'病患看到的投影：'+(lit?c.name:'投影燈熄滅'),plate=vs.mode==='none'?'':ACP8Plate(model);
  return `<div class="rp-proj" role="img" aria-label="${label}" style="background:${vs.mode==='none'?'#030606':white?'#fff':'#000'}">`+params.map((p,i)=>`<div class="rp-layer" data-rp-image="${p.eye}"${i?` style="mix-blend-mode:${white?'multiply':'screen'}"`:''}>${plate}</div>`).join('')+'</div>';}};}
function paint(game){const host=$('patient-chart'),p=projection(game);if(p.key!==shown.key||!host.querySelector('.rp-proj')){host.innerHTML=p.build();shown={key:p.key};}
 const k=host.clientWidth/330||1;host.querySelectorAll('.rp-layer').forEach((el,i)=>{const q=p.params[i];if(!q)return;const f=q.blur?`blur(${(q.blur*k).toFixed(1)}px)`:'none';if(el.style.transform!==q.t)el.style.transform=q.t;if(el.style.filter!==f)el.style.filter=f;});}
function statusLine(game){if(!model.power||!model.lamp)return 'ACP-8：投影燈熄滅（按任一鍵喚醒）';const c=ACP8_CHARTS.find(x=>x.id===model.chart),m={open:'全圖',horizontal:'水平遮罩',vertical:'垂直遮罩',single:'單字遮罩'}[model.mask];
 const vs=game.viewState();return `ACP-8：${c.name} · ${m}${model.mask!=='open'?` ${model.row+1} 列／${model.col+1} 字`:''}${model.rg?' · R/G':''}${vs.mode==='diplopia'?' · 稜鏡分離成兩個影像':vs.mode==='none'?' · 雙眼都遮住':''}`;}
function renderChart(game){if(!active||!model||!game)return false;paint(game);$('rp-status').textContent=statusLine(game);return true;}
const redraw=()=>{if(api.game)api.chart=api.chart;};
// ---------- ACP-8 model + pairing host (same protocol as remote.html?role=screen) ----------
function saveModel(){try{localStorage.setItem(PROG_KEY,JSON.stringify({version:1,programs:model.programs}));}catch{}ss(ACP_KEY,JSON.stringify(model.snapshot()));}
function startHost(){const L=ACP8Link,VER=L.version,PEER_TIMEOUT=5000,TOKEN=/^[0-9a-f]{32}$/;
 let code=ss(CODE_KEY);if(!/^\d{6}$/.test(code||'')){code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1e6).padStart(6,'0');ss(CODE_KEY,code);}
 let token=ss('clinic.acp8.link.'+code);if(!TOKEN.test(token||'')){token=rand(16);ss('clinic.acp8.link.'+code,token);}
 const joinURL=new URL('remote.html?role=remote&code='+code+'&k='+token,location.href).href,manualURL=new URL('remote.html?role=remote',location.href).href;
 const local=!/^https?:$/.test(location.protocol)||/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname);
 $('rp-code').textContent='配對碼 '+code;$('rp-hint').textContent='手機掃 QR 直接連線；或手機開 '+manualURL+' 輸入配對碼。'+(local?'（目前是本機網址，手機開不了，請改用發布後的網址。）':'');
 const bc=L.transports.broadcast(code);let net=null,netState='loading',pending=null,peer=null,peerSeen=0,ack=null,closed=false;const seen=new Map(),timers=[];
 const send=m=>{bc?.send(m);net?.broadcast(m);};
 const texts={loading:'正在連線到配對服務…',ready:'等待手機掃描 QR 或輸入配對碼',reconnecting:'與配對服務的連線中斷，正在重新連線…（已連上的手機不受影響）',service:'連線服務暫時無法使用，會自動重試；可先用「同一台電腦開遙控器視窗」。',unsupported:'此瀏覽器不支援跨裝置連動；可用「同一台電腦開遙控器視窗」。',failed:'連線元件載入失敗；可用「同一台電腦開遙控器視窗」。',taken:'配對碼被占用，正在換一個…'};
 const lamp=(on,text,bad)=>{$('rp-lamp').classList.toggle('on',on);$('rp-text').textContent=text;$('rp-link').classList.toggle('link-error',!!bad);};
 const status=()=>{if(closed)return;const on=!!peer&&Date.now()-peerSeen<PEER_TIMEOUT,asking=!!pending?.open;$('rp-request').hidden=!asking||on;$('rp-link').classList.toggle('rp-linked',on);
  lamp(on,on?'遙控器已連線':asking?'有手機以配對碼要求連線，請按「允許」':texts[netState],!on&&['service','unsupported','failed'].includes(netState));};
 // 狀態附上檢影鏡摘要（手機握把顯示用）；不含處方或殘餘度數，也不含順／逆動。
 const state=()=>{const m={...L.stateMessage(model,ack),peer},r=window.RetinoControl?.get();if(r)m.state={...m.state,retino:{phase:r.phase,on:r.on,eye:r.eye,angle:r.angle,active:r.active}};const A=window.AskWheel;if(A&&api.game)m.state={...m.state,ask:A.remoteState()};return m;};
 // 手機當檢影鏡握把：套筒角度、掃描區手指位置交給 RetinoControl（檢影鏡階段四的入口）；移動中最多每 250 ms 回一次狀態。
 let rAck=0,rPush=0;function retino(m){const R=window.RetinoControl;if(R){const p={};if(m.angle!==undefined)p.angle=m.angle;if(m.x!==undefined){p.point=[m.x,m.y??0];p.fresh=m.phase==='start';}if(m.phase==='end')p.release=true;R.set(p);}const now=Date.now();if(m.phase!=='move'||now-rAck>250){rAck=now;send(state());}}
 const offRetino=window.RetinoControl?.on(()=>{if(closed||rPush||!peer||Date.now()-peerSeen>=PEER_TIMEOUT)return;rPush=setTimeout(()=>{rPush=0;if(!closed)send(state());},150);});
 // 問診輪盤：受測者回答（含 JCC 逐句字幕）一變就推給手機。
 const askObs=new MutationObserver(()=>{if(closed||rPush||!peer)return;rPush=setTimeout(()=>{rPush=0;if(!closed)send(state());},150);});if($('jcc-sequence'))askObs.observe($('jcc-sequence'),{childList:true,characterData:true,subtree:true});
 function press(key){model.press(key);saveModel();send(state());redraw();}
 const reply=(src,m)=>src?src.send(m):bc?.send(m);
 function handle(m,src){if(closed||!L.validCommand(m))return;const now=Date.now();
  if(peer&&peer!==m.from&&now-peerSeen<PEER_TIMEOUT){if(m.type!=='bye')reply(src,{v:VER,type:'busy',to:m.from});return;}
  if(src&&!src.ok){if(m.type==='bye'){if(pending===src)pending=null;return status();}if(!pending?.open)pending=src;if(pending===src){src.from=m.from;src.send({v:VER,type:'pending',to:m.from});}else src.send({v:VER,type:'busy',to:m.from});return status();}
  if(Number.isInteger(m.seq)){const last=seen.get(m.from);if(last!==undefined&&m.seq<=last)return;seen.set(m.from,m.seq);}
  if(m.type==='bye'){peer=null;return status();}
  peer=m.from;peerSeen=now;ack=Number.isInteger(m.seq)?m.seq:null;
  if(m.type==='press')press(m.key);else if(m.type==='retino')retino(m);else if(m.type==='ask'){window.AskWheel?.ask(m.key,'remote');send(state());}else if(m.type==='sheet-key'){reply(src,sheetKey(api.game,m));send(state());}else if(m.type==='power'){model.mainPower(m.resetHeld);saveModel();send(state());redraw();}else if(m.type==='begin-programming'){model.beginProgramming();send(state());redraw();}else send(state());
  ack=null;status();}
 if(bc)bc.onmessage=m=>handle(m,null);
 $('rp-allow').onclick=()=>{const c=pending;pending=null;if(c?.open){c.ok=true;c.send({v:VER,type:'token',to:c.from,k:token});c.send(state());}status();};
 $('rp-deny').onclick=()=>{const c=pending;pending=null;if(c?.open){c.send({v:VER,type:'denied',to:c.from});setTimeout(()=>c.close(),300);}status();};
 $('rp-open-remote').onclick=()=>window.open('remote.html?role=remote&code='+code,'acp8-remote-'+code,'width=420,height=900');
 Promise.all([globalThis.Peer?true:load('vendor/peerjs-1.5.5.min.js'),globalThis.qrcode?true:load('vendor/qrcode-generator-2.0.4.js')]).then(([peerOk,qrOk])=>{if(closed)return;
  if(qrOk&&typeof globalThis.qrcode==='function'){try{const q=qrcode(0,'M');q.addData(joinURL);q.make();$('rp-qr').innerHTML=q.createSvgTag({cellSize:4,margin:3,scalable:true,alt:'遙控器連線 QR 碼'});$('rp-qr').hidden=false;}catch{}}
  if(!peerOk){netState='failed';return status();}
  net=L.transports.peerHost(code,token,{status(s){if(closed)return;netState=s;status();if(s==='taken'){net?.close();ss(CODE_KEY,null);setTimeout(()=>{if(!closed){host?.close();host=startHost();}},800);}},message:handle,gone(c){if(pending===c)pending=null;status();}});status();});
 timers.push(setInterval(status,1000),setInterval(()=>{if(model.idle()){send(state());redraw();}},1000));status();
 const link={code,token,joinURL,get peer(){return peer;},get netState(){return netState;},get connected(){return !!peer&&Date.now()-peerSeen<PEER_TIMEOUT;},press,close(){if(closed)return;send({v:VER,type:'closed'});closed=true;offRetino?.();askObs.disconnect();clearTimeout(rPush);timers.forEach(clearInterval);try{bc?.close();}catch{}net?.close();}};
 globalThis.remotePracticeLink=link;return link;}
// ---------- 手機紀錄單對答案（2026-12-12）：只回參考值，比對在手機做（phone-sheet-model.js）。練習沒結束時先回 locked，手機確認後才送 force。----------
// 參考值：淨檢影 = 病例的檢影目標（含自然差異的測量偏移）；Gross = 淨檢影球面 + 工作距離度數；1st MPMVA = 保留淨檢影柱面／軸、球面取與參考終點等價球面；
// JCC = 參考終點柱面／軸（球面照 1st MPMVA，JCC 不自動補球面）；2nd MPMVA、雙眼平衡、雙眼 MPMVA = 參考終點。VA = 病患戴參考度數（不開針孔）時的 VA。
const q4=v=>Math.round(v*4)/4;
function sheetKey(g,m){const VER=ACP8Link.version,base={v:VER,type:'sheet-key',to:m.from};if(!g)return {...base,locked:true,stage:'尚未開始病例'};
 if(!g.done&&!m.force)return {...base,locked:true,stage:g.def.title};
 const eyesK={};let ou=0;for(const e of ['OD','OS']){const t=g.truth[e],net=g.hist[e].retTarget,mp1={s:q4(t.s+t.c/2-net.c/2),c:net.c,a:net.a},va=l=>{try{return +g.acuity(e,l,false).toFixed(2);}catch{return null;}};
  const fin={s:t.s,c:t.c,a:t.c?t.a:180};ou=Math.max(ou,va(fin)||0);
  eyesK[e]={gross:{rx:{s:+(net.s+g.wdD).toFixed(2),c:net.c,a:net.a}},net:{rx:net,va:va(net)},mp1:{rx:mp1,va:va(mp1)},jcc:{rx:{s:mp1.s,c:t.c,a:fin.a}},mp2:{rx:fin,va:va(fin)},bal:{rx:fin},ou:{rx:fin}};}
 let dominant=null;try{dominant=typeof g.dominantEye==='function'?g.dominantEye():null;}catch{}
 return {...base,key:{v:1,seed:g.seed,done:g.done,stage:g.def.title,wdCm:g.wdCm,wdD:g.wdD,dominant,eyes:eyesK,ouVA:ou||null,at:Date.now()}};}
// ---------- page layout while the mode is on ----------
function buildPanels(){const link=document.createElement('section');link.id='rp-link';link.className='panel rp-link';
 link.innerHTML='<p class="eyebrow">遙控練習 · 投影幕主機</p><div class="rp-status-row"><span id="rp-lamp" class="link-lamp" aria-hidden="true"></span><span id="rp-text" role="status" aria-live="polite"></span></div><strong id="rp-code"></strong><div id="rp-qr" class="link-qr" hidden></div><p id="rp-hint" class="link-hint"></p><div id="rp-request" class="link-request" hidden><button id="rp-allow" class="primary">允許</button><button id="rp-deny">拒絕</button></div><button id="rp-open-remote">同一台電腦開遙控器視窗</button><button id="rp-qr-toggle" aria-expanded="true">收起 QR</button>';
 document.querySelector('#practice .workflow').prepend(link);
 $('rp-qr-toggle').onclick=()=>{const c=link.classList.toggle('rp-compact');$('rp-qr-toggle').textContent=c?'顯示 QR／配對碼':'收起 QR';$('rp-qr-toggle').setAttribute('aria-expanded',String(!c));};
 const st=document.createElement('p');st.id='rp-status';$('patient-chart').after(st);
 // Projection + patient response sit together at the top of the right column (sticky on desktop) so they stay on screen with the instrument.
 dock=document.createElement('div');dock.id='rp-dock';homes=[$('subjective-panel'),document.querySelector('.patient-answer')].map(el=>({el,parent:el.parentNode,next:el.nextSibling}));
 const side=document.querySelector('.patient-side');side.prepend(dock);homes.forEach(h=>dock.append(h.el));}
function removePanels(){$('rp-link')?.remove();$('rp-status')?.remove();for(const h of homes.slice().reverse())h.parent.insertBefore(h.el,h.next&&h.next.parentNode===h.parent?h.next:null);homes=[];dock?.remove();dock=null;}
function attach(game){if(!game)return;Object.defineProperty(game,'remoteAcp',{value:acpState,configurable:true,writable:true,enumerable:false});detach?.();
 const sync=()=>{document.body.dataset.rpPhase=game.def.phase;$('subjective-panel').hidden=false;};detach=game.on(sync);sync();redraw();}
async function enable(){if(active)return;toggle.disabled=true;const ok=await ensureLibs();toggle.disabled=false;if(!ok){toggle.checked=false;alert('遙控練習模式的元件載入失敗，請檢查網路後再試。');return;}
 let stored;try{stored=JSON.parse(localStorage.getItem(PROG_KEY));}catch{}model=new ACP8(stored);try{const s=JSON.parse(ss(ACP_KEY));if(s&&ACP8_CHARTS.some(c=>c.id===s.chart))model.restore(s);}catch{}
 active=true;ss(PREF,'1');document.body.classList.add('remote-practice');buildPanels();host=startHost();attach(api.game);}
function disable(){if(!active)return;active=false;ss(PREF,null);host?.close();host=null;detach?.();detach=null;const g=api.game;if(g)delete g.remoteAcp;removePanels();document.body.classList.remove('remote-practice');delete document.body.dataset.rpPhase;
 if(g){$('subjective-panel').hidden=['ret','wd'].includes(g.def.phase)&&!window.PrismBalanceUI?.handles(g);g.emit();redraw();}}
toggle.onchange=()=>toggle.checked?enable():disable();
window.addEventListener('clinic2d:mount',()=>{if(active)attach(api.game);});
addEventListener('pagehide',()=>host?.close());
// Restored from the back/forward cache: the old link was closed on pagehide, so pair again with the same code.
addEventListener('pageshow',e=>{if(e.persisted&&active){host?.close();host=startHost();}});
if(ss(PREF)==='1'){toggle.checked=true;enable();}
window.RemotePractice={renderChart,sheetKey,get active(){return active;},get model(){return model;},get host(){return host;},enable,disable};
})();

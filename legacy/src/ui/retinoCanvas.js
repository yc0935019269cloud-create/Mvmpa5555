// 檢影畫面:暗室裡一條光帶掃過眼睛,瞳孔內的反射光會「順動 / 逆動 / 中和」
// 同一份狀態(光條角度、掃動位置)可以畫在大畫面,也可以畫進綜合驗光儀的窺孔裡。
import { reflex, workingLensD } from '../sim/retino.js';
import { rad } from '../sim/optics.js';

const W = 520, H = 330;

export class RetinoView {
  constructor(canvas, game) {
    this.cv = canvas ?? document.createElement('canvas');
    // 依螢幕解析度放大畫布像素(最多 2 倍),繪圖座標仍是 W×H,手機上字與光帶較清楚
    this.dpr = canvas ? Math.min(2, Math.max(1, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1)) : 1;
    this.cv.width = Math.round(W * this.dpr); this.cv.height = Math.round(H * this.dpr);
    this.ctx = this.cv.getContext('2d');
    this.game = game;
    this.listeners = new Set(); // 階段四:狀態變了(角度、眼別、自動掃、掃描次數)通知外部
    this._eye = 'OD';
    this._angle = 90; // 光條線的方向(度)
    this._auto = true;
    this.slow = false;
    this.hintOn = game.mode !== 'exam'; // 顯示「順動/逆動」判讀(教學用)
    this.manualS = null;
    this.t = 0;
    this.s = 0; // 光帶目前的掃動位置(-1.1 ~ 1.1)
    this.last = performance.now();
    this.info = null;
    this.running = false;
    this.frameCbs = new Set(); // 每一幀畫完後通知(驗光儀窺孔跟著重畫)
    this.iris = ['#6b4a2f', '#4f7a8a', '#5d6f3f', '#7a5a3a'][game.patient.seed % 4];
    // 虹膜紋理(固定,每位受測者一樣)
    this.striae = Array.from({ length: 64 }, (_, i) => ({ a: (i / 64) * Math.PI * 2 + Math.sin(i * 12.9898 + game.patient.seed) * 0.05, l: 0.55 + ((Math.sin(i * 78.233 + game.patient.seed) * 43758.5453) % 1 + 1) % 1 * 0.45, d: i % 3 === 0 }));
    this.blink = 0;
    this.blinkAt = performance.now() + 2500 + Math.random() * 3000;
    this.blinkOn = true; // 眨眼開關(關掉後不再眨眼,方便觀察)
    // 2026-12-08 階段二(操作手感):停住時光條留在原位;idleHint 開啟時閒置會輕微擺動並提示「拖曳這裡掃描」
    this.restS = 0.45;
    this.idleHint = false;
    this.lastInteract = 0;
    // 只有光條真的掃過瞳孔中央才算一次掃描(每個手勢最多一次),點一下不算
    this.sweepCount = 0;
    this.onSweep = null; // (angle) => void
    this.onAngle = null; // (angle) => void:兩指旋轉時交給頁面同步套筒;沒有就直接改 this.angle
    this.prevS = null;
    this.gestureSwept = false;
    this.lastMoveAt = 0;
    if (canvas) this.bindPointer();
  }

  // 光條移到 s(手動:拖曳、鍵盤、外部握把)。跨過瞳孔中央(s 變號)才記一次掃描。
  moveTo(s, { fresh = false } = {}) {
    const now = performance.now();
    s = Math.max(-1.1, Math.min(1.1, s));
    if (fresh || now - this.lastMoveAt > 800) { this.prevS = null; this.gestureSwept = false; }
    const p = this.prevS;
    if (p !== null && p !== s && (p < 0 ? s >= 0 : s <= 0) && !this.gestureSwept) {
      this.gestureSwept = true;
      this.sweepCount++;
      this.onSweep?.(this.angle);
      this.notify();
    }
    this.prevS = s;
    this.lastMoveAt = now;
    this.lastInteract = now;
    return s;
  }

  // ===== 階段四:可外部控制的入口 =====
  // 外面只需要 setState(設定)與 subscribe(狀態變了通知我)。角度、眼別、自動掃直接指定屬性也會通知。
  get angle() { return this._angle; }
  set angle(v) { v = +v; if (!Number.isFinite(v) || v === this._angle) return; this._angle = v; this.notify(); }
  get eye() { return this._eye; }
  set eye(v) { if (v === this._eye) return; this._eye = v; this.notify(); }
  get auto() { return this._auto; }
  set auto(v) { v = !!v; if (v === this._auto) return; this._auto = v; this.notify(); }
  getState() {
    return { angle: this._angle, eye: this._eye, auto: this._auto, sweep: +(this.manualS ?? (this._auto ? this.s : this.restS)).toFixed(3), dragging: this.manualS !== null, sweepCount: this.sweepCount, blink: this.blinkOn };
  }
  // 掃描區上的點(-1..1,右、下為正)投影到光條掃動方向,與在畫布上拖曳同一套換算
  pointToS(x, y) {
    const phi = rad(this._angle + 90);
    return (x * Math.cos(phi) - y * Math.sin(phi)) * 1.2;
  }
  // patch:{angle, eye, auto, blink, sweep(-1.1..1.1)|point:[x,y], fresh(新手勢開始), release(手勢結束)}
  setState(p = {}) {
    if (p.angle !== undefined && Number.isFinite(+p.angle)) {
      const a = ((Math.round(+p.angle) - 1) % 180 + 180) % 180 + 1;
      if (this.onAngle) this.onAngle(a); else this.angle = a;
    }
    if (p.eye === 'OD' || p.eye === 'OS') this.eye = p.eye;
    if (p.auto !== undefined) this.auto = p.auto;
    if (p.blink !== undefined) this.blinkOn = !!p.blink;
    let s = null;
    if (Array.isArray(p.point) && p.point.every(Number.isFinite)) s = this.pointToS(p.point[0], p.point[1]);
    else if (p.sweep !== undefined && Number.isFinite(+p.sweep)) s = +p.sweep;
    if (s !== null) { this.auto = false; this.restS = this.moveTo(s, { fresh: !!p.fresh }); }
    if (p.release) { this.prevS = null; this.gestureSwept = false; }
    return this.getState();
  }
  subscribe(cb) { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  notify() {
    if (!this.listeners?.size || this.notifyQueued) return;
    this.notifyQueued = true;
    queueMicrotask(() => { this.notifyQueued = false; const st = this.getState(); for (const cb of this.listeners) { try { cb(st); } catch (e) { console.error(e); } } });
  }

  rotateBy(d) {
    const a = ((Math.round(this.angle + d) - 1) % 180 + 180) % 180 + 1;
    if (this.onAngle) this.onAngle(a); else this.angle = a;
    this.lastInteract = performance.now();
  }

  bindPointer() {
    const c = this.cv;
    const pos = (e) => {
      const r = c.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };
    const sAt = (e) => {
      const p = pos(e);
      const phi = rad(this.angle + 90);
      const ux = Math.cos(phi), uy = -Math.sin(phi);
      return ((p.x - W / 2) * ux + (p.y - H / 2) * uy) / 125;
    };
    // 兩指旋轉光條:兩指連線的角度變化 = 光條角度變化(逆時針為正)
    const pts = new Map();
    let twist = null;
    const lineAngle = () => { const [a, b] = [...pts.values()]; return Math.atan2(-(b.y - a.y), b.x - a.x) * 180 / Math.PI; };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { twist = { last: lineAngle(), acc: 0 }; this.manualS = null; return; }
      if (pts.size > 2 || twist) return;
      this.manualS = this.moveTo(sAt(e), { fresh: true });
    });
    c.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (twist && pts.size === 2) {
        const now = lineAngle();
        twist.acc += ((now - twist.last + 540) % 360) - 180; twist.last = now;
        const step = Math.trunc(twist.acc);
        if (step) { twist.acc -= step; this.rotateBy(step); }
        return;
      }
      if (this.manualS !== null) this.manualS = this.moveTo(sAt(e));
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (this.manualS !== null) this.restS = this.manualS;
      this.manualS = null;
      if (pts.size === 0) twist = null;
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    // 鍵盤:畫布可取得焦點,左右鍵移動光條掃過瞳孔
    if (c.hasAttribute && !c.hasAttribute('tabindex')) c.tabIndex = 0;
    const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    c.addEventListener('keydown', (e) => {
      const k = KEYS[e.key];
      if (!k) return;
      // 依光條掃動方向投影:直的光條用左右鍵、橫的光條用上下鍵,斜的兩組都可以
      const phi = rad(this.angle + 90);
      const dot = k[0] * Math.cos(phi) + k[1] * -Math.sin(phi);
      if (Math.abs(dot) < 0.3) return;
      e.preventDefault();
      this.restS = this.moveTo(this.restS + Math.sign(dot) * 0.12);
    });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (this.auto || this.manualS !== null) this.t += dt * (this.slow ? 0.3 : 1);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }

  // 一幀:更新掃動位置 → 畫大畫面 → 通知窺孔重畫
  draw() {
    const g = this.game;
    // 偶爾眨眼(約 180 ms)
    const now = performance.now();
    if (now > this.blinkAt + 180) this.blinkAt = now + 3000 + Math.random() * 4000;
    const bp = (now - this.blinkAt) / 180;
    this.blink = this.blinkOn && bp > 0 && bp < 1 ? 1 - Math.abs(bp * 2 - 1) : 0;
    if (this.manualS !== null) this.s = this.manualS;
    else if (this.auto) { this.s = Math.sin(this.t * 2 * Math.PI * 0.5) * 1.05; this.restS = this.s; }
    else this.s = this.restS + (this.isIdle(now) ? Math.sin(now / 320) * 0.05 : 0);
    this.info = this.computeInfo(this.eye);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.scene(this.ctx, this.eye, { overlay: true, streak: true });
    for (const cb of this.frameCbs) cb();
  }

  // 閒置:沒有自動掃、沒在拖、1.5 秒內沒有操作(只在 idleHint 開啟時)
  isIdle(now = performance.now()) {
    return this.idleHint && !this.auto && this.manualS === null && now - this.lastInteract > 1500;
  }

  // 檢影時實際要抵銷的工作距離度數:有放工作鏡片(+1/WD)時已被抵銷
  effectiveWD() {
    const g = this.game;
    return g.workLens ? g.wdD - workingLensD(g.wdCm) : g.wdD;
  }
  computeInfo(eye) {
    const g = this.game;
    return reflex(g.trueRx(eye), g.lens(eye), this.effectiveWD(), this.angle);
  }

  // 畫進驗光儀窺孔(方形 canvas,外觀由 CSS 裁成圓形)
  paintAperture(canvas, eye) {
    const size = canvas.width;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, size, size);
    const f = size / 250; // 只取眼睛中央約 250 單位寬(虹膜 + 瞳孔)
    ctx.setTransform(f, 0, 0, f, size / 2 - (W / 2) * f, size / 2 - (H / 2) * f);
    this.scene(ctx, eye, { overlay: false, streak: eye === this.eye });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // 畫一隻眼睛的檢影場景。streak=false 時只畫靜止的眼睛(沒有被檢影的那一眼)
  scene(ctx, eye, { overlay = true, streak = true } = {}) {
    const g = this.game;
    const info = streak ? (eye === this.eye && this.info ? this.info : this.computeInfo(eye)) : null;
    const cx = W / 2, cy = H / 2;
    const s = this.s;
    const phi = rad(this.angle + 90);
    const th = rad(this.angle);
    const ux = Math.cos(phi), uy = -Math.sin(phi);
    const Rb = 125;
    // 室內燈光:調暗 → 瞳孔放大、反射光對比清楚;燈太亮 → 瞳孔縮小、反射光被洗淡(前置要調暗燈光的原因)
    const dim = g.room.dim;
    const pupilR = (dim ? 38 : 26) * (1 + Math.sin(performance.now() / 900) * 0.015);
    const contrast = dim ? 1 : 0.55;

    ctx.fillStyle = '#080b0d'; ctx.fillRect(0, 0, W, H);
    // 臉 / 眼白
    ctx.save();
    const grd = ctx.createRadialGradient(cx, cy, 20, cx, cy, 190);
    grd.addColorStop(0, dim ? '#3a2a24' : '#7a5f52'); grd.addColorStop(1, dim ? '#161110' : '#3b2d27');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.ellipse(cx, cy, 190, 92, 0, 0, Math.PI * 2);
    ctx.fillStyle = dim ? '#4a403d' : '#a39890'; ctx.fill();
    // 虹膜(放射狀紋理 + 角膜緣)與瞳孔
    ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.fillStyle = this.iris; ctx.globalAlpha = dim ? 0.55 : 0.85; ctx.fill();
    ctx.lineWidth = 1.4;
    for (const st of this.striae) {
      ctx.strokeStyle = st.d ? 'rgba(0,0,0,.35)' : 'rgba(255,240,220,.16)';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(st.a) * (pupilR + 3), cy + Math.sin(st.a) * (pupilR + 3));
      ctx.lineTo(cx + Math.cos(st.a) * (pupilR + 3 + (75 - pupilR) * st.l), cy + Math.sin(st.a) * (pupilR + 3 + (75 - pupilR) * st.l));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(cx, cy, 77, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(10,8,6,.55)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, pupilR, 0, Math.PI * 2); ctx.fillStyle = '#050606'; ctx.fill();
    ctx.restore();
    if (!streak) { this.lids(ctx, dim); return; }

    // 光條(打在臉上)
    const px = cx + ux * s * Rb, py = cy + uy * s * Rb;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx, cy, 190, 92, 0, 0, Math.PI * 2); ctx.clip();
    ctx.translate(px, py); ctx.rotate(-th);
    const band = ctx.createLinearGradient(0, -14, 0, 14);
    band.addColorStop(0, 'rgba(255,238,190,0)'); band.addColorStop(0.5, 'rgba(255,238,190,0.62)'); band.addColorStop(1, 'rgba(255,238,190,0)');
    ctx.fillStyle = band; ctx.fillRect(-420, -14, 840, 28);
    ctx.restore();

    // 瞳孔內的反射光
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, pupilR, 0, Math.PI * 2); ctx.clip();
    const dist = Math.abs(s * Rb);
    const visible = Math.max(0, Math.min(1, 1.9 - dist / pupilR)); // 光條靠近瞳孔時才出現
    if (visible > 0) {
      const col = (a) => `rgba(255,${Math.round(90 + 70 * info.brightness)},${Math.round(40 + 30 * info.brightness)},${a * contrast})`;
      if (info.neutral) {
        ctx.fillStyle = col(0.95 * visible);
        ctx.fillRect(cx - pupilR, cy - pupilR, pupilR * 2, pupilR * 2);
      } else {
        const sgn = info.motion === 'with' ? 1 : -1;
        // 反射帶位置 = 光條位置 × 速度:越接近中和速度越快,快到整片瞳孔像一起閃
        const c = sgn * (s * Rb / pupilR) * info.speed * 0.9; // 瞳孔座標(以瞳孔半徑為單位)
        ctx.translate(cx + ux * c * pupilR, cy + uy * c * pupilR);
        ctx.rotate(-(th + rad(info.skew)));
        const w = info.width * pupilR * 2;
        const gr = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
        const peak = col(0.95 * visible * info.brightness + 0.1), flat = 0.32 * info.width; // 越寬中央越平,接近中和時像整片亮
        gr.addColorStop(0, col(0)); gr.addColorStop(0.5 - flat, peak); gr.addColorStop(0.5 + flat, peak); gr.addColorStop(1, col(0));
        ctx.fillStyle = gr; ctx.fillRect(-200, -w / 2, 400, w);
      }
    }
    ctx.restore();
    // 角膜反光:光條在角膜上的小亮點,位置跟著光條稍微移動
    if (dist < Rb * 0.9) {
      ctx.save();
      ctx.translate(cx + ux * s * 9 - 6, cy + uy * s * 9 - 8); ctx.rotate(-th);
      ctx.fillStyle = `rgba(255,252,240,${0.85 * (1 - dist / (Rb * 0.9))})`;
      ctx.beginPath(); ctx.ellipse(0, 0, 6, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    this.lids(ctx, dim);
    if (!overlay) return;

    // 方向提示(字放大,手機縮小後仍讀得到)
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2;
    ctx.font = '600 17px sans-serif';
    ctx.beginPath(); ctx.moveTo(34, H - 36); ctx.lineTo(34 + ux * 38, H - 36 + uy * 38); ctx.stroke();
    ctx.beginPath(); ctx.arc(34 + ux * 38, H - 36 + uy * 38, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillText(`光條 ${Math.round(this.angle)}° · 掃動 ${Math.round(info.sweepDir)}°`, 86, H - 28);
    ctx.textAlign = 'right';
    ctx.fillText(`${eye === 'OD' ? '右眼 OD' : '左眼 OS'} · ${g.wdCm} cm${g.workLens ? ' · 工作鏡片 +' + workingLensD(g.wdCm).toFixed(2) : ''}`, W - 14, 26);
    ctx.textAlign = 'left';
    // 光條離瞳孔太遠時瞳孔全黑:非自動掃描時提示把光條拉回(只講位置,不透露順/逆動)
    const idle = this.isIdle();
    if ((visible === 0 && !this.auto) || idle) {
      const msg = visible === 0 ? '把光條移回瞳孔(拖曳畫面)' : '← 拖曳這裡掃描 →';
      ctx.font = '700 18px sans-serif';
      const mw = ctx.measureText(msg).width + 24;
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(cx - mw / 2, cy + 86, mw, 30, 15); else ctx.rect(cx - mw / 2, cy + 86, mw, 30); ctx.fill();
      ctx.fillStyle = '#ffe2a8'; ctx.textAlign = 'center';
      ctx.fillText(msg, cx, cy + 107);
      ctx.textAlign = 'left';
    }
    if (this.hintOn) {
      // 殘餘度數只在上帝視角顯示,平常只提示動向,要自己判斷還差多少
      const txt = `${info.neutral ? '中和' : info.motion === 'with' ? '順動 → 加正' : '逆動 → 減正'}${g.god ? `  (${info.r > 0 ? '+' : ''}${info.r.toFixed(2)}D)` : ''}`;
      ctx.font = '700 19px sans-serif';
      const tw = ctx.measureText(txt).width + 24;
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(10, 8, tw, 34, 17); else ctx.rect(10, 8, tw, 34); ctx.fill();
      ctx.fillStyle = info.neutral ? '#86e0a4' : info.motion === 'with' ? '#ffcf70' : '#8fd0ff';
      ctx.fillText(txt, 22, 32);
    }
    ctx.restore();
  }

  // 眨眼:上眼瞼蓋下來(下眼瞼稍微往上)
  lids(ctx, dim) {
    const b = this.blink;
    if (!b) return;
    const cx = W / 2, cy = H / 2;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx, cy, 192, 94, 0, 0, Math.PI * 2); ctx.clip();
    // 眼瞼邊緣是弧形:兩端固定在眼角,中間往下(上眼瞼)/往上(下眼瞼)
    const yUp = cy - 94 + 188 * b * 0.82, yLo = cy + 94 - 188 * b * 0.18;
    const L = cx - 200, R = cx + 200;
    ctx.fillStyle = dim ? '#33241f' : '#6f554a';
    ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(L, cy); ctx.quadraticCurveTo(cx, 2 * yUp - cy, R, cy); ctx.lineTo(R, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(L, H); ctx.lineTo(L, cy); ctx.quadraticCurveTo(cx, 2 * yLo - cy, R, cy); ctx.lineTo(R, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(L, cy); ctx.quadraticCurveTo(cx, 2 * yUp - cy, R, cy); ctx.stroke();
    ctx.restore();
  }
}

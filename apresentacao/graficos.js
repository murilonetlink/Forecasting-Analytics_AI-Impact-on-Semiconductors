'use strict';
/* Utilitários e gráficos em canvas (sem dependências). Coordenadas em unidades do mundo, independentes do zoom da câmera. */
const C = {gold: '#D9A441', gold2: '#8F6E2C', mem: '#5AA9DC', gpu: '#E2664B', ok: '#5BBE8A', silk: '#E4EDE6', dim: '#8FA79A', line: '#1F4335',
  grid: '#173629', violet: '#A58BE0', bad: '#E2664B', pcb: '#0C1B15'};
const MONO = '"Cascadia Mono",Consolas,ui-monospace,monospace';

const fmtN = (x, d = 0) => (x == null || isNaN(x)) ? '–' : x.toLocaleString('pt-BR', {minimumFractionDigits: d, maximumFractionDigits: d});
const fmtS = (x, d = 1) => (x >= 0 ? '+' : '−') + fmtN(Math.abs(x), d);
const fmtPct = (x, d = 0, s = false) => (s ? fmtS(x, d) : fmtN(x, d)) + '%';
const fmtP = p => p < 0.001 ? '< 0,001' : fmtN(p, 3);
const DT = t => new Date(t * 864e5);
const fmtData = t => { const d = DT(t); return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear(); };
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const fmtMesAno = t => { const d = DT(t); return MES[d.getUTCMonth()] + '/' + d.getUTCFullYear(); };
const ano = t => DT(t).getUTCFullYear();
const jan1 = y => Date.UTC(y, 0, 1) / 864e5;
const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

const ease = {out: t => 1 - Math.pow(1 - t, 3), io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, lin: t => t};
function anim(ms, fn, e = ease.out) {
  return new Promise(res => {
    const t0 = performance.now();
    const passo = now => {
      const k = Math.min(1, (now - t0) / ms);
      fn(e(k), k);
      if (k < 1) requestAnimationFrame(passo); else res();
    };
    requestAnimationFrame(passo);
  });
}

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}

function nice(a, b, n = 5) {
  const span = (b - a) || 1, s0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(s0))), er = s0 / mag;
  const st = (er >= 7.5 ? 10 : er >= 3.5 ? 5 : er >= 1.5 ? 2 : 1) * mag, out = [];
  for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-9; v += st) out.push(+v.toFixed(10));
  return out;
}
function logTicks(a, b) {
  const out = [];
  if (!(a > 0) || !(b > a)) return out;
  for (let e = Math.floor(Math.log10(a)); e <= Math.ceil(Math.log10(b)); e++)
    for (const m of [1, 2, 5]) { const v = m * Math.pow(10, e); if (v >= a && v <= b) out.push(v); }
  return out;
}
function bisect(t, x) {
  let lo = 0, hi = t.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] < x) lo = m + 1; else hi = m; }
  return lo > 0 && Math.abs(t[lo - 1] - x) < Math.abs(t[lo] - x) ? lo - 1 : lo;
}

class Chart {
  constructor(host, o = {}) {
    this.host = host; this.o = o; this.p = 1; this.hov = null;
    this.cv = document.createElement('canvas'); host.appendChild(this.cv);
    this.cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
    const ps = getComputedStyle(host).position; if (!ps || ps === 'static') host.style.position = 'relative';
    if (window.ResizeObserver) new ResizeObserver(() => { if (host.clientWidth !== this.w || host.clientHeight !== this.h) this.draw(); }).observe(host);
    this.ctx = this.cv.getContext('2d');
    this.tip = el('div', 'tip'); host.appendChild(this.tip);
    this.pad = Object.assign({l: 74, r: 22, t: 16, b: 40}, o.pad || {});
    if (o.hover !== false) {
      host.addEventListener('mousemove', e => this.move(e));
      host.addEventListener('mouseleave', () => { this.hov = null; this.tip.style.display = 'none'; this.draw(); });
    }
    if (o.onclick) host.addEventListener('click', e => o.onclick(this, this.local(e)));
    if (o.ondrag) {
      let down = false;
      host.addEventListener('mousedown', e => { down = true; o.ondrag(this, this.local(e)); });
      window.addEventListener('mouseup', () => down = false);
      host.addEventListener('mousemove', e => { if (down) o.ondrag(this, this.local(e)); });
    }
  }
  local(e) {
    const r = this.host.getBoundingClientRect();
    return {x: (e.clientX - r.left) * (this.host.clientWidth / (r.width || 1)), y: (e.clientY - r.top) * (this.host.clientHeight / (r.height || 1))};
  }
  size() {
    const w = this.host.clientWidth, h = this.host.clientHeight, q = Math.min(2.6, (window.devicePixelRatio || 1) * 1.4);
    if (w !== this.w || h !== this.h || q !== this.q) {
      this.w = w; this.h = h; this.q = q;
      this.cv.width = Math.max(1, Math.round(w * q)); this.cv.height = Math.max(1, Math.round(h * q));
    }
    this.ctx.setTransform(this.q, 0, 0, this.q, 0, 0);
    this.ctx.clearRect(0, 0, w, h);
    return [w, h];
  }
  set(o) { Object.assign(this.o, o); this.draw(); return this; }
  async reveal(ms = 1800, e = ease.out) { await anim(ms, k => { this.p = k; this.draw(); }, e); }
  showTip(html, x, y) {
    const t = this.tip; t.innerHTML = html; t.style.display = 'block';
    const w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.max(4, Math.min(x + 18, this.w - w - 4)) + 'px';
    t.style.top = Math.max(4, Math.min(y - h - 10, this.h - h - 4)) + 'px';
  }
}

/* Séries temporais (ou x numérico), com faixas, marcadores, linhas de referência e dica no hover. */
class TS extends Chart {
  constructor(host, o) { super(host, Object.assign({series: []}, o)); this.pulses = []; this.draw(); }
  ext() {
    const o = this.o; let xa = Infinity, xb = -Infinity, ya = Infinity, yb = -Infinity;
    const ds = o.xdom || [-Infinity, Infinity];
    const add = (t, v) => { for (let i = 0; i < t.length; i++) { const x = t[i]; if (x < ds[0] || x > ds[1]) continue; const y = v[i]; if (y == null || isNaN(y) || (o.ylog && y <= 0)) continue; if (x < xa) xa = x; if (x > xb) xb = x; if (y < ya) ya = y; if (y > yb) yb = y; } };
    for (const s of o.series) if (s.show !== false && !s.noext) add(s.t, s.v);
    for (const b of o.bands || []) { add(b.t, b.lo); add(b.t, b.hi); }
    for (const l of o.hl || []) { if (l.y < ya) ya = l.y; if (l.y > yb) yb = l.y; }
    return {xa, xb, ya, yb};
  }
  draw() {
    const [w, h] = this.size(), ctx = this.ctx, o = this.o, P = o.bare ? {l: 3, r: 3, t: 3, b: 3} : this.pad;
    const e = this.ext(); let xa = o.xdom ? o.xdom[0] : e.xa, xb = o.xdom ? o.xdom[1] : e.xb;
    let ya = o.ydom ? o.ydom[0] : e.ya, yb = o.ydom ? o.ydom[1] : e.yb;
    if (!isFinite(xa)) { xa = 0; xb = 1; } if (!isFinite(ya)) { ya = 0; yb = 1; }
    if (o.ylog && !(ya > 0)) { ya = 1; yb = Math.max(yb, 10); }
    if (!o.ydom) { if (o.ylog) { ya *= .9; yb *= 1.1; } else { const m = (yb - ya) * .07 || 1; ya -= m; yb += m; if (o.ymin0) ya = Math.max(0, ya); } }
    const x0 = P.l, x1 = w - P.r, y0 = P.t, y1 = h - P.b;
    const sx = t => x0 + (t - xa) / ((xb - xa) || 1) * (x1 - x0);
    const sy = o.ylog ? (v => y1 - (Math.log(v) - Math.log(ya)) / (Math.log(yb) - Math.log(ya)) * (y1 - y0)) : (v => y1 - (v - ya) / ((yb - ya) || 1) * (y1 - y0));
    this.sx = sx; this.sy = sy; this.dom = {xa, xb, ya, yb}; this.box = {x0, x1, y0, y1};
    const lim = xa + (xb - xa) * this.p;

    ctx.font = `17px ${MONO}`; ctx.textBaseline = 'middle';
    if (!o.bare) {
      ctx.strokeStyle = C.grid; ctx.fillStyle = C.dim; ctx.lineWidth = 1;
      const yt = o.ylog ? logTicks(ya, yb) : nice(ya, yb, Math.max(3, Math.round((y1 - y0) / 70)));
      ctx.textAlign = 'right';
      for (const v of yt) { const y = sy(v); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.fillText(o.yfmt ? o.yfmt(v) : fmtN(v, Math.abs(v) < 10 && v % 1 ? 1 : 0), x0 - 10, y); }
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      if (o.xnum) {
        for (const v of nice(xa, xb, 6)) { const x = sx(v); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.fillText(o.xfmt ? o.xfmt(v) : fmtN(v, 0), x, y1 + 10); }
      } else {
        const ya_ = ano(xa), yb_ = ano(xb), step = Math.max(1, Math.ceil((yb_ - ya_) / Math.max(2, Math.floor((x1 - x0) / 120))));
        for (let yr = Math.ceil(ya_ / step) * step; yr <= yb_ + 1; yr += step) { const t = jan1(yr); if (t < xa || t > xb) continue; const x = sx(t); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.fillText(String(yr), x, y1 + 10); }
      }
      if (o.xlab) { ctx.fillStyle = C.dim; ctx.textAlign = 'center'; ctx.fillText(o.xlab, (x0 + x1) / 2, h - 20); }
    }
    ctx.save(); ctx.beginPath(); ctx.rect(x0 - 1, y0 - 4, x1 - x0 + 2, y1 - y0 + 8); ctx.clip();
    for (const r of o.regions || []) { ctx.fillStyle = r.color; const a = sx(Math.max(r.x0, xa)), b = sx(Math.min(r.x1, xb)); ctx.fillRect(a, y0, b - a, y1 - y0); }
    for (const b of o.bands || []) {
      ctx.beginPath(); let n = 0;
      for (let i = 0; i < b.t.length; i++) { if (b.t[i] > lim) break; const x = sx(b.t[i]), y = sy(b.hi[i]); n ? ctx.lineTo(x, y) : ctx.moveTo(x, y); n++; }
      for (let i = Math.min(b.t.length, n) - 1; i >= 0; i--) ctx.lineTo(sx(b.t[i]), sy(b.lo[i]));
      ctx.closePath(); ctx.fillStyle = b.color; ctx.fill();
    }
    for (const l of o.hl || []) { ctx.strokeStyle = l.color || C.dim; ctx.lineWidth = l.w || 2; ctx.setLineDash(l.dash || [8, 8]); const y = sy(l.y); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.setLineDash([]); if (l.label) { ctx.fillStyle = l.color || C.dim; ctx.textAlign = l.right ? 'right' : 'left'; ctx.textBaseline = l.right ? 'top' : 'bottom'; ctx.fillText(l.label, l.right ? x1 - 8 : x0 + 8, l.right ? y + 4 : y - 4); } }
    for (const l of o.vl || []) { if (l.x < xa || l.x > xb) continue; ctx.strokeStyle = l.color || C.dim; ctx.lineWidth = l.w || 2; ctx.setLineDash(l.dash || [8, 8]); const x = sx(l.x); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.setLineDash([]); if (l.label) { ctx.fillStyle = l.color || C.dim; ctx.textAlign = l.right ? 'right' : 'left'; ctx.textBaseline = 'top'; ctx.fillText(l.label, l.right ? x - 8 : x + 8, y0 + 6); } }
    for (const s of o.series) {
      if (s.show === false) continue;
      const t = s.t, v = s.v; ctx.beginPath(); let started = false, lastx = 0, lasty = 0, firstx = 0;
      for (let i = 0; i < t.length; i++) {
        const tt = t[i]; if (tt < xa) continue; if (tt > xb) break;
        const vv = v[i]; if (vv == null || isNaN(vv) || (o.ylog && vv <= 0)) { started = false; continue; }
        if (tt > lim) { if (started && i > 0) { const f = (lim - t[i - 1]) / ((tt - t[i - 1]) || 1), vp = v[i - 1] + (vv - v[i - 1]) * f; lastx = sx(lim); lasty = sy(vp); ctx.lineTo(lastx, lasty); } break; }
        const x = sx(tt), y = sy(vv); if (!started) { ctx.moveTo(x, y); firstx = x; started = true; } else ctx.lineTo(x, y); lastx = x; lasty = y;
      }
      ctx.strokeStyle = s.color; ctx.lineWidth = s.w || 2.4; ctx.lineJoin = 'round'; ctx.setLineDash(s.dash || []);
      if (s.glow) { ctx.shadowColor = s.color; ctx.shadowBlur = 14; }
      ctx.stroke(); ctx.shadowBlur = 0; ctx.setLineDash([]);
      if (s.fill && started) { ctx.lineTo(lastx, y1); ctx.lineTo(firstx, y1); ctx.closePath(); ctx.fillStyle = s.fill; ctx.fill(); }
      if (s.dot && started && this.p < 1) { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(lastx, lasty, 6, 0, 7); ctx.fill(); }
    }
    if (o.after) o.after(ctx, sx, sy, this, lim);
    ctx.restore();
    // marcadores (eventos)
    for (const m of o.markers || []) {
      if (m.t < xa || m.t > xb || m.t > lim) continue;
      const x = sx(m.t), y = y1 - 11, r = m.r || 7; ctx.fillStyle = m.color || C.gold; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill();
      if (m.big) { ctx.strokeStyle = m.color || C.gold; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y - r); ctx.stroke(); ctx.setLineDash([]); }
    }
    const now = performance.now();
    this.pulses = this.pulses.filter(p => now - p.t0 < 1400);
    for (const p of this.pulses) { const k = (now - p.t0) / 1400, x = sx(p.t), y = y1 - 11; ctx.strokeStyle = hexA(p.color || C.gold, 1 - k); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 8 + k * 46, 0, 7); ctx.stroke(); }
    if (this.pulses.length && !this.raf) { this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
    // dica
    if (this.hov && !o.bare && o.hover !== false) this.drawHover(ctx);
  }
  pulse(t, color) { this.pulses.push({t, color, t0: performance.now()}); this.draw(); }
  drawHover(ctx) {
    const o = this.o, {x0, x1, y0, y1} = this.box, hv = this.hov;
    if (hv.mk) { this.showTip(hv.mk.html || `<b>${hv.mk.label}</b>`, hv.x, hv.y); return; }
    const x = this.sx(hv.t); ctx.strokeStyle = hexA(C.silk, .45); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    let html = o.tipfn ? o.tipfn(hv.t, hv.i, this) : null;
    if (html == null) {
      html = `<b>${o.xnum ? (o.xfmt ? o.xfmt(hv.t) : fmtN(hv.t, 0)) : fmtData(hv.t)}</b>`;
      for (const s of o.series) { if (s.show === false || s.hidetip) continue; const i = bisect(s.t, hv.t); if (i == null || s.v[i] == null) continue; ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(this.sx(s.t[i]), this.sy(s.v[i]), 5, 0, 7); ctx.fill(); html += `<br><span style="color:${s.color}">●</span> ${s.name || ''} ${s.fmt ? s.fmt(s.v[i]) : fmtN(s.v[i], 1)}`; }
    }
    this.showTip(html, hv.x, hv.y);
  }
  move(e) {
    if (!this.sx) return;
    const {x, y} = this.local(e), o = this.o, {x0, x1} = this.box;
    if (x < x0 || x > x1) { this.hov = null; this.tip.style.display = 'none'; this.draw(); return; }
    const t = this.dom.xa + (x - x0) / (x1 - x0) * (this.dom.xb - this.dom.xa);
    let mk = null;
    for (const m of o.markers || []) { if (m.t > this.dom.xa + (this.dom.xb - this.dom.xa) * this.p) continue; if (Math.abs(this.sx(m.t) - x) < 11) { mk = m; break; } }
    const s0 = o.series.find(s => s.show !== false);
    this.hov = {t, x, y, mk, i: s0 ? bisect(s0.t, t) : 0};
    this.draw();
  }
}

/* Barras (verticais ou horizontais) com faixa opcional (ex.: intervalo de confiança do correlograma). */
class Bars extends Chart {
  constructor(host, o) { super(host, o); this.draw(); }
  draw() {
    const [w, h] = this.size(), ctx = this.ctx, o = this.o, d = o.data || [], P = this.pad;
    const x0 = P.l, x1 = w - P.r, y0 = P.t, y1 = h - P.b, p = this.p;
    ctx.font = `17px ${MONO}`;
    let lo = o.dom ? o.dom[0] : Math.min(0, ...d.map(b => b.v)), hi = o.dom ? o.dom[1] : Math.max(0, ...d.map(b => b.v));
    if (!o.dom) { const m = (hi - lo) * .12 || 1; if (hi > 0) hi += m; if (lo < 0) lo -= m; }
    this.boxes = [];
    if (o.h) {
      const sx = v => x0 + (v - lo) / (hi - lo) * (x1 - x0), bh = (y1 - y0) / d.length;
      ctx.strokeStyle = C.grid; ctx.fillStyle = C.dim; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (const v of nice(lo, hi, 5)) { const x = sx(v); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.fillText(o.fmt ? o.fmt(v) : fmtN(v, 0), x, y1 + 8); }
      d.forEach((b, i) => {
        const y = y0 + i * bh + bh * .16, hh = bh * .68, xa = sx(0), xb = sx(lo + (b.v - lo) * p) , xv = sx(b.v * p);
        ctx.fillStyle = b.c || C.gold; ctx.fillRect(Math.min(xa, xv), y, Math.abs(xv - xa), hh);
        if (b.win) { ctx.strokeStyle = C.gold; ctx.lineWidth = 3; ctx.strokeRect(Math.min(xa, xv) - 2, y - 2, Math.abs(xv - xa) + 4, hh + 4); }
        ctx.fillStyle = C.silk; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.font = `20px ${MONO}`; ctx.fillText(b.l, x0 - 12, y + hh / 2);
        ctx.textAlign = 'left'; ctx.fillStyle = b.c || C.gold; ctx.fillText((o.vfmt ? o.vfmt(b.v) : fmtN(b.v, 0)), Math.max(xa, xv) + 12, y + hh / 2); ctx.font = `17px ${MONO}`;
        this.boxes.push({x: x0, y, w: x1 - x0, h: hh, b});
      });
    } else {
      const sy = v => y1 - (v - lo) / (hi - lo) * (y1 - y0), bw = (x1 - x0) / d.length;
      ctx.strokeStyle = C.grid; ctx.fillStyle = C.dim; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (const v of nice(lo, hi, 4)) { const y = sy(v); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.fillText(o.fmt ? o.fmt(v) : fmtN(v, 2), x0 - 10, y); }
      if (o.band) { ctx.fillStyle = hexA(C.dim, .2); ctx.fillRect(x0, sy(o.band[1]), x1 - x0, sy(o.band[0]) - sy(o.band[1])); }
      if (o.bandv && d.length) {
        // faixa que muda a cada defasagem (Bartlett): meia-largura por barra
        ctx.fillStyle = hexA(C.dim, .2); ctx.beginPath();
        d.forEach((b, i) => { const x = x0 + (i + .5) * bw, y = sy(o.bandv[i]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        for (let i = d.length - 1; i >= 0; i--) ctx.lineTo(x0 + (i + .5) * bw, sy(-o.bandv[i]));
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = C.dim; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x0, sy(0)); ctx.lineTo(x1, sy(0)); ctx.stroke();
      d.forEach((b, i) => {
        const x = x0 + i * bw + bw * .14, ww = bw * .72, vy = sy(b.v * p), zy = sy(0);
        ctx.fillStyle = b.c || C.mem; ctx.fillRect(x, Math.min(vy, zy), ww, Math.abs(vy - zy) || 1);
        if (b.l != null && (!o.every || i % o.every === 0)) { ctx.fillStyle = C.dim; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(b.l, x + ww / 2, y1 + 8); }
        this.boxes.push({x: x0 + i * bw, y: y0, w: bw, h: y1 - y0, b});
      });
    }
    if (this.hov && o.hover !== false) {
      const hb = this.boxes.find(r => this.hov.x >= r.x && this.hov.x <= r.x + r.w && this.hov.y >= r.y - 20 && this.hov.y <= r.y + r.h + 20);
      if (hb) this.showTip(o.tipfn ? o.tipfn(hb.b) : `<b>${hb.b.l}</b><br>${o.vfmt ? o.vfmt(hb.b.v) : fmtN(hb.b.v, 3)}${hb.b.sub ? '<br>' + hb.b.sub : ''}`, this.hov.x, this.hov.y); else this.tip.style.display = 'none';
    }
  }
  move(e) { const {x, y} = this.local(e); this.hov = {x, y}; this.draw(); }
}

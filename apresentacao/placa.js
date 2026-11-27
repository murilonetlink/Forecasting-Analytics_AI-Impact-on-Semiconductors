'use strict';
/* Motor da apresentação "A Placa": mundo (placa de circuito), câmera, trilhas, HUD, navegação por batidas,
   enquetes, cronômetro (bateria), janela do apresentador, busca e som opcional. */
const D = DADOS;
const IDX = D.idx;
const ZONAS = [];
const ST = {idx: 'mem', z: 0, b: 0, prog: -1, t0: null, parado: false, acum: 0, equipe: D.equipe.length || 3, som: false, mapa: false, falas: {}, votos: {}, poll: null};
try { Object.assign(ST.falas, JSON.parse(localStorage.getItem('placa.falas') || '{}')); } catch (e) {}

const VW = () => window.innerWidth, VH = () => window.innerHeight;
const cam = {x: 0, y: 0, k: 1};
let world, hud, boardSvg, voo = 0, pouso = null;
const buses = [];

function zona(def) { ZONAS.push(def); return def; }

/* ---------------------------------------------------------------- câmera */
function aplicarCam() { world.style.transform = `translate(${VW() / 2 - cam.x * cam.k}px,${VH() / 2 - cam.y * cam.k + 6}px) scale(${cam.k})`; }
function fitK(f) { return Math.min(VW() / (f.w * 1.02), (VH() - 112) / f.h); }
function focoDe(z, b, incluirMapa = true) {
  const bt = z.beats[b], fb = bt && (!bt.mapa || incluirMapa) && bt.foco;
  return (typeof fb === 'function' ? fb() : fb) || {x: z.pos[0], y: z.pos[1], w: z.w + 70, h: z.h + 90};
}
function concluirVoo(id) {
  if (id !== voo) return;
  const entrar = pouso; pouso = null;
  document.body.classList.remove('em-voo');
  if (entrar) entrar();
}
function voar(f, ms = 1600, {mapa = false, enter = null} = {}) {
  const id = ++voo, a = {x: cam.x, y: cam.y, k: cam.k}, bk = fitK(f);
  const dist = Math.hypot(f.x - a.x, f.y - a.y), dip = Math.min(1, dist / 3600);
  pouso = enter; document.body.classList.toggle('em-voo', mapa);
  return anim(ms, (e, k) => {
    if (id !== voo) return;
    cam.x = a.x + (f.x - a.x) * e; cam.y = a.y + (f.y - a.y) * e;
    cam.k = (a.k + (bk - a.k) * e) * (1 - 4 * k * (1 - k) * dip * .5);
    aplicarCam();
  }, ease.io).then(() => concluirVoo(id));
}
function saltar(f) { voo++; cam.x = f.x; cam.y = f.y; cam.k = fitK(f); aplicarCam(); concluirVoo(voo); }

/* ---------------------------------------------------------------- placa: trilhas e decoração */
function rotaBus(a, b, n, gap = 24) {
  const dy = i => (i - (n - 1) / 2) * 24;
  const xmBase = a.dir === b.dir ? (a.x + b.x) / 2 : (a.dir === 'E' ? Math.max(a.x, b.x) + 170 : Math.min(a.x, b.x) - 170);
  const tentativas = [];
  for (const s of [1, -1]) for (const rev of [false, true]) tentativas.push({s, rev});
  const cham = 34;
  for (const t of tentativas) {
    const linhas = [];
    for (let i = 0; i < n; i++) {
      const xm = xmBase + (t.s > 0 ? i : n - 1 - i) * gap * (a.dir === 'W' && a.dir !== b.dir ? -1 : 1);
      const ya = a.y + dy(i), yb = b.y + dy(t.rev ? n - 1 - i : i);
      linhas.push([[a.x, ya], [xm, ya], [xm, yb], [b.x, yb]]);
    }
    if (!cruza(linhas)) return linhas.map(p => chanfro(p, cham));
  }
  return tentativas.length ? (() => { const l = []; for (let i = 0; i < n; i++) { const xm = xmBase + i * gap, ya = a.y + dy(i), yb = b.y + dy(i); l.push(chanfro([[a.x, ya], [xm, ya], [xm, yb], [b.x, yb]], cham)); } return l; })() : [];
}
function cruza(linhas) {
  const segs = linhas.map(p => p.slice(1).map((q, i) => [p[i], q]));
  const inter = (p1, p2, p3, p4) => {
    const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]); if (!d) return false;
    const u = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d, v = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
    return u > .001 && u < .999 && v > .001 && v < .999;
  };
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++)
    for (const s1 of segs[i]) for (const s2 of segs[j]) if (inter(s1[0], s1[1], s2[0], s2[1])) return true;
  return false;
}
function chanfro(pts, c) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
    const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), r = Math.min(c, l1 / 2, l2 / 2);
    if (r < 1) { d += ` L${p1[0]} ${p1[1]}`; continue; }
    const a = [p1[0] - (p1[0] - p0[0]) / l1 * r, p1[1] - (p1[1] - p0[1]) / l1 * r], b = [p1[0] + (p2[0] - p1[0]) / l2 * r, p1[1] + (p2[1] - p1[1]) / l2 * r];
    d += ` L${a[0]} ${a[1]} L${b[0]} ${b[1]}`;
  }
  const u = pts[pts.length - 1]; return d + ` L${u[0]} ${u[1]}`;
}
function rng(seed) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }

function construirPlaca() {
  const NS = 'http://www.w3.org/2000/svg';
  const rects = ZONAS.map(z => ({x0: z.pos[0] - z.w / 2, y0: z.pos[1] - z.h / 2, x1: z.pos[0] + z.w / 2, y1: z.pos[1] + z.h / 2}));
  const minx = Math.min(...rects.map(r => r.x0)) - 900, maxx = Math.max(...rects.map(r => r.x1)) + 900;
  const miny = Math.min(...rects.map(r => r.y0)) - 700, maxy = Math.max(...rects.map(r => r.y1)) + 700;
  ST.bounds = {x0: minx, y0: miny, x1: maxx, y1: maxy};
  boardSvg = document.createElementNS(NS, 'svg');
  boardSvg.id = 'board'; boardSvg.setAttribute('width', maxx - minx); boardSvg.setAttribute('height', maxy - miny);
  boardSvg.style.left = minx + 'px'; boardSvg.style.top = miny + 'px'; boardSvg.setAttribute('viewBox', `${minx} ${miny} ${maxx - minx} ${maxy - miny}`);
  boardSvg.innerHTML = `<defs><pattern id="gr" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M80 0H0V80" fill="none" stroke="#10281e" stroke-width="2"/></pattern></defs>
    <rect x="${minx}" y="${miny}" width="${maxx - minx}" height="${maxy - miny}" fill="url(#gr)" opacity=".9"/>`;
  // decoração (resistores, capacitores, furos)
  const R = rng(7), deco = document.createElementNS(NS, 'g');
  const livre = (x, y, m = 140) => !rects.some(r => x > r.x0 - m && x < r.x1 + m && y > r.y0 - m && y < r.y1 + m);
  const nomes = ['R', 'C', 'L', 'D', 'Q'];
  for (let i = 0, n = 0; i < 900 && n < 150; i++) {
    const x = minx + R() * (maxx - minx), y = miny + R() * (maxy - miny); if (!livre(x, y, 380)) continue; n++;
    const w = 50 + R() * 50, h = 20 + R() * 16, vert = R() > .5, rr = vert ? [h, w] : [w, h];
    deco.innerHTML += `<rect class="deco" x="${x}" y="${y}" width="${rr[0]}" height="${rr[1]}" rx="4"/><rect class="pad" x="${x - 8}" y="${y + rr[1] / 2 - 6}" width="12" height="12" rx="2" opacity=".4"/>
      <text class="deco-t" x="${x}" y="${y - 10}">${nomes[(R() * 5) | 0]}${(R() * 40) | 0}</text>`;
  }
  for (let i = 0, n = 0; i < 1500 && n < 220; i++) {
    const x = minx + R() * (maxx - minx), y = miny + R() * (maxy - miny); if (!livre(x, y, 260)) continue; n++;
    deco.innerHTML += `<circle class="via" cx="${x}" cy="${y}" r="${8 + R() * 8}"/>`;
  }
  boardSvg.appendChild(deco);
  // trilhas entre zonas consecutivas
  const cores = [C.gold, C.mem, C.gpu, C.ok, C.violet, C.gold, C.mem, C.gpu, C.ok, C.violet, C.gold, C.mem];
  for (let i = 0; i < ZONAS.length - 1; i++) {
    const A = ZONAS[i], B = ZONAS[i + 1], ax = A.pos[0], bx = B.pos[0];
    let pa, pb;
    const aw = A.w / 2, bw = B.w / 2;
    if (bx - ax > 900) { pa = {x: ax + aw + 30, y: A.pos[1], dir: 'E'}; pb = {x: bx - bw - 30, y: B.pos[1], dir: 'E'}; }
    else if (ax - bx > 900) { pa = {x: ax - aw - 30, y: A.pos[1], dir: 'W'}; pb = {x: bx + bw + 30, y: B.pos[1], dir: 'W'}; }
    else if (ax + bx > 0 && ax > (minx + maxx) / 2) { pa = {x: ax + aw + 30, y: A.pos[1], dir: 'E'}; pb = {x: bx + bw + 30, y: B.pos[1], dir: 'W'}; }
    else { pa = {x: ax - aw - 30, y: A.pos[1], dir: 'W'}; pb = {x: bx - bw - 30, y: B.pos[1], dir: 'E'}; }
    const linhas = rotaBus(pa, pb, 5);
    const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'bus'); g.style.setProperty('--c', cores[i % cores.length]);
    const lit = [];
    linhas.forEach((d, k) => {
      g.innerHTML += `<path class="base" d="${d}"/><path class="lit" d="${d}"/><path class="fluxo" d="${d}" style="animation-delay:${-k * .45}s"/>`;
    });
    boardSvg.appendChild(g); buses.push(g);
  }
  world.appendChild(boardSvg);
}
function energizar(i) {
  const g = buses[i]; if (!g || g.classList.contains('on')) return;
  g.classList.add('on');
  g.querySelectorAll('.lit').forEach(p => {
    const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.getBoundingClientRect();
    p.style.transition = 'stroke-dashoffset 1.9s cubic-bezier(.5,0,.2,1)'; p.style.strokeDashoffset = 0;
    setTimeout(() => { p.style.strokeDasharray = 'none'; p.style.transition = 'none'; }, 2100);
  });
}

/* ---------------------------------------------------------------- zonas (DOM) */
function construirZonas() {
  ZONAS.forEach((z, zi) => {
    z.w = z.w || 1840; z.h = z.h || 1030;
    const r = el('div', 'zona'); r.style.left = (z.pos[0] - z.w / 2) + 'px'; r.style.top = (z.pos[1] - z.h / 2) + 'px'; r.style.width = z.w + 'px'; r.style.height = z.h + 'px';
    ['t', 'b', 'l', 'r'].forEach(s => r.appendChild(el('div', 'pin ' + s)));
    if (!z.semCabeca) r.appendChild(el('div', 'zh', `<span class="ref">${z.ref}</span><div class="zt"><div class="kick">${z.kicker || ''}</div><div class="ztitulo">${z.nome}</div></div><div class="zdir"></div>`));
    z.zdir = r.querySelector('.zdir');
    z.cont = el('div', 'zc'); z.cont.style.cssText = z.semCabeca ? 'position:absolute;inset:0' : `position:relative;height:${z.h - 108 - 112 - 26}px`;
    r.appendChild(z.cont); z.root = r; z.i = zi;
    world.appendChild(r);
    z.build && z.build(z.cont, z);
    // etiqueta do modo mapa
    const etq = el('div', 'etq', `<div class="r">${z.ref}</div><div class="n">${z.nome}</div><div class="led off"></div>`);
    pos(etq, z.pos[0] - z.w / 2, z.pos[1] - z.h / 2, z.w, z.h);
    etq.addEventListener('click', () => ir(zi, 0, 1));
    z.etq = etq; world.appendChild(etq);
  });
}
function aplicarBatida(z, b) {
  z.root.querySelectorAll('[data-b],[data-bx],[data-bs]').forEach(n => {
    let on = false;
    if (n.dataset.b != null) on = b >= +n.dataset.b && (n.dataset.bto == null || b <= +n.dataset.bto);
    else if (n.dataset.bx != null) on = n.dataset.bx.split(',').map(Number).includes(b);
    else { const [a, c] = n.dataset.bs.split('-').map(Number); on = b >= a && b <= c; }
    n.classList.toggle('on', on);
  });
}

/* ---------------------------------------------------------------- navegação */
function lista() { const l = []; ZONAS.forEach((z, zi) => z.beats.forEach((bt, bi) => l.push({z: zi, b: bi, bt, zona: z}))); return l; }
function posAtual() { return lista().findIndex(f => f.z === ST.z && f.b === ST.b); }
function proximo() { const l = lista(), i = posAtual(); if (i < l.length - 1) ir(l[i + 1].z, l[i + 1].b, 1); }
function anterior() { const l = lista(), i = posAtual(); if (i > 0) ir(l[i - 1].z, l[i - 1].b, -1); }

function ir(zi, bi, dir = 1) {
  const estavaNoMapa = ST.mapa || document.body.classList.contains('em-voo');
  pouso = null;
  const z = ZONAS[zi], mudouZona = zi !== ST.z;
  if (mudouZona && z.i > ST.prog) {
    for (let k = Math.max(0, ST.prog); k < zi; k++) energizar(k);
  }
  if (zi > ST.prog) { ST.prog = zi; }
  ZONAS.forEach((q, k) => { q.root.classList.toggle('viva', k <= ST.prog); q.root.classList.toggle('ativa', k === zi); const led = q.etq.querySelector('.led'); led.className = 'led ' + (k < ST.prog ? 'ok' : k === ST.prog ? 'gold' : 'off'); });
  const f = focoDe(z, bi), mudouFoco = Math.abs(cam.x - f.x) > .01 || Math.abs(cam.y - f.y) > .01 || Math.abs(cam.k - fitK(f)) > .00001;
  ST.z = zi; ST.b = bi; ST.mapa = z.beats[bi].mapa === true;
  aplicarBatida(z, bi);
  document.body.classList.toggle('mapa', ST.mapa);
  document.querySelectorAll('.fim').forEach(x => x.classList.remove('on'));
  const transicaoMapa = mudouFoco && (estavaNoMapa || ST.mapa);
  const entrar = () => { if (z.beats[bi].enter) z.beats[bi].enter(dir); };
  if (mudouFoco) voar(f, mudouZona ? 1700 : 1100, {mapa: transicaoMapa, enter: transicaoMapa ? entrar : null});
  else saltar(f);
  ST.poll = z.beats[bi].poll || null;
  if (!transicaoMapa) entrar();
  if (zi > 0 || bi > 0) iniciarRelogio();
  Som.passo();
  atualizarHud(); presentador();
}
function irMapa() {
  ST.mapa = true; document.body.classList.add('mapa');
  voar(FOCO_TUDO(), 1500, {mapa: true});
  ZONAS.forEach(q => { q.root.classList.add('viva'); });
  atualizarHud();
}
function sairMapa(silencioso) {
  pouso = null;
  ST.mapa = false; document.body.classList.remove('mapa');
  ZONAS.forEach((q, k) => q.root.classList.toggle('viva', k <= ST.prog));
  document.querySelectorAll('.fim').forEach(x => x.classList.remove('on'));
  if (!silencioso) voar(focoDe(ZONAS[ST.z], ST.b, false), 1300, {mapa: true});
  else concluirVoo(++voo);
  atualizarHud();
}

/* ---------------------------------------------------------------- enquetes */
function enquete(id, opcoes, {cols = null} = {}) {
  const cont = el('div', 'opts'); if (cols) cont.style.flexWrap = 'wrap';
  const votos = ST.votos[id] || (ST.votos[id] = {c: opcoes.map(() => 0), pilha: []});
  const ns = [];
  opcoes.forEach((o, i) => {
    const e = el('div', 'opt', `<span class="k">${i + 1}</span><div class="t">${o.t}</div><div class="s">${o.s || ''}</div><div class="n">0</div><div class="b"></div>`);
    e.addEventListener('click', () => voto(i)); ns.push(e); cont.appendChild(e);
  });
  function pintar() {
    const tot = votos.c.reduce((a, b) => a + b, 0), max = Math.max(1, ...votos.c);
    ns.forEach((e, i) => { e.querySelector('.n').textContent = votos.c[i]; e.querySelector('.b').style.width = (votos.c[i] / max * 100) + '%'; });
    cont.dataset.total = tot;
  }
  function voto(i) { votos.c[i]++; votos.pilha.push(i); pintar(); Som.voto(i); }
  const p = {id, el: cont, votos, voto, desfazer() { const i = votos.pilha.pop(); if (i != null) { votos.c[i]--; pintar(); } },
    revelar(certa) { const set = Array.isArray(certa) ? certa : [certa]; ns.forEach((e, i) => { e.classList.toggle('cert', set.includes(i)); e.classList.toggle('erra', certa != null && !set.includes(i)); }); },
    limpar() { ns.forEach(e => e.classList.remove('cert', 'erra')); },
    vencedora() { const m = Math.max(...votos.c); return m ? votos.c.indexOf(m) : null; }, total() { return votos.c.reduce((a, b) => a + b, 0); }};
  pintar(); return p;
}

/* ---------------------------------------------------------------- cronômetro (bateria) */
function totalSeg() { return ST.equipe * 300; }
function decorrido() { if (ST.t0 == null) return 0; return ST.acum + (ST.parado ? 0 : (performance.now() - ST.t0) / 1000); }
function iniciarRelogio() { if (ST.t0 == null) { ST.t0 = performance.now(); } }
function orcamento() {
  const l = lista(), tot = l.reduce((a, f) => a + (f.bt.peso || 1), 0); let ac = 0;
  return l.map(f => { const ini = ac; ac += (f.bt.peso || 1) / tot * totalSeg(); return {ini, fim: ac}; });
}
function fmtT(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function ritmo() {
  if (ST.t0 == null) return {txt: 'aguardando', cor: C.dim};
  const o = orcamento()[Math.max(0, posAtual())], e = decorrido();
  if (e > o.fim + 8) return {txt: 'atrasados ' + fmtT(e - o.fim), cor: C.bad};
  if (e < o.ini - 15) return {txt: 'adiantados ' + fmtT(o.ini - e), cor: C.mem};
  return {txt: 'no ritmo', cor: C.ok};
}

/* ---------------------------------------------------------------- HUD */
function construirHud() {
  hud = document.getElementById('hud');
  hud.innerHTML = `<div class="hud-top"><div class="logo">IA × Semicondutores<b>A PLACA · rev ${D.gerado}</b></div>
    <div class="hud-mid"><span class="ref" id="h-ref"></span><span id="h-nome"></span><span id="h-b" class="dim"></span></div>
    <div class="idx-sw"><span class="hbtn" data-i="mem">Memória</span><span class="hbtn" data-i="gpu">GPU</span></div>
    <div class="bat" id="bat"><span class="ritmo" id="h-ritmo"></span><div class="cells" id="cells"></div><span class="t" id="h-t"></span></div></div>
    <div class="hud-bot"><div class="dots" id="dots"></div><span id="h-dica">→ avançar · ← voltar · M mapa · / ir para · P apresentador · S som · 1-9 votar</span>
    <div class="fala" id="fala"></div><span class="hbtn" id="b-som">SOM</span><span class="hbtn" id="b-mapa">MAPA</span><span class="hbtn" id="b-pres">APRESENTADOR</span></div>`;
  const cells = hud.querySelector('#cells'); for (let i = 0; i < 12; i++) cells.appendChild(el('i', 'c'));
  hud.querySelectorAll('.idx-sw .hbtn').forEach(b => b.addEventListener('click', () => trocarIdx(b.dataset.i)));
  hud.querySelector('#b-som').addEventListener('click', () => Som.alternar());
  hud.querySelector('#b-mapa').addEventListener('click', () => ST.mapa ? sairMapa() : irMapa());
  hud.querySelector('#b-pres').addEventListener('click', () => abrirApresentador());
}
function atualizarHud() {
  if (!hud) return;
  const z = ZONAS[ST.z];
  hud.querySelector('#h-ref').textContent = z.ref;
  hud.querySelector('#h-nome').textContent = ST.mapa ? 'MAPA DA PLACA' : z.nome;
  hud.querySelector('#h-b').textContent = ST.mapa ? '' : `${ST.b + 1}/${z.beats.length}`;
  hud.querySelectorAll('.idx-sw .hbtn').forEach(b => b.classList.toggle('on', b.dataset.i === ST.idx));
  const dots = hud.querySelector('#dots'); dots.innerHTML = '';
  z.beats.forEach((_, i) => dots.appendChild(el('i', i < ST.b ? 'p' : i === ST.b ? 'a' : '')));
  hud.querySelector('#b-som').classList.toggle('on', ST.som); hud.querySelector('#b-mapa').classList.toggle('on', ST.mapa);
  const falante = ST.falas[z.id];
  hud.querySelector('#fala').innerHTML = falante ? `fala <b>${falante.split(' ')[0]}</b>` : '';
}
function tique() {
  const tot = totalSeg(), e = decorrido(), resta = tot - e, pct = Math.max(0, Math.min(1, resta / tot));
  const cells = hud.querySelectorAll('.cells .c'), n = Math.ceil(pct * cells.length);
  cells.forEach((c, i) => c.classList.toggle('off', i >= n));
  hud.querySelector('#bat').classList.toggle('baixa', pct < .15 && ST.t0 != null);
  hud.querySelector('#h-t').textContent = (resta < 0 ? '−' : '') + fmtT(Math.abs(resta));
  const r = ritmo(), h = hud.querySelector('#h-ritmo'); h.textContent = r.txt; h.style.color = r.cor;
  presentadorTique();
}

/* ---------------------------------------------------------------- janela do apresentador */
let pw = null;
function abrirApresentador() {
  if (pw && !pw.closed) { pw.focus(); return; }
  pw = window.open('', 'placa-apresentador', 'width=980,height=760');
  if (!pw) { alert('O navegador bloqueou a janela do apresentador. Libere pop-ups para este arquivo.'); return; }
  pw.document.write(`<!doctype html><meta charset="utf-8"><title>Apresentador · A Placa</title><style>
  body{margin:0;background:#07140e;color:#E4EDE6;font-family:"Bahnschrift","Segoe UI",system-ui,sans-serif;padding:22px 28px}
  h1{margin:0;font-size:34px}.k{font-family:Consolas,monospace;color:#D9A441;letter-spacing:.16em;font-size:14px;text-transform:uppercase}
  .row{display:flex;gap:16px;align-items:center;margin:10px 0}.big{font-size:56px;font-family:Consolas,monospace;font-weight:700}
  ul{font-size:24px;line-height:1.5;padding-left:26px}li{margin:8px 0}.dim{color:#8FA79A}.b{background:#10291f;border:2px solid #1f4335;color:#E4EDE6;border-radius:8px;padding:10px 20px;font-size:20px;cursor:pointer}
  .b:hover{border-color:#8F6E2C}select{background:#10291f;color:#E4EDE6;border:2px solid #1f4335;border-radius:8px;padding:8px;font-size:18px}
  .p{padding:3px 12px;border-radius:99px;border:2px solid;font-family:Consolas,monospace;font-size:16px}
  </style><body><div class="k" id="a"></div><h1 id="t"></h1><div class="row"><span class="big" id="r"></span><span class="p" id="p"></span><span class="dim" id="q"></span></div>
  <div class="row"><button class="b" id="pv">◀ voltar</button><button class="b" id="nx">avançar ▶</button><span class="dim">fala:</span><select id="sp"></select></div>
  <div class="k">roteiro</div><ul id="n"></ul><div class="k">a seguir</div><div id="s" style="font-size:24px"></div>`);
  pw.document.close();
  pw.document.getElementById('pv').onclick = anterior; pw.document.getElementById('nx').onclick = proximo;
  pw.document.addEventListener('keydown', teclas);
  const sp = pw.document.getElementById('sp');
  sp.innerHTML = '<option value="">—</option>' + D.equipe.map(n => `<option>${n}</option>`).join('');
  sp.onchange = () => { ST.falas[ZONAS[ST.z].id] = sp.value; try { localStorage.setItem('placa.falas', JSON.stringify(ST.falas)); } catch (e) {} atualizarHud(); };
  presentador();
}
function presentador() {
  if (!pw || pw.closed) return;
  const z = ZONAS[ST.z], bt = z.beats[ST.b], l = lista(), i = posAtual(), nx = l[i + 1];
  const d = pw.document;
  d.getElementById('a').textContent = `${z.ref} · ${z.nome}`;
  d.getElementById('t').textContent = `${bt.t}  (${ST.b + 1}/${z.beats.length})`;
  d.getElementById('n').innerHTML = (bt.nota || ['—']).map(t => `<li>${t}</li>`).join('');
  d.getElementById('s').textContent = nx ? `${nx.zona.ref} · ${nx.zona.nome} — ${nx.bt.t}` : 'fim';
  d.getElementById('sp').value = ST.falas[z.id] || '';
  presentadorTique();
}
function presentadorTique() {
  if (!pw || pw.closed) return;
  const tot = totalSeg(), e = decorrido(), r = ritmo(), d = pw.document;
  d.getElementById('r').textContent = (tot - e < 0 ? '−' : '') + fmtT(Math.abs(tot - e));
  const p = d.getElementById('p'); p.textContent = r.txt; p.style.color = r.cor; p.style.borderColor = r.cor;
  d.getElementById('q').textContent = `decorrido ${fmtT(e)} de ${fmtT(tot)}`;
}

/* ---------------------------------------------------------------- busca e teclado */
let buscaSel = 0;
function abrirBusca() {
  const b = document.getElementById('busca'); b.hidden = false; const inp = document.getElementById('busca-in'); inp.value = ''; inp.focus(); filtrarBusca(''); 
}
function fecharBusca() { document.getElementById('busca').hidden = true; }
function filtrarBusca(q) {
  const ul = document.getElementById('busca-lista'); const t = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const itens = lista().filter(f => (f.zona.ref + ' ' + f.zona.nome + ' ' + (f.zona.kicker || '') + ' ' + f.bt.t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(t)).slice(0, 9);
  buscaSel = 0; ul.innerHTML = '';
  itens.forEach((f, i) => { const li = el('li', i === 0 ? 's' : '', `<span class="ref">${f.zona.ref}</span><span>${f.zona.nome} <span class="dim">› ${f.bt.t}</span></span>`); li.addEventListener('click', () => { fecharBusca(); ir(f.z, f.b, 1); }); li._f = f; ul.appendChild(li); });
}
function teclas(e) {
  const busca = !document.getElementById('busca').hidden;
  if (busca) {
    const ul = document.getElementById('busca-lista'), its = [...ul.children];
    if (e.key === 'Escape') { fecharBusca(); e.preventDefault(); }
    else if (e.key === 'Enter') { const li = its[buscaSel]; if (li) { fecharBusca(); ir(li._f.z, li._f.b, 1); } e.preventDefault(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { buscaSel = (buscaSel + (e.key === 'ArrowDown' ? 1 : -1) + its.length) % its.length; its.forEach((x, i) => x.classList.toggle('s', i === buscaSel)); e.preventDefault(); }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target && /^(BUTTON|SELECT|INPUT)$/.test(e.target.tagName)) return;
  const k = e.key;
  if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'Enter') { proximo(); e.preventDefault(); }
  else if (k === 'ArrowLeft' || k === 'PageUp') { anterior(); e.preventDefault(); }
  else if (k === 'Backspace') { if (ST.poll) ST.poll.desfazer(); else anterior(); e.preventDefault(); }
  else if (/^[1-9]$/.test(k)) { if (ST.poll) ST.poll.voto(+k - 1); }
  else if (k === 'm' || k === 'M') { ST.mapa ? sairMapa() : irMapa(); }
  else if (k === '/') { abrirBusca(); e.preventDefault(); }
  else if (k === 'p' || k === 'P') { abrirApresentador(); }
  else if (k === 's' || k === 'S') { Som.alternar(); }
  else if (k === 'i' || k === 'I') { trocarIdx(ST.idx === 'mem' ? 'gpu' : 'mem'); }
  else if (k === 't' || k === 'T') { if (ST.t0 != null) { if (ST.parado) { ST.t0 = performance.now(); ST.parado = false; } else { ST.acum = decorrido(); ST.parado = true; } } }
  else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
  else if (k === 'Escape') { if (ST.mapa) sairMapa(); }
  else if (k === 'Home') { ir(0, 0, -1); }
  else if (k === 'End') { const l = lista(); ir(l[l.length - 1].z, l[l.length - 1].b, 1); }
}
function trocarIdx(i) {
  if (ST.idx === i) return; ST.idx = i; atualizarHud();
  ZONAS.forEach(z => z.onIdx && z.onIdx(i));
}

/* ---------------------------------------------------------------- som (opcional, sintetizado) */
const Som = {
  ctx: null,
  alternar() { ST.som = !ST.som; if (ST.som && !this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ST.som = false; } } if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); if (ST.som) this.tom(660, .12, 'triangle', .05); atualizarHud(); },
  tom(f, d = .12, tipo = 'sine', g = .05, em = 0) {
    if (!ST.som || !this.ctx) return; const c = this.ctx, o = c.createOscillator(), v = c.createGain(), t = c.currentTime + em;
    o.type = tipo; o.frequency.value = f; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .01); v.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(v); v.connect(c.destination); o.start(t); o.stop(t + d + .02);
  },
  varrer(f0, f1, d = .8, g = .05) {
    if (!ST.som || !this.ctx) return; const c = this.ctx, o = c.createOscillator(), v = c.createGain(), t = c.currentTime;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(v); v.connect(c.destination); o.start(t); o.stop(t + d + .05);
  },
  passo() { this.tom(880, .05, 'square', .018); },
  voto(i) { this.tom(520 + i * 90, .08, 'triangle', .05); },
  acerto() { this.tom(660, .15, 'triangle', .06); this.tom(990, .25, 'triangle', .06, .12); },
  erro() { this.tom(220, .3, 'sawtooth', .05); },
};

/* ---------------------------------------------------------------- partida */
function partida() {
  world = document.getElementById('world');
  construirHud(); 
  construirZonas(); construirPlaca();
  world.insertBefore(boardSvg, world.firstChild);
  window.addEventListener('keydown', teclas);
  window.addEventListener('resize', () => saltar(ST.mapa ? (ZONAS[ST.z].beats[ST.b].mapa ? focoDe(ZONAS[ST.z], ST.b) : FOCO_TUDO()) : focoDe(ZONAS[ST.z], ST.b, false)));
  document.getElementById('busca-in').addEventListener('input', e => filtrarBusca(e.target.value));
  saltar(focoDe(ZONAS[0], 0));
  ST.z = 0; ST.b = 0;
  ZONAS.forEach((q, k) => { q.root.classList.toggle('ativa', k === 0); aplicarBatida(q, 0); });
  ZONAS[0].beats[0].enter && ZONAS[0].beats[0].enter(1);
  ST.poll = ZONAS[0].beats[0].poll || null;
  atualizarHud(); setInterval(tique, 500); tique();
}

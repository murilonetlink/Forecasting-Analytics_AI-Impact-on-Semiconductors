'use strict';
/* Conteúdo dos módulos da placa (parte 1): alimentação, dados, prisma, regulador, acoplador e fusível H1.
   Todos os números vêm do método do notebook de modelagem (série mensal, estimação até 12/2025). */
const cI = () => ST.idx === 'mem' ? C.mem : C.gpu;
const nomeI = i => i === 'mem' ? 'Índice Memória' : 'Índice GPU';
const X = () => IDX[ST.idx];
const card = (cls, html, style) => { const d = el('div', 'card ' + (cls || ''), html); if (style) d.style.cssText += ';' + style; return d; };
const pos = (e, x, y, w, h) => { e.style.position = 'absolute'; e.style.left = x + 'px'; e.style.top = y + 'px'; if (w != null) e.style.width = w + 'px'; if (h != null) e.style.height = h + 'px'; return e; };
const rev = (e, spec) => { for (const k in spec) e.dataset[k] = spec[k]; return e; };
const colunaCard = (titulo, cls, style) => { const c = card(cls, titulo ? `<h4>${titulo}</h4>` : '', 'display:flex;flex-direction:column;' + (style || '')); const h = el('div', 'chart'); h.style.cssText = 'flex:1;height:auto;min-height:0'; c.appendChild(h); c.host = h; return c; };
const roll = (v, n) => { const o = new Array(v.length).fill(null); let s = 0; for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
const norm = v => v.map(x => x / v[0] * 100);
const pTxt = p => p < .001 ? 'p < 0,001' : 'p = ' + fmtN(p, 3);
const digitar = async (e, txt, ms = 28) => { e.textContent = ''; e.classList.add('cursor'); for (let i = 1; i <= txt.length; i++) { e.textContent = txt.slice(0, i); await new Promise(r => setTimeout(r, ms)); } e.classList.remove('cursor'); };
const FOCO_TUDO = () => {
  const x0 = Math.min(...ZONAS.map(z => z.pos[0] - z.w / 2)), x1 = Math.max(...ZONAS.map(z => z.pos[0] + z.w / 2));
  const y0 = Math.min(...ZONAS.map(z => z.pos[1] - z.h / 2)), y1 = Math.max(...ZONAS.map(z => z.pos[1] + z.h / 2));
  return {x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0 + 500, h: y1 - y0 + 420};
};
const eventosMarc = () => D.eventos.map(e => ({t: e.t, color: C.gold, big: e.t === D.marco, html: `<b>${e.e}</b><br>${fmtData(e.t)} · ${e.emp}`}));

/* Correlogramas: faixa fixa (PACF) ou que muda a cada defasagem (ACF, faixa de Bartlett). */
const faixa = hw => Array.isArray(hw) ? {bandv: hw, band: null} : {band: [-hw, hw], bandv: null};
const barrasCorr = (vals, hw, passo) => vals.map((v, i) => ({l: (i + 1) % passo === 0 ? String(i + 1) : null, v, c: Math.abs(v) > (Array.isArray(hw) ? hw[i] : hw) ? C.gpu : C.mem, sub: 'defasagem ' + (i + 1) + ' mês(es)'}));
const foraDaFaixa = (vals, hw) => vals.filter((v, i) => Math.abs(v) > (Array.isArray(hw) ? hw[i] : hw)).length;
const domCorr = (vals, hw) => { const h = Array.isArray(hw) ? Math.max(...hw) : hw; return [Math.min(-h * 1.5, Math.min(...vals) * 1.2), Math.max(h * 1.5, Math.max(...vals) * 1.1)]; };
const corrSet = (bars, vals, hw, passo) => bars.set(Object.assign({data: barrasCorr(vals, hw, passo), dom: domCorr(vals, hw)}, faixa(hw)));
const rotP = n => {
  const fixos = {intercept: 'constante', era_ia: 'era da IA ★', sigma2: 'variância', omega: 'ômega', 'alpha[1]': 'alfa (choque)', 'beta[1]': 'beta (memória)'};
  if (fixos[n]) return fixos[n];
  const m = /^(ar|ma)\.L(\d+)$/.exec(n); return m ? m[1].toUpperCase() + '(' + m[2] + ')' : n;
};

/* Veredito de cada hipótese, por índice, com as regras do notebook. */
const VER = {};
['mem', 'gpu'].forEach(i => {
  const d = IDX[i], c = d.ciclos, e = d.estac, s = d.h3.sozinho, j = d.h3.junto.find(x => x.j === D.janela);
  const h1 = c.picos.length >= 2 && c.vales.length >= 2
    ? {rot: 'Indícios de ciclo', tom: 'gold', txt: `${c.picos.length} picos e ${c.vales.length} vales; ${c.intervalo ? fmtN(c.intervalo, 0) + ' meses em média entre picos' : 'poucos picos'}. Evidência descritiva, sem teste`}
    : {rot: 'Inconclusiva', tom: 'gold', txt: `${c.picos.length} pico(s) e ${c.vales.length} vale(s): poucos para falar em ciclo`};
  const h2 = e.adfA.p >= .05 && e.adfAct.p >= .05
    ? {rot: 'Compatível', tom: 'ok', txt: `ADF não rejeita a raiz unitária (${pTxt(e.adfA.p)}; com tendência, ${pTxt(e.adfAct.p)}): choques permanentes`}
    : e.adfAct.p < .05 ? {rot: 'Enfraquecida', tom: 'bad', txt: `o ADF com tendência rejeita a raiz unitária (${pTxt(e.adfAct.p)})`}
      : {rot: 'Inconclusiva', tom: 'gold', txt: 'o resultado depende da versão do teste'};
  const sozinho = s.coef > 0 && s.p < .05, junto = j.coefL > 0 && j.pL < .05;
  const h3 = junto ? {rot: 'Sustentada', tom: 'ok', txt: `a dummy de lançamentos segue significativa mesmo com a era da IA no modelo (${pTxt(j.pL)})`}
    : sozinho ? {rot: 'Só a era', tom: 'gold', txt: `sozinha, a dummy de lançamentos parece significativa (${pTxt(s.p)}); com a era da IA no modelo, deixa de ser (${pTxt(j.pL)})`}
      : {rot: 'Não sustentada', tom: 'bad', txt: `sem efeito dos lançamentos nos 3 meses seguintes (${pTxt(s.p)})`};
  VER[i] = {h1, h2, h3};
});

/* ============================================================ U1 · alimentação (abertura) */
const z0 = zona({id: 'boot', ref: 'U1', nome: 'Alimentação', kicker: 'Projeto de pesquisa · FAE Centro Universitário', pos: [0, 0], semCabeca: true,
  beats: [
    {t: 'Placa apagada', peso: .3, nota: ['Comece em silêncio: a placa está apagada.', 'Pressione → para ligar.']},
    {t: 'Ligar: a pergunta', peso: 1.3, nota: ['Leia a pergunta de pesquisa: qual será o comportamento do preço das ações de memória e de GPU nos próximos 12 meses, e como os lançamentos de IA se relacionam com ele?', 'A placa é a metáfora: cada empresa é um componente, cada lançamento de IA é um pulso.'], enter() { ligar(); }},
    {t: 'As três hipóteses', peso: 1.1, nota: ['H1: o setor passa por ciclos de alta e queda que se repetem.', 'H2: depois de uma grande valorização, o preço se acomoda mais alto (novo patamar).', 'H3: depois de grandes lançamentos de IA, as ações valorizam acima da tendência.', 'Os três fusíveis só acendem se os dados sustentarem cada hipótese.']},
    {t: 'O mapa da placa', peso: .8, foco: null, mapa: true, nota: ['Este é o mapa: vamos energizar cada módulo, em ordem, até a placa ligar por inteiro.', 'Em qualquer momento: M abre o mapa e / permite ir direto a qualquer parte (útil para perguntas).']},
  ],
  build(c) {
    c.style.cssText = 'position:absolute;inset:0';
    const a = el('div', '', '<div style="position:absolute;inset:0;display:grid;place-items:center"><div style="text-align:center"><div class="kick" style="font-size:26px">pressione →</div><div class="ztitulo cursor" style="margin-top:14px">para ligar a placa</div></div></div>');
    rev(a, {bx: 0});
    const b = el('div', ''); rev(b, {bs: '1-1'});
    b.style.cssText = 'position:absolute;left:90px;right:90px;top:70px;bottom:70px;display:flex;flex-direction:column;justify-content:center;gap:34px';
    b.innerHTML = `<div class="kick" style="font-size:24px">Projeto de pesquisa · FAE Centro Universitário · Ciência de Dados para Negócios</div>
      <div class="ztitulo" id="boot-t" style="font-size:112px;line-height:1.02;max-width:1500px"></div>
      <div style="width:120px;height:5px;background:var(--gpu)"></div>
      <div class="frase" style="font-size:40px;max-width:1450px">Qual será o comportamento do preço das ações de <b style="color:var(--mem)">memória</b> e de <b style="color:var(--gpu)">GPU</b> nos próximos doze meses, e como os lançamentos de IA se relacionam com ele?</div>
      <div class="mono dim" style="font-size:24px;letter-spacing:.1em">${D.equipe.join('  ·  ')}</div>`;
    const h = el('div', ''); rev(h, {bs: '2-2'});
    h.style.cssText = 'position:absolute;left:90px;right:90px;top:70px;bottom:70px;display:flex;flex-direction:column;justify-content:center;gap:40px';
    h.innerHTML = '<div class="kick" style="font-size:24px">Três hipóteses · três fusíveis</div><div class="ztitulo" style="font-size:84px">O que vamos testar</div><div class="fx gap2" id="boot-h"></div>';
    [['H1', 'Ciclicidade', 'O setor passa por ciclos de alta e queda que se repetem.', C.mem], ['H2', 'Novo patamar', 'Depois de uma valorização forte, o preço se acomoda mais alto.', C.mem], ['H3', 'Lançamentos de IA', 'Depois de grandes lançamentos, as ações valorizam acima da tendência.', C.gpu]].forEach(([r, n, t, cor]) => {
      h.querySelector('#boot-h').appendChild(card('', `<div class="fx cx gap" style="margin-bottom:14px"><span class="led off"></span><span class="pill" style="--c:${cor}">${r}</span></div><div style="font-size:44px;font-weight:700;margin-bottom:12px">${n}</div><div class="nota" style="font-size:26px">${t}</div>`, 'flex:1;min-height:330px;border-color:' + cor));
    });
    c.append(a, b, h);
    z0._titulo = b.querySelector('#boot-t');
  }});
z0.beats[3].foco = () => FOCO_TUDO();
function ligar() {
  const t = z0._titulo; if (t && !t.dataset.ok) { t.dataset.ok = 1; digitar(t, 'A influência da IA sobre o preço das ações de memória e GPU', 26); }
  world.classList.remove('lig'); void world.offsetWidth; world.classList.add('lig'); Som.varrer(90, 900, .9, .06);
}

/* ============================================================ U2 · entrada de dados */
const z1 = zona({id: 'dados', ref: 'U2', nome: 'Entrada de dados', kicker: 'Dados · análise exploratória', pos: [3000, 260],
  beats: [
    {t: 'Os componentes', peso: 1, nota: ['São nove empresas, em dois grupos: quatro de memória e cinco de GPU e IA.', 'Cada índice é a média das empresas do grupo, reescaladas para 100 no início.', 'Os preços são do Yahoo Finance. Usamos o fechamento do último pregão de cada mês, de 2012 a 2025: é a série da modelagem. 2026 fica de fora e só serve para validar a previsão.'], enter() { z1.redesenhar(); }},
    {t: 'O filme: 14 anos em 9 segundos', peso: 1.3, nota: ['A linha desenha 14 anos de história. Cada losango dourado é um lançamento de IA, e o anel mostra o instante em que acontece.', 'Escala logarítmica: mesma inclinação, mesmo ritmo percentual. O ChatGPT é a linha tracejada; a faixa clara à direita é 2026, a janela de validação.', 'Com o som ligado (tecla S), o tom acompanha o preço do Índice Memória.'], enter() { z1.filme(); }},
    {t: 'A folha de dados', peso: 1.2, nota: ['Esta é a análise exploratória: descritivas do índice e dos retornos mensais, com a média móvel de 12 meses no gráfico.', 'Curtose em excesso acima de zero quer dizer caudas pesadas: meses extremos acontecem bem mais que na curva normal. Isso antecipa o GARCH.', 'Atenção: a média de séries em base 100 dá mais peso a quem mais subiu. No índice de memória, a Micron pesa mais da metade no fim da série. É uma limitação a declarar.'], enter() { if (!z1._rodando && z1.chart) z1.chart.p = 1; z1.mm(true); }},
  ],
  build(c) {
    // esquerda: componentes
    const esq = el('div', ''); esq.style.cssText = 'position:absolute;left:0;top:0;width:640px;height:784px';
    ['mem', 'gpu'].forEach((g, gi) => {
      const emp = D.empresas.filter(e => e.g === g), nome = g === 'mem' ? 'Memória' : 'GPU e IA';
      const grp = el('div', ''); grp.style.cssText = `position:absolute;left:0;top:${gi === 0 ? 0 : 400}px;width:640px`;
      grp.innerHTML = `<div class="fx cx gap" style="margin-bottom:16px"><span class="pill" style="--c:${g === 'mem' ? C.mem : C.gpu}">${nome}</span><span class="nota">${emp.length} componentes</span></div>`;
      const grade = el('div', ''); grade.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:26px 28px;padding:0 16px';
      emp.forEach(e => {
        const ic = el('div', 'ic ' + g, `<div class="pl"></div><div class="pr"></div><div class="pt"></div><div class="pb"></div><div style="padding:16px 18px 10px"><div class="tk">${e.tk}</div><div class="nm">${e.nome}</div><div class="spark"></div></div>`);
        ic.style.height = '136px'; grade.appendChild(ic);
        const t = Array.from({length: e.v.length}, (_, i) => e.t0 + i * 7);
        new TS(ic.querySelector('.spark'), {series: [{t, v: e.v, color: g === 'mem' ? C.mem : C.gpu, w: 2}], bare: true, hover: false, ylog: true});
      });
      grp.appendChild(grade); esq.appendChild(grp);
    });
    c.appendChild(esq);
    // direita: números (b0), gráfico (b>=1), folha de dados (b2)
    const dir = el('div', ''); dir.style.cssText = 'position:absolute;left:690px;top:0;width:1022px;height:784px'; c.appendChild(dir);
    const n0 = el('div', ''); rev(n0, {bx: 0}); n0.style.cssText = 'position:absolute;inset:0;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:26px';
    const dm = IDX.mem.desc;
    [[D.empresas.length, 'empresas analisadas', C.gold], [2, 'índices do setor, com a média de cada grupo', C.silk], [fmtN(dm.n), 'meses na modelagem (fechamento mensal)', C.mem], [ano(IDX.mem.t[0]) + '–' + ano(D.fimModelo), 'período de estimação; 2026 só valida', C.gpu]].forEach(([n, l, cor]) => {
      n0.appendChild(card('', `<div class="num" style="color:${cor}">${n}</div><div class="lab" style="font-size:26px">${l}</div>`, 'display:flex;flex-direction:column;justify-content:center'));
    });
    dir.appendChild(n0);
    const gc = colunaCard('Índices do setor · base 100 · log · mensal', '', 'left:0;top:0;width:1022px;height:420px;position:absolute');
    rev(gc, {b: 1}); dir.appendChild(gc);
    z1.chart = new TS(gc.host, {ylog: true, pad: {l: 78, r: 16, t: 10, b: 36}, markers: eventosMarc(), regions: [{x0: D.fimModelo, x1: 1e9, color: hexA(C.silk, .05)}], series: [
      {t: IDX.mem.t, v: norm(IDX.mem.v), color: C.mem, w: 2.6, name: 'Memória', fmt: v => fmtN(v, 0), glow: true, dot: true},
      {t: IDX.gpu.t, v: norm(IDX.gpu.v), color: C.gpu, w: 2.6, name: 'GPU', fmt: v => fmtN(v, 0), glow: true, dot: true}]});
    z1.chart.o.vl = [{x: D.marco, color: hexA(C.gold, .6), label: 'ChatGPT', right: true}, {x: D.fimModelo, color: hexA(C.silk, .45), label: 'validação', dash: [3, 8], w: 1.5, right: true}];
    z1.chart.p = 0;
    const btn = el('div', 'fx gap'); btn.style.cssText = 'position:absolute;right:20px;top:14px;z-index:6'; rev(btn, {b: 2});
    btn.innerHTML = '<span class="btn" id="mm-b">Média móvel 12 meses</span>'; gc.appendChild(btn);
    btn.firstChild.addEventListener('click', () => z1.mm(!z1._mm));
    // folha de dados
    const fd = el('div', ''); rev(fd, {b: 2}); fd.style.cssText = 'position:absolute;left:0;top:440px;width:1022px;height:344px;display:flex;gap:22px';
    const t = (tit, linhas) => card('', `<h4>${tit}</h4><table class="ds"><tr><th></th><th style="color:${C.mem}">Memória</th><th style="color:${C.gpu}">GPU</th></tr>${linhas.map(([n, f]) => `<tr><td>${n}</td><td class="v">${f(IDX.mem.desc)}</td><td class="v">${f(IDX.gpu.desc)}</td></tr>`).join('')}</table>`, 'flex:1;padding:14px 18px');
    fd.appendChild(t('Datasheet · índice mensal', [['meses', d => fmtN(d.n)], ['média', d => fmtN(d.media, 0)], ['desvio-padrão', d => fmtN(d.dp, 0)], ['mínimo', d => fmtN(d.min, 0)], ['mediana', d => fmtN(d.med, 0)], ['máximo', d => fmtN(d.max, 0)]]));
    fd.appendChild(t('Datasheet · retorno mensal (log)', [['média', d => fmtPct(d.rmedia, 2)], ['volatilidade', d => fmtPct(d.rdp, 1)], ['pior mês', d => fmtPct(d.pior, 1)], ['melhor mês', d => fmtPct(d.melhor, 1)], ['assimetria', d => fmtN(d.assim, 2)], ['curtose (excesso)', d => fmtN(d.curt, 1)]]));
    dir.appendChild(fd);
    z1._mm = false;
  },
  redesenhar() { z1.chart && z1.chart.draw(); },
  async filme() {
    const ch = z1.chart; if (!ch || z1._rodando) { ch && (ch.p = 1) && ch.draw(); return; }
    z1._rodando = true; ch.p = 0; ch.pulses = [];
    const evs = D.eventos.map(e => e.t).sort((a, b) => a - b), t0 = IDX.mem.t[0], t1 = IDX.mem.t[IDX.mem.t.length - 1];
    const vmin = Math.min(...IDX.mem.v), vmax = Math.max(...IDX.mem.v);
    let ult = t0, nota = 0;
    await anim(9000, e => {
      ch.p = e; const lim = t0 + (t1 - t0) * e; ch.draw();
      for (const t of evs) if (t > ult && t <= lim) ch.pulse(t, C.gold);
      ult = lim;
      if (ST.som && performance.now() - nota > 110) { nota = performance.now(); const i = bisect(IDX.mem.t, lim), f = 180 * Math.pow(5, (Math.log(IDX.mem.v[i]) - Math.log(vmin)) / (Math.log(vmax) - Math.log(vmin))); Som.tom(f, .1, 'triangle', .03); }
    }, ease.lin);
    z1._rodando = false;
  },
  mm(on) {
    z1._mm = on; const ch = z1.chart; if (!ch) return;
    ch.o.series = ch.o.series.filter(s => !s.mmk);
    if (on) { const d = X(); ch.o.series.push({t: d.t, v: roll(norm(d.v), 12), color: C.gold, w: 2.2, name: 'média móvel 12 meses', fmt: v => fmtN(v, 0), mmk: 1}); }
    const b = document.getElementById('mm-b'); if (b) b.classList.toggle('sel', on);
    ch.draw();
  },
  onIdx() { if (z1._mm) z1.mm(true); }});
z1.beats[1].foco = undefined;

/* ============================================================ U3 · prisma (decomposição e sazonalidade) */
const z2 = zona({id: 'prisma', ref: 'U3', nome: 'Prisma', kicker: 'Anatomia da série · decomposição', pos: [6000, -200],
  beats: [
    {t: 'O sinal entra no prisma', peso: 1, nota: ['Decompor é separar o log do índice em três camadas: a direção de longo prazo (tendência), o que se repete todo ano (sazonalidade, período de 12 meses) e o que sobra (componente aleatório).', 'É como um prisma: uma luz branca entra e sai em três cores. As pontas da tendência e do resíduo ficam em branco porque a média móvel precisa de 6 meses de cada lado.'], enter() { z2.revelar(); }},
    {t: 'Quanto de cada camada?', peso: 1, nota: ['A força vai de 0 a 1. Perto de 1, o componente explica quase tudo.', 'A tendência é fortíssima; a sazonalidade anual, fraca. O resíduo é o componente aleatório, e é ele que o GARCH vai tentar descrever.', 'Cuidado: o gráfico da sazonalidade sempre desenha um padrão, mesmo numa série sem sazonalidade. Só o teste, no próximo passo, diz se ela é real.']},
    {t: 'A sazonalidade é real?', peso: 1.1, nota: ['O teste: regredir o retorno mensal em dummies de mês (teste F) e confirmar com Kruskal-Wallis, que não supõe distribuição normal. A hipótese nula é que o mês do calendário não importa.', 'p maior ou igual a 0,05 quer dizer sem evidência de sazonalidade: dezembro não é diferente de março. Isso responde parte da H1: o calendário não explica o ciclo.'], enter() { z2.bm.draw(); z2.bm.p = 0; z2.bm.reveal(1300); }},
  ],
  build(c) {
    const sv = el('div', ''); sv.style.cssText = 'position:absolute;left:0;top:0;width:560px;height:784px'; rev(sv, {bs: '0-1'});
    sv.innerHTML = `<svg width="560" height="784" viewBox="0 0 560 784"><defs><linearGradient id="pg" x1="0" x2="1"><stop offset="0" stop-color="#E4EDE6" stop-opacity=".16"/><stop offset="1" stop-color="#D9A441" stop-opacity=".1"/></linearGradient></defs>
      <polygon points="215,250 215,520 395,385" fill="url(#pg)" stroke="#E4EDE6" stroke-width="3" stroke-linejoin="round"/>
      <path id="pz-in" fill="none" stroke="#E4EDE6" stroke-width="4"/>
      <path id="pz-b1" fill="none" stroke="${C.gold}" stroke-width="6" opacity=".9"/><path id="pz-b2" fill="none" stroke="${C.mem}" stroke-width="6" opacity=".9"/><path id="pz-b3" fill="none" stroke="${C.dim}" stroke-width="6" opacity=".9"/>
      <text x="20" y="742" fill="${C.dim}" font-family="Cascadia Mono,Consolas,monospace" font-size="21">série = tendência + sazonalidade + resíduo</text></svg>`;
    c.appendChild(sv); z2.svg = sv;
    z2.cards = [];
    const col = el('div', ''); rev(col, {bs: '0-1'}); col.style.cssText = 'position:absolute;left:580px;top:0;width:1132px;height:784px;display:flex;flex-direction:column;gap:20px'; c.appendChild(col);
    [['Tendência', C.gold, 'tend'], ['Sazonalidade anual', C.mem, 'saz'], ['Componente aleatório', C.dim, 'res']].forEach(([nome, cor, k], i) => {
      const cd = el('div', 'card', ''); cd.style.cssText += ';flex:1;display:flex;gap:18px;padding:14px 20px;border-color:' + hexA(cor, .55);
      const l = el('div', ''); l.style.cssText = 'flex:1;display:flex;flex-direction:column;min-width:0'; l.innerHTML = `<h4 style="color:${cor}">${nome}</h4>`;
      const h = el('div', 'chart'); h.style.cssText = 'flex:1;height:auto;min-height:0'; l.appendChild(h);
      const r = el('div', ''); rev(r, {b: 1}); r.style.cssText = 'width:230px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center';
      cd.append(l, r); col.appendChild(cd); z2.cards.push({h, r, k, cor});
    });
    // teste de sazonalidade (batida 3)
    const ov = el('div', ''); rev(ov, {bx: 2}); ov.style.cssText = 'position:absolute;inset:0'; c.appendChild(ov);
    const bc = colunaCard('Retorno médio por mês do calendário (%)', '', 'position:absolute'); pos(bc, 0, 0, 1000, 784); ov.appendChild(bc);
    z2.bm = new Bars(bc.host, {pad: {l: 70, r: 14, t: 14, b: 36}, data: [], fmt: v => fmtN(v, 1)});
    z2.ov = el('div', 'fy gap'); pos(z2.ov, 1030, 0, 682, 784); ov.appendChild(z2.ov);
    z2.graf = [];
    z2.refresh(); z2.graf.forEach(g => { g.p = 0; g.draw(); });
  },
  refresh() {
    const d = X().saz; if (!z2.cards) return;
    z2.cards.forEach((cd, i) => {
      const s = {t: d.t, v: d[cd.k], color: cd.cor, w: 2.2, name: ['Tendência', 'Sazonalidade', 'Resíduo'][i], fmt: v => fmtN(v, 3)};
      if (z2.graf[i]) z2.graf[i].set({series: [s]}); else z2.graf[i] = new TS(cd.h, {series: [s], pad: {l: 70, r: 14, t: 8, b: i === 2 ? 32 : 8}, ymin0: false});
    });
    const f = (v, cor) => `<div class="gauge-w" style="--gs:170px"><div class="gauge" style="--v:${v};--c:${cor}"></div><div class="gv" style="color:${cor}">${fmtN(v, 2)}</div></div>`;
    z2.cards[0].r.innerHTML = f(d.ft, C.gold) + `<div class="lab">força da tendência<br><b class="gold">${d.ft > .64 ? 'domina a série' : 'moderada'}</b></div>`;
    z2.cards[1].r.innerHTML = f(d.fs, C.mem) + `<div class="lab">força da sazonalidade<br><b class="mem">${d.fs < .3 ? 'fraca' : d.fs > .64 ? 'forte' : 'moderada'}</b></div>`;
    z2.cards[2].r.innerHTML = `<div class="num m" style="color:${C.silk}">±${fmtN((Math.exp(d.ruido) - 1) * 100, 0)}%</div><div class="lab">oscilação típica do<br>componente aleatório</div>`;
    const obs = d.obs, n = 70, pts = [], lo = Math.min(...obs), hi = Math.max(...obs);
    for (let i = 0; i < n; i++) { const v = obs[Math.floor(i / (n - 1) * (obs.length - 1))]; pts.push([20 + i / (n - 1) * 185, 385 - ((v - lo) / (hi - lo) - .5) * 120]); }
    const sv = z2.svg;
    sv.querySelector('#pz-in').setAttribute('d', 'M' + pts.map(p => p.join(' ')).join(' L'));
    const feixe = (id, y) => sv.querySelector(id).setAttribute('d', `M395 385 C 470 385 470 ${y} 560 ${y}`);
    feixe('#pz-b1', 128); feixe('#pz-b2', 392); feixe('#pz-b3', 656);
    // teste
    z2.bm.set({data: d.medias.map((v, i) => ({l: MES[i], v, c: v >= 0 ? C.ok : C.gpu, sub: 'retorno médio de ' + MES[i] + ': ' + fmtPct(v, 2, true)})), dom: null});
    const sig = d.pF < .05, kard = (h, n, l, cor, ledc, flex) => card('', `<h4>${h}</h4><div class="fx cx gap"><div class="num m" style="color:${cor}">${n}</div>${ledc ? `<span class="led ${ledc}"></span>` : ''}</div><div class="lab" style="font-size:20px">${l}</div>`, `flex:${flex || 1};padding:14px 20px`);
    z2.ov.innerHTML = '';
    z2.ov.append(kard('Teste F · dummies de mês', pTxt(d.pF), 'regressão do retorno mensal nos 12 meses do calendário', d.pF < .05 ? C.ok : C.dim, d.pF < .05 ? 'ok' : 'gold'),
      kard('Kruskal-Wallis', pTxt(d.pKW), 'confirma sem supor distribuição normal', d.pKW < .05 ? C.ok : C.dim, d.pKW < .05 ? 'ok' : 'gold'),
      kard('Força sazonal', fmtN(d.fs, 2), 'de 0 a 1: perto de zero, o resíduo domina', C.mem),
      card('gold', `<h4>Conclusão</h4><div style="font-size:36px;font-weight:700;color:${sig ? C.ok : C.gold}">${sig ? 'Sazonalidade significativa' : 'Sem evidência de sazonalidade'}</div><div class="lab" style="font-size:20px;margin-top:8px">${sig ? 'o mês do calendário ajuda a explicar o retorno' : 'o mês do calendário não ajuda a explicar o retorno'}</div>`, 'flex:1.3;padding:16px 22px'));
  },
  async revelar() { z2.refresh(); for (const g of z2.graf) { g.p = 0; } await Promise.all(z2.graf.map((g, i) => new Promise(r => setTimeout(() => g.reveal(1600).then(r), i * 300)))); },
  onIdx() { z2.refresh(); z2.graf.forEach(g => { g.p = 1; g.draw(); }); }});

/* ============================================================ U4 · regulador (estacionariedade) */
const z3 = zona({id: 'regulador', ref: 'U4', nome: 'Regulador', kicker: 'Anatomia da série · estacionariedade', pos: [9000, 200],
  beats: [
    {t: 'Quiz: qual é estacionária?', peso: 1.3, nota: ['Estacionária quer dizer que média e variância não mudam com o tempo.', 'Pergunte à plateia qual das três séries parece estacionária: A, B ou C. Registre as mãos com as teclas 1, 2 e 3.', 'A pegadinha é a B: sem a tendência ela parece calma, mas ainda se arrasta.'], enter() { z3.redesenhar(); }, poll: null},
    {t: 'O veredito dos testes', peso: 1.3, nota: ['Teste ADF: a hipótese nula é que há raiz unitária (não estacionária). Com p-valor alto, não rejeitamos. Atenção: é o contrário dos outros testes.', 'A é o log do índice; B é A descontando a tendência (ADF com constante e tendência); C é a primeira diferença, o retorno mensal.', 'Só C é estacionária. Tirar a tendência não resolve: o desvio em torno dela se arrasta por anos.']},
    {t: 'Correlogramas', peso: 1.3, nota: ['ACF: correlação da série com ela mesma k meses antes. PACF: a mesma, descontando os meses intermediários. A faixa cinza é o limite de significância: barras dentro dela são indistinguíveis de zero.', 'Em nível, a ACF começa perto de 1 e cai devagar: memória longa, o sinal clássico de série não estacionária.', 'Nos retornos, quase todas as barras ficam dentro da faixa: pouca autocorrelação. Por isso os modelos usam d = 1 e ordens baixas.'], enter() { z3.redesenhar(); z3.cor.forEach(b => { b.p = 0; b.reveal(1400); }); }},
  ],
  build(c) {
    z3.poll = enquete('reg', [{t: 'A', s: 'o log do índice'}, {t: 'B', s: 'sem a tendência'}, {t: 'C', s: 'retorno mensal'}]);
    z3.beats[0].poll = z3.poll;
    const mk = (tit, id) => { const k = colunaCard('', '', 'position:absolute'); k.insertBefore(el('div', 'fx cx gap', `<span class="pill" style="--c:${C.gold}">${id}</span><span class="nota" data-b="1" style="font-size:20px">${tit}</span>`), k.host); return k; };
    z3.cA = mk('log do índice, com a tendência e a média móvel de 12 meses', 'A'); pos(z3.cA, 0, 0, 640, 430);
    z3.cB = mk('A sem a reta de tendência (tendência estacionária?)', 'B'); pos(z3.cB, 880, 0, 832, 205);
    z3.cC = mk('1ª diferença: o retorno mensal (diferença estacionária?)', 'C'); pos(z3.cC, 880, 225, 832, 205);
    c.append(z3.cA, z3.cB, z3.cC);
    const sv = el('div', ''); sv.style.cssText = 'position:absolute;left:640px;top:0;width:240px;height:430px'; rev(sv, {b: 1});
    sv.innerHTML = `<svg width="240" height="430" viewBox="0 0 240 430"><defs><marker id="pt" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="${C.gold2}"/></marker></defs>
      <path class="seta" d="M0 215 C 40 215 40 102 70 102 L 86 102"/><rect class="comp" x="86" y="72" width="130" height="60" rx="8"/><text class="comp-t" x="151" y="112">− reta</text><path class="seta" d="M216 102 L 238 102"/>
      <path class="seta" d="M0 215 C 40 215 40 322 70 322 L 86 322"/><rect class="comp" x="86" y="292" width="130" height="60" rx="8"/><text class="comp-t" x="151" y="334">Δ</text><path class="seta" d="M216 322 L 238 322"/></svg>`;
    c.appendChild(sv);
    const pw = el('div', ''); pw.style.cssText = 'position:absolute;left:0;top:470px;width:1712px;height:314px'; rev(pw, {bx: 0});
    pw.innerHTML = '<div class="kick" style="font-size:24px;margin-bottom:14px">Qual delas é estacionária? Mãos levantadas (teclas 1, 2, 3)</div>';
    z3.poll.el.style.height = '210px'; pw.appendChild(z3.poll.el); c.appendChild(pw);
    const adf = el('div', ''); adf.style.cssText = 'position:absolute;left:0;top:470px;width:1712px;height:314px;display:flex;gap:22px'; rev(adf, {bx: 1}); z3.adf = adf; c.appendChild(adf);
    const cor = el('div', ''); cor.style.cssText = 'position:absolute;left:0;top:450px;width:1712px;height:334px;display:flex;gap:16px'; rev(cor, {bx: 2});
    z3.k = ['ACF · A em nível', 'PACF · A em nível', 'ACF · C retorno', 'PACF · C retorno'].map(t => colunaCard(t, '', 'flex:1;min-width:0;padding:12px 14px'));
    z3.k.forEach(k => cor.appendChild(k)); c.appendChild(cor);
    z3.gA = new TS(z3.cA.host, {pad: {l: 60, r: 12, t: 8, b: 30}, series: []});
    z3.gB = new TS(z3.cB.host, {pad: {l: 60, r: 12, t: 6, b: 24}, series: []});
    z3.gC = new TS(z3.cC.host, {pad: {l: 60, r: 12, t: 6, b: 24}, series: []});
    z3.cor = z3.k.map(k => new Bars(k.host, {pad: {l: 54, r: 10, t: 8, b: 32}, data: [], fmt: v => fmtN(v, 1)}));
    z3.refresh();
  },
  refresh() {
    const e = X().estac, cor = cI();
    z3.gA.set({series: [{t: e.t, v: e.A, color: cor, w: 2.4, name: 'log do índice', fmt: v => fmtN(v, 2)}, {t: e.t, v: e.mm, color: C.silk, w: 1.6, name: 'média móvel 12m', fmt: v => fmtN(v, 2)}, {t: e.t, v: e.reta, color: C.gold, w: 2, dash: [8, 8], name: 'reta', fmt: v => fmtN(v, 2)}]});
    z3.gB.set({series: [{t: e.t, v: e.B, color: C.violet, w: 2.2, name: 'sem a reta', fmt: v => fmtN(v, 2)}], hl: [{y: 0, color: C.dim}]});
    z3.gC.set({series: [{t: e.tc, v: e.C, color: C.ok, w: 1.6, name: 'retorno mensal', fmt: v => fmtPct(v, 1)}], hl: [{y: 0, color: C.dim}]});
    const sets = [[e.cA.acf, e.cA.bacf, 'ACF · A em nível'], [e.cA.pacf, e.cA.bpacf, 'PACF · A em nível'], [e.cC.acf, e.cC.bacf, 'ACF · C retorno'], [e.cC.pacf, e.cC.bpacf, 'PACF · C retorno']];
    sets.forEach(([v, hw, t], i) => {
      corrSet(z3.cor[i], v, hw, 6);
      z3.k[i].querySelector('h4').innerHTML = `${t}<span class="dim" style="text-transform:none;letter-spacing:0"> · ${foraDaFaixa(v, hw)} de ${v.length} fora da faixa</span>`;
    });
    const cartao = (rot, titulo, p, txt) => { const ok = p < .05; return card('', `<div class="fx cx gap" style="margin-bottom:12px"><span class="pill" style="--c:${C.gold}">${rot}</span><span class="led ${ok ? 'ok' : 'bad'}"></span></div><h4>${titulo}</h4><div class="num m" style="color:${ok ? C.ok : C.bad}">${pTxt(p)}</div><div class="lab" style="font-size:22px">${txt}</div>`, 'flex:1'); };
    z3.adf.innerHTML = '';
    z3.adf.append(cartao('A', 'ADF · nível, só constante', e.adfA.p, e.adfA.p < .05 ? 'rejeita a raiz unitária: <b>estacionária</b>' : 'não rejeita a raiz unitária: <b>não estacionária</b>'),
      cartao('B', 'ADF · nível, constante e tendência', e.adfAct.p, e.adfAct.p < .05 ? 'rejeita a raiz unitária com tendência: a série volta para a reta' : 'descontada a tendência, ainda <b>não estacionária</b>: tirar a reta não basta'),
      cartao('C', 'ADF · 1ª diferença (retorno)', e.adfC.p, e.adfC.p < .05 ? 'rejeita a raiz unitária: <b>estacionária</b>. É a diferença que resolve.' : 'não rejeita a raiz unitária'));
  },
  redesenhar() { [z3.gA, z3.gB, z3.gC, ...z3.cor].forEach(g => g && g.draw()); },
  onIdx() { z3.refresh(); }});
z3.beats[0].enter = function () { z3.redesenhar(); z3.poll.limpar(); };
z3.beats[1].enter = function () { z3.poll.revelar(2); if (z3.poll.total()) (z3.poll.vencedora() === 2 ? Som.acerto() : Som.erro()); };

/* ============================================================ U5 · acoplador (cointegração) */
const z4 = zona({id: 'acoplador', ref: 'U5', nome: 'Acoplador', kicker: 'Anatomia da série · cointegração', pos: [12000, -100],
  beats: [
    {t: 'Andam presos por uma coleira?', peso: 1, nota: ['Duas séries não estacionárias podem andar separadas e, ainda assim, ter uma relação estável de longo prazo. É a cointegração: o cão e o dono na coleira.', 'A área sombreada é a distância entre os dois índices.'], enter() { z4.redesenhar(); z4.ch.p = 0; z4.ch.reveal(2200); }},
    {t: 'O teste de Engle-Granger', peso: 1.1, nota: ['A distância (o resíduo da regressão de um índice no outro) é estacionária? Se fosse, haveria coleira. A hipótese nula é que não há cointegração.', 'O resultado do teste depende de qual série entra como dependente, então rodamos nas duas direções.', 'A estatística precisa ser menor que o valor crítico. Se não for, não há coleira, e cada índice pode ser modelado sozinho. Se houvesse, o modelo certo seria um VECM, fora do que vimos em sala.'], enter() { z4.redesenhar(); z4.cs.p = 0; z4.cs.reveal(2000); }},
  ],
  build(c) {
    const a = colunaCard('Memória × GPU · log relativo ao início', '', 'position:absolute'); pos(a, 0, 0, 1000, 560);
    const b = colunaCard('A distância entre os dois (resíduo da regressão)', '', 'position:absolute'); pos(b, 1030, 0, 682, 560); rev(b, {b: 1});
    c.append(a, b);
    const co = D.coint, t = co.t;
    const lo = t.map((_, i) => Math.min(co.m[i], co.g[i])), hi = t.map((_, i) => Math.max(co.m[i], co.g[i]));
    z4.ch = new TS(a.host, {pad: {l: 64, r: 14, t: 8, b: 34}, yfmt: v => fmtN(v, 1), bands: [{t, lo, hi, color: hexA(C.gold, .16)}], series: [
      {t, v: co.m, color: C.mem, w: 2.6, name: 'Memória', fmt: v => fmtN(v, 2), glow: true}, {t, v: co.g, color: C.gpu, w: 2.6, name: 'GPU', fmt: v => fmtN(v, 2), glow: true}]});
    z4.cs = new TS(b.host, {pad: {l: 64, r: 14, t: 8, b: 34}, yfmt: v => fmtN(v, 1), hl: [{y: 0, color: C.dim}], series: [{t, v: co.spread, color: C.gold, w: 2.4, name: 'distância', fmt: v => fmtN(v, 2), glow: true}]});
    const r = el('div', ''); rev(r, {b: 1}); r.style.cssText = 'position:absolute;left:0;top:590px;width:1712px;height:194px;display:flex;gap:22px';
    const cartao = (h, n, l, cor, led) => card('', `<h4>${h}</h4><div class="fx cx gap"><div class="num m" style="color:${cor}">${n}</div>${led ? `<span class="led ${led}"></span>` : ''}</div><div class="lab" style="font-size:20px">${l}</div>`, 'flex:1;padding:14px 20px');
    const [d1, d2] = co.dirs, ok = co.dirs.some(d => d.p < .05);
    const rm = IDX.mem.estac.C, rg = IDX.gpu.estac.C, n = Math.min(rm.length, rg.length), mm = rm.reduce((a, b) => a + b, 0) / rm.length, mg = rg.reduce((a, b) => a + b, 0) / rg.length;
    let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (rm[i] - mm) * (rg[i] - mg); sxx += (rm[i] - mm) ** 2; syy += (rg[i] - mg) ** 2; }
    const corr = sxy / Math.sqrt(sxx * syy);
    r.append(cartao('Memória explicada por GPU', pTxt(d1.p), `estatística ${fmtN(d1.est, 2)}; crítico de 5%: ${fmtN(d1.crit, 2)}`, d1.p < .05 ? C.ok : C.bad, d1.p < .05 ? 'ok' : 'bad'),
      cartao('GPU explicada por Memória', pTxt(d2.p), `estatística ${fmtN(d2.est, 2)}; crítico de 5%: ${fmtN(d2.crit, 2)}`, d2.p < .05 ? C.ok : C.bad, d2.p < .05 ? 'ok' : 'bad'),
      cartao('Veredito', ok ? 'Acopladas' : 'Soltas', ok ? 'ligadas no longo prazo: um VECM seria o modelo adequado' : 'sem coleira em nenhuma direção: cada índice segue o próprio caminho', ok ? C.ok : C.gold),
      cartao('Correlação dos retornos mensais', fmtS(corr, 2), 'andam juntos no curto prazo, mas isso não é uma coleira', C.mem));
    c.appendChild(r);
  },
  redesenhar() { z4.ch && z4.ch.draw(); z4.cs && z4.cs.draw(); }});

/* ============================================================ U6 · fusível H1 (ciclos) */
const z5 = zona({id: 'h1', ref: 'U6', nome: 'Fusível H1 · Ciclos', kicker: 'Hipótese 1 · ciclicidade', pos: [12000, 2400],
  beats: [
    {t: 'Sem a tendência, sobram as ondas', peso: 1, nota: ['Tiramos a reta de tendência do log do índice. O que sobra são as ondas de alta e queda.', 'Os círculos vermelhos são picos e os azuis são vales: topos e fundos com pelo menos 12 meses de distância e movimento de cerca de 35% em relação aos meses vizinhos.'], enter() { z5.redesenhar(); z5.ch.p = 0; z5.ch.reveal(2400); }},
    {t: 'O correlograma do vai-e-vem', peso: 1.1, nota: ['Se a correlação fica positiva, depois negativa e depois volta a ser positiva, há um vai-e-vem: a marca de um ciclo. O lag em que ela chega ao mínimo marca a meia volta: quem estava no topo, tantos meses depois tende a estar no fundo.', 'Atenção: sazonalidade (padrão de calendário, visto no Prisma) e ciclo são coisas diferentes. O ciclo de memória dura vários anos e não tem duração fixa.'], enter() { z5.redesenhar(); z5.ba.p = 0; z5.ba.reveal(1500); }},
    {t: 'O fusível: indícios, não prova', peso: 1, nota: ['Dizemos "indícios de ciclo". As duas evidências são visuais e descritivas, não um teste estatístico: no correlograma a oscilação aparece, mas as barras ficam dentro da faixa de significância (numa série tão persistente, a faixa é larga), e os critérios de pico e vale foram escolhidos pelo grupo.', 'Por isso a H1 não tem p-valor: é uma leitura descritiva, e o fusível acende em dourado, não em verde.'], enter() { z5.veredito(); }},
  ],
  build(c) {
    const a = colunaCard('Série sem tendência (desvio da reta, em log) · picos e vales', '', 'position:absolute'); pos(a, 0, 0, 1060, 530); c.appendChild(a);
    z5.ch = new TS(a.host, {pad: {l: 70, r: 16, t: 24, b: 34}, yfmt: v => fmtN(v, 1), hl: [{y: 0, color: C.dim}], series: []});
    const b = colunaCard('ACF da série sem tendência · 60 meses', '', 'position:absolute'); pos(b, 1090, 0, 622, 530); rev(b, {b: 1}); c.appendChild(b);
    z5.ba = new Bars(b.host, {pad: {l: 60, r: 12, t: 10, b: 34}, data: [], fmt: v => fmtN(v, 1)});
    const r = el('div', ''); rev(r, {b: 1}); r.style.cssText = 'position:absolute;left:0;top:556px;width:1712px;height:228px;display:flex;gap:22px'; z5.r = r; c.appendChild(r);
    z5.refresh();
  },
  refresh() {
    const c = X().ciclos, cor = cI();
    z5.ch.set({series: [{t: c.t, v: c.s, color: cor, w: 2.6, name: 'sem tendência', fmt: v => fmtN(v, 2), glow: true}],
      after: (ctx, sx, sy, ch, lim) => {
        const k = X().ciclos; ctx.font = `17px ${MONO}`; ctx.textAlign = 'center';
        k.picos.forEach((t, i) => { if (t > lim) return; const x = sx(t), y = sy(k.pv[i]); ctx.fillStyle = C.gpu; ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fill(); ctx.fillStyle = C.silk; ctx.textBaseline = 'bottom'; ctx.fillText(fmtMesAno(t), x, y - 15); });
        k.vales.forEach((t, i) => { if (t > lim) return; const x = sx(t), y = sy(k.vv[i]); ctx.fillStyle = C.mem; ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fill(); ctx.fillStyle = C.silk; ctx.textBaseline = 'top'; ctx.fillText(fmtMesAno(t), x, y + 15); });
      }});
    z5.ba.set(Object.assign({data: c.acf.map((v, i) => ({l: (i + 1) % 12 === 0 ? String(i + 1) : null, v, c: i + 1 === c.lagMin ? C.gold : Math.abs(v) > c.bacf[i] ? C.gpu : C.mem, sub: 'defasagem ' + (i + 1) + ' mês(es)'})), dom: domCorr(c.acf, c.bacf)}, faixa(c.bacf)));
    const v = VER[ST.idx].h1;
    const cartao = (h, n, l, cor, flex) => card('', `<h4>${h}</h4><div class="num m" style="color:${cor}">${n}</div><div class="lab" style="font-size:20px">${l}</div>`, `flex:${flex || 1};padding:14px 20px`);
    z5.r.innerHTML = '';
    z5.r.append(rev(cartao('Picos e vales', `${c.picos.length} · ${c.vales.length}`, 'topos e fundos, com 12 meses ou mais entre um e outro', C.gold), {b: 1}),
      rev(cartao('Entre picos', c.intervalo == null ? '–' : fmtN(c.intervalo, 0) + ' meses', 'intervalo médio: sem duração fixa', C.mem), {b: 1}),
      rev(cartao('Meia volta (ACF mínima)', 'lag ' + c.lagMin, `correlação de ${fmtN(c.vMin, 2)}; volta a subir no lag ${c.lagVolta} (${fmtN(c.vVolta, 2)})`, C.gpu, 1.3), {b: 1}),
      rev(card('gold', `<h4>Fusível H1</h4><div class="fx cx gap"><span class="led ${v.tom}" id="h1-led"></span><div style="font-size:38px;font-weight:700;color:${corLed(v.tom)}">${v.rot.toUpperCase()}</div></div><div class="lab" style="font-size:20px">${v.txt}</div>`, 'flex:1.6;padding:14px 20px'), {b: 2}));
    aplicarBatida(z5, ST.z === z5.i ? ST.b : 0);
  },
  veredito() { Som.acerto(); },
  redesenhar() { z5.ch && z5.ch.draw(); z5.ba && z5.ba.draw(); },
  onIdx() { z5.refresh(); }});

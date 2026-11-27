'use strict';
/* Conteúdo dos módulos da placa (parte 2): H2, H3 (jogo), bancada de testes, comparação, ignição e conclusão. */
const CM = {arima: C.mem, arimax: C.gold, garch: C.gpu};
const NM = {arima: 'ARIMA', arimax: 'ARIMAX', garch: 'GARCH'};
const FAM = ['arima', 'arimax', 'garch'];
const MO = f => X()[f];
const COMP = (i, f) => IDX[i].comp.find(c => c.tipo === f);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const corLed = tom => tom === 'ok' ? C.ok : tom === 'bad' || tom === 'gpu' ? C.bad : C.gold;
const kard = (h, n, l, cor, ledc, flex) => card('', `<h4>${h}</h4><div class="fx cx gap"><div class="num m" style="color:${cor}">${n}</div>${ledc ? `<span class="led ${ledc}"></span>` : ''}</div><div class="lab" style="font-size:20px">${l}</div>`, `flex:${flex || 1};padding:14px 20px`);
const pct1 = x => fmtPct(x, 1, true);

/* ============================================================ U7 · fusível H2 (novo patamar) */
const z6 = zona({id: 'h2', ref: 'U7', nome: 'Fusível H2 · Novo patamar', kicker: 'Hipótese 2 · novo patamar', pos: [9000, 2200],
  beats: [
    {t: 'O choque some ou fica?', peso: 1.2, nota: ['A H2 diz que, depois de uma grande valorização, o preço se acomoda mais alto. Em estatística, isso é um choque permanente: ele não se desfaz. É o que chamamos de raiz unitária.', 'Aperte o botão: o mesmo choque, com o mesmo ruído, numa série estacionária (à esquerda) e numa com raiz unitária (à direita). Uma volta à média; a outra fica no novo nível.'], enter() { z6.reset(); }},
    {t: 'O ADF no índice', peso: 1.1, nota: ['O ADF testa a raiz unitária no log do índice. A hipótese nula é que ela existe. p maior ou igual a 0,05 não rejeita: é o resultado a favor da H2.', 'Rodamos duas versões: só com constante e com constante e tendência. A segunda é a mais exigente para uma série que sobe: desconta a subida e só então pergunta se os choques ficam.'], enter() { z6.redesenhar(); z6.lv.p = 0; z6.lv.reveal(2000); }},
    {t: 'O fusível', peso: 1, nota: ['Se as duas versões não rejeitam a raiz unitária, a H2 fica sustentada mesmo considerando a tendência. O ADF não prova a raiz unitária, só não consegue rejeitá-la: a redação certa é "os dados são compatíveis com a H2".', 'Pergunta provável: isso foi causado pela IA? O teste mostra que os choques ficam, não a causa. Juros, pandemia e outros fatores também mexeram no período.'], enter() { z6.redesenhar(); }},
  ],
  build(c) {
    const dL = colunaCard('Estacionária · o choque se dissipa', '', 'position:absolute'), dR = colunaCard('Raiz unitária · o choque fica', '', 'position:absolute');
    pos(dL, 0, 0, 846, 520); pos(dR, 866, 0, 846, 520); rev(dL, {bx: 0}); rev(dR, {bx: 0}); c.append(dL, dR);
    // o mesmo ruído nas duas séries; o choque entra no mês 60
    const R = rng(11), g = () => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R()), n = 120, eps = Array.from({length: n}, g);
    const trilha = (phi, choque) => { let x = 0; return eps.map((e, i) => (x = phi * x + e + (i === 60 ? choque : 0))); };
    z6.tt = Array.from({length: n}, (_, i) => i);
    z6.s = [[trilha(.6, 0), trilha(.6, 6)], [trilha(1, 0), trilha(1, 6)]];
    const dom = a => { const v = a.flat(); return [Math.min(...v) - 1, Math.max(...v) + 1]; };
    const mkd = (host, base, cor, ydom) => new TS(host, {xnum: true, xlab: 'tempo (meses)', hover: false, ydom, pad: {l: 54, r: 14, t: 10, b: 50}, yfmt: v => fmtN(v, 0), hl: [{y: 0, color: C.dim}], vl: [{x: 60, color: hexA(C.gold, .7), label: 'choque'}],
      series: [{t: z6.tt, v: base, color: C.dim, w: 2, name: 'sem choque'}, {t: [], v: [], color: cor, w: 3.4, name: 'com choque', glow: true, show: false}]});
    z6.d1 = mkd(dL.host, z6.s[0][0], C.mem, dom(z6.s[0])); z6.d2 = mkd(dR.host, z6.s[1][0], C.gpu, dom(z6.s[1]));
    // nível do índice (batidas 1 e 2)
    const lv = colunaCard('Log do índice · tendência em dourado', '', 'position:absolute'); pos(lv, 0, 0, 1712, 520); rev(lv, {bs: '1-2'}); c.appendChild(lv);
    z6.lv = new TS(lv.host, {pad: {l: 74, r: 16, t: 10, b: 34}, yfmt: v => fmtN(v, 1), series: []});
    // faixa inferior
    const r0 = el('div', ''); rev(r0, {bx: 0}); r0.style.cssText = 'position:absolute;left:0;top:548px;width:1712px;height:236px;display:flex;gap:22px';
    r0.append(card('', `<h4>Experimento</h4><div class="lab" style="font-size:23px;margin-bottom:14px">O mesmo choque, de +6 desvios, no mês 60, nas duas séries.</div><span class="btn" id="h2-b">Dar um choque</span>`, 'flex:1;padding:16px 22px'),
      card('gold', `<h4>O que isso tem a ver com a H2</h4><div class="frase" style="font-size:27px">Se o preço se acomoda mais alto depois de uma alta e <b>não volta</b>, os choques são permanentes: raiz unitária. O ADF testa justamente isso.</div>`, 'flex:1.6;padding:16px 22px'));
    c.appendChild(r0);
    r0.querySelector('#h2-b').addEventListener('click', () => z6.choque());
    z6.r = el('div', ''); rev(z6.r, {bs: '1-2'}); z6.r.style.cssText = 'position:absolute;left:0;top:548px;width:1712px;height:236px;display:flex;gap:22px'; c.appendChild(z6.r);
    z6.refresh();
  },
  refresh() {
    const e = X().estac, cor = cI(), v = VER[ST.idx].h2;
    z6.lv.set({series: [{t: e.t, v: e.A, color: cor, w: 2.6, name: nomeI(ST.idx) + ' (log)', fmt: v => fmtN(v, 2), glow: true}, {t: e.t, v: e.reta, color: C.gold, w: 2, dash: [8, 8], name: 'tendência', fmt: v => fmtN(v, 2)}]});
    const adf = (h, a, l) => card('', `<h4>${h}</h4><div class="fx cx gap"><div class="num m" style="color:${a.p >= .05 ? C.ok : C.bad}">${pTxt(a.p)}</div><span class="led ${a.p >= .05 ? 'ok' : 'bad'}"></span></div><div class="lab" style="font-size:20px">${l}</div>`, 'flex:1;padding:14px 20px');
    z6.r.innerHTML = '';
    z6.r.append(adf('ADF · só constante', e.adfA, `estatística ${fmtN(e.adfA.est, 2)}; crítico de 5%: ${fmtN(e.adfA.crit, 2)}. ${e.adfA.p >= .05 ? 'Não rejeita a raiz unitária: a favor da H2.' : 'Rejeita a raiz unitária.'}`),
      rev(adf('ADF · constante e tendência', e.adfAct, `estatística ${fmtN(e.adfAct.est, 2)}; crítico de 5%: ${fmtN(e.adfAct.crit, 2)}. ${e.adfAct.p >= .05 ? 'Mesmo descontando a subida, os choques ficam.' : 'Descontada a subida, os choques se dissipam.'}`), {b: 1}),
      rev(card('gold', `<h4>Fusível H2</h4><div class="fx cx gap"><span class="led ${v.tom}"></span><div style="font-size:40px;font-weight:700;color:${corLed(v.tom)}">${v.rot.toUpperCase()}</div></div><div class="lab" style="font-size:20px">${v.txt}</div>`, 'flex:1.5;padding:14px 20px'), {b: 2}));
    aplicarBatida(z6, ST.z === z6.i ? ST.b : 0);
  },
  reset() {
    z6._anim = false;
    [z6.d1, z6.d2].forEach(g => { g.o.series[1].show = false; g.o.series[1].t = []; g.o.series[1].v = []; g.draw(); });
    const b = document.getElementById('h2-b'); if (b) b.classList.remove('sel');
  },
  choque() {
    if (z6._anim) return; z6._anim = true;
    const b = document.getElementById('h2-b'); if (b) b.classList.add('sel');
    Som.varrer(300, 120, .6, .05);
    [z6.d1, z6.d2].forEach(g => { g.o.series[1].show = true; });
    anim(2400, k => {
      const m = 59 + Math.floor(k * 60);
      [[z6.d1, z6.s[0][1]], [z6.d2, z6.s[1][1]]].forEach(([g, s]) => { g.o.series[1].t = z6.tt.slice(59, m + 1); g.o.series[1].v = s.slice(59, m + 1); g.draw(); });
    }, ease.lin).then(() => { z6._anim = false; });
  },
  redesenhar() { z6.lv && z6.lv.draw(); },
  onIdx() { z6.refresh(); }});

/* ============================================================ U8 · fusível H3 (sobe ou desce?) */
const RODADAS = D.jogo;
const NR = RODADAS.length;
const OFFS = Array.from({length: 13}, (_, i) => i - 6);
const esp3 = r => (Math.exp(r.gpu.esp3 / 100) - 1) * 100;
const z7 = zona({id: 'h3', ref: 'U8', nome: 'Fusível H3 · Sobe ou desce?', kicker: 'Hipótese 3 · lançamentos de IA', pos: [6000, 2500],
  beats: Array.from({length: NR + 1}, (_, k) => ({
    t: k === 0 ? 'A aposta começa' : k < NR ? `Resposta ${k} · pergunta ${k + 1}` : 'Resposta final e o teste', peso: k === NR ? 1.5 : .9,
    nota: k === 0 ? ['Aqui a plateia entra: para cada lançamento, levantem a mão. Nos 3 meses seguintes, o Índice GPU vai subir mais ou menos que o normal (a média de 3 meses da amostra, cerca de +9%)?', 'Registre os votos com as teclas 1 (acima) e 2 (abaixo), ou clicando. Backspace desfaz.'] :
      k < NR ? [`Revele a resposta da rodada ${k} e mostre se a plateia acertou.`, 'A faixa dourada no gráfico são os 3 meses seguintes ao lançamento, os mesmos da dummy do modelo.', 'Em seguida, abra a próxima pergunta e colete os votos.'] :
        ['Agora o teste estatístico: uma dummy que vale 1 nos 3 meses seguintes a cada lançamento, dentro de um ARIMAX. Positiva e com p < 0,05 quer dizer retorno maior nesses meses.', 'O ponto decisivo é a segunda coluna: com a era da IA no modelo, o efeito dos lançamentos continua? Se some, o que os dados mostram é a era, e não cada lançamento.', 'Compare com o placar da plateia: palpite ou evidência?'],
    enter() { z7.passo(k); }})),
  build(c) {
    z7.polls = RODADAS.map((r, k) => enquete('h3-' + k, [{t: '↑ Acima', s: 'sobe mais que o normal'}, {t: '↓ Abaixo', s: 'sobe menos ou cai'}]));
    z7.polls.forEach((p, k) => { z7.beats[k].poll = p; p.el.querySelectorAll('.opt').forEach(o => o.style.minHeight = '116px'); });
    const q = card('gold', '', 'position:absolute'); pos(q, 0, 0, 640, 440); c.appendChild(q);
    RODADAS.forEach((r, k) => {
      const b = el('div', '', `<div class="fx cx gap"><span class="pill" style="--c:${C.gold}">rodada ${k + 1}/${NR}</span></div>
        <div style="font-size:50px;font-weight:700;margin:14px 0 2px;line-height:1.05">${r.nome}</div><div class="nota" style="font-size:22px">${fmtData(r.t)} · ${r.emp}</div>
        <div class="frase" style="font-size:25px;margin:12px 0 14px">Nos 3 meses seguintes, o <b>Índice GPU</b> sobe mais ou menos que o normal (+${fmtN(esp3(r), 0)}%)?</div>`);
      b.style.cssText = 'position:absolute;inset:20px 24px'; rev(b, {bx: k}); b.appendChild(z7.polls[k].el); q.appendChild(b);
    });
    const res = card('', '<h4>Resultado da rodada anterior</h4>', 'position:absolute'); pos(res, 0, 460, 640, 324); rev(res, {b: 1}); z7.res = el('div'); res.appendChild(z7.res); c.appendChild(res);
    const fq = el('div', '', ''); rev(fq, {bx: NR}); fq.style.cssText += ';position:absolute;inset:20px 24px;display:flex;flex-direction:column;justify-content:center'; z7.fq = fq; q.appendChild(fq);
    const ph = card('', `<div class="kick">${D.eventos.length} lançamentos de modelos de IA, de 2022 a 2025</div><div class="frase" style="font-size:36px;margin-top:14px">Sua intuição vale mais que o modelo?</div><div class="nota" style="font-size:24px;margin-top:14px">A cada rodada, um lançamento. Levantem a mão: o Índice GPU sobe mais ou menos que o normal nos 3 meses seguintes? Vamos ver quem acerta.</div>`, 'position:absolute;display:flex;flex-direction:column;justify-content:center');
    pos(ph, 680, 0, 1032, 520); rev(ph, {bx: 0}); c.appendChild(ph);
    const gc = colunaCard('', '', 'position:absolute'); pos(gc, 680, 0, 1032, 520); rev(gc, {bs: '1-' + (NR - 1)}); c.appendChild(gc); z7.gt = el('div', 'fx cx gap', ''); gc.insertBefore(z7.gt, gc.host);
    z7.ch = new TS(gc.host, {xnum: true, xfmt: v => (v > 0 ? '+' : '') + v, xlab: 'meses em relação ao lançamento (0 = mês do lançamento)', pad: {l: 66, r: 16, t: 10, b: 50}, yfmt: v => fmtN(v, 0) + '%', series: [],
      hl: [{y: 0, color: C.dim}], vl: [{x: 0, color: hexA(C.gold, .7), label: 'lançamento'}], regions: [{x0: 0, x1: 3, color: hexA(C.gold, .10)}], tipfn: () => null});
    const tb = card('', '', 'position:absolute;overflow:hidden'); pos(tb, 680, 0, 1032, 520); rev(tb, {bx: NR}); c.appendChild(tb); z7.tb = tb;
    const sc = card('', '<h4>Placar da plateia</h4>', 'position:absolute'); pos(sc, 680, 540, 1032, 244); rev(sc, {b: 1});
    z7.tiles = el('div', 'fx gap'); z7.tiles.style.flexWrap = 'wrap';
    RODADAS.forEach(r => z7.tiles.appendChild(el('span', 'pill', r.nome)));
    z7.sint = el('div', ''); z7.sint.style.cssText = 'margin-top:12px'; rev(z7.sint, {bs: NR + '-' + NR});
    sc.append(z7.tiles, z7.sint); c.appendChild(sc);
    z7.resultado = new Array(NR).fill(null); z7.sc = sc;
    z7.tabela();
  },
  tabela() {
    const h = X().h3, v = VER[ST.idx].h3;
    const f = (cf, p) => `<span style="color:${p < .05 ? C.ok : C.dim}">${fmtN(cf, 2)} <span class="dim">(${p < .001 ? '<0,001' : fmtN(p, 2)})</span></span>`;
    const linhas = [1, 2, 3].map(j => { const s = h.rob.find(g => g.j === j && g.v === 'com constante'), t = h.junto.find(g => g.j === j);
      return `<tr style="${j === D.janela ? `color:${C.silk}` : ''}"><td>${j} mês(es)${j === D.janela ? ' ★' : ''}</td><td class="v">${s.n}</td><td class="v">${fmtN(t.corr, 2)}</td><td class="v">${f(s.coef, s.p)}</td><td class="v">${f(t.coefL, t.pL)}</td><td class="v">${f(t.coefE, t.pE)}</td></tr>`; }).join('');
    z7.tb.innerHTML = `<h4>Dummy de lançamentos no ARIMAX · ${nomeI(ST.idx)}</h4>
      <table class="ds" style="font-size:21px"><tr><th>janela</th><th style="text-align:right">meses<br>com dummy</th><th style="text-align:right">correlação<br>com a era</th><th style="text-align:right">lançamento<br>sozinho</th><th style="text-align:right">lançamento<br>com a era</th><th style="text-align:right">era da IA<br>no modelo</th></tr>${linhas}</table>
      <div class="nota" style="font-size:19px;margin:8px 0">Células: coeficiente em p.p. de retorno mensal (p-valor). Verde: positivo e p &lt; 0,05. A janela de 3 meses (★) é a da H3. Nas 6 versões testadas (janelas de 1 a 3, com e sem constante), ${h.nSig} deram positivo e significativo.</div>
      <div class="fx cx gap"><span class="led ${v.tom}"></span><div style="font-size:30px;font-weight:700;color:${corLed(v.tom)}">${v.rot.toUpperCase()}</div></div><div class="lab" style="font-size:20px">${v.txt}</div>`;
  },
  passo(k) {
    if (k < NR) z7.polls[k].limpar();
    if (k >= 1) {
      const r = RODADAS[k - 1], p = z7.polls[k - 1], g = r.gpu, car = g.car[9], real = g.acima ? 0 : 1, crowd = p.vencedora();
      p.revelar(real); const certo = crowd == null ? null : crowd === real; z7.resultado[k - 1] = certo;
      z7.ch.set({series: [{t: OFFS, v: r.mem.car, color: C.mem, w: 2.4, name: 'Memória', fmt: v => fmtPct(v, 1, true)}, {t: OFFS, v: g.car, color: C.gpu, w: 3.4, name: 'GPU', fmt: v => fmtPct(v, 1, true), glow: true}],
        hl: [{y: 0, color: C.dim}, {y: esp3(r), color: hexA(C.gold, .8), label: 'normal em 3 meses: ' + fmtPct(esp3(r), 0, true), w: 1.5, dash: [4, 8]}]});
      z7.ch.p = 0; z7.ch.reveal(1600);
      z7.gt.innerHTML = `<span class="pill" style="--c:${C.gold}">${r.nome}</span><span class="nota" style="flex:1">variação do índice desde o fechamento do mês do lançamento</span><span class="mono" style="color:${C.gpu}">● GPU</span><span class="mono" style="color:${C.mem}">● Memória</span>`;
      const dir = i => i === 0 ? '↑ acima' : '↓ abaixo';
      z7.res.innerHTML = `<div class="fx cx gap" style="margin:6px 0 12px"><span style="font-size:70px;line-height:1">${certo == null ? '·' : certo ? '✓' : '✗'}</span><div style="font-size:34px;font-weight:700;color:${certo == null ? C.dim : certo ? C.ok : C.bad}">${certo == null ? 'sem votos' : certo ? 'a plateia acertou' : 'a plateia errou'}</div></div>
        <div class="nota" style="font-size:23px">Plateia: <b>${crowd == null ? '—' : dir(crowd)}</b> (${p.votos.c[0]} × ${p.votos.c[1]})<br>Realidade no Índice GPU: <b style="color:${real === 0 ? C.ok : C.bad}">${dir(real)}</b> (${fmtPct(car, 1, true)} em 3 meses; normal: ${fmtPct(esp3(r), 0, true)})</div>`;
      if (certo != null) (certo ? Som.acerto() : Som.erro());
      z7.tiles.children[k - 1].style.cssText = `--c:${certo == null ? C.line : certo ? C.ok : C.bad}`; z7.tiles.children[k - 1].textContent = (certo == null ? '· ' : certo ? '✓ ' : '✗ ') + r.nome;
    }
    if (k === NR) {
      const ac = z7.resultado.filter(x => x === true).length, vot = z7.resultado.filter(x => x != null).length, v = VER[ST.idx].h3;
      z7.fq.innerHTML = `<div class="kick">placar da plateia</div><div class="num" style="margin:14px 0;color:${C.gold}">${vot ? ac + ' de ' + vot : '–'}</div><div class="frase" style="font-size:26px">${vot ? (ac / vot > .5 ? 'acertos: a intuição da plateia foi melhor que uma moeda.' : ac / vot < .5 ? 'acertos: pior que uma moeda. Acertar esse tipo de movimento é difícil.' : 'acertos: igual a uma moeda.') : 'sem votos registrados.'}</div>`;
      z7.sint.innerHTML = ['mem', 'gpu'].map(i => { const w = VER[i].h3; return `<div class="fx cx gap" style="margin-top:6px"><span class="led ${w.tom}"></span><span class="mono" style="font-size:20px;color:${i === 'mem' ? C.mem : C.gpu}">${i === 'mem' ? 'MEMÓRIA' : 'GPU'}</span><b style="font-size:26px;color:${corLed(w.tom)}">${w.rot.toUpperCase()}</b></div>`; }).join('') +
        (vot ? `<div class="nota" style="font-size:19px;margin-top:6px">A plateia acertou ${ac} de ${vot}.</div>` : '');
    }
  },
  redesenhar() { z7.ch && z7.ch.draw(); },
  onIdx() { z7.tabela(); }});

/* ============================================================ U9 · bancada de testes (três modelos) */
const PX = i => 120 + i * 2060;
const stepper = a => `<div class="fx cx gap" style="margin-bottom:14px;flex-wrap:wrap">${['1 Identificação', '2 Estimação', '3 Diagnóstico', '4 Previsão'].map((s, i) => `<span class="pill" style="--c:${i <= a ? C.gold : C.line}">${s}</span>`).join('')}</div>`;
const tabParam = ps => `<table class="ds"><tr><th>parâmetro</th><th style="text-align:right">coef.</th><th style="text-align:right">erro</th><th style="text-align:right">p</th></tr>${ps.map(p => `<tr style="color:${p.p < .05 ? C.silk : C.dim}"><td>${rotP(p.n)}</td><td class="v">${fmtN(p.c, 3)}</td><td class="v">${fmtN(p.se, 3)}</td><td class="v" style="color:${p.p < .05 ? C.ok : C.dim}">${fmtP(p.p)}</td></tr>`).join('')}</table>`;
const z8 = zona({id: 'bancada', ref: 'U9', nome: 'Bancada de testes', kicker: 'Modelagem · três modelos', pos: [1000, 2300], w: 6200, h: 1030, semCabeca: true,
  beats: [
    {t: 'Os três componentes', peso: 1.2, foco: () => ({x: z8.pos[0], y: z8.pos[1], w: 6300, h: 1150}), nota: ['Três modelos, cada um ligado a uma ideia do projeto: ARIMA (só o passado da série), ARIMAX (o passado mais a era da IA, como variável externa) e GARCH (a volatilidade em ondas).', 'Todos usam a mesma série: o retorno mensal em log, em %, de 02/2012 a 12/2025. Só assim AIC e BIC são comparáveis. Um ARMA(p, q) no retorno é exatamente um ARIMA(p, 1, q) no log do índice: o "1" é a diferença que já foi aplicada.', 'Sem constante (drift), exceto no ARIMAX, onde ela é necessária para o teste fazer sentido.']},
    {t: 'ARIMA · 1 Identificação', peso: 1.1, foco: () => z8.f(0), nota: ['Box-Jenkins tem quatro passos: identificar, estimar, diagnosticar e prever.', 'Identificação: o ADF diz quantas diferenças (d = 1). A ACF e a PACF dos retornos sugerem p e q. As barras que passam da faixa são poucas, então a ordem é baixa: testamos p e q de 0 a 2.'], enter() { z8.cA.forEach(g => g.draw()); }},
    {t: 'ARIMA · 2 Estimação', peso: 1.1, foco: () => z8.f(0), nota: ['Ajustamos as 9 combinações de (p, q) e ficamos com a de menor AIC. As barras mostram a distância de cada candidata até a melhor.', 'Cuidado com o ARIMA(1,1,1): se o AR e o MA quase se anulam, um termo compensa o outro e o modelo fica perto de um passeio aleatório. É por isso que o BIC, que pune mais a complexidade, pode preferir o ARIMA(0,1,0).'], enter() { z8.cA.forEach(g => g.draw()); z8.bEst.p = 0; z8.bEst.reveal(1400); }},
    {t: 'ARIMA · 3 Diagnóstico', peso: 1.1, foco: () => z8.f(0), nota: ['Os resíduos devem parecer ruído. O Ljung-Box tem hipótese nula de que não há autocorrelação: p maior ou igual a 0,05 é o resultado desejado.', 'As barras da ACF dos resíduos mostram o tamanho do que sobrou. O quarto passo, a previsão, vem no módulo Ignição.'], enter() { z8.bRes.draw(); z8.bRes.p = 0; z8.bRes.reveal(1400); }},
    {t: 'ARIMAX · de onde vem a era da IA', peso: 1.1, foco: () => z8.f(1), nota: ['O ARIMAX é o ARIMA com uma variável externa. Aqui o X é a dummy da era da IA: vale 0 até 11/2022 e 1 de 12/2022 em diante, o mês seguinte ao lançamento do ChatGPT.', 'Como chegamos a ela: a H3 original testava cada lançamento. O módulo da H3 mostrou o que acontece quando a era entra no modelo. A era vem da análise da H3, e deve ser apresentada assim, não como hipótese definida desde o início.', 'A data foi escolhida pelo evento, não pelo resultado: testar outras datas até achar a melhor seria p-hacking.'], enter() { z8.cR.draw(); z8.cR.p = 0; z8.cR.reveal(2200, ease.lin); }},
    {t: 'ARIMAX · o efeito da era', peso: 1.1, foco: () => z8.f(1), nota: ['A constante é o retorno médio mensal antes da era (a referência). O coeficiente da era é quanto o retorno mensal ficou acima dessa referência a partir de 12/2022.', 'Sem a constante, o coeficiente compararia a era com retorno zero, e qualquer alta normal do setor pareceria efeito da IA. A versão sem constante aparece num cartão, por transparência.', 'Coeficiente positivo com p < 0,05: o retorno mensal ficou significativamente maior na era da IA.']},
    {t: 'GARCH · a volatilidade em ondas', peso: 1.1, foco: () => z8.f(2), nota: ['Volatilidade é o tamanho típico das oscilações. Ela vem em ondas: meses agitados vêm em sequência. O teste ARCH-LM nos resíduos do ARIMA confirma: a hipótese nula é variância constante.', 'Por isso o ARIMA, que supõe variância constante, é incompleto: subestima o risco nas crises.'], enter() { z8.cV.draw(); z8.cV.p = 0; z8.cV.reveal(3200, ease.lin); }},
    {t: 'GARCH · o resultado', peso: 1.1, foco: () => z8.f(2), nota: ['No GARCH(1,1), a variância de cada mês depende de um nível base (ômega), do choque do mês anterior (alfa) e da variância do mês anterior (beta). A soma alfa + beta perto de 1 quer dizer que a agitação demora a passar.', 'A média do retorno é zero: o GARCH concentra o esforço na variância. O ganho dele está no intervalo de previsão, não no valor central.']},
  ],
  f(i) { return {x: z8.pos[0] - 2060 + 2060 * i, y: z8.pos[1], w: 1910, h: 1090}; },
  build(c) {
    const pn = (i, ref, nome, sub, cor) => {
      const p = el('div', 'painel'); p.style.left = PX(i) + 'px'; p.style.top = '0';
      ['t', 'b', 'l', 'r'].forEach(s => p.appendChild(el('div', 'pin ' + s)));
      p.appendChild(el('div', 'zh', `<span class="ref">${ref}</span><div class="zt"><div class="kick">${sub}</div><div class="ztitulo" style="color:${cor}">${nome}</div></div>`));
      const pc = el('div'); pc.style.cssText = 'position:relative;height:784px'; p.appendChild(pc); c.appendChild(p); return pc;
    };
    const rosto = (pc, nome, cor, linha) => {
      const f = el('div', ''); rev(f, {bx: 0}); f.style.cssText = 'position:absolute;inset:0';
      f.innerHTML = `<div class="ic" style="--c:${cor};position:absolute;left:30px;top:20px;width:1650px;height:430px"><div class="pl"></div><div class="pr"></div><div class="pt"></div><div class="pb"></div>
        <div style="position:absolute;inset:0;display:grid;place-items:center;text-align:center"><div class="tk" style="font-size:210px;color:${cor};letter-spacing:.02em">${nome}</div></div></div>
        <div class="frase" style="position:absolute;left:30px;right:30px;top:520px;text-align:center;font-size:86px;line-height:1.15;max-width:none">${linha}</div>`;
      pc.appendChild(f);
    };
    const A = pn(0, 'U9a', 'ARIMA', 'Modelo 1 · Box-Jenkins', C.mem), B = pn(1, 'U9b', 'ARIMAX(1,1,1)', 'Modelo 2 · a era da IA', C.gold), G = pn(2, 'U9c', 'GARCH(1,1)', 'Modelo 3 · volatilidade', C.gpu);
    rosto(A, 'ARIMA', C.mem, 'Só o passado<br>da própria série');
    rosto(B, 'ARIMAX', C.gold, 'O passado e a<br><b>era da IA</b>');
    rosto(G, 'GARCH', C.gpu, 'A volatilidade<br>tem memória?');
    z8.cA = [];
    // ARIMA 1
    const a1 = el('div'); rev(a1, {bx: 1}); a1.style.cssText = 'position:absolute;inset:0'; A.appendChild(a1);
    z8.a1 = {acf: colunaCard('ACF dos retornos mensais · quais defasagens importam (q)', '', 'position:absolute'), pacf: colunaCard('PACF dos retornos mensais · quais defasagens importam (p)', '', 'position:absolute'), dir: el('div', 'fy gap')};
    pos(z8.a1.acf, 0, 0, 1100, 380); pos(z8.a1.pacf, 0, 404, 1100, 380); pos(z8.a1.dir, 1140, 0, 572, 784);
    a1.append(z8.a1.acf, z8.a1.pacf, z8.a1.dir);
    z8.gAcf = new Bars(z8.a1.acf.host, {pad: {l: 60, r: 14, t: 8, b: 34}, data: []}); z8.gPacf = new Bars(z8.a1.pacf.host, {pad: {l: 60, r: 14, t: 8, b: 34}, data: []});
    z8.cA.push(z8.gAcf, z8.gPacf);
    // ARIMA 2
    const a2 = el('div'); rev(a2, {bx: 2}); a2.style.cssText = 'position:absolute;inset:0'; A.appendChild(a2);
    const kc = colunaCard('As 9 candidatas pelo AIC · distância até a melhor (menor é melhor)', '', 'position:absolute'); pos(kc, 0, 0, 1060, 784); a2.appendChild(kc);
    z8.bEst = new Bars(kc.host, {h: true, pad: {l: 190, r: 90, t: 10, b: 36}, data: [], dom: [0, 1], fmt: v => fmtN(v, 0), vfmt: v => '+' + fmtN(v, 1)});
    z8.a2 = el('div', 'fy gap'); pos(z8.a2, 1100, 0, 612, 784); a2.appendChild(z8.a2);
    // ARIMA 3
    const a3 = el('div'); rev(a3, {bx: 3}); a3.style.cssText = 'position:absolute;inset:0'; A.appendChild(a3);
    const kr = colunaCard('ACF dos resíduos · o que o modelo não captou', '', 'position:absolute'); pos(kr, 0, 0, 1060, 520); a3.appendChild(kr);
    z8.bRes = new Bars(kr.host, {pad: {l: 60, r: 14, t: 8, b: 34}, data: []}); z8.cA.push(z8.bRes);
    z8.a3 = el('div', 'fy gap'); pos(z8.a3, 1100, 0, 612, 784); a3.appendChild(z8.a3);
    z8.a3b = el('div', 'fx gap'); pos(z8.a3b, 0, 544, 1060, 240); a3.appendChild(z8.a3b);
    // ARIMAX
    const s1 = el('div'); rev(s1, {bx: 4}); s1.style.cssText = 'position:absolute;inset:0'; B.appendChild(s1);
    const ks = colunaCard('Retorno mensal · a faixa dourada é a era da IA (desde 12/2022)', '', 'position:absolute'); pos(ks, 0, 0, 1100, 520); s1.appendChild(ks);
    z8.cR = new TS(ks.host, {hover: false, pad: {l: 70, r: 14, t: 14, b: 34}, yfmt: v => fmtN(v, 0) + '%', series: []});
    z8.s1a = el('div', 'fx gap'); pos(z8.s1a, 0, 544, 1100, 240); s1.appendChild(z8.s1a);
    z8.s1b = el('div', 'fy gap'); pos(z8.s1b, 1140, 0, 572, 784); s1.appendChild(z8.s1b);
    const s2 = el('div'); rev(s2, {bx: 5}); s2.style.cssText = 'position:absolute;inset:0'; B.appendChild(s2);
    z8.s2a = card('', '', 'position:absolute;overflow:hidden'); pos(z8.s2a, 0, 0, 1100, 784); z8.s2b = el('div', 'fy gap'); pos(z8.s2b, 1140, 0, 572, 784); s2.append(z8.s2a, z8.s2b);
    // GARCH
    const g1 = el('div'); rev(g1, {bx: 6}); g1.style.cssText = 'position:absolute;inset:0'; G.appendChild(g1);
    const kv = colunaCard('Volatilidade condicional · % ao mês · o sismógrafo do mercado', '', 'position:absolute'); pos(kv, 0, 0, 1712, 520); g1.appendChild(kv);
    z8.cV = new TS(kv.host, {pad: {l: 70, r: 16, t: 10, b: 34}, series: [], yfmt: v => fmtN(v, 0) + '%'});
    z8.g1 = el('div', 'fx gap'); pos(z8.g1, 0, 544, 1712, 240); g1.appendChild(z8.g1);
    const g2 = el('div'); rev(g2, {bx: 7}); g2.style.cssText = 'position:absolute;inset:0'; G.appendChild(g2);
    z8.g2a = card('', '', 'position:absolute;overflow:hidden'); pos(z8.g2a, 0, 0, 820, 520); z8.g2b = card('', '', 'position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center'); pos(z8.g2b, 860, 0, 420, 520);
    z8.g2c = card('', '', 'position:absolute'); pos(z8.g2c, 1320, 0, 392, 520); z8.g2d = el('div', 'fx gap'); pos(z8.g2d, 0, 544, 1712, 240); g2.append(z8.g2a, z8.g2b, z8.g2c, z8.g2d);
    z8.refresh();
  },
  refresh() {
    const e = X().estac, ar = MO('arima'), ax = MO('arimax'), ga = MO('garch'), cA = COMP(ST.idx, 'arima'), cX = COMP(ST.idx, 'arimax'), cG = COMP(ST.idx, 'garch');
    // ARIMA 1
    corrSet(z8.gAcf, e.cC.acf, e.cC.bacf, 6); corrSet(z8.gPacf, e.cC.pacf, e.cC.bpacf, 6);
    const fa = foraDaFaixa(e.cC.acf, e.cC.bacf), fp = foraDaFaixa(e.cC.pacf, e.cC.bpacf);
    z8.a1.dir.innerHTML = ''; z8.a1.dir.append(el('div', '', stepper(0)), kard('Diferenciação', 'd = 1', `ADF do nível: ${pTxt(e.adfA.p)}. Do retorno: ${pTxt(e.adfC.p)}. Uma diferença basta`, C.gold, null, .9),
      kard('Ordens p e q', `${fa} e ${fp}`, `barras fora da faixa na ACF e na PACF, de 36: poucas defasagens importam. Testamos p e q de 0 a 2`, C.silk, null, 1.1));
    // ARIMA 2
    const g = ar.grade, mn = g[0].aic, dm = Math.max(...g.map(x => x.aic - mn)) || 1;
    z8.bEst.set({data: g.map((x, i) => ({l: x.d.replace('ARIMA', ''), v: x.aic - mn, c: i === 0 ? C.gold : x.d === ar.melhorBic ? C.violet : C.mem, win: i === 0, sub: 'AIC ' + fmtN(x.aic, 1) + ' · BIC ' + fmtN(x.bic, 1)})), dom: [0, dm * 1.18]});
    const aviso = ar.nota === 'cancela' ? 'AR e MA quase se anulam: um termo compensa o outro e o modelo fica perto de um passeio aleatório.' : ar.nota === 'ar1' ? 'AR muito perto de 1: o retorno esperado muda devagar, acompanhando a média dos retornos recentes.' : '';
    z8.a2.innerHTML = ''; z8.a2.append(el('div', '', stepper(1)), card('gold', `<h4>Escolhida pelo AIC</h4><div style="font-size:46px;font-weight:700;color:${C.gold}">${ar.desc}</div><div class="lab" style="font-size:20px">menor AIC (${fmtN(g[0].aic, 1)}) entre 9 candidatas. Pelo BIC (roxo) seria ${ar.melhorBic}.</div>`, 'padding:16px 22px'),
      card('', `<h4>Parâmetros</h4>${tabParam(ar.params)}${aviso ? `<div class="nota" style="font-size:19px;margin-top:8px">${aviso}</div>` : ''}`, 'flex:1;overflow:hidden;padding:14px 18px'));
    // ARIMA 3
    corrSet(z8.bRes, ar.acfres, ar.bacfres, 6);
    const lbk = (rot, p) => kard('Ljung-Box · ' + rot, pTxt(p), p >= .05 ? 'sem autocorrelação restante: o modelo captou o padrão' : 'ainda há autocorrelação nos resíduos', p >= .05 ? C.ok : C.gold, p >= .05 ? 'ok' : 'gold', 1);
    z8.a3.innerHTML = ''; z8.a3.append(el('div', '', stepper(2)), lbk('6 defasagens', ar.lb6), lbk('12 defasagens', ar.lb12));
    z8.a3b.innerHTML = ''; z8.a3b.append(kard('AIC', fmtN(cA.aic, 1), 'ajuste, descontada a complexidade', C.mem), kard('BIC', fmtN(cA.bic, 1), 'pune mais os parâmetros', C.mem), kard('Parâmetros', String(cA.k), 'incluindo a variância do erro', C.silk));
    // ARIMAX
    z8.cR.set({series: [{t: ax.tr, v: ax.r, color: 'rgba(0,0,0,0)', w: .1}], hl: [{y: 0, color: C.dim}], regions: [{x0: ax.tr[ax.n - ax.nEra] - 15, x1: 1e9, color: hexA(C.gold, .08)}],
      after: (ctx, sx, sy, ch, lim) => {
        const a = X().arimax, w = Math.max(2, (sx(30) - sx(0)) * .72), z = sy(0), ini = a.tr[a.n - a.nEra] - 15;
        a.tr.forEach((t, i) => { if (t > lim) return; const y = sy(a.r[i]); ctx.fillStyle = a.r[i] > 0 ? hexA(C.ok, .75) : hexA(C.gpu, .75); ctx.fillRect(sx(t) - w / 2, Math.min(y, z), w, Math.abs(y - z) || 1); });
        const seg = (t0, t1, m, cor, esq) => { if (t0 > lim) return; const x0 = sx(t0), x1 = sx(Math.min(t1, lim)), y = sy(m); ctx.strokeStyle = cor; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.fillStyle = cor; ctx.font = `19px ${MONO}`; ctx.textAlign = esq ? 'left' : 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('média ' + fmtN(m, 2) + '%/mês', esq ? x0 + 8 : x1 - 8, y - 8); };
        seg(a.tr[0], ini, a.mAntes, C.silk, true); seg(ini, a.tr[a.n - 1], a.mDepois, C.gold, false);
      }});
    const erav = ax.coef > 0 && ax.p < .05;
    z8.s1a.innerHTML = ''; z8.s1a.append(kard('Retorno médio antes', fmtN(ax.mAntes, 2) + '%', `por mês, nos ${ax.n - ax.nEra} meses até 11/2022`, C.silk), kard('Na era da IA', fmtN(ax.mDepois, 2) + '%', `por mês, nos ${ax.nEra} meses desde 12/2022`, C.gold), kard('Meses na era', `${ax.nEra} de ${ax.n}`, 'dummy = 1', C.mem));
    z8.s1b.innerHTML = ''; z8.s1b.append(card('gold', `<h4>O X do ARIMAX</h4><div class="frase" style="font-size:28px">A dummy <b>era_ia</b> vale 0 até 11/2022 e 1 de 12/2022 em diante: o mês seguinte ao ChatGPT (30/11/2022).</div>`, 'padding:18px 24px'),
      card('', `<h4>E os lançamentos, isolados?</h4><div class="frase" style="font-size:26px">${VER[ST.idx].h3.txt}.</div><div class="nota" style="margin-top:10px;font-size:20px">O detalhe está no módulo da H3.</div>`, 'padding:18px 24px; flex:1.2'));
    // ARIMAX 2
    z8.s2a.innerHTML = `<h4>Parâmetros estimados · ★ = era da IA</h4>${tabParam(ax.params)}<div class="nota" style="font-size:20px;margin-top:10px">A constante é o retorno médio mensal antes da era; o coeficiente da era é quanto o retorno ficou acima dele.</div>`;
    z8.s2b.innerHTML = '';
    z8.s2b.append(card('gold', `<h4>Efeito da era da IA</h4><div class="fx cx gap"><div class="num m" style="color:${erav ? C.gold : C.dim}">${fmtN(ax.coef, 2)} p.p.</div><span class="led ${erav ? 'ok' : 'gold'}"></span></div><div class="lab" style="font-size:21px">por mês, acima do retorno médio de antes. IC 95%: ${fmtN(ax.ic[0], 2)} a ${fmtN(ax.ic[1], 2)}; ${pTxt(ax.p)}. ${erav ? 'O retorno ficou significativamente maior na era da IA.' : 'Sem evidência de mudança de patamar.'}`, 'padding:18px 22px'),
      kard('Sem a constante', fmtN(ax.coefSem, 2) + ' p.p.', `${pTxt(ax.pSem)}. Compara a era com retorno zero, e por isso exagera o efeito`, C.dim),
      kard('AIC · BIC', fmtN(cX.aic, 1) + ' · ' + fmtN(cX.bic, 1), 'ajuste aos mesmos 167 meses', C.mem));
    // GARCH
    z8.cV.set({series: [{t: ga.tv, v: ga.absr, color: C.dim, w: 1.4, name: '|retorno| mensal', fmt: v => fmtPct(v, 1)}, {t: ga.tv, v: ga.vol, color: C.violet, w: 2.6, name: 'volatilidade estimada', fmt: v => fmtPct(v, 1), glow: true}]});
    const arch = (rot, p) => kard('ARCH-LM · ' + rot, pTxt(p), p < .05 ? 'rejeita a variância constante: a volatilidade vem em ondas' : 'não rejeita a variância constante', p < .05 ? C.ok : C.dim, p < .05 ? 'ok' : 'gold', 1.2);
    z8.g1.innerHTML = ''; z8.g1.append(arch('6 defasagens', ga.arch6), arch('12 defasagens', ga.arch12), kard('Pico de volatilidade', fmtN(ga.volMax, 1) + '%', 'ao mês, no ponto mais alto da série', C.gpu), kard('Volatilidade em 12/2025', fmtN(ga.volAtual, 1) + '%', 'ao mês', C.mem));
    z8.g2a.innerHTML = `<h4>Parâmetros estimados</h4>${tabParam(ga.params)}`;
    z8.g2b.innerHTML = `<h4>Persistência (α + β)</h4><div class="gauge-w" style="--gs:260px"><div class="gauge" style="--v:${Math.min(1, ga.persist)};--c:${C.violet}"></div><div class="gv" style="color:${C.violet}">${fmtN(ga.persist, 3)}</div></div><div class="lab" style="font-size:20px;margin-top:8px">${ga.persist > .99 ? 'quase 1: a volatilidade praticamente não volta ao nível médio' : 'perto de 1: a agitação demora a passar'}</div>`;
    const lbok = ga.lb2 >= .05;
    z8.g2c.innerHTML = `<h4>Diagnóstico</h4><div class="fx cx gap"><span class="led ${lbok ? 'ok' : 'gold'}"></span><div class="num s" style="color:${lbok ? C.ok : C.gold}">${pTxt(ga.lb2)}</div></div><div class="lab" style="font-size:21px">Ljung-Box nos resíduos ao quadrado (12 defasagens). ${lbok ? 'O modelo captou as ondas de volatilidade.' : 'Ainda sobra agrupamento de volatilidade.'}</div>`;
    const al = ga.params.find(p => p.n === 'alpha[1]'), be = ga.params.find(p => p.n === 'beta[1]');
    z8.g2d.innerHTML = ''; z8.g2d.append(kard('AIC', fmtN(cG.aic, 1), 'mesma série e mesma escala do ARIMA', C.mem), kard('BIC', fmtN(cG.bic, 1), 'pune mais os parâmetros', C.mem),
      kard('Leitura', al.p >= .05 && be.p < .05 ? 'β manda' : al.p < .05 && be.p < .05 ? 'α e β' : 'fraco', al.p >= .05 && be.p < .05 ? 'o choque de um mês pesa pouco (α); a memória da volatilidade (β) é significativa' : al.p < .05 && be.p < .05 ? 'tanto o choque do mês quanto a memória importam' : 'nenhum dos dois parâmetros é significativo', C.silk, null, 1.6));
    aplicarBatida(z8, ST.z === z8.i ? ST.b : 0);
  },
  onIdx() { z8.refresh(); }});

/* ============================================================ U10 · comparação por AIC e BIC */
const z9 = zona({id: 'bench', ref: 'U10', nome: 'Dinamômetro', kicker: 'Modelagem · comparação por AIC e BIC', pos: [1000, 4700],
  beats: [
    {t: 'AIC e BIC', peso: 1.2, nota: ['AIC e BIC medem o quanto o modelo explica os dados, descontando a complexidade. Menor é melhor. O BIC pune mais os parâmetros extras. Os valores podem ser negativos: só importa qual é o menor.', 'Os três modelos usam a mesma série, o mesmo período e a mesma escala, então a comparação vale.', 'Diferença de AIC menor que 2 costuma ser considerada pequena: os modelos ficam praticamente empatados.'], enter() { z9.redesenhar(); z9.bAic.p = 0; z9.bBic.p = 0; z9.bAic.reveal(1600); z9.bBic.reveal(1600); }},
    {t: 'Aposta: quem prevê melhor?', peso: .9, nota: ['Ajustar bem os dados passados não é o mesmo que prever o futuro. Pergunte: qual dos três erra menos nos meses de 2026 já fechados, que ficaram fora da estimação? Votem com 1, 2 ou 3.'], enter() { z9.poll.limpar(); }},
    {t: 'Ajustar bem não é prever bem', peso: 1.2, nota: ['A previsão de 12 meses feita em 12/2025 é comparada com o que aconteceu nos meses de 2026 já fechados. O RMSE é o erro típico em pontos do índice: menor é melhor.', 'O modelo ingênuo (todos os meses de 2026 iguais a 12/2025) é a régua. É uma única janela de previsão: serve como ilustração, não como prova de qual modelo é melhor.'], enter() { z9.revelar(); }},
  ],
  build(c) {
    const ka = colunaCard('AIC · distância até o melhor', '', 'position:absolute'), kb = colunaCard('BIC · distância até o melhor', '', 'position:absolute');
    pos(ka, 0, 0, 840, 290); pos(kb, 872, 0, 840, 290); c.append(ka, kb);
    z9.bAic = new Bars(ka.host, {h: true, pad: {l: 120, r: 100, t: 10, b: 34}, data: []}); z9.bBic = new Bars(kb.host, {h: true, pad: {l: 120, r: 100, t: 10, b: 34}, data: []});
    z9.txt = card('', '', 'position:absolute'); pos(z9.txt, 0, 306, 1712, 226); c.appendChild(z9.txt);
    z9.poll = enquete('bench', [{t: 'ARIMA', s: 'só o passado'}, {t: 'ARIMAX', s: 'passado + era da IA'}, {t: 'GARCH', s: 'volatilidade'}]); z9.beats[1].poll = z9.poll;
    const pw = card('', '<h4>Quem erra menos em 2026?</h4>', 'position:absolute'); pos(pw, 0, 548, 860, 236); rev(pw, {b: 1}); z9.poll.el.style.height = '150px'; pw.appendChild(z9.poll.el); c.appendChild(pw);
    const rb = colunaCard('Erro (RMSE) em 2026 · pontos do índice', '', 'position:absolute'); pos(rb, 900, 548, 812, 236); rev(rb, {b: 2}); c.appendChild(rb);
    z9.txtErro = el('div', 'nota'); z9.txtErro.style.cssText = 'font-size:18px;margin-top:4px'; rb.appendChild(z9.txtErro);
    z9.bErr = new Bars(rb.host, {h: true, pad: {l: 120, r: 100, t: 6, b: 30}, data: []});
    z9.refresh();
  },
  refresh() {
    const comp = FAM.map(f => COMP(ST.idx, f)), aic = comp.map(c => c.aic), bic = comp.map(c => c.bic), amin = Math.min(...aic), bmin = Math.min(...bic);
    const mk = (arr, mn) => FAM.map((f, i) => ({l: NM[f], v: arr[i] - mn, c: CM[f], win: arr[i] === mn, sub: 'valor: ' + fmtN(arr[i], 1)}));
    const da = mk(aic, amin), db = mk(bic, bmin), dm = Math.max(...da.map(d => d.v), ...db.map(d => d.v), 1) * 1.2;
    z9.bAic.set({data: da, dom: [0, dm], vfmt: v => '+' + fmtN(v, 1)}); z9.bBic.set({data: db, dom: [0, dm], vfmt: v => '+' + fmtN(v, 1)});
    const fa = FAM[aic.indexOf(amin)], fb = FAM[bic.indexOf(bmin)], sa = [...aic].sort((a, b) => a - b), sb = [...bic].sort((a, b) => a - b), va = sa[1] - sa[0], vb = sb[1] - sb[0];
    const pratico = d => d < 2 ? 'empate prático' : 'vantagem clara';
    const linhas = comp.map(c => `<tr><td style="color:${CM[c.tipo]}">${c.desc}</td><td class="v">${c.k}</td><td class="v">${fmtN(c.ll, 1)}</td><td class="v" style="${c.aic === amin ? `color:${C.gold};font-weight:700` : ''}">${fmtN(c.aic, 1)}${c.aic === amin ? ' ✔' : ''}</td><td class="v" style="${c.bic === bmin ? `color:${C.gold};font-weight:700` : ''}">${fmtN(c.bic, 1)}${c.bic === bmin ? ' ✔' : ''}</td></tr>`).join('');
    z9.txt.innerHTML = `<table class="ds" style="font-size:21px"><tr><th>modelo</th><th style="text-align:right">parâmetros</th><th style="text-align:right">log-verossimilhança</th><th style="text-align:right">AIC</th><th style="text-align:right">BIC</th></tr>${linhas}</table>
      <div class="frase" style="font-size:22px;margin-top:8px">${fa === fb ? `Pelo AIC e pelo BIC, o melhor ajuste é o <b>${NM[fa]}</b> (${pratico(va)}, ${fmtN(va, 1)} ponto${va === 1 ? '' : 's'} de AIC sobre o segundo).` : `AIC: <b>${NM[fa]}</b> (${pratico(va)}, ${fmtN(va, 1)} pts) · BIC: <b>${NM[fb]}</b> (${pratico(vb)}, ${fmtN(vb, 1)} pts).`} <span class="dim">Na previsão, usamos o menor AIC.</span></div>`;
    const p = X().prev, erro = FAM.map(f => p.modelos[f].rmse), emin = Math.min(...erro), emax = Math.max(...erro);
    z9.vencedores = FAM.map((f, i) => i).filter(i => erro[i] <= emin * 1.01);
    const nomes = z9.vencedores.map(i => NM[FAM[i]]).join(' e '), melhorQueIng = emin < p.naive;
    z9.msgErro = `${nomes} ${z9.vencedores.length > 1 ? 'empatam' : 'erra menos'} (${fmtN(emin, 0)} pts); ${melhorQueIng ? 'bate' : 'não bate'} o ingênuo (${fmtN(p.naive, 0)})`;
    z9.bErr.set({data: [{l: 'Ingênuo', v: p.naive, c: C.silk, sub: 'repete 12/2025'}, ...FAM.map((f, i) => ({l: NM[f], v: erro[i], c: CM[f], win: z9.vencedores.includes(i), sub: 'cobertura do IC 95%: ' + fmtN(p.modelos[f].cob * 100, 0) + '%'}))], dom: [0, Math.max(emax, p.naive) * 1.2], vfmt: v => fmtN(v, 0)});
  },
  revelar() { z9.poll.revelar(z9.vencedores); z9.bErr.p = 0; z9.bErr.reveal(1400); z9.txtErro.textContent = z9.msgErro + '.'; const v = z9.poll.vencedora(); if (z9.poll.total()) (z9.vencedores.includes(v) ? Som.acerto() : Som.erro()); },
  redesenhar() { [z9.bAic, z9.bBic, z9.bErr].forEach(g => g && g.draw()); },
  onIdx() { z9.refresh(); }});

/* ============================================================ U11 · ignição (previsão) */
const BUCKETS = [{l: 'Cai mais de 20%', lo: -Infinity, hi: -20}, {l: 'Entre −20% e +20%', lo: -20, hi: 20}, {l: 'Sobe de 20% a 60%', lo: 20, hi: 60}, {l: 'Sobe mais de 60%', lo: 60, hi: Infinity}];
const bucketDe = v => BUCKETS.findIndex(b => v > b.lo && v <= b.hi);
const z10 = zona({id: 'ignicao', ref: 'U11', nome: 'Ignição', kicker: 'Modelagem · previsão', pos: [4000, 4500],
  beats: [
    {t: 'A aposta da plateia', peso: 1.1, nota: ['Antes de mostrar o modelo, a plateia aposta: onde estará o índice em 12/2026, comparado com 12/2025? Quatro faixas, votem com 1, 2, 3 ou 4.', 'Escolha o índice pelos botões do topo (Memória ou GPU).'], enter() { z10.preparar(); }},
    {t: 'Ignição!', peso: 1.3, nota: ['Contagem regressiva e a previsão do modelo de menor AIC se desenrola: os 12 meses de 2026.', 'O intervalo sai de 5.000 trajetórias simuladas pelo modelo: as faixas mostram onde ficam 80% e 95% delas, e a linha central é a mediana. Elas se abrem rápido, o que é esperado em preços de ações.', 'A previsão do ARIMAX supõe que a era da IA continua em 2026. Se ela perder força, essa previsão fica otimista.'], enter() { z10.ignicao(); }},
    {t: 'Plateia × modelo × realidade', peso: 1.2, nota: ['Compare a aposta da plateia com a probabilidade que o modelo atribuiu a cada faixa. Os pontos pretos são o que de fato aconteceu nos meses de 2026 já fechados, fora da estimação.', 'Como cenário sim, como aposta não: o intervalo é largo, e uma única janela de previsão serve como ilustração, não como prova de qual modelo é melhor.'], enter() { z10.comparar(); }},
  ],
  build(c) {
    z10.poll = enquete('ignicao', BUCKETS.map(b => ({t: b.l}))); z10.beats[0].poll = z10.poll;
    z10.poll.el.style.flexDirection = 'column'; z10.poll.el.querySelectorAll('.opt').forEach(o => { o.style.minHeight = '96px'; o.style.padding = '12px 18px'; });
    const fan = colunaCard('', '', 'position:absolute'); pos(fan, 0, 0, 1130, 530); c.appendChild(fan); z10.fanCard = fan;
    z10.fanT = el('div', 'fx cx gap'); fan.insertBefore(z10.fanT, fan.host);
    z10.ch = new TS(fan.host, {ylog: true, pad: {l: 74, r: 16, t: 10, b: 34}, series: []});
    const pc = card('gold', '<h4>Onde estará o índice em 12/2026?</h4>', 'position:absolute'); pos(pc, 1170, 0, 542, 530); rev(pc, {bx: 0}); pc.appendChild(z10.poll.el); c.appendChild(pc);
    const cd = card('', '', 'position:absolute;display:grid;place-items:center;text-align:center'); pos(cd, 1170, 0, 542, 530); rev(cd, {bx: 1}); z10.cd = cd; c.appendChild(cd);
    const cp = card('', '<h4>Plateia × modelo · faixas</h4>', 'position:absolute'); pos(cp, 1170, 0, 542, 530); rev(cp, {b: 2}); z10.cmp = el('div'); cp.appendChild(z10.cmp); c.appendChild(cp);
    z10.r = el('div', 'fx gap'); pos(z10.r, 0, 554, 1712, 230); c.appendChild(z10.r);
    z10.contagem = false; z10.pronto = false; z10.real = false;
    z10.preparar();
  },
  dados() { const p = X().prev, melhor = X().melhor; return {p, melhor, mo: p.modelos[melhor], comp: COMP(ST.idx, melhor)}; },
  preparar() {
    const {p, melhor, mo, comp} = z10.dados(), ch = z10.ch, ft = [D.fimModelo, ...D.datasPrev], u = p.ultimo, com = a => [u, ...a];
    const xb = ft[ft.length - 1], xa = D.fimModelo - 900;
    const outros = FAM.filter(f => f !== melhor).map(f => ({t: ft, v: com(p.modelos[f].med), color: CM[f], w: 2, dash: [3, 8], name: NM[f] + ' (mediana)', fmt: v => fmtN(v, 0)}));
    ch.set({xdom: [xa, xb], bands: [{t: ft, lo: com(mo.lo95), hi: com(mo.hi95), color: hexA(CM[melhor], .13)}, {t: ft, lo: com(mo.lo80), hi: com(mo.hi80), color: hexA(CM[melhor], .24)}],
      series: [{t: p.ht, v: p.hv, color: C.silk, w: 2.4, name: 'histórico', fmt: v => fmtN(v, 0)}, ...outros, {t: ft, v: com(mo.med), color: CM[melhor], w: 3.4, name: NM[melhor] + ' (mediana)', fmt: v => fmtN(v, 0), glow: true}],
      vl: [{x: D.fimModelo, color: hexA(C.silk, .5), label: 'fim da estimação'}], hl: [],
      after: (ctx, sx, sy) => {
        if (!z10.real) return; const q = X().prev; ctx.fillStyle = '#000'; ctx.strokeStyle = C.silk; ctx.lineWidth = 2;
        q.rt.forEach((t, i) => { ctx.beginPath(); ctx.arc(sx(t), sy(q.rv[i]), 7, 0, 7); ctx.fill(); ctx.stroke(); });
      }});
    if (!z10.pronto) ch.p = (D.fimModelo - xa) / (xb - xa);
    z10.fanT.innerHTML = `<span class="pill" style="--c:${cI()}">${nomeI(ST.idx)}</span><span class="nota">previsão do modelo de menor AIC: <b>${NM[melhor]}</b></span>`;
    const n = mo.med.length - 1, var_ = (mo.med[n] / u - 1) * 100;
    z10.r.innerHTML = ''; z10.r.append(kard('Modelo escolhido (menor AIC)', NM[melhor], comp.desc, CM[melhor], null, 1.2), rev(kard('Mediana em 12/2026', fmtN(mo.med[n], 0), `${fmtPct(var_, 0, true)} sobre 12/2025 (${fmtN(u, 0)})`, C.gold), {b: 1}), rev(kard('Intervalo de 95%', fmtN(mo.lo95[n], 0) + ' a ' + fmtN(mo.hi95[n], 0), 'onde o valor deve cair em 95% das trajetórias', C.silk, null, 1.3), {b: 1}));
    aplicarBatida(z10, ST.z === z10.i ? ST.b : 0);
  },
  async ignicao() {
    const ch = z10.ch; if (z10._voando) return; z10._voando = true;
    const xa = D.fimModelo - 900, xb = D.datasPrev[D.datasPrev.length - 1], p0 = (D.fimModelo - xa) / (xb - xa);
    z10.real = false; ch.p = p0; ch.draw(); z10.pronto = true;
    z10.cd.innerHTML = '<div><div class="kick">ignição em</div><div class="num" id="cd-n" style="font-size:190px;color:var(--gold)">3</div></div>';
    for (const n of [3, 2, 1]) { const e = document.getElementById('cd-n'); if (e) e.textContent = n; Som.tom(440 + (3 - n) * 110, .18, 'square', .04); await sleep(700); }
    const e = document.getElementById('cd-n'); if (e) { e.textContent = 'IGNIÇÃO'; e.style.fontSize = '84px'; if (e.previousElementSibling) e.previousElementSibling.textContent = ''; }
    Som.varrer(120, 1200, 1.2, .06);
    await anim(3800, k => { ch.p = p0 + (1 - p0) * k; ch.draw(); }, ease.io);
    z10._voando = false;
  },
  comparar() {
    const {p, mo} = z10.dados(), ch = z10.ch; ch.p = 1; z10.pronto = true; z10.real = true;
    ch.set({hl: [20, -20, 60].map(b => ({y: p.ultimo * (1 + b / 100), color: hexA(C.gold, .55), label: (b > 0 ? '+' : '') + b + '%', dash: [4, 10], w: 1.5}))});
    const votos = z10.poll.votos.c, tot = z10.poll.total(), pr = mo.buckets, n = p.rv.length, real = n ? (p.rv[n - 1] / p.ultimo - 1) * 100 : null;
    z10.cmp.innerHTML = BUCKETS.map((b, i) => {
      const pl = tot ? votos[i] / tot * 100 : 0, pm = pr[i] * 100;
      return `<div style="margin:7px 0"><div style="font-size:21px;margin-bottom:3px">${b.l}</div>
        <div class="fx cx gap"><div class="mono dim" style="width:80px;font-size:17px">plateia</div><div style="flex:1;height:18px;background:#10281e;border-radius:4px"><div style="height:18px;width:${pl}%;background:${C.gold};border-radius:4px;transition:width 1s"></div></div><div class="mono" style="width:70px;text-align:right;font-size:20px">${fmtN(pl, 0)}%</div></div>
        <div class="fx cx gap" style="margin-top:6px"><div class="mono dim" style="width:80px;font-size:17px">modelo</div><div style="flex:1;height:18px;background:#10281e;border-radius:4px"><div style="height:18px;width:${pm}%;background:${C.mem};border-radius:4px;transition:width 1s"></div></div><div class="mono" style="width:70px;text-align:right;font-size:20px">${fmtN(pm, 0)}%</div></div></div>`;
    }).join('') + `<div class="nota" style="font-size:19px;margin-top:4px">${real == null ? '' : `Realizado até ${fmtMesAno(p.rt[n - 1])}: <b style="color:${C.silk}">${fmtPct(real, 0, true)}</b> sobre 12/2025, na faixa <b>${BUCKETS[bucketDe(real)].l.toLowerCase()}</b>. `}O modelo deu <b>${fmtN(pr[2] * 100 + pr[3] * 100, 0)}%</b> de chance de subir mais de 20% e <b>${fmtN(pr[0] * 100, 0)}%</b> de cair mais de 20%.</div>`;
  },
  redesenhar() { z10.ch && z10.ch.draw(); },
  onIdx() { z10.preparar(); if (ST.z === z10.i && ST.b === 2) z10.comparar(); }});

/* ============================================================ U12 · conclusão */
const FOCO_FIM = () => {
  const mensagem = document.querySelector('.fim'), quadro = FOCO_TUDO();
  const rodape = mensagem.firstElementChild.offsetHeight + parseFloat(getComputedStyle(mensagem).paddingBottom) + 36;
  const altura = Math.max(120, VH() - 112 - rodape), escala = Math.min(VW() / (quadro.w * 1.02), altura / quadro.h);
  return {...quadro, y: quadro.y + rodape / (2 * escala), h: (VH() - 112) / escala};
};
const z11 = zona({id: 'fim', ref: 'U12', nome: 'Placa ligada', kicker: 'Conclusões', pos: [7000, 4800],
  beats: [
    {t: 'Os fusíveis acendem', peso: 1.2, nota: ['Feche respondendo as três hipóteses, uma de cada vez, sempre dizendo qual teste está por trás.', 'Os rótulos são regras simples aplicadas aos dados: um ponto de partida, não um veredito. A H1 é descritiva (indícios, sem p-valor); a H2 vem do ADF; a H3, da dummy de lançamentos no ARIMAX.'], enter() { Som.acerto(); }},
    {t: 'O que levamos', peso: 1.2, nota: ['Resuma a modelagem: o melhor modelo pelo AIC e a previsão de 12 meses, com a ressalva do intervalo largo.', 'Limites a declarar: a lista de lançamentos é inicial e as datas precisam ser conferidas em fonte citável; o índice em base 100 dá mais peso a quem mais subiu; e a H1 é uma leitura descritiva.']},
    {t: 'Placa ligada', peso: .6, foco: FOCO_FIM, mapa: true, nota: ['Agradeça. Pergunte se há dúvidas: a tecla / permite ir direto a qualquer parte da placa.'], enter() { ZONAS.forEach(q => { q.etq.querySelector('.led').className = 'led ok'; }); document.querySelector('.fim').classList.add('on'); Som.varrer(200, 1600, 1.4, .06); }},
  ],
  build(c) {
    const l = el('div', 'fy gap'); pos(l, 0, 0, 1060, 784); c.appendChild(l);
    const titulos = {h1: ['H1', 'Ciclicidade', C.mem], h2: ['H2', 'Novo patamar', C.mem], h3: ['H3', 'Lançamentos de IA', C.gpu]};
    Object.keys(titulos).forEach(h => {
      const linhas = ['mem', 'gpu'].map(i => { const r = VER[i][h]; return `<div style="flex:1;min-width:0"><div class="fx cx gap" style="margin-bottom:8px"><span class="led ${r.tom}" style="width:38px;height:38px"></span><span class="mono" style="font-size:21px;color:${i === 'mem' ? C.mem : C.gpu}">${i === 'mem' ? 'MEMÓRIA' : 'GPU'}</span><b style="font-size:30px;color:${corLed(r.tom)}">${r.rot}</b></div><div class="nota" style="font-size:21px">${r.txt}</div></div>`; }).join('');
      l.appendChild(card('', `<div class="fx cx gap" style="margin-bottom:14px"><span class="pill" style="--c:${titulos[h][2]}">${titulos[h][0]}</span><b style="font-size:36px">${titulos[h][1]}</b></div><div class="fx gap2">${linhas}</div>`, 'flex:1;padding:18px 26px'));
    });
    const r = el('div'); pos(r, 1100, 0, 612, 784); c.appendChild(r); z11.r = r;
    z11.refresh();
    const fim = el('div', 'fim', '<div><div class="t">PLACA LIGADA</div><div class="mono dim" style="font-size:30px;letter-spacing:.2em;margin-top:18px">obrigado · perguntas?</div></div>'); document.body.appendChild(fim);
  },
  refresh() {
    const rot = i => i === 'mem' ? 'MEMÓRIA' : 'GPU';
    const linhas = ['mem', 'gpu'].map(i => {
      const d = IDX[i], mo = d.prev.modelos[d.melhor], n = mo.med.length - 1, v = (mo.med[n] / d.prev.ultimo - 1) * 100, rv = d.prev.rv, real = rv.length ? (rv[rv.length - 1] / d.prev.ultimo - 1) * 100 : null;
      return `<div style="margin:10px 0"><span class="mono" style="font-size:21px;color:${i === 'mem' ? C.mem : C.gpu}">${rot(i)}</span> · <b style="font-size:26px;color:${CM[d.melhor]}">${NM[d.melhor]}</b> <span class="dim">(menor AIC)</span><br><span style="font-size:56px;font-weight:700;color:${C.gold}">${fmtPct(v, 0, true)}</span> <span class="nota" style="font-size:23px">mediana em 12/2026</span>${real == null ? '' : `<br><span class="nota" style="font-size:22px">realizado até ${fmtMesAno(d.prev.rt[rv.length - 1])}: <b style="color:${C.silk}">${fmtPct(real, 0, true)}</b></span>`}</div>`;
    }).join('');
    const nm = i => i === 'mem' ? 'memória' : 'GPU';
    const empate = i => { const a = IDX[i].comp.map(c => c.aic).sort((x, y) => x - y); return a[1] - a[0] < 2 ? 'empate prático' : fmtN(a[1] - a[0], 0) + ' pontos de vantagem'; };
    const melhores = ['mem', 'gpu'].map(i => `${nm(i)}: ${NM[IDX[i].melhor]} (${empate(i)})`).join('; ');
    const era = ['mem', 'gpu'].map(i => { const a = IDX[i].arimax; return `${nm(i)} ${fmtN(a.coef, 1)} p.p./mês (${pTxt(a.p)})`; }).join('; ');
    const soEra = ['mem', 'gpu'].some(i => VER[i].h3.rot === 'Só a era');
    z11.r.innerHTML = '';
    const a = rev(card('gold', `<h4>Modelagem e previsão</h4>${linhas}<div class="nota" style="font-size:22px;margin-top:10px">Entre ARIMA, ARIMAX e GARCH. O intervalo de previsão é largo e, em 2026, cada modelo acertou uma parte: serve como cenário, não como aposta.</div>`, 'height:100%;padding:18px 24px'), {bs: '0-0'});
    const b = rev(card('', `<h4>O que levamos</h4><div class="fy gap" style="font-size:24px;line-height:1.3">
      <div><span class="gold">1</span> Os preços não são estacionários; o retorno mensal é (d = 1).</div>
      <div><span class="gold">2</span> Memória e GPU não cointegram, nas duas direções: cada índice é modelado sozinho.</div>
      <div><span class="gold">3</span> Melhor pelo AIC: ${melhores}.</div>
      <div><span class="gold">4</span> Era da IA no ARIMAX: ${era}.</div>
      <div><span class="gold">5</span> Lançamentos: H3 ${VER.mem.h3.rot.toLowerCase()} na memória e ${VER.gpu.h3.rot.toLowerCase()} na GPU.${soEra ? ' O efeito vem da era da IA, não de cada lançamento.' : ''}</div>
      <div><span class="gold">6</span> A previsão serve como cenário, não como aposta.</div></div>`, 'height:100%;padding:18px 24px'), {bs: '1-2'});
    [a, b].forEach(x => { x.style.cssText += ';position:absolute;inset:0'; z11.r.appendChild(x); });
  },
  onIdx() {}});

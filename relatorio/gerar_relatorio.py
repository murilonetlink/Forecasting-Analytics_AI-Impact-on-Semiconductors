"""Gera o relatório estatístico (Word) a partir do template do professor, com os mesmos números da apresentação.

Uso (precisa de python-docx e matplotlib, além das dependências do projeto):
    python relatorio/gerar_relatorio.py [--precos data/precos.csv] [--saida relatorio/Relatorio_Estatistico.docx]
"""
import argparse
import glob
import sys
import tempfile
import warnings
from pathlib import Path

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from plataforma import dados, modelagem as M  # noqa: E402
import figuras  # noqa: E402
from docx_util import Relatorio, paragrafo  # noqa: E402

MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]
NOME = {"mem": "Memória", "gpu": "GPU"}
MODELO = {"arima": "ARIMA", "arimax": "ARIMAX", "garch": "GARCH"}
EPOCA = pd.Timestamp("1970-01-01")


# ----------------------------------------------------------------------------------------------- formatação
def n(x, d=2):
    return f"{x:,.{d}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def pv(p):
    return "p < 0,001" if p < .001 else "p = " + n(p, 3)


def pnum(p):
    return "< 0,001" if p < .001 else n(p, 3)


def estrelas(p):
    return "***" if p < .01 else "**" if p < .05 else "*" if p < .10 else ""


def data_br(dias):
    t = EPOCA + pd.Timedelta(days=int(dias))
    return f"{t.day:02d}/{t.month:02d}/{t.year}"


def mes_ano(dias):
    t = EPOCA + pd.Timedelta(days=int(dias))
    return f"{MESES[t.month - 1]}/{t.year}"


def mes_ano_num(dias):
    t = EPOCA + pd.Timedelta(days=int(dias))
    return f"{t.month:02d}/{t.year}"


def sinal(x, d=1):
    return ("+" if x >= 0 else "−") + n(abs(x), d)


# ----------------------------------------------------------------------------------------------- dados
def calcular(precos):
    px = pd.read_csv(precos, index_col="date", parse_dates=True)
    idx = dados.indices_setor(px)
    diario = pd.DataFrame({"mem": idx["Índice Memória"].dropna(), "gpu": idx["Índice GPU"].dropna()})
    return px, M.calcular(diario)


def composicao(px, R):
    """Início da base 100 e peso de cada empresa na soma das séries reescaladas, na data final da estimação."""
    saida = {}
    for nome, k in (("Índice Memória", "mem"), ("Índice GPU", "gpu")):
        cols = dados.GRUPOS_INDICE[nome]
        p = px[cols].dropna()
        esc = p / p.iloc[0] * 100
        fim = esc.loc[:M.FIM_MODELO].iloc[-1]
        saida[k] = {"inicio": p.index[0], "pesos": (fim / fim.sum() * 100).to_dict(), "cols": cols}
    return saida


def verificar(R):
    """Interrompe se o resultado mudar de um jeito que contradiga o texto abaixo."""
    m, g = R["idx"]["mem"], R["idx"]["gpu"]
    for d in (m, g):
        assert d["saz"]["pF"] >= .05 and d["saz"]["pKW"] >= .05, "sazonalidade passou a ser significativa"
        assert d["estac"]["adfA"]["p"] >= .05 and d["estac"]["adfAct"]["p"] >= .05, "ADF do nível rejeita a raiz unitária"
        assert d["estac"]["adfC"]["p"] < .001, "ADF do retorno não rejeita a raiz unitária"
        assert d["arima"]["desc"] == "ARIMA(1,1,1)" and d["arima"]["nota"] == "cancela", "ordem ou diagnóstico do ARIMA mudou"
        assert d["arima"]["lb6"] >= .05 and d["arima"]["lb12"] >= .05, "resíduos do ARIMA com autocorrelação"
        assert d["garch"]["arch6"] < .05 and d["garch"]["arch12"] < .05, "ARCH-LM deixou de rejeitar"
        assert d["garch"]["lb2"] >= .05, "GARCH deixou autocorrelação nos resíduos ao quadrado"
        assert len(d["ciclos"]["picos"]) >= 2 and len(d["ciclos"]["vales"]) >= 2, "poucos picos e vales"
    assert all(x["p"] >= .05 for x in R["coint"]["dirs"]), "há cointegração"
    assert m["arimax"]["p"] >= .05 and g["arimax"]["coef"] > 0 and g["arimax"]["p"] < .05, "efeito da era mudou"
    assert m["melhor"] == "arimax" and g["melhor"] == "garch", "melhor modelo pelo AIC mudou"
    assert m["h3"]["sozinho"]["p"] >= .05 and g["h3"]["sozinho"]["p"] < .05 and g["h3"]["sozinho"]["coef"] > 0, "H3 sozinha mudou"
    j = next(x for x in g["h3"]["junto"] if x["j"] == R["janela"])
    assert j["pL"] >= .05, "H3 com a era mudou"
    assert R["mesesValid"] == 10, "número de meses de validação mudou"
    for d in (m, g):
        assert d["desc"]["curt"] > 0, "curtose em excesso deixou de ser positiva"
        c, cc = d["estac"]["cC"], d["estac"]["cA"]
        assert sum(1 for v, h in zip(c["acf"], c["bacf"]) if abs(v) > h) <= 3 and sum(1 for v in c["pacf"] if abs(v) > c["bpacf"]) <= 3, "retornos com autocorrelação"
        assert sum(1 for v, h in zip(cc["acf"], cc["bacf"]) if abs(v) > h) >= 10, "ACF do nível deixou de decair devagar"
        assert d["arimax"]["coef"] > 0 and d["arimax"]["coefSem"] > d["arimax"]["coef"], "sinal ou tamanho do efeito da era mudou"
        assert d["garch"]["persist"] > .9
    assert m["ciclos"]["lagVolta"] == g["ciclos"]["lagVolta"], "volta inteira da ACF difere entre os índices"
    assert m["h3"]["nSig"] == 0 and g["h3"]["nSig"] > 0, "robustez da H3 mudou"
    assert m["garch"]["params"][1]["p"] >= .05 and m["garch"]["params"][2]["p"] < .05 and g["garch"]["persist"] > .99, "leitura do GARCH mudou"
    cm_, cg_ = ({c["tipo"]: c for c in d["comp"]} for d in (m, g))
    assert min(cm_, key=lambda f: cm_[f]["bic"]) == "arima" and min(cg_, key=lambda f: cg_[f]["bic"]) == "garch", "melhor pelo BIC mudou"
    pm_, pg_ = m["prev"], g["prev"]
    rm = {f: pm_["modelos"][f]["rmse"] for f in pm_["modelos"]}
    rg = {f: pg_["modelos"][f]["rmse"] for f in pg_["modelos"]}
    assert min(rm, key=rm.get) == "arimax" and rm["arimax"] < pm_["naive"], "validação da memória mudou"
    assert min(rg, key=rg.get) == "arima" and abs(rg["garch"] / pg_["naive"] - 1) < .05 and all(v["cob"] == 1 for v in pg_["modelos"].values()), "validação da GPU mudou"
    assert all(pm_["rv"][-1] > v["med"][len(pm_["rv"]) - 1] for v in pm_["modelos"].values()), "observado deixou de superar as medianas da memória"


# ----------------------------------------------------------------------------------------------- texto
def montar(R, px, figs, template, saida):
    verificar(R)
    m, g = R["idx"]["mem"], R["idx"]["gpu"]
    I = R["idx"]
    comp = composicao(px, R)
    ult_ts = px.index.max()
    ultimo = f"{ult_ts.day:02d}/{ult_ts.month:02d}/{ult_ts.year}"
    acesso = f"{ult_ts.day} {MESES[ult_ts.month - 1]}. {ult_ts.year}"
    r = Relatorio(template)
    ordem_fig = ["crisp", "series", "retornos", "decomposicao", "grafica", "correl_mem", "correl_gpu", "transformacoes", "cointegracao", "ciclos", "residuos", "era", "garch", "previsao"]
    FIG = {k: i + 1 for i, k in enumerate(ordem_fig)}
    ordem_tab = ["perguntas", "empresas", "lancamentos", "descritivas", "sazonalidade", "adf", "coint", "ciclos", "grade", "arima", "arimax", "robustez", "lancera", "garch",
                 "comparacao", "prev_mem", "prev_gpu", "validacao", "sintese"]
    TAB = {k: i + 1 for i, k in enumerate(ordem_tab)}
    fonte_aut = "Fonte: Elaborado pelos autores a partir de dados do Yahoo Finance."
    fonte_sm = "Fonte: Elaborado pelos autores a partir do pacote StatsModels."
    fonte_arch = "Fonte: Elaborado pelos autores a partir dos pacotes StatsModels e arch."
    nota_est = "Notas: erros-padrão entre parênteses. *** p < 0,01; ** p < 0,05; * p < 0,10."

    # ------------------------------------------------------------------------------------------- capa e resumo
    r.titulo("IA e o preço das ações de memória e GPU: previsão e hipóteses com ARIMA, ARIMAX e GARCH (metodologia CRISP-DM)")
    r.vazio()
    r.autor("Felipe Niehues Garcia", 1)
    r.autor("Murilo Costa da Silva", 2)
    r.autor("Bruno Henrique da Silva Rossetim", 4)
    r.autor("Walcir Soares da Silva Junior", 3, professor=True)
    r.vazio(2)
    r.add(paragrafo("RESUMO", jc="center", after=120, line=240, b=True))
    r.p("Este trabalho analisa a relação entre o preço das ações de empresas de memória e de GPU e os lançamentos de modelos de inteligência artificial (IA), "
        "com base na metodologia CRISP-DM. Constroem-se dois índices mensais, de janeiro de 2012 a dezembro de 2025, e testam-se três hipóteses: ciclicidade (H1), "
        "novo patamar após grandes valorizações (H2) e valorização acima da tendência após lançamentos de IA (H3). Após a decomposição e os testes de estacionariedade "
        "e de cointegração, estimam-se para o retorno mensal um ARIMA, um ARIMAX com variável de era da IA e um GARCH(1,1), comparados por AIC e BIC e confrontados "
        "com os meses de 2026 já observados. Os retornos se aproximam de ruído branco e os modelos têm ajuste semelhante. Há indícios descritivos de ciclo (H1), "
        "resultado compatível com choques permanentes (H2) e ausência de efeito consistente de lançamentos isolados (H3). As previsões têm intervalos amplos e servem como cenários.",
        first=0)
    r.vazio()
    r.p("[b]Palavras-chave:[/b] séries temporais; ARIMA; GARCH; semicondutores; inteligência artificial.", first=0)

    # ------------------------------------------------------------------------------------------- 1 introdução
    r.h1("INTRODUÇÃO", quebra=True)
    r.p("O avanço dos modelos de linguagem de grande porte, apoiado na arquitetura Transformer (VASWANI et al., 2017) e popularizado por lançamentos como o GPT-4 "
        "(OPENAI, 2023), ampliou a demanda por poder de processamento e por memória de alta capacidade nos centros de dados. Esse movimento aproximou o noticiário "
        "sobre inteligência artificial (IA) do desempenho das empresas de semicondutores e levou investidores e analistas a perguntarem se os preços das ações do setor "
        "reagem a esses lançamentos ou apenas acompanham um movimento mais amplo do mercado. O segmento de memória, em particular, é associado a ciclos de alta e queda "
        "ligados ao descompasso entre oferta e demanda (BROWN; LINDEN, 2009), o que torna a discussão mais interessante: a nova demanda pode ou não alterar esse padrão histórico.")
    r.p("Nesse contexto, o problema de pesquisa deste trabalho é: qual será o comportamento do preço das ações de memória e de GPU nos próximos 12 meses, e como os "
        "lançamentos de IA se relacionam com ele? Para respondê-lo, formulam-se três hipóteses. A primeira (H1) é que o setor passa por ciclos de alta e queda que se repetem. "
        "A segunda (H2) é que, depois de uma grande valorização, o preço se acomoda em um patamar mais alto, o que equivale a dizer que os choques são permanentes. "
        "A terceira (H3) é que, nos meses seguintes ao lançamento de grandes modelos de IA, as ações valorizam acima da tendência.")
    r.p("O objetivo geral é estimar e comparar modelos de séries temporais para o retorno mensal de dois índices de ações, um de memória e outro de GPU, de modo a prever seu "
        "comportamento em 12 meses e a testar as hipóteses acima. Os objetivos específicos são construir os índices a partir de preços ajustados; realizar a análise "
        "exploratória e a decomposição das séries; verificar a estacionariedade e a cointegração; estimar um modelo ARIMA, um ARIMAX com a era da IA como variável "
        "externa e um GARCH(1,1); compará-los por AIC e BIC; e confrontar a previsão do melhor modelo com os meses de 2026 já observados.")
    r.p("A metodologia segue as fases do CRISP-DM (SHEARER, 2000) e utiliza preços mensais do Yahoo Finance entre 2012 e 2025. A estacionariedade é avaliada por análise gráfica, "
        "correlograma e teste de Dickey-Fuller aumentado (DICKEY; FULLER, 1979), e a cointegração, pelo teste de Engle-Granger (ENGLE; GRANGER, 1987). Os modelos são "
        "identificados, estimados e diagnosticados segundo Box et al. (2015), e a volatilidade é modelada por um GARCH (ENGLE, 1982; BOLLERSLEV, 1986). A comparação usa os "
        "critérios de Akaike (1974) e de Schwarz (1978), e a implementação foi feita em Python com os pacotes statsmodels (SEABOLD; PERKTOLD, 2010) e arch (SHEPPARD et al., [s.d.]).")
    r.p("A justificativa é prática e acadêmica. Para quem decide sobre investimentos no setor, saber se há ciclos, se choques de preço tendem a permanecer e se lançamentos de IA "
        "acompanham retornos fora do normal ajuda a calibrar expectativas. Do ponto de vista acadêmico, o trabalho aplica métodos clássicos de séries temporais com validação fora "
        "da amostra, o que permite discutir o que esses modelos conseguem e não conseguem antecipar. Como os preços de ativos financeiros costumam ser difíceis de prever (FAMA, 1970), "
        "as previsões são tratadas como cenários, e as conclusões são apresentadas com cautela.")
    r.p(f"O CRISP-DM (Cross-Industry Standard Process for Data Mining) organiza projetos de ciência de dados em seis fases iterativas: compreensão do negócio, compreensão dos dados, "
        f"preparação dos dados, modelagem, avaliação e implantação, como mostra a Figura {FIG['crisp']}. Este relatório segue essas fases: a seção 2 trata da compreensão do negócio; "
        "a seção 3, da compreensão e da preparação dos dados; a seção 4, da metodologia; a seção 5, da modelagem; e a seção 6, da avaliação e da implantação, com as considerações finais.")
    r.figura_template("Diagrama da metodologia CRISP-DM (Cross-Industry Standard Process for Data Mining)", "Fonte: Adaptado de Jensen (2012).")

    # ------------------------------------------------------------------------------------------- 2 negócio
    r.h1("COMPREENSÃO DO NEGÓCIO")
    r.h2("2.1 Contexto e questão de negócio")
    r.p("O mercado de semicondutores reúne dois segmentos frequentemente associados à expansão da IA. O primeiro é o de aceleradores de processamento, como as unidades de processamento "
        "gráfico (GPU), usadas no treinamento e na execução de modelos de grande porte. O segundo é o de memória, que abastece esses aceleradores com dados e é conhecido pela "
        "oscilação de preços e de investimentos ao longo do tempo (BROWN; LINDEN, 2009). Neste trabalho, o segmento de memória é representado por Micron, SK Hynix, Samsung e Nanya, "
        "e o de GPU e semicondutores ligados à IA, por NVIDIA, AMD, TSMC, Intel e Broadcom.")
    r.p("Do ponto de vista do negócio, a questão é saber se o ambiente criado pela IA muda a forma como as ações do setor se comportam. Três perguntas orientam o estudo: o preço oscila em "
        "ciclos que se repetem (H1)? Uma valorização forte tende a ser mantida, formando um novo patamar, ou costuma ser revertida (H2)? Os lançamentos de grandes modelos de IA "
        "acompanham retornos acima do normal nos meses seguintes (H3)? Uma quarta pergunta, de caráter preditivo, é em que faixa de valores os índices podem estar nos próximos 12 meses.")
    r.h2("2.2 Perguntas diagnósticas, métricas e indicadores")
    r.p(f"A Tabela {TAB['perguntas']} relaciona cada pergunta ao indicador que a responde e ao critério usado para interpretá-lo. As hipóteses H1 e H2 são avaliadas com a série em nível, "
        "e a H3 e a previsão, com o retorno mensal, que é a transformação estacionária usada nos modelos. Em todos os testes de hipótese, adota-se o nível de significância de 5%.")
    r.tabela("Perguntas, indicadores e critérios de leitura", "Fonte: Elaborado pelos autores.",
             ["Pergunta", "Indicador ou teste", "Critério de leitura"],
             [["H1: ciclicidade", "ACF da série sem tendência; picos e vales (12 meses ou mais entre eles, movimento de cerca de 35%)", "Oscilação da ACF e repetição de picos e vales; leitura descritiva, sem p-valor"],
              ["H2: novo patamar", "Teste ADF no nível, com constante e com constante e tendência", "p ≥ 0,05 nas duas versões: compatível com raiz unitária (choques permanentes)"],
              ["H3: lançamentos de IA", "Dummy de lançamentos (janelas de 1 a 3 meses) em um ARIMAX, sozinha e com a era da IA", "Coeficiente positivo e p < 0,05"],
              ["Relação entre os índices", "Teste de Engle-Granger nas duas direções", "p < 0,05: cointegração"],
              ["Comparação de modelos", "AIC e BIC", "Menor valor; diferença de AIC menor que 2 é tratada como empate prático"],
              ["Previsão", "Intervalos de 80% e 95% por simulação; RMSE e cobertura em 2026", "Erro menor que o do modelo ingênuo; cobertura próxima de 95%"]],
             [2000, 3600, 3200], alinh=["l", "l", "l"])
    r.h2("2.3 Coleta de dados")
    r.p(f"Os preços foram obtidos do Yahoo Finance (YAHOO FINANCE, 2026), em frequência diária, de 2 de janeiro de 2012 a {ultimo}. Usou-se o fechamento ajustado por dividendos e desdobramentos, "
        "que preserva a comparabilidade dos retornos ao longo do tempo. A coleta e o cálculo dos índices são automatizados em Python, o que permite repetir o processo com dados atualizados.")

    # ------------------------------------------------------------------------------------------- 3 dados
    r.h1("COMPREENSÃO DOS DADOS")
    r.h2("3.1 Descrição dos dados e construção dos índices")
    ini_m = comp["mem"]["inicio"]
    micron = comp["mem"]["pesos"]["MU"]
    r.p(f"A Tabela {TAB['empresas']} lista as nove empresas. Cada empresa é reescalada para 100 na primeira data em que todas as empresas do índice têm cotação "
        f"({ini_m.day:02d}/{ini_m.month:02d}/{ini_m.year}), e o índice é a média simples das séries reescaladas. Esse procedimento elimina o efeito das moedas distintas (dólar, won sul-coreano "
        "e dólar de Taiwan) sobre o nível, mas dá mais peso às empresas que mais se valorizaram. No índice de memória, a Micron responde por "
        f"{n(micron, 0)}% da soma das séries reescaladas em dezembro de 2025, e a NVIDIA, por {n(comp['gpu']['pesos']['NVDA'], 0)}% no índice de GPU, o que é uma limitação a ser considerada na leitura dos resultados.")
    pais = {"MU": "EUA", "000660.KS": "Coreia do Sul", "005930.KS": "Coreia do Sul", "2408.TW": "Taiwan", "NVDA": "EUA", "AMD": "EUA", "TSM": "EUA (ADR)", "INTC": "EUA", "AVGO": "EUA"}
    linhas = []
    for k in ("mem", "gpu"):
        for tk in comp[k]["cols"]:
            linhas.append([dados.CATALOGO[tk][0], tk, pais[tk], NOME[k], n(comp[k]["pesos"][tk], 1) + "%"])
    r.tabela("Empresas que compõem os índices", fonte_aut + " Notas: peso na soma das séries reescaladas em 31/12/2025; ADR: recibo de ações negociado nos EUA.",
             ["Empresa", "Ticker", "Mercado", "Índice", "Peso em dez/2025"], linhas, [2000, 1500, 1700, 1500, 2100], alinh=["l", "l", "l", "l", "c"], regras=[4])
    r.p(f"Para a modelagem, os índices foram convertidos para a frequência mensal, com o último pregão de cada mês. Os {R['meses']} meses de janeiro de 2012 a dezembro de 2025 formam "
        f"a amostra de estimação, e os {R['mesesValid']} meses de janeiro a outubro de 2026 não participam da estimação e servem para validar a previsão. O mês de novembro de 2026 foi "
        "descartado por estar incompleto na data de coleta. O retorno mensal é calculado em logaritmo e expresso em porcentagem:", first=851)
    r.eq('r_{t} = 100 [ "ln"(P_{t}) − "ln"(P_{t−1}) ]')
    r.p(f"em que P[sub]t[/sub] é o valor do índice no mês t. Os {R['mesesRet']} retornos vão de fevereiro de 2012 a dezembro de 2025.", first=0)
    r.p(f"A hipótese H3 exige uma lista de lançamentos de IA, apresentada na Tabela {TAB['lancamentos']}. Trata-se de uma lista inicial, construída pelos autores com base em anúncios públicos "
        "de modelos de ponta de OpenAI, Google, Anthropic, Meta e DeepSeek, e suas datas devem ser conferidas em fontes citáveis antes de qualquer uso além deste trabalho.")
    r.tabela("Lançamentos de modelos de IA considerados na H3", "Fonte: Elaborado pelos autores, com base em anúncios públicos das empresas. Nota: lista inicial, a ser conferida em fontes citáveis.",
             ["Data", "Modelo", "Empresa"], [[f"{x.data.day:02d}/{x.data.month:02d}/{x.data.year}", x.modelo, x.empresa] for x in M.LANCAMENTOS.itertuples()],
             [2000, 3600, 3200], alinh=["c", "l", "l"])
    r.h2("3.2 Visualização das séries")
    r.p(f"A Figura {FIG['series']} mostra os dois índices em escala logarítmica, em que a mesma inclinação indica o mesmo ritmo percentual de variação. Em dezembro de 2025, o índice de memória "
        f"estava em {n(m['prev']['ultimo'], 0)} e o de GPU, em {n(g['prev']['ultimo'], 0)}, ou seja, cerca de {n(m['prev']['ultimo'] / 100, 0)} e "
        f"{n(g['prev']['ultimo'] / 100, 0)} vezes o valor inicial de 100. O índice de memória alterna fases de alta e de queda mais marcadas, enquanto o de GPU sobe de forma mais contínua. "
        "A faixa cinza à direita indica os meses de 2026 reservados para validação.")
    r.figura(figs["series"], "Índices de memória e de GPU, base 100, escala logarítmica, mensal", fonte_aut)
    r.h2("3.3 Estatísticas descritivas")
    dm, dg = m["desc"], g["desc"]
    r.p(f"A Tabela {TAB['descritivas']} traz as estatísticas descritivas do índice e do retorno mensal. Os retornos médios são positivos nos dois índices ({n(dm['rmedia'], 2)}% ao mês na memória "
        f"e {n(dg['rmedia'], 2)}% na GPU), mas o desvio-padrão é alto ({n(dm['rdp'], 1)}% e {n(dg['rdp'], 1)}%), o que indica que a variação mensal é grande em relação ao retorno médio. "
        f"A curtose em excesso positiva ({n(dm['curt'], 1)} e {n(dg['curt'], 1)}) indica caudas mais pesadas que as da distribuição normal, ou seja, meses extremos ocorrem com mais frequência "
        "do que a curva normal sugeriria, o que antecipa o uso de um modelo de volatilidade.")
    r.tabela("Estatísticas descritivas dos índices e dos retornos mensais", fonte_aut + " Nota: retorno em logaritmo, em %.",
             ["Estatística", "Memória", "GPU"],
             [["[b]Índice mensal (base 100)[/b]", "", ""],
              ["Meses", n(dm["n"], 0), n(dg["n"], 0)], ["Média", n(dm["media"], 0), n(dg["media"], 0)], ["Desvio-padrão", n(dm["dp"], 0), n(dg["dp"], 0)],
              ["Mínimo", n(dm["min"], 0), n(dg["min"], 0)], ["Mediana", n(dm["med"], 0), n(dg["med"], 0)], ["Máximo", n(dm["max"], 0), n(dg["max"], 0)],
              ["[b]Retorno mensal (%)[/b]", "", ""],
              ["Observações", n(dm["nr"], 0), n(dg["nr"], 0)], ["Média", n(dm["rmedia"], 2), n(dg["rmedia"], 2)], ["Desvio-padrão", n(dm["rdp"], 2), n(dg["rdp"], 2)],
              ["Pior mês", n(dm["pior"], 2), n(dg["pior"], 2)], ["Melhor mês", n(dm["melhor"], 2), n(dg["melhor"], 2)],
              ["Assimetria", n(dm["assim"], 2), n(dg["assim"], 2)], ["Curtose (excesso)", n(dm["curt"], 2), n(dg["curt"], 2)]],
             [3800, 2500, 2500], regras=[7])
    cm, cg = np.array(m["estac"]["C"]), np.array(g["estac"]["C"])
    rho = float(np.corrcoef(cm, cg)[0, 1])
    r.p(f"Na análise bivariada, a correlação entre os retornos mensais de memória e de GPU é de {n(rho, 2)}, valor moderado: os índices tendem a andar juntos no curto prazo, mas de forma "
        f"incompleta. A Figura {FIG['retornos']} mostra a distribuição dos retornos de cada índice e a dispersão entre eles.")
    r.figura(figs["retornos"], "Distribuição dos retornos mensais e dispersão entre os índices", fonte_aut)
    r.h2("3.4 Decomposição da série")
    sm, sg = m["saz"], g["saz"]
    r.p("A decomposição aditiva do logaritmo dos índices, com período de 12 meses, separa a série em tendência, sazonalidade e componente aleatório (HYNDMAN; ATHANASOPOULOS, 2021). "
        f"A Figura {FIG['decomposicao']} mostra que a tendência concentra praticamente toda a variação: a força da tendência é de {n(sm['ft'], 2)} na memória e de {n(sg['ft'], 2)} na GPU, em uma escala de 0 a 1. "
        f"O componente sazonal, por sua vez, tem força de apenas {n(sm['fs'], 2)} e {n(sg['fs'], 2)}.")
    r.figura(figs["decomposicao"], "Decomposição aditiva dos índices em logaritmo, período de 12 meses", fonte_aut + " As pontas da tendência e do resíduo ficam em branco porque a média móvel usa seis meses de cada lado.")
    r.p("Como a decomposição sempre desenha um componente sazonal, mesmo em séries sem sazonalidade, a relevância do padrão foi testada. Regrediu-se o retorno mensal em variáveis binárias de mês "
        "(teste F) e aplicou-se o teste de Kruskal-Wallis (KRUSKAL; WALLIS, 1952), que não supõe distribuição normal. Em ambos, a hipótese nula é que o mês do calendário não importa. "
        f"Os resultados da Tabela {TAB['sazonalidade']} não rejeitam a hipótese nula, portanto não há evidência de sazonalidade anual nos retornos.")
    r.tabela("Teste de sazonalidade dos retornos mensais", fonte_aut + " Nota: hipótese nula de que o mês do calendário não importa.",
             ["Índice", "Estatística F", "p (teste F)", "p (Kruskal-Wallis)", "Força sazonal", "Conclusão"],
             [[NOME[k], n(I[k]["saz"]["F"], 2), pnum(I[k]["saz"]["pF"]), pnum(I[k]["saz"]["pKW"]), n(I[k]["saz"]["fs"], 2), "sem evidência de sazonalidade"] for k in ("mem", "gpu")],
             [1100, 1300, 1300, 1700, 1300, 2100], alinh=["l", "c", "c", "c", "c", "l"])
    r.h2("3.5 Estacionariedade")
    r.h3("3.5.1 Análise gráfica")
    r.p(f"A Figura {FIG['grafica']} mostra o logaritmo dos índices com a média móvel de 12 meses e uma reta de tendência. A média móvel sobe de forma quase contínua, o que indica que a média da série "
        "muda com o tempo. Esse comportamento sugere que as séries em nível não são estacionárias, o que será confirmado pelo correlograma e pelo teste de raiz unitária.")
    r.figura(figs["grafica"], "Logaritmo dos índices, média móvel de 12 meses e reta de tendência", fonte_aut)
    r.h3("3.5.2 Correlograma")
    fa = {k: (sum(1 for v, h in zip(I[k]["estac"]["cA"]["acf"], I[k]["estac"]["cA"]["bacf"]) if abs(v) > h), sum(1 for v, h in zip(I[k]["estac"]["cC"]["acf"], I[k]["estac"]["cC"]["bacf"]) if abs(v) > h),
              sum(1 for v in I[k]["estac"]["cC"]["pacf"] if abs(v) > I[k]["estac"]["cC"]["bpacf"])) for k in ("mem", "gpu")}
    r.p(f"As Figuras {FIG['correl_mem']} e {FIG['correl_gpu']} apresentam a função de autocorrelação (ACF) e a função de autocorrelação parcial (PACF) até a defasagem 36. A ACF mede a correlação da série "
        "com ela mesma k meses antes, e a PACF faz a mesma medida descontando o efeito dos meses intermediários. A faixa cinza é o limite de significância a 5%: barras dentro dela são "
        f"indistinguíveis de zero. Em nível, a ACF começa perto de 1 e decai devagar, com {fa['mem'][0]} (memória) e {fa['gpu'][0]} (GPU) das 36 defasagens fora da faixa, padrão típico de série não estacionária. "
        f"Nos retornos, quase todas as barras ficam dentro da faixa: na ACF, {fa['mem'][1]} defasagem fora na memória e {fa['gpu'][1]} na GPU; na PACF, {fa['mem'][2]} e {fa['gpu'][2]}. "
        "Há, portanto, pouca autocorrelação linear nos retornos, o que antecipa ordens baixas para o ARIMA.")
    r.figura(figs["correl_mem"], "ACF e PACF do índice de memória em nível e do retorno mensal", fonte_aut + " Nota: barras vermelhas ultrapassam a faixa de significância de 5% (faixa de Bartlett na ACF).")
    r.figura(figs["correl_gpu"], "ACF e PACF do índice de GPU em nível e do retorno mensal", fonte_aut + " Nota: barras vermelhas ultrapassam a faixa de significância de 5% (faixa de Bartlett na ACF).")
    r.h3("3.5.3 Teste de raiz unitária")
    r.p("O teste de Dickey-Fuller aumentado (ADF) tem como hipótese nula a presença de raiz unitária, isto é, de choques permanentes. Atenção: a leitura é o inverso da maioria dos testes, pois "
        "um p-valor alto não rejeita a raiz unitária e indica série não estacionária. O teste foi aplicado ao nível em duas versões, só com constante e com constante e tendência, "
        "esta última mais exigente para uma série que cresce, e à primeira diferença (retorno). A defasagem do teste foi escolhida pelo AIC.")
    r.eq('Δy_{t} = α + β t + γ y_{t−1} + Σ_{i=1}^{k} δ_{i} Δy_{t−i} + ε_{t}')
    linhas = []
    for k in ("mem", "gpu"):
        e = I[k]["estac"]
        for rot, a, ver in (("Nível (log), só constante", e["adfA"], "c"), ("Nível (log), constante e tendência", e["adfAct"], "ct"), ("1ª diferença (retorno)", e["adfC"], "c")):
            linhas.append([NOME[k], rot, n(a["est"], 2), n(a["crit"], 2), pnum(a["p"]), "estacionária" if a["p"] < .05 else "não estacionária"])
    r.p(f"Na Tabela {TAB['adf']}, o ADF não rejeita a raiz unitária no nível, nem com tendência (p = {n(m['estac']['adfA']['p'], 3)} e {n(m['estac']['adfAct']['p'], 3)} na memória; "
        f"p = {n(g['estac']['adfA']['p'], 3)} e {n(g['estac']['adfAct']['p'], 3)} na GPU), e a rejeita para o retorno. Isso indica que os índices em nível não são estacionários e que a primeira "
        "diferença do logaritmo, o retorno mensal, é estacionária. Esse resultado é compatível com a H2, pois choques permanentes significam que a série não volta a uma média ou a uma "
        "tendência anterior. O ADF, contudo, não prova a raiz unitária: apenas não consegue rejeitá-la.")
    r.tabela("Teste de raiz unitária (ADF)", fonte_sm + " Notas: hipótese nula de raiz unitária; valor crítico a 5%.",
             ["Índice", "Série", "Estatística ADF", "Valor crítico 5%", "p-valor", "Conclusão"], linhas, [1000, 2700, 1200, 1200, 900, 1800],
             alinh=["l", "l", "c", "c", "c", "l"], regras=[3])
    r.h3("3.5.4 Transformações para estacionariedade")
    r.p("Os dois critérios de transformação foram aplicados. A diferença estacionária, que consiste em tirar a primeira diferença do logaritmo, produz o retorno mensal e é a transformação usada nos modelos. "
        "A tendência estacionária consiste em ajustar uma reta ao logaritmo e analisar o desvio em relação a ela. "
        f"A Figura {FIG['transformacoes']} compara as duas transformações com a série original: o retorno oscila em torno de zero com variância aproximadamente estável, enquanto o desvio da reta "
        "ainda apresenta ondas longas, que se arrastam por anos. Essa persistência é coerente com o resultado do ADF com tendência, que não rejeitou a raiz unitária mesmo descontando a reta. "
        "Por isso, adota-se a diferença estacionária (d = 1) para a modelagem.")
    r.figura(figs["transformacoes"], "Séries originais e transformadas: diferença estacionária e tendência estacionária", fonte_aut)
    r.h2("3.6 Cointegração")
    d1, d2 = R["coint"]["dirs"]
    r.p("Duas séries não estacionárias são cointegradas quando existe uma combinação entre elas que é estacionária, isto é, quando andam juntas no longo prazo. O teste de Engle-Granger tem como "
        "hipótese nula a ausência de cointegração e foi aplicado nas duas direções, porque seu resultado depende de qual série entra como dependente. "
        f"Na Tabela {TAB['coint']}, nenhuma das direções rejeita a hipótese nula, e as estatísticas ({n(d1['est'], 2)} e {n(d2['est'], 2)}) ficam acima do valor crítico de {n(d1['crit'], 2)}. "
        f"A Figura {FIG['cointegracao']} mostra que o resíduo da regressão oscila em ondas longas e persistentes em torno de zero, em vez de reverter rapidamente, e se afasta bastante de zero no fim da amostra. Assim, não há evidência de relação estável de longo prazo, "
        "e cada índice pode ser modelado separadamente, sem recorrer a um modelo de correção de erros (VECM). A correlação de curto prazo observada na seção 3.3 existe, mas não configura uma relação de longo prazo.")
    r.tabela("Teste de cointegração de Engle-Granger", fonte_sm + " Notas: hipótese nula de ausência de cointegração; valor crítico a 5%.",
             ["Dependente", "Explicativa", "Estatística", "Valor crítico 5%", "p-valor", "Conclusão"],
             [[NOME[d["dep"]], NOME[d["ind"]], n(d["est"], 2), n(d["crit"], 2), pnum(d["p"]), "sem cointegração a 5%"] for d in (d1, d2)],
             [1400, 1400, 1300, 1500, 1100, 2100], alinh=["l", "l", "c", "c", "c", "l"])
    r.figura(figs["cointegracao"], "Índices de memória e de GPU em logaritmo relativo ao início e resíduo da regressão de um sobre o outro", fonte_aut)
    r.h2("3.7 Ciclos e evidências para a H1")
    cm_, cg_ = m["ciclos"], g["ciclos"]
    r.p("Com a tendência removida, o que sobra são as ondas de alta e queda. Duas evidências descritivas foram examinadas. A primeira é o correlograma da série sem tendência: se a correlação fica "
        "positiva, depois negativa e depois volta a ser positiva, há um vai-e-vem típico de ciclo, e o lag em que ela chega ao mínimo indica a meia volta do ciclo. A segunda são os picos e vales, "
        "definidos como topos e fundos com pelo menos 12 meses de distância entre eles e movimento de cerca de 35% em relação aos meses vizinhos. "
        f"Na Figura {FIG['ciclos']} e na Tabela {TAB['ciclos']}, a memória apresenta {len(cm_['picos'])} picos e {len(cm_['vales'])} vales, com intervalo médio de {n(cm_['intervalo'], 1)} meses entre os picos, "
        f"e a GPU, {len(cg_['picos'])} picos e {len(cg_['vales'])} vales, com {n(cg_['intervalo'], 1)} meses. A ACF atinge o mínimo no lag {cm_['lagMin']} ({n(cm_['vMin'], 2)}) na memória e no lag {cg_['lagMin']} ({n(cg_['vMin'], 2)}) "
        f"na GPU, e volta ao máximo no lag {cm_['lagVolta']} nos dois casos, o que sugere uma volta inteira de cerca de {cm_['lagVolta']} meses.")
    r.p("É preciso declarar os limites dessa leitura. As duas evidências são visuais e descritivas, e não um teste estatístico: no correlograma, a oscilação aparece, mas as barras ficam dentro da "
        "faixa de significância, que numa série tão persistente é larga, e os critérios de pico e vale foram escolhidos pelos autores. Por isso, a H1 é apresentada como indícios de ciclo, sem p-valor. "
        "Vale lembrar também que sazonalidade, que é um padrão de calendário e não foi identificada, e ciclo, que dura vários anos e não tem duração fixa, são fenômenos distintos.")
    r.figura(figs["ciclos"], "Série sem tendência com picos e vales e ACF da série sem tendência até 60 meses", fonte_aut)
    linhas = []
    for k in ("mem", "gpu"):
        c = I[k]["ciclos"]
        linhas.append([NOME[k], ", ".join(mes_ano_num(t) for t in c["picos"]), ", ".join(mes_ano_num(t) for t in c["vales"]), n(c["intervalo"], 1)])
    r.tabela("Picos e vales da série sem tendência", fonte_aut + " Nota: topos e fundos com pelo menos 12 meses de distância e movimento de cerca de 35%.",
             ["Índice", "Picos (mês/ano)", "Vales (mês/ano)", "Intervalo médio entre picos (meses)"], linhas, [1100, 3000, 3000, 1700], alinh=["l", "l", "l", "c"])

    # ------------------------------------------------------------------------------------------- 4 metodologia
    r.h1("METODOLOGIA")
    r.p("Esta seção apresenta os métodos usados na modelagem, suas hipóteses e limitações. Os três modelos são estimados sobre a mesma série, o retorno mensal em logaritmo, de fevereiro de 2012 a "
        "dezembro de 2025, porque as seções anteriores mostraram que ela é estacionária e porque a comparação por AIC e BIC só é válida quando os modelos usam a mesma série e o mesmo período. "
        "Um ARMA(p, q) no retorno equivale a um ARIMA(p, 1, q) no logaritmo do índice, em que o 1 é a diferença já aplicada. Os modelos não incluem constante (deriva), exceto o ARIMAX, em que ela é necessária "
        "para o teste fazer sentido, como explicado adiante.")
    r.h2("4.1 Metodologia Box-Jenkins e modelo ARIMA")
    r.p("A metodologia de Box-Jenkins (BOX et al., 2015) organiza a modelagem em quatro etapas: identificação, estimação, diagnóstico e previsão. Na identificação, o correlograma dos retornos sugere "
        "as ordens candidatas, e foram testadas todas as combinações de p e q de 0 a 2. Na estimação, escolhe-se a combinação de menor AIC. No diagnóstico, os resíduos devem se comportar como ruído "
        "branco, o que é verificado pelo teste de Ljung-Box (LJUNG; BOX, 1978), cuja hipótese nula é a ausência de autocorrelação: p ≥ 0,05 é o resultado desejado. O modelo para o retorno r[sub]t[/sub] é")
    r.eq("r_{t} = φ_{1} r_{t−1} + … + φ_{p} r_{t−p} + ε_{t} + θ_{1} ε_{t−1} + … + θ_{q} ε_{t−q}")
    r.p("em que ε[sub]t[/sub] é um ruído branco. O ARIMA foi escolhido como modelo de referência por ser a abordagem clássica para séries estacionárias após a diferenciação (GUJARATI; PORTER, 2011). "
        "Seus pressupostos são a estacionariedade, a linearidade e a variância constante dos erros. Suas limitações são justamente essas: ele não captura mudanças de variância nem variáveis externas, "
        "e pode ter parâmetros redundantes quando as partes AR e MA se compensam.", first=0)
    r.h2("4.2 Modelo ARIMAX com a era da IA")
    r.p("O ARIMAX é o ARIMA acrescido de uma variável externa (o X). Aqui, o X é uma variável binária da era da IA, que vale 0 até novembro de 2022 e 1 de dezembro de 2022 em diante, o mês seguinte ao lançamento do "
        "ChatGPT (30 de novembro de 2022). O modelo é")
    r.eq('r_{t} = c + β "era"_{t} + Σ_{i=1}^{p} φ_{i} r_{t−i} + ε_{t} + Σ_{j=1}^{q} θ_{j} ε_{t−j}')
    r.p("A constante c é o retorno médio mensal antes da era da IA, que serve de referência, e o coeficiente β é quanto o retorno mensal ficou acima dessa referência a partir de dezembro de 2022. "
        "Sem a constante, β compararia a era com um retorno zero, e qualquer alta normal do setor pareceria efeito da IA. A data de início foi escolhida pelo evento, e não pelo resultado: testar "
        "outras datas até achar a melhor seria uma forma de p-hacking. O teste é o de β positivo com p < 0,05.", first=0)
    r.p(f"A hipótese H3 original, que fala em lançamentos, foi testada com uma variável binária que vale 1 nos 1, 2 ou 3 meses seguintes a cada lançamento da Tabela {TAB['lancamentos']} e 0 nos demais, "
        "em um ARIMAX com e sem constante. Como todos os lançamentos são posteriores a novembro de 2022, essa variável pode estar medindo a era da IA, e não cada lançamento. "
        "Para separar as duas coisas, estima-se também um modelo com as duas variáveis, em que a variável de lançamentos passa a medir o efeito adicional dos meses logo depois de cada lançamento, "
        "comparados com os outros meses da mesma era. Quanto mais as duas variáveis coincidem, menos o modelo consegue separá-las, e essa correlação é reportada. "
        "O modelo estima associações e não permite afirmar causalidade.", first=0)
    r.h2("4.3 Modelo GARCH(1,1)")
    r.p("O ARIMA e o ARIMAX modelam a média do retorno e supõem variância constante, mas em ações é comum que meses agitados venham em sequência. O modelo GARCH (BOLLERSLEV, 1986), "
        "generalização do ARCH (ENGLE, 1982), descreve essa dependência. Sua justificativa formal é o teste ARCH-LM nos resíduos do ARIMA, cuja hipótese nula é variância constante: "
        "p < 0,05 indica efeito ARCH e justifica o GARCH. No GARCH(1,1) com média zero, coerente com os modelos sem deriva, tem-se")
    r.eq("r_{t} = ε_{t} = σ_{t} z_{t},   z_{t} ~ N(0, 1)")
    r.eq("σ_{t}^{2} = ω + α ε_{t−1}^{2} + β σ_{t−1}^{2}")
    r.p("em que ω é um nível base de variância, α mede a reação ao choque do mês anterior e β mede a memória da variância. A soma α + β próxima de 1 indica volatilidade persistente. "
        "O modelo supõe inovações normais e simetria entre choques positivos e negativos, e essas são suas principais limitações.", first=0)
    r.h2("4.4 Critérios de informação")
    r.p("Os modelos são comparados pelo critério de Akaike (AKAIKE, 1974) e pelo critério bayesiano de Schwarz (SCHWARZ, 1978):")
    r.eq('"AIC" = 2k − 2 "ln"(L),   "BIC" = k "ln"(n) − 2 "ln"(L)')
    r.p("em que k é o número de parâmetros, n é o número de observações e L é a verossimilhança maximizada. Quanto menor, melhor. Os dois premiam o ajuste e penalizam a complexidade, e o BIC penaliza mais. "
        "Diferenças de AIC menores que 2 pontos são tratadas como empate prático.", first=0)
    r.h2("4.5 Previsão e validação")
    r.p("A previsão de 12 meses (janeiro a dezembro de 2026) é obtida por simulação: cada modelo gera 5.000 trajetórias para os retornos, cada trajetória é convertida em um caminho do índice a partir do "
        "valor de dezembro de 2025, e os intervalos de 80% e de 95% são os percentis dessas trajetórias, com a mediana como linha central (HYNDMAN; ATHANASOPOULOS, 2021). "
        "No ARIMAX, supõe-se que a era da IA continua em 2026. Como 2026 ficou fora da estimação, a previsão é confrontada com os meses já observados por meio da raiz do erro quadrático médio (RMSE) e da cobertura do intervalo de 95%:")
    r.eq('"RMSE" = √{ §{1|h} Σ_{t=1}^{h} (y_{t} − ŷ_{t})^{2} }')
    r.p("em que h é o número de meses comparados, y[sub]t[/sub] é o valor observado e ŷ[sub]t[/sub], a mediana prevista. O modelo ingênuo, que repete o valor de dezembro de 2025 em todos os meses de 2026, é a régua de comparação. "
        "Trata-se de uma única janela de previsão, que serve como ilustração e não como prova de qual modelo é melhor.", first=0)
    r.h2("4.6 Ferramentas")
    r.p("O trabalho foi implementado em Python com os pacotes pandas, numpy, scipy, statsmodels (versão 0.15.0) e arch (versão 8.0.0). O código, a plataforma interativa em Streamlit e o notebook de modelagem estão "
        "disponíveis no repositório do projeto (https://github.com/murilonetlink/Forecasting-Analytics_AI-Impact-on-Semiconductors).")

    # ------------------------------------------------------------------------------------------- 5 modelagem
    r.h1("MODELAGEM")
    r.p(f"Esta seção apresenta a estimação dos três modelos para o retorno mensal de cada índice ({R['mesesRet']} observações), a comparação por AIC e BIC e a previsão do melhor modelo. "
        "Os resultados são apresentados em tabelas no formato usual, com os erros-padrão entre parênteses.")
    # --- ARIMA
    am, ag = m["arima"], g["arima"]
    r.h2("5.1 Modelo 1: ARIMA")
    r.p(f"Na identificação, os correlogramas dos retornos (Figuras {FIG['correl_mem']} e {FIG['correl_gpu']}) mostram poucas barras fora da faixa, o que indica ordens baixas. "
        f"Foram estimadas as 9 combinações de p e q de 0 a 2, e a Tabela {TAB['grade']} traz as cinco de menor AIC. Nos dois índices, a menor AIC é a do ARIMA(1,1,1). "
        f"Pelo BIC, a escolha seria {am['melhorBic']} na memória e {ag['melhorBic']} na GPU. O ARIMA(0,1,0), equivalente a um passeio aleatório sem deriva, tem AIC de {n([x for x in am['grade'] if x['d'] == 'ARIMA(0,1,0)'][0]['aic'], 1)} "
        f"na memória e de {n([x for x in ag['grade'] if x['d'] == 'ARIMA(0,1,0)'][0]['aic'], 1)} na GPU, bem próximo do modelo escolhido.")
    linhas = []
    for pos in range(5):
        linhas.append([f"{am['grade'][pos]['d']}", n(am["grade"][pos]["aic"], 1), n(am["grade"][pos]["bic"], 1), f"{ag['grade'][pos]['d']}", n(ag["grade"][pos]["aic"], 1), n(ag["grade"][pos]["bic"], 1)])
    r.tabela("Ordens do ARIMA testadas: as cinco de menor AIC em cada índice", fonte_sm + " Nota: 9 combinações de p e q de 0 a 2, ordenadas pelo AIC.",
             ["Memória: modelo", "AIC", "BIC", "GPU: modelo", "AIC", "BIC"], linhas, [1800, 1000, 1000, 1800, 1000, 1000], alinh=["l", "c", "c", "l", "c", "c"])

    def lin_params(ps_m, ps_g, nomes_rot):
        out = []
        for nome, rot in nomes_rot:
            a = next(x for x in ps_m if x["n"] == nome)
            b = next(x for x in ps_g if x["n"] == nome)
            out.append([rot, n(a["c"], 3) + estrelas(a["p"]), n(b["c"], 3) + estrelas(b["p"])])
            out.append(["", f"({n(a['se'], 3)})", f"({n(b['se'], 3)})"])
        return out

    cpm, cpg = {c["tipo"]: c for c in m["comp"]}, {c["tipo"]: c for c in g["comp"]}
    par = lin_params(am["params"], ag["params"], [("ar.L1", "AR(1)"), ("ma.L1", "MA(1)"), ("sigma2", "Variância do erro")])
    par += [["Observações", n(R["mesesRet"], 0), n(R["mesesRet"], 0)], ["Log-verossimilhança", n(cpm["arima"]["ll"], 1), n(cpg["arima"]["ll"], 1)],
            ["AIC", n(cpm["arima"]["aic"], 1), n(cpg["arima"]["aic"], 1)], ["BIC", n(cpm["arima"]["bic"], 1), n(cpg["arima"]["bic"], 1)],
            ["Ljung-Box, 6 defasagens (p)", n(am["lb6"], 3), n(ag["lb6"], 3)], ["Ljung-Box, 12 defasagens (p)", n(am["lb12"], 3), n(ag["lb12"], 3)]]
    ar_m = next(x for x in am["params"] if x["n"] == "ar.L1")["c"], next(x for x in am["params"] if x["n"] == "ma.L1")["c"]
    ar_g = next(x for x in ag["params"] if x["n"] == "ar.L1")["c"], next(x for x in ag["params"] if x["n"] == "ma.L1")["c"]
    r.p(f"A Tabela {TAB['arima']} traz o modelo estimado. Os coeficientes AR(1) e MA(1) têm sinais opostos e magnitudes próximas ({n(ar_m[0], 3)} e {n(ar_m[1], 3)} na memória; "
        f"{n(ar_g[0], 3)} e {n(ar_g[1], 3)} na GPU), de modo que a soma é de {n(sum(ar_m), 3)} e {n(sum(ar_g), 3)}. Isso significa que um termo compensa o outro e que o modelo fica próximo de um passeio "
        "aleatório, o que explica a proximidade com o ARIMA(0,1,0) e o fato de o BIC, que penaliza mais a complexidade, preferir um modelo mais simples na memória. "
        f"No diagnóstico, o teste de Ljung-Box não rejeita a ausência de autocorrelação nos resíduos (p ≥ 0,05 em 6 e 12 defasagens), e a Figura {FIG['residuos']} mostra a ACF dos resíduos dentro da faixa de significância.")
    r.tabela("Resultados do Modelo 1: ARIMA(1,1,1) para o retorno mensal", fonte_sm + " " + nota_est, ["Variáveis", "Memória", "GPU"], par, [3600, 2600, 2600],
             regras=[6], destaque=[])
    r.figura(figs["residuos"], "ACF dos resíduos do ARIMA", fonte_sm)
    # --- ARIMAX
    xm, xg = m["arimax"], g["arimax"]
    r.h2("5.2 Modelo 2: ARIMAX com a era da IA")
    r.p(f"A Tabela {TAB['arimax']} traz o ARIMAX com a variável da era da IA, que está ligada em {xm['nEra']} dos {xm['n']} meses da estimação (dezembro de 2022 a dezembro de 2025). "
        f"A constante, que é o retorno médio antes da era, é de {n(xm['const'], 2)}% ao mês na memória e de {n(xg['const'], 2)}% na GPU. O coeficiente da era é de {n(xm['coef'], 2)} ponto percentual por mês na memória "
        f"({pv(xm['p'])}; IC de 95% de {n(xm['ic'][0], 2)} a {n(xm['ic'][1], 2)}) e de {n(xg['coef'], 2)} na GPU ({pv(xg['p'])}; IC de 95% de {n(xg['ic'][0], 2)} a {n(xg['ic'][1], 2)}). "
        "Assim, os dados são compatíveis com um retorno mensal maior na era da IA para a GPU, ao nível de 5%, enquanto para a memória não há evidência estatística de mudança, embora a direção do coeficiente seja a mesma. "
        f"Sem a constante, o coeficiente da era seria de {n(xm['coefSem'], 2)} ({pv(xm['pSem'])}) na memória e de {n(xg['coefSem'], 2)} ({pv(xg['pSem'])}) na GPU, valores maiores porque comparam a era "
        "com retorno zero e, por isso, exageram o efeito, o que justifica a inclusão da constante. A Figura "
        f"{FIG['era']} mostra os retornos mensais com os retornos médios antes ({n(xm['mAntes'], 2)}% e {n(xg['mAntes'], 2)}%) e durante a era ({n(xm['mDepois'], 2)}% e {n(xg['mDepois'], 2)}%).")
    par = lin_params(xm["params"], xg["params"], [("intercept", "Constante"), ("era_ia", "Era da IA"), ("ar.L1", "AR(1)"), ("ma.L1", "MA(1)"), ("sigma2", "Variância do erro")])
    par += [["Observações", n(R["mesesRet"], 0), n(R["mesesRet"], 0)], ["Log-verossimilhança", n(cpm["arimax"]["ll"], 1), n(cpg["arimax"]["ll"], 1)],
            ["AIC", n(cpm["arimax"]["aic"], 1), n(cpg["arimax"]["aic"], 1)], ["BIC", n(cpm["arimax"]["bic"], 1), n(cpg["arimax"]["bic"], 1)]]
    r.tabela("Resultados do Modelo 2: ARIMAX(1,1,1) com a variável da era da IA", fonte_sm + " " + nota_est + " A constante é o retorno médio mensal (%) antes de dezembro de 2022.",
             ["Variáveis", "Memória", "GPU"], par, [3600, 2600, 2600], regras=[10])
    r.figura(figs["era"], "Retorno mensal dos índices e retorno médio antes e durante a era da IA", fonte_aut)
    r.h3("5.2.1 Lançamentos de IA e a H3")
    rob = {k: I[k]["h3"]["rob"] for k in I}
    linhas = []
    for j in (1, 2, 3):
        for v in ("sem constante", "com constante"):
            a = next(x for x in rob["mem"] if x["j"] == j and x["v"] == v)
            b = next(x for x in rob["gpu"] if x["j"] == j and x["v"] == v)
            linhas.append([f"{j}", v, n(a["n"], 0), f"{n(a['coef'], 2)}{estrelas(a['p'])} ({n(a['p'], 3)})", f"{n(b['coef'], 2)}{estrelas(b['p'])} ({n(b['p'], 3)})"])
    sozm, sozg = m["h3"]["sozinho"], g["h3"]["sozinho"]
    r.p(f"A Tabela {TAB['robustez']} reporta todas as combinações testadas para a variável de lançamentos: janelas de 1, 2 e 3 meses, com e sem constante, ou seja, seis versões por índice. "
        f"Na memória, nenhuma versão tem coeficiente positivo e significativo ({m['h3']['nSig']} de 6). Na GPU, {g['h3']['nSig']} de 6 versões são positivas e significativas; na janela de 3 meses, que corresponde à redação da H3, com constante, "
        f"o coeficiente é de {n(sozg['coef'], 2)} ponto percentual ({pv(sozg['p'])}). Esse resultado, isolado, seria compatível com a H3 para a GPU.")
    r.tabela("Variável de lançamentos de IA no ARIMAX: todas as janelas e versões", fonte_sm + " Notas: coeficiente em pontos percentuais de retorno no mês, com p-valor entre parênteses. "
             "*** p < 0,01; ** p < 0,05; * p < 0,10.", ["Janela (meses)", "Versão", "Meses com a variável = 1", "Memória", "GPU"], linhas, [1100, 1500, 1700, 2250, 2250],
             alinh=["c", "l", "c", "c", "c"], regras=[2, 4])
    jm = next(x for x in m["h3"]["junto"] if x["j"] == R["janela"])
    jg = next(x for x in g["h3"]["junto"] if x["j"] == R["janela"])
    r.p("O ponto decisivo é separar o efeito dos lançamentos do efeito da era. Todos os lançamentos são de novembro de 2022 em diante, e justamente a partir daí os retornos médios foram maiores, "
        f"de modo que a variável de lançamentos, em janelas longas, fica ligada em boa parte da era. A Tabela {TAB['lancera']} mostra o modelo com as duas variáveis. Na GPU, com a janela de 3 meses, "
        f"o coeficiente dos lançamentos deixa de ser significativo quando a era entra no modelo ({n(jg['coefL'], 2)}; {pv(jg['pL'])}), e a correlação entre as duas variáveis é de {n(jg['corr'], 2)}. "
        f"Isso sugere que a associação que aparecia na GPU vinha da era da IA como um todo, e não de cada lançamento. Na memória, o coeficiente dos lançamentos também não é significativo a 5% ({n(jm['coefL'], 2)}; {pv(jm['pL'])}) e tem sinal negativo. "
        "Cabe a ressalva de que, com correlação alta entre as duas variáveis, o modelo tem pouco poder para separá-las, de modo que o resultado é um indício e não uma prova.")
    linhas = []
    for k in ("mem", "gpu"):
        for x in I[k]["h3"]["junto"]:
            linhas.append([NOME[k], str(x["j"]), n(x["corr"], 2), f"{n(x['coefL'], 2)}{estrelas(x['pL'])} ({n(x['pL'], 3)})", f"{n(x['coefE'], 2)}{estrelas(x['pE'])} ({n(x['pE'], 3)})"])
    r.tabela("Lançamentos de IA e era da IA estimados juntos no ARIMAX", fonte_sm + " Notas: coeficientes em pontos percentuais por mês, com p-valor entre parênteses. "
             "*** p < 0,01; ** p < 0,05; * p < 0,10.", ["Índice", "Janela (meses)", "Correlação lançamentos × era", "Coef. dos lançamentos", "Coef. da era"], linhas,
             [1200, 1300, 2000, 2150, 2150], alinh=["l", "c", "c", "c", "c"], regras=[3])
    # --- GARCH
    qm, qg = m["garch"], g["garch"]
    r.h2("5.3 Modelo 3: GARCH(1,1)")
    pm = {x["n"]: x for x in qm["params"]}
    pg = {x["n"]: x for x in qg["params"]}
    r.p(f"O teste ARCH-LM nos resíduos do ARIMA rejeita a hipótese de variância constante nos dois índices (memória: p = {n(qm['arch6'], 3)} com 6 defasagens e p = {n(qm['arch12'], 3)} com 12; "
        f"GPU: {pv(qg['arch6'])} e p = {n(qg['arch12'], 3)}), o que justifica o GARCH. A Tabela {TAB['garch']} traz o GARCH(1,1) com média zero. Na memória, α = {n(pm['alpha[1]']['c'], 3)} "
        f"({pv(pm['alpha[1]']['p'])}) e β = {n(pm['beta[1]']['c'], 3)} ({pv(pm['beta[1]']['p'])}): a memória da volatilidade é significativa, mas a reação ao choque de um único mês, não. "
        f"A persistência α + β é de {n(qm['persist'], 3)}. Na GPU, β = {n(pg['beta[1]']['c'], 3)} ({pv(pg['beta[1]']['p'])}) e α = {n(pg['alpha[1]']['c'], 3)} ({pv(pg['alpha[1]']['p'])}), com persistência de "
        f"{n(qg['persist'], 3)}, praticamente 1. Nessa condição, a volatilidade quase não volta ao nível médio e a série estimada de volatilidade (Figura {FIG['garch']}) acompanha uma elevação gradual, em vez de "
        f"ondas bem definidas. O teste de Ljung-Box nos resíduos padronizados ao quadrado não rejeita a ausência de autocorrelação (p = {n(qm['lb2'], 3)} na memória e p = {n(qg['lb2'], 3)} na GPU), "
        "o que indica que o modelo captou o agrupamento de volatilidade.")
    par = lin_params(qm["params"], qg["params"], [("omega", "Ômega (ω)"), ("alpha[1]", "Alfa (α)"), ("beta[1]", "Beta (β)")])
    par += [["Persistência (α + β)", n(qm["persist"], 3), n(qg["persist"], 3)], ["Observações", n(R["mesesRet"], 0), n(R["mesesRet"], 0)],
            ["Log-verossimilhança", n(cpm["garch"]["ll"], 1), n(cpg["garch"]["ll"], 1)], ["AIC", n(cpm["garch"]["aic"], 1), n(cpg["garch"]["aic"], 1)], ["BIC", n(cpm["garch"]["bic"], 1), n(cpg["garch"]["bic"], 1)],
            ["ARCH-LM nos resíduos do ARIMA, 6 defasagens (p)", pnum(qm["arch6"]), pnum(qg["arch6"])], ["ARCH-LM nos resíduos do ARIMA, 12 defasagens (p)", pnum(qm["arch12"]), pnum(qg["arch12"])],
            ["Ljung-Box nos resíduos ao quadrado, 12 defasagens (p)", n(qm["lb2"], 3), n(qg["lb2"], 3)]]
    r.tabela("Resultados do Modelo 3: GARCH(1,1) com média zero para o retorno mensal", fonte_arch + " " + nota_est, ["Variáveis", "Memória", "GPU"], par, [4000, 2400, 2400], regras=[6])
    r.figura(figs["garch"], "Volatilidade mensal estimada pelo GARCH(1,1) e valor absoluto do retorno", fonte_arch)
    # --- comparação
    r.h2("5.4 Comparação dos modelos por AIC e BIC")
    dif = {}
    for k in ("mem", "gpu"):
        c = {x["tipo"]: x for x in I[k]["comp"]}
        dif[k] = {"aic": sorted(x["aic"] for x in c.values()), "bic": sorted(x["bic"] for x in c.values()), "c": c}
    r.p(f"A Tabela {TAB['comparacao']} compara os três modelos, que usam a mesma série e o mesmo período. Na memória, o menor AIC é o do ARIMAX ({n(cpm['arimax']['aic'], 1)}), com vantagem de apenas "
        f"{n(dif['mem']['aic'][1] - dif['mem']['aic'][0], 1)} ponto sobre o segundo, o que é um empate prático; pelo BIC, o menor valor é o do ARIMA ({n(cpm['arima']['bic'], 1)}), que penaliza mais os parâmetros extras do ARIMAX. "
        f"Na GPU, o GARCH tem o menor AIC ({n(cpg['garch']['aic'], 1)}) e o menor BIC ({n(cpg['garch']['bic'], 1)}), com vantagens de {n(dif['gpu']['aic'][1] - dif['gpu']['aic'][0], 1)} e "
        f"{n(dif['gpu']['bic'][1] - dif['gpu']['bic'][0], 1)} pontos sobre o segundo, ou seja, uma vantagem clara. Esse ganho, porém, vem de uma variância estimada quase integrada (α + β ≈ 1), e não de ondas de volatilidade bem definidas.")
    ll0 = {k: 1 - [x for x in I[k]["arima"]["grade"] if x["d"] == "ARIMA(0,1,0)"][0]["aic"] / 2 for k in ("mem", "gpu")}
    gm = {f: dif["mem"]["c"][f]["ll"] - ll0["mem"] for f in ("arima", "arimax", "garch")}
    r.p("A semelhança dos valores na memória tem uma explicação direta: os retornos mensais se aproximam de ruído branco, de modo que os três modelos ajustam praticamente a mesma distribuição de média próxima "
        f"de zero e variância constante. Em relação a um ruído branco de média zero (ARIMA(0,1,0)), o ganho de log-verossimilhança na memória é de apenas {n(gm['arima'], 1)}, {n(gm['arimax'], 1)} e {n(gm['garch'], 1)} pontos no ARIMA, "
        "no ARIMAX e no GARCH, e isso se reflete em AIC e BIC próximos. Esse é um resultado compatível com a dificuldade de prever retornos de ativos financeiros (FAMA, 1970).", first=0)
    linhas = []
    for k in ("mem", "gpu"):
        c = dif[k]["c"]
        for f in ("arima", "arimax", "garch"):
            x = c[f]
            linhas.append([NOME[k], x["desc"], n(x["k"], 0), n(x["ll"], 1), n(x["aic"], 1), n(x["bic"], 1), n(x["aic"] - dif[k]["aic"][0], 1), n(x["bic"] - dif[k]["bic"][0], 1)])
    destaque = []
    for i, l in enumerate(linhas):
        if float(l[6].replace(",", ".")) == 0.0:
            destaque.append((i, 4))
        if float(l[7].replace(",", ".")) == 0.0:
            destaque.append((i, 5))
    r.tabela("Comparação dos modelos por AIC e BIC", fonte_arch + " Notas: menor é melhor; k é o número de parâmetros; Δ é a diferença para o melhor modelo do índice; em negrito, o menor AIC e o menor BIC de cada índice.",
             ["Índice", "Modelo", "k", "Log-verossim.", "AIC", "BIC", "ΔAIC", "ΔBIC"], linhas, [1000, 2900, 500, 1200, 900, 900, 700, 700],
             alinh=["l", "l", "c", "c", "c", "c", "c", "c"], regras=[3], destaque=destaque)
    # --- previsão
    r.h2("5.5 Previsão do melhor modelo")
    bm, bg = m["melhor"], g["melhor"]
    mm_, mg_ = m["prev"]["modelos"][bm], g["prev"]["modelos"][bg]
    um, ug = m["prev"]["ultimo"], g["prev"]["ultimo"]
    r.p(f"O melhor modelo pelo AIC é o {MODELO[bm]} para a memória e o {MODELO[bg]} para a GPU, e a Figura {FIG['previsao']} apresenta suas previsões para os 12 meses de 2026, com intervalos de 80% e de 95%, "
        f"as medianas dos demais modelos e os valores já observados. Em dezembro de 2026, a mediana do {MODELO[bm]} para a memória é de {n(mm_['med'][-1], 0)}, que corresponde a {sinal((mm_['med'][-1] / um - 1) * 100, 0)}% sobre dezembro de 2025, "
        f"com intervalo de 95% de {n(mm_['lo95'][-1], 0)} a {n(mm_['hi95'][-1], 0)}. Para a GPU, a mediana do {MODELO[bg]} é de {n(mg_['med'][-1], 0)}, ou seja, {sinal((mg_['med'][-1] / ug - 1) * 100, 0)}%, "
        f"com intervalo de {n(mg_['lo95'][-1], 0)} a {n(mg_['hi95'][-1], 0)}. A diferença entre as duas previsões decorre da estrutura dos modelos: no GARCH com média zero, a mediana fica no último valor e o modelo prevê a incerteza, "
        "e não a direção; já o ARIMAX projeta o retorno médio da era da IA (constante mais o efeito da era) para cada mês, o que faz a mediana subir e depende da premissa de que a era continua. "
        "Se a era perder força, essa previsão fica otimista.")
    r.figura(figs["previsao"], "Previsão de 12 meses (2026) do melhor modelo pelo AIC para cada índice", fonte_arch + " Nota: as medianas dos demais modelos aparecem tracejadas; os círculos são os valores de 2026 já observados.")

    def tab_prev(k, nome):
        d = I[k]
        mo = d["prev"]["modelos"][d["melhor"]]
        real = dict(zip(d["prev"]["rt"], d["prev"]["rv"]))
        linhas = []
        for i, t in enumerate(R["datasPrev"]):
            rv = real.get(t)
            dentro = "" if rv is None else ("sim" if mo["lo95"][i] <= rv <= mo["hi95"][i] else "não")
            linhas.append([mes_ano(t), n(mo["med"][i], 0), n(mo["lo95"][i], 0), n(mo["hi95"][i], 0), "–" if rv is None else n(rv, 0), "–" if rv is None else dentro])
        return linhas
    nomes_t = {"mem": "prev_mem", "gpu": "prev_gpu"}
    r.p(f"As Tabelas {TAB['prev_mem']} e {TAB['prev_gpu']} trazem a previsão mês a mês e o valor observado. Os meses de novembro e dezembro de 2026 ainda não têm valor observado.")
    for k in ("mem", "gpu"):
        d = I[k]
        r.tabela(f"Previsão para 2026 do índice de {NOME[k].lower() if k == 'mem' else NOME[k]}: modelo {MODELO[d['melhor']]}", fonte_arch + " Notas: mediana e intervalo de 95% de 5.000 trajetórias simuladas; valores em pontos do índice (base 100).",
                 ["Mês", "Mediana", "IC 95% inferior", "IC 95% superior", "Observado", "Dentro do IC 95%?"], tab_prev(k, k), [1200, 1400, 1600, 1600, 1400, 1600],
                 alinh=["l", "c", "c", "c", "c", "c"])
    # --- validação
    r.h2("5.6 Validação com os meses de 2026")
    linhas = []
    for k in ("mem", "gpu"):
        p = I[k]["prev"]
        linhas.append([NOME[k], "Ingênuo (repete dez/2025)", n(p["naive"], 0), "–", "–"])
        for f in ("arima", "arimax", "garch"):
            mo = p["modelos"][f]
            linhas.append([NOME[k], MODELO[f] + (" (melhor pelo AIC)" if f == I[k]["melhor"] else ""), n(mo["rmse"], 0), n(mo["cob"] * 100, 0) + "%", sinal((mo["med"][-1] / p["ultimo"] - 1) * 100, 0) + "%"])
    destaque = []
    for k0, base in (("mem", 0), ("gpu", 4)):
        p = I[k0]["prev"]
        melhor_rmse = min(p["modelos"][f]["rmse"] for f in ("arima", "arimax", "garch"))
        for off, f in enumerate(("arima", "arimax", "garch"), start=1):
            if p["modelos"][f]["rmse"] == melhor_rmse:
                destaque.append((base + off, 2))
    mem_r = {f: m["prev"]["modelos"][f]["rmse"] for f in MODELO}
    gpu_r = {f: g["prev"]["modelos"][f]["rmse"] for f in MODELO}
    bmr, bgr = min(mem_r, key=mem_r.get), min(gpu_r, key=gpu_r.get)
    ult_m = m["prev"]["rv"][-1] / um - 1
    ult_g = g["prev"]["rv"][-1] / ug - 1
    r.p(f"A Tabela {TAB['validacao']} compara os três modelos e o modelo ingênuo nos {R['mesesValid']} meses de 2026 já fechados. O RMSE é medido em pontos do índice e só pode ser comparado entre modelos do mesmo índice.")
    r.tabela("Validação da previsão com os meses de 2026 já observados", fonte_arch + " Notas: RMSE em pontos do índice; cobertura é a parcela de meses em que o valor observado ficou dentro do intervalo de 95%; "
             "variação da mediana de dezembro de 2026 sobre dezembro de 2025; em negrito, o menor RMSE entre os três modelos.",
             ["Índice", "Modelo", "RMSE", "Cobertura IC 95%", "Mediana em dez/2026 sobre dez/2025"], linhas, [1000, 3000, 1200, 1700, 1900], alinh=["l", "l", "c", "c", "c"], regras=[4], destaque=destaque)
    r.p(f"Na memória, o menor erro é o do {MODELO[bmr]} ({n(mem_r[bmr], 0)}), que também supera o ingênuo ({n(m['prev']['naive'], 0)}); o valor observado em {mes_ano(m['prev']['rt'][-1])} está {sinal(ult_m * 100, 0)}% acima de dezembro de 2025, "
        f"acima das medianas dos três modelos, e a cobertura do intervalo de 95% é de {n(m['prev']['modelos']['arimax']['cob'] * 100, 0)}% no ARIMAX, {n(m['prev']['modelos']['arima']['cob'] * 100, 0)}% no ARIMA e {n(m['prev']['modelos']['garch']['cob'] * 100, 0)}% no GARCH. "
        f"Na GPU, o menor erro é o do {MODELO[bgr]} ({n(gpu_r[bgr], 0)}), e não o do GARCH, que foi o melhor pelo AIC e tem erro próximo ao do ingênuo ({n(g['prev']['modelos']['garch']['rmse'], 0)} contra {n(g['prev']['naive'], 0)}), "
        f"porque sua mediana é praticamente o último valor; o observado em {mes_ano(g['prev']['rt'][-1])} está {sinal(ult_g * 100, 0)}% sobre dezembro de 2025, e a cobertura é de 100% nos três modelos. "
        "Essa diferença entre o melhor ajuste e o menor erro de previsão é esperada, pois são perguntas distintas: o AIC mede o ajuste aos dados de 2012 a 2025, e o RMSE mede o erro em uma janela futura específica. "
        "Por ser uma única janela de previsão, o resultado serve como ilustração, e não como prova de qual modelo é melhor.")

    # ------------------------------------------------------------------------------------------- 6 considerações finais
    r.h1("CONSIDERAÇÕES FINAIS (AVALIAÇÃO E IMPLANTAÇÃO)")
    r.p("Este trabalho partiu do problema de saber qual será o comportamento do preço das ações de memória e de GPU nos próximos 12 meses e como os lançamentos de IA se relacionam com ele. "
        "A hipótese de trabalho era dupla: de um lado, que o setor tem ciclos e que valorizações fortes formam novos patamares (H1 e H2); de outro, que lançamentos de grandes modelos de IA são seguidos de "
        "valorização acima da tendência (H3). Para tratá-la, construíram-se dois índices mensais, analisaram-se suas propriedades estatísticas e estimaram-se três modelos comparáveis, "
        "cujas previsões foram confrontadas com os meses de 2026 já observados.")
    r.p("Quanto aos dados, os índices em nível não são estacionários, não são cointegrados e não apresentam sazonalidade, e o retorno mensal é estacionário e se aproxima de ruído branco. "
        f"Quanto às hipóteses, a H1 apresenta indícios descritivos de ciclo, com picos separados por cerca de {n(cm_['intervalo'], 0)} meses na memória e {n(cg_['intervalo'], 0)} na GPU, mas sem teste estatístico; "
        "a H2 é compatível com choques permanentes, pois o ADF não rejeita a raiz unitária mesmo com tendência; e a H3 não se sustenta para lançamentos isolados, já que o efeito que aparecia na GPU desaparece quando a era da IA "
        f"entra no modelo. A própria era da IA está associada a um retorno mensal maior na GPU ({n(xg['coef'], 2)} ponto percentual por mês; {pv(xg['p'])}), mas não de forma estatisticamente significativa na memória ({pv(xm['p'])}).")
    r.p(f"Os três modelos têm ajuste semelhante: na memória, o ARIMAX tem o menor AIC, em empate prático com os demais, e na GPU, o GARCH tem vantagem clara em AIC e BIC. Na validação com 2026, o melhor ajuste não foi o de menor erro "
        f"na GPU, e na memória o índice observado superou as medianas previstas, embora o intervalo de 95% do ARIMAX tenha coberto {n(m['prev']['modelos']['arimax']['cob'] * 100, 0)}% dos meses. "
        "A resposta ao problema de pesquisa é, portanto, cautelosa: os modelos indicam intervalos amplos para os próximos 12 meses, e as previsões devem ser lidas como cenários, e não como apostas, em linha com a "
        "dificuldade conhecida de prever retornos financeiros.")
    r.tabela("Síntese das hipóteses", "Fonte: Elaborado pelos autores. Nota: os rótulos são leituras dos testes, e não afirmações de causalidade.",
             ["Hipótese", "Memória", "GPU", "Leitura"],
             [["H1: ciclicidade", f"{len(cm_['picos'])} picos e {len(cm_['vales'])} vales; {n(cm_['intervalo'], 1)} meses entre picos", f"{len(cg_['picos'])} picos e {len(cg_['vales'])} vales; {n(cg_['intervalo'], 1)} meses entre picos", "Indícios descritivos de ciclo, sem teste estatístico"],
              ["H2: novo patamar", f"ADF no nível: {pv(m['estac']['adfA']['p'])}; com tendência, {pv(m['estac']['adfAct']['p'])}", f"ADF no nível: {pv(g['estac']['adfA']['p'])}; com tendência, {pv(g['estac']['adfAct']['p'])}", "Compatível com choques permanentes"],
              ["H3: lançamentos de IA", f"Sozinha: {pv(sozm['p'])}; com a era: {pv(jm['pL'])}", f"Sozinha: {pv(sozg['p'])}; com a era: {pv(jg['pL'])}", "Não sustentada para lançamentos isolados; associação com a era da IA na GPU"],
              ["Era da IA (ARIMAX)", f"{n(xm['coef'], 2)} p.p./mês; {pv(xm['p'])}", f"{n(xg['coef'], 2)} p.p./mês; {pv(xg['p'])}", "Retorno maior na GPU; sem evidência na memória"]],
             [1500, 2400, 2400, 2500], alinh=["l", "l", "l", "l"])
    r.p("Na avaliação, o trabalho tem limitações que devem ser declaradas. A lista de lançamentos é inicial e suas datas precisam ser conferidas em fontes citáveis. A média de séries em base 100 dá mais peso às empresas "
        "que mais se valorizaram, em especial a Micron no índice de memória. A janela de validação de 2026 é única e curta, de modo que as comparações de erro são ilustrativas. A variável da era da IA e a de lançamentos são "
        "correlacionadas, o que limita a separação entre elas, e os modelos estimam associações, e não causalidade. Os modelos supõem erros normais e simétricos, e a H1 foi avaliada apenas de forma descritiva.")
    r.p("Quanto à implantação, o projeto foi entregue como uma plataforma interativa em Streamlit, com os dados, os testes e os modelos disponíveis no repositório do projeto, e como uma apresentação em arquivo único, "
        "que funciona sem conexão com a internet. O notebook de modelagem reproduz os testes e os modelos deste relatório e permite atualizar os dados e reestimar os modelos. Como acompanhamento, recomenda-se atualizar os dados "
        "periodicamente, reestimar os modelos e comparar novamente as previsões com os valores observados. Como trabalhos futuros, sugerem-se modelos com assimetria na volatilidade e erros com caudas pesadas, a avaliação por "
        "janelas de previsão móveis, a inclusão de variáveis como juros e volatilidade de mercado e a conferência das datas de lançamento em fontes citáveis.")

    # ------------------------------------------------------------------------------------------- referências
    r.add(paragrafo("REFERÊNCIAS", jc="left", before=360, after=160, line=240, b=True, keep_next=True))
    refs = [
        "AKAIKE, H. A new look at the statistical model identification. [b]IEEE Transactions on Automatic Control[/b], v. 19, n. 6, p. 716-723, 1974.",
        "BOLLERSLEV, T. Generalized autoregressive conditional heteroskedasticity. [b]Journal of Econometrics[/b], v. 31, n. 3, p. 307-327, 1986.",
        "BOX, G. E. P.; JENKINS, G. M.; REINSEL, G. C.; LJUNG, G. M. [b]Time series analysis[/b]: forecasting and control. 5. ed. Hoboken: Wiley, 2015.",
        "BROWN, C.; LINDEN, G. [b]Chips and change[/b]: how crisis reshapes the semiconductor industry. Cambridge: MIT Press, 2009.",
        "DICKEY, D. A.; FULLER, W. A. Distribution of the estimators for autoregressive time series with a unit root. [b]Journal of the American Statistical Association[/b], v. 74, n. 366, p. 427-431, 1979.",
        "ENGLE, R. F. Autoregressive conditional heteroscedasticity with estimates of the variance of United Kingdom inflation. [b]Econometrica[/b], v. 50, n. 4, p. 987-1007, 1982.",
        "ENGLE, R. F.; GRANGER, C. W. J. Co-integration and error correction: representation, estimation, and testing. [b]Econometrica[/b], v. 55, n. 2, p. 251-276, 1987.",
        "FAMA, E. F. Efficient capital markets: a review of theory and empirical work. [b]The Journal of Finance[/b], v. 25, n. 2, p. 383-417, 1970.",
        "GUJARATI, D. N.; PORTER, D. C. [b]Econometria básica[/b]. 5. ed. Porto Alegre: AMGH, 2011.",
        "HYNDMAN, R. J.; ATHANASOPOULOS, G. [b]Forecasting[/b]: principles and practice. 3. ed. Melbourne: OTexts, 2021.",
        "JENSEN, K. [b]CRISP-DM process diagram[/b]. Wikimedia Commons, 2012. Disponível em: https://commons.wikimedia.org/wiki/File:CRISP-DM_Process_Diagram.png. Acesso em: 27 nov. 2026.",
        "KRUSKAL, W. H.; WALLIS, W. A. Use of ranks in one-criterion variance analysis. [b]Journal of the American Statistical Association[/b], v. 47, n. 260, p. 583-621, 1952.",
        "LJUNG, G. M.; BOX, G. E. P. On a measure of lack of fit in time series models. [b]Biometrika[/b], v. 65, n. 2, p. 297-303, 1978.",
        "OPENAI. [b]GPT-4 technical report[/b]. arXiv, 2023. Disponível em: https://arxiv.org/abs/2303.08774. Acesso em: 27 nov. 2026.",
        "SCHWARZ, G. Estimating the dimension of a model. [b]The Annals of Statistics[/b], v. 6, n. 2, p. 461-464, 1978.",
        "SEABOLD, S.; PERKTOLD, J. Statsmodels: econometric and statistical modeling with Python. In: PYTHON IN SCIENCE CONFERENCE, 9., 2010, Austin. [b]Proceedings[/b] [...]. 2010. p. 92-96.",
        "SHEARER, C. The CRISP-DM model: the new blueprint for data mining. [b]Journal of Data Warehousing[/b], v. 5, n. 4, p. 13-22, 2000.",
        "SHEPPARD, K. et al. [b]arch[/b]: ARCH models in Python. [S.l.: s.n., s.d.]. Disponível em: https://github.com/bashtage/arch. Acesso em: 27 nov. 2026.",
        "VASWANI, A. et al. Attention is all you need. In: ADVANCES IN NEURAL INFORMATION PROCESSING SYSTEMS, 30., 2017, Long Beach. [b]Proceedings[/b] [...]. 2017. p. 5998-6008.",
        f"YAHOO FINANCE. [b]Cotações históricas[/b]. 2026. Disponível em: https://finance.yahoo.com. Acesso em: {acesso}.",
    ]
    for x in sorted(refs, key=lambda s: s.replace("[b]", "")):
        r.referencia(x)

    assert r.fig == len(ordem_fig) and r.tab == len(ordem_tab), f"numeração de figuras/tabelas diverge: {r.fig}/{len(ordem_fig)} e {r.tab}/{len(ordem_tab)}"
    r.rodape_com_pagina()
    r.notas_de_rodape(["Aluno do curso de Ciência de Dados para Negócios da FAE Centro Universitário.", "Aluno do curso de Ciência de Dados para Negócios da FAE Centro Universitário.",
                       "Aluno do curso de Ciência de Dados para Negócios da FAE Centro Universitário."],
                      "Professor da FAE Centro Universitário, Doutor em Desenvolvimento Econômico (UFPR) e orientador deste trabalho - walcir.junior@fae.edu")
    r.salvar(saida, "IA e o preço das ações de memória e GPU", "Felipe Niehues Garcia; Murilo Costa da Silva; Bruno Henrique da Silva Rossetim")
    return saida


def principal():
    ap = argparse.ArgumentParser()
    ap.add_argument("--precos", default=str(RAIZ / "data" / "precos.csv"))
    ap.add_argument("--saida", default=str(RAIZ / "relatorio" / "Relatorio_Estatistico_Forecasting_Analytics.docx"))
    a = ap.parse_args()
    warnings.filterwarnings("ignore")
    template = glob.glob(str(RAIZ / "arquivos_locais" / "Template*CRISP-DM*.docx"))[0]
    px, R = calcular(a.precos)
    pasta = tempfile.mkdtemp(prefix="fig_relatorio_")
    figs = figuras.todas(R, pasta)
    print("salvo em", montar(R, px, figs, template, a.saida))


if __name__ == "__main__":
    principal()

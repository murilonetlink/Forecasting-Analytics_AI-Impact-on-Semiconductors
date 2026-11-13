"""Modelagem mensal do trabalho (ARIMA, ARIMAX com a era da IA e GARCH).

Port do notebook notebooks/modelagem_arima_arimax_garch.ipynb: mesmas séries, mesmos testes, mesmas escolhas.
`calcular` devolve tudo o que a apresentação mostra, já em estruturas simples (listas, números e textos).
"""
import warnings

import numpy as np
import pandas as pd
import statsmodels.api as sm
import statsmodels.formula.api as smf
from arch import arch_model
from scipy.signal import find_peaks
from scipy.stats import kruskal
from statsmodels.stats.diagnostic import acorr_ljungbox, het_arch
from statsmodels.tsa.seasonal import seasonal_decompose
from statsmodels.tsa.statespace.sarimax import SARIMAX
from statsmodels.tsa.stattools import acf, adfuller, coint, pacf

FIM_MODELO = pd.Timestamp("2025-12-31")      # 2026 fica fora da estimação, só valida a previsão
INICIO_ERA_IA = pd.Timestamp("2022-12-31")   # 1º mês da era da IA: o mês seguinte ao ChatGPT (30/11/2022)
JANELA = 3                                   # meses após o lançamento em que a dummy vale 1
HORIZONTE = 12
N_SIM = 5000
SEMENTE = 42
EPOCA = pd.Timestamp("1970-01-01")
BUCKETS = (-np.inf, -20, 20, 60, np.inf)     # faixas de variação do índice em 12 meses, em %

# Lista inicial de lançamentos: as datas precisam ser conferidas em fonte citável (igual ao notebook).
LANCAMENTOS = pd.DataFrame([
    ("2022-11-30", "ChatGPT (GPT-3.5)", "OpenAI"),
    ("2023-03-14", "GPT-4",             "OpenAI"),
    ("2023-07-18", "Llama 2",           "Meta"),
    ("2023-12-06", "Gemini 1.0",        "Google"),
    ("2024-03-04", "Claude 3",          "Anthropic"),
    ("2024-04-18", "Llama 3",           "Meta"),
    ("2024-05-13", "GPT-4o",            "OpenAI"),
    ("2024-09-12", "o1",                "OpenAI"),
    ("2025-01-20", "DeepSeek-R1",       "DeepSeek"),
    ("2025-03-25", "Gemini 2.5 Pro",    "Google"),
    ("2025-05-22", "Claude 4",          "Anthropic"),
    ("2025-08-07", "GPT-5",             "OpenAI"),
], columns=["data", "modelo", "empresa"])
LANCAMENTOS["data"] = pd.to_datetime(LANCAMENTOS["data"])


def _dias(idx):
    return (pd.DatetimeIndex(idx) - EPOCA).days.tolist()


def _l(x, n=2):
    a = np.round(np.asarray(x, dtype=float), n)
    return [None if np.isnan(v) else v for v in a.tolist()]


def _f(x):
    x = float(x)
    return None if np.isnan(x) else x


# ----------------------------------------------------------------------------- séries
def series_mensais(diario):
    """Último pregão de cada mês, sem o mês ainda aberto; estimação até 12/2025 e 2026 só para validar."""
    total = diario.resample("ME").last()
    total = total[total.index < diario.index.max().replace(day=1)]
    mensal = total.loc[:FIM_MODELO]
    validacao = total[total.index > FIM_MODELO]
    log_m = np.log(mensal)
    ret = (100 * log_m.diff()).dropna().asfreq("ME")
    return total, mensal, validacao, log_m, ret


def _reta(y):
    t = np.arange(len(y))
    aj = sm.OLS(y.values, sm.add_constant(t)).fit()
    return pd.Series(aj.fittedvalues, index=y.index)


def _correlograma(x, lags):
    a, ci = acf(x, nlags=lags, alpha=0.05)      # faixa de Bartlett, a mesma do plot_acf
    p = pacf(x, nlags=lags, method="ywm")
    return {"acf": _l(a[1:], 4), "bacf": _l(ci[1:, 1] - a[1:], 4), "pacf": _l(p[1:], 4),
            "bpacf": round(1.96 / np.sqrt(len(x)), 4), "n": int(len(x))}


def _adf(s, reg):
    est, p, lags, _, crit, _ = adfuller(s.dropna(), regression=reg, autolag="AIC")
    return {"est": float(est), "p": float(p), "crit": float(crit["5%"]), "lags": int(lags)}


# ----------------------------------------------------------------------------- seções 3 e 4
def _descritivas(m, r):
    return {"n": int(len(m)), "media": float(m.mean()), "dp": float(m.std()), "min": float(m.min()), "med": float(m.median()), "max": float(m.max()),
            "rmedia": float(r.mean()), "rdp": float(r.std()), "pior": float(r.min()), "melhor": float(r.max()),
            "assim": float(r.skew()), "curt": float(r.kurt()), "nr": int(len(r))}


def _sazonalidade(y, r):
    dec = seasonal_decompose(y, model="additive", period=12)
    d = r.to_frame("r")
    d["mes"] = d.index.month
    teste_f = smf.ols("r ~ C(mes)", d).fit()
    kw = kruskal(*[g["r"].values for _, g in d.groupby("mes")]).pvalue
    res = dec.resid.dropna()
    saz, tend = dec.seasonal.loc[res.index], dec.trend.loc[res.index]
    return {"t": _dias(y.index), "obs": _l(y.values, 4), "tend": _l(dec.trend.values, 4), "saz": _l(dec.seasonal.values, 4), "res": _l(dec.resid.values, 4),
            "fs": max(0.0, float(1 - res.var() / (saz + res).var())), "ft": max(0.0, float(1 - res.var() / (tend + res).var())), "ruido": float(res.std()),
            "F": float(teste_f.fvalue), "pF": float(teste_f.f_pvalue), "pKW": float(kw), "medias": _l(d.groupby("mes")["r"].mean().values, 3)}


def _estacionariedade(y, r):
    reta = _reta(y)
    sem = y - reta
    return {"t": _dias(y.index), "A": _l(y.values, 4), "mm": _l(y.rolling(12).mean().values, 4), "reta": _l(reta.values, 4), "B": _l(sem.values, 4),
            "tc": _dias(r.index), "C": _l(r.values, 3),
            "adfA": _adf(y, "c"), "adfAct": _adf(y, "ct"), "adfC": _adf(r, "c"),
            "cA": _correlograma(y, 36), "cC": _correlograma(r, 36)}


def _ciclos(y):
    s = y - _reta(y)
    a, ci = acf(s, nlags=60, alpha=0.05)
    picos, _ = find_peaks(s.values, distance=12, prominence=0.3)
    vales, _ = find_peaks(-s.values, distance=12, prominence=0.3)
    mn = int(a.argmin())
    volta = mn + int(a[mn:].argmax())
    return {"t": _dias(s.index), "s": _l(s.values, 4), "picos": _dias(s.index[picos]), "vales": _dias(s.index[vales]),
            "pv": _l(s.values[picos], 3), "vv": _l(s.values[vales], 3),
            "acf": _l(a[1:], 4), "bacf": _l(ci[1:, 1] - a[1:], 4),
            "lagMin": mn, "vMin": float(a[mn]), "lagVolta": volta, "vVolta": float(a[volta]),
            "intervalo": _f(np.diff(picos).mean()) if len(picos) > 1 else None, "n": int(len(s))}


def _cointegracao(log_m):
    par = log_m[["mem", "gpu"]].dropna()
    dirs = []
    for dep, ind in (("mem", "gpu"), ("gpu", "mem")):
        est, p, crit = coint(par[dep], par[ind])
        dirs.append({"dep": dep, "ind": ind, "est": float(est), "p": float(p), "crit": float(crit[1])})
    aj = sm.OLS(par["mem"], sm.add_constant(par["gpu"])).fit()
    rel = par - par.iloc[0]
    return {"t": _dias(par.index), "m": _l(rel["mem"].values, 4), "g": _l(rel["gpu"].values, 4), "spread": _l(aj.resid.values, 4), "dirs": dirs, "n": int(len(par))}


# ----------------------------------------------------------------------------- seção 5
def _dummy(datas_mensais, janela):
    d = pd.Series(0, index=datas_mensais, name="lancamento_ia")
    for data in LANCAMENTOS["data"]:
        for k in range(1, janela + 1):
            alvo = (data.to_period("M") + k).to_timestamp(how="end").normalize()
            if alvo in d.index:
                d.loc[alvo] = 1
    return d


def _tabela(res):
    return {n: (float(res.params[n]), float(res.bse[n]), float(res.pvalues[n])) for n in res.params.index}


def _params(res):
    return [{"n": n, "c": c, "se": se, "p": p} for n, (c, se, p) in _tabela(res).items()]


def _arima(r):
    grade = []
    for p in range(3):
        for q in range(3):
            m = SARIMAX(r, order=(p, 0, q), trend="n").fit(disp=False)
            grade.append({"d": f"ARIMA({p},1,{q})", "p": p, "q": q, "aic": float(m.aic), "bic": float(m.bic)})
    grade.sort(key=lambda g: g["aic"])
    ordem = (grade[0]["p"], 0, grade[0]["q"])
    res = SARIMAX(r, order=ordem, trend="n").fit(disp=False)
    lb = acorr_ljungbox(res.resid, lags=[6, 12])["lb_pvalue"]
    a, ci = acf(res.resid, nlags=24, alpha=0.05)
    nota = None
    if ordem[0] == 1 and ordem[2] == 1:
        ar, ma = res.params["ar.L1"], res.params["ma.L1"]
        if abs(ar + ma) < 0.15:
            nota = "cancela"
        elif abs(ar) > 0.98:
            nota = "ar1"
    return res, ordem, {"desc": f"ARIMA({ordem[0]},1,{ordem[2]})", "grade": grade, "params": _params(res), "lb6": float(lb.iloc[0]), "lb12": float(lb.iloc[1]),
                        "acfres": _l(a[1:], 4), "bacfres": _l(ci[1:, 1] - a[1:], 4), "nres": int(len(res.resid)), "nota": nota,
                        "melhorBic": min(grade, key=lambda g: g["bic"])["d"]}


def _arimax(r, ordem, era):
    x = era.loc[r.index]
    res = SARIMAX(r, exog=x, order=ordem, trend="c").fit(disp=False)
    sem = SARIMAX(r, exog=x, order=ordem, trend="n").fit(disp=False)
    ic = res.conf_int().loc["era_ia"]
    antes, depois = r[x == 0], r[x == 1]
    return res, {"params": _params(res), "const": float(res.params["intercept"]), "coef": float(res.params["era_ia"]), "p": float(res.pvalues["era_ia"]),
                 "ic": [float(ic.iloc[0]), float(ic.iloc[1])], "coefSem": float(sem.params["era_ia"]), "pSem": float(sem.pvalues["era_ia"]),
                 "tr": _dias(r.index), "r": _l(r.values, 2), "era": [int(v) for v in x.values], "mAntes": float(antes.mean()), "mDepois": float(depois.mean()),
                 "nEra": int(x.sum()), "n": int(len(x))}


def _h3(r, ordem, era, total):
    janelas = {}
    for j in (1, 2, 3):
        janelas[j] = _dummy(total.index, j).reindex(r.index).fillna(0)
    rob = []
    for j, d in janelas.items():
        for versao, tend in (("sem constante", "n"), ("com constante", "c")):
            res = SARIMAX(r, exog=d.loc[r.index], order=ordem, trend=tend).fit(disp=False)
            rob.append({"j": j, "v": versao, "n": int(d.sum()), "coef": float(res.params["lancamento_ia"]), "p": float(res.pvalues["lancamento_ia"])})
    so_era = SARIMAX(r, exog=era.loc[r.index], order=ordem, trend="c").fit(disp=False)
    junto = []
    for j, d in janelas.items():
        X = pd.concat([d.rename("lancamento_ia"), era.loc[r.index]], axis=1)
        res = SARIMAX(r, exog=X, order=ordem, trend="c").fit(disp=False)
        junto.append({"j": j, "corr": float(np.corrcoef(d, era.loc[r.index])[0, 1]), "coefL": float(res.params["lancamento_ia"]), "pL": float(res.pvalues["lancamento_ia"]),
                      "coefE": float(res.params["era_ia"]), "pE": float(res.pvalues["era_ia"])})
    sozinho = next(g for g in rob if g["j"] == JANELA and g["v"] == "com constante")
    return {"rob": rob, "junto": junto, "soEra": {"coef": float(so_era.params["era_ia"]), "p": float(so_era.pvalues["era_ia"])}, "sozinho": sozinho,
            "nSig": int(sum(1 for g in rob if g["coef"] > 0 and g["p"] < .05)), "mesesDummy": int(janelas[JANELA].sum())}


def _garch(r, res_arima):
    res = arch_model(r, mean="Zero", vol="GARCH", p=1, q=1, dist="normal").fit(disp="off")
    arch_p = {lags: float(het_arch(res_arima.resid.dropna(), nlags=lags)[1]) for lags in (6, 12)}
    lb2 = float(acorr_ljungbox(res.std_resid.dropna() ** 2, lags=[12])["lb_pvalue"].iloc[0])
    pr = res.params
    vol = res.conditional_volatility
    return res, {"params": [{"n": n, "c": float(res.params[n]), "se": float(res.std_err[n]), "p": float(res.pvalues[n])} for n in res.params.index],
                 "persist": float(pr["alpha[1]"] + pr["beta[1]"]), "arch6": arch_p[6], "arch12": arch_p[12], "lb2": lb2,
                 "tv": _dias(vol.index), "vol": _l(vol.values, 3), "absr": _l(r.abs().values, 3), "volMax": float(vol.max()), "volAtual": float(vol.iloc[-1])}


# ----------------------------------------------------------------------------- seções 6 e 7
def _simular(res, tipo):
    if tipo == "garch":
        f = res.forecast(horizon=HORIZONTE, method="simulation", simulations=N_SIM, reindex=False, rng=np.random.default_rng(SEMENTE).standard_normal)
        return np.asarray(f.simulations.values[-1].T).reshape(HORIZONTE, -1)
    kw = {"exog": np.ones((HORIZONTE, 1))} if tipo == "arimax" else {}   # a era da IA continua em 2026
    try:
        sim = res.simulate(HORIZONTE, anchor="end", repetitions=N_SIM, rng=np.random.default_rng(SEMENTE), **kw)
    except TypeError:
        sim = res.simulate(HORIZONTE, anchor="end", repetitions=N_SIM, random_state=SEMENTE, **kw)
    return np.asarray(sim).reshape(HORIZONTE, -1)


def _previsao(modelos, ultimo, validacao_i, datas):
    saida = {}
    real = validacao_i.dropna()
    for tipo, res in modelos.items():
        c = ultimo * np.exp(np.cumsum(_simular(res, tipo) / 100, axis=0))
        q = lambda p: np.percentile(c, p, axis=1)
        var = (c[-1] / ultimo - 1) * 100
        d = {"lo95": _l(q(2.5), 1), "lo80": _l(q(10), 1), "med": _l(q(50), 1), "hi80": _l(q(90), 1), "hi95": _l(q(97.5), 1),
             "buckets": [float(np.mean((var > lo) & (var <= hi))) for lo, hi in zip(BUCKETS[:-1], BUCKETS[1:])]}
        if len(real):
            prev = pd.DataFrame({"lo": q(2.5), "hi": q(97.5), "med": q(50)}, index=datas).reindex(real.index)
            d["rmse"] = float(np.sqrt(np.mean((real - prev["med"]) ** 2)))
            d["cob"] = float(real.between(prev["lo"], prev["hi"]).mean())
        saida[tipo] = d
    return saida


def _rotulo_modelo(tipo, ordem):
    return {"arima": f"ARIMA({ordem[0]},1,{ordem[2]})", "arimax": f"ARIMAX({ordem[0]},1,{ordem[2]}) + era da IA", "garch": "GARCH(1,1), média zero"}[tipo]


# ----------------------------------------------------------------------------- tudo junto
def calcular(diario):
    """`diario`: DataFrame diário com as colunas 'mem' e 'gpu' (índices base 100)."""
    warnings.filterwarnings("ignore")
    total, mensal, validacao, log_m, ret = series_mensais(diario)
    era_total = pd.Series((total.index >= INICIO_ERA_IA).astype(int), index=total.index, name="era_ia")
    era = era_total.reindex(ret.index).fillna(0)
    datas = pd.date_range(mensal.index[-1] + pd.offsets.MonthEnd(1), periods=HORIZONTE, freq="ME")
    out = {"fimModelo": int((FIM_MODELO - EPOCA).days), "ultimoMes": _dias(total.index[-1:])[0], "meses": int(len(mensal)), "mesesRet": int(len(ret)),
           "mesesValid": int(len(validacao)), "datasPrev": _dias(datas), "janela": JANELA, "idx": {}, "coint": _cointegracao(log_m)}
    media_log = {}
    for nome in ("mem", "gpu"):
        y, r = log_m[nome].dropna(), ret[nome].dropna()
        media_log[nome] = float(r.mean())
        res_ar, ordem, ar = _arima(r)
        res_ax, ax = _arimax(r, ordem, era)
        res_g, ga = _garch(r, res_ar)
        modelos = {"arima": res_ar, "arimax": res_ax, "garch": res_g}
        comp = [{"tipo": t, "desc": _rotulo_modelo(t, ordem), "k": int(len(m.params)), "ll": float(m.llf if hasattr(m, "llf") else m.loglikelihood),
                 "aic": float(m.aic), "bic": float(m.bic)} for t, m in modelos.items()]
        melhor = min(comp, key=lambda c: c["aic"])["tipo"]
        out["idx"][nome] = {
            "t": _dias(total.index), "v": _l(total[nome].values, 2), "desc": _descritivas(mensal[nome], r),
            "saz": _sazonalidade(y, r), "estac": _estacionariedade(y, r), "ciclos": _ciclos(y),
            "arima": ar, "arimax": ax, "garch": ga, "comp": comp, "melhor": melhor, "h3": _h3(r, ordem, era, total),
            "prev": {"ultimo": float(mensal[nome].iloc[-1]), "ht": _dias(mensal.loc["2022-01-01":].index), "hv": _l(mensal[nome].loc["2022-01-01":].values, 1),
                     "rt": _dias(validacao.index), "rv": _l(validacao[nome].values, 1), "naive": float(np.sqrt(np.mean((validacao[nome].dropna() - mensal[nome].iloc[-1]) ** 2))) if len(validacao) else None,
                     "modelos": _previsao(modelos, float(mensal[nome].iloc[-1]), validacao[nome], datas)}}
    out["rodadas"] = _rodadas_h3(total, media_log)
    return out


def _rodadas_h3(total, media_log):
    """Por lançamento e índice: retorno acumulado (%) de -6 a +6 meses e se os 3 meses seguintes superaram a média da amostra."""
    saida = []
    for l in LANCAMENTOS.itertuples():
        mes = l.data.to_period("M").to_timestamp(how="end").normalize()
        if mes not in total.index:
            continue
        i0 = total.index.get_loc(mes)
        linha = {"nome": l.modelo, "t": int((l.data - EPOCA).days), "emp": l.empresa}
        for nome in ("mem", "gpu"):
            v = total[nome].values
            car = [None if not 0 <= i0 + k < len(v) else float((v[i0 + k] / v[i0] - 1) * 100) for k in range(-6, 7)]
            ret3 = None if i0 + JANELA >= len(v) else float(100 * np.log(v[i0 + JANELA] / v[i0]))
            linha[nome] = {"car": [None if c is None else round(c, 2) for c in car], "ret3": ret3, "esp3": JANELA * media_log[nome],
                           "acima": None if ret3 is None else bool(ret3 > JANELA * media_log[nome])}
        saida.append(linha)
    return saida

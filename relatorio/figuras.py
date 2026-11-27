"""Figuras do relatório (matplotlib). Todas saem dos resultados de plataforma.modelagem.calcular."""
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from plataforma import modelagem as M

plt.rcParams.update({"font.family": "serif", "font.serif": ["Times New Roman", "DejaVu Serif"], "font.size": 8, "axes.titlesize": 8.5, "axes.labelsize": 8,
                     "legend.fontsize": 7, "xtick.labelsize": 7.5, "ytick.labelsize": 7.5, "axes.grid": True, "grid.alpha": .25, "grid.linewidth": .5,
                     "axes.spines.top": False, "axes.spines.right": False})
COR = {"mem": "#1F4E79", "gpu": "#B03A2E"}
NOME = {"mem": "Memória", "gpu": "GPU"}
CINZA = "#7F8C8D"
EPOCA = pd.Timestamp("1970-01-01")
LARG = 6.1


def dt(dias):
    return pd.to_datetime(EPOCA + pd.to_timedelta(np.asarray(dias, dtype=float), unit="D"))


def arr(x):
    return np.array([np.nan if v is None else v for v in x], dtype=float)


def salvar(fig, pasta, nome):
    caminho = Path(pasta) / f"{nome}.png"
    fig.savefig(caminho, dpi=220, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    return str(caminho)


def _anos(ax):
    ax.xaxis.set_major_locator(mdates.YearLocator(2))
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%Y"))


def series(R, pasta):
    fig, ax = plt.subplots(figsize=(LARG, 3.3))
    for k in ("mem", "gpu"):
        d = R["idx"][k]
        ax.plot(dt(d["t"]), d["v"], color=COR[k], lw=1.4, label=f"Índice {NOME[k]}")
    ax.set_yscale("log")
    ax.axvline(dt([R["fimModelo"]])[0], color=CINZA, ls=":", lw=1)
    ax.axvspan(dt([R["fimModelo"]])[0], dt([R["idx"]["mem"]["t"][-1]])[0] + pd.Timedelta(days=20), color="#BDC3C7", alpha=.35, lw=0, label="Validação (2026)")
    lanc = M.LANCAMENTOS["data"]
    ax.plot(lanc, [112] * len(lanc), "v", color="#B8860B", ms=4.5, label="Lançamentos de IA (Tabela 3)")
    ax.axvline(pd.Timestamp("2022-11-30"), color="#B8860B", ls="--", lw=.9)
    ax.text(pd.Timestamp("2022-11-30") - pd.Timedelta(days=40), 14000, "ChatGPT", ha="right", va="center", fontsize=7, color="#B8860B")
    ax.set_ylabel("Índice (base 100, escala log)")
    _anos(ax)
    ax.legend(loc="upper left", frameon=False)
    return salvar(fig, pasta, "series")


def retornos(R, pasta):
    c = {k: arr(R["idx"][k]["estac"]["C"]) for k in ("mem", "gpu")}
    fig, axs = plt.subplots(1, 3, figsize=(LARG, 2.15))
    for ax, k in zip(axs[:2], ("mem", "gpu")):
        ax.hist(c[k], bins=22, color=COR[k], alpha=.85, edgecolor="white", lw=.4)
        ax.axvline(0, color="k", lw=.7)
        ax.set_title(f"Retorno mensal: {NOME[k]}")
        ax.set_xlabel("%")
        ax.set_ylabel("Frequência" if k == "mem" else "")
    ax = axs[2]
    ax.scatter(c["mem"], c["gpu"], s=9, color="#555", alpha=.7)
    b, a = np.polyfit(c["mem"], c["gpu"], 1)
    xs = np.linspace(c["mem"].min(), c["mem"].max(), 20)
    ax.plot(xs, a + b * xs, color="#B8860B", lw=1.2)
    ax.set_title(f"Dispersão (ρ = {np.corrcoef(c['mem'], c['gpu'])[0, 1]:.2f})".replace(".", ","))
    ax.set_xlabel("Memória (%)")
    ax.set_ylabel("GPU (%)")
    fig.tight_layout()
    return salvar(fig, pasta, "retornos")


def decomposicao(R, pasta):
    fig, axs = plt.subplots(4, 2, figsize=(LARG, 5.0), sharex=True)
    for j, k in enumerate(("mem", "gpu")):
        s = R["idx"][k]["saz"]
        t = dt(s["t"])
        for i, (rot, ch) in enumerate((("Série (log)", "obs"), ("Tendência", "tend"), ("Sazonalidade", "saz"), ("Resíduo", "res"))):
            axs[i, j].plot(t, arr(s[ch]), color=COR[k], lw=1.1)
            if i == 3:
                axs[i, j].axhline(0, color="k", lw=.5)
            if j == 0:
                axs[i, j].set_ylabel(rot)
        axs[0, j].set_title(f"Índice {NOME[k]}")
        _anos(axs[3, j])
    fig.tight_layout()
    return salvar(fig, pasta, "decomposicao")


def grafica(R, pasta):
    fig, axs = plt.subplots(1, 2, figsize=(LARG, 2.6))
    for ax, k in zip(axs, ("mem", "gpu")):
        e = R["idx"][k]["estac"]
        t = dt(e["t"])
        ax.plot(t, e["A"], color=COR[k], lw=1.2, label="Índice (log)")
        ax.plot(t, arr(e["mm"]), color="#B8860B", lw=1.8, label="Média móvel de 12 meses")
        ax.plot(t, e["reta"], color="k", lw=.9, ls="--", label="Reta de tendência")
        ax.set_title(f"Índice {NOME[k]}")
        _anos(ax)
        if k == "mem":
            ax.set_ylabel("log do índice")
            ax.legend(loc="upper left", frameon=False)
    fig.tight_layout()
    return salvar(fig, pasta, "grafica")


def _barras_corr(ax, vals, hw, cor, titulo, lags=None):
    vals = arr(vals)
    x = np.arange(1, len(vals) + 1)
    hw = np.full(len(vals), hw) if np.isscalar(hw) else arr(hw)
    fora = np.abs(vals) > hw
    ax.bar(x, vals, color=np.where(fora, "#C0392B", "#2E5C8A"), width=.65)
    ax.fill_between(x, -hw, hw, color="#7F8C8D", alpha=.22, lw=0)
    ax.axhline(0, color="k", lw=.6)
    ax.set_title(titulo)
    ax.set_xlim(0, len(vals) + 1)


def correlogramas(R, k, pasta):
    e = R["idx"][k]["estac"]
    fig, axs = plt.subplots(2, 2, figsize=(LARG, 3.5))
    _barras_corr(axs[0, 0], e["cA"]["acf"], e["cA"]["bacf"], COR[k], "ACF: índice em nível (log)")
    _barras_corr(axs[0, 1], e["cA"]["pacf"], e["cA"]["bpacf"], COR[k], "PACF: índice em nível (log)")
    _barras_corr(axs[1, 0], e["cC"]["acf"], e["cC"]["bacf"], COR[k], "ACF: retorno mensal")
    _barras_corr(axs[1, 1], e["cC"]["pacf"], e["cC"]["bpacf"], COR[k], "PACF: retorno mensal")
    for ax in axs[1]:
        ax.set_xlabel("Defasagem (meses)")
    fig.tight_layout()
    return salvar(fig, pasta, f"correlograma_{k}")


def transformacoes(R, pasta):
    fig, axs = plt.subplots(3, 2, figsize=(LARG, 4.9), sharex="col")
    for j, k in enumerate(("mem", "gpu")):
        d = R["idx"][k]
        e = d["estac"]
        axs[0, j].plot(dt(d["t"][:len(e["t"])]), d["v"][:len(e["t"])], color=COR[k], lw=1.1)
        axs[0, j].set_yscale("log")
        axs[0, j].set_title(f"Índice {NOME[k]}")
        axs[1, j].plot(dt(e["tc"]), e["C"], color=CINZA, lw=.9)
        axs[1, j].axhline(0, color="k", lw=.6)
        axs[2, j].plot(dt(e["t"]), e["B"], color="#1E8449", lw=1.1)
        axs[2, j].axhline(0, color="k", lw=.6)
        _anos(axs[2, j])
    axs[0, 0].set_ylabel("Original\n(base 100, escala log)")
    axs[1, 0].set_ylabel("Diferença estacionária\n(retorno mensal, %)")
    axs[2, 0].set_ylabel("Tendência estacionária\n(desvio da reta, log)")
    fig.tight_layout()
    return salvar(fig, pasta, "transformacoes")


def cointegracao(R, pasta):
    c = R["coint"]
    t = dt(c["t"])
    fig, axs = plt.subplots(1, 2, figsize=(LARG, 2.6))
    axs[0].plot(t, c["m"], color=COR["mem"], lw=1.2, label="Memória")
    axs[0].plot(t, c["g"], color=COR["gpu"], lw=1.2, label="GPU")
    axs[0].fill_between(t, c["m"], c["g"], color="#B8860B", alpha=.15, lw=0)
    axs[0].set_title("Logs relativos ao início")
    axs[0].legend(frameon=False)
    axs[1].plot(t, c["spread"], color="#B8860B", lw=1.2)
    axs[1].axhline(0, color="k", lw=.6)
    axs[1].set_title("Resíduo da regressão (Memória sobre GPU)")
    for ax in axs:
        _anos(ax)
    fig.tight_layout()
    return salvar(fig, pasta, "cointegracao")


def ciclos(R, pasta):
    fig, axs = plt.subplots(2, 2, figsize=(LARG, 4.4))
    for j, k in enumerate(("mem", "gpu")):
        c = R["idx"][k]["ciclos"]
        ax = axs[0, j]
        ax.plot(dt(c["t"]), c["s"], color=COR[k], lw=1.2)
        ax.axhline(0, color="k", lw=.6)
        ax.plot(dt(c["picos"]), c["pv"], "o", color="#C0392B", ms=4.5, label="Picos")
        ax.plot(dt(c["vales"]), c["vv"], "o", color="#2471A3", ms=4.5, label="Vales")
        ax.set_title(f"Série sem tendência: {NOME[k]}")
        ax.legend(frameon=False, loc="upper left")
        _anos(ax)
        ax2 = axs[1, j]
        _barras_corr(ax2, c["acf"], c["bacf"], COR[k], f"ACF da série sem tendência: {NOME[k]}")
        ax2.set_xlabel("Defasagem (meses)")
    fig.tight_layout()
    return salvar(fig, pasta, "ciclos")


def residuos(R, pasta):
    fig, axs = plt.subplots(1, 2, figsize=(LARG, 2.4))
    for ax, k in zip(axs, ("mem", "gpu")):
        a = R["idx"][k]["arima"]
        _barras_corr(ax, a["acfres"], a["bacfres"], COR[k], f"ACF dos resíduos do {a['desc']}: {NOME[k]}")
        ax.set_xlabel("Defasagem (meses)")
    fig.tight_layout()
    return salvar(fig, pasta, "residuos")


def era(R, pasta):
    fig, axs = plt.subplots(2, 1, figsize=(LARG, 4.0), sharex=True)
    for ax, k in zip(axs, ("mem", "gpu")):
        a = R["idx"][k]["arimax"]
        t = dt(a["tr"])
        r = arr(a["r"])
        ax.bar(t, r, width=20, color=np.where(r > 0, "#1E8449", "#C0392B"), alpha=.65)
        ini = t[a["n"] - a["nEra"]] - pd.Timedelta(days=15)
        ax.axvspan(ini, t[-1] + pd.Timedelta(days=15), color="#B8860B", alpha=.10, lw=0, label="Era da IA (desde 12/2022)")
        ax.hlines(a["mAntes"], t[0], ini, color="k", lw=2, label=f"Média antes: {a['mAntes']:.2f}%/mês".replace(".", ","))
        ax.hlines(a["mDepois"], ini, t[-1], color="#B8860B", lw=2.4, label=f"Média na era da IA: {a['mDepois']:.2f}%/mês".replace(".", ","))
        ax.axhline(0, color=CINZA, lw=.6)
        ax.set_title(f"Retorno mensal: índice {NOME[k]}")
        ax.set_ylabel("%")
        ax.legend(loc="upper left", frameon=False, ncol=1)
    _anos(axs[1])
    fig.tight_layout()
    return salvar(fig, pasta, "era")


def garch(R, pasta):
    fig, axs = plt.subplots(1, 2, figsize=(LARG, 2.6))
    for ax, k in zip(axs, ("mem", "gpu")):
        g = R["idx"][k]["garch"]
        t = dt(g["tv"])
        ax.plot(t, g["absr"], color="#BDC3C7", lw=.9, label="|retorno| mensal")
        ax.plot(t, g["vol"], color=COR[k], lw=1.6, label="Volatilidade estimada (GARCH)")
        ax.set_title(f"Volatilidade mensal: {NOME[k]}")
        ax.set_ylabel("%" if k == "mem" else "")
        ax.legend(frameon=False, loc="upper left")
        _anos(ax)
    fig.tight_layout()
    return salvar(fig, pasta, "garch")


def previsao(R, pasta):
    datas = dt([R["fimModelo"]] + R["datasPrev"])
    fig, axs = plt.subplots(1, 2, figsize=(LARG, 3.3))
    for ax, k in zip(axs, ("mem", "gpu")):
        d = R["idx"][k]
        p = d["prev"]
        u = p["ultimo"]
        m = p["modelos"][d["melhor"]]
        junta = lambda a: [u] + list(a)
        ax.plot(dt(p["ht"]), p["hv"], color="k", lw=1.3, label="Histórico (estimação)")
        ax.fill_between(datas, junta(m["lo95"]), junta(m["hi95"]), color=COR[k], alpha=.15, lw=0, label="Intervalo de 95%")
        ax.fill_between(datas, junta(m["lo80"]), junta(m["hi80"]), color=COR[k], alpha=.30, lw=0, label="Intervalo de 80%")
        ax.plot(datas, junta(m["med"]), color=COR[k], lw=1.8, ls="--", label=f"Mediana ({d['melhor'].upper()})")
        for f, ls, c in (("arima", ":", "#7F8C8D"), ("arimax", "-.", "#B8860B"), ("garch", ":", "#2C3E50")):
            if f != d["melhor"]:
                ax.plot(datas, junta(p["modelos"][f]["med"]), color=c, lw=1, ls=ls, label=f"Mediana ({f.upper()})")
        ax.plot(dt(p["rt"]), p["rv"], "o-", color="k", ms=3, lw=.8, mfc="white", label="Realizado em 2026")
        ax.set_yscale("log")
        ax.set_title(f"Índice {NOME[k]}")
        ax.set_ylabel("Índice (base 100, escala log)" if k == "mem" else "")
        ax.set_xlim(pd.Timestamp("2023-06-30"), pd.Timestamp("2027-01-31"))
        ax.xaxis.set_major_locator(mdates.YearLocator())
        ax.xaxis.set_major_formatter(mdates.DateFormatter("%Y"))
    axs[0].legend(loc="upper left", frameon=False, fontsize=6.3)
    fig.tight_layout()
    return salvar(fig, pasta, "previsao")


def todas(R, pasta):
    Path(pasta).mkdir(parents=True, exist_ok=True)
    return {"series": series(R, pasta), "retornos": retornos(R, pasta), "decomposicao": decomposicao(R, pasta), "grafica": grafica(R, pasta),
            "correl_mem": correlogramas(R, "mem", pasta), "correl_gpu": correlogramas(R, "gpu", pasta), "transformacoes": transformacoes(R, pasta),
            "cointegracao": cointegracao(R, pasta), "ciclos": ciclos(R, pasta), "residuos": residuos(R, pasta), "era": era(R, pasta), "garch": garch(R, pasta),
            "previsao": previsao(R, pasta)}

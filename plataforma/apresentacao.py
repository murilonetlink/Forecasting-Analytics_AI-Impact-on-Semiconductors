"""Gera a apresentação "A Placa": um único arquivo HTML, offline, com os dados e os resultados do projeto.

Os resultados vêm de plataforma.modelagem, que repete o método do notebook de modelagem (série mensal, ARIMA, ARIMAX com a era da IA e GARCH).
Uso:
    python -m plataforma.apresentacao
"""
import json
import warnings
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from plataforma import dados, modelagem

RAIZ = Path(__file__).resolve().parent.parent
DIR_FONTES = RAIZ / "apresentacao"
SAIDA = DIR_FONTES / "placa.html"

MEM, GPU = "Índice Memória", "Índice GPU"
INDICES = {"mem": MEM, "gpu": GPU}
EQUIPE = ["Felipe Niehues Garcia", "Murilo Costa da Silva", "Bruno Henrique da Silva Rossetim"]
MARCO = pd.Timestamp("2022-11-30")
JOGO = ["ChatGPT (GPT-3.5)", "GPT-4", "Llama 2", "GPT-4o", "DeepSeek-R1", "GPT-5"]   # rodadas do jogo da plateia (H3)
EPOCA = pd.Timestamp("1970-01-01")


def _dias(ts):
    return (pd.Timestamp(ts) - EPOCA).days


def _empresas(painel):
    """Uma linha semanal por empresa, base 100, só para as miniaturas da seção de dados."""
    saida = []
    for nome, grupo in ((MEM, "mem"), (GPU, "gpu")):
        for tk in dados.GRUPOS_INDICE[nome]:
            sem = painel[dados.rotulo(tk)].dropna().resample("W").last().dropna()
            saida.append({"tk": tk.split(".")[0], "nome": dados.CATALOGO[tk][0], "g": grupo, "t0": _dias(sem.index[0]),
                          "v": np.round(sem / sem.iloc[0] * 100, 1).tolist()})
    return saida


def montar_dados():
    painel, _ = dados.carregar()
    diario = pd.DataFrame({k: painel[nome].dropna() for k, nome in INDICES.items()})
    print("  modelando (série mensal, ARIMA, ARIMAX, GARCH)...", flush=True)
    R = modelagem.calcular(diario)
    for k, nome in INDICES.items():
        R["idx"][k]["nome"] = nome
    rodadas = {r["nome"]: r for r in R.pop("rodadas")}
    return {"gerado": date.today().isoformat(), "equipe": EQUIPE, "marco": _dias(MARCO), "horizonte": modelagem.HORIZONTE,
            "eventos": [{"t": _dias(l.data), "e": l.modelo, "emp": l.empresa} for l in modelagem.LANCAMENTOS.itertuples()],
            "jogo": [rodadas[n] for n in JOGO], "empresas": _empresas(painel), **R}


def _json(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), default=lambda o: o.item() if hasattr(o, "item") else str(o)).replace("</", "<\\/")


def gerar(destino=SAIDA, rapido=False):
    """`rapido` reaproveita os dados da última geração (só remonta o HTML, útil ao mexer no visual)."""
    warnings.filterwarnings("ignore")
    cache = DIR_FONTES / ".dados.json"
    if rapido and cache.exists():
        dados_js = cache.read_text(encoding="utf-8")
    else:
        print("Calculando os dados da apresentação...", flush=True)
        dados_js = _json(montar_dados())
        cache.write_text(dados_js, encoding="utf-8")
    css = (DIR_FONTES / "estilo.css").read_text(encoding="utf-8")
    js = "\n".join((DIR_FONTES / f).read_text(encoding="utf-8") for f in ("graficos.js", "placa.js", "zonas1.js", "zonas2.js", "iniciar.js"))
    html = (DIR_FONTES / "index.html").read_text(encoding="utf-8")
    html = html.replace("/*@CSS@*/", css).replace("/*@DADOS@*/", dados_js).replace("/*@JS@*/", js)
    destino.write_text(html, encoding="utf-8")
    print(f"salvo em {destino} ({destino.stat().st_size / 1e6:.2f} MB)")
    return destino


if __name__ == "__main__":
    import sys
    gerar(rapido="--rapido" in sys.argv)

"""Rota /palco: a apresentação "A Placa" (um único HTML) embutida, com o arquivo para baixar e apresentar offline."""
import streamlit as st

from plataforma import apresentacao, visual
from plataforma.visual import md


@st.cache_data(show_spinner=False)
def _html(mtime):
    return apresentacao.SAIDA.read_text(encoding="utf-8")


def render(ctx):
    visual.aplicar_tema_palco()
    md("<style>.stMainBlockContainer{max-width:100%!important;padding:.5rem 1rem 0}</style>")
    arq = apresentacao.SAIDA
    if not arq.exists():
        st.error("A apresentação ainda não foi gerada. Rode `python -m plataforma.apresentacao` e recarregue esta página.")
        return
    html = _html(arq.stat().st_mtime_ns)
    topo, baixar, sair = st.columns([6, 2, 1.2])
    topo.markdown('<div class="ref">PALCO · para apresentar, baixe o arquivo e abra no navegador: funciona offline, com janela do apresentador (tecla P). '
                  'Setas avançam e voltam, M abre o mapa, / busca qualquer parte.</div>', unsafe_allow_html=True)
    baixar.download_button("Baixar a apresentação (HTML)", html, file_name="a-placa.html", mime="text/html", width="stretch",
                           help="Um único arquivo, com todos os dados. Abre com duplo clique, sem internet e sem este app.")
    if "inicio" in ctx.paginas and sair.button("Sair do palco", key="palco_sair", width="stretch", help="Volta para a página inicial."):
        st.switch_page(ctx.paginas["inicio"])
    st.iframe(html, height=900)

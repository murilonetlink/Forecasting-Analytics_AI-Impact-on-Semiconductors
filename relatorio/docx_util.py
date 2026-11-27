"""Ferramentas para montar o relatório sobre o template do professor: parágrafos, tabelas, equações, figuras e notas de rodapé.

Marcação de texto aceita nos parágrafos: [b]negrito[/b], [i]itálico[/i], [sub]índice[/sub] e [sup]expoente[/sup].
Marcação de equação: _{} e ^{} para índices e expoentes, "texto" para texto reto, √{} para raiz e §{numerador|denominador} para fração.
"""
import copy
import re

from docx import Document
from docx.oxml import parse_xml
from docx.shared import Inches
from docx.text.paragraph import Paragraph

NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
NS_M = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"'
NS_R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
FONTE = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>'
LARGURA_TEXTO = 8838  # largura útil da página do template, em twips (21,59 cm - 2 x 3 cm)


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _rpr(b=False, i=False, sub=False, sup=False, sz=24, caps=False):
    return (FONTE + ("<w:b/>" if b else "") + ("<w:i/>" if i else "") + ("<w:caps/>" if caps else "") + f'<w:sz w:val="{sz}"/><w:szCs w:val="{sz}"/>'
            + ('<w:vertAlign w:val="subscript"/>' if sub else "") + ('<w:vertAlign w:val="superscript"/>' if sup else "") + '<w:lang w:val="pt-BR"/>')


def runs(texto, b=False, i=False, sz=24, caps=False):
    """Converte o texto com marcação em uma sequência de <w:r>."""
    estado = {"b": b, "i": i, "sub": False, "sup": False}
    saida = []
    for parte in re.split(r"(\[/?(?:b|i|sub|sup)\])", texto):
        m = re.fullmatch(r"\[(/?)(b|i|sub|sup)\]", parte)
        if m:
            estado[m.group(2)] = m.group(1) == ""
            continue
        if parte:
            saida.append(f'<w:r><w:rPr>{_rpr(estado["b"], estado["i"], estado["sub"], estado["sup"], sz, caps)}</w:rPr><w:t xml:space="preserve">{esc(parte)}</w:t></w:r>')
    return "".join(saida)


def paragrafo(texto="", jc="both", first=0, left=0, hanging=0, before=0, after=120, line=276, keep_next=False, keep_lines=False, page_break_before=False,
              b=False, i=False, sz=24, style=None, num=None, caps=False, extra_runs=""):
    ppr = ""
    if style:
        ppr += f'<w:pStyle w:val="{style}"/>'
    if keep_next:
        ppr += "<w:keepNext/>"
    if keep_lines:
        ppr += "<w:keepLines/>"
    if page_break_before:
        ppr += "<w:pageBreakBefore/>"
    if num is not None:
        ppr += f'<w:numPr><w:ilvl w:val="0"/><w:numId w:val="{num}"/></w:numPr>'
    ppr += f'<w:spacing w:before="{before}" w:after="{after}" w:line="{line}" w:lineRule="auto"/>'
    ind = f'<w:ind w:left="{left}"' + (f' w:hanging="{hanging}"' if hanging else "") + (f' w:firstLine="{first}"' if first else "") + "/>"
    ppr += ind + f'<w:jc w:val="{jc}"/>'
    return parse_xml(f"<w:p {NS_W}><w:pPr>{ppr}</w:pPr>{runs(texto, b, i, sz, caps)}{extra_runs}</w:p>")


# ----------------------------------------------------------------------------------------------- equações
def _mrun(txt, reto=False):
    sty = '<m:rPr><m:sty m:val="p"/></m:rPr>' if reto else ""
    return f'<m:r>{sty}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">{esc(txt)}</m:t></m:r>'


def _seq(s, i, parar=""):
    saida = []
    while i < len(s) and s[i] not in parar:
        c = s[i]
        if c == '"':
            j = s.index('"', i + 1)
            base = _mrun(s[i + 1:j], reto=True)
            i = j + 1
        elif c == "{":
            base, i = _seq(s, i + 1, "}")
            i += 1
        elif c == "√" and s[i + 1] == "{":
            dentro, i = _seq(s, i + 2, "}")
            i += 1
            base = f'<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>{dentro}</m:e></m:rad>'
        elif c == "§" and s[i + 1] == "{":
            num, i = _seq(s, i + 2, "|")
            den, i = _seq(s, i + 1, "}")
            i += 1
            base = f"<m:f><m:num>{num}</m:num><m:den>{den}</m:den></m:f>"
        else:
            base = _mrun(c)
            i += 1
        sub = sup = None
        while i < len(s) and s[i] in "_^":
            tipo = s[i]
            i += 1
            if s[i] == "{":
                arg, i = _seq(s, i + 1, "}")
                i += 1
            else:
                arg = _mrun(s[i])
                i += 1
            if tipo == "_":
                sub = arg
            else:
                sup = arg
        if sub is not None and sup is not None:
            base = f"<m:sSubSup><m:e>{base}</m:e><m:sub>{sub}</m:sub><m:sup>{sup}</m:sup></m:sSubSup>"
        elif sub is not None:
            base = f"<m:sSub><m:e>{base}</m:e><m:sub>{sub}</m:sub></m:sSub>"
        elif sup is not None:
            base = f"<m:sSup><m:e>{base}</m:e><m:sup>{sup}</m:sup></m:sSup>"
        saida.append(base)
    return "".join(saida), i


def equacao(expr):
    corpo, _ = _seq(expr, 0)
    return parse_xml(f'<w:p {NS_W} {NS_M}><w:pPr><w:keepLines/><w:spacing w:before="120" w:after="160" w:line="276" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>'
                     f"<m:oMathPara><m:oMath>{corpo}</m:oMath></m:oMathPara></w:p>")


# ----------------------------------------------------------------------------------------------- tabelas
def tabela(cabecalho, linhas, larguras, alinh=None, regras=(), negrito_linhas=(), sz=20, destaque=()):
    """Tabela de três linhas, como a do template. `regras`: índices de linha (de `linhas`) que recebem um filete acima.
    `destaque`: pares (linha, coluna) em negrito."""
    n = len(cabecalho)
    alinh = alinh or ["l"] + ["c"] * (n - 1)
    jc = {"l": "left", "c": "center", "r": "right"}
    total = sum(larguras)

    def celula(txt, j, largura, topo=False, base=False, b=False):
        bordas = ("<w:top " + ('w:val="single" w:sz="6" w:space="0" w:color="auto"/>' if topo else 'w:val="nil"/>')
                  + "<w:left w:val=\"nil\"/><w:bottom " + ('w:val="single" w:sz="6" w:space="0" w:color="auto"/>' if base else 'w:val="nil"/>') + "<w:right w:val=\"nil\"/>")
        ppr = f'<w:pPr><w:keepNext/><w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="{jc[alinh[j]]}"/></w:pPr>'
        return f'<w:tc><w:tcPr><w:tcW w:w="{largura}" w:type="dxa"/><w:tcBorders>{bordas}</w:tcBorders><w:vAlign w:val="center"/></w:tcPr><w:p>{ppr}{runs(txt, b=b, sz=sz)}</w:p></w:tc>'

    def linha(cels, topo=False, base=False, b=False, cab=False, destaques=()):
        trpr = "<w:trPr><w:cantSplit/>" + ("<w:tblHeader/>" if cab else "") + "</w:trPr>"
        return "<w:tr>" + trpr + "".join(celula(c, j, larguras[j], topo, base, b or (j in destaques)) for j, c in enumerate(cels)) + "</w:tr>"

    xml = [f'<w:tbl {NS_W}><w:tblPr><w:tblW w:w="{total}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>'
           '<w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0000"/></w:tblPr>'
           "<w:tblGrid>" + "".join(f'<w:gridCol w:w="{w}"/>' for w in larguras) + "</w:tblGrid>"]
    xml.append(linha(cabecalho, topo=True, base=True, b=True, cab=True))
    for k, l in enumerate(linhas):
        ult = k == len(linhas) - 1
        xml.append(linha(l, topo=k in regras, base=ult, b=k in negrito_linhas, destaques=[c for (r, c) in destaque if r == k]))
    xml.append("</w:tbl>")
    return parse_xml("".join(xml))


# ----------------------------------------------------------------------------------------------- documento
class Relatorio:
    def __init__(self, template):
        self.doc = Document(template)
        self.corpo = self.doc.element.body
        filhos = list(self.corpo)
        self.sect = filhos[-1]
        self.proto = {k: copy.deepcopy(filhos[i]) for k, i in {"autor": 5, "prof": 7, "figura": 34}.items()}
        for f in filhos[:-1]:
            self.corpo.remove(f)
        self.fig = self.tab = 0

    def add(self, el):
        self.sect.addprevious(el)
        return el

    # blocos do cabeçalho -------------------------------------------------------------------------
    def titulo(self, texto):
        self.add(paragrafo(texto, jc="center", after=240, b=True, caps=True, line=240))

    def autor(self, nome, nota, professor=False):
        el = copy.deepcopy(self.proto["prof" if professor else "autor"])
        ts = el.xpath(".//w:t")
        ts[0].text = nome
        el.xpath(".//w:footnoteReference")[0].set("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}id", str(nota))
        self.add(el)

    def vazio(self, n=1):
        for _ in range(n):
            self.add(paragrafo("", after=0, line=240))

    # texto ----------------------------------------------------------------------------------------
    def h1(self, texto, quebra=False):
        self.add(paragrafo(texto, jc="left", first=0, left=426, hanging=426, before=360, after=120, line=240, keep_next=True, b=True, num=30, style="Ttulo3",
                           page_break_before=quebra))

    def h2(self, texto):
        self.add(paragrafo(texto, jc="left", before=240, after=100, line=240, keep_next=True, b=True))

    def h3(self, texto):
        self.add(paragrafo(texto, jc="left", before=160, after=80, line=240, keep_next=True, b=True, i=True))

    def p(self, texto, **kw):
        kw.setdefault("first", 851)
        self.add(paragrafo(texto, **kw))

    def eq(self, expr):
        self.add(equacao(expr))

    def referencia(self, texto):
        self.add(paragrafo(texto, jc="left", after=160, line=240))

    # figuras e tabelas ----------------------------------------------------------------------------
    def legenda(self, rotulo, numero, titulo):
        self.add(paragrafo(f"[b]{rotulo} {numero}:[/b] {titulo}", jc="left", before=200, after=80, line=240, keep_next=True))

    def fonte(self, texto):
        self.add(paragrafo(texto, jc="left", before=60, after=240, line=240, sz=20))

    def figura(self, caminho, titulo, fonte, largura=6.1):
        self.fig += 1
        self.legenda("Figura", self.fig, titulo)
        el = paragrafo("", jc="center", after=0, line=240, keep_next=True)
        self.add(el)
        Paragraph(el, self.doc._body).add_run().add_picture(caminho, width=Inches(largura))
        self.fonte(fonte)

    def figura_template(self, titulo, fonte):
        """Reaproveita o diagrama do CRISP-DM que veio no template."""
        self.fig += 1
        self.legenda("Figura", self.fig, titulo)
        el = copy.deepcopy(self.proto["figura"])
        ppr = el.xpath("./w:pPr")[0]
        for filho in list(ppr):
            ppr.remove(filho)
        ppr.append(parse_xml(f'<w:keepNext {NS_W}/>'))
        ppr.append(parse_xml(f'<w:spacing {NS_W} w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>'))
        ppr.append(parse_xml(f'<w:jc {NS_W} w:val="center"/>'))
        self.add(el)
        self.fonte(fonte)

    def tabela(self, titulo, fonte, cabecalho, linhas, larguras, **kw):
        self.tab += 1
        self.legenda("Tabela", self.tab, titulo)
        self.add(tabela(cabecalho, linhas, larguras, **kw))
        self.fonte(fonte)

    # acabamento -----------------------------------------------------------------------------------
    def rodape_com_pagina(self):
        sec = self.doc.sections[0]
        p = sec.footer.paragraphs[0]._p
        for filho in list(p):
            p.remove(filho)
        p.append(parse_xml(f'<w:pPr {NS_W}><w:jc w:val="center"/></w:pPr>'))
        rpr = f"<w:rPr>{_rpr(sz=20)}</w:rPr>"
        for parte in ('<w:fldChar w:fldCharType="begin"/>', '<w:instrText xml:space="preserve"> PAGE </w:instrText>', '<w:fldChar w:fldCharType="separate"/>', "<w:t>1</w:t>",
                      '<w:fldChar w:fldCharType="end"/>'):
            p.append(parse_xml(f"<w:r {NS_W}>{rpr}{parte}</w:r>"))

    def notas_de_rodape(self, autores, professor):
        """Reescreve as notas do template: ids 1, 2 e 4 para os autores e 3 para o orientador."""
        parte = next(r.target_part for r in self.doc.part.rels.values() if r.reltype.endswith("/footnotes"))
        raiz = parse_xml(parte.blob)
        W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

        def nota(i, texto):
            return parse_xml(f'<w:footnote {NS_W} w:id="{i}"><w:p><w:pPr><w:pStyle w:val="Textodenotaderodap"/><w:jc w:val="both"/></w:pPr>'
                             f'<w:r><w:rPr><w:rStyle w:val="Refdenotaderodap"/>{FONTE}</w:rPr><w:footnoteRef/></w:r>'
                             f'<w:r><w:rPr>{FONTE}</w:rPr><w:t xml:space="preserve"> {esc(texto)}</w:t></w:r></w:p></w:footnote>')
        for f in list(raiz):
            if f.get(W + "id") in {"1", "2", "3", "4"}:
                raiz.remove(f)
        for i, texto in zip((1, 2, 4), autores):
            raiz.append(nota(i, texto))
        raiz.append(nota(3, professor))
        from lxml import etree
        parte._blob = etree.tostring(raiz, xml_declaration=True, encoding="UTF-8", standalone=True)

    def salvar(self, caminho, titulo, autor):
        self.doc.core_properties.title = titulo
        self.doc.core_properties.author = autor
        self.doc.save(caminho)

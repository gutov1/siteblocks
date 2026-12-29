"""Оформление документов по ГОСТ 7.32-2017 на python-docx (используется для пояснительного документа)."""
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.section import WD_SECTION, WD_ORIENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

FONT = "Times New Roman"
MONO = "Courier New"
BLACK = RGBColor(0, 0, 0)
C = WD_ALIGN_PARAGRAPH.CENTER
L = WD_ALIGN_PARAGRAPH.LEFT


def _fix_style_font(style, size=14, bold=None, font=FONT):
    style.font.name = font
    style.font.size = Pt(size)
    style.font.color.rgb = BLACK
    if bold is not None:
        style.font.bold = bold
    style.font.italic = False
    rpr = style.element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts"); rpr.insert(0, rfonts)
    for a in list(rfonts.attrib):
        del rfonts.attrib[a]
    for a in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(a), font)
    col = rpr.find(qn("w:color"))
    if col is not None:
        for a in ("w:themeColor", "w:themeShade", "w:themeTint"):
            if col.get(qn(a)) is not None:
                del col.attrib[qn(a)]


def _field(run, instr, placeholder="1"):
    f1 = OxmlElement("w:fldChar"); f1.set(qn("w:fldCharType"), "begin")
    it = OxmlElement("w:instrText"); it.set(qn("xml:space"), "preserve"); it.text = instr
    f2 = OxmlElement("w:fldChar"); f2.set(qn("w:fldCharType"), "separate")
    t = OxmlElement("w:t"); t.text = placeholder
    f3 = OxmlElement("w:fldChar"); f3.set(qn("w:fldCharType"), "end")
    for e in (f1, it, f2, t, f3):
        run._r.append(e)


def _set_margins(sec):
    sec.left_margin, sec.right_margin = Cm(3), Cm(1.5)
    sec.top_margin, sec.bottom_margin = Cm(2), Cm(2)
    sec.footer_distance = Cm(1.25)


class Report:
    def __init__(self):
        self.doc = doc = Document()
        sec = doc.sections[0]
        sec.page_width, sec.page_height = Cm(21), Cm(29.7)
        _set_margins(sec)
        sec.different_first_page_header_footer = True
        normal = doc.styles["Normal"]
        _fix_style_font(normal, 14)
        pf = normal.paragraph_format
        pf.line_spacing = 1.5
        pf.space_before = Pt(0); pf.space_after = Pt(0)
        pf.first_line_indent = Cm(1.25)
        pf.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        pf.widow_control = True
        rpr = normal.element.get_or_add_rPr()
        lang = OxmlElement("w:lang"); lang.set(qn("w:val"), "ru-RU"); lang.set(qn("w:eastAsia"), "ru-RU")
        rpr.append(lang)
        for name, lvl in (("Heading 1", 0), ("Heading 2", 1), ("Heading 3", 2)):
            st = doc.styles[name]
            _fix_style_font(st, 14, bold=True)
            p = st.paragraph_format
            p.first_line_indent = Cm(1.25); p.left_indent = Cm(0)
            p.alignment = L; p.line_spacing = 1.5; p.keep_with_next = True
            p.space_before = Pt(0) if lvl == 0 else Pt(12)
            p.space_after = Pt(12) if lvl < 2 else Pt(6)
            p.page_break_before = (lvl == 0)
        fp = sec.footer.paragraphs[0]
        fp.alignment = C
        fp.paragraph_format.first_line_indent = Cm(0)
        r = fp.add_run(); r.font.size = Pt(12); r.font.name = FONT
        _field(r, "PAGE")
        self.tbl = 0
        self.fig = 0

    # ---------------------------------------------------------------- text
    def para(self, text="", bold=False, align=None, indent=True, size=None, space_after=None, keep=False, italic=False):
        p = self.doc.add_paragraph()
        if text:
            self._runs(p, text, bold=bold, italic=italic, size=size)
        if align is not None:
            p.alignment = align
        if not indent:
            p.paragraph_format.first_line_indent = Cm(0)
        if space_after is not None:
            p.paragraph_format.space_after = Pt(space_after)
        if keep:
            p.paragraph_format.keep_with_next = True
        return p

    @staticmethod
    def _runs(p, text, bold=False, italic=False, size=None):
        """Текст с `кодом` в обратных кавычках: фрагменты кода набираются моноширинным шрифтом."""
        parts = text.split("`")
        for i, part in enumerate(parts):
            if not part:
                continue
            r = p.add_run(part)
            r.bold = bold; r.italic = italic
            if size:
                r.font.size = Pt(size)
            if i % 2 == 1:
                r.font.name = MONO
                r._r.get_or_add_rPr().get_or_add_rFonts().set(qn("w:hAnsi"), MONO)
                r.font.size = Pt((size or 14) - 2)

    def rich(self, parts, indent=True):
        p = self.doc.add_paragraph()
        if not indent:
            p.paragraph_format.first_line_indent = Cm(0)
        for t, f in parts:
            self._runs(p, t, bold=(f == "b"), italic=(f == "i"))
        return p

    def dash(self, items, last_dot=True):
        for i, t in enumerate(items):
            end = "." if i == len(items) - 1 and last_dot else ";"
            self.para("– " + t + end)

    def numbered(self, items, style="paren"):
        for i, t in enumerate(items, 1):
            end = "." if i == len(items) else ";"
            self.para((f"{i}) " if style == "paren" else f"{i} ") + t + end)

    def code(self, text, size=10):
        """Листинг кода: моноширинный шрифт, одинарный интервал, без отступа, в рамке."""
        p = self.doc.add_paragraph()
        pf = p.paragraph_format
        pf.first_line_indent = Cm(0); pf.line_spacing = 1.0; pf.alignment = L
        pf.space_before = Pt(4); pf.space_after = Pt(8); pf.left_indent = Cm(0.5)
        pPr = p._p.get_or_add_pPr()
        bdr = OxmlElement("w:pBdr")
        for side in ("top", "left", "bottom", "right"):
            el = OxmlElement(f"w:{side}")
            el.set(qn("w:val"), "single"); el.set(qn("w:sz"), "4"); el.set(qn("w:space"), "4"); el.set(qn("w:color"), "808080")
            bdr.append(el)
        pPr.append(bdr)
        lines = text.strip("\n").split("\n")
        for i, line in enumerate(lines):
            r = p.add_run(line)
            r.font.name = MONO; r.font.size = Pt(size)
            r._r.get_or_add_rPr().get_or_add_rFonts().set(qn("w:hAnsi"), MONO)
            if i < len(lines) - 1:
                r.add_break()
        return p

    def h1(self, text):
        self.doc.add_heading(text, level=1)

    def h2(self, text):
        self.doc.add_heading(text, level=2)

    def h3(self, text):
        self.doc.add_heading(text, level=3)

    def struct_heading(self, text, page_break=True):
        h = self.doc.add_heading(text, level=1)
        h.alignment = C
        h.paragraph_format.first_line_indent = Cm(0)
        if not page_break:
            h.paragraph_format.page_break_before = False
        return h

    # ---------------------------------------------------------------- tables
    def table_caption(self, title):
        self.tbl += 1
        p = self.para(f"Таблица {self.tbl} – {title}", indent=False, align=L, keep=True)
        p.paragraph_format.space_before = Pt(6)
        return self.tbl

    @staticmethod
    def _borders(tbl):
        tblPr = tbl._tbl.tblPr
        b = OxmlElement("w:tblBorders")
        for e in ("top", "left", "bottom", "right", "insideH", "insideV"):
            el = OxmlElement(f"w:{e}")
            el.set(qn("w:val"), "single"); el.set(qn("w:sz"), "4"); el.set(qn("w:space"), "0")
            el.set(qn("w:color"), "000000")
            b.append(el)
        tblPr.append(b)

    def cell_text(self, cell, text, bold=False, align=L, size=12, italic=False):
        cell.text = ""
        for i, line in enumerate(text.split("\n")):
            p = cell.paragraphs[0] if i == 0 else cell.add_paragraph()
            pf = p.paragraph_format
            pf.first_line_indent = Cm(0); pf.line_spacing = 1.0
            pf.space_after = Pt(0); pf.alignment = align
            self._runs(p, line, bold=bold, italic=italic, size=size)
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP

    @staticmethod
    def fix_widths(t, widths):
        tblPr = t._tbl.tblPr
        for old in tblPr.findall(qn("w:tblW")) + tblPr.findall(qn("w:tblLayout")):
            tblPr.remove(old)
        tw = OxmlElement("w:tblW"); tw.set(qn("w:w"), str(int(sum(widths) * 567))); tw.set(qn("w:type"), "dxa")
        tblPr.append(tw)
        lay = OxmlElement("w:tblLayout"); lay.set(qn("w:type"), "fixed"); tblPr.append(lay)
        for i, gc in enumerate(t._tbl.tblGrid.findall(qn("w:gridCol"))):
            gc.set(qn("w:w"), str(int(widths[i] * 567)))
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Cm(w)

    def table(self, header, rows, widths, size=12, center_cols=(), bold_rows=(), spacer=True, can_split=False):
        t = self.doc.add_table(rows=1, cols=len(header))
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        t.autofit = False
        self._borders(t)
        for i, h in enumerate(header):
            self.cell_text(t.rows[0].cells[i], h, align=C, size=size)
        trPr = t.rows[0]._tr.get_or_add_trPr()
        th = OxmlElement("w:tblHeader"); th.set(qn("w:val"), "true"); trPr.append(th)
        for ri, row in enumerate(rows):
            cells = t.add_row().cells
            if len(row) == 1 and len(header) > 1:
                merged = cells[0].merge(cells[-1])
                self.cell_text(merged, row[0], italic=True, size=size)
                continue
            for i, v in enumerate(row):
                self.cell_text(cells[i], v, bold=(ri in bold_rows), align=C if i in center_cols else L, size=size)
        if not can_split:
            for row in t.rows:
                trPr = row._tr.get_or_add_trPr()
                cs = OxmlElement("w:cantSplit"); cs.set(qn("w:val"), "true"); trPr.append(cs)
        self.fix_widths(t, widths)
        if spacer:
            self.para("", indent=False).paragraph_format.line_spacing = 1.0
        return t

    # ---------------------------------------------------------------- figures
    def figure(self, path, width_cm, caption):
        self.fig += 1
        p = self.doc.add_paragraph()
        p.alignment = C
        pf = p.paragraph_format
        pf.first_line_indent = Cm(0); pf.keep_with_next = True; pf.line_spacing = 1.0
        pf.space_before = Pt(6)
        p.add_run().add_picture(path, width=Cm(width_cm))
        c = self.para(f"Рисунок {self.fig} – {caption}", indent=False, align=C, space_after=6)
        c.paragraph_format.space_before = Pt(6)
        return self.fig

    def new_section(self, landscape):
        sec = self.doc.add_section(WD_SECTION.NEW_PAGE)
        if landscape:
            sec.orientation = WD_ORIENT.LANDSCAPE
            sec.page_width, sec.page_height = Cm(29.7), Cm(21)
        else:
            sec.orientation = WD_ORIENT.PORTRAIT
            sec.page_width, sec.page_height = Cm(21), Cm(29.7)
        _set_margins(sec)
        sec.different_first_page_header_footer = False
        return sec

    def toc(self, levels="1-2"):
        p = self.para("СОДЕРЖАНИЕ", bold=True, align=C, indent=False, space_after=12)
        p.paragraph_format.page_break_before = True
        tp = self.doc.add_paragraph()
        tp.paragraph_format.first_line_indent = Cm(0)
        _field(tp.add_run(), f'TOC \\o "{levels}" \\h \\z \\u',
               "Для обновления содержания нажмите правой кнопкой мыши → «Обновить поле».")

    def save(self, path):
        self.doc.save(path)


def fix_toc_styles(path_in, path_out):
    """После того как Word пересобрал содержание: убрать отступ первой строки у локализованных стилей toc."""
    d = Document(path_in)
    for st in d.styles:
        n = st.name.lower()
        if n in ("toc 1", "toc 2", "toc 3"):
            pf = st.paragraph_format
            pf.first_line_indent = Cm(0)
            pf.left_indent = Cm({"1": 0, "2": 0.5, "3": 1.0}[n[-1]])
            pf.alignment = L; pf.line_spacing = 1.5; pf.space_after = Pt(0)
    d.save(path_out)

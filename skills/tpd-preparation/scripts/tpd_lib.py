"""Roll a prior-year TPD (.docx) forward. Edit content, then call finish()."""
import copy, re, subprocess
from lxml import etree
from docx import Document
from docx.opc.packuri import PackURI
from docx.opc.part import Part
from docx.shared import Pt, RGBColor, Emu
from docx.enum.text import WD_COLOR_INDEX
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph

FIG = re.compile(r'^\s*Figure\s*(\d+)\s*:\s*(.*)$', re.S)
UNNUMBERED = ('List of', 'Disclaimer', 'Appendix', 'Acceptance')

def el(tag, **a):
    x = OxmlElement(tag)
    for k, v in a.items(): x.set(qn('w:' + k), str(v))
    return x

def sname(p): return p.style.name if p.style is not None else ''

def listed(p):
    """True for a line in the list of figures, with or without the Word style."""
    return sname(p) == 'Table of Figures' or bool(re.search(r'\t\s*\d+\s*$', p.text) and FIG.match(p.text.strip()))

def has(e, *tags): return any(e.find('.//' + qn(t)) is not None for t in tags)

def strip(p):
    for c in list(p._p):
        if c.tag != qn('w:pPr'): p._p.remove(c)

def put(p, text, bold=None, size=9, italic=None):
    """[[text]] = yellow placeholder, **text** = bold."""
    for part in re.split(r'(\[\[.*?\]\]|\*\*.*?\*\*)', text):
        if not part: continue
        hl, b = part.startswith('[['), part.startswith('**')
        r = p.add_run('[' + part[2:-2] + ']' if hl else part[2:-2] if b else part)
        r.font.name = 'Arial'; r.font.size = Pt(size)
        if hl: r.font.highlight_color = WD_COLOR_INDEX.YELLOW
        if bold or b: r.bold = True
        if italic is not None: r.italic = italic

class TPD:
    def __init__(self, path, body, bullet, h2, h3, caption):
        """body..caption: indices of paragraphs whose formatting new text should copy.
        P and T are snapshots: their indices stay valid while you edit."""
        self.d = Document(path); self.b = self.d.element.body
        self.P, self.T = list(self.d.paragraphs), list(self.d.tables)
        self.t = {k: copy.deepcopy(self.P[i]._p) for k, i in
                  dict(body=body, bullet=bullet, h2=h2, h3=h3, cap=caption).items()}
        self.urls, self.idx, self.used, self.log = {}, {}, [], []
        for t in self.T:                      # floating tables overlap after .doc conversion
            y = t._tbl.tblPr.find(qn('w:tblpPr'))
            if y is not None: t._tbl.tblPr.remove(y)
    # ---- edit existing content
    def set(self, i, text, **k): strip(self.P[i]); put(self.P[i], self.cite(text), **k)
    def delete(self, a, b):
        """Delete paragraphs a..b AND every table between them."""
        x, e, L = self.P[a]._p, self.P[b]._p, []
        while x is not None:
            L.append(x)
            if x is e: break
            x = x.getnext()
        else: raise ValueError('paragraph b is not after a')
        for x in L:
            if has(x, 'w:sectPr'): raise ValueError('range holds a section break')
        for x in L: self.b.remove(x)
    def replace_table(self, i, new):
        self.T[i]._tbl.addprevious(new); self.b.remove(self.T[i]._tbl)
    def insert_after(self, i, blocks):
        a = self.P[i]._p
        for x in blocks: a.addnext(x); a = x
    # ---- new blocks: each returns a list, join them with +
    def _mk(self, kind, text, **k):
        e = copy.deepcopy(self.t[kind]); p = Paragraph(e, self.d._body)
        strip(p); put(p, self.cite(text), **k); return e
    def blank(self): return [self._mk('body', '')]
    def para(self, t): return [self._mk('body', t)] + self.blank()
    def bullets(self, L): return [self._mk('bullet', x) for x in L] + self.blank()
    def h2(self, t): return [self._mk('h2', t, size=10)] + self.blank()
    def h3(self, t): return [self._mk('h3', t, size=9)] + self.blank()
    def caption(self, n, t):
        """n: any unused number from 100 up. finish() renumbers all figures in order."""
        return [self._mk('cap', f'Figure {n}: {t}', size=8, bold=True, italic=False)] + self.blank()
    def table(self, rows, widths, num=(), bold=(), size=8.5, center=(), lines=None):
        """House table. widths in dxa (portrait total 8702); num: right-aligned columns;
        center: centred columns; bold: total or group rows, ruled above and below.
        lines: dotted lines between rows. Default: only when no column is numeric."""
        assert all(len(r) == len(widths) for r in rows), 'row length differs from widths'
        lines = not num if lines is None else lines
        t = self.d.add_table(rows=len(rows), cols=len(widths)); e = t._tbl; pr = e.tblPr
        for tag in ('w:tblStyle', 'w:tblW', 'w:tblInd', 'w:tblLayout', 'w:tblLook'):
            y = pr.find(qn(tag))
            if y is not None: pr.remove(y)
        for y in (el('w:tblW', w=sum(widths), type='dxa'), el('w:tblInd', w=540, type='dxa'),
                  el('w:tblLayout', type='fixed')): pr.append(y)
        for c, w in zip(e.tblGrid.findall(qn('w:gridCol')), widths): c.set(qn('w:w'), str(w))
        last = len(rows) - 1
        for i, row in enumerate(rows):
            tp = t.rows[i]._tr.get_or_add_trPr(); tp.append(el('w:cantSplit'))
            if i == 0: tp.append(el('w:tblHeader'))
            for j, v in enumerate(row):
                c = t.cell(i, j); c.width = Emu(widths[j] * 635); p = c.paragraphs[0]
                for q, line in enumerate(self.cite(str(v)).split('\n')):
                    if q: p = c.add_paragraph()
                    put(p, line, bold=(i == 0 or i in bold) or None, size=size)
                    f = p.paragraph_format; f.space_before = f.space_after = Pt(1 if lines else 0)
                    f.keep_with_next = i < last if len(rows) <= 24 else i == 0
                    p.alignment = 1 if i == 0 or j in center else 2 if j in num else 0
                bs = el('w:tcBorders')
                rule = lambda s, v: bs.append(el('w:' + s, val=v, sz=4, space=0, color='000000'))
                if i == 0 or i in bold: rule('top', 'single')
                if i in (0, last) or i in bold: rule('bottom', 'single')
                elif lines and i + 1 not in bold: rule('bottom', 'dotted')
                x = c._tc.get_or_add_tcPr(); x.append(bs); x.append(el('w:vAlign', val='center'))
        self.b.remove(e); return e
    # ---- sources: write {key} after a claim. It is not printed; source_note() puts the list in a footnote
    def cite(self, t):
        def g(m):
            for k in m[1].split(','):
                if k not in self.urls: raise KeyError('no source for {' + k + '}')
                if k not in self.used: self.used.append(k)
                self.log.append((t[max(0, m.start() - 160):m.start()], *self.urls[k]))
            return ''
        return re.sub(r'\s*\{([a-z0-9_]+(?:,[a-z0-9_]+)*)\}', g, t)
    def source_note(self, heading):
        """heading: the list returned by h2(). Call it after writing the whole sub-section: every
        source cited since the last call is listed once, in one footnote on that heading.
        self.log keeps (claim, title, url) rows for the workpapers."""
        keys, self.used = self.used, []
        if not keys: return heading
        FT = RT.FOOTNOTES
        part = next((r.target_part for r in self.d.part.rels.values() if r.reltype == FT), None)
        if part is None:
            sep = ''.join(f'<w:footnote w:id="{i}" w:type="{t}"><w:p><w:r><w:{t}/></w:r></w:p></w:footnote>'
                          for i, t in enumerate(('separator', 'continuationSeparator')))
            ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
            part = Part(PackURI('/word/footnotes.xml'),
                        'application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml',
                        f'<w:footnotes xmlns:w="{ns}">{sep}</w:footnotes>'.encode(), self.d.part.package)
            self.d.part.relate_to(part, FT)
        root = etree.fromstring(part.blob)
        fid = max([1] + [int(x.get(qn('w:id'))) for x in root]) + 1
        note = etree.SubElement(root, qn('w:footnote')); note.set(qn('w:id'), str(fid))
        def sub(e, tag, **a):
            x = etree.SubElement(e, qn(tag))
            for k, v in a.items(): x.set(qn('w:' + k), str(v))
            return x
        def run(e, text=None, link=False, sup=False):
            r = sub(e, 'w:r'); p = sub(r, 'w:rPr'); sub(p, 'w:rFonts', ascii='Arial', hAnsi='Arial', cs='Arial')
            if link: sub(p, 'w:color', val='000000')     # house format: black, not underlined
            sub(p, 'w:sz', val=12)
            if link: sub(p, 'w:u', val='none')
            if sup: sub(p, 'w:vertAlign', val='superscript'); sub(r, 'w:footnoteRef')
            if text:
                x = sub(r, 'w:t'); x.text = text; x.set(qn('xml:space'), 'preserve')
        def line(ind=0):
            p = sub(note, 'w:p'); q = sub(p, 'w:pPr'); sub(q, 'w:spacing', before=0, after=0)
            if ind: sub(q, 'w:ind', left=ind, hanging=ind - 60)
            sub(q, 'w:jc', val='left'); return p
        p = line(); run(p, sup=True); run(p, ' #Sources:')
        for i, k in enumerate(keys, 1):
            title, url = self.urls[k]; p = line(360); run(p, f'{i}. {title}: ')
            h = sub(p, 'w:hyperlink'); h.set(qn('r:id'), part.relate_to(url, RT.HYPERLINK, is_external=True))
            run(h, url, link=True)
        part._blob = etree.tostring(root, xml_declaration=True, encoding='UTF-8', standalone=True)
        r = Paragraph(heading[0], self.d._body).add_run(); r.font.superscript = True
        r._r.append(el('w:footnoteReference', id=fid)); return heading
    # ---- finish
    def _notes(self):
        """Put footnotes in the order they are referred to, and drop unused ones."""
        part = next((r.target_part for r in self.d.part.rels.values() if r.reltype == RT.FOOTNOTES), None)
        if part is None: return
        root = etree.fromstring(part.blob); by = {}
        for x in list(root):
            if x.get(qn('w:type')) is None: by[x.get(qn('w:id'))] = x; root.remove(x)
        n = max([int(x.get(qn('w:id'))) for x in root] + [1])
        for i, r in enumerate(self.b.iter(qn('w:footnoteReference')), n + 1):
            x = by[r.get(qn('w:id'))]; x.set(qn('w:id'), str(i)); r.set(qn('w:id'), str(i)); root.append(x)
        part._blob = etree.tostring(root, xml_declaration=True, encoding='UTF-8', standalone=True)
    def _paras(self): return [Paragraph(e, self.d._body) for e in self.b if e.tag == qn('w:p')]
    def _renumber(self):
        m, caps = {}, set()
        for p in self._paras():
            k = None if listed(p) else FIG.match(p.text.strip())
            if not k: continue
            if k[1] in m: raise ValueError(f'two captions use Figure {k[1]}')
            m[k[1]] = str(len(m) + 1); caps.add(p._p)
            strip(p); put(p, f'Figure {m[k[1]]}: {k[2].strip()}', bold=True, size=8, italic=False)
            p.style = next(s for s in self.d.styles if s.name.lower() == 'caption')
        self.unresolved = []
        def sub(t):
            def g(k):
                f = lambda n: m.get(n) or self.unresolved.append(n) or '??' + n
                return k[1] + ' ' + f(k[2]) + (k[3] + f(k[4]) if k[3] else '')
            return re.sub(r'\b([Ff]igures?) (\d+)(?:( and )(\d+))?', g, t)
        cells = [Paragraph(x, self.d._body) for t in self.b.iter(qn('w:tbl')) for x in t.iter(qn('w:p'))]
        for p in self._paras() + cells:
            if p._p in caps or listed(p): continue
            if not re.search(r'[Ff]igures? \d', p.text): continue
            if any(re.search(r'[Ff]igures? \d', r.text) for r in p.runs):
                for r in p.runs:
                    if r.text: r.text = sub(r.text)
            else: self.unresolved.append('split text: ' + p.text[:50])
        return m
    def move_closing(self, a, b):
        """Move the Disclaimer and Acceptance pages (paragraphs a..b and tables between them) to the very
        end, after the last appendix. a must be the first line of the page, b the last line or an empty line after the table."""
        x, e, L = self.P[a]._p, self.P[b]._p, []
        while x is not None:
            L.append(x)
            if x is e: break
            x = x.getnext()
        if L[-1] is not e: raise ValueError('b must come after a')
        x = e.getnext()                       # the signature block is a table after the last line
        if x is not None and x.tag == qn('w:tbl'): L.append(x)
        q = L[0].getprevious()                # the letterhead is often anchored to an empty line above
        while q is not None and q.tag == qn('w:p') and not Paragraph(q, self.d._body).text.strip() \
                and has(q, 'w:drawing', 'w:pict') and not has(q, 'w:sectPr'):
            L.insert(0, q); q = q.getprevious()
        if any(has(x, 'w:sectPr') for x in L): raise ValueError('a section break is inside the range: end before it')
        end = self.b.find(qn('w:sectPr'))
        for x in L: end.addprevious(x)
        if L[-1].tag == qn('w:tbl'): end.addprevious(OxmlElement('w:p'))      # Word needs a paragraph after a table
        Paragraph(L[0], self.d._body).paragraph_format.page_break_before = True
    def _tidy(self, start, end=None, resume=None):
        on = prev = skip = False
        for e in list(self.b):
            if resume is not None and e is self.P[resume]._p: skip = False
            if end is not None and e is self.P[end]._p:
                if resume is None: break
                skip = True
            if skip: continue
            on = on or e is self.P[start]._p
            if not on: continue
            if e.tag != qn('w:p'): prev = False; continue
            for br in list(e.iter(qn('w:br'))):
                if br.get(qn('w:type')) == 'page': br.getparent().remove(br)
            empty = not Paragraph(e, self.d._body).text.strip() and not has(e, 'w:drawing', 'w:pict', 'w:sectPr')
            if empty and prev: self.b.remove(e); continue
            prev = empty
        for p in self._paras():
            s = sname(p)
            if not s.startswith('Heading') or not p.text.strip(): continue
            p.paragraph_format.keep_with_next = True
            n = p._p.getnext()
            if n is not None and n.tag == qn('w:p') and not Paragraph(n, self.d._body).text.strip():
                Paragraph(n, self.d._body).paragraph_format.keep_with_next = True
            if s == 'Heading 1' and not p.text.startswith(('List of', 'Disclaimer', 'Executive')):
                p.paragraph_format.page_break_before = True
                q = p._p.getprevious()
                while q is not None and q.tag == qn('w:p') and not Paragraph(q, self.d._body).text.strip() \
                        and not has(q, 'w:drawing', 'w:pict', 'w:sectPr'):
                    z = q.getprevious(); self.b.remove(q); q = z
            if p.text.startswith('Appendix'): p._p.get_or_add_pPr().get_or_add_numPr().get_or_add_numId().val = 0
    def _toc(self, out, first_page_text, pages=None):
        """Contents and figure lists as Word fields with cached page numbers."""
        d = Document('_stage.docx'); b = d.element.body; H, Fg, n = [], [], [0, 0, 0]
        for e in b:
            if e.tag != qn('w:p'): continue
            p = Paragraph(e, d._body); s, t = sname(p), p.text.strip()
            if s in ('Heading 1', 'Heading 2', 'Heading 3') and t:
                l, num = int(s[-1]), ''
                if not t.startswith(UNNUMBERED):
                    n[l - 1] += 1; n[l:] = [0] * (3 - l)
                    num = '.'.join(map(str, n[:l])) + ('.' if l == 1 else '')
                H.append((l, num, t))
            elif s.lower() == 'caption' and FIG.match(t): Fg.append(t)
        miss = []
        if pages:
            base = next(i for i, x in enumerate(pages) if first_page_text.lower() in x.lower())
            lab = lambda i: str(i - base + 1) if i >= base else ['', 'i', 'ii', 'iii', 'iv', 'v'][min(i, 5)]
            def find(t, s):
                k = re.sub(r'\s+', ' ', t).lower()
                return next((i for i in range(s, len(pages)) if k in pages[i].lower()), None)
            cur, hp = base, []
            for l, num, t in H:
                if t.startswith('List of'): i = next((i for i in range(base) if t.lower() in pages[i].lower()
                                                     and 'abbreviation description' in pages[i].lower()), 0)
                else:
                    i = find(f'{num} {t}'.strip(), cur)
                    if i is None: i = find(t, cur)
                    if i is None: miss.append(t); i = cur
                    cur = i
                hp.append(lab(i))
            fp = []
            for f in Fg:
                i = find(f[:60], base)
                if i is None: miss.append(f); i = base
                fp.append(lab(i))
        else: hp, fp = ['0'] * len(H), ['0'] * len(Fg)
        def rows(items, instr):
            out = []
            for k, (t, pg, ind) in enumerate(items):
                p = d.add_paragraph(); e = p._p; b.remove(e); f = p.paragraph_format
                f.left_indent = Pt(ind); f.space_after = Pt(1); f.tab_stops.add_tab_stop(Pt(450), 2, 1)
                fc = lambda v: p.add_run()._r.append(el('w:fldChar', fldCharType=v))
                if k == 0:
                    fc('begin'); x = OxmlElement('w:instrText'); x.set(qn('xml:space'), 'preserve')
                    x.text = instr; p.add_run()._r.append(x); fc('separate')
                r = p.add_run(f'{t}\t{pg}'); r.font.name = 'Arial'; r.font.size = Pt(8.5)
                if k == len(items) - 1: fc('end')
                out.append(e)
            return out
        c = b.find(qn('w:sdt')).find(qn('w:sdtContent'))
        for x in list(c): c.remove(x)
        for x in rows([((num + '  ' if num else '') + (t.upper() if l == 1 else t), g, (l - 1) * 14)
                       for (l, num, t), g in zip(H, hp)], ' TOC \\o "1-3" \\h \\z \\u '): c.append(x)
        old = [p._p for p in d.paragraphs if sname(p) == 'Table of Figures']
        if not old:                           # final copies: a plain LIST OF FIGURES title, then the list
            x = next((p._p for p in d.paragraphs if p.text.strip().lower() == 'list of figures'), None)
            if x is None: raise ValueError('no list of figures found')
            while x is not None and not (x.tag == qn('w:p') and sname(Paragraph(x, d._body)).startswith('Heading')) \
                    and not has(x, 'w:sectPr'): old.append(x); x = x.getnext()
        a = old[0].getprevious()
        for x in old: b.remove(x)
        p = d.add_paragraph(); b.remove(p._p); put(p, 'LIST OF FIGURES', bold=True)
        p.paragraph_format.page_break_before = True
        for x in [p._p] + rows([(f, g, 0) for f, g in zip(Fg, fp)], ' TOC \\h \\z \\t "Caption,1" '):
            a.addnext(x); a = x
        d.save(out); return miss
    def finish(self, out, tidy_from, first_page_text, tidy_to=None, tidy_resume=None):
        """tidy_from: index of the first body paragraph. tidy_to: index of the first line of the closing
        Disclaimer and Acceptance pages, whose layout is left alone. tidy_resume: index of the first appendix heading. first_page_text: words found only on
        the page numbered 1. Returns the figure map, unresolved references and headings not found."""
        m = self._renumber(); self._tidy(tidy_from, tidy_to, tidy_resume); self._notes(); self.d.save('_stage.docx')
        self._toc('_pass1.docx', first_page_text)
        subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '_pass1.docx'], check=True, capture_output=True)
        txt = subprocess.run(['pdftotext', '-layout', '_pass1.pdf', '-'], capture_output=True, text=True).stdout
        miss = self._toc(out, first_page_text, [re.sub(r'\s+', ' ', x) for x in txt.split('\f')])
        return dict(figures=m, unresolved=self.unresolved, not_found=miss)

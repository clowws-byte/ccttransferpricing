"""One alignment pass for a finished TPD: align('in.docx', 'out.docx').
Every position is written explicitly, because Word and LibreOffice resolve missing values differently.
Text, tables and captions share the same left and right edge. Change nothing on the cover, contents and closing pages."""
import re
from lxml import etree
from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph
from docx.shared import Pt

BASE, SUB, STEP, PAD, NOTE = 567, 1418, 284, 60, 340       # body text; title of a level 3 heading; bullet step; cell padding; footnote text

def _name(p): return p.style.name if p.style is not None else ''

def _ind(p, left, hang=0):
    pr = p._p.get_or_add_pPr(); x = pr.find(qn('w:ind'))
    if x is None: x = pr._add_ind() if hasattr(pr, '_add_ind') else pr.get_or_add_ind()
    for k in list(x.attrib): del x.attrib[k]
    x.set(qn('w:left'), str(left)); x.set(qn('w:right'), '0')
    x.set(qn('w:hanging' if hang else 'w:firstLine'), str(hang))

def _cut(p, n):
    """Delete the first n characters, tabs included, across runs."""
    for r in p.runs:
        k = min(n, len(r.text))
        if k: r.text = r.text[k:]; n -= k
        if not n: return

def _table(t, left, width):
    pr = t.tblPr
    for tag in ('w:tblInd', 'w:tblW', 'w:tblCellMar', 'w:jc'):
        y = pr.find(qn(tag))
        if y is not None: pr.remove(y)
    def el(tag, **a):
        x = OxmlElement(tag)
        for k, v in a.items(): x.set(qn('w:' + k), str(v))
        return x
    new = {'w:tblW': el('w:tblW', w=width, type='dxa'), 'w:tblInd': el('w:tblInd', w=left, type='dxa'), 'w:tblCellMar': el('w:tblCellMar')}
    for s in ('left', 'right'): new['w:tblCellMar'].append(el('w:' + s, w=PAD, type='dxa'))
    order = ['tblStyle', 'tblpPr', 'tblOverlap', 'bidiVisual', 'tblStyleRowBandSize', 'tblStyleColBandSize', 'tblW', 'jc',
             'tblCellSpacing', 'tblInd', 'tblBorders', 'shd', 'tblLayout', 'tblCellMar', 'tblLook', 'tblCaption', 'tblDescription']
    kids = sorted(list(pr) + list(new.values()), key=lambda e: order.index(e.tag.split('}')[1]) if e.tag.split('}')[1] in order else 99)
    for e in list(pr): pr.remove(e)
    for e in kids: pr.append(e)
    g = t.tblGrid.findall(qn('w:gridCol')); w = [int(x.get(qn('w:w'))) for x in g]; tot = sum(w)
    n = [round(x * width / tot) for x in w]; n[-1] += width - sum(n)
    for x, v in zip(g, n): x.set(qn('w:w'), str(v))
    for r in t.tr_lst:
        k = 0
        for c in r.tc_lst:
            cp = c.get_or_add_tcPr(); s = cp.find(qn('w:gridSpan')); s = int(s.get(qn('w:val'))) if s is not None else 1
            cw = cp.find(qn('w:tcW'))
            if cw is None: cw = el('w:tcW'); cp.insert(0, cw)
            cw.set(qn('w:w'), str(sum(n[k:k + s]))); cw.set(qn('w:type'), 'dxa'); k += s

def _look(t, size=8.5):
    """One look for every table: Arial 8.5, line spacing 1.0, no vertical lines, header and last row between solid lines,
    totals between thin lines, light dotted lines between rows only in tables of text."""
    W = lambda k: qn('w:' + k)
    def el(tag, **a):
        x = OxmlElement('w:' + tag)
        for k, v in a.items(): x.set(W(k), str(v))
        return x
    for p in t.iter(W('p')):
        f = Paragraph(p, None).paragraph_format; f.space_before = f.space_after = 0; f.line_spacing = 1.0
        if not list(p.iter(W('r'))) and p.pPr.find(W('rPr')) is None: p.pPr.append(el('rPr'))      # an empty cell must not set the row height
        for r in list(p.iter(W('r'))) + [p.get_or_add_pPr()]:
            q = r.find(W('rPr'))
            if q is None:
                if r.tag != W('r'): continue
                q = r.get_or_add_rPr()
            for k in ('rFonts', 'sz', 'szCs'):
                for x in q.findall(W(k)): q.remove(x)
            q.insert(1 if q.find(W('rStyle')) is not None else 0, el('rFonts', ascii='Arial', hAnsi='Arial', cs='Arial'))
            late = [W(k) for k in ('highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath', 'rPrChange')]
            at = next((i for i, x in enumerate(q) if x.tag in late), len(q))
            q.insert(at, el('szCs', val=int(size * 2))); q.insert(at, el('sz', val=int(size * 2)))
    B = [b for c in t.iter(W('tcBorders')) for b in c]
    if not any(b.get(W('val')) in ('single', 'dotted') for b in B): return       # a signature block, not a ruled table
    x = t.tblPr.find(W('tblBorders'))
    if x is not None: t.tblPr.remove(x)
    dots = any(b.get(W('val')) == 'dotted' and b.tag in (W('top'), W('bottom')) for b in B)
    m = t.tblPr.find(W('tblCellMar'))
    if m is not None:
        for k in ('top', 'bottom'):
            for x in m.findall(W(k)): m.remove(x)
        m.insert(0, el('top', w=20 if dots else 0, type='dxa')); i = list(m).index(m.find(W('left')))
        m.insert(i + 1, el('bottom', w=20 if dots else 0, type='dxa'))
    R = t.tr_lst
    for i, r in enumerate(R):
        for h in list(r.iter(W('trHeight'))): h.getparent().remove(h)
        for c in r.tc_lst:
            cp = c.get_or_add_tcPr(); b = cp.find(W('tcBorders'))
            old = {x.tag.split('}')[1]: x.get(W('val')) for x in b} if b is not None else {}
            if b is not None: cp.remove(b)
            b = el('tcBorders')
            for k in ('top', 'bottom'):
                edge = (i == 0) or (i == len(R) - 1 and k == 'bottom')
                v = 'single' if edge else old.get(k)
                if v in ('single', 'dotted'): b.append(el(k, val=v, sz=8 if edge else 4, space=0, color='000000'))
            for k in ('tcMar', 'vAlign'):
                for x in cp.findall(W(k)): cp.remove(x)
            after = [W(k) for k in ('shd', 'noWrap', 'textDirection', 'tcFitText', 'hideMark')]
            at = next((j for j, x in enumerate(cp) if x.tag in after), len(cp))
            if len(b): cp.insert(at, b)
            hm = cp.find(W('hideMark')); v = el('vAlign', val='center')
            cp.insert(list(cp).index(hm), v) if hm is not None else cp.append(v)

def align(src, out, ticks=None):
    """ticks: numbering ids of second-level lists. Default: lists whose bullet is not a round dot."""
    d = Document(src); body = d.element.body; secs = list(d.sections)
    num = d.part.numbering_part.element
    def tick(i):
        if ticks is not None: return i in ticks
        n = next((x for x in num.findall(qn('w:num')) if x.get(qn('w:numId')) == i), None)
        if n is None: return False
        a = n.find(qn('w:abstractNumId')).get(qn('w:val'))
        a = next(x for x in num.findall(qn('w:abstractNum')) if x.get(qn('w:abstractNumId')) == a)
        t = a.find(qn('w:lvl')).find(qn('w:lvlText')).get(qn('w:val'))
        return t in ('\u00fc', '\uf0fc', '\u2713', '\u2714')
    on, base, si, log = False, BASE, 0, []
    round_id = None
    for e in body.iter(qn('w:numId')):
        i = e.get(qn('w:val')); pp = e.getparent().getparent().find(qn('w:pStyle'))
        if pp is None and i != '0' and not tick(i): round_id = i; break
    # the lines on the letterhead above the Disclaimer: at the left margin; company name 12, number 8, title lines 10
    head = next((p for p in d.paragraphs if _name(p) == 'Heading 1' and p.text.startswith('Disclaimer')), None)
    letter, x = [], head._p.getprevious() if head is not None else None
    while x is not None and len(letter) < 9 and x.tag == qn('w:p') and x.find('.//' + qn('w:sectPr')) is None:
        letter.append(x)
        if x.find('.//' + qn('w:pageBreakBefore')) is not None: break
        x = x.getprevious()
    else: letter = []
    for x in letter:
        p = Paragraph(x, d._body); _ind(p, 0); t = p.text.strip()
        if not t: continue
        z = 8 if t.startswith(('Company No', '(')) else 10 if t.startswith(('Transfer Pricing', 'For The')) else 12
        for r in p.runs: r.font.name = 'Arial'; r.font.size = Pt(z)
    for e in list(body):
        sec = secs[min(si, len(secs) - 1)]
        room = sec.page_width.twips - sec.left_margin.twips - sec.right_margin.twips
        if e.tag == qn('w:tbl') and e.tr_lst[0].tc_lst[0].xpath('string(.)').strip().endswith('='): pass       # the PLI formula
        elif e.tag == qn('w:tbl'):
            if on: _table(e, BASE, room - BASE)
            elif e.tr_lst[0].xpath('string(.)').startswith('Abbreviation'): _table(e, 0, room)
            _look(e)
            n = e.getnext()                                        # the caption stays with the last row
            if n is not None and n.tag == qn('w:p') and _name(Paragraph(n, d._body)) == 'Caption':
                for q in e.tr_lst[-1].iter(qn('w:p')): Paragraph(q, d._body).paragraph_format.keep_with_next = True
        elif any(e is x for x in letter): on = False
        elif e.tag == qn('w:p'):
            p = Paragraph(e, d._body); s, t = _name(p), p.text; pr = e.find(qn('w:pPr'))
            np = pr.find(qn('w:numPr')) if pr is not None else None
            nid = np.find(qn('w:numId')).get(qn('w:val')) if np is not None and np.find(qn('w:numId')) is not None else None
            hidden = pr is not None and pr.find('.//' + qn('w:vanish')) is not None and not t.strip()
            f = p.paragraph_format
            if s.startswith('Heading'): f.space_before = f.space_after = 0; f.line_spacing = 1.0      # every heading 1.0
            elif not t.strip() and not hidden and (f.line_spacing not in (None, 1.0)): f.line_spacing = 1.0
            if on and not hidden and s != 'Heading 1' and not t.strip() and e.find('.//' + qn('w:drawing')) is None \
                    and e.find('.//' + qn('w:sectPr')) is None and e.find('.//' + qn('w:pict')) is None and e.find('.//' + qn('w:br')) is None:
                q = e.get_or_add_pPr(); r = q.find(qn('w:rPr'))                     # every blank line the height of the body text
                if r is None: r = OxmlElement('w:rPr'); q.append(r)
                for k in ('w:rFonts', 'w:sz', 'w:szCs'):
                    for x in r.findall(qn(k)): r.remove(x)
                x = OxmlElement('w:rFonts')
                for k in ('ascii', 'hAnsi', 'cs'): x.set(qn('w:' + k), 'Arial')
                r.insert(0, x); at = next((i for i, y in enumerate(r) if y.tag in [qn('w:' + z) for z in ('highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath')]), len(r))
                for k in ('w:szCs', 'w:sz'): y = OxmlElement(k); y.set(qn('w:val'), '18'); r.insert(at, y)
                f.space_before = f.space_after = 0; f.line_spacing = 1.0
                for y in p.runs: y.font.size = Pt(9)
            if on and s in ('Heading 2', 'Heading 3') and t.strip():                # one blank line above every heading
                y = e.getprevious()
                if y is not None and y.tag == qn('w:p') and y.xpath('string(.)').strip() and not _name(Paragraph(y, d._body)).startswith('Heading') \
                        and y.find('.//' + qn('w:sectPr')) is None:
                    from copy import deepcopy
                    z = next((c for c in reversed(e.xpath('preceding-sibling::w:p')) if not c.xpath('string(.)').strip() and len(c) == 1 and c.find('.//' + qn('w:sectPr')) is None and c.find('.//' + qn('w:vanish')) is None), None)
                    if z is not None: e.addprevious(deepcopy(z))
            if s == 'Heading 1' and t.strip():
                plain = nid == '0' or t.startswith(('List of', 'Disclaimer', 'Appendix'))
                on = not t.startswith(('List of', 'Disclaimer')); base = BASE
                _ind(p, 0 if plain else BASE, 0 if plain else BASE)
            elif not on or hidden: pass
            elif s == 'Heading 2': base = BASE; _ind(p, BASE, BASE)
            elif s == 'Heading 3': base = BASE; _ind(p, SUB, SUB - BASE)
            elif s == 'Caption': _ind(p, BASE); p.alignment = 0
            elif e.find('.//' + qn('w:drawing')) is not None:
                inl = list(e.iter('{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}inline'))
                wide = sum(int(x.find('{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}extent').get('cx')) for x in inl) / 635
                if p.alignment == 1: _ind(p, 0)
                elif len(inl) == 1 and wide > room - BASE:      # a wide picture: same edges as the tables
                    f = (room - BASE) / wide
                    for x in e.iter():
                        if x.tag.split('}')[1] in ('extent', 'ext') and x.get('cx'):
                            for k in ('cx', 'cy'): x.set(k, str(int(int(x.get(k)) * f)))
                    _ind(p, BASE); p.alignment = 0
                else: _ind(p, BASE + STEP if wide < .8 * room else BASE); p.alignment = 0
            elif re.match(r'\s*\([ivx]+\)\t', t): _ind(p, base + 426, 426)            # already done: running twice is safe
            elif nid not in (None, '0') and re.match(r'\s*\([ivx]+\)\s', t):       # typed (i), (ii): no bullet as well
                m = re.match(r'\s*(\([ivx]+\))\s+', t); np.find(qn('w:numId')).set(qn('w:val'), '0')
                x = pr.find(qn('w:tabs'))
                if x is not None: pr.remove(x)
                _cut(p, m.end()); q = next(y for y in p.runs if y.text); q.text = m[1] + '\t' + q.text; _ind(p, base + 426, 426)
            elif nid not in (None, '0'):
                k = 2 if tick(nid) else 1; _ind(p, base + STEP * k, STEP)
            elif t.lstrip().startswith('\u2022') and round_id:                    # typed bullet: make it a real one
                _cut(p, re.match(r'\s*\u2022\s*', t).end())
                q = OxmlElement('w:numPr')
                for tag, v in (('w:ilvl', '0'), ('w:numId', round_id)):
                    x = OxmlElement(tag); x.set(qn('w:val'), v); q.append(x)
                pr = e.get_or_add_pPr(); pr._insert_numPr(q); _ind(p, base + STEP, STEP); log.append(t[:40])
            elif t.strip():
                _ind(p, base)
                if s == 'List Paragraph':
                    f = p.paragraph_format; f.space_after = f.space_before = 0; f.line_spacing = 1.0
        if e.tag == qn('w:p') and e.find('.//' + qn('w:sectPr')) is not None: si += 1
    # source lists in the footnotes: numbers in one column, text and wrapped lines in another
    part = next((x.target_part for x in d.part.rels.values() if x.reltype.endswith('/footnotes')), None)
    if part is not None:
        root = etree.fromstring(part.blob)
        for q in root.iter(qn('w:p')):
            ts = list(q.iter(qn('w:t')))
            m = re.match(r'\s*(\d+\.)[\s\t]*(.*)$', ts[0].text or '', re.S) if ts else None
            if not m and not (ts and '#Sources' in ''.join(x.text or '' for x in ts)): continue
            pr = q.find(qn('w:pPr'))
            if pr is None: pr = etree.Element(qn('w:pPr')); q.insert(0, pr)
            for tag in ('w:tabs', 'w:ind'):
                x = pr.find(qn(tag))
                if x is not None: pr.remove(x)
            i = etree.Element(qn('w:ind')); at = pr.find(qn('w:jc')); k = list(pr).index(at) if at is not None else len(pr)
            i.set(qn('w:left'), str(NOTE if m else 0)); i.set(qn('w:right'), '0')
            i.set(qn('w:hanging' if m else 'w:firstLine'), str(NOTE if m else 0)); pr.insert(k, i)
            if m and q.find('.//' + qn('w:tab')) is None:
                r = ts[0].getparent(); n = etree.Element(qn('w:t')); n.text = m[1]; at = list(r).index(ts[0])
                r.insert(at, n); r.insert(at + 1, etree.Element(qn('w:tab')))
                ts[0].text = m[2]; ts[0].set('{http://www.w3.org/XML/1998/namespace}space', 'preserve')
        part._blob = etree.tostring(root, xml_declaration=True, encoding='UTF-8', standalone=True)
    # no page footer on the cover
    r = secs[0]._sectPr.findall(qn('w:footerReference')); by = {x.get(qn('w:type')): x for x in r}
    if 'first' in by and 'default' in by:
        blank = lambda x: not re.sub('<[^>]+>', '', d.part.related_parts[x.get(qn('r:id'))].blob.decode()).strip()
        if blank(by['default']) and not blank(by['first']): by['first'].set(qn('r:id'), by['default'].get(qn('r:id')))
    d.save(out); return log

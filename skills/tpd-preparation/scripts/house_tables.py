"""House-format tables for a Malaysian TPD. Use with tpd_lib.TPD. Each function returns a table
element: pass it to R.replace_table(i, tbl) or put it in the list given to R.insert_after(i, [...]).
Figures are integers in RM. Totals and percentages are calculated here, not typed."""
import re
from xml.sax.saxutils import escape
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

LINE, THIN, DOT = ('single', 8), ('single', 4), ('dotted', 6)

def cell(w, text, bold=False, jc='left', top=None, bot=None, left=False, right=False, span=1, ind=None, keep=True):
    b = ''.join(f'<w:{s} w:val="{v[0]}" w:sz="{v[1]}" w:space="0" w:color="000000"/>' for s, v in
                (('top', top), ('bottom', bot)) if v)
    ps = ''
    font = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>' + ('<w:b/>' if bold else '')
    for line in (text or '\u00a0').split('\n'):      # an empty run would make the row too tall
        runs = ''
        for part in re.split(r'(\^[^^]+\^|\[\[.*?\]\]|\t)', line):      # ^x^ superscript, [[x]] yellow placeholder
            if not part: continue
            if part == '\t': runs += '<w:r><w:tab/></w:r>'; continue
            sup, hl = part[0] == '^', part.startswith('[[')
            t = part[1:-1] if sup or hl else part
            runs += (f'<w:r><w:rPr>{font}<w:sz w:val="17"/><w:szCs w:val="17"/>{"<w:highlight w:val=" + chr(34) + "yellow" + chr(34) + "/>" if hl else ""}'
                     f'{"<w:vertAlign w:val=" + chr(34) + "superscript" + chr(34) + "/>" if sup else ""}</w:rPr>'
                     f'<w:t xml:space="preserve">{escape(t)}</w:t></w:r>')
        tab = f'<w:tabs><w:tab w:val="left" w:pos="{ind[0]}"/></w:tabs>' if ind else ''
        hang = f'<w:ind w:left="{ind[0]}" w:hanging="{ind[1]}"/>' if ind else ''
        ps += (f'<w:p><w:pPr>{"<w:keepNext/>" if keep else ""}{tab}<w:spacing w:before="0" w:after="0"/>{hang}'
               f'<w:jc w:val="{jc}"/></w:pPr>{runs}</w:p>')
    gs = f'<w:gridSpan w:val="{span}"/>' if span > 1 else ''
    return (f'<w:tc><w:tcPr><w:tcW w:w="{w}" w:type="dxa"/>{gs}<w:tcBorders>{b}</w:tcBorders>'
            f'<w:vAlign w:val="center"/></w:tcPr>{ps}</w:tc>')

def row(cells, head=False, height=0):
    h = f'<w:trHeight w:val="{height}" w:hRule="atLeast"/>' if height else ''
    return f'<w:tr><w:trPr><w:cantSplit/>{h}{"<w:tblHeader/>" if head else ""}</w:trPr>{"".join(cells)}</w:tr>'

def grid(widths, rows, margin):
    return parse_xml(
        f'<w:tbl {nsdecls("w")}><w:tblPr><w:tblW w:w="{sum(widths)}" w:type="dxa"/><w:tblInd w:w="540" w:type="dxa"/>'
        f'<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="{margin}" w:type="dxa"/>'
        f'<w:right w:w="{margin}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'
        + ''.join(f'<w:gridCol w:w="{w}"/>' for w in widths) + '</w:tblGrid>' + ''.join(rows) + '</w:tbl>')

def controlled(company, fye, revenue, a, b=()):
    """Section 1.2. a: [(name, RM)] under para 1.7 (a). b: financial assistance under para 1.7 (b), if any."""
    w, out = (7002, 1700), []
    def add(l, v='', bold=False, top=None, bot=None, jc='right', ind=None, head=False):
        out.append(row([cell(w[0], l, bold, 'left', top, bot, ind=ind), cell(w[1], v, bold, jc, top, bot)], head))
    add(company, f'{fye}\nRM', True, LINE, LINE, 'center', head=True)
    add('Gross revenue', f'{revenue:,}', True)
    for part, items in (('a', a), ('b', b)):
        if not items: continue
        add(f'Controlled transactions under para 1.7 ({part})')
        for k, (t, v) in enumerate(items, 1): add(f'{k}.\t{t}', f'{v:,}', ind=(283, 283))
        add('Total', f'{sum(v for _, v in items):,}', True, THIN, LINE)
    return grid(w, out, 40)

def parties(kind, fye, rows, total):
    """Sections 4.8 and 4.9. kind: 'Customers' or 'Suppliers'. rows: [(name, country, related True/False, RM)],
    largest first, then Others related, then Others non-related. total: the audited or reconciled total."""
    got = sum(r[3] for r in rows)
    if got != total: raise ValueError(f'rows add up to {got:,}, not {total:,}')
    w = (600, 3702, 1400, 1500, 1500)
    out = [row([cell(x, h, True, 'center', LINE, LINE) for x, h in
                zip(w, ('No.', kind, 'Country', 'Related /\nNon-related', f'{fye}\nRM'))], True)]
    for i, (name, country, rel, v) in enumerate(rows, 1):
        out.append(row([cell(w[0], str(i), jc='center'), cell(w[1], name), cell(w[2], country),
                        cell(w[3], 'Related' if rel else 'Non-related', jc='center'), cell(w[4], f'{v:,}', jc='right')]))
    p = round(sum(r[3] for r in rows if r[2]) / total * 100, 2)
    for i, (l, v) in enumerate((('Total turnover' if kind == 'Customers' else 'Total cost', f'{total:,}'),
                                ('% of related parties transactions', f'{p:.2f}%'),
                                ('% of non-related parties transactions', f'{100 - p:.2f}%'))):
        t = None if i else THIN
        out.append(row([cell(sum(w[:4]), l, True, 'left', t, THIN, span=4), cell(w[4], v, True, 'right', t, THIN)]))
    return grid(w, out, 40)

def _dots(x):
    return re.sub(r'(<w:(?:left|right) w:val=)"single" w:sz="6"', r'\1"dotted" w:sz="4"', x)

def _ruled(w, rows, jc, head=1, total=False, height=300):
    """Header between single lines, dotted lines between rows. total: last row bold, ruled above."""
    out = []
    for i, r in enumerate(rows):
        hd, last = i < head, i == len(rows) - 1
        bot, top = LINE if hd or last else DOT, LINE if i == 0 else THIN if total and last else None
        out.append(_dots(row([cell(w[j], x, hd or (total and last), 'center' if hd else jc[j], top, bot, left=j > 0,
                                   right=j < len(r) - 1, keep=not last) for j, x in enumerate(r)], hd, height)))
    return grid(w, out, 80)

def agreement(rows, title='Summary of Agreement'):
    """Details of a tenancy, loan or licence agreement: [(item, detail)]. ^x^ prints x as a superscript."""
    w = (2700, 6002)
    t = _ruled(w, rows, ('left', 'left'), head=0)
    h = grid((sum(w),), [row([cell(sum(w), title, True, 'center', LINE, LINE, span=2)], True, 300)], 80)
    t.tr_lst[0].addprevious(h.tr_lst[0])
    return t

def two_columns(rows, widths=(6302, 2400), jc=('left', 'right'), total=True):
    """Related party and amount, or loan terms (total=False, jc=('left', 'left'))."""
    return _ruled(widths, rows, jc, total=total, height=0 if total else 300)

def formula(name, top, bottom):
    """Section 9.8, the PLI formula: name = top over bottom, one line between them. align.py leaves it as it is."""
    w = (1000, 5200); z = lambda x: x.replace('"17"', '"18"')
    a, b = cell(w[0], name + ' ='), cell(w[0], '')
    a = a.replace('<w:tcBorders>', '<w:vMerge w:val="restart"/><w:tcBorders>'); b = b.replace('<w:tcBorders>', '<w:vMerge/><w:tcBorders>')
    t = grid(w, [row([z(a), z(cell(w[1], top, jc='center', bot=('single', 6)))]), row([z(b), z(cell(w[1], bottom, jc='center', keep=False))])], 60)
    t.tblPr.find('{%s}tblInd' % t.nsmap['w']).set('{%s}w' % t.nsmap['w'], '567')
    return t

def search_criteria(search, databases, keywords, found, accepted, bullet):
    """Section 9.9. bullet: the id of the report's round bullet list, as text."""
    w = (3000, 5702)
    R = [('Search Process', 'Content'), ('Comparable search', search), ('Database used', databases), ('Categories/keywords searched', keywords),
         ('No. of initial companies identified', f'{found} companies'), ('Rejection criteria', 'Non-comparable activities;\nInsufficient financial data;\n'
          'Turnover less than RM1,000,000 and loss-making companies;\nSignificant related party transactions;\nOther reasons: ceased operation and dormant.'),
         ('Final comparable', f'{accepted} companies')]
    t = _ruled(w, R, ('left', 'left'), height=0)
    for p in t.tr_lst[5].tc_lst[1].p_lst[:4]:
        p.pPr.insert(1, parse_xml(f'<w:numPr {nsdecls("w")}><w:ilvl w:val="0"/><w:numId w:val="{bullet}"/></w:numPr>'))
        p.pPr.find('{%s}spacing' % t.nsmap['w']).addnext(parse_xml(f'<w:ind {nsdecls("w")} w:left="568" w:right="0" w:hanging="284"/>'))
    return t

def pct(v, p):
    """Same as PERCENTILE.INC."""
    v = sorted(v); k = (len(v) - 1) * p; f = int(k)
    return v[f] + (k - f) * (v[min(f + 1, len(v) - 1)] - v[f])

def rent_range(listings, rent, area, company, fye):
    """listings: [(monthly rent, sq ft)] of independent properties. Returns (table, lower, median, upper, tested).
    Lower and upper are the 37.5th and 62.5th percentiles, and the median is their mid-point."""
    v = [a / b for a, b in listings]
    lo, up = pct(v, .375), pct(v, .625); med, own = (lo + up) / 2, rent / area
    w, out = (7002, 1700), []
    R = [(f'Rental per ft^2^ per month (RM)', fye), ('Upper quartile (62.5th percentile)', f'{up:.2f}'),
         ('Median', f'{med:.2f}'), ('Lower quartile (37.5th percentile)', f'{lo:.2f}'), (company, f'{own:.2f}')]
    for i, (l, x) in enumerate(R):
        b = i in (0, 4); top = LINE if i == 0 else THIN if i == 4 else None; bot = LINE if b else None
        out.append(_dots(row([cell(w[0], l, b, 'center' if i == 0 else 'left', top, bot, right=True),
                              cell(w[1], x, b, 'center' if i == 0 else 'right', top, bot, left=True)], i == 0)))
    return grid(w, out, 80), lo, med, up, own

def sales(fye, rows, turnover, total=None):
    """Section 6, sales to related parties. rows: [(related party, country, domestic True/False, RM)], largest first."""
    t = sum(r[3] for r in rows); dom = sum(r[3] for r in rows if r[2])
    if total is not None:                 # rounding differences of a few ringgit are allowed
        if abs(t - total) >= len(rows): raise ValueError(f'rows add up to {t:,}, not {total:,}')
        t = total
    n = lambda v: f'{v:,}' if v else '-'
    w = (5202, 1700, 1800)
    out = [row([cell(x, h, True, 'center', LINE, LINE) for x, h in zip(w, ('Related party', 'Country', f'{fye}\nRM'))], True)]
    out += [row([cell(w[0], a), cell(w[1], c), cell(w[2], n(v), jc='right')]) for a, c, _, v in rows]
    out.append(row([cell(w[0] + w[1], 'Total sales to related parties', True, 'left', THIN, THIN, span=2),
                    cell(w[2], n(t), True, 'right', THIN, THIN)]))
    end = (('Domestic related parties\u2019 transaction', n(dom)), ('Cross-border related parties\u2019 transaction', n(t - dom)),
           ('% of related parties transaction / turnover', f'{t / turnover * 100:.2f}%'))
    for i, (l, v) in enumerate(end):
        b = LINE if i == 2 else None
        out.append(row([cell(w[0] + w[1], l, bot=b, span=2), cell(w[2], v, jc='right', bot=b)]))
    return grid(w, out, 40)

def purchases(fye, rows, all_purchases, total=None):
    """Section 6, purchases from related parties. rows: [(related party, RM)], largest first."""
    t = sum(r[1] for r in rows)
    if total is not None:                 # rounding differences of a few ringgit are allowed
        if abs(t - total) >= len(rows): raise ValueError(f'rows add up to {t:,}, not {total:,}')
        t = total
    w = (6302, 2400)
    out = [row([cell(w[0], 'Related party', True, 'center', LINE, LINE), cell(w[1], f'{fye}\nRM', True, 'center', LINE, LINE)], True)]
    out += [row([cell(w[0], a), cell(w[1], f'{v:,}', jc='right')]) for a, v in rows]
    out.append(row([cell(w[0], 'Total purchases from related parties', True, 'left', THIN, THIN), cell(w[1], f'{t:,}', True, 'right', THIN, THIN)]))
    out.append(row([cell(w[0], 'Related party purchases as % of total', bot=LINE), cell(w[1], f'{t / all_purchases * 100:.2f}%', jc='right', bot=LINE)]))
    return grid(w, out, 40)

# '#' schedule title, '>' item (i), '+' item (A); text after | is the Sections column
INDEX = """#Schedule 1: Multinational Enterprise Group Information
1(a) Group’s worldwide organizational structure|Section 4
1(b) A description of the Group’s businesses:
>Businesses, products and services, geographic markets and key competitors|Sections 4, 5
>Supply chains|Section {mne}
>Business models and strategies|Section {mne}
>Business drivers of the business profit|Section {mne}
>The industry, market, regulatory and economic conditions operated in|Section 5
>Business activities and the functional analysis of each entity within the Group|Sections 4, {assoc}
>Changes through restructuring, acquisition or divestiture|Section {mne}
1(c) A description of the Group’s intangible property that are applied in Malaysia:
>Strategy for the development, ownership and exploitation of intangible property|Section {mne}
>List of the intangible property and ownership|Sections {mne}, {ip}
>List of agreements concerning the intangible property|Section {ip}
>Transfer pricing policies relating to research and development of the intangible property|Section {mne}
>Transfer of intangible property, if any|{ip_transfer}
1(d) Group’s financial activities that are connected in Malaysia:
>Financial activities, group’s inter-entity financial activities and financing arrangements|Sections {mne}, {fin}
>Entity provides central financing function within the Group|{treasury}
>Transfer pricing policies relating to associated person’s financial arrangements|Section {fin}
1(e) Group’s financial and tax position:
>Group’s annual consolidated financial statements relating to the business in Malaysia|Section {mne}
>List of existing unilateral advance pricing agreements and other tax rulings relating to the allocation of income among countries|Section {mne}
#Schedule 2: Business Information
1(a) Organisational structure:
>Worldwide organisation and ownership structure|Section 4
>A description of the management structure|Section 4
>Local organization chart|Section 4
1(b) Nature of the business, industry and market conditions:
>Business models and strategies, products and services, relevant competitive environments, competitors and geographic markets|Sections 4, 5
>Overview of the Company’s business|Section 4
>A description of business and business strategy|Section 4
>Corporate business plans of the relevant associated transaction|Section {mne}
1(c) The controlled transaction:
>Overview of related party transaction|Section 6
>Details of the associated person|Sections 4, 6
>Details of related party transactions|Section 6
>Overview business and functional analysis of all associated persons|Section {assoc}
>Contract or commercial agreements|Section 6
>Forecasts, budgets or any other financial estimates|Section {mne}
1(d) Pricing policies:
>Formula adopted, including anticipated profit margin or mark-up and cost component|Section 6
>Application of transfer pricing formula|Section 6
>Person who determines the pricing policy|Section 6
>Frequency of the revision of policy|Section 6
>Sample documents to support the pricing policy|Section 6
>Comparability study|Section 9
>The effect of the material changes to its pricing policy (if any)|Section 6
1(e) Factors that influence the setting of pricing policies:
>Business strategies and special circumstances in relation to transfer pricing policy|Section 6
>Assumptions taken in setting up transfer pricing policy|Section 6
>Supporting documents for the factors that influenced the transfer pricing policy|Section 6
1(f) Functional, asset and risk analysis:
>Characteristics, functional, assets and risk analysis of the property or service transferred|Section 7
>Functions performed, assets employed and risk assumed by the associated person|Section {assoc}
1(g) Comparability analysis:
>Details of tested transactions and testing method selected|Section 9
>Data collected for comparability analysis|Section 9
>Details of comparables:
+List and description of selected comparable|Section 9
+Details of tangible property (if any)|{tangible}
+Details of services (if any)|{services}
+Details of intangible property (if any)|{intangible}
+Financial information of the comparables|Section 9
>Basis and criteria used in the selection of comparables|Section 9
>Identification of any internal comparables|{internal}
>Supporting for adjustment made to the comparables
+Justification for the adjustment made to the comparability analysis|{adj}
+Reasons for the adjustments|{adj}
+Any assumptions made|{adj}
+Computation for the adjustments made|{adj}
>Aggregation analysis and reasons for aggregations of transactions|Section 9
1(h) Selection of the transfer pricing methodologies:
>Method selected and basis for its selection|Section 9
>Details of consideration on selected testing method|Section 9
>Documentation of the selection and application of the testing method|Section 9
1(i) Application of transfer pricing methodologies:
>Assumptions and decisions made in the course of determining an arm’s length outcome|Section 9
>List of selected comparables of uncontrolled transactions|Section 9
>Documentation of calculations made in applying the selected method and of any adjustments made|Section 9
>Reasons for concluding that relevant transactions were priced on an arm’s length basis|Section 9
>Summary of financial information used in applying the transfer pricing methodology|Section 9
>Any update made compared to prior year transfer pricing documentation|Section 9
>List of unilateral and bilateral advance pricing arrangement|Section {mne}
>Documents referred to in the development of the transfer pricing analysis|Appendix
1(j) Financial information:
>Annual financial statements of the Company during the review period|Section 8
>Relation between the transfer pricing methodology applied and the Company’s financial performance|Section 8
>Summary of financial data for accepted comparables and the source of data|Section 9
#Schedule 3: Cost Contribution Arrangement ("CCA") Information and Documents"""
CCA = """CCA and other agreements relating to the application of the CCA between the CCA participants
List of entities involved in CCA
Scope and management of CCA
Duration of CCA
Amount of contributed to CCA
Allocation of tasks and responsibilities
Form and value of initial contributions of CCA’s participants and the accounting principles applied
Method used to determine contributions share of each participant
Effective ownership interest of each CCA’s participants
Basis of measurement on the proportionate shares of the expected benefits
Assumption underlying the projections of expected benefits
Procedures to enter or withdraw from CCA
Policies and procedures governing the changes of CCA term and arrangement
Documentation on material changes arise from projection and actual benefit where amendment and revision need on the CCA
Usage of CCA property by non-participants
Development, enhancement, maintenance, protection or exploitation ("DEMPE") analysis
All material changes to the arrangement."""

def report_index(mne, assoc, ip=None, fin=None, cca='-', **s):
    """Section 3. Give the section numbers of THIS report. Check every one against the headings.
    mne: group information; ip: royalty or licence; fin: financial assistance; assoc: functions of associated
    persons. Leave out ip or fin if there is none in the year. The rest have defaults: set them to '-' only when the item really does not apply."""
    v = dict(ip_transfer='Nil', treasury=f'None – Section {mne}', internal='Section 9', tangible='-',
             services='-', intangible='-', adj='-', mne=mne, assoc=assoc, ip=ip, fin=fin); v.update(s)
    w, items, i, j = (7102, 1600), [], 0, 0
    for l in INDEX.split('\n'):
        t, _, sec = l.format(**v).partition('|')
        if t[0] == '>': t = f"({'i ii iii iv v vi vii viii'.split()[i]})\t{t[1:]}"; i += 1; j = 0; ind = (790, 425)
        elif t[0] == '+': t = f"({'ABCDE'[j]})\t{t[1:]}"; j += 1; ind = (1190, 400)
        else: i, ind = 0, None
        sec = {'Section None': '-', f'Sections {mne}, None': f'Section {mne}'}.get(sec, sec)
        items.append((t, sec, ind))
    items += [(f'({chr(97 + k)})\t{t}', cca, (400, 400)) for k, t in enumerate(CCA.split('\n'))]
    out = [row([cell(w[0], 'Content', True, 'center', LINE, LINE, right=True),
                cell(w[1], 'Sections', True, 'center', LINE, LINE, left=True)], True, 330)]
    for k, (t, sec, ind) in enumerate(items):
        b, bold = LINE if k == len(items) - 1 else DOT, t[0] == '#'
        if sec: out.append(row([cell(w[0], t, False, 'left', None, b, right=True, ind=ind, keep=False),
                                cell(w[1], sec, False, 'center', None, b, left=True, keep=False)], height=315))
        else: out.append(row([cell(sum(w), t.lstrip('#'), bold, 'left', None, b, span=2, ind=ind)], height=315))
    return grid(w, out, 80)

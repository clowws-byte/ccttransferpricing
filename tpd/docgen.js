/* Builds the Word draft. Needs window.docx (vendor/docx.umd.js). */
window.TPDocgen = async function (j, ctx) {
  const D = window.docx, C = ctx.calc;
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle, HeadingLevel, LevelFormat, SimpleField, TableOfContents, Footer, PageNumber, PageBreak } = D;
  const RM = C.fmtRM, PCT = C.fmtPct, N = C.num;
  const FONT = 'Arial', SZ = 20, W = 9026;
  const fye = j.fye ? new Date(j.fye + 'T00:00:00') : null;
  const fyeText = fye ? fye.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '[FYE]';
  const yr = (j.fye || '').slice(0, 4) || '[year]';
  const client = j.client || '[Client name]';

  // text with [placeholders] highlighted
  const runs = (t, o = {}) => String(t ?? '').split(/(\[[^\]]+\])/).filter(Boolean).map(s => new TextRun({ text: s, font: FONT, size: SZ, ...o, ...(s.startsWith('[') ? { highlight: 'yellow' } : {}) }));
  const P = (t, o = {}) => new Paragraph({ children: runs(t, o.run), alignment: AlignmentType.JUSTIFIED, spacing: { after: 160, line: 264 }, ...o.para });
  const paras = t => String(t || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).flatMap(block => {
    const lines = block.split('\n');
    if (lines.every(l => /^\s*[-•*]\s+/.test(l))) return lines.map(l => new Paragraph({ numbering: { reference: 'bul', level: 0 }, children: runs(l.replace(/^\s*[-•*]\s+/, '')), spacing: { after: 80 } }));
    if (lines.length === 1 && block.length < 70 && !/[.:;\]]$/.test(block) && !block.includes('[')) return [new Paragraph({ heading: HeadingLevel.HEADING_3, children: runs(block, { bold: true }), spacing: { before: 160, after: 100 }, keepNext: true })];
    return [P(lines.join(' '))];
  });
  const H1 = t => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: t, font: FONT, size: 24, bold: true })], spacing: { before: 240, after: 160 }, keepNext: true, pageBreakBefore: true });
  const H2 = t => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: t, font: FONT, size: SZ, bold: true })], spacing: { before: 200, after: 120 }, keepNext: true });
  const CAP = t => new Paragraph({ children: [new TextRun({ text: 'Figure ', font: FONT, size: 18, bold: true }), new SimpleField('SEQ Figure \\* ARABIC', '1'), new TextRun({ text: ': ' + t, font: FONT, size: 18, bold: true })], spacing: { before: 60, after: 200 } });
  const ph = t => '[' + t + ']';

  const b = { style: BorderStyle.SINGLE, size: 4, color: '000000' }, dot = { style: BorderStyle.DOTTED, size: 4, color: '000000' }, none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  function table(widths, rows, opt = {}) {
    const total = widths.reduce((a, c) => a + c, 0), scale = W / total, ws = widths.map(w => Math.round(w * scale));
    return new Table({
      width: { size: ws.reduce((a, c) => a + c, 0), type: WidthType.DXA }, columnWidths: ws,
      rows: rows.map((row, i) => new TableRow({
        tableHeader: i === 0, cantSplit: true,
        children: row.map((cell, c) => {
          const hdr = i === 0, bold = hdr || (opt.bold || []).includes(i);
          const right = !hdr && (opt.right || []).includes(c);
          return new TableCell({
            width: { size: ws[c], type: WidthType.DXA }, margins: { top: 40, bottom: 40, left: 80, right: 80 },
            borders: { top: i <= 1 ? b : dot, bottom: i === rows.length - 1 ? b : dot, left: c === 0 ? none : dot, right: c === row.length - 1 ? none : dot },
            children: [new Paragraph({ alignment: hdr ? AlignmentType.CENTER : right ? AlignmentType.RIGHT : AlignmentType.LEFT, children: runs(cell, { bold }) })],
          });
        }),
      })),
    });
  }

  const o = C.operating(j.fs), r = ctx.range, t = ctx.totals;
  const kids = [];
  const add = (...x) => kids.push(...x.flat());

  // cover
  add(new Paragraph({ spacing: { before: 2400 }, children: [] }));
  add(new Paragraph({ children: [new TextRun({ text: client.toUpperCase(), font: FONT, size: 36, bold: true, color: '0B1F3A' })], spacing: { after: 240 } }));
  add(new Paragraph({ children: [new TextRun({ text: (ctx.level.level === 'full' ? 'Contemporaneous' : 'Minimum Contemporaneous') + ' Transfer Pricing Documentation', font: FONT, size: 28, color: '0078A8' })], spacing: { after: 120 } }));
  add(new Paragraph({ children: [new TextRun({ text: 'For the financial year ended ' + fyeText, font: FONT, size: 24 })], spacing: { after: 600 } }));
  add(new Paragraph({ children: [new TextRun({ text: 'DRAFT – for discussion', font: FONT, size: 20, bold: true, highlight: 'yellow' })] }));
  add(new Paragraph({ children: [new TextRun({ text: 'Prepared by ' + (j.prepared || 'CCT') + ' · ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), font: FONT, size: 18, color: '5B6B80' })] }));
  add(new Paragraph({ children: [new PageBreak()] }));
  add(new Paragraph({ children: [new TextRun({ text: 'Table of contents', font: FONT, size: 24, bold: true })], spacing: { after: 200 } }));
  add(new TableOfContents('Table of contents', { hyperlink: true, headingStyleRange: '1-2' }));

  // 1 executive summary
  add(H1('1. Executive Summary'));
  add(P(`${client} ("the Company") ${o ? `recorded revenue of RM${RM(o.revenue)}` : 'recorded revenue of [RM•]'}${N(j.fs.prevRevenue) !== null ? ` (FYE ${+yr - 1}: RM${RM(N(j.fs.prevRevenue))})` : ''} and ${o && o.pbt !== null ? (o.pbt < 0 ? `a loss before taxation of RM${RM(-o.pbt)}` : `a profit before taxation of RM${RM(o.pbt)}`) : 'a [profit/loss] before taxation of [RM•]'} for the financial year ended ${fyeText}. The controlled transactions for the review period are summarised below.`));
  const tx = j.txns.map(x => [`${x.type}${x.party ? ' – ' + x.party : ''}${x.country ? ' (' + x.country + ')' : ''}${x.supported ? '' : ' [not in audited FS – confirm]'}`, RM(Math.abs(N(x.amount) || 0))]);
  add(table([6000, 3026], [['Controlled transactions', `FYE ${yr} (RM)`], ...(tx.length ? tx : [[ph('CCT to list transactions'), '']]), ['Total controlled transactions', RM(t.all)]], { right: [1], bold: [tx.length + 1] }));
  add(CAP('Summary of controlled transactions'));
  if (j.fa.length) {
    add(table([6000, 3026], [['Financial assistance (balances as at ' + fyeText + ')', 'RM'], ...j.fa.map(f => [`${f.dir === 'provided' ? 'Provided to' : 'Received from'} ${f.party || ph('party')}`, RM(N(f.cf))]), ['Total', RM(t.faBal)]], { right: [1], bold: [j.fa.length + 1] }));
    add(CAP('Summary of financial assistance'));
  }
  add(H2('Conclusion'));
  add(paras(j.narrative?.exec || ph('CCT to write the conclusion: state whether the controlled transactions are consistent with the arm\'s length principle, and management\'s position on any result outside the range')));

  // 2 introduction
  add(H1('2. Introduction and Scope'));
  add(paras(j.narrative?.intro || `This report has been prepared to document the transfer pricing policies of ${client} for the financial year ended ${fyeText} in accordance with section 140A of the Income Tax Act 1967, the Income Tax (Transfer Pricing) Rules 2023 and the Malaysia Transfer Pricing Guidelines 2024.`));
  add(H2('Documentation requirement'));
  add(P(`${ctx.level.label}. ${ctx.level.why} Gross business income for the year was RM${RM(N(j.gbi) ?? (o ? o.revenue : null))} and total controlled transactions were RM${RM(t.all)}.`));

  // 3 overview
  add(H1('3. Group and Company Overview'));
  add(H2('Group overview'));
  add(paras(j.narrative?.group || ph('CCT to update the group overview from the group Master File: revenue, countries, employees, market and restructuring during the year')));
  add(H2('Company overview and functions'));
  add(paras(j.narrative?.company || ph('CCT to update the company overview: principal activities, shareholding, directors, share capital changes, customers, suppliers, organisation chart, headcount and functions')));

  // 4 controlled transactions
  add(H1('4. Controlled Transactions and Pricing Policies'));
  add(paras(j.narrative?.txn || ph('CCT to describe each controlled transaction: nature, counterparty, pricing mechanism, benefit received and arm\'s length support')));
  if (o) {
    add(H2('Operating result of the Company'));
    const rows = [['Particulars', `FYE ${yr} (RM)`], ['Revenue', RM(o.revenue)], ['Operating profit / (loss)', RM(o.op)], ['Operating margin', PCT(o.om)]];
    if (N(j.fs.royalty)) rows.push(['Operating profit / (loss) before royalty', RM(o.opPre)], ['Operating margin before royalty', PCT(o.omPre)]);
    add(table([6000, 3026], rows, { right: [1] }));
    add(CAP('Operating result for the review period (excluding interest income and finance costs)'));
  }
  const rs = ctx.setRange(j.sets.find(s => s.id === j.royalty.set));
  if (j.royalty.rate || rs) {
    add(H2('Royalty'));
    const rate = N(j.royalty.rate), rateD = rate === null ? null : (/%/.test(j.royalty.rate) || Math.abs(rate) <= 1 ? rate : rate / 100);
    add(P(`The Company pays a royalty of ${rateD === null ? ph('rate') : PCT(rateD)} of revenue${o && rateD !== null ? `, being RM${RM(o.revenue * rateD)} for the year` : ''}${N(j.royalty.recorded) !== null ? ` (recorded: RM${RM(N(j.royalty.recorded))})` : ''}.`));
    if (rs) {
      const set = j.sets.find(s => s.id === j.royalty.set);
      add(table([5000, 4026], [['Statistic', set.name || 'Group benchmark'], ['Number of observations', String(rs.n)], ['Minimum', PCT(rs.min)], ['37.5th percentile', PCT(rs.p375)], ['Median (mid-point)', PCT(rs.median)], ['62.5th percentile', PCT(rs.p625)], ['Maximum', PCT(rs.max)]], { right: [1] }));
      add(CAP((set.name || 'Group benchmark') + ' – arm\'s length range'));
      if (o) add(P(`The Company's operating margin was ${PCT(o.omPre)} before royalty and ${PCT(o.om)} after royalty, compared with the arm's length range of ${PCT(rs.p375)} to ${PCT(rs.p625)}.` + (o.omPre < rs.p375 ? ' ' + ph('CCT to explain: the margin before royalty is below the group range, so the group royalty argument is not met on a stand-alone basis this year') : '')));
    }
  }
  const msSet = j.sets.find(s => s.id === j.mgmt.set), ms = ctx.setRange(msSet);
  if (j.mgmt.markup || ms) {
    add(H2('Management fees'));
    const mu = N(j.mgmt.markup), muD = mu === null ? null : (/%/.test(j.mgmt.markup) || Math.abs(mu) <= 1 ? mu : mu / 100);
    add(P(`Management fees are charged at cost plus a mark-up of ${muD === null ? ph('mark-up') : PCT(muD)}.` + (ms ? ` The arm's length range of full cost mark-up from the ${msSet.name || 'group benchmark'} is ${PCT(ms.p375)} to ${PCT(ms.p625)} (median ${PCT(ms.median)}); the mark-up ${muD !== null ? (C.position(muD, ms) === 'within' ? 'falls within' : 'falls ' + C.position(muD, ms)) : ph('falls within/outside')} the range.` : '')));
  }
  const L = C.loan(j.loan);
  if (L.months.some(m => m.totalN !== null)) {
    add(H2('Interest on intercompany loan'));
    add(P(`Interest on the loan from ${j.loan.party || ph('lender')} is charged monthly at the reference rate plus a fixed margin of ${j.loan.margin || ph('margin')}. The rates applied ranged from ${PCT(L.rateMin)} to ${PCT(L.rateMax)}, compared with Bank Negara Malaysia's weighted average lending rate of ${PCT(L.alrMin)} to ${PCT(L.alrMax)}. ${ph('CCT to explain the spread: unsecured loan, borrower credit standing, cross-border, group interest rate model')}`));
    add(table([1800, 1800, 1800, 1800, 1826], [['Period', 'Reference rate (A)', 'Margin (B)', 'Total rate (A+B)', 'ALR'], ...L.months.filter(m => m.totalN !== null).map(m => [m.m, PCT(m.ref), j.loan.margin || '', PCT(m.totalN), m.alrN === null ? '[•]' : PCT(m.alrN)])], { right: [1, 2, 3, 4] }));
    add(CAP('Interest rate charged during the review period'));
  }
  if (j.fa.length) {
    add(H2('Financial assistance'));
    add(table([2600, 1600, 1600, 1600, 1626], [['Related party', 'b/f (RM)', 'Additions (RM)', 'Repayments (RM)', 'c/f (RM)'], ...j.fa.map(f => [`${f.party || ph('party')} (${f.dir})`, RM(N(f.bf)), RM(N(f.add)), RM(N(f.repay)), RM(N(f.cf))])], { right: [1, 2, 3, 4] }));
    add(CAP('Movement of financial assistance'));
  }

  // 5 benchmarking
  if (j.comps.length) {
    add(H1('5. Benchmarking Analysis'));
    add(P('The Company has been selected as the tested party, as it is the less complex party to the controlled transactions and reliable financial data is available. The transactional net margin method has been applied with the operating margin as the profit level indicator (MTPG 2024 para 3.39). Operating profit excludes non-operating items such as interest income and finance costs (para 3.45). Comparable companies have financial years ending within six months of the Company\'s financial year end (para 4.7).'));
    add(table([3600, 1500, 1300, 2626], [['Company', 'FYE', 'OM', 'Result'], ...j.comps.map(c => [c.name || '', c.fye || '', c.pli || '', c.accepted !== false ? 'Accepted' + (c.reason ? ' – ' + c.reason : '') : 'Rejected – ' + (c.reason || ph('reason'))])], { right: [2] }));
    add(CAP('Comparable companies reviewed'));
    if (r) {
      add(table([5500, 3526], [['Operating margin', `FYE ${yr}`], ['Number of accepted comparables', String(r.n)], ['62.5th percentile', PCT(r.p625)], ['Median (mid-point)', PCT(r.median)], ['37.5th percentile', PCT(r.p375)], [client, o ? PCT(o.om) : '[•]']], { right: [1], bold: [5] }));
      add(CAP('Arm\'s length range – percentiles calculated with PERCENTILE.INC (MTPG 2024 paras 2.12–2.13)'));
      if (o) {
        const pos = C.position(o.om, r), a = C.adjustment(o.revenue, o.op, r.median);
        add(P(`The Company's operating margin of ${PCT(o.om)} ${pos === 'within' ? 'falls within' : 'falls ' + pos} the arm's length range of ${PCT(r.p375)} to ${PCT(r.p625)}.` + (pos !== 'within' ? ` Under the TP Rules 2023 and MTPG 2024 para 2.12, the Director General may adjust the result to the median of ${PCT(r.median)}, which indicates an adjustment of RM${RM(a.adj)}.` : '')));
      }
    }
    add(H2('Conclusion'));
    add(paras(j.narrative?.bench || ph('CCT to write the benchmarking conclusion and management\'s position')));
  }

  // appendix
  const open = ctx.checks.filter(c => !c.done).map(c => c.text).concat(j.manual.filter(m => !m.done).map(m => m.text));
  if (open.length) {
    add(H1('Appendix – Open Items'));
    add(P('[Remove this appendix before the report is finalised.]'));
    open.forEach(t => add(new Paragraph({ numbering: { reference: 'num', level: 0 }, children: runs(t), spacing: { after: 80 } })));
  }
  add(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 400 }, children: [new TextRun({ text: '<<End of Report>>', font: FONT, size: SZ, bold: true })] }));

  const doc = new Document({
    features: { updateFields: true },
    styles: {
      default: { document: { run: { font: FONT, size: SZ } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 24, bold: true, color: '0B1F3A' }, paragraph: { spacing: { before: 240, after: 160 }, keepNext: true, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: SZ, bold: true }, paragraph: { spacing: { before: 200, after: 120 }, keepNext: true, outlineLevel: 1 } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: SZ, bold: true }, paragraph: { spacing: { before: 160, after: 100 }, keepNext: true, outlineLevel: 2 } },
      ],
    },
    numbering: { config: [
      { reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
      { reference: 'num', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
    ] },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: client + ' – TPD FYE ' + yr + ' – Page ', font: FONT, size: 16, color: '5B6B80' }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: '5B6B80' })] })] }) },
      children: kids,
    }],
  });
  return Packer.toBlob(doc);
};

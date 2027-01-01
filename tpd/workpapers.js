/* TPD Preparation: internal workpapers in Excel, with live formulas. Needs ExcelJS and calc.js. */
window.TPD_BOOK = async function (d, x) {
  'use strict';
  const T = window.TPD, wb = new ExcelJS.Workbook(), B = T.benchmark(d), RM = '#,##0;(#,##0);-', PC = '0.00%;(0.00%)', F = (formula, result) => ({ formula, result: result ?? undefined }), N = (v) => T.num(v);
  const H = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF101A33' } }, INP = { color: { argb: 'FF0000FF' } };
  const sheet = (name, title, widths, note) => { const s = wb.addWorksheet(name); s.columns = widths.map((width) => ({ width })); s.addRow([title]).font = { bold: true, size: 14 }; s.addRow([`${d.client}, year ended ${d.fye}. INTERNAL, not for the client or the IRBM.${note ? ' ' + note : ''}`]).font = { italic: true, color: { argb: 'FF666666' } }; s.addRow([]); return s; };
  const head = (s, a) => { const r = s.addRow(a); r.eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = H; c.alignment = { wrapText: true, vertical: 'middle' }; }); return r.number; };
  const wrap = (r) => { r.alignment = { wrapText: true, vertical: 'top' }; };
  const fmt = (r, cols, f) => cols.forEach((c) => { const k = r.getCell(c); k.numFmt = f; if (k.type !== ExcelJS.ValueType.Formula) k.font = INP; });

  let s = sheet('Open points', 'Open points', [8, 90, 14, 12, 12, 50]);
  head(s, ['No.', 'Point', 'For', 'Priority', 'Status', 'Answer']);
  let n = 0; x.alerts.forEach((a) => wrap(s.addRow([++n, a.t, 'Preparer', a.lvl === 'high' ? 'High' : 'Normal', 'Open', 'Found by the app from the figures'])));
  d.points.filter((p) => p.t).forEach((p) => wrap(s.addRow([++n, p.t, p.who || '', p.pri || '', p.s || 'Open', p.ans || ''])));
  s.addRow([]); head(s, ['', 'Checklist', 'Status', '', '', 'Note']);
  x.CHECK.forEach(([h, L]) => { s.addRow(['', h]).font = { bold: true }; L.forEach(([k, l]) => wrap(s.addRow(['', l, d.check[k]?.s || 'Not started', '', '', d.check[k]?.n || '']))); });

  s = sheet('PLI', 'Tested party profit level indicator', [62, 20, 20], 'Blue figures are typed in.'); head(s, ['RM', 'This year', 'Last year']);
  const at = {}; x.FS.forEach(([k, l]) => { const r = s.addRow([l, N(d.fs.cur[k]), N(d.fs.prev[k])]); at[k] = r.number; fmt(r, [2, 3], RM); }); s.addRow([]);
  const P = ['cur', 'prev'].map((y) => T.pli(d.fs[y])), put = (k, l, f, v, nf) => { const r = s.addRow([l, ...['B', 'C'].map((c, i) => P[i] ? F(f.replace(/\{(\w+)\}/g, (_, q) => c + at[q]), v(P[i])) : null)]); at[k] = r.number; r.font = { bold: true }; [2, 3].forEach((c) => { r.getCell(c).numFmt = nf; }); };
  put('cost', 'Total costs', 'SUM({cos}:{otherExp})-{exclExp}', (p) => p.cost, RM); put('op', 'Operating profit', '{revenue}+{otherOpInc}-{cost}', (p) => p.op, RM);
  put('ncp', 'Total cost mark-up', 'IF({cost}=0,"",{op}/{cost})', (p) => p.ncp, PC); put('om', 'Operating margin', 'IF({revenue}=0,"",{op}/{revenue})', (p) => p.om, PC);
  put('calc', 'Profit before tax, calculated', '{op}-{exclExp}+{exclInc}-{finCost}', (p) => p.pbtCalc, RM); put('diff', 'Difference from audited profit before tax (should be nil)', '{calc}-{pbt}', (p) => p.pbtCalc - T.n0(p.pbt), RM);

  s = sheet('Range', 'Comparable companies and arm’s length range', [34, 13, 16, 16, 16, 16, 16, 14, 14, 12, 12, 44], 'Accepted companies only count.');
  head(s, ['Company', 'Year end', 'Turnover', 'Other operating income', 'Total operating costs', 'One-off items in costs', B.kind === 'om' ? 'Operating margin' : 'Total cost mark-up', 'Related sales %', 'Related purchases %', 'Decision', 'Used in range', 'Checks and reason']);
  const a = s.rowCount + 1; (d.comps.length ? d.comps : [{}]).forEach((c) => { const r = s.addRow([c.name || '', c.fye || '', N(c.rev), N(c.ooi), N(c.cost), N(c.excl)]), i = r.number, v = T.compPli(c, B.kind), t = T.compTests(c, d.fye), base = B.kind === 'om' ? `C${i}` : `(E${i}-F${i})`;
    r.getCell(7).value = F(`IF(OR(C${i}="",E${i}="",${base}=0),"",(C${i}+D${i}-E${i}+F${i})/${base})`, v ?? ''); r.getCell(8).value = N(c.rps); r.getCell(9).value = N(c.rpp); r.getCell(10).value = c.use === 'yes' ? 'Accept' : c.use === 'no' ? 'Reject' : 'Undecided'; r.getCell(11).value = F(`IF(J${i}="Accept",G${i},"")`, c.use === 'yes' ? v ?? '' : '');
    r.getCell(12).value = [...t.fails, t.gaps.length ? 'Missing: ' + t.gaps.join(', ') : '', c.reason || ''].filter(Boolean).join('. '); wrap(r); fmt(r, [3, 4, 5, 6], RM); fmt(r, [8, 9], '0.00'); [7, 11].forEach((c) => { r.getCell(c).numFmt = PC; }); });
  const z = s.rowCount, K = `K${a}:K${z}`; s.addRow([]);
  const line = (l, f, v, nf = PC) => { const r = s.addRow([l, '', F(f, v ?? '')]); r.font = { bold: true }; r.getCell(3).numFmt = nf; return 'C' + r.number; };
  const g = (f) => `IF(COUNT(${K})=0,"",${f})`, lo = line('37.5th percentile', g(`PERCENTILE(${K},0.375)`), B.r?.lo), up = line('62.5th percentile', g(`PERCENTILE(${K},0.625)`), B.r?.up), md = line('Median (mid-point)', g(`(${lo}+${up})/2`), B.r?.med);
  const me = line(d.client, B.own ? `PLI!B${at[B.kind]}` : '""', B.v); line('Position', `IF(OR(${lo}="",${me}=""),"",IF(${me}<${lo},"Below",IF(${me}>${up},"Above","Within")))`, B.pos ? B.pos[0].toUpperCase() + B.pos.slice(1) : '', '@');
  line('Indicative adjustment to the median if below (RM)', `IF(OR(${lo}="",${me}=""),"",IF(${me}<${lo},PLI!B${at[B.kind === 'om' ? 'revenue' : 'cost']}*${md}-PLI!B${at.op},0))`, B.pos ? B.adj ?? 0 : '', RM);

  const th = T.threshold(d); s = sheet('Transactions', 'Controlled transactions and threshold', [20, 14, 40, 18, 16, 18, 18, 18, 30]); head(s, ['Type', 'Direction', 'Related party', 'Country', 'Scope', 'RM', '', '', 'Source']);
  let p = s.rowCount + 1; (d.tx.length ? d.tx : [{}]).forEach((t) => { const r = s.addRow([t.type || '', t.dir || '', t.party || '', t.country || '', t.cb || '', N(t.amt), null, null, t.note || '']); fmt(r, [6], RM); }); let q = s.rowCount;
  const tot = (l, f, v) => { const r = s.addRow([l, '', '', '', '', F(f, v)]); r.font = { bold: true }; r.getCell(6).numFmt = RM; }; tot('Total', `SUM(F${p}:F${q})`, th.all); tot('Cross-border', `SUMIF(E${p}:E${q},"cross",F${p}:F${q})`, th.cross);
  s.addRow([]); head(s, ['Financial assistance', 'Direction', 'Related party', 'Balance b/f', 'Addition', 'Repayment', 'Write-off', 'Balance c/f', 'Out by']);
  p = s.rowCount + 1; (d.fa.length ? d.fa : [{}]).forEach((f) => { const r = s.addRow([f.nature || '', f.dir || '', f.party || '', N(f.bf), N(f.add), N(f.rep), N(f.wo), N(f.cf) ?? (f.party ? T.faClose(f) : null)]), i = r.number; r.getCell(9).value = F(`D${i}+E${i}-F${i}-G${i}-H${i}`, T.faDiff(f) ?? 0); fmt(r, [4, 5, 6, 7, 8, 9], RM); }); q = s.rowCount;
  { const r = s.addRow(['Total', '', '', '', '', '', '', F(`SUM(H${p}:H${q})`, th.fin)]); r.font = { bold: true }; r.getCell(8).numFmt = RM; } s.addRow([]); s.addRow(['Result', '', th.label]).font = { bold: true }; s.addRow(['Reason', '', th.why]);

  if (d.rents.length) { s = sheet('Rent', 'Rent tests', [46, 16, 16, 16, 60]); d.rents.forEach((r0) => { const v = T.rent(r0); s.addRow([r0.place || 'Unnamed property']).font = { bold: true }; head(s, ['Listing', 'Rent, RM', 'Area, sq ft', 'RM per sq ft', 'Link']); const i = s.rowCount + 1;
    ((r0.list || []).length ? r0.list : [{}]).forEach((l) => { const r = s.addRow([l.addr || '', N(l.rent), N(l.area)]), k = r.number; r.getCell(4).value = F(`IF(OR(B${k}="",C${k}="",C${k}=0),"",B${k}/C${k})`, N(l.rent) !== null && N(l.area) ? N(l.rent) / N(l.area) : ''); r.getCell(4).numFmt = '0.00'; r.getCell(5).value = l.link || ''; fmt(r, [2, 3], RM); }); const j = s.rowCount, D4 = `D${i}:D${j}`, row = (l, f, val, nf = '0.00') => { const r = s.addRow([l, '', '', F(f, val ?? '')]); r.font = { bold: true }; r.getCell(4).numFmt = nf; return 'D' + r.number; };
    const l0 = row('37.5th percentile', `IF(COUNT(${D4})=0,"",PERCENTILE(${D4},0.375))`, v.r?.lo), u0 = row('62.5th percentile', `IF(COUNT(${D4})=0,"",PERCENTILE(${D4},0.625))`, v.r?.up), m0 = row('Median (mid-point)', `IF(${l0}="","",(${l0}+${u0})/2)`, v.r?.med);
    const c = s.addRow([`Client, rent ${r0.dir || ''}`, N(r0.rent), N(r0.area)]), k = c.number; c.getCell(4).value = F(`IF(OR(B${k}="",C${k}="",C${k}=0),"",B${k}/C${k})`, v.own ?? ''); c.getCell(4).numFmt = '0.00'; fmt(c, [2, 3], RM);
    const bad = r0.dir === 'received' ? `D${k}<${l0}` : `D${k}>${u0}`; row('Indicative adverse effect for the year, to the median (RM)', `IF(OR(D${k}="",${l0}=""),"",IF(${bad},ABS(D${k}-${m0})*C${k}*${N(r0.months) || 12},0))`, v.r && v.own !== null ? v.effect ?? 0 : '', RM); s.addRow([]); }); }
  if (d.loans.length) { s = sheet('Loan interest', 'Interest rate tests', [34, 16, 20, 16]); d.loans.forEach((l) => { s.addRow([`${l.lender || '?'} to ${l.borrower || '?'}, interest ${l.dir || ''}`]).font = { bold: true }; head(s, ['Period', 'Rate charged, %', 'Average lending rate, %', 'Difference']); T.loan(l).rows.forEach((x0) => { const r = s.addRow([x0.period || '', x0.r, x0.a]), k = r.number; r.getCell(4).value = F(`IF(OR(B${k}="",C${k}=""),"",B${k}-C${k})`, x0.r !== null && x0.a !== null ? x0.r - x0.a : ''); fmt(r, [2, 3, 4], '0.00'); }); s.addRow([]); }); }
  for (const w of wb.worksheets) { w.views = [{ state: 'frozen', ySplit: 2 }]; w.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }; }
  const buf = await wb.xlsx.writeBuffer(); return window.TPD_RAW ? buf : new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
};

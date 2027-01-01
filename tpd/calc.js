/* TPD Preparation: calculations only, no page code. Rules follow the tpd-preparation skill
   (TP Rules 2023, MTPG 2024). Works in the browser (window.TPD) and in Node for the tests. */
(function (root) {
  'use strict';
  const num = (v) => {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    let s = String(v).replace(/RM|,|\s/gi, '');
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (s === '' || s === '-') return null;
    const n = Number(s);
    return Number.isFinite(n) ? (neg ? -n : n) : null;
  };
  const n0 = (v) => num(v) || 0;
  const sum = (a, f) => a.reduce((t, x) => t + n0(f ? f(x) : x), 0);
  const ymd = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? [+m[1], +m[2], +m[3]] : null; };

  /* Same as Excel PERCENTILE.INC */
  function pct(values, p) {
    const a = values.slice().sort((x, y) => x - y);
    if (!a.length) return null;
    const k = (a.length - 1) * p, i = Math.floor(k);
    return a[i] + (k - i) * (a[Math.min(i + 1, a.length - 1)] - a[i]);
  }
  /* 37.5th to 62.5th percentile. The median is the mid-point of the two, not the statistical median. */
  function range(values) {
    const a = values.filter((v) => v !== null && Number.isFinite(v));
    if (!a.length) return null;
    const lo = pct(a, 0.375), up = pct(a, 0.625);
    return { n: a.length, lo, up, med: (lo + up) / 2 };
  }
  const where = (v, r) => (v === null || !r) ? null : v < r.lo - 1e-9 ? 'below' : v > r.up + 1e-9 ? 'above' : 'within';

  /* Tested party. One cost base for it and for every comparable: total costs = cost of sales + operating expenses,
     less one-off or non-business items inside them. Recurring other operating income counts in profit, not against costs. */
  function pli(f) {
    f = f || {};
    const rev = num(f.revenue);
    if (rev === null) return null;
    const gross = n0(f.cos) + n0(f.distribution) + n0(f.admin) + n0(f.otherExp);
    const cost = gross - n0(f.exclExp);
    const op = rev + n0(f.otherOpInc) - cost;
    const pbtCalc = op - n0(f.exclExp) + n0(f.exclInc) - n0(f.finCost);
    const pbt = num(f.pbt);
    return { rev, cost, op, om: rev ? op / rev : null, ncp: cost ? op / cost : null, gp: rev - n0(f.cos),
      pbtCalc, pbt, diff: pbt === null ? null : pbtCalc - pbt };
  }
  function compPli(c, kind) {
    const rev = num(c.rev), cost = num(c.cost);
    if (rev === null || cost === null) return null;
    const base = cost - n0(c.excl), op = rev + n0(c.ooi) - base;
    const d = kind === 'om' ? rev : base;
    return d ? op / d : null;
  }
  /* Year ends within 6 months of the tested party's (MTPG para 4.7) */
  function fyeGap(a, b) {
    const x = ymd(a), y = ymd(b);
    return x && y ? Math.abs((x[0] - y[0]) * 12 + x[1] - y[1]) : null;
  }
  function compTests(c, fye) {
    const fails = [], gaps = [];
    const g = fyeGap(c.fye, fye);
    if (g === null) gaps.push('year end'); else if (g > 6) fails.push('Year end is more than 6 months from the tested party’s');
    for (const [k, l] of [['rps', 'Related party sales'], ['rpp', 'Related party purchases']]) {
      const v = num(c[k]);
      if (v === null) gaps.push(l.toLowerCase() + ' %'); else if (v > 20) fails.push(l + ' above 20%');
    }
    if (c.fn === 'no') fails.push('Different main function'); else if (c.fn !== 'yes') gaps.push('main function');
    if (compPli(c, 'ncp') === null) gaps.push('turnover and total costs');
    return { fails, gaps, stale: g !== null && g > 6 };
  }
  function benchmark(d) {
    const kind = d.pli === 'om' ? 'om' : 'ncp';
    const own = pli(d.fs && d.fs.cur), v = own ? own[kind] : null;
    const acc = (d.comps || []).filter((c) => c.use === 'yes').map((c) => ({ c, v: compPli(c, kind), t: compTests(c, d.fye) }));
    const ok = acc.filter((a) => a.v !== null);
    const r = range(ok.map((a) => a.v)), pos = where(v, r);
    const flips = pos && ok.length > 1 ? ok.filter((a, i) => where(v, range(ok.filter((_, j) => j !== i).map((x) => x.v))) !== pos).map((a) => a.c.name || 'Unnamed company') : [];
    const base = own ? (kind === 'om' ? own.rev : own.cost) : null;
    return { kind, own, v, acc, r, pos, flips, missing: acc.length - ok.length,
      stale: acc.filter((a) => a.t.stale || a.t.gaps.includes('year end')).length,
      adj: pos === 'below' ? base * r.med - own.op : null };
  }

  const faClose = (f) => { const c = num(f.cf); return c !== null ? c : n0(f.bf) + n0(f.add) - n0(f.rep) - n0(f.wo); };
  /* No movement entered (usual for a guarantee) means there is nothing to check. */
  const faDiff = (f) => num(f.cf) === null || ['bf', 'add', 'rep', 'wo'].every((k) => num(f[k]) === null) ? null : n0(f.bf) + n0(f.add) - n0(f.rep) - n0(f.wo) - n0(f.cf);
  function threshold(d) {
    const own = pli(d.fs && d.fs.cur);
    const rev = num(d.gross) !== null ? num(d.gross) : own ? own.rev : null;
    const tx = d.tx || [], fa = d.fa || [];
    const all = sum(tx, (t) => t.amt), cross = sum(tx.filter((t) => t.cb === 'cross'), (t) => t.amt), fin = sum(fa, faClose);
    const peak = sum(fa, (f) => Math.max(faClose(f), n0(f.bf) + n0(f.add)));
    const out = { rev, all, cross, domestic: all - cross, fin, peak, total: all + fin };
    const set = (level, label, why) => Object.assign(out, { level, label, why });
    if (!tx.length && !fa.length) return set('unknown', 'Enter the controlled transactions', '');
    if (d.ex15 === 'yes') return set('exempt', 'CTPD not required (para 1.5)', 'You confirmed that the domestic exemption in para 1.5(d) applies.');
    if (fin > 50e6) return set('full', 'Full CTPD (para 1.7(b))', 'Controlled financial assistance is above RM50 million.');
    if (cross >= 10e6 && rev === null) return set('unknown', 'Enter the gross business income', 'Cross-border controlled transactions are RM10 million or more.');
    if (rev > 30e6 && cross >= 10e6) return set('full', 'Full CTPD (para 1.7(a))', 'Gross business income is above RM30 million and cross-border controlled transactions are RM10 million or more.');
    if (out.total <= 1e6) return set('exempt', 'CTPD not required (para 1.5)', 'Total controlled transactions, financial assistance included, are RM1 million or less.');
    return set('minimum', 'Minimum CTPD (para 11.12)', 'Not exempt, and below both limits in para 1.7.');
  }

  function rent(p) {
    const area = num(p.area), own = num(p.rent) !== null && area ? num(p.rent) / area : null;
    const L = (p.list || []).filter((l) => num(l.rent) !== null && num(l.area)).map((l) => num(l.rent) / num(l.area));
    const r = range(L), pos = where(own, r);
    const keys = (p.list || []).map((l) => `${num(l.rent)}|${num(l.area)}`).filter((k) => !/null/.test(k));
    const against = (p.dir === 'paid' && pos === 'above') || (p.dir === 'received' && pos === 'below');
    return { own, r, pos, against, effect: against ? Math.abs(own - r.med) * area * (num(p.months) || 12) : null, dup: new Set(keys).size < keys.length };
  }
  function loan(l) {
    const rows = (l.rows || []).map((x) => ({ ...x, r: num(x.rate), a: num(x.alr) })).filter((x) => x.r !== null || x.a !== null);
    const gap = rows.filter((x) => x.r === null || x.a === null).length;
    const against = rows.filter((x) => x.r !== null && x.a !== null && (l.dir === 'received' ? x.r < x.a : x.r > x.a));
    return { rows, gap, against };
  }

  /* Return due date: 7 months after the year end. A starting point only: staff check it against the IRBM's own dates. */
  function dueDate(fye) {
    const x = ymd(fye); if (!x) return '';
    const end = new Date(Date.UTC(x[0], x[1] - 1 + 8, 0));
    const monthEnd = x[2] === new Date(Date.UTC(x[0], x[1], 0)).getUTCDate();
    if (!monthEnd) end.setUTCDate(Math.min(x[2], end.getUTCDate()));
    return end.toISOString().slice(0, 10);
  }
  const relPct = (rows) => { const t = sum(rows, (r) => r.amt); return t ? sum(rows.filter((r) => r.rel === 'yes'), (r) => r.amt) / t * 100 : null; };

  const rm = (v, dp = 0) => v === null || v === undefined || !Number.isFinite(v) ? '–'
    : (v < -0.005 ? '(' : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }) + (v < -0.005 ? ')' : '');
  const pc = (v) => v === null || v === undefined || !Number.isFinite(v) ? '–' : (v < 0 ? '(' : '') + Math.abs(v * 100).toFixed(2) + '%' + (v < 0 ? ')' : '');

  /* Problems the figures show by themselves. Internal: shown in the app and the workpapers, never in the report. */
  function alerts(d, today) {
    const A = [], add = (lvl, tab, t) => A.push({ lvl, tab, t });
    const due = d.due || dueDate(d.fye);
    if (due && today > due) add('high', 'overview', `The tax return due date (${due}) has passed, so the report can no longer be contemporaneous (para 11.2). Do not backdate it.`);
    const b = benchmark(d), th = threshold(d);
    if (b.own && b.own.diff !== null && Math.abs(b.own.diff) >= 2) add('high', 'accounts', `The profit figures do not agree to profit before tax: difference RM${rm(b.own.diff)}.`);
    const s = (d.sof && d.sof.cur) || {};
    if (Object.keys(s).some((k) => num(s[k]) !== null)) {
      const assets = sum(['ppe', 'otherNca', 'inventory', 'receivables', 'cash', 'otherCa'], (k) => s[k]), le = sum(['payables', 'stDebt', 'otherCl', 'ltDebt', 'otherNcl', 'equity'], (k) => s[k]);
      if (Math.abs(assets - le) >= 2) add('high', 'accounts', `The balance sheet does not balance: difference RM${rm(assets - le)}.`);
    }
    const cu = d.customers || [], su = d.suppliers || [];
    if (cu.length && b.own && Math.abs(sum(cu, (x) => x.amt) - b.own.rev) >= cu.length) add('high', 'transactions', `Customers add up to RM${rm(sum(cu, (x) => x.amt))}, but revenue is RM${rm(b.own.rev)}.`);
    if (su.length && num(d.purchases) !== null && Math.abs(sum(su, (x) => x.amt) - num(d.purchases)) >= su.length) add('high', 'transactions', `Suppliers add up to RM${rm(sum(su, (x) => x.amt))}, but total purchases are RM${rm(num(d.purchases))}.`);
    for (const [rows, type, word] of [[cu, 'Sales', 'customer'], [su, 'Purchases', 'supplier']]) {
      const listed = sum(rows.filter((x) => x.rel === 'yes'), (x) => x.amt), tx = sum((d.tx || []).filter((t) => t.type === type), (t) => t.amt);
      if (rows.length && Math.abs(listed - tx) >= rows.length) add('high', 'transactions', `Related party ${type.toLowerCase()}: RM${rm(tx)} in the transactions, RM${rm(listed)} in the ${word} table.`);
    }
    (d.tx || []).forEach((t) => { if (num(t.amt) !== null && !t.cb) add('mid', 'transactions', `${t.type || 'Transaction'} with ${t.party || 'a related party'}: say whether it is domestic or cross-border.`); });
    (d.fa || []).forEach((f) => { const x = faDiff(f); if (x !== null && Math.abs(x) >= 2) add('high', 'transactions', `Financial assistance, ${f.party || 'unnamed party'}: the movement is out by RM${rm(x)}.`); });
    if (th.peak > 50e6 && th.fin <= 50e6) add('mid', 'transactions', 'Financial assistance went above RM50 million before repayments. Check which amount para 1.7(b) uses.');
    if (th.level !== 'unknown' && th.cross === 0 && th.all > 0 && !d.ex15) add('mid', 'transactions', 'All transactions are domestic. Read para 1.5(d) in full and record whether the exemption applies.');
    if (b.acc.length) {
      if (b.stale) add('high', 'tests', `${b.stale} accepted ${b.stale === 1 ? 'company has' : 'companies have'} a year end that is missing or more than 6 months away. The result is provisional.`);
      if (b.missing) add('high', 'tests', `${b.missing} accepted ${b.missing === 1 ? 'company has' : 'companies have'} no turnover or total costs and ${b.missing === 1 ? 'is' : 'are'} left out of the range.`);
      b.acc.forEach((a) => { const f = a.t.fails.filter((x) => !/^Year end/.test(x)); if (f.length) add('high', 'tests', `${a.c.name || 'Unnamed company'} is accepted but fails a test: ${f.join('; ')}.`); });
      if (b.acc.length < 5) add('mid', 'tests', `Only ${b.acc.length} accepted ${b.acc.length === 1 ? 'company' : 'companies'}. Say so in the report.`);
      if (b.flips.length) add('mid', 'tests', `Removing ${b.flips.length === 1 ? b.flips[0] : 'any one of ' + b.flips.join(', ')} would change the conclusion.`);
      if (b.pos === 'below') add('high', 'tests', `The result is below the range. Indicative adjustment to the median: RM${rm(b.adj)}.`);
    }
    (d.rents || []).forEach((p) => {
      const x = rent(p), n = p.place || 'Unnamed property';
      if (x.against) add('high', 'tests', `${n}: the rent ${p.dir} is ${x.pos} the range. Indicative effect RM${rm(x.effect)} for the year. Ask for a valuation.`);
      else if (!x.r || x.own === null) add('mid', 'tests', `${n}: no rent test yet. Floor area, rent and independent listings are needed.`);
      if (x.dup) add('mid', 'tests', `${n}: two listings have the same rent and area. Check for a duplicate.`);
    });
    (d.loans || []).forEach((l) => {
      const x = loan(l), n = `Loan, ${l.lender || '?'} to ${l.borrower || '?'}`;
      if (!x.rows.length || x.gap) add('mid', 'tests', `${n}: enter the rate charged and the Bank Negara average lending rate for the same period.`);
      if (x.against.length) add('high', 'tests', `${n}: the rate is ${l.dir === 'received' ? 'below' : 'above'} the average lending rate in ${x.against.length} ${x.against.length === 1 ? 'period' : 'periods'}.`);
    });
    return A.sort((p, q) => (p.lvl === 'high' ? 0 : 1) - (q.lvl === 'high' ? 0 : 1));
  }

  root.TPD = { num, n0, sum, pct, range, where, pli, compPli, compTests, fyeGap, benchmark, threshold, faClose, faDiff, rent, loan, dueDate, relPct, alerts, rm, pc };
})(typeof window !== 'undefined' ? window : globalThis);

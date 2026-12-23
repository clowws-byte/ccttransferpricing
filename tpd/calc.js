/* Pure calculations for the TP documentation workbench. No DOM. */
(function (root) {
  const num = v => {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim().replace(/,/g, '').replace(/RM/i, '').trim();
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    let pct = false;
    if (s.endsWith('%')) { pct = true; s = s.slice(0, -1); }
    const n = Number(s);
    if (!isFinite(n) || s === '') return null;
    return (neg ? -n : n) / (pct ? 100 : 1);
  };
  const sum = a => a.reduce((t, x) => t + (num(x) || 0), 0);

  // Excel PERCENTILE.INC
  function pctInc(values, p) {
    const a = values.map(num).filter(v => v !== null).sort((x, y) => x - y);
    if (!a.length) return null;
    const pos = (a.length - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos);
    return a[lo] + (a[hi] - a[lo]) * (pos - lo);
  }

  // Malaysian arm's length range (TP Rules 2023; MTPG 2024 paras 2.12-2.13)
  function range(values) {
    const a = values.map(num).filter(v => v !== null);
    if (!a.length) return null;
    const p375 = pctInc(a, 0.375), p625 = pctInc(a, 0.625);
    return {
      n: a.length, min: Math.min(...a), max: Math.max(...a),
      p25: pctInc(a, 0.25), p375, p50: pctInc(a, 0.5), p625, p75: pctInc(a, 0.75),
      median: (p375 + p625) / 2,
    };
  }

  function position(value, r) {
    if (value === null || value === undefined || !r) return null;
    if (value < r.p375 - 1e-12) return 'below';
    if (value > r.p625 + 1e-12) return 'above';
    return 'within';
  }

  // Operating profit excludes other (interest) income and finance costs
  function operating(fs) {
    const f = k => num(fs && fs[k]);
    const rev = f('revenue');
    if (rev === null) return null;
    const cos = f('cos') || 0, admin = f('admin') || 0, oth = f('otherExp') || 0;
    const op = rev - cos - admin - oth;
    const roy = f('royalty') || 0;
    const opPre = op + roy;
    const pbtCalc = op + (f('otherInc') || 0) - (f('finCost') || 0);
    const pbt = f('pbt');
    const totalCost = cos + admin + oth;
    return {
      revenue: rev, gp: rev - cos, op, om: op / rev, opPre, omPre: opPre / rev,
      ncp: totalCost ? op / totalCost : null,
      pbtCalc, pbt, pbtDiff: pbt === null ? null : pbtCalc - pbt,
    };
  }

  // FCMU <-> OM
  const omToMu = om => om / (1 - om);
  const muToOm = mu => mu / (1 + mu);

  // MTPG 2024 paras 1.5, 1.7, 1.8
  function threshold(gbi, cbTxn, fa, allTxn) {
    gbi = num(gbi); cbTxn = num(cbTxn) || 0; fa = num(fa) || 0; allTxn = num(allTxn);
    if (allTxn !== null && allTxn <= 1e6) return { level: 'exempt', label: 'CTPD not required (para 1.5)', why: 'Total controlled transactions RM1 million or less. Confirm how financial assistance balances were counted.' };
    const full = (gbi !== null && gbi > 30e6 && cbTxn >= 10e6) || fa > 50e6;
    if (full) return { level: 'full', label: 'Full CTPD (para 1.7)', why: fa > 50e6 ? 'Financial assistance above RM50 million.' : 'Gross business income above RM30 million and cross-border controlled transactions of RM10 million or more.' };
    if (gbi === null) return { level: 'unknown', label: 'Enter gross business income', why: '' };
    return { level: 'minimum', label: 'Minimum CTPD (paras 1.8, 11.12)', why: 'Below the full CTPD thresholds. Comparability analysis is not mandatory (para 11.15).' };
  }

  function faCheck(row) {
    const bf = num(row.bf) || 0, add = num(row.add) || 0, rep = num(row.repay) || 0, cf = num(row.cf);
    const calc = bf + add - Math.abs(rep);
    return { calc, diff: cf === null ? null : calc - cf };
  }

  function loan(l) {
    const margin = num(l.margin);
    const months = (l.months || []).map(m => {
      const total = num(m.total), alr = num(m.alr), interest = num(m.interest);
      return { ...m, totalN: total, ref: total !== null && margin !== null ? total - margin : null, alrN: alr, interestN: interest, spread: total !== null && alr !== null ? total - alr : null };
    });
    const tot = months.map(m => m.totalN).filter(v => v !== null);
    const alr = months.map(m => m.alrN).filter(v => v !== null);
    const interestSum = months.reduce((t, m) => t + (m.interestN || 0), 0);
    const fsInt = num(l.fsInterest);
    return {
      months,
      rateMin: tot.length ? Math.min(...tot) : null, rateMax: tot.length ? Math.max(...tot) : null,
      alrMin: alr.length ? Math.min(...alr) : null, alrMax: alr.length ? Math.max(...alr) : null,
      interestSum, interestDiff: fsInt === null || !months.some(m => m.interestN !== null) ? null : interestSum - fsInt,
    };
  }

  function adjustment(revenue, op, median) {
    revenue = num(revenue); if (revenue === null || median === null || median === undefined) return null;
    const target = revenue * median;
    return { target, adj: target - op };
  }

  const fmtRM = (v, dp = 0) => v === null || v === undefined || !isFinite(v) ? '–' :
    (v < 0 ? '(' : '') + Math.abs(v).toLocaleString('en-MY', { minimumFractionDigits: dp, maximumFractionDigits: dp }) + (v < 0 ? ')' : '');
  const fmtPct = (v, dp = 2) => v === null || v === undefined || !isFinite(v) ? '–' : (v * 100).toFixed(dp) + '%';

  root.TPCalc = { num, sum, pctInc, range, position, operating, omToMu, muToOm, threshold, faCheck, loan, adjustment, fmtRM, fmtPct };
})(typeof window !== 'undefined' ? window : globalThis);

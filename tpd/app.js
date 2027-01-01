/* TPD Preparation: page code. Calculations are in calc.js, the Word draft in docgen.js, the workpapers in workpapers.js. */
(() => {
  'use strict';
  const cfg = window.TPD_CONFIG, T = window.TPD;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const dmy = (s) => s ? new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
  $('#tnmmlink').href = cfg.tnmmUrl; $('#portallink').href = cfg.portalUrl;

  const S = { sb: null, ai: false, cases: [], cur: null, d: null, tab: 'overview', dirty: false, busy: false, q: '', arch: false };

  /* ---------- lists ---------- */
  const FS = [['revenue', 'Revenue'], ['cos', 'Cost of sales'], ['distribution', 'Selling and distribution expenses'], ['admin', 'Administrative expenses'], ['otherExp', 'Other operating expenses'],
    ['exclExp', 'One-off or non-business items inside the expenses above'], ['otherOpInc', 'Other operating income that recurs (scrap, trade forex)'], ['exclInc', 'Interest, dividend, rental and other non-business income'], ['finCost', 'Finance costs'], ['pbt', 'Profit before tax (audited)'], ['tax', 'Tax expense']];
  const SOF = [['ppe', 'Property, plant and equipment'], ['otherNca', 'Other non-current assets'], ['inventory', 'Inventories'], ['receivables', 'Trade and other receivables'], ['cash', 'Cash and bank balances'], ['otherCa', 'Other current assets'],
    ['payables', 'Trade and other payables'], ['stDebt', 'Short-term borrowings and leases'], ['otherCl', 'Other current liabilities'], ['ltDebt', 'Long-term borrowings and leases'], ['otherNcl', 'Other non-current liabilities'], ['equity', 'Total equity']];
  const CHECK = [
    ['Documents to collect', [
      ['d1', 'Prior-year report, final copy'], ['d2', 'Audited accounts with all notes'], ['d3', 'Tax computation'], ['d4', 'Management accounts'], ['d5', 'Annual return and company profile'],
      ['d6', 'Client’s query replies and attachments'], ['d7', 'Related party transaction listings, with invoices'], ['d8', 'Customer and supplier listings'], ['d9', 'Tenancy, loan, licence and service agreements'], ['d10', 'Group structure and organisation charts'], ['d11', 'TP Rules, Guidelines and any later amendments']]],
    ['Reconcile and scope', [
      ['r1', 'Related party amounts agree across the accounts note, the client’s reconciliation and the listings'], ['r2', 'Looked for missed items: rent, guarantees given and received, loans, interest-bearing trade credit, management fees, royalties'],
      ['r3', 'Restated comparatives used where the accounts were reclassified'], ['r4', 'Old trade balances with no sales behind them checked: they may be advances']]],
    ['Clean the prior-year report', [
      ['c1', 'No text from another client or industry'], ['c2', 'Rules, paragraph numbers and guideline dates are current'], ['c3', 'Functions, capacity and intangibles agree with this year’s replies'], ['c4', 'The CUP rejection agrees with the client’s independent sales']]],
    ['Test the result', [
      ['t1', 'Comparables have this year’s figures, year ends within 6 months and the same main function'], ['t2', 'Margin on related party sales alone estimated, on two allocation bases'], ['t3', 'Prices of the same item to related and independent customers compared (Appendix A)'],
      ['t4', 'Actual price-to-cost ratios compared with the stated pricing policy'], ['t5', 'Management fee: benefit, evidence for this year, agreement and cost basis'], ['t6', 'Guarantees: documents, amount used and the reason no fee was charged']]],
    ['Write and check the report', [
      ['w1', 'Industry analysis researched for the review year, with sources'], ['w2', 'Risks assumed written with the client’s own examples'], ['w3', 'Every page of the Word report looked at'], ['w4', 'Figures in the report agree to the workpapers'], ['w5', 'Contents and figure numbers updated in Word (select all, F9)'], ['w6', 'All yellow placeholders cleared']]],
  ];
  const TEXTS = [['company', 'Company background', '4.6'], ['group', 'Group overview', '4.2'], ['strategy', 'Business strategy', '4.6.1'], ['products', 'Products', '4.7'], ['industry', 'Industry analysis', '5'], ['pricing', 'Pricing policy', '6.1'],
    ['functions', 'Functions performed', '7.2'], ['assets', 'Assets employed', '7.3'], ['risks', 'Risks assumed', '7.4'], ['associates', 'Associated persons: functions, assets and risks', '7.6'], ['performance', 'Financial performance', '8.2'], ['improve', 'Areas for improvement', '8.4'], ['methods', 'Why the other methods were rejected', '9.4']];
  const TXTYPES = ['Sales', 'Purchases', 'Management fee', 'Royalty', 'Rental', 'Interest', 'Commission', 'Services', 'Fixed assets', 'Other'];
  const REJ = [['r1', 'Non-comparable activities'], ['r2', 'Insufficient financial data'], ['r3', 'Turnover less than RM1,000,000 and loss-making'], ['r4', 'Significant related party transactions'], ['r5', 'Other reasons: ceased operation and dormant']];
  const TABS = [['overview', 'Overview'], ['checklist', 'Checklist'], ['accounts', 'Accounts'], ['transactions', 'Transactions'], ['tests', 'Tests'], ['report', 'Report']];
  const blank = () => ({ client: '', fye: '', status: 'In progress', pli: 'ncp', fs: { cur: {}, prev: {} }, sof: { cur: {}, prev: {} }, check: {}, points: [], tx: [], fa: [], customers: [], suppliers: [], comps: [], rents: [], loans: [], search: {}, text: {}, notes: {} });
  const shape = (d) => { const b = blank(); for (const k of Object.keys(b)) { const v = d[k]; if (v === undefined || v === null || Array.isArray(v) !== Array.isArray(b[k]) || typeof v !== typeof b[k]) d[k] = b[k]; } for (const k of ['fs', 'sof']) { d[k].cur ||= {}; d[k].prev ||= {}; } return d; };

  /* ---------- data by path, for example fs.cur.revenue or tx.0.amt ---------- */
  const get = (p) => p.split('.').reduce((o, k) => (o === undefined || o === null ? o : o[k]), S.d);
  const set = (p, v) => { const k = p.split('.'), last = k.pop(); let o = S.d; for (const x of k) o = o[x] ??= {}; o[last] = v; };

  /* ---------- small builders ---------- */
  const inp = (p, o = {}) => {
    const v = get(p), a = `data-p="${p}" aria-label="${esc(o.label || p)}"`;
    if (o.opts) return `<select ${a}>${[['', '–'], ...o.opts.map((x) => Array.isArray(x) ? x : [x, x])].filter((x) => !(o.req && x[0] === '')).map(([k, l]) => `<option value="${esc(k)}"${String(v ?? '') === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    if (o.area) return `<textarea ${a} placeholder="${esc(o.ph || '')}"${o.h ? ` style="min-height:${o.h}px"` : ''}>${esc(v)}</textarea>`;
    return `<input ${a} type="${o.type || 'text'}" value="${esc(v)}" placeholder="${esc(o.ph || '')}"${o.num ? ' class="n" inputmode="decimal" data-num' : ''}>`;
  };
  const f = (p, label, o = {}) => `<label class="f${o.wide ? ' wide' : ''}">${esc(label)}${inp(p, { ...o, label })}</label>`;
  /* Editable list: cols = [key, heading, options, width] */
  const rows = (p, cols, o = {}) => {
    const L = get(p) || [];
    return `<div class="scroll"><table style="min-width:${cols.reduce((t, c) => t + (c[3] || 120), 50)}px"><thead><tr>${cols.map((c) => `<th${c[2]?.num ? ' class="r"' : ''}>${esc(c[1])}</th>`).join('')}<th></th></tr></thead><tbody>${L.length ? L.map((_, i) =>
      `<tr>${cols.map((c) => `<td style="min-width:${c[3] || 120}px">${c[2]?.calc ? `<span data-c="${c[2].calc}:${i}"></span>` : inp(`${p}.${i}.${c[0]}`, { ...c[2], label: `${c[1]}, line ${i + 1}` })}</td>`).join('')}<td><button type="button" class="btn x" data-del="${p}.${i}" aria-label="Remove line ${i + 1}">Remove</button></td></tr>`).join('')
      : `<tr><td colspan="${cols.length + 1}" class="muted">${esc(o.empty || 'Nothing entered yet.')}</td></tr>`}</tbody></table></div><div class="row"><button type="button" class="btn sm" data-add="${p}">${esc(o.add || 'Add a line')}</button></div>`;
  };
  const sec = (title, sub, body, side = '') => `<section class="sec"><div class="row"><div class="grow"><h2>${esc(title)}</h2>${sub ? `<p class="muted">${esc(sub)}</p>` : ''}</div>${side}</div>${body}</section>`;
  const readBtn = (kind, label, extra = '') => `<button type="button" class="btn" data-read="${kind}"${extra}>${esc(label)}</button>`;

  /* ---------- tabs ---------- */
  const VIEW = {
    overview: () => sec('Client and year', '', `<div class="grid">${f('client', 'Client name')}${f('regNo', 'Company number')}${f('taxNo', 'Tax file number')}${f('fye', 'Financial year end', { type: 'date' })}${f('due', 'Tax return due date', { type: 'date' })}${f('groupName', 'Group name')}${f('activity', 'Principal activity', { ph: 'For example, manufacture of tyres' })}${f('character', 'Characterisation', { ph: 'For example, full-fledged manufacturer' })}${f('status', 'Status', { opts: ['In progress', 'Draft sent', 'Final sent'], req: 1 })}</div><p class="muted" data-c="due"></p>`)
      + sec('Results', '', '<div data-c="results"></div>')
      + sec('Issues found in the figures', 'For the firm only. These go into the workpapers, not into the report.', '<div data-c="alerts"></div>'),
    checklist: () => CHECK.map(([h, items], i) => sec(h, '', `<div class="scroll"><table style="min-width:640px"><tbody>${items.map(([k, l]) => `<tr><td>${esc(l)}</td><td style="width:150px">${inp(`check.${k}.s`, { opts: ['Done', 'Waiting', 'Not applicable'], label: l })}</td><td style="width:34%">${inp(`check.${k}.n`, { ph: 'Note', label: 'Note: ' + l })}</td></tr>`).join('')}</tbody></table></div>`, i ? '' : '<span class="pill" data-c="done"></span>')).join('')
      + sec('Open points', 'Questions for the client and matters for the partner. Internal points stay out of the report.', rows('points', [['t', 'Point', {}, 360], ['who', 'For', { opts: ['Client', 'Partner', 'Preparer'] }, 120], ['pri', 'Priority', { opts: ['High', 'Normal'] }, 110], ['s', 'Status', { opts: ['Open', 'Closed'] }, 110], ['ans', 'Answer', {}, 260]], { add: 'Add a point', empty: 'No open points.' }) , '<button type="button" class="btn" data-act="copyq">Copy client questions</button>'),
    accounts: () => {
      const tb = (k, L) => `<div class="scroll"><table style="min-width:620px"><thead><tr><th>RM</th><th class="r">This year</th><th class="r">Last year</th></tr></thead><tbody>${L.map(([x, l]) => `<tr><td>${esc(l)}</td><td style="width:190px">${inp(`${k}.cur.${x}`, { num: 1, label: l + ', this year' })}</td><td style="width:190px">${inp(`${k}.prev.${x}`, { num: 1, label: l + ', last year' })}</td></tr>`).join('')}</tbody></table></div>`;
      return sec('Income statement', 'Audited, company level, in full ringgit. Enter costs as positive figures.', tb('fs', FS) + '<div data-c="fscheck"></div>', readBtn('accounts', 'Read from accounts'))
        + sec('Balance sheet', 'Used for the ratio analysis.', tb('sof', SOF))
        + sec('Other totals', '', `<div class="grid">${f('gross', 'Gross business income, if different from revenue', { num: 1 })}${f('purchases', 'Total purchases', { num: 1 })}${f('purchaseMix', 'What total purchases include', { ph: 'Raw materials RM…, trading goods RM…' })}${f('headcount', 'Number of employees', { num: 1 })}</div>`);
    },
    transactions: () => sec('Documentation threshold', '', `<div data-c="threshold"></div><div class="grid">${f('ex15', 'Domestic exemption, para 1.5(d)', { opts: [['yes', 'Checked: it applies'], ['no', 'Checked: it does not apply']] })}</div>`)
      + sec('Controlled transactions', 'This year only. Leave out trade balances and dividends.', rows('tx', [['type', 'Type', { opts: TXTYPES }, 140], ['dir', 'Received or paid', { opts: [['received', 'Received'], ['paid', 'Paid']] }, 120], ['party', 'Related party', {}, 210], ['country', 'Country', {}, 120], ['cb', 'Domestic or cross-border', { opts: [['domestic', 'Domestic'], ['cross', 'Cross-border']] }, 150], ['amt', 'RM', { num: 1 }, 140], ['note', 'Source', { ph: 'Accounts note 21' }, 160]], { add: 'Add a transaction' }), readBtn('transactions', 'Read from a document'))
      + sec('Financial assistance', 'Loans, advances and guarantees, given and received. A guarantee counts (rule 12(2)): enter the amount in the closing balance.', rows('fa', [['party', 'Related party', {}, 200], ['nature', 'Nature', { opts: ['Loan', 'Advance', 'Guarantee', 'Other'] }, 120], ['dir', 'Given or received', { opts: [['given', 'Given'], ['received', 'Received']] }, 120], ['bf', 'Balance b/f', { num: 1 }, 125], ['add', 'Addition', { num: 1 }, 125], ['rep', 'Repayment', { num: 1 }, 125], ['wo', 'Write-off', { num: 1 }, 115], ['cf', 'Balance c/f', { num: 1 }, 125], ['', 'Out by', { calc: 'fadiff' }, 80]], { add: 'Add a balance' }))
      + ['customers', 'suppliers'].map((k) => sec(k === 'customers' ? 'Major customers' : 'Major suppliers', 'The five or six largest, then “Others” related and “Others” non-related. The lines must add up to the total.', rows(k, [['name', 'Name', {}, 260], ['country', 'Country', {}, 130], ['rel', 'Related', { opts: [['yes', 'Related'], ['no', 'Non-related']] }, 130], ['amt', 'RM', { num: 1 }, 150]], { add: k === 'customers' ? 'Add a customer' : 'Add a supplier' }) + `<p data-c="sum:${k}"></p>`)).join(''),
    tests: () => sec('Tested party and range', '37.5th to 62.5th percentile. The median is the mid-point of the two.', `<div class="grid">${f('pli', 'Profit level indicator', { opts: [['ncp', 'Total cost mark-up'], ['om', 'Operating margin']], req: 1 })}</div><div data-c="bench"></div>`)
      + sec('Comparable companies', 'Only accepted companies count. Use the same cost base as the tested party.', rows('comps', [['name', 'Company', {}, 210], ['activity', 'Principal activity', {}, 190], ['fye', 'Year end', { type: 'date' }, 140], ['rev', 'Turnover', { num: 1 }, 130], ['ooi', 'Other operating income', { num: 1 }, 130], ['cost', 'Total operating costs', { num: 1 }, 140], ['excl', 'One-off items in costs', { num: 1 }, 130], ['rps', 'Related sales %', { num: 1 }, 100], ['rpp', 'Related purchases %', { num: 1 }, 100], ['fn', 'Same function', { opts: [['yes', 'Yes'], ['no', 'No']] }, 90], ['use', 'Decision', { opts: [['yes', 'Accept'], ['no', 'Reject']] }, 105], ['reason', 'Reason', {}, 200], ['', 'Result', { calc: 'comp' }, 90], ['', 'Checks', { calc: 'comptest' }, 220]], { add: 'Add a company' }), readBtn('comparable', 'Read a company’s accounts'))
      + sec('Database search', '', `<div class="grid">${f('search.db', 'Database used')}${f('search.kw', 'Categories or keywords')}${f('search.date', 'Search date', { type: 'date' })}${f('search.found', 'Companies found', { num: 1 })}${REJ.map(([k, l]) => f('search.' + k, 'Rejected: ' + l, { num: 1 })).join('')}</div><p data-c="search"></p>`)
      + sec('Rent', 'One entry for each property. Use independent listings of the same kind and size.', S.d.rents.map((_, i) => `<div class="sec">${`<div class="row"><h3 class="grow">Property ${i + 1}</h3><button type="button" class="btn x" data-del="rents.${i}">Remove property</button></div>`}<div class="grid">${f(`rents.${i}.place`, 'Address')}${f(`rents.${i}.dir`, 'Rent', { opts: [['paid', 'Paid by the client'], ['received', 'Received by the client']] })}${f(`rents.${i}.landlord`, 'Landlord')}${f(`rents.${i}.tenant`, 'Tenant')}${f(`rents.${i}.date`, 'Agreement date', { type: 'date' })}${f(`rents.${i}.period`, 'Period of tenancy')}${f(`rents.${i}.purpose`, 'Purpose')}${f(`rents.${i}.area`, 'Area, sq ft', { num: 1 })}${f(`rents.${i}.rent`, 'Rent each month, RM', { num: 1 })}${f(`rents.${i}.months`, 'Months in the year', { num: 1, ph: '12' })}</div>${rows(`rents.${i}.list`, [['addr', 'Listing address', {}, 240], ['date', 'Date', { type: 'date' }, 140], ['km', 'Distance, km', { num: 1 }, 110], ['rent', 'Rent, RM', { num: 1 }, 120], ['area', 'Area, sq ft', { num: 1 }, 120], ['link', 'Link', {}, 200]], { add: 'Add a listing', empty: 'No listings yet.' })}<div data-c="rent:${i}"></div></div>`).join('') + '<div class="row"><button type="button" class="btn sm" data-add="rents">Add a property</button></div>')
      + sec('Loan interest', 'Use the Bank Negara average lending rate for the same period, never last year’s.', S.d.loans.map((_, i) => `<div class="sec"><div class="row"><h3 class="grow">Loan ${i + 1}</h3><button type="button" class="btn x" data-del="loans.${i}">Remove loan</button></div><div class="grid">${f(`loans.${i}.lender`, 'Lender')}${f(`loans.${i}.borrower`, 'Borrower')}${f(`loans.${i}.dir`, 'Interest', { opts: [['received', 'Received by the client'], ['paid', 'Paid by the client']] })}${f(`loans.${i}.ccy`, 'Currency')}${f(`loans.${i}.amount`, 'Amount', { num: 1 })}${f(`loans.${i}.interest`, 'Interest for the year, RM', { num: 1 })}${f(`loans.${i}.start`, 'Inception', { type: 'date' })}${f(`loans.${i}.end`, 'Expected maturity')}${f(`loans.${i}.purpose`, 'Purpose')}${f(`loans.${i}.pay`, 'Principal and interest payment method')}${f(`loans.${i}.changes`, 'Amendments, waivers and write-offs', { wide: 1 })}</div>${rows(`loans.${i}.rows`, [['period', 'Period', { ph: 'Jan to Jun 2025' }, 200], ['rate', 'Rate charged, %', { num: 1 }, 140], ['alr', 'Average lending rate, %', { num: 1 }, 160]], { add: 'Add a period', empty: 'No rates yet.' })}<div data-c="loan:${i}"></div></div>`).join('') + '<div class="row"><button type="button" class="btn sm" data-add="loans">Add a loan</button></div>'),
    report: () => sec('Download', 'The Word draft follows the house format. Missing facts are marked in yellow.', '<div class="row"><button type="button" class="btn primary" data-act="word">Download Word draft</button><button type="button" class="btn" data-act="xlsx">Download workpapers</button></div><p class="muted">The workpapers are internal: they hold the issues and open points. The Word draft does not.</p><p class="msg" id="dlmsg" role="status"></p>')
      + sec('Report text', 'Write or paste each section. “Draft with AI” uses only the figures in this case and your notes for that section. Check every sentence.', TEXTS.map(([k, l, n]) => `<details${S.openText === k ? ' open' : ''} data-t="${k}"><summary>${esc(l)} <span class="muted">Section ${n}</span> <span data-c="words:${k}"></span></summary><div style="display:flex;flex-direction:column;gap:10px;padding:12px 0">${k === 'industry' ? '<p class="muted">This needs current research with sources, which this app does not do. Write it with the TPD preparation skill in Claude and paste it here. Start a sub-section with “## ” and its title.</p>' : k === 'methods' ? '<p class="muted">Leave this empty to use placeholders for each method. Start each method with “## ” and its name.</p>' : f('notes.' + k, 'Your notes for this section: facts from the client’s replies', { area: 1, h: 80 })}${f('text.' + k, 'Report text', { area: 1, h: 180 })}${['industry', 'methods'].includes(k) ? '' : `<div class="row"><button type="button" class="btn sm" data-draft="${k}">Draft with AI</button><span class="msg" data-m="${k}" role="status"></span></div>`}</div></details>`).join('')),
  };

  /* ---------- calculated parts, refreshed while typing ---------- */
  const pill = (t, c) => `<span class="pill ${c || ''}">${esc(t)}</span>`;
  const fact = (l, v) => `<div><span>${esc(l)}</span><b>${esc(v)}</b></div>`;
  const posPill = (p) => p ? pill(p[0].toUpperCase() + p.slice(1) + ' the range', p === 'within' ? 'good' : 'bad') : '';
  const CALC = {
    due: () => { const s = T.dueDate(S.d.fye); return !s ? '' : S.d.due ? '' : `If left empty, ${dmy(s)} is used: 7 months after the year end. Check it against the IRBM’s own filing dates.`; },
    results: () => { const t = T.threshold(S.d), b = T.benchmark(S.d); return `<div class="facts">${fact('Documentation', t.label)}${fact('Controlled transactions', 'RM' + T.rm(t.all))}${fact('Cross-border', 'RM' + T.rm(t.cross))}${fact('Financial assistance', 'RM' + T.rm(t.fin))}${fact(b.kind === 'om' ? 'Operating margin' : 'Total cost mark-up', T.pc(b.v))}${fact('Range', b.r ? `${T.pc(b.r.lo)} to ${T.pc(b.r.up)}` : '–')}</div>`; },
    alerts: () => { const A = T.alerts(S.d, today()); return A.length ? `<ul class="al">${A.map((a) => `<li class="${a.lvl}"><span>${esc(a.t)}</span>${a.tab === 'overview' ? '' : `<button type="button" class="btn sm" data-tab="${a.tab}">Open</button>`}</li>`).join('')}</ul>` : '<p class="muted">None so far. This covers only what has been entered.</p>'; },
    done: () => { const all = CHECK.flatMap((c) => c[1]), n = all.filter(([k]) => ['Done', 'Not applicable'].includes(S.d.check[k]?.s)).length; return `${n} of ${all.length} finished`; },
    fscheck: () => { const p = T.pli(S.d.fs.cur); if (!p) return '<p class="muted">Enter revenue to see the result.</p>'; return `<div class="facts">${fact('Operating profit', 'RM' + T.rm(p.op))}${fact('Total costs', 'RM' + T.rm(p.cost))}${fact('Total cost mark-up', T.pc(p.ncp))}${fact('Operating margin', T.pc(p.om))}${fact('Calculated profit before tax', 'RM' + T.rm(p.pbtCalc))}</div><p>${p.diff === null ? '' : Math.abs(p.diff) < 2 ? pill('Agrees to audited profit before tax', 'good') : pill(`Does not agree to audited profit before tax: RM${T.rm(p.diff)}`, 'bad')}</p>`; },
    threshold: () => { const t = T.threshold(S.d); return `<div class="facts">${fact('Result', t.label)}${fact('Gross business income', t.rev === null ? '–' : 'RM' + T.rm(t.rev))}${fact('Cross-border', 'RM' + T.rm(t.cross))}${fact('Domestic', 'RM' + T.rm(t.domestic))}${fact('Financial assistance', 'RM' + T.rm(t.fin))}</div><p class="muted">${esc(t.why)}</p>`; },
    fadiff: (i) => { const x = T.faDiff(S.d.fa[i]); return x === null ? '' : Math.abs(x) < 2 ? pill('0', 'good') : pill(T.rm(x), 'bad'); },
    sum: (k) => { const L = S.d[k], t = T.sum(L, (x) => x.amt), tot = k === 'customers' ? T.pli(S.d.fs.cur)?.rev ?? null : T.num(S.d.purchases), p = T.relPct(L); if (!L.length) return ''; const ok = tot !== null && Math.abs(t - tot) < L.length; return `Total RM${T.rm(t)}, related ${p === null ? '–' : p.toFixed(2) + '%'}. ` + (tot === null ? '' : ok ? pill('Agrees', 'good') : pill(`Out by RM${T.rm(t - tot)}`, 'bad')); },
    bench: () => { const b = T.benchmark(S.d); return `<div class="facts">${fact(S.d.client || 'Tested party', T.pc(b.v))}${fact('37.5th percentile', T.pc(b.r?.lo))}${fact('Median', T.pc(b.r?.med))}${fact('62.5th percentile', T.pc(b.r?.up))}${fact('Accepted companies', String(b.acc.length))}${b.adj !== null ? fact('Indicative adjustment to median', 'RM' + T.rm(b.adj)) : ''}</div><p>${posPill(b.pos)} ${b.stale ? pill('Provisional: out-of-date comparables', 'warn') : ''}</p>`; },
    comp: (i) => T.pc(T.compPli(S.d.comps[i], S.d.pli)),
    comptest: (i) => { const c = T.compTests(S.d.comps[i], S.d.fye); return c.fails.length ? pill(c.fails.join('; '), 'bad').replace('class="pill', 'style="white-space:normal" class="pill') : c.gaps.length ? `<span class="muted">Missing: ${esc(c.gaps.join(', '))}</span>` : pill('Passes', 'good'); },
    search: () => { const s = S.d.search, n = T.num(s.found); if (n === null) return ''; const left = n - REJ.reduce((t, [k]) => t + T.n0(s[k]), 0), a = T.benchmark(S.d).acc.length; return left === a ? pill(`${n} found, ${a} accepted`, 'good') : pill(`Found less rejected is ${left}, but ${a} are accepted`, 'bad'); },
    rent: (i) => { const r = T.rent(S.d.rents[i]); return `<div class="facts">${fact('Client, per sq ft', r.own === null ? '–' : 'RM' + r.own.toFixed(2))}${fact('37.5th percentile', r.r ? 'RM' + r.r.lo.toFixed(2) : '–')}${fact('Median', r.r ? 'RM' + r.r.med.toFixed(2) : '–')}${fact('62.5th percentile', r.r ? 'RM' + r.r.up.toFixed(2) : '–')}</div><p>${posPill(r.pos)}</p>`; },
    loan: (i) => { const l = T.loan(S.d.loans[i]); return l.rows.length && !l.gap ? (l.against.length ? pill('Outside the average lending rate', 'bad') : pill('No adverse difference', 'good')) : ''; },
    words: (k) => { const n = (S.d.text[k] || '').trim(); return n ? pill(`${n.split(/\s+/).length} words`, 'good') : pill('Empty'); },
  };
  function calc() { if (!S.d) return; $$('[data-c]').forEach((e) => { const [k, a] = e.dataset.c.split(':'); try { e.innerHTML = CALC[k](a); } catch (err) { console.error(k, err); e.textContent = '–'; } }); }

  /* ---------- server ---------- */
  async function api(action, body) {
    const { data } = await S.sb.auth.getSession();
    const r = await fetch(`${cfg.apiUrl}?action=${action}`, { method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token || ''}`, apikey: cfg.apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(out.error || `The server did not answer (${r.status}). Try again.`), { reason: out.reason });
    return out;
  }
  function box(title, text, again) {
    $('#app').hidden = true; $('#auth').hidden = false;
    $('#auth').innerHTML = `<div class="box"><h1>${esc(title)}</h1><p>${esc(text)}</p><div class="row"><a class="btn primary" href="${esc(cfg.portalUrl)}">Open CCTaxLab</a>${again ? '<button class="btn" type="button" id="again">Check again</button>' : ''}</div></div>`;
    if (again) $('#again').onclick = start;
  }
  async function start() {
    if (!window.supabase) return box('The page did not load fully', 'Check your connection and refresh.');
    S.sb ||= window.supabase.createClient(cfg.cctUrl, cfg.cctKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    const { data } = await S.sb.auth.getSession();
    if (!data.session) return box('Sign in through CCTaxLab', 'TPD Preparation uses your CCTaxLab account. Sign in there, then come back to this page.');
    try {
      const me = await api('me');
      if (!me.ok) return me.reason === 'signin' ? box('Sign in through CCTaxLab', 'Your sign-in has expired. Sign in again, then come back.') : me.reason === 'not_approved' ? box('Account not approved', 'Your CCTaxLab account is waiting for approval.', 1)
        : box('No access yet', 'Ask an admin to make TPD Preparation visible to you in CCTaxLab → Admin → Visibility.', 1);
      S.ai = me.ai; $('#who').textContent = me.profile.name || me.profile.email || ''; $('#who').hidden = false;
      S.cases = (await api('list')).cases;
      $('#auth').hidden = true; $('#app').hidden = false; draw();
    } catch (e) { box('The app did not open', e.message, 1); }
  }

  /* ---------- drawing ---------- */
  function draw() {
    const app = $('#app');
    if (!S.d) {
      const q = S.q.toLowerCase(), L = S.cases.filter((c) => c.archived === S.arch && (!q || `${c.client} ${c.fye} ${c.status}`.toLowerCase().includes(q)));
      app.innerHTML = `<div class="row"><h1 class="grow">Clients</h1><button type="button" class="btn primary" data-act="new">New client year</button></div>
        <div class="row"><input id="q" type="search" placeholder="Search client, year or status" aria-label="Search" value="${esc(S.q)}" style="max-width:340px"><label class="row"><input type="checkbox" id="arch"${S.arch ? ' checked' : ''}> Show archived</label></div>
        <p class="msg" id="msg" role="status"></p>
        <div class="scroll list" style="background:var(--surface)"><table style="min-width:720px"><thead><tr><th>Client</th><th>Year end</th><th>Return due</th><th>Status</th><th>Last saved</th><th></th></tr></thead><tbody>${L.length ? L.map((c) => { const due = T.dueDate(c.fye); return `<tr data-open="${c.id}"><td><button type="button" class="linkish">${esc(c.client)}</button></td><td>${dmy(c.fye)}</td><td>${dmy(due)} ${due < today() && c.status !== 'Final sent' ? pill('Passed', 'bad') : ''}</td><td>${pill(c.status, c.status === 'Final sent' ? 'good' : '')}</td><td class="muted">${esc(c.updated_by)}, ${dmy(c.updated_at)}</td><td class="r"><button type="button" class="btn sm" data-roll="${c.id}">Start next year</button> <button type="button" class="btn sm" data-arch="${c.id}">${c.archived ? 'Restore' : 'Archive'}</button></td></tr>`; }).join('') : `<tr><td colspan="6" class="muted">${S.q ? 'No client matches that search.' : S.arch ? 'Nothing is archived.' : 'No client years yet. Press “New client year” to start.'}</td></tr>`}</tbody></table></div>`;
      return;
    }
    app.innerHTML = `<div class="bar"><button type="button" class="btn" data-act="back">All clients</button><h1 class="grow" id="title"></h1><span class="msg" id="msg" role="status"></span><button type="button" class="btn primary" data-act="save" id="save">Save</button></div>
      <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" class="tab" aria-selected="${S.tab === k}" data-tab="${k}">${l}</button>`).join('')}</div>${VIEW[S.tab]()}`;
    title(); calc(); mark();
  }
  const title = () => { const t = $('#title'); if (t) t.textContent = S.d.client ? `${S.d.client}${S.d.fye ? ', FYE ' + S.d.fye.slice(0, 4) : ''}` : 'New client year'; };
  const say = (t, c = '') => { const m = $('#msg'); if (m) { m.textContent = t; m.className = 'msg ' + c; } };
  const mark = () => { const b = $('#save'); if (b) b.disabled = !S.dirty || S.busy; };
  const touch = () => { S.dirty = true; say('Not saved yet', 'warn'); mark(); };
  const leave = () => !S.dirty || confirm('You have changes that are not saved. Leave without saving?');

  async function save() {
    if (S.busy) return false;
    S.busy = true; S.dirty = false; mark(); say('Saving…');
    try {
      const { case: c } = await api('save', { id: S.cur?.id, version: S.cur?.version, data: S.d });
      S.cur = c; S.cases = [c, ...S.cases.filter((x) => x.id !== c.id)];
      S.busy = false; mark(); if (!S.dirty) say('Saved', 'good'); else touch();
      return true;
    } catch (e) { S.busy = false; S.dirty = true; mark(); say(e.message, 'bad'); return false; }
  }
  async function open(id) { say('Opening…'); try { const { case: c } = await api('get', { id }); S.d = shape(c.data); delete c.data; S.cur = c; S.tab = 'overview'; S.dirty = false; draw(); scrollTo(0, 0); } catch (e) { say(e.message, 'bad'); } }
  /* Next year: keeps who and what, moves this year's figures to last year, clears everything that must be updated. */
  function nextYear(o) {
    const d = blank(), y = +o.fye.slice(0, 4) + 1, drop = (x, keys) => { const c = JSON.parse(JSON.stringify(x)); keys.forEach((k) => delete c[k]); return c; };
    for (const k of ['client', 'regNo', 'taxNo', 'groupName', 'activity', 'character', 'pli']) if (o[k]) d[k] = o[k];
    d.fye = o.fye.slice(5) === '02-29' ? `${y}-02-28` : `${y}${o.fye.slice(4)}`;
    d.fs.prev = { ...o.fs.cur }; d.sof.prev = { ...o.sof.cur };
    d.tx = o.tx.map((x) => drop(x, ['amt', 'note'])); d.customers = o.customers.map((x) => drop(x, ['amt'])); d.suppliers = o.suppliers.map((x) => drop(x, ['amt']));
    d.fa = o.fa.map((x) => ({ party: x.party, nature: x.nature, dir: x.dir, bf: String(T.faClose(x)) }));
    d.comps = o.comps.filter((x) => x.use === 'yes').map((x) => ({ name: x.name, activity: x.activity, fn: x.fn, use: 'yes' }));
    d.rents = o.rents.map((x) => ({ ...drop(x, ['list']), list: [] })); d.loans = o.loans.map((x) => ({ ...drop(x, ['interest']), rows: [] }));
    d.search = { ...o.search };
    for (const k of ['company', 'group', 'strategy', 'products', 'pricing', 'functions', 'assets', 'associates']) if (o.text[k]) d.text[k] = o.text[k];
    const P = (t, who) => d.points.push({ t, who, pri: 'High', s: 'Open' });
    P(`Text was carried forward from FYE ${y - 1}. Check every fact in it against this year’s replies.`, 'Preparer');
    if (d.comps.length) P('Comparable companies were carried forward without figures. Enter their latest accounts (para 11.5).', 'Preparer');
    if (d.rents.length || d.loans.length) P('Confirm that the tenancy and loan terms carried forward were still in force this year.', 'Client');
    o.points.filter((p) => p.s !== 'Closed' && p.t).forEach((p) => d.points.push({ ...p, t: `From last year: ${p.t.replace(/^(From last year: )+/, '')}` }));
    return d;
  }

  /* ---------- reading documents ---------- */
  const script = (src) => new Promise((ok, no) => { if ($(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('A part of the page did not load. Check your connection and try again.')); }; document.head.append(s); });
  const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(new Error('The file could not be opened.')); r.readAsDataURL(blob); });
  function pageList(s, max) {
    const out = new Set();
    for (const part of s.split(',').map((x) => x.trim()).filter(Boolean)) {
      const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part); if (!m) throw new Error('Enter pages like 8-14, 32.');
      for (let i = +m[1]; i <= Math.min(+(m[2] || m[1]), max); i++) if (i > 0) out.add(i);
    }
    return [...out].sort((a, b) => a - b);
  }
  async function prepare(file, pages, tell) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'pdf') {
      if (!pages.trim() && file.size < 11e6) return { pdf: await b64(file) };
      await script('vendor/pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
      const doc = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
      const L = pages.trim() ? pageList(pages, doc.numPages) : Array.from({ length: doc.numPages }, (_, i) => i + 1);
      if (!L.length) throw new Error(`This file has ${doc.numPages} pages. Choose pages inside that range.`);
      if (L.length > 40) throw new Error(`This file is large (${doc.numPages} pages). Enter up to 40 pages, such as the statements and the related party notes.`);
      const out = []; let size = 0;
      for (const n of L) {
        tell(`Preparing page ${n}…`);
        const p = await doc.getPage(n), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 1500 / Math.max(v0.width, v0.height) });
        const c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
        await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
        const data = c.toDataURL('image/jpeg', 0.75).split(',')[1]; size += data.length; out.push({ page: n, data });
        if (size > 18e6) throw new Error('Those pages are too large to send together. Choose fewer pages.');
      }
      return { pages: out };
    }
    if (ext === 'docx') { await script('vendor/mammoth.browser.min.js'); return { text: (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value }; }
    if (ext === 'xlsx') {
      await script('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js');
      const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
      return { text: wb.worksheets.map((w) => { const L = [`Sheet: ${w.name}`]; w.eachRow((r) => { const c = []; r.eachCell({ includeEmpty: true }, (x) => c.push(x.text)); L.push(c.join('\t')); }); return L.join('\n'); }).join('\n\n') };
    }
    if (ext === 'csv' || ext === 'txt') return { text: await file.text() };
    throw new Error('Use a PDF, Word (.docx), Excel (.xlsx) or CSV file.');
  }
  const dlg = $('#dlg');
  const KIND = { accounts: 'Read the audited accounts', transactions: 'Read related party transactions', comparable: 'Read a comparable company’s accounts' };
  async function reader(kind) {
    if (!S.cur || S.dirty) { if (!await save()) return; }
    dlg.innerHTML = `<form method="dialog" id="rf"><h2>${KIND[kind]}</h2><p>The file is sent to Google Gemini to be read. It is not stored in this app. You check every figure before it is used.</p>${S.ai ? '' : '<p class="msg warn">AI reading is not switched on yet. An admin needs to add the Gemini key in Supabase.</p>'}
      <label class="f">File: PDF, Word, Excel or CSV<input type="file" id="rfile" accept=".pdf,.docx,.xlsx,.csv,.txt" required></label><label class="f">Pages, for a long PDF<input id="rpages" placeholder="For example 8-14, 32-35"></label>
      <p class="msg" id="rmsg" role="status"></p><div class="row"><button class="btn primary" id="rgo">Read file</button><button type="button" class="btn" data-close>Cancel</button></div></form>`;
    dlg.showModal();
    $('#rf').onsubmit = async (ev) => {
      ev.preventDefault();
      const m = $('#rmsg'), tell = (t, c = '') => { m.textContent = t; m.className = 'msg ' + c; }, go = $('#rgo'), file = $('#rfile').files[0], id = S.cur.id;
      go.disabled = true;
      try { tell('Opening the file…'); const body = await prepare(file, $('#rpages').value, tell); tell('Reading. This can take up to two minutes.'); const { result } = await api('read', { id, kind, ...body }); if (dlg.open && m.isConnected && S.cur?.id === id) review(kind, result, file.name); }
      catch (e) { tell(/password/i.test(e.name + e.message) ? 'This PDF has a password. Remove it and try again.' : e.message, 'bad'); go.disabled = false; }
    };
  }
  /* Nothing is written into the case until staff tick it here. */
  function review(kind, r, file) {
    const P = [], name = (L, k) => (L.find((x) => x[0] === k) || [])[1], src = (x) => `${file}${x.page ? `, page ${x.page}` : ''}`, arr = (x) => Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : [];
    const str = (v) => v === null || v === undefined ? '' : String(v), amt = (v) => { const n = T.num(v); return n === null ? '' : String(n); }, one = (v, ok) => ok.includes(v) ? v : '';
    const day = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '';
    if (kind === 'accounts') {
      for (const [k, l, v] of [['client', 'Client name', str(r.client)], ['regNo', 'Company number', str(r.regNo)], ['fye', 'Financial year end', day(r.fye)]]) if (v && !S.d[k]) P.push({ l, v, now: '', s: file, go: () => set(k, v) });
      for (const [g, L] of [['fs', FS], ['sof', SOF]]) for (const x of arr(r[g])) { const l = name(L, x.key); if (!l) continue; for (const [y, w] of [['cur', 'this year'], ['prev', 'last year']]) { const v = amt(x[y]); if (v !== '') P.push({ l: `${l}, ${w}`, v: T.rm(+v), now: T.rm(T.num(S.d[g][y][x.key])), s: src(x), n: x.note, go: () => set(`${g}.${y}.${x.key}`, v) }); } }
    } else if (kind === 'transactions') {
      for (const x of arr(r.tx)) P.push({ l: `${one(x.type, TXTYPES) || 'Other'}: ${str(x.party) || 'party not named'}${x.country ? ', ' + x.country : ''}`, v: T.rm(T.num(x.amt)), s: src(x), n: x.note, go: () => S.d.tx.push({ type: one(x.type, TXTYPES) || 'Other', dir: one(x.dir, ['received', 'paid']), party: str(x.party), country: str(x.country), cb: one(x.cb, ['domestic', 'cross']), amt: amt(x.amt), note: src(x) }) });
      for (const x of arr(r.fa)) P.push({ l: `${one(x.nature, ['Loan', 'Advance', 'Guarantee', 'Other']) || 'Other'}: ${str(x.party) || 'party not named'}`, v: T.rm(T.num(x.cf)), s: src(x), n: x.note, go: () => S.d.fa.push({ party: str(x.party), nature: one(x.nature, ['Loan', 'Advance', 'Guarantee', 'Other']) || 'Other', dir: one(x.dir, ['given', 'received']), ...Object.fromEntries(['bf', 'add', 'rep', 'wo', 'cf'].map((k) => [k, amt(x[k])])) }) });
    } else {
      const share = (a, b) => { const x = T.num(a), y = T.num(b); return x === null || !y ? '' : (x / y * 100).toFixed(2); };
      const c = { name: str(r.name), activity: str(r.activity), fye: day(r.fye), rev: amt(r.rev), ooi: amt(r.ooi), cost: amt(r.cost), excl: amt(r.excl), rps: share(r.rpSales, r.rev), rpp: share(r.rpPurchases, r.cos) };
      P.push({ l: `${c.name || 'Company'}, year end ${c.fye ? dmy(c.fye) : 'not found'}`, v: `Turnover ${T.rm(T.num(c.rev))}; total costs ${T.rm(T.num(c.cost))}`, s: src(r), n: `${str(r.note)} Related sales ${c.rps || '–'}%, related purchases ${c.rpp || '–'}% of cost of sales.`, go: () => S.d.comps.push(c) });
    }
    const Q = (Array.isArray(r.questions) ? r.questions : []).filter((q) => typeof q === 'string' && q.trim());
    dlg.innerHTML = `<form method="dialog" id="vf"><h2>Check what was read</h2><p>Compare each line with the document before you tick it. Nothing is used until you press “Use ticked lines”.</p>${P.length ? `<div class="scroll"><table style="min-width:640px"><thead><tr><th></th><th>Item</th><th class="r">Read from file</th>${kind === 'accounts' ? '<th class="r">Entered now</th>' : ''}<th>Where</th></tr></thead><tbody>${P.map((p, i) => `<tr><td><input type="checkbox" data-i="${i}" aria-label="Use ${esc(p.l)}"></td><td>${esc(p.l)}${p.n ? `<div class="muted">${esc(p.n)}</div>` : ''}</td><td class="r">${esc(p.v)}</td>${kind === 'accounts' ? `<td class="r muted">${esc(p.now)}</td>` : ''}<td class="muted">${esc(p.s)}</td></tr>`).join('')}</tbody></table></div>` : '<p>No figures were found. Check that you chose the right pages.</p>'}
      ${Q.length ? `<h3>Points to check</h3>${Q.map((q, i) => `<label class="row" style="flex-wrap:nowrap"><input type="checkbox" data-q="${i}"> <span>${esc(q)}</span></label>`).join('')}<p class="muted">Ticked points are added to Open points.</p>` : ''}
      <div class="row"><button class="btn primary">Use ticked lines</button>${P.length > 1 ? '<button type="button" class="btn" id="vall">Tick all lines</button>' : ''}<button type="button" class="btn" data-close>Cancel</button></div></form>`;
    if ($('#vall')) $('#vall').onclick = () => $$('[data-i]', dlg).forEach((x) => { x.checked = true; });
    $('#vf').onsubmit = () => {
      const a = $$('[data-i]:checked', dlg), q = $$('[data-q]:checked', dlg); if (!a.length && !q.length) return;
      a.forEach((x) => P[+x.dataset.i].go()); q.forEach((x) => S.d.points.push({ t: Q[+x.dataset.q], who: 'Preparer', pri: 'Normal', s: 'Open' })); draw(); touch();
    };
  }
  async function draft(k, btn) {
    if (S.d.text[k]?.trim() && !confirm('Replace the text already in this section?')) return;
    if (!S.cur || S.dirty) { if (!await save()) return; }
    const m = $(`[data-m="${k}"]`), id = S.cur.id; btn.disabled = true; m.className = 'msg'; m.textContent = 'Writing. This can take a minute.';
    const own = T.pli(S.d.fs.cur), was = T.pli(S.d.fs.prev), { client, regNo, fye, groupName, activity, character, headcount, fs, sof, tx, fa, customers, suppliers } = S.d;
    const facts = JSON.stringify({ notes_from_staff: S.d.notes[k] || '', client, regNo, fye, groupName, activity, character, headcount, income_statement: fs, balance_sheet: sof, operating_profit: { this_year: own?.op, last_year: was?.op }, controlled_transactions: tx, financial_assistance: fa, customers, suppliers, rents: S.d.rents.map(({ list, ...x }) => x), loans: S.d.loans }, null, 1);
    try {
      const { result } = await api('draft', { id, section: k, facts });
      if (S.cur?.id !== id) return;
      if (typeof result.text !== 'string' || !result.text.trim()) throw new Error('No text came back. Try again.');
      S.d.text[k] = result.text.trim(); const t = $(`[data-p="text.${k}"]`); if (t) t.value = S.d.text[k];
      const c = (Array.isArray(result.concerns) ? result.concerns : []).filter((x) => typeof x === 'string' && x.trim()); c.forEach((x) => S.d.points.push({ t: x, who: 'Partner', pri: 'Normal', s: 'Open' }));
      touch(); calc(); m.className = 'msg warn'; m.textContent = `Draft added. Check every sentence.${c.length ? ` ${c.length} internal ${c.length === 1 ? 'point was' : 'points were'} added to Open points.` : ''}`;
    } catch (e) { m.className = 'msg bad'; m.textContent = e.message; }
    btn.disabled = false;
  }
  function download(blob, ext) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${(S.d.client || 'Client').replace(/[^\p{L}\d ._-]/gu, '').trim()} ${S.d.fye.slice(0, 4)} ${ext}`.replace(/\.? +/g, ' '); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
  const ACT = {
    new: () => { S.d = blank(); S.cur = null; S.tab = 'overview'; S.dirty = false; draw(); $('[data-p="client"]').focus(); },
    back: () => { if (!leave()) return; S.d = S.cur = null; S.dirty = false; draw(); },
    save,
    copyq: async (b) => { const q = S.d.points.filter((p) => p.who === 'Client' && p.s !== 'Closed' && p.t).map((p, i) => `${i + 1}. ${p.t}`); if (!q.length) return say('No open client questions', 'warn'); try { await navigator.clipboard.writeText(q.join('\n')); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy client questions'; }, 2000); } catch { say('The browser did not allow copying', 'bad'); } },
    word: (b) => make(b, 'Transfer Pricing Documentation draft.docx', async () => { await script('vendor/docx.umd.js'); return window.TPD_WORD(S.d); }),
    xlsx: (b) => make(b, 'TPD workpapers.xlsx', async () => { await script('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'); return window.TPD_BOOK(S.d, { FS, CHECK, alerts: T.alerts(S.d, today()) }); }),
  };
  async function make(b, name, run) {
    const m = $('#dlmsg'); if (!S.d.client || !S.d.fye) { m.className = 'msg bad'; m.textContent = 'Enter the client name and year end on the Overview tab first.'; return; }
    b.disabled = true; m.className = 'msg'; m.textContent = 'Building the file…';
    try { download(await run(), name); m.className = 'msg good'; m.textContent = name.endsWith('docx') ? 'Downloaded. In Word, press Ctrl+A then F9 to fill in the contents pages.' : 'Downloaded.'; } catch (e) { console.error(e); m.className = 'msg bad'; m.textContent = e.message; }
    b.disabled = false;
  }

  /* ---------- events ---------- */
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'q') { S.q = t.value; const at = t.selectionStart; draw(); const n = $('#q'); n.focus(); n.setSelectionRange(at, at); return; }
    if (t.id === 'arch') { S.arch = t.checked; draw(); return; }
    if (!t.dataset.p || !S.d) return;
    set(t.dataset.p, t.value); if ('num' in t.dataset) t.classList.toggle('badnum', t.value.trim() !== '' && t.value.trim() !== '-' && T.num(t.value) === null);
    if (['client', 'fye'].includes(t.dataset.p)) title();
    touch(); calc();
  });
  document.addEventListener('focusout', (e) => { const t = e.target; if (t.dataset && 'num' in t.dataset) { const n = T.num(t.value); if (n !== null) { t.value = n.toLocaleString('en-US', { maximumFractionDigits: 4 }); set(t.dataset.p, t.value); } } });
  document.addEventListener('toggle', (e) => { if (e.target.dataset?.t) { if (e.target.open) S.openText = e.target.dataset.t; else if (S.openText === e.target.dataset.t) S.openText = null; } }, true);
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button,tr[data-open]'); if (!b) return; const x = b.dataset;
    if ('close' in x) return dlg.close();
    if (x.act) return ACT[x.act](b);
    if (x.tab) { S.tab = x.tab; const d = S.dirty; draw(); if (d) touch(); scrollTo(0, 0); return; }
    if (x.add) { const L = get(x.add) || []; L.push(x.add === 'rents' ? { list: [] } : x.add === 'loans' ? { rows: [] } : x.add === 'points' ? { s: 'Open', pri: 'Normal' } : {}); set(x.add, L); draw(); touch(); const n = $(`[data-p^="${x.add}.${L.length - 1}."]`); if (n) n.focus(); return; }
    if (x.del) { const k = x.del.split('.'), i = +k.pop(), L = get(k.join('.')); if (Object.values(L[i]).some((v) => Array.isArray(v) ? v.length : v) && !confirm('Remove this entry?')) return; L.splice(i, 1); draw(); touch(); return; }
    if (x.read) return reader(x.read);
    if (x.draft) return draft(x.draft, b);
    if (x.roll) { say('Opening…'); try { const { case: c } = await api('get', { id: x.roll }); S.d = nextYear(shape(c.data)); S.cur = null; S.tab = 'overview'; draw(); touch(); } catch (err) { say(err.message, 'bad'); } return; }
    if (x.arch) { const c = S.cases.find((y) => y.id === x.arch); try { const r = await api('archive', { id: c.id, archived: !c.archived }); Object.assign(c, r.case); draw(); } catch (err) { say(err.message, 'bad'); } return; }
    const tr = e.target.closest('tr[data-open]'); if (tr) open(tr.dataset.open);
  });
  addEventListener('beforeunload', (e) => { if (S.dirty) e.preventDefault(); });
  start();
})();

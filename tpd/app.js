/* TPD Preparation: page code. Calculations are in calc.js, the Word draft in docgen.js, the workpapers in workpapers.js. */
(() => {
  'use strict';
  const cfg = window.TPD_CONFIG, T = window.TPD;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const dmy = (s) => s ? new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
  $('#tnmmlink').href = cfg.tnmmUrl; $('#portallink').href = cfg.portalUrl;

  const S = { sb: null, ai: false, cases: [], cur: null, d: null, tab: 'overview', dirty: false, busy: false, q: '', arch: false, reading: null };
  const FILES = new Map(); // files chosen in this visit, by document id. They stay in this browser and are not stored.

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
  const TABS = [['overview', 'Overview'], ['documents', 'Documents'], ['checklist', 'Checklist'], ['accounts', 'Accounts'], ['transactions', 'Transactions'], ['tests', 'Tests'], ['report', 'Report']];
  /* Document types: label, what is read from it, and the checklist line it answers */
  const DOC = {
    fs: ['Audited accounts, this year', ['accounts', 'transactions'], 'd2'], fsold: ['Audited accounts, earlier year', [], ''], comp: ['Accounts of a comparable company', ['comparable'], ''], prior: ['Prior-year TP report', ['prior'], 'd1'],
    replies: ['Client’s query replies', ['facts', 'transactions'], 'd6'], rpt: ['Related party transaction listing', ['transactions'], 'd7'], parties: ['Customer or supplier listing', ['parties'], 'd8'], tenancy: ['Tenancy agreement', ['rent'], 'd9'], loan: ['Loan or guarantee', ['loan', 'transactions'], 'd9'],
    agreement: ['Other agreement', ['facts'], 'd9'], tax: ['Tax computation or return', ['facts'], 'd3'], mgmt: ['Management accounts', [], 'd4'], profile: ['Annual return or company profile', ['facts'], 'd5'], chart: ['Group or organisation chart', ['facts'], 'd10'], rules: ['TP rules or guidelines', [], 'd11'], other: ['Other', [], ''],
  };
  const blank = () => ({ client: '', fye: '', status: 'In progress', pli: 'ncp', fs: { cur: {}, prev: {} }, sof: { cur: {}, prev: {} }, check: {}, docs: [], points: [], tx: [], fa: [], customers: [], suppliers: [], comps: [], rents: [], loans: [], search: {}, text: {}, notes: {} });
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
    documents: () => sec('Add what the client sent', 'Drop a zip file, a folder or several files. The app works out what each one is.', `<div class="grid">${f('client', 'Client name, or leave empty to take it from the files')}${f('fye', 'Financial year end, or leave empty', { type: 'date' })}</div>
      <div id="drop"><b>Drop files here</b><div class="row" style="justify-content:center"><label class="btn primary">Choose files or a zip<input type="file" id="pick" multiple accept=".zip,.pdf,.docx,.xlsx,.pptx,.csv,.txt,.eml,.jpg,.jpeg,.png" hidden></label><label class="btn">Choose a folder<input type="file" id="pickdir" webkitdirectory hidden></label></div><span class="muted">PDF, Word, Excel, PowerPoint, CSV, email (.eml) and pictures, of any length. Save old .doc and .xls files as .docx and .xlsx first.</span></div>
      <p class="muted">${S.ai ? 'The files are sent to Google Gemini to be identified and read. They are not stored in this app, so keep your own copies.' : 'Google Gemini is not switched on yet, so files are identified by their names only and no figures can be read. An admin needs to add TPD_GEMINI_API_KEY in Supabase.'}</p><p class="msg" id="docmsg" role="status"></p>`) + '<section class="sec" id="docs"></section>',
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
    if (S.tab === 'documents') docList();
    title(); calc(); mark();
  }
  const title = () => { const t = $('#title'); if (t) t.textContent = S.d.client ? `${S.d.client}${S.d.fye ? ', FYE ' + S.d.fye.slice(0, 4) : ''}` : 'New client year'; };
  const say = (t, c = '') => { const m = $('#msg'); if (m) { m.textContent = t; m.className = 'msg ' + c; } };
  const mark = () => { const b = $('#save'); if (b) b.disabled = !S.dirty || S.busy; };
  const touch = () => { S.dirty = true; say('Not saved yet', 'warn'); mark(); };
  const leave = () => S.reading ? confirm('Files are still being read. Leave and stop reading?') : !S.dirty || confirm('You have changes that are not saved. Leave without saving?');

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
  async function openPdf(file) { await script('vendor/pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; return pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise; }
  const pageText = async (doc, n) => (await (await doc.getPage(n)).getTextContent()).items.map((x) => x.str + (x.hasEOL ? '\n' : ' ')).join('').trim();
  async function picture(file, max) { const b = await createImageBitmap(file), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.8).split(',')[1]; }
  /* Gives a file as one or more parts, so that a file of any length is read in full. Each part: { body, pages: [..] }. */
  const PART = 20, CHARS = 250000;
  function* textParts(L) { // L: [page or 0, text]
    let t = '', pg = [];
    for (const [n, x] of L) for (let i = 0; i === 0 || i < x.length; i += CHARS) { const y = (n ? `=== PAGE ${n} ===\n` : '') + x.slice(i, i + CHARS) + '\n'; if (t && t.length + y.length > CHARS) { yield { body: { text: t }, pages: pg }; t = ''; pg = []; } t += y; if (n && pg.at(-1) !== n) pg.push(n); }
    yield { body: { text: t }, pages: pg };
  }
  async function* prepare(file, pages, only) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'pdf') {
      const doc = await openPdf(file);
      try {
        const L = only || (pages.trim() ? pageList(pages, doc.numPages) : Array.from({ length: doc.numPages }, (_, i) => i + 1));
        if (!L.length) throw new Error(`This file has ${doc.numPages} pages. Choose pages inside that range.`);
        if (L.length === doc.numPages && L.length <= PART && file.size < 11e6) { yield { body: { pdf: await b64(file) }, pages: L }; return; }
        const T0 = []; for (const n of L) T0.push([n, await pageText(doc, n)]);
        if (T0.filter((t) => t[1].length > 80).length > L.length * 0.8) { yield* textParts(T0); return; }
        let out = [], size = 0;
        for (const n of L) {
          const p = await doc.getPage(n), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 1500 / Math.max(v0.width, v0.height) });
          const c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
          await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
          const data = c.toDataURL('image/jpeg', 0.75).split(',')[1]; c.width = c.height = 0; p.cleanup();
          if (out.length && (out.length >= PART || size + data.length > 12e6)) { yield { body: { pages: out }, pages: out.map((x) => x.page) }; out = []; size = 0; }
          out.push({ page: n, data }); size += data.length;
        }
        yield { body: { pages: out }, pages: out.map((x) => x.page) };
      } finally { doc.destroy(); }
      return;
    }
    if (['jpg', 'jpeg', 'png'].includes(ext)) { yield { body: { pages: [{ page: 1, data: await picture(file, 2000) }] }, pages: [1] }; return; }
    yield* textParts([[0, await plainText(file, ext)]]);
  }
  async function plainText(file, ext) {
    if (ext === 'docx') { await script('vendor/mammoth.browser.min.js'); return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value; }
    if (ext === 'xlsx') {
      await script('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js');
      const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
      return wb.worksheets.map((w) => { const L = [`Sheet: ${w.name}`]; w.eachRow((r) => { const c = []; r.eachCell({ includeEmpty: true }, (x) => c.push(x.text)); L.push(c.join('\t')); }); return L.join('\n'); }).join('\n\n');
    }
    if (ext === 'pptx') {
      await script('vendor/fflate.js'); const z = fflate.unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (x) => /^ppt\/slides\/slide\d+\.xml$/.test(x.name) && x.originalSize < 2e7 }), no = (x) => +/(\d+)\.xml$/.exec(x)[1];
      return Object.keys(z).sort((a, b) => no(a) - no(b)).map((k) => `=== PAGE ${no(k)} ===\n` + [...new DOMParser().parseFromString(fflate.strFromU8(z[k]), 'text/xml').getElementsByTagName('a:t')].map((x) => x.textContent).join('\n')).join('\n');
    }
    if (['csv', 'txt', 'eml'].includes(ext)) return file.text();
    throw new Error('This file type cannot be read. Save it as PDF, .docx or .xlsx and add it again.');
  }
  /* Joins what was read from each part. The first figure found is kept; a different one later becomes a point to check. */
  function join(kind, R) {
    if (R.length < 2) return R[0] || {};
    const ask = [], arr = (x) => Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : [], nil = (v) => v === null || v === undefined || v === '', show = (v) => typeof v === 'number' ? T.rm(v) : String(v), at = (x) => x?.page ? ` (page ${x.page})` : '';
    const fill = (a, b, keys, label) => { for (const k of keys) { if (nil(b[k])) continue; if (nil(a[k])) a[k] = b[k]; else if (typeof a[k] === 'number' && a[k] !== b[k]) ask.push(`${label}${at(a)} shows ${show(a[k])}, but another part${at(b)} shows ${show(b[k])}.`); } return a; };
    /* Same line in two parts: merged. Two lines within one part are left as two. */
    const list = (key, match, keys, label) => { const out = []; for (const r of R) { const before = out.length; for (const x of arr(r[key])) { const had = out.slice(0, before).find((y) => match(y, x)); if (had) fill(had, x, keys, label(x)); else out.push({ ...x }); } } return out; };
    const first = (key) => { const o = {}; for (const r of R) for (const [k, v] of Object.entries(r[key] || {})) if (nil(o[k]) && !nil(v)) o[k] = v; return o; }, loose = (a, b) => !a || !b || same(a, b);
    const o = {};
    if (kind === 'accounts') { for (const k of ['client', 'regNo', 'fye']) o[k] = R.map((r) => r[k]).find((v) => !nil(v)) ?? null; for (const [g, N] of [['fs', FS], ['sof', SOF]]) o[g] = list(g, (a, b) => a.key === b.key, ['cur', 'prev'], (x) => (N.find((n) => n[0] === x.key) || ['', x.key])[1]); }
    else if (kind === 'transactions') { o.tx = list('tx', (a, b) => a.type === b.type && same(a.party, b.party), ['dir', 'country', 'cb', 'amt'], (x) => `${x.type}, ${x.party}`); o.fa = list('fa', (a, b) => a.nature === b.nature && same(a.party, b.party), ['dir', 'bf', 'add', 'rep', 'wo', 'cf'], (x) => `${x.nature}, ${x.party}`); }
    else if (kind === 'parties') for (const k of ['customers', 'suppliers']) o[k] = list(k, (a, b) => same(a.name, b.name), ['country', 'rel', 'amt'], (x) => x.name).sort((a, b) => T.n0(b.amt) - T.n0(a.amt));
    else if (kind === 'rent') o.rents = list('rents', (a, b) => loose(a.place, b.place) && loose(a.tenant, b.tenant), ['place', 'landlord', 'tenant', 'date', 'period', 'purpose', 'area', 'rent'], (x) => `Tenancy ${x.place || ''}`);
    else if (kind === 'loan') { o.loans = list('loans', (a, b) => loose(a.lender, b.lender) && loose(a.borrower, b.borrower), ['lender', 'borrower', 'ccy', 'amount', 'start', 'end', 'purpose', 'pay', 'changes'], (x) => `Loan ${x.lender || ''}`); const rates = R.flatMap((r) => arr(r.loans).flatMap((l) => arr(l.rates))); if (o.loans.length === 1) o.loans[0].rates = rates.filter((x, i) => rates.findIndex((y) => y.period === x.period && y.rate === x.rate) === i); }
    else if (kind === 'comparable') { const { questions, ...x } = R[0]; Object.assign(o, x); for (const r of R.slice(1)) fill(o, r, ['name', 'activity', 'fye', 'rev', 'ooi', 'cost', 'excl', 'rpSales', 'rpPurchases', 'cos', 'note', 'page'].filter((k) => k !== 'page' || nil(o.page)), 'The accounts'); }
    else { o.details = first('details'); if (kind === 'facts') o.facts = R.flatMap((r) => arr(r.facts)); else { o.text = {}; for (const r of R) for (const [k, v] of Object.entries(r.text || {})) if (typeof v === 'string' && v.trim()) o.text[k] = o.text[k] ? `${o.text[k]}\n\n${v.trim()}` : v.trim(); } }
    o.questions = [...ask, ...R.flatMap((r) => Array.isArray(r.questions) ? r.questions : [])];
    return o;
  }
  const span = (p) => !p.length ? 'Part of the file' : p.length === 1 ? `Page ${p[0]}` : `Pages ${p[0]} to ${p.at(-1)}`;
  /* Reads a whole file, however long. A part that takes too long is halved; a busy Gemini is tried again after a wait. */
  async function readFile(file, pages, kind, id, tell, live) {
    const got = [], missed = []; let n = 0;
    const send = async (part) => {
      for (let tries = 0; live(); tries++) {
        try { tell(part.pages.length ? `${span(part.pages)}${tries ? ', trying again' : ''}` : `Part ${n}`); const body = { ...part.body }; if (part.many) { const t = `This is ${part.pages.length ? span(part.pages).toLowerCase() : 'one part'} of a longer file. The rest is read separately, so do not list information as missing.\n`; body.text = t + (body.text || ''); } got.push((await api('read', { id, kind, ...body })).result); return; }
        catch (e) {
          if (['no_key', 'signin', 'no_access', 'not_approved'].includes(e.reason)) throw e;
          const P = part.body.pages;
          if (/too long|cut short/.test(e.message) && P?.length > 1) { const h = Math.ceil(P.length / 2); for (const Q of [P.slice(0, h), P.slice(h)]) await send({ body: { pages: Q }, pages: Q.map((x) => x.page), many: true }); return; }
          if (/too long|cut short/.test(e.message) && part.body.pdf && part.pages.length > 1) { const h = Math.ceil(part.pages.length / 2); for (const Q of [part.pages.slice(0, h), part.pages.slice(h)]) for await (const x of prepare(file, '', Q)) await send({ ...x, many: true }); return; }
          if (/too long|cut short/.test(e.message) && part.body.text?.length > 4000) { const t = part.body.text, i = t.lastIndexOf('\n', t.length / 2), h = i > 1000 ? i : Math.floor(t.length / 2); for (const x of [t.slice(0, h), t.slice(h)]) await send({ body: { text: x }, pages: part.pages, many: true }); return; }
          if (tries < 4 && !/did not accept|not allowed|could not read/.test(e.message)) { const s = [15, 30, 60, 60][tries]; tell(`Gemini is busy. Trying again in ${s} seconds`); for (let i = 0; i < s && live(); i++) await new Promise((ok) => setTimeout(ok, 1000)); continue; }
          if (/usage limit/.test(e.message)) throw Object.assign(new Error('Google Gemini’s usage limit for this key is used up, so reading stopped. Read the remaining files later, or raise the limit in Google AI Studio.'), { reason: 'limit' });
          missed.push(`${span(part.pages)} could not be read: ${e.message}`); return;
        }
      }
    };
    let hold = null; // one part is held back, so that it is known whether there are more
    for await (const part of prepare(file, pages)) { if (!live()) break; if (hold) { n++; await send({ ...hold, many: true }); } hold = part; }
    if (hold && live()) { n++; await send({ ...hold, many: n > 1 }); }
    return { result: got.length ? join(kind, got) : null, missed };
  }
  const dlg = $('#dlg');
  const KIND = { accounts: 'Read the audited accounts', transactions: 'Read related party transactions', comparable: 'Read a comparable company’s accounts' };
  async function reader(kind) {
    if (!S.cur || S.dirty) { if (!await save()) return; }
    dlg.innerHTML = `<form method="dialog" id="rf"><h2>${KIND[kind]}</h2><p>The file is sent to Google Gemini to be read. It is not stored in this app. You check every figure before it is used.</p>${S.ai ? '' : '<p class="msg warn">AI reading is not switched on yet. An admin needs to add the Gemini key in Supabase.</p>'}
      <label class="f">File: PDF, Word, Excel or CSV<input type="file" id="rfile" accept=".pdf,.docx,.xlsx,.csv,.txt" required></label><label class="f">Only some pages, if you prefer<input id="rpages" placeholder="For example 8-14, 32-35"></label>
      <p class="msg" id="rmsg" role="status"></p><div class="row"><button class="btn primary" id="rgo">Read file</button><button type="button" class="btn" data-close>Cancel</button></div></form>`;
    dlg.showModal();
    $('#rf').onsubmit = async (ev) => {
      ev.preventDefault();
      const m = $('#rmsg'), tell = (t, c = '') => { m.textContent = t; m.className = 'msg ' + c; }, go = $('#rgo'), file = $('#rfile').files[0], id = S.cur.id;
      go.disabled = true;
      const live = () => dlg.open && m.isConnected && S.cur?.id === id;
      try { tell('Opening the file…'); const { result, missed } = await readFile(file, $('#rpages').value, kind, id, (t) => tell(`Reading. ${t}…`), live); if (!live()) return; if (!result) throw new Error(missed[0] || 'Nothing could be read.'); if (missed.length) result.questions = [...missed, ...(Array.isArray(result.questions) ? result.questions : [])]; review([{ k: kind, r: result }], file.name); }
      catch (e) { tell(/password/i.test(e.name + e.message) ? 'This PDF has a password. Remove it and try again.' : e.message, 'bad'); go.disabled = false; }
    };
  }
  /* Turns what was read into lines to tick. Nothing is written into the case until staff tick it. */
  const same = (a, b) => { const k = (x) => String(x || '').toLowerCase().replace(/\b(sdn|bhd|berhad|sendirian|ltd|limited|pte|pt|co|company)\b/g, '').replace(/[^\p{L}\d]/gu, ''); return !!k(a) && k(a) === k(b); };
  function lines(kind, r, file) {
    const P = [], name = (L, k) => (L.find((x) => x[0] === k) || [])[1], src = (x) => `${file}${x.page ? `, page ${x.page}` : ''}`, arr = (x) => Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : [];
    const str = (v) => v === null || v === undefined || typeof v === 'object' ? '' : String(v), amt = (v) => { const n = T.num(v); return n === null ? '' : String(n); }, one = (v, ok) => ok.includes(v) ? v : '', day = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '';
    /* d: already entered, so it is not ticked by "Tick all" */
    const put = (o) => P.push({ now: '', s: file, ...o });
    const detail = (o) => { for (const [k, l] of [['client', 'Client name'], ['regNo', 'Company number'], ['taxNo', 'Tax file number'], ['fye', 'Financial year end'], ['groupName', 'Group name'], ['activity', 'Principal activity'], ['headcount', 'Number of employees']]) { const v = k === 'fye' ? day(o?.[k]) : str(o?.[k]), now = str(S.d[k]); if (v && !same(v, now)) put({ l, v, now, d: !!now, go: () => set(k, v) }); } };
    if (kind === 'accounts') {
      detail({ client: r.client, regNo: r.regNo, fye: r.fye });
      for (const [g, L] of [['fs', FS], ['sof', SOF]]) for (const x of arr(r[g])) { const l = name(L, x.key); if (!l) continue; for (const [y, w] of [['cur', 'this year'], ['prev', 'last year']]) { const v = amt(x[y]), now = T.num(S.d[g][y][x.key]); if (v !== '' && +v !== now) put({ l: `${l}, ${w}`, v: T.rm(+v), now: now === null ? '' : T.rm(now), d: now !== null, s: src(x), n: str(x.note), go: () => set(`${g}.${y}.${x.key}`, v) }); } }
    } else if (kind === 'transactions') {
      for (const x of arr(r.tx)) { const type = one(x.type, TXTYPES) || 'Other', had = S.d.tx.find((t) => t.type === type && same(t.party, x.party)); put({ l: `${type}: ${str(x.party) || 'party not named'}${x.country ? ', ' + str(x.country) : ''}`, v: T.rm(T.num(x.amt)), now: had ? T.rm(T.num(had.amt)) : '', d: had && T.num(had.amt) !== null, s: src(x), n: str(x.note), go: () => { const v = { type, dir: one(x.dir, ['received', 'paid']), party: str(x.party), country: str(x.country), cb: one(x.cb, ['domestic', 'cross']), amt: amt(x.amt), note: src(x) }; if (had) for (const k of Object.keys(v)) { if (v[k]) had[k] = v[k]; } else S.d.tx.push(v); } }); }
      for (const x of arr(r.fa)) { const nature = one(x.nature, ['Loan', 'Advance', 'Guarantee', 'Other']) || 'Other', had = S.d.fa.find((t) => t.nature === nature && same(t.party, x.party)); put({ l: `${nature}: ${str(x.party) || 'party not named'}`, v: T.rm(T.num(x.cf)), now: had ? T.rm(T.faClose(had)) : '', d: had && T.num(had.cf) !== null, s: src(x), n: str(x.note), go: () => { const v = { party: str(x.party), nature, dir: one(x.dir, ['given', 'received']), ...Object.fromEntries(['bf', 'add', 'rep', 'wo', 'cf'].map((k) => [k, amt(x[k])])) }; if (had) for (const k of Object.keys(v)) { if (v[k]) had[k] = v[k]; } else S.d.fa.push(v); } }); }
    } else if (kind === 'comparable') {
      const share = (a, b) => { const x = T.num(a), y = T.num(b); return x === null || !y ? '' : (x / y * 100).toFixed(2); };
      const c = { name: str(r.name), activity: str(r.activity), fye: day(r.fye), rev: amt(r.rev), ooi: amt(r.ooi), cost: amt(r.cost), excl: amt(r.excl), rps: share(r.rpSales, r.rev), rpp: share(r.rpPurchases, r.cos) }, had = S.d.comps.find((x) => same(x.name, c.name));
      put({ l: `${c.name || 'Company'}, year end ${c.fye ? dmy(c.fye) : 'not found'}`, v: `Turnover ${T.rm(T.num(c.rev))}; total costs ${T.rm(T.num(c.cost))}`, now: had ? T.rm(T.num(had.rev)) : '', d: had && T.num(had.rev) !== null, s: src(r), n: `${str(r.note)} Related sales ${c.rps || '–'}%, related purchases ${c.rpp || '–'}% of cost of sales.`, go: () => { if (had) Object.assign(had, c); else S.d.comps.push(c); } });
    } else if (kind === 'parties') {
      for (const k of ['customers', 'suppliers']) for (const x of arr(r[k])) { const had = S.d[k].find((t) => same(t.name, x.name)); put({ l: `${k === 'customers' ? 'Customer' : 'Supplier'}: ${str(x.name)}${x.country ? ', ' + str(x.country) : ''}`, v: T.rm(T.num(x.amt)), now: had ? T.rm(T.num(had.amt)) : '', d: had && T.num(had.amt) !== null, s: src(x), go: () => { const v = { name: str(x.name), country: str(x.country), rel: one(x.rel, ['yes', 'no']), amt: amt(x.amt) }; if (had) for (const q of Object.keys(v)) { if (v[q]) had[q] = v[q]; } else S.d[k].push(v); } }); }
    } else if (kind === 'rent') {
      for (const x of arr(r.rents)) { const had = S.d.rents.find((t) => same(t.place, x.place)), v = { place: str(x.place), landlord: str(x.landlord), tenant: str(x.tenant), date: day(x.date), period: str(x.period), purpose: str(x.purpose), area: amt(x.area), rent: amt(x.rent), dir: same(x.tenant, S.d.client) ? 'paid' : same(x.landlord, S.d.client) ? 'received' : '' }; put({ l: `Tenancy: ${v.place || 'address not found'}`, v: `RM${T.rm(T.num(v.rent))} a month, ${v.period || 'period not found'}`, now: had ? 'RM' + T.rm(T.num(had.rent)) : '', d: !!had, s: src(x), n: str(x.note), go: () => { if (had) for (const k of Object.keys(v)) { if (v[k]) had[k] = v[k]; } else S.d.rents.push({ ...v, list: [] }); } }); }
    } else if (kind === 'loan') {
      for (const x of arr(r.loans)) { const had = S.d.loans.find((t) => same(t.lender, x.lender) && same(t.borrower, x.borrower)), v = { lender: str(x.lender), borrower: str(x.borrower), ccy: str(x.ccy), amount: amt(x.amount), start: day(x.start), end: str(x.end), purpose: str(x.purpose), pay: str(x.pay), changes: str(x.changes), dir: same(x.lender, S.d.client) ? 'received' : same(x.borrower, S.d.client) ? 'paid' : '' }, R = arr(x.rates).map((q) => ({ period: str(q.period), rate: amt(q.rate) })); put({ l: `Loan: ${v.lender || '?'} to ${v.borrower || '?'}`, v: `${v.ccy || ''} ${T.rm(T.num(v.amount))}${R.length ? ', ' + R.map((q) => q.rate + '%').join(', ') : ''}`, now: had ? T.rm(T.num(had.amount)) : '', d: !!had, s: src(x), n: str(x.note), go: () => { if (had) { for (const k of Object.keys(v)) if (v[k]) had[k] = v[k]; (had.rows ||= []).push(...R.filter((q) => !had.rows.some((z) => z.period === q.period))); } else S.d.loans.push({ ...v, rows: R }); } }); }
    } else if (kind === 'facts' || kind === 'prior') {
      detail(r.details);
      if (kind === 'facts') for (const x of arr(r.facts)) { const k = str(x.section), l = name(TEXTS, k), t = str(x.fact).trim(); if (!l || !t || ['industry', 'methods'].includes(k)) continue; put({ l: `Note for ${l}`, v: t, wide: 1, d: (S.d.notes[k] || '').includes(t), s: src(x), go: () => { S.d.notes[k] = [S.d.notes[k], `${t} (${src(x)})`].filter(Boolean).join('\n'); } }); }
      else for (const [k, l] of TEXTS) { const t = str(r.text?.[k]).trim(); if (t && !['industry', 'methods'].includes(k)) put({ l: `Report text: ${l}`, v: t.length > 260 ? t.slice(0, 260) + '…' : t, wide: 1, now: S.d.text[k] ? 'Text entered' : '', d: !!S.d.text[k], go: () => { S.d.text[k] = t; const w = 'Text was brought forward from the prior-year report. Check every fact in it against this year’s replies.'; if (!S.d.points.some((p) => p.t === w)) S.d.points.push({ t: w, who: 'Preparer', pri: 'High', s: 'Open' }); } }); }
    }
    return { P, Q: (Array.isArray(r.questions) ? r.questions : []).filter((q) => typeof q === 'string' && q.trim()).map((q) => `${q.trim()} (${file})`) };
  }
  function review(found, file, done) {
    const all = found.map((x) => lines(x.k, x.r, file)), P = all.flatMap((x) => x.P), Q = [...new Set(all.flatMap((x) => x.Q))];
    dlg.innerHTML = `<form method="dialog" id="vf"><h2>Check what was read</h2><p class="muted">${esc(file)}</p><p>Compare each line with the document before you tick it. Nothing is used until you press “Use ticked lines”.</p>${P.length ? `<div class="scroll"><table style="min-width:640px"><thead><tr><th></th><th>Item</th><th>Read from file</th><th class="r">Entered now</th><th>Page</th></tr></thead><tbody>${P.map((p, i) => `<tr><td><input type="checkbox" data-i="${i}"${p.d ? ' data-had' : ''} aria-label="Use ${esc(p.l)}"></td><td>${esc(p.l)}${p.n ? `<div class="muted">${esc(p.n)}</div>` : ''}</td><td${p.wide ? '' : ' class="r"'}>${esc(p.v)}</td><td class="r muted">${esc(p.now)}${p.d ? `<div>${pill('Already entered', 'warn')}</div>` : ''}</td><td class="muted">${esc(p.s === file ? '' : p.s.slice(file.length + 7))}</td></tr>`).join('')}</tbody></table></div>` : '<p>Nothing new was found in this file.</p>'}
      ${Q.length ? `<h3>Points to check</h3>${Q.map((q, i) => `<label class="row" style="flex-wrap:nowrap"><input type="checkbox" data-q="${i}"> <span>${esc(q)}</span></label>`).join('')}<p class="muted">Ticked points are added to Open points.</p>` : ''}
      <div class="row"><button class="btn primary">${P.length || Q.length ? 'Use ticked lines' : 'Finish'}</button>${P.length > 1 ? '<button type="button" class="btn" id="vall">Tick all new lines</button>' : ''}<button type="button" class="btn" data-close>Cancel</button></div><p class="msg" id="vmsg" role="status"></p></form>`;
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    if ($('#vall')) $('#vall').onclick = () => $$('[data-i]:not([data-had])', dlg).forEach((x) => { x.checked = true; });
    $('#vf').onsubmit = (ev) => {
      const a = $$('[data-i]:checked', dlg), q = $$('[data-q]:checked', dlg);
      if (!a.length && !q.length && (P.length || Q.length) && !confirm('Nothing is ticked. Finish with this file without using anything from it?')) { ev.preventDefault(); return; }
      a.forEach((x) => P[+x.dataset.i].go()); q.forEach((x) => S.d.points.push({ t: Q[+x.dataset.q], who: 'Preparer', pri: 'Normal', s: 'Open' })); if (done) done(a.length); draw(); touch();
    };
  }

  /* ---------- documents: add, identify, read ---------- */
  const docSay = (t, c = '') => { const m = $('#docmsg'); if (m) { m.textContent = t; m.className = 'msg ' + c; } };
  const canRead = (n) => /\.(pdf|docx|xlsx|pptx|csv|txt|eml|jpe?g|png)$/i.test(n);
  /* Opens zip files, also a zip inside a zip, and leaves out system files. */
  async function unpack(list, deep = 0) {
    const out = [], bad = []; let total = 0;
    for (const { file, path } of list) {
      if (/(^|\/)(__MACOSX\/|\.|~\$|Thumbs\.db|desktop\.ini)/i.test(path)) continue;
      if (!/\.zip$/i.test(path)) { out.push({ file, path }); continue; }
      if (deep > 2) { bad.push(`${path}: too many zip files inside each other`); continue; }
      try {
        await script('vendor/fflate.js');
        if (file.size > 5e8) throw new Error('larger than 500 MB. Split it into smaller zip files');
        const u = new Uint8Array(await file.arrayBuffer()); if (u[0] === 0x50 && u[6] & 1) throw new Error('has a password. Remove the password and add it again');
        const z = await new Promise((ok, no) => fflate.unzip(u, { filter: (x) => { if (x.name.endsWith('/')) return false; total += x.originalSize; if (total > 1.5e9) throw new Error('too large once opened. Split it into smaller zip files'); return true; } }, (e, d) => e ? no(e) : ok(d)));
        const r = await unpack(Object.entries(z).map(([n, d]) => ({ file: new File([d], n.split('/').pop()), path: n })), deep + 1); out.push(...r.out); bad.push(...r.bad);
      } catch (e) { bad.push(`${path}: ${/password|larger|too large/.test(e.message) ? e.message : 'could not be opened. Check that it is a normal .zip file'}`); }
    }
    return { out, bad };
  }
  /* First guess from the name, used when Gemini is off or does not answer. */
  function guess(path) {
    const t = path.toLowerCase().replace(/[_\-.]+/g, ' '), y = (S.d.fye || '').slice(0, 4), years = t.match(/20\d\d/g) || [];
    const old = y && years.length && !years.includes(y);
    return /transfer pricing (rules|guidelines)|mtpg|p ?u ?\(a\)/.test(t) ? 'rules' : /\bc?tpd\b|transfer pricing doc|tp report/.test(t) ? 'prior' : /comparable/.test(t) ? 'comp' : /tenan|rental|lease/.test(t) ? 'tenancy' : /loan|guarantee/.test(t) ? 'loan' : /agreement|licen[cs]e|royalt|contract/.test(t) ? 'agreement'
      : /quer(y|ies)|repl(y|ies)|information request|questionnaire/.test(t) ? 'replies' : /tax comp|form c\b|borang c/.test(t) ? 'tax' : /related part|\brpt\b|inter ?co/.test(t) ? 'rpt' : /customer|supplier|debtor|creditor|sales list|purchase list/.test(t) ? 'parties' : /management acc|trial balance|\btb\b/.test(t) ? 'mgmt'
      : /audit|financial statement|\bafs\b|\bfs\b|accounts/.test(t) ? (old ? 'fsold' : 'fs') : /annual return|ssm|company profile|section 14|superform/.test(t) ? 'profile' : /chart|structure/.test(t) ? 'chart' : 'other';
  }
  async function sample(file, name) {
    const ext = name.split('.').pop().toLowerCase();
    if (ext === 'pdf') {
      const doc = await openPdf(file); let t = ''; for (let i = 1; i <= Math.min(3, doc.numPages) && t.length < 2400; i++) t += await pageText(doc, i) + '\n';
      if (t.trim().length > 120) return { text: t.slice(0, 2400) };
      const p = await doc.getPage(1), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 1000 / Math.max(v0.width, v0.height) }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      return { image: c.toDataURL('image/jpeg', 0.7).split(',')[1] };
    }
    if (['jpg', 'jpeg', 'png'].includes(ext)) return { image: await picture(file, 1000) };
    return { text: (await plainText(file, ext)).slice(0, 2400) };
  }
  async function addFiles(list) {
    if (S.reading) return docSay('Wait until the current files are finished.', 'warn');
    if (!list.length) return;
    const d = S.d, run = S.reading = { stop: false }, live = () => S.d === d && !run.stop, notes = [];
    try {
      docSay('Opening the files…'); docList();
      const { out, bad } = await unpack(list); if (!live()) return; notes.push(...bad);
      if (out.length > 200) { notes.push(`Only the first 200 of ${out.length} files were added`); out.length = 200; }
      const fresh = [];
      for (const { file, path } of out) {
        const old = d.docs.find((x) => x.path === path && x.size === file.size);
        if (old) { FILES.set(old.id, file); if (old.st === 'error') { old.st = 'ready'; old.msg = ''; } continue; }
        const ok = canRead(path), x = { id: crypto.randomUUID(), name: path.split('/').pop(), path, size: file.size, type: guess(path), st: ok ? 'ready' : 'skip', msg: ok ? '' : /\.(doc|xls|ppt)$/i.test(path) ? `Save as .${path.split('.').pop().toLowerCase()}x and add it again` : 'This file type cannot be read', at: today() };
        d.docs.push(x); if (ok) { FILES.set(x.id, file); fresh.push(x); }
      }
      docList(); if (d.docs.length) touch();
      if (S.ai) for (let i = 0; i < fresh.length && live(); i += 8) {
        const B = fresh.slice(i, i + 8), F = []; docSay(`Identifying files ${i + 1} to ${i + B.length} of ${fresh.length}…`);
        for (const [n, x] of B.entries()) { try { F.push({ n: n + 1, name: x.path, ...await sample(FILES.get(x.id), x.name) }); } catch (e) { x.st = 'error'; x.msg = /password/i.test(e.name + e.message) ? 'This file has a password. Remove it and add the file again' : 'This file could not be opened. Check that it opens on your computer'; } }
        if (!F.length || !live()) continue;
        try {
          const { result } = await api('identify', { client: d.client, fye: d.fye, files: F }); if (!live()) return;
          for (const g of Array.isArray(result.files) ? result.files : []) { const x = B[g?.n - 1]; if (!x || !Object.hasOwn(DOC, g.type)) continue; x.type = g.type; x.co = typeof g.company === 'string' ? g.company : ''; x.ye = /^\d{4}-\d{2}-\d{2}$/.test(g.yearEnd || '') ? g.yearEnd : ''; x.sure = g.sure !== false; }
          const got = []; if (!d.client && typeof result.client === 'string' && result.client.trim()) { d.client = result.client.trim(); got.push('client name'); } if (!d.fye && /^\d{4}-\d{2}-\d{2}$/.test(result.fye || '')) { d.fye = result.fye; got.push('year end'); }
          if (got.length) { notes.push(`The ${got.join(' and ')} came from the files. Check ${got.length > 1 ? 'them' : 'it'} above`); for (const k of ['client', 'fye']) { const e = $(`[data-p="${k}"]`); if (e) e.value = d[k] || ''; } title(); }
        } catch (e) { notes.push(`${e.message} Types were guessed from the file names`); break; }
        docList();
      }
      if (live()) docSay([`${out.length} ${out.length === 1 ? 'file' : 'files'} added. Check the types below${S.ai ? ', then press “Read the files”' : ''}.`, ...notes.map((n) => n.replace(/\.?$/, '.'))].join(' '), notes.length ? 'warn' : 'good');
    } catch (e) { console.error(e); docSay(e.message, 'bad'); } finally { if (S.reading === run) S.reading = null; if (S.d === d) { docList(); mark(); } }
  }
  const todo = (x) => x.st === 'ready' && FILES.has(x.id) && (DOC[x.type]?.[1] || []).length;
  async function readAll(only) {
    if (S.reading) return;
    if (!S.d.client || !S.d.fye) return docSay('Enter the client name and year end above first.', 'bad');
    /* Files whose type is known count as received on the checklist. */
    S.d.docs.forEach((x) => { const k = DOC[x.type]?.[2]; if (!k || x.st === 'skip') return; const c = S.d.check[k] ||= {}; if (!c.s || c.s === 'Waiting') { c.s = 'Done'; c.n ||= `Received: ${x.name}`; } });
    if (!await save()) return docSay('The case could not be saved, so reading did not start. See the message at the top.', 'bad');
    const d = S.d, id = S.cur.id, run = S.reading = { stop: false }, L = d.docs.filter((x) => (only ? x.id === only : todo(x))); let n = 0, k = 0;
    const live = () => S.d === d && !run.stop, tell = () => { if (S.d === d) { docSay(`Reading ${Math.min(n + 1, L.length)} of ${L.length}. Long files are read in parts and take longer. You can work on other tabs, but keep this page open.`); docList(); } };
    const one = async () => { while (k < L.length && live()) { const x = L[k++]; x.st = 'reading'; x.msg = ''; tell(); const found = [], err = [];
      for (const kind of DOC[x.type][1]) { if (!live()) break; try { const { result, missed } = await readFile(FILES.get(x.id), '', kind, id, (t) => { x.msg = t; if (S.d === d) docList(); }, live); if (result) found.push({ k: kind, r: result }); err.push(...missed); } catch (e) { console.error(e); err.push(/password/i.test(e.name + e.message) ? 'This file has a password. Remove it and add the file again.' : e.message); if (['no_key', 'signin', 'limit'].includes(e.reason)) run.stop = true; } }
      x.msg = [...new Set(err)].join(' '); if (run.stop && !err.length) x.st = 'ready'; /* stopped half way: read it again in full later */ else if (found.length) { x.found = found; x.st = 'found'; } else x.st = err.length ? 'error' : 'ready'; n++; tell(); } };
    await Promise.all([one(), one()]);
    if (S.reading === run) S.reading = null; if (S.d !== d) return;
    const w = d.docs.filter((x) => x.st === 'found').length; docList(); touch(); await save();
    docSay(w ? `${w} ${w === 1 ? 'file is' : 'files are'} ready. Press “Check” on each one to choose what to use.` : 'No figures were read. See the notes beside each file.', w ? 'good' : 'bad');
  }
  function docList() {
    const e = $('#docs'); if (!e) return; const L = S.d.docs, busy = !!S.reading, n = L.filter(todo).length, miss = CHECK[0][1].filter(([k]) => !['Done', 'Not applicable'].includes(S.d.check[k]?.s) && !L.some((x) => DOC[x.type]?.[2] === k && x.st !== 'skip')).map((x) => x[1]);
    const state = (x) => x.st === 'skip' ? pill('Not read', 'warn') : x.st === 'reading' && busy ? pill('Reading…') : x.st === 'found' ? pill('Ready to check', 'warn') : x.st === 'done' ? pill('Checked', 'good') : x.st === 'error' ? pill('Problem', 'bad') : !(DOC[x.type]?.[1] || []).length ? pill('Received') : FILES.has(x.id) ? pill('Not read yet') : pill('Add the file again to read it', 'warn');
    L.forEach((x) => { if (x.st === 'reading' && !busy) x.st = 'ready'; });
    e.innerHTML = `<div class="row"><div class="grow"><h2>Documents received</h2><p class="muted">${L.length ? `${L.length} ${L.length === 1 ? 'file' : 'files'}. Change the type if it is wrong before you read it.` : 'None yet.'}</p></div>${busy ? '<button type="button" class="btn" data-act="stop">Stop</button>' : S.ai && n ? `<button type="button" class="btn primary" data-act="readall">Read the files (${n})</button>` : ''}</div>
      ${L.length ? `<div class="scroll"><table style="min-width:900px"><thead><tr><th>File</th><th>What it is</th><th>Company and year end</th><th>Status</th><th></th></tr></thead><tbody>${L.map((x, i) => `<tr><td style="max-width:300px;overflow-wrap:anywhere"><b>${esc(x.name)}</b>${x.path.includes('/') ? `<div class="muted">${esc(x.path.slice(0, x.path.lastIndexOf('/')))}</div>` : ''}</td><td style="width:250px">${x.st === 'skip' ? '' : inp(`docs.${i}.type`, { opts: Object.entries(DOC).map(([k, v]) => [k, v[0]]), req: 1, label: `Type of ${x.name}` })}${x.sure === false && x.st === 'ready' ? `<div>${pill('Not sure, please check', 'warn')}</div>` : ''}</td><td class="muted">${esc(x.co || '')}${x.ye ? `<div>${dmy(x.ye)}</div>` : ''}</td><td>${state(x)}${x.msg ? `<div class="muted" style="max-width:260px">${esc(x.msg)}</div>` : ''}</td><td class="r">${x.st === 'found' ? `<button type="button" class="btn sm primary" data-check="${x.id}">Check</button>` : S.ai && !busy && FILES.has(x.id) && ['done', 'error'].includes(x.st) && (DOC[x.type]?.[1] || []).length ? `<button type="button" class="btn sm" data-again="${x.id}">Read again</button>` : ''} ${busy ? '' : `<button type="button" class="btn x" data-deldoc="${x.id}" aria-label="Remove ${esc(x.name)}">Remove</button>`}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${L.length && miss.length ? `<p><b>Still to collect:</b> ${esc(miss.join('; '))}.</p>` : ''}`;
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
    new: () => { S.d = blank(); S.cur = null; S.tab = 'documents'; S.dirty = false; draw(); },
    readall: () => readAll(), stop: () => { if (S.reading) { S.reading.stop = true; docSay('Stopping after the current files…'); } },
    back: () => { if (!leave()) return; if (S.reading) S.reading.stop = true; S.reading = null; FILES.clear(); S.d = S.cur = null; S.dirty = false; draw(); },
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
    if (/^docs\.\d+\.type$/.test(t.dataset.p)) { const c = S.d.docs[+t.dataset.p.split('.')[1]]; c.sure = true; if (!S.reading && ['done', 'error'].includes(c.st)) { c.st = 'ready'; c.msg = ''; } docList(); }
    touch(); calc();
  });
  document.addEventListener('change', (e) => { const t = e.target; if (t.id !== 'pick' && t.id !== 'pickdir') return; const L = [...t.files].map((file) => ({ file, path: file.webkitRelativePath || file.name })); t.value = ''; addFiles(L); });
  const walk = async (en) => en.isFile ? [await new Promise((ok, no) => en.file((file) => ok({ file, path: en.fullPath.replace(/^\//, '') }), no))] : (async () => { const rd = en.createReader(), out = []; for (;;) { const B = await new Promise((ok, no) => rd.readEntries(ok, no)); if (!B.length) return out; for (const x of B) out.push(...await walk(x)); } })();
  for (const ev of ['dragover', 'dragleave', 'drop']) document.addEventListener(ev, async (e) => {
    const z = $('#drop'); if (!z || !e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); z.classList.toggle('on', ev === 'dragover'); if (ev !== 'drop') return;
    const E = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean), F = [...e.dataTransfer.files];
    try { addFiles(E.length ? (await Promise.all(E.map(walk))).flat() : F.map((file) => ({ file, path: file.name }))); } catch { docSay('Those files could not be opened. Use “Choose files” instead.', 'bad'); }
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
    if (x.check) { const c = S.d.docs.find((y) => y.id === x.check); return review(c.found, c.name, () => { c.st = 'done'; delete c.found; }); }
    if (x.again) { const c = S.d.docs.find((y) => y.id === x.again); c.st = 'ready'; return readAll(c.id); }
    if (x.deldoc) { const i = S.d.docs.findIndex((y) => y.id === x.deldoc), c = S.d.docs[i]; if (c.found && !confirm('What was read from this file has not been checked yet. Remove it?')) return; FILES.delete(c.id); S.d.docs.splice(i, 1); docList(); touch(); return; }
    if (x.read) return reader(x.read);
    if (x.draft) return draft(x.draft, b);
    if (x.roll) { say('Opening…'); try { const { case: c } = await api('get', { id: x.roll }); S.d = nextYear(shape(c.data)); S.cur = null; S.tab = 'overview'; draw(); touch(); } catch (err) { say(err.message, 'bad'); } return; }
    if (x.arch) { const c = S.cases.find((y) => y.id === x.arch); try { const r = await api('archive', { id: c.id, archived: !c.archived }); Object.assign(c, r.case); draw(); } catch (err) { say(err.message, 'bad'); } return; }
    const tr = e.target.closest('tr[data-open]'); if (tr) open(tr.dataset.open);
  });
  addEventListener('beforeunload', (e) => { if (S.dirty || S.reading) e.preventDefault(); });
  start();
})();

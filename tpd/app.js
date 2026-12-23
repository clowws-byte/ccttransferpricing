{
const C = window.TPCalc;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const RM = C.fmtRM, PCT = C.fmtPct, N = C.num;

const TXN_TYPES = ['Purchases', 'Sales', 'Royalty', 'Management fee', 'GKA management fee', 'Service fee', 'Interest expense', 'Interest income', 'Rental', 'Reimbursement', 'Other'];
const FILE_KINDS = { fs: 'Audited financial statements', prior: 'Prior-year TPD', queries: 'Client query replies', soa: 'Loan statements (SOA)', bench: 'Benchmark data', master: 'Group Master File / template', other: 'Other' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let db = null, sample = null, downloads = null;
let jobs = {}, cur = null, tab = 'overview';
let dirty = new Set(), saveTimer = null;
let files = [], filesFor = null;
const fileBlobs = {}; // fid -> File (this session only)
let extractions = {}; // fid -> {kind, data, error, busy}
let busy = {};

const boot = window.claude?.hot?.data;
if (boot) { cur = boot.cur || null; tab = boot.tab || 'overview'; }
window.claude?.hot?.snapshot?.(() => ({ cur, tab }));

function newJob() {
  const y = new Date().getFullYear() - 1;
  return {
    id: uid(), client: '', fye: y + '-12-31', prepared: '', gbi: '',
    fs: { revenue: '', cos: '', admin: '', otherExp: '', otherInc: '', finCost: '', pbt: '', royalty: '', prevRevenue: '', prevPbt: '' },
    txns: [], fa: [],
    sets: [], royalty: { rate: '', recorded: '', set: '' }, mgmt: { markup: '', set: '' },
    loan: { party: '', margin: '', fsInterest: '', months: MONTHS.map((m, i) => ({ m: m + ' ' + y, total: '', alr: '', interest: '' })) },
    comps: [], review: { text: '', findings: [] }, manual: [], doneAuto: {}, narrative: {},
    createdAt: Date.now(), updatedAt: Date.now(),
  };
}
const J = () => jobs[cur];
const fyeYear = j => (j.fye || '').slice(0, 4) || '—';

/* ---------------- persistence ---------------- */
function setSave(t, err) { const s = $('#save'); s.textContent = t; s.classList.toggle('err', !!err); }
function markDirty() {
  const j = J(); if (!j) return;
  j.updatedAt = Date.now(); dirty.add(j.id);
  if (!db) { setSave('Not saved – storage unavailable', true); return; }
  setSave('Saving…'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 700);
}
async function flush() {
  if (!db) return;
  const ids = [...dirty]; dirty.clear();
  try {
    for (const id of ids) if (jobs[id]) await db.doc('jobs/' + id).set(JSON.parse(JSON.stringify(jobs[id])));
    setSave('Saved');
  } catch (e) { if (e.status === 409) { setSave(e.message, true); return; } ids.forEach(i => dirty.add(i)); setSave('Save failed – retrying', true); saveTimer = setTimeout(flush, 4000); }
}

async function start() {
  renderJobs();
  try { db = await claude.use('db'); } catch { db = null; }
  if (!db) {
    setSave('Not saved – storage unavailable', true);
    if (!Object.keys(jobs).length) { const j = newJob(); jobs[j.id] = j; cur = j.id; }
    renderJobs(); render(); return;
  }
  const t = setTimeout(() => { setSave('Still loading…'); }, 10000);
  db.collection('jobs').onSnapshot(snap => {
    clearTimeout(t);
    for (const d of snap.docs) {
      const data = d.data(); if (!data) continue;
      if (dirty.has(d.id)) continue;
      const mine = jobs[d.id];
      if (mine && d.id === cur && mine.updatedAt >= (data.updatedAt || 0)) continue;
      jobs[d.id] = JSON.parse(JSON.stringify(data));
    }
    const live = new Set(snap.docs.map(d => d.id));
    if (!snap.metadata?.fromCache) for (const id of Object.keys(jobs)) if (!live.has(id) && !dirty.has(id)) delete jobs[id];
    if (!cur || !jobs[cur]) cur = Object.values(jobs).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id || null;
    setSave('Saved');
    const focused = document.activeElement && document.activeElement.matches('input,textarea,select');
    renderJobs(); if (!focused) render(); else outputs();
  }, err => { clearTimeout(t); setSave('Could not load – ' + (err?.message || 'error'), true); render(); });
  claude.use('sample').then(s => { sample = s; if (tab === 'review' || tab === 'draft' || tab === 'sources') render(); });
  claude.use('downloads').then(d => { downloads = d; if (tab === 'draft') render(); });
}

/* ---------------- rail ---------------- */
function levelOf(j) { const t = totals(j); return C.threshold(j.gbi || j.fs.revenue, t.cross, t.faMax, j.txns.length || j.fa.length ? t.all + t.faMax : null); }
function renderJobs() {
  const list = Object.values(jobs).sort((a, b) => (a.client || '').localeCompare(b.client || '') || b.fye.localeCompare(a.fye));
  $('#jobs').innerHTML = list.length ? list.map(j => `<button class="job ${j.id === cur ? 'on' : ''}" data-job="${esc(j.id)}"><b>${esc(j.client || 'Untitled client')}</b><small>FYE ${esc(j.fye || '—')} · ${esc(levelOf(j).label.split(' (')[0])}</small></button>`).join('')
    : '<p class="small" style="padding:8px">No client years yet.</p>';
}

/* ---------------- derived ---------------- */
function totals(j) {
  const amt = t => Math.abs(N(t.amount) || 0);
  const all = j.txns.reduce((s, t) => s + amt(t), 0);
  const cross = j.txns.filter(t => (t.country || '').toLowerCase() !== 'malaysia').reduce((s, t) => s + amt(t), 0);
  const faBal = j.fa.reduce((s, f) => s + Math.abs(N(f.cf) || 0), 0);
  const faMax = j.fa.reduce((s, f) => s + Math.max(Math.abs(N(f.bf) || 0), Math.abs(N(f.cf) || 0)), 0);
  return { all, cross, faBal, faMax, unsupported: j.txns.filter(t => !t.supported) };
}
function setValues(s) { return (s?.values || '').split(/[\n,;\t]+/).map(x => x.trim()).filter(Boolean).map(v => { let n = N(v); if (n !== null && !/%/.test(v) && Math.abs(n) > 1) n = n / 100; return n; }).filter(v => v !== null); }
function setRange(s) { const v = setValues(s); if (!v.length) return null; if (s.metric === 'FCMU-from-OM') return C.range(v.map(C.omToMu)); return C.range(v); }
function compRange(j) { return C.range(j.comps.filter(c => c.accepted !== false).map(c => { let n = N(c.pli); if (n !== null && !/%/.test(c.pli) && Math.abs(n) > 1) n /= 100; return n; }).filter(v => v !== null)); }

function checks(j) {
  const out = [];
  const add = (key, sev, text) => out.push({ key, sev, text, done: !!j.doneAuto[key] });
  const o = C.operating(j.fs);
  if (!o) add('fs-missing', 'warn', 'Enter or extract the audited income statement figures (Overview).');
  if (o && o.pbt !== null && Math.abs(o.pbtDiff) > 1) add('pbt', 'bad', `Operating profit does not reconcile to loss/profit before tax: difference RM${RM(o.pbtDiff)}. Check which lines are in other income and finance costs.`);
  totals(j).unsupported.forEach((t, i) => add('unsup-' + (t.id || i), 'warn', `${t.type || 'Transaction'} with ${t.party || 'related party'} (RM${RM(N(t.amount))}) is not confirmed to the audited FS – ask the client for support or a breakdown.`));
  j.fa.forEach((f, i) => { const c = C.faCheck(f); if (c.diff !== null && Math.abs(c.diff) > 1) add('fa-' + (f.id || i), 'bad', `Financial assistance with ${f.party || 'related party'}: b/f + additions − repayments differs from c/f by RM${RM(c.diff)}.`); });
  const L = C.loan(j.loan);
  if (L.interestDiff !== null && Math.abs(L.interestDiff) > 1) add('loan-int', 'bad', `Monthly loan interest totals RM${RM(L.interestSum, 2)}, RM${RM(L.interestDiff, 2)} different from the FS interest.`);
  if (j.loan.months.some(m => N(m.total) !== null && N(m.alr) === null)) add('loan-alr', 'warn', 'Add Bank Negara average lending rates for every month with a loan rate.');
  const r = compRange(j);
  if (o && r) {
    const pos = C.position(o.om, r);
    if (pos === 'below') { const a = C.adjustment(o.revenue, o.op, r.median); add('om-below', 'bad', `Tested party OM ${PCT(o.om)} is below the arm's length range ${PCT(r.p375)} to ${PCT(r.p625)}. Indicative adjustment to the median RM${RM(a.adj)}. The conclusion needs management's position (commercial explanation or year-end adjustment).`); }
  }
  const rate = N(j.royalty.rate), rec = N(j.royalty.recorded);
  if (o && rate !== null && rec !== null) { const exp = o.revenue * (Math.abs(rate) > 1 ? rate / 100 : rate); if (Math.abs(exp - rec) > 1) add('roy-rate', 'warn', `Royalty recorded RM${RM(rec)} differs from rate × revenue RM${RM(exp)}.`); }
  const rs = setRange(j.sets.find(s => s.id === j.royalty.set));
  if (o && rs && j.fs.royalty && o.omPre < rs.p375) add('roy-pre', 'bad', `Margin before royalty (${PCT(o.omPre)}) is below the group benchmark range – the group's royalty argument does not hold for this entity this year.`);
  const ms = setRange(j.sets.find(s => s.id === j.mgmt.set)); const mu = N(j.mgmt.markup);
  if (ms && mu !== null) { const m = Math.abs(mu) > 1 ? mu / 100 : mu; const p = C.position(m, ms); if (p !== 'within') add('mgmt', 'bad', `Management fee mark-up ${PCT(m)} is ${p} the range ${PCT(ms.p375)} to ${PCT(ms.p625)}.`); }
  if (j.review.findings?.length) add('review', 'warn', `${j.review.findings.length} review findings on the drafted section (Review tab).`);
  return out;
}

/* ---------------- main render ---------------- */
function render() {
  const main = $('#main'); const j = J();
  if (!j) { main.innerHTML = `<div class="empty"><p>Start a client year to prepare its transfer pricing documentation.</p><button class="btn primary" data-act="new">+ New client year</button></div>`; return; }
  const tabs = [['overview', 'Overview'], ['sources', 'Sources'], ['txns', 'Transactions'], ['tests', 'Tests'], ['bench', 'Benchmarking'], ['review', 'Review'], ['draft', 'Word draft']];
  main.innerHTML = `
  <section class="head">
    <div class="field"><label for="h-client">Client</label><input id="h-client" data-k="client" value="${esc(j.client)}" placeholder="e.g. ISS International Malaysia Sdn Bhd"></div>
    <div class="field"><label for="h-fye">Financial year end</label><input id="h-fye" type="date" data-k="fye" value="${esc(j.fye)}"></div>
    <div class="field"><label for="h-gbi">Gross business income (RM)</label><input id="h-gbi" class="n" data-k="gbi" value="${esc(j.gbi)}" placeholder="Defaults to revenue"></div>
    <div class="field"><label for="h-prep">Prepared by</label><input id="h-prep" data-k="prepared" value="${esc(j.prepared)}"></div>
  </section>
  ${db ? '' : '<div class="banner">Storage is unavailable in this view, so changes are not saved. Sign in through CCTaxLab and reload.</div>'}
  <section class="tiles" id="tiles"></section>
  <nav class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</nav>
  <div id="tab">${TAB[tab](j)}</div>
  <div class="row"><span class="sp" style="flex:1"></span><button class="btn ghost danger sm" data-act="delJob">Delete this client year</button></div>`;
  outputs();
}

function outputs() {
  const j = J(); if (!j) return;
  const o = C.operating(j.fs), t = totals(j), lv = levelOf(j), r = compRange(j), ch = checks(j).filter(c => !c.done);
  const pos = o && r ? C.position(o.om, r) : null;
  const ti = $('#tiles');
  if (ti) ti.innerHTML = `
    <div class="tile"><h3>Documentation required</h3><div class="big">${esc(lv.label.split(' (')[0])}</div><div class="sub">${esc(lv.why || '')}</div></div>
    <div class="tile"><h3>Controlled transactions</h3><div class="big num">RM${RM(t.all)}</div><div class="sub">Financial assistance balances RM${RM(t.faBal)} · ${j.txns.length} transactions</div></div>
    <div class="tile"><h3>Tested party operating margin</h3><div class="big num">${o ? PCT(o.om) : '–'}</div>${pos ? `<span class="chip ${pos === 'within' ? 'good' : 'bad'}">${pos} range ${PCT(r.p375)} to ${PCT(r.p625)}</span>` : '<div class="sub">Add comparables in Benchmarking</div>'}</div>
    <div class="tile"><h3>Open items</h3><div class="big">${ch.length}</div><div class="sub">${ch.filter(c => c.sev === 'bad').length} issues · ${ch.filter(c => c.sev === 'warn').length} to confirm</div></div>`;
  (OUT[tab] || (() => { }))(j);
  renderJobs();
}

/* ---------------- tabs ---------------- */
const inp = (k, v, ph = '', cls = 'n') => `<input class="${cls}" data-k="${k}" id="f-${k.replace(/\W/g, '-')}" value="${esc(v)}" placeholder="${esc(ph)}">`;
const fld = (label, k, v, ph) => `<div class="field"><label for="f-${k.replace(/\W/g, '-')}">${label}</label>${inp(k, v, ph)}</div>`;

const TAB = {};
const OUT = {};

TAB.overview = j => `
<div class="grid2">
  <div class="panel"><h3>Audited income statement – FYE ${esc(fyeYear(j))}</h3>
    <p class="hint">Enter as positive amounts; losses as negative or in brackets. Extract them from the audited FS in Sources.</p>
    <div class="form">
      ${fld('Revenue', 'fs.revenue', j.fs.revenue)}${fld('Cost of services / sales', 'fs.cos', j.fs.cos)}
      ${fld('Administrative expenses', 'fs.admin', j.fs.admin)}${fld('Other operating expenses', 'fs.otherExp', j.fs.otherExp)}
      ${fld('Other income (interest etc.)', 'fs.otherInc', j.fs.otherInc)}${fld('Finance costs', 'fs.finCost', j.fs.finCost)}
      ${fld('Profit / (loss) before tax', 'fs.pbt', j.fs.pbt)}${fld('Royalty expense (in operating costs)', 'fs.royalty', j.fs.royalty)}
      ${fld('Prior-year revenue', 'fs.prevRevenue', j.fs.prevRevenue)}${fld('Prior-year PBT', 'fs.prevPbt', j.fs.prevPbt)}
    </div></div>
  <div class="panel"><h3>Operating result</h3><p class="hint">Operating profit excludes other income and finance costs, then reconciles back to PBT.</p><div id="o-op"></div></div>
</div>
<div class="panel"><div class="row"><h3 style="flex:1">Open items</h3></div><p class="hint">Raised automatically from the figures, plus your own. Tick an item when it is resolved.</p>
  <ul class="items" id="o-items"></ul>
  <div class="row"><input id="newItem" style="flex:1;min-width:200px;border:1px solid var(--line);border-radius:6px;padding:7px 9px;font-size:16px" placeholder="Add an open item, e.g. Confirm director change with client"><button class="btn" data-act="addItem">Add</button></div>
</div>`;
OUT.overview = j => {
  const o = C.operating(j.fs), el = $('#o-op');
  if (el) el.innerHTML = o ? `<div class="res">
    <span>Revenue</span><span>${RM(o.revenue)}</span><span>Gross profit</span><span>${RM(o.gp)}</span>
    <span>Operating profit / (loss)</span><span>${RM(o.op)}</span><span>Operating margin</span><span>${PCT(o.om)}</span>
    <span>Net cost plus</span><span>${PCT(o.ncp)}</span>
    ${N(j.fs.royalty) ? `<span>Operating profit before royalty</span><span>${RM(o.opPre)}</span><span>Margin before royalty</span><span>${PCT(o.omPre)}</span>` : ''}
    <span>Add other income, less finance costs</span><span>${RM(o.pbtCalc)}</span>
    <span>PBT per audited FS</span><span>${o.pbt === null ? '–' : RM(o.pbt)}</span>
    <span>Difference</span><span>${o.pbtDiff === null ? '–' : (Math.abs(o.pbtDiff) <= 1 ? '<span class="chip good">Reconciles</span>' : RM(o.pbtDiff))}</span></div>` : '<p class="small">Enter revenue to calculate.</p>';
  const it = $('#o-items'); if (!it) return;
  const auto = checks(j);
  it.innerHTML = auto.map(c => `<li class="${c.done ? 'done' : ''}"><input type="checkbox" aria-label="Resolved" data-auto="${esc(c.key)}" ${c.done ? 'checked' : ''}><span class="chip ${c.sev === 'bad' ? 'bad' : 'warn'}">${c.sev === 'bad' ? 'Issue' : 'Confirm'}</span><span>${esc(c.text)}</span></li>`).join('')
    + j.manual.map((m, i) => `<li class="${m.done ? 'done' : ''}"><input type="checkbox" aria-label="Resolved" data-man="${i}" ${m.done ? 'checked' : ''}><span class="chip mute">Note</span><span style="flex:1">${esc(m.text)}</span><button class="btn ghost sm" data-delman="${i}" aria-label="Remove">✕</button></li>`).join('')
    || '<li class="small">No open items.</li>';
};

TAB.sources = j => `
<div class="panel"><h3>Source files</h3>
  <p class="hint">Drop the audited FS (PDF, including scanned), prior-year TPD (.docx), client query replies (.xlsx), loan statements (PDF) and group benchmark data (.xlsx). Text is read in your browser; AI (Google Gemini) then extracts the figures for you to check and apply.</p>
  <label class="drop" id="drop"><input type="file" id="fileIn" multiple accept=".pdf,.docx,.xlsx,.xls,.csv,.txt">Drop files here or click to choose</label>
  ${sample ? '' : '<p class="small">AI extraction is not available; you can still read files and enter figures by hand.</p>'}
  <div id="o-files"></div>
</div>`;
OUT.sources = j => {
  const el = $('#o-files'); if (!el) return;
  if (filesFor !== j.id) { loadFiles(j.id); el.innerHTML = '<p class="small">Loading files…</p>'; return; }
  el.innerHTML = files.length ? files.map(f => {
    const x = extractions[f.id] || {};
    return `<div class="panel" style="padding:12px;gap:8px">
      <div class="row"><b style="flex:1;min-width:160px">${esc(f.name)}</b>
        <select data-fkind="${esc(f.id)}" aria-label="File type">${Object.entries(FILE_KINDS).map(([k, l]) => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <span class="small">${f.scanned ? 'Scanned – ' + (fileBlobs[f.id] ? 'pages sent as images' : 're-upload to extract') : (f.chars || 0).toLocaleString() + ' characters'}</span>
        ${sample && f.kind !== 'prior' && f.kind !== 'master' && f.kind !== 'other' ? `<button class="btn sm primary" data-extract="${esc(f.id)}" ${x.busy ? 'disabled' : ''}>${x.busy ? 'Extracting…' : 'Extract with AI'}</button>` : ''}
        <button class="btn ghost sm danger" data-delfile="${esc(f.id)}">Remove</button></div>
      ${x.error ? `<div class="banner">${esc(x.error)}</div>` : ''}
      ${x.data ? extractionView(f, x) : ''}
    </div>`;
  }).join('') : '<p class="small">No files yet.</p>';
};

function extractionView(f, x) {
  const d = x.data;
  if (f.kind === 'fs') {
    const keys = [['revenue', 'Revenue'], ['cos', 'Cost of services'], ['admin', 'Admin expenses'], ['otherExp', 'Other expenses'], ['otherInc', 'Other income'], ['finCost', 'Finance costs'], ['pbt', 'PBT'], ['prevRevenue', 'Prior revenue'], ['prevPbt', 'Prior PBT']];
    return `<div class="res">${keys.map(([k, l]) => `<span>${l}</span><span>${d[k] == null ? '–' : RM(N(d[k]))}</span>`).join('')}</div>
      ${(d.rpt || []).length ? `<div class="scroll"><table><tr><th>Related party transaction</th><th>Party</th><th class="n">RM</th></tr>${d.rpt.map(r => `<tr><td>${esc(r.nature)}</td><td>${esc(r.party)}</td><td class="n">${RM(N(r.amount))}</td></tr>`).join('')}</table></div>` : ''}
      ${(d.balances || []).length ? `<div class="scroll"><table><tr><th>Balance</th><th>Party</th><th class="n">b/f</th><th class="n">c/f</th></tr>${d.balances.map(r => `<tr><td>${esc(r.direction)}</td><td>${esc(r.party)}</td><td class="n">${RM(N(r.bf))}</td><td class="n">${RM(N(r.cf))}</td></tr>`).join('')}</table></div>` : ''}
      ${(d.notes || []).length ? `<ul class="small">${d.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      <div class="row"><button class="btn sm primary" data-apply="${esc(f.id)}">Apply to this client year</button><span class="small">Fills the income statement, adds the transactions (marked as supported by FS) and the balances.</span></div>`;
  }
  if (f.kind === 'queries') {
    return `${(d.transactions || []).length ? `<div class="scroll"><table><tr><th>Transaction (client reply)</th><th>Party</th><th>Country</th><th class="n">RM</th></tr>${d.transactions.map(r => `<tr><td>${esc(r.type)}</td><td>${esc(r.party)}</td><td>${esc(r.country)}</td><td class="n">${RM(N(r.amount))}</td></tr>`).join('')}</table></div>` : ''}
      ${(d.notes || []).length ? `<ul class="small">${d.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      <div class="row"><button class="btn sm primary" data-apply="${esc(f.id)}">Add transactions not already listed</button><span class="small">Added as not yet confirmed to the FS.</span></div>`;
  }
  if (f.kind === 'soa') {
    return `<div class="scroll"><table><tr><th>Month</th><th class="n">Loan rate</th><th class="n">Interest</th></tr>${(d.months || []).map(m => `<tr><td>${esc(m.month)}</td><td class="n">${esc(m.rate)}%</td><td class="n">${RM(N(m.interest), 2)}</td></tr>`).join('')}</table></div>
      <div class="row"><button class="btn sm primary" data-apply="${esc(f.id)}">Fill the loan interest test</button></div>`;
  }
  if (f.kind === 'bench') {
    return `<p class="small">${(d.companies || []).length} companies · metric ${esc(d.metric || 'OM')}${d.note ? ' · ' + esc(d.note) : ''}</p>
      <div class="row"><button class="btn sm primary" data-apply="${esc(f.id)}">Add as a group benchmark set</button></div>`;
  }
  return '';
}

TAB.txns = j => `
<div class="panel"><h3>Controlled transactions – FYE ${esc(fyeYear(j))}</h3>
  <p class="hint">Amounts per the audited FS related party note. Untick "In FS" where the figure comes only from the client's reply – it becomes an open item.</p>
  <div class="scroll"><table><thead><tr><th>Type</th><th>Related party</th><th>Country</th><th class="n">Amount (RM)</th><th>In FS</th><th>Pricing basis / note</th><th></th></tr></thead>
  <tbody>${j.txns.map((t, i) => `<tr>
    <td><select data-t="txns" data-i="${i}" data-f="type" aria-label="Type">${TXN_TYPES.map(x => `<option ${t.type === x ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
    <td><input data-t="txns" data-i="${i}" data-f="party" value="${esc(t.party)}" aria-label="Party"></td>
    <td><input data-t="txns" data-i="${i}" data-f="country" value="${esc(t.country)}" aria-label="Country"></td>
    <td><input class="n" data-t="txns" data-i="${i}" data-f="amount" value="${esc(t.amount)}" aria-label="Amount" style="text-align:right"></td>
    <td><input type="checkbox" data-t="txns" data-i="${i}" data-f="supported" ${t.supported ? 'checked' : ''} aria-label="Supported by FS" style="width:auto"></td>
    <td><input data-t="txns" data-i="${i}" data-f="note" value="${esc(t.note)}" aria-label="Note"></td>
    <td><button class="btn ghost sm" data-del="txns" data-i="${i}" aria-label="Remove">✕</button></td></tr>`).join('')}</tbody>
  <tfoot><tr class="tot"><td colspan="3">Total</td><td class="n" id="o-txtot"></td><td colspan="3"></td></tr></tfoot></table></div>
  <div class="row"><button class="btn sm" data-addrow="txns">+ Add transaction</button></div>
</div>
<div class="panel"><h3>Financial assistance (balances)</h3>
  <p class="hint">Movement must reconcile: b/f + additions − repayments = c/f. Use the cash flow statement for loans.</p>
  <div class="scroll"><table><thead><tr><th>Direction</th><th>Related party</th><th>Country</th><th class="n">b/f</th><th class="n">Additions</th><th class="n">Repayments</th><th class="n">c/f</th><th>Check</th><th></th></tr></thead>
  <tbody>${j.fa.map((f, i) => `<tr>
    <td><select data-t="fa" data-i="${i}" data-f="dir" aria-label="Direction"><option value="received" ${f.dir !== 'provided' ? 'selected' : ''}>Received</option><option value="provided" ${f.dir === 'provided' ? 'selected' : ''}>Provided</option></select></td>
    <td><input data-t="fa" data-i="${i}" data-f="party" value="${esc(f.party)}" aria-label="Party"></td>
    <td><input data-t="fa" data-i="${i}" data-f="country" value="${esc(f.country)}" aria-label="Country"></td>
    ${['bf', 'add', 'repay', 'cf'].map(k => `<td><input class="n" data-t="fa" data-i="${i}" data-f="${k}" value="${esc(f[k])}" aria-label="${k}" style="text-align:right;min-width:90px"></td>`).join('')}
    <td id="o-fa-${i}"></td><td><button class="btn ghost sm" data-del="fa" data-i="${i}" aria-label="Remove">✕</button></td></tr>`).join('')}</tbody></table></div>
  <div class="row"><button class="btn sm" data-addrow="fa">+ Add balance</button></div>
</div>`;
OUT.txns = j => {
  const t = totals(j); const e = $('#o-txtot'); if (e) e.textContent = RM(t.all);
  j.fa.forEach((f, i) => { const c = C.faCheck(f), el = $('#o-fa-' + i); if (el) el.innerHTML = c.diff === null ? '<span class="small">–</span>' : Math.abs(c.diff) <= 1 ? '<span class="chip good">OK</span>' : `<span class="chip bad">${RM(c.diff)}</span>`; });
};

TAB.tests = j => `
<div class="panel"><h3>Group benchmark sets</h3>
  <p class="hint">Paste each comparable's margin (one per line, e.g. 2.84% or 0.0284). The arm's length range uses PERCENTILE.INC at the 37.5th and 62.5th percentiles; the median is their mid-point (MTPG 2024 paras 2.12–2.13). Use "OM converted to FCMU" when the group study reports operating margins but the policy is a mark-up on cost.</p>
  ${j.sets.map((s, i) => `<div class="panel" style="padding:12px">
    <div class="row"><input data-t="sets" data-i="${i}" data-f="name" value="${esc(s.name)}" aria-label="Set name" style="flex:1;min-width:180px;border:1px solid var(--line);border-radius:6px;padding:6px 8px">
      <select data-t="sets" data-i="${i}" data-f="metric" aria-label="Metric" style="border:1px solid var(--line);border-radius:6px;padding:6px 8px"><option value="OM" ${s.metric === 'OM' ? 'selected' : ''}>Operating margin</option><option value="FCMU" ${s.metric === 'FCMU' ? 'selected' : ''}>Full cost mark-up</option><option value="FCMU-from-OM" ${s.metric === 'FCMU-from-OM' ? 'selected' : ''}>OM converted to FCMU</option></select>
      <button class="btn ghost sm danger" data-del="sets" data-i="${i}">Remove</button></div>
    <div class="grid2"><textarea data-t="sets" data-i="${i}" data-f="values" rows="6" aria-label="Values" style="border:1px solid var(--line);border-radius:6px;padding:8px;font-family:var(--fn);font-size:13px">${esc(s.values)}</textarea><div id="o-set-${i}"></div></div></div>`).join('')}
  <div class="row"><button class="btn sm" data-addrow="sets">+ Add benchmark set</button></div>
</div>
<div class="grid2">
  <div class="panel"><h3>Royalty</h3>
    <div class="form">${fld('Royalty rate (% of revenue)', 'royalty.rate', j.royalty.rate, '1.3%')}${fld('Royalty recorded (RM)', 'royalty.recorded', j.royalty.recorded)}
      <div class="field"><label for="f-royset">Group benchmark</label><select id="f-royset" data-k="royalty.set"><option value="">—</option>${j.sets.map(s => `<option value="${esc(s.id)}" ${j.royalty.set === s.id ? 'selected' : ''}>${esc(s.name || 'Untitled set')}</option>`).join('')}</select></div></div>
    <div id="o-roy"></div></div>
  <div class="panel"><h3>Management fee</h3>
    <div class="form">${fld('Mark-up on cost', 'mgmt.markup', j.mgmt.markup, '6.5%')}
      <div class="field"><label for="f-mset">Group benchmark</label><select id="f-mset" data-k="mgmt.set"><option value="">—</option>${j.sets.map(s => `<option value="${esc(s.id)}" ${j.mgmt.set === s.id ? 'selected' : ''}>${esc(s.name || 'Untitled set')}</option>`).join('')}</select></div></div>
    <div id="o-mgmt"></div></div>
</div>
<div class="panel"><h3>Intercompany loan interest</h3>
  <p class="hint">Take each month's total rate and interest from the lender's statement of account. The reference rate (e.g. KLIB1M) is the total rate less the fixed margin. ALR: Bank Negara weighted average lending rate of commercial banks – use the same series as last year.</p>
  <div class="form">${fld('Lender', 'loan.party', j.loan.party)}${fld('Fixed margin', 'loan.margin', j.loan.margin, '3.28%')}${fld('Interest per audited FS (RM)', 'loan.fsInterest', j.loan.fsInterest)}</div>
  <div class="scroll"><table><thead><tr><th>Month</th><th class="n">Total rate (A+B)</th><th class="n">Reference rate (A)</th><th class="n">ALR</th><th class="n">Spread over ALR</th><th class="n">Interest (RM)</th></tr></thead>
  <tbody>${j.loan.months.map((m, i) => `<tr><td><input data-t="loan.months" data-i="${i}" data-f="m" value="${esc(m.m)}" aria-label="Month" style="min-width:90px"></td>
    <td><input class="n" data-t="loan.months" data-i="${i}" data-f="total" value="${esc(m.total)}" aria-label="Total rate" style="text-align:right;min-width:80px"></td>
    <td class="n" id="o-ref-${i}"></td>
    <td><input class="n" data-t="loan.months" data-i="${i}" data-f="alr" value="${esc(m.alr)}" aria-label="ALR" style="text-align:right;min-width:80px"></td>
    <td class="n" id="o-spr-${i}"></td>
    <td><input class="n" data-t="loan.months" data-i="${i}" data-f="interest" value="${esc(m.interest)}" aria-label="Interest" style="text-align:right;min-width:100px"></td></tr>`).join('')}</tbody>
  <tfoot><tr class="tot"><td colspan="5">Total interest</td><td class="n" id="o-intsum"></td></tr></tfoot></table></div>
  <div id="o-loan"></div>
  <p class="small">A range built from 12 monthly ALR figures is not a set of comparables; present the month-by-month comparison and explain the spread (unsecured, borrower risk, cross-border, group rate model).</p>
</div>`;
const pctIn = v => { const n = N(v); if (n === null) return null; return /%/.test(String(v)) || Math.abs(n) <= 1 ? n : n / 100; };
const statsTable = (r, mark) => r ? `<div class="res">
  <span>Observations</span><span>${r.n}</span><span>Minimum</span><span>${PCT(r.min)}</span><span>25th percentile</span><span>${PCT(r.p25)}</span>
  <span><b>37.5th percentile</b></span><span><b>${PCT(r.p375)}</b></span><span><b>Median (mid-point)</b></span><span><b>${PCT(r.median)}</b></span><span><b>62.5th percentile</b></span><span><b>${PCT(r.p625)}</b></span>
  <span>75th percentile</span><span>${PCT(r.p75)}</span><span>Maximum</span><span>${PCT(r.max)}</span><span>Statistical median</span><span>${PCT(r.p50)}</span>${mark || ''}</div>` : '<p class="small">Paste values to calculate.</p>';
const posChip = p => p ? `<span class="chip ${p === 'within' ? 'good' : 'bad'}">${p} range</span>` : '';
OUT.tests = j => {
  j.sets.forEach((s, i) => { const el = $('#o-set-' + i); if (el) el.innerHTML = statsTable(setRange(s)); });
  const o = C.operating(j.fs);
  const ry = $('#o-roy'); if (ry) {
    const rate = pctIn(j.royalty.rate), rec = N(j.royalty.recorded), rs = setRange(j.sets.find(s => s.id === j.royalty.set));
    const exp = o && rate !== null ? o.revenue * rate : null;
    ry.innerHTML = `<div class="res"><span>Expected (rate × revenue)</span><span>${RM(exp)}</span><span>Recorded</span><span>${RM(rec)}</span><span>Difference</span><span>${exp !== null && rec !== null ? (Math.abs(exp - rec) <= 1 ? '<span class="chip good">Agrees</span>' : RM(rec - exp)) : '–'}</span>
      <span>Margin before royalty</span><span>${o ? PCT(o.omPre) : '–'}</span><span>Margin after royalty</span><span>${o ? PCT(o.om) : '–'}</span>
      ${rs ? `<span>Group range</span><span>${PCT(rs.p375)} to ${PCT(rs.p625)}</span><span>Before royalty</span><span>${o ? posChip(C.position(o.omPre, rs)) : '–'}</span><span>After royalty</span><span>${o ? posChip(C.position(o.om, rs)) : '–'}</span>` : ''}</div>
      ${!N(j.fs.royalty) && o ? '<p class="small">Enter the royalty expense on the Overview tab to compute the margin before royalty.</p>' : ''}`;
  }
  const mg = $('#o-mgmt'); if (mg) {
    const mu = pctIn(j.mgmt.markup), s = j.sets.find(x => x.id === j.mgmt.set), ms = setRange(s);
    mg.innerHTML = ms ? `<div class="res"><span>Basis</span><span>${s.metric === 'OM' ? 'Operating margin – consider converting to FCMU' : 'Full cost mark-up'}</span><span>Arm's length range</span><span>${PCT(ms.p375)} to ${PCT(ms.p625)}</span><span>Median</span><span>${PCT(ms.median)}</span><span>Mark-up applied</span><span>${PCT(mu)}</span><span>Result</span><span>${mu !== null ? posChip(C.position(mu, ms)) : '–'}</span></div>` : '<p class="small">Choose a group benchmark set.</p>';
  }
  const L = C.loan(j.loan);
  L.months.forEach((m, i) => { const a = $('#o-ref-' + i), b = $('#o-spr-' + i); if (a) a.textContent = PCT(m.ref); if (b) b.textContent = PCT(m.spread); });
  const is = $('#o-intsum'); if (is) is.textContent = RM(L.interestSum, 2);
  const lo = $('#o-loan'); if (lo) lo.innerHTML = `<div class="res"><span>Loan rate range</span><span>${PCT(L.rateMin)} to ${PCT(L.rateMax)}</span><span>ALR range</span><span>${PCT(L.alrMin)} to ${PCT(L.alrMax)}</span><span>Interest vs FS</span><span>${L.interestDiff === null ? '–' : Math.abs(L.interestDiff) <= 1 ? '<span class="chip good">Agrees to FS</span>' : RM(L.interestDiff, 2)}</span></div>`;
};

TAB.bench = j => `
<div class="panel"><h3>Local comparables – operating margin</h3>
  <p class="hint">Enter each comparable's normalised operating margin for the matching year (FYE within 6 months of the tested party, MTPG 2024 para 4.7). Untick "Accepted" for rejected companies and give the reason. Enter margins to 2–4 decimals.</p>
  <div class="scroll"><table><thead><tr><th>Company</th><th>FYE</th><th class="n">OM</th><th>Accepted</th><th>Business / rejection reason</th><th></th></tr></thead>
  <tbody>${j.comps.map((c, i) => `<tr><td><input data-t="comps" data-i="${i}" data-f="name" value="${esc(c.name)}" aria-label="Company" style="min-width:180px"></td>
    <td><input data-t="comps" data-i="${i}" data-f="fye" value="${esc(c.fye)}" aria-label="FYE" style="min-width:100px"></td>
    <td><input class="n" data-t="comps" data-i="${i}" data-f="pli" value="${esc(c.pli)}" aria-label="Operating margin" style="text-align:right;min-width:80px"></td>
    <td><input type="checkbox" data-t="comps" data-i="${i}" data-f="accepted" ${c.accepted !== false ? 'checked' : ''} aria-label="Accepted" style="width:auto"></td>
    <td><input data-t="comps" data-i="${i}" data-f="reason" value="${esc(c.reason)}" aria-label="Reason" style="min-width:200px"></td>
    <td><button class="btn ghost sm" data-del="comps" data-i="${i}" aria-label="Remove">✕</button></td></tr>`).join('')}</tbody></table></div>
  <div class="row"><button class="btn sm" data-addrow="comps">+ Add comparable</button><span class="small">Or paste rows (name, FYE, OM) from Excel:</span><button class="btn sm" data-act="pasteComps">Paste from clipboard text</button></div>
  <textarea id="pasteBox" rows="4" placeholder="Paste tab-separated rows here, then click Add pasted rows" style="border:1px solid var(--line);border-radius:6px;padding:8px;font-family:var(--fn);font-size:13px;display:none"></textarea>
  <div class="row" id="pasteRow" style="display:none"><button class="btn sm primary" data-act="addPasted">Add pasted rows</button></div>
</div>
<div class="grid2"><div class="panel"><h3>Arm's length range</h3><div id="o-range"></div></div><div class="panel"><h3>Tested party result</h3><div id="o-tp"></div></div></div>`;
OUT.bench = j => {
  const r = compRange(j), o = C.operating(j.fs);
  const a = $('#o-range'); if (a) a.innerHTML = statsTable(r);
  const b = $('#o-tp'); if (!b) return;
  if (!o || !r) { b.innerHTML = '<p class="small">Needs revenue on the Overview tab and at least one accepted comparable.</p>'; return; }
  const pos = C.position(o.om, r), adj = C.adjustment(o.revenue, o.op, r.median);
  const rpt = j.txns.filter(t => !/interest/i.test(t.type || '')).reduce((s, t) => s + Math.abs(N(t.amount) || 0), 0);
  b.innerHTML = `<div class="res"><span>Operating profit / (loss)</span><span>${RM(o.op)}</span><span>Operating margin</span><span>${PCT(o.om)}</span><span>Result</span><span>${posChip(pos)}</span>
    ${pos !== 'within' ? `<span>Arm's length profit at median</span><span>${RM(adj.target)}</span><span>Indicative adjustment</span><span>${RM(adj.adj)}</span>
    <span>Controlled costs within operating profit</span><span>${RM(rpt)}</span>` : ''}</div>
    ${pos === 'below' ? `<p class="small">The Director General may adjust to the median (MTPG 2024 para 2.12). ${rpt && adj.adj > rpt ? 'The indicative adjustment exceeds the controlled costs within operating profit, which supports a commercial explanation for the shortfall.' : ''} Record management's position before finalising the conclusion.</p>` : ''}`;
};

TAB.review = j => `
<div class="panel"><h3>Review a drafted section</h3>
  <p class="hint">Paste a section or upload a .docx. AI checks it against this client year's figures: text copied from other clients, counts that disagree, wrong references or figure numbers, Malaysian terminology (37.5th–62.5th percentile, arm's length range), MTPG 2024 paragraph numbers, and a conclusion without a position.</p>
  <textarea data-k="review.text" id="f-review" rows="12" style="border:1px solid var(--line);border-radius:6px;padding:10px;font-size:14px">${esc(j.review.text)}</textarea>
  <div class="row"><label class="btn sm">Upload .docx<input type="file" id="revFile" accept=".docx,.txt" style="display:none"></label>
    ${sample ? `<button class="btn primary" data-act="review" ${busy.review ? 'disabled' : ''}>${busy.review ? 'Reviewing…' : 'Review with AI'}</button>` : '<span class="small">AI review is not available.</span>'}</div>
  <div id="o-review"></div>
</div>`;
OUT.review = j => {
  const el = $('#o-review'); if (!el) return;
  const f = j.review.findings || [];
  el.innerHTML = (busy.reviewText ? `<div class="out">${esc(busy.reviewText)}</div>` : '') + (f.length ? `<div class="scroll"><table><thead><tr><th>Priority</th><th>Where</th><th>Issue</th><th>Suggested fix</th></tr></thead><tbody>${f.map(x => `<tr><td><span class="chip ${x.severity === 'must' ? 'bad' : x.severity === 'should' ? 'warn' : 'mute'}">${esc(x.severity === 'must' ? 'Must fix' : x.severity === 'should' ? 'Should fix' : 'Minor')}</span></td><td>${esc(x.where)}</td><td>${esc(x.issue)}</td><td>${esc(x.fix)}</td></tr>`).join('')}</tbody></table></div>` : (j.review.reviewedAt ? '<p class="small">No findings.</p>' : ''));
};

TAB.draft = j => `
<div class="panel"><h3>Word draft</h3>
  <p class="hint">Builds a Word report from this client year: cover, executive summary with the transaction schedule, scope and documentation basis, company overview, each controlled transaction with its test, the benchmarking analysis and an open-items appendix. Anything still to complete is highlighted in yellow.</p>
  <div class="row">
    ${sample ? `<button class="btn" data-act="narrative" ${busy.narr ? 'disabled' : ''}>${busy.narr ? 'Writing…' : (Object.keys(j.narrative || {}).length ? 'Rewrite narrative with AI' : 'Write narrative with AI')}</button>` : ''}
    <button class="btn primary" data-act="word" ${busy.word ? 'disabled' : ''}>${busy.word ? 'Building…' : 'Download Word draft'}</button>
  </div>
  <p class="small">Narrative uses the prior-year TPD and group template you uploaded in Sources, if any. Without it, the draft uses standard wording with placeholders.</p>
  <div id="o-draft"></div>
</div>
<div class="panel"><h3>Narrative</h3><p class="hint">Edit before downloading. Text in [square brackets] is highlighted in the Word file.</p><div id="narr">${narrFields(j)}</div></div>`;
const NARR = [['intro', 'Introduction and scope'], ['group', 'Group overview'], ['company', 'Company overview and functions'], ['txn', 'Controlled transactions – descriptions and pricing'], ['bench', 'Benchmarking – conclusion'], ['exec', 'Executive summary – conclusion']];
function narrFields(j) { return NARR.map(([k, l]) => `<div class="field"><label for="f-narr-${k}">${l}</label><textarea id="f-narr-${k}" data-k="narrative.${k}" rows="${k === 'txn' ? 10 : 5}" style="font-size:14px">${esc(j.narrative?.[k] || '')}</textarea></div>`).join(''); }
OUT.draft = () => { const el = $('#o-draft'); if (el) el.innerHTML = busy.narrText ? `<div class="out">${esc(busy.narrText)}</div>` : (busy.draftMsg ? `<p class="small">${esc(busy.draftMsg)}</p>` : ''); };

/* ---------------- events ---------------- */
function setPath(obj, path, val) { const ks = path.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) { o[ks[i]] = o[ks[i]] ?? {}; o = o[ks[i]]; } o[ks.at(-1)] = val; }
function getPath(obj, path) { return path.split('.').reduce((o, k) => o?.[k], obj); }

document.addEventListener('input', e => {
  const el = e.target, j = J(); if (!j) return;
  const val = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.k) { setPath(j, el.dataset.k, val); markDirty(); outputs(); if (el.dataset.k === 'client' || el.dataset.k === 'fye') renderJobs(); return; }
  if (el.dataset.t) { const arr = getPath(j, el.dataset.t); if (arr && arr[+el.dataset.i]) { arr[+el.dataset.i][el.dataset.f] = val; markDirty(); outputs(); } }
});
document.addEventListener('change', async e => {
  const el = e.target, j = J();
  if (el.dataset.auto && j) { j.doneAuto[el.dataset.auto] = el.checked; markDirty(); outputs(); return; }
  if (el.dataset.man && j) { j.manual[+el.dataset.man].done = el.checked; markDirty(); outputs(); return; }
  if (el.dataset.fkind) { const f = files.find(x => x.id === el.dataset.fkind); if (f) { f.kind = el.value; delete extractions[f.id]; saveFileMeta(f); outputs(); } return; }
  if (el.dataset.t && (el.tagName === 'SELECT' || el.type === 'checkbox')) { if (el.dataset.t === 'sets') render(); }
  if (el.id === 'fileIn') { await addFiles([...el.files]); el.value = ''; }
  if (el.id === 'revFile' && el.files[0]) { const t = await readText(el.files[0]); j.review.text = t.text.slice(0, 60000); markDirty(); render(); }
});
document.addEventListener('dragover', e => { const d = e.target.closest?.('#drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
document.addEventListener('dragleave', e => { const d = e.target.closest?.('#drop'); if (d) d.classList.remove('over'); });
document.addEventListener('drop', async e => { const d = e.target.closest?.('#drop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); await addFiles([...e.dataTransfer.files]); });

document.addEventListener('click', async e => {
  const b = e.target.closest('button,[data-job]'); if (!b) return;
  const j = J();
  if (b.dataset.job) { await flush(); cur = b.dataset.job; files = []; filesFor = null; extractions = {}; renderJobs(); render(); return; }
  if (b.dataset.tab) { tab = b.dataset.tab; render(); return; }
  if (b.id === 'newJob' || b.dataset.act === 'new') { const n = newJob(); jobs[n.id] = n; cur = n.id; tab = 'overview'; markDirty(); renderJobs(); render(); $('#h-client')?.focus(); return; }
  if (!j) return;
  if (b.dataset.addrow) {
    const t = b.dataset.addrow;
    const blank = { txns: { id: uid(), type: 'Purchases', party: '', country: '', amount: '', supported: true, note: '' }, fa: { id: uid(), dir: 'received', party: '', country: '', bf: '', add: '', repay: '', cf: '' }, sets: { id: uid(), name: '', metric: 'OM', values: '' }, comps: { id: uid(), name: '', fye: '', pli: '', accepted: true, reason: '' } }[t];
    j[t].push(blank); markDirty(); render(); return;
  }
  if (b.dataset.del) { getPath(j, b.dataset.del).splice(+b.dataset.i, 1); markDirty(); render(); return; }
  if (b.dataset.delman) { j.manual.splice(+b.dataset.delman, 1); markDirty(); outputs(); return; }
  if (b.dataset.extract) { extract(b.dataset.extract); return; }
  if (b.dataset.apply) { applyExtraction(b.dataset.apply); return; }
  if (b.dataset.delfile) { deleteFile(b.dataset.delfile); return; }
  const act = b.dataset.act;
  if (act === 'addItem') { const v = $('#newItem').value.trim(); if (v) { j.manual.push({ text: v, done: false }); markDirty(); $('#newItem').value = ''; outputs(); } }
  if (act === 'delJob') { if (b.dataset.confirm) { delete jobs[j.id]; dirty.delete(j.id); if (db) try { await db.doc('jobs/' + j.id).delete(); } catch { } cur = Object.keys(jobs)[0] || null; renderJobs(); render(); } else { b.dataset.confirm = '1'; b.textContent = 'Click again to delete permanently'; } }
  if (act === 'pasteComps') { $('#pasteBox').style.display = 'block'; $('#pasteRow').style.display = 'flex'; $('#pasteBox').focus(); }
  if (act === 'addPasted') { $('#pasteBox').value.split('\n').map(l => l.split('\t')).filter(c => c[0]?.trim()).forEach(c => j.comps.push({ id: uid(), name: c[0].trim(), fye: (c.length > 2 ? c[1] : '').trim(), pli: (c.length > 2 ? c[2] : c[1] || '').trim(), accepted: true, reason: (c[3] || '').trim() })); markDirty(); render(); }
  if (act === 'review') runReview();
  if (act === 'narrative') runNarrative();
  if (act === 'word') buildWord();
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'newItem') { e.preventDefault(); document.querySelector('[data-act="addItem"]')?.click(); } });

/* ---------------- files ---------------- */
const loaded = {};
function loadScript(src) { return loaded[src] ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
async function pdfLib() { await loadScript('vendor/pdf.min.js'); window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; return window.pdfjsLib; }

async function readText(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) {
    const lib = await pdfLib(); const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    let out = [];
    for (let p = 1; p <= pdf.numPages; p++) { const pg = await pdf.getPage(p); const tc = await pg.getTextContent(); let line = '', lastY = null; const lines = []; for (const it of tc.items) { const y = Math.round(it.transform[5]); if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ''; } line += (line && !line.endsWith(' ') ? ' ' : '') + it.str; lastY = y; } lines.push(line); out.push(`--- Page ${p} ---\n` + lines.join('\n')); }
    const text = out.join('\n');
    return { text, pages: pdf.numPages, scanned: text.replace(/--- Page \d+ ---|\s/g, '').length < pdf.numPages * 80 };
  }
  if (/\.xlsx?$|\.csv$/.test(name) && !name.endsWith('.txt')) {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
    return { text: wb.SheetNames.map(n => `=== Sheet: ${n} ===\n` + window.XLSX.utils.sheet_to_csv(wb.Sheets[n], { blankrows: false })).join('\n') };
  }
  if (name.endsWith('.docx')) { await loadScript('vendor/mammoth.browser.min.js'); const r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() }); return { text: r.value }; }
  return { text: await file.text() };
}
function guessKind(n) { n = n.toLowerCase(); if (/audit|financial statement|afs|\bfs\b/.test(n)) return 'fs'; if (/soa|statement of account/.test(n)) return 'soa'; if (/quer/.test(n)) return 'queries'; if (/bench|data file|comparab/.test(n)) return 'bench'; if (/master|template|local file/.test(n)) return 'master'; if (/tpd|mtpd|transfer pricing doc/.test(n)) return 'prior'; return 'other'; }

async function addFiles(list) {
  const j = J(); if (!j || !list.length) return;
  await flush();
  for (const file of list) {
    const f = { id: uid(), jobId: j.id, name: file.name, kind: guessKind(file.name), chars: 0, addedAt: Date.now() };
    files.push(f); fileBlobs[f.id] = file; extractions[f.id] = { busy: false }; outputs();
    try {
      const t = await readText(file);
      const clean = t.text.replace(/\u0000/g, '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
      f.chars = clean.length; f.scanned = !!t.scanned; f.text = clean.slice(0, 350000);
      if (db) await db.doc('files/' + f.id).set(f);
    } catch (err) { extractions[f.id] = { error: 'Could not read this file: ' + (err.message || err) }; }
    outputs();
  }
}
async function loadFiles(jobId) {
  filesFor = jobId; files = [];
  if (db) { try { const s = await db.collection('files').where('jobId', '==', jobId).get(); files = s.docs.map(d => ({ ...d.data() })).sort((a, b) => a.addedAt - b.addedAt); } catch { } }
  if (tab === 'sources') outputs();
}
async function saveFileMeta(f) { if (db) try { await db.doc('files/' + f.id).set(f); } catch { } }
async function deleteFile(id) { files = files.filter(f => f.id !== id); delete fileBlobs[id]; delete extractions[id]; if (db) try { await db.doc('files/' + id).delete(); } catch { } outputs(); }

async function pageImages(file, max = 14) {
  const lib = await pdfLib(); const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise; const out = [];
  for (let p = 1; p <= Math.min(pdf.numPages, max); p++) {
    const pg = await pdf.getPage(p); const vp = pg.getViewport({ scale: 1.4 }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; out.push(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8)));
  }
  return out;
}

const PROMPTS = {
  fs: `From these audited financial statements of a Malaysian company, extract the CURRENT-year income statement and related party information. Return JSON only:
{"revenue":n,"cos":n,"admin":n,"otherExp":n,"otherInc":n,"finCost":n,"pbt":n,"prevRevenue":n,"prevPbt":n,
"rpt":[{"nature":"e.g. Royalty / Management fee / Purchases / Interest expense","party":"name","country":"if stated","amount":n}],
"balances":[{"party":"name","direction":"provided|received","bf":n,"add":n,"repay":n,"cf":n}],
"notes":["share issues, director changes, going concern, anything relevant to transfer pricing"]}
Expenses as positive numbers; a loss before tax as a negative number. Use null when a figure is not shown. For loans, take drawdowns and repayments from the cash flow statement.`,
  queries: `From these client replies to transfer pricing queries, list every related party transaction and balance with its amount. Return JSON only:
{"transactions":[{"type":"Purchases|Sales|Royalty|Management fee|GKA management fee|Service fee|Interest expense|Interest income|Rental|Reimbursement|Other","party":"name","country":"","amount":n}],
"notes":["customers, suppliers, headcount changes, organisation changes and any other facts the report needs, one per line with figures"]}`,
  soa: `These are monthly intercompany loan statements of account. For each month, give the loan interest rate shown (e.g. "Loan interest: 6.57%") and the interest charged. Return JSON only:
{"months":[{"month":"Jan 2025","rate":6.57,"interest":9538.85}]}`,
  bench: `This is a transfer pricing benchmark data file. List each accepted comparable company and its weighted average profit level indicator as a decimal (e.g. 0.0284 for 2.84%). If several years are given, compute the weighted average as total operating profit / total revenue (or cost for mark-ups). Return JSON only:
{"metric":"OM|FCMU","companies":[{"name":"","value":n}],"note":"years covered and how the average was computed"}`,
};

async function extract(fid) {
  const f = files.find(x => x.id === fid); if (!f || !sample) return;
  extractions[fid] = { busy: true }; outputs();
  try {
    let text = f.text;
    if (!text && db) { const s = await db.doc('files/' + fid).get(); text = s.data()?.text || ''; }
    const opts = { modelTier: 'default' };
    if (f.scanned) {
      const lim = await sample.limits?.();
      if (!fileBlobs[fid]) throw new Error('This PDF is scanned. Upload it again in this session so its pages can be read as images.');
      if (!lim?.images) throw new Error('This PDF is scanned and image reading is not available here. Enter the figures by hand.');
      opts.images = await pageImages(fileBlobs[fid]);
    }
    const prompt = PROMPTS[f.kind] + `\n\nFile: ${f.name}\n` + (f.scanned ? '(The pages are attached as images.)' : `Content:\n${(text || '').slice(0, 180000)}`);
    const data = await sample.json(prompt, opts);
    extractions[fid] = { data: data || {} };
  } catch (err) { extractions[fid] = { error: err.code === 'not_granted' ? 'AI access was refused.' : err.code === 'rate_limited' ? 'The AI service is busy – try again in a minute.' : 'Extraction failed: ' + (err.message || err) }; }
  outputs();
}

function applyExtraction(fid) {
  const j = J(), f = files.find(x => x.id === fid), d = extractions[fid]?.data; if (!j || !f || !d) return;
  if (f.kind === 'fs') {
    for (const k of ['revenue', 'cos', 'admin', 'otherExp', 'otherInc', 'finCost', 'pbt', 'prevRevenue', 'prevPbt']) if (d[k] != null) j.fs[k] = String(d[k]);
    (d.rpt || []).forEach(r => { const type = TXN_TYPES.find(t => (r.nature || '').toLowerCase().includes(t.toLowerCase().split(' ')[0])) || 'Other'; j.txns.push({ id: uid(), type, party: r.party || '', country: r.country || '', amount: String(r.amount ?? ''), supported: true, note: r.nature || '' }); if (type === 'Royalty' && r.amount != null) { j.fs.royalty = String(r.amount); j.royalty.recorded = String(r.amount); } if (/interest exp/i.test(type) && r.amount != null) j.loan.fsInterest = String(r.amount); });
    (d.balances || []).forEach(r => j.fa.push({ id: uid(), dir: r.direction === 'provided' ? 'provided' : 'received', party: r.party || '', country: '', bf: String(r.bf ?? ''), add: String(r.add ?? ''), repay: String(r.repay ?? ''), cf: String(r.cf ?? '') }));
    (d.notes || []).forEach(n => j.manual.push({ text: 'From FS: ' + n, done: false }));
  } else if (f.kind === 'queries') {
    (d.transactions || []).forEach(r => { const amt = N(r.amount); if (j.txns.some(t => Math.abs((N(t.amount) || 0) - (amt || 0)) < 1)) return; j.txns.push({ id: uid(), type: TXN_TYPES.includes(r.type) ? r.type : 'Other', party: r.party || '', country: r.country || '', amount: String(r.amount ?? ''), supported: false, note: 'Per client reply' }); });
    (d.notes || []).forEach(n => j.manual.push({ text: 'From client replies: ' + n, done: false }));
  } else if (f.kind === 'soa') {
    (d.months || []).forEach((m, i) => { const row = j.loan.months[i]; if (!row) return; row.m = m.month || row.m; if (m.rate != null) row.total = m.rate + '%'; if (m.interest != null) row.interest = String(m.interest); });
  } else if (f.kind === 'bench') {
    j.sets.push({ id: uid(), name: f.name.replace(/\.[^.]+$/, ''), metric: d.metric === 'FCMU' ? 'FCMU' : 'OM', values: (d.companies || []).map(c => (c.value * 100).toFixed(4) + '%').join('\n') });
  }
  markDirty(); extractions[fid].applied = true; tab = f.kind === 'soa' || f.kind === 'bench' ? 'tests' : f.kind === 'fs' ? 'overview' : 'txns'; render();
}

/* ---------------- AI: review & narrative ---------------- */
function facts(j) {
  const o = C.operating(j.fs), r = compRange(j);
  return {
    client: j.client, fye: j.fye, revenue: o?.revenue, operatingProfit: o?.op, operatingMargin: o ? PCT(o.om) : null,
    documentation: levelOf(j).label,
    transactions: j.txns.map(t => ({ type: t.type, party: t.party, country: t.country, amount: N(t.amount), inFS: !!t.supported, note: t.note })),
    financialAssistance: j.fa.map(f => ({ direction: f.dir, party: f.party, bf: N(f.bf), add: N(f.add), repay: N(f.repay), cf: N(f.cf) })),
    comparables: j.comps.map(c => ({ name: c.name, fye: c.fye, om: c.pli, accepted: c.accepted !== false, reason: c.reason })),
    range: r ? { p375: PCT(r.p375), median: PCT(r.median), p625: PCT(r.p625), n: r.n } : null,
    royalty: { rate: j.royalty.rate, recorded: j.royalty.recorded, marginBefore: o && N(j.fs.royalty) ? PCT(o.omPre) : null },
    managementFeeMarkup: j.mgmt.markup,
    openItems: checks(j).filter(c => !c.done).map(c => c.text),
  };
}
async function runReview() {
  const j = J(); if (!sample || !j.review.text.trim()) return;
  busy.review = true; busy.reviewText = ''; render();
  try {
    const prompt = `You are a senior Malaysian transfer pricing reviewer. Review the draft section below for this client year. Check:
1. Text copied from another client (other company names, industries, products, results).
2. Numbers, counts and names that disagree with each other or with the client facts (e.g. number of comparables in text vs tables).
3. Rejection criteria that contradict accepted comparables.
4. Figure references, duplicate tables, wrong cross-references.
5. Malaysian terminology: arm's length range is the 37.5th–62.5th percentile under the Income Tax (Transfer Pricing) Rules 2023 (not interquartile/quartiles); median is the mid-point.
6. Malaysia TP Guidelines 2024 references use Arabic chapter numbers (e.g. para 3.39 PLI, 3.45 non-operating items, 4.5–4.7 comparable year, 2.12–2.13 range and median, 11.12–11.15 minimum CTPD).
7. Unsupported or overstated claims, grammar, and broken hyphenation from copy-paste.
8. Whether the conclusion takes a position consistent with the result.
Return JSON only: {"findings":[{"severity":"must|should|minor","where":"heading or paragraph","issue":"what is wrong","fix":"replacement wording or action"}]} ordered most serious first.

Client facts (JSON): ${JSON.stringify(facts(j))}

Draft section:
${j.review.text.slice(0, 60000)}`;
    const res = await sample.json(prompt, { modelTier: 'complex' });
    j.review.findings = res?.findings || []; j.review.reviewedAt = Date.now(); markDirty();
  } catch (err) { busy.reviewText = err.code === 'rate_limited' ? 'The AI service is busy – try again shortly.' : 'Review failed: ' + (err.message || err); }
  busy.review = false; if (!busy.reviewText?.startsWith('Review failed') && !busy.reviewText?.startsWith('The AI service')) busy.reviewText = ''; render();
}
async function runNarrative() {
  const j = J(); if (!sample) return;
  busy.narr = true; busy.narrText = 'Reading sources…'; render();
  try {
    if (filesFor !== j.id) await loadFiles(j.id);
    const pick = async k => { const f = files.find(x => x.kind === k); if (!f) return ''; if (f.text) return f.text; if (db) { const s = await db.doc('files/' + f.id).get(); return s.data()?.text || ''; } return ''; };
    const prior = (await pick('prior')).slice(0, 45000), master = (await pick('master')).slice(0, 25000);
    const prompt = `Draft narrative sections for a Malaysian contemporaneous transfer pricing documentation report for FYE ${j.fye}, rolled forward from the prior-year report. Use the client facts as the only source of current-year figures. Keep the prior-year wording and structure where still true; update years and figures. Where information is missing or a judgement is needed, write a placeholder in square brackets starting with "CCT to", e.g. [CCT to confirm …]. Never invent figures, names or reasons. If the tested party is outside the arm's length range, state the result factually and leave the position as a placeholder offering (a) commercial explanation or (b) year-end adjustment.
Return JSON only with plain-text paragraphs separated by blank lines:
{"intro":"","group":"","company":"","txn":"one sub-section per transaction type: heading line, then description, pricing mechanism, benefit and test result","bench":"","exec":""}

Client facts: ${JSON.stringify(facts(j))}

Prior-year report (excerpt):
${prior || '(not uploaded)'}

Group master file / local file template (excerpt):
${master || '(not uploaded)'}`;
    const res = await sample.json(prompt, { modelTier: 'complex', onText: ({ text }) => { busy.narrText = 'Writing… ' + text.length.toLocaleString() + ' characters'; OUT.draft(); } });
    j.narrative = { ...j.narrative, ...(res || {}) }; markDirty(); busy.narrText = '';
  } catch (err) { busy.narrText = err.code === 'rate_limited' ? 'The AI service is busy – try again shortly.' : 'Could not write the narrative: ' + (err.message || err); }
  busy.narr = false; render();
}

/* ---------------- Word ---------------- */
async function buildWord() {
  const j = J();
  if (!downloads) { busy.draftMsg = 'Downloads are not available in this view. Sign in through CCTaxLab and reload.'; outputs(); return; }
  busy.word = true; busy.draftMsg = ''; render();
  try {
    await loadScript('vendor/docx.umd.js'); await loadScript('docgen.js');
    const blob = await window.TPDocgen(j, { calc: C, checks: checks(j), level: levelOf(j), range: compRange(j), setRange, totals: totals(j) });
    const fn = (j.client || 'Client').replace(/[^A-Za-z0-9 ._-]/g, '').trim() + ' TPD FYE ' + (j.fye || '').slice(0, 4) + ' Draft.docx';
    await downloads.save({ filename: fn, data: blob });
    busy.draftMsg = 'Saved ' + fn + '. In Word, accept the prompt to update fields so the contents and figure numbers refresh.';
  } catch (err) { busy.draftMsg = err?.code === 'cancelled' || err?.name === 'AbortError' ? 'Download cancelled.' : 'Could not build the Word file: ' + (err.message || err); }
  busy.word = false; render();
}

window.TPD_START = start;
}

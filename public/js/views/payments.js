/* Payments: this month by method, every payment with filters, receipts. */
(function () {
  'use strict';
  const e = KR.esc;
  let q = '', method = '', month = '';
  const name = (p) => (KR.tenant(p.tenantId) || {}).name || '';
  const when = (p) => `${KR.date(p.date)}, ${KR.time(p.date)}`;

  function receipt(id) {
    const p = KR.state.payments.find((x) => x.id === id), v = KR.invoice(p.invoiceId), S = KR.state.settings;
    // balance as it stood right after this payment
    const list = KR.paymentsFor(v.id), after = Math.max(0, v.total - list.slice(0, list.indexOf(p) + 1).reduce((a, x) => a + x.amount, 0));
    const m = KR.modal({ title: 'Receipt ' + p.id, body: `<div class="doc"><h3>${e(S.building)}</h3><p class="muted">${e(S.address)}, ${e(S.phone)}</p><p class="doc-balance"><span>Amount received</span><strong>${KR.kes(p.amount)}</strong></p>
      <dl class="dl"><dt>Receipt no.</dt><dd>${e(p.id)}</dd><dt>Date</dt><dd>${when(p)}</dd><dt>Tenant</dt><dd>${e(name(p))}</dd><dt>Unit</dt><dd>${e(p.unitId)}</dd><dt>Method</dt><dd>${e(p.method)}</dd><dt>Reference</dt><dd>${e(p.ref)}</dd><dt>For</dt><dd>${KR.monthName(v.month)} (${e(v.id)})</dd><dt>Balance after</dt><dd>${KR.kes(after)}</dd></dl></div>
      <div class="actions"><button class="btn" data-close>Close</button><button class="btn primary" data-print>${KR.icon('print', 18)}Print</button></div>` });
    m.el.closest('dialog').classList.add('kr-print');
    m.el.querySelector('[data-print]').onclick = () => print();
  }

  KR.view('payments', {
    title: 'Payments',
    render(el) {
      const all = KR.state.payments.slice().sort((a, b) => b.date.localeCompare(a.date));
      const now = all.filter((p) => p.date.slice(0, 7) === KR.month());
      const fig = (label, list) => `<div><span>${label}</span><strong>${KR.kes(list.reduce((a, p) => a + p.amount, 0))}</strong><small>${list.length} ${list.length === 1 ? 'payment' : 'payments'}</small></div>`;
      const months = [...new Set(all.map((p) => p.date.slice(0, 7)))];
      if (month && !months.includes(month)) month = '';
      el.innerHTML = `<div class="page-head"><div><h1>Payments</h1><p>Money received. Figures are for ${KR.monthName(KR.month())}.</p></div><div class="actions"><button class="btn" data-csv>${KR.icon('download', 18)}CSV</button></div></div>
        <div class="figures">${fig('Received this month', now)}${['M-Pesa', 'Bank', 'Cash'].map((m) => fig(m, now.filter((p) => p.method === m))).join('')}</div>
        <div class="card how"><h2>How M-Pesa matching works</h2><p>Tenants pay to Paybill <b>${e(KR.state.settings.paybill)}</b> and enter their unit number, for example <b>3B</b>, as the account number. Each payment is then matched to the unit by itself.</p></div>
        <div class="toolbar"><input class="input grow" type="search" data-q placeholder="Search receipt, unit, tenant or reference" aria-label="Search payments" value="${e(q)}">
          <select class="input" data-method aria-label="Method"><option value="">All methods</option>${['M-Pesa', 'Bank', 'Cash'].map((m) => `<option${m === method ? ' selected' : ''}>${m}</option>`).join('')}</select>
          <select class="input" data-month aria-label="Month"><option value="">All months</option>${months.map((m) => `<option value="${m}"${m === month ? ' selected' : ''}>${KR.monthName(m)}</option>`).join('')}</select></div>
        <div class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Receipt no.</th><th>Date and time</th><th>Unit</th><th>Tenant</th><th>Method</th><th>Reference</th><th class="num">Amount</th></tr></thead><tbody></tbody></table></div></div>`;
      const shown = () => {
        const s = q.trim().toLowerCase();
        return all.filter((p) => (!method || p.method === method) && (!month || p.date.startsWith(month)) && (!s || [p.id, p.unitId, name(p), p.ref].some((x) => x.toLowerCase().includes(s))));
      };
      const fill = () => {
        el.querySelector('tbody').innerHTML = shown().map((p) => `<tr data-id="${e(p.id)}"><td class="nowrap"><button type="button" class="link">${e(p.id)}</button></td><td class="nowrap">${when(p)}</td><td><b>${e(p.unitId)}</b></td><td>${e(name(p))}</td><td class="nowrap">${e(p.method)}</td><td>${e(p.ref)}</td><td class="num">${KR.kes(p.amount)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No payments match.</td></tr>';
      };
      fill();
      el.querySelector('[data-q]').oninput = (ev) => { q = ev.target.value; fill(); };
      el.querySelector('[data-method]').onchange = (ev) => { method = ev.target.value; fill(); };
      el.querySelector('[data-month]').onchange = (ev) => { month = ev.target.value; fill(); };
      el.onclick = (ev) => {
        if (ev.target.closest('[data-csv]')) return KR.csv('payments.csv', [['Receipt', 'Date', 'Time', 'Unit', 'Tenant', 'Method', 'Reference', 'Amount'], ...shown().map((p) => [p.id, p.date.slice(0, 10), KR.time(p.date), p.unitId, name(p), p.method, p.ref, p.amount])]);
        const tr = ev.target.closest('tr[data-id]');
        if (tr) receipt(tr.dataset.id);
      };
    },
  });
})();

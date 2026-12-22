/* Rent & invoices: month overview, printable invoice, record payment. */
(function () {
  'use strict';
  const e = KR.esc;
  let month = '', tab = 'all';
  const TABS = [['all', 'All'], ['paid', 'Paid'], ['partial', 'Part paid'], ['due', 'Due'], ['overdue', 'Overdue']];
  const name = (v) => (KR.tenant(v.tenantId) || {}).name || '';
  const hasFee = (v) => v.lines.some((l) => l.label.startsWith('Late fee'));
  const sorted = (list) => list.slice().sort((a, b) => parseInt(a.unitId, 10) - parseInt(b.unitId, 10) || a.unitId.localeCompare(b.unitId));
  const pending = (m) => KR.state.units.filter((u) => { const t = KR.tenantOf(u.id); return t && t.leaseStart.slice(0, 7) <= m && !KR.state.invoices.some((v) => v.unitId === u.id && v.month === m); }).length;

  function doc(v) {
    const S = KR.state.settings, pays = KR.paymentsFor(v.id), b = KR.balance(v), s = KR.invoiceStatus(v);
    return `<div class="doc"><div class="doc-head"><div><h3>${e(S.building)}</h3><p>${e(S.address)}<br>${e(S.manager)}<br>${e(S.phone)}</p></div><div><h3>Invoice ${e(v.id)}</h3><p>Issued ${KR.date(v.issued)}<br>Due ${KR.date(v.due)}</p>${KR.badge(s)}</div></div>
      <p><b>Bill to:</b> ${e(name(v))}, unit ${e(v.unitId)}, ${KR.monthName(v.month)}</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>Item</th><th class="num">Amount</th></tr></thead><tbody>${v.lines.map((l) => `<tr><td>${e(l.label)}</td><td class="num">${KR.kes(l.amount)}</td></tr>`).join('')}<tr class="sum"><td>Total</td><td class="num">${KR.kes(v.total)}</td></tr></tbody></table></div>
      <h3>Payments</h3>${pays.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Method</th><th>Reference</th><th class="num">Amount</th></tr></thead><tbody>${pays.map((p) => `<tr><td class="nowrap">${KR.date(p.date)}</td><td>${e(p.method)}</td><td>${e(p.ref)}</td><td class="num">${KR.kes(p.amount)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No payments yet.</p>'}
      <p class="doc-balance"><span>Balance due</span><strong>${KR.kes(b)}</strong></p>
      <p class="small muted">Pay by M-Pesa Paybill ${e(S.paybill)}, account number ${e(v.unitId)}.</p></div>
      <div class="actions">${b > 0 ? '<button class="btn primary" data-a="pay">Record payment</button><button class="btn" data-a="remind">Send reminder</button>' : ''}${s === 'overdue' && !hasFee(v) ? '<button class="btn" data-a="fee">Add late fee</button>' : ''}${b > 0 ? '<button class="btn mpesa" data-a="request">Request M-Pesa</button>' : ''}<button class="btn" data-a="print">${KR.icon('print', 18)}Print</button></div>`;
  }

  function payForm(id) {
    const v = KR.invoice(id);
    const m = KR.modal({ title: 'Record payment', body: `<form novalidate><p class="muted">Unit ${e(v.unitId)}, ${e(name(v))}. Balance ${KR.kes(KR.balance(v))}.</p>
      <div class="field"><label for="rp-amount">Amount (KES)</label><input id="rp-amount" name="amount" type="number" min="1" step="1" value="${KR.balance(v)}"></div>
      <div class="field"><label for="rp-method">Method</label><select id="rp-method" name="method"><option>M-Pesa</option><option>Bank</option><option>Cash</option></select></div>
      <div class="field"><label for="rp-ref">Reference</label><input id="rp-ref" name="ref" autocomplete="off"><small>M-Pesa code, bank reference or receipt number.</small></div>
      <p class="error" role="alert" hidden></p><div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save payment</button></div></form>` });
    const f = m.el.querySelector('form'), err = f.querySelector('.error');
    let done = false;
    f.onsubmit = (ev) => {
      ev.preventDefault();
      if (done) return;
      const amount = Number(f.elements.amount.value), method = f.elements.method.value, ref = f.elements.ref.value.trim(), bal = KR.balance(KR.invoice(id));
      const fail = (t) => { err.textContent = t; err.hidden = false; };
      if (amount > bal) return fail(`The balance is ${KR.kes(bal)}. Enter that or less.`);
      if (method !== 'M-Pesa' && !ref) return fail('Enter a reference.');
      try { done = true; KR.recordPayment({ invoiceId: id, amount, method, ref: ref.toUpperCase() }); m.close(); KR.toast('Payment recorded'); }
      catch (x) { done = false; fail(x.message); }
    };
  }

  function open(id) {
    const v = KR.invoice(id);
    KR.routeModal({
      back: 'invoices', title: 'Invoice, unit ' + v.unitId, wide: true, live: true, body: doc(v),
      bind: (m) => {
        m.el.closest('dialog').classList.add('kr-print');
        m.el.onclick = (ev) => {
          const b = ev.target.closest('[data-a]');
          if (!b) return;
          const a = b.dataset.a;
          if (a === 'pay') payForm(id);
          else if (a === 'request') KR.requestPayment(id);
          else if (a === 'remind') { KR.sendReminder(id); KR.toast('Reminder sent to ' + name(KR.invoice(id))); }
          else if (a === 'fee') { if (KR.addLateFee(id)) KR.toast('Late fee added'); }
          else print();
        };
      },
    });
  }

  function createNext() {
    const next = KR.shiftMonth(KR.month(), 1), label = KR.monthName(next), n = pending(next);
    const show = () => { month = next; tab = 'all'; };
    if (!n) { show(); KR.save(); KR.toast(`Invoices for ${label} are already created`); return; }
    const m = KR.modal({ title: `Create invoices for ${label}?`, body: `<p>${n} invoices will be created for let units.</p><div class="actions"><button class="btn" data-close>Cancel</button><button class="btn primary" data-go>Create invoices</button></div>` });
    m.el.querySelector('[data-go]').onclick = () => { m.close(); show(); const made = KR.generateInvoices(next); KR.toast(`${made} invoices created for ${label}`); };
  }

  KR.view('invoices', {
    title: 'Rent & invoices',
    render(el, param) {
      const inv = param && KR.invoice(param);
      if (param && !inv) { KR.toast('That invoice was not found', 'error'); history.replaceState(null, '', '#/invoices'); }
      const months = KR.months();
      if (!months.includes(month)) month = months.includes(KR.month()) ? KR.month() : months[months.length - 1] || KR.month();
      const st = KR.monthStats(month), all = sorted(st.invoices);
      const count = (k) => (k === 'all' ? all.length : all.filter((v) => KR.invoiceStatus(v) === k).length);
      el.innerHTML = `<div class="page-head"><div><h1>Rent &amp; invoices</h1><p>Monthly rent for each let unit.</p></div><div class="actions"><button class="btn" data-csv>${KR.icon('download', 18)}CSV</button><button class="btn primary" data-next>Create next month's invoices</button></div></div>
        <div class="toolbar"><select class="input" data-month aria-label="Month">${months.slice().reverse().map((m) => `<option value="${m}"${m === month ? ' selected' : ''}>${KR.monthName(m)}</option>`).join('')}</select><div class="tabs" role="group" aria-label="Status">${TABS.map(([k, l]) => `<button type="button" data-tab="${k}">${l} ${count(k)}</button>`).join('')}</div></div>
        <div class="figures"><div><span>Billed</span><strong>${KR.kes(st.billed)}</strong></div><div><span>Collected</span><strong>${KR.kes(st.collected)}</strong></div><div><span>Outstanding</span><strong>${KR.kes(st.outstanding)}</strong></div><div><span>Collection rate</span><strong>${Math.round(st.rate * 100)}%</strong></div></div>
        <div class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Invoice</th><th>Unit</th><th>Tenant</th><th>Due</th><th class="num">Total</th><th class="num">Balance</th><th>Status</th></tr></thead><tbody></tbody></table></div></div>`;
      const shown = () => all.filter((v) => tab === 'all' || KR.invoiceStatus(v) === tab);
      const fill = () => {
        el.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === tab));
        el.querySelector('tbody').innerHTML = shown().map((v) => `<tr data-href="#/invoices/${e(v.id)}"><td class="nowrap"><a href="#/invoices/${e(v.id)}">${e(v.id)}</a></td><td><b>${e(v.unitId)}</b></td><td>${e(name(v))}</td><td class="nowrap">${KR.date(v.due)}</td><td class="num">${KR.kes(v.total)}</td><td class="num">${KR.kes(KR.balance(v))}</td><td>${KR.badge(KR.invoiceStatus(v))}</td></tr>`).join('') || `<tr><td colspan="7" class="empty">No ${tab === 'all' ? '' : 'matching '}invoices for ${KR.monthName(month)}.</td></tr>`;
      };
      fill();
      el.querySelector('[data-month]').onchange = (ev) => { month = ev.target.value; KR.views.invoices.render(el); el.querySelector('[data-month]').focus(); };
      el.onclick = (ev) => {
        const t = ev.target.closest('[data-tab]');
        if (t) { tab = t.dataset.tab; fill(); return; }
        if (ev.target.closest('[data-next]')) return createNext();
        if (ev.target.closest('[data-csv]')) return KR.csv(`invoices-${month}.csv`, [['Invoice', 'Unit', 'Tenant', 'Month', 'Due', 'Total', 'Paid', 'Balance', 'Status'], ...shown().map((v) => [v.id, v.unitId, name(v), v.month, v.due, v.total, KR.paid(v), KR.balance(v), KR.STATUS[KR.invoiceStatus(v)]])]);
        const tr = ev.target.closest('tr[data-href]');
        if (tr && !ev.target.closest('a,button')) location.hash = tr.dataset.href;
      };
      if (inv) open(inv.id);
    },
  });
})();

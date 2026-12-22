(function () {
  'use strict';
  const esc = KR.esc;
  const TABS = [['collection', 'Collection'], ['arrears', 'Arrears ageing'], ['income', 'Income and expenses']];
  const BUCKETS = [['1-30 days', 1, 30], ['31-60 days', 31, 60], ['61-90 days', 61, 90], ['90+ days', 91, Infinity]];
  let tab = 'collection', month = null;

  const sum = (list, get) => list.reduce((a, x) => a + get(x), 0);
  const rateText = (collected, billed) => (billed ? Math.floor((collected / billed) * 100) + '%' : '-');
  const figures = (items) => `<div class="figures">${items.map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>`;
  const allMonths = () => [...new Set([KR.month(), ...KR.months(), ...KR.state.payments.map((p) => p.date.slice(0, 7)), ...KR.state.expenses.map((x) => x.date.slice(0, 7))])].sort().reverse();
  const received = (m) => KR.state.payments.filter((p) => p.date.slice(0, 7) === m);
  const spent = (m) => KR.state.expenses.filter((x) => x.date.slice(0, 7) === m);

  function group(label, invoices) {
    const billed = sum(invoices, (v) => v.total), outstanding = sum(invoices, KR.balance);
    return { label, billed, outstanding, collected: billed - outstanding };
  }

  /* Each report returns {summary, html, csv: {name, rows}, after?(el)} */
  function collection() {
    const s = KR.monthStats(month);
    const types = Object.entries(KR.TYPES).map(([k, T]) => group(`${k} units, ${T.label}`, s.invoices.filter((v) => KR.unit(v.unitId).type === k)));
    const floors = Array.from({ length: KR.FLOORS }, (_, i) => group('Floor ' + (i + 1), s.invoices.filter((v) => KR.unit(v.unitId).floor === i + 1)));
    const total = { label: 'Total', billed: s.billed, collected: s.collected, outstanding: s.outstanding };
    const table = (title, first, rows) => `<section class="card flush"><header><h2>${title}</h2></header><div class="table-wrap"><table class="table"><thead><tr><th>${first}</th><th class="num">Billed</th><th class="num">Collected</th><th class="num">Outstanding</th><th>Collection rate</th></tr></thead><tbody>${[...rows, total].map((r) => `<tr${r === total ? ' class="total"' : ''}><td>${r.label}</td><td class="num">${KR.kes(r.billed)}</td><td class="num">${KR.kes(r.collected)}</td><td class="num">${KR.kes(r.outstanding)}</td><td><span class="rate"><span class="meter" aria-hidden="true"><i style="width:${r.billed ? (r.collected / r.billed) * 100 : 0}%"></i></span><b>${rateText(r.collected, r.billed)}</b></span></td></tr>`).join('')}</tbody></table></div></section>`;
    return {
      summary: `Rent billed for ${KR.monthName(month)} and how much of it has been paid.`,
      html: s.invoices.length
        ? figures([['Billed', KR.kes(s.billed)], ['Collected', KR.kes(s.collected)], ['Outstanding', KR.kes(s.outstanding)], ['Collection rate', rateText(s.collected, s.billed)]]) + table('By unit type', 'Unit type', types) + table('By floor', 'Floor', floors)
        : '<div class="card empty">No invoices for this month.</div>',
      csv: { name: `collection-${month}.csv`, rows: [['Group', 'Billed', 'Collected', 'Outstanding', 'Collection rate'], ...[...types, ...floors, total].map((r) => [r.label, r.billed, r.collected, r.outstanding, rateText(r.collected, r.billed)])] },
    };
  }

  function arrears() {
    const map = new Map();
    let notDue = 0;
    KR.openInvoices().forEach((v) => {
      const days = KR.daysLate(v), amount = KR.balance(v);
      const i = BUCKETS.findIndex(([, from, to]) => days >= from && days <= to);
      if (i < 0) { notDue += amount; return; }
      const row = map.get(v.tenantId) || { tenant: KR.tenant(v.tenantId), unitId: v.unitId, b: [0, 0, 0, 0], total: 0 };
      row.b[i] += amount; row.total += amount; map.set(v.tenantId, row);
    });
    const rows = [...map.values()].sort((a, b) => b.total - a.total);
    const totals = BUCKETS.map((_, i) => sum(rows, (r) => r.b[i])), grand = sum(rows, (r) => r.total);
    const cell = (n) => `<td class="num">${n ? KR.kes(n) : '<span class="muted">-</span>'}</td>`;
    const name = (r) => (r.tenant ? r.tenant.name : 'Former tenant');
    return {
      summary: `Money past its due date as at ${KR.date(KR.today())}.`,
      html: (rows.length ? `<section class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Unit</th><th>Tenant</th>${BUCKETS.map((b) => `<th class="num">${b[0]}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>${rows.map((r) => `<tr><td><a href="#/building/${esc(r.unitId)}">${esc(r.unitId)}</a></td><td>${r.tenant ? `<a href="#/tenants/${esc(r.tenant.id)}">${esc(name(r))}</a>` : name(r)}</td>${r.b.map(cell).join('')}<td class="num"><b>${KR.kes(r.total)}</b></td></tr>`).join('')}<tr class="total"><td>Total</td><td>${rows.length} tenant${rows.length === 1 ? '' : 's'}</td>${totals.map(cell).join('')}${cell(grand)}</tr></tbody></table></div></section>` : '<div class="card empty">No rent is past its due date.</div>')
        + (notDue ? `<p class="muted small">A further ${KR.kes(notDue)} is outstanding but not yet due.</p>` : ''),
      csv: { name: `arrears-${KR.today()}.csv`, rows: [['Unit', 'Tenant', ...BUCKETS.map((b) => b[0]), 'Total'], ...rows.map((r) => [r.unitId, name(r), ...r.b, r.total]), ['Total', '', ...totals, grand]] },
    };
  }

  function income() {
    const pays = received(month), costs = spent(month).sort((a, b) => b.date.localeCompare(a.date));
    const inTotal = sum(pays, (p) => p.amount), outTotal = sum(costs, (x) => x.amount), net = inTotal - outTotal;
    const by = (list, key) => { const t = {}; list.forEach((x) => { t[x[key]] = (t[x[key]] || 0) + x.amount; }); return Object.entries(t).sort((a, b) => b[1] - a[1]); };
    const methods = by(pays, 'method'), categories = by(costs, 'category');
    const money = (n) => (n < 0 ? '-' : '') + KR.kes(Math.abs(n));
    const table = (title, first, rows, total, empty) => `<section class="card flush"><header><h2>${title}</h2></header>${rows.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>${first}</th><th class="num">Amount</th></tr></thead><tbody>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${KR.kes(v)}</td></tr>`).join('')}<tr class="total"><td>Total</td><td class="num">${KR.kes(total)}</td></tr></tbody></table></div>` : `<p class="empty">${empty}</p>`}</section>`;
    return {
      summary: `Money received and spent during ${KR.monthName(month)}, by payment date.`,
      html: figures([['Money received', KR.kes(inTotal)], ['Expenses', KR.kes(outTotal)], ['Net', money(net)]])
        + `<div class="grid cols-2">${table('Money received', 'Payment method', methods, inTotal, 'No money received this month.')}${table('Expenses by category', 'Category', categories, outTotal, 'No expenses recorded this month.')}</div>`
        + `<section class="card"><header><h2>Money received and expenses, last 6 months</h2></header><div class="rep-chart"></div></section>`
        + (costs.length ? `<section class="card flush"><header><h2>Expense entries</h2></header><div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Category</th><th>Vendor</th><th class="num">Amount</th></tr></thead><tbody>${costs.map((x) => `<tr><td>${KR.date(x.date)}</td><td>${esc(x.category)}</td><td>${esc(x.vendor)}</td><td class="num">${KR.kes(x.amount)}</td></tr>`).join('')}</tbody></table></div></section>` : ''),
      csv: { name: `income-expenses-${month}.csv`, rows: [['Type', 'Item', 'Date', 'Amount'], ...methods.map(([k, v]) => ['Money received', k, month, v]), ['Money received', 'Total', month, inTotal], ...costs.map((x) => ['Expense', `${x.category}: ${x.vendor}`, x.date, x.amount]), ['Expense', 'Total', month, outTotal], ['Net', '', month, net]] },
      after(el) {
        const months = [-5, -4, -3, -2, -1, 0].map(KR.month);
        KR.columnChart(el.querySelector('.rep-chart'), { labels: months.map(KR.monthShort), label: 'Money received and expenses by month', series: [
          { name: 'Money received', color: '#0b8457', values: months.map((m) => sum(received(m), (p) => p.amount)) },
          { name: 'Expenses', color: '#e0a100', values: months.map((m) => sum(spent(m), (x) => x.amount)) },
        ] });
      },
    };
  }

  function addExpense() {
    const m = KR.modal({ title: 'Add expense', body: `<form novalidate>
      <div class="field"><label for="x-cat">Category</label><select id="x-cat" name="category">${KR.EXPENSE_CATEGORIES.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
      <div class="field"><label for="x-vendor">Vendor</label><input id="x-vendor" name="vendor" maxlength="80"></div>
      <div class="field"><label for="x-amount">Amount (KES)</label><input id="x-amount" name="amount" type="number" min="1" inputmode="numeric"></div>
      <div class="field"><label for="x-date">Date paid</label><input id="x-date" name="date" type="date" max="${KR.today()}" value="${KR.today()}"></div>
      <p class="error" role="alert" hidden></p>
      <div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save expense</button></div></form>` });
    const form = m.el.querySelector('form'), error = form.querySelector('.error');
    form.onsubmit = (e) => {
      e.preventDefault();
      const f = form.elements, vendor = f.vendor.value.trim(), amount = Math.round(Number(f.amount.value)), date = f.date.value;
      const problem = !vendor ? 'Enter the vendor.' : !(amount > 0 && Number.isFinite(amount)) ? 'Enter an amount above zero.' : !date || date > KR.today() ? 'Choose a date that is not in the future.' : '';
      if (problem) { error.textContent = problem; error.hidden = false; return; }
      KR.state.expenses.push({ id: KR.nextId('EXP-', KR.state.expenses), date, category: f.category.value, vendor, amount, note: '' });
      month = date.slice(0, 7);
      m.close(); KR.save(); KR.toast('Expense added');
    };
  }

  const REPORTS = { collection, arrears, income };

  KR.view('reports', {
    title: 'Reports',
    render: function render(el) {
      const months = allMonths();
      if (!months.includes(month)) month = KR.month();
      const r = REPORTS[tab]();
      el.innerHTML = `
        <div class="page-head"><div><h1>Reports</h1><p>${r.summary}</p></div>
          <div class="actions">${tab === 'income' ? `<button class="btn primary" data-act="expense">${KR.icon('plus', 18)}Add expense</button>` : ''}<button class="btn" data-act="csv">${KR.icon('download', 18)}Download CSV</button><button class="btn" data-act="print">${KR.icon('print', 18)}Print</button></div></div>
        <div class="toolbar">
          <div class="tabs" role="group" aria-label="Report">${TABS.map(([k, label]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${label}</button>`).join('')}</div>
          ${tab === 'arrears' ? '' : `<select class="input" aria-label="Month">${months.map((m) => `<option value="${m}"${m === month ? ' selected' : ''}>${KR.monthName(m)}</option>`).join('')}</select>`}
        </div>
        <div class="rep-body">${r.html}</div>`;
      if (r.after) r.after(el);

      const again = (focus) => { render(el); const x = el.querySelector(focus); if (x) x.focus(); };
      const select = el.querySelector('select');
      if (select) select.onchange = () => { month = select.value; again('select'); };
      el.onclick = (e) => {
        const t = e.target.closest('[data-tab]'), a = e.target.closest('[data-act]');
        if (t) { tab = t.dataset.tab; again(`[data-tab="${tab}"]`); } else if (a) {
          if (a.dataset.act === 'csv') KR.csv(r.csv.name, r.csv.rows);
          else if (a.dataset.act === 'print') window.print();
          else addExpense();
        }
      };
    },
  });
})();

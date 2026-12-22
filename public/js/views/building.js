(function () {
  'use strict';
  const esc = KR.esc;
  const FILTERS = [
    ['all', 'All', null],
    ['overdue', 'Overdue', (u, s) => s === 'overdue'],
    ['vacant', 'Vacant', (u, s) => s === 'vacant'],
    ['A', '4 bed', (u) => u.type === 'A'],
    ['B', '3 bed', (u) => u.type === 'B'],
    ['C', '2 bed', (u) => u.type === 'C'],
  ];
  let filter = 'all', reveal = false, keepY = null;
  // shell.js adds its listener later, so this runs before the view renders
  addEventListener('hashchange', () => { reveal = location.hash.startsWith('#/building/'); });
  const narrow = () => matchMedia('(max-width: 900px)').matches;

  function editRent(u) {
    const m = KR.modal({ title: `Rent for unit ${u.id}`, body: `<form novalidate>
      <div class="field"><label for="f-rent">Monthly rent (KES)</label><input id="f-rent" name="rent" type="number" min="1" step="500" inputmode="numeric" value="${u.rent}"></div>
      <div class="field"><label for="f-service">Service charge (KES, 0 for none)</label><input id="f-service" name="service" type="number" min="0" step="100" inputmode="numeric" value="${u.service}"></div>
      <p class="muted small">The new amounts apply from the next invoice. Invoices already raised do not change.</p>
      <p class="error" role="alert" hidden></p>
      <div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save amounts</button></div></form>` });
    const form = m.el.querySelector('form'), error = form.querySelector('.error');
    form.onsubmit = (e) => {
      e.preventDefault();
      const rent = Number(form.elements.rent.value), service = Number(form.elements.service.value);
      if (!(rent > 0 && service >= 0 && Number.isFinite(rent + service))) { error.textContent = 'Enter a rent above zero. The service charge can be 0.'; error.hidden = false; return; }
      const unit = KR.unit(u.id);
      unit.rent = Math.round(rent); unit.service = Math.round(service);
      m.close(); KR.save(); KR.toast(`Unit ${u.id} amounts saved`);
    };
  }

  function detail(u) {
    const t = KR.tenantOf(u.id), status = KR.unitStatus(u.id);
    const jobs = KR.state.tickets.filter((j) => j.unitId === u.id && j.status !== 'resolved');
    const open = t ? KR.openInvoices(t.id) : [], balance = t ? KR.arrears(t.id) : 0;
    const invoices = t ? KR.state.invoices.filter((v) => v.tenantId === t.id).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 4) : [];
    const repair = `<a class="btn" href="#/maintenance/new-${esc(u.id)}">Report a repair</a>`;
    const edit = '<button class="btn" data-edit>Edit rent</button>';
    return `
      <header><div><h2>Unit ${esc(u.id)}</h2><p class="muted">Floor ${u.floor}, ${u.beds} bedroom</p></div>${KR.badge(status)}</header>
      <dl class="dl">
        <dt>Bedrooms</dt><dd>${u.beds}</dd>
        <dt>${t ? 'Monthly rent' : 'Market rent'}</dt><dd>${KR.kes(u.rent)}</dd>
        ${u.service ? `<dt>Service charge</dt><dd>${KR.kes(u.service)}</dd>` : ''}
        <dt>Tenant</dt><dd>${t ? `<a href="#/tenants/${esc(t.id)}">${esc(t.name)}</a>` : 'None'}</dd>
        <dt>Status</dt><dd>${KR.STATUS[status]}</dd>
        ${t ? `<dt>Balance</dt><dd>${KR.kes(balance)}</dd>` : ''}
      </dl>
      <div class="actions">
        ${t ? '' : `<a class="btn primary" href="#/tenants/new-${esc(u.id)}">Add tenant</a>`}
        ${balance > 0 ? `<button class="btn primary" data-remind="${esc(open[0].id)}">Send reminder</button><button class="btn mpesa" data-request="${esc(open[0].id)}">Request M-Pesa</button>` : ''}
        ${repair}${edit}
      </div>
      ${t ? `<h3>Latest invoices</h3>${invoices.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Month</th><th class="num">Total</th><th class="num">Balance</th><th>Status</th></tr></thead><tbody>${invoices.map((v) => `<tr><td>${KR.monthShort(v.month)} ${v.month.slice(0, 4)}</td><td class="num">${KR.kes(v.total)}</td><td class="num">${KR.kes(KR.balance(v))}</td><td>${KR.badge(KR.invoiceStatus(v))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No invoices yet. The first one is raised when the next month is billed.</p>'}` : ''}
      <h3>Open repair jobs</h3>
      ${jobs.length ? `<ul class="jobs">${jobs.map((j) => `<li><a href="#/maintenance">${esc(j.title)}</a>${KR.badge(j.status, KR.TICKET_STATUS[j.status])}</li>`).join('')}</ul>` : '<p class="muted">No open jobs for this unit.</p>'}`;
  }

  KR.view('building', {
    title: 'Building',
    render: function render(el, param) {
      const units = KR.state.units;
      const u = KR.unit(param) || units.find((x) => KR.unitStatus(x.id) === 'overdue') || units[0];
      el.innerHTML = `
        <div class="page-head"><div><h1>Building</h1><p>${units.length} units on ${KR.FLOORS} floors. Select a flat to see its rent, tenant and repairs.</p></div></div>
        <div class="bld">
          <section class="card bld-picture">
            <div class="tabs" role="group" aria-label="Show units">${FILTERS.map(([k, label]) => `<button data-filter="${k}" aria-pressed="${k === filter}">${label}</button>`).join('')}</div>
            <div class="bld-tower"></div>
            ${KR.legend()}
          </section>
          <section class="card bld-detail" aria-label="Unit ${esc(u.id)}">${detail(u)}</section>
        </div>`;

      const panel = el.querySelector('.bld-detail');
      const show = () => panel.scrollIntoView({ block: 'start' });
      const tower = el.querySelector('.bld-tower');
      const draw = () => KR.building(tower, {
        selected: u.id, filter: FILTERS.find((f) => f[0] === filter)[2],
        onSelect: (id) => {
          if (location.hash === '#/building/' + id) { if (narrow()) show(); return; }
          keepY = scrollY; KR.go('building/' + id);
        },
      });
      draw();

      el.querySelector('.tabs').onclick = (e) => {
        const b = e.target.closest('[data-filter]'); if (!b) return;
        filter = b.dataset.filter;
        el.querySelectorAll('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', x === b));
        draw();
      };
      panel.onclick = (e) => {
        const r = e.target.closest('[data-remind]'), ask = e.target.closest('[data-request]');
        if (ask) return KR.requestPayment(ask.dataset.request);
        if (r) { KR.sendReminder(r.dataset.remind); KR.toast('WhatsApp reminder sent to ' + KR.tenantOf(u.id).name); } else if (e.target.closest('[data-edit]')) editRent(u);
      };

      if (reveal) {
        const y = keepY;
        reveal = false; keepY = null;
        // after the router has reset the scroll position
        requestAnimationFrame(() => { if (narrow()) show(); else if (y !== null) scrollTo(0, y); });
      }
    },
  });
})();

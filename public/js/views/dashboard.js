(function () {
  'use strict';
  const esc = KR.esc;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  /** One row per tenant with money past its due date, biggest first. */
  function overdueTenants() {
    const map = new Map();
    KR.openInvoices().filter((v) => KR.invoiceStatus(v) === 'overdue').forEach((v) => {
      // openInvoices is sorted by due date, so the first one seen is the oldest
      const row = map.get(v.tenantId) || { tenant: KR.tenant(v.tenantId), invoice: v, amount: 0, days: KR.daysLate(v) };
      row.amount += KR.balance(v);
      map.set(v.tenantId, row);
    });
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  }

  function attention() {
    const late = overdueTenants(), queue = KR.reminderQueue().length;
    const jobs = KR.state.tickets.filter((t) => t.status !== 'resolved' && (t.status === 'new' || t.priority === 'Urgent'))
      .sort((a, b) => (b.priority === 'Urgent') - (a.priority === 'Urgent'));
    const vacant = KR.state.units.filter((u) => !KR.tenantOf(u.id));
    let h = '';
    if (late.length) {
      h += `<h3>Overdue rent</h3><ul class="rows">${late.slice(0, 6).map((r) => `<li>
        <a class="row-main" href="#/building/${esc(r.invoice.unitId)}"><b>${esc(r.invoice.unitId)}</b><span>${esc(r.tenant.name)}<small>${plural(r.days, 'day')} late</small></span></a>
        <strong class="amount">${KR.kes(r.amount)}</strong>
        <button class="btn sm" data-remind="${esc(r.invoice.id)}" aria-label="Remind ${esc(r.tenant.name)}">Remind</button></li>`).join('')}</ul>
        <p class="small"><a href="#/invoices">${late.length > 6 ? `See all ${late.length} overdue tenants in invoices` : 'Open rent and invoices'}</a></p>`;
    }
    if (queue) h += `<h3>WhatsApp reminders</h3><ul class="rows"><li><a class="row-main" href="#/reminders"><span>${plural(queue, 'reminder')} waiting to be sent</span></a><button class="btn sm primary" data-queue>Send</button></li></ul>`;
    if (jobs.length) {
      h += `<h3>Maintenance</h3><ul class="rows">${jobs.slice(0, 5).map((t) => `<li><a class="row-main" href="#/maintenance"><b>${esc(t.unitId === 'Common' ? 'All' : t.unitId)}</b><span>${esc(t.title)}</span></a>${KR.badge(t.priority === 'Urgent' ? 'Urgent' : 'new', t.priority === 'Urgent' ? 'Urgent' : 'New')}</li>`).join('')}</ul>`;
      if (jobs.length > 5) h += `<p class="small"><a href="#/maintenance">See all ${jobs.length} jobs</a></p>`;
    }
    if (vacant.length) h += `<h3>Vacant units</h3><div class="chips">${vacant.map((u) => `<a class="btn sm" href="#/building/${esc(u.id)}">${esc(u.id)}, ${u.beds} bed</a>`).join('')}</div>`;
    return h || '<p class="empty">Nothing needs attention. All rent is up to date.</p>';
  }

  KR.view('dashboard', {
    title: 'Dashboard',
    render(el) {
      const month = KR.month(), s = KR.monthStats(month), pct = Math.floor(s.rate * 100);
      const latest = [...KR.state.payments].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
      el.innerHTML = `
        <div class="page-head"><div><h1>${KR.monthName(month)} rent</h1><p>${s.invoices.length ? `${plural(s.invoices.filter((v) => KR.balance(v) <= 0).length, 'invoice')} of ${s.invoices.length} paid in full.` : 'No invoices have been raised for this month yet.'}</p></div></div>
        <div class="dash-main">
          <div class="dash-side"><section class="card"><header><h2>The building</h2><span class="muted small">Select a flat to open it</span></header><div class="dash-tower"></div><div class="dash-legend">${KR.legend()}</div></section>
          <section class="card"><header><h2>Billed and collected, last 6 months</h2></header><div class="dash-chart"></div></section></div>
          <div class="dash-side">
            <section class="card">
              <span class="muted">Collected this month</span>
              <strong class="big">${KR.kes(s.collected)}</strong>
              <div class="meter" role="img" aria-label="${pct} percent of billed rent collected"><i style="width:${pct}%"></i></div>
              <p class="small muted">${pct}% of billed</p>
              <dl class="dl"><dt>Billed</dt><dd>${KR.kes(s.billed)}</dd><dt>Outstanding</dt><dd>${KR.kes(s.outstanding)}</dd></dl>
            </section>
            <section class="card attention"><header><h2>Needs attention</h2></header>${attention()}</section>
          </div>
        </div>
        <div class="dash-low">
          <section class="card"><header><h2>Latest payments</h2><a class="small" href="#/payments">All payments</a></header>
            ${latest.length ? `<ul class="rows">${latest.map((p) => { const t = KR.tenant(p.tenantId); return `<li><span class="row-main"><b>${esc(p.unitId)}</b><span>${esc(t ? t.name : 'Former tenant')}<small>${KR.dayMonth(p.date)}, ${esc(p.method)}</small></span></span><strong class="amount">${KR.kes(p.amount)}</strong></li>`; }).join('')}</ul>` : '<p class="empty">No payments yet.</p>'}
          </section>
        </div>`;

      KR.building(el.querySelector('.dash-tower'), { onSelect: (id) => KR.go('building/' + id) });

      const months = KR.months().slice(-6), chart = el.querySelector('.dash-chart');
      if (months.length) {
        const stats = months.map(KR.monthStats);
        KR.columnChart(chart, { labels: months.map(KR.monthShort), label: 'Rent billed and collected by month', series: [
          { name: 'Billed', color: '#e0a100', values: stats.map((x) => x.billed) },
          { name: 'Collected', color: '#0b8457', values: stats.map((x) => x.collected) },
        ] });
      } else chart.innerHTML = '<p class="empty">No billing history yet.</p>';

      el.addEventListener('click', (e) => {
        const r = e.target.closest('[data-remind]');
        if (r) {
          const name = KR.tenant(KR.invoice(r.dataset.remind).tenantId).name;
          KR.sendReminder(r.dataset.remind);
          KR.toast('WhatsApp reminder sent to ' + name);
        } else if (e.target.closest('[data-queue]')) {
          const n = KR.sendQueue();
          KR.toast(plural(n, 'reminder') + ' sent');
        }
      });
    },
  });
})();

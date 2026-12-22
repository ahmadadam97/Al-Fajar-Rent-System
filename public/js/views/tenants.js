/* Tenants: list, profile with statement, add, edit, move out. Also holds KR.routeModal, used by invoices. */
(function () {
  'use strict';
  const e = KR.esc;

  /* a modal that belongs to the current route: survives re-renders, closes on navigation */
  let cur = null;
  KR.routeModal = ({ back, bind, live, ...opts }) => {
    if (cur && cur.hash === location.hash) { if (live) cur.m.el.innerHTML = opts.body; return; }
    if (cur) cur.close();
    const me = { hash: location.hash, close: () => { if (cur === me) cur = null; me.m.close(); } };
    me.m = KR.modal({ ...opts, onClose: () => { if (cur !== me) return; cur = null; if (location.hash === me.hash) KR.go(back); } });
    cur = me;
    if (bind) bind(me.m, me);
  };
  addEventListener('hashchange', () => { if (cur && cur.hash !== location.hash) cur.close(); });

  let q = '', filter = 'current';

  const status = (t) => {
    if (!t.active) return 'moved';
    const s = KR.openInvoices(t.id).map(KR.invoiceStatus);
    return ['overdue', 'partial', 'due'].find((x) => s.includes(x)) || 'paid';
  };
  const badge = (t) => { const s = status(t); return s === 'moved' ? KR.badge('vacant', 'Moved out') : KR.badge(s); };
  const daysLeft = (t) => KR.daysBetween(KR.today(), t.leaseEnd);
  const ending = (t) => t.active && daysLeft(t) <= 60;
  const endNote = (t) => (daysLeft(t) < 0 ? 'Lease has ended' : daysLeft(t) === 0 ? 'Ends today' : `Ends in ${daysLeft(t)} days`);

  function rows() {
    const s = q.trim().toLowerCase(), digits = s.replace(/\s/g, '');
    return KR.state.tenants
      .filter((t) => (filter === 'current' ? t.active : filter === 'ending' ? ending(t) : status(t) === filter))
      .filter((t) => !s || t.name.toLowerCase().includes(s) || t.unitId.toLowerCase().startsWith(s) || t.phone.replace(/\s/g, '').includes(digits))
      .sort((a, b) => parseInt(a.unitId, 10) - parseInt(b.unitId, 10) || a.unitId.localeCompare(b.unitId));
  }
  const rowHtml = (t) => `<tr data-href="#/tenants/${e(t.id)}"><td><b>${e(t.unitId)}</b></td><td><a href="#/tenants/${e(t.id)}">${e(t.name)}</a></td><td class="nowrap">${e(t.phone)}</td><td class="nowrap">${KR.date(t.leaseEnd)}${ending(t) ? `<small class="note">${endNote(t)}</small>` : ''}</td><td class="num">${KR.kes(KR.arrears(t.id))}</td><td>${badge(t)}</td></tr>`;

  function list(el) {
    const vacant = KR.state.units.filter((u) => !KR.tenantOf(u.id)), soon = KR.state.tenants.filter(ending).length;
    const opts = [['current', 'All current'], ['paid', 'Paid'], ['due', 'Due'], ['partial', 'Part paid'], ['overdue', 'Overdue'], ['ending', 'Lease ending soon'], ['moved', 'Moved out']];
    el.innerHTML = `<div class="page-head"><div><h1>Tenants</h1><p>${KR.state.tenants.filter((t) => t.active).length} current tenants, ${vacant.length} vacant units.</p></div><div class="actions"><a class="btn primary" href="#/tenants/new">${KR.icon('plus', 18)}Add tenant</a></div></div>
      ${soon ? `<p class="notice">${soon} ${soon === 1 ? 'lease ends' : 'leases end'} within 60 days. <button class="link" data-soon>Show ${soon === 1 ? 'it' : 'them'}</button></p>` : ''}
      <div class="toolbar"><input class="input grow" type="search" data-q placeholder="Search by unit, name or phone" aria-label="Search tenants" value="${e(q)}"><select class="input" data-f aria-label="Status">${opts.map(([v, l]) => `<option value="${v}"${v === filter ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="card flush"><div class="table-wrap"><table class="table"><thead><tr><th>Unit</th><th>Name</th><th>Phone</th><th>Lease ends</th><th class="num">Balance</th><th>Status</th></tr></thead><tbody></tbody></table></div></div>`;
    const body = el.querySelector('tbody');
    const fill = () => { body.innerHTML = rows().map(rowHtml).join('') || '<tr><td colspan="6" class="empty">No tenants match.</td></tr>'; };
    fill();
    el.querySelector('[data-q]').oninput = (ev) => { q = ev.target.value; fill(); };
    el.querySelector('[data-f]').onchange = (ev) => { filter = ev.target.value; fill(); };
    el.onclick = (ev) => {
      if (ev.target.closest('[data-soon]')) { filter = 'ending'; q = ''; el.querySelector('[data-q]').value = ''; el.querySelector('[data-f]').value = 'ending'; fill(); return; }
      const tr = ev.target.closest('tr[data-href]');
      if (tr && !ev.target.closest('a,button')) location.hash = tr.dataset.href;
    };
  }

  function statement(t) {
    const items = [
      ...KR.state.invoices.filter((v) => v.tenantId === t.id).map((v) => ({ date: v.issued, text: `Invoice for ${KR.monthName(v.month)}`, href: '#/invoices/' + v.id, ref: v.id, debit: v.total, credit: 0 })),
      ...KR.state.payments.filter((p) => p.tenantId === t.id).map((p) => ({ date: p.date, text: `${p.method} payment`, ref: p.ref, debit: 0, credit: p.amount })),
    ].sort((a, b) => a.date.localeCompare(b.date));
    let run = 0;
    items.forEach((i) => { run += i.debit - i.credit; i.balance = run; });
    return items;
  }
  const signed = (n) => (n < 0 ? KR.kes(-n) + ' credit' : KR.kes(n));

  function profile(el, t) {
    const items = statement(t), owed = KR.arrears(t.id), open = KR.openInvoices(t.id);
    el.innerHTML = `<p class="back no-print"><a href="#/tenants">All tenants</a></p>
      <div class="page-head"><div><h1>${e(t.name)}</h1><p>Unit ${e(t.unitId)}, ${KR.unit(t.unitId).beds} bedroom ${badge(t)}</p></div>
      <div class="actions">${t.active ? '<button class="btn primary" data-remind' + (open.length ? '' : ' disabled title="Nothing to remind about"') + `>${KR.icon('send', 18)}Send reminder</button>` : ''}<a class="btn" href="#/reminders/${e(t.id)}">${KR.icon('chat', 18)}WhatsApp history</a><button class="btn" data-edit>Edit</button>${t.active ? '<button class="btn" data-out>Move out</button>' : ''}</div></div>
      ${ending(t) ? `<p class="notice">${endNote(t)}: the lease ends on ${KR.date(t.leaseEnd)}.</p>` : ''}
      <div class="grid cols-2 no-print"><div class="card"><header><h2>Contact</h2></header><dl class="dl"><dt>Phone</dt><dd><a href="tel:${e(t.phone.replace(/\s/g, ''))}">${e(t.phone)}</a></dd><dt>Email</dt><dd class="wrap">${t.email ? `<a href="mailto:${e(t.email)}">${e(t.email)}</a>` : 'Not given'}</dd><dt>Occupants</dt><dd>${e(t.occupants)}</dd></dl></div>
      <div class="card"><header><h2>Lease</h2></header><dl class="dl"><dt>Starts</dt><dd>${KR.date(t.leaseStart)}</dd><dt>Ends</dt><dd>${KR.date(t.leaseEnd)}</dd><dt>Deposit held</dt><dd>${KR.kes(t.deposit)}</dd><dt>Balance owed</dt><dd class="${owed ? 'owed' : ''}">${KR.kes(owed)}</dd></dl></div></div>
      <div class="card flush statement"><header><div><h2>Statement of account</h2><p class="print-only">${e(KR.state.settings.building)}, ${e(t.name)}, unit ${e(t.unitId)}, ${KR.date(KR.today())}</p></div><div class="actions no-print"><button class="btn sm" data-csv>${KR.icon('download', 16)}CSV</button><button class="btn sm" data-print>${KR.icon('print', 16)}Print</button></div></header>
      <div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Details</th><th>Reference</th><th class="num">Charged</th><th class="num">Paid</th><th class="num">Balance</th></tr></thead><tbody>${items.map((i) => `<tr><td class="nowrap">${KR.date(i.date)}</td><td>${i.href ? `<a href="${e(i.href)}">${e(i.text)}</a>` : e(i.text)}</td><td class="nowrap">${e(i.ref)}</td><td class="num">${i.debit ? KR.kes(i.debit) : ''}</td><td class="num">${i.credit ? KR.kes(i.credit) : ''}</td><td class="num">${signed(i.balance)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">No invoices or payments yet.</td></tr>'}</tbody></table></div></div>`;
    el.onclick = (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-remind')) { KR.sendReminder(open[0].id); KR.toast('Reminder sent to ' + t.name); }
      else if (b.hasAttribute('data-edit')) edit(t);
      else if (b.hasAttribute('data-out')) moveOut(t);
      else if (b.hasAttribute('data-print')) print();
      else if (b.hasAttribute('data-csv')) KR.csv(`statement-${t.unitId}.csv`, [['Date', 'Details', 'Reference', 'Charged', 'Paid', 'Balance'], ...items.map((i) => [i.date.slice(0, 10), i.text, i.ref, i.debit || '', i.credit || '', i.balance])]);
    };
  }

  function moveOut(t) {
    const owed = KR.arrears(t.id);
    const m = KR.modal({ title: `Move out ${t.name}?`, body: `<p>Unit ${e(t.unitId)} becomes vacant. Invoices and payments stay on record. The deposit held is ${KR.kes(t.deposit)}.</p>${owed ? `<p class="error">This tenant still owes ${KR.kes(owed)}. Settle it or take it from the deposit.</p>` : ''}<div class="actions"><button class="btn" data-close>Cancel</button><button class="btn danger" data-go>Move out</button></div>` });
    m.el.querySelector('[data-go]').onclick = () => { m.close(); t.active = false; KR.save(); KR.toast(`Unit ${t.unitId} is now vacant`); };
  }

  const field = (name, label, type, value, extra = '') => `<div class="field"><label for="tf-${name}">${label}</label><input id="tf-${name}" name="${name}" type="${type}" value="${e(value)}" ${extra}></div>`;
  function form(t, units) {
    return `<form novalidate><div class="form-grid">${units ? `<div class="field full"><label for="tf-unit">Unit</label><select id="tf-unit" name="unitId">${units.map((u) => `<option value="${e(u.id)}"${u.id === t.unitId ? ' selected' : ''}>${e(u.id)}, ${u.beds} bedroom, ${KR.kes(u.rent)}</option>`).join('')}</select></div>` : ''}
      ${field('name', 'Full name', 'text', t.name, 'autocomplete="off"')}${field('phone', 'Phone', 'tel', t.phone, 'placeholder="0700 000 000"')}${field('email', 'Email (optional)', 'email', t.email)}${field('occupants', 'Occupants', 'number', t.occupants, 'min="1" step="1"')}${field('leaseStart', 'Lease start', 'date', t.leaseStart)}${field('leaseEnd', 'Lease end', 'date', t.leaseEnd)}${field('deposit', 'Deposit (KES)', 'number', t.deposit, 'min="0" step="500"')}</div>
      <p class="error" role="alert" hidden></p><div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save tenant</button></div></form>`;
  }
  function read(f) {
    const d = Object.fromEntries(new FormData(f));
    Object.keys(d).forEach((k) => { d[k] = d[k].trim(); });
    const bad = !d.name ? 'Enter the tenant\'s name.'
      : !/^(\+?254|0)[17]\d{8}$/.test(d.phone.replace(/\s/g, '')) ? 'Enter a Kenyan mobile number, for example 0700 000 000.'
      : d.email && !/^\S+@\S+\.\S+$/.test(d.email) ? 'Check the email address.'
      : !(Number.isInteger(+d.occupants) && +d.occupants >= 1) ? 'Occupants must be 1 or more.'
      : !d.leaseStart || !d.leaseEnd ? 'Enter both lease dates.'
      : d.leaseEnd <= d.leaseStart ? 'The lease must end after it starts.'
      : d.deposit === '' || !(+d.deposit >= 0) ? 'Enter the deposit, or 0.' : '';
    const err = f.querySelector('.error'); err.textContent = bad; err.hidden = !bad;
    if (bad) return null;
    d.occupants = +d.occupants; d.deposit = +d.deposit;
    return d;
  }

  function edit(t) {
    const m = KR.modal({ title: 'Edit tenant', body: form(t) });
    const f = m.el.querySelector('form');
    f.onsubmit = (ev) => { ev.preventDefault(); const d = read(f); if (!d) return; m.close(); Object.assign(KR.tenant(t.id), d); KR.save(); KR.toast('Tenant updated'); };
  }

  function add(unitId) {
    const units = KR.state.units.filter((u) => !KR.tenantOf(u.id));
    if (!units.length) return KR.routeModal({ back: 'tenants', title: 'Add tenant', body: '<p>There are no vacant units. Move a tenant out first.</p><div class="actions"><button class="btn" data-close>Close</button></div>' });
    const unit = units.find((u) => u.id === unitId) || units[0], start = KR.today();
    const end = KR.addDays(`${+start.slice(0, 4) + 1}${start.slice(4)}`, -1);
    const blank = { unitId: unit.id, name: '', phone: '', email: '', occupants: 1, leaseStart: start, leaseEnd: end, deposit: unit.rent };
    KR.routeModal({
      back: 'tenants', title: 'Add tenant', body: form(blank, units),
      bind: (m, handle) => {
        const f = m.el.querySelector('form');
        f.elements.unitId.onchange = () => { f.elements.deposit.value = KR.unit(f.elements.unitId.value).rent; };
        f.onsubmit = (ev) => {
          ev.preventDefault();
          const d = read(f);
          if (!d || KR.tenantOf(d.unitId)) return;
          KR.state.tenants.push({ id: KR.nextId('T', KR.state.tenants), ...d, active: true });
          handle.close(); filter = 'current'; q = ''; KR.go('tenants'); KR.save(); KR.toast(`${d.name} added to unit ${d.unitId}`);
        };
      },
    });
  }

  KR.view('tenants', {
    title: 'Tenants',
    render(el, param) {
      if (param && param !== 'new' && !param.startsWith('new-')) {
        const t = KR.tenant(param);
        if (t) return profile(el, t);
        el.innerHTML = '<div class="card empty"><p>That tenant was not found.</p><p><a href="#/tenants">Back to tenants</a></p></div>';
        return;
      }
      list(el);
      if (param) add(param.slice(4));
    },
  });
})();

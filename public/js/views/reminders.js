/* WhatsApp reminders: queue, schedule and templates, conversations, message log. */
(function () {
  'use strict';
  let selected = null, query = '', seenParam = false, logLimit = 20;
  addEventListener('hashchange', () => { seenParam = false; });

  const esc = (s) => KR.esc(s);
  const ruleLabel = (id) => (KR.state.rules.find((r) => r.id === id) || {}).label || id;
  const when = (r) => (r.offset === null ? 'On payment' : r.offset === 0 ? 'Due date' : `${Math.abs(r.offset)} days ${r.offset < 0 ? 'before' : 'after'}`);
  const who = (id) => KR.tenant(id) || { name: 'Former tenant', unitId: '' };
  const tenantRows = () => {
    const last = {};
    KR.state.messages.forEach((m) => { if (!last[m.tenantId] || m.at >= last[m.tenantId].at) last[m.tenantId] = m; });
    return KR.state.tenants.filter((t) => t.active).map((t) => ({ t, m: last[t.id] }))
      .sort((a, b) => (b.m ? b.m.at : '').localeCompare(a.m ? a.m.at : ''));
  };

  function queueCard(q) {
    if (!q.length) return `<section class="card rem-clear">${KR.icon('check', 28)}<div><h2>All reminders are sent</h2><p class="muted">Nothing is waiting. New reminders queue here when a schedule date is reached.</p></div></section>`;
    return `<section class="card"><header><div><h2>${q.length} ${q.length === 1 ? 'reminder' : 'reminders'} ready to send</h2><p class="muted small">Queued automatically from your schedule.</p></div><button class="btn accent" data-send-all>${KR.icon('send', 18)}Send all now</button></header>
      <ul class="rem-queue">${q.map(({ invoice: v, rule }) => { const t = who(v.tenantId); return `<li><button class="link" data-open="${esc(v.tenantId)}">${esc(v.unitId)} ${esc(t.name)}</button><span class="muted">${esc(rule.label)}</span><b class="num">${KR.kes(KR.balance(v))}</b></li>`; }).join('')}</ul></section>`;
  }

  function scheduleCard() {
    const rules = [...KR.state.rules].sort((a, b) => (a.offset === null ? 999 : a.offset) - (b.offset === null ? 999 : b.offset));
    return `<section class="card"><header><div><h2>Schedule</h2><p class="muted small">Days are counted from the rent due date. Switch a step off to stop it.</p></div></header>
      <ol class="rem-line">${rules.map((r) => `<li class="${r.enabled ? '' : 'off'}${r.offset === 0 ? ' due' : ''}"><i aria-hidden="true"></i><div><b>${when(r)}</b><span class="muted small">${esc(r.label)}</span></div>
        <input type="checkbox" class="switch" data-toggle="${r.id}" aria-label="${esc(r.label)} message on"${r.enabled ? ' checked' : ''}><button class="btn sm" data-edit="${r.id}" aria-label="Edit message: ${esc(r.label)}">Edit message</button></li>`).join('')}</ol></section>`;
  }

  function editRule(id) {
    const rule = KR.state.rules.find((r) => r.id === id);
    const open = KR.openInvoices(), v = (rule.offset > 0 && open.find((x) => KR.daysLate(x) > 0)) || open[0] || KR.state.invoices[KR.state.invoices.length - 1];
    const keys = ['first_name', 'name', 'unit', 'month', 'balance', 'due_date', 'days_late', 'pay_details', 'building', 'office_phone'].concat(rule.id === 'receipt' ? ['amount', 'ref'] : []);
    const extra = v ? { days_late: rule.offset > 0 ? Math.max(rule.offset, KR.daysLate(v)) : KR.daysLate(v) } : {};
    if (v && rule.id === 'receipt') Object.assign(extra, { amount: KR.kes(KR.balance(v) || v.total), ref: 'TXY4EXAMPL', balance: KR.kes(0) });
    const m = KR.modal({ title: rule.label, wide: true, body: `<div class="rem-editor"><div>
        <div class="field"><label for="rem-text">Message</label><textarea id="rem-text" rows="11">${esc(rule.template)}</textarea></div>
        <p class="small muted">Tap a placeholder to insert it at the cursor. It is replaced with the tenant's details when sent.</p>
        <div class="rem-chips">${keys.map((k) => `<button type="button" class="btn sm" data-chip="{${k}}">{${k}}</button>`).join('')}</div>
        <p class="error" id="rem-err" role="alert"></p>
        <div class="actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="rem-save">Save message</button></div></div>
        <div><p class="small muted rem-cap">${v ? `Preview using unit ${esc(v.unitId)}, ${esc(who(v.tenantId).name)}` : 'No invoice to preview yet'}</p><div id="rem-preview"></div></div></div>` });
    const ta = m.el.querySelector('#rem-text'), pv = m.el.querySelector('#rem-preview');
    const preview = () => { if (!v) return; pv.innerHTML = KR.waPhone([{ invoiceId: v.id, body: KR.fill(ta.value, v, extra), at: KR.now() }]); };
    ta.oninput = preview;
    m.el.querySelector('.rem-chips').onclick = (e) => { const b = e.target.closest('[data-chip]'); if (!b) return; ta.setRangeText(b.dataset.chip, ta.selectionStart, ta.selectionEnd, 'end'); ta.focus(); preview(); };
    m.el.querySelector('#rem-save').onclick = () => {
      if (!ta.value.trim()) { m.el.querySelector('#rem-err').textContent = 'Write a message before saving.'; return; }
      KR.state.rules.find((r) => r.id === id).template = ta.value; m.close(); KR.save(); KR.toast('Message saved');
    };
    preview();
  }

  function listHtml() {
    const s = query.trim().toLowerCase();
    const rows = tenantRows().filter(({ t }) => !s || t.name.toLowerCase().includes(s) || t.unitId.toLowerCase().startsWith(s));
    return rows.map(({ t, m }) => `<li><button data-tenant="${t.id}" aria-pressed="${t.id === selected}"><span class="avatar">${esc(t.unitId)}</span><span class="rem-who"><b>${esc(t.name)}</b><small>${esc(m ? m.body.replace(/\s+/g, ' ').slice(0, 70) : 'No messages yet')}</small></span><small class="rem-date">${m ? KR.dayMonth(m.at) : ''}</small></button></li>`).join('') || '<li class="empty">No tenant matches.</li>';
  }

  function chatHtml() {
    const t = KR.tenant(selected);
    if (!t) return '<p class="empty">No tenants yet.</p>';
    const inv = KR.openInvoices(t.id)[0];
    const msgs = KR.state.messages.filter((m) => m.tenantId === t.id);
    const wa = inv ? KR.waLink(KR.fill(KR.bestRule(inv).template, inv), t) : '';
    return `<div class="rem-chat-head"><div><h3>${esc(t.name)}, unit ${esc(t.unitId)}</h3><p class="muted small">${esc(t.phone)}. ${inv ? `Owes ${KR.kes(KR.arrears(t.id))}` : 'Nothing owed'}</p></div></div>
      <div class="actions">
        <button class="btn primary" data-remind${inv ? '' : ' disabled'}>${KR.icon('send', 18)}Send reminder</button>
        ${inv ? `<a class="btn" href="${esc(wa)}" target="_blank" rel="noopener">Open in WhatsApp</a>` : '<button class="btn" disabled>Open in WhatsApp</button>'}
        ${inv ? `<button class="btn mpesa" data-request="${esc(inv.id)}">Request M-Pesa</button>` : ''}
      </div>
      ${inv ? '' : '<p class="small muted rem-reason">No reminder needed: this tenant has no unpaid invoice.</p>'}
      <p class="rem-note">Delivery inside the demo is simulated. "Open in WhatsApp" opens the real app with the message ready, and you press send. Units 1A and 1B can carry your own number: add it in Settings.</p>
      ${KR.waPhone(msgs)}`;
  }

  function logCard() {
    const all = [...KR.state.messages].sort((a, b) => b.at.localeCompare(a.at));
    if (!all.length) return '<section class="card"><h2>Message log</h2><p class="empty">No messages sent yet.</p></section>';
    return `<section class="card flush"><header><h2>Message log</h2><button class="btn sm" data-csv>${KR.icon('download', 16)}Download CSV</button></header>
      <div class="table-wrap"><table class="table"><thead><tr><th>Time</th><th>Unit</th><th>Tenant</th><th>Kind</th><th>Sent</th><th>Status</th></tr></thead>
      <tbody>${all.slice(0, logLimit).map((m) => `<tr><td class="rem-nowrap">${KR.dayMonth(m.at)} ${KR.time(m.at)}</td><td>${esc(m.unitId)}</td><td class="rem-nowrap">${esc(who(m.tenantId).name)}</td><td class="rem-nowrap">${esc(ruleLabel(m.kind))}</td><td>${m.auto ? 'Automatic' : 'Manual'}</td><td>${m.status === 'read' ? 'Read' : 'Delivered'}</td></tr>`).join('')}</tbody></table></div>
      ${all.length > logLimit ? `<div class="rem-more"><button class="btn sm" data-more>Show more (${all.length - logLimit} older)</button></div>` : ''}</section>`;
  }

  KR.view('reminders', { title: 'WhatsApp reminders', render(el, param) {
    if (!seenParam && param && KR.tenant(param)) { selected = param; query = ''; }
    const jump = !seenParam && param && KR.tenant(param);
    seenParam = true;
    if (!KR.tenant(selected) || !KR.tenant(selected).active) { const f = tenantRows()[0]; selected = f ? f.t.id : null; }
    el.innerHTML = `<div class="page-head"><div><h1>WhatsApp reminders</h1><p>Rent reminders with M-Pesa payment details, sent on a schedule you control.</p></div></div>
      <div class="grid">${queueCard(KR.reminderQueue())}${scheduleCard()}
      <section class="card flush rem-conv"><div class="rem-side"><h2>Conversations</h2><input class="input" type="search" placeholder="Search name or unit" aria-label="Search conversations" value="${esc(query)}"><ul class="rem-list">${listHtml()}</ul></div><div class="rem-chat">${chatHtml()}</div></section>
      ${logCard()}</div>`;
    const list = el.querySelector('.rem-list'), chat = el.querySelector('.rem-chat'), search = el.querySelector('input[type=search]');
    const bottom = () => { const b = chat.querySelector('.wa-body'); if (b) b.scrollTop = b.scrollHeight; };
    const show = (id, scroll) => {
      selected = id; chat.innerHTML = chatHtml(); bottom();
      list.querySelectorAll('[data-tenant]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tenant === id));
      if (scroll) chat.scrollIntoView({ block: 'start' });
    };
    bottom();
    if (jump) requestAnimationFrame(() => chat.scrollIntoView({ block: 'start' }));
    search.oninput = () => { query = search.value; list.innerHTML = listHtml(); };
    el.onchange = (e) => {
      const id = e.target.dataset.toggle; if (!id) return;
      KR.state.rules.find((r) => r.id === id).enabled = e.target.checked; KR.save();
      const n = document.querySelector(`.view-reminders [data-toggle="${id}"]`); if (n) n.focus({ preventScroll: true });
    };
    el.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if ('sendAll' in d) { const n = KR.sendQueue(); KR.toast(`${n} ${n === 1 ? 'reminder' : 'reminders'} sent`); }
      else if (d.request) KR.requestPayment(d.request);
      else if (d.edit) editRule(d.edit);
      else if (d.open) show(d.open, true);
      else if (d.tenant) { const top = list.scrollTop; show(d.tenant, matchMedia('(max-width:760px)').matches); list.scrollTop = top; }
      else if ('remind' in d) { const inv = KR.openInvoices(selected)[0]; if (inv) { KR.sendReminder(inv.id); KR.toast('Reminder sent to unit ' + inv.unitId); } }
      else if ('more' in d) { logLimit += 50; KR.save(); }
      else if ('csv' in d) KR.csv('message-log.csv', [['Time', 'Unit', 'Tenant', 'Kind', 'Sent', 'Status', 'Message'], ...[...KR.state.messages].reverse().map((m) => [m.at.replace('T', ' '), m.unitId, who(m.tenantId).name, ruleLabel(m.kind), m.auto ? 'Automatic' : 'Manual', m.status, m.body])]);
    };
  } });
})();

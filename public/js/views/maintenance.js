/* Maintenance: repair board, job details, report form. */
(function () {
  'use strict';
  let showAll = false, form = null, detail = null;
  const esc = (s) => KR.esc(s);
  const onRoute = () => /^#\/maintenance(\/|$)/.test(location.hash);
  addEventListener('hashchange', () => { if (!onRoute()) { if (form) form.close(); if (detail) detail.close(); } });
  const job = (id) => KR.state.tickets.find((t) => t.id === id);
  const age = (t) => Math.max(0, KR.daysBetween(t.created, t.resolved || KR.today()));
  const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
  const where = (u) => (u === 'Common' ? 'Common area' : 'Unit ' + u);
  const options = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const setStatus = (t, s) => { t.status = s; t.resolved = s === 'resolved' ? t.resolved || KR.today() : null; };
  const canExpense = (t) => !t.expenseId;

  function card(t) {
    const b = (s, label, primary) => `<button class="btn sm${primary ? ' primary' : ''}" data-move="${t.id}" data-to="${s}">${label}</button>`;
    const moves = t.status === 'new' ? b('progress', 'Start work', true) + b('resolved', 'Resolve')
      : t.status === 'progress' ? b('new', 'Back to new') + b('resolved', 'Resolve', true) : b('progress', 'Reopen');
    return `<li class="mnt-card"><button class="mnt-open" data-job="${t.id}"><span class="small muted">${esc(where(t.unitId))}</span><b>${esc(t.title)}</b></button>
      <div class="mnt-meta">${KR.badge(t.priority)}<span>${esc(t.category)}</span></div>
      <p class="small muted">${t.status === 'resolved' ? `Resolved in ${days(age(t))}` : `Open ${days(age(t))}`}. ${esc(t.assignee || 'Not assigned')}</p>
      <div class="actions">${moves}</div></li>`;
  }

  function openJob(id) {
    const t = job(id); if (!t || detail) return;
    const notes = () => (job(id).notes.length ? job(id).notes.map((n) => `<li><span class="small muted">${KR.date(n.at)}</span><p>${esc(n.text)}</p></li>`).join('') : '<li class="muted">No notes yet.</li>');
    const m = KR.modal({ title: t.title, wide: true, onClose: () => { detail = null; }, body: `<p class="muted">${esc(where(t.unitId))}. ${esc(t.category)}. ${t.id}, reported ${KR.date(t.created)}${t.resolved ? `, resolved ${KR.date(t.resolved)}` : ''}.</p>
      <div class="mnt-detail"><form id="mnt-edit" novalidate>
        <div class="field"><label for="mnt-who">Assigned to</label><input id="mnt-who" value="${esc(t.assignee)}" list="mnt-people"><datalist id="mnt-people">${['Caretaker', 'Plumber', 'Electrician', 'Lift contractor', 'Generator contractor'].map((p) => `<option value="${p}">`).join('')}</datalist></div>
        <div class="form-grid"><div class="field"><label for="mnt-status">Status</label><select id="mnt-status">${options(Object.entries(KR.TICKET_STATUS), t.status)}</select></div>
        <div class="field"><label for="mnt-priority">Priority</label><select id="mnt-priority">${options(KR.PRIORITIES.map((p) => [p, p]), t.priority)}</select></div></div>
        <div class="field"><label for="mnt-cost">Cost (KES)</label><input id="mnt-cost" type="number" min="0" step="100" inputmode="numeric" value="${t.cost || ''}"></div>
        <label class="mnt-check" id="mnt-exp-row" hidden><input type="checkbox" id="mnt-exp"><span>Record this cost as a Repairs expense</span></label>
        ${t.expenseId ? `<p class="small muted">Already recorded as expense ${esc(t.expenseId)}.</p>` : ''}
        <p class="error" id="mnt-err" role="alert"></p>
        <div class="actions"><button type="button" class="btn" data-close>Close</button><button class="btn primary">Save changes</button></div>
      </form>
      <div><h3>Notes</h3><ul class="mnt-notes">${notes()}</ul><form id="mnt-note"><div class="field"><label for="mnt-text">Add a note</label><textarea id="mnt-text" rows="3"></textarea></div><button class="btn">Add note</button></form></div></div>` });
    detail = m;
    const q = (s) => m.el.querySelector(s);
    const toggle = () => { q('#mnt-exp-row').hidden = !(q('#mnt-status').value === 'resolved' && Number(q('#mnt-cost').value) > 0 && canExpense(job(id))); };
    q('#mnt-status').onchange = toggle; q('#mnt-cost').oninput = toggle; toggle();
    q('#mnt-edit').onsubmit = (e) => {
      e.preventDefault();
      const t = job(id), cost = Number(q('#mnt-cost').value || 0);
      if (!(cost >= 0) || q('#mnt-cost').validity.badInput) { q('#mnt-err').textContent = 'Enter the cost as a number, zero or more.'; return; }
      t.assignee = q('#mnt-who').value.trim(); t.priority = q('#mnt-priority').value; t.cost = Math.round(cost);
      setStatus(t, q('#mnt-status').value);
      let msg = 'Job saved';
      if (!q('#mnt-exp-row').hidden && q('#mnt-exp').checked && canExpense(t)) {
        const list = KR.state.expenses;
        t.expenseId = KR.nextId('EXP-', list);
        list.push({ id: t.expenseId, date: t.resolved, category: 'Repairs', vendor: t.assignee || 'Unassigned', amount: t.cost, note: `${t.id} ${t.title}` });
        msg = 'Job saved and expense recorded';
      }
      KR.save(); m.close(); KR.toast(msg);
    };
    q('#mnt-note').onsubmit = (e) => {
      e.preventDefault();
      const text = q('#mnt-text').value.trim(); if (!text) { q('#mnt-text').focus(); return; }
      job(id).notes.push({ at: KR.today(), text }); KR.save(); q('#mnt-text').value = ''; q('.mnt-notes').innerHTML = notes();
    };
  }

  function openForm(unitId) {
    const units = [['', 'Choose a unit'], ['Common', 'Common area'], ...KR.state.units.map((u) => [u.id, u.id])];
    const m = KR.modal({ title: 'Report a repair', onClose: () => { form = null; if (location.hash.startsWith('#/maintenance/')) KR.go('maintenance'); }, body: `<form id="mnt-new" novalidate>
      <div class="field"><label for="mnt-unit">Unit</label><select id="mnt-unit">${options(units, unitId)}</select></div>
      <div class="field"><label for="mnt-title">What is wrong</label><input id="mnt-title" maxlength="100" placeholder="For example, kitchen tap leaking"></div>
      <div class="form-grid"><div class="field"><label for="mnt-cat">Category</label><select id="mnt-cat">${options(KR.TICKET_CATEGORIES.map((c) => [c, c]), 'Plumbing')}</select></div>
      <div class="field"><label for="mnt-pri">Priority</label><select id="mnt-pri">${options(KR.PRIORITIES.map((p) => [p, p]), 'Medium')}</select></div></div>
      <p class="error" id="mnt-err" role="alert"></p>
      <div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Add job</button></div></form>` });
    form = m;
    const q = (s) => m.el.querySelector(s);
    q('#mnt-new').onsubmit = (e) => {
      e.preventDefault();
      const unit = q('#mnt-unit').value, title = q('#mnt-title').value.trim();
      if (!unit || !title) { q('#mnt-err').textContent = !unit ? 'Choose a unit.' : 'Describe what is wrong.'; q(!unit ? '#mnt-unit' : '#mnt-title').focus(); return; }
      KR.state.tickets.push({ id: KR.nextId('JOB-', KR.state.tickets), unitId: unit, title, category: q('#mnt-cat').value, priority: q('#mnt-pri').value, status: 'new', created: KR.today(), resolved: null, assignee: '', cost: 0, notes: [] });
      KR.save(); m.close(); KR.toast('Job added');
    };
  }

  KR.view('maintenance', { title: 'Maintenance', render(el, param) {
    const all = KR.state.tickets, open = all.filter((t) => t.status !== 'resolved'), done = all.filter((t) => t.status === 'resolved');
    const avg = done.length ? (done.reduce((a, t) => a + age(t), 0) / done.length).toFixed(1) : null;
    const cost = done.filter((t) => t.resolved.slice(0, 7) === KR.month()).reduce((a, t) => a + (t.cost || 0), 0);
    const rank = (t) => KR.PRIORITIES.indexOf(t.priority);
    const column = ([s, label]) => {
      let list = all.filter((t) => t.status === s);
      list.sort(s === 'resolved' ? (a, b) => b.resolved.localeCompare(a.resolved) : (a, b) => rank(b) - rank(a) || a.created.localeCompare(b.created));
      const total = list.length;
      if (s === 'resolved' && !showAll) list = list.slice(0, 6);
      return `<section class="mnt-col" aria-label="${label}"><h2>${label}<span>${total}</span></h2><ul>${list.map(card).join('') || '<li class="empty">No jobs here.</li>'}</ul>
        ${s === 'resolved' && total > 6 ? `<button class="btn sm" data-all>${showAll ? 'Show newest 6' : `Show all ${total}`}</button>` : ''}</section>`;
    };
    el.innerHTML = `<div class="page-head"><div><h1>Maintenance</h1><p>Repairs from report to resolved, with who is on it and what it cost.</p></div><div class="actions"><button class="btn primary" data-new>${KR.icon('plus', 18)}Report a repair</button></div></div>
      <div class="figures"><div><span>Open jobs</span><strong>${open.length}</strong></div><div><span>Urgent</span><strong>${open.filter((t) => t.priority === 'Urgent').length}</strong></div>
      <div><span>Average time to resolve</span><strong>${avg === null ? 'None yet' : avg + ' days'}</strong></div><div><span>Cost this month</span><strong>${KR.kes(cost)}</strong><small>Jobs resolved this month</small></div></div>
      <div class="mnt-board">${Object.entries(KR.TICKET_STATUS).map(column).join('')}</div>`;
    el.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.job) openJob(b.dataset.job);
      else if ('new' in b.dataset) KR.go('maintenance/new');
      else if ('all' in b.dataset) { showAll = !showAll; KR.save(); }
      else if (b.dataset.move) {
        const t = job(b.dataset.move); setStatus(t, b.dataset.to); KR.save();
        if (t.status === 'resolved' && t.cost > 0 && canExpense(t)) openJob(t.id);
        else KR.toast(`Moved to ${KR.TICKET_STATUS[t.status].toLowerCase()}`);
      }
    };
    if (param && /^new(-|$)/.test(param)) { if (!form) openForm(param.slice(4)); } else if (form) form.close();
  } });
})();

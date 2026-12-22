/* Al Fajar demo: data store, business rules, shared UI.
   No database. State lives in localStorage. Loaded by every page as a classic script. */
(function () {
  'use strict';
  const KEY = 'alfajar-demo-v1';
  const KR = (window.KR = { views: {} });

  /* ---------- formatting ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  KR.iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  KR.today = () => KR.iso(new Date());
  KR.month = (offset = 0) => { const d = new Date(); return KR.iso(new Date(d.getFullYear(), d.getMonth() + offset, 1)).slice(0, 7); };
  KR.shiftMonth = (m, n) => { const [y, mo] = m.split('-').map(Number); return KR.iso(new Date(y, mo - 1 + n, 1)).slice(0, 7); };
  KR.addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return KR.iso(new Date(y, m - 1, d + n)); };
  KR.daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5); // both YYYY-MM-DD
  const parse = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d || 1); };
  KR.kes = (n) => 'KES ' + Math.round(n).toLocaleString('en-KE');
  KR.short = (n) => (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.abs(n) >= 1e4 ? Math.round(n / 1e3) + 'K' : Math.round(n).toLocaleString('en-KE'));
  KR.date = (s) => (s ? parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  KR.dayMonth = (s) => parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  KR.monthName = (m) => parse(m + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  KR.monthShort = (m) => parse(m + '-01').toLocaleDateString('en-GB', { month: 'short' });
  KR.time = (s) => (s || '').slice(11, 16);
  KR.now = () => { const d = new Date(); return `${KR.iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  KR.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  KR.initials = (n) => n.split(' ').map((w) => w[0]).slice(0, 2).join('');

  /* ---------- fixed facts about the building ---------- */
  KR.TYPES = {
    A: { beds: 4, label: '4 bedroom', rent: 100000, service: 0 },
    B: { beds: 3, label: '3 bedroom', rent: 80000, service: 0 },
    C: { beds: 2, label: '2 bedroom', rent: 60000, service: 0 },
  };
  KR.FLOORS = 14;
  KR.STATUS = { paid: 'Paid', partial: 'Part paid', due: 'Due', overdue: 'Overdue', vacant: 'Vacant' };
  KR.PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
  KR.TICKET_STATUS = { new: 'New', progress: 'In progress', resolved: 'Resolved' };
  KR.TICKET_CATEGORIES = ['Plumbing', 'Electrical', 'Lift', 'Security', 'Cleaning', 'Appliances', 'Other'];
  KR.EXPENSE_CATEGORIES = ['Security', 'Staff wages', 'Cleaning', 'Lift service', 'Generator', 'Water supply', 'Repairs', 'Garbage'];

  /* ---------- demo data (deterministic, relative to today) ---------- */
  function seed() {
    let s = 20261;
    const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const names = 'Wanjiru Kamau|Brian Otieno|Amina Hassan|Peter Mwangi|Faith Chebet|Yusuf Abdullahi|Grace Akinyi|Kevin Kiprono|Mercy Mutua|Daniel Njoroge|Halima Omar|Samuel Wekesa|Joyce Nyambura|Collins Ochieng|Zainab Ali|Dennis Kariuki|Esther Moraa|Victor Kiplagat|Lilian Atieno|Hassan Noor|Caroline Wairimu|George Musyoka|Ruth Jepkemoi|Patrick Maina|Fatuma Said|Stephen Omondi|Nancy Wambui|Abdirahman Yusuf|Beatrice Kwamboka|James Kimani|Sharon Adhiambo|Paul Mutiso|Hodan Ahmed|Eric Barasa|Agnes Wangari|Timothy Cheruiyot|Salma Juma|Martin Gitau|Irene Kemunto'.split('|');
    const vacant = ['6B', '9C', '13A'];
    const units = [], tenants = [];
    const months = [-5, -4, -3, -2, -1, 0].map(KR.month);
    for (let f = 1; f <= KR.FLOORS; f++) for (const t of 'ABC') {
      const id = f + t, T = KR.TYPES[t];
      units.push({ id, floor: f, type: t, beds: T.beds, rent: T.rent, service: T.service });
      if (vacant.includes(id)) continue;
      const i = tenants.length, name = names[i], start = KR.shiftMonth(KR.month(), -int(6, 23)) + '-01';
      const end = KR.addDays(KR.shiftMonth(start.slice(0, 7), 24) + '-01', -1);
      tenants.push({ id: 'T' + pad(i + 1), unitId: id, name, phone: '0700 000 1' + pad(i + 1), email: name.toLowerCase().replace(' ', '.') + '@example.com', leaseStart: start, leaseEnd: end, deposit: units[units.length - 1].rent, occupants: int(1, T.beds + 1), active: true });
    }
    const settings = {
      building: 'Al Fajar', address: 'Kenya', manager: 'Building Management Office', phone: '0700 000 100',
      paybill: '000000', dueDay: 5, lateFeePct: 5, testPhone: '',
    };
    const rules = [
      { id: 'before', label: '3 days before due date', offset: -3, enabled: true, template: 'Hello {first_name}, this is a friendly reminder from {building}. Your {month} rent for unit {unit} is {balance}, due on {due_date}.\n\nPay by {pay_details}.\n\nThank you.' },
      { id: 'due', label: 'On the due date', offset: 0, enabled: true, template: 'Hello {first_name}, your {month} rent of {balance} for unit {unit} is due today.\n\nPay by {pay_details}.' },
      { id: 'late3', label: '3 days overdue', offset: 3, enabled: true, template: 'Hello {first_name}, we have not yet received {balance} for unit {unit} ({month}). It was due on {due_date}.\n\nPay by {pay_details}.\n\nAlready paid? Reply with your M-Pesa code.' },
      { id: 'late7', label: '7 days overdue', offset: 7, enabled: true, template: 'Dear {name}, unit {unit} is now {days_late} days overdue with a balance of {balance}. A late fee may apply.\n\nPay by {pay_details}.\n\nTo agree a payment plan, please call {office_phone}.' },
      { id: 'late14', label: '14 days overdue, final notice', offset: 14, enabled: false, template: 'FINAL NOTICE\n\nDear {name}, {balance} for unit {unit} is {days_late} days overdue. Please pay within 48 hours or contact the office on {office_phone}.\n\nPay by {pay_details}.' },
      { id: 'receipt', label: 'Payment receipt', offset: null, enabled: true, template: 'Payment received. Thank you {first_name}.\n\n{building}, unit {unit}\nAmount: {amount}\nM-Pesa code: {ref}\nBalance: {balance}' },
    ];
    const st = { version: 1, settings, units, tenants, invoices: [], payments: [], messages: [], rules, tickets: [], expenses: [] };
    KR.state = st;
    const code = () => { let c = 'T'; const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; for (let i = 0; i < 9; i++) c += a[int(0, a.length - 1)]; return c; };
    const slow = [4, 11, 19, 26, 33], owes = [0, 1, 11, 19, 26, 33], part = [8, 30];
    months.forEach((m, mi) => {
      KR.generateInvoices(m, true);
      st.invoices.filter((v) => v.month === m).forEach((v) => {
        const i = tenants.findIndex((t) => t.id === v.tenantId), last = mi === 5;
        let amt = v.total;
        if (last && owes.includes(i)) return;
        if (mi === 4 && (i === 19 || i === 33)) return;
        if (last && part.includes(i)) amt = Math.round(v.total * 0.5 / 1000) * 1000;
        const day = slow.includes(i) ? int(9, 20) : int(1, 6);
        const date = m + '-' + pad(day);
        if (date > KR.today()) return;
        const r = rnd(), method = r < 0.84 ? 'M-Pesa' : r < 0.96 ? 'Bank' : 'Cash';
        st.payments.push({ id: 'RCT-' + (1001 + st.payments.length), invoiceId: v.id, tenantId: v.tenantId, unitId: v.unitId, amount: amt, method, ref: method === 'M-Pesa' ? code() : method === 'Bank' ? 'EFT' + int(100000, 999999) : 'CASH-' + int(100, 999), date: `${date}T${pad(int(7, 20))}:${pad(int(0, 59))}` });
      });
    });
    st.payments.sort((a, b) => a.date.localeCompare(b.date));
    st.payments.forEach((p, i) => { p.id = 'RCT-' + (1001 + i); });
    // reminders already sent; a few of the latest stay queued so "Send queued" has work to do
    st.invoices.filter((v) => v.month >= KR.month(-1)).forEach((v) => {
      const pays = st.payments.filter((p) => p.invoiceId === v.id), full = pays.length && pays.reduce((a, p) => a + p.amount, 0) >= v.total ? pays[pays.length - 1].date.slice(0, 10) : null;
      rules.filter((r) => r.enabled && r.offset !== null).forEach((r, ri) => {
        const d = KR.addDays(v.due, r.offset);
        if (d > KR.today() || (full && full <= d)) return;
        if (ri === 3 && v.month === KR.month() && Number(v.tenantId.slice(1)) % 2) return;
        st.messages.push({ id: 'M' + (st.messages.length + 1), tenantId: v.tenantId, unitId: v.unitId, invoiceId: v.id, kind: r.id, body: KR.fill(r.template, v, { days_late: Math.max(0, r.offset), balance: KR.kes(v.total - pays.filter((p) => p.date.slice(0, 10) <= d).reduce((a, p) => a + p.amount, 0)) }), at: d + 'T09:00', status: rnd() < 0.8 ? 'read' : 'delivered', auto: true });
      });
      pays.forEach((p) => st.messages.push({ id: 'M' + (st.messages.length + 1), tenantId: v.tenantId, unitId: v.unitId, invoiceId: v.id, kind: 'receipt', body: KR.fill(rules[5].template, v, { amount: KR.kes(p.amount), ref: p.ref, balance: KR.kes(v.total - p.amount) }), at: p.date, status: 'read', auto: true }));
    });
    st.messages.sort((a, b) => a.at.localeCompare(b.at));
    const ago = (n) => KR.addDays(KR.today(), -n);
    const tk = (unitId, title, category, priority, status, created, assignee, cost, resolved, note) => st.tickets.push({ id: 'JOB-' + (201 + st.tickets.length), unitId, title, category, priority, status, created: ago(created), resolved: resolved == null ? null : ago(resolved), assignee, cost, notes: note ? [{ at: ago(Math.max(0, created - 1)), text: note }] : [] });
    tk('11B', 'Kitchen sink leaking into cabinet', 'Plumbing', 'High', 'new', 1, '', 0);
    tk('Common', 'Lift 2 stops between floors 8 and 9', 'Lift', 'Urgent', 'progress', 2, 'Lift contractor', 0, null, 'Technician on site. Lift 2 switched off until the door sensor is replaced.');
    tk('3C', 'No hot water in main bathroom', 'Electrical', 'Medium', 'new', 2, '', 0);
    tk('7A', 'Balcony door does not lock', 'Security', 'High', 'progress', 4, 'Caretaker', 0, null, 'New lock ordered.');
    tk('14C', 'Water stain on bedroom ceiling', 'Plumbing', 'Medium', 'progress', 6, 'Plumber', 3500, null, 'Roof outlet cleared, watching for new damp.');
    tk('Common', 'Parking level light out near gate', 'Electrical', 'Low', 'new', 3, '', 0);
    tk('5B', 'Cooker socket sparking', 'Electrical', 'Urgent', 'resolved', 9, 'Electrician', 4200, 8, 'Socket and isolator replaced.');
    tk('2A', 'Blocked shower drain', 'Plumbing', 'Medium', 'resolved', 12, 'Plumber', 2500, 10, 'Drain cleared.');
    tk('10C', 'Intercom not ringing', 'Security', 'Low', 'resolved', 18, 'Caretaker', 1800, 13, 'Handset replaced.');
    tk('Common', 'Generator quarterly service', 'Other', 'Medium', 'resolved', 24, 'Generator contractor', 38000, 21, 'Oil and filters changed. Load test passed.');
    const base = { Security: [165000, 'Guarding company', 2], 'Staff wages': [142000, 'Caretaker and office', 28], Cleaning: [68000, 'Cleaning company', 3], 'Lift service': [54000, 'Lift contractor', 8], Generator: [47000, 'Fuel supplier', 11], 'Water supply': [72000, 'Water company', 14], Repairs: [39000, 'Various', 18], Garbage: [21000, 'Waste collector', 4] };
    months.forEach((m) => Object.entries(base).forEach(([category, [a, vendor, day]]) => {
      const date = m + '-' + pad(day); if (date > KR.today()) return;
      st.expenses.push({ id: 'EXP-' + (301 + st.expenses.length), date, category, vendor, amount: Math.round((a * (0.9 + rnd() * 0.25)) / 500) * 500, note: '' });
    }));
    return st;
  }

  /* ---------- store ---------- */
  const listeners = [];
  KR.onChange = (fn) => listeners.push(fn);
  const emit = () => listeners.forEach((f) => f());
  KR.save = () => { try { localStorage.setItem(KEY, JSON.stringify(KR.state)); } catch (e) { /* private mode: keep in memory */ } emit(); };
  KR.reset = () => { seed(); KR.save(); };
  addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { KR.state = JSON.parse(e.newValue); emit(); } }); // keeps two open tabs the same

  /* ---------- lookups ---------- */
  KR.unit = (id) => KR.state.units.find((u) => u.id === id);
  KR.tenant = (id) => KR.state.tenants.find((t) => t.id === id);
  KR.tenantOf = (unitId) => KR.state.tenants.find((t) => t.unitId === unitId && t.active);
  KR.invoice = (id) => KR.state.invoices.find((v) => v.id === id);
  KR.paymentsFor = (invoiceId) => KR.state.payments.filter((p) => p.invoiceId === invoiceId);
  KR.paid = (inv) => KR.paymentsFor(inv.id).reduce((a, p) => a + p.amount, 0);
  KR.balance = (inv) => Math.max(0, inv.total - KR.paid(inv));
  KR.daysLate = (inv) => (KR.balance(inv) > 0 ? Math.max(0, KR.daysBetween(inv.due, KR.today())) : 0);
  /** 'paid' | 'overdue' (past due date with a balance) | 'partial' | 'due' */
  KR.invoiceStatus = (inv) => { const b = KR.balance(inv); return b <= 0 ? 'paid' : KR.today() > inv.due ? 'overdue' : b < inv.total ? 'partial' : 'due'; };
  KR.openInvoices = (tenantId) => KR.state.invoices.filter((v) => (!tenantId || v.tenantId === tenantId) && KR.balance(v) > 0).sort((a, b) => a.due.localeCompare(b.due));
  KR.arrears = (tenantId) => KR.openInvoices(tenantId).reduce((a, v) => a + KR.balance(v), 0);
  /** worst open status for the unit, or 'vacant' */
  KR.unitStatus = (unitId) => { const t = KR.tenantOf(unitId); if (!t) return 'vacant'; const s = KR.openInvoices(t.id).map(KR.invoiceStatus); return ['overdue', 'partial', 'due'].find((x) => s.includes(x)) || 'paid'; };
  /** billing month totals: {billed, collected, outstanding, rate(0..1), invoices} (collected = money received against that month's invoices) */
  KR.monthStats = (m) => { const v = KR.state.invoices.filter((x) => x.month === m); const billed = v.reduce((a, x) => a + x.total, 0), outstanding = v.reduce((a, x) => a + KR.balance(x), 0); return { billed, outstanding, collected: billed - outstanding, rate: billed ? (billed - outstanding) / billed : 0, invoices: v }; };
  KR.months = () => [...new Set(KR.state.invoices.map((v) => v.month))].sort();

  /* ---------- actions (each one saves, except when quiet) ---------- */
  /** Idempotent: one invoice per let unit per month. Returns how many were created. */
  KR.generateInvoices = (m, quiet) => {
    const st = KR.state, S = st.settings; let n = 0;
    st.units.forEach((u) => {
      const t = st.tenants.find((x) => x.unitId === u.id && x.active);
      if (!t || t.leaseStart > m + '-01' || st.invoices.some((v) => v.unitId === u.id && v.month === m)) return;
      const lines = [{ label: 'Rent', amount: u.rent }];
      if (u.service > 0) lines.push({ label: 'Service charge', amount: u.service });
      st.invoices.push({ id: `INV-${m.slice(2).replace('-', '')}-${u.id}`, unitId: u.id, tenantId: t.id, month: m, issued: m + '-01', due: m + '-' + pad(S.dueDay), lines, total: lines.reduce((a, l) => a + l.amount, 0) }); n++;
    });
    if (!quiet) KR.save();
    return n;
  };
  /** Records money, then sends the WhatsApp receipt if that rule is on. Returns the payment. */
  KR.recordPayment = ({ invoiceId, amount, method = 'M-Pesa', ref }) => {
    const v = KR.invoice(invoiceId); amount = Math.min(Math.round(Number(amount)), KR.balance(v));
    if (!(amount > 0)) throw new Error('Enter an amount above zero.');
    const p = { id: 'RCT-' + (1001 + KR.state.payments.length), invoiceId, tenantId: v.tenantId, unitId: v.unitId, amount, method, ref: ref || KR.mpesaCode(), date: KR.now() };
    KR.state.payments.push(p);
    const rule = KR.state.rules.find((r) => r.id === 'receipt');
    if (rule.enabled) pushMsg(v, 'receipt', KR.fill(rule.template, v, { amount: KR.kes(amount), ref: p.ref }).replace('M-Pesa code', method === 'M-Pesa' ? 'M-Pesa code' : 'Reference'), true);
    KR.save(); return p;
  };
  KR.mpesaCode = () => 'T' + Array.from({ length: 9 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  KR.addLateFee = (invoiceId) => { const v = KR.invoice(invoiceId); if (v.lines.some((l) => l.label.startsWith('Late fee'))) return false; const f = Math.round(KR.balance(v) * KR.state.settings.lateFeePct / 100); v.lines.push({ label: `Late fee (${KR.state.settings.lateFeePct}%)`, amount: f }); v.total += f; KR.save(); return true; };
  function pushMsg(v, kind, body, auto) { const m = { id: 'M' + (KR.state.messages.length + 1), tenantId: v.tenantId, unitId: v.unitId, invoiceId: v.id, kind, body, at: KR.now(), status: 'delivered', auto }; KR.state.messages.push(m); return m; }
  /** Fill {placeholders} in a template for an invoice. */
  KR.fill = (tpl, v, extra = {}) => {
    const t = KR.tenant(v.tenantId), S = KR.state.settings;
    const d = { name: t.name, first_name: t.name.split(' ')[0], unit: v.unitId, building: S.building, month: KR.monthName(v.month), due_date: KR.date(v.due), balance: KR.kes(KR.balance(v)), days_late: KR.daysLate(v), pay_details: `M-Pesa Paybill ${S.paybill}, account number ${v.unitId}`, office_phone: S.phone, ...extra };
    return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in d ? d[k] : m));
  };
  /** The most suitable rule for this invoice today. */
  KR.bestRule = (v) => { const d = KR.daysBetween(v.due, KR.today()), r = KR.state.rules.filter((x) => x.offset !== null && x.enabled); return r.filter((x) => x.offset <= d).pop() || KR.state.rules[0]; };
  /** Send one WhatsApp reminder (simulated delivery). Returns the message. */
  KR.sendReminder = (invoiceId, ruleId, body) => { const v = KR.invoice(invoiceId), r = ruleId ? KR.state.rules.find((x) => x.id === ruleId) : KR.bestRule(v); const m = pushMsg(v, r.id, body || KR.fill(r.template, v), false); KR.save(); return m; };
  /** Automatic reminders waiting to go: [{invoice, rule}] , latest rule reached per unpaid invoice and not sent yet. */
  KR.reminderQueue = () => KR.openInvoices().map((v) => { const d = KR.daysBetween(v.due, KR.today()); const rule = KR.state.rules.filter((r) => r.enabled && r.offset !== null && r.offset <= d).pop(); return rule && !KR.state.messages.some((m) => m.invoiceId === v.id && m.kind === rule.id) ? { invoice: v, rule } : null; }).filter(Boolean);
  KR.sendQueue = () => { const q = KR.reminderQueue(); q.forEach(({ invoice, rule }) => pushMsg(invoice, rule.id, KR.fill(rule.template, invoice), true)); KR.save(); return q.length; };
  /** The two sample tenants that carry the office's own number, so messages can be tried on a real phone. */
  KR.TEST_UNITS = ['1A', '1B'];
  KR.setTestPhone = (phone) => { KR.state.settings.testPhone = phone; KR.TEST_UNITS.forEach((u, i) => { const t = KR.tenantOf(u); if (t) t.phone = phone || `0700 000 10${i + 1}`; }); };
  const msisdn = (p) => p.replace(/\D/g, '').replace(/^0/, '254');
  /** Opens real WhatsApp with the text ready. Other sample numbers are never filled in: WhatsApp asks who to send to. */
  KR.waLink = (text, tenant) => { const p = KR.state.settings.testPhone; return `https://wa.me/${p && msisdn(tenant.phone) === msisdn(p) ? msisdn(p) : ''}?text=${encodeURIComponent(text)}`; };
  /** The office asks for the money: a prompt goes to the tenant's phone (simulated), then the payment records itself. */
  KR.requestPayment = (invoiceId) => {
    const v = KR.invoice(invoiceId), t = KR.tenant(v.tenantId), bal = KR.balance(v), max = Math.min(bal, 250000);
    const m = KR.modal({ title: 'Request M-Pesa payment', body: `<form novalidate><p class="muted">Unit ${KR.esc(v.unitId)}, ${KR.esc(t.name)}, ${KR.monthName(v.month)}. Balance ${KR.kes(bal)}.</p><br>
      <div class="field"><label for="mp-amount">Amount (KES)</label><input id="mp-amount" type="number" min="1" max="${max}" step="1" value="${max}"></div>
      <div class="field"><label for="mp-phone">M-Pesa phone number</label><input id="mp-phone" type="tel" value="${KR.esc(t.phone)}"></div>
      <p class="error" role="alert"></p><p class="small muted">Demo: no real prompt is sent and no money moves.</p>
      <div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn mpesa">Send prompt</button></div></form>` });
    const f = m.el.querySelector('form'), q = (x) => f.querySelector(x);
    f.onsubmit = (e) => {
      e.preventDefault();
      const amount = Number(q('#mp-amount').value), phone = msisdn(q('#mp-phone').value);
      const bad = !Number.isInteger(amount) || amount < 1 || amount > max ? `Enter a whole amount from 1 to ${KR.kes(max)}.` : !/^\d{10,15}$/.test(phone) ? 'Enter a phone number.' : '';
      q('.error').textContent = bad; if (bad) return;
      m.el.innerHTML = `<div class="empty" role="status"><h3>Waiting for the tenant to approve</h3><p>${KR.kes(amount)} requested from ${KR.esc(t.name)}.</p></div>`;
      setTimeout(() => {
        if (!m.el.isConnected) return; // closed: treated as cancelled
        const p = KR.recordPayment({ invoiceId, amount, method: 'M-Pesa' });
        m.el.innerHTML = `<dl class="dl"><dt>Received</dt><dd>${KR.kes(p.amount)}</dd><dt>M-Pesa code</dt><dd>${KR.esc(p.ref)}</dd><dt>Balance left</dt><dd>${KR.kes(KR.balance(KR.invoice(invoiceId)))}</dd></dl><br><p class="small muted">The receipt was added to the WhatsApp conversation.</p><div class="actions"><button class="btn primary" data-close>Done</button></div>`;
        KR.toast('M-Pesa payment received');
      }, 2000);
    };
  };
  KR.nextId = (prefix, list) => prefix + (Math.max(0, ...list.map((x) => Number(x.id.replace(/\D/g, '')) || 0)) + 1);
  KR.csv = (filename, rows) => { const t = rows.map((r) => r.map((c) => { c = String(c ?? ''); if (/^[=+\-@]/.test(c) && isNaN(c)) c = "'" + c; return `"${c.replace(/"/g, '""')}"`; }).join(',')).join('\r\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + t], { type: 'text/csv' })); a.download = filename; a.click(); };

  /* ---------- shared UI ---------- */
  const P = {
    home: '<path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/>', building: '<path d="M5 21V3h14v18M3 21h18"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>', people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-4 3-6 6.5-6s5.9 2 6.5 6M16 5a3.5 3.5 0 010 6.5M18 14.5c2 .8 3.2 2.7 3.5 5.5"/>',
    invoice: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>', cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9.5v5M17.5 9.5v5"/>', chat: '<path d="M4 20l1.3-4A8 8 0 1112 20a8 8 0 01-4-1z"/><path d="M8.5 11h7M8.5 14h4"/>',
    tool: '<path d="M14.5 6.5a4 4 0 015-3l-2.5 2.5 1 2 2 1L22 6.5a4 4 0 01-5.5 5L8 20a2.1 2.1 0 01-3-3l8.5-8.5"/>', drop: '<path d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 01-13 0C5.5 10 12 3 12 3z"/>', chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>', check: '<path d="M4 12.5l5 5L20 6.5"/>', close: '<path d="M5 5l14 14M19 5L5 19"/>', plus: '<path d="M12 5v14M5 12h14"/>', phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>', download: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>', send: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>', print: '<path d="M7 9V3h10v6M7 17H4V9h16v8h-3"/><path d="M7 14h10v7H7z"/>',
  };
  KR.icon = (n, size = 20) => `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
  KR.badge = (status, label) => `<span class="badge ${KR.esc(status)}">${KR.esc(label || KR.STATUS[status] || KR.TICKET_STATUS[status] || status)}</span>`;
  KR.toast = (msg, kind = 'ok') => { let h = document.getElementById('toasts'); if (!h) { h = document.createElement('div'); h.id = 'toasts'; h.setAttribute('role', 'status'); document.body.append(h); } const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = msg; h.append(d); setTimeout(() => d.remove(), 4200); };
  /** KR.modal({title, body: htmlString, wide}) -> {el (body element), close()}. Esc and backdrop close it. onClose optional. */
  KR.modal = ({ title, body, wide, onClose }) => {
    const d = document.createElement('dialog'); d.className = 'modal' + (wide ? ' wide' : '');
    d.innerHTML = `<header><h2>${KR.esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">${KR.icon('close')}</button></header><div class="modal-body">${body}</div>`;
    document.body.append(d); d.showModal();
    d.addEventListener('mousedown', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => { d.remove(); onClose && onClose(); });
    return { el: d.querySelector('.modal-body'), close: () => d.close() };
  };
  /** The signature picture: 14 floors, flat widths follow bedrooms, one window per bedroom. onSelect(unitId). */
  KR.building = (el, { onSelect, selected, filter } = {}) => {
    let h = '<div class="tower"><div class="tower-roof" aria-hidden="true"><i></i><i></i></div>';
    for (let f = KR.FLOORS; f >= 1; f--) {
      h += `<div class="tower-row"><span class="tower-floor">${f}</span>`;
      for (const t of 'ABC') {
        const id = f + t, u = KR.unit(id), s = KR.unitStatus(id), ten = KR.tenantOf(id), dim = filter && !filter(u, s);
        const tip = `${id}, ${u.beds} bedroom, ${KR.STATUS[s]}${ten ? ', ' + ten.name : ''}`;
        h += `<button class="flat ${s}${selected === id ? ' sel' : ''}${dim ? ' dim' : ''}" style="flex-grow:${u.beds}" data-unit="${id}" title="${KR.esc(tip)}" aria-label="${KR.esc(tip)}"><b>${id}</b><span class="win">${'<i></i>'.repeat(u.beds)}</span></button>`;
      }
      h += '</div>';
    }
    el.innerHTML = h + '<div class="tower-base" aria-hidden="true"><span></span></div></div>';
    el.onclick = (e) => { const b = e.target.closest('.flat'); if (b && onSelect) onSelect(b.dataset.unit); };
  };
  KR.legend = () => { const c = {}; KR.state.units.forEach((u) => { const s = KR.unitStatus(u.id); c[s] = (c[s] || 0) + 1; }); return '<div class="legend">' + Object.keys(KR.STATUS).filter((s) => c[s]).map((s) => `<span><i class="dot ${s}"></i>${KR.STATUS[s]} <b>${c[s]}</b></span>`).join('') + '</div>'; };
  /** Column chart with legend, hover tooltip and a table view. series: [{name, color, values}] */
  KR.columnChart = (el, { labels, series, format = KR.kes, label = 'Chart' }) => {
    const max0 = Math.max(1, ...series.flatMap((s) => s.values)), mag = 10 ** Math.floor(Math.log10(max0)), step = [0.25, 0.5, 1, 2, 2.5].map((k) => k * mag).find((k) => max0 / k <= 4.5) || mag * 5, max = Math.ceil(max0 / step) * step;
    el.classList.add('chart');
    el.innerHTML = (series.length > 1 ? `<div class="legend">${series.map((s) => `<span><i class="dot" style="background:${s.color}"></i>${KR.esc(s.name)}</span>`).join('')}</div>` : '') + `<div class="chart-plot"></div><div class="chart-tip" hidden></div><details><summary>Show as table</summary><div class="table-wrap"><table class="table"><thead><tr><th>Month</th>${series.map((s) => `<th class="num">${KR.esc(s.name)}</th>`).join('')}</tr></thead><tbody>${labels.map((l, i) => `<tr><td>${KR.esc(l)}</td>${series.map((s) => `<td class="num">${format(s.values[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
    const plot = el.querySelector('.chart-plot'), tip = el.querySelector('.chart-tip');
    const draw = () => {
      const W = Math.max(260, plot.clientWidth), H = 230, L = 46, B = 26, T = 10, iw = W - L - 4, ih = H - B - T, band = iw / labels.length, bw = Math.min(22, (band * 0.62) / series.length), y = (v) => T + ih - (v / max) * ih;
      let g = ''; for (let v = 0; v <= max + 1e-6; v += step) g += `<line x1="${L}" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v >= 1e6 ? +(v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? +(v / 1e3).toFixed(1) + 'K' : v}</text>`;
      labels.forEach((l, i) => {
        const cx = L + band * (i + 0.5), x0 = cx - (bw * series.length + 2 * (series.length - 1)) / 2;
        series.forEach((s, k) => { const x = x0 + k * (bw + 2), v = s.values[i], yy = y(v), r = Math.min(4, T + ih - yy); if (v > 0) g += `<path fill="${s.color}" d="M${x} ${T + ih}V${yy + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${T + ih}z"/>`; });
        g += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${KR.esc(l)}</text><rect class="hit" data-i="${i}" x="${L + band * i}" y="${T}" width="${band}" height="${ih + B}"/>`;
      });
      plot.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${KR.esc(label)}">${g}</svg>`;
    };
    plot.onmousemove = (e) => { const i = e.target.dataset && e.target.dataset.i; if (i === undefined) { tip.hidden = true; return; } tip.hidden = false; tip.innerHTML = `<b>${KR.esc(labels[i])}</b>` + series.map((s) => `<div><i class="dot" style="background:${s.color}"></i>${KR.esc(s.name)} <strong>${format(s.values[i])}</strong></div>`).join(''); const r = el.getBoundingClientRect(); tip.style.left = Math.min(e.clientX - r.left + 12, r.width - tip.offsetWidth - 4) + 'px'; tip.style.top = e.clientY - r.top - 20 + 'px'; };
    plot.onmouseleave = () => { tip.hidden = true; };
    draw(); new ResizeObserver(draw).observe(plot);
  };
  /** WhatsApp phone mock-up. messages: state.messages rows. */
  KR.waPhone = (messages, title = KR.state.settings.building) => {
    const body = messages.map((m) => {
      const txt = KR.esc(m.body).replace(/\n/g, '<br>');
      return `<div class="wa-day">${KR.dayMonth(m.at)}</div><div class="wa-msg">${txt}<small>${KR.time(m.at)}</small></div>`;
    }).join('');
    return `<div class="phone"><div class="phone-screen wa"><div class="wa-head"><span class="wa-avatar">${KR.esc(title[0])}</span><div><b>${KR.esc(title)}</b><small>Business account</small></div></div><div class="wa-body">${body || '<div class="wa-day">No messages yet</div>'}</div><div class="wa-input"><span>Message</span></div></div></div>`;
  };

  /* ---------- router for app.html ---------- */
  /** KR.view('tenants', {title, render(el, param)}). Route: #/tenants/param. render runs again after every KR.save(). */
  KR.view = (id, def) => { KR.views[id] = def; };
  KR.go = (path) => { location.hash = '#/' + path; };
  KR.nav = [['dashboard', 'Dashboard', 'home'], ['building', 'Building', 'building'], ['tenants', 'Tenants', 'people'], ['invoices', 'Rent & invoices', 'invoice'], ['payments', 'Payments', 'cash'], ['reminders', 'WhatsApp reminders', 'chat'], ['maintenance', 'Maintenance', 'tool'], ['reports', 'Reports', 'chart'], ['settings', 'Settings', 'gear']];

  /* ---------- boot ---------- */
  try { KR.state = JSON.parse(localStorage.getItem(KEY)); } catch (e) { KR.state = null; }
  if (!KR.state || KR.state.version !== 1) KR.reset();
  else if (KR.generateInvoices(KR.month(), true)) KR.save(); // billing runs itself on the 1st
})();

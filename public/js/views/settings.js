/* Settings and the going-live checklist. */
(function () {
  'use strict';
  let draft = {}; // unsaved edits, kept across re-renders
  addEventListener('hashchange', () => { if (!location.hash.startsWith('#/settings')) draft = {}; });
  const digits = (s) => s.replace(/\D/g, '');
  const num = (v, min, max) => v !== '' && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max;
  const FIELDS = [
    ['building', 'Building name', { full: true, check: (v) => !!v || 'Enter the building name.' }],
    ['address', 'Address', { full: true, check: (v) => !!v || 'Enter the address.' }],
    ['manager', 'Manager', { check: (v) => !!v || 'Enter the manager name.' }],
    ['phone', 'Office phone', { type: 'tel', check: (v) => (digits(v).length >= 9 && digits(v).length <= 15) || 'Enter a phone number with 9 to 15 digits.' }],
    ['paybill', 'M-Pesa Paybill number', { mode: 'numeric', check: (v) => /^\d{5,7}$/.test(v) || 'A Paybill number has 5 to 7 digits.' }],
    ['dueDay', 'Rent due day', { mode: 'numeric', help: 'Day of the month, 1 to 28. Applies to new invoices.', check: (v) => (num(v, 1, 28) && Number.isInteger(Number(v))) || 'Choose a whole day from 1 to 28.' }],
    ['lateFeePct', 'Late fee (%)', { mode: 'decimal', help: 'Share of the unpaid balance.', check: (v) => num(v, 0, 100) || 'Enter a number from 0 to 100.' }],
    ['testPhone', 'Your WhatsApp number (optional)', { full: true, type: 'tel', help: 'Given to two sample tenants, units 1A and 1B, so "Open in WhatsApp" sends their reminders to your phone. Start with the country code, or 0 for a Kenyan number.', check: (v) => !v || (/^\+?[\d\s-]+$/.test(v) && digits(v).length >= 9 && digits(v).length <= 15) || 'Enter 9 to 15 digits, or leave it empty.' }],
  ];
  const LIVE = [
    ['M-Pesa Daraja', 'Your Paybill, STK push so tenants approve payment on their phone, and a callback URL that records each payment.'],
    ['WhatsApp Business Platform', 'A verified business account and approved message templates for reminders and receipts.'],
    ['Server, database and logins', 'Somewhere to keep records safely, run reminders each day and control who can sign in.'],
    ['Import tenants', 'Real names, phone numbers, leases and opening balances.'],
  ];

  KR.view('settings', { title: 'Settings', render(el) {
    const S = KR.state.settings;
    el.innerHTML = `<div class="page-head"><div><h1>Settings</h1><p>These details appear on invoices and messages.</p></div></div>
      <div class="set-layout"><form class="card" novalidate><div class="form-grid">${FIELDS.map(([k, label, o]) => `<div class="field${o.full ? ' full' : ''}"><label for="set-${k}">${label}</label><input id="set-${k}" name="${k}" type="${o.type || 'text'}"${o.mode ? ` inputmode="${o.mode}"` : ''} value="${KR.esc(draft[k] ?? S[k])}">${o.help ? `<small>${KR.esc(o.help)}</small>` : ''}<span class="error" data-err="${k}"></span></div>`).join('')}</div>
      <div class="actions"><button class="btn primary">Save settings</button></div></form>
      <section class="card"><header><h2>Going live</h2></header><p class="muted">This demo runs in your browser only. To collect real rent you need:</p><ol class="set-live">${LIVE.map(([t, d]) => `<li><b>${t}</b><p class="muted small">${d}</p></li>`).join('')}</ol></section></div>`;
    const f = el.querySelector('form');
    f.oninput = (e) => { draft[e.target.name] = e.target.value; };
    f.onsubmit = (e) => {
      e.preventDefault();
      const out = {}; let first = null;
      FIELDS.forEach(([k, , o]) => {
        const input = f.elements[k], v = input.value.trim(), ok = o.check(v), msg = ok === true ? '' : ok;
        f.querySelector(`[data-err="${k}"]`).textContent = msg; input.setAttribute('aria-invalid', !!msg);
        if (msg && !first) first = input;
        out[k] = ['dueDay', 'lateFeePct'].includes(k) ? Number(v) : v;
      });
      if (first) { first.focus(); return; }
      draft = {}; Object.assign(KR.state.settings, out); KR.setTestPhone(out.testPhone); KR.save(); KR.toast('Settings saved');
    };
  } });
})();

/* Sidebar, search and routing for app.html */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), view = $('view');
  $('menu').innerHTML = KR.icon('menu'); $('search-icon').innerHTML = KR.icon('search', 18);
  $('top-date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  let last = '';
  function render() {
    const [id = 'dashboard', param] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    const key = id in KR.views ? id : 'dashboard', def = KR.views[key];
    $('brand-name').textContent = KR.state.settings.building;
    const queue = KR.reminderQueue().length, jobs = KR.state.tickets.filter((t) => t.status === 'new').length, count = { reminders: queue, maintenance: jobs };
    $('nav').innerHTML = KR.nav.map(([k, l, i]) => `<a href="#/${k}"${k === key ? ' aria-current="page"' : ''}>${KR.icon(i)}<span>${l}</span>${count[k] ? `<em>${count[k]}</em>` : ''}</a>`).join('');
    document.title = `${def.title} | ${KR.state.settings.building}`;
    const y = scrollY, el = document.createElement('div'); el.className = 'view view-' + key;
    view.replaceChildren(el); def.render(el, param);
    if (last === location.hash) scrollTo(0, y); else scrollTo(0, 0);
    last = location.hash;
  }
  const closeMenu = () => document.body.classList.remove('menu-open');
  $('menu').onclick = () => document.body.classList.add('menu-open'); $('shade').onclick = closeMenu;
  addEventListener('hashchange', () => { closeMenu(); render(); }); KR.onChange(render);
  $('reset').onclick = () => { const m = KR.modal({ title: 'Reset demo data?', body: '<p>This puts back the original sample tenants, invoices and messages. Anything you added is removed.</p><div class="actions"><button class="btn" data-close>Keep my changes</button><button class="btn danger" id="do-reset">Reset data</button></div>' }); m.el.querySelector('#do-reset').onclick = () => { m.close(); KR.reset(); KR.toast('Demo data reset'); }; };
  const q = $('q'), out = $('q-results');
  q.oninput = () => {
    const s = q.value.trim().toLowerCase(); if (!s) { out.hidden = true; return; }
    const hits = KR.state.units.map((u) => ({ u, t: KR.tenantOf(u.id) })).filter(({ u, t }) => u.id.toLowerCase().startsWith(s) || (t && (t.name.toLowerCase().includes(s) || t.phone.replace(/\s/g, '').includes(s.replace(/\s/g, ''))))).slice(0, 7);
    out.innerHTML = hits.map(({ u, t }) => `<a href="#/${t ? 'tenants/' + t.id : 'building/' + u.id}"><b>${u.id}</b><span>${KR.esc(t ? t.name : 'Vacant')}</span>${KR.badge(KR.unitStatus(u.id))}</a>`).join('') || '<p>No unit or tenant matches.</p>'; out.hidden = false;
  };
  q.onkeydown = (e) => { if (e.key === 'Enter') { const a = out.querySelector('a'); if (a) a.click(); } if (e.key === 'Escape') out.hidden = true; };
  out.onclick = () => { q.value = ''; out.hidden = true; }; document.addEventListener('click', (e) => { if (!e.target.closest('.search')) out.hidden = true; });
  render();
})();

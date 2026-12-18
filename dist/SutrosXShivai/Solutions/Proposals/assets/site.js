(() => {
  // Mobile menu
  const btn = document.querySelector('.menu');
  const nav = document.getElementById('nav');
  if (btn && nav) {
    const set = (open) => { nav.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
    btn.addEventListener('click', () => set(!nav.classList.contains('open')));
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
    document.addEventListener('click', (e) => { if (!e.target.closest('.site-header')) set(false); });
  }

  // Label table cells for the stacked mobile layout
  for (const t of document.querySelectorAll('table.stack')) {
    const heads = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    for (const tr of t.querySelectorAll('tbody tr')) [...tr.children].forEach((td, i) => { td.dataset.l = heads[i] || ''; });
  }

  // Highlight the section bar link for the section in view
  const bar = document.querySelector('.subnav .wrap');
  const links = bar ? [...bar.querySelectorAll('a')] : [];
  if (links.length && 'IntersectionObserver' in window) {
    const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const a = byId.get(e.target.id);
        if (!a) continue;
        links.forEach((l) => l.classList.toggle('on', l === a));
        bar.scrollTo({ left: a.offsetLeft - 24, behavior: 'smooth' });
      }
    }, { rootMargin: '-40% 0px -55% 0px' });
    byId.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }

  // Copy buttons
  for (const b of document.querySelectorAll('button[data-copy]')) {
    b.addEventListener('click', async () => {
      const src = document.getElementById(b.dataset.copy);
      if (!src) return;
      try {
        await navigator.clipboard.writeText(src.textContent);
        const old = b.textContent; b.textContent = 'Copied';
        setTimeout(() => { b.textContent = old; }, 1500);
      } catch (e) { /* clipboard unavailable */ }
    });
  }

  // Use-case filter
  const filters = document.querySelectorAll('[data-filter]');
  filters.forEach((f) => f.addEventListener('click', () => {
    const v = f.dataset.filter;
    filters.forEach((x) => x.setAttribute('aria-pressed', String(x === f)));
    document.querySelectorAll('[data-group]').forEach((g) => { g.hidden = v !== 'all' && g.dataset.group !== v; });
  }));
})();

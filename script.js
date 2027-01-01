function toggleTheme(){
  const isLight = document.documentElement.classList.toggle('light');
  // The button names the theme it switches to.
  document.getElementById('themeToggle').textContent = isLight ? 'Dark' : 'Light';
  try { localStorage.setItem('theme', isLight ? 'light' : 'dark'); } catch(e) {}
}
// The pages' security policy blocks code inside the HTML, so the buttons and pictures are wired up here.
(function(){
  const theme = document.getElementById('themeToggle');
  if (theme) theme.addEventListener('click', toggleTheme);
  const print = document.getElementById('printPage');
  if (print) print.addEventListener('click', () => window.print());
  // A picture that can't be loaded makes room for the initials next to it.
  document.querySelectorAll('img[data-fallback]').forEach(img => {
    const swap = () => { img.style.display = 'none'; img.nextElementSibling.style.display = 'flex'; };
    if (img.complete && !img.naturalWidth) swap(); else img.addEventListener('error', swap);
  });
})();
document.addEventListener('DOMContentLoaded', () => {
  if (document.documentElement.classList.contains('light')) {
    const btn = document.getElementById('themeToggle');
    if (btn) btn.textContent = 'Dark';
  }
});
/* Project filters.
   These buttons used to only move the .active class around, so they looked
   clickable and did nothing. Each .project-card carries a data-category and
   each button a data-filter; "all" shows everything. Counts are derived from
   the cards actually present rather than hard-coded, so they can't drift out
   of sync with the grid when the sync workflow appends a new card. */
(function(){
  const buttons = document.querySelectorAll('.filter-btn[data-filter]');
  const cards = document.querySelectorAll('.project-card[data-category]');
  if (!buttons.length || !cards.length) return;

  const search = document.getElementById('projectSearch');
  const noMatch = document.getElementById('noMatch');
  let current = 'all';

  // Both the filter and the search box decide what shows.
  function apply() {
    const words = (search ? search.value : '').toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    cards.forEach(card => {
      const text = card.textContent.toLowerCase();
      const show = (current === 'all' || card.dataset.category === current) && words.every(w => text.includes(w));
      card.hidden = !show;
      if (show) shown++;
    });
    if (noMatch) noMatch.hidden = shown > 0;
  }

  function choose(filter) {
    current = filter;
    buttons.forEach(b => {
      const on = b.dataset.filter === filter;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    apply();
  }

  buttons.forEach(btn => {
    const filter = btn.dataset.filter;
    const countEl = btn.querySelector('.filter-count');
    if (countEl) {
      countEl.textContent = filter === 'all'
        ? cards.length
        : Array.from(cards).filter(c => c.dataset.category === filter).length;
    }

    btn.addEventListener('click', () => {
      choose(filter);
      // Keep the choice in the address so a filtered view can be linked.
      try { history.replaceState(null, '', filter === 'all' ? location.pathname : '#' + filter); } catch(e) {}
    });
  });

  if (search) {
    search.hidden = false; // useless without JavaScript, so it starts hidden
    search.addEventListener('input', apply);
  }

  // Hide any filter with nothing behind it, so you can't land on an empty grid.
  buttons.forEach(btn => {
    const filter = btn.dataset.filter;
    if (filter === 'all') return;
    const n = Array.from(cards).filter(c => c.dataset.category === filter).length;
    if (n === 0) btn.hidden = true;
  });

  // A card can be linked as #repo-<name>, the same as in the 3D version.
  cards.forEach(card => {
    const link = card.querySelector('a[href^="https://github.com/codemastervy/"]');
    if (link) card.id = 'repo-' + link.getAttribute('href').split('/').pop();
  });
  const wanted = location.hash.slice(1);
  const card = wanted.startsWith('repo-') && document.getElementById(wanted);
  if (card) requestAnimationFrame(() => card.scrollIntoView({ block: 'center' }));
  if (Array.from(buttons).some(b => b.dataset.filter === wanted && !b.hidden)) choose(wanted);
  else apply(); // the browser may have restored text in the search box
})();
/* Copy the address from the page's own mail link (only where the browser allows it). */
(function(){
  const btn = document.getElementById('copyEmail');
  const link = document.querySelector('main a[href^="mailto:"]');
  if (!btn || !link || !navigator.clipboard) return;
  const address = link.getAttribute('href').slice('mailto:'.length);
  btn.hidden = false;
  btn.addEventListener('click', () => {
    navigator.clipboard.writeText(address).then(
      () => { btn.textContent = 'Copied'; },
      () => { btn.textContent = 'Could not copy'; });
    setTimeout(() => { btn.textContent = 'Copy address'; }, 2000);
  });
})();
/* The time in New Zealand, wherever the visitor is, with the right name for daylight time. */
const NZ = { timeZone: 'Pacific/Auckland', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' };
function nzZone(now){
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Pacific/Auckland', hour: '2-digit', hourCycle: 'h23' }).format(now));
  return (hour - now.getUTCHours() + 24) % 24 === 13 ? 'NZDT' : 'NZST';
}
function tick(){
  const now = new Date();
  const el = document.getElementById('clock');
  if (el) el.textContent = now.toLocaleTimeString('en-NZ', NZ) + ' ' + nzZone(now);
}
tick(); setInterval(tick,1000);
/* Changing version keeps your place on the page, such as a filter or a video. */
(function(){
  document.querySelectorAll('a[data-version]').forEach(a => a.addEventListener('click', () => {
    if (!/index/.test(a.pathname)) a.hash = location.hash;
  }));
})();

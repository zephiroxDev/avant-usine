import { h, icon, clock } from '../core/dom.js?v=202701012200';
import { on } from '../core/bus.js?v=202701012200';
import * as albums from '../core/albums.js?v=202701012200';
import { albumCard, still } from '../ui/album.js?v=202701012200';

const FILTERS = [['tout', 'Tout', () => true], ['albums', 'Albums', (a) => a.type === 'album' || a.type === 'live'], ['gratuits', 'Albums gratuits', (a) => a.type === 'tape'], ['net-tapes', 'Net tapes', (a) => a.type === 'old'], ['collectifs', 'Collectifs', (a) => a.type === 'collab']];

export default function albumsPage(page) {
  let filter = 'tout', oldest = false;
  const tabs = h('div.tablist', { role: 'tablist', 'aria-label': 'Type de disque' }, FILTERS.map(([id, label]) => h('button.chip', { type: 'button', role: 'tab', dataset: { id }, 'aria-selected': String(id === 'tout'), text: label, onclick: () => { filter = id; paint(); } })));
  const order = h('button.btn.btn-line.btn-sm', { type: 'button', onclick: () => { oldest = !oldest; paint(); } });
  const grid = h('div.grid-vol');
  const lede = h('p.lede');
  // La recherche des albums officiels reste ici (demande d'Iloan, 26 décembre 2026) : ni sur l'Accueil, ni dans la recherche générale.
  const input = h('input.input', { type: 'search', placeholder: 'Album, titre, invité…', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', 'aria-label': 'Rechercher dans les albums officiels' });
  const clear = h('button.icon-btn.clear', { type: 'button', 'aria-label': 'Effacer la recherche', hidden: true, onclick: () => { input.value = ''; find(); input.focus(); } }, icon('close'));
  const found = h('div', { role: 'status', 'aria-live': 'polite' });
  const bar = h('div.shelf-bar', tabs, order);
  let timer = 0;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(find, 120); });
  page.append(
    h('header.wrap.page-head', h('h1.title', { text: 'Les albums officiels' }),
      lede, h('div.search-field', icon('search'), input, clear)),
    h('section.wrap', { 'aria-label': 'Albums officiels' }, bar, found, grid));
  paint();
  albums.loadCovers();
  return on('album-covers', () => { paint(); if (input.value.trim()) find(); });

  function find() {
    const q = input.value.trim(), rows = q ? albums.searchAlbums(q) : [];
    clear.hidden = !q; bar.hidden = grid.hidden = !!q;
    found.replaceChildren(...(!q ? [] : rows.length ? [h('div.tracks', rows.map(discRow))] : [h('p.empty', { text: 'Rien ne correspond à « ' + q + ' » dans les albums officiels.' })]));
  }

  function paint() {
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.id === filter)); // boutons gardés : la bulle glisse de l'un à l'autre
    order.textContent = oldest ? 'Du plus ancien au plus récent' : 'Du plus récent au plus ancien';
    const list = albums.all(), dated = list.filter((a) => a.date && !a.soon);
    lede.replaceChildren(h('span', { text: 'De « ' + dated[dated.length - 1].title + ' » à « ' + dated[0].title + ' » : ' + list.length + ' disques, avec leurs titres et leurs invités.' }));
    const rows = list.filter(FILTERS.find((x) => x[0] === filter)[2]);
    grid.replaceChildren(...(oldest ? [...rows].reverse() : rows).map(albumCard));
  }
}

const discRow = ({ a, i, t }) => h('a.trk.trk-album', { href: '#/album/' + a.slug + (i < 0 ? '' : '?titre=' + i) }, Object.assign(still(a), { className: 'trk-cover' }),
  h('span.trk-main', h('span.trk-title', { text: t ? t[0] : a.title }), h('span.trk-sub', { text: t ? a.title + ' · ' + albums.year(a) + (t[2] ? ' · ' + albums.guests(a, t) : '') : [...new Set([albums.KIND[a.type], albums.year(a), albums.countText(a)])].filter(Boolean).join(' · ') })),
  h('span.trk-time', { text: t ? clock(t[1]) : '' }));

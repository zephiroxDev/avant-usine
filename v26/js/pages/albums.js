import { h } from '../core/dom.js?v=202612260115';
import { on } from '../core/bus.js?v=202612260115';
import * as albums from '../core/albums.js?v=202612260115';
import { albumCard } from '../ui/album.js?v=202612260115';

const FILTERS = [['tout', 'Tout', () => true], ['albums', 'Albums', (a) => a.type === 'album' || a.type === 'live'], ['net-tapes', 'Net tapes', (a) => a.type === 'tape'], ['collectifs', 'Collectifs', (a) => a.type === 'collab'], ['ancienne', 'À l’ancienne', (a) => a.type === 'old']];

export default function albumsPage(page) {
  let filter = 'tout', oldest = false;
  const tabs = h('div.tablist', { role: 'tablist', 'aria-label': 'Type de disque' }, FILTERS.map(([id, label]) => h('button.chip', { type: 'button', role: 'tab', dataset: { id }, 'aria-selected': String(id === 'tout'), text: label, onclick: () => { filter = id; paint(); } })));
  const order = h('button.btn.btn-line.btn-sm', { type: 'button', onclick: () => { oldest = !oldest; paint(); } });
  const grid = h('div.grid-vol');
  const lede = h('p.lede');
  page.append(
    h('header.wrap.page-head', h('h1.title', { text: 'Les albums officiels' }),
      lede),
    h('section.wrap', { 'aria-label': 'Albums officiels' }, h('div.shelf-bar', tabs, order), grid));
  paint();
  albums.loadCovers();
  return on('album-covers', paint);

  function paint() {
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.id === filter)); // boutons gardés : la bulle glisse de l'un à l'autre
    order.textContent = oldest ? 'Du plus ancien au plus récent' : 'Du plus récent au plus ancien';
    const list = albums.all(), dated = list.filter((a) => a.date && !a.soon);
    lede.replaceChildren(h('span', { text: 'De « ' + dated[dated.length - 1].title + ' » à « ' + dated[0].title + ' » : ' + list.length + ' disques, avec leurs titres et leurs invités. Touche un titre pour écouter son extrait Deezer.' }));
    const rows = list.filter(FILTERS.find((x) => x[0] === filter)[2]);
    grid.replaceChildren(...(oldest ? [...rows].reverse() : rows).map(albumCard));
  }
}

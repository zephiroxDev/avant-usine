import { h, icon } from '../core/dom.js?v=202612241600';
import { on } from '../core/bus.js?v=202612241600';
import * as albums from '../core/albums.js?v=202612241600';
import { albumCard, shelfTabs } from '../ui/album.js?v=202612241600';

const FILTERS = [['tout', 'Tout', () => true], ['albums', 'Albums', (a) => a.type !== 'tape'], ['net-tapes', 'Net tapes', (a) => a.type === 'tape']];

export default function albumsPage(page) {
  let filter = 'tout', oldest = false;
  const tabs = h('div.tablist', { role: 'tablist', 'aria-label': 'Type de disque' });
  const order = h('button.btn.btn-line.btn-sm', { type: 'button', onclick: () => { oldest = !oldest; paint(); } });
  const grid = h('div.grid-vol');
  const list = albums.all();
  page.append(
    h('header.wrap.page-head', h('h1.title', { text: 'Les albums officiels' }),
      h('p.lede', { text: 'De « ' + list[list.length - 1].title + ' » à « ' + list[0].title + ' » : ' + list.length + ' disques, avec leurs titres, leurs dates et leurs invités.' }),
      h('p.locked-note', icon('lock'), h('span', { text: albums.LOCKED }))),
    shelfTabs('albums'),
    h('section.wrap', { 'aria-label': 'Albums officiels' }, h('div.shelf-bar', tabs, order), grid));
  paint();
  albums.loadCovers();
  return on('album-covers', paint);

  function paint() {
    tabs.replaceChildren(...FILTERS.map(([id, label]) => h('button.chip', { type: 'button', role: 'tab', 'aria-selected': String(id === filter), text: label, onclick: () => { filter = id; paint(); } })));
    order.textContent = oldest ? 'Du plus ancien au plus récent' : 'Du plus récent au plus ancien';
    const rows = list.filter(FILTERS.find((x) => x[0] === filter)[2]);
    grid.replaceChildren(...(oldest ? [...rows].reverse() : rows).map(albumCard));
  }
}

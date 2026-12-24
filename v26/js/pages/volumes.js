import { h } from '../core/dom.js?v=202612241713';
import * as cat from '../core/catalog.js?v=202612241713';

import { shelfTabs } from '../ui/album.js?v=202612241713';

export default function volumes(page) {
  const ready = cat.available();
  const soon = cat.upcoming();
  page.append(
    h('header.wrap.page-head',
      h('h1.title', { text: 'Les volumes' }),
      h('p.lede', { text: `${ready.length} volumes disponibles, ${cat.countText(cat.trackCount())}. D’autres arrivent.` })),
    shelfTabs('volumes'),
    h('section.wrap.section', { 'aria-labelledby': 'dispo' },
      h('div.section-head', h('h2#dispo', { text: 'Disponibles' })),
      h('div.grid-vol', ready.map((v) => h('a.vol', { href: '#/volume/' + v.number },
        h('img.cover', { src: v.cover, alt: '', loading: 'lazy', width: '300', height: '300' }),
        h('div', h('h3', { text: v.title }), h('p', { text: cat.countText(v.tracks.length) })))))),
    soon.length ? h('section.wrap.section', { 'aria-labelledby': 'bientot' },
      h('div.section-head', h('h2#bientot', { text: 'À venir' })),
      h('div.grid-vol', soon.map((v) => h('a.vol.soon', { href: '#/volume/' + v.number, 'aria-label': v.title + ', en préparation' },
        h('img.cover', { src: v.cover, alt: '', loading: 'lazy', width: '300', height: '300' }),
        h('div', h('h3', { text: v.title }), h('p', h('span.badge', { text: 'Bientôt' }))))))) : null);
}

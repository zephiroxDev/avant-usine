import { h, icon, clock } from '../core/dom.js?v=202612261535';
import { on } from '../core/bus.js?v=202612261535';
import * as cat from '../core/catalog.js?v=202612261535';
import * as player from '../core/player.js?v=202612261535';
import { app } from '../core/platform.js?v=202612261535';
import { appNotice } from '../ui/app-notice.js?v=202612261535';
import { go } from '../router.js?v=202612261535';
import * as albums from '../core/albums.js?v=202612261535';
import { albumCard } from '../ui/album.js?v=202612261535';

export default function home(page) {
  const vols = cat.available();
  const first = vols[0]?.tracks[0];

  const hero = h('section.wrap.hero',
    h('div.hero-copy',
      h('h1.eyebrow', { text: 'Les premiers sons de JuL' }),
      h('div.row-actions',
        h('button.btn.btn-main', { type: 'button', onclick: () => { const c = player.current(); if (c) { player.toggle(); window.AU26.openPlayer(); } else if (first) { player.playKey(first.key); window.AU26.openPlayer(); } } }, icon('play'), h('span', { text: 'Lancer l’écoute' })),
        h('button.btn.btn-line', { type: 'button', onclick: () => { const all = cat.allTracks(); const t = all[Math.floor(Math.random() * all.length)]; if (t) { player.playKey(t.key); window.AU26.openPlayer(); } } }, icon('shuffle'), h('span', { text: 'Un morceau au hasard' })))));

  // Applis Windows et Android : message permanent, juste sous le haut de l'Accueil.
  const aboutApp = app === 'desktop' || app === 'android' ? h('section.wrap', { style: { paddingBottom: '16px' } }, appNotice()) : '';
  const resumeSlot = h('div');
  const paintResume = () => {
    const t = player.current();
    if (!t) { resumeSlot.replaceChildren(); return; }
    const time = player.el.currentTime;
    resumeSlot.replaceChildren(h('section.wrap', { style: { paddingBottom: '8px' } },
      h('div.resume',
        h('img', { src: t.volume.cover, alt: '', width: '64', height: '64' }),
        h('div.trk-main', h('span.note', { text: player.isPlaying() ? 'En cours' : 'Reprendre là où tu t’es arrêté' }), h('span.trk-title', { text: t.title }), h('span.trk-sub', { text: t.volume.label + (time > 1 ? ' · ' + clock(time) : '') })),
        h('button.icon-btn', { type: 'button', style: { background: 'var(--accent)', color: 'var(--accent-ink)' }, 'aria-label': player.isPlaying() ? 'Pause' : 'Reprendre', onclick: player.toggle }, icon(player.isPlaying() ? 'pause' : 'play')))));
  };
  paintResume();
  const off = on('player', paintResume);

  const volumes = h('section.wrap.section',
    h('div.section-head', h('h2', { text: 'Les volumes' }), h('a.more', { href: '#/volumes', text: 'Tout voir' })),
    h('div.grid-vol', vols.map((v) => h('a.vol', { href: '#/volume/' + v.number },
      h('img.cover', { src: v.cover, alt: '', loading: 'lazy', width: '300', height: '300' }),
      h('div', h('h3', { text: v.title }), h('p', { text: cat.countText(v.tracks.length) }))))));

  const shelf = h('div.grid-vol');
  const paintShelf = () => shelf.replaceChildren(...albums.all().slice(0, 4).map(albumCard));
  paintShelf(); albums.loadCovers();
  const offCovers = on('album-covers', paintShelf);
  const official = h('section.wrap.section',
    h('div.section-head', h('h2', { text: 'Les albums officiels' }), h('a.more', { href: '#/albums', text: 'Tout voir' })), shelf);

  const tiles = h('section.wrap.section',
    h('div.tiles',
      tile('Blind Test', 'Reconnais le morceau en quelques secondes d’écoute.', '/communaute/blind-test'),
      tile('Paroles expliquées', 'Les passages commentés par la communauté, morceau par morceau.', '/recherche')));

  page.append(hero, aboutApp, resumeSlot, volumes, official, tiles);
  return () => { off(); offCovers(); };

  function tile(title, text, to) {
    return h('button.tile', { type: 'button', onclick: () => go(to) }, h('h3', { text: title }), h('p', { text }));
  }
}

import { h, icon, clock } from '../core/dom.js?v=202612241600';
import { on } from '../core/bus.js?v=202612241600';
import * as albums from '../core/albums.js?v=202612241600';
import { heroCover } from '../ui/album.js?v=202612241600';
import { can } from '../core/account.js?v=202612241600';
import { go } from '../router.js?v=202612241600';

export default function albumPage(page, { slug }, query) {
  const a = albums.album(slug);
  if (!a) { go('/albums', { replace: true }); return; }
  const list = albums.all(), at = list.indexOf(a);
  const cover = h('div.album-cover', heroCover(a));
  const total = a.tracks.reduce((s, t) => s + t[1], 0), hours = Math.floor(total / 3600), mins = Math.round((total % 3600) / 60);
  const row = (t, n, i) => h('div.trk', { dataset: { i } }, h('span.trk-n', { text: String(n).padStart(2, '0') }),
    h('div.trk-main', h('span.trk-title', { text: t[0] }), t[2] ? h('span.trk-sub', { text: 'avec ' + t[2] }) : null),
    h('span.trk-time', { text: clock(t[1]) }));
  const blocks = [];
  let i = 0;
  const sizes = a.discs || [a.tracks.length];
  sizes.forEach((size, d) => {
    if (sizes.length > 1) blocks.push(h('h2.disc-title', { text: 'Disque ' + (d + 1) }));
    blocks.push(h('div.tracks', Array.from({ length: size }, (_, k) => row(a.tracks[i], k + 1, i++))));
  });
  if (a.extra?.length) blocks.push(h('h2.disc-title', { text: 'En plus sur l’' + a.extraName.toLowerCase().replace('vélodrome', 'Vélodrome').replace('l’réédition', 'la réédition') }), h('div.tracks', a.extra.map((t, k) => row(t, k + 1, i++))));
  const near = (x, label) => (x ? h('a.btn.btn-line.btn-sm', { href: '#/album/' + x.slug }, h('span', { text: label + x.title })) : null);
  const body = h('section.wrap', { 'aria-label': 'Titres' }, blocks);
  page.append(
    h('header.wrap.vol-head', cover,
      h('div.vol-meta',
        h('a.eyebrow', { href: '#/albums', text: '‹ Albums officiels' }),
        h('h1.title', { text: a.title }),
        h('p.facts', h('span', { text: 'JuL' }), h('span', { text: albums.KIND[a.type] }), h('span', { text: albums.dateText(a) })),
        h('p.facts', h('span', { text: a.tracks.length + ' titres' }), h('span', { text: (hours ? hours + ' h ' : '') + (hours ? String(mins).padStart(2, '0') : mins) + (hours ? '' : ' min') })),
        h('p.locked-note', icon('lock'), h('span', { text: albums.LOCKED })),
        can('creator') ? h('div.row-actions', h('a.btn.btn-line.btn-sm', { href: '#/compte/studio?outil=pochettes&album=' + a.slug, text: 'Changer la pochette' })) : null)),
    body,
    h('footer.wrap.album-foot', h('div.row-actions', near(list[at + 1], '‹ '), at > 0 ? h('a.btn.btn-line.btn-sm', { href: '#/album/' + list[at - 1].slug }, h('span', { text: list[at - 1].title + ' ›' })) : null),
      h('p.note', { text: 'Titres, durées et dates : Deezer et MusicBrainz.' })));
  const spot = query?.get('titre');
  if (spot) { const r = body.querySelector('[data-i="' + (Number(spot) || 0) + '"]'); if (r) { r.classList.add('spot'); requestAnimationFrame(() => r.scrollIntoView({ block: 'center' })); setTimeout(() => r.classList.remove('spot'), 3400); } }
  const before = JSON.stringify(albums.customOf(a));
  const off = on('album-covers', () => { if (JSON.stringify(albums.customOf(a)) !== before) cover.replaceChildren(heroCover(a)); });
  albums.loadCovers();
  return off;
}

import { h, clock } from '../core/dom.js?v=202612271800';
import { icon } from '../core/icons.js?v=202612271800';
import { can } from '../core/account.js?v=202612271800';
import * as albums from '../core/albums.js?v=202612271970';
import { openSong } from '../ui/album-song.js?v=202612271970';
import { heroCover } from '../ui/album.js?v=202612271800';

export default async function albumPage(page, { slug }, query) {
  await albums.loadCovers();
  await albums.loadInfo();
  const a = albums.album(slug);
  if (!a) { page.append(h('p.empty', { text: 'Album introuvable.' })); return; }
  show(page, a, query);
}

function show(page, a, query) {
  const list = albums.all(), at = list.indexOf(a);
  const hasAudio = albums.rowsOf(a).some((t) => albums.srcOf(t));
  const info = a.soon
    ? h('p.locked-note', icon('lock'), h('span', { text: a.date ? 'Sortie le ' + albums.dateText(a) + '.' : 'Bientôt.' }))
    : hasAudio
      ? h('p.note', { style: { maxWidth: '56ch' }, text: 'Certains titres ont un lien audio. Touche un titre pour l’écouter et voir les paroles.' })
      : null;
  const cover = h('div.album-cover', heroCover(a));
  const total = a.tracks.every((t) => t[1]) ? a.tracks.reduce((s, t) => s + t[1], 0) : 0, hours = Math.floor(total / 3600), mins = Math.round((total % 3600) / 60);
  const row = (t, n, i) => h('div.trk', { dataset: { i } }, h('span.trk-n', { text: String(n).padStart(2, '0') }),
    h('button.trk-main', { type: 'button', onclick: () => openSong(a, t) }, h('span.trk-title', { text: t[0] }), t[2] ? h('span.trk-sub', { text: albums.guests(a, t) }) : null),
    t[1] ? h('span.trk-time', { text: clock(t[1]) }) : null);
  const blocks = () => albums.sections(a).flatMap((s) => [s.title ? h('h2.disc-title', { text: s.title }) : null, h('div.tracks', s.rows.map((t, k) => row(t, k + 1, s.from + k)))]).filter(Boolean);
  const near = (x, label) => (x ? h('a.btn.btn-line.btn-sm', { href: '#/album/' + x.slug }, h('span', { text: label + x.title })) : null);
  const body = h('section.wrap', { 'aria-label': 'Titres' }, blocks());
  page.append(
    h('header.wrap.vol-head', cover,
      h('div.vol-meta',
        h('a.eyebrow', { href: '#/albums', text: '‹ Albums officiels' }),
        h('h1.title', { text: a.title }),
        h('p.facts', h('span', { text: albums.artist(a) }), h('span', { text: albums.KIND[a.type] }), a.soon ? h('span.badge', { text: 'Bientôt' }) : a.date ? h('span', { text: albums.dateText(a) }) : null),
        !a.tracks.length ? null : h('p.facts', h('span', { text: albums.countText(a) }), total ? h('span', { text: (hours ? hours + ' h ' : '') + (hours ? String(mins).padStart(2, '0') : mins) + (hours ? '' : ' min') }) : null),
        info,
        can('creator') ? h('div.row-actions', h('a.btn.btn-line.btn-sm', { href: a.prep ? '#/compte/studio?outil=preparation&officiel=' + a.slug : '#/compte/studio?outil=pochettes&album=' + a.slug, text: a.prep ? 'Modifier cet album' : 'Modifier infos et pochette' })) : null)),
    body,
    h('nav.wrap.row-actions', { style: { marginTop: '28px' }, 'aria-label': 'Navigation albums' }, near(list[at - 1], '‹ '), near(list[at + 1], '')));
}

import { h, icon, clock } from '../core/dom.js?v=202612271800';
import { on } from '../core/bus.js?v=202612271800';
import * as albums from '../core/albums.js?v=202612271940';
import { heroCover } from '../ui/album.js?v=202612271800';
import { openSong } from '../ui/album-song.js?v=202612271940';
import { can } from '../core/account.js?v=202612271800';
import { go } from '../router.js?v=202612271800';

export default async function albumPage(page, { slug }, query) {
  if (!albums.album(slug)) await albums.loadExtra(); // album ajouté depuis le Studio, ouvert par un lien direct
  if (!albums.album(slug)) { go('/albums', { replace: true }); return undefined; }
  return show(page, albums.album(slug), query);
}

function show(page, a, query) {
  const list = albums.all(), at = list.indexOf(a);
  const hasAudio = albums.rowsOf(a).some((t) => albums.srcOf(t));
  const info = a.soon
    ? h('p.locked-note', icon('lock'), h('span', { text: a.date ? 'Sortie le ' + albums.dateText(a) + '.' : 'Bientôt.' }))
    : hasAudio
      ? h('p.note', { style: { maxWidth: '56ch' }, text: 'Certains titres ont un lien audio (Archive.org). Touche un titre pour l’écouter et voir les paroles.' })
      : h('p.note', { style: { maxWidth: '56ch' }, text: albums.NO_SOUND });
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
    h('nav.wrap.row-actions', { style: { paddingBottom: '28px' }, 'aria-label': 'Albums voisins' }, near(list[at - 1], '‹ '), near(list[at + 1], '')));
  if (query?.get('titre')) {
    const want = query.get('titre');
    const hit = albums.rowsOf(a).find((t) => t[0] === want);
    if (hit) setTimeout(() => openSong(a, hit), 0);
  }
  const art = () => { const c = albums.customOf(a); return c.still + '|' + c.motion; };
  let shown = art(), cut = albums.breaksOf(a).join();
  return on('album-covers', () => {
    const now = albums.album(a.slug);
    if (!now) return;
    if (art() !== shown) { shown = art(); cover.replaceChildren(heroCover(now)); }
    if (albums.breaksOf(now).join() !== cut) { cut = albums.breaksOf(now).join(); body.replaceChildren(...albums.sections(now).flatMap((s) => [s.title ? h('h2.disc-title', { text: s.title }) : null, h('div.tracks', s.rows.map((t, k) => row(t, k + 1, s.from + k)))]).filter(Boolean)); }
  });
}

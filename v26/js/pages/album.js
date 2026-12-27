import { h, icon, clock } from '../core/dom.js?v=202612271930';
import { on } from '../core/bus.js?v=202612271930';
import * as albums from '../core/albums.js?v=202612271705';
import { heroCover } from '../ui/album.js?v=202612271705';
import { openSong } from '../ui/album-song.js?v=202612271705';
import { can } from '../core/account.js?v=202612271930';
import * as player from '../core/player.js?v=202612271930';
import { go } from '../router.js?v=202612271930';

export default async function albumPage(page, { slug }, query) {
  if (!albums.album(slug)) await albums.loadExtra(); // album ajouté depuis le Studio, ouvert par un lien direct
  if (!albums.album(slug)) { go('/albums', { replace: true }); return undefined; }
  const cleanup = show(page, albums.album(slug), query);
  // La page est déjà affichée : la recherche distante ne retarde jamais son rendu.
  albums.loadArchiveAudio(slug).catch(() => {});
  return cleanup;
}

function show(page, a, query) {
  const list = albums.all(), at = list.indexOf(a);
  const playable = albums.audioKeys(a);
  const info = a.soon ? h('p.locked-note', icon('lock'), h('span', { text: a.date ? 'Sortie le ' + albums.dateText(a) + '.' : 'Bientôt.' })) : playable.length
    ? h('p.note', { style: { maxWidth: '56ch' }, text: 'Lecture audio disponible pour ' + playable.length + ' titre' + (playable.length > 1 ? 's' : '') + '.' })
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
        playable.length ? h('div.row-actions', h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Lire l’album', onclick: () => player.playList(playable, playable[0]) })) : null,
        can('creator') ? h('div.row-actions', h('a.btn.btn-line.btn-sm', { href: a.prep ? '#/compte/studio?outil=preparation&officiel=' + a.slug : '#/compte/studio?outil=pochettes&album=' + a.slug, text: a.prep ? 'Modifier cet album' : 'Modifier infos et pochette' })) : null)),
    body,
    h('footer.wrap.album-foot', h('div.row-actions', near(list[at + 1], '‹ '), at > 0 ? h('a.btn.btn-line.btn-sm', { href: '#/album/' + list[at - 1].slug }, h('span', { text: list[at - 1].title + ' ›' })) : null),
      a.type === 'old' && !a.edited && !a.prep ? h('p.note', { text: 'Titres et ordre : relevés sur le site Ovnizik.' }) : null));
  const spot = query?.get('titre');
  if (spot) { const r = body.querySelector('[data-i="' + (Number(spot) || 0) + '"]'); if (r) { r.classList.add('spot'); requestAnimationFrame(() => r.scrollIntoView({ block: 'center' })); setTimeout(() => r.classList.remove('spot'), 3400); } }
  const art = () => { const c = albums.customOf(a); return c.still + '|' + c.motion; };
  let shown = art(), cut = albums.breaksOf(a).join();
  let next = null;
  const same = JSON.stringify(a);
  let offAudio = on('album-audio', () => {
    offAudio();
    const now = albums.album(a.slug);
    if (now && albums.audioKeys(now).length > playable.length) {
      page.replaceChildren();
      next = show(page, now, query);
    }
  });
  const off = on('album-covers', () => {
    const now = albums.album(a.slug);
    if (now && JSON.stringify(now) !== same) { off(); page.replaceChildren(); next = show(page, now, query); return; } // infos corrigées reçues : page refaite
    if (art() !== shown) { shown = art(); cover.replaceChildren(heroCover(a)); }
    if (albums.breaksOf(a).join() !== cut) { cut = albums.breaksOf(a).join(); body.replaceChildren(...blocks()); }
  });
  albums.loadCovers();
  return () => { off(); offAudio(); next?.(); };
}

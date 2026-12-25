import { h, icon, clock } from '../core/dom.js?v=202612260050';
import { on } from '../core/bus.js?v=202612260050';
import * as albums from '../core/albums.js?v=202612260050';
import { heroCover } from '../ui/album.js?v=202612260050';
import { officialPlayer } from '../ui/official-player.js?v=202612260050';
import * as extracts from '../core/extracts.js?v=202612260050';
import { toast } from '../ui/overlay.js?v=202612260050';
import { can } from '../core/account.js?v=202612260050';
import { go } from '../router.js?v=202612260050';

export default async function albumPage(page, { slug }, query) {
  if (!albums.album(slug)) await albums.loadExtra(); // album ajouté depuis le Studio, ouvert par un lien direct
  if (!albums.album(slug)) { go('/albums', { replace: true }); return undefined; }
  return show(page, albums.album(slug), query);
}

function show(page, a, query) {
  const list = albums.all(), at = list.indexOf(a);
  // Un titre touché = son extrait (lien collé ou Deezer), en arrière-plan. Touché de nouveau = arrêt. Puis les titres s'enchaînent tant qu'on reste sur la page.
  let here = true;
  const count = albums.rowsOf(a).length;
  const next = (i) => { if (!here) return -1; for (let n = i + 1; n < count; n++) if (extracts.has(a, n)) return n; return -1; };
  const tap = async (i) => { const now = extracts.playing(); if (now?.slug === a.slug && now.i === i) { extracts.stop(); return; } if (!(await extracts.play(a, i, next))) toast('Pas d’extrait pour ce titre. Réessaie ou choisis-en un autre.'); };
  const canListen = a.deezer || extracts.albumHasCustom(a);
  const all = h('button.btn.btn-main', { type: 'button', onclick: () => { if (extracts.playing()?.slug === a.slug) extracts.stop(); else { const first = [...Array(count).keys()].find((i) => extracts.has(a, i)); if (first == null) toast('Pas d’extrait pour cet album.'); else tap(first); } } });
  const full = a.deezer ? officialPlayer(a) : null;
  const listen = canListen ? h('div.dz', h('div.row-actions', all, a.deezer ? h('a.btn.btn-line', { href: 'https://www.deezer.com/album/' + a.deezer, target: '_blank', rel: 'noopener noreferrer', text: 'Ouvrir dans Deezer' }) : null, full?.buttons),
    h('p.note', { text: extracts.albumHasCustom(a) && a.deezer ? 'Extraits : liens collés en priorité, sinon Deezer. Touche un titre pour l’écouter.' : extracts.albumHasCustom(a) ? 'Extraits via les liens collés (Sources audio). Touche un titre pour l’écouter.' : 'Extraits fournis par Deezer. Touche un titre pour l’écouter.' }), full?.frame) : a.soon ? h('p.locked-note', icon('lock'), h('span', { text: a.date ? 'Sortie le ' + albums.dateText(a) + '.' : 'Bientôt.' })) : h('p.locked-note', icon('lock'), h('span', { text: albums.NO_SOUND }));
  const cover = h('div.album-cover', heroCover(a));
  const total = a.tracks.every((t) => t[1]) ? a.tracks.reduce((s, t) => s + t[1], 0) : 0, hours = Math.floor(total / 3600), mins = Math.round((total % 3600) / 60);
  const row = (t, n, i) => h('div.trk', { dataset: { i } }, h('span.trk-n', { text: String(n).padStart(2, '0') }),
    h(extracts.has(a, i) ? 'button.trk-main' : 'div.trk-main', extracts.has(a, i) ? { type: 'button', 'aria-pressed': 'false', 'aria-label': 'Extrait de ' + t[0], onclick: () => tap(i) } : {}, h('span.trk-title', { text: t[0] }), t[2] ? h('span.trk-sub', { text: albums.guests(a, t) }) : null),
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
        listen,
        can('creator') ? h('div.row-actions', h('a.btn.btn-line.btn-sm', { href: a.prep ? '#/compte/studio?outil=preparation&officiel=' + a.slug : '#/compte/studio?outil=pochettes&album=' + a.slug, text: a.prep ? 'Modifier cet album' : 'Modifier pochette et CD' })) : null)),
    body,
    h('footer.wrap.album-foot', h('div.row-actions', near(list[at + 1], '‹ '), at > 0 ? h('a.btn.btn-line.btn-sm', { href: '#/album/' + list[at - 1].slug }, h('span', { text: list[at - 1].title + ' ›' })) : null),
      h('p.note', { text: a.prep ? '' : a.type === 'old' ? 'Titres et ordre : relevés sur le site Ovnizik.' : 'Titres, durées et dates : Deezer et MusicBrainz.' })));
  const spot = query?.get('titre');
  if (spot) { const r = body.querySelector('[data-i="' + (Number(spot) || 0) + '"]'); if (r) { r.classList.add('spot'); requestAnimationFrame(() => r.scrollIntoView({ block: 'center' })); setTimeout(() => r.classList.remove('spot'), 3400); } }
  const art = () => { const c = albums.customOf(a); return c.still + '|' + c.motion; };
  let shown = art(), cut = albums.breaksOf(a).join();
  const off = on('album-covers', () => {
    if (art() !== shown) { shown = art(); cover.replaceChildren(heroCover(a)); }
    if (albums.breaksOf(a).join() !== cut) { cut = albums.breaksOf(a).join(); body.replaceChildren(...blocks()); mark(); }
  });
  albums.loadCovers();
  extracts.warm(a);
  mark();
  const quiet = on('extract', mark);
  return () => { here = false; off(); quiet(); full?.off(); };

  function mark() {
    const now = extracts.playing(), i = now?.slug === a.slug ? now.i : -1;
    for (const r of body.querySelectorAll('.trk')) { const yes = Number(r.dataset.i) === i; r.classList.toggle('is-current', yes); r.querySelector('button')?.setAttribute('aria-pressed', String(yes)); }
    all.replaceChildren(icon(i >= 0 ? 'pause' : 'play'), h('span', { text: i >= 0 ? 'Arrêter l’extrait' : 'Écouter les extraits' }));
  }
}

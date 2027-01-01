import { h, icon } from '../core/dom.js?v=202701012000';
import { on } from '../core/bus.js?v=202701012000';
import * as cat from '../core/catalog.js?v=202701012000';
import * as player from '../core/player.js?v=202701012000';
import { trackRow, markCurrent, spotlight } from '../ui/track.js?v=202701012000';
import { credits } from '../core/credits.js?v=202701012000';
import { go } from '../router.js?v=202701012000';
import { can } from '../core/account.js?v=202701012000';
import { toast } from '../ui/overlay.js?v=202701012000';
import { openOutside } from '../ui/links.js?v=202701012000';
import { loadPrep, prepOf, whenText, RICKROLL } from '../core/prep.js?v=202701012000';

export default function volume(page, { n }, query) {
  const v = cat.volume(n);
  if (!v) { go('/volumes', { replace: true }); return; }
  if (!v.tracks.length) return upcomingVolume(page, v);
  const keys = v.tracks.map((t) => t.key);
  const motion = v.motion ? h('video.cover', { src: v.motion, poster: v.cover, muted: true, loop: true, playsinline: true, autoplay: document.documentElement.dataset.motion !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches, 'aria-hidden': 'true', width: '300', height: '300' }) : h('img.cover', { src: v.cover, alt: '', width: '300', height: '300' });
  if (motion.tagName === 'VIDEO') { motion.muted = true; motion.addEventListener('error', () => motion.replaceWith(h('img.cover', { src: v.cover, alt: '', width: '300', height: '300' }))); }

  const list = h('div.tracks', v.tracks.map((t) => trackRow(t, { context: keys, fromVolume: true })));
  const zipSlot = h('span', { style: { display: 'contents' } });
  page.append(
    h('header.wrap.vol-head', motion,
      h('div.vol-meta',
        h('p.eyebrow', { text: 'Volume ' + v.number }),
        h('h1.title', { text: v.title }),
        h('p.facts', h('span', { text: 'JuL' }), h('span', { text: cat.countText(v.tracks.length) })),
        h('div.row-actions',
          h('button.btn.btn-main', { type: 'button', onclick: () => { player.setShuffle(false); player.playList(keys, keys[0]); window.AU26.openPlayer(); } }, icon('play'), h('span', { text: 'Écouter le volume' })),
          h('button.btn.btn-line', { type: 'button', onclick: () => { player.setShuffle(true); player.playList(keys, keys[Math.floor(Math.random() * keys.length)]); window.AU26.openPlayer(); } }, icon('shuffle'), h('span', { text: 'Aléatoire' })),
          zipSlot))),
    h('section.wrap', { 'aria-label': 'Morceaux' }, list));
  paintZip();
  spotlight(list, query?.get('morceau'));
  const offs = [on('player', () => markCurrent(list)), on('catalog', paintZip)];
  return () => offs.forEach((f) => f());

  function paintZip() {
    const zip = cat.volume(n)?.zip;
    zipSlot.replaceChildren(zip ? h('a.btn.btn-line', { href: zip, rel: 'noopener' }, icon('download'), h('span', { text: 'Télécharger le volume' })) : '');
  }
}

/* ---------- 26.2 : volume pas encore sorti ---------- */
const NOT_READY = 'Ce morceau n’est pas encore disponible. Il sera accessible lors de la sortie complète du volume.';
function upcomingVolume(page, v) {
  const body = h('div', { style: { display: 'grid', gap: '22px' } });
  const foot = h('div');
  page.append(
    h('header.wrap.vol-head',
      h('img.cover', { src: v.cover, alt: '', width: '300', height: '300' }),
      h('div.vol-meta',
        h('p.eyebrow', { text: 'Volume ' + v.number + ' · en préparation' }),
        h('h1.title', { text: v.title }),
        h('p.facts', h('span', { text: 'JuL' }), h('span.badge', { text: 'Bientôt' })),
        can('creator') ? h('div.row-actions', h('a.btn.btn-line.btn-sm', { href: '#/compte/studio?outil=preparation&volume=' + v.number, text: 'Préparer ce volume dans le Studio' })) : null)),
    h('section.wrap', { 'aria-label': 'Morceaux' }, body),
    h('footer.wrap', { style: { paddingTop: '8px', paddingBottom: '24px' } }, foot));
  const paint = () => {
    const p = prepOf(v.number);
    const revealed = p?.tracks || [];
    const count = Number.isFinite(p?.count) ? p.count : null;
    const blocks = [];
    if (!revealed.length && count == null) {
      blocks.push(h('div.tile', { style: { gap: '8px' } },
        h('p', { style: { color: 'var(--ink)', fontWeight: '600' }, text: 'Rien n’est encore prêt pour ce volume. Aucune date de sortie n’est prévue pour le moment.' }),
        h('p.note', { text: '(Si une date de sortie a déjà été définie par le créateur, vous pouvez la retrouver en bas de cette page.)' })));
    } else {
      const byNumber = new Map(revealed.map((t) => [Number(t.number), t]));
      const numbers = count != null ? Array.from({ length: count }, (_, i) => i + 1) : [...byNumber.keys()].sort((a, b) => a - b);
      const playable = revealed.filter((t) => t.playable).map((t) => v.number + ':' + t.number);
      blocks.push(count != null ? h('p.note', { text: count + (count > 1 ? ' morceaux' : ' morceau') }) : null,
        h('div.tracks', numbers.map((num) => slotRow(v, num, byNumber.get(num), playable))));
    }
    body.replaceChildren(...blocks.filter(Boolean));
    foot.replaceChildren(p?.release_at ? h('p.note', { style: { textAlign: 'center' } }, h('span', { text: 'Sortie prévue le ' }), h('strong', { style: { color: 'var(--ink)' }, text: whenText(p.release_at) }), '.') : '');
    markCurrent(body);
  };
  paint();
  loadPrep(true).then(paint);
  const offs = [on('prep', paint), on('player', () => markCurrent(body))];
  return () => offs.forEach((f) => f());
}

function slotRow(v, num, t, playable) {
  const key = v.number + ':' + num;
  if (!t) {
    // Easter egg : un morceau encore secret mène au Rickroll, sans rien révéler (le vrai titre n'est jamais envoyé au navigateur).
    return h('div.trk', { dataset: { key } }, h('span.trk-n', { text: String(num).padStart(2, '0') }),
      h('button.trk-main', { type: 'button', 'aria-label': 'Morceau ' + num + ', pas encore révélé', onclick: () => openOutside(RICKROLL) },
        h('span.trk-title', { style: { letterSpacing: '.08em', color: 'var(--muted)' }, text: 'UNRELEASED' })));
  }
  return h('div.trk', { dataset: { key } }, h('span.trk-n', { text: String(num).padStart(2, '0') }),
    h('button.trk-main', { type: 'button', 'aria-label': (t.playable ? 'Écouter ' : '') + t.title,
      onclick: () => { if (t.playable) player.playKey(key, playable); else toast(NOT_READY); } },
      h('span.trk-title', { text: t.title }),
      (t.feat || !t.playable) ? h('span.trk-sub', t.feat ? credits(t, { after: t.playable ? '' : ' · Pas encore disponible' }) : 'Pas encore disponible') : null));
}

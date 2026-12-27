// Pochettes et cartes des albums officiels.
import { h, icon } from '../core/dom.js?v=202612271930';
import { lightOf } from '../data/apercus.js?v=202612271930';
import * as albums from '../core/albums.js?v=202612271705';

/** Pochette fixe : celle du créateur, sinon l'originale, sinon un disque dessiné. */
export function still(a, { big = false, lazy = true, alt = '' } = {}) {
  const mine = albums.customOf(a), own = mine.still, base = albums.defaultCover(a, big);
  const none = () => h('span.cover.cover-none', { 'aria-hidden': 'true' }, icon('disc'));
  if (!own && !base) return none();
  const img = h('img.cover', { src: own || base, alt, loading: lazy ? 'lazy' : 'eager', width: '300', height: '300', referrerpolicy: 'no-referrer' });
  const light = lightOf(mine.motion);
  if (light) img.dataset.live = light; // animée aussi en petit (live-cover.js)
  let step = own ? 0 : 1;
  img.addEventListener('error', () => { if (step++ === 0 && base) { img.src = base; return; } img.replaceWith(none()); });
  return img;
}

/** Grande pochette de la page : animée si le créateur en a mis une. */
export function heroCover(a) {
  const src = albums.customOf(a).motion;
  const fixed = () => still(a, { big: true, lazy: false });
  if (!src) return fixed();
  if (!/\.(mp4|webm)$/i.test(src)) { const i = h('img.cover', { src, alt: '', width: '300', height: '300' }); i.addEventListener('error', () => i.replaceWith(fixed()), { once: true }); return i; }
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
  const v = h('video.cover', { src, poster: albums.customOf(a).still || albums.defaultCover(a, true), loop: true, playsinline: true, autoplay: !quiet, preload: quiet ? 'none' : 'auto', 'aria-hidden': 'true', width: '300', height: '300' });
  v.muted = true;
  // Format illisible ici (HEVC 4K sur beaucoup de PC) : la version légère prend le relais, puis l'image fixe.
  const light = lightOf(src);
  v.addEventListener('error', () => { if (light && v.src !== light) { v.src = light; if (!quiet) v.play().catch(() => {}); } else v.replaceWith(fixed()); });
  return v;
}

export const albumCard = (a) => h('a.vol', { href: '#/album/' + a.slug }, still(a),
  h('div', h('h3', { text: a.title }), a.soon ? h('p', h('span.badge', { text: 'Bientôt' }), a.date ? ' ' + albums.dateText(a) : '') : h('p', { text: [albums.year(a), albums.countText(a)].filter(Boolean).join(' · ') })));

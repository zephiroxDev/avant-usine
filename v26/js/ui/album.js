// Pochettes et cartes des albums officiels.
import { h, icon } from '../core/dom.js?v=202612241713';
import * as albums from '../core/albums.js?v=202612241713';

/** Pochette fixe : celle du créateur, sinon l'originale, sinon un disque dessiné. */
export function still(a, { big = false, lazy = true, alt = '' } = {}) {
  const own = albums.customOf(a).still, base = albums.defaultCover(a, big);
  const img = h('img.cover', { src: own || base, alt, loading: lazy ? 'lazy' : 'eager', width: '300', height: '300', referrerpolicy: 'no-referrer' });
  let step = own ? 0 : 1;
  img.addEventListener('error', () => { if (step++ === 0) { img.src = base; return; } img.replaceWith(h('span.cover.cover-none', { 'aria-hidden': 'true' }, icon('disc'))); });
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
  v.addEventListener('error', () => v.replaceWith(fixed()), { once: true });
  return v;
}

export const albumCard = (a) => h('a.vol', { href: '#/album/' + a.slug }, still(a),
  h('div', h('h3', { text: a.title }), h('p', { text: albums.year(a) + ' · ' + albums.count(a) + ' titres' })));

/** Volumes | Albums officiels, en haut des deux pages. */
export const shelfTabs = (on) => h('div.wrap.music-tabs', h('nav.tablist', { 'aria-label': 'Volumes et albums' },
  [['volumes', 'Volumes'], ['albums', 'Albums officiels']].map(([id, label]) => h('a.chip', { href: '#/' + id, 'aria-selected': String(id === on), text: label }))));

// Pochettes et cartes des albums officiels.
import { h, icon } from '../core/dom.js?v=202612241856';
import * as albums from '../core/albums.js?v=202612241856';
import * as player from '../core/player.js?v=202612241856';

/** Pochette fixe : celle du créateur, sinon l'originale, sinon un disque dessiné. */
export function still(a, { big = false, lazy = true, alt = '' } = {}) {
  const own = albums.customOf(a).still, base = albums.defaultCover(a, big);
  const none = () => h('span.cover.cover-none', { 'aria-hidden': 'true' }, icon('disc'));
  if (!own && !base) return none();
  const img = h('img.cover', { src: own || base, alt, loading: lazy ? 'lazy' : 'eager', width: '300', height: '300', referrerpolicy: 'no-referrer' });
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
  v.addEventListener('error', () => v.replaceWith(fixed()), { once: true });
  return v;
}

export const albumCard = (a) => h('a.vol', { href: '#/album/' + a.slug }, still(a),
  h('div', h('h3', { text: a.title }), h('p', { text: albums.year(a) + ' · ' + albums.count(a) + ' titres' })));

/**
 * Lecteur officiel Deezer : chargé seulement quand on le demande (rien n'est envoyé à Deezer avant).
 * La musique du site se met en pause ; si elle repart, le lecteur Deezer se ferme pour ne pas jouer deux sons.
 */
export function deezerPlayer(a) {
  if (!a.deezer) return { el: h('p.locked-note', icon('lock'), h('span', { text: albums.NO_SOUND })), stop() {} };
  const box = h('div.dz');
  const shut = () => {
    if (box.firstChild?.dataset?.dz === 'off') return;
    box.replaceChildren(h('div.row-actions', { dataset: { dz: 'off' } }, h('button.btn.btn-main', { type: 'button', onclick: open }, icon('play'), h('span', { text: 'Écouter avec Deezer' }))),
      h('p.note', { text: 'Lecteur officiel Deezer. Sans compte Deezer, tu entends des extraits.' }));
  };
  const open = () => {
    player.el.pause();
    box.replaceChildren(h('iframe', { src: 'https://widget.deezer.com/widget/dark/album/' + a.deezer, title: 'Lecteur Deezer : ' + a.title, allow: 'encrypted-media; clipboard-write', loading: 'eager' }),
      h('div.row-actions', h('a.btn.btn-line.btn-sm', { href: 'https://www.deezer.com/album/' + a.deezer, target: '_blank', rel: 'noopener noreferrer', text: 'Ouvrir dans Deezer' }), h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Fermer le lecteur', onclick: shut })));
  };
  player.el.addEventListener('play', shut);
  shut();
  return { el: box, stop: () => player.el.removeEventListener('play', shut) };
}

// 26.3 : crédits colorés. Quand le créateur a attribué les couplets d'un featuring dans le Studio
// (« Artistes des couplets »), chaque nom prend la couleur de ses lignes partout où il est crédité.
// Les couleurs viennent de la synchronisation publiée du morceau (tracks marquées « artist »).
import { h } from './dom.js?v=202612241310';
import { act } from './api.js?v=202612241310';
import { artistsOf } from './lyrics.js?v=202612241310';
import { on } from './bus.js?v=202612241310';

const cache = new Map(); // clé du morceau → Promise<[{ name, color }]>
on('account', () => cache.clear());

export const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Couleurs des artistes d'un morceau (liste vide si rien n'est attribué). */
export function artistColors(key) {
  if (!key || String(key).startsWith('local:')) return Promise.resolve([]);
  if (!cache.has(key)) {
    const p = act('au_sync', 'published', { track: key }).then((d) => artistsOf(d)).catch(() => []);
    cache.set(key, p);
  }
  return cache.get(key);
}
/** Après une attribution dans le Studio : relire les couleurs. */
export const forgetCredits = (key) => (key == null ? cache.clear() : cache.delete(key));

/** Invités d'un titre : « Soso Maness & Kalif Hardcore » → ['Soso Maness', 'Kalif Hardcore']. */
export const featNames = (feat) => String(feat || '').split(/\s*(?:&|,|\bet\b|\bx\b)\s*/i).map((x) => x.trim()).filter(Boolean);

/** Applique les couleurs aux noms d'un élément de crédits (span.cr-name, data-name). */
export function paintNames(el, artists) {
  for (const n of el.querySelectorAll('.cr-name')) {
    const a = artists.find((x) => fold(x.name) === n.dataset.name);
    if (a?.color) { n.style.color = a.color; n.classList.add('cr-on'); }
    else { n.style.color = ''; n.classList.remove('cr-on'); }
  }
}

// Les couleurs ne sont demandées que pour les crédits visibles à l'écran (listes longues).
const seen = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    seen.unobserve(e.target);
    artistColors(e.target.dataset.track).then((list) => { if (list.length) paintNames(e.target, list); });
  }
}, { rootMargin: '200px' }) : null;

/** Crédits d'un morceau : texte avant + « Nom & Nom » (chaque nom coloré si attribué) + texte après.
 *  opts.jul = true → « JuL feat. … » ; opts.before / opts.after = texte autour (ex. « · Volume 2 »). */
export function credits(t, opts = {}) {
  const names = featNames(t.feat);
  const kids = [];
  if (opts.before) kids.push(opts.before);
  if (opts.jul) kids.push(h('span.cr-name', { dataset: { name: fold('JuL') }, text: 'JuL' }), names.length ? ' feat. ' : '');
  else if (names.length) kids.push('feat. ');
  names.forEach((n, i) => { if (i) kids.push(' & '); kids.push(h('span.cr-name', { dataset: { name: fold(n) }, text: n })); });
  if (opts.after) kids.push(opts.after);
  const el = h('span.credits', kids);
  if (names.length && !t.local && t.key) {
    el.dataset.track = t.key;
    if (seen) seen.observe(el); else artistColors(t.key).then((list) => list.length && paintNames(el, list));
  }
  return el;
}

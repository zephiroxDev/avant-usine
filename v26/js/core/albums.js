// « Ajout spécial » : albums officiels. Informations seulement : l'écoute est fermée, aucun son n'est relié à ces pages.
import { ALBUMS } from '../data/albums.js?v=202612241600';
import { rpc } from './api.js?v=202612241600';
import { emit } from './bus.js?v=202612241600';
import { fold } from './catalog.js?v=202612241600';

export const all = () => ALBUMS;
export const album = (slug) => ALBUMS.find((a) => a.slug === slug) || null;
export const KIND = { album: 'Album', tape: 'Net tape gratuite', live: 'Live' };
export const LOCKED = 'L’écoute des albums n’est pas encore ouverte.';
export const count = (a) => a.tracks.length;
export const year = (a) => a.date.slice(0, 4);
export const dateText = (a) => { const [y, m, d] = a.date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er '); };

/* Pochettes choisies par le créateur, servies telles quelles. Tant qu'il n'y en a pas : pochette d'origine. */
let custom = {}, asked = null;
export function loadCovers(fresh = false) {
  if (fresh || !asked) asked = rpc('au_album_covers_28', { p_action: 'list' }).then((r) => { custom = r || {}; emit('album-covers'); return true; }).catch(() => { asked = null; return false; });
  return asked;
}
export const customOf = (a) => custom[a.slug] || { still: '', motion: '' };
export const defaultCover = (a, big) => (a.cover.startsWith('rg:') ? 'https://coverartarchive.org/release-group/' + a.cover.slice(3) + '/front-500'
  : 'https://cdn-images.dzcdn.net/images/cover/' + a.cover + (big ? '/1000x1000-000000-90-0-0.jpg' : '/500x500-000000-80-0-0.jpg'));

const loose = (s) => fold(s).replace(/œ/g, 'oe').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
let index = null;
/** Recherche dans les titres des albums et des morceaux : [{ a, i, t }], i = -1 pour l'album lui-même. */
export function searchAlbums(query, max = 30) {
  const words = loose(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  index ||= ALBUMS.flatMap((a) => [{ a, i: -1, hay: loose('album ' + a.title) }, ...[...a.tracks, ...(a.extra || [])].map((t, i) => ({ a, i, t, hay: loose(t[0] + ' ' + (t[2] || '')) }))]);
  return index.filter((x) => words.every((w) => x.hay.includes(w))).sort((x, y) => (x.i < 0 ? 0 : 1) - (y.i < 0 ? 0 : 1)).slice(0, max);
}

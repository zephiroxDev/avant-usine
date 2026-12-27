// « Ajout spécial » : albums officiels. Liens audio Archive.org autorisés (collés dans le Studio).
// Quand un titre a un src, il devient jouable et utilise le système de paroles complet (sync Atelier).
import { ALBUMS } from '../data/albums.js?v=202612271900';
import { rpc } from './api.js?v=202612271900';
import { emit } from './bus.js?v=202612271900';
import { fold, track, registerExtra } from './catalog.js?v=202612271900';
import { DOUBLES } from '../data/doubles.js?v=202612271900';

/* Infos corrigées par le créateur (Studio › Albums officiels) : elles remplacent celles d'origine. Gardées sur l'appareil pour s'afficher tout de suite. */
const INFO = 'au26-album-info';
let info = {}, infoAsked = null, prepared = [];
try { info = JSON.parse(localStorage.getItem(INFO) || '{}') || {}; } catch { info = {}; }

/** Track row : [title, seconds, feat, origTitle, src?] */
const corrected = (a) => {
  const d = info[a.slug];
  if (!d?.tracks?.length) return a;
  const rows = d.tracks.map((t) => [t.t, t.s || 0, t.f || '', t.o || '', t.src || '']);
  const x = d.extra > 0 ? d.extra : rows.length;
  return { slug: a.slug, title: d.title, artist: d.artist || '', date: d.date || '', type: KIND[d.type] ? d.type : a.type, cover: a.cover, tracks: rows.slice(0, x), extra: rows.slice(x), extraName: d.extraName || 'Réédition', cuts: d.discs || [], edited: true };
};
export const original = (slug) => ALBUMS.find((a) => a.slug === slug) || null;
export const KIND = { album: 'Album', tape: 'Album gratuit', live: 'Live', collab: 'Album collectif', old: 'Net tape' };
const rank = (a) => (a.soon ? '9' : '1') + (a.date || (a.soon ? '9' : '0'));
let list = [];
function rebuild() {
  list = [...prepared, ...ALBUMS.map(corrected)].sort((x, y) => (rank(x) < rank(y) ? 1 : rank(x) > rank(y) ? -1 : 0));
  index = null;
  rebuildOfficialTracks();
}
export function loadInfo(fresh = false) {
  if (fresh || !infoAsked) infoAsked = rpc('au_album_info_32', { p_action: 'list' }).then((r) => {
    const text = JSON.stringify(r || {});
    if (text === JSON.stringify(info)) return;
    info = r || {}; rebuild();
    try { localStorage.setItem(INFO, text); } catch { /* stockage plein : relu à la prochaine visite */ }
    emit('album-covers');
  }).catch((e) => { if (e?.cause?.code !== 'PGRST202') infoAsked = null; });
  return infoAsked;
}
export const all = () => list;
export const album = (slug) => list.find((a) => a.slug === slug) || null;
export const artist = (a) => a.artist || 'JuL';
/** « avec X » pour un invité ; sur un album collectif, la liste des artistes telle quelle. */
export const guests = (a, t) => (!t[2] ? '' : a.type === 'collab' ? t[2] : 'avec ' + t[2]);
export const NO_SOUND = 'En attendant d’avoir l’autorisation officielle, le site hébergera seulement la pochette, la tracklist et les paroles. L’audio sera là uniquement quand on pourra le mettre officiellement.';
export const count = (a) => a.tracks.length;
export const year = (a) => (a.soon && !a.date ? 'Bientôt' : a.date.slice(0, 4) || KIND.old);
export const countText = (a) => (a.tracks.length ? a.tracks.length + ' titre' + (a.tracks.length > 1 ? 's' : '') : '');
export const dateText = (a) => { if (!a.date) return ''; const [y, m, d] = a.date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er '); };

/* ---------- Liens audio Archive.org + clés pour le lecteur / paroles ---------- */
const officialObjects = new Map(); // key → track object
/** Clé stable pour un titre officiel (utilisée par le lecteur, les paroles sync, etc.). */
export const officialKey = (a, i) => 'officiel:' + a.slug + ':' + i;
/** src d’un titre (index 4 de la row, ou info serveur). */
export const srcOf = (t) => (typeof t[4] === 'string' ? t[4].trim() : '') || '';

function rebuildOfficialTracks() {
  officialObjects.clear();
  for (const a of list) {
    if (a.soon) continue;
    const rows = rowsOf(a);
    const siblings = [];
    rows.forEach((t, i) => {
      const src = srcOf(t);
      if (!src) return;
      const key = officialKey(a, i);
      siblings.push(key);
      const vol = {
        number: null, official: true, slug: a.slug,
        label: a.title, title: a.title,
        get cover() { return defaultCover(a, false) || ''; },
        get motion() { return customOf(a).motion || ''; },
        get tracks() { return siblings.map((k) => officialObjects.get(k)).filter(Boolean); },
      };
      officialObjects.set(key, {
        key, official: true, number: i + 1,
        title: t[0], feat: t[2] || '', artist: artist(a),
        fullTitle: t[0] + (t[2] ? ' (feat. ' + t[2] + ')' : ''),
        src, duration: t[1] || 0,
        volume: vol,
      });
    });
  }
}
registerExtra((key) => (key.startsWith('officiel:') ? officialObjects.get(key) || null : null));

/** Track object jouable pour un titre officiel (ou null s’il n’a pas de lien audio). */
export const officialTrack = (a, i) => officialObjects.get(officialKey(a, i)) || null;

/* Pochettes choisies par le créateur, servies telles quelles. Tant qu'il n'y en a pas : pochette d'origine. */
let custom = {}, asked = null, index = null;
rebuild();
export function loadCovers(fresh = false) {
  loadExtra(); loadInfo();
  if (fresh || !asked) asked = rpc('au_album_covers_28', { p_action: 'list' }).then((r) => { custom = r || {}; emit('album-covers'); return true; }).catch(() => { asked = null; return false; });
  return asked;
}

/* Albums ajoutés par le créateur depuis le Studio. Le serveur ne renvoie que ceux qui sont annoncés ou sortis. */
let extra = null;
const parisDay = (iso) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)); } catch { return iso.slice(0, 10); } };
export function loadExtra(fresh = false) {
  if (extra && !fresh) return extra;
  return (extra = rpc('au_album_prep_public_29').then((rows) => {
    const more = (Array.isArray(rows) ? rows : []).filter((r) => !ALBUMS.some((a) => a.slug === r.slug)).map((r) => ({ slug: r.slug, title: r.title, date: r.release_at ? parisDay(r.release_at) : '', type: r.kind, cover: '',
      tracks: (r.tracks || []).map((t) => (t.feat ? [t.title, t.seconds || 0, t.feat] : [t.title, t.seconds || 0])), prep: true, soon: !r.released, own: { still: r.still || '', motion: r.motion || '', discs: r.discs || [] } }));
    const had = prepared.length > 0;
    prepared = more; rebuild();
    if (more.length || had) emit('album-covers');
  }).catch((e) => { if (e?.cause?.code !== 'PGRST202') extra = null; }));
}
export const customOf = (a) => a.own || custom[a.slug] || { still: '', motion: '' };
/** Rangs (à partir de 0) où commence un nouveau CD : choix du créateur, sinon découpage d'origine. */
export const originalBreaks = (a) => (a.discs || []).slice(0, -1).reduce((l, n) => [...l, (l[l.length - 1] || 0) + n], []);
export const breaksOf = (a) => (a.edited ? a.cuts : Array.isArray(customOf(a).discs) ? customOf(a).discs.filter((n) => n < rowsOf(a).length) : originalBreaks(a));
export const rowsOf = (a) => [...a.tracks, ...(a.extra || [])];
/** Découpe la liste : [{ title, from, rows }]. Les titres d'une réédition gardent leur intertitre, sauf si un CD commence là. */
export function sections(a, breaks = breaksOf(a)) {
  const rows = rowsOf(a), extra = a.extra?.length ? a.tracks.length : -1;
  const starts = [...new Set([0, ...breaks, ...(extra > 0 ? [extra] : [])])].sort((x, y) => x - y);
  let cd = 1;
  return starts.map((from, i) => ({ from, rows: rows.slice(from, starts[i + 1]),
    title: from === 0 ? (breaks.length ? 'CD 1' : '') : breaks.includes(from) ? 'CD ' + (++cd) : 'En plus sur ' + (a.extraName === 'Réédition' ? 'la réédition' : 'l’' + a.extraName.replace('Édition', 'édition')) }));
}
export const defaultCover = (a, big) => (!a.cover ? '' : a.cover.startsWith('site:') ? new URL('../../covers/' + a.cover.slice(5) + '.webp', import.meta.url).href : a.cover.startsWith('rg:') ? 'https://coverartarchive.org/release-group/' + a.cover.slice(3) + '/front-500'
  : 'https://cdn-images.dzcdn.net/images/cover/' + a.cover + (big ? '/1000x1000-000000-90-0-0.jpg' : '/500x500-000000-80-0-0.jpg'));

const loose = (s) => fold(s).replace(/œ/g, 'oe').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Le même morceau dans les volumes d'Avant l'usine, s'il y est (et s'il est bien sorti). */
export const twinOf = (a, t) => track(DOUBLES[loose(a.slug) + '|' + loose(t[0])] || '');
/** Recherche dans les titres des albums et des morceaux : [{ a, i, t }], i = -1 pour l'album lui-même. */
export function searchAlbums(query, max = 30) {
  const words = loose(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  index ||= list.flatMap((a) => [{ a, i: -1, hay: loose('album ' + a.title + ' ' + (a.artist || '')) }, ...[...a.tracks, ...(a.extra || [])].map((t, i) => ({ a, i, t, hay: loose(t[0] + ' ' + (t[2] || '')) }))]);
  return index.filter((x) => words.every((w) => x.hay.includes(w))).sort((x, y) => (x.i < 0 ? 0 : 1) - (y.i < 0 ? 0 : 1)).slice(0, max);
}

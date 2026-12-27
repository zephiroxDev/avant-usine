// « Ajout spécial » : albums officiels. Liens audio Archive.org autorisés (collés dans le Studio).
// Quand un titre a un src, il devient jouable et utilise le système de paroles complet (sync Atelier).
import { ALBUMS } from '../data/albums.js?v=202612271800';
import { rpc } from './api.js?v=202612271800';
import { emit } from './bus.js?v=202612271800';
import { fold, track, registerExtra } from './catalog.js?v=202612271800';
import { DOUBLES } from '../data/doubles.js?v=202612271800';

/* Infos corrigées par le créateur (Studio › Albums officiels) : elles remplacent celles d'origine. Gardées sur l'appareil pour s'afficher tout de suite. */
const INFO = 'au26-album-info';
const SRCS = 'au26-album-srcs'; // { slug: { "0": "https://…", "3": "…" } } — survit si le serveur ignore encore le champ src
let info = {}, infoAsked = null, prepared = [], extra = null;
let localSrcs = {};
try { info = JSON.parse(localStorage.getItem(INFO) || '{}') || {}; } catch { info = {}; }
try { localSrcs = JSON.parse(localStorage.getItem(SRCS) || '{}') || {}; } catch { localSrcs = {}; }

export const original = (slug) => ALBUMS.find((a) => a.slug === slug) || null;
export const KIND = { album: 'Album', tape: 'Album gratuit', live: 'Live', collab: 'Album collectif', old: 'Net tape' };
const rank = (a) => (a.soon ? '9' : '1') + (a.date || (a.soon ? '9' : '0'));
let list = [];
let custom = {}, asked = null, index = null;

export const rowsOf = (a) => [...(a.tracks || []), ...(a.extra || [])];
export const customOf = (a) => a.own || custom[a.slug] || { still: '', motion: '' };
export const defaultCover = (a, big) => (!a.cover ? '' : a.cover.startsWith('site:') ? new URL('../../covers/' + a.cover.slice(5) + '.webp', import.meta.url).href : a.cover.startsWith('rg:') ? 'https://coverartarchive.org/release-group/' + a.cover.slice(3) + '/front-500'
  : 'https://cdn-images.dzcdn.net/images/cover/' + a.cover + (big ? '/1000x1000-000000-90-0-0.jpg' : '/500x500-000000-80-0-0.jpg'));

/** Applique les src locaux (et serveur) sur une row [title, sec, feat, orig, src?]. */
function withSrc(slug, t, i) {
  const fromServer = (typeof t[4] === 'string' ? t[4].trim() : '') || '';
  const fromLocal = (localSrcs[slug] && localSrcs[slug][String(i)]) || '';
  const src = fromServer || fromLocal || '';
  if (!src && t.length < 5) return t;
  const row = t.slice(0, 4);
  while (row.length < 4) row.push('');
  row[4] = src;
  return row;
}

/** Track row : [title, seconds, feat, origTitle, src?] */
const corrected = (a) => {
  const d = info[a.slug];
  let base = a;
  if (d?.tracks?.length) {
    const rows = d.tracks.map((t) => [t.t, t.s || 0, t.f || '', t.o || '', t.src || '']);
    const x = d.extra > 0 ? d.extra : rows.length;
    base = { slug: a.slug, title: d.title, artist: d.artist || '', date: d.date || '', type: KIND[d.type] ? d.type : a.type, cover: a.cover, tracks: rows.slice(0, x), extra: rows.slice(x), extraName: d.extraName || 'Réédition', cuts: d.discs || [], edited: true };
  }
  const tracks = (base.tracks || []).map((t, i) => withSrc(base.slug, t, i));
  const extraRows = (base.extra || []).map((t, i) => withSrc(base.slug, t, tracks.length + i));
  return { ...base, tracks, extra: extraRows };
};

const officialObjects = new Map();
export const officialKey = (a, i) => 'officiel:' + a.slug + ':' + i;
export const srcOf = (t) => (typeof t[4] === 'string' ? t[4].trim() : '') || '';

export function saveSrcs(slug, tracks) {
  const map = {};
  (tracks || []).forEach((t, i) => {
    const src = (typeof t === 'string' ? t : (t.src || t[4] || '')).trim();
    if (src) map[String(i)] = src;
  });
  if (Object.keys(map).length) localSrcs[slug] = map;
  else delete localSrcs[slug];
  try { localStorage.setItem(SRCS, JSON.stringify(localSrcs)); } catch { /* plein */ }
  rebuild();
  emit('album-covers');
}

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

function rebuild() {
  list = [...prepared, ...ALBUMS.map(corrected)].sort((x, y) => (rank(x) < rank(y) ? 1 : rank(x) > rank(y) ? -1 : 0));
  index = null;
  rebuildOfficialTracks();
}

export function loadInfo(fresh = false) {
  if (fresh || !infoAsked) infoAsked = rpc('au_album_info_32', { p_action: 'list' }).then((r) => {
    const text = JSON.stringify(r || {});
    if (text === JSON.stringify(info)) { rebuild(); return; }
    info = r || {}; rebuild();
    try { localStorage.setItem(INFO, text); } catch { /* */ }
    emit('album-covers');
  }).catch((e) => { if (e?.cause?.code !== 'PGRST202') infoAsked = null; rebuild(); });
  return infoAsked;
}
export const all = () => list;
export const album = (slug) => list.find((a) => a.slug === slug) || null;
export const artist = (a) => a.artist || 'JuL';
export const guests = (a, t) => (!t[2] ? '' : a.type === 'collab' ? t[2] : 'avec ' + t[2]);
export const NO_SOUND = '';
export const count = (a) => a.tracks.length;
export const year = (a) => (a.soon && !a.date ? 'Bientôt' : (a.date ? a.date.slice(0, 4) : '') || KIND.old);
export const countText = (a) => (a.tracks.length ? a.tracks.length + ' titre' + (a.tracks.length > 1 ? 's' : '') : '');
export const dateText = (a) => { if (!a.date) return ''; const [y, m, d] = a.date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er '); };

registerExtra((key) => (key.startsWith('officiel:') ? officialObjects.get(key) || null : null));
export const officialTrack = (a, i) => officialObjects.get(officialKey(a, i)) || null;

export function ensureOfficial(a, i, forceSrc) {
  const rows = rowsOf(a);
  const t = rows[i];
  if (!t) return null;
  if (forceSrc && !srcOf(t)) {
    const row = t.slice(0, 4);
    while (row.length < 4) row.push('');
    row[4] = forceSrc;
    if (i < (a.tracks || []).length) a.tracks[i] = row;
    else if (a.extra) a.extra[i - (a.tracks || []).length] = row;
    const map = localSrcs[a.slug] || {};
    map[String(i)] = forceSrc;
    localSrcs[a.slug] = map;
    try { localStorage.setItem(SRCS, JSON.stringify(localSrcs)); } catch { /* */ }
  }
  rebuildOfficialTracks();
  return officialObjects.get(officialKey(a, i)) || null;
}

export function loadCovers(fresh = false) {
  loadExtra(); loadInfo();
  if (fresh || !asked) asked = rpc('au_album_covers_28', { p_action: 'list' }).then((r) => { custom = r || {}; emit('album-covers'); return true; }).catch(() => { asked = null; return false; });
  return asked;
}

const parisDay = (iso) => { try { return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }).slice(0, 10); } catch { return String(iso || '').slice(0, 10); } };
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

export const originalBreaks = (a) => (a.discs || []).slice(0, -1).reduce((l, n) => [...l, (l[l.length - 1] || 0) + n], []);
export const breaksOf = (a) => (a.edited ? (a.cuts || []) : Array.isArray(customOf(a).discs) ? customOf(a).discs.filter((n) => n < rowsOf(a).length) : originalBreaks(a));

export function sections(a, breaks = breaksOf(a)) {
  const rows = rowsOf(a), extraAt = a.extra?.length ? a.tracks.length : -1;
  const starts = [...new Set([0, ...breaks, ...(extraAt > 0 ? [extraAt] : [])])].sort((x, y) => x - y);
  let cd = 1;
  return starts.map((from, i) => ({ from, rows: rows.slice(from, starts[i + 1]),
    title: from === 0 ? (breaks.length ? 'CD 1' : '') : breaks.includes(from) ? 'CD ' + (++cd) : 'En plus sur ' + (a.extraName === 'Réédition' ? 'la réédition' : 'l’' + (a.extraName || 'édition').replace('Édition', 'édition')) }));
}

const loose = (s) => fold(s).replace(/œ/g, 'oe').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const twinOf = (a, t) => track(DOUBLES[loose(a.slug) + '|' + loose(t[0])] || '');

export function searchAlbums(query, max = 30) {
  const words = loose(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  index ||= list.flatMap((a) => [{ a, i: -1, hay: loose('album ' + a.title + ' ' + (a.artist || '')) }, ...[...a.tracks, ...(a.extra || [])].map((t, i) => ({ a, i, t, hay: loose(t[0] + ' ' + (t[2] || '')) }))]);
  return index.filter((x) => words.every((w) => x.hay.includes(w))).sort((x, y) => (x.i < 0 ? 0 : 1) - (y.i < 0 ? 0 : 1)).slice(0, max);
}

rebuild();

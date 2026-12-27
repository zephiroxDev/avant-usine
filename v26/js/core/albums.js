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
let info = {}, infoAsked = null, prepared = [];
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
  // Fusionner les liens audio locaux même si le serveur ne les renvoie pas encore
  const tracks = (base.tracks || []).map((t, i) => withSrc(base.slug, t, i));
  const extra = (base.extra || []).map((t, i) => withSrc(base.slug, t, tracks.length + i));
  return { ...base, tracks, extra };
};

/* ---------- Liens audio Archive.org + clés pour le lecteur / paroles ---------- */
const officialObjects = new Map(); // key → track object
/** Clé stable pour un titre officiel (utilisée par le lecteur, les paroles sync, etc.). */
export const officialKey = (a, i) => 'officiel:' + a.slug + ':' + i;
/** src d’un titre (index 4 de la row, ou cache local). */
export const srcOf = (t) => (typeof t[4] === 'string' ? t[4].trim() : '') || '';

/** Enregistre les liens audio d’un album (Studio). Persiste même si le RPC ignore le champ. */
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
        number: null, official: true, title: a.title,
        tracks: [], // rempli après
      };
      officialObjects.set(key, {
        key,
        title: t[0] + (t[2] ? ' (feat. ' + t[2] + ')' : ''),
        src, duration: t[1] || 0,
        volume: vol,
      });
    });
    // Relier les volumes (liste des clés sœurs)
    siblings.forEach((key) => {
      const obj = officialObjects.get(key);
      if (obj) obj.volume.tracks = siblings.map((k) => ({ key: k }));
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
    if (text === JSON.stringify(info)) { rebuild(); return; } // rebuild quand même pour re-fusionner les src locaux
    info = r || {}; rebuild();
    try { localStorage.setItem(INFO, text); } catch { /* stockage plein : relu à la prochaine visite */ }
    emit('album-covers');
  }).catch((e) => { if (e?.cause?.code !== 'PGRST202') infoAsked = null; rebuild(); });
  return infoAsked;
}
export const all = () => list;
export const album = (slug) => list.find((a) => a.slug === slug) || null;
export const artist = (a) => a.artist || 'JuL';
/** « avec X » pour un invité ; sur un album collectif, la liste des artistes telle quelle. */
export const guests = (a, t) => (!t[2] ? '' : a.type === 'collab' ? t[2] : 'avec ' + t[2]);
export const NO_SOUND = ''; // message d’autorisation retiré : les liens Archive.org suffisent
export const count = (a) => a.tracks.length;
export const year = (a) => (a.soon && !a.date ? 'Bientôt' : a.date.slice(0, 4) || KIND.old);
export const countText = (a) => (a.tracks.length ? a.tracks.length + ' titre' + (a.tracks.length > 1 ? 's' : '') : '');
export const dateText = (a) => { if (!a.date) return ''; const [y, m, d] = a.date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er '); };

registerExtra((key) => (key.startsWith('officiel:') ? officialObjects.get(key) || null : null));

/** Track object jouable pour un titre officiel (ou null s’il n’a pas de lien audio). */
export const officialTrack = (a, i) => officialObjects.get(officialKey(a, i)) || null;

/** Garantit qu’un titre avec src est enregistré dans le catalogue lecteur. */
export function ensureOfficial(a, i, forceSrc) {
  const rows = rowsOf(a);
  const t = rows[i];
  if (!t) return null;
  if (forceSrc && !srcOf(t)) {
    const row = t.slice(0, 4);
    while (row.length < 4) row.push('');
    row[4] = forceSrc;
    // inject into the live album object
    if (i < (a.tracks || []).length) a.tracks[i] = row;
    else if (a.extra) a.extra[i - a.tracks.length] = row;
    // persist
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

function loadExtra() {
  rpc('au_album_prep_list_27', {}).then((r) => {
    prepared = (r || []).map((x) => {
      const base = original(x.slug) || { slug: x.slug, cover: '', type: 'album' };
      return { ...base, title: x.title || base.title || x.slug, artist: x.artist || '', date: x.date || '', type: KIND[x.type] ? x.type : (base.type || 'album'),
        tracks: (x.tracks || []).map((t) => (t.feat ? [t.title, t.seconds || 0, t.feat] : [t.title, t.seconds || 0])), prep: true, soon: !x.released, own: { still: x.still || '', motion: x.motion || '', discs: x.discs || [] } });
    });
    rebuild();
  }).catch(() => {});
}

const originalBreaks = (a) => (Array.isArray(a.cuts) ? a.cuts : []);
export const breaksOf = (a) => (a.edited ? a.cuts : Array.isArray(customOf(a).discs) ? customOf(a).discs.filter((n) => n < rowsOf(a).length) : originalBreaks(a));

export function sections(a, breaks = breaksOf(a)) {
  const rows = rowsOf(a), extra = a.extra?.length ? a.tracks.length : -1;
  const cuts = [...new Set([0, ...breaks.filter((n) => n > 0 && n < rows.length), ...(extra > 0 ? [extra] : []), rows.length])].sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const from = cuts[i], to = cuts[i + 1];
    const title = from === extra && a.extraName ? a.extraName : (breaks.includes(from) ? (a.type === 'live' ? 'Partie ' + (out.length + 1) : 'CD ' + (out.filter((s) => !s.extra).length + 1)) : '');
    out.push({ title: from === 0 && !breaks.includes(0) ? '' : title, rows: rows.slice(from, to), from, extra: from === extra });
  }
  return out.length ? out : [{ title: '', rows, from: 0, extra: false }];
}

/** Si ce titre existe déjà dans un volume Avant l’usine, renvoie ce morceau. */
export const twinOf = (a, t) => {
  const name = fold(t[0]);
  const hit = DOUBLES[a.slug]?.[name] || DOUBLES[name];
  return hit ? track(hit) : null;
};

// Initialisation une fois que toutes les fonctions sont définies
rebuild();

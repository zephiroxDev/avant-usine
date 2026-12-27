// Catalogue des albums officiels, avec liens audio lorsqu'ils sont disponibles.
import { ALBUMS } from '../data/albums.js?v=202612271930';
import { rpc } from './api.js?v=202612271930';
import { emit } from './bus.js?v=202612271930';
import { fold, track } from './catalog.js?v=202612271930';
import { DOUBLES } from '../data/doubles.js?v=202612271930';
import { ALBUM_AUDIO } from '../data/album-audio.js?v=202612271705';
import { ALBUM_ARCHIVE } from '../data/album-archive.js?v=202612271705';

/* Infos corrigées par le créateur (Studio › Albums officiels) : elles remplacent celles d'origine. Gardées sur l'appareil pour s'afficher tout de suite. */
const INFO = 'au26-album-info';
let info = {}, infoAsked = null, prepared = [];
try { info = JSON.parse(localStorage.getItem(INFO) || '{}') || {}; } catch { info = {}; }
const corrected = (a) => {
  const d = info[a.slug];
  if (!d?.tracks?.length) return a;
  const rows = d.tracks.map((t) => [t.t, t.s || 0, t.f || '', t.o || '']), x = d.extra > 0 ? d.extra : rows.length;
  return { slug: a.slug, title: d.title, artist: d.artist || '', date: d.date || '', type: KIND[d.type] ? d.type : a.type, cover: a.cover, tracks: rows.slice(0, x), extra: rows.slice(x), extraName: d.extraName || 'Réédition', cuts: d.discs || [], edited: true };
};
export const original = (slug) => ALBUMS.find((a) => a.slug === slug) || null;
export const KIND = { album: 'Album', tape: 'Album gratuit', live: 'Live', collab: 'Album collectif', old: 'Net tape' };
const rank = (a) => (a.soon ? '9' : '1') + (a.date || (a.soon ? '9' : '0'));
let list = [];
const albumTrackMap = new Map();

const archiveAudio = Object.create(null);
const archiveRequests = new Map();

const archiveAudioName = (name) => {
  let value = String(name || '').split('/').pop().replace(/\\.(mp3|m4a|aac|flac|ogg|opus|wav)$/i, '');
  value = value.replace(/^\\s*(?:(?:cd|disc|disque)\\s*\\d+\\s*[-._ ]*)?\\d{1,3}\\s*[-._) ]+\\s*/i, '');
  value = fold(value).replace(/^jul\\s+/, '');
  return value.replace(/œ/g, 'oe').replace(/[^\\p{L}\\p{N}]+/gu, ' ').trim();
};

function findArchiveFile(title, files) {
  const wanted = archiveAudioName(title);
  if (!wanted) return null;
  const exact = files.filter((file) => archiveAudioName(file.name) === wanted);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) {
    const mp3 = exact.filter((file) => /\\.mp3$/i.test(file.name));
    return mp3.length === 1 ? mp3[0] : null;
  }
  const close = files.filter((file) => {
    const candidate = archiveAudioName(file.name);
    return candidate.endsWith(' ' + wanted) ||
      [' feat ', ' featuring ', ' ft ', ' avec '].some((suffix) => candidate.startsWith(wanted + suffix));
  });
  return close.length === 1 ? close[0] : null;
}

/**
 * Résout les fichiers Archive.org en arrière-plan, uniquement à l'ouverture de l'album.
 * Un échec réseau ou CORS ne bloque jamais l'affichage ni la lecture des liens déjà présents.
 */
export function loadArchiveAudio(slug) {
  const ids = ALBUM_ARCHIVE[slug];
  if (!ids?.length) return Promise.resolve(0);
  if (archiveRequests.has(slug)) return archiveRequests.get(slug);

  const current = album(slug);
  if (!current) return Promise.resolve(0);
  const rows = [...(current.tracks || []), ...(current.extra || [])];
  const manual = new Set((ALBUM_AUDIO[slug] || []).map((entry) => fold(entry.title)));
  const already = new Set([...(archiveAudio[slug] || []).map((entry) => fold(entry.title)), ...manual]);
  if (!rows.length || rows.every((row) => already.has(fold(row[0])))) return Promise.resolve(0);

  const job = Promise.all(ids.map(async (id) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('https://archive.org/metadata/' + encodeURIComponent(id), {
        mode: 'cors',
        credentials: 'omit',
        signal: controller.signal
      });
      if (!response.ok) throw Error('Archive.org indisponible (' + response.status + ').');
      const data = await response.json();
      if (!Array.isArray(data.files)) throw Error('Liste de fichiers absente pour ' + id + '.');
      return data.files
        .filter((file) => /\\.(mp3|m4a|aac|flac|ogg|opus|wav)$/i.test(file.name || '') &&
          (!file.source || file.source === 'original'))
        .map((file) => ({ id, name: file.name }));
    } finally {
      clearTimeout(timeout);
    }
  }).map((request) => request.catch(() => []))).then((groups) => {
    const files = groups.flat();
    if (!files.length) { archiveRequests.delete(slug); return 0; }
    const target = album(slug);
    if (!target) return 0;
    const targetRows = [...(target.tracks || []), ...(target.extra || [])];
    const resolved = [];
    for (const trackRow of targetRows) {
      if (already.has(fold(trackRow[0]))) continue;
      let match = null;
      for (const id of ids) {
        match = findArchiveFile(trackRow[0], files.filter((file) => file.id === id));
        if (match) break;
      }
      if (!match) continue;
      const path = String(match.name).split('/').map(encodeURIComponent).join('/');
      resolved.push({
        title: trackRow[0],
        src: 'https://archive.org/download/' + encodeURIComponent(match.id) + '/' + path
      });
    }
    if (resolved.length) {
      archiveAudio[slug] = [...(archiveAudio[slug] || []), ...resolved];
      rebuild();
      emit('album-audio');
    }
    const covered = new Set([...(archiveAudio[slug] || []).map((entry) => fold(entry.title)), ...manual]);
    if (!targetRows.every((row) => covered.has(fold(row[0])))) archiveRequests.delete(slug);
    return resolved.length;
  }).catch((error) => {
    archiveRequests.delete(slug);
    throw error;
  });

  archiveRequests.set(slug, job);
  return job;
}
function rebuild() {
  list = [...prepared, ...ALBUMS.map(corrected)].sort((x, y) => (rank(x) < rank(y) ? 1 : rank(x) > rank(y) ? -1 : 0));
  index = null;
  albumTrackMap.clear();
  for (const a of list) {
    const rows = [...(a.tracks || []), ...(a.extra || [])];
    const byTitle = new Map([...(archiveAudio[a.slug] || []), ...(ALBUM_AUDIO[a.slug] || [])].map((entry) => [fold(entry.title), entry.src]));
    const volume = { title: a.title, cover: a.own?.still || defaultCover(a, true) || '../icon-512.png', tracks: [] };
    rows.forEach((t, i) => {
      const src = byTitle.get(fold(t[0]));
      if (!src) return;
      const key = 'album:' + a.slug + ':' + i;
      albumTrackMap.set(key, { key, number: i + 1, title: t[0], feat: t[2] || '', artist: a.artist || 'JuL', src, filename: '', genius: null, lyrics: '', volume });
    });
    volume.tracks = [...albumTrackMap.values()].filter((t) => t.key.startsWith('album:' + a.slug + ':'));
  }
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
export const trackForKey = (key) => albumTrackMap.get(String(key)) || null;
export const audioKey = (a, t) => {
  const i = rowsOf(a).indexOf(t);
  const key = i < 0 ? '' : 'album:' + a.slug + ':' + i;
  return albumTrackMap.has(key) ? key : '';
};
export const audioKeys = (a) => rowsOf(a).map((_, i) => 'album:' + a.slug + ':' + i).filter((key) => albumTrackMap.has(key));
/** « avec X » pour un invité ; sur un album collectif, la liste des artistes telle quelle. */
export const guests = (a, t) => (!t[2] ? '' : a.type === 'collab' ? t[2] : 'avec ' + t[2]);
export const NO_SOUND = 'L’audio n’est pas encore relié à ce titre. Les pochettes, la tracklist et les paroles restent disponibles.';
export const count = (a) => a.tracks.length;
export const year = (a) => (a.soon && !a.date ? 'Bientôt' : a.date.slice(0, 4) || KIND.old);
export const countText = (a) => (a.tracks.length ? a.tracks.length + ' titre' + (a.tracks.length > 1 ? 's' : '') : '');
export const dateText = (a) => { if (!a.date) return ''; const [y, m, d] = a.date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er '); };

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
export function defaultCover(a, big) {
  if (!a.cover) return '';
  if (a.cover.startsWith('site:')) return new URL('../../covers/' + a.cover.slice(5) + '.webp', import.meta.url).href;
  if (a.cover.startsWith('rg:')) return 'https://coverartarchive.org/release-group/' + a.cover.slice(3) + '/front-500';
  return 'https://cdn-images.dzcdn.net/images/cover/' + a.cover + (big ? '/1000x1000-000000-90-0-0.jpg' : '/500x500-000000-80-0-0.jpg');
}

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

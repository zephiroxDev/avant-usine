// Musiques importées (« Sur cet appareil ») : fichiers audio personnels gardés sur l'appareil.
// Même base que l'ancien site et les applis (IndexedDB « au-personal-library-18 », version 1,
// tables tracks / albums / playlists, fichiers découpés et vérifiés par SHA-256) :
// les musiques déjà importées dans les applis restent disponibles après le passage à la v26.
// Rien n'est envoyé au serveur.
import { emit } from './bus.js?v=202612271930';
import { registerExtra } from './catalog.js?v=202612271930';
import { trackForKey as albumTrack } from './albums.js?v=202612272030';

const DB_NAME = 'au-personal-library-18';
const STORES = ['tracks', 'albums', 'playlists'];
const CHUNK = 1024 * 1024;
export const AUDIO_TYPES = '.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus,.webm,audio/*';
export const COVER_TYPES = '.jpg,.jpeg,.png,.webp,.gif,.avif,.mp4,.m4v,.mov,.webm,image/*,video/*';
const VIDEO_EXT = /\.(mp4|m4v|mov|webm)$/i;

/* ---------- Fichiers « possédés » : découpés en blocs de 1 Mo avec empreinte (format de l'ancien site) ---------- */
const sha = async (bytes) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) => n.toString(16).padStart(2, '0')).join('');
const encoded = new WeakMap();
async function encode(value) {
  if (value instanceof Blob) {
    if (encoded.has(value)) return encoded.get(value);
    const job = (async () => {
      const chunks = [], digests = [];
      for (let offset = 0; offset < value.size; offset += CHUNK) {
        const bytes = await value.slice(offset, offset + CHUNK).arrayBuffer();
        if (bytes.byteLength !== Math.min(CHUNK, value.size - offset)) throw Error('Copie du fichier incomplète.');
        chunks.push(bytes); digests.push(await sha(bytes));
      }
      return { auOwnedBinary: 1, mime: value.type, size: value.size, chunks, digests };
    })();
    encoded.set(value, job);
    try { return await job; } catch (e) { encoded.delete(value); throw e; }
  }
  if (Array.isArray(value)) return Promise.all(value.map(encode));
  if (value && typeof value === 'object') {
    if (value.auOwnedBinary === 1) return value;
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = await encode(v);
    return out;
  }
  return value;
}
async function decode(value) {
  if (value?.auOwnedBinary === 1) {
    if (!Number.isSafeInteger(value.size) || !Array.isArray(value.chunks) || value.chunks.length !== Math.ceil(value.size / CHUNK)) throw Error('Fichier enregistré incomplet.');
    const blob = new Blob(value.chunks, { type: value.mime || '' });
    encoded.set(blob, Promise.resolve(value));
    return blob;
  }
  if (Array.isArray(value)) return Promise.all(value.map(decode));
  if (value && typeof value === 'object' && !(value instanceof Blob)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = await decode(v);
    return out;
  }
  return value;
}

/* ---------- Base ---------- */
let dbPromise = null;
function db() {
  dbPromise ||= new Promise((ok, ko) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onerror = () => ko(r.error || Error('Stockage indisponible sur cet appareil.'));
    r.onsuccess = () => ok(r.result);
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}
async function tx(stores, mode, fn) {
  const base = await db();
  return new Promise((ok, ko) => {
    let t;
    try { t = base.transaction(stores, mode, { durability: mode === 'readwrite' ? 'strict' : 'default' }); } catch { t = base.transaction(stores, mode); }
    let result;
    try { result = fn(t); } catch (e) { t.abort(); ko(e); return; }
    t.oncomplete = () => ok(result);
    t.onerror = t.onabort = () => ko(t.error || Error('L’enregistrement sur l’appareil a échoué.'));
  });
}
/* 26.1 : chargement à la demande. À l'ouverture, on ne garde en mémoire que les informations des morceaux
   (titre, ordre, paroles…) et les petites pochettes fixes. Le son, les grandes pochettes et les pochettes
   animées ne sont lus dans la base qu'au moment où on les écoute ou les affiche (un enregistrement à la fois,
   par un curseur), pour qu'un téléphone ne sature pas avec de très gros fichiers. Le format stocké ne change pas. */
const FILES = ['blob', 'cover', 'motion'];
const SMALL = 2 * 1024 * 1024; // pochettes fixes gardées en mémoire dès l'ouverture
// Ancien site : une pochette peut être rangée comme { blob, name } plutôt que directement.
const unwrap = (v) => (v && v.auOwnedBinary !== 1 && !(v instanceof Blob) && v.blob ? { data: v.blob, name: v.name || '' } : { data: v, name: v?.name || '' });
const sizeOf = (v) => (v?.auOwnedBinary === 1 ? v.size : v instanceof Blob ? v.size : 0);
const typeOf = (v) => (v?.auOwnedBinary === 1 ? v.mime || '' : v?.type || '');
const intact = (v) => (v?.auOwnedBinary === 1 ? Number.isSafeInteger(v.size) && Array.isArray(v.chunks) && v.chunks.length === Math.ceil(v.size / CHUNK) : v instanceof Blob);

async function readMeta(name) {
  const out = [];
  await tx([name], 'readonly', (t) => {
    const req = t.objectStore(name).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return;
      const v = c.value;
      const m = { files: {} };
      for (const [k, x] of Object.entries(v)) if (!FILES.includes(k)) m[k] = x;
      for (const k of FILES) {
        if (!v[k]) continue;
        const { data, name: fileName } = unwrap(v[k]);
        const size = sizeOf(data);
        m.files[k] = { size, type: typeOf(data), name: fileName, ok: intact(data), raw: k !== 'blob' && size <= SMALL ? data : null };
      }
      out.push(m);
      c.continue();
    };
  });
  for (const m of out) {
    for (const f of Object.values(m.files)) if (f.raw) { try { f.blob = await decode(f.raw); } catch { f.ok = false; } f.raw = null; }
    if (name === 'tracks') m.unavailable = !m.files.blob || !m.files.blob.ok;
  }
  return out;
}

/** Lit un seul fichier (son ou pochette) d'un enregistrement, au moment où on en a besoin. */
async function loadFile(store, id, field) {
  let req;
  await tx([store], 'readonly', (t) => { req = t.objectStore(store).get(id); });
  const v = req.result?.[field];
  if (!v) return null;
  const { data } = unwrap(v);
  return decode(data);
}

const QUOTA = 'Plus assez de place sur cet appareil pour enregistrer ce fichier. Libère de l’espace ou supprime des musiques importées, puis réessaie.';
/** Écritures en file : une seule à la fois, fichiers encodés avant la transaction.
 *  put = enregistrement complet ; merge = ne modifie que les champs donnés (le son déjà stocké est conservé) ; delete. */
let queue = Promise.resolve();
function write(ops) {
  const job = queue.then(async () => {
    for (const op of ops) {
      if (op.method === 'put') op.value = await encode(op.value);
      if (op.method === 'merge') op.patch = await encode(op.patch);
    }
    try {
      await tx(STORES, 'readwrite', (t) => {
        for (const op of ops) {
          const s = t.objectStore(op.store);
          if (op.method === 'delete') s.delete(op.id);
          else if (op.method === 'put') s.put(op.value);
          else { const r = s.get(op.id); r.onsuccess = () => { if (r.result) s.put({ ...r.result, ...op.patch }); }; }
        }
      });
    } catch (e) {
      if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) throw Error(QUOTA);
      throw e;
    }
    for (const op of ops) forget(op.store, op.id ?? op.value?.id, op.method === 'merge' ? Object.keys(op.patch) : FILES);
    await reload();
  });
  queue = job.catch(() => {});
  return job;
}

/* ---------- État en mémoire + objets « morceau » compatibles avec le lecteur ---------- */
let state = { tracks: [], albums: [], playlists: [] };
let loaded = null;
const urls = new Map(); // blob → URL (petites pochettes gardées en mémoire)
const urlOf = (blob) => { if (!blob || !blob.size) return ''; if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob)); return urls.get(blob); };
const isVideo = (f) => !!f && ((f.type || '').startsWith('video/') || VIDEO_EXT.test(f.name || ''));
const PLACEHOLDER = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#1f1a17"/><path d="M52 36v38.5a11 11 0 1 0 6 9.8V48l22-6v26.5a11 11 0 1 0 6 9.8V30z" fill="#7e746a"/></svg>');

/* Fichiers lus à la demande : « magasin:id:champ » → adresse. Les sons sont limités aux 3 derniers écoutés. */
const loadedUrls = new Map();
const pending = new Map();
const audioOrder = [];
const keyOf = (store, id, field) => store + ':' + id + ':' + field;
function forget(store, id, fields) {
  for (const f of fields) { const k = keyOf(store, id, f); const u = loadedUrls.get(k); if (u) { URL.revokeObjectURL(u); loadedUrls.delete(k); } }
}
function fetchUrl(store, id, field) {
  const k = keyOf(store, id, field);
  if (loadedUrls.has(k)) return Promise.resolve(loadedUrls.get(k));
  if (!pending.has(k)) {
    pending.set(k, loadFile(store, id, field).then((blob) => {
      const u = blob && blob.size ? URL.createObjectURL(blob) : '';
      if (u) loadedUrls.set(k, u);
      if (u && field === 'blob') {
        if (audioOrder.includes(k)) audioOrder.splice(audioOrder.indexOf(k), 1); // réécouté : redevient le plus récent
        audioOrder.push(k);
        while (audioOrder.length > 3) { const old = audioOrder.shift(); const ou = loadedUrls.get(old); if (ou && old !== k) { URL.revokeObjectURL(ou); loadedUrls.delete(old); } }
      }
      return u;
    }).finally(() => pending.delete(k)));
  }
  return pending.get(k);
}

export function albumOf(id) { return state.albums.find((a) => a.ids?.includes(id)) || null; }
/** Où se trouvent la pochette fixe et l'animée : celles du morceau, sinon celles de son album. */
function coverSources(r) {
  const a = albumOf(r.id);
  const pick = (test) => [['tracks', r, 'cover'], ['tracks', r, 'motion'], ['albums', a, 'cover'], ['albums', a, 'motion']]
    .map(([store, rec, field]) => (rec?.files?.[field] ? { store, rec, field, f: rec.files[field] } : null))
    .filter((x) => x && test(x))[0] || null;
  // Le champ « motion » ne contient que des vidéos (même si leur type n'a pas été enregistré).
  const video = (x) => isVideo(x.f) || (x.field === 'motion' && !(x.f.type || '').startsWith('image/'));
  return { still: pick((x) => !video(x)), motion: pick(video) };
}
const sourceUrl = (s) => (!s ? '' : s.f.blob ? urlOf(s.f.blob) : loadedUrls.get(keyOf(s.store, s.rec.id, s.field)) || '');

/* Noms abîmés par une extraction de ZIP sous Windows : « Pose╠ü a╠Ç » au lieu de « Posé à ».
   Les octets UTF-8 ont été lus comme du code page 437 : on les retrouve puis on relit en UTF-8. */
const CP437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
export function repairName(s) {
  const text = String(s || '');
  if (!/[╠╬╦╩┤├┬┴│─┼╣║╗╝]/.test(text)) return text.normalize('NFC');
  const bytes = [];
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code < 128) bytes.push(code);
    else { const i = CP437.indexOf(ch); if (i < 0) return text.normalize('NFC'); bytes.push(128 + i); }
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes)).normalize('NFC'); } catch { return text.normalize('NFC'); }
}

const objects = new Map();
function toTrack(r0) {
  // Toujours lire l’enregistrement à jour : après un changement de pochette, l’objet gardé par le lecteur reste juste.
  const live = () => state.tracks.find((x) => x.id === r0.id) || r0;
  const r = r0;
  const album = albumOf(r.id);
  const siblings = album ? album.ids : state.tracks.map((t) => t.id);
  const label = repairName(album?.name || r.album || 'Sur cet appareil');
  const t = {
    key: 'local:' + r.id, id: r.id, local: true,
    number: (siblings.indexOf(r.id) + 1) || 1,
    title: repairName(r.title || r.name || 'Sans titre'), feat: '', artist: repairName(r.artist || ''),
    fullTitle: repairName(r.title || r.name || ''),
    /** Adresse du son si déjà lu ; sinon '' (appeler prepare()). */
    get src() { return loadedUrls.get(keyOf('tracks', r.id, 'blob')) || ''; },
    /** Lit le son dans la base (une seule fois) et renvoie son adresse. */
    prepare: () => fetchUrl('tracks', r.id, 'blob'),
    /** Lit les grandes pochettes (fixe, et animée si motion) ; émet « local-cover » quand elles sont prêtes. */
    async loadCovers({ motion = false } = {}) {
      const { still, motion: anim } = coverSources(live());
      const jobs = [];
      if (still && !still.f.blob) jobs.push(fetchUrl(still.store, still.rec.id, still.field));
      if (motion && anim && !anim.f.blob) jobs.push(fetchUrl(anim.store, anim.rec.id, anim.field));
      if (jobs.length) { await Promise.all(jobs); emit('local-cover', { id: r.id }); }
    },
    get hasMotion() { return !!coverSources(live()).motion; },
    get hasStill() { return !!coverSources(live()).still; },
    get coverPending() { const { still } = coverSources(live()); return !!still && !sourceUrl(still); },
    lyricsData: r.lyrics || null, plain: r.plain || '', couplets: r.couplets || null,
    duration: r.duration || 0, unavailable: !!r.unavailable,
    volume: {
      number: null, local: true, label, title: label,
      get cover() { return sourceUrl(coverSources(live()).still) || PLACEHOLDER; },
      get motion() { return sourceUrl(coverSources(live()).motion); },
      get tracks() { return siblings.map((id) => objects.get('local:' + id)).filter(Boolean); },
    },
  };
  return t;
}
function rebuild() {
  objects.clear();
  for (const r of state.tracks) objects.set('local:' + r.id, toTrack(r));
}
registerExtra((key) => { const k = String(key); return k.startsWith('local:') ? objects.get(k) || null : albumTrack(k); });

async function reload() {
  const [tracks, albums, playlists] = await Promise.all(STORES.map(readMeta));
  state = { tracks: tracks.sort((a, b) => (a.order ?? a.created ?? 0) - (b.order ?? b.created ?? 0)), albums, playlists };
  rebuild();
  emit('local');
  // Les pochettes relues remplacent les anciennes : on rend la mémoire une fois l'écran redessiné.
  const keep = new Set([...tracks, ...albums].flatMap((r) => Object.values(r.files || {}).map((f) => f.blob)));
  for (const [blob, u] of urls) if (!keep.has(blob)) { urls.delete(blob); setTimeout(() => URL.revokeObjectURL(u), 15000); }
}
/** Charge la bibliothèque (une seule fois, puis à chaque modification). */
export function ready() { loaded ||= reload().catch((e) => { loaded = null; throw e; }); return loaded; }
export const tracks = () => state.tracks.map((r) => objects.get('local:' + r.id)).filter(Boolean);
export const albums = () => state.albums.filter((a) => a.ids?.length);
export const record = (id) => state.tracks.find((t) => t.id === id) || null;

/* ---------- Infos intégrées aux fichiers (ID3 v2.3/2.4, FLAC, WAV) ---------- */
const dec = new TextDecoder();
const num = (b, p, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[p + i]; return v; };
const unsync = (b, p) => ((b[p] & 127) << 21) | ((b[p + 1] & 127) << 14) | ((b[p + 2] & 127) << 7) | (b[p + 3] & 127);
/** Texte d'une info : plusieurs valeurs séparées par un zéro (ID3 v2.4) → « A, B ». */
function tagText(b) { return rawText(b).split('\0').map((x) => x.replace(/^\uFEFF/, '').trim()).filter(Boolean).join(', '); }
function rawText(b) {
  if (!b.length) return '';
  if (b[0] === 3) return dec.decode(b.slice(1)).replace(/\0+$/, '');
  if (b[0] === 1 || b[0] === 2) {
    let data = b.slice(1); const little = b[0] === 1 && data[0] === 255;
    if (data[0] === 255 || data[0] === 254) data = data.slice(2);
    return new TextDecoder(little ? 'utf-16le' : 'utf-16be').decode(data).replace(/\0+$/, '');
  }
  return new TextDecoder('iso-8859-1').decode(b.slice(1)).replace(/\0+$/, '');
}
/** Type réel d'une image d'après ses premiers octets (les fichiers écrivent « JPG », « image/jpg »…). */
function imageType(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49) return 'image/gif';
  if (b[0] === 0x52 && b[8] === 0x57) return 'image/webp';
  return '';
}
/** 27.1 : infos des fichiers M4A (iTunes, téléphones) : atomes moov › udta › meta › ilst. */
function readMp4(b, out) {
  const kids = (from, to) => {
    const list = [];
    for (let p = from; p + 8 <= to;) {
      let size = num(b, p, 4), head = 8;
      if (size === 1) { size = num(b, p + 8, 8); head = 16; } else if (!size) size = to - p;
      if (size < head) break;
      list.push({ id: String.fromCharCode(...b.slice(p + 4, p + 8)), from: p + head, to: Math.min(to, p + size) });
      p += size;
    }
    return list;
  };
  const step = (list, id) => list.find((a) => a.id === id);
  const moov = step(kids(0, b.length), 'moov'); if (!moov) return;
  const inMoov = kids(moov.from, moov.to), udta = step(inMoov, 'udta');
  const meta = (udta && step(kids(udta.from, udta.to), 'meta')) || step(inMoov, 'meta'); if (!meta) return;
  const ilst = step(kids(meta.from + 4, meta.to), 'ilst') || step(kids(meta.from, meta.to), 'ilst'); if (!ilst) return;
  const names = { '©nam': 'title', '©ART': 'artist', '©alb': 'album', '©gen': 'genre', '©day': 'year' };
  for (const a of kids(ilst.from, ilst.to)) {
    const d = step(kids(a.from, a.to), 'data'); if (!d) continue;
    const v = b.slice(d.from + 8, d.to);
    if (names[a.id]) out[names[a.id]] = dec.decode(v).trim();
    else if (a.id === 'trkn' && v.length >= 4 && num(v, 2, 2)) out.track = String(num(v, 2, 2));
    else if (a.id === 'covr' && v.length && !out.cover) out.cover = new Blob([v], { type: imageType(v) || 'image/jpeg' });
  }
}
export function readTags(b) {
  const out = {};
  const ids = { TIT2: 'title', TPE1: 'artist', TALB: 'album', TCON: 'genre', TDRC: 'year', TYER: 'year', TRCK: 'track' };
  try {
    if (dec.decode(b.slice(0, 3)) === 'ID3' && [3, 4].includes(b[3])) {
      // Fichier « désynchronisé » (anciens logiciels) : un zéro est ajouté après chaque 0xFF.
      if (b[3] === 3 && b[5] & 128) {
        const stop = Math.min(b.length, 10 + unsync(b, 6)), clean = [...b.slice(0, 10)];
        for (let i = 10; i < stop; i++) { clean.push(b[i]); if (b[i] === 255 && b[i + 1] === 0) i++; }
        const n = clean.length - 10;
        clean[6] = n >> 21 & 127; clean[7] = n >> 14 & 127; clean[8] = n >> 7 & 127; clean[9] = n & 127;
        b = new Uint8Array(clean);
      }
      const end = Math.min(b.length, 10 + unsync(b, 6));
      let p = 10;
      if (b[5] & 64) p += b[3] === 4 ? unsync(b, p) : 4 + num(b, p, 4);
      while (p + 10 <= end) {
        const id = dec.decode(b.slice(p, p + 4)), size = b[3] === 4 ? unsync(b, p + 4) : num(b, p + 4, 4);
        if (!/^[A-Z0-9]{4}$/.test(id) || !size || p + 10 + size > end) break;
        const data = b.slice(p + 10, p + 10 + size);
        if (ids[id] && !(b[p + 9] & 15)) out[ids[id]] = tagText(data);
        // 27.1 : la description de la pochette peut être en UTF-16 (terminée par deux zéros) ou en latin : seules
        // les pochettes décrites en UTF-8 étaient reprises. La « face avant » (type 3) passe avant les autres.
        if (id === 'APIC' && !(b[p + 9] & 12)) {
          const zero = data.indexOf(0, 1), wide = data[0] === 1 || data[0] === 2;
          let q = zero + 2;
          if (wide) while (q + 1 < data.length && (data[q] || data[q + 1])) q += 2; else while (q < data.length && data[q]) q++;
          q += wide ? 2 : 1;
          if (zero > 0 && q < data.length && (!out.cover || data[zero + 1] === 3)) out.cover = new Blob([data.slice(q)], { type: imageType(data.slice(q)) || dec.decode(data.slice(1, zero)) });
        }
        p += 10 + size;
      }
    }
    if (dec.decode(b.slice(4, 8)) === 'ftyp') readMp4(b, out);
    if (dec.decode(b.slice(0, 4)) === 'fLaC') {
      let p = 4;
      while (p + 4 <= b.length) {
        const type = b[p] & 127, last = b[p] & 128, size = num(b, p + 1, 3), end = p + 4 + size;
        if (end > b.length) break;
        if (type === 4) {
          const d = new DataView(b.buffer, b.byteOffset + p + 4, size); let n = 0;
          const get = () => { const len = d.getUint32(n, true); n += 4; const s = dec.decode(b.slice(p + 4 + n, p + 4 + n + len)); n += len; return s; };
          try { get(); const count = d.getUint32(n, true); n += 4; for (let i = 0; i < count; i++) { const s = get(), k = s.indexOf('='), key = s.slice(0, k).toLowerCase(); if (['title', 'artist', 'album', 'genre', 'date', 'tracknumber'].includes(key)) out[({ date: 'year', tracknumber: 'track' })[key] || key] = s.slice(k + 1); } } catch { /* commentaires illisibles */ }
        }
        if (type === 6) {
          try { let n = p + 8; const l = num(b, n, 4); n += 4; const mime = dec.decode(b.slice(n, n + l)); n += l; const dl = num(b, n, 4); n += 4 + dl + 16; const il = num(b, n, 4); n += 4; if (n + il <= end) out.cover = new Blob([b.slice(n, n + il)], { type: mime }); } catch { /* image illisible */ }
        }
        p = end; if (last) break;
      }
    }
    if (dec.decode(b.slice(0, 4)) === 'RIFF' && dec.decode(b.slice(8, 12)) === 'WAVE') {
      let p = 12; const fields = { INAM: 'title', IART: 'artist', IPRD: 'album', IGNR: 'genre', ICRD: 'year', ITRK: 'track' };
      while (p + 8 <= b.length) {
        const size = new DataView(b.buffer, b.byteOffset + p + 4, 4).getUint32(0, true);
        if (p + 8 + size > b.length) break;
        if (dec.decode(b.slice(p, p + 4)) === 'LIST' && dec.decode(b.slice(p + 8, p + 12)) === 'INFO') {
          let q = p + 12;
          while (q + 8 <= p + 8 + size) { const id = dec.decode(b.slice(q, q + 4)), n = new DataView(b.buffer, b.byteOffset + q + 4, 4).getUint32(0, true); if (q + 8 + n > p + 8 + size) break; if (fields[id]) out[fields[id]] = dec.decode(b.slice(q + 8, q + 8 + n)).replace(/\0+$/, ''); q += 8 + n + (n % 2); }
        }
        p += 8 + size + (size % 2);
      }
    }
  } catch { /* fichier sans infos lisibles : on garde le nom du fichier */ }
  return out;
}

function audioDuration(blob) {
  return new Promise((ok, ko) => {
    const a = new Audio(); const u = URL.createObjectURL(blob);
    const done = (good) => { clearTimeout(timer); a.removeAttribute('src'); a.load(); URL.revokeObjectURL(u); good && Number.isFinite(a.duration) && a.duration > 0 ? ok(a.duration) : ko(Error('« ' + (blob.name || 'Ce fichier') + ' » n’est pas lisible sur cet appareil.')); };
    const timer = setTimeout(() => done(false), 15000);
    a.preload = 'metadata';
    a.onloadedmetadata = () => { const d = a.duration; clearTimeout(timer); URL.revokeObjectURL(u); Number.isFinite(d) && d > 0 ? ok(d) : ko(Error('« ' + (blob.name || 'Ce fichier') + ' » n’est pas lisible sur cet appareil.')); };
    a.onerror = () => done(false);
    a.src = u;
  });
}
const initialNumber = (s) => { const m = String(s || '').match(/^\s*[([]?(\d+)/); return m ? Number(m[1]) : null; };
function stripNumber(title) {
  const text = String(title || '');
  if (!/^\s*[([]?\d/.test(text)) return text;
  const r = text.replace(/^[\s\d\-–—._()[\]]+(?=\p{L})/u, '');
  return r !== text && /^\p{L}/u.test(r) ? r : text;
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/** Demande au navigateur de ne pas effacer ces fichiers quand l'appareil manque de place. */
export async function persist() {
  try { if (navigator.storage?.persisted && await navigator.storage.persisted()) return true; return !!(await navigator.storage?.persist?.()); } catch { return false; }
}

/** Place encore disponible (en octets) pour le site, ou null si l'appareil ne sait pas le dire.
 *  Certains navigateurs (Safari, applis) donnent des estimations fausses ou trop basses : on ne refuse
 *  qu'à partir d'une estimation crédible, la vraie limite étant de toute façon l'erreur de quota à l'écriture. */
export async function freeSpace() {
  try {
    const e = await navigator.storage?.estimate?.();
    if (!e || !Number.isFinite(e.quota) || !Number.isFinite(e.usage) || e.quota < 500 * 1024 * 1024) return null;
    return Math.max(0, e.quota - e.usage);
  } catch { return null; }
}

/** Longueur à lire pour trouver les infos intégrées, pochette comprise : tout le bloc ID3 ou tous les blocs
 *  de métadonnées FLAC, même au-delà de 16 Mo (grosse pochette intégrée) ; 16 Mo pour les autres formats. */
async function tagLength(file) {
  const DEFAULT = 16 * 1024 * 1024;
  try {
    const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    if (dec.decode(head.slice(0, 3)) === 'ID3') return Math.min(file.size, 10 + unsync(head, 6) + 10);
    if (dec.decode(head.slice(0, 4)) === 'fLaC') {
      let p = 4;
      for (let i = 0; i < 128 && p + 4 <= file.size; i++) {
        const b = new Uint8Array(await file.slice(p, p + 4).arrayBuffer());
        p += 4 + num(b, 1, 3);
        if (b[0] & 128) break;
      }
      return Math.min(file.size, Math.max(p, 4));
    }
  } catch { /* lecture partielle : valeur par défaut */ }
  return Math.min(file.size, DEFAULT);
}

/** Octets à lire pour les infos : le début du fichier, ou le bloc « moov » d'un M4A (souvent rangé à la fin). */
async function tagBytes(file) {
  const read = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
  try {
    const head = await read(0, 12);
    if (dec.decode(head.slice(4, 8)) === 'ftyp') {
      for (let p = 0, i = 0; p + 8 <= file.size && i < 64; i++) {
        const a = await read(p, p + 16);
        let size = num(a, 0, 4);
        if (size === 1) size = num(a, 8, 8); else if (!size) size = file.size - p;
        if (size < 8) break;
        if (dec.decode(a.slice(4, 8)) === 'moov') {
          const moov = await read(p, p + Math.min(size, 64 * 1024 * 1024)), out = new Uint8Array(16 + moov.length);
          out.set([0, 0, 0, 16, 102, 116, 121, 112]); out.set(moov, 16); // « ftyp » vide devant : readTags reconnaît le format
          return out;
        }
        p += size;
      }
    }
  } catch { /* lecture normale */ }
  return read(0, await tagLength(file));
}

/** Importe des fichiers audio. Les morceaux d'un même album (d'après leurs infos) sont regroupés. */
export async function importFiles(files, onprogress = () => {}) {
  await ready();
  const list = [...files].filter((f) => f.size > 0 && (/^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|flac|ogg|opus|webm)$/i.test(f.name)));
  if (!list.length) throw Error('Aucun fichier audio dans ta sélection.');
  persist();
  const made = [], failed = [];
  let order = Math.max(0, ...state.tracks.map((t) => t.order ?? 0));
  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    onprogress({ position: i + 1, total: list.length, name: file.name });
    try {
      const length = await audioDuration(file);
      const tags = readTags(await tagBytes(file));
      made.push({
        id: uid(), importTrack: tags.track || '', name: file.name, blob: file,
        title: repairName(tags.title || file.name.replace(/\.[^.]+$/, '')), artist: repairName(tags.artist || ''), album: repairName(tags.album || ''),
        genre: tags.genre || '', year: tags.year || '', duration: length,
        cover: tags.cover && tags.cover.size ? tags.cover : null, motion: null,
        favorite: false, lyrics: null, plain: '', created: Date.now(), order: 0,
      });
    } catch (e) { failed.push({ name: file.name, reason: e.message }); }
  }
  // Ordre : numéro de piste ou numéro en début de nom, sinon ordre de sélection.
  const ranked = made.map((t, index) => ({ t, index, n: initialNumber(t.importTrack) ?? initialNumber(t.name) ?? initialNumber(t.title) }))
    .sort((a, b) => (a.n === null && b.n === null ? a.index - b.index : a.n === null ? 1 : b.n === null ? -1 : a.n - b.n || a.index - b.index))
    .map(({ t }) => ({ ...t, title: stripNumber(t.title), order: ++order }));
  const ops = ranked.map((t) => ({ store: 'tracks', method: 'put', value: t }));
  // Albums : un par nom d'album lu dans les fichiers ; un album existant du même nom est complété.
  const byName = new Map();
  for (const t of ranked) if (t.album.trim()) { const k = t.album.trim(); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(t.id); }
  for (const [name, ids] of byName) {
    const existing = state.albums.find((a) => (a.name || '').trim() === name);
    ops.push(existing ? { store: 'albums', method: 'merge', id: existing.id, patch: { ids: [...existing.ids, ...ids] } } : { store: 'albums', method: 'put', value: { id: uid(), name, ids, cover: null, motion: null } });
  }
  if (ops.length) await write(ops);
  return { added: ranked.length, failed };
}

/** Modifie un morceau (titre, artiste, paroles, pochettes…) : seuls les champs donnés changent, le son stocké est conservé. */
export function updateTrack(id, patch) {
  if (!record(id)) return Promise.reject(Error('Morceau introuvable.'));
  return write([{ store: 'tracks', method: 'merge', id, patch }]);
}
/* Le nom du fichier n'est pas gardé dans la base : une vidéo dont l'appareil ne donne pas le type (fréquent pour
   les .mov) serait relue comme une image. On fixe donc le type d'après l'extension avant l'enregistrement. */
const VIDEO_TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };
const IMAGE_TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' };
function typed(file) {
  if (!file || file.type) return file;
  const ext = (file.name || '').split('.').pop().toLowerCase();
  const type = VIDEO_TYPES[ext] || IMAGE_TYPES[ext];
  return type ? new File([file], file.name, { type }) : file;
}
/** Pochette d'un morceau : image fixe ou vidéo courte (pochette animée). null pour la retirer. */
export function setCover(id, file) {
  const r = record(id);
  if (!r) return Promise.reject(Error('Morceau introuvable.'));
  if (!file) return updateTrack(id, { cover: null, motion: null });
  file = typed(file);
  return isVideo(file) ? updateTrack(id, { motion: file }) : updateTrack(id, { cover: file });
}
export function setAlbumCover(albumId, file) {
  const a = state.albums.find((x) => x.id === albumId);
  if (!a) return Promise.reject(Error('Album introuvable.'));
  file = typed(file);
  const patch = !file ? { cover: null, motion: null } : isVideo(file) ? { motion: file } : { cover: file };
  return write([{ store: 'albums', method: 'merge', id: albumId, patch }]);
}
/** 27.0 : change un morceau d'album. to = null (titre à l'unité) ou { id?, name }. Un album vidé disparaît. */
export function setAlbum(id, to) {
  const r = record(id);
  if (!r) return Promise.reject(Error('Morceau introuvable.'));
  const ops = [];
  const from = albumOf(id);
  const target = to && state.albums.find((a) => a.id === to.id || a.name === to.name);
  if (from && target && from.id === target.id) return Promise.resolve();
  if (from) {
    const rest = from.ids.filter((x) => x !== id);
    // Un album vidé qui a sa propre pochette est gardé vide (invisible) : « Annuler » la retrouve.
    ops.push(rest.length || from.files?.cover || from.files?.motion ? { store: 'albums', method: 'merge', id: from.id, patch: { ids: rest } } : { store: 'albums', method: 'delete', id: from.id });
  }
  if (target) ops.push({ store: 'albums', method: 'merge', id: target.id, patch: { ids: [...(target.ids || []), id] } });
  else if (to) ops.push({ store: 'albums', method: 'put', value: { id: to.id || crypto.randomUUID(), name: to.name, ids: [id], created: Date.now() } });
  ops.push({ store: 'tracks', method: 'merge', id, patch: { album: to?.name || '' } });
  return write(ops);
}
/** Supprime des morceaux (et les retire de leurs albums et playlists). */
export function removeTracks(ids) {
  const gone = new Set(ids);
  const ops = ids.map((id) => ({ store: 'tracks', method: 'delete', id }));
  for (const g of state.albums) if (g.ids?.some((x) => gone.has(x))) {
    const rest = g.ids.filter((x) => !gone.has(x));
    ops.push(rest.length ? { store: 'albums', method: 'merge', id: g.id, patch: { ids: rest } } : { store: 'albums', method: 'delete', id: g.id });
  }
  for (const p of state.playlists) if (p.ids?.some((x) => gone.has(x))) ops.push({ store: 'playlists', method: 'merge', id: p.id, patch: { ids: p.ids.filter((x) => !gone.has(x)) } });
  return write(ops);
}

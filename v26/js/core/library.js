// Favoris et playlists. Même format et mêmes clés que l'ancien site :
// invité → 'au-library-v1', membre → 'au-library-user:<id>' + synchronisation serveur avec révision.
import { store, emit } from './bus.js?v=202612271800';
import { rpc } from './api.js?v=202612271800';
import { track } from './catalog.js?v=202612271800';

let userId = null;
let favorites = new Set();
let playlists = [];
let revision = 0;
let base = null;        // 27.1 : dernière version connue du compte (pour fusionner sans rien perdre)
let dirty = false;      // des changements ne sont pas encore sur le compte
let loading = false;    // lecture du compte en cours : rien n'est envoyé avant sa fin
let saveTimer = 0;
let saving = false;

const keyFor = (id) => (id ? 'au-library-user:' + id : 'au-library-v1');
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2));

// Règles du serveur (au_account_library_save) : un seul élément refusé et plus rien ne s'enregistrait sur le compte.
const KEY_OK = /^[1-9]\d{0,3}:[1-9]\d{0,3}$/;
const ID_OK = /^[A-Za-z0-9_-]{1,80}$/;
export const MAX_PLAYLISTS = 50;  // au-delà, les playlists disparaissaient au rechargement
export const MAX_KEYS = 500;      // morceaux par playlist
export const MAX_NAME = 60;
const uniq = (list) => [...new Set(list)];

function clean(source) {
  const fav = Array.isArray(source?.favorites) ? uniq(source.favorites.filter((k) => typeof k === 'string')) : [];
  const ids = new Set();
  const pls = Array.isArray(source?.playlists)
    ? source.playlists
        .filter((p) => p && typeof p.name === 'string' && Array.isArray(p.keys))
        .slice(0, MAX_PLAYLISTS)
        .map((p) => {
          let id = String(p.id ?? '');
          if (!ID_OK.test(id)) id = id.replace(/[^\w-]/g, '-').slice(0, 80);
          if (!id || ids.has(id)) id = uid();
          ids.add(id);
          return { id, name: p.name.trim().slice(0, MAX_NAME).trim() || 'Playlist', keys: uniq(p.keys.filter((k) => typeof k === 'string')).slice(0, MAX_KEYS) };
        })
    : [];
  return { favorites: fav, playlists: pls };
}
/** Ce qui part sur le compte : les musiques importées restent sur l'appareil. */
function forAccount(data) {
  return { favorites: data.favorites.filter((k) => KEY_OK.test(k)).slice(0, 2000), playlists: data.playlists.map((p) => ({ ...p, keys: p.keys.filter((k) => KEY_OK.test(k)) })) };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Fusion d'une liste : version du compte, moins ce qui a été retiré ici, plus ce qui a été ajouté ici. */
function mergeKeys(was, mine, theirs) {
  const out = theirs.filter((k) => mine.includes(k) || !was.includes(k));
  for (const k of mine) if (!was.includes(k) && !out.includes(k)) out.push(k);
  // Ordre changé ici : on le garde, les ajouts de l'autre appareil vont à la fin.
  if (same(was, mine)) return out;
  return [...mine.filter((k) => out.includes(k)), ...out.filter((k) => !mine.includes(k))];
}
/** 27.1 : réunit les changements de cet appareil et ceux d'un autre, au lieu d'en perdre un des deux. */
function merge(was, mine, theirs) {
  const find = (list, id) => list.find((p) => p.id === id);
  const playlists = [];
  for (const t of theirs.playlists) {
    const w = find(was.playlists, t.id), m = find(mine.playlists, t.id);
    if (!m) { if (!w) playlists.push(t); continue; } // supprimée ici
    playlists.push({ id: t.id, name: w && m.name !== w.name ? m.name : t.name, keys: mergeKeys(w?.keys || [], m.keys, t.keys) });
  }
  for (const m of mine.playlists) {
    if (find(theirs.playlists, m.id)) continue;
    const w = find(was.playlists, m.id);
    if (!w || !same(forAccount({ favorites: [], playlists: [m] }).playlists[0], w)) playlists.push(m); // nouvelle, ou modifiée ici depuis
  }
  return { favorites: mergeKeys(was.favorites, mine.favorites, theirs.favorites), playlists };
}

function apply(data) {
  const c = clean(data);
  favorites = new Set(c.favorites);
  playlists = c.playlists;
  emit('library');
}

export const snapshot = () => ({ favorites: [...favorites], playlists: JSON.parse(JSON.stringify(playlists)) });

function remember() {
  store.set(keyFor(userId), snapshot());
  if (userId) store.set('au-account-cache:' + userId, { library: snapshot(), revision, dirty, base });
}
function persist() {
  dirty = !!userId;
  remember();
  emit('library');
  if (userId) { clearTimeout(saveTimer); saveTimer = setTimeout(push, 700); }
}

export function loadGuest() { userId = null; base = null; dirty = false; loading = false; clearTimeout(saveTimer); apply(store.get(keyFor(null), {})); }

/** Connexion d'un membre : récupère la version du compte (le cache local sert pendant le chargement),
 *  puis y ajoute les changements faits ici qui n'avaient pas pu être envoyés (hors ligne, page fermée trop vite). */
export async function useAccount(id) {
  clearTimeout(saveTimer);
  userId = id;
  const cache = store.get('au-account-cache:' + id);
  loading = false;
  apply(cache?.library || store.get(keyFor(id), {}));
  revision = Number(cache?.revision) || 0;
  base = forAccount(clean(cache?.base || cache?.library || snapshot()));
  dirty = !!(cache?.dirty && cache.base);
  await pull();
}

async function pull() {
  const id = userId;
  if (!id || loading) return;
  loading = true;
  try {
    const data = await rpc('au_account_library_get');
    if (userId === id && data) adoptRemote(data);
  } catch { /* hors ligne : la copie locale reste utilisable */ }
  if (userId !== id) return;
  loading = false;
  if (dirty) push();
}

function adoptRemote(data) {
  const theirs = clean(data.library || {});
  const merged = merge(base || { favorites: [], playlists: [] }, snapshot(), theirs);
  revision = Number(data.revision) || 0;
  base = forAccount(theirs);
  apply(merged);
  dirty = !same(forAccount(snapshot()), base);
  remember();
}

async function push() {
  if (!userId || saving || loading || !dirty) return; // un envoi en cours renvoie lui-même ce qui a changé entre-temps
  const id = userId;
  saving = true;
  let again = false;
  try {
    for (let tries = 0; tries < 4 && dirty && userId === id; tries++) {
      const payload = forAccount(snapshot());
      const data = await rpc('au_account_library_save', { p_library: payload, p_revision: revision });
      if (userId !== id) break;
      if (data?.conflict) { adoptRemote(data); continue; } // un autre appareil a enregistré avant : on réunit les deux
      revision = Number(data?.revision) || revision;
      base = payload;
      dirty = !same(forAccount(snapshot()), payload);
      remember();
    }
    again = dirty || userId !== id;
  } catch { /* gardé sur l'appareil : renvoyé au retour du réseau, au prochain changement ou à la prochaine visite */ }
  saving = false;
  if (again && userId && dirty) { clearTimeout(saveTimer); saveTimer = setTimeout(push, 1500); }
}
// Au retour du réseau : on relit le compte s'il n'avait pas pu l'être, puis on envoie.
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (userId && !saving) pull(); });

/** Restauration d'une sauvegarde : remplace favoris et playlists d'un coup (puis synchronise si connecté). */
export function replaceAll(data) { apply(data); persist(); }

export const isFavorite = (key) => favorites.has(key);
export const favoriteKeys = () => [...favorites].filter((k) => track(k));
export function toggleFavorite(key) {
  if (favorites.has(key)) favorites.delete(key); else favorites.add(key);
  persist();
  return favorites.has(key);
}

export const allPlaylists = () => playlists;
export const isFull = (id) => (playlist(id)?.keys.length || 0) >= MAX_KEYS;
export const playlist = (id) => playlists.find((p) => p.id === id) || null;
export function createPlaylist(name) {
  if (playlists.length >= MAX_PLAYLISTS) return null;
  const p = { id: uid(), name: String(name).trim().slice(0, MAX_NAME), keys: [] };
  playlists.push(p);
  persist();
  return p;
}
export function renamePlaylist(id, name) { const p = playlist(id); if (p) { p.name = String(name).trim().slice(0, MAX_NAME); persist(); } }
export function deletePlaylist(id) {
  const i = playlists.findIndex((p) => p.id === id);
  if (i < 0) return null;
  const [removed] = playlists.splice(i, 1);
  persist();
  return { removed, index: i };
}
export function restorePlaylist({ removed, index }) { playlists.splice(Math.min(index, playlists.length), 0, removed); persist(); }
export function addToPlaylist(id, key) { const p = playlist(id); if (!p || p.keys.includes(key) || p.keys.length >= MAX_KEYS) return false; p.keys.push(key); persist(); return true; }
export function removeFromPlaylist(id, key) { const p = playlist(id); if (!p) return; p.keys = p.keys.filter((k) => k !== key); persist(); }
export function movePlaylistItem(id, from, to) {
  const p = playlist(id); if (!p || to < 0 || to >= p.keys.length) return;
  const [k] = p.keys.splice(from, 1); p.keys.splice(to, 0, k); persist();
}

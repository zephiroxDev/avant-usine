// Catalogue : version publiée sur le serveur (au_catalog_read), avec repli sur le fichier local du site.
import { rpc } from './api.js?v=202701012130';
import { store, emit } from './bus.js?v=202701012130';

const CACHE = 'au26-catalog';
let volumes = [];
const byKey = new Map();

/** Les chemins du catalogue sont relatifs à la racine du site (./cover-01.webp) : la v26 vit un dossier plus bas. */
const asset = (p) => (p && p.startsWith('./') ? '../' + p.slice(2) : p || '');

/** 26.5.1 : sur le serveur, les morceaux 2 à 9 du volume 3 pointent vers « 2 - Révolution.mp3 » alors que le fichier
 *  d'Archive.org s'appelle « 02 - Révolution.mp3 » (erreur 404 : le son ne se chargeait jamais). On remet le zéro. */
const fixSrc = (s) => (typeof s === 'string' ? s.replace(/(archive\.org\/download\/[^/]+\/)(\d)(%20-%20)/, '$10$2$3') : s);

/** « Ça m'a mis dedans » (vol. 3) : les invités sont Alkpote et Nono (« Nino » est une faute du catalogue ; le nom du fichier audio ne change pas). */
const fixTitle = (s) => (/mis dedans/.test(s || '') ? s.replace(/\bNino\b/, 'Alkpote & Nono') : s);

/** "Soleil ( feat.Kalif Hardcore & Soso Maness )" → titre propre + invités séparés. */
function splitTitle(raw) {
  const title = String(raw || '').replace(/\s+/g, ' ').trim();
  const m = /^(.*?)\s*[([]\s*(?:feat\.?|ft\.?)\s*([^)\]]+?)\s*[)\]]\s*$/i.exec(title);
  if (!m) return { title, feat: '' };
  return { title: m[1].trim(), feat: m[2].replace(/\s*&\s*/g, ' & ').replace(/\s+/g, ' ').trim() };
}

function normalise(list) {
  volumes = [];
  byKey.clear();
  for (const raw of list || []) {
    const n = Number(raw.number);
    const vol = {
      number: n,
      label: 'Volume ' + n,
      title: 'Avant l’usine · Vol. ' + n,
      cover: asset(raw.cover || `./cover-${String(n).padStart(2, '0')}.webp`),
      motion: asset(raw.motion || ''),
      zip: raw.zip || '',
      tracks: [],
    };
    for (const t of raw.tracks || []) {
      const { title, feat } = splitTitle(fixTitle(t.title));
      const track = {
        key: n + ':' + t.number,
        number: Number(t.number),
        title, feat,
        fullTitle: fixTitle(t.title),
        artist: t.artist || 'JuL',
        src: fixSrc(t.src),
        filename: t.filename || '',
        genius: t.genius || null,
        lyrics: typeof t.lyrics === 'string' ? t.lyrics : '',
        volume: vol,
      };
      vol.tracks.push(track);
      byKey.set(track.key, track);
    }
    vol.tracks.sort((a, b) => a.number - b.number);
    volumes.push(vol);
  }
  volumes.sort((a, b) => a.number - b.number);
}

async function staticCatalog() {
  // Repli : le fichier historique du site déclare `const COLLECTION = [...]`.
  const text = await fetch('../collection-13v08.js', { cache: 'no-cache' }).then((r) => r.text());
  const json = text.slice(text.indexOf('['), text.lastIndexOf(']') + 1);
  return JSON.parse(json);
}

/** Affiche tout de suite (mémoire locale ou fichier du site), puis met à jour depuis le serveur en arrière-plan. */
export async function loadCatalog(wait = false) {
  const cached = store.get(CACHE);
  // Catalogue déjà affiché (« Actualiser ») : le relire effaçait les liens ZIP complétés par fillZips().
  if (wait && volumes.length) { /* rien */ } else if (cached?.length) normalise(cached);
  else { try { normalise(await staticCatalog()); } catch { /* le serveur prendra le relais */ } }
  const refresh = rpc('au_catalog_read').then((fresh) => {
    if (!Array.isArray(fresh) || !fresh.length) return false;
    const changed = JSON.stringify(fresh) !== JSON.stringify(cached);
    store.set(CACHE, fresh);
    if (changed) { normalise(fresh); fillZips(); emit('catalog'); }
    return true;
  }).catch(() => false);
  if (wait) return refresh; // bouton « Actualiser » : on attend la réponse du serveur
  if (!volumes.length) await refresh;
  fillZips();
}

/** Les liens ZIP vérifiés vivent dans le fichier du site : on complète ceux que le serveur ne fournit pas. */
let zipMap = null;
async function fillZips() {
  try {
    zipMap ||= Object.fromEntries((await staticCatalog()).map((v) => [Number(v.number), v.zip || '']));
    let changed = false;
    for (const v of volumes) if (!v.zip && zipMap[v.number]) { v.zip = zipMap[v.number]; changed = true; }
    if (changed) emit('catalog');
  } catch { /* sans ZIP */ }
}

export const allVolumes = () => volumes;
export const available = () => volumes.filter((v) => v.tracks.length);
export const upcoming = () => volumes.filter((v) => !v.tracks.length);
export const volume = (n) => volumes.find((v) => v.number === Number(n)) || null;
// Musiques importées (« local:<id> ») : fournies par core/local.js, sans dépendance circulaire.
let extra = () => null;
export const registerExtra = (fn) => { extra = fn; };
// 26.2 : morceaux d'un volume en préparation déjà révélés et écoutables (fournis par core/prep.js).
const prepTracks = new Map(); // clé → morceau
const prepByVolume = new Map(); // numéro → [morceaux]
export function setPrepTracks(n, list) {
  for (const t of prepByVolume.get(n) || []) prepTracks.delete(t.key);
  prepByVolume.set(n, list);
  for (const t of list) prepTracks.set(t.key, t);
}
export const prepTracksOf = (n) => prepByVolume.get(Number(n)) || [];
export const track = (key) => byKey.get(String(key)) || prepTracks.get(String(key)) || extra(String(key)) || null;
export const allTracks = () => volumes.flatMap((v) => v.tracks);
export const trackCount = () => byKey.size;
/** 27.0 : « 118 morceaux » compté au moment de l'affichage (jamais écrit en dur). */
export const countText = (n) => n + (n > 1 ? ' morceaux' : ' morceau');
// Le nombre de morceaux suit le serveur sans recharger le site : relu au retour sur l'onglet, toutes les 5 minutes au plus.
let readAt = Date.now();
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || Date.now() - readAt < 300000) return;
  readAt = Date.now();
  loadCatalog(true).catch(() => {});
});

/** Comparaison sans accents ni casse. */
export const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();

// 26.4 : la ponctuation ne bloque plus (« qu est » trouve « Qu’est-c’tu… »).
const loose = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function search(query) {
  const q = fold(query);
  if (!q) return [];
  // « vol 2 », « volume 2 », « vol.2 » : seulement les morceaux de ce volume (le reste de la recherche s'applique dedans).
  let vol = 0;
  const rest = loose(query).replace(/\bvol(?:ume)?\s*(\d+)\b/, (_, n) => { vol = Number(n); return ' '; }).trim();
  const words = rest ? rest.split(' ') : [];
  return allTracks()
    .map((t) => {
      if (vol && t.volume.number !== vol) return null;
      const text = t.title + ' ' + t.feat + ' ' + t.volume.label + ' vol ' + t.volume.number;
      const hay = loose(text) + ' ' + loose(t.title).replace(/ /g, '');
      if (!words.every((w) => hay.includes(w))) return null;
      const title = fold(t.title);
      const score = title === q ? 0 : title.startsWith(q) ? 1 : title.includes(q) ? 2 : 3;
      return { t, score };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score || a.t.volume.number - b.t.volume.number || a.t.number - b.t.number)
    .map((x) => x.t);
}

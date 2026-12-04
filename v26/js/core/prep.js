// Volumes préparés à l'avance (patch 26.2). Le serveur (au_volume_prep_public_26) ne renvoie que ce qui est
// déjà révélé : titres programmés dont l'heure est passée, nombre de morceaux s'il est public, liens audio prêts.
// Rien de secret n'arrive jamais dans le navigateur. Tant que la fonction n'existe pas sur le serveur, tout reste caché.
import { rpc } from './api.js?v=202612050100';
import { emit } from './bus.js?v=202612050100';
import * as cat from './catalog.js?v=202612050100';

export const RICKROLL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
let data = new Map(); // numéro → { release_at, released, count, tracks }
let loading = null;
let supported = null; // null = inconnu ; false = serveur sans la 26.2

const missing = (e) => e?.cause?.code === 'PGRST202' || /Could not find the function/i.test(e?.cause?.message || '');

/** Lit l'état public des volumes préparés (une fois, puis à la demande avec force). */
export function loadPrep(force = false) {
  if (supported === false) return Promise.resolve(data);
  if (loading && !force) return loading;
  loading = rpc('au_volume_prep_public_26').then((list) => {
    supported = true;
    data = new Map((Array.isArray(list) ? list : []).map((v) => [Number(v.number), v]));
    for (const [n, v] of data) registerTracks(n, v);
    emit('prep');
    return data;
  }).catch((e) => { if (missing(e)) supported = false; loading = null; return data; });
  return loading;
}

export const prepOf = (n) => data.get(Number(n)) || null;
export const isSupported = () => supported === true;

/** Les morceaux révélés et écoutables avant la sortie deviennent lisibles par le lecteur (clé « volume:piste »). */
function registerTracks(n, v) {
  const vol = cat.volume(n);
  if (!vol || vol.tracks.length) return; // volume déjà au catalogue : le catalogue fait foi
  cat.setPrepTracks(n, (v.tracks || []).filter((t) => t.playable && t.src).map((t) => ({
    key: n + ':' + t.number, number: Number(t.number), title: t.title, feat: t.feat || '',
    fullTitle: t.title + (t.feat ? ' (feat. ' + t.feat + ')' : ''), artist: 'JuL', src: t.src,
    filename: decodeURIComponent(String(t.src).split('/').pop() || ''), genius: null, lyrics: '', volume: vol, prep: true,
  })));
}

/** Date et heure lisibles, dans le fuseau de l'appareil (avec son nom pour lever toute ambiguïté). */
export function whenText(iso) {
  try {
    return new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
  } catch { return ''; }
}

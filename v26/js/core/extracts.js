// Extraits joués en arrière-plan, sans panneau : celui choisi par le créateur (Archive.org, 30 s au plus), sinon celui de Deezer.
// L'API Deezer ne répond aux sites qu'en JSONP (un script). Il tourne dans un cadre isolé (sandbox) : il ne voit ni la page ni le compte.
import { emit } from './bus.js?v=202612260018';
import { clipOf, CLIP_MAX } from './albums.js?v=202612260018';
import * as player from './player.js?v=202612260018';

const audio = new Audio();
audio.preload = 'auto';
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';
const FRESH = 10 * 60 * 1000; // les adresses des extraits expirent vite
const cache = new Map(); // numéro Deezer → { at, list: Promise<[{ title, url }]> }
let now = null, turn = 0; // now : { slug, i, next }
const flat = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(.*?\)|feat\..*$/g, '').replace(/[^a-z0-9]/g, '');

function ask(id) {
  return new Promise((done, fail) => {
    const box = document.createElement('iframe');
    box.setAttribute('sandbox', 'allow-scripts'); box.hidden = true; box.title = 'Deezer';
    const end = (list) => { clearTimeout(timer); removeEventListener('message', heard); box.remove(); if (list) done(list); else fail(new Error('Deezer ne répond pas.')); };
    const heard = (e) => {
      if (e.source !== box.contentWindow) return;
      const rows = Array.isArray(e.data?.data) ? e.data.data : null;
      end(rows && rows.map((t) => ({ title: String(t.title || ''), url: /^https:\/\/[a-z0-9.-]+\.dzcdn\.net\//.test(t.preview || '') ? t.preview : '' })));
    };
    const timer = setTimeout(() => end(null), 10000);
    addEventListener('message', heard);
    box.srcdoc = '<script>function cb(d){parent.postMessage(d,"*")}<\/script><script src="https://api.deezer.com/album/' + Number(id) + '/tracks?limit=100&output=jsonp&callback=cb" onerror="cb(null)"><\/script>';
    document.body.append(box);
  });
}
function listOf(id) {
  const c = cache.get(id);
  if (c && Date.now() - c.at < FRESH) return c.list;
  const list = ask(id);
  cache.set(id, { at: Date.now(), list });
  list.catch(() => cache.delete(id));
  return list;
}
/** Adresse de l'extrait du titre n° i (les titres en plus d'une réédition viennent du disque réédité). */
async function urlOf(a, i) {
  const extra = i >= a.tracks.length, t = extra ? a.extra[i - a.tracks.length] : a.tracks[i];
  const list = await listOf(extra ? a.deezerExtra : a.deezer), name = flat(t[0]);
  const same = (x) => x && flat(x.title) === name;
  return ((!extra && same(list[i]) ? list[i] : list.find(same)) || (!extra && list.length === a.tracks.length ? list[i] : null))?.url || '';
}

const onDeezer = (a, i) => Boolean(i < a.tracks.length ? a.deezer : a.deezerExtra);
export const has = (a, i = 0) => Boolean(clipOf(a, i)) || onDeezer(a, i);
export const playing = () => now;
/** Prépare la liste à l'ouverture de la page, pour que l'extrait parte dès qu'on touche un titre. */
export const warm = (a) => { if (a.deezer) listOf(a.deezer).catch(() => {}); };

export function stop() { turn++; if (!now) return; now = null; audio.pause(); audio.removeAttribute('src'); emit('extract'); }

/** Lance l'extrait choisi. false s'il ne se lit pas, tarde trop ou dépasse la durée d'un extrait : Deezer prend le relais. */
function playClip(url) {
  return new Promise((done) => {
    const end = (ok) => { clearTimeout(timer); audio.removeEventListener('loadedmetadata', known); audio.removeEventListener('error', bad); done(ok); };
    const known = () => { const ok = audio.duration <= CLIP_MAX; if (!ok) audio.pause(); end(ok); };
    const bad = () => end(false);
    const timer = setTimeout(bad, 12000);
    audio.addEventListener('loadedmetadata', known); audio.addEventListener('error', bad);
    audio.volume = player.el.volume;
    audio.src = url;
    audio.play().catch((e) => { if (e?.name === 'NotAllowedError') end(false); });
  });
}

/** Lance l'extrait ; `next(i)` donne le titre suivant ou -1. Renvoie false si l'extrait n'existe pas. */
export async function play(a, i, next) {
  const mine = ++turn;
  player.el.pause();
  audio.pause();
  now = { slug: a.slug, i, next, a };
  emit('extract');
  const clip = clipOf(a, i);
  if (clip) {
    const ok = await playClip(clip);
    if (mine !== turn || ok) return true;
    if (!onDeezer(a, i)) { stop(); return false; }
  }
  const ready = cache.get(i < a.tracks.length ? a.deezer : a.deezerExtra);
  if (!ready) { audio.src = SILENCE; audio.play().catch(() => {}); } // garde l'autorisation du toucher (iPhone) pendant l'attente
  let url = '';
  try { url = await urlOf(a, i); } catch { /* même message que sans extrait */ }
  if (mine !== turn) return true;
  if (!url) { stop(); return false; }
  audio.volume = player.el.volume;
  audio.src = url;
  try { await audio.play(); } catch (e) { if (mine === turn && e?.name !== 'AbortError') { cache.clear(); stop(); return false; } }
  return true;
}
audio.addEventListener('ended', () => {
  if (!now || audio.src.startsWith('data:')) return;
  const { a, i, next } = now, n = next ? next(i) : -1;
  if (n < 0) stop(); else play(a, n, next).then((ok) => { if (!ok) stop(); });
});
player.el.addEventListener('play', stop); // la musique du site repart : jamais deux sons à la fois

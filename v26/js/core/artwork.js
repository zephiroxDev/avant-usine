// 26.6 : pochette pour les commandes du système (écran verrouillé, Windows, macOS, Android).
// Le système ne sait pas lire les adresses internes d'une musique importée (« blob: »), les images SVG ni les vidéos :
// on lui donne une vraie image JPEG de 512 px, fabriquée une fois par pochette.
const SIZE = 512;
const made = new Map(); // adresse de la pochette → Promise<image JPEG en texte>
const ICON = () => ({ src: new URL('../icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' });

function draw(source, w, h) {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  const side = Math.min(w, h); // carré centré, sans déformer
  g.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIZE, SIZE);
  return c.toDataURL('image/jpeg', 0.86);
}
function fromImage(url) {
  return new Promise((ok, ko) => {
    const img = new Image();
    img.onload = () => { try { ok(draw(img, img.naturalWidth || SIZE, img.naturalHeight || SIZE)); } catch (e) { ko(e); } };
    img.onerror = () => ko(Error('Pochette illisible.'));
    img.src = url;
  });
}
/** Pochette animée seulement : on prend une image du début de la vidéo. */
function fromVideo(url) {
  return new Promise((ok, ko) => {
    const v = document.createElement('video');
    const end = (fn, x) => { clearTimeout(timer); v.removeAttribute('src'); v.load(); fn(x); };
    const timer = setTimeout(() => end(ko, Error('Pochette illisible.')), 8000);
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onloadeddata = () => { v.currentTime = Math.min(0.1, (v.duration || 1) / 2); };
    v.onseeked = () => { try { const d = draw(v, v.videoWidth, v.videoHeight); end(ok, d); } catch (e) { end(ko, e); } };
    v.onerror = () => end(ko, Error('Pochette illisible.'));
    v.src = url;
  });
}

/** Pochette d'un morceau, lisible par le système : { src, sizes, type }. */
export async function systemCover(t) {
  if (!t.local) return { src: new URL(t.volume.cover, location.href).href, sizes: '512x512', type: 'image/webp' };
  try {
    if (t.coverPending || (!t.hasStill && t.hasMotion)) await t.loadCovers({ motion: !t.hasStill });
    const still = t.hasStill ? t.volume.cover : '';
    const url = still || t.volume.motion;
    if (!url) return ICON();
    if (!made.has(url)) {
      if (made.size > 20) made.clear();
      const job = still ? fromImage(url) : fromVideo(url);
      made.set(url, job);
      job.catch(() => made.delete(url));
    }
    return { src: await made.get(url), sizes: SIZE + 'x' + SIZE, type: 'image/jpeg' };
  } catch { return ICON(); }
}

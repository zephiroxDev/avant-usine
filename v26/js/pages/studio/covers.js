// Studio : infos (album-info.js) et pochettes des albums officiels. Les fichiers partent tels quels, sans aucune compression.
import { h } from '../../core/dom.js?v=202701010010';
import { act, upload, removeFile } from '../../core/api.js?v=202701010010';
import * as albums from '../../core/albums.js?v=202701010010';
import { still, heroCover } from '../../ui/album.js?v=202701010010';
import { progressButton } from '../../ui/motion.js?v=202701010010';
import { albumInfo } from './album-info.js?v=202701010010';
import { toast, confirm } from '../../ui/overlay.js?v=202701010010';

export const BUCKET = 'au-album-covers', MAX = 50 * 1024 * 1024;
export const TYPES = { still: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' }, motion: { 'video/mp4': 'mp4', 'video/webm': 'webm', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' } };
export const mb = (n) => (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';

export async function pochettes(box) {
  const [ready] = await Promise.all([albums.loadCovers(true), albums.loadInfo(true)]);
  if (!ready) { box.replaceChildren(h('p.empty', { text: 'Le serveur n’a pas encore reçu cette nouveauté, ou ne répond pas. Réessaie plus tard.' })); return; }
  const wanted = new URLSearchParams(location.hash.split('?')[1] || '').get('album');
  if (albums.album(wanted) && !albums.album(wanted).prep) one(albums.album(wanted)); else grid();

  function grid() {
    box.replaceChildren(h('p.note', { text: 'Choisis un album. Tu peux corriger ses infos et sa tracklist, et changer sa pochette.' }),
      h('div.grid-vol', albums.all().filter((a) => !a.prep).map((a) => {
        const c = albums.customOf(a);
        return h('button.vol', { type: 'button', onclick: () => { one(a); window.scrollTo(0, 0); } }, still(a), h('div', h('h3', { text: a.title }), h('p', { text: (a.edited ? 'Infos corrigées · ' : '') + (c.motion ? 'Ta version animée' : c.still ? 'Ta pochette' : 'Pochette d’origine') })));
      })));
  }

  function one(a) {
    const c = albums.customOf(a);
    box.replaceChildren(
      h('button.btn.btn-soft.btn-sm', { type: 'button', style: { justifySelf: 'start' }, text: '‹ Tous les albums', onclick: grid }),
      h('div.vol-head', { style: { padding: '0' } }, h('div.album-cover', heroCover(a)),
        h('div.vol-meta', h('h3', { style: { fontSize: '26px' }, text: a.title }), h('p.note', { text: albums.dateText(a) }))),
      albumInfo(a, () => { one(albums.album(a.slug)); window.scrollTo(0, 0); }),
      part(a, 'still', 'Pochette fixe', 'Image JPG, PNG, WebP, AVIF ou GIF. Elle s’affiche dans les listes et avant l’animation.'),
      part(a, 'motion', 'Version animée', 'Vidéo MP4 ou WebM (ou image animée). Elle s’affiche en grand sur la page de l’album, sans le son.'),
      h('p.note', { text: 'Le fichier garde sa qualité d’origine : rien n’est compressé. Envoi direct : 50 Mo au plus par fichier. Pour une version plus lourde, mets-la sur Archive.org puis colle le lien direct du fichier.' }),
      c.still || c.motion ? h('button.btn.btn-danger.btn-sm', { type: 'button', style: { justifySelf: 'start' }, text: 'Remettre la pochette originale', onclick: async () => {
        if (!(await confirm('Remettre la pochette originale ?', 'Ta pochette et sa version animée seront retirées de « ' + a.title + ' ».', { ok: 'Remettre l’originale', danger: true }))) return;
        try { await save(a, { still: '', motion: '' }); } catch (e) { toast(e.message); }
      } }) : '',
      );
  }

  function part(a, kind, title, text) {
    const now = albums.customOf(a)[kind];
    const file = h('input', { type: 'file', accept: Object.keys(TYPES[kind]).join(','), hidden: true });
    const pick = h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Choisir un fichier', onclick: () => file.click() });
    file.addEventListener('change', async () => {
      const f = file.files[0]; file.value = '';
      if (!f) return;
      const ext = TYPES[kind][f.type];
      if (!ext) { toast('Ce format n’est pas accepté ici.'); return; }
      if (f.size > MAX) { toast('Ce fichier fait ' + mb(f.size) + ', la limite est de 50 Mo. Mets-le sur Archive.org puis colle son lien.'); return; }
      try {
        const url = await progressButton(pick, (report) => upload(BUCKET, a.slug + '/' + kind + '-' + Date.now() + '.' + ext, f, report), 'Envoyé');
        try { await save(a, { [kind]: url }); } catch (e) { removeFile(BUCKET, url); throw e; }
      } catch (e) { toast(e.message); }
    });
    const link = h('input.input', { type: 'url', placeholder: 'https://archive.org/download/…', 'aria-label': title + ' : lien Archive.org', value: /archive\.org/.test(now) ? now : '' });
    const keep = h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Utiliser ce lien', onclick: async () => {
      const url = tidy(link.value);
      if (!url) { toast('Colle d’abord un lien.'); return; }
      keep.disabled = true; keep.textContent = 'Vérification…';
      try { if (!(await loads(url))) throw new Error('Aucun fichier lisible à ce lien. Prends le lien direct du fichier, de la forme https://archive.org/download/…'); await save(a, { [kind]: url }); } catch (e) { toast(e.message); } finally { keep.disabled = false; keep.textContent = 'Utiliser ce lien'; }
    } });
    return h('div.tile', { style: { gap: '12px' } }, h('h3', { text: title }), h('p', { text }),
      h('p.note', { text: now ? (/archive\.org/.test(now) ? 'En place : lien Archive.org.' : 'En place : ton fichier.') : 'Rien pour le moment.' }),
      h('div.row-actions', pick, file, now ? h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Retirer', onclick: async () => { try { await save(a, { [kind]: '' }); } catch (e) { toast(e.message); } } }) : null),
      h('div.cover-link', link, keep));
  }

  /** Enregistre, puis efface l'ancien fichier devenu inutile (la place est limitée). */
  async function save(a, change) {
    const old = { ...albums.customOf(a) }, next = { ...old, ...change };
    await act('au_album_covers_28', 'save', { slug: a.slug, still: next.still, motion: next.motion });
    for (const k of ['still', 'motion']) if (old[k] && old[k] !== next[k] && old[k].includes('/' + BUCKET + '/')) removeFile(BUCKET, old[k]);
    await albums.loadCovers(true); toast('Pochette mise à jour.'); one(a);
  }
}

/** Adresse directe et stable : un lien de page (/details/) ou de serveur (iaXXXX.us.archive.org) devient le lien /download/. */
export function tidy(link) {
  let url = link.trim().replace(/^http:/i, 'https:').replace(/ /g, '%20')
    .replace(/^https:\/\/(?:www\.)?archive\.org\/(?:details|download)\//i, 'https://archive.org/download/')
    .replace(/^https:\/\/[\w-]+\.(?:us|ca|eu)\.archive\.org\/\d+\/items\//i, 'https://archive.org/download/');
  // Un « ? » qui fait partie du nom du fichier est gardé ; une option ajoutée à la fin est retirée.
  const direct = /\.(jpe?g|png|webp|avif|gif|mp4|webm)$/i, bare = url.replace(/[?#].*$/, '');
  if (direct.test(url)) url = url.replace(/\?/g, '%3F').replace(/#/g, '%23'); else if (direct.test(bare)) url = bare;
  return url;
}

/** Le lien mène-t-il à une image ou une vidéo lisible ? Dès que ses dimensions arrivent, c'est bon : attendre le fichier entier
 *  refusait les grosses pochettes quand Archive.org est lent. Seule une vraie erreur refuse le lien, jamais la lenteur. */
export function loads(url) {
  return new Promise((ok) => {
    const video = /\.(mp4|webm)$/i.test(url), el = document.createElement(video ? 'video' : 'img');
    const end = (v) => { clearTimeout(timer); clearInterval(look); el.removeAttribute('src'); if (video) el.load(); ok(v); };
    const timer = setTimeout(() => end(true), 20000), look = setInterval(() => { if ((video ? el.videoWidth : el.naturalWidth) > 0) end(true); }, 200);
    el.addEventListener(video ? 'loadedmetadata' : 'load', () => end(true), { once: true });
    el.addEventListener('error', () => { if (el.getAttribute('src')) end(false); });
    if (video) { el.muted = true; el.preload = 'metadata'; }
    el.src = url;
  });
}

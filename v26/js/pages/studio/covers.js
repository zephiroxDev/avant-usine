// Studio : infos (album-info.js) et pochettes des albums officiels. Les fichiers partent tels quels, sans aucune compression.
import { h } from '../../core/dom.js?v=202701012100';
import { act, upload, removeFile } from '../../core/api.js?v=202701012100';
import * as albums from '../../core/albums.js?v=202701012100';
import { still, heroCover } from '../../ui/album.js?v=202701012100';
import { progressButton } from '../../ui/motion.js?v=202701012100';
import { albumInfo } from './album-info.js?v=202701012100';
import { toast, confirm } from '../../ui/overlay.js?v=202701012100';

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
      part(a),
      h('p.note', { text: 'Le fichier garde sa qualité d’origine : rien n’est compressé. Envoi direct : 50 Mo au plus par fichier. Pour une version plus lourde, mets-la sur Archive.org puis colle le lien direct du fichier.' }),
      c.still || c.motion ? h('button.btn.btn-danger.btn-sm', { type: 'button', style: { justifySelf: 'start' }, text: 'Remettre la pochette originale', onclick: async () => {
        if (!(await confirm('Remettre la pochette originale ?', 'Ta pochette et sa version animée seront retirées de « ' + a.title + ' ».', { ok: 'Remettre l’originale', danger: true }))) return;
        try { await save(a, { still: '', motion: '' }); } catch (e) { toast(e.message); }
      } }) : '',
      );
  }

  /** Un seul champ : le site reconnaît lui-même une pochette fixe ou animée et la range au bon endroit. L'autre version reste en place. */
  function part(a) {
    const now = albums.customOf(a);
    const file = h('input', { type: 'file', accept: ACCEPT, hidden: true });
    const pick = h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Choisir un fichier', onclick: () => file.click() });
    file.addEventListener('change', async () => {
      const f = file.files[0]; file.value = '';
      if (!f) return;
      const kind = await fileKind(f);
      if (!kind) { toast('Ce format n’est pas accepté ici.'); return; }
      if (f.size > MAX) { toast('Ce fichier fait ' + mb(f.size) + ', la limite est de 50 Mo. Mets-le sur Archive.org puis colle son lien.'); return; }
      try {
        const url = await progressButton(pick, (report) => upload(BUCKET, a.slug + '/' + kind + '-' + Date.now() + '.' + TYPES[kind][f.type], f, report), 'Envoyé');
        try { await save(a, { [kind]: url }, NAMES[kind] + ' mise à jour.'); } catch (e) { removeFile(BUCKET, url); throw e; }
      } catch (e) { toast(e.message); }
    });
    const link = h('input.input', { type: 'text', inputmode: 'url', spellcheck: 'false', autocapitalize: 'off', placeholder: 'https://archive.org/download/…', 'aria-label': 'Lien Archive.org de la pochette, fixe ou animée' });
    const keep = h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Utiliser ce lien', onclick: async () => {
      keep.disabled = true; keep.textContent = 'Vérification…';
      try {
        const found = sortLinks(link.value), kinds = Object.keys(found);
        if (!(await Promise.all(kinds.map((k) => loads(found[k])))).every(Boolean)) throw new Error('Aucun fichier lisible à ce lien. Prends le lien direct du fichier, de la forme https://archive.org/download/…');
        await save(a, found, kinds.length > 1 ? 'Pochettes fixe et animée mises à jour.' : NAMES[kinds[0]] + ' mise à jour.');
      } catch (e) { toast(e.message); } finally { keep.disabled = false; keep.textContent = 'Utiliser ce lien'; }
    } });
    const row = (kind) => h('div.row-actions', h('p.note', { style: { flex: '1 1 180px', minWidth: '0', overflowWrap: 'anywhere' }, text: NAMES[kind] + ' : ' + (now[kind] ? (/archive\.org/.test(now[kind]) ? fileName(now[kind]) : 'ton fichier') : 'rien pour le moment') }),
      now[kind] ? h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Retirer', 'aria-label': 'Retirer : ' + NAMES[kind], onclick: async () => { try { await save(a, { [kind]: '' }, NAMES[kind] + ' retirée.'); } catch (e) { toast(e.message); } } }) : null);
    return h('div.tile', { style: { gap: '12px' } }, h('h3', { text: 'Pochette' }),
      h('p', { text: 'Colle le lien ou choisis un fichier, fixe ou animé : le site reconnaît lequel c’est. Une image s’affiche dans les listes, une vidéo MP4 ou WebM (ou un GIF) s’anime, sans le son.' }),
      h('div.cover-link', link, keep), h('div.row-actions', pick, file), row('still'), row('motion'));
  }

  /** Enregistre, puis efface l'ancien fichier devenu inutile (la place est limitée). */
  async function save(a, change, said = 'Pochette mise à jour.') {
    const old = { ...albums.customOf(a) }, next = { ...old, ...change };
    await act('au_album_covers_28', 'save', { slug: a.slug, still: next.still, motion: next.motion });
    for (const k of ['still', 'motion']) if (old[k] && old[k] !== next[k] && old[k].includes('/' + BUCKET + '/')) removeFile(BUCKET, old[k]);
    await albums.loadCovers(true); toast(said); one(a);
  }
}

/** Fixe ou animée ? D'après l'extension du lien ; '' si ce n'est pas le lien d'un fichier image ou vidéo. */
export const NAMES = { still: 'Pochette fixe', motion: 'Pochette animée' };
export const ACCEPT = [...new Set([...Object.keys(TYPES.still), ...Object.keys(TYPES.motion)])].join(',');
export const kindOf = (url) => (/\.(mp4|webm|gif)$/i.test(url) ? 'motion' : /\.(jpe?g|png|webp|avif)$/i.test(url) ? 'still' : '');
export const fileName = (url) => { const n = url.split('/').pop(); try { return decodeURIComponent(n); } catch { return n; } };
/** Un ou deux liens collés (une image et une vidéo) → { still, motion }. */
export function sortLinks(text) {
  const out = {};
  for (const part of text.trim().split(/\s*(?=https?:\/\/)/i).filter(Boolean)) {
    const url = tidy(part), kind = kindOf(url);
    if (!kind) throw new Error('Ce lien ne mène pas à une image ou une vidéo. Sur Archive.org, ouvre le fichier lui-même et copie son lien : il finit par .jpg, .png, .mp4…');
    if (out[kind]) throw new Error('Deux liens du même type : colle une seule image et une seule vidéo.');
    out[kind] = url;
  }
  if (!Object.keys(out).length) throw new Error('Colle d’abord un lien.');
  return out;
}
/** Pareil pour un fichier choisi. Une image WebP ou AVIF peut être animée : c'est écrit au début du fichier. */
export async function fileKind(f) {
  if (TYPES.motion[f.type] && !/webp|avif/.test(f.type)) return 'motion';
  if (!TYPES.still[f.type]) return '';
  if (!/webp|avif/.test(f.type)) return 'still';
  const head = new TextDecoder('latin1').decode(await f.slice(0, 64).arrayBuffer());
  return /ANIM|ftypavis/.test(head) ? 'motion' : 'still';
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

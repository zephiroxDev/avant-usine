// Studio : infos (album-info.js) et pochettes des albums officiels. Les fichiers partent tels quels, sans aucune compression.
import { h } from '../../core/dom.js?v=202612271915';
import { act, upload, removeFile } from '../../core/api.js?v=202612271915';
import * as albums from '../../core/albums.js?v=202612271915';
import { still, heroCover } from '../../ui/album.js?v=202612271915';
import { progressButton } from '../../ui/motion.js?v=202612271915';
import { albumInfo } from './album-info.js?v=202612271915';
import { toast, confirm } from '../../ui/overlay.js?v=202612271915';

export const BUCKET = 'au-album-covers', MAX = 50 * 1024 * 1024;
export const TYPES = { still: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' }, motion: { 'video/mp4': 'mp4', 'video/webm': 'webm', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' } };
export const mb = (n) => (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';

export async function pochettes(box) {
  const [ready] = await Promise.all([albums.loadCovers(true), albums.loadInfo(true)]);
  if (!ready) { box.replaceChildren(h('p.empty', { text: 'Le serveur n’a pas encore reçu cette nouveauté, ou ne répond pas. Réessaie plus tard.' })); return; }
  const wanted = new URLSearchParams(location.hash.split('?')[1] || '').get('album');
  if (albums.album(wanted) && !albums.album(wanted).prep) one(albums.album(wanted)); else grid();

  function grid() {
    box.replaceChildren(
      h('p.note', { text: 'Touche un album pour corriger ses infos, sa tracklist ou ses pochettes.' }),
      h('div.grid-vol', albums.all().filter((a) => !a.prep).map((a) => {
        const c = albums.customOf(a);
        return h('button.tile', { type: 'button', onclick: () => one(a) },
          h('div.vol-cover', still(a)),
          h('h3', { text: a.title }),
          h('p.note', { text: albums.dateText(a) + (c.still || c.motion ? ' · pochette perso' : '') }));
      })));
  }

  function one(a) {
    const c = albums.customOf(a);
    box.replaceChildren(
      h('button.btn.btn-soft.btn-sm', { type: 'button', style: { justifySelf: 'start' }, text: '‹ Tous les albums', onclick: grid }),
      h('header.vol-head', { style: { display: 'flex', gap: '16px', alignItems: 'center' } },
        h('div.vol-cover', { style: { width: '96px', flex: 'none' } }, heroCover(a)),
        h('div.vol-meta', h('h3', { style: { fontSize: '26px' }, text: a.title }), h('p.note', { text: albums.dateText(a) }))),
      albumInfo(a, () => { one(albums.album(a.slug)); window.scrollTo(0, 0); }),
      h('h3', { style: { marginTop: '8px' }, text: 'Pochettes' }),
      h('p.note', { text: 'Colle un lien direct Archive.org, ou envoie un fichier (max 50 Mo). Rien n’est compressé.' }),
      coverField(a, 'still', 'Pochette fixe', 'Image JPEG, PNG, WebP…'),
      coverField(a, 'motion', 'Pochette animée', 'MP4, WebM ou GIF.'));
  }

  function coverField(a, kind, title, text) {
    const link = h('input.input', { type: 'url', value: albums.customOf(a)[kind] || '', placeholder: 'https://archive.org/download/…', spellcheck: 'false' });
    const file = h('input', { type: 'file', accept: Object.keys(TYPES[kind]).join(','), hidden: true });
    const view = h('div', { style: { width: '120px' } });
    const show = () => {
      const u = link.value.trim();
      view.replaceChildren(!u ? '' : /\.(mp4|webm)$/i.test(u)
        ? Object.assign(h('video.cover', { src: u, loop: true, playsinline: true, autoplay: true }), { muted: true })
        : h('img.cover', { src: u, alt: '', referrerpolicy: 'no-referrer' }));
    };
    show();
    link.addEventListener('change', show);
    const pick = h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Choisir un fichier', onclick: () => file.click() });
    file.addEventListener('change', async () => {
      const f = file.files[0]; file.value = '';
      if (!f) return;
      const ext = TYPES[kind][f.type];
      if (!ext) { toast('Ce format n’est pas accepté ici.'); return; }
      if (f.size > MAX) { toast('Ce fichier fait ' + mb(f.size) + ', la limite est de 50 Mo. Mets-le sur Archive.org puis colle son lien.'); return; }
      try {
        const url = await progressButton(pick, (report) => upload(BUCKET, a.slug + '/' + kind + '.' + ext, f, report), 'Envoyé');
        link.value = url; show();
        await save(a, { [kind]: url });
      } catch (e) { toast(e.message); }
    });
    const saveBtn = h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Enregistrer le lien', onclick: async () => {
      try { await save(a, { [kind]: link.value.trim() }); } catch (e) { toast(e.message); }
    } });
    const clear = h('button.btn.btn-danger.btn-sm', { type: 'button', text: 'Retirer', onclick: async () => {
      if (!(await confirm('Retirer cette pochette ?', 'La pochette d’origine reviendra.', { ok: 'Retirer', danger: true }))) return;
      try { await save(a, { [kind]: '' }); link.value = ''; show(); } catch (e) { toast(e.message); }
    } });
    return h('div.tile', { style: { gap: '12px' } }, h('h4', { text: title }), h('p.note', { text }), link, h('div.row-actions', pick, file, saveBtn, clear), view);
  }

  async function save(a, change) {
    const old = { ...albums.customOf(a) }, next = { ...old, ...change };
    await act('au_album_covers_28', 'save', { slug: a.slug, still: next.still || '', motion: next.motion || '' });
    // Nettoie les anciens fichiers du bucket s’ils ne servent plus.
    for (const k of ['still', 'motion']) {
      const was = old[k], now = next[k];
      if (was && was !== now && was.includes('/' + BUCKET + '/')) try { await removeFile(BUCKET, was); } catch { /* déjà parti */ }
    }
    await albums.loadCovers(true); toast('Pochette mise à jour.'); one(a);
  }
}

export async function loads(url) {
  try { const r = await fetch(url, { method: 'HEAD', mode: 'no-cors' }); return true; } catch { return false; }
}

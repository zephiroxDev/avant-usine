// Studio : pochettes et découpage en CD des albums officiels. Les fichiers partent tels quels, sans aucune compression.
// Liens d’extraits collés par titre (Archive.org) : enregistrés sur cet appareil, lus en priorité avant Deezer.
import { h } from '../../core/dom.js?v=202612260050';
import { act, upload, removeFile } from '../../core/api.js?v=202612260050';
import * as albums from '../../core/albums.js?v=202612260050';
import { still, heroCover } from '../../ui/album.js?v=202612260050';
import { progressButton } from '../../ui/motion.js?v=202612260050';
import { toast, confirm } from '../../ui/overlay.js?v=202612260050';

export const BUCKET = 'au-album-covers', MAX = 50 * 1024 * 1024;
export const TYPES = { still: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' }, motion: { 'video/mp4': 'mp4', 'video/webm': 'webm', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' } };
export const mb = (n) => (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';

const SOURCES_KEY = 'au26-audio-sources';
function loadSources() { try { return JSON.parse(localStorage.getItem(SOURCES_KEY) || '{}') || {}; } catch { return {}; } }
function saveSources(map) { localStorage.setItem(SOURCES_KEY, JSON.stringify(map)); }

export async function pochettes(box) {
  const ready = await albums.loadCovers(true);
  if (!ready) { box.replaceChildren(h('p.empty', { text: 'Le serveur n’a pas encore reçu cette nouveauté, ou ne répond pas. Réessaie plus tard.' })); return; }
  const wanted = new URLSearchParams(location.hash.split('?')[1] || '').get('album');
  if (albums.album(wanted) && !albums.album(wanted).prep) one(albums.album(wanted)); else grid();

  function grid() {
    box.replaceChildren(h('p.note', { text: 'Choisis un album. Tu peux changer sa pochette, coller les liens d’extraits et répartir ses titres en CD 1, CD 2…' }),
      h('div.grid-vol', albums.all().filter((a) => !a.prep).map((a) => {
        const c = albums.customOf(a);
        const map = loadSources();
        const n = Object.keys(map).filter((k) => k.startsWith(a.slug + ':') && map[k]).length;
        return h('button.vol', { type: 'button', onclick: () => { one(a); window.scrollTo(0, 0); } }, still(a), h('div', h('h3', { text: a.title }), h('p', { text: (c.motion ? 'Ta version animée' : c.still ? 'Ta pochette' : 'Originale') + (n ? ' · ' + n + ' extrait' + (n > 1 ? 's' : '') : '') })));
      })));
  }

  function one(a) {
    const c = albums.customOf(a);
    box.replaceChildren(
      h('button.btn.btn-soft.btn-sm', { type: 'button', style: { justifySelf: 'start' }, text: '‹ Tous les albums', onclick: grid }),
      h('div.vol-head', { style: { padding: '0' } }, h('div.album-cover', heroCover(a)),
        h('div.vol-meta', h('h3', { style: { fontSize: '26px' }, text: a.title }), h('p.note', { text: albums.dateText(a) }))),
      part(a, 'still', 'Pochette fixe', 'Image JPG, PNG, WebP, AVIF ou GIF. Elle s’affiche dans les listes et avant l’animation.'),
      part(a, 'motion', 'Version animée', 'Vidéo MP4 ou WebM (ou image animée). Elle s’affiche en grand sur la page de l’album, sans le son.'),
      h('p.note', { text: 'Le fichier garde sa qualité d’origine : rien n’est compressé. Envoi direct : 50 Mo au plus par fichier. Pour une version plus lourde, mets-la sur Archive.org puis colle le lien direct du fichier.' }),
      c.still || c.motion ? h('button.btn.btn-danger.btn-sm', { type: 'button', style: { justifySelf: 'start' }, text: 'Remettre la pochette originale', onclick: async () => {
        if (!(await confirm('Remettre la pochette originale ?', 'Ta pochette et sa version animée seront retirées de « ' + a.title + ' ».', { ok: 'Remettre l’originale', danger: true }))) return;
        try { await save(a, { still: '', motion: '' }); } catch (e) { toast(e.message); }
      } }) : '',
      extractLinks(a),
      discs(a));
  }

  /** Liens d’extraits (Archive.org ou autre) collés titre par titre. */
  function extractLinks(a) {
    const tile = h('div.tile', { style: { gap: '12px' } });
    const rows = albums.rowsOf(a);
    const map = loadSources();
    const inputs = [];
    const status = h('p.note', { role: 'status' });
    const paintStatus = () => {
      const n = rows.filter((_, i) => map[a.slug + ':' + i]).length;
      status.textContent = n ? n + ' lien(s) enregistré(s) pour cet album (sur cet appareil).' : 'Aucun lien pour cet album.';
    };
    paintStatus();

    const list = h('div', { style: { display: 'grid', gap: '10px' } }, ...rows.map((t, i) => {
      const key = a.slug + ':' + i;
      const input = h('input.input', {
        type: 'url',
        spellcheck: 'false',
        placeholder: 'https://archive.org/download/…/extrait.mp3',
        value: map[key] || '',
        'aria-label': 'Lien extrait de ' + t[0]
      });
      inputs.push({ key, input });
      return h('div', { style: { display: 'grid', gap: '6px' } },
        h('span', { style: { fontWeight: '600' }, text: String(i + 1).padStart(2, '0') + ' · ' + t[0] }),
        input);
    }));

    tile.append(
      h('h3', { text: 'Liens d’extraits' }),
      h('p', { text: 'Colle le lien direct de chaque extrait (Archive.org ou autre). Ils sont utilisés en priorité à la place des extraits Deezer quand on touche un titre sur la page de l’album.' }),
      list,
      status,
      h('div.row-actions',
        h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Enregistrer les liens', onclick: () => {
          const next = loadSources();
          for (const { key, input } of inputs) {
            const v = input.value.trim();
            if (v) next[key] = v; else delete next[key];
          }
          saveSources(next);
          Object.assign(map, next);
          for (const k of Object.keys(map)) if (!(k in next) && k.startsWith(a.slug + ':')) delete map[k];
          for (const { key } of inputs) {
            if (next[key]) map[key] = next[key]; else delete map[key];
          }
          paintStatus();
          toast('Liens d’extraits enregistrés.');
        } }),
        h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Effacer cet album', onclick: async () => {
          if (!(await confirm('Effacer les liens', 'Supprimer tous les liens d’extraits de « ' + a.title + ' » ?', { ok: 'Effacer' }))) return;
          const next = loadSources();
          for (const { key, input } of inputs) { delete next[key]; input.value = ''; }
          saveSources(next);
          for (const { key } of inputs) delete map[key];
          paintStatus();
          toast('Liens effacés pour cet album.');
        } })));
    return tile;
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
      const url = link.value.trim();
      if (!url) { toast('Colle d’abord un lien.'); return; }
      keep.disabled = true;
      try { if (!(await loads(url))) throw new Error('Ce lien ne s’ouvre pas. Prends le lien direct du fichier, de la forme https://archive.org/download/…'); await save(a, { [kind]: url }); } catch (e) { toast(e.message); } finally { keep.disabled = false; }
    } });
    return h('div.tile', { style: { gap: '12px' } }, h('h3', { text: title }), h('p', { text }),
      h('p.note', { text: now ? (/archive\.org/.test(now) ? 'En place : lien Archive.org.' : 'En place : ton fichier.') : 'Rien pour le moment.' }),
      h('div.row-actions', pick, file, now ? h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Retirer', onclick: async () => { try { await save(a, { [kind]: '' }); } catch (e) { toast(e.message); } } }) : null),
      h('div.cover-link', link, keep));
  }

  /** Répartition en CD : on touche le titre où commence le CD suivant. */
  function discs(a) {
    const tile = h('div.tile', { style: { gap: '12px' } });
    let cuts = [...albums.breaksOf(a)];
    const send = async (value, e) => {
      const b = e.currentTarget; b.disabled = true;
      try { await act('au_album_covers_28', 'discs', { slug: a.slug, discs: value }); await albums.loadCovers(true); toast('Tracklist mise à jour.'); cuts = [...albums.breaksOf(a)]; paint(); } catch (err) { toast(err.message); b.disabled = false; }
    };
    const paint = () => {
      const changed = cuts.join() !== albums.breaksOf(a).join();
      tile.replaceChildren(h('h3', { text: 'CD 1, CD 2…' }),
        h('p', { text: 'Touche « Nouveau CD » sur le titre où commence le CD suivant. Rien ne change sur le site avant « Enregistrer ».' }),
        ...albums.sections(a, cuts).flatMap((s) => [s.title ? h('h4.disc-title', { style: { margin: '10px 0 0' }, text: s.title }) : null,
          h('div.tracks', s.rows.map((t, k) => { const i = s.from + k, on = cuts.includes(i); return h('div.trk', h('span.trk-n', { text: String(k + 1).padStart(2, '0') }), h('div.trk-main', h('span.trk-title', { text: t[0] })),
            i ? h('button.btn.btn-sm' + (on ? '.btn-soft' : '.btn-line'), { type: 'button', 'aria-label': (on ? 'Ne plus commencer de CD à ' : 'Commencer un nouveau CD à ') + t[0], text: on ? 'Rattacher' : 'Nouveau CD', disabled: !on && cuts.length >= 9, onclick: () => { cuts = on ? cuts.filter((n) => n !== i) : [...cuts, i].sort((x, y) => x - y); paint(); } }) : h('span')); }))].filter(Boolean)),
        h('div.row-actions', h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Enregistrer', disabled: !changed, onclick: (e) => send(cuts, e) }),
          Array.isArray(albums.customOf(a).discs) ? h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Remettre d’origine', onclick: (e) => send(null, e) }) : ''));
    };
    paint();
    return tile;
  }

  /** Enregistre, puis efface l'ancien fichier devenu inutile (la place est limitée). */
  async function save(a, change) {
    const old = { ...albums.customOf(a) }, next = { ...old, ...change };
    await act('au_album_covers_28', 'save', { slug: a.slug, still: next.still, motion: next.motion });
    for (const k of ['still', 'motion']) if (old[k] && old[k] !== next[k] && old[k].includes('/' + BUCKET + '/')) removeFile(BUCKET, old[k]);
    await albums.loadCovers(true); toast('Pochette mise à jour.'); one(a);
  }
}

export function loads(url) {
  return new Promise((ok) => {
    const video = /\.(mp4|webm)$/i.test(url), el = document.createElement(video ? 'video' : 'img');
    const timer = setTimeout(() => ok(false), 25000), end = (v) => { clearTimeout(timer); el.removeAttribute('src'); ok(v); };
    el.addEventListener(video ? 'loadedmetadata' : 'load', () => end(true), { once: true }); el.addEventListener('error', () => end(false), { once: true });
    if (video) { el.muted = true; el.preload = 'metadata'; }
    el.src = url;
  });
}

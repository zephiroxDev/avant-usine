// Studio : albums officiels préparés à l'avance (dans « Volumes en préparation »). Privé jusqu'à l'annonce ou la sortie.
// Pas de lien audio ici : l'écoute reste celle des extraits Deezer.
import { h, clock } from '../../core/dom.js?v=202612260115';
import { act, upload, removeFile } from '../../core/api.js?v=202612260115';
import * as albums from '../../core/albums.js?v=202612260115';
import { progressButton } from '../../ui/motion.js?v=202612260115';
import { sheet, toast, confirm } from '../../ui/overlay.js?v=202612260115';
import { BUCKET, MAX, TYPES, mb, loads } from './covers.js?v=202612260115';

const pad = (n) => String(n).padStart(2, '0');
const local = (iso) => { if (!iso) return ''; const d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const when = (iso) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const out = (a) => Boolean(a.release_at) && new Date(a.release_at) <= new Date();
const stateText = (a) => (out(a) ? 'Sorti' : a.announced ? 'Annoncé' : 'Privé') + (a.release_at && !out(a) ? ' · sortie le ' + when(a.release_at) : '');
const slugOf = (s) => s.replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'album';

/** Une ligne par titre : « Titre (feat. X) 3:21 ». Une ligne « CD 2 » commence un nouveau CD. */
export function readTracks(text) {
  const tracks = [], discs = [];
  for (const raw of text.split('\n')) {
    let s = raw.trim();
    if (!s) continue;
    if (/^(cd|disque)\s*\d{1,2}\s*:?$/i.test(s)) { if (tracks.length && !discs.includes(tracks.length)) discs.push(tracks.length); continue; }
    s = s.replace(/^\d{1,2}(?:[.)]\s*|\s+[-–—]\s+)(?=\S)/, '');
    let seconds = 0, feat = '';
    const time = s.match(/\s+[-–—(]?\s*(\d{1,2}):([0-5]\d)\)?$/);
    if (time) { seconds = time[1] * 60 + Number(time[2]); s = s.slice(0, time.index).trim(); }
    const f = s.match(/\s*[([]\s*(?:feat|ft|avec)\.?\s+([^)\]]+)[)\]]/i) || s.match(/\s+(?:feat|ft)\.?\s+(.+)$/i);
    if (f) { feat = f[1].trim(); s = (s.slice(0, f.index) + s.slice(f.index + f[0].length)).trim(); }
    if (s) tracks.push({ title: s, feat, seconds });
  }
  return { tracks, discs: discs.filter((n) => n < tracks.length) };
}
export const writeTracks = (a) => (a.tracks || []).flatMap((t, i) => [
  ...(a.discs?.length && i === 0 ? ['CD 1'] : []), ...(a.discs?.includes(i) ? ['CD ' + (a.discs.indexOf(i) + 2)] : []),
  t.title + (t.feat ? ' (feat. ' + t.feat + ')' : '') + (t.seconds ? ' ' + clock(t.seconds) : '')]).join('\n');

/** Bloc affiché en haut de « Volumes en préparation ». */
export async function officialPrep(box, open = '') {
  let list;
  try { list = (await act('au_album_prep_29', 'list')) || []; } catch (e) { box.replaceChildren(h('p.note', { text: e?.cause?.code === 'PGRST202' ? 'Albums officiels : la partie serveur n’est pas encore installée.' : 'Albums officiels : ' + (e.message || 'le serveur ne répond pas.') })); return; }
  const again = () => { albums.loadExtra(true); return officialPrep(box); };
  box.replaceChildren(h('h3', { style: { fontSize: '22px' }, text: 'Albums officiels en préparation' }),
    h('p.note', { text: 'Ils iront dans l’onglet « Officiel ». Toi seul les vois tant qu’ils ne sont ni annoncés ni sortis.' }),
    h('div.row-actions', h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Nouvel album officiel', onclick: () => editOfficial({}, again) })),
    ...list.map((a) => h('div.choice', { style: { padding: '14px 16px', minHeight: '0', flexWrap: 'wrap', cursor: 'default' } },
      h('span', { style: { display: 'grid', gap: '4px', minWidth: '0', flex: '1 1 220px' } }, h('span', { text: a.title }), h('small', { text: stateText(a) + ' · ' + a.tracks.length + ' titre' + (a.tracks.length > 1 ? 's' : '') })),
      h('span.row-actions', { style: { flex: 'none' } }, a.announced || out(a) ? h('a.btn.btn-line.btn-sm', { href: '#/album/' + a.slug, text: 'Voir' }) : null,
        h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Modifier', onclick: () => editOfficial(a, again) })))));
  const wanted = list.find((a) => a.slug === open);
  if (wanted) editOfficial(wanted, again);
}

export function editOfficial(a, after) {
  sheet(a.id ? 'Modifier « ' + a.title + ' »' : 'Nouvel album officiel', (b, s) => {
    const art = { still: a.still_url || '', motion: a.motion_url || '' };
    const name = h('input.input', { value: a.title || '', maxlength: '120', placeholder: 'Titre de l’album' });
    const kind = h('select.input', ['album', 'tape', 'live', 'collab'].map((k) => h('option', { value: k, text: albums.KIND[k], selected: k === (a.kind || 'album') })));
    const release = h('input.input', { type: 'datetime-local', value: local(a.release_at) });
    const seen = h('select.input', h('option', { value: 'non', text: 'Privé : personne ne voit rien avant la sortie' }), h('option', { value: 'oui', text: 'Annoncé : pochette, titre et date, avec « Bientôt »' }));
    seen.value = a.announced ? 'oui' : 'non';
    const early = h('select.input', h('option', { value: 'non', text: 'Cachée jusqu’à la sortie' }), h('option', { value: 'oui', text: 'Visible dès l’annonce' }));
    early.value = a.show_tracks ? 'oui' : 'non';
    const earlyField = h('label.field', h('span', { text: 'Tracklist' }), early);
    const sync = () => { earlyField.hidden = seen.value !== 'oui'; }; seen.addEventListener('change', sync); sync();
    const deezer = h('input.input', { inputmode: 'url', value: a.deezer ? 'https://www.deezer.com/album/' + a.deezer : '', placeholder: 'https://www.deezer.com/album/…', spellcheck: 'false' });
    const list = h('textarea.input', { rows: '10', spellcheck: 'false', placeholder: 'CD 1\nPremier titre 3:21\nDeuxième titre (feat. Morad) 2:58\nCD 2\nTroisième titre', text: writeTracks(a) });
    const read = h('p.note', { role: 'status' });
    const count = () => { const r = readTracks(list.value), g = r.tracks.filter((t) => t.feat).length; read.textContent = r.tracks.length ? r.tracks.length + ' titre' + (r.tracks.length > 1 ? 's' : '') + ' · ' + (r.discs.length + 1) + ' CD · ' + g + ' avec invités' : 'Aucun titre pour le moment.'; };
    list.addEventListener('input', count); count();
    const msg = h('p.note', { role: 'alert' });
    const fresh = []; // fichiers envoyés pendant cette édition : effacés s'ils ne servent pas

    const cover = (key, title, text) => {
      const link = h('input.input', { type: 'url', value: art[key], placeholder: 'https://archive.org/download/…', 'aria-label': title + ' : lien', spellcheck: 'false' });
      const file = h('input', { type: 'file', accept: Object.keys(TYPES[key]).join(','), hidden: true });
      const view = h('div', { style: { width: '96px' } });
      const show = () => { const u = link.value.trim(); art[key] = u; view.replaceChildren(!u ? '' : /\.(mp4|webm)$/i.test(u) ? Object.assign(h('video.cover', { src: u, loop: true, playsinline: true, autoplay: true }), { muted: true }) : h('img.cover', { src: u, alt: '', referrerpolicy: 'no-referrer' })); };
      const pick = h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Choisir un fichier', onclick: () => file.click() });
      file.addEventListener('change', async () => {
        const f = file.files[0]; file.value = '';
        if (!f) return;
        const ext = TYPES[key][f.type];
        if (!ext) { toast('Ce format n’est pas accepté ici.'); return; }
        if (f.size > MAX) { toast('Ce fichier fait ' + mb(f.size) + ', la limite est de 50 Mo. Mets-le sur Archive.org puis colle son lien.'); return; }
        try { const url = await progressButton(pick, (report) => upload(BUCKET, 'prep/' + crypto.randomUUID() + '.' + ext, f, report), 'Envoyé'); fresh.push(url); link.value = url; show(); } catch (e) { toast(e.message); }
      });
      link.addEventListener('change', show); show();
      return h('div.field', h('span', { text: title }), h('p.note', { text }), link, h('div.row-actions', pick, file), view);
    };
    const sweep = (kept) => { for (const u of new Set([...fresh, a.still_url, a.motion_url])) if (u && !kept.includes(u) && u.includes('/' + BUCKET + '/')) removeFile(BUCKET, u); };

    const send = async (button, now) => {
      msg.textContent = '';
      const title = name.value.trim(), t = readTracks(list.value), d = deezer.value.trim(), id = d.match(/^(?:https:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?album\/)?(\d{1,15})(?:[/?#].*)?$/);
      if (!title) { msg.textContent = 'Écris le titre de l’album.'; name.focus(); return; }
      if (d && !id) { msg.textContent = 'Ce lien Deezer ne mène pas à un album. Il doit ressembler à https://www.deezer.com/album/123456.'; deezer.focus(); return; }
      if (now && !t.tracks.length) { msg.textContent = 'Ajoute la tracklist avant de sortir l’album.'; list.focus(); return; }
      if (now && !(await confirm('Sortir « ' + title + ' » maintenant ?', 'Tout le monde verra l’album et sa tracklist dans « Officiel ».', { ok: 'Sortir l’album' }))) return;
      button.disabled = true;
      try {
        for (const [k, was] of [['still', a.still_url], ['motion', a.motion_url]]) if (art[k] && art[k] !== was && !fresh.includes(art[k])) { msg.textContent = 'Vérification du lien de la pochette…'; if (!(await loads(art[k]))) throw new Error('Un lien de pochette ne s’ouvre pas. Prends le lien direct du fichier, de la forme https://archive.org/download/…'); }
        msg.textContent = '';
        let slug = slugOf(title);
        if (!a.id && albums.album(slug)) slug += '-' + new Date().getFullYear();
        await act('au_album_prep_29', 'save', { id: a.id || '', slug, title, kind: kind.value, announced: seen.value === 'oui', show_tracks: seen.value === 'oui' && early.value === 'oui',
          release_at: now ? new Date().toISOString() : release.value ? new Date(release.value).toISOString() : '', still: art.still, motion: art.motion, deezer: id ? id[1] : '', tracks: t.tracks, discs: t.discs });
        sweep([art.still, art.motion]);
        s.close(); toast(now ? 'L’album est sorti.' : 'Album enregistré.'); after?.();
      } catch (e) { msg.textContent = e.message; } finally { button.disabled = false; }
    };
    b.append(h('form', { style: { display: 'grid', gap: '16px' }, onsubmit: (e) => { e.preventDefault(); send(e.submitter || e.target.querySelector('[type=submit]'), false); } },
      h('label.field', h('span', { text: 'Titre' }), name), h('label.field', h('span', { text: 'Type' }), kind),
      h('label.field', h('span', { text: 'Sortie le' }), release, h('p.note', { text: 'À cette heure, l’album devient public tout seul. Vide : il reste comme tu l’as réglé.' })),
      h('label.field', h('span', { text: 'Avant la sortie' }), seen), earlyField,
      cover('still', 'Pochette fixe', 'Colle un lien direct Archive.org ou choisis une image. Rien n’est compressé.'),
      cover('motion', 'Pochette animée', 'Facultatif : MP4, WebM ou image animée.'),
      h('label.field', h('span', { text: 'Tracklist, un titre par ligne' }), list), read,
      h('p.note', { text: 'Invités entre parenthèses (feat. …), durée à la fin. Écris « CD 2 » sur une ligne pour commencer un nouveau CD.' }),
      h('label.field', h('span', { text: 'Lien de l’album sur Deezer' }), deezer, h('p.note', { text: 'Facultatif. Il lance les extraits quand on touche un titre.' })),
      msg,
      h('div.row-actions', h('button.btn.btn-main', { type: 'submit', text: 'Enregistrer' }), out(a) ? null : h('button.btn.btn-line', { type: 'button', text: 'Sortir maintenant', onclick: (e) => send(e.currentTarget, true) })),
      a.id ? h('div.row-actions', h('button.btn.btn-danger.btn-sm', { type: 'button', text: 'Supprimer cet album', onclick: async () => {
        if (!(await confirm('Supprimer « ' + a.title + ' » ?', 'Sa tracklist, ses pochettes et sa page seront effacées.', { ok: 'Supprimer', danger: true }))) return;
        try { await act('au_album_prep_29', 'remove', { id: a.id }); sweep([]); s.close(); toast('Album supprimé.'); after?.(); } catch (e) { toast(e.message); }
      } })) : null));
  });
}

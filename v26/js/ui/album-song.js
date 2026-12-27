// Fenêtre d'un titre d'album officiel.
// Si un lien Archive.org est collé → lecture + système de paroles complet (comme les volumes).
// Sinon → paroles simples collées + message NO_SOUND.
import { h } from '../core/dom.js?v=202612271900';
import { act } from '../core/api.js?v=202612271900';
import { can } from '../core/account.js?v=202612271900';
import { sheet, toast, confirm } from './overlay.js?v=202612271900';
import * as albums from '../core/albums.js?v=202612271900';
import * as player from '../core/player.js?v=202612271900';
import { getLyrics, splitBacks, isSung } from '../core/lyrics.js?v=202612271900';
import { fr } from '../core/dom.js?v=202612271900';

export const MAX = 12000;
const cache = new Map(); // slug → Promise<{ titre : paroles } | null> ; null = partie serveur pas encore installée
const keyOf = (t) => t[0].trim().slice(0, 160);

function lyricsOf(a) {
  if (!cache.has(a.slug)) {
    const ask = act('au_album_lyrics_31', 'album', { slug: a.slug }).then((r) => r || {}, (e) => { if (e?.cause?.code === 'PGRST202') return null; cache.delete(a.slug); throw e; });
    cache.set(a.slug, ask);
  }
  return cache.get(a.slug);
}
export const forgetSongs = (slug) => cache.delete(slug); // titres renommés dans le Studio
const genius = (a, t) => 'https://genius.com/search?q=' + encodeURIComponent((a.type === 'collab' ? (t[2] || a.title).split(',')[0] : 'JuL') + ' ' + t[0]);

/** Morceau déjà dans un volume : un message, puis le bouton emmène dessus, dans son volume. */
function openTwin(t, twin) {
  const n = twin.volume?.number ?? String(twin.key).split(':')[0];
  sheet(t[0], (b, s) => b.append(h('div', { style: { display: 'grid', gap: '18px' } },
    h('p', { text: 'Ce morceau est déjà dans Avant l’usine vol. ' + n + '. Tu peux l’écouter là-bas, avec ses paroles.' }),
    h('div.row-actions', h('a.btn.btn-main', { href: '#/volume/' + n + '?morceau=' + encodeURIComponent(twin.key), text: 'Aller au volume ' + n })))));
}

export function openSong(a, t) {
  const twin = albums.twinOf(a, t);
  if (twin) { openTwin(t, twin); return; }

  // Index du titre dans la tracklist complète
  const rows = albums.rowsOf(a);
  const idx = rows.findIndex((r) => r[0] === t[0] && (r[2] || '') === (t[2] || ''));
  const playable = idx >= 0 ? albums.officialTrack(a, idx) : null;

  // Cas 1 : lien audio présent → lecture + paroles complètes
  if (playable?.src) {
    openWithAudio(a, t, playable, idx);
    return;
  }

  // Cas 2 : pas de son → ancien comportement (paroles simples)
  sheet(t[0], async (b, s) => {
    const words = h('div'), tools = h('div.row-actions');
    const paint = (text, editable) => {
      words.replaceChildren(text ? h('p', { style: { whiteSpace: 'pre-line', lineHeight: '1.7', overflowWrap: 'anywhere' }, text }) : h('p.note', { text: 'Pas encore de paroles pour ce titre.' }));
      tools.replaceChildren(...[text ? null : h('a.btn.btn-line', { href: genius(a, t), target: '_blank', rel: 'noopener noreferrer', text: 'Voir les paroles sur Genius' }),
        editable && can('creator') ? h('button.btn.btn-soft', { type: 'button', text: text ? 'Modifier les paroles' : 'Coller les paroles', onclick: () => editSong(a, t, text) }) : null].filter(Boolean));
    };
    b.append(h('div', { style: { display: 'grid', gap: '18px' } }, words, tools, h('p.note', { text: albums.NO_SOUND })));
    paint('', false);
    words.replaceChildren();
    try { const all = await lyricsOf(a); paint(all?.[keyOf(t)] || '', Boolean(all)); } catch { paint('', false); }
  });
}

/** Titre avec son : ouvre le lecteur + affiche les paroles via le système complet. */
function openWithAudio(a, t, playable, idx) {
  sheet(t[0], async (b, s) => {
    const words = h('div'), tools = h('div.row-actions');
    const key = playable.key;

    // Bouton Écouter
    const playBtn = h('button.btn.btn-main', { type: 'button', onclick: () => {
      player.playKey(key, playable.volume.tracks.map((x) => x.key));
      if (window.AU26?.openPlayer) window.AU26.openPlayer('lyrics');
      s.close();
    } }, h('span', { text: 'Écouter' }));

    tools.append(playBtn);

    // Paroles via le système complet (au_sync / source / catalogue)
    words.replaceChildren(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
    b.append(h('div', { style: { display: 'grid', gap: '18px' } }, words, tools));

    try {
      const data = await getLyrics(key);
      if (data?.lines?.length) {
        const wrap = h('div.lyrics-read');
        for (const [n, line] of data.lines.entries()) {
          const p = h('p');
          const v = data.voices?.[n];
          if (v && data.artists?.length > 1) {
            if (v !== data.voices[n - 1]) wrap.append(h('p.voice-name', { style: { color: v.color || 'var(--ink)' }, text: v.name }));
            if (v.color) { p.style.borderLeft = '3px solid ' + v.color; p.style.paddingLeft = '12px'; }
          }
          const parts = splitBacks(line);
          if (parts.mainText) p.append(fr(parts.mainText));
          if (parts.backText) p.append(h('span.back', { text: parts.backText }));
          wrap.append(p);
        }
        words.replaceChildren(wrap);
        if (data.synced) tools.append(h('p.note', { text: 'Paroles synchronisées : elles défilent au rythme du chant dans le lecteur.' }));
        else tools.append(h('p.note', { text: 'Pas encore synchronisé : le lecteur fait défiler ce texte au rythme estimé.' }));
      } else {
        // Fallback : anciennes paroles collées
        const all = await lyricsOf(a).catch(() => null);
        const text = all?.[keyOf(t)] || '';
        if (text) {
          words.replaceChildren(h('p', { style: { whiteSpace: 'pre-line', lineHeight: '1.7', overflowWrap: 'anywhere' }, text }));
        } else {
          words.replaceChildren(h('p.note', { text: 'Pas encore de paroles pour ce titre.' }),
            h('a.btn.btn-line', { href: genius(a, t), target: '_blank', rel: 'noopener noreferrer', text: 'Voir les paroles sur Genius' }));
        }
        if (can('creator')) tools.append(h('button.btn.btn-soft', { type: 'button', text: text ? 'Modifier les paroles (simple)' : 'Coller les paroles (simple)', onclick: () => editSong(a, t, text) }));
      }
    } catch {
      words.replaceChildren(h('p.note', { text: 'Les paroles n’ont pas pu être chargées.' }));
    }
  });
}

function editSong(a, t, before) {
  const area = h('textarea.input', { rows: '14', maxlength: String(MAX), spellcheck: 'false', 'aria-label': 'Paroles de ' + t[0], placeholder: 'Colle le texte ici', text: before });
  const count = h('p.note', { role: 'status' });
  const show = () => { count.textContent = area.value.length.toLocaleString('fr-FR') + ' / ' + MAX.toLocaleString('fr-FR') + ' signes'; };
  area.addEventListener('input', show); show();
  let done = false;
  const leave = h('button.btn.btn-line', { type: 'button', hidden: true, text: 'Fermer sans enregistrer', onclick: () => { done = true; openSong(a, t); } });
  sheet('Paroles de « ' + t[0] + ' »', (b) => {
    const send = async (body, button) => {
      button.disabled = true;
      try { await act('au_album_lyrics_31', 'save', { slug: a.slug, song: keyOf(t), body }); done = true; cache.delete(a.slug); toast(body ? 'Paroles enregistrées.' : 'Paroles retirées.'); openSong(a, t); } catch (e) { toast(e.message); button.disabled = false; }
    };
    b.append(h('div', { style: { display: 'grid', gap: '14px' } }, area, count,
      h('div.row-actions',
        h('button.btn.btn-main', { type: 'button', text: 'Enregistrer', onclick: (e) => { const v = area.value.trim(); if (!v && !before) { toast('Colle d’abord le texte.'); return; } send(v, e.currentTarget); } }),
        before ? h('button.btn.btn-danger', { type: 'button', text: 'Retirer', onclick: async (e) => { const button = e.currentTarget; if (await confirm('Retirer ces paroles ?', 'Elles ne seront plus affichées pour « ' + t[0] + ' ».', { ok: 'Retirer', danger: true })) send('', button); else openSong(a, t); } }) : null, leave)));
  }, { beforeClose: () => { if (done || area.value.trim() === before.trim()) return true; leave.hidden = false; count.textContent = 'Tes paroles ne sont pas enregistrées.'; return false; } });
}

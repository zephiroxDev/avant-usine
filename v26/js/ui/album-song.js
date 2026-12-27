// Fenêtre d'un titre d'album officiel.
// Si un lien Archive.org est collé → lecture + système de paroles complet (comme les volumes).
// Sinon → paroles simples collées (sans message d’autorisation).
import { h } from '../core/dom.js?v=202612271800';
import { act } from '../core/api.js?v=202612271800';
import { can } from '../core/account.js?v=202612271800';
import { sheet, toast, confirm } from './overlay.js?v=202612271800';
import * as albums from '../core/albums.js?v=202612271970';
import * as player from '../core/player.js?v=202612271800';
import { getLyrics, splitBacks, isSung } from '../core/lyrics.js?v=202612271800';
import { fr } from '../core/dom.js?v=202612271800';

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
  let idx = rows.findIndex((r) => r[0] === t[0] && (r[2] || '') === (t[2] || ''));
  if (idx < 0) idx = rows.findIndex((r) => r[0] === t[0]);
  const row = idx >= 0 ? rows[idx] : t;
  const src = albums.srcOf(row) || albums.srcOf(t) || '';
  let playable = idx >= 0 ? albums.officialTrack(a, idx) : null;

  // Lien audio présent → lecture (jamais le message d’autorisation)
  if (src) {
    if ((!playable || !playable.src) && idx >= 0) playable = albums.ensureOfficial(a, idx, src);
    if (playable?.src) { openWithAudio(a, t, playable, idx); return; }
    // Dernier recours : lecture directe du lien sans passer par le catalogue
    openDirect(a, t, src);
    return;
  }

  // Pas de lien audio → paroles simples, sans message d’autorisation
  sheet(t[0], async (b, s) => {
    const words = h('div'), tools = h('div.row-actions');
    const paint = (text, editable) => {
      words.replaceChildren(text ? h('p', { style: { whiteSpace: 'pre-line', lineHeight: '1.7', overflowWrap: 'anywhere' }, text }) : h('p.note', { text: 'Pas encore de paroles pour ce titre.' }));
      tools.replaceChildren(...[text ? null : h('a.btn.btn-line', { href: genius(a, t), target: '_blank', rel: 'noopener noreferrer', text: 'Voir les paroles sur Genius' }),
        editable && can('creator') ? h('button.btn.btn-soft', { type: 'button', text: text ? 'Modifier les paroles' : 'Coller les paroles', onclick: () => editSong(a, t, text) }) : null].filter(Boolean));
    };
    b.append(h('div', { style: { display: 'grid', gap: '18px' } }, words, tools));
    paint('', false);
    words.replaceChildren();
    try { const all = await lyricsOf(a); paint(all?.[keyOf(t)] || '', Boolean(all)); } catch { paint('', false); }
  });
}

/** Lecture directe d’un lien Archive.org (sans entrée catalogue). */
function openDirect(a, t, src) {
  sheet(t[0], async (b, s) => {
    const words = h('div'), tools = h('div.row-actions');
    const playBtn = h('button.btn.btn-main', { type: 'button', onclick: () => {
      try {
        if (window.AU26?.playUrl) { window.AU26.playUrl(src, t[0]); }
        else {
          const el = document.createElement('audio');
          el.src = src; el.controls = true; el.autoplay = true; el.style.width = '100%';
          words.prepend(el);
        }
      } catch (e) { toast(e.message || 'Lecture impossible'); }
    } }, h('span', { text: 'Écouter' }));
    tools.append(playBtn);
    words.replaceChildren(h('p.note', { text: 'Lien audio prêt.' }));
    b.append(h('div', { style: { display: 'grid', gap: '18px' } }, words, tools));
    try {
      const all = await lyricsOf(a);
      const text = all?.[keyOf(t)] || '';
      if (text) words.replaceChildren(h('p', { style: { whiteSpace: 'pre-line', lineHeight: '1.7', overflowWrap: 'anywhere' }, text }));
    } catch { /* ignore */ }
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
          p.append(...fr(parts.mainText || line));
          if (parts.backText) p.append(h('span.back-vocals', { text: ' (' + parts.backText + ')' }));
          if (!isSung(line)) p.classList.add('spoken');
          wrap.append(p);
        }
        words.replaceChildren(wrap);
      } else {
        // Fallback paroles album collées
        try {
          const all = await lyricsOf(a);
          const text = all?.[keyOf(t)] || '';
          words.replaceChildren(text ? h('p', { style: { whiteSpace: 'pre-line', lineHeight: '1.7', overflowWrap: 'anywhere' }, text }) : h('p.note', { text: 'Pas encore de paroles pour ce titre.' }));
        } catch {
          words.replaceChildren(h('p.note', { text: 'Pas encore de paroles pour ce titre.' }));
        }
      }
    } catch {
      try {
        const all = await lyricsOf(a);
        const text = all?.[keyOf(t)] || '';
        words.replaceChildren(text ? h('p', { style: { whiteSpace: 'pre-line', lineHeight: '1.7', overflowWrap: 'anywhere' }, text }) : h('p.note', { text: 'Pas encore de paroles pour ce titre.' }));
      } catch {
        words.replaceChildren(h('p.note', { text: 'Pas encore de paroles pour ce titre.' }));
      }
    }

    if (can('creator')) {
      tools.append(h('button.btn.btn-soft', { type: 'button', text: 'Paroles (simple)', onclick: async () => {
        try { const all = await lyricsOf(a); editSong(a, t, all?.[keyOf(t)] || ''); } catch { editSong(a, t, ''); }
      } }));
    }
  });
}

function editSong(a, t, text) {
  const area = h('textarea.input', { rows: '16', maxlength: String(MAX), spellcheck: 'false', 'aria-label': 'Paroles' });
  area.value = text || '';
  const count = h('p.note', { role: 'status' });
  const upd = () => { count.textContent = area.value.length + ' / ' + MAX; };
  area.addEventListener('input', upd); upd();
  sheet('Paroles · ' + t[0], (b, w) => {
    b.append(h('div', { style: { display: 'grid', gap: '14px' } }, area, count,
      h('div.row-actions',
        h('button.btn.btn-main', { type: 'button', text: 'Enregistrer', onclick: async () => {
          try {
            await act('au_album_lyrics_31', 'save', { slug: a.slug, title: keyOf(t), text: area.value.slice(0, MAX) });
            forgetSongs(a.slug); toast('Paroles enregistrées.'); w.close();
          } catch (e) { toast(e?.cause?.code === 'PGRST202' ? 'La partie serveur n’est pas encore installée.' : e.message); }
        } }),
        text ? h('button.btn.btn-danger', { type: 'button', text: 'Effacer', onclick: async () => {
          if (!(await confirm('Effacer les paroles ?', 'Les paroles de « ' + t[0] + ' » seront retirées.', { ok: 'Effacer', danger: true }))) return;
          try {
            await act('au_album_lyrics_31', 'save', { slug: a.slug, title: keyOf(t), text: '' });
            forgetSongs(a.slug); toast('Paroles effacées.'); w.close();
          } catch (e) { toast(e.message); }
        } }) : null)));
  });
}

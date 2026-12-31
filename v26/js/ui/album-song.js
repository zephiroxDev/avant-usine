// Fenêtre d'un titre d'album officiel : ses paroles si le créateur les a collées, sinon la recherche Genius. Jamais de son.
import { h } from '../core/dom.js?v=202612312200';
import { act } from '../core/api.js?v=202612312200';
import { can } from '../core/account.js?v=202612312200';
import { sheet, toast, confirm } from './overlay.js?v=202612312200';
import * as albums from '../core/albums.js?v=202612312200';
import { track } from '../core/catalog.js?v=202612312200';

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

/** Morceau déjà dans un volume : un message, puis on est emmené dessus, dans son volume (27.2 : tout seul après 4 secondes). */
function openTwin(t, twin) {
  const n = twin.volume?.number ?? String(twin.key).split(':')[0], href = '#/volume/' + n + '?morceau=' + encodeURIComponent(twin.key);
  let left = 4, timer = 0;
  sheet(t[0], (b) => {
    const wait = h('p.note'), say = () => { wait.textContent = 'Tu y vas dans ' + left + (left > 1 ? ' secondes.' : ' seconde.'); };
    say();
    timer = setInterval(() => { if (--left > 0) { say(); return; } clearInterval(timer); location.hash = href; }, 1000);
    b.append(h('div', { style: { display: 'grid', gap: '18px' } },
      h('p', { text: 'Ce morceau est déjà dans Avant l’usine vol. ' + n + '. Tu peux l’écouter là-bas, avec ses paroles.' }), wait,
      h('div.row-actions', h('a.btn.btn-main', { href, text: 'Aller au volume ' + n }), edit(t))));
  }, { onClose: () => clearInterval(timer) });
}
const edit = (t) => (t.bonus?.edit ? h('button.btn.btn-line', { type: 'button', text: 'Modifier ou relier ce titre', onclick: () => t.bonus.edit() }) : null);

export function openSong(a, t) {
  const twin = t.bonus ? track(t.bonus.key || '') : albums.twinOf(a, t);
  if (twin) { openTwin(t, twin); return; }
  sheet(t[0], async (b, s) => {
    const words = h('div'), tools = h('div.row-actions');
    const paint = (text, editable) => {
      words.replaceChildren(text ? h('p', { style: { whiteSpace: 'pre-line', lineHeight: '1.7', overflowWrap: 'anywhere' }, text }) : h('p.note', { text: 'Pas encore de paroles pour ce titre.' }));
      tools.replaceChildren(...[text ? null : h('a.btn.btn-line', { href: genius(a, t), target: '_blank', rel: 'noopener noreferrer', text: 'Voir les paroles sur Genius' }),
        editable && can('creator') ? h('button.btn.btn-soft', { type: 'button', text: text ? 'Modifier les paroles' : 'Coller les paroles', onclick: () => editSong(a, t, text) }) : null, edit(t)].filter(Boolean));
    };
    b.append(h('div', { style: { display: 'grid', gap: '18px' } }, words, tools, h('p.note', { text: albums.NO_SOUND })));
    paint('', false);
    words.replaceChildren();
    try { const all = await lyricsOf(a); paint(all?.[keyOf(t)] || '', Boolean(all)); } catch { paint('', false); }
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

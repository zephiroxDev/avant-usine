// Studio › Albums officiels : un extrait court (30 s au plus) par titre, lu depuis Archive.org à la place de celui de Deezer.
import { h } from '../../core/dom.js?v=202612260018';
import { act } from '../../core/api.js?v=202612260018';
import * as albums from '../../core/albums.js?v=202612260018';
import { toast } from '../../ui/overlay.js?v=202612260018';

const LINK = /^https:\/\/archive\.org\/download\/[^\s"'<>\\]+\.(mp3|m4a|aac|ogg|opus|flac|wav)$/i;

/** Durée réelle du fichier, en secondes. Erreur claire si le lien ne se lit pas. */
function lengthOf(url) {
  return new Promise((ok, no) => {
    const a = new Audio();
    const end = (f, v) => { clearTimeout(timer); a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); f(v); };
    const timer = setTimeout(() => end(no, new Error('Archive.org ne répond pas pour ce lien.')), 20000);
    a.preload = 'metadata';
    a.onloadedmetadata = () => (Number.isFinite(a.duration) && a.duration > 0 ? end(ok, a.duration) : end(no, new Error('La durée de ce fichier est illisible.')));
    a.onerror = () => end(no, new Error('Ce lien ne mène pas à un fichier audio lisible.'));
    a.src = url;
  });
}
async function check(url) {
  if (!LINK.test(url)) throw new Error('Prends le lien direct du fichier, de la forme https://archive.org/download/…/extrait.mp3.');
  const seconds = await lengthOf(url);
  if (seconds > albums.CLIP_MAX) throw new Error('Ce fichier dure ' + Math.floor(seconds / 60) + ' min ' + String(Math.floor(seconds % 60)).padStart(2, '0') + '. Un extrait dure 30 secondes au plus.');
  return seconds;
}

export function clips(a) {
  const tile = h('div.tile', { style: { gap: '12px' } }, h('h3', { text: 'Extraits' }));
  if (!albums.clipsReady()) { tile.append(h('p.note', { text: 'La partie serveur des extraits n’est pas encore installée, ou ne répond pas.' })); return tile; }
  const rows = albums.rowsOf(a).map((t, i) => {
    const link = h('input.input', { type: 'url', value: albums.clipOf(a, i), placeholder: 'https://archive.org/download/…', 'aria-label': 'Extrait de ' + t[0], spellcheck: 'false' });
    const note = h('p.note', { role: 'status', hidden: true });
    link.addEventListener('input', () => { note.hidden = true; });
    link.addEventListener('paste', (e) => { // plusieurs liens collés d'un coup : un par titre, à partir de celui-ci
      const lines = (e.clipboardData?.getData('text') || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (lines.length < 2) return;
      e.preventDefault();
      lines.slice(0, rows.length - i).forEach((s, k) => { rows[i + k].link.value = s; rows[i + k].note.hidden = true; });
    });
    return { t, i, link, note, el: h('div.field', h('span', { text: String(i + 1).padStart(2, '0') + ' · ' + t[0] }), link, note) };
  });
  const save = h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Enregistrer les extraits', onclick: async () => {
    const todo = rows.filter((r) => r.link.value.trim() !== albums.clipOf(a, r.i));
    if (!todo.length) { toast('Rien n’a changé.'); return; }
    save.disabled = true;
    let done = 0;
    const queue = [...todo];
    const work = async () => {
      for (let r = queue.shift(); r; r = queue.shift()) {
        const url = r.link.value.trim();
        r.note.hidden = false; r.note.textContent = url ? 'Vérification…' : 'Retrait…';
        try {
          if (url) await act('au_album_extracts_30', 'save', { slug: a.slug, rank: r.i, title: r.t[0], url, seconds: (await check(url)).toFixed(2) });
          else await act('au_album_extracts_30', 'remove', { slug: a.slug, rank: r.i });
          done++; r.note.textContent = url ? 'Enregistré.' : 'Retiré.';
        } catch (e) { r.note.textContent = e.message; }
      }
    };
    await Promise.all([work(), work(), work()]);
    if (done) await albums.loadClips(true);
    save.disabled = false;
    toast(done === todo.length ? 'Extraits enregistrés.' : (todo.length - done) + ' lien' + (todo.length - done > 1 ? 's' : '') + ' à corriger.');
  } });
  tile.append(h('p', { text: 'Colle le lien direct Archive.org d’un extrait de 30 secondes au plus. Il passe avant celui de Deezer. Case vide : l’extrait Deezer reste.' }),
    h('p.note', { text: 'Tu peux coller plusieurs liens d’un coup, un par ligne : ils se rangent dans l’ordre des titres.' }),
    ...rows.map((r) => r.el), h('div.row-actions', save));
  return tile;
}

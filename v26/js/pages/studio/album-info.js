// Studio › Albums officiels : corriger à la main le titre, la date, le type et la tracklist d'un album. Rien n'est public avant « Enregistrer ».
// 27.12.2026 : champ « Lien audio (Archive.org) » par titre → le morceau devient jouable + système de paroles complet.
import { h, clock } from '../../core/dom.js?v=202612271800';
import { act } from '../../core/api.js?v=202612271800';
import * as albums from '../../core/albums.js?v=202612271940';
import { forgetSongs } from '../../ui/album-song.js?v=202612271940';
import { toast, confirm, sheet } from '../../ui/overlay.js?v=202612271800';
import { readTracks, writeTracks } from './official-prep.js?v=202612271800';

const draftKey = (slug) => 'au26-album-draft-' + slug;
const store = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* brouillon facultatif */ } };
const seconds = (s) => { const v = s.trim(); if (!v) return 0; const m = v.match(/^(\d{1,3})[:.'’\s]([0-5]?\d)$/); return m ? m[1] * 60 + Number(m[2]) : -1; };

/** Contenu modifiable d'un album. from : titre actuellement en ligne (pour que ses paroles suivent), orig : titre d'origine. */
function stateOf(a) {
  const cuts = albums.breaksOf(a), x = a.extra?.length ? a.tracks.length : -1, base = albums.original(a.slug);
  return { title: a.title, artist: a.artist || '', date: a.date || '', type: a.type, extraName: a.extraName || '',
    rows: albums.rowsOf(a).map((t, i) => ({ t: t[0], f: t[2] || '', s: t[1] ? clock(t[1]) : '', src: albums.srcOf(t) || '', from: t[0], orig: t[3] ?? (a === base ? t[0] : ''), cd: cuts.includes(i), x: i === x })) };
}

export function albumInfo(a, after) {
  const tile = h('div.tile', { style: { gap: '14px' } });
  const live = JSON.stringify(stateOf(a));
  let s = JSON.parse(live), opened = -1, back = false;
  try { const d = JSON.parse(localStorage.getItem(draftKey(a.slug)) || 'null'); if (d?.live === live && d.now?.rows?.length) { s = d.now; back = true; } } catch { /* brouillon illisible */ }
  const status = h('p.note', { role: 'status' }), save = h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Enregistrer', onclick: send });
  const drop = h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Abandonner mes changements', onclick: () => { s = JSON.parse(live); opened = -1; touch(); paint(); } });
  const rows = h('div.tracks');
  const touch = () => {
    const now = JSON.stringify(s), changed = now !== live;
    store(draftKey(a.slug), changed ? JSON.stringify({ live, now: s }) : '');
    status.textContent = back && changed ? 'Brouillon repris · non enregistré' : changed ? 'Modifications non enregistrées' : '';
    save.disabled = drop.hidden = !changed; if (!changed) save.disabled = true;
    if (!changed && !back) status.textContent = '';
  };
  const field = (label, el) => h('label.field', { style: { display: 'grid', gap: '6px' } }, h('span.note', { text: label }), el);
  const input = (get, set, attrs) => h('input.input', { value: get, autocomplete: 'off', ...attrs, oninput: (e) => { set(e.currentTarget.value); touch(); } });

  function paint() {
    tile.replaceChildren(h('h3', { text: 'Infos de l’album' }),
      field('Titre de l’album', input(s.title, (v) => { s.title = v; }, { maxlength: '120' })),
      field('Artiste', input(s.artist || 'JuL', (v) => { s.artist = v; }, { maxlength: '80' })),
      field('Date (AAAA-MM-JJ)', input(s.date, (v) => { s.date = v; }, { maxlength: '10', placeholder: '2014-12-01' })),
      field('Type', (() => { const sel = h('select.input'); ['album', 'tape', 'live', 'collab', 'old'].forEach((k) => sel.append(h('option', { value: k, text: albums.KIND[k], selected: s.type === k }))); sel.onchange = () => { s.type = sel.value; touch(); }; return sel; })()),
      field('Nom de la réédition / bonus', input(s.extraName, (v) => { s.extraName = v; }, { maxlength: '40' })),
      h('h3', { text: 'Tracklist' }),
      h('p', { text: 'Touche un titre pour le corriger, le déplacer, coller un lien audio Archive.org ou le retirer.' }), rows,
      h('div.row-actions',
        h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Ajouter un titre', disabled: s.rows.length >= 120, onclick: () => { s.rows.push({ t: '', f: '', s: '', src: '', from: '', orig: '', cd: false, x: false }); opened = s.rows.length - 1; touch(); list(true); } }),
        h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Coller une tracklist', onclick: pasteList })),
      status, h('div.row-actions', save, drop, a.edited ? h('button.btn.btn-danger.btn-sm', { type: 'button', text: 'Remettre les infos d’origine', onclick: reset }) : null));
    list();
    touch();
  }

  function list(scroll) {
    rows.replaceChildren(...s.rows.map((r, i) => {
      const open = opened === i;
      const head = h('button.trk', { type: 'button', onclick: () => { opened = open ? -1 : i; list(); } },
        h('span.trk-n', { text: String(i + 1).padStart(2, '0') }),
        h('span.trk-main', h('span.trk-title', { text: r.t || '(sans titre)' }), r.f ? h('span.trk-sub', { text: r.f }) : null),
        r.src ? h('span.trk-time', { text: '♪' }) : (r.s ? h('span.trk-time', { text: r.s }) : null));
      if (!open) return head;
      return h('div.tile', { style: { gap: '10px', padding: '12px' } }, head,
        field('Titre', input(r.t, (v) => { r.t = v; touch(); list(); }, { maxlength: '160' })),
        field('Featuring', input(r.f, (v) => { r.f = v; touch(); }, { maxlength: '120' })),
        field('Durée (3:21)', input(r.s, (v) => { r.s = v; touch(); }, { maxlength: '7', placeholder: '3:21' })),
        field('Lien audio Archive.org (vide = pas de son)', h('input.input', { value: r.src || '', type: 'url', maxlength: '500', placeholder: 'https://archive.org/download/…', spellcheck: 'false', oninput: (e) => { r.src = e.currentTarget.value; touch(); } })),
        h('div.row-actions',
          h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Monter', disabled: i === 0, onclick: () => { s.rows.splice(i - 1, 0, s.rows.splice(i, 1)[0]); opened = i - 1; touch(); list(); } }),
          h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Descendre', disabled: i === s.rows.length - 1, onclick: () => { s.rows.splice(i + 1, 0, s.rows.splice(i, 1)[0]); opened = i + 1; touch(); list(); } }),
          h('button.btn.btn-danger.btn-sm', { type: 'button', text: 'Retirer', onclick: () => { s.rows.splice(i, 1); opened = -1; touch(); list(); } }),
          h('label', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, h('input', { type: 'checkbox', checked: r.cd, onchange: (e) => { r.cd = e.currentTarget.checked; touch(); } }), 'Nouveau CD'),
          h('label', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, h('input', { type: 'checkbox', checked: r.x, onchange: (e) => { s.rows.forEach((x) => { x.x = false; }); r.x = e.currentTarget.checked; touch(); list(); } }), 'Début réédition'));
    }));
    if (scroll && opened >= 0) rows.children[opened]?.scrollIntoView({ block: 'nearest' });
  }

  function pasteList() {
    sheet('Coller une tracklist', (b, sclose) => {
      const area = h('textarea.input', { style: { minHeight: '200px' }, placeholder: '1. Titre (feat. X) 3:21' });
      area.value = writeTracks({ tracks: s.rows.map((r) => ({ title: r.t, feat: r.f, seconds: Math.max(0, seconds(r.s)) })), discs: s.rows.flatMap((r, i) => (r.cd && i ? [i] : [])) });
      b.append(h('form', { style: { display: 'grid', gap: '12px' }, onsubmit: (e) => {
        e.preventDefault();
        const t = readTracks(area.value);
        if (!t.tracks.length) { toast('Colle d’abord les titres.'); return; }
        const left = s.rows.map((r) => ({ ...r }));
        const main = s.rows.findIndex((r) => r.x);
        s.rows = t.tracks.map((r, i) => { const k = left.findIndex((o) => o.t.trim() === r.title), old = k < 0 ? null : left.splice(k, 1)[0];
          return { t: r.title, f: r.feat, s: r.seconds ? clock(r.seconds) : '', src: old?.src || '', from: old?.from || '', orig: old?.orig || '', cd: t.discs.includes(i), x: main > 0 && i === main }; });
        opened = -1; touch(); list(); sclose.close(); toast('Tracklist collée.');
      } }, area, h('button.btn.btn-main', { type: 'submit', text: 'Appliquer' })));
    });
  }

  async function send() {
    const bad = s.rows.findIndex((r) => !r.t.trim() || seconds(r.s) < 0);
    if (!s.title.trim()) { toast('Il faut un titre d’album.'); return; }
    if (bad >= 0) { opened = bad; list(true); toast(s.rows[bad].t.trim() ? 'La durée de « ' + s.rows[bad].t + ' » doit ressembler à 3:21.' : 'Un titre est vide.'); return; }
    const kept = new Set(s.rows.filter((r) => r.from === r.t.trim()).map((r) => r.from));
    const x = s.rows.findIndex((r) => r.x);
    save.disabled = true;
    try {
      await act('au_album_info_32', 'save', { slug: a.slug, title: s.title.trim(), artist: s.artist.trim() === 'JuL' ? '' : s.artist.trim(), date: s.date, type: s.type, extraName: s.extraName.trim(),
        tracks: s.rows.map((r) => ({ t: r.t.trim(), f: r.f.trim(), s: seconds(r.s), o: r.orig, src: (r.src || '').trim() })), discs: s.rows.flatMap((r, i) => (r.cd && i ? [i] : [])), extra: x > 0 ? x : null,
        renames: s.rows.filter((r) => r.from && r.from !== r.t.trim() && !kept.has(r.from)).map((r) => ({ from: r.from, to: r.t.trim() })) });
      await done('Infos enregistrées : elles sont en ligne.');
    } catch (e) { toast(e?.cause?.code === 'PGRST202' ? 'La partie serveur n’est pas encore installée. Tes changements sont gardés sur cet appareil.' : e.message); save.disabled = false; }
  }
  async function reset() {
    if (!(await confirm('Remettre les infos d’origine ?', 'Tes corrections de « ' + a.title + ' » seront effacées. La pochette et les paroles restent.', { ok: 'Remettre l’origine', danger: true }))) return;
    const now = stateOf(a).rows;
    try { await act('au_album_info_32', 'reset', { slug: a.slug, renames: now.filter((r) => r.orig && r.orig !== r.t).map((r) => ({ from: r.t, to: r.orig })) }); await done('Infos d’origine remises.'); } catch (e) { toast(e.message); }
  }
  async function done(text) {
    store(draftKey(a.slug), '');
    forgetSongs(a.slug);
    albums.saveSrcs(a.slug, s.rows.map((r) => ({ src: (r.src || '').trim() })));
    await albums.loadInfo(true);
    toast(text);
    after();
  }

  paint();
  return tile;
}

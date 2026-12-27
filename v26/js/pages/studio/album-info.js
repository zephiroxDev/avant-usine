// Studio › Albums officiels : corriger à la main le titre, la date, le type et la tracklist d'un album. Rien n'est public avant « Enregistrer ».
// 27.12.2026 : champ « Lien audio (Archive.org) » par titre → le morceau devient jouable + système de paroles complet.
import { h, clock } from '../../core/dom.js?v=202612271800';
import { act } from '../../core/api.js?v=202612271800';
import * as albums from '../../core/albums.js?v=202612271970';
import { forgetSongs } from '../../ui/album-song.js?v=202612271970';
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
  if (s.rows.some((r) => (r.src || '').trim())) albums.saveSrcs(a.slug, s.rows.map((r) => ({ src: (r.src || '').trim() })));
  const status = h('p.note', { role: 'status' }), save = h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Enregistrer', onclick: send });
  const drop = h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Abandonner mes changements', onclick: () => { s = JSON.parse(live); opened = -1; touch(); paint(); } });
  const rows = h('div.tracks');
  const touch = () => {
    const now = JSON.stringify(s), changed = now !== live;
    store(draftKey(a.slug), changed ? JSON.stringify({ live, now: s }) : '');
    status.textContent = back && changed ? 'Brouillon repris · non enregistré' : changed ? 'Modifications non enregistrées' : '';
    save.disabled = drop.hidden = !changed; if (!changed) save.disabled = true;
  };
  const field = (label, el) => h('label.field', h('span', { text: label }), el);
  const input = (value, on, more = {}) => h('input.input', { value, autocomplete: 'off', oninput: (e) => on(e.currentTarget.value), ...more });

  function paint() {
    tile.replaceChildren(
      h('h3', { text: 'Infos et tracklist' }),
      field('Titre', input(s.title, (v) => { s.title = v; touch(); }, { maxlength: '120' })),
      field('Artiste (vide = JuL)', input(s.artist, (v) => { s.artist = v; touch(); }, { maxlength: '80', placeholder: 'JuL' })),
      field('Date (AAAA-MM-JJ)', input(s.date, (v) => { s.date = v; touch(); }, { maxlength: '10', placeholder: '2014-12-01' })),
      field('Type', (() => { const sel = h('select.input'); Object.entries(albums.KIND).forEach(([k, label]) => sel.append(h('option', { value: k, text: label, selected: s.type === k }))); sel.onchange = () => { s.type = sel.value; touch(); }; return sel; })()),
      h('div.row-actions', h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Ajouter un titre', disabled: s.rows.length >= 120, onclick: () => { s.rows.push({ t: '', f: '', s: '', src: '', from: '', orig: '', cd: false, x: false }); opened = s.rows.length - 1; touch(); list(true); } }),
        h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Coller toute la tracklist', onclick: paste })),
      rows,
      status, h('div.row-actions', save, drop, a.edited ? h('button.btn.btn-danger.btn-sm', { type: 'button', text: 'Remettre les infos d’origine', onclick: reset }) : null));
    list(); touch();
  }

  function list(focus) {
    let n = 0, cd = 1;
    const cds = s.rows.some((r) => r.cd);
    rows.replaceChildren(...s.rows.flatMap((r, i) => {
      if (r.cd || r.x) n = 0;
      n++;
      const head = r.cd ? 'CD ' + (++cd) : r.x ? 'Titres en plus' : i === 0 && cds ? 'CD 1' : '';
      const name = h('span.trk-title', { text: r.t || 'Nouveau titre' }), sub = h('span.trk-sub', { text: r.f, hidden: !r.f }), time = h('span.trk-time', { text: r.s });
      const on = opened === i;
      const line = h('div.trk', h('span.trk-n', { text: String(n).padStart(2, '0') }), h('button.trk-main', { type: 'button', 'aria-expanded': String(on), 'aria-label': 'Modifier ' + (r.t || 'le nouveau titre'), onclick: () => { opened = on ? -1 : i; list(!on); } }, name, sub), time);
      const tool = (label, off, fn, kind = '.btn-line') => h('button.btn.btn-sm' + kind, { type: 'button', text: label, disabled: off, onclick: () => { fn(); touch(); list(); } });
      return [head ? h('h4.disc-title', { style: { margin: '10px 0 0' }, text: head }) : null, line, on ? h('div', { style: { display: 'grid', gap: '10px', padding: '4px 0 18px' } },
        field('Titre', h('input.input', { value: r.t, maxlength: '160', autocomplete: 'off', class: 'at-first', oninput: (e) => { r.t = e.currentTarget.value; name.textContent = r.t || 'Nouveau titre'; touch(); } })),
        field('Invités (vide si aucun)', h('input.input', { value: r.f, maxlength: '200', autocomplete: 'off', oninput: (e) => { r.f = e.currentTarget.value; sub.textContent = r.f; sub.hidden = !r.f; touch(); } })),
        field('Durée, par exemple 3:21', h('input.input', { value: r.s, maxlength: '7', autocomplete: 'off', oninput: (e) => { r.s = e.currentTarget.value; time.textContent = r.s; touch(); } })),
        field('Lien audio Archive.org (vide = pas de son)', h('input.input', { value: r.src || '', type: 'url', maxlength: '500', placeholder: 'https://archive.org/download/…', spellcheck: 'false', oninput: (e) => { r.src = e.currentTarget.value; touch(); } })),
        h('div.row-actions', tool('Monter', i === 0, () => move(i, -1)), tool('Descendre', i === s.rows.length - 1, () => move(i, 1)),
          i ? tool(r.cd ? 'Ne plus commencer un CD ici' : 'Nouveau CD ici', false, () => { r.cd = !r.cd; }) : null,
          i ? tool(r.x ? 'Plus de partie « en plus »' : 'Titres en plus à partir d’ici', false, () => { const v = !r.x; s.rows.forEach((o) => { o.x = false; }); r.x = v; }) : null,
          tool('Retirer', s.rows.length === 1, () => { const next = s.rows[i + 1]; if (next && i) { next.cd ||= r.cd; next.x ||= r.x; } s.rows.splice(i, 1); if (s.rows[0]) s.rows[0].cd = s.rows[0].x = false; opened = -1; }, '.btn-danger')),
        r.x ? field('Nom de l’édition', input(s.extraName, (v) => { s.extraName = v; }, { maxlength: '60', placeholder: 'Réédition' })) : null) : null].filter(Boolean);
    }));
    if (focus) rows.querySelector('.at-first')?.focus();
  }

  /** Les séparations de CD restent à leur place : seuls les titres bougent. */
  function move(i, d) {
    const p = s.rows[i], q = s.rows[i + d];
    [p.cd, q.cd] = [q.cd, p.cd]; [p.x, q.x] = [q.x, p.x];
    s.rows[i] = q; s.rows[i + d] = p; opened = i + d;
  }

  function paste() {
    const cuts = s.rows.flatMap((r, i) => (r.cd ? [i] : []));
    const area = h('textarea.input', { rows: '14', spellcheck: 'false', 'aria-label': 'Tracklist' });
    area.value = writeTracks({ tracks: s.rows.map((r) => ({ title: r.t, feat: r.f, seconds: Math.max(0, seconds(r.s)) })), discs: cuts });
    sheet('Tracklist de « ' + a.title + ' »', (b, w) => b.append(h('div', { style: { display: 'grid', gap: '14px' } },
      h('p.note', { text: 'Un titre par ligne : « Titre (feat. Invité) 3:21 ». Une ligne « CD 2 » commence un nouveau CD.' }), area,
      h('div.row-actions', h('button.btn.btn-main', { type: 'button', text: 'Utiliser cette liste', onclick: () => {
        const t = readTracks(area.value);
        if (!t.tracks.length) { toast('Colle d’abord les titres.'); return; }
        const left = [...s.rows], main = s.rows.findIndex((r) => r.x);
        s.rows = t.tracks.map((r, i) => { const k = left.findIndex((o) => o.t.trim() === r.title), old = k < 0 ? null : left.splice(k, 1)[0];
          return { t: r.title, f: r.feat, s: r.seconds ? clock(r.seconds) : '', src: old?.src || '', from: old?.from || '', orig: old?.orig || '', cd: t.discs.includes(i), x: main > 0 && i === main }; });
        opened = -1; w.close(); touch(); paint();
      } })))));
  }

  async function send() {
    const bad = s.rows.findIndex((r) => !r.t.trim() || seconds(r.s) < 0);
    if (!s.title.trim()) { toast('Il faut un titre d’album.'); return; }
    if (bad >= 0) { opened = bad; list(true); toast(s.rows[bad].t.trim() ? 'La durée de « ' + s.rows[bad].t + ' » doit ressembler à 3:21.' : 'Un titre est vide.'); return; }
    const kept = new Set(s.rows.filter((r) => r.from === r.t.trim()).map((r) => r.from));
    const x = s.rows.findIndex((r) => r.x);
    save.disabled = true;
    // Toujours garder les liens audio en local (même si le serveur ignore encore le champ src)
    albums.saveSrcs(a.slug, s.rows.map((r) => ({ src: (r.src || '').trim() })));
    try {
      await act('au_album_info_32', 'save', { slug: a.slug, title: s.title.trim(), artist: s.artist.trim() === 'JuL' ? '' : s.artist.trim(), date: s.date, type: s.type, extraName: s.extraName.trim(),
        tracks: s.rows.map((r) => ({ t: r.t.trim(), f: r.f.trim(), s: seconds(r.s), o: r.orig, src: (r.src || '').trim() })), discs: s.rows.flatMap((r, i) => (r.cd && i ? [i] : [])), extra: x > 0 ? x : null,
        renames: s.rows.filter((r) => r.from && r.from !== r.t.trim() && !kept.has(r.from)).map((r) => ({ from: r.from, to: r.t.trim() })) });
      await done('Infos enregistrées : elles sont en ligne.');
    } catch (e) { toast(e?.cause?.code === 'PGRST202' ? 'Liens audio gardés sur cet appareil. La partie serveur n’est pas encore installée pour le reste.' : e.message); save.disabled = false; }
  }
  async function reset() {
    if (!(await confirm('Remettre les infos d’origine ?', 'Tes corrections de « ' + a.title + ' » seront effacées. La pochette et les paroles restent.', { ok: 'Remettre l’origine', danger: true }))) return;
    const now = stateOf(a).rows;
    try { await act('au_album_info_32', 'reset', { slug: a.slug, renames: now.filter((r) => r.orig && r.orig !== r.t).map((r) => ({ from: r.t, to: r.orig })) }); await done('Infos d’origine remises.'); } catch (e) { toast(e.message); }
  }
  async function done(text) { store(draftKey(a.slug), ''); forgetSongs(a.slug); albums.saveSrcs(a.slug, s.rows.map((r) => ({ src: (r.src || '').trim() }))); await albums.loadInfo(true); toast(text); after(); }

  paint();
  return tile;
}

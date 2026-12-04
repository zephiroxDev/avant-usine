// 26.3 — Studio › « Artistes des couplets » (créateur). Pour un featuring déjà synchronisé : sélectionner des lignes
// et les attribuer à un artiste. Dans le lecteur, JuL reste à gauche en blanc, chaque invité passe à droite dans sa
// couleur, et son nom prend cette couleur partout où il est crédité.
// Stockage sans migration : pistes « tracks » (marquées artist + color) et « line_tracks » de la synchronisation
// publiée, envoyées comme une correction (au_sync submit) puis publiées aussitôt (au_sync approve).
import { h } from '../../core/dom.js?v=202612042200';
import { act } from '../../core/api.js?v=202612042200';
import * as cat from '../../core/catalog.js?v=202612042200';
import { forgetLyrics, artistsOf, ARTIST_COLORS } from '../../core/lyrics.js?v=202612042200';
import { featNames, forgetCredits, fold } from '../../core/credits.js?v=202612042200';
import { toast } from '../../ui/overlay.js?v=202612042200';

// 26.5.1 : aussi ouvert à tous les membres depuis la page d'un featuring (« Qui chante quoi ? ») : { single, propose }.
// En mode proposition, l'envoi reste en attente (au_sync submit seul) et un modérateur le publie depuis le Studio.
export async function couplets(box, initialKey = '', { single = false, propose = false } = {}) {
  const feats = cat.allTracks().filter((t) => t.feat && t.playable !== false);
  let key = initialKey || '';
  let data = null;      // synchronisation publiée (studio_data)
  let artists = [];     // [{ id, name, color }] — le premier est JuL
  let assign = [];      // id d'artiste par ligne
  const picked = new Set();
  let anchor = -1;      // dernière ligne touchée (Maj + clic = plage)

  const pick = h('select.input', { 'aria-label': 'Morceau' },
    h('option', { value: '', text: feats.length ? 'Choisis un featuring…' : 'Aucun featuring dans le catalogue' }),
    feats.map((t) => h('option', { value: t.key, selected: t.key === key, text: t.volume.label + ' · ' + t.number + '. ' + t.title + ' (feat. ' + t.feat + ')' })));
  pick.addEventListener('change', () => load(pick.value));
  const work = h('div.cp');
  box.replaceChildren(...(single ? [] : [h('label.field', h('span', { text: 'Morceau' }), pick)]), work);
  if (key) await load(key);

  async function load(k) {
    key = k; data = null; picked.clear(); anchor = -1;
    if (!k) { work.replaceChildren(); return; }
    work.replaceChildren(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
    try { data = await act('au_sync', 'published', { track: k }); } catch (e) { work.replaceChildren(h('p.empty', { text: e.message })); return; }
    // 26.5.1 : rétrocompatible — une synchronisation de l'ancien Atelier est convertie au format actuel.
    if (data?.lines?.length && !Array.isArray(data.tracks)) data = fromLegacy(data);
    if (!data?.lines?.length || !Array.isArray(data.tracks)) {
      work.replaceChildren(h('p.empty', { text: data?.lines?.length ? 'La synchronisation de ce morceau est trop ancienne pour être reprise automatiquement : refais-la dans l’Atelier, puis reviens ici.' : 'Ce morceau n’est pas encore synchronisé : il faut d’abord le synchroniser dans l’Atelier, puis tu pourras attribuer ses couplets.' }),
        h('div.row-actions', h('a.btn.btn-line.btn-sm', { href: '#/communaute/contribuer?morceau=' + encodeURIComponent(k), text: 'Synchroniser dans l’Atelier' })));
      return;
    }
    const t = cat.track(k);
    const saved = artistsOf(data);
    if (saved.length) {
      artists = saved.map((a, i) => ({ id: a.id, name: a.name, color: i ? a.color : '' }));
      assign = data.lines.map((_, i) => (artists.some((a) => a.id === data.line_tracks?.[i]) ? data.line_tracks[i] : artists[0].id));
    } else {
      // Premier passage : JuL + les invités du titre, toutes les lignes à JuL.
      artists = [{ id: 'main', name: 'JuL', color: '' }, ...featNames(t?.feat).map((n, i) => ({ id: 'a' + (i + 2), name: n, color: ARTIST_COLORS[i % ARTIST_COLORS.length] }))];
      assign = data.lines.map(() => 'main');
    }
    paint();
  }

  /** Ancienne synchronisation (lines, times, curves [[lettre, temps]…], duration) → format de l'Atelier actuel.
   *  Envoyée sans correction_of : le serveur vérifie alors que les paroles source n'ont pas changé. */
  function fromLegacy(old) {
    const lines = (old.lines || []).map((l) => String(l ?? ''));
    const times = (old.times || []).map(Number);
    const n = lines.length;
    const d = Number(old.duration) || Math.max(...times.filter(Number.isFinite), 0) + 10;
    if (!n || times.length !== n || times.some((t, i) => !Number.isFinite(t) || t < 0 || t > d || (i && t < times[i - 1]))) return null;
    const limit = (i) => Math.min(d, i + 1 < n ? Math.max(times[i + 1], times[i] + 0.05) : d);
    let mode = old.sync_mode === 'blocks' || !Array.isArray(old.curves) ? 'blocks' : 'highlight';
    const curves = [], ends = [];
    for (let i = 0; i < n; i++) {
      const a = times[i], len = lines[i].length;
      let c = mode === 'highlight' && Array.isArray(old.curves[i]) ? old.curves[i] : null;
      if (c) {
        // Points qui avancent (lettre et temps), dans la phrase, puis début [0, a] et fin [longueur, b] imposés.
        const pts = [[0, a]];
        for (const q of c) {
          const x = Number(q?.[0]), t = Number(q?.[1]);
          const [px, pt] = pts[pts.length - 1];
          if (Number.isFinite(x) && Number.isFinite(t) && x > px && x <= len && t > pt && t <= d) pts.push([x, t]);
        }
        const last = pts[pts.length - 1];
        if (last[0] < len) pts.push([len, Math.min(d, Math.max(last[1] + 0.05, Math.min(limit(i), last[1] + 0.6)))]);
        const b = pts[pts.length - 1][1];
        if (pts.length < 2 || !(b > a) || pts[pts.length - 1][0] !== len || pts.some((q, k) => k && !(q[1] > pts[k - 1][1]))) c = null;
        else { curves.push(pts); ends.push(b); continue; }
      }
      mode = 'blocks';
      break;
    }
    if (mode === 'blocks') {
      ends.length = 0;
      for (let i = 0; i < n; i++) ends.push(Math.max(times[i] + 0.05, Math.min(limit(i), times[i] + 6)));
      if (ends.some((b) => b > d)) return null;
    }
    return { sync_mode: mode, duration: d, lines, times, line_ends: ends, curves: mode === 'highlight' ? curves : null, tracks: [], line_tracks: [], submission_id: null, legacy: true };
  }

  function colorOf(id) { return artists.find((a) => a.id === id)?.color || ''; }
  function isFirst(id) { return artists[0]?.id === id; }

  function paint() {
    const list = h('ol.cp-lines', { 'aria-label': 'Lignes des paroles' }, data.lines.map((text, i) => {
      const id = assign[i];
      const li = h('li.cp-line' + (picked.has(i) ? '.on' : '') + (isFirst(id) ? '' : '.right'), {
        role: 'checkbox', 'aria-checked': String(picked.has(i)), tabindex: '0',
        onclick: (e) => toggle(i, e.shiftKey),
        onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(i, e.shiftKey); } },
      }, h('span.cp-n', { text: String(i + 1) }), h('span.cp-tx', { text }));
      if (colorOf(id)) li.style.setProperty('--vc', colorOf(id));
      return li;
    }));
    const chips = artists.map((a, k) => {
      const swatch = h('input.cp-color', { type: 'color', value: a.color || '#ffffff', 'aria-label': 'Couleur de ' + a.name, disabled: k === 0, title: k === 0 ? 'JuL reste en blanc, à gauche' : 'Changer la couleur' });
      swatch.addEventListener('input', () => { a.color = swatch.value; paint(); });
      const n = assign.filter((x) => x === a.id).length;
      const card = h('div.cp-artist',
        swatch,
        h('button.cp-give', { type: 'button', disabled: !picked.size, onclick: () => give(a.id) },
          h('strong', { text: a.name }), h('small', { text: (k === 0 ? 'à gauche · ' : 'à droite · ') + n + ' ligne' + (n > 1 ? 's' : '') })),
        k === 0 ? null : h('button.icon-btn.cp-del', { type: 'button', 'aria-label': 'Retirer ' + a.name, text: '✕', onclick: () => remove(a.id) }));
      card.style.setProperty('--vc', a.color || '#ffffff');
      return card;
    });
    const palette = h('div.cp-palette', ARTIST_COLORS.map((c) => h('button', { type: 'button', style: { background: c }, 'aria-label': 'Couleur ' + c, title: 'Donner cette couleur à l’artiste de la sélection', onclick: () => recolor(c) })));
    work.replaceChildren(
      h('p.note', { text: 'Touche des lignes pour les sélectionner (Maj + clic pour une plage), puis touche le nom de l’artiste qui les chante. JuL reste à gauche en blanc, chaque invité passe à droite dans sa couleur.' }),
      h('div.cp-bar',
        h('div.cp-artists', chips, h('button.btn.btn-line.btn-sm', { type: 'button', text: '+ Artiste', onclick: addArtist })),
        h('div.row-actions',
          h('span.note', { text: picked.size ? picked.size + ' ligne' + (picked.size > 1 ? 's' : '') + ' sélectionnée' + (picked.size > 1 ? 's' : '') : 'Aucune ligne sélectionnée' }),
          h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Tout', onclick: () => { data.lines.forEach((_, i) => picked.add(i)); paint(); } }),
          h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Aucune', disabled: !picked.size, onclick: () => { picked.clear(); paint(); } }))),
      list,
      h('details.cp-more', h('summary', { text: 'Couleurs proposées' }), palette),
      ...(propose ? [h('p.note', { text: 'Ta proposition sera vérifiée par un modérateur avant d’apparaître dans le lecteur.' })] : []),
      h('div.row-actions', h('button.btn.btn-main', { type: 'button', text: propose ? 'Envoyer ma proposition' : 'Publier les artistes', onclick: (e) => publish(e.currentTarget) })));
  }

  function toggle(i, range) {
    if (range && anchor >= 0) { const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)]; for (let k = a; k <= b; k++) picked.add(k); }
    else if (picked.has(i)) picked.delete(i); else picked.add(i);
    anchor = i;
    const y = window.scrollY; paint(); window.scrollTo(0, y);
    work.querySelectorAll('.cp-line')[i]?.focus({ preventScroll: true });
  }
  function give(id) { for (const i of picked) assign[i] = id; picked.clear(); anchor = -1; const y = window.scrollY; paint(); window.scrollTo(0, y); }
  function recolor(c) {
    const ids = new Set([...picked].map((i) => assign[i]).filter((id) => !isFirst(id)));
    if (!ids.size) { toast('Sélectionne une ligne d’un invité pour changer sa couleur.'); return; }
    for (const a of artists) if (ids.has(a.id)) a.color = c;
    paint();
  }
  function addArtist() {
    const name = window.prompt('Nom ou pseudonyme de l’artiste :', '');
    if (!name?.trim()) return;
    if (artists.some((a) => fold(a.name) === fold(name))) { toast('Cet artiste est déjà dans la liste.'); return; }
    const used = new Set(artists.map((a) => a.color));
    artists.push({ id: 'a' + Date.now().toString(36), name: name.trim().slice(0, 100), color: ARTIST_COLORS.find((c) => !used.has(c)) || ARTIST_COLORS[0] });
    paint();
  }
  function remove(id) {
    if (!window.confirm('Retirer cet artiste ? Ses lignes reviennent à JuL.')) return;
    artists = artists.filter((a) => a.id !== id);
    assign = assign.map((x) => (x === id ? artists[0].id : x));
    paint();
  }

  async function publish(b) {
    b.disabled = true;
    try {
      const used = artists.filter((a, k) => k === 0 || assign.includes(a.id));
      const studio_data = {
        sync_mode: data.sync_mode, duration: data.duration, lines: data.lines, times: data.times, line_ends: data.line_ends,
        curves: data.sync_mode === 'highlight' ? data.curves : null, version: '2.0',
        tracks: used.map((a, k) => ({ id: a.id, name: a.name, kind: k ? 'voice' : 'main', artist: true, color: k ? a.color : '' })),
        line_tracks: assign,
      };
      if (studio_data.curves == null) delete studio_data.curves;
      const src = await act('au_sync', 'source', { track: key });
      const sent = await act('au_sync', 'submit', { track: key, hash: src.hash, studio_data, ...(data.legacy ? {} : { correction_of: data.submission_id }) });
      if (propose) { toast('Merci ! Ta proposition est envoyée : un modérateur la vérifiera.'); box.dispatchEvent(new CustomEvent('cp-sent')); return; }
      const detail = await act('au_sync', 'review', { id: sent.id });
      await act('au_sync', 'approve', { id: sent.id, revision: detail.revision, note: 'Artistes des couplets' });
      forgetLyrics(key); forgetCredits(key);
      toast('Artistes publiés : le lecteur et les crédits sont à jour.');
      await load(key);
    } catch (e) { toast(e.message); }
    finally { b.disabled = false; }
  }
}

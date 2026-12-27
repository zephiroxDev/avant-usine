// « Qui chante quoi ? » (27.0). On choisit une voix, puis on touche la phrase où elle commence : tout le passage lui revient,
// jusqu'au prochain changement de voix. Marche sur tous les morceaux : synchronisés ou non, featuring crédité ou voix
// inconnue, et musiques importées.
// Stockage : morceau synchronisé = pistes « tracks »/« line_tracks » de la synchronisation (au_sync) ; morceau sans
// synchronisation = au_couplets_27 ; musique importée = sur l'appareil.
import { h } from '../../core/dom.js?v=202612271930';
import { act } from '../../core/api.js?v=202612271930';
import * as cat from '../../core/catalog.js?v=202612271930';
import { forgetLyrics, artistsOf, dress, isSung, ARTIST_COLORS } from '../../core/lyrics.js?v=202612271930';
import { featNames, forgetCredits, fold } from '../../core/credits.js?v=202612271930';
import { isCreator, sendSync, thanks } from '../../core/creator.js?v=202612271930';
import { sheet, toast } from '../../ui/overlay.js?v=202612271930';

/** Ouvre l'outil dans une fenêtre (page d'un morceau, options d'une musique importée). */
export function openCouplets(key, after) {
  sheet('Qui chante quoi ?', async (b, s) => {
    b.classList.add('sheet-wide');
    b.addEventListener('cp-sent', () => { s.close(); after?.(); });
    await couplets(b, key, { single: true });
  });
}

export async function couplets(box, initialKey = '', { single = false } = {}) {
  const all = cat.allTracks().filter((t) => t.playable !== false);
  let key = initialKey || '';
  let local = false;
  let data = null;      // { lines, … } synchronisation publiée, ou texte seul ({ text: true, lines })
  let artists = [];     // [{ id, name, color }] — le premier est JuL
  let assign = [];      // id d'artiste par ligne
  let active = '';      // voix choisie
  let whole = true;     // toucher une phrase = tout le passage (sinon une seule phrase)
  let undo = [];

  const option = (t) => h('option', { value: t.key, selected: t.key === key, text: t.volume.label + ' · ' + t.number + '. ' + t.title + (t.feat ? ' (feat. ' + t.feat + ')' : '') });
  const pick = h('select.input', { 'aria-label': 'Morceau' }, h('option', { value: '', text: 'Choisis un morceau…' }),
    h('optgroup', { label: 'Featurings' }, all.filter((t) => t.feat).map(option)), h('optgroup', { label: 'Autres morceaux' }, all.filter((t) => !t.feat).map(option)));
  pick.addEventListener('change', () => load(pick.value));
  const work = h('div.cp');
  box.replaceChildren(...(single ? [] : [h('label.field', h('span', { text: 'Morceau' }), pick)]), work);
  if (key) await load(key);

  async function load(k) {
    key = k; data = null; undo = []; active = ''; local = k.startsWith('local:');
    if (!k) { work.replaceChildren(); return; }
    work.replaceChildren(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
    const t = cat.track(k);
    let saved = [], given = null;
    if (local) {
      const l = t?.lyricsData;
      if (['highlight', 'blocks'].includes(l?.sync_mode) && l.lines?.length && Array.isArray(l.tracks)) data = l;
      else data = { text: true, lines: String(t?.plain || (l?.lines || []).join('\n')).replace(/\r/g, '').split('\n').map((x) => x.trim()).filter(isSung) };
      given = t?.couplets;
    } else {
      try { data = await act('au_sync', 'published', { track: k }); } catch { data = null; }
      if (key !== k) return; // morceau changé entre-temps
      if (data?.lines?.length && !Array.isArray(data.tracks)) data = fromLegacy(data);
      if (!data?.lines?.length) {
        try { const src = await act('au_sync', 'source', { track: k }); data = { text: true, lines: (src.lines || []).map((x) => (typeof x === 'string' ? x : x?.text || '')) }; if (key !== k) return; }
        catch (e) { if (key !== k) return; work.replaceChildren(h('p.empty', { text: e.message })); return; }
      }
      if (data.text || !artistsOf(data).length) given = await act('au_couplets_27', 'get', { track: k }).catch(() => null);
      if (key !== k) return;
    }
    if (!data.lines.length) {
      work.replaceChildren(h('p.empty', { text: 'Ce morceau n’a pas encore de paroles. Ajoute-les d’abord, puis reviens dire qui chante quoi.' }));
      return;
    }
    if (!data.text) saved = artistsOf(data);
    if (saved.length) {
      artists = saved.map((a, i) => ({ id: a.id, name: a.name, color: i ? a.color : '' }));
      assign = data.lines.map((_, i) => (artists.some((a) => a.id === data.line_tracks?.[i]) ? data.line_tracks[i] : artists[0].id));
    } else if (given && dress({ lines: data.lines.filter(isSung).map((x) => x.trim()) }, given).artists) {
      artists = given.artists.map((a, i) => ({ id: a.id, name: a.name, color: i ? a.color || ARTIST_COLORS[(i - 1) % ARTIST_COLORS.length] : '' }));
      assign = data.lines.map((_, i) => given.line_tracks[i] || artists[0].id);
    } else {
      // Premier passage : JuL + les invités du titre, toutes les lignes à JuL.
      artists = [{ id: 'main', name: local ? (t?.artist || 'Artiste principal') : 'JuL', color: '' }, ...featNames(t?.feat).map((n, i) => ({ id: 'a' + (i + 2), name: n, color: ARTIST_COLORS[i % ARTIST_COLORS.length] }))];
      assign = data.lines.map(() => 'main');
    }
    active = artists[1]?.id || '';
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

  function artist(id) { return artists.find((a) => a.id === id) || artists[0]; }

  function paint() {
    const list = h('ol.cp-lines', { 'aria-label': 'Phrases du morceau' }, data.lines.map((text, i) => {
      const a = artist(assign[i]), first = i === 0 || assign[i - 1] !== assign[i];
      const li = h('li.cp-line' + (a === artists[0] ? '' : '.right') + (first ? '.first' : ''),
        h('button', { type: 'button', onclick: () => give(i), 'aria-label': text + ', chanté par ' + a.name },
          first ? h('span.cp-who', { text: a.name }) : null, h('span.cp-tx', { text })));
      li.style.setProperty('--vc', a.color || '#ffffff');
      return li;
    }));
    const chips = artists.map((a, k) => {
      const n = assign.filter((x) => x === a.id).length;
      const chip = h('button.cp-chip', { type: 'button', 'aria-pressed': String(active === a.id), onclick: () => { active = a.id; paint(); } },
        h('i'), h('span', h('strong', { text: a.name }), h('small', { text: n + (n > 1 ? ' phrases' : ' phrase') })));
      chip.style.setProperty('--vc', a.color || '#ffffff');
      void k;
      return chip;
    });
    const cur = artist(active);
    const mode = (on, label) => h('button', { type: 'button', 'aria-pressed': String(whole === on), text: label, onclick: () => { whole = on; paint(); } });
    work.replaceChildren(
      h('ol.cp-steps', h('li', { text: 'Choisis une voix.' }), h('li', { text: whole ? 'Touche la phrase où elle commence : tout le passage devient le sien.' : 'Touche les phrases qu’elle chante, une par une.' })),
      h('div.cp-bar',
        h('div.cp-artists', { role: 'group', 'aria-label': 'Voix' }, chips),
        h('div.row-actions',
          h('button.btn.btn-line.btn-sm', { type: 'button', text: '+ Artiste', onclick: () => edit(null) }),
          h('button.btn.btn-line.btn-sm', { type: 'button', text: '+ Voix inconnue', onclick: () => add(unknown()) }),
          active && cur !== artists[0] ? h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Nom, couleur…', onclick: () => edit(cur) }) : null,
          undo.length ? h('button.btn.btn-soft.btn-sm', { type: 'button', text: '↶ Annuler', onclick: () => { assign = undo.pop(); paint(); } }) : null),
        h('div.at-modes.cp-mode', { role: 'group', 'aria-label': 'Ce qu’une touche attribue' }, mode(true, 'Tout le passage'), mode(false, 'Une seule phrase'))),
      list,
      h('div.row-actions.cp-send', h('button.btn.btn-main', { type: 'button', text: local ? 'Enregistrer sur l’appareil' : isCreator() ? 'Publier' : 'Envoyer ma proposition', onclick: (e) => publish(e.currentTarget) })));
  }

  /** La phrase touchée et la suite du même passage changent de voix ; les autres passages ne bougent pas. */
  function give(i) {
    if (!active) { toast('Choisis d’abord une voix, ou ajoute-en une.'); return; }
    const before = assign[i];
    if (before === active) { if (artist(active) !== artists[0]) toast('Cette phrase est déjà à ' + artist(active).name + '.'); return; }
    undo.push([...assign]);
    for (let k = i; k < assign.length && assign[k] === before; k++) { assign[k] = active; if (!whole) break; }
    keepScroll(paint);
    work.querySelectorAll('.cp-line button')[i]?.focus({ preventScroll: true });
  }
  function keepScroll(run) { const el = box.closest('.sheet-body') || document.scrollingElement, y = el.scrollTop; run(); el.scrollTop = y; }
  function unknown() { let n = 1, name = 'Voix inconnue'; while (artists.some((a) => fold(a.name) === fold(name))) name = 'Voix inconnue ' + ++n; return name; }
  function add(name, color) {
    const used = new Set(artists.map((a) => a.color));
    const a = { id: 'a' + Date.now().toString(36), name, color: color || ARTIST_COLORS.find((c) => !used.has(c)) || ARTIST_COLORS[0] };
    artists.push(a); active = a.id; keepScroll(paint);
  }
  function edit(a) {
    // Fenêtre dans l'outil lui-même : ouvrir une autre feuille fermerait celle-ci.
    const name = h('input.input', { value: a?.name || '', maxlength: '100', placeholder: 'Nom de l’artiste', spellcheck: 'false' });
    let color = a?.color || ARTIST_COLORS.find((c) => !artists.some((x) => x.color === c)) || ARTIST_COLORS[0];
    const custom = h('input.cp-color', { type: 'color', value: color, 'aria-label': 'Autre couleur', oninput: () => choose(custom.value) });
    const dots = ARTIST_COLORS.map((c) => h('button', { type: 'button', style: { background: c }, 'aria-label': 'Couleur ' + c, onclick: () => choose(c) }));
    const choose = (c) => { color = c; custom.value = c; dots.forEach((d, i) => d.classList.toggle('on', ARTIST_COLORS[i] === c)); };
    const panel = h('form.cp-edit', { onsubmit: (e) => {
      e.preventDefault();
      const n = name.value.trim();
      if (!n) { name.focus(); return; }
      if (artists.some((x) => x !== a && fold(x.name) === fold(n))) { toast('Cet artiste est déjà dans la liste.'); return; }
      if (a) { a.name = n; a.color = color; keepScroll(paint); } else add(n, color);
    } }, h('label.field', h('span', { text: a ? 'Modifier cette voix' : 'Nouvel artiste' }), name), h('div.cp-palette', dots, custom),
      h('div.row-actions', h('button.btn.btn-main.btn-sm', { type: 'submit', text: a ? 'Enregistrer' : 'Ajouter' }), h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Fermer', onclick: () => panel.remove() }),
        a ? h('button.btn.btn-danger.btn-sm', { type: 'button', text: 'Retirer cette voix', onclick: () => {
          undo = []; artists = artists.filter((x) => x !== a); assign = assign.map((x) => (x === a.id ? artists[0].id : x)); active = artists[1]?.id || ''; keepScroll(paint); toast('Ses phrases reviennent à ' + artists[0].name + '.');
        } }) : null));
    choose(color);
    work.querySelector('.cp-edit')?.remove();
    work.querySelector('.cp-bar').append(panel);
    name.focus();
  }

  async function publish(b) {
    b.disabled = true;
    try {
      const used = artists.filter((a, k) => k === 0 || assign.includes(a.id));
      let direct = false;
      const clean = used.map((a, k) => ({ id: a.id, name: a.name, color: k ? a.color : '' }));
      const pauses = (data.tracks || []).find((x) => Array.isArray(x?.pauses))?.pauses;
      const tracks = clean.map((a, k) => ({ ...a, kind: k ? 'voice' : 'main', artist: true, ...(k === 0 && pauses ? { pauses } : {}) }));
      if (local) {
        const store = await import('../../core/local.js?v=202612271930');
        await store.updateTrack(cat.track(key).id, data.text ? { couplets: { lines: data.lines, artists: clean, line_tracks: assign } } : { lyrics: { ...data, tracks, line_tracks: assign } });
      } else if (data.text) {
        direct = !!(await act('au_couplets_27', 'propose', { track: key, lines: data.lines, artists: clean, line_tracks: assign }))?.direct;
      } else {
        const studio_data = { sync_mode: data.sync_mode, duration: data.duration, lines: data.lines, times: data.times, line_ends: data.line_ends, version: '2.0', tracks, line_tracks: assign, ...(data.sync_mode === 'highlight' ? { curves: data.curves } : {}) };
        const src = await act('au_sync', 'source', { track: key });
        direct = await sendSync({ track: key, hash: src.hash, studio_data, correction_of: data.legacy ? null : data.submission_id, note: 'Artistes des couplets' });
      }
      forgetLyrics(key); forgetCredits(key);
      toast(local ? 'Voix enregistrées sur cet appareil.' : thanks('Merci ! Ta proposition sera vérifiée avant d’apparaître.', direct));
      box.dispatchEvent(new CustomEvent('cp-sent'));
      if (!single) await load(key);
    } catch (e) { toast(e.message); }
    finally { b.disabled = false; }
  }
}

import { h, icon } from '../../core/dom.js?v=202701012300';
import { act, rpc } from '../../core/api.js?v=202701012300';
import * as cat from '../../core/catalog.js?v=202701012300';
import { account } from '../../core/account.js?v=202701012300';
import { visitorToken } from '../../core/visitor.js?v=202701012300';
import { sheet, toast } from '../../ui/overlay.js?v=202701012300';
import { store } from '../../core/bus.js?v=202701012300';
import { getLyrics } from '../../core/lyrics.js?v=202701012300';
import { askPassages } from '../../ui/passage.js?v=202701012300';
import { autoRepeat, expandRepeats } from '../../core/paste.js?v=202701012300';
import { currentLyrics, isCreator, noteKey, sendLyrics, sendSync, thanks } from '../../core/creator.js?v=202701012300';

const STATUS = { pending: 'En attente de validation', approved: 'Publiée', rejected: 'À reprendre' };

function trackPicker(selected) {
  return h('select.input', { 'aria-label': 'Morceau' }, cat.available().map((v) => h('optgroup', { label: v.label },
    v.tracks.map((t) => h('option', { value: t.key, selected: t.key === selected, text: t.number + '. ' + t.title })))));
}

export default function contribuer(body, query) {
  const preset = cat.track(query.get('morceau'))?.key || '';
  if (!account()) {
    body.append(h('p.empty', h('a', { href: '#/compte', style: { color: 'var(--accent)', fontWeight: '600' }, text: 'Connecte-toi' }), ' pour proposer des paroles, une synchronisation ou une explication. Chaque proposition est vérifiée avant publication.'));
    return;
  }
  const mine = h('div', { style: { display: 'grid', gap: '8px' } });
  const drafts = h('section.drafts');
  const uid = account().id;
  body.append(
    h('div.tiles',
      tile('Synchroniser des paroles', 'Fais défiler les paroles au rythme du chant, phrase par phrase.', () => studio(preset || cat.allTracks()[0].key)),
      tile('Écrire ou corriger des paroles', 'Propose le texte d’un morceau qui n’en a pas encore, ou une modification.', () => lyricsForm(preset)),
      tile('Dire qui chante quoi', 'Attribue chaque passage à sa voix, même si l’artiste n’est pas connu.', () => voices(preset)),
      tile('Expliquer un passage', 'Une référence, un mot d’argot, une anecdote : éclaire un passage pour les autres.', () => noteForm(preset)),
      tile('Envoyer un fichier', 'Tu as déjà une synchronisation au format JSON ou LRC ? Envoie-la.', () => fileForm(preset))),
    drafts,
    h('h2', { style: { fontSize: '24px', margin: '36px 0 12px' }, text: 'Mes contributions' }), mine);
  paintDrafts();
  loadMine();
  const watch = () => { if (!document.hidden) paintDrafts(); };
  document.addEventListener('visibilitychange', watch);

  function tile(title, text, run) { return h('button.tile', { type: 'button', onclick: run }, h('h3', { text: title }), h('p', { text })); }

  function studio(key, options = {}) {
    return import('./studio.js?v=202701012300').then((m) => m.openStudio(key, { ...options, onClose: () => { paintDrafts(); loadMine(); } }));
  }
  function voices(key) { import('../studio/couplets.js?v=202701012300').then((m) => sheet('Qui chante quoi ?', (b, s) => { b.classList.add('sheet-wide'); b.addEventListener('cp-sent', () => { s.close(); loadMine(); }); m.couplets(b, key); })); }

  /* ---------- 27.0 : Mes brouillons ----------
     Tout ce qui a été commencé sur cet appareil et pas encore envoyé : synchronisations, textes, et ce qui
     restait de l'ancien Atelier. Rien n'est effacé sans que la personne le demande. */
  function listDrafts() {
    const out = [];
    for (const k of Object.keys(localStorage)) {
      let m = /^au26-studio:([^:]+):((?:local:.+?|\d+:\d+)):([a-z0-9]+)$/i.exec(k);
      if (m && (m[1] === uid || m[1] === 'invite')) {
        const d = store.get(k), n = (d?.lines || []).filter((l) => l.end != null).length;
        if (n) out.push({ k, key: m[2], at: d.at || 0, kind: 'Synchronisation', info: n + ' sur ' + d.lines.length + ' phrases', pct: n / d.lines.length, open: () => studio(m[2], { from: k }) });
        continue;
      }
      m = /^au27-lyrics:([^:]+):(\d+:\d+)$/.exec(k);
      if (m && m[1] === uid) { const d = store.get(k); if (d?.body) out.push({ k, key: m[2], at: d.at || 0, kind: 'Paroles', info: d.body.split('\n').filter((x) => x.trim()).length + ' lignes écrites', open: () => lyricsForm(m[2]) }); continue; }
      m = /^au-sync-draft:([^:]+):(\d+:\d+):/.exec(k);
      if (m && m[1] === uid) out.push({ k, key: m[2], at: 0, kind: 'Ancien Atelier', info: 'commencé avant la version 26', open: () => { location.href = '../ancien.html'; } });
    }
    return out.filter((d) => cat.track(d.key)).sort((a, b) => b.at - a.at);
  }
  function paintDrafts() {
    const list = listDrafts();
    drafts.replaceChildren(h('h2', { style: { fontSize: '24px', margin: '36px 0 12px' }, text: 'Mes brouillons' + (list.length ? ' (' + list.length + ')' : '') }),
      list.length ? h('div', { style: { display: 'grid', gap: '8px' } }, list.map((d) => h('div.draft',
        h('div.draft-tx', h('strong', { text: cat.track(d.key).title }), h('small', { text: d.kind + ' · ' + d.info + (d.at ? ' · ' + new Date(d.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '') }),
          d.pct ? h('span.draft-bar', h('i', { style: { width: Math.round(d.pct * 100) + '%' } })) : null),
        h('div.row-actions', h('button.btn.btn-main.btn-sm', { type: 'button', text: 'Reprendre', onclick: d.open }),
          h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Supprimer', onclick: () => { const kept = localStorage.getItem(d.k); store.del(d.k); paintDrafts(); toast('Brouillon supprimé.', { label: 'Annuler', run: () => { localStorage.setItem(d.k, kept); paintDrafts(); } }); } })))))
        : h('p.empty', { text: 'Aucun brouillon sur cet appareil. Ce que tu commences sans l’envoyer se range ici.' }));
  }

  async function loadMine() {
    mine.replaceChildren(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
    const rows = [];
    try { for (const r of (await act('au_sync', 'mine')) || []) rows.push({ kind: 'Synchronisation', ...r }); } catch { /* indisponible */ }
    try { for (const r of (await act('au_lyrics_v12', 'mine')) || []) rows.push({ kind: 'Paroles', ...r }); } catch { /* indisponible */ }
    try { for (const r of (await act('au_sync_files_api', 'mine')) || []) rows.push({ kind: 'Fichier', ...r }); } catch { /* indisponible */ }
    rows.sort((a, b) => String(b.created_at || b.updated_at || '').localeCompare(String(a.created_at || a.updated_at || '')));
    mine.replaceChildren(...(rows.length ? rows.map((r) => {
      const t = cat.track(r.track_key || r.track);
      return h('div.choice', { style: { cursor: 'default' } }, h('span', { style: { display: 'grid' } }, h('span', { text: (t?.title || r.track_key || 'Morceau') }), h('small', { text: r.kind + (r.note ? ' · ' + r.note : '') })), h('span.badge' + (r.status === 'approved' ? '.badge-accent' : ''), { text: STATUS[r.status] || r.status || '' }));
    }) : [h('p.empty', { text: 'Aucune contribution envoyée pour l’instant.' })]));
  }

  function lyricsForm(key) {
    let current = '', sent = false, saver = 0, track = '';
    const slot = () => 'au27-lyrics:' + uid + ':' + track;
    const text = h('textarea.input', { maxlength: '40000', style: { minHeight: '260px' }, spellcheck: 'true', 'aria-label': 'Paroles', placeholder: 'Une phrase chantée par ligne. Les titres comme [Refrain] ne s’affichent pas dans le lecteur.' });
    const keep = () => { clearTimeout(saver); if (!track || sent) return; const v = text.value.trim(); if (v && v !== current.trim()) store.set(slot(), { body: text.value, at: Date.now() }); else store.del(slot()); };
    sheet('Écrire ou corriger des paroles', async (b, s) => {
      const pick = trackPicker(key);
      const state = h('p.note', { role: 'status' });
      const msg = h('p.note', { role: 'alert', style: { color: 'var(--danger)' } });
      const send = h('button.btn.btn-main', { type: 'submit' });
      const fill = async () => {
        keep(); track = ''; msg.textContent = ''; text.value = ''; text.disabled = true; state.textContent = 'Chargement…';
        const k = pick.value, d = await currentLyrics(k);
        if (pick.value !== k) return;
        track = k; current = d.body || '';
        const draft = store.get(slot());
        text.value = draft?.body || d.pending || current; text.disabled = false;
        state.textContent = draft?.body ? 'Ton brouillon a été retrouvé.' : d.pending ? 'Voici ta proposition en attente : tu peux encore la modifier.' : current ? 'Ce morceau a déjà des paroles : modifie ce qui ne va pas.' : 'Ce morceau n’a pas encore de paroles.';
        send.textContent = isCreator() ? 'Publier' : current ? 'Proposer cette modification' : 'Envoyer pour vérification';
      };
      autoRepeat(text);
      text.addEventListener('input', () => { clearTimeout(saver); saver = setTimeout(keep, 600); });
      pick.addEventListener('change', fill);
      send.textContent = 'Envoyer'; fill();
      b.append(h('form', { style: { display: 'grid', gap: '14px' }, onsubmit: async (e) => {
        e.preventDefault();
        let body = expandRepeats(text.value).text.trim();
        if (!track) return;
        if (!body) { text.focus(); return; }
        if (body === current.trim()) { msg.textContent = 'Rien n’a changé par rapport aux paroles actuelles.'; return; }
        send.disabled = true; msg.textContent = '';
        body = await askPassages(b, body); // 27.3 : « Un passage est incompréhensible ? »
        if (body == null) { send.disabled = false; return; }
        try {
          const r = await sendLyrics(track, body);
          clearTimeout(saver); sent = true; store.del(slot());
          s.close(); loadMine();
          toast(thanks('Merci : ta proposition sera vérifiée.', r.direct) + (r.sync === 'ancienne' ? ' Le nombre de phrases a changé : la synchronisation est à refaire.' : ''));
        } catch (err) { msg.textContent = err.message; send.disabled = false; }
      } }, h('label.field', h('span', { text: 'Morceau' }), pick), h('label.field', h('span', { text: 'Paroles' }), text), state,
        h('p.note', { text: 'Écris ce qui est chanté, tel que c’est dit (argot, verlan). Si tu colles « [Refrain] x4 », les répétitions s’écrivent toutes seules.' }),
        h('div.row-actions', send), msg));
    }, { onClose: () => { keep(); paintDrafts(); } });
  }

  function noteForm(key) {
    sheet('Expliquer un passage', async (b, s) => {
      const pick = trackPicker(key);
      const quote = h('select.input', { 'aria-label': 'Ligne à expliquer' });
      const text = h('textarea.input', { maxlength: '1500', spellcheck: 'true', placeholder: '10 caractères minimum' });
      const pseudo = h('input.input', { maxlength: '24', value: account()?.name || '', spellcheck: 'false' });
      const msg = h('p.note', { role: 'status' });
      let words = [];
      const fill = async () => {
        const wanted = pick.value;
        const d = await getLyrics(wanted).catch(() => null);
        if (pick.value !== wanted) return; // morceau changé entre-temps
        const lines = d?.lines || [];
        words = [];
        quote.replaceChildren(...lines.map((l, i) => { const start = words.length; words.push(...l.split(/\s+/).filter(Boolean)); return h('option', { value: start + ':' + Math.min(words.length - 1, start + 46) + ':' + i, text: l }); }));
        if (!lines.length) quote.append(h('option', { value: '', text: 'Paroles indisponibles pour ce morceau' }));
      };
      pick.addEventListener('change', fill); fill();
      b.append(h('form', { style: { display: 'grid', gap: '14px' }, onsubmit: async (e) => {
        e.preventDefault();
        const [start, end] = quote.value.split(':').map(Number);
        const said = text.value.trim(), nick = pseudo.value.trim();
        const stop = (t, el) => { msg.textContent = t; msg.style.color = 'var(--danger)'; el.focus(); };
        if (!quote.value) { stop('Choisis un morceau qui a des paroles.', pick); return; }
        if (said.length < 10) { stop('Écris une explication d’au moins 10 caractères.', text); return; }
        if (nick.length < 2) { stop('Ton pseudo doit avoir au moins 2 caractères.', pseudo); return; }
        try {
          await rpc('au_add_annotation', { p_token: visitorToken(), p_song_key: noteKey(pick.value), p_start_word: start, p_end_word: end, p_quote: (quote.selectedOptions[0]?.textContent || '').slice(0, 240), p_author_name: nick, p_body: said });
          toast('Explication publiée.'); s.close();
        } catch (err) { msg.textContent = err.message; msg.style.color = 'var(--danger)'; }
      } }, h('label.field', h('span', { text: 'Morceau' }), pick), h('label.field', h('span', { text: 'Passage' }), quote),
        h('label.field', h('span', { text: 'Ton explication' }), text), h('label.field', h('span', { text: 'Pseudo' }), pseudo),
        h('div.row-actions', h('button.btn.btn-main', { type: 'submit', text: 'Publier l’explication' })), msg));
    });
  }

  function fileForm(key) {
    sheet('Envoyer un fichier de synchronisation', (b, s) => {
      const pick = trackPicker(key);
      const file = h('input.input', { type: 'file', accept: '.json,.lrc,application/json,text/plain', style: { paddingTop: '12px' } });
      const msg = h('p.note', { role: 'status' });
      b.append(h('form', { style: { display: 'grid', gap: '14px' }, onsubmit: async (e) => {
        e.preventDefault();
        const f = file.files[0];
        if (!f) { msg.textContent = 'Choisis un fichier JSON ou LRC.'; return; }
        try {
          // 27.0 : un fichier lisible devient tout de suite une vraie synchronisation (aperçu réel dans le Studio, publication directe pour le créateur).
          const ready = await asSync(f, pick.value).catch((err) => { if (/\.lrc$/i.test(f.name)) throw err; return null; });
          if (ready) {
            const src = await act('au_sync', 'source', { track: pick.value });
            const direct = await sendSync({ track: pick.value, hash: src.hash, studio_data: ready });
            toast(thanks('Merci : ta synchronisation sera vérifiée.', direct)); s.close(); loadMine(); return;
          }
          const bytes = new Uint8Array(await f.arrayBuffer());
          const size = 196608, count = Math.ceil(bytes.length / size);
          const mode = 'highlight';
          const started = await act('au_sync_files_api', 'start', { track: pick.value, file_name: f.name, byte_size: bytes.length, chunk_count: count, requested_mode: mode });
          for (let part = 0; part < count; part++) {
            const chunk = bytes.subarray(part * size, Math.min(bytes.length, (part + 1) * size));
            let bin = ''; for (let o = 0; o < chunk.length; o += 8192) bin += String.fromCharCode(...chunk.subarray(o, o + 8192));
            await act('au_sync_files_api', 'chunk', { id: started.id, part, payload: btoa(bin) });
            msg.textContent = 'Envoi… ' + Math.round(((part + 1) / count) * 100) + ' %';
          }
          const text = new TextDecoder().decode(bytes);
          let analysis = {};
          try { analysis = { format: 'json', readable: true, declared_track: JSON.parse(text)?.track ?? null }; } catch { analysis = { format: 'json', readable: false }; }
          await act('au_sync_files_api', 'finish', { id: started.id, analysis });
          toast('Fichier reçu : il sera vérifié.'); s.close(); loadMine();
        } catch (err) { msg.textContent = err.message; msg.style.color = 'var(--danger)'; }
      } }, h('label.field', h('span', { text: 'Morceau' }), pick), h('label.field', h('span', { text: 'Fichier (.json ou .lrc)' }), file),
        h('div.row-actions', h('button.btn.btn-main', { type: 'submit', text: 'Envoyer' })), msg));
    });
  }
  /** LRC, ou JSON déjà au format de l'Atelier → synchronisation prête à envoyer ; null si le format n'est pas reconnu. */
  async function asSync(f, key) {
    const raw = await f.text();
    if (/\.lrc$/i.test(f.name)) { const { fromLrc } = await import('../../core/lrc.js?v=202701012300'); return fromLrc(raw, await lengthOf(key)); }
    const d = JSON.parse(raw), n = d?.lines?.length;
    const ok = ['highlight', 'blocks'].includes(d.sync_mode) && n && [d.times, d.line_ends, d.line_tracks].every((x) => Array.isArray(x) && x.length === n) && Array.isArray(d.tracks) && d.tracks.length;
    return ok ? { sync_mode: d.sync_mode, duration: d.duration, lines: d.lines, times: d.times, line_ends: d.line_ends, tracks: d.tracks, line_tracks: d.line_tracks, version: '2.0', ...(d.sync_mode === 'highlight' ? { curves: d.curves } : {}) } : null;
  }
  function lengthOf(key) {
    return new Promise((done) => { const a = new Audio(); a.preload = 'metadata'; const end = (v) => { clearTimeout(t); a.src = ''; done(v); }; const t = setTimeout(() => end(0), 6000); a.onloadedmetadata = () => end(Number.isFinite(a.duration) ? a.duration : 0); a.onerror = () => end(0); a.src = cat.track(key)?.src || ''; });
  }
  void icon;
  return () => document.removeEventListener('visibilitychange', watch);
}

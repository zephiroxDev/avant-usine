// Atelier « Synchroniser des paroles ». 26.2 : un seul geste, toucher un gros bouton (phrase par phrase ou mot par mot) ;
// l'ancienne barre à glisser (26.1) reste dans le menu « ⋯ ». Format envoyé inchangé (au_private.studio_validate_19, au_sync 'submit').
import { h, icon, clock } from '../../core/dom.js?v=202701012130';
import { act } from '../../core/api.js?v=202701012130';
import * as cat from '../../core/catalog.js?v=202701012130';
import * as player from '../../core/player.js?v=202701012130';
import { account } from '../../core/account.js?v=202701012130';
import { getLyrics, isSung, forgetLyrics, pausesOf } from '../../core/lyrics.js?v=202701012130';
import { store } from '../../core/bus.js?v=202701012130';
import { autoRepeat, expandRepeats } from '../../core/paste.js?v=202701012130';
import { sendSync, thanks, isCreator } from '../../core/creator.js?v=202701012130';
import { sheet, toast, confirm, closeSheet } from '../../ui/overlay.js?v=202701012130';

export async function openStudio(initialKey, { from = '', onClose = null } = {}) {
  if (player.isPlaying()) player.el.pause();
  const audio = new Audio();
  audio.preload = 'auto';
  let key = initialKey;
  let src = null;      // { lines, hash, provenance }
  let work = null;     // { lines:[{text,start,end,curve,voice}], voices:[{id,name}], i }
  let draftKey = '';
  let ui = null;       // éléments de l'Atelier mis à jour sans reconstruire la barre
  let gesture = null;  // geste en cours (doigt posé) : { id, x0, span, yTop, p }
  const FLICK = 36;    // px vers le bas pour valider une phrase
  let raf = 0;
  // 26.2 : nouvel Atelier (un seul geste : toucher). L'ancienne barre reste disponible dans le menu « ⋯ ».
  const RATES = [0.25, 0.5, 0.75, 1];
  const TUTO_KEY = 'au26-atelier-tuto-262';
  const CLASSIC_KEY = 'au26-atelier-classic';
  const RATE_KEY = 'au26-atelier-rate';
  let tv = null;        // éléments du nouvel Atelier
  let training = null;  // vrai travail mis de côté pendant l'entraînement
  let counting = 0;     // décompte 3, 2, 1 en cours
  let previewing = false;
  let savedRate = 1;
  let pvKey = '';
  // 27.0
  let base = '';        // 27.2 : synchronisation déjà enregistrée, rechargée telle quelle (rien à garder tant qu'elle n'a pas changé)
  let opened = '';      // brouillon tel qu'il était à l'ouverture (pour « Ne pas garder »)
  let dirty = false;    // quelque chose a été placé ou modifié depuis l'ouverture
  let primed = false;   // l'audio a déjà été autorisé par un geste (iPhone)
  let replaced = '';    // ancien brouillon dont le travail vient d'être repris
  let hold = null;      // pause marquée en ce moment : { from, at, locked }

  const s = sheet('Synchroniser des paroles', (body) => body.append(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' }))), { onClose: () => {
    clearTimeout(counting); counting = 0; previewing = false; endHold(true); tv = null;
    document.removeEventListener('keydown', onKeyTap);
    document.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('visibilitychange', onHide);
    if (training) { work = training; training = null; }
    audio.pause(); audio.removeAttribute('src'); cancelAnimationFrame(raf); save(); onClose?.();
  }, beforeClose: () => { if (!dirty || training || !work || !started()) return true; askLeave(); return false; } });
  s.body.closest('.sheet-card').style.width = 'min(100%, 760px)';
  document.addEventListener('keydown', onKeyTap);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('visibilitychange', onHide);
  await load(key);

  async function load(k, blank = false) {
    key = k; base = '';
    clearTimeout(counting); counting = 0; previewing = false; training = null; tv = null; hold = null; dirty = false;
    s.body.className = 'sheet-body';
    s.body.closest('.sheet-card').classList.remove('atelier-card');
    s.body.replaceChildren(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
    if (isLocal()) {
      // Musique importée : le texte vient de l'appareil ; s'il manque, on le demande d'abord.
      const t = cat.track(key);
      const text = t?.plain || (t?.lyricsData?.lines || []).join('\n');
      if (!text.trim()) { askText(t); return; }
      src = { lines: text.split('\n'), hash: 'local', provenance: 'tes paroles' };
    } else {
      try { const got = await act('au_sync', 'source', { track: k }); if (key !== k) return; src = got; }
      catch (e) { if (key !== k) return; s.body.replaceChildren(h('p.empty', { text: e.message }), picker()); return; }
    }
    const raw = (src.lines || []).map((l) => (typeof l === 'string' ? l : l?.text || ''));
    draftKey = 'au26-studio:' + (account()?.id || 'invite') + ':' + key + ':' + src.hash;
    const draft = store.get(draftKey);
    opened = draft ? JSON.stringify(draft) : '';
    work = draft?.lines?.length ? draft : {
      lines: raw.filter(isSung).map((text) => ({ text, start: null, end: null, curve: [], voice: 'main' })),
      voices: [{ id: 'main', name: 'Voix principale' }],
      i: 0,
      mode: isClassic() ? 'highlight' : 'blocks', // nouvel Atelier : on commence par le plus simple
    };
    if (!draft?.lines?.length) {
      // Les voix déjà attribuées (« Qui chante quoi ? ») sont reprises : resynchroniser ne les fait plus disparaître.
      const known = await getLyrics(key).catch(() => null);
      if ((known?.artists?.length || 0) > 1 && known.voices?.length === work.lines.length) {
        work.voices = known.artists.map((a) => ({ id: a.id, name: a.name, color: a.color, artist: true }));
        known.voices.forEach((v, i) => { work.lines[i].voice = v.id; });
      }
      // Brouillon commencé avant un changement du texte : les phrases identiques gardent leurs temps.
      const old = from && from !== draftKey && from.includes(':' + key + ':') ? store.get(from) : null;
      if (old?.lines?.length) {
        let at = 0, got = 0; replaced = from;
        for (const l of work.lines) { const j = old.lines.findIndex((o, n) => n >= at && o.text === l.text); if (j < 0) continue; at = j + 1; if (old.lines[j].end != null) { Object.assign(l, { start: old.lines[j].start, end: old.lines[j].end, curve: old.lines[j].curve || [] }); got++; } }
        work.mode = old.mode || work.mode; if (old.pauses) work.pauses = old.pauses;
        work.i = Math.max(0, work.lines.findIndex((l) => l.end == null)); if (work.lines.every((l) => l.end != null)) work.i = work.lines.length;
        toast('Les paroles ont changé depuis ce brouillon : ' + got + (got > 1 ? ' phrases reprises.' : ' phrase reprise.'));
      }
    }
    from = '';
    // 27.2 : morceau déjà synchronisé et pas de brouillon : on repart de ce qui est enregistré, pour refaire seulement les phrases ratées.
    if (!blank && !started()) {
      const saved = await savedSync();
      if (key !== k) return;
      if (saved) {
        restore(saved); base = JSON.stringify({ ...work, at: 0 });
        toast('La dernière synchronisation est là : touche une phrase pour la refaire.');
      }
    }
    // Nouvel Atelier : une phrase commencée puis abandonnée (ancienne barre ou fermeture) repart de zéro.
    if (!isClassic()) for (const l of work.lines) if (l.start != null && l.end == null) { l.mark = l.start; l.start = null; l.curve = []; }
    { const tr = cat.track(key); audio.src = tr.local && !tr.src && tr.prepare ? await tr.prepare() : tr.src; }
    audio.playbackRate = isClassic() ? 1 : (RATES.includes(Number(store.get(RATE_KEY))) ? Number(store.get(RATE_KEY)) : 0.5);
    render();
  }

  /** Synchronisation déjà enregistrée (appareil) ou en ligne, seulement si le texte est resté le même. */
  async function savedSync() {
    const d = isLocal() ? cat.track(key)?.lyricsData : await act('au_sync', 'published', { track: key }).catch(() => null);
    if (!['highlight', 'blocks'].includes(d?.sync_mode) || !Array.isArray(d.lines) || !Array.isArray(d.times)) return null;
    const at = d.lines.map((_, i) => i).filter((i) => isSung(String(d.lines[i])));
    return at.length === work.lines.length && at.every((i, n) => String(d.lines[i]) === work.lines[n].text) ? { d, at } : null;
  }
  /** Du format enregistré (courbe en lettres) vers celui de l'Atelier (courbe en pourcentage). */
  function restore({ d, at }) {
    work.mode = d.sync_mode;
    const tracks = (Array.isArray(d.tracks) ? d.tracks : []).filter((t) => t?.id);
    if (tracks.length && work.voices.length < 2) work.voices = tracks.map((t) => ({ id: String(t.id), name: String(t.name || 'Voix'), ...(t.artist ? { artist: true, color: t.color || '' } : {}) }));
    const pauses = tracks.find((t) => Array.isArray(t.pauses))?.pauses;
    if (pauses?.length) work.pauses = pauses.map(([a, b]) => [a, b]);
    at.forEach((i, n) => {
      const l = work.lines[n], next = d.times[at[n + 1]], c = d.curves?.[i], len = Math.max(1, l.text.length);
      l.start = Number(d.times[i]) || 0;
      l.end = Number(d.line_ends?.[i]) || (Array.isArray(c) && c.length ? c[c.length - 1][1] : 0) || (next > l.start ? next : l.start + 3);
      l.curve = d.sync_mode === 'highlight' && Array.isArray(c) && c.length > 1 ? c.map(([x, t]) => [Math.min(100, (x / len) * 100), t]) : [[0, l.start]];
      const v = String(d.line_tracks?.[i] ?? ''); if (work.voices.some((x) => x.id === v)) l.voice = v;
    });
    work.i = work.lines.length;
  }

  function save() {
    if (!work || !draftKey || training) return;
    if (base && JSON.stringify({ ...work, at: 0 }) === base) return; // rechargée et pas modifiée : pas de brouillon
    if (!dirty && !started()) return; // ouvrir l'Atelier ne crée pas de brouillon vide
    if (JSON.stringify({ ...work, at: 0 }) !== JSON.stringify({ ...(opened ? JSON.parse(opened) : {}), at: 0 })) { dirty = true; work.at = Date.now(); }
    store.set(draftKey, work);
    if (replaced && dirty) { store.del(replaced); replaced = ''; } // repris dans le nouveau brouillon
  }

  /** 27.0 : quitter en pleine synchronisation = choisir de garder ou non ce qui vient d'être fait. */
  function askLeave() {
    clearCount(); endHold(true); audio.pause();
    if (s.body.querySelector('.at-leave')) return;
    const n = work.lines.filter((l) => l.end != null).length;
    const box = h('div.at-tuto.at-leave', { role: 'dialog', 'aria-label': 'Quitter l’Atelier' }, h('div.at-tcard',
      h('h3', { text: 'Garder ton travail ?' }),
      h('p', { text: n + (n > 1 ? ' phrases placées' : ' phrase placée') + ' sur ' + work.lines.length + '. Si tu gardes, tu pourras reprendre plus tard dans Communauté › Contribuer › Mes brouillons.' }),
      h('div', { style: { display: 'grid', gap: '10px' } },
        h('button.btn.btn-main', { type: 'button', text: 'Garder dans mes brouillons', onclick: () => { save(); s.close(); toast('Gardé dans tes brouillons.'); } }),
        h('button.btn.btn-danger', { type: 'button', text: opened ? 'Annuler ce que je viens de faire' : 'Ne pas garder', onclick: () => {
          const back = opened, k = draftKey;
          draftKey = ''; // la fermeture n'enregistre plus rien
          if (back) store.set(k, JSON.parse(back)); else store.del(k);
          s.close(); toast(back ? 'Ton brouillon d’avant est intact.' : 'Rien n’a été gardé.');
        } }),
        h('button.btn.btn-line', { type: 'button', text: 'Continuer la synchronisation', onclick: () => box.remove() }))));
    s.body.append(box);
    box.querySelector('.btn-main').focus({ preventScroll: true });
  }
  function isLocal() { return String(key).startsWith('local:'); }

  /** Musique importée sans paroles : on colle le texte, une phrase par ligne. */
  function askText(t) {
    const area = h('textarea.input', { rows: '10', placeholder: 'Une phrase par ligne, telle qu’elle est chantée.', 'aria-label': 'Paroles' });
    autoRepeat(area);
    s.body.replaceChildren(picker(),
      h('p', { text: 'Ce morceau n’a pas encore de paroles. Colle-les ici, une phrase par ligne, puis synchronise-les.' }),
      area,
      h('div.row-actions', h('button.btn.btn-main', { type: 'button', text: 'Continuer', onclick: async () => {
        const text = expandRepeats(area.value).text.replace(/\r/g, '').split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
        if (!text) { area.focus(); return; }
        const local = await import('../../core/local.js?v=202701012130');
        await local.updateTrack(t.id, { plain: text });
        forgetLyrics(key);
        await load(key);
      } })));
  }

  function picker() {
    if (isLocal()) {
      const sel = h('select.input', { 'aria-label': 'Morceau à synchroniser' }, cat.track(key).volume.tracks.map((t) => h('option', { value: t.key, selected: t.key === key, text: t.number + '. ' + t.title })));
      sel.addEventListener('change', () => { save(); load(sel.value); });
      return h('label.field', h('span', { text: 'Morceau' }), sel);
    }
    const sel = h('select.input', { 'aria-label': 'Morceau à synchroniser' }, cat.available().map((v) => h('optgroup', { label: v.label }, v.tracks.map((t) => h('option', { value: t.key, selected: t.key === key, text: t.number + '. ' + t.title })))));
    sel.addEventListener('change', () => { save(); load(sel.value); });
    return h('label.field', h('span', { text: 'Morceau' }), sel);
  }

  /* ---------- 26.1 : deux modes et un geste continu ----------
     Mode « lettre par lettre » (highlight) : doigt posé sur la barre, glissement vers la droite au rythme des mots ;
     un petit glissement vers le BAS valide la phrase et passe à la suivante, sans lever le doigt.
     Mode « phrase par phrase » (blocks) : poser le doigt marque le début de la phrase en cours ;
     chaque petit glissement vers le bas marque le début de la phrase suivante.
     Lever le doigt met la musique en pause sans rien perdre ; reposer le doigt reprend.
     La barre n'est jamais reconstruite pendant le geste (sinon le doigt serait « lâché »). */

  function modeOf() { return work.mode === 'blocks' ? 'blocks' : 'highlight'; }
  function started() { return work.lines.some((l) => l.start != null); }

  function isClassic() { return store.get(CLASSIC_KEY) === true; }
  function render() { (isClassic() ? renderClassic : renderTap)(); }

  /** Ancienne barre à glisser (26.1), gardée pour ceux qui y sont habitués. */
  function renderClassic() {
    tv = null; previewing = false; clearTimeout(counting); counting = 0;
    s.body.className = 'sheet-body';
    { const c = s.body.closest('.sheet-card'); c.classList.remove('atelier-card'); c.style.width = 'min(100%, 760px)'; }
    if (![1, 0.85, 0.7, 0.5].includes(audio.playbackRate)) audio.playbackRate = 1;
    const t = cat.track(key);
    const time = h('output', { style: { fontVariantNumeric: 'tabular-nums', color: 'var(--muted)' }, text: '0:00 / 0:00' });
    const playBtn = h('button.btn.btn-main', { type: 'button', onclick: () => (audio.paused ? audio.play() : audio.pause()) }, icon(audio.paused ? 'play' : 'pause'), h('span', { text: audio.paused ? 'Écouter' : 'Pause' }));
    const speed = h('select.input', { 'aria-label': 'Vitesse de lecture', style: { width: 'auto', minHeight: '46px' } }, [1, 0.85, 0.7, 0.5].map((r) => h('option', { value: String(r), selected: audio.playbackRate === r, text: r === 1 ? 'Vitesse normale' : 'Vitesse ×' + String(r).replace('.', ',') })));
    speed.addEventListener('change', () => { audio.playbackRate = Number(speed.value); });

    // Choix du mode (modifiable tant qu'aucune phrase n'est placée).
    const modeBtns = [['highlight', 'Lettre par lettre', 'Le surlignage suit chaque mot.'], ['blocks', 'Phrase par phrase', 'Tu marques seulement le début de chaque phrase.']]
      .map(([id, label, hint]) => h('button.choice', { type: 'button', style: { display: 'grid', gridTemplateColumns: '1fr', gap: '4px', textAlign: 'left', alignContent: 'start' }, 'aria-pressed': String(modeOf() === id), disabled: started() && modeOf() !== id, onclick: () => { if (started()) return; work.mode = id; save(); render(); } },
        h('span', { text: label }), h('small', { text: hint })));
    modeBtns.forEach((b) => { if (b.getAttribute('aria-pressed') === 'true') b.style.outline = '2px solid var(--accent)'; });

    const phrase = h('p', { style: { fontFamily: 'var(--display)', fontWeight: '600', fontSize: 'clamp(22px,5vw,30px)', lineHeight: '1.3', minHeight: '2.6em' } });
    const on = h('span', { style: { color: 'var(--accent)' } });
    const off = h('span', { style: { color: 'var(--ink)' } });
    phrase.append(on, off);
    const counter = h('p.note');
    const validated = h('p.note', { role: 'status', 'aria-live': 'polite', style: { minHeight: '1.4em', color: 'var(--ok, #4caf7d)' } });
    const thumb = h('span', { style: { position: 'absolute', top: '50%', left: '0', width: '44px', height: '28px', marginTop: '-14px', marginLeft: '-22px', borderRadius: '14px', background: 'var(--accent)', boxShadow: '0 4px 14px rgb(0 0 0/.4)', pointerEvents: 'none', transition: 'transform .15s' } });
    const fill = h('span', { style: { position: 'absolute', inset: '0 auto 0 0', width: '0', background: 'var(--accent-soft)', borderRadius: 'inherit', pointerEvents: 'none' } });
    const bar = h('div', { role: 'slider', tabindex: '0', 'aria-valuemin': '0', 'aria-valuemax': '100', style: { position: 'relative', height: '88px', borderRadius: '16px', border: '1px solid var(--line-strong)', background: 'var(--bg)', touchAction: 'none', overscrollBehavior: 'contain', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } }, fill, thumb);
    bar.setAttribute('aria-label', modeOf() === 'blocks' ? 'Barre de synchronisation : pose le doigt au début de la phrase, glisse vers le bas pour la phrase suivante' : 'Barre de synchronisation : glisse vers la droite au rythme des mots, puis vers le bas pour valider la phrase');
    bar.addEventListener('contextmenu', (e) => e.preventDefault());
    const help = h('p.note', { text: modeOf() === 'blocks'
      ? 'Pose le doigt sur la barre au début de la phrase et garde-le posé. À chaque nouvelle phrase, fais un petit glissement vers le bas. Lever le doigt met en pause. Au clavier : Espace à chaque phrase.'
      : 'Pose le doigt sur la barre et garde-le posé jusqu’à la fin : glisse vers la droite au rythme des mots, puis fais un petit glissement vers le bas pour valider la phrase et passer à la suivante. Lever le doigt met en pause. Au clavier : maintiens Espace pendant la phrase.' });
    const actions = h('div.row-actions');
    const footer = h('div.row-actions', { style: { borderTop: '1px solid var(--line)', paddingTop: '16px' } });
    const summary = h('p.note');
    ui = { on, off, phrase, counter, validated, thumb, fill, bar, actions, footer, summary, help };

    s.body.replaceChildren(
      picker(),
      h('p.note', { text: t.title + ' · ' + (src.provenance ? 'texte : ' + src.provenance : 'texte du catalogue') }),
      h('div', { style: { display: 'grid', gap: '10px', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,220px),1fr))' } }, modeBtns),
      h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' } }, playBtn, speed, time),
      h('div.tile', { style: { gap: '12px' } }, counter, phrase, validated, bar, help),
      actions, footer, summary);
    bindGesture(bar);
    update();

    cancelAnimationFrame(raf);
    const loop = () => { time.textContent = clock(audio.currentTime) + ' / ' + clock(audio.duration); raf = requestAnimationFrame(loop); };
    loop();
    audio.onplay = audio.onpause = () => { playBtn.replaceChildren(icon(audio.paused ? 'play' : 'pause'), h('span', { text: audio.paused ? 'Écouter' : 'Pause' })); };
  }

  /** Met à jour l'affichage sans toucher à la barre (le doigt reste « attrapé »). */
  function update(progress) {
    if (!ui) return;
    const line = work.lines[work.i];
    const done = work.lines.filter((l) => l.end != null).length;
    const allDone = done === work.lines.length && work.lines.length > 0;
    const p = progress ?? (line?.end != null ? 1 : 0);
    const txt = line?.text || 'Toutes les phrases sont placées. Vérifie l’aperçu, puis envoie ta synchronisation.';
    const n = line ? Math.round(txt.length * Math.max(0, Math.min(1, p))) : 0;
    ui.on.textContent = txt.slice(0, n); ui.off.textContent = txt.slice(n);
    ui.counter.textContent = line ? `Phrase ${work.i + 1} sur ${work.lines.length}` + (work.lines[work.i + 1] ? ' · ensuite : ' + work.lines[work.i + 1].text : ' · dernière phrase') : 'Toutes les phrases sont placées.';
    const pct = Math.max(0, Math.min(1, p)) * 100;
    ui.thumb.style.left = 'calc(22px + (100% - 44px) * ' + pct / 100 + ')';
    ui.fill.style.width = pct + '%';
    ui.bar.setAttribute('aria-valuenow', String(Math.round(pct)));
    ui.bar.hidden = !line; ui.help.hidden = !line;
    if (!gesture) {
      const voiceSel = h('select.input', { 'aria-label': 'Voix de cette phrase', style: { width: 'auto', minHeight: '38px' } }, work.voices.map((v) => h('option', { value: v.id, selected: line?.voice === v.id, text: v.name })));
      voiceSel.addEventListener('change', () => { line.voice = voiceSel.value; save(); });
      ui.actions.replaceChildren(
        h('button.btn.btn-soft.btn-sm', { type: 'button', disabled: work.i === 0, text: '‹ Phrase précédente', onclick: () => { work.i = Math.max(0, work.i - 1); const l = work.lines[work.i]; if (l?.start != null) audio.currentTime = Math.max(0, l.start - 2); update(); } }),
        line ? h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Refaire cette phrase', onclick: () => { const prev = work.lines[work.i - 1], at = line.start ?? line.mark ?? prev?.end; if (at != null) { line.mark = at; audio.currentTime = Math.max(0, at - 1.5); } line.start = line.end = null; line.curve = []; save(); update(); } }) : null,
        line ? h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Modifier le texte', onclick: editText }) : null,
        line ? h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Supprimer cette phrase', onclick: () => { work.lines.splice(work.i, 1); save(); update(); toast('Phrase supprimée.'); } }) : null,
        line ? h('span', { style: { display: 'inline-flex', gap: '8px', alignItems: 'center' } }, voiceSel, h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Ajouter une voix', onclick: addVoice })) : null);
      ui.footer.replaceChildren(
        h('button.btn.btn-line', { type: 'button', text: 'Aperçu', disabled: !done, onclick: preview }),
        h('button.btn.btn-main', { type: 'button', text: isLocal() ? 'Enregistrer sur l’appareil' : 'Envoyer pour validation', disabled: !allDone, onclick: submit }),
        h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Dupliquer un passage', onclick: duplicate }),
        h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Tout recommencer', onclick: async () => { if (await confirmReset()) { store.del(draftKey); await load(key, true); } } }),
        h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Revenir au nouvel Atelier', onclick: () => { audio.pause(); store.del(CLASSIC_KEY); save(); load(key); } }));
    }
    ui.summary.textContent = `${done} phrase${done > 1 ? 's' : ''} placée${done > 1 ? 's' : ''} sur ${work.lines.length}. Ton travail est enregistré automatiquement sur cet appareil.`;
  }

  // État du geste en cours (doigt posé).
  function flash(text) { if (ui) { ui.validated.textContent = '✓ ' + text; clearTimeout(flash.t); flash.t = setTimeout(() => { if (ui) ui.validated.textContent = ''; }, 2200); } }

  function bindGesture(bar) {
    const rect = () => bar.getBoundingClientRect();
    const xIn = (e) => { const r = rect(); return e.clientX - r.left; };
    const span = () => Math.max(120, rect().width - 44);

    // Commencer la phrase en cours (si elle ne l'est pas déjà).
    const begin = (line) => { if (line.start == null || line.end != null) { line.start = round(audio.currentTime); line.end = null; line.curve = [[0, line.start]]; } };
    // Terminer la phrase en cours et passer à la suivante.
    const advance = () => {
      const line = work.lines[work.i];
      if (!line || line.start == null) return false;
      const tEnd = round(Math.max(audio.currentTime, line.start + 0.2));
      if (modeOf() === 'highlight' && line.curve.at(-1)[0] < 100) line.curve.push([100, tEnd]);
      line.end = tEnd;
      flash(line.text);
      work.i = Math.min(work.i + 1, work.lines.length);
      save();
      return true;
    };

    bar.addEventListener('pointerdown', (e) => {
      const line = work.lines[work.i];
      if (!line) return;
      e.preventDefault();
      try { bar.setPointerCapture(e.pointerId); } catch { /* ancien navigateur */ }
      if (audio.paused) audio.play().catch(() => {});
      const x = xIn(e);
      const sp = span();
      // Reprise : la phrase déjà commencée continue là où elle s'était arrêtée.
      const already = line.start != null && line.end == null ? (line.curve.at(-1)?.[0] || 0) / 100 : 0;
      gesture = { id: e.pointerId, x0: x - already * sp, span: sp, yTop: e.clientY, p: already };
      if (modeOf() === 'blocks') begin(line);
      ui.thumb.style.transform = 'scale(1.12)';
      update(modeOf() === 'blocks' ? 1 : already);
    });

    bar.addEventListener('pointermove', (e) => {
      if (!gesture || e.pointerId !== gesture.id) return;
      e.preventDefault();
      gesture.yTop = Math.min(gesture.yTop, e.clientY);
      // Petit glissement vers le bas : phrase validée / phrase suivante.
      if (e.clientY - gesture.yTop > FLICK) {
        gesture.yTop = e.clientY;
        if (advance()) {
          const next = work.lines[work.i];
          if (modeOf() === 'blocks' && next) begin(next);
          // La barre se replace : la phrase suivante repart de la position actuelle du doigt.
          gesture.x0 = xIn(e); gesture.span = Math.max(120, rect().right - e.clientX - 22); gesture.p = 0;
          update(modeOf() === 'blocks' && next ? 1 : 0);
          if (!next) { audio.pause(); gesture = null; update(); }
        }
        return;
      }
      if (modeOf() !== 'highlight') return;
      const line = work.lines[work.i];
      if (!line) return;
      // Avant que la phrase commence, ramener le doigt vers la gauche replace simplement le départ
      // (après une validation, le doigt est au bout de la barre : il revient, puis repart au rythme des mots).
      const notStarted = line.start == null || line.end != null;
      if (notStarted && xIn(e) < gesture.x0) { gesture.x0 = xIn(e); gesture.span = Math.max(120, rect().width - gesture.x0 - 22); gesture.p = 0; return; }
      const p = Math.max(0, Math.min(1, (xIn(e) - gesture.x0) / gesture.span));
      if (p <= gesture.p) return; // le doigt immobile ou qui recule ne marque rien (passages sans paroles)
      if (line.start == null || line.end != null) begin(line); // la phrase commence au premier mouvement
      gesture.p = p;
      const pct = Math.round(p * 1000) / 10;
      if (pct > line.curve.at(-1)[0]) line.curve.push([pct, round(audio.currentTime)]);
      update(p);
    });

    // Doigt levé : pause propre, rien n'est perdu (la phrase en cours reprend au prochain appui).
    const release = (e) => {
      if (!gesture || (e && e.pointerId !== gesture.id)) return;
      gesture = null;
      audio.pause();
      ui.thumb.style.transform = '';
      save();
      update();
    };
    bar.addEventListener('pointerup', release);
    bar.addEventListener('pointercancel', release);
    bar.addEventListener('lostpointercapture', release);

    // Clavier : Espace maintenu (lettre par lettre) ou Espace à chaque phrase (phrase par phrase).
    bar.addEventListener('keydown', (e) => {
      const line = work.lines[work.i];
      if (!line || (e.key !== ' ' && e.key !== 'Enter')) return;
      e.preventDefault();
      if (e.repeat) return;
      if (audio.paused) audio.play().catch(() => {});
      if (modeOf() === 'blocks') {
        if (line.start != null && line.end == null) { advance(); const next = work.lines[work.i]; if (next) begin(next); else audio.pause(); }
        else begin(line);
        update(1);
        return;
      }
      begin(line); gesture = { key: true }; update(0.02);
    });
    bar.addEventListener('keyup', (e) => {
      if (modeOf() !== 'highlight' || !gesture?.key || (e.key !== ' ' && e.key !== 'Enter')) return;
      gesture = null;
      advance();
      update();
    });
  }

  /* ---------- 26.2 : nouvel Atelier, un seul geste (toucher) ----------
     Phrase par phrase : une touche au début de chaque phrase (la touche suivante termine la précédente).
     Mot par mot : une touche au début de chaque mot ; la touche après le dernier mot = premier mot de la phrase suivante.
     « Pause musicale » termine la phrase quand un passage sans paroles suit. Les données gardent le format 26.1
     (start, end, curve en pourcentage du texte), donc l'envoi, le Studio et l'ancienne barre restent compatibles. */

  /** Débuts des mots d'une phrase (position dans le texte). */
  function wordStarts(text) { const out = []; const re = /\S+/g; let m; while ((m = re.exec(text))) out.push({ at: m.index, w: m[0] }); return out; }
  function firstOpen() { const k = work.lines.findIndex((l) => l.end == null); return k < 0 ? work.lines.length : k; }
  function isOpen(l) { return !!l && l.start != null && l.end == null; }

  function renderTap() {
    ui = null; previewing = false; cancelAnimationFrame(raf);
    const card = s.body.closest('.sheet-card');
    card.classList.add('atelier-card'); card.style.width = 'min(100%, 560px)';
    s.body.className = 'sheet-body atelier';
    if (!RATES.includes(audio.playbackRate)) audio.playbackRate = 0.5;
    if (work.i > work.lines.length || work.lines[work.i]?.end != null) work.i = firstOpen();

    const moreBtn = h('button.at-round', { type: 'button', 'aria-label': 'Plus d’options', 'aria-expanded': 'false', text: '⋯', onclick: () => toggleMenu() });
    const top = h('div.at-top', picker(),
      h('button.at-round', { type: 'button', 'aria-label': 'Revoir le mode d’emploi', text: '?', onclick: () => tuto(0) }), moreBtn);
    const lock = started();
    const modes = h('div.at-modes', { role: 'group', 'aria-label': 'Mode' }, [['blocks', 'Phrase par phrase'], ['highlight', 'Mot par mot']].map(([id, label]) =>
      h('button', { type: 'button', text: label, 'aria-pressed': String(modeOf() === id), disabled: lock && modeOf() !== id, title: lock && modeOf() !== id ? 'Le mode se choisit avant de placer la première phrase.' : null,
        onclick: () => { if (started() || modeOf() === id) return; work.mode = id; save(); renderTap(); } })));
    const chips = RATES.map((r) => h('button.chip', { type: 'button', dataset: { rate: String(r) }, 'aria-pressed': String(audio.playbackRate === r), text: '×' + String(r).replace('.', ','), onclick: () => setRate(r) }));
    const train = h('input', { type: 'checkbox', checked: !!training });
    train.addEventListener('change', () => setTraining(train.checked));
    const time = h('span.at-time', { text: '0:00' });
    const prog = h('i');
    const done = h('span', { 'aria-live': 'off' });
    const pct = h('span');
    const ctrl = h('div.at-ctrl', modes,
      h('div.at-row', h('span.at-label', { text: 'Vitesse' }), chips),
      h('div.at-row', h('label.at-train', train, h('span', { text: 'Entraînement (rien n’est enregistré)' })), time),
      h('div.at-prog', { role: 'progressbar', 'aria-label': 'Phrases placées', 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('div.at-prog-tx', done, pct), h('div.at-prog-bar', prog)));
    const lyrics = h('div.at-lyrics');
    const count = h('div.at-count', { 'aria-hidden': 'true' });
    const hint = h('p.at-hint', { role: 'status', 'aria-live': 'polite' });
    const tap = h('button.at-tap', { type: 'button' });
    tap.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); hit(); });
    tap.addEventListener('click', (e) => { if (e.detail === 0) hit(); }); // clavier (Entrée) et lecteurs d'écran
    tap.addEventListener('contextmenu', (e) => e.preventDefault());
    const tool = (glyph, label, run) => h('button', { type: 'button', onclick: run }, h('b', { text: glyph }), h('span', { text: label }));
    const backB = tool('‹', 'Phrase précédente', () => { if (work.i > 0) redoAt(work.i - 1); });
    const redoB = tool('↺', 'Refaire la phrase', () => redoAt(work.i));
    // 27.0 : maintenu = personne ne chante (les paroles deviennent grises) ; relâché = le chant reprend.
    const holdB = h('button.at-hold', { type: 'button' });
    holdB.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      if (hold?.locked) { endHold(); return; }
      try { holdB.setPointerCapture(e.pointerId); } catch { /* ancien navigateur */ }
      startHold();
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) holdB.addEventListener(ev, () => releaseHold());
    holdB.addEventListener('contextmenu', (e) => e.preventDefault());
    holdB.addEventListener('click', (e) => { if (e.detail === 0) { if (hold) endHold(); else { startHold(); if (hold) { hold.locked = true; paintHold(); } } } }); // clavier et lecteurs d'écran
    const playB = tool('', '', togglePlay);
    const live = h('div.at-live', hint, tap, holdB, h('div.at-tools', backB, redoB, playB));
    const doneBox = h('div.at-done', { hidden: true });
    const menu = h('div.at-menu', { hidden: true });
    const tutoEl = h('div.at-tuto', { hidden: true });
    tv = { lyrics, count, hint, tap, backB, redoB, holdB, playB, live, doneBox, prog, done, pct, time, menu, moreBtn, tutoEl, chips };
    s.body.replaceChildren(top, ctrl, h('div.at-stage', lyrics, count), h('div.at-bottom', live, doneBox), menu, tutoEl);
    s.body.onpointerdown = ((e) => { if (tv && !tv.menu.hidden && !tv.menu.contains(e.target) && !tv.moreBtn.contains(e.target)) toggleMenu(false); });

    audio.onplay = audio.onpause = () => paintTap();
    const loop = () => {
      if (!tv) return;
      const d = audio.duration;
      tv.time.textContent = clock(audio.currentTime) + ' / ' + clock(d);
      if (previewing) paintPreview();
      raf = requestAnimationFrame(loop);
    };
    loop();
    paintTap();
    if (!store.get(TUTO_KEY)) tuto(0);
  }

  /** Barre d'avancement : phrases placées (et mots de la phrase en cours). */
  function paintProgress() {
    const L = work.lines, n = L.filter((l) => l.end != null).length;
    const cur = L[work.i];
    const part = isOpen(cur) && modeOf() === 'highlight' ? Math.min(0.95, cur.curve.length / (wordStarts(cur.text).length + 1)) : 0;
    const p = L.length ? Math.round(((n + part) / L.length) * 100) : 0;
    tv.done.textContent = n + ' sur ' + L.length + (L.length > 1 ? ' phrases placées' : ' phrase placée');
    tv.pct.textContent = p + ' %';
    tv.prog.style.transform = 'scaleX(' + p / 100 + ')';
    tv.prog.parentElement.parentElement.setAttribute('aria-valuenow', String(p));
  }

  function lineEl(x, cls) {
    const l = work.lines[x];
    const done = l.end != null && x !== work.i;
    const el = done
      ? h('button.at-ln.' + cls, { type: 'button', 'aria-label': 'Refaire la phrase ' + (x + 1) + ' : ' + l.text, onclick: () => redoAt(x) })
      : h('p.at-ln.' + cls);
    el.append(h('span.n', { text: String(x + 1) }));
    const tx = h('span.tx');
    if (cls === 'now' && modeOf() === 'highlight') {
      const w = isOpen(l) ? l.curve.length : 0;
      wordStarts(l.text).forEach((o, k) => tx.append(h('span.w' + (k < w ? '.on' : ''), { text: o.w }), ' '));
    } else if (cls === 'now') tx.append(h('span.w' + (isOpen(l) ? '.on' : ''), { text: l.text }));
    else tx.textContent = l.text;
    el.append(tx);
    if (done) el.append(h('span.ok', { text: '✓ refaire' }));
    return el;
  }

  /** La phrase en cours commence toujours à la même hauteur ; toutes les phrases ont la même taille
      (avant, elle grossissait en devenant la phrase en cours et tout bougeait sous le doigt). */
  function paintWindow(i, make) {
    const pick = (list) => list.filter((x) => x >= 0 && x < work.lines.length).map(make);
    tv.lyrics.replaceChildren(h('div.at-before', pick([i - 1])), h('div.at-here', pick([i])), h('div.at-after', pick([i + 1, i + 2])));
  }

  function paintTap() {
    if (!tv || previewing) return;
    paintProgress(); paintHold();
    const L = work.lines, i = work.i, line = L[i];
    const all = L.length > 0 && L.every((l) => l.end != null);
    tv.live.hidden = all; tv.doneBox.hidden = !all;
    tv.lyrics.classList.toggle('all', all);
    if (!L.length) { tv.lyrics.replaceChildren(h('p.empty', { text: 'Ce morceau n’a pas de paroles chantées à synchroniser.' })); tv.live.hidden = true; return; }
    if (all) {
      tv.lyrics.replaceChildren(...L.map((_, x) => lineEl(x, 'list')));
      tv.doneBox.replaceChildren(
        h('h3', { text: training ? 'Entraînement terminé' : 'Toutes les phrases sont placées' }),
        h('p', { text: training ? 'Rien n’a été enregistré. Décoche « Entraînement » pour faire la vraie synchronisation.' : 'Écoute l’aperçu. Si une phrase est décalée, touche-la dans la liste pour la refaire.' }),
        h('div.row-actions',
          h('button.btn.btn-line', { type: 'button', text: 'Aperçu', onclick: startPreview }),
          training
            ? h('button.btn.btn-main', { type: 'button', text: 'Quitter l’entraînement', onclick: () => setTraining(false) })
            : h('button.btn.btn-main', { type: 'button', text: isLocal() ? 'Enregistrer sur l’appareil' : isCreator() ? 'Publier' : 'Envoyer pour validation', onclick: submit })));
      return;
    }
    paintWindow(i, (x) => lineEl(x, x < i ? 'past' : x === i ? 'now' : x === i + 1 ? 'next' : 'next2'));

    const open = isOpen(line);
    const ws = wordStarts(line.text);
    const w = open ? line.curve.length : 0;
    const nextL = L[i + 1] && L[i + 1].start == null ? L[i + 1] : null;
    let big, small, say;
    if (counting) { big = 'Prépare-toi…'; small = 'la musique part à la fin du décompte'; say = 'Pas de son pendant le décompte.'; }
    else if (audio.paused && !(audio.ended && open)) {
      big = started() ? 'Reprendre' : 'Commencer'; small = 'décompte 3, 2, 1';
      say = training ? 'Entraînement : rien n’est enregistré.' : started() ? 'Décompte en silence, puis la musique reprend un tout petit peu avant.'
        : modeOf() === 'blocks' ? 'Ensuite, touche au début de chaque phrase.' : 'Ensuite, touche au début de chaque mot.';
    } else if (modeOf() === 'blocks') {
      if (!open) { big = 'Touche ici'; small = 'au début de la phrase'; say = 'Touche quand « ' + line.text + ' » commence.'; }
      else if (nextL) { big = 'Phrase suivante'; small = 'quand elle commence'; say = 'Touche quand « ' + nextL.text + ' » commence. Personne ne chante ? Maintiens le bouton jaune.'; }
      else { big = 'Fin de la phrase'; small = 'quand le chant s’arrête'; say = 'Touche quand la phrase se termine.'; }
    } else if (w < ws.length) { big = w ? 'Mot suivant' : 'Premier mot'; small = '« ' + ws[w].w + ' »'; say = 'Touche au début de chaque mot. Mot ' + (w + 1) + ' sur ' + ws.length + '.'; }
    else if (nextL) { big = 'Phrase suivante'; small = '« ' + (wordStarts(nextL.text)[0]?.w || '') + ' »'; say = 'Touche au premier mot de la phrase suivante, ou maintiens le bouton jaune tant que personne ne chante.'; }
    else { big = 'Fin de la phrase'; small = 'quand le chant s’arrête'; say = 'Touche quand la phrase se termine.'; }
    tv.tap.replaceChildren(h('span', big, h('small', { text: small })));
    if (tv.hint.textContent !== say) tv.hint.textContent = say;
    tv.backB.disabled = i === 0;
    const playing = !audio.paused || counting;
    tv.playB.replaceChildren(h('b', { text: playing ? '❚❚' : '▶' }), h('span', { text: playing ? 'Pause' : 'Lecture' }));
  }

  /** Dernier temps marqué : une touche ne peut jamais tomber avant. */
  function lastMark() {
    const L = work.lines, line = L[work.i];
    if (isOpen(line)) return line.curve.at(-1)?.[1] ?? line.start;
    return L[work.i - 1]?.start ?? -1;
  }
  function stamp() { return round(Math.max(audio.currentTime, lastMark() + 0.05)); }

  function beginAt(x, t) {
    const line = work.lines[x], prev = work.lines[x - 1];
    line.start = t; line.end = null; line.curve = [[0, t]];
    // Phrase refaite plus tôt que la fin enregistrée de la précédente : on raccourcit la précédente.
    if (prev?.end != null && prev.end > t) { prev.end = round(Math.max(prev.start + 0.05, t)); prev.curve = (prev.curve || []).map(([p, tt]) => [p, Math.min(tt, prev.end)]); }
  }
  function closeAt(x, t) {
    const line = work.lines[x], nx = work.lines[x + 1];
    let e = Math.max(t, line.start + 0.2);
    // Une pause marquée qui va jusqu'à la phrase suivante : la phrase s'est arrêtée au début de la pause.
    const p = (work.pauses || []).at(-1);
    if (p && p[1] >= t - 1.2 && p[0] > (line.curve.at(-1)?.[1] ?? line.start) + 0.05 && p[0] < e) { p[1] = Math.max(p[1], t); e = p[0]; }
    if (nx?.start != null && nx.end != null && e > nx.start) e = Math.max(line.start + 0.05, nx.start);
    e = round(e);
    if (modeOf() === 'highlight' && line.curve.at(-1)[0] < 100) line.curve.push([100, e]);
    line.end = e;
  }
  /** Après une phrase : la suivante si elle reste à faire, sinon retour à la première phrase non placée (musique en pause). */
  function advanceFrom(x, t, startNext) {
    const n = work.lines[x + 1];
    if (n && n.start == null) { work.i = x + 1; if (startNext) beginAt(x + 1, t); return; }
    work.i = firstOpen();
    clearCount(); audio.pause();
    const p = work.lines[work.i - 1];
    if (work.i < work.lines.length) {
      if (p?.end != null) audio.currentTime = p.end;
      toast('Phrase refaite. Touche le bouton pour reprendre là où tu en étais.');
    }
  }

  function hit() {
    if (!tv || previewing || !tv.tutoEl.hidden || s.body.querySelector('.at-dup,.at-leave')) return;
    const x = work.i, line = work.lines[x];
    if (!line) return;
    tv.tap.classList.add('hit'); setTimeout(() => tv?.tap.classList.remove('hit'), 90);
    const open = isOpen(line);
    if (audio.paused && !counting && !(audio.ended && open)) { resume(); return; }
    if (counting) return; // le décompte est silencieux : une touche trop tôt ne marque rien
    if (hold) endHold();
    const t = stamp();
    // Phrase refaite au milieu des autres : la suivante est déjà placée, elle donne la limite.
    const nx = work.lines[x + 1];
    const fixed = nx?.start != null && nx.end != null ? nx : null;
    if (fixed && t >= fixed.start) { toast('Trop tard : la phrase suivante a déjà commencé. On réessaie.'); redoAt(x); return; }
    const ws = wordStarts(line.text);
    if (modeOf() === 'blocks') {
      if (!open) beginAt(x, t);
      else { closeAt(x, t); advanceFrom(x, t, true); }
    } else {
      const w = open ? line.curve.length : 0;
      if (!w) beginAt(x, t);
      else if (w < ws.length) line.curve.push([Math.round((ws[w].at / Math.max(1, line.text.length)) * 1000) / 10, t]);
      else { closeAt(x, t); advanceFrom(x, t, true); }
    }
    // Dans ce cas, plus besoin de toucher la fin : elle reprend l'ancienne fin (ou le début de la suivante).
    if (fixed && isOpen(line) && (modeOf() === 'blocks' || line.curve.length >= ws.length)) {
      const keep = line.was != null && line.was > line.curve.at(-1)[1] + 0.2 && line.was <= fixed.start ? line.was : fixed.start;
      closeAt(x, keep); delete line.was; advanceFrom(x, keep, false);
    }
    save(); paintTap();
  }

  /* ---------- 27.0 : bouton « Personne ne chante » ---------- */
  function startHold() {
    if (!tv || previewing || hold || counting || audio.paused) { if (tv && !hold && !counting && audio.paused) toast('Lance d’abord la musique avec le bouton rouge.'); return; }
    hold = { from: round(audio.currentTime), at: Date.now(), locked: false };
    paintHold();
  }
  /** Doigt relevé : fin de la pause. Une touche très courte la laisse en marche (long passage sans paroles). */
  function releaseHold() {
    if (!hold || hold.locked) return;
    if (Date.now() - hold.at < 280) { hold.locked = true; paintHold(); return; }
    endHold();
  }
  function endHold(quiet) {
    if (!hold) return;
    const a = hold.from, b = round(audio.currentTime);
    hold = null;
    if (work && b - a >= 0.25) {
      work.pauses = [...(work.pauses || []).filter(([x, y]) => y < a || x > b), [a, b]].sort((x, y) => x[0] - y[0]);
      save();
      if (!quiet && tv) tv.hint.textContent = 'Pause enregistrée : ' + (b - a).toFixed(1).replace('.', ',') + ' s sans paroles.';
    }
    paintHold();
  }
  function paintHold() {
    if (!tv) return;
    const on = !!hold;
    tv.holdB.classList.toggle('on', on); tv.lyrics.classList.toggle('hush', on);
    tv.holdB.setAttribute('aria-pressed', String(on));
    tv.holdB.replaceChildren(h('b', { text: on ? (hold.locked ? 'Pause en cours : touche quand le chant reprend' : 'Relâche quand le chant reprend') : 'Personne ne chante' }),
      h('small', { text: on ? 'les paroles sont grises' : 'maintiens pendant la pause' }));
  }

  /** 27.0 : décompte 3, 2, 1 en silence, puis la musique part un tout petit peu avant l'endroit à placer
      (jamais avant le dernier temps marqué). */
  function countdown(anchor, floor = 0) {
    clearTimeout(counting); counting = 0; endHold(true);
    const from = Math.max(0, floor, anchor - 1.2 * audio.playbackRate);
    audio.pause();
    seekTo(from);
    // iPhone : le son n'est autorisé que s'il est lancé pendant un geste. On le lance donc ici, muet, puis on l'arrête aussitôt.
    if (!primed) {
      primed = true; audio.muted = true;
      audio.play().then(() => { if (audio.muted) { audio.pause(); audio.currentTime = from; audio.muted = false; } }).catch(() => { audio.muted = false; });
    }
    let n = 3;
    const step = () => {
      if (!tv) return;
      if (n > 0) { tv.count.textContent = String(n--); tv.count.classList.remove('show'); void tv.count.offsetWidth; tv.count.classList.add('show'); counting = setTimeout(step, 800); paintTap(); return; }
      audio.muted = false; seekTo(from);
      audio.play().then(() => { if (tv && audio.currentTime < from - 1) seekTo(from); }).catch(() => toast('Touche encore le bouton pour lancer la musique.'));
      clearCount();
    };
    step();
  }
  /** Se placer dans le morceau, même s'il n'est pas encore chargé (sinon certains téléphones repartent du début). */
  let seekWait = null;
  function seekTo(t) {
    if (seekWait) { audio.removeEventListener('loadedmetadata', seekWait); seekWait = null; }
    audio.currentTime = t;
    if (audio.readyState >= 1) return;
    seekWait = () => { seekWait = null; if (Math.abs(audio.currentTime - t) > 0.3) audio.currentTime = t; };
    audio.addEventListener('loadedmetadata', seekWait, { once: true });
  }
  function clearCount() { clearTimeout(counting); counting = 0; tv?.count.classList.remove('show'); paintTap(); }
  function resume() {
    const L = work.lines, line = L[work.i];
    countdown(audio.currentTime, isOpen(line) ? line.curve.at(-1)[1] : (L[work.i - 1]?.start ?? 0));
  }
  function togglePlay() {
    if (previewing) { stopPreview(); return; }
    if (!audio.paused || counting) { endHold(); clearCount(); audio.pause(); } else resume();
  }

  function redoAt(x) {
    const L = work.lines, line = L[x];
    if (!line || previewing) return;
    const cur = L[work.i];
    if (cur && cur !== line && isOpen(cur)) { cur.mark = cur.start; cur.start = cur.end = null; cur.curve = []; }
    const prev = L[x - 1];
    if (line.start != null) line.mark = line.start; // où elle commençait : on y revient même après plusieurs essais
    const anchor = line.mark ?? prev?.end ?? audio.currentTime;
    // Les pauses marquées pendant cette phrase (et après, si la suite reste à faire) sont à refaire aussi.
    if (line.start != null && work.pauses) { const stop = L[x + 1]?.start ?? Infinity; work.pauses = work.pauses.filter(([a]) => a < line.start || a >= stop); }
    if (line.end != null) line.was = line.end; // ancienne fin, reprise si la phrase suivante est déjà placée
    line.start = line.end = null; line.curve = [];
    work.i = x; save();
    if (tv) toggleMenu(false);
    countdown(anchor, prev?.start ?? 0);
    paintTap();
  }

  function setRate(r) {
    audio.playbackRate = r; store.set(RATE_KEY, r);
    tv?.chips.forEach((c) => c.setAttribute('aria-pressed', String(Number(c.dataset.rate) === r)));
  }

  function setTraining(on) {
    endHold(true); clearCount(); audio.pause();
    if (on && !training) { training = work; work = JSON.parse(JSON.stringify(work)); toast('Entraînement : rien n’est enregistré ni envoyé.'); }
    else if (!on && training) { work = training; training = null; toast('Retour à ta vraie synchronisation.'); }
    renderTap();
  }

  /* Aperçu : la musique à vitesse normale, la phrase en cours s'éclaire comme dans le lecteur. */
  function progressAt(l, t) {
    if (l.end == null || t >= l.end) return l.end == null ? 0 : 1;
    if (t <= l.start) return 0;
    if (modeOf() === 'blocks') return 1; // 26.3 : phrase par phrase = toute la phrase s'allume d'un coup
    if (!l.curve?.length) return (t - l.start) / Math.max(0.01, l.end - l.start);
    const pts = l.curve[l.curve.length - 1][0] < 100 ? [...l.curve, [100, l.end]] : l.curve;
    for (let k = 1; k < pts.length; k++) {
      const [p0, t0] = pts[k - 1], [p1, t1] = pts[k];
      if (t <= t1) return (p0 + (p1 - p0) * (t1 > t0 ? (t - t0) / (t1 - t0) : 1)) / 100;
    }
    return 1;
  }
  /** Mot par mot : une pause au milieu d'une phrase arrête le surlignage à la fin du mot chanté,
      au lieu de l'étirer pendant tout le silence. */
  function withPauses(l) {
    if (modeOf() === 'blocks' || !l.curve?.length || !work.pauses?.length || l.end == null) return l;
    const len = Math.max(1, l.text.length);
    const src = l.curve.at(-1)[0] < 100 ? [...l.curve, [100, l.end]] : l.curve;
    const curve = [src[0]];
    for (let k = 1; k < src.length; k++) {
      const [p0, t0] = src[k - 1], [p1, t1] = src[k];
      const stop = work.pauses.find(([a]) => a > t0 + 0.05 && a < t1 - 0.05);
      const before = p1 - 100 / len;
      if (stop && before > p0) curve.push([before, stop[0]]);
      curve.push([p1, t1]);
    }
    return { ...l, curve };
  }
  function startPreview() {
    const first = work.lines.find((l) => l.start != null);
    if (!first || !tv) return;
    previewing = true; pvKey = ''; savedRate = audio.playbackRate; audio.playbackRate = 1;
    audio.currentTime = Math.max(0, first.start - 1);
    audio.play().catch(() => {});
    tv.live.hidden = true; tv.doneBox.hidden = false; tv.lyrics.classList.remove('all');
    tv.doneBox.replaceChildren(h('p', { text: 'Aperçu : la phrase en cours s’éclaire comme dans le lecteur.' }),
      h('div.row-actions', h('button.btn.btn-main', { type: 'button', text: 'Arrêter l’aperçu', onclick: stopPreview })));
  }
  function stopPreview() { previewing = false; audio.pause(); audio.playbackRate = savedRate; paintTap(); }
  function paintPreview() {
    if (audio.ended) { stopPreview(); return; }
    const t = audio.currentTime, L = work.lines;
    let idx = -1;
    for (let k = 0; k < L.length; k++) if (L[k].start != null && L[k].start <= t) idx = k;
    const cur = L[idx];
    const n = cur ? Math.round(cur.text.length * progressAt(withPauses(cur), t)) : 0;
    const quiet = pausesOf({ tracks: [{ pauses: work.pauses || [] }] }, L.map((l) => l.start ?? Infinity)).some(([a, b]) => t >= a && t < b);
    const k = idx + ':' + n + ':' + quiet;
    if (k === pvKey) return;
    pvKey = k;
    const base = Math.max(idx, 0);
    tv.lyrics.classList.toggle('hush', quiet);
    paintWindow(base, (x) => {
      if (x !== idx) return h('p.at-ln.' + (x < base ? 'past' : x === base + 1 ? 'next' : 'next2'), h('span.n', { text: String(x + 1) }), h('span.tx', { text: L[x].text }));
      return h('p.at-ln.now', h('span.n', { text: String(x + 1) }), h('span.tx', h('span.w.on', L[x].text.slice(0, n)), h('span.w', L[x].text.slice(n))));
    });
  }

  function toggleMenu(force) {
    if (!tv) return;
    const open = force ?? tv.menu.hidden;
    tv.menu.hidden = !open; tv.moreBtn.setAttribute('aria-expanded', String(open));
    if (!open) return;
    const line = work.lines[work.i];
    const item = (text, run) => h('button.choice', { type: 'button', text, onclick: () => { toggleMenu(false); run(); } });
    let voiceSel = null;
    if (line) {
      voiceSel = h('select.input', { 'aria-label': 'Voix de cette phrase' }, work.voices.map((v) => h('option', { value: v.id, selected: line.voice === v.id, text: v.name })));
      voiceSel.addEventListener('change', () => { line.voice = voiceSel.value; save(); });
    }
    tv.menu.replaceChildren(...[ // filter : replaceChildren écrirait « null » en texte
      line ? item('Modifier le texte de la phrase', editText) : null,
      line ? item('Supprimer cette phrase', () => { work.lines.splice(work.i, 1); if (work.i >= work.lines.length || work.lines[work.i]?.end != null) work.i = firstOpen(); save(); paintTap(); toast('Phrase supprimée.'); }) : null,
      line ? h('label.field', h('span', { text: 'Voix de cette phrase' }), voiceSel) : null,
      line ? item('Ajouter une voix', addVoice) : null,
      item('Dupliquer un passage', duplicate),
      item('Tout recommencer', async () => { if (await confirmReset()) { store.del(draftKey); await load(key, true); } }),
      item('Utiliser l’ancienne barre à glisser', () => { clearCount(); audio.pause(); if (training) { work = training; training = null; } store.set(CLASSIC_KEY, true); render(); })].filter(Boolean));
  }

  function tutoSteps() { return [
    ['Bienvenue dans l’Atelier', 'Tu vas caler les paroles sur la musique. Un seul geste : toucher le gros bouton rouge au bon moment.'],
    ['Phrase par phrase ou mot par mot', 'Phrase par phrase : une touche au début de chaque phrase. Mot par mot : une touche au début de chaque mot, pour un surlignage précis.'],
    ['Prends ton temps', 'Ralentis jusqu’à ×0,25, mets en pause quand tu veux, et refais une phrase sans tout recommencer. Coche « Entraînement » pour t’exercer.'],
    ['Quand personne ne chante', 'Maintiens le bouton jaune pendant toute la pause : les paroles deviennent grises. Relâche quand le chant reprend. Pour un long passage, une touche courte suffit : la pause dure jusqu’à ta prochaine touche.'],
  ]; }
  function tuto(step) {
    if (!tv) return;
    clearCount(); audio.pause(); toggleMenu(false);
    const [title, text] = tutoSteps()[step];
    const last = step === tutoSteps().length - 1;
    const end = () => { tv.tutoEl.hidden = true; store.set(TUTO_KEY, true); tv.tap.focus({ preventScroll: true }); };
    const keys = last && matchMedia('(pointer: fine)').matches ? h('p', { text: 'Au clavier : Espace = toucher, ← = phrase précédente, R = refaire, P = pause, M maintenu = personne ne chante, ↑ et ↓ = vitesse.' }) : null;
    tv.tutoEl.replaceChildren(h('div.at-tcard', { role: 'dialog', 'aria-label': 'Mode d’emploi de l’Atelier' },
      h('div.at-dots', tutoSteps().map((_, k) => h('i' + (k === step ? '.on' : '')))),
      h('h3', { text: title }), h('p', { text }), keys,
      h('div.at-row', { style: { justifyContent: 'space-between' } },
        h('button.btn.btn-line', { type: 'button', text: 'Passer', onclick: end }),
        h('button.btn.btn-main', { type: 'button', text: last ? 'C’est parti' : 'Suivant', onclick: () => (last ? end() : tuto(step + 1)) }))));
    tv.tutoEl.hidden = false;
    tv.tutoEl.querySelector('.btn-main').focus({ preventScroll: true });
  }

  /** Ordinateur : Espace = toucher, ← = phrase précédente, R = refaire, P = pause, ↑ ↓ = vitesse. */
  function onKeyTap(e) {
    if (!tv || isClassic() || !tv.tutoEl.hidden || s.body.querySelector('.at-dup,.at-leave') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target?.closest?.('input,select,textarea')) return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) hit(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); if (work.i > 0) redoAt(work.i - 1); }
    else if (e.key === 'r' || e.key === 'R') redoAt(work.i);
    else if (e.key === 'p' || e.key === 'P') togglePlay();
    else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); if (!e.repeat) { if (hold?.locked) endHold(); else startHold(); } }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const k = RATES.indexOf(audio.playbackRate);
      setRate(RATES[Math.max(0, Math.min(RATES.length - 1, (k < 0 ? 3 : k) + (e.key === 'ArrowUp' ? 1 : -1)))]);
    }
  }
  function onKeyUp(e) { if (tv && (e.key === 'm' || e.key === 'M')) releaseHold(); }
  /** Quitter l'appli ou l'onglet met en pause (rien n'est perdu). */
  function onHide() { if (document.hidden && tv) { endHold(true); clearCount(); audio.pause(); } }

  function round(x) { return Math.round(x * 1000) / 1000; }

  async function confirmReset() {
    // La feuille de confirmation remplacerait l'atelier : on demande en ligne.
    return window.confirm('Effacer toute la synchronisation de ce morceau et recommencer ?');
  }

  function editText() {
    const line = work.lines[work.i];
    const v = window.prompt('Texte de la phrase (tel qu’il est chanté) :', line.text);
    if (v != null && v.trim()) { line.text = v.trim(); save(); render(); }
  }

  /** Dupliquer un passage (fonction de l'ancien Atelier 19) : on sélectionne des lettres, mots ou phrases
      dans le texte, puis on choisit où insérer la copie. Les phrases copiées sont à synchroniser. */
  function duplicate() {
    clearCount(); audio.pause();
    const host = s.body;
    const box = h('div.at-dup', { role: 'dialog', 'aria-label': 'Dupliquer un passage' });
    const text = h('div.at-dup-text', { tabindex: '0', 'aria-label': 'Paroles : sélectionne le passage à dupliquer' });
    work.lines.forEach((l) => text.append(h('div', { text: l.text })));
    const note = h('p', { text: 'Sélectionne les lettres, mots ou phrases à dupliquer (glisse le doigt ou la souris sur le texte).' });
    let chosen = '';
    const pick = h('button.btn.btn-main', { type: 'button', text: 'Dupliquer la sélection', disabled: true });
    const read = () => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && text.contains(sel.anchorNode) && text.contains(sel.focusNode)) {
        chosen = sel.toString().replace(/\r/g, '');
        pick.disabled = !chosen.trim();
      }
    };
    const close = () => { document.removeEventListener('selectionchange', read); box.remove(); };
    document.addEventListener('selectionchange', read);
    pick.addEventListener('pointerdown', (e) => e.preventDefault()); // garde la sélection au toucher
    const cancel = h('button.btn.btn-line', { type: 'button', text: 'Annuler', onclick: close });
    pick.addEventListener('click', () => {
      read();
      const parts = chosen.split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
      if (!parts.length) return;
      const dest = h('select.input', { 'aria-label': 'Emplacement du passage dupliqué' },
        work.lines.map((l, x) => h('option', { value: String(x), text: 'Avant ' + (x + 1) + '. ' + l.text.slice(0, 60) })),
        h('option', { value: String(work.lines.length), selected: true, text: 'À la fin des paroles' }));
      const ok = h('button.btn.btn-main', { type: 'button', text: 'Insérer le passage', onclick: () => {
        const at = Number(dest.value);
        const voice = work.lines[Math.max(0, at - 1)]?.voice || 'main';
        work.lines.splice(at, 0, ...parts.map((t) => ({ text: t, start: null, end: null, curve: [], voice })));
        work.i = firstOpen();
        const prev = work.lines[work.i - 1];
        if (prev?.end != null) audio.currentTime = prev.end;
        save(); close(); render();
        toast(parts.length > 1 ? parts.length + ' phrases ajoutées : synchronise-les.' : 'Phrase ajoutée : synchronise-la.');
      } });
      box.replaceChildren(h('div.at-tcard',
        h('h3', { text: 'Où insérer ce passage ?' }),
        h('blockquote.at-dup-quote', parts.map((t) => h('div', { text: t }))),
        h('label.field', h('span', { text: 'Emplacement' }), dest),
        h('p', { text: 'Le passage copié sera à synchroniser à son tour ; les autres phrases gardent leurs repères.' }),
        h('div.at-row', { style: { justifyContent: 'space-between' } }, cancel, ok)));
    });
    box.append(h('div.at-tcard', h('h3', { text: 'Dupliquer un passage' }), note, text,
      h('div.at-row', { style: { justifyContent: 'space-between' } }, cancel, pick)));
    host.append(box);
    text.focus({ preventScroll: true });
  }

  function addVoice() {
    const name = window.prompt('Nom de la voix (ex. : chœurs, invité) :', '');
    if (!name?.trim()) return;
    const id = 'v' + (work.voices.length + 1) + '-' + Date.now().toString(36);
    work.voices.push({ id, name: name.trim().slice(0, 100) });
    work.lines[work.i].voice = id;
    save(); render();
  }

  function preview() {
    const lines = work.lines.filter((l) => l.end != null);
    audio.currentTime = Math.max(0, (lines[0]?.start ?? 0) - 1);
    audio.play().catch(() => {});
    toast('Aperçu : regarde la phrase en cours s’éclairer.');
    work.i = 0; render();
    const paint = () => {
      const tNow = audio.currentTime;
      const idx = work.lines.findIndex((l) => l.start != null && l.start <= tNow && tNow <= (l.end ?? l.start));
      if (idx >= 0 && idx !== work.i) { work.i = idx; render(); }
      if (!audio.paused) requestAnimationFrame(paint);
    };
    paint();
  }

  /** Données de synchronisation au format du serveur (studio_validate_19) :
   *  courbe = [[lettre, temps]…], de 0 à la longueur de la phrase, temps entre son début et sa fin.
   *  Le geste est enregistré en pourcentage : on le convertit ici en nombre de lettres. */
  function studioData() {
    const lines = work.lines.map(withPauses);
    const duration = round(audio.duration || cat.track(key).duration || 0);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].start == null || lines[i].end == null) { toast('La phrase ' + (i + 1) + ' n’est pas placée.'); return null; }
      if (i > 0 && lines[i].start < lines[i - 1].start) { toast('La phrase ' + (i + 1) + ' commence avant la précédente. Refais-la.'); work.i = i; render(); return null; }
    }
    if (modeOf() === 'blocks') {
      // Phrase par phrase : début et fin de chaque phrase, sans courbe (toute la phrase s'allume d'un coup).
      return {
        sync_mode: 'blocks',
        duration,
        lines: lines.map((l) => l.text),
        times: lines.map((l) => round(l.start)),
        line_ends: lines.map((l, i) => round(Math.min(Math.max(l.end, l.start + 0.2), duration))),
        tracks: tracksOut(duration),
        line_tracks: lines.map((l) => l.voice || 'main'),
        version: '2.0',
      };
    }
    const curves = lines.map((l) => {
      const len = l.text.length;
      const a = round(l.start), b = round(Math.min(l.end, duration));
      const pts = [[0, a]];
      for (const [p, t] of l.curve.length >= 2 ? l.curve : [[0, a], [100, b]]) {
        const x = round((Math.max(0, Math.min(100, p)) / 100) * len);
        const tt = round(Math.max(a, Math.min(b, t)));
        const last = pts[pts.length - 1];
        if (x > last[0] && tt > last[1]) pts.push([x, tt]);
      }
      const last = pts[pts.length - 1];
      if (last[0] < len) { if (b > last[1]) pts.push([len, b]); else last[0] = len; }
      return pts;
    });
    return {
      sync_mode: 'highlight',
      duration,
      lines: lines.map((l) => l.text),
      times: lines.map((l) => round(l.start)),
      line_ends: lines.map((l) => round(Math.min(l.end, duration))),
      curves,
      tracks: tracksOut(duration),
      line_tracks: lines.map((l) => l.voice || 'main'),
      version: '2.0',
    };
  }

  /** Pistes envoyées : les voix, et sur la première les pauses marquées. */
  function tracksOut(duration) {
    const pauses = (work.pauses || []).map(([a, b]) => [round(a), round(Math.min(b, duration))]).filter(([a, b]) => b > a);
    return work.voices.map((v, i) => ({ id: v.id, name: v.name, kind: i === 0 ? 'main' : 'voice', ...(v.artist ? { artist: true, color: i ? v.color || '' : '' } : {}), ...(i === 0 && pauses.length ? { pauses } : {}) }));
  }

  async function submit() {
    const studio_data = studioData();
    if (!studio_data) return;
    if (isLocal()) {
      // Musique importée : la synchronisation reste sur l'appareil, rien n'est envoyé.
      try {
        const local = await import('../../core/local.js?v=202701012130');
        await local.updateTrack(cat.track(key).id, { lyrics: studio_data, plain: studio_data.lines.join('\n') });
        forgetLyrics(key);
        dropDraft();
        toast('Synchronisation enregistrée sur cet appareil.');
      } catch (e) { toast(e.message); }
      return;
    }
    try {
      const direct = await sendSync({ track: key, hash: src.hash, studio_data });
      dropDraft();
      toast(thanks('Merci : ta synchronisation sera vérifiée avant publication.', direct));
    } catch (e) { toast(e.message); }
  }
  /** Travail envoyé : le brouillon disparaît (la fermeture le réécrivait juste après l'avoir effacé). */
  function dropDraft() { const k = draftKey; draftKey = ''; store.del(k); closeSheet(); }
  void confirm;
}

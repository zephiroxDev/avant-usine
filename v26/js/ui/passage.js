// 27.3 : fenêtres des passages incompréhensibles « ⸬ ».
import { h, icon } from '../core/dom.js?v=202701012300';
import { act } from '../core/api.js?v=202701012300';
import { account } from '../core/account.js?v=202701012300';
import * as cat from '../core/catalog.js?v=202701012300';
import * as player from '../core/player.js?v=202701012300';
import { getLyrics, isSung } from '../core/lyrics.js?v=202701012300';
import { thanks } from '../core/creator.js?v=202701012300';
import { SIGN, countSigns, gapsReady, markWords, refreshLyrics, spoken } from '../core/passages.js?v=202701012300';
import { sheet, toast } from './overlay.js?v=202701012300';

/** Texte dont chaque « ⸬ » est un bouton. `make` habille le reste du texte ; `from` = nombre de signes déjà passés dans la phrase. */
export function signs(text, { key, line, from = 0, make = (x) => x, done }) {
  return text.split(SIGN).flatMap((part, i) => [
    i ? h('button.gap-sign', { type: 'button', text: SIGN, 'aria-label': 'Passage à trouver : proposer le texte', onclick: () => openPassage(key, line, from + i - 1, done) }) : null,
    part ? make(part) : null]).filter((x) => x != null);
}

/** Réécoute d'une phrase : de son début à sa fin, puis silence. Renvoie de quoi tout arrêter. */
function replayer(key, from, to) {
  const el = player.el;
  const mine = () => player.current()?.key === key;
  const resume = mine() && player.isPlaying();
  let on = false, used = false;
  const tick = () => { if (on && mine() && el.currentTime >= to) { on = false; el.pause(); } };
  const start = () => { el.removeEventListener('loadedmetadata', start); player.seek(from); on = true; el.play().catch(() => {}); };
  el.addEventListener('timeupdate', tick);
  return {
    play() {
      used = true; on = false;
      if (mine() && el.readyState > 0) start();
      else { el.addEventListener('loadedmetadata', start); if (!mine()) player.playKey(key); else el.play().catch(() => {}); }
    },
    stop() { el.removeEventListener('timeupdate', tick); el.removeEventListener('loadedmetadata', start); if (!used || !mine()) return; if (resume) el.play().catch(() => {}); else el.pause(); },
  };
}

/** Toucher un « ⸬ » : réécouter la phrase et écrire ce qu'on entend. */
export async function openPassage(key, line, nth, done) {
  line = line.trim();
  if (!(await gapsReady())) { toast('Impossible de proposer un texte pour le moment. Vérifie ta connexion.'); return; }
  let audio = null;
  sheet('Passage à trouver', async (b, s) => {
    b.append(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
    const [data, mine] = await Promise.all([getLyrics(key).catch(() => null), account() ? act('au_gaps_34', 'mine').catch(() => []) : []]);
    if (!b.isConnected) return;
    const i = data?.lines?.findIndex((l) => l.trim() === line) ?? -1;
    const t = cat.track(key), around = (n) => (data?.lines?.[n] ? h('p.gap-near', { text: data.lines[n] }) : null);
    const parts = line.split(SIGN);
    const shown = h('p.gap-line', { 'aria-label': spoken(line) }, parts.flatMap((x, n) => [n ? h('span' + (n - 1 === nth ? '.gap-here' : ''), { text: SIGN }) : null, x]).filter(Boolean));
    let listen = null;
    if (data?.synced && i >= 0) {
      const curve = data.curves?.[i], end = (Array.isArray(curve) && curve.length > 1 ? curve.at(-1)[1] : data.ends?.[i]) || data.times[i + 1] || data.times[i] + 6;
      audio = replayer(key, Math.max(0, data.times[i] - .4), Math.max(end, data.times[i] + 1) + .35);
      listen = h('button.btn.btn-line', { type: 'button', onclick: () => audio.play() }, icon('play'), h('span', { text: 'Réécouter ce passage' }));
    } else if (player.current()?.key !== key) listen = h('button.btn.btn-line', { type: 'button', onclick: () => player.playKey(key) }, icon('play'), h('span', { text: 'Écouter le morceau' }));
    const box = h('div.gap-box', h('p.note', { text: (t?.title || 'Morceau') + (t ? ' · ' + t.volume.label : '') }), h('div.gap-quote', around(i - 1), shown, around(i + 1)), listen ? h('div.row-actions', listen) : null);
    if (!account()) {
      box.append(h('p', { text: 'Tu comprends ce qui est dit ? Connecte-toi pour proposer le vrai texte.' }), h('div.row-actions', h('a.btn.btn-main', { href: '#/compte', onclick: () => s.close(), text: 'Se connecter' })));
      b.replaceChildren(box); return;
    }
    const sent = (mine || []).find((r) => r.track === key && r.line === line && r.nth === nth);
    const input = h('input.input', { maxlength: '120', autocomplete: 'off', value: sent?.body || '', placeholder: 'Seulement les mots qui manquent' });
    const msg = h('p.note', { role: 'alert', style: { color: 'var(--danger)' } });
    const send = h('button.btn.btn-main', { type: 'submit', text: sent ? 'Modifier ma réponse' : 'Envoyer' });
    const show = () => { const el = shown.querySelector('.gap-here'); el.textContent = input.value.trim() || SIGN; el.classList.toggle('filled', !!input.value.trim()); };
    input.addEventListener('input', show);
    box.append(h('form.gap-form', { onsubmit: async (e) => {
      e.preventDefault();
      const body = input.value.trim();
      if (!body) { input.focus(); return; }
      send.disabled = true; msg.textContent = '';
      try {
        const r = await act('au_gaps_34', 'propose', { track: key, line, nth, body });
        s.close(); toast(thanks('Merci ! Ta réponse sera vérifiée avant d’apparaître dans les paroles.', r?.direct));
        if (r?.direct) { refreshLyrics(key); done?.(); }
      } catch (err) { msg.textContent = err.message; send.disabled = false; }
    } }, h('label.field', h('span', { text: 'Qu’est-ce que tu entends ?' }), input), msg, h('div.row-actions', send)));
    b.replaceChildren(box); show();
    if (matchMedia('(pointer:fine)').matches) input.focus({ preventScroll: true });
  }, { onClose: () => audio?.stop() });
}

/** Choix des mots, à la main : aucun n'est touché d'avance. lines() rend les phrases avec « ⸬ » à la place des mots choisis. */
export function wordPicker(lines, onchange) {
  const picked = lines.map(() => new Set());
  const el = h('div.gap-pick', lines.map((line, i) => {
    if (!isSung(line)) return h('p.gap-head', { text: line.trim() || '\u00a0' });
    let n = -1;
    return h('p', line.split(/(\s+)/).filter(Boolean).map((w) => {
      if (/^\s+$/.test(w)) return ' ';
      const k = ++n;
      if (w.includes(SIGN)) return h('span.gap-old', { text: w });
      return h('button', { type: 'button', text: w, 'aria-pressed': 'false', onclick: (e) => {
        const on = !picked[i].has(k); if (on) picked[i].add(k); else picked[i].delete(k);
        e.currentTarget.setAttribute('aria-pressed', String(on)); onchange?.(count());
      } });
    }));
  }));
  const made = () => lines.map((l, i) => (picked[i].size ? markWords(l, picked[i]) : l));
  const count = () => made().reduce((n, l, i) => n + countSigns(l) - countSigns(lines[i]), 0);
  return { el, lines: made, count };
}
const howMany = (n) => (n ? n + ' passage' + (n > 1 ? 's' : '') + ' choisi' + (n > 1 ? 's' : '') : 'Aucun passage choisi');

/** Avant l'envoi de paroles. Renvoie le texte à envoyer, ou null si la personne revient en arrière. */
export async function askPassages(box, text) {
  if (!(await gapsReady())) return text;
  const form = box.firstElementChild;
  return new Promise((resolve) => {
    const step = h('div.gap-box');
    const end = (v) => { step.remove(); form.hidden = false; resolve(v); };
    const question = () => step.replaceChildren(
      h('h3', { tabindex: '-1', text: 'Un passage est incompréhensible ?' }),
      h('p', { text: 'Si tu n’as pas compris un mot ou une phrase, montre-nous où. Il sera remplacé par « ⸬ », et quelqu’un d’autre pourra proposer le vrai texte.' }),
      h('div.row-actions', h('button.btn.btn-main', { type: 'button', text: 'Non, envoyer', onclick: () => end(text) }), h('button.btn.btn-line', { type: 'button', text: 'Oui, le montrer', onclick: choose }), h('button.btn.btn-soft', { type: 'button', text: 'Retour', onclick: () => end(null) })));
    const choose = () => {
      const state = h('span.note', { role: 'status', text: howMany(0) }), ok = h('button.btn.btn-main', { type: 'button', disabled: true, text: 'Envoyer', onclick: () => end(pick.lines().join('\n')) });
      const pick = wordPicker(text.split('\n'), (n) => { state.textContent = howMany(n); ok.disabled = !n; });
      step.replaceChildren(h('h3', { tabindex: '-1', text: 'Touche les mots que tu n’as pas compris' }), h('p.note', { text: 'Plusieurs mots qui se suivent ne font qu’un seul passage. Touche encore un mot pour l’enlever.' }), pick.el,
        h('div.gap-bar', state, h('div.row-actions', ok, h('button.btn.btn-soft', { type: 'button', text: 'Retour', onclick: question }))));
      step.querySelector('h3').focus();
    };
    form.hidden = true; box.append(step); question(); step.querySelector('h3').focus();
    const gone = new MutationObserver(() => { if (!box.isConnected) { gone.disconnect(); resolve(null); } });
    gone.observe(document.body, { childList: true });
  });
}

/** Créateur et modération : marquer à la main un passage de paroles déjà en ligne. */
export function markSheet(key, done) {
  sheet('Marquer un passage', async (b, s) => {
    b.append(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
    const data = await getLyrics(key).catch(() => null);
    if (!data?.lines?.length) { b.replaceChildren(h('p.empty', { text: 'Les paroles de ce morceau ne sont pas disponibles.' })); return; }
    const state = h('span.note', { role: 'status', text: howMany(0) });
    const ok = h('button.btn.btn-main', { type: 'button', disabled: true, text: 'Remplacer par ' + SIGN, onclick: async () => {
      ok.disabled = true;
      const made = pick.lines(), seen = new Map(), edits = [];
      data.lines.forEach((l, i) => { const line = l.trim(), occ = seen.get(line) || 0; seen.set(line, occ + 1); if (made[i] !== l) edits.push({ line, text: made[i].trim(), occ }); });
      try { await act('au_gaps_34', 'mark', { track: key, edits }); s.close(); refreshLyrics(key); toast('C’est en ligne : tout le monde peut maintenant aider à trouver.'); done?.(); }
      catch (err) { toast(err.message); ok.disabled = false; }
    } });
    const pick = wordPicker(data.lines, (n) => { state.textContent = howMany(n); ok.disabled = !n; });
    b.replaceChildren(h('div.gap-box', h('p.note', { text: 'Touche les mots incompréhensibles de « ' + (cat.track(key)?.title || key) + ' ». Le reste du texte et la synchronisation ne bougent pas.' }), pick.el, h('div.gap-bar', state, h('div.row-actions', ok))));
  });
}

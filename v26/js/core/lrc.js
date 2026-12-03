// Fichier LRC d'une synchronisation publiée (patch 26.1), fabriqué au moment du téléchargement :
// toujours à jour, même après une correction, sans rien stocker sur le serveur.
// - Lignes : [mm:ss.xx]texte (lisible par tous les lecteurs).
// - Surlignage lettre par lettre : LRC enrichi, chaque mot précédé de son temps <mm:ss.xx>
//   (les lecteurs qui ne le connaissent pas affichent simplement la ligne).

const stamp = (t, open = '[', close = ']') => {
  const cs = Math.max(0, Math.round(t * 100));
  return open + String(Math.floor(cs / 6000)).padStart(2, '0') + ':' + String(Math.floor(cs / 100) % 60).padStart(2, '0') + '.' + String(cs % 100).padStart(2, '0') + close;
};

/** Temps où la lettre n de la ligne est chantée, d'après la courbe [[lettre, temps]…]. */
function letterTime(curve, n) {
  if (!Array.isArray(curve) || curve.length < 2) return null;
  if (n <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [x1, t1] = curve[i], [x0, t0] = curve[i - 1];
    if (n <= x1) return t0 + (t1 - t0) * ((n - x0) / Math.max(1e-6, x1 - x0));
  }
  return curve[curve.length - 1][1];
}

/** Ligne enrichie : <temps>mot <temps>mot… */
function wordsLine(text, curve) {
  const chars = Array.from(text);
  let out = '', i = 0;
  while (i < chars.length) {
    while (i < chars.length && /\s/.test(chars[i])) { out += chars[i]; i++; }
    if (i >= chars.length) break;
    const t = letterTime(curve, i);
    let word = '';
    while (i < chars.length && !/\s/.test(chars[i])) { word += chars[i]; i++; }
    out += (t == null ? '' : stamp(t, '<', '>')) + word;
  }
  return out;
}

export function toLrc(track, data) {
  const head = [
    '[ti:' + track.title + ']',
    '[ar:JuL' + (track.feat ? ' feat. ' + track.feat : '') + ']',
    '[al:' + (track.volume?.title || 'Avant l’usine') + ']',
    data.duration ? '[length:' + stamp(data.duration, '', '').replace(/\.\d+$/, '') + ']' : null,
    '[by:Avant l’usine — synchronisation de la communauté]',
    '',
  ].filter((x) => x !== null);
  const rows = data.lines.map((text, i) => stamp(data.times[i]) + (data.curves?.[i] ? wordsLine(text, data.curves[i]) : text));
  const lastEnd = data.ends?.[data.ends.length - 1];
  if (Number.isFinite(lastEnd)) rows.push(stamp(lastEnd));
  return head.join('\n') + rows.join('\n') + '\n';
}

/** Nom de fichier lisible : « JuL - Titre.lrc ». */
export const lrcName = (track) => ('JuL - ' + track.title).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim() + '.lrc';

export function downloadLrc(track, data) {
  const blob = new Blob(['﻿' + toLrc(track, data)], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = lrcName(track);
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/* ---------- 26.2.1 : lecture d'un fichier LRC (musiques importées) ----------
   Accepte le LRC simple ([mm:ss.xx]texte, plusieurs temps par ligne, [offset:±ms]) et le LRC enrichi
   (<mm:ss.xx> devant chaque mot). Produit le même format qu'une synchronisation de l'Atelier :
   phrase par phrase (blocks) sans temps par mot, mot par mot (highlight) avec courbes en lettres. */
const TIME = /^(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?$/;
function seconds(raw) {
  const m = TIME.exec(String(raw).trim());
  if (!m) return null;
  const frac = m[3] ? Number(m[3]) / 10 ** m[3].length : 0;
  return Number(m[1]) * 60 + Number(m[2]) + frac;
}
const r3 = (x) => Math.round(x * 1000) / 1000;

export function fromLrc(source, duration = 0) {
  const text = String(source || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  let offset = 0;
  const rows = [];
  for (const raw of text.split('\n')) {
    let rest = raw.trim();
    const times = [];
    for (;;) {
      const m = /^\[([^\]]*)\]/.exec(rest);
      if (!m) break;
      const t = seconds(m[1]);
      if (t != null) times.push(t);
      else { const o = /^offset:\s*([+-]?\d+)$/i.exec(m[1].trim()); if (o) offset = Number(o[1]) / 1000; }
      rest = rest.slice(m[0].length);
    }
    if (!times.length) continue;
    // Mots chronométrés <mm:ss.xx> : on garde leur position (en lettres) dans le texte nettoyé.
    const words = [];
    let clean = '';
    for (const part of rest.split(/(<[^>]*>)/)) {
      const w = /^<([^>]*)>$/.exec(part);
      const t = w ? seconds(w[1]) : null;
      if (t != null) words.push([Array.from(clean).length, t]);
      else if (!w) clean += part;
    }
    clean = clean.replace(/\s+/g, ' ');
    const lead = clean.length - clean.trimStart().length;
    const body = clean.trim();
    const len = Array.from(body).length;
    for (const t of times) rows.push({ t, text: body, words: words.map(([x, wt]) => [Math.max(0, Math.min(len, x - lead)), wt + (t - times[0])]) });
  }
  if (!rows.length) throw new Error('Ce fichier ne contient aucune ligne datée ([mm:ss.xx]). Ce n’est pas un fichier LRC synchronisé.');
  for (const r of rows) { r.t = Math.max(0, r.t - offset); r.words = r.words.map(([x, t]) => [x, Math.max(0, t - offset)]); }
  rows.sort((a, b) => a.t - b.t);
  const dur = Number(duration) > 0 ? Number(duration) : 0;
  const sung = [];
  rows.forEach((r, k) => {
    if (!r.text) return; // ligne vide = fin de la phrase précédente (passage sans paroles)
    const next = rows[k + 1];
    let end = next ? next.t : (dur > r.t ? dur : r.t + 5);
    if (dur) end = Math.min(end, dur);
    sung.push({ text: r.text, start: r3(r.t), end: r3(Math.max(end, r.t + 0.2)), words: r.words });
  });
  if (!sung.length) throw new Error('Ce fichier LRC ne contient pas de paroles.');
  const highlight = sung.some((l) => l.words.length >= 2);
  const total = r3(dur || sung[sung.length - 1].end);
  const data = {
    sync_mode: highlight ? 'highlight' : 'blocks',
    duration: total,
    lines: sung.map((l) => l.text),
    times: sung.map((l) => l.start),
    line_ends: sung.map((l) => l.end),
    tracks: [{ id: 'main', name: 'Voix principale', kind: 'main' }],
    line_tracks: sung.map(() => 'main'),
    version: '2.0',
  };
  if (highlight) {
    data.curves = sung.map((l) => {
      const len = Array.from(l.text).length;
      const pts = [[0, l.start]];
      for (const [x, t] of l.words) {
        const tt = r3(Math.max(l.start, Math.min(l.end, t)));
        const last = pts[pts.length - 1];
        if (x > last[0] && tt > last[1]) pts.push([x, tt]);
        else if (x === 0 && last[0] === 0) last[1] = Math.max(last[1], tt);
      }
      const last = pts[pts.length - 1];
      if (last[0] < len) { if (l.end > last[1]) pts.push([len, l.end]); else last[0] = len; }
      return pts;
    });
  }
  return data;
}

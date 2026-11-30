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

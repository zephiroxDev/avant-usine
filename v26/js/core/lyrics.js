// Paroles : texte (au_sync source) et synchronisation publiée (au_sync published).
import { act } from './api.js?v=202701010010';
import { track as catalogTrack } from './catalog.js?v=202701010010';
import { on, emit } from './bus.js?v=202701010010';

// Une connexion ou déconnexion change les paroles accessibles : on vide le cache.
on('account', () => cache.clear());

const cache = new Map(); // clé → Promise<{ lines, synced, times, ends, curves, provenance }>

/** Lignes non chantées : en-tête Genius, [Refrain], [Couplet 1 : JuL]… */
const NOT_SUNG = /^\s*[\[(]\s*(paroles de|refrain|couplet|intro|outro|pont|pr[ée]-?refrain|bridge|hook|chorus|verse|instrumental|interlude|break)\b[^\])]*[\])]\s*$/i;
const BRACKET_ONLY = /^\s*\[[^\]]*\]\s*$/;
export const isSung = (line) => !!line.trim() && !NOT_SUNG.test(line) && !BRACKET_ONLY.test(line);

/** Musiques importées : paroles gardées sur l'appareil (même format que les synchronisations publiées). */
function localLyrics(t) {
  const data = t.lyricsData;
  if (data && Array.isArray(data.lines) && data.lines.length && Array.isArray(data.times) && data.times.length === data.lines.length) {
    return pack(data);
  }
  const text = t.plain || (data?.lines || []).join('\n');
  return { synced: false, lines: String(text || '').replace(/\r/g, '').split('\n').filter(isSung), provenance: 'appareil' };
}

/** 26.3 : couleurs proposées aux artistes d'un featuring (la première voix, JuL, reste blanche). */
export const ARTIST_COLORS = ['#7cc4ff', '#ff8fc8', '#8fe3a1', '#ffc56b', '#b9a2ff', '#ff9a7a', '#6fe0e0'];

/** Synchronisation (publiée ou importée) → format du lecteur.
 *  26.3 : blocks = phrase par phrase (toute la phrase s'allume d'un coup) ;
 *  voices = artiste de chaque ligne ({ id, name, color, side }) quand le créateur les a attribuées. */
function pack(src) {
  const keep = src.lines.map((l, i) => ({ text: String(l), i })).filter((x) => isSung(x.text));
  const blocks = src.sync_mode === 'blocks';
  const artists = artistsOf(src);
  return {
    synced: true,
    blocks,
    lines: keep.map((x) => x.text),
    times: keep.map((x) => Number(src.times?.[x.i]) || 0),
    ends: keep.map((x) => Number(src.line_ends?.[x.i]) || null),
    curves: keep.map((x) => (blocks ? null : src.curves?.[x.i] || null)),
    voices: keep.map((x) => (artists.length ? artists.find((a) => a.id === String(src.line_tracks?.[x.i] ?? '')) || artists[0] : null)),
    artists,
    pauses: pausesOf(src, keep.map((x) => Number(src.times?.[x.i]) || 0)),
    duration: Number(src.duration) || null,
  };
}

/** 27.0 : pauses marquées dans l'Atelier (bouton « Pause ») : [[début, fin]…], rangées dans la première piste.
 *  Une pause qui s'arrête juste avant la phrase suivante est prolongée jusqu'à elle (sinon la phrase finie se rallumerait un instant). */
export function pausesOf(src, times = []) {
  const raw = (Array.isArray(src?.tracks) ? src.tracks : []).find((t) => Array.isArray(t?.pauses))?.pauses || [];
  return raw.map((p) => [Number(p?.[0]), Number(p?.[1])]).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a)
    .map(([a, b]) => { const next = times.find((x) => x > a); return [a, next != null && next >= b && next - b < 1.2 ? next : b]; });
}

/** Artistes attribués par le créateur (pistes marquées « artist »), dans l'ordre : le premier (JuL) à gauche
 *  en blanc, les invités à droite dans leur couleur. Liste vide si rien n'est attribué. */
export function artistsOf(src) {
  const tracks = Array.isArray(src?.tracks) ? src.tracks : [];
  return tracks.filter((t) => t && t.artist).map((t, i) => ({
    id: String(t.id), name: String(t.name),
    color: i === 0 ? '' : String(/^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : ARTIST_COLORS[(i - 1) % ARTIST_COLORS.length]),
    side: i === 0 ? 'left' : 'right',
  }));
}

/** Oublie les paroles gardées en mémoire (après une modification dans l'Atelier). */
/** Sans clé : tout oublier (bouton « Actualiser »). */
/** 27.2 : le lecteur ouvert sur ce morceau relit ses paroles aussitôt (il gardait le défilement estimé après une synchronisation). */
export function forgetLyrics(key) { if (key == null) cache.clear(); else cache.delete(key); emit('lyrics', { key }); }

/** 27.0 : « qui chante quoi » enregistré à part (morceau pas encore synchronisé, ou synchronisé sans artistes).
 *  c = { lines, artists:[{id,name,color}], line_tracks }. Ignoré si le texte n'est plus le même. */
export function dress(data, c) {
  if (!data?.lines?.length || data.artists?.length || !Array.isArray(c?.lines) || !Array.isArray(c.artists)) return data;
  const keep = c.lines.map((text, i) => ({ text: String(text).trim(), i })).filter((x) => isSung(x.text));
  if (keep.length !== data.lines.length || keep.some((x, i) => x.text !== data.lines[i].trim())) return data;
  const artists = artistsOf({ tracks: c.artists.map((a) => ({ ...a, artist: true })) });
  return { ...data, artists, voices: keep.map((x) => artists.find((a) => a.id === String(c.line_tracks?.[x.i])) || artists[0]) };
}
const couplets = (key) => act('au_couplets_27', 'get', { track: key }).catch(() => null);

async function fetchLyrics(key) {
  if (key.startsWith('local:')) { const t = catalogTrack(key); return t ? dress(localLyrics(t), t.couplets) : { synced: false, lines: [] }; }
  const extra = couplets(key);
  const data = await fetchText(key);
  if (data.failed) return data;
  return data.artists?.length ? data : dress(data, await extra);
}

async function fetchText(key) {
  let published = null;
  let failed = false; // coupure de réseau : à ne pas prendre pour « pas de paroles »
  const cut = (e) => { if (!e?.cause?.code) failed = true; };
  try { published = await act('au_sync', 'published', { track: key }); } catch (e) { cut(e); /* sinon : pas de synchronisation */ }
  if (['highlight', 'blocks'].includes(published?.sync_mode) && Array.isArray(published.lines) && published.lines.length) { // 26.1 : phrase par phrase aussi
    return pack(published);
  }
  // Texte sans synchronisation, par ordre de priorité :
  // 1. paroles corrigées (au_release22 'lyrics'), 2. paroles du catalogue, 3. source de l'Atelier (membres confirmés seulement).
  const split = (text) => String(text || '').replace(/\r/g, '').split('\n').filter(isSung);
  try {
    const corrected = await act('au_release22', 'lyrics', { track: key });
    if (corrected?.body?.trim()) return { synced: false, lines: split(corrected.body), provenance: 'paroles corrigées', failed };
  } catch (e) { cut(e); }
  const t = catalogTrack(key);
  if (t?.lyrics?.trim()) return { synced: false, lines: split(t.lyrics), provenance: 'catalogue', failed };
  try {
    const source = await act('au_sync', 'source', { track: key });
    const raw = Array.isArray(source?.lines) ? source.lines.map((l) => (typeof l === 'string' ? l : l?.text || '')) : [];
    return { synced: false, lines: raw.filter(isSung), provenance: source?.provenance || '', failed };
  } catch (e) {
    // Texte réservé aux comptes confirmés : on le dit clairement plutôt que « indisponible ».
    if (/compte/i.test(e.message || '')) return { synced: false, lines: [], membersOnly: true };
    cut(e);
    return { synced: false, lines: [], failed };
  }
}

/** Sépare les chœurs entre parenthèses (affichés sous la ligne, en plus petit).
 *  Renvoie des morceaux repérés par leur position en lettres dans la ligne complète,
 *  pour que le surlignage lettre par lettre reste juste. */
export function splitBacks(line) {
  const chars = Array.from(line);
  const ranges = [];
  let depth = 0, start = -1;
  chars.forEach((ch, i) => {
    if (ch === '(') { if (depth++ === 0) start = i; }
    else if (ch === ')' && depth && --depth === 0) ranges.push([start, i]);
  });
  const main = [], backs = [];
  let cursor = 0;
  for (const [s, e] of ranges) {
    if (s > cursor) main.push([cursor, s]);
    backs.push([s + 1, e]);
    cursor = e + 1;
  }
  if (cursor < chars.length) main.push([cursor, chars.length]);
  // Nettoyage après retrait des chœurs : espaces doublées, espace restée devant « , » ou « . ».
  // Le repère \u0001 marque la frontière rempli / restant pendant le nettoyage.
  const tidy = (s) => s.replace(/\s+/g, ' ').replace(/ (?=\u0001?[,.…])/g, '').replace(/^ +| +$/g, '');
  const cut = (parts, sep, n) => {
    let s = '', first = true, marked = false;
    for (const [a, b] of parts) {
      const piece = chars.slice(a, b);
      if (!piece.join('').trim()) continue;
      if (!first && sep) { s += sep; } first = false;
      const k = Math.max(0, Math.min(b - a, n - a));
      if (!marked && k < piece.length) { s += piece.slice(0, k).join('') + '\u0001' + piece.slice(k).join(''); marked = true; }
      else s += piece.join('');
    }
    if (!marked) s += '\u0001';
    const [on, off = ''] = tidy(s).split('\u0001');
    return [on, off];
  };
  const whole = (parts, sep) => cut(parts, sep, Infinity)[0];
  return {
    chars, main, backs,
    mainText: ranges.length ? whole(main, '') : line,
    backText: whole(backs, ' · '),
    /** Texte rempli / restant pour n lettres chantées (n compté dans la ligne complète). */
    paint(n) {
      return { main: ranges.length ? cut(main, '', n) : [chars.slice(0, n).join(''), chars.slice(n).join('')], back: cut(backs, ' · ', n) };
    },
  };
}

/** Lettres à afficher, avec leur position dans la ligne complète (pour le surlignage progressif).
 *  main = texte principal, back = chœurs (séparés par « · »). Mêmes règles de nettoyage que splitBacks. */
export function lineLetters(line) {
  const { chars, main, backs } = splitBacks(line);
  const hasBacks = backs.length > 0;
  const collect = (parts, sep) => {
    const out = [];
    for (const [a, b] of parts) {
      const piece = chars.slice(a, b);
      if (!piece.join('').trim()) continue;
      if (out.length && sep) for (const ch of sep) out.push({ ch, i: a });
      for (let k = a; k < b; k++) out.push({ ch: chars[k], i: k });
    }
    // Espaces doublées, espace devant « , . … », espaces au début et à la fin.
    const clean = [];
    for (let k = 0; k < out.length; k++) {
      const c = out[k];
      if (/\s/.test(c.ch)) {
        if (!clean.length || /\s/.test(clean[clean.length - 1].ch)) continue;
        const next = out.slice(k + 1).find((x) => !/\s/.test(x.ch));
        if (!next || /[,.…]/.test(next.ch)) continue;
        clean.push({ ch: ' ', i: c.i });
      } else clean.push(c);
    }
    return clean;
  };
  return { length: chars.length, main: hasBacks ? collect(main, '') : chars.map((ch, i) => ({ ch, i })), back: collect(backs, ' · ') };
}

/** 27.0 : aperçu d'une proposition dans le vrai lecteur (jusqu'à forgetLyrics). */
export function previewLyrics(key, data) { cache.set(key, Promise.resolve(Array.isArray(data.times) && !data.synced ? pack(data) : data)); }

export function getLyrics(key) {
  if (!cache.has(key)) {
    const p = fetchLyrics(key);
    cache.set(key, p);
    // 27.1 : un échec n'est pas gardé en mémoire, la prochaine ouverture réessaie.
    const drop = () => { if (cache.get(key) === p) cache.delete(key); };
    p.then((d) => { if (d?.failed) drop(); }, drop);
  }
  return cache.get(key);
}

/** Position dans la ligne (0 → 1) d'après la courbe [[lettre, temps], …].
 *  La position est un NOMBRE DE LETTRES (0 → longueur de la ligne), comme dans l'Atelier. */
function curveProgress(curve, t, start, end, length) {
  if (Array.isArray(curve) && curve.length > 1) {
    const total = length || curve[curve.length - 1][0] || 1;
    if (t <= curve[0][1]) return 0;
    for (let i = 1; i < curve.length; i++) {
      const [p1, t1] = curve[i];
      const [p0, t0] = curve[i - 1];
      if (t <= t1) {
        // 27.2 : une pause avant le mot suivant ne ralentit plus le balayage : le mot se remplit au rythme de la voix (0,16 s par lettre au plus), puis attend.
        const span = Math.max(0.001, Math.min(t1 - t0, 0.3 + 0.16 * (p1 - p0))), k = (t - t0) / span;
        if (k >= 1 && i < curve.length - 1) return Math.max(0, p1 - 0.01) / total;
        return Math.min(1, (p0 + (p1 - p0) * Math.min(1, k)) / total);
      }
    }
    return 1;
  }
  if (end && end > start) return Math.max(0, Math.min(1, (t - start) / (end - start)));
  return 1;
}

/** 26.3 : longs silences (≥ 10 s sans phrase chantée), y compris avant la première phrase.
 *  Renvoie [{ after, from, to }] : after = index de la phrase qui précède (-1 = début du morceau). */
export const GAP_MIN = 10;
export function gapsOf(data) {
  if (!data?.synced || !data.lines?.length) return [];
  const out = [];
  if (data.times[0] >= GAP_MIN) out.push({ after: -1, from: 0, to: data.times[0] });
  for (let i = 0; i < data.lines.length - 1; i++) {
    const c = data.curves[i];
    const curveEnd = Array.isArray(c) && c.length ? c[c.length - 1][1] : 0;
    const end = Math.max(data.ends[i] || 0, curveEnd) || Math.min(data.times[i] + 4, data.times[i + 1]);
    if (data.times[i + 1] - end >= GAP_MIN) out.push({ after: i, from: end, to: data.times[i + 1] });
  }
  return out;
}

/** Temps où la lettre n° x de la ligne est chantée. */
function timeOfLetter(curve, x, start, end, length) {
  if (Array.isArray(curve) && curve.length > 1) {
    for (let k = 1; k < curve.length; k++) {
      const [x0, t0] = curve[k - 1], [x1, t1] = curve[k];
      if (x <= x1) return x1 > x0 ? t0 + (t1 - t0) * Math.max(0, (x - x0) / (x1 - x0)) : t0;
    }
    return curve[curve.length - 1][1];
  }
  return start + (end - start) * Math.min(1, x / Math.max(1, length));
}
/** 27.2 : défilement estimé. On ne sait pas quand les chœurs sont chantés : ils partent à un moment tiré au hasard
 *  pendant la phrase principale, sans attendre qu'elle soit finie. Tirage gardé tant que les paroles restent chargées.
 *  Renvoie [début, fin] en part de la phrase (0 → 1). */
export function backWindow(data, i) {
  data.draws ||= [];
  if (data.draws[i]) return data.draws[i];
  const { chars, main, backs } = splitBacks(data.lines[i]);
  const size = (parts) => parts.reduce((n, [a, b]) => n + chars.slice(a, b).join('').trim().length, 0);
  const m = size(main), b = size(backs);
  if (!m) return (data.draws[i] = [0, 1]); // la phrase n'est faite que de chœurs
  const long = Math.max(0.3, Math.min(0.65, b / m));
  const from = 0.08 + Math.random() * (0.92 - 0.08 - long);
  return (data.draws[i] = [from, from + long]);
}
/** 27.0 : moment où les chœurs (entre parenthèses) d'une phrase sont chantés : [début, fin] en secondes, ou null. */
export function backSpan(data, i, duration) {
  const { chars, backs } = splitBacks(data.lines[i]);
  if (!backs.length) return null;
  const from = backs[0][0], to = backs[backs.length - 1][1];
  if (!data.synced) {
    const per = (Number(duration) || 0) / data.lines.length, w = backWindow(data, i);
    return per ? [per * (i + w[0]), per * (i + w[1])] : null;
  }
  const c = data.curves[i];
  const start = data.times[i];
  const curveEnd = Array.isArray(c) && c.length ? c[c.length - 1][1] : 0;
  const end = Math.max(data.ends[i] || 0, curveEnd) || Math.min(data.times[i + 1] ?? Infinity, start + 4);
  if (data.blocks) return [start, end]; // phrase par phrase : toute la phrase s'allume d'un coup, chœurs compris
  return [timeOfLetter(c, from, start, end, chars.length), timeOfLetter(c, to, start, end, chars.length)];
}

/** Ligne active + avancement, pour un temps donné. */
export function locate(data, t, duration) {
  if (!data?.lines?.length) return { index: -1, progress: 0 };
  if (data.synced) {
    let i = -1;
    for (let k = 0; k < data.times.length; k++) { if (data.times[k] <= t) i = k; else break; }
    if (i < 0) return { index: -1, progress: 0 };
    if (data.blocks) { // 26.3 : phrase par phrase, toute la phrase s'allume d'un coup (pas de surlignage calculé)
      const end = data.ends[i] || data.times[i + 1] || (data.times[i] + 4);
      {
        const done = t > end + 0.25 && (data.times[i + 1] ?? Infinity) > t + 0.6;
        return { index: i, progress: 1, done, over: done && i === data.times.length - 1 };
      }
    }
    const c = data.curves[i];
    const curveEnd = Array.isArray(c) && c.length ? c[c.length - 1][1] : 0;
    const end = Math.max(data.ends[i] || 0, curveEnd) || data.times[i + 1] || (data.times[i] + 4);
    if (t > end + 0.25 && (data.times[i + 1] ?? Infinity) > t + 0.6) return { index: i, progress: 1, done: true, over: i === data.times.length - 1 };
    return { index: i, progress: curveProgress(data.curves[i], t, data.times[i], end, Array.from(data.lines[i]).length) };
  }
  // Défilement estimé : répartition régulière sur la durée du morceau.
  const total = Number.isFinite(duration) && duration > 0 ? duration : 0;
  if (!total) return { index: -1, progress: 0 };
  const per = total / data.lines.length;
  const i = Math.min(data.lines.length - 1, Math.floor(t / per));
  return { index: i, progress: (t - i * per) / per, estimated: true };
}

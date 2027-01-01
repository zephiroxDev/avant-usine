// Passages incompréhensibles (27.3). Le signe « ⸬ » vit directement dans le texte des paroles ; une personne qui comprend le passage
// propose le vrai texte, et la modération tranche. Rien n'est jamais cherché ni coché tout seul : tout se marque à la main (choix d'Iloan).
// Tant que la fonction au_gaps_34 n'est pas installée sur le serveur, tout reste caché.
import { act } from './api.js?v=202701012200';
import { forgetLyrics } from './lyrics.js?v=202701012200';
import { forgetCredits } from './credits.js?v=202701012200';
import { loadCatalog } from './catalog.js?v=202701012200';
import { emit } from './bus.js?v=202701012200';

export const SIGN = '⸬';
let loading = null, supported = null;
const missing = (e) => e?.cause?.code === 'PGRST202' || /Could not find the function/i.test(e?.cause?.message || '');

/** Phrases à trouver, tous morceaux : [{ track, line }]. */
export function loadGaps(force = false) {
  if (supported === false) return Promise.resolve([]);
  if (loading && !force) return loading;
  return (loading = act('au_gaps_34', 'list').then((r) => { supported = true; return r || []; }, (e) => { loading = null; if (missing(e)) { supported = false; return []; } throw e; }));
}
export const gapsReady = () => loadGaps().then(() => supported === true, () => false);

export const countSigns = (text) => String(text).split(SIGN).length - 1;
/** Ce que lit un lecteur d'écran. */
export const spoken = (text) => String(text).replaceAll(SIGN, 'passage à trouver');
/** Phrase avec son n-ième signe remplacé. */
export const fillSign = (line, nth, body) => { const a = line.split(SIGN); return a.slice(0, nth + 1).join(SIGN) + body + a.slice(nth + 1).join(SIGN); };

/** Le texte en ligne a changé : tout ce qui l'affiche se relit. */
export function refreshLyrics(track) { forgetLyrics(track); forgetCredits(track); loading = null; loadCatalog(true); emit('lyrics', { key: track }); }

/** Mots d'une phrase remplacés par le signe ; les mots voisins ne font qu'un seul passage, la ponctuation autour reste. */
export function markWords(line, picked) {
  const parts = line.split(/(\s+)/), words = [];
  parts.forEach((p, i) => { if (p && !/^\s+$/.test(p)) words.push(i); });
  for (let n = words.length - 1; n >= 0; n--) {
    if (!picked.has(n)) continue;
    let a = n; while (a > 0 && picked.has(a - 1)) a--;
    const first = parts[words[a]], last = parts[words[n]];
    const lead = /[\p{L}\p{N}]/u.test(first) ? /^[("«“]*/.exec(first)[0] : '', tail = /[\p{L}\p{N}]/u.test(last) ? /[,.;:!?)"»”…]*$/.exec(last)[0] : '';
    parts.splice(words[a], words[n] - words[a] + 1, lead + SIGN + tail);
    n = a;
  }
  return parts.join('');
}

// 27.0 : paroles collées depuis un autre site. « [Refrain] x4 », « [Pré-couplet] (x5) », « (x2) » ou « (bis) » en fin de
// ligne : les répétitions sont écrites en entier, tout de suite, et un message dit ce qui a été fait.
import { toast } from '../ui/overlay.js?v=202612241856';

const MAX = 20;
const TIMES = String.raw`(?:[x×*]\s*(\d{1,2})|(\d{1,2})\s*(?:[x×]|fois))`;
const HEADER = new RegExp(String.raw`^\s*\[([^\]]+?)\]\s*(?:[(:\-–]?\s*${TIMES}\s*\)?)?\s*$`, 'i');
const INNER = new RegExp(String.raw`^(.*?)[\s,:(\-–]*${TIMES}\)?\s*$`, 'i');   // « [Refrain x4] »
const BARE = new RegExp(String.raw`^\s*(refrain|pr[ée][ -]?refrain|couplet(?:\s*\d+)?|pr[ée][ -]?couplet|pont|intro|outro|hook|chorus|bridge)\s*[(:\-–]?\s*${TIMES}\s*\)?\s*$`, 'i');
const TAIL = new RegExp(String.raw`^(.*\S)\s*(?:[([]\s*(?:${TIMES}|(bis)|(ter))\s*[)\]]|\s[x×]\s*(\d{1,2}))\s*$`, 'i');
const ALONE = new RegExp(String.raw`^\s*[([]?\s*(?:${TIMES}|(bis)|(ter))\s*[)\]]?\s*$`, 'i');
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[\s:–-]+/g, ' ').trim();
/** « Refrain : JuL » et « Refrain » désignent le même passage. */
const nameKey = (s) => fold(s.split(/[:–]/)[0]);
const count = (m, from) => { const n = Number(m[from] || m[from + 1]) || (m[from + 2] ? 2 : m[from + 3] ? 3 : Number(m[from + 4]) || 0); return Math.min(MAX, n); };

function header(line) {
  let m = HEADER.exec(line);
  if (m) {
    let name = m[1], n = Number(m[2] || m[3]) || 0;
    if (!n) { const k = INNER.exec(name); if (k && k[1].trim()) { name = k[1].trim(); n = Number(k[2] || k[3]) || 0; } }
    return { name: name.trim(), n: Math.min(MAX, n) };
  }
  m = BARE.exec(line);
  return m ? { name: m[1].trim(), n: Math.min(MAX, Number(m[2] || m[3]) || 0) } : null;
}

/** Renvoie { text, notes } ; notes = ce qui a été répété, prêt à afficher. */
export function expandRepeats(input) {
  const lines = String(input || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [], notes = [], blocks = new Map();
  let stanza = []; // dernier passage écrit (pour un « x2 » seul sur sa ligne)
  const single = (line) => {
    const m = TAIL.exec(line);
    const n = m ? count(m, 2) : 0;
    if (n < 2) return [line];
    notes.push('« ' + m[1].trim().slice(0, 40) + ' » ×' + n);
    return Array(n).fill(m[1].trim());
  };
  for (let i = 0; i < lines.length; i++) {
    const head = header(lines[i]);
    if (head) {
      const key = nameKey(head.name);
      let j = i + 1;
      const known = blocks.get(key);
      // Le titre seul, sans texte dessous : il renvoie au passage déjà écrit plus haut.
      if (!known) while (j < lines.length && !lines[j].trim()) j++;
      const own = [];
      while (j < lines.length && lines[j].trim() && !header(lines[j]) && !ALONE.test(lines[j])) own.push(...single(lines[j++]));
      let n = head.n;
      // « x2 » seul juste sous le passage : il vaut pour tout le passage.
      if (own.length && j < lines.length && ALONE.test(lines[j]) && !n) { n = count(ALONE.exec(lines[j]), 1); j++; }
      const text = own.length ? own : known || [];
      out.push('[' + head.name + ']');
      if (text.length) {
        const times = Math.max(1, n);
        for (let k = 0; k < times; k++) out.push(...text);
        if (own.length) blocks.set(key, own);
        if (times > 1) notes.push('« ' + head.name + ' » ×' + times);
        else if (!own.length) notes.push('« ' + head.name + ' » réécrit en entier');
        stanza = text;
      }
      i = j - 1;
      continue;
    }
    if (ALONE.test(lines[i]) && stanza.length) {
      const n = count(ALONE.exec(lines[i]), 1);
      if (n > 1) { for (let k = 1; k < n; k++) out.push(...stanza); notes.push('Le passage précédent ×' + n); continue; }
    }
    if (!lines[i].trim()) { out.push(''); if (lines[i + 1]?.trim() && !ALONE.test(lines[i + 1])) stanza = []; continue; }
    const made = single(lines[i]);
    out.push(...made); stanza.push(...made);
  }
  return { text: notes.length ? out.join('\n') : String(input || ''), notes };
}

/** Branche une zone de texte : dès qu'on colle, les répétitions sont écrites et annoncées (avec « Annuler »). */
export function autoRepeat(area) {
  area.addEventListener('paste', () => setTimeout(() => {
    const before = area.value;
    const { text, notes } = expandRepeats(before);
    if (!notes.length) return;
    area.value = text;
    area.dispatchEvent(new Event('input', { bubbles: true }));
    toast('Répétitions écrites en entier : ' + notes.slice(0, 3).join(', ') + (notes.length > 3 ? ' et ' + (notes.length - 3) + ' de plus' : '') + '.',
      { label: 'Annuler', run: () => { area.value = before; area.dispatchEvent(new Event('input', { bubbles: true })); } });
  }, 0));
  return area;
}

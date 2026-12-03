// Liens dans les textes de la communauté (patch 26.2) : seules les adresses http(s) deviennent cliquables.
// Un lien vers un site externe passe par un avertissement ; les liens internes et officiels s'ouvrent directement.
import { h, fr } from '../core/dom.js?v=202612032300';
import { sheet } from './overlay.js?v=202612032300';

const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+/gi;
const REL = 'noopener noreferrer nofollow ugc';

/** Retire la ponctuation collée à la fin d'une adresse (« voir https://x.fr). » → https://x.fr). */
function trimEnd(raw) {
  let s = raw;
  for (;;) {
    const last = s.slice(-1);
    if (/[.,;:!?»”’'"]/.test(last)) { s = s.slice(0, -1); continue; }
    if (last === ')' && (s.match(/\(/g) || []).length < (s.match(/\)/g) || []).length) { s = s.slice(0, -1); continue; }
    if (last === ']' && !s.includes('[')) { s = s.slice(0, -1); continue; }
    return s;
  }
}

function parse(raw) {
  try { const u = new URL(raw); return u.protocol === 'http:' || u.protocol === 'https:' ? u : null; } catch { return null; }
}

/** Avant l'usine lui-même, ses pages de téléchargement et son compte officiel : pas d'avertissement. */
export function isTrusted(u) {
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const path = u.pathname.toLowerCase();
  if (u.origin === location.origin) return true;
  if (host === 'zephiroxdev.github.io' && path.startsWith('/avant-usine')) return true;
  if (host === 'github.com' && path.startsWith('/zephiroxdev/avant-usine')) return true;
  if ((host === 'tiktok.com' || host.endsWith('.tiktok.com')) && path.startsWith('/@avant.l.usine')) return true;
  return false;
}

/** Ouvre une adresse dans un nouvel onglet (Safari, navigateur du téléphone ou de l'ordinateur), sans transmettre d'où l'on vient. */
export function openOutside(url) {
  const w = window.open(url, '_blank', 'noopener,noreferrer');
  if (!w) {
    const a = h('a', { href: url, target: '_blank', rel: REL, style: { display: 'none' } });
    document.body.append(a); a.click(); a.remove();
  }
}

export function warnExternal(url) {
  sheet('Lien externe', (b, s) => {
    b.append(h('div', { style: { display: 'grid', gap: '14px' } },
      h('p', { text: 'Attention, tu vas quitter Avant l’usine pour un site externe. Rien ne garantit que ce site soit sûr.' }),
      h('p.ext-url', { translate: 'no' }, document.createTextNode(url)),
      h('div.row-actions',
        h('button.btn.btn-main', { type: 'button', text: 'Continuer', onclick: () => { s.close(); openOutside(url); } }),
        h('button.btn.btn-line', { type: 'button', text: 'Annuler', onclick: () => s.close() }))));
  });
}

function link(u, label) {
  const href = u.href;
  const trusted = isTrusted(u);
  const internal = u.origin === location.origin;
  return h('a.ugc-link', {
    href, rel: REL, target: internal ? null : '_blank', translate: 'no',
    onclick: (e) => {
      if (internal) return; // même site : navigation normale
      e.preventDefault();
      if (trusted) openOutside(href); else warnExternal(href);
    },
  }, document.createTextNode(label));
}

/** Texte d'un membre → nœuds (texte en typographie française + liens cliquables). */
export function rich(text) {
  const s = String(text ?? '');
  const out = [];
  let at = 0;
  for (const m of s.matchAll(URL_RE)) {
    const raw = trimEnd(m[0]);
    const u = parse(raw);
    if (!u) continue;
    if (m.index > at) out.push(fr(s.slice(at, m.index)));
    out.push(link(u, raw));
    at = m.index + raw.length;
  }
  if (at < s.length) out.push(fr(s.slice(at)));
  return out.map((x) => (typeof x === 'string' ? document.createTextNode(x) : x));
}

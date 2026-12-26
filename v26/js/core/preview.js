// 27.0 : aperçu réel d'une proposition. On l'affiche dans le vrai lecteur, avec la vraie musique, exactement comme elle
// apparaîtra une fois approuvée ; une barre permet de publier, refuser ou quitter. Rien n'est enregistré avant la décision.
import { h } from './dom.js?v=202612262010';
import { emit } from './bus.js?v=202612262010';
import { act } from './api.js?v=202612262010';
import * as player from './player.js?v=202612262010';
import { forgetLyrics, previewLyrics, isSung } from './lyrics.js?v=202612262010';
import { toast } from '../ui/overlay.js?v=202612262010';

let stop = null;

/** data = paroles au format du lecteur, ou synchronisation complète (studio_data). actions = [[libellé, fonction, principal ?]…] ;
 *  une fonction qui renvoie false laisse l'aperçu ouvert. */
export function openPreview(key, data, actions = []) {
  stop?.();
  previewLyrics(key, data);
  player.playKey(key, [key]);
  emit('lyrics', { key });
  window.AU26.openPlayer('lyrics');
  const el = document.querySelector('.player');
  let watch = null;
  const end = () => {
    if (stop !== end) return;
    stop = null; watch?.disconnect(); bar.remove(); document.documentElement.classList.remove('previewing');
    player.el.pause();
    forgetLyrics(key); emit('lyrics', { key });
    if (el.classList.contains('open')) el.querySelector('.player-top .icon-btn')?.click();
  };
  const button = ([label, run, main]) => h('button.btn.btn-sm' + (main ? '.btn-main' : '.btn-line'), { type: 'button', text: label, onclick: async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try { if ((await run()) !== false) end(); } catch (err) { toast(err.message); }
    b.disabled = false;
  } });
  const bar = h('div.pv-bar', { role: 'region', 'aria-label': 'Aperçu avant publication' },
    h('strong', { text: 'Aperçu, pas encore en ligne' }), h('div.row-actions', actions.map(button), h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Quitter', onclick: end })));
  document.body.append(bar);
  document.documentElement.classList.add('previewing');
  stop = end;
  watch = new MutationObserver(() => { if (!el.classList.contains('open')) end(); });
  watch.observe(el, { attributes: true, attributeFilter: ['class'] });
}

/** Ce que donnera un nouveau texte : la synchronisation publiée suit si le nombre de phrases n'a pas changé (même règle que le serveur). */
export async function withText(key, body) {
  const lines = String(body).split(/\r?\n/).map((x) => x.trim()).filter(isSung);
  const pub = await act('au_sync', 'published', { track: key }).catch(() => null);
  if (!pub?.lines?.length) return { data: { synced: false, lines }, note: '' };
  if (pub.lines.length !== lines.length || !Array.isArray(pub.tracks)) return { data: { synced: false, lines }, note: 'Le nombre de phrases change : la synchronisation en ligne gardera l’ancien texte tant qu’elle ne sera pas refaite.' };
  const curves = pub.sync_mode === 'highlight' ? pub.curves.map((c, i) => c.map(([x, t]) => [x >= pub.lines[i].length ? lines[i].length : (x * lines[i].length) / pub.lines[i].length, t])) : pub.curves;
  return { data: { ...pub, lines, curves }, note: '' };
}

/** Différences phrase par phrase entre deux textes : [['=', '-' ou '+', texte]…]. */
export function diffLines(before, after) {
  const a = String(before || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean), b = String(after || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const n = a.length, m = b.length, w = m + 1, t = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { out.push(['=', a[i]]); i++; j++; }
    else if (i < n && (j >= m || t[(i + 1) * w + j] >= t[i * w + j + 1])) out.push(['-', a[i++]]);
    else out.push(['+', b[j++]]);
  }
  return out;
}

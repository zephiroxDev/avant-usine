// ESSAI PRIVÉ : lecteur YouTube officiel habillé avec notre interface. Un seul cadre vidéo, jamais caché ni déplacé dans la page.
import { h, icon, clock } from '../core/dom.js?v=202612270300';
import * as player from '../core/player.js?v=202612270300';
import * as albums from '../core/albums.js?v=202612270300';
import { YT as IDS } from '../data/youtube.js';
let a = null, i = 0, yt = null, ready = null, full = false, seeking = false;
const id = (al, k) => IDS[al.slug]?.[k];
export const ytHas = (al, k) => !!id(al, k);
const css = `.yt-full{z-index:58!important}.yt-full .p-cover{justify-content:center}.yt-slot{width:min(78vw,420px,46vh);aspect-ratio:1;flex:none}
.yt-box{position:fixed;z-index:59;overflow:hidden;border-radius:var(--r-cover);background:#000;box-shadow:var(--shadow-cover)}.yt-box iframe{width:100%;height:100%;border:0;display:block}
.yt-mini{position:fixed;z-index:38;right:12px;bottom:calc(var(--tabs) + var(--safe-b) + 12px);width:218px;padding:8px;border-radius:18px;background:var(--surface,#221c1a);border:1px solid var(--line);box-shadow:0 12px 40px rgb(0 0 0/.5);display:grid;gap:6px}
.yt-mini[hidden]{display:none}.yt-hole{height:200px}.yt-mini-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center}.yt-mini-row b{font-size:13px;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;padding-left:4px}
.yt-mini .icon-btn{width:36px;height:36px}@media(min-width:900px){.yt-mini{bottom:16px;right:16px}}`;
document.head.append(h('style', { text: '' })); document.head.lastChild.textContent = css;
const box = h('div.yt-box', { hidden: true }, h('div', { id: 'yt-frame' }));
const slot = h('div.yt-slot'), title = h('h2'), sub = h('p'), seek = h('input.seek', { type: 'range', min: '0', max: '1000', value: '0', 'aria-label': 'Position dans le morceau' }), t0 = h('span', { text: '0:00' }), t1 = h('span', { text: '0:00' });
const bPlay = h('button.icon-btn.play', { type: 'button', 'aria-label': 'Lecture', onclick: () => toggle() }), mPlay = h('button.icon-btn', { type: 'button', 'aria-label': 'Lecture', onclick: () => toggle() });
const btn = (n, l, f) => h('button.icon-btn', { type: 'button', 'aria-label': l, onclick: f }, icon(n));
const el = h('section.player.yt-full', { 'aria-label': 'Lecteur' }, h('div.player-top', btn('down', 'Réduire', () => show(false)), h('span'), h('span')),
  h('div.player-body', h('div.p-cover', slot, h('div.p-id', title, sub))),
  h('div.p-foot', h('div.p-time', t0, seek, t1), h('div.p-ctrl', btn('prev', 'Précédent', () => step(-1)), bPlay, btn('next', 'Suivant', () => step(1)))));
const hole = h('div.yt-hole'), mTitle = h('b');
const mini = h('div.yt-mini', { hidden: true }, hole, h('div.yt-mini-row', h('button', { type: 'button', onclick: () => show(true), 'aria-label': 'Agrandir' }, mTitle), mPlay, btn('next', 'Suivant', () => step(1))));
document.body.append(el, mini, box);
function place() { const r = (full ? slot : hole).getBoundingClientRect(); Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); }
function show(on) { full = on; el.classList.toggle('open', on); mini.hidden = on || !a; box.hidden = !a; el.style.transition = 'none'; place(); }
addEventListener('resize', place);
const playing = () => yt?.getPlayerState?.() === 1;
function toggle() { playing() ? yt.pauseVideo() : yt.playVideo(); }
function step(d) { let k = i + d; while (k >= 0 && k < a.tracks.length && !id(a, k)) k += d; if (k >= 0 && k < a.tracks.length) ytPlay(a, k, full); }
seek.addEventListener('input', () => { seeking = true; });
seek.addEventListener('change', () => { yt?.seekTo((seek.value / 1000) * yt.getDuration(), true); seeking = false; });
setInterval(() => { if (!yt?.getDuration) return; const d = yt.getDuration() || 0, c = yt.getCurrentTime() || 0; t0.textContent = clock(c); t1.textContent = clock(d); if (!seeking) { seek.value = d ? (c / d) * 1000 : 0; seek.style.setProperty('--p', (d ? (c / d) * 100 : 0) + '%'); } for (const b of [bPlay, mPlay]) { const n = playing() ? 'pause' : 'play'; if (b.dataset.n !== n) { b.dataset.n = n; b.replaceChildren(icon(n)); } } }, 300);
export function ytPlay(al, k, open = true) {
  a = al; i = k; const t = al.tracks[k]; player.el.pause();
  title.textContent = mTitle.textContent = t[0]; sub.textContent = [t[2] ? albums.guests(al, t) : albums.artist(al), al.title].join(' · ');
  show(open);
  if (yt?.loadVideoById) { yt.loadVideoById(id(al, k)); return; }
  ready ??= new Promise((ok) => { window.onYouTubeIframeAPIReady = ok; document.head.append(h('script', { src: 'https://www.youtube.com/iframe_api' })); });
  ready.then(() => { yt = new window.YT.Player('yt-frame', { width: '100%', height: '100%', videoId: id(a, i), playerVars: { playsinline: 1, controls: 0, rel: 0, autoplay: 1 }, events: { onReady: () => { window.__yt = yt; yt.playVideo(); }, onStateChange: (e) => { if (e.data === 0) step(1); } } }); });
}

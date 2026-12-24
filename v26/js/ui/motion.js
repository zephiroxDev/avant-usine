// 27.0 : mouvements du site. Un seul module, posé sur les éléments existants ; tout s'arrête avec « Animations réduites ».
import { h } from '../core/dom.js?v=202612241310';

const root = document.documentElement;
const calmMedia = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => calmMedia.matches || root.dataset.motion === 'off';
const mouse = matchMedia('(hover: hover) and (pointer: fine)');

/* ---------- Bouton magnétique : il se penche vers la souris, son contenu un peu plus ---------- */
const MAGNET = '.btn-main,.btn-line,.mini-ctrl .play,.p-ctrl .play,.top .avatar';
let pulled = null;
function release() { if (!pulled) return; const b = pulled; pulled = null; b.classList.remove('magnet'); b.style.removeProperty('--mx'); b.style.removeProperty('--my'); }
function magnet(e) {
  const b = e.target.closest?.(MAGNET);
  if (pulled && pulled !== b) release();
  if (!b || b.disabled) return;
  const r = b.getBoundingClientRect();
  pulled = b; b.classList.add('magnet');
  b.style.setProperty('--mx', (Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2))) * 5).toFixed(1) + 'px');
  b.style.setProperty('--my', (Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (r.height / 2))) * 4).toFixed(1) + 'px');
}

/* ---------- Pochettes : inclinaison selon la vitesse de la souris, retour souple ---------- */
let card = null, vx = 0, vy = 0, ax = 0, ay = 0, sx = 0, sy = 0, raf = 0;
function tiltStep() {
  // Ressort amorti vers l'angle demandé ; l'angle demandé retombe quand la souris ralentit.
  vx *= 0.86; vy *= 0.86;
  sx = (sx + (vx - ax) * 0.16) * 0.74; sy = (sy + (vy - ay) * 0.16) * 0.74;
  ax += sx; ay += sy;
  if (!card) { raf = 0; return; }
  if (Math.abs(ax) + Math.abs(ay) + Math.abs(sx) + Math.abs(sy) + Math.abs(vx) + Math.abs(vy) < 0.04) { card.style.transform = ''; ax = ay = sx = sy = vx = vy = raf = 0; return; }
  card.style.transform = `perspective(700px) rotateY(${ax.toFixed(2)}deg) rotateX(${(-ay).toFixed(2)}deg)`;
  raf = requestAnimationFrame(tiltStep);
}
function tilt(e) {
  const c = e.target.closest?.('.vol .cover');
  if (c && c !== card) { if (card) card.style.transform = ''; card = c; ax = ay = sx = sy = 0; }
  if (!c) return;
  const lim = (v) => Math.max(-14, Math.min(14, v));
  vx = lim(vx + e.movementX * 0.5); vy = lim(vy + e.movementY * 0.5);
  if (!raf) raf = requestAnimationFrame(tiltStep);
}

/* ---------- Onglet glissant : l'avant part le premier, l'arrière le rattrape ---------- */
const RAILS = '.tablist,.nav,.tabs,.at-modes';
const ON = '[aria-selected="true"],[aria-current="page"],[aria-pressed="true"]';
const last = new Map(); // une rangée reconstruite repart de l'endroit où elle était
function rail(box) {
  if (!box.isConnected || !box.clientWidth) return;
  const on = box.querySelector(ON);
  if (!on) { box.classList.remove('rail'); return; }
  const id = (box.getAttribute('aria-label') || box.className) + box.children.length;
  const l = on.offsetLeft, r = box.clientWidth - l - on.offsetWidth, t = on.offsetTop, hgt = on.offsetHeight;
  const put = (a, b) => { box.style.setProperty('--rl', a + 'px'); box.style.setProperty('--rr', b + 'px'); };
  const before = last.get(id);
  box.style.setProperty('--rt', t + 'px'); box.style.setProperty('--rh', hgt + 'px');
  if (!box.classList.contains('rail')) {
    box.classList.add('rail', 'rail-still'); put(...(before && !calm() ? before.at : [l, r]));
    void box.offsetWidth; box.classList.remove('rail-still');
  }
  const from = parseFloat(box.style.getPropertyValue('--rl'));
  if (from !== l) box.dataset.way = l > from ? 'next' : 'prev';
  put(l, r); last.set(id, { at: [l, r] });
}
const rails = () => document.querySelectorAll(RAILS).forEach(rail);
let due = 0;
const plan = () => { if (!due) due = requestAnimationFrame(() => { due = 0; rails(); }); };

/* ---------- Chargement : le rond passe le relais au contenu, sans coupure ---------- */
function handover(m) {
  let was = null;
  for (const n of m.removedNodes) if (n.nodeType === 1 && n.matches('.loading') && !n.querySelector('.p-lyrics')) was = n;
  if (!was || calm()) return;
  const parts = [...m.addedNodes].filter((n) => n.nodeType === 1 && !n.matches('.loading'));
  if (!parts.length || m.target.closest('.player')) return;
  parts.slice(0, 12).forEach((n, i) => n.animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], { duration: 380, delay: i * 40, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }));
  const r = m.target.getBoundingClientRect();
  if (!r.width || r.top > innerHeight || r.top < -50) return;
  const ghost = h('div.spin.spin-out', { 'aria-hidden': 'true', style: { left: r.left + r.width / 2 - 14 + 'px', top: Math.min(innerHeight * 0.6, r.top + 60) + 'px' } });
  document.body.append(ghost);
  setTimeout(() => ghost.remove(), 340);
}

/* ---------- Cœur liquide : il se remplit comme un verre, ça bouge, puis ça se calme ---------- */
const HEART = 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z';
let hearts = 0;
/** Anime le bouton cœur vers son nouvel état, puis appelle `done` (qui remet l'icône fixe). */
export function pourHeart(button, full, done) {
  if (calm() || !button.animate) { done(); return; }
  const id = 'au-heart-' + (++hearts), wave = 'M-24 0q3-1.6 6 0t6 0 6 0 6 0 6 0 6 0 6 0 6 0 6 0V30H-24z';
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><clipPath id="${id}"><path d="${HEART}"/></clipPath><g clip-path="url(#${id})"><g class="hw"><path class="hw-a" d="${wave}" fill="currentColor"/></g></g><path d="${HEART}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
  const level = button.querySelector('.hw'), surf = button.querySelector('.hw-a');
  const up = [{ transform: 'translateY(22px)' }, { transform: 'translateY(4px)', offset: 0.6 }, { transform: 'translateY(6.5px)', offset: 0.78 }, { transform: 'translateY(3px)' }];
  const a = level.animate(full ? up : [{ transform: 'translateY(3px)' }, { transform: 'translateY(22px)' }], { duration: full ? 850 : 420, easing: full ? 'cubic-bezier(.3,.6,.3,1)' : 'ease-in', fill: 'both' });
  surf.animate([{ transform: 'translateX(0) scaleY(1.6)' }, { transform: 'translateX(12px) scaleY(.2)' }], { duration: full ? 850 : 420, easing: 'linear', fill: 'both' });
  if (full) button.animate([{ scale: 1 }, { scale: 0.86, offset: 0.2 }, { scale: 1.12, offset: 0.62 }, { scale: 1 }], { duration: 850, easing: 'ease-out' });
  const end = () => { if (button.querySelector('#' + id)) done(); };
  a.onfinish = end; a.oncancel = end;
}

/* ---------- Maintenir pour confirmer : lâcher trop tôt le vide ---------- */
/** Bouton à maintenir. Au clavier : maintenir Entrée ou Espace ; avec un lecteur d'écran, une activation simple suffit. */
export function holdButton(label, run, { ms = 900, cls = '.btn-danger' } = {}) {
  let timer = 0, done = false, touched = false;
  const start = () => { if (timer || done) return; touched = true; b.classList.add('holding'); timer = setTimeout(() => { timer = 0; done = true; b.classList.add('held'); run(); }, ms); };
  const stop = () => { if (!timer) return; clearTimeout(timer); timer = 0; b.classList.remove('holding'); tip.textContent = 'Reste appuyé jusqu’au bout.'; };
  const tip = h('span.sr', { role: 'status' });
  const b = h('button.btn.hold' + cls, { type: 'button', style: { '--hold': ms + 'ms' }, oncontextmenu: (e) => e.preventDefault(),
    onpointerdown: (e) => { if (e.button === 0) start(); }, onpointerup: stop, onpointerleave: stop, onpointercancel: stop, onblur: stop,
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) start(); } }, onkeyup: stop,
    onclick: (e) => { if (e.detail === 0 && !touched && !done) { done = true; run(); } } }, h('span', { text: 'Maintenir : ' + label.toLowerCase() }), tip);
  return b;
}

/* ---------- Bouton qui devient une barre de progression, puis revient ---------- */
/** `run(report)` : report(0 à 1). Le bouton affiche l'avancement, « Terminé », puis son texte d'origine. */
export async function progressButton(button, run, doneText = 'Terminé') {
  const kids = [...button.childNodes], w = button.offsetWidth;
  const tx = h('span', { text: '0 %' });
  button.style.minWidth = w + 'px'; button.classList.add('loadbar'); button.setAttribute('aria-busy', 'true'); button.disabled = true;
  button.replaceChildren(tx);
  const report = (p) => { const v = Math.max(0, Math.min(1, p || 0)); button.style.setProperty('--p', v); tx.textContent = Math.round(v * 100) + ' %'; };
  const back = () => { button.classList.remove('loadbar', 'loadbar-ok'); button.removeAttribute('aria-busy'); button.disabled = false; button.style.minWidth = ''; button.style.removeProperty('--p'); button.replaceChildren(...kids); };
  report(0);
  try { const r = await run(report); report(1); button.classList.add('loadbar-ok'); tx.textContent = doneText; setTimeout(back, 1400); return r; } catch (e) { back(); throw e; }
}

/* ---------- Menu qui sort du bouton touché ---------- */
let shut = null;
/** items = [[texte, fonction, 'danger' ?]…] */
export function popMenu(anchor, items) {
  const again = shut?.anchor === anchor; shut?.();
  if (again) return;
  const box = h('div.pop', { role: 'menu' }, items.filter(Boolean).map(([text, run, kind]) => h('button' + (kind ? '.' + kind : ''), { type: 'button', role: 'menuitem', text, onclick: () => { close(); run(); } })));
  document.body.append(box);
  const a = anchor.getBoundingClientRect(), W = box.offsetWidth, H = box.offsetHeight;
  const x = Math.max(8, Math.min(innerWidth - W - 8, a.right - W)), below = a.bottom + 6 + H < innerHeight - 90 || a.top < H + 12, y = below ? a.bottom + 6 : a.top - H - 6;
  Object.assign(box.style, { left: x + 'px', top: Math.max(8, y) + 'px', transformOrigin: (a.left + a.width / 2 - x) + 'px ' + (below ? '-10px' : H + 10 + 'px') });
  requestAnimationFrame(() => box.classList.add('open'));
  anchor.setAttribute('aria-expanded', 'true');
  const out = (e) => { if (!box.contains(e.target) && !anchor.contains(e.target)) close(false); };
  const key = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') close(false);
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); const all = [...box.children], i = all.indexOf(document.activeElement); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
  };
  const gone = () => close(false);
  function close(focus = true) {
    if (shut !== close) return;
    shut = null; box.classList.remove('open'); anchor.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', key, true); window.removeEventListener('scroll', gone, true); window.removeEventListener('popstate', gone);
    setTimeout(() => box.remove(), 200);
    if (focus) anchor.focus?.({ preventScroll: true });
  }
  close.anchor = anchor; shut = close;
  document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true); window.addEventListener('scroll', gone, true); window.addEventListener('popstate', gone);
  box.firstElementChild?.focus({ preventScroll: true });
}

export function startMotion() {
  document.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' || !mouse.matches || calm()) return; magnet(e); tilt(e); }, { passive: true });
  document.addEventListener('pointerleave', release);
  new MutationObserver((list) => {
    let look = false;
    for (const m of list) {
      if (m.type === 'attributes') { if (m.target.closest(RAILS)) look = true; continue; }
      if (m.removedNodes.length && m.addedNodes.length) handover(m);
      for (const n of m.addedNodes) if (n.nodeType === 1 && (n.matches(RAILS) || n.querySelector(RAILS))) look = true;
    }
    if (look) plan();
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected', 'aria-current', 'aria-pressed'] });
  addEventListener('resize', plan); document.fonts?.ready.then(plan);
  plan();
}

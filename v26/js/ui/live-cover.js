// Pochettes animées partout où une pochette est affichée, même petite (demande d'Iloan, 26 décembre 2026).
// Une seule vidéo par pochette, partagée : chaque aperçu visible en reçoit l'image dans un petit <canvas>. Une liste de 40 lignes du même volume ne lit donc qu'une vidéo.
// Rien n'est lu hors de l'écran, sous le grand lecteur, onglet caché, animations réduites ou économie de données ; l'image fixe reste dessous et sert de secours.
import { h } from '../core/dom.js?v=202612312150';
import { on } from '../core/bus.js?v=202612312150';
import * as cat from '../core/catalog.js?v=202612312150';

const MAX = matchMedia('(pointer:coarse)').matches ? 6 : 8; // vidéos différentes lues en même temps
const HEAVY = matchMedia('(pointer:coarse)').matches ? 4 : 6; // vidéos d'origine (jusqu'à 4K et 50 Mo) lues en même temps : au-delà, l'image fixe attend son tour
const isHeavy = (url) => new URL(url, location.href).hostname === 'archive.org';
const SKIP = '.p-bg,.p-cover,.wr,.live-off';
const shown = new Set(); // aperçus visibles
const reels = new Map(); // adresse de la vidéo → { v, bad, last }
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let bySrc = new Map(), raf = 0, drawn = 0, planned = 0;

const allowed = () => !calm.matches && !navigator.connection?.saveData && document.documentElement.dataset.motion !== 'off' && !document.hidden && !document.querySelector('.player.open,.wr');
/** Version animée d'une image : indiquée par la page (data-live), sinon celle du volume qui a cette pochette. */
const motionOf = (img) => img.dataset.live || bySrc.get(img.src) || '';

const io = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) { if (isIntersecting) shown.add(target); else shown.delete(target); }
  plan();
}, { rootMargin: '40px' });

function plan() { if (!planned) planned = setTimeout(() => { planned = 0; update(); }, 60); }

function reel(url) {
  let r = reels.get(url);
  if (!r) {
    const v = document.createElement('video');
    v.muted = v.defaultMuted = v.loop = v.playsInline = true; v.preload = 'auto'; v.disableRemotePlayback = true;
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    r = { v, bad: false, last: -1 };
    v.addEventListener('error', () => { if (v.getAttribute('src')) { r.bad = true; plan(); } });
    v.src = url; reels.set(url, r);
  }
  return r;
}

function update() {
  const wanted = new Set(), ok = allowed();
  let heavy = 0;
  for (const img of shown) {
    if (!img.isConnected) { shown.delete(img); continue; }
    const url = ok && motionOf(img);
    if (url && (wanted.has(url) || (wanted.size < MAX && (!isHeavy(url) || heavy < HEAVY))) && !reels.get(url)?.bad) { if (!wanted.has(url) && isHeavy(url)) heavy++; wanted.add(url); img._live = url; } else { img._live = ''; if (!ok && img._canvas) continue; still(img); }
  }
  for (const url of wanted) { const { v } = reel(url); if (v.paused) v.play().catch(() => {}); } // refusé (économie d'énergie) : l'image fixe reste
  for (const [url, r] of reels) if (!wanted.has(url)) { r.v.pause(); if (reels.size > MAX + 4) { r.v.removeAttribute('src'); r.v.load(); reels.delete(url); } }
  // Grande pochette d'une page (volume, album) : en pause elle aussi sous le grand lecteur.
  for (const v of document.querySelectorAll('.vol-head video.cover')) { if (!ok) v.pause(); else if (v.paused) v.play().catch(() => {}); }
  if (wanted.size && !raf) raf = requestAnimationFrame(draw);
}

/** Remet l'image fixe. */
function still(img) { if (img._canvas) { img._canvas.hidden = true; img.style.visibility = ''; } }

function canvasOf(img) {
  const size = Math.min(540, Math.round(img.clientWidth * Math.min(2, devicePixelRatio || 1)));
  if (img._canvas) { if (size > img._canvas.width * 1.2) img._canvas.width = img._canvas.height = size; if (img._canvas.hidden) { img._canvas.hidden = false; img.style.visibility = 'hidden'; } return img._canvas; }
  if (!size) return null;
  const c = h('canvas', { class: img.className, 'aria-hidden': 'true', width: size, height: size });
  c.style.borderRadius = getComputedStyle(img).borderRadius;
  const box = h('span.live-cover'); img.replaceWith(box); box.append(img, c);
  img.style.visibility = 'hidden';
  img._canvas = c; img._pen = c.getContext('2d', { alpha: false });
  return c;
}

function draw(now) {
  raf = 0;
  if (now - drawn < 30) { raf = requestAnimationFrame(draw); return; } // 30 images par seconde, comme les vidéos : inutile de dessiner plus souvent
  drawn = now;
  let live = false;
  const fresh = new Set();
  for (const [url, r] of reels) if (!r.v.paused) { live = true; if (r.v.readyState >= 2 && r.v.currentTime !== r.last) { r.last = r.v.currentTime; fresh.add(url); } }
  for (const img of shown) {
    if (!img._live || !fresh.has(img._live) || !img.isConnected) continue;
    const { v } = reels.get(img._live), c = canvasOf(img);
    if (!c) continue;
    const side = Math.min(v.videoWidth, v.videoHeight);
    img._pen.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, c.width, c.height);
  }
  if (live) raf = requestAnimationFrame(draw);
}

function watch(img) {
  if (img._watched || img.closest(SKIP) || !motionOf(img)) return;
  img._watched = true; io.observe(img);
}
function scan(root) {
  if (root.nodeType !== 1) return;
  if (root.tagName === 'IMG') watch(root); else for (const img of root.getElementsByTagName('img')) watch(img);
}

export function startLiveCovers() {
  const learn = () => { bySrc = new Map([...cat.available(), ...cat.upcoming()].filter((v) => v.motion).map((v) => [new URL(v.cover, location.href).href, live(v.motion)])); scan(document.body); plan(); };
  learn(); on('catalog', learn);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(scan);
      else if (m.target.tagName === 'IMG') { watch(m.target); plan(); } // la mini-barre change de morceau sans changer d'image
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'data-live'] });
  new MutationObserver(plan).observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
  for (const p of document.querySelectorAll('.player')) new MutationObserver(plan).observe(p, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', plan); calm.addEventListener?.('change', plan);
}

/** Version légère (540 px, sans son) des pochettes animées des volumes ; les autres vidéos sont lues telles quelles. */
function live(motion) {
  const n = /pochette-animee-(0[1-8])\.mp4$/.exec(motion);
  return n ? new URL('../../covers/apercu-' + n[1] + '.mp4', import.meta.url).href : new URL(motion, location.href).href;
}

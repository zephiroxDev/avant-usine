// 26.5.2 : « Mon année » en vidéo. Récit plein écran au format 9:16, généré en direct avec les chiffres du membre
// (moteur statistics-engine-17v01 de l'ancien site, comme la page Mon année). Quatre styles, tirés au hasard pour
// chaque membre et chaque année (toujours le même pour un même membre et une même année). Fond sonore : le morceau
// n°1 du membre. Se termine sur la page Mon année.
import { h, fr } from '../core/dom.js?v=202612272300';
import { rpc } from '../core/api.js?v=202612272300';
import { account } from '../core/account.js?v=202612272300';
import * as cat from '../core/catalog.js?v=202612272300';
import * as player from '../core/player.js?v=202612272300';

export const STYLES = [
  { id: 'vinyle', name: 'Vinyle' },
  { id: 'neon', name: 'Néon' },
  { id: 'cassette', name: 'Cassette' },
  { id: 'nuit', name: 'Nuit étoilée' },
];
const RARITIES = ['Minimal', 'Basique', 'Typique', 'Commun', 'Atypique', 'Rare', 'Très rare', 'Précieux', 'Extrêmement rare', 'Rarissime', 'Exotique', 'Extraordinairement rare'];
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const PERIODS = { matin: ['du matin', 'Tu commences la journée avec JuL.'], 'après-midi': ['de l’après-midi', 'L’après-midi, c’est JuL dans les oreilles.'], soirée: ['du soir', 'Tes soirées ont le son de l’usine.'], nuit: ['de la nuit', 'Un vrai oiseau de nuit.'] };

/** Style de l'année : même membre + même année = même style ; il change d'une année à l'autre. */
export function styleFor(uid, year) {
  let x = 2166136261;
  for (const c of String(uid) + ':' + year) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); }
  return STYLES[(x >>> 0) % STYLES.length].id;
}
const seenKey = (uid, year) => 'au26-wrapped-seen-' + uid + '-' + year;
export const wasSeen = (uid, year) => { try { return localStorage.getItem(seenKey(uid, year)) === '1'; } catch { return false; } };

let enginePromise = null;
function loadEngine() {
  const add = (src) => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.append(s); });
  enginePromise ||= (async () => {
    if (!window.AU_SUMMARY_RULES) await add('../summary-rules-17v01.js');
    if (!window.AU_STATS_ENGINE) await add('../statistics-engine-17v01.js');
    return window.AU_STATS_ENGINE;
  })();
  enginePromise.catch(() => { enginePromise = null; });
  return enginePromise;
}

const nf = (n) => Math.round(Number(n) || 0).toLocaleString('fr-FR');
const pct = (x) => Math.round(Number(x) || 0) + ' %';
function hm(seconds) {
  const s = Math.round(Number(seconds) || 0), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60);
  return hh ? hh + ' h ' + String(mm).padStart(2, '0') : mm + ' min';
}
const titleOf = (key) => cat.track(key)?.title || 'Morceau ' + key;
const coverOf = (key) => cat.track(key)?.volume?.cover || '';
const volCover = (n) => cat.volume(n)?.cover || '';
const plural = (n, one, many) => (Math.round(n) > 1 ? many : one);

/** Données de l'année → liste d'écrans. */
async function collect(year) {
  const engine = await loadEngine();
  // Bornes de l'année à l'heure de Paris, comme le serveur : avec l'heure de l'appareil, il refusait l'année 2026 à l'est de Paris (La Réunion, Mayotte…).
  const { start, end } = window.AU_SUMMARY_RULES.annualPeriod(year);
  const facts = await rpc('au_stats_view_17v01', { p: { start, end, kind: 'annual' } });
  const r = engine.calculate(facts, facts.previous || null);
  const trophies = (facts.trophies || []).filter((t) => Number(t.year) === year && (t.earned || Number(t.progress) >= 1));
  return { r, v: r.values || {}, trophies };
}

function slidesOf({ r, v, trophies }, year, name) {
  const S = [];
  const total = Number(v['a-1'] || r.total || 0);
  const minutes = Math.round(total / 60);
  S.push({ id: 'intro', dur: 5200, build: () => [
    h('p.wr-kicker.wr-a1', { text: 'Avant l’usine' }),
    h('h1.wr-year.wr-a2', { text: String(year) }),
    h('p.wr-lead.wr-a3', { text: name ? 'C’était ton année, ' + name + '.' : 'C’était ton année.' }),
    h('p.wr-small.wr-a4', { text: 'Voici ce que tu as écouté.' })] });
  S.push({ id: 'time', dur: 6200, build: () => [
    h('p.wr-kicker.wr-a1', { text: 'Cette année, tu as écouté' }),
    h('p.wr-big.wr-a2', { dataset: { count: String(minutes) }, text: '0' }),
    h('p.wr-lead.wr-a3', { text: plural(minutes, 'minute', 'minutes') + ' de JuL' }),
    h('p.wr-small.wr-a4', { text: 'Soit ' + hm(total) + (v['f-1'] ? ', réparties sur ' + nf(v['f-1']) + ' ' + plural(v['f-1'], 'jour', 'jours') + '.' : '.') })] });
  if (v['b-1']) S.push({ id: 'plays', dur: 5600, build: () => [
    h('p.wr-kicker.wr-a1', { text: 'Tu as lancé' }),
    h('p.wr-big.wr-a2', { dataset: { count: String(v['b-1']) }, text: '0' }),
    h('p.wr-lead.wr-a3', { text: plural(v['b-1'], 'morceau', 'morceaux') }),
    v['b-2'] ? h('p.wr-small.wr-a4', { text: 'Dont ' + nf(v['b-2']) + ' ' + plural(v['b-2'], 'titre différent', 'titres différents') + ' sur les ' + nf(cat.trackCount()) + ' de la collection.' }) : null] });
  // Classement au temps d'écoute, comme la page Mon année ; nombre de lancements à côté.
  const plays = new Map((Array.isArray(r.songPlays) ? r.songPlays : []).map((x) => [String(x.key), Number(x.value) || 0]));
  const ranked = (Array.isArray(r.songTime) ? [...r.songTime] : []).filter((x) => x.value > 0).sort((a, b) => b.value - a.value)
    .map((x) => ({ key: String(x.key), secs: x.value, value: plays.get(String(x.key)) || 0 }));
  const top = ranked[0] || (v['b-9']?.key ? { key: v['b-9'].key, value: v['b-9'].value, secs: 0 } : null);
  if (top?.key) S.push({ id: 'top1', dur: 6400, build: () => [
    h('p.wr-kicker.wr-a1', { text: 'Ton morceau n°1' }),
    coverOf(top.key) ? h('div.wr-cover.wr-a2', h('img', { src: coverOf(top.key), alt: '' })) : null,
    h('h2.wr-title.wr-a3', { text: titleOf(top.key) }),
    h('p.wr-lead.wr-a4', { text: (top.secs ? hm(top.secs) + ' d’écoute' : '') + (top.secs && top.value ? ', ' : '') + (top.value ? 'lancé ' + nf(top.value) + ' fois' : '') + '.' })] });
  const five = ranked.length ? ranked.slice(0, 5) : (Array.isArray(v['b-13']) ? v['b-13'].slice(0, 5) : []);
  if (five.length > 1) S.push({ id: 'top5', dur: 7000, build: () => [
    h('p.wr-kicker.wr-a1', { text: 'Ton top ' + five.length }),
    h('ol.wr-list', five.map((x, i) => h('li.wr-a' + Math.min(6, i + 2),
      h('b', { text: String(i + 1) }),
      coverOf(x.key) ? h('img', { src: coverOf(x.key), alt: '' }) : h('span'),
      h('span.wr-li', h('span.wr-li-t', { text: titleOf(x.key) }), h('small', { text: x.secs ? hm(x.secs) + (x.value ? ' · ' + nf(x.value) + ' ' + plural(x.value, 'lancement', 'lancements') : '') : nf(x.value) + ' ' + plural(x.value, 'lancement', 'lancements') })))))] });
  const vol = v['c-1'];
  if (vol?.key) {
    const share = (Array.isArray(v['c-7']) ? v['c-7'] : []).find((x) => String(x.key) === String(vol.key))?.value;
    S.push({ id: 'volume', dur: 6000, build: () => [
      h('p.wr-kicker.wr-a1', { text: 'Ton volume préféré' }),
      volCover(vol.key) ? h('div.wr-cover.wr-disc.wr-a2', h('img', { src: volCover(vol.key), alt: '' })) : null,
      h('h2.wr-title.wr-a3', { text: 'Volume ' + vol.key }),
      h('p.wr-lead.wr-a4', { text: share != null ? pct(share) + ' de ton écoute' : hm(vol.value) + ' d’écoute' })] });
  }
  const hour = v['e-2'], period = v['e-5'], day = v['e-6'];
  if (hour?.key != null || period?.key) S.push({ id: 'habits', dur: 6000, build: () => [
    h('p.wr-kicker.wr-a1', { text: 'Ton moment JuL' }),
    hour?.key != null ? h('p.wr-big.wr-a2', { text: String(hour.key).padStart(2, '0') + ' h' }) : null,
    period?.key ? h('p.wr-lead.wr-a3', { text: PERIODS[period.key]?.[1] || '' }) : null,
    day?.key != null ? h('p.wr-small.wr-a4', { text: 'Et ton jour préféré : le ' + DAYS[Number(day.key)] + '.' }) : null] });
  if (v['f-4'] || v['d-1']) S.push({ id: 'streak', dur: 5800, build: () => [
    h('p.wr-kicker.wr-a1', { text: 'Ta plus longue série' }),
    h('p.wr-big.wr-a2', { dataset: { count: String(v['f-4'] || 0) }, text: '0' }),
    h('p.wr-lead.wr-a3', { text: plural(v['f-4'], 'jour', 'jours') + ' d’affilée' }),
    v['d-5']?.seconds ? h('p.wr-small.wr-a4', { text: 'Ta plus longue session : ' + hm(v['d-5'].seconds) + ', ' + nf(v['d-5'].tracks) + ' ' + plural(v['d-5'].tracks, 'morceau', 'morceaux') + ' d’un coup.' }) : null] });
  if (Number(v['k-1']) > 0) S.push({ id: 'blind', dur: 6000, build: () => [
    h('p.wr-kicker.wr-a1', { text: 'Au Blind Test' }),
    h('p.wr-big.wr-a2', { text: pct((Number(v['k-6']) || 0) * 100) }),
    h('p.wr-lead.wr-a3', { text: 'de bonnes réponses en ' + nf(v['k-1']) + ' ' + plural(v['k-1'], 'partie', 'parties') }),
    h('p.wr-small.wr-a4', { text: [v['k-11'] ? 'Meilleur score : ' + nf(v['k-11']) : '', v['k-13'] ? 'série de ' + nf(v['k-13']) + ' sans faute' : ''].filter(Boolean).join(' · ') || 'Bien joué !' })] });
  if (Number(v['i-1']) > 0) S.push({ id: 'contrib', dur: 5600, build: () => [
    h('p.wr-kicker.wr-a1', { text: 'Pour la communauté' }),
    h('p.wr-big.wr-a2', { dataset: { count: String(v['i-1']) }, text: '0' }),
    h('p.wr-lead.wr-a3', { text: plural(v['i-1'], 'contribution', 'contributions') }),
    Number(v['j-4']) > 0 ? h('p.wr-small.wr-a4', { text: 'Dont ' + nf(v['j-4']) + ' ' + plural(v['j-4'], 'morceau synchronisé', 'morceaux synchronisés') + '. Merci !' }) : h('p.wr-small.wr-a4', { text: 'Merci !' })] });
  if (trophies.length) {
    const best = [...trophies].sort((a, b) => b.level - a.level || RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity));
    const fam = new Map(); for (const t of best) if (!fam.has(t.family)) fam.set(t.family, t);
    const shown = [...fam.values()].slice(0, 3);
    S.push({ id: 'trophies', dur: 6600, build: () => [
      h('p.wr-kicker.wr-a1', { text: 'Tes trophées ' + year }),
      h('p.wr-big.wr-a2', { dataset: { count: String(trophies.length) }, text: '0' }),
      h('p.wr-lead.wr-a3', { text: plural(trophies.length, 'trophée atteint', 'trophées atteints') }),
      h('div.wr-badges', shown.map((t, i) => h('div.wr-badge.wr-a' + (i + 4), h('b', { text: t.rarity }), h('span', { text: t.name }), h('small', { text: nf(t.threshold) + ' ' + t.unit }))))] });
  }
  S.push({ id: 'recap', dur: 9000, recap: true, build: (ctx) => [
    h('div.wr-card.wr-a1',
      h('p.wr-kicker', { text: 'Mon année ' + year }),
      name ? h('p.wr-who', { text: name }) : null,
      top?.key ? h('div.wr-card-top', coverOf(top.key) ? h('img', { src: coverOf(top.key), alt: '' }) : null, h('div', h('small', { text: 'Morceau n°1' }), h('b', { text: titleOf(top.key) }))) : null,
      h('dl.wr-grid',
        h('div', h('dt', { text: 'Minutes' }), h('dd', { text: nf(minutes) })),
        h('div', h('dt', { text: 'Morceaux' }), h('dd', { text: nf(v['b-2'] || 0) })),
        h('div', h('dt', { text: 'Volume préféré' }), h('dd', { text: vol?.key ? 'Vol. ' + vol.key : '—' })),
        h('div', h('dt', { text: 'Série' }), h('dd', { text: nf(v['f-4'] || 0) + ' j' })),
        h('div', h('dt', { text: 'Heure préférée' }), h('dd', { text: hour?.key != null ? String(hour.key).padStart(2, '0') + ' h' : '—' })),
        h('div', h('dt', { text: 'Trophées' }), h('dd', { text: nf(trophies.length) })))),
    h('div.wr-actions.wr-a3',
      h('button.wr-btn.wr-main', { type: 'button', text: 'Voir Mon année', onclick: (e) => { e.stopPropagation(); ctx.finish(); } }),
      h('button.wr-btn', { type: 'button', text: 'Partager l’image', onclick: (e) => { e.stopPropagation(); ctx.share(); } }),
      h('button.wr-btn', { type: 'button', text: 'Revoir', onclick: (e) => { e.stopPropagation(); ctx.restart(); } }))] });
  return { slides: S, recap: { year, name, minutes, top, vol, v, trophies: trophies.length, hour } };
}

let open = null;

/** Lance la vidéo. year : année ; opts.style : forcer un style (essais) ; opts.auto : lancée toute seule. */
export async function playWrapped(year, opts = {}) {
  if (open) return;
  const me = account();
  if (!me) return;
  // Lancement automatique : chiffres préparés avant d'ouvrir quoi que ce soit. Sans écoute dans l'année, ou en cas de panne, rien ne s'affiche.
  let ready = null;
  if (opts.auto) {
    ready = await collect(year);
    if (!(Number(ready.v['a-1'] || ready.r.total || 0) >= 60)) return;
    if (open || document.querySelector('.sheet.open')) return;
  }
  const style = STYLES.some((s) => s.id === opts.style) ? opts.style : styleFor(me.id, year);
  const root = h('div.wr', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Mon année ' + year + ' en vidéo', dataset: { style } });
  const frame = h('div.wr-frame');
  const deco = h('div.wr-deco', { 'aria-hidden': 'true' });
  const bars = h('div.wr-bars');
  const stage = h('div.wr-stage', { 'aria-live': 'polite' });
  const close = h('button.wr-x', { type: 'button', 'aria-label': 'Fermer la vidéo', text: '✕' });
  const sound = h('button.wr-snd', { type: 'button', 'aria-label': 'Couper le son', text: '♪' });
  frame.append(deco, bars, h('div.wr-top', sound, close), stage);
  root.append(frame);
  decorate(deco, style);
  stage.append(h('div.wr-slide.on', h('div.wr-loading', h('div.spin', { role: 'status', 'aria-label': 'Préparation de ta vidéo' }))));
  document.body.append(root);
  document.documentElement.classList.add('wr-lock');
  requestAnimationFrame(() => root.classList.add('open'));
  open = root;

  const wasPlaying = player.isPlaying();
  if (wasPlaying) player.el.pause();
  const music = new Audio();
  music.preload = 'auto';
  let muted = false, fadeT = 0;
  let hidPause = false; // mise en pause par le passage à une autre appli : on reprend au retour

  let i = -1, t0 = 0, elapsed = 0, paused = true, raf = 0, holdT = 0, started = false;
  // 27.1 : ✕ et Échap marchent aussi pendant la préparation.
  close.onclick = () => end(false);
  document.addEventListener('keydown', onKey, true);
  let data;
  try { data = slidesOf(ready || await collect(year), year, me.name); if (open !== root) return; }
  catch (e) { if (open !== root) return; stage.replaceChildren(h('div.wr-slide.on', h('p.wr-lead', { text: e.message || 'Impossible de préparer ta vidéo pour le moment.' }), h('button.wr-btn.wr-main', { type: 'button', text: 'Fermer', onclick: () => end(false) }))); return; }
  const { slides, recap } = data;
  if (!recap.minutes) {
    stage.replaceChildren(h('div.wr-slide.on', h('p.wr-lead', { text: 'Pas encore assez d’écoute en ' + year + ' pour faire ta vidéo.' }), h('button.wr-btn.wr-main', { type: 'button', text: 'Fermer', onclick: () => end(false) })));
    return;
  }
  const topTrack = recap.top?.key ? cat.track(recap.top.key) : null;
  if (topTrack?.src) music.src = topTrack.src;

  bars.replaceChildren(...slides.map(() => h('i', h('b'))));

  // Écran de départ : le toucher sert aussi d'autorisation pour le son (navigateurs et téléphones).
  stage.replaceChildren(h('div.wr-slide.on.wr-start',
    h('p.wr-kicker.wr-a1', { text: opts.auto ? 'Ton résumé est arrivé' : 'Mon année en vidéo' }),
    h('h1.wr-year.wr-a2', { text: String(year) }),
    h('button.wr-btn.wr-main.wr-a3', { type: 'button', text: 'Appuie pour commencer', onclick: (e) => { e.stopPropagation(); begin(); } }),
    h('p.wr-small.wr-a4', { text: topTrack ? 'Avec le son : ' + topTrack.title : 'Touche à droite pour avancer, à gauche pour revenir.' })));

  function begin() {
    if (started) return;
    started = true;
    try { localStorage.setItem(seenKey(me.id, year), '1'); } catch { /* stockage indisponible */ }
    if (music.src) {
      music.volume = 0;
      const startAt = () => { try { if (music.duration > 60) music.currentTime = music.duration * 0.3; } catch { /* */ } };
      if (music.readyState >= 1) startAt(); else music.addEventListener('loadedmetadata', startAt, { once: true });
      music.play().then(() => fade(0.55, 1800)).catch(() => {});
    }
    go(0);
  }
  function fade(to, ms) {
    cancelAnimationFrame(fadeT);
    const from = music.volume, s = performance.now();
    const step = (now) => { const k = Math.min(1, (now - s) / ms); music.volume = muted ? 0 : from + (to - from) * k; if (k < 1) fadeT = requestAnimationFrame(step); };
    fadeT = requestAnimationFrame(step);
  }
  const ctx = { finish: () => end(true), share: () => { pause(true); shareImage(recap, style).catch(() => {}).finally(() => { if (open === root) pause(false); }); }, restart: () => go(0) };

  function go(n) {
    if (n < 0) n = 0;
    if (n >= slides.length) { end(true); return; }
    i = n; elapsed = 0; t0 = performance.now(); paused = false; root.classList.remove('paused');
    const s = slides[i];
    const el = h('div.wr-slide', { dataset: { id: s.id } }, s.build(ctx));
    stage.replaceChildren(el);
    root.dataset.slide = s.id;
    requestAnimationFrame(() => el.classList.add('on'));
    countUp(el);
    [...bars.children].forEach((b, k) => { b.firstChild.style.width = k < i ? '100%' : '0%'; });
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    if (!open) return;
    if (!paused) {
      const s = slides[i];
      const p = Math.min(1, (elapsed + now - t0) / s.dur);
      bars.children[i].firstChild.style.width = p * 100 + '%';
      if (p >= 1) { if (s.recap) { end(true); return; } go(i + 1); return; }
    }
    raf = requestAnimationFrame(tick);
  }
  function pause(on) {
    if (!started || i < 0) return;
    if (on && !paused) { elapsed += performance.now() - t0; paused = true; root.classList.add('paused'); }
    else if (!on && paused) { t0 = performance.now(); paused = false; root.classList.remove('paused'); }
  }

  // Toucher à gauche = écran précédent, à droite = suivant ; appui long = pause.
  let down = 0, longPress = false;
  frame.addEventListener('pointerdown', (e) => {
    if (!started || e.target.closest('button')) return;
    down = performance.now(); longPress = false;
    holdT = setTimeout(() => { longPress = true; pause(true); }, 280);
  });
  frame.addEventListener('pointerup', (e) => {
    if (!started || e.target.closest('button') || !down) return;
    clearTimeout(holdT); down = 0;
    if (longPress) { pause(false); return; }
    const r = frame.getBoundingClientRect();
    if (e.clientX - r.left < r.width * 0.32) go(i - 1); else go(i + 1);
  });
  frame.addEventListener('pointercancel', () => { clearTimeout(holdT); if (longPress) pause(false); down = 0; });
  frame.addEventListener('contextmenu', (e) => e.preventDefault());
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); end(false); }
    else if (!started && (e.key === 'Enter' || e.key === ' ')) { if (e.target.closest?.('button') && !e.target.closest('.wr-start')) return; e.preventDefault(); if (stage.querySelector('.wr-start')) begin(); }
    else if (started && e.key === 'ArrowRight') go(i + 1);
    else if (started && e.key === 'ArrowLeft') go(i - 1);
    else if (started && e.key === ' ') { e.preventDefault(); pause(!paused); }
  }
  function onHide() {
    if (document.hidden) { if (started && !paused) { hidPause = true; pause(true); } music.pause(); }
    else if (started) { if (hidPause) { hidPause = false; pause(false); } if (music.src) music.play().catch(() => {}); }
  }
  document.addEventListener('visibilitychange', onHide);
  sound.onclick = () => { muted = !muted; music.volume = muted ? 0 : 0.55; sound.classList.toggle('off', muted); sound.setAttribute('aria-label', muted ? 'Remettre le son' : 'Couper le son'); };

  function end(toPage) {
    if (!open) return;
    open = null;
    // Vidéo automatique fermée sans être lancée : elle ne revient pas à chaque visite (le bouton de Mon année reste).
    if (opts.auto) { try { localStorage.setItem(seenKey(me.id, year), '1'); } catch { /* stockage indisponible */ } }
    cancelAnimationFrame(raf); clearTimeout(holdT);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', onHide);
    fade(0, 600);
    setTimeout(() => { music.pause(); music.removeAttribute('src'); }, 650);
    root.classList.remove('open');
    document.documentElement.classList.remove('wr-lock');
    setTimeout(() => root.remove(), 380);
    if (wasPlaying) setTimeout(() => player.el.play().catch(() => {}), 700); // la musique coupée par la vidéo reprend
    if (toPage) {
      if (location.hash.startsWith('#/ma-musique/mon-annee')) window.dispatchEvent(new CustomEvent('au26-wrapped-done', { detail: { year } }));
      else location.hash = '#/ma-musique/mon-annee?annee=' + year; // l'année de la vidéo, pas la nouvelle qui repart à zéro
    }
  }
}

/** Compteurs qui défilent jusqu'au chiffre final. */
function countUp(el) {
  for (const n of el.querySelectorAll('[data-count]')) {
    const to = Number(n.dataset.count) || 0, s = performance.now() + 350, d = 1400;
    const step = (now) => {
      const k = Math.max(0, Math.min(1, (now - s) / d));
      n.textContent = fr(Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString('fr-FR'));
      if (k < 1 && n.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

/** Décor propre à chaque style (disque, grille néon, bandes rétro, étoiles). */
function decorate(deco, style) {
  if (style === 'vinyle') deco.append(h('div.wr-vinyl', h('i')));
  if (style === 'neon') deco.append(h('div.wr-grid-floor'), h('div.wr-sun'));
  if (style === 'cassette') deco.append(h('div.wr-stripes', h('i'), h('i'), h('i'), h('i')));
  if (style === 'nuit') {
    const sky = h('div.wr-stars');
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 70; k++) sky.append(h('i', { style: { left: rnd() * 100 + '%', top: rnd() * 100 + '%', animationDelay: (rnd() * 4).toFixed(2) + 's', width: (1 + rnd() * 2.2).toFixed(1) + 'px' } }));
    deco.append(sky, h('div.wr-moon'));
  }
}

/* ---------- Image à partager (1080 × 1920) ---------- */
const THEMES = {
  vinyle: { bg: ['#2a1420', '#120a0e'], ink: '#fff6ef', soft: '#e8cfd6', accent: '#e5483b', font: 'Fraunces' },
  neon: { bg: ['#140726', '#05040a'], ink: '#ffffff', soft: '#9ef6ff', accent: '#ff3fa4', font: 'Figtree' },
  cassette: { bg: ['#f6e7c8', '#ecd3a5'], ink: '#2b1a10', soft: '#6b4a32', accent: '#d9531e', font: 'Fraunces' },
  nuit: { bg: ['#1c2a5e', '#070b1f'], ink: '#f5f1e6', soft: '#c9d3ff', accent: '#f5c76b', font: 'Fraunces' },
};
async function shareImage(rc, style) {
  const T = THEMES[style] || THEMES.vinyle;
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  const g = c.getContext('2d');
  try { await document.fonts.load('700 80px ' + T.font); await document.fonts.load('600 40px Inter'); } catch { /* polices du système */ }
  const grad = g.createLinearGradient(0, 0, 0, 1920); grad.addColorStop(0, T.bg[0]); grad.addColorStop(1, T.bg[1]);
  g.fillStyle = grad; g.fillRect(0, 0, 1080, 1920);
  const img = (src) => new Promise((ok) => { if (!src) return ok(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  g.textAlign = 'center'; g.fillStyle = T.soft; g.font = '600 40px Inter, sans-serif';
  g.fillText('AVANT L’USINE · MON ANNÉE', 540, 170);
  g.fillStyle = T.accent; g.font = '700 220px ' + T.font + ', serif'; g.fillText(String(rc.year), 540, 400);
  if (rc.name) { g.fillStyle = T.ink; g.font = '600 56px Inter, sans-serif'; g.fillText(rc.name, 540, 490); }
  const cover = await img(rc.top?.key ? cat.track(rc.top.key)?.volume?.cover : '');
  if (cover) { g.save(); roundRect(g, 340, 560, 400, 400, 36); g.clip(); g.drawImage(cover, 340, 560, 400, 400); g.restore(); }
  g.fillStyle = T.soft; g.font = '600 38px Inter, sans-serif'; g.fillText('Morceau n°1', 540, 1030);
  g.fillStyle = T.ink; g.font = '700 70px ' + T.font + ', serif'; g.fillText(fit(g, rc.top?.key ? titleOf(rc.top.key) : '—', 920), 540, 1115);
  const cells = [['Minutes', nf(rc.minutes)], ['Morceaux', nf(rc.v['b-2'] || 0)], ['Volume préféré', rc.vol?.key ? 'Vol. ' + rc.vol.key : '—'], ['Série', nf(rc.v['f-4'] || 0) + ' j'], ['Heure préférée', rc.hour?.key != null ? String(rc.hour.key).padStart(2, '0') + ' h' : '—'], ['Trophées', nf(rc.trophies)]];
  cells.forEach(([k, val], n) => {
    const x = n % 2 ? 790 : 290, y = 1270 + Math.floor(n / 2) * 190;
    g.fillStyle = T.soft; g.font = '600 34px Inter, sans-serif'; g.fillText(k, x, y);
    g.fillStyle = T.ink; g.font = '700 76px ' + T.font + ', serif'; g.fillText(val, x, y + 82);
  });
  g.fillStyle = T.soft; g.font = '500 34px Inter, sans-serif'; g.fillText('zephiroxdev.github.io/avant-usine', 540, 1850);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
  const file = new File([blob], 'mon-annee-' + rc.year + '.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Mon année ' + rc.year }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  // Appli Android : pas de téléchargement direct, on montre l'image à garder par un appui long.
  if (document.documentElement.dataset.auApp === 'android') {
    const url = URL.createObjectURL(blob);
    const view = h('div.wr-shot', { onclick: (e) => { if (e.target === view) { view.remove(); URL.revokeObjectURL(url); } } },
      h('img', { src: url, alt: 'Image de ton année ' + rc.year }), h('p', { text: 'Appuie longuement sur l’image pour l’enregistrer.' }),
      h('button.wr-btn.wr-main', { type: 'button', text: 'Fermer', onclick: () => { view.remove(); URL.revokeObjectURL(url); } }));
    (open || document.body).append(view);
    return;
  }
  const a = h('a', { href: URL.createObjectURL(blob), download: file.name });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
function roundRect(g, x, y, w, hh, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fit(g, text, max) { let s = String(text); while (g.measureText(s).width > max && s.length > 4) s = s.slice(0, -2).trimEnd() + '…'; return s.replace(/……$/, '…'); }

/* ---------- Lancement automatique à la sortie du résumé annuel ---------- */
let checked = false;
export async function autoWrapped() {
  const me = account();
  if (!me || checked) return;
  checked = true;
  try {
    const r = await rpc('au_summary_access_17v01', { p: { action: 'mine' } });
    const annual = (r?.summaries || []).filter((s) => s.kind === 'annual').sort((a, b) => b.year - a.year)[0];
    if (!annual || wasSeen(me.id, annual.year)) return;
    // Le résumé de l'année Y sort le 1er janvier : on ne relance plus une vieille année au bout de 2 mois.
    if (Date.now() - new Date(annual.year + 1, 0, 1).getTime() > 60 * 86400000) return;
    await playWrapped(Number(annual.year), { auto: true });
  } catch { /* pas de résumé : rien à montrer */ }
}

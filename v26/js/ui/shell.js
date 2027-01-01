// En-tête, onglets, mini-lecteur et lecteur plein écran.
import { SIGN, spoken } from '../core/passages.js?v=202701012300';
import { openPassage } from './passage.js?v=202701012300';
import { h, icon, clock } from '../core/dom.js?v=202701012300';
import { on } from '../core/bus.js?v=202701012300';
import * as player from '../core/player.js?v=202701012300';
import { getLyrics, locate, lineLetters, gapsOf, backSpan, backWindow } from '../core/lyrics.js?v=202701012300';
import { makeGap } from './gap-count.js?v=202701012300';
import { credits } from '../core/credits.js?v=202701012300';
import { go } from '../router.js?v=202701012300';
import { favButton, addToPlaylist, markCurrent } from './track.js?v=202701012300';
import { toast } from './overlay.js?v=202701012300';
import { account } from '../core/account.js?v=202701012300';
import { buildFooter } from './footer.js?v=202701012300';

const TABS = [
  ['accueil', 'Accueil', '/', 'home'],
  ['volumes', 'Volumes', '/volumes', 'disc'],
  ['officiel', 'Officiel', '/albums', 'sleeve'],
  ['recherche', 'Recherche', '/recherche', 'search'],
  ['musique', 'Ma musique', '/ma-musique', 'library'],
  ['communaute', 'Communauté', '/communaute', 'people'],
];

export function buildShell(app) {
  const navLinks = TABS.filter(([id]) => id !== 'recherche').map(([id, label, href]) => h('a', { href: '#' + href, dataset: { tab: id }, text: label }));
  const avatar = h('a.avatar', { href: '#/compte', 'aria-label': 'Mon compte', title: 'Mon compte' }, icon('user'));
  // Easter egg (phrase cachée du Guide) : 7 appuis rapides sur « Mon compte » ouvrent la candidature de modérateur.
  let taps = 0; let tapTimer = 0;
  avatar.addEventListener('click', (e) => {
    e.preventDefault();
    clearTimeout(tapTimer);
    taps++;
    if (taps === 7) { taps = 0; import('./apply.js?v=202701012300').then((m) => m.openApplication()); return; }
    tapTimer = setTimeout(() => { taps = 0; go('/compte'); }, 600);
  });
  /** 27.0 : la loupe se déplie en champ ; Entrée cherche, Échap ou un clic ailleurs la replie. */
  const searchBox = () => {
    const input = h('input', { type: 'search', placeholder: 'Rechercher un morceau', 'aria-label': 'Rechercher un morceau', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', tabindex: '-1' });
    const fold = (open) => { box.classList.toggle('open', open); input.tabIndex = open ? 0 : -1; if (open) input.focus(); else input.value = ''; };
    const box = h('form.searchbox', { role: 'search', onsubmit: (e) => { e.preventDefault(); const q = input.value.trim(); if (!box.classList.contains('open')) { fold(true); return; } fold(false); input.blur(); go('/recherche' + (q ? '?q=' + encodeURIComponent(q) : '')); } },
      h('button', { type: 'submit', 'aria-label': 'Rechercher' }, icon('search')), input);
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { fold(false); box.querySelector('button').focus(); } });
    box.addEventListener('focusout', (e) => { if (!box.contains(e.relatedTarget) && !input.value.trim()) fold(false); });
    return box;
  };
  const top = h('header.top', h('div.wrap',
    h('a.brand', { href: '#/', 'aria-label': 'Avant l’usine, accueil' }, 'Avant l’', h('b', 'usine')),
    h('nav.nav', { 'aria-label': 'Navigation principale' }, navLinks),
    h('div.top-end',
      searchBox(),
      avatar)));
  const tabs = h('nav.tabs', { 'aria-label': 'Onglets' }, TABS.map(([id, label, href, ic]) => h('a', { href: '#' + href, dataset: { tab: id } }, icon(ic), h('span', { text: id === 'musique' ? 'Musique' : label }))));
  const outlet = h('div.outlet');
  const mini = buildMini();
  const full = buildPlayer();
  app.replaceChildren(top, outlet, buildFooter(), mini.el, tabs, full.el);
  app.dataset.player = 'off';

  on('route', ({ detail }) => {
    for (const a of [...navLinks, ...tabs.children]) {
      if (a.dataset.tab === detail.tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
    full.close(false);
  });
  on('account', () => {
    const u = account();
    avatar.replaceChildren(u ? (u.avatar ? h('img', { src: u.avatar, alt: '' }) : h('span', { text: (u.name || '?').slice(0, 1).toUpperCase() })) : icon('user'));
    avatar.setAttribute('aria-label', u ? 'Mon compte (' + (u.name || 'connecté') + ')' : 'Mon compte, se connecter');
  });
  on('player', ({ detail }) => {
    if (detail.type === 'track') { app.dataset.player = 'on'; markCurrent(outlet); }
    if (detail.type === 'blocked') toast('Appuie sur lecture pour démarrer le son.');
    if (detail.type === 'error') toast('Ce morceau ne se charge pas pour le moment. Réessaie ou passe au suivant.');
  });
  return { outlet, openPlayer: full.open };

  function buildMini() {
    const cover = h('img', { alt: '', width: '52', height: '52' });
    const title = h('span.trk-title');
    const sub = h('span.trk-sub');
    const playBtn = h('button.icon-btn.play', { type: 'button', 'aria-label': 'Lecture', onclick: player.toggle }, icon('play'));
    const bar = h('i');
    const el = h('section.mini', { 'aria-label': 'Lecteur', hidden: true },
      h('button.mini-open', { type: 'button', 'aria-label': 'Ouvrir le lecteur', onclick: () => full.open() }, cover, h('span.trk-main', title, sub)),
      h('div.mini-ctrl',
        h('button.icon-btn.side', { type: 'button', 'aria-label': 'Morceau précédent', onclick: player.prev }, icon('prev')),
        playBtn,
        h('button.icon-btn.side', { type: 'button', 'aria-label': 'Morceau suivant', onclick: player.next }, icon('next'))),
      h('div.mini-bar', bar));
    const liveLocal = (t) => { const m = t.local && t.volume.motion; if (m) cover.dataset.live = m; else delete cover.dataset.live; }; // musique importée animée
    const paintTrack = () => {
      const t = player.current();
      el.hidden = !t;
      if (!t) return;
      cover.src = t.volume.cover;
      liveLocal(t);
      title.textContent = t.title;
      sub.replaceChildren(t.feat ? credits(t, { after: ' · ' + t.volume.label }) : t.volume.label);
    };
    const paintState = () => {
      const playing = player.isPlaying();
      playBtn.replaceChildren(icon(playing ? 'pause' : 'play'));
      playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Lecture');
    };
    on('player', ({ detail }) => { if (detail.type === 'track') paintTrack(); paintState(); });
    const refreshLocal = () => { const t = player.current(); if (t?.local) { cover.src = t.volume.cover; liveLocal(t); } };
    on('local-cover', refreshLocal); // grande pochette d'une musique importée, lue à la demande
    on('local', refreshLocal); // pochette changée : l'objet du morceau en cours lit l'état à jour
    on('time', () => { const a = player.el; bar.style.width = a.duration ? (a.currentTime / a.duration) * 100 + '%' : '0'; });
    paintTrack(); paintState();
    return { el, paintTrack };
  }

  function buildPlayer() {
    let view = 'cover';
    let lyricData = null;
    let lyricKey = '';
    let lyricTurn = 0;
    let lineEls = [];
    let active = -1;
    let follow = true;
    let raf = 0;
    let gaps = [];        // 26.3 : longs silences de ce morceau ({ after, from, to, ui })
    let focusEl = null;   // élément suivi par le défilement (phrase en cours ou silence en cours)
    let activeKey = '';
    let refollow = 0;     // reprise du suivi automatique après un défilement à la main
    let backs = [];       // 27.0 : phrases avec chœurs : { b, el, n, span, on, extra }
    let hushed = false;   // 27.0 : pause marquée dans l'Atelier en cours (paroles grises)
    let over = false;     // 27.0 : paroles terminées (elles s'effacent, il reste le fond)

    const close = h('button.icon-btn', { type: 'button', 'aria-label': 'Fermer le lecteur', onclick: () => api.close() }, icon('down'));
    const viewBtns = [['cover', 'Pochette'], ['lyrics', 'Paroles'], ['queue', 'File']].map(([id, label]) =>
      h('button.chip', { type: 'button', role: 'tab', dataset: { view: id }, text: label, onclick: () => setView(id) }));
    const coverImg = h('img', { alt: '' });
    const idTitle = h('h2');
    const idSub = h('p');
    const songLink = h('a', { href: '#/', text: 'Voir la page du morceau' });
    const coverVid = h('video', { muted: true, loop: true, playsinline: true, 'aria-hidden': 'true', hidden: true });
    coverVid.muted = true; coverVid.playsInline = true;
    const coverView = h('div.p-cover', coverImg, coverVid, h('div.p-id', idTitle, idSub, h('p', songLink)));
    const lyricsList = h('div.p-lyrics', { role: 'list' });
    const lyricsNote = h('p.ly-note');
    const lyricsView = h('div.p-words', { style: { display: 'grid', gridTemplateRows: 'minmax(0,1fr) auto', minHeight: '0', position: 'relative' } }, lyricsList, lyricsNote);
    // 27.0 : paroles terminées, il ne reste que l'instru → passer directement au morceau suivant.
    const nextTitle = h('strong');
    const nextBtn = h('button.p-nextup', { type: 'button', tabindex: '-1', onclick: () => { if (over) player.next(); } }, h('span', h('small', { text: 'Morceau suivant' }), nextTitle), icon('next'));
    lyricsView.append(nextBtn);
    const queueView = h('div.p-queue');
    const body = h('div.player-body', coverView, lyricsView, queueView);

    const seek = h('input.seek', { type: 'range', min: '0', max: '1000', value: '0', step: '1', 'aria-label': 'Position dans le morceau' });
    const tNow = h('span', { text: '0:00' });
    const tEnd = h('span', { text: '0:00' });
    let seeking = false;
    seek.addEventListener('input', () => { seeking = true; const a = player.el; tNow.textContent = clock((seek.value / 1000) * (a.duration || 0)); paintSeek(); });
    seek.addEventListener('change', () => { const a = player.el; player.seek((seek.value / 1000) * (a.duration || 0)); seeking = false; });
    const playBtn = h('button.icon-btn.play', { type: 'button', onclick: player.toggle });
    const shuffleBtn = h('button.icon-btn', { type: 'button', 'aria-label': 'Lecture aléatoire', onclick: () => { player.setShuffle(!player.state().shuffle); } }, icon('shuffle'));
    const repeatBtn = h('button.icon-btn', { type: 'button', onclick: () => { const r = player.cycleRepeat(); toast(r === 'off' ? 'Répétition désactivée.' : r === 'all' ? 'Répétition de la liste.' : 'Répétition du morceau.'); } }, icon('repeat'));
    const actions = h('div.p-actions');
    const foot = h('div.p-foot',
      h('div.p-time', tNow, seek, tEnd),
      h('div.p-ctrl', shuffleBtn,
        h('button.icon-btn', { type: 'button', 'aria-label': 'Morceau précédent', onclick: player.prev }, icon('prev')),
        playBtn,
        h('button.icon-btn', { type: 'button', 'aria-label': 'Morceau suivant', onclick: player.next }, icon('next')),
        repeatBtn),
      actions);
    // 26.3 : fond des paroles comme la vidéo de référence (pochette très floutée qui bouge doucement, voile prune).
    const bgA = h('img', { alt: '' }), bgB = h('img', { alt: '' });
    const bg = h('div.p-bg', { 'aria-hidden': 'true' }, bgA, bgB);
    const el = h('section.player', { 'aria-label': 'Lecteur plein écran', 'aria-hidden': 'true', inert: true },
      bg,
      h('div.player-top', close, h('div.tablist', { role: 'tablist', 'aria-label': 'Affichage du lecteur' }, viewBtns), h('span')),
      body, foot);

    // Défilement à la main : on arrête de suivre et on retire le flou pour pouvoir tout lire.
    // 26.3 : le suivi reprend tout seul 4 s après le dernier défilement à la main.
    const stopFollow = () => {
      if (follow) { follow = false; paintBlur(); }
      clearTimeout(refollow);
      refollow = setTimeout(() => { follow = true; if (focusEl) lyricsList.scrollTo({ top: focusEl.offsetTop - lyricsList.clientHeight * 0.36, behavior: 'smooth' }); }, 4000);
    };
    lyricsList.addEventListener('wheel', stopFollow, { passive: true });
    lyricsList.addEventListener('touchmove', stopFollow, { passive: true });

    // Paroles seules : après 5 s sans action sur l'écran Paroles, l'interface s'efface doucement.
    // Le premier toucher la fait revenir sans rien déclencher d'autre.
    // Sur PC la zone des paroles grandit quand l'interface s'efface : on recentre la phrase en cours.
    const recenterSoon = () => setTimeout(() => { if (follow && focusEl) lyricsList.scrollTo({ top: focusEl.offsetTop - lyricsList.clientHeight * 0.36, behavior: 'smooth' }); }, 1250);
    let idleTimer = 0;
    let swallow = false;
    const armIdle = () => {
      clearTimeout(idleTimer);
      if (el.classList.contains('open') && view === 'lyrics') idleTimer = setTimeout(() => { el.classList.add('idle'); recenterSoon(); }, 5000);
    };
    const wake = (e) => {
      if (el.classList.contains('idle')) {
        el.classList.remove('idle'); recenterSoon();
        if (e.type === 'pointerdown' && !nextBtn.contains(e.target)) { swallow = true; setTimeout(() => { swallow = false; }, 700); }
      }
      armIdle();
    };
    for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) el.addEventListener(type, wake, { capture: true, passive: true });
    el.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);

    function setView(v) {
      view = v;
      el.dataset.view = v;
      paintMotion();
      coverView.hidden = v !== 'cover';
      lyricsView.hidden = v !== 'lyrics';
      queueView.hidden = v !== 'queue';
      for (const b of viewBtns) b.setAttribute('aria-selected', String(b.dataset.view === v));
      if (v === 'lyrics') { follow = true; loadLyrics(); paintBlur(); }
      if (v === 'queue') paintQueue();
      el.classList.remove('idle');
      armIdle();
      loop();
    }

    function paintSeek() { seek.style.setProperty('--p', (seek.value / 10) + '%'); }

    // Pochette animée (volumes et musiques importées) : vidéo en boucle, sans son, à la place de l'image. Lue seulement quand on la voit.
    function paintMotion() {
      const t = player.current(), root = document.documentElement;
      const motion = t && t.volume.motion && root.dataset.motion !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData ? t.volume.motion : '';
      if (!motion) { coverVid.hidden = true; coverImg.hidden = false; if (coverVid.getAttribute('src')) { coverVid.removeAttribute('src'); coverVid.load(); } return; }
      if (!el.classList.contains('open') || view !== 'cover') { coverVid.pause(); return; }
      if (coverVid.getAttribute('src') !== motion) { coverVid.poster = t.volume.cover; coverVid.src = motion; }
      coverVid.hidden = false; coverImg.hidden = true;
      coverVid.play().catch(() => {});
    }
    coverVid.addEventListener('error', () => { if (coverVid.getAttribute('src')) { coverVid.hidden = true; coverImg.hidden = false; } });

    function paintTrack() {
      const t = player.current();
      if (!t) return;
      // Musique importée (26.1) : grande pochette et pochette animée lues seulement pour le morceau en cours.
      if (t.local && t.loadCovers && !t._coversAsked) { t._coversAsked = true; t.loadCovers({ motion: true }).then(() => { if (player.current() === t) paintTrack(); }).catch(() => {}); }
      coverImg.src = t.volume.cover;
      if (bgA.getAttribute('src') !== t.volume.cover) { bgA.src = t.volume.cover; bgB.src = t.volume.cover; }
      idTitle.textContent = t.title;
      paintMotion();
      if (t.local) {
        // Musique importée : pas de page publique, de favori serveur ni de partage.
        idSub.textContent = [t.artist, t.volume.title].filter(Boolean).join(' · ');
        songLink.href = '#/ma-musique/sur-cet-appareil';
        songLink.textContent = 'Voir mes musiques importées';
        actions.replaceChildren(toVolume(t), h('button.btn.btn-line.btn-sm', { type: 'button', onclick: () => { api.close(false); import('../pages/community/studio.js?v=202701012300').then((m) => m.openStudio(t.key)); } }, icon('lyrics'), h('span', { text: 'Synchroniser dans l’Atelier' })));
        if (view === 'lyrics') loadLyrics();
        if (view === 'queue') paintQueue();
        return;
      }
      songLink.textContent = 'Voir la page du morceau';
      idSub.replaceChildren(t.feat ? credits(t, { after: ' · ' + t.volume.title }) : t.artist + ' · ' + t.volume.title);
      songLink.href = '#/morceau/' + t.key;
      actions.replaceChildren(
        favButton(t),
        h('button.icon-btn', { type: 'button', 'aria-label': 'Ajouter à une playlist', onclick: () => addToPlaylist(t) }, icon('plus')),
        h('button.icon-btn', { type: 'button', 'aria-label': 'Partager', onclick: () => go('/morceau/' + t.key + '?partager=1') }, icon('share')),
        toVolume(t));
      if (view === 'lyrics') loadLyrics();
      if (view === 'queue') paintQueue();
    }

    /** 27.0 : aller au volume du morceau en cours, où son titre est mis en surbrillance. */
    function toVolume(t) {
      const label = t.local ? 'Voir l’album dans mes musiques' : 'Aller au volume de ce morceau';
      return h('button.icon-btn', { type: 'button', 'aria-label': label, title: label, onclick: () => go((t.local ? '/ma-musique/sur-cet-appareil' : '/volume/' + t.volume.number) + '?morceau=' + encodeURIComponent(t.key)) }, icon('disc'));
    }

    function paintState() {
      const playing = player.isPlaying();
      playBtn.replaceChildren(icon(playing ? 'pause' : 'play'));
      playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Lecture');
      const s = player.state();
      shuffleBtn.setAttribute('aria-pressed', String(s.shuffle));
      repeatBtn.setAttribute('aria-pressed', String(s.repeat !== 'off'));
      repeatBtn.setAttribute('aria-label', s.repeat === 'one' ? 'Répétition du morceau' : s.repeat === 'all' ? 'Répétition de la liste' : 'Répétition désactivée');
      loop();
    }

    async function loadLyrics() {
      const t = player.current();
      if (!t || t.key === lyricKey) return;
      lyricKey = t.key; lyricData = null; active = -1; lineEls = []; gaps = []; focusEl = null; activeKey = ''; backs = []; stopDrift(); setOver(false); setHush(false);
      lyricsList.replaceChildren(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement des paroles' })));
      lyricsNote.textContent = '';
      const turn = ++lyricTurn;
      const data = await getLyrics(t.key).catch(() => null);
      if (turn !== lyricTurn || lyricKey !== t.key) return;
      lyricData = data;
      if (!data?.lines?.length) {
        if (!data || data.failed) {
          lyricsList.replaceChildren(h('p.empty', { text: 'Les paroles n’ont pas pu être chargées. Vérifie ta connexion.' }),
            h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Réessayer', onclick: () => { lyricKey = ''; loadLyrics(); } }));
          return;
        }
        lyricsList.replaceChildren(h('p.empty', { text: data.membersOnly ? 'Les paroles de ce morceau sont réservées aux membres connectés.' : 'Les paroles de ce morceau ne sont pas encore disponibles.' }));
        return;
      }
      // 26.3 : un artiste par ligne quand le créateur les a attribués (JuL à gauche, invités à droite en couleur).
      const voices = data.voices || [];
      lineEls = data.lines.map((text, i) => {
        // Chœurs entre parenthèses : sous la ligne principale, en plus petit.
        // 27.2 : le texte gris ne change jamais. Chaque mot porte par-dessus une copie blanche (.wd::after) qu'un voile doux dévoile
        // en glissant (voir fillLine) : le surlignage est une couche à part, sans conflit avec les lettres (idée d'Iloan).
        const letters = lineLetters(text);
        const canAsk = /^\d+:\d+$/.test(t.key); // musique importée : personne d'autre ne peut répondre
        const words = [];
        const row = (list, cls) => {
          if (!list.length) return null;
          const out = [];
          let word = null;
          for (let k = 0; k < list.length; k++) {
            const { ch, i: at } = list[k];
            if (/\s/.test(ch)) {
              // « ? ! : ; » » restent collés au mot d'avant (espace fine insécable) : jamais seuls en début de ligne.
              if (word && /^[?!:;»]$/.test(list[k + 1]?.ch || '')) { word.dataset.w += ' '; continue; }
              word = null; out.push(document.createTextNode(' ')); continue;
            }
            if (!word) { word = h('span.wd'); word.dataset.w = ''; word._at = word._i = at; words.push(word); out.push(word); }
            word.dataset.w += ch; word._n = at + 1 - word._at;
          }
          for (const w of words) { w.textContent = w.dataset.w; if (canAsk && w.dataset.w.includes(SIGN)) w.classList.add('gap'); }
          return h('span.' + cls, { 'aria-hidden': 'true' }, out);
        };
        const v = voices[i];
        const b = h('button.ly' + (data.blocks ? '.blocks' : '') + (v?.side === 'right' ? '.v-right' : '') + (v?.color ? '.v-color' : ''),
          { type: 'button', role: 'listitem', 'aria-label': (v && voices.some((x) => x && x !== v) ? v.name + ' : ' : '') + spoken(text), onclick: (e) => {
            // 27.3 : « ⸬ » a sa propre zone de toucher, il ne déplace jamais la musique.
            const gap = e.target.closest('.wd.gap');
            if (gap) { openPassage(t.key, text, [...b.querySelectorAll('.wd.gap')].sort((x, y) => x._i - y._i).indexOf(gap)); return; }
            if (data.synced) { player.seek(data.times[i]); follow = true; clearTimeout(refollow); } } },
          row(letters.main, 'ly-main'), row(letters.back, 'ly-back'));
        if (v?.color) b.style.setProperty('--vc', v.color);
        if (letters.back.length) { b.classList.add('has-back'); if (!letters.main.length) b.classList.add('only-back'); backs.push({ b, el: b.lastElementChild, i, span: null, on: false, extra: 0 }); }
        b._words = words; b._len = letters.length; b._p = -1;
        // 27.2 : défilement estimé avec chœurs → la phrase et ses chœurs s'éclairent chacun de leur côté (les chœurs à un moment au hasard).
        if (!data.synced && letters.main.length && letters.back.length) {
          const part = (list, el) => { const at = new Map(list.map((x, k) => [x.i, k])), mine = (x) => el.contains(x); const wo = words.filter(mine);
            for (const x of wo) x._at = at.get(x._at) ?? 0;
            return { _words: wo, _len: list.length, _p: -1 }; };
          b._parts = [part(letters.main, b.firstElementChild), part(letters.back, b.lastElementChild)];
          b._window = backWindow(data, i);
        }
        return b;
      });
      // 26.3 : longs silences (≥ 10 s) → des formes dessinent le décompte des secondes, entre les deux phrases.
      gaps = gapsOf(data).map((g) => {
        const ui = makeGap();
        const next = voices[g.after + 1];
        if (next?.side === 'right') ui.el.classList.add('v-right');
        ui.setColor(next?.color ? hexRgb(next.color) : '');
        return { ...g, ui };
      });
      const kids = [];
      if (gaps[0]?.after === -1) kids.push(gaps[0].ui.el);
      lineEls.forEach((b, i) => { kids.push(b); const g = gaps.find((x) => x.after === i); if (g) kids.push(g.ui.el); });
      lyricsList.replaceChildren(...kids);
      kids.forEach((k, n) => { k._n = n; k._y = 0; k._v = 0; k._t = 0; });
      lyricsNote.textContent = data.synced ? '' : 'Défilement estimé : ce morceau n’est pas encore synchronisé.';
      paintLyrics(true);
    }

    function hexRgb(hex) { const n = parseInt(String(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(','); }

    const HOLD = 420; // ms : le temps que les dernières lettres finissent de s'allumer
    let gliding = 0;
    /** Fin chantée d'une phrase (en secondes) ; sans information, maintenant. */
    function lineEnd(i, t) { const c = lyricData.curves?.[i], e = lyricData.synced ? (Array.isArray(c) && c.length > 1 ? c[c.length - 1][1] : lyricData.ends?.[i]) : 0; return e > 0 && e < t ? e : t; }
    function release(b, keep) { clearTimeout(b._hold); b._hold = 0; b.classList.remove('held'); if (!keep) fillLine(b, 0); }
    function paintLyrics(force) {
      if (!lyricData) return;
      const a = player.el;
      const t = a.currentTime;
      const { index, progress, done, over: ended } = locate(lyricData, t, a.duration);
      const gap = gaps.find((g) => t >= g.from && t < g.to) || null;
      const key = index + (done ? 'd' : '') + (gap ? 'g' : '');
      if (key !== activeKey || force) {
        activeKey = key;
        // 27.2 : passage de relais. La phrase qui vient de finir s'allume jusqu'au bout et reste blanche un court instant ;
        // seulement ensuite la liste défile, et tout son blanc s'efface d'un même fondu pendant le mouvement.
        const next = !force && active >= 0 && (index === active + 1 || (index === active && done));
        const wait = next ? Math.max(60, Math.min(HOLD, HOLD - (t - lineEnd(active, t)) * 1000)) : 0;
        lineEls.forEach((b, i) => {
          const cur = i === index && !done;
          b.classList.toggle('past', i < index || (i === index && !!done));
          const was = b.classList.contains('cur');
          b.classList.toggle('cur', cur);
          if (cur || !next) release(b, cur);
          else if (was) { b.classList.add('held'); fillLine(b, 1); b._hold = setTimeout(() => release(b), wait); }
          else if (!b._hold) fillLine(b, 0);
        });
        active = index;
        const target = gap ? gap.ui.el : lineEls[Math.max(0, index)];
        if (target !== focusEl || force) {
          focusEl = target;
          const late = !!gliding; clearTimeout(gliding); gliding = 0;
          const go = () => { gliding = 0; if (follow && focusEl === target && (index >= 0 || gap)) glide(target, force); };
          if (wait && !late) gliding = setTimeout(go, wait); else go();
        }
      }
      if (index >= 0 && !done) fillLine(lineEls[index], Math.max(0, Math.min(1, progress)));
      for (const g of gaps) g.ui.draw(g === gap ? g.to - t : null, g.to - g.from);
      paintBacks(t, a.duration);
      setHush(!!lyricData.pauses?.some(([from, to]) => t >= from && t < to));
      setOver(!!ended && follow, (a.duration || 0) - t);
    }

    /** Chœurs invisibles à l'avance : ils apparaissent juste avant d'être chantés, puis s'effacent.
     *  Quelle que soit leur longueur, ils ne passent jamais sur une autre phrase : celles du dessous s'écartent d'abord,
     *  les chœurs n'apparaissent qu'une fois la place libre, et la place n'est rendue qu'après leur effacement. */
    let backWidth = 0;
    function paintBacks(t, duration) {
      let moved = false;
      const width = lyricsList.clientWidth, resized = width !== backWidth;
      backWidth = width;
      for (const x of backs) {
        const span = lyricData.synced ? (x.span ||= backSpan(lyricData, x.i)) : backSpan(lyricData, x.i, duration);
        const on = !!span && t >= span[0] - 1.3 && t < span[1] + 0.2;
        if (on && (!x.on || resized)) { const extra = roomFor(x); if (extra !== x.extra) { x.extra = extra; moved = true; } }
        if (on === x.on) continue;
        x.on = on;
        if (!on) { x.b.classList.remove('back-on'); setTimeout(() => { if (!x.on && x.extra) { x.extra = 0; hurry(); startDrift(); } }, 320); }
      }
      if (moved) { hurry(); startDrift(); }
      openBacks();
    }
    /** Hauteur qui manque sous une phrase pour que ses chœurs tiennent en entier. */
    function roomFor(x) {
      const next = x.b.nextElementSibling;
      if (!next) return 0;
      const pad = parseFloat(getComputedStyle(next).paddingTop) || 0;
      return Math.max(0, Math.ceil(x.b.offsetTop + x.el.offsetTop + x.el.offsetHeight + 8 - next.offsetTop - pad));
    }
    const hurry = () => { for (const k of lyricsList.children) k._w = 8; };
    function openBacks() {
      for (const x of backs) {
        if (!x.on || x.b.classList.contains('back-on')) continue;
        const next = x.b.nextElementSibling;
        if (!x.extra || !next || (next._y || 0) - (x.b._y || 0) >= x.extra - 3) x.b.classList.add('back-on');
      }
    }
    const pushOf = (k) => { let y = 0; for (const x of backs) if (x.extra && k._n > x.b._n) y += x.extra; return y; };

    function setHush(on) { if (on !== hushed) { hushed = on; lyricsList.classList.toggle('hush', on); } }
    /** Fin des paroles : elles s'effacent toutes, il ne reste que le fond et le bouton « Morceau suivant ». */
    function setOver(on, left = 0) {
      const next = on && left > 2 && player.state().repeat !== 'one' ? player.upcoming()[1]?.t : null;
      const offer = !!next;
      if (nextBtn.classList.contains('on') !== offer) {
        nextBtn.classList.toggle('on', offer); nextBtn.tabIndex = offer ? 0 : -1;
        if (offer) nextTitle.textContent = next.title;
      }
      if (on !== over) { over = on; lyricsList.classList.toggle('over', on); }
    }

    /** 27.0 : défilement en douceur. La liste se cale d'un coup, puis chaque ligne rejoint sa place comme sur un ressort sans
     *  rebond (les lignes du dessous un peu plus tard). Si la phrase suivante arrive avant la fin du mouvement, il continue
     *  depuis sa position et sa vitesse réelles : avant, il repartait de zéro et la liste sautait. */
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let driftRaf = 0, driftLast = 0;
    function glide(target, instant) {
      const top = Math.max(0, target.offsetTop - lyricsList.clientHeight * 0.36);
      const before = lyricsList.scrollTop;
      lyricsList.scrollTop = top;
      const delta = lyricsList.scrollTop - before;
      const at = target._n || 0;
      if (instant || calm.matches || document.documentElement.dataset.motion === 'off' || Math.abs(delta) > lyricsList.clientHeight) { settle(); return; }
      if (!delta) return;
      for (const k of lyricsList.children) {
        const n = (k._n || 0) - at;
        if ((n >= -4 && n <= 10) || k._y) {
          k._y = (k._y ?? 0) + delta;
          k._t = (k._t || 0) + delta; // le but glisse lui aussi : la ligne démarre en douceur au lieu de partir d'un coup
          k._w = Math.max(4.6, 6.4 - Math.max(0, n + 1) * 0.3);
          place(k); // dans la même image que le calage de la liste, même si un mouvement est déjà en cours
        }
      }
      startDrift();
    }
    function place(k) { k.style.transform = Math.abs(k._y) < 0.05 ? '' : 'translate3d(0,' + k._y.toFixed(2) + 'px,0)'; }
    function settle() { stopDrift(); for (const k of lyricsList.children) { k._y = pushOf(k); k._v = 0; k._t = 0; k.style.willChange = ''; place(k); } }
    function stopDrift() { cancelAnimationFrame(driftRaf); driftRaf = 0; }
    function startDrift() {
      if (calm.matches) { settle(); return; }
      if (driftRaf) return;
      driftLast = 0;
      const step = (now) => {
        const dt = Math.min(0.05, driftLast ? (now - driftLast) / 1000 : 1 / 60);
        driftLast = now;
        let alive = false;
        for (const k of lyricsList.children) {
          if (k._t) { k._t *= Math.exp(-6.5 * dt); if (Math.abs(k._t) < 0.1) k._t = 0; }
          const goal = pushOf(k) + (k._t || 0);
          let x = (k._y || 0) - goal;
          if (!x && !k._v && !k._t) continue;
          const w = k._w || 5;
          // Ressort critique : solution exacte, donc aucun à-coup même si une image est sautée.
          const c = (k._v || 0) + w * x, e = Math.exp(-w * dt);
          x = (x + c * dt) * e;
          k._v = ((k._v || 0) - w * c * dt) * e;
          if (!k._t && Math.abs(x) < 0.15 && Math.abs(k._v) < 1) { k._y = goal; k._v = 0; k.style.willChange = ''; }
          else { k._y = goal + x; k.style.willChange = 'transform'; alive = true; }
          place(k);
        }
        openBacks();
        driftRaf = alive ? requestAnimationFrame(step) : 0;
      };
      driftRaf = requestAnimationFrame(step);
    }

    /** 26.3 : plus de flou sur les phrases à venir (la vidéo de référence garde tout net). */
    function paintBlur() { for (const b of lineEls) b.classList.remove('blur'); }

    /** Remplissage progressif : un dégradé étalé sur plusieurs lettres (27.0, avant : une seule) avance au rythme du chant.
     *  p = avancement de la ligne (0 → 1). À p = 1, toutes les lettres sont entièrement allumées.
     *  Phrase par phrase (blocks) : p vaut 1 dès le début, toute la phrase s'allume d'un coup (fondu CSS). */
    // 27.2 : le voile. Dans le mot chanté, son bord suit la voix (jamais en avance sur le mot suivant) ; il s'étale sur EDGE lettres.
    // Une fois le mot chanté, il finit de glisser tout seul, puis disparaît (.full : plus de masque à calculer).
    const EDGE = 3.5, lit = new Set();
    let sweepRaf = 0, sweepLast = 0;
    function veil(w) { const f = (x) => (x / w._n * 100).toFixed(2); w.style.setProperty('--a', f(w._x - EDGE)); w.style.setProperty('--b', f(w._x)); }
    function sweep(now) {
      const dt = Math.min(0.05, (now - sweepLast) / 1000); sweepLast = now;
      for (const w of lit) {
        const sung = w._q >= w._n - 0.05, aim = sung ? w._n + EDGE : w._q + Math.min(1, w._q);
        if (aim < w._x - 2) w._x = aim; // retour en arrière dans le morceau
        else w._x = Math.max(w._x, Math.min(aim, w._x + Math.max((aim - w._x) * 9, sung ? 7 : 0) * dt));
        if (w._x >= w._n + EDGE - 0.05) { w.classList.add('full'); lit.delete(w); } else veil(w);
      }
      sweepRaf = lit.size ? requestAnimationFrame(sweep) : 0;
    }
    function fillLine(b, p) {
      if (b._parts) {
        const [from, to] = b._window;
        fillLine(b._parts[0], p); fillLine(b._parts[1], Math.max(0, Math.min(1, (p - from) / (to - from))));
        return;
      }
      if (b._p === p) return;
      b._p = p;
      const pos = p > 0 ? p * b._len + 0.1 : -1; // 0,1 : arrondi des temps enregistrés
      for (const w of b._words) {
        w._q = pos - w._at;
        const on = w._q > 0;
        if (on === !!w._on) continue;
        w._on = on;
        if (on) { w._x = 0; w.classList.remove('full'); veil(w); lit.add(w); } else lit.delete(w); // éteint : la couche blanche s'efface en fondu (CSS)
        w.classList.toggle('on', on);
      }
      if (lit.size && !sweepRaf) { sweepLast = performance.now(); sweepRaf = requestAnimationFrame(sweep); }
    }

    function paintQueue() {
      const list = player.upcoming();
      queueView.replaceChildren(h('div.tracks', list.map(({ i, t }, n) =>
        h('div.trk.with-cover' + (n === 0 ? '.is-current' : ''), { dataset: { key: t.key } },
          h('img.trk-cover', { src: t.volume.cover, alt: '', loading: 'lazy', width: '44', height: '44' }),
          h('button.trk-main', { type: 'button', onclick: () => player.jump(i) }, h('span.trk-title', { text: t.title }), h('span.trk-sub', { text: n === 0 ? 'En cours · ' + t.volume.label : t.volume.label })),
          h('span')))));
    }

    function loop() {
      cancelAnimationFrame(raf);
      const tick = () => {
        const a = player.el;
        // 26.4 : on n'écrit dans la page que ce qui a changé (réécrire à chaque image recalculait tout le lecteur).
        if (!seeking) {
          const v = a.duration ? Math.round((a.currentTime / a.duration) * 1000) : 0;
          if (+seek.value !== v) { seek.value = v; paintSeek(); }
          const now = clock(a.currentTime);
          if (tNow.textContent !== now) tNow.textContent = now;
        }
        const end = clock(a.duration);
        if (tEnd.textContent !== end) tEnd.textContent = end;
        if (view === 'lyrics') paintLyrics(false);
        if (el.classList.contains('open') && !a.paused) raf = requestAnimationFrame(tick);
      };
      tick();
    }

    const onKey = (e) => { if (e.key === 'Escape') api.close(); };
    // 26.4 : le lecteur ouvert a sa propre étape dans l'historique. « Retour » (geste du téléphone, bouton du navigateur)
    // ferme seulement le lecteur ; avant, il changeait aussi de page.
    let pushed = false;
    let skipPop = false;
    let openHash = '';
    window.addEventListener('popstate', (e) => {
      if (skipPop) { skipPop = false; e.stopImmediatePropagation(); return; }
      if (pushed && el.classList.contains('open')) {
        pushed = false; api.close(true, true);
        // 26.5 : un lien suivi depuis le lecteur (« Voir la page du morceau ») change l'adresse : on laisse la page s'ouvrir.
        if (location.hash === openHash) e.stopImmediatePropagation();
      }
    });
    const api = {
      el,
      open(v) {
        if (!player.current()) return;
        if (v) setView(v);
        if (!pushed && !el.classList.contains('open')) { history.pushState({ auPlayer: true }, '', location.href); pushed = true; openHash = location.hash; }
        el.classList.add('open');
        el.removeAttribute('aria-hidden'); el.inert = false;
        document.addEventListener('keydown', onKey);
        document.documentElement.style.overflow = 'hidden';
        paintTrack(); paintState(); loop();
        close.focus({ preventScroll: true });
        armIdle();
      },
      close(restoreFocus = true, fromPop = false) {
        if (!el.classList.contains('open')) return;
        if (pushed) {
          pushed = false;
          // Fermé par ✕ ou la flèche : on retire l'étape ajoutée à l'ouverture (sans reconstruire la page).
          if (!fromPop && history.state?.auPlayer) { skipPop = true; history.back(); }
        }
        el.classList.remove('open', 'idle');
        coverVid.pause();
        clearTimeout(idleTimer);
        el.setAttribute('aria-hidden', 'true'); el.inert = true;
        document.removeEventListener('keydown', onKey);
        document.documentElement.style.overflow = '';
        cancelAnimationFrame(raf);
        if (restoreFocus) document.querySelector('.mini-open')?.focus({ preventScroll: true });
      },
    };
    on('player', ({ detail }) => { if (detail.type === 'track') paintTrack(); paintState(); });
    on('lyrics', ({ detail }) => { if (!detail?.key || detail.key === lyricKey) { lyricKey = ''; if (view === 'lyrics') loadLyrics(); } }); // paroles changées (aperçu, suppression)
    on('member', () => { if (lyricData?.synced) return; lyricKey = ''; if (view === 'lyrics') loadLyrics(); }); // connexion : les paroles réservées aux membres s'ouvrent
    on('local', () => { const t = player.current(); if (t?.local) { t._coversAsked = false; paintTrack(); } }); // pochette d'une musique importée modifiée
    on('time', () => { if (el.classList.contains('open') && player.el.paused) loop(); });
    setView('cover');
    return api;
  }
}

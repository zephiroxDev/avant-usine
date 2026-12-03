// En-tête, onglets, mini-lecteur et lecteur plein écran.
import { h, icon, clock } from '../core/dom.js?v=202612030200';
import { on } from '../core/bus.js?v=202612030200';
import * as player from '../core/player.js?v=202612030200';
import { getLyrics, locate, lineLetters } from '../core/lyrics.js?v=202612030200';
import { go } from '../router.js?v=202612030200';
import { favButton, addToPlaylist, markCurrent } from './track.js?v=202612030200';
import { toast } from './overlay.js?v=202612030200';
import { account } from '../core/account.js?v=202612030200';
import { buildFooter } from './footer.js?v=202612030200';

const TABS = [
  ['accueil', 'Accueil', '/', 'home'],
  ['volumes', 'Volumes', '/volumes', 'disc'],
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
    if (taps === 7) { taps = 0; import('./apply.js?v=202612030200').then((m) => m.openApplication()); return; }
    tapTimer = setTimeout(() => { taps = 0; go('/compte'); }, 600);
  });
  const top = h('header.top', h('div.wrap',
    h('a.brand', { href: '#/', 'aria-label': 'Avant l’usine, accueil' }, 'Avant l’', h('b', 'usine')),
    h('nav.nav', { 'aria-label': 'Navigation principale' }, navLinks),
    h('div.top-end',
      h('a.searchbox', { href: '#/recherche', 'aria-label': 'Rechercher' }, icon('search'), h('span', { text: 'Rechercher un morceau' })),
      avatar)));
  const tabs = h('nav.tabs', { 'aria-label': 'Onglets' }, TABS.map(([id, label, href, ic]) => h('a', { href: '#' + href, dataset: { tab: id } }, icon(ic), h('span', { text: label }))));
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
    const paintTrack = () => {
      const t = player.current();
      el.hidden = !t;
      if (!t) return;
      cover.src = t.volume.cover;
      title.textContent = t.title;
      sub.textContent = (t.feat ? 'feat. ' + t.feat + ' · ' : '') + t.volume.label;
    };
    const paintState = () => {
      const playing = player.isPlaying();
      playBtn.replaceChildren(icon(playing ? 'pause' : 'play'));
      playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Lecture');
    };
    on('player', ({ detail }) => { if (detail.type === 'track') paintTrack(); paintState(); });
    const refreshLocal = () => { const t = player.current(); if (t?.local) cover.src = t.volume.cover; };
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
    let lineEls = [];
    let active = -1;
    let follow = true;
    let raf = 0;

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
    const lyricsView = h('div', { style: { display: 'grid', gridTemplateRows: 'minmax(0,1fr) auto', minHeight: '0' } }, lyricsList, lyricsNote);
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
    const el = h('section.player', { 'aria-label': 'Lecteur plein écran', 'aria-hidden': 'true', inert: true },
      h('div.player-top', close, h('div.tablist', { role: 'tablist', 'aria-label': 'Affichage du lecteur' }, viewBtns), h('span')),
      body, foot);

    // Défilement à la main : on arrête de suivre et on retire le flou pour pouvoir tout lire.
    const stopFollow = () => { if (follow) { follow = false; paintBlur(); } };
    lyricsList.addEventListener('wheel', stopFollow, { passive: true });
    lyricsList.addEventListener('touchmove', stopFollow, { passive: true });

    // Paroles seules : après 5 s sans action sur l'écran Paroles, l'interface s'efface doucement.
    // Le premier toucher la fait revenir sans rien déclencher d'autre.
    // Sur PC la zone des paroles grandit quand l'interface s'efface : on recentre la phrase en cours.
    const recenterSoon = () => setTimeout(() => { if (follow && active >= 0 && lineEls[active]) lyricsList.scrollTo({ top: lineEls[active].offsetTop - lyricsList.clientHeight * 0.38, behavior: 'smooth' }); }, 1250);
    let idleTimer = 0;
    let swallow = false;
    const armIdle = () => {
      clearTimeout(idleTimer);
      if (el.classList.contains('open') && view === 'lyrics') idleTimer = setTimeout(() => { el.classList.add('idle'); recenterSoon(); }, 5000);
    };
    const wake = (e) => {
      if (el.classList.contains('idle')) {
        el.classList.remove('idle'); recenterSoon();
        if (e.type === 'pointerdown') { swallow = true; setTimeout(() => { swallow = false; }, 700); }
      }
      armIdle();
    };
    for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) el.addEventListener(type, wake, { capture: true, passive: true });
    el.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);

    function setView(v) {
      view = v;
      el.dataset.view = v;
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

    function paintTrack() {
      const t = player.current();
      if (!t) return;
      // Musique importée (26.1) : grande pochette et pochette animée lues seulement pour le morceau en cours.
      if (t.local && t.loadCovers && !t._coversAsked) { t._coversAsked = true; t.loadCovers({ motion: true }).then(() => { if (player.current() === t) paintTrack(); }).catch(() => {}); }
      coverImg.src = t.volume.cover;
      idTitle.textContent = t.title;
      // Pochette animée d'une musique importée : vidéo en boucle, sans son, à la place de l'image.
      const motion = t.local && t.volume.motion && document.documentElement.dataset.motion !== 'off' ? t.volume.motion : '';
      if (motion) { if (coverVid.getAttribute('src') !== motion) { coverVid.src = motion; coverVid.poster = t.volume.cover; } coverVid.hidden = false; coverImg.hidden = true; coverVid.play().catch(() => {}); }
      else { coverVid.hidden = true; coverImg.hidden = false; if (coverVid.getAttribute('src')) { coverVid.removeAttribute('src'); coverVid.load(); } }
      if (t.local) {
        // Musique importée : pas de page publique, de favori serveur ni de partage.
        idSub.textContent = [t.artist, t.volume.title].filter(Boolean).join(' · ');
        songLink.href = '#/ma-musique/sur-cet-appareil';
        songLink.textContent = 'Voir mes musiques importées';
        actions.replaceChildren(h('button.btn.btn-line.btn-sm', { type: 'button', onclick: () => { api.close(false); import('../pages/community/studio.js?v=202612030200').then((m) => m.openStudio(t.key)); } }, icon('lyrics'), h('span', { text: 'Synchroniser dans l’Atelier' })));
        if (view === 'lyrics') loadLyrics();
        if (view === 'queue') paintQueue();
        return;
      }
      songLink.textContent = 'Voir la page du morceau';
      idSub.textContent = (t.feat ? 'feat. ' + t.feat + ' · ' : t.artist + ' · ') + t.volume.title;
      songLink.href = '#/morceau/' + t.key;
      actions.replaceChildren(
        favButton(t),
        h('button.icon-btn', { type: 'button', 'aria-label': 'Ajouter à une playlist', onclick: () => addToPlaylist(t) }, icon('plus')),
        h('button.icon-btn', { type: 'button', 'aria-label': 'Partager', onclick: () => go('/morceau/' + t.key + '?partager=1') }, icon('share')));
      if (view === 'lyrics') loadLyrics();
      if (view === 'queue') paintQueue();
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
      lyricKey = t.key; lyricData = null; active = -1; lineEls = [];
      lyricsList.replaceChildren(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement des paroles' })));
      lyricsNote.textContent = '';
      const data = await getLyrics(t.key).catch(() => null);
      if (lyricKey !== t.key) return;
      lyricData = data;
      if (!data?.lines?.length) {
        lyricsList.replaceChildren(h('p.empty', { text: data?.membersOnly ? 'Les paroles de ce morceau sont réservées aux membres connectés.' : 'Les paroles de ce morceau ne sont pas encore disponibles.' }));
        return;
      }
      lineEls = data.lines.map((text, i) => {
        // Chœurs entre parenthèses : sous la ligne principale, en plus petit.
        // Chaque lettre est un élément : le blanc la remplit progressivement, avec un dégradé doux.
        const letters = lineLetters(text);
        const spans = [];
        const row = (list, cls) => {
          if (!list.length) return null;
          return h('span.' + cls, { 'aria-hidden': 'true' }, list.map(({ ch, i: at }) => {
            const s = h('span.lt', { text: ch });
            s._at = at; s._v = -1; spans.push(s);
            return s;
          }));
        };
        const b = h('button.ly', { type: 'button', role: 'listitem', 'aria-label': text, onclick: () => { if (data.synced) { player.seek(data.times[i]); follow = true; } } },
          row(letters.main, 'ly-main'), row(letters.back, 'ly-back'));
        b._spans = spans; b._len = letters.length; b._p = -1;
        return b;
      });
      lyricsList.replaceChildren(...lineEls);
      lyricsNote.textContent = data.synced ? '' : 'Défilement estimé : ce morceau n’est pas encore synchronisé.';
      paintLyrics(true);
    }

    function paintLyrics(force) {
      if (!lyricData) return;
      const a = player.el;
      const { index, progress } = locate(lyricData, a.currentTime, a.duration);
      if (index !== active || force) {
        lineEls.forEach((b, i) => { b.classList.toggle('past', i < index); b.classList.toggle('cur', i === index); if (i !== index) fillLine(b, 0); });
        active = index;
        paintBlur();
        if (follow && index >= 0) {
          const target = lineEls[index];
          lyricsList.scrollTo({ top: target.offsetTop - lyricsList.clientHeight * 0.38, behavior: force ? 'auto' : 'smooth' });
        }
      }
      if (index >= 0) {
        const b = lineEls[index];
        fillLine(b, Math.max(0, Math.min(1, progress)));
      }
    }

    /** Flou des phrases à venir : nettes juste après la ligne en cours, de plus en plus floues plus bas.
     *  Dessiné avec text-shadow (jamais de filter : bug WebKit avec background-clip:text). */
    function paintBlur() {
      lineEls.forEach((b, i) => {
        const d = i - active;
        const blur = follow && d >= 2 ? Math.min(4, (d - 1) * 1.1) : 0;
        if (blur) { b.classList.add('blur'); b.style.setProperty('--blur', blur.toFixed(1) + 'px'); }
        else b.classList.remove('blur');
      });
    }

    /** Remplissage progressif : un dégradé large d'1 lettre avance au rythme du chant.
     *  p = avancement de la ligne (0 → 1). À p = 1, toutes les lettres sont entièrement blanches. */
    const SOFT = 1;
    function fillLine(b, p) {
      if (b._p === p) return;
      b._p = p;
      const head = p * (b._len + SOFT);
      const level = (x) => Math.max(0, Math.min(1, (head - x) / SOFT));
      for (const s of b._spans) {
        const a = level(s._at), z = level(s._at + 1);
        const key = a === z ? (a === 1 ? 2 : a === 0 ? 0 : a) : a + z * 7;
        if (s._v === key) continue;
        s._v = key;
        if (a === 1 && z === 1) s.className = 'lt full';
        else if (a === 0 && z === 0) s.className = 'lt';
        else {
          s.className = 'lt mid';
          s.style.setProperty('--a', Math.round(a * 100) + '%');
          s.style.setProperty('--b', Math.round(z * 100) + '%');
        }
      }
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
        if (!seeking) { seek.value = a.duration ? Math.round((a.currentTime / a.duration) * 1000) : 0; tNow.textContent = clock(a.currentTime); paintSeek(); }
        tEnd.textContent = clock(a.duration);
        if (view === 'lyrics') paintLyrics(false);
        if (el.classList.contains('open') && !a.paused) raf = requestAnimationFrame(tick);
      };
      tick();
    }

    const onKey = (e) => { if (e.key === 'Escape') api.close(); };
    const api = {
      el,
      open(v) {
        if (!player.current()) return;
        if (v) setView(v);
        el.classList.add('open');
        el.removeAttribute('aria-hidden'); el.inert = false;
        document.addEventListener('keydown', onKey);
        document.documentElement.style.overflow = 'hidden';
        paintTrack(); paintState(); loop();
        close.focus({ preventScroll: true });
        armIdle();
      },
      close(restoreFocus = true) {
        if (!el.classList.contains('open')) return;
        el.classList.remove('open', 'idle');
        clearTimeout(idleTimer);
        el.setAttribute('aria-hidden', 'true'); el.inert = true;
        document.removeEventListener('keydown', onKey);
        document.documentElement.style.overflow = '';
        cancelAnimationFrame(raf);
        if (restoreFocus) document.querySelector('.mini-open')?.focus({ preventScroll: true });
      },
    };
    on('player', ({ detail }) => { if (detail.type === 'track') paintTrack(); paintState(); });
    on('local', () => { const t = player.current(); if (t?.local) { t._coversAsked = false; paintTrack(); } }); // pochette d'une musique importée modifiée
    on('time', () => { if (el.classList.contains('open') && player.el.paused) loop(); });
    setView('cover');
    return api;
  }
}

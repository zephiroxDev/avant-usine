// Démarrage d'Avant l'usine 26.
import { h } from './core/dom.js?v=202612262310';
import { loadCatalog } from './core/catalog.js?v=202612262310';
import { initAccount } from './core/account.js?v=202612262310';
import * as player from './core/player.js?v=202612262310';
import './core/stats.js?v=202612262310';
import { route, start, restrictTo } from './router.js?v=202612262310';
import { buildShell } from './ui/shell.js?v=202612262310';
import { localOnly } from './core/platform.js?v=202612262310';
import * as local from './core/local.js?v=202612262310';
import { isApple } from './core/platform.js?v=202612262310';
import * as prefs from './core/prefs.js?v=202612262310';
import { startMotion } from './ui/motion.js?v=202612262310';

// Applis iPhone/iPad et Android : uniquement les musiques importées, leur Blind Test, l'Atelier (dans la page) et les réglages.
if (localOnly) restrictTo(['/ma-musique/sur-cet-appareil', '/communaute/blind-test', '/compte/reglages', '/a-propos/confidentialite'], '/ma-musique/sur-cet-appareil');

route('/', () => import('./pages/home.js?v=202612262310'), 'accueil');
route('/volumes', () => import('./pages/volumes.js?v=202612262310'), 'volumes');
route('/volume/:n', () => import('./pages/volume.js?v=202612262310'), 'volumes');
route('/albums', () => import('./pages/albums.js?v=202612262310'), 'officiel');
route('/album/:slug', () => import('./pages/album.js?v=202612262310'), 'officiel');
route('/morceau/:key', () => import('./pages/track.js?v=202612262310'), 'volumes');
route('/recherche', () => import('./pages/search.js?v=202612262310'), 'recherche');
route('/ma-musique', () => import('./pages/music.js?v=202612262310'), 'musique');
route('/ma-musique/:section', () => import('./pages/music.js?v=202612262310'), 'musique');
route('/playlist/:id', () => import('./pages/playlist.js?v=202612262310'), 'musique');
route('/communaute', () => import('./pages/community.js?v=202612262310'), 'communaute');
route('/communaute/:section', () => import('./pages/community.js?v=202612262310'), 'communaute');
route('/compte', () => import('./pages/account.js?v=202612262310'), 'compte');
route('/compte/:section', () => import('./pages/account.js?v=202612262310'), 'compte');
route('/a-propos/:section', () => import('./pages/about.js?v=202612262310'), 'apropos');
route('/introuvable', () => import('./pages/notfound.js?v=202612262310'), 'notfound');

async function boot() {
  const app = document.getElementById('app');
  app.replaceChildren(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
  await loadCatalog().catch(() => {});
  // Musiques importées : chargées avant la reprise si le dernier morceau écouté en fait partie.
  const resume = (() => { try { return JSON.parse(localStorage.getItem('au26-resume') || 'null'); } catch { return null; } })();
  if (localOnly || String(resume?.key || '').startsWith('local:')) await local.ready().catch(() => {});
  else local.ready().catch(() => {});
  const shell = buildShell(app);
  window.AU26 = { openPlayer: shell.openPlayer };
  player.restore();
  // Lien de partage (?share=<id>, même format que l'ancien site) : ouvre la page du morceau.
  const shareId = new URLSearchParams(location.search).get('share');
  if (shareId) {
    history.replaceState(null, '', location.pathname + (location.hash || '#/'));
    import('./core/api.js?v=202612262310').then(({ act }) => act('au_track_share_17v06', 'resolve', { id: shareId })).then((s) => {
      if (!s?.track_key) return;
      location.hash = '#/morceau/' + s.track_key;
      if (s.author?.nickname) import('./ui/overlay.js?v=202612262310').then(({ toast }) => toast('Morceau partagé par ' + s.author.nickname + '.'));
    }).catch(() => import('./ui/overlay.js?v=202612262310').then(({ toast }) => toast('Ce lien de partage n’est plus valide.')));
  }
  start(shell.outlet);
  startMotion();
  // 27.0 : appareil impossible à reconnaître : on demande une seule fois pour l'effet verre.
  if (isApple === null && prefs.get('glass') === 'auto') import('./ui/overlay.js?v=202612262310').then(({ sheet }) => sheet('Ton appareil', (b, s) => {
    const pick = (v) => () => { prefs.set('glass', v); s.close(); };
    b.append(h('p', { text: 'Es-tu sur un appareil Apple (iPhone, iPad ou Mac) ? Le site s’habille alors en verre.' }), h('div.row-actions',
      h('button.btn.btn-main', { type: 'button', text: 'Oui, Apple', onclick: pick('on') }), h('button.btn.btn-line', { type: 'button', text: 'Non, une autre marque', onclick: pick('off') })));
  }));
  app.removeAttribute('aria-busy');
  import('./ui/live-cover.js?v=202612262310').then((m) => m.startLiveCovers()).catch(() => {}); // pochettes animées partout
  initAccount();
  // 26.5.2 : à la sortie du résumé annuel, la vidéo « Mon année » se lance une fois toute seule (puis bouton sur Mon année).
  if (!localOnly) import('./core/bus.js?v=202612262310').then(({ on }) => {
    const off = on('account', () => {
      import('./core/account.js?v=202612262310').then(({ account }) => {
        if (!account()) return;
        off();
        setTimeout(() => import('./ui/wrapped.js?v=202612262310').then((m) => m.autoWrapped()).catch(() => {}), 2500);
      });
    });
  });

  // Panneau des nouveautés, une seule fois par appareil.
  if (!localOnly) setTimeout(() => import('./ui/news.js?v=202612262310').then((m) => m.showNews()).catch(() => {}), 1200);

  // Appli Android : bouton « retour » du téléphone (appelé par l'appli native, remplace celui d'android.js écrit pour l'ancien site).
  // Ferme d'abord une fenêtre ou le lecteur, puis revient à la page précédente ; renvoie false pour quitter l'appli.
  if (document.documentElement.dataset.auApp === 'android') {
    // 26.5 : paroles sur l'écran de verrouillage et boutons dans la notification (service natif AuMedia).
    import('./core/android-media.js?v=202612262310').then((m) => m.startAndroidMedia()).catch(() => {});
    window.AU_ANDROID_BACK = () => {
      const open = document.querySelector('.sheet.open');
      if (open) { open.querySelector('.icon-btn')?.click(); return true; }
      if (document.querySelector('.player.open')) { shell.closePlayer?.(); document.querySelector('.player.open [aria-label="Fermer le lecteur"]')?.click(); return true; }
      if (location.hash && location.hash !== '#/' && location.hash !== '#/ma-musique/sur-cet-appareil') { history.back(); return true; }
      return false;
    };
  }

  // Fermeture générale décidée dans le Studio : bandeau avec le message du créateur.
  import('./core/api.js?v=202612262310').then(({ act }) => act('au_maintenance_19', 'read')).then((r) => {
    const all = r?.settings?.all;
    if (all?.closed) app.prepend(h('div', { role: 'status', style: { background: 'var(--accent)', color: 'var(--accent-ink)', padding: '12px var(--gutter)', fontWeight: '600', textAlign: 'center' }, text: all.message }));
  }).catch(() => {});

  // Raccourcis clavier (hors champs de saisie).
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input,textarea,select,[contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
    // 26.4 : une fenêtre ouverte (Atelier…) garde ses propres touches : Espace y lançait aussi le lecteur principal.
    if (document.querySelector('.sheet.open')) return;
    if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); player.toggle(); }
    else if (e.key === 'ArrowRight' && e.shiftKey) player.next();
    else if (e.key === 'ArrowLeft' && e.shiftKey) player.prev();
    else if (e.key === '/') { e.preventDefault(); location.hash = '#/recherche'; }
  });
}

boot();

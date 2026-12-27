// Démarrage d'Avant l'usine 26.
import { h } from './core/dom.js?v=202612271800';
import { loadCatalog } from './core/catalog.js?v=202612271800';
import { initAccount } from './core/account.js?v=202612271800';
import * as player from './core/player.js?v=202612271800';
import './core/stats.js?v=202612271800';
import { route, start, restrictTo } from './router.js?v=202612271800';
import { buildShell } from './ui/shell.js?v=202612271800';
import { localOnly } from './core/platform.js?v=202612271800';
import * as local from './core/local.js?v=202612271800';
import { isApple } from './core/platform.js?v=202612271800';
import * as prefs from './core/prefs.js?v=202612271800';
import { startMotion } from './ui/motion.js?v=202612271800';

// Applis iPhone/iPad et Android : uniquement les musiques importées, leur Blind Test, l'Atelier (dans la page) et les réglages.
if (localOnly) restrictTo(['/ma-musique/sur-cet-appareil', '/communaute/blind-test', '/compte/reglages', '/a-propos/confidentialite'], '/ma-musique/sur-cet-appareil');

route('/', () => import('./pages/home.js?v=202612271800'), 'accueil');
route('/volumes', () => import('./pages/volumes.js?v=202612271800'), 'volumes');
route('/volume/:n', () => import('./pages/volume.js?v=202612271800'), 'volumes');
route('/albums', () => import('./pages/albums.js?v=202612271980'), 'officiel');
route('/album/:slug', () => import('./pages/album.js?v=202612271980'), 'officiel');
route('/morceau/:key', () => import('./pages/track.js?v=202612271800'), 'volumes');
route('/recherche', () => import('./pages/search.js?v=202612271800'), 'recherche');
route('/ma-musique', () => import('./pages/music.js?v=202612271800'), 'musique');
route('/ma-musique/:section', () => import('./pages/music.js?v=202612271800'), 'musique');
route('/playlist/:id', () => import('./pages/playlist.js?v=202612271800'), 'musique');
route('/communaute', () => import('./pages/community.js?v=202612271800'), 'communaute');
route('/communaute/:section', () => import('./pages/community.js?v=202612271800'), 'communaute');
route('/compte', () => import('./pages/account.js?v=202612271800'), 'compte');
route('/compte/:section', () => import('./pages/account.js?v=202612271800'), 'compte');
route('/a-propos/:section', () => import('./pages/about.js?v=202612271800'), 'apropos');
route('/introuvable', () => import('./pages/notfound.js?v=202612271800'), 'notfound');

async function boot() {
  const root = document.getElementById('app');
  buildShell(root);
  startMotion(root);
  await initAccount();
  await loadCatalog().catch(() => {});
  // Musiques importées : chargées avant la reprise si le dernier morceau écouté en fait partie.
  const resume = (() => { try { return JSON.parse(localStorage.getItem('au26-resume') || 'null'); } catch { return null; } })();
  if (localOnly || String(resume?.key || '').startsWith('local:')) await local.ready().catch(() => {});
  else local.ready().catch(() => {});
  player.restore();

  // Lien de partage (?share=<id>, même format que l'ancien site) : ouvre la page du morceau.
  const shareId = new URLSearchParams(location.search).get('share');
  if (shareId) {
    import('./core/api.js?v=202612271800').then(({ act }) => act('au_track_share_17v06', 'resolve', { id: shareId })).then((s) => {
      if (s?.key) location.hash = '#/morceau/' + encodeURIComponent(s.key);
      if (s.author?.nickname) import('./ui/overlay.js?v=202612271800').then(({ toast }) => toast('Morceau partagé par ' + s.author.nickname + '.'));
    }).catch(() => import('./ui/overlay.js?v=202612271800').then(({ toast }) => toast('Ce lien de partage n’est plus valide.')));
  }

  start(document.getElementById('page'));
  root.removeAttribute('aria-busy');

  if (isApple === null && prefs.get('glass') === 'auto') import('./ui/overlay.js?v=202612271800').then(({ sheet }) => sheet('Ton appareil', (b, s) => {
    b.append(h('p', { text: 'Pour le style « verre », dis-nous si tu es sur iPhone / iPad ou non.' }),
      h('div.row-actions',
        h('button.btn.btn-main', { type: 'button', text: 'Oui, Apple', onclick: () => { prefs.set('glass', 'on'); s.close(); location.reload(); } }),
        h('button.btn.btn-line', { type: 'button', text: 'Non', onclick: () => { prefs.set('glass', 'off'); s.close(); } })));
  }));

  import('./ui/live-cover.js?v=202612271800').then((m) => m.startLiveCovers()).catch(() => {});

  if (!localOnly) import('./core/bus.js?v=202612271800').then(({ on }) => {
    on('account', () => {
      import('./core/account.js?v=202612271800').then(({ account }) => {
        if (!account()) return;
        setTimeout(() => import('./ui/wrapped.js?v=202612271800').then((m) => m.autoWrapped()).catch(() => {}), 2500);
      });
    });
  });

  if (!localOnly) setTimeout(() => import('./ui/news.js?v=202612271800').then((m) => m.showNews()).catch(() => {}), 1200);

  if (typeof AndroidBridge !== 'undefined') {
    import('./core/android-media.js?v=202612271800').then((m) => m.startAndroidMedia()).catch(() => {});
  }

  import('./core/api.js?v=202612271800').then(({ act }) => act('au_maintenance_19', 'read')).then((r) => {
    if (r?.on) import('./ui/overlay.js?v=202612271800').then(({ toast }) => toast(r.message || 'Maintenance en cours.'));
  }).catch(() => {});

  // Raccourcis clavier
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input,textarea,select,[contenteditable]')) return;
    if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); player.toggle(); }
    else if (e.key === 'ArrowRight' && e.shiftKey) player.next();
    else if (e.key === 'ArrowLeft' && e.shiftKey) player.prev();
    else if (e.key === '/') { e.preventDefault(); location.hash = '#/recherche'; }
  });
}

boot();

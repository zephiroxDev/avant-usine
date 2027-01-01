// Aiguillage par adresse (#/volumes, #/morceau/1:1…). Une seule page vivante à la fois :
// la précédente est retirée du document et ses écouteurs sont libérés.
import { h } from './core/dom.js?v=202701012100';
import { emit, on } from './core/bus.js?v=202701012100';
import { reloadIfNewer } from './core/fresh.js?v=202701012100';

const routes = [];      // { re, keys, load, tab }
let host = null;
let cleanup = null;
let generation = 0;
// Pages dont le contenu peut changer pendant la visite : elles reçoivent le bouton « Actualiser ».
const FRESH = /^\/(volumes?|morceau|communaute|playlist|ma-musique|compte\/studio|a-propos\/applications)(\/|$)/;

export function route(pattern, load, tab) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:([a-z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ re, keys, load, tab });
}

export function path() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [p, q = ''] = raw.split('?');
  return { path: p.startsWith('/') ? p : '/' + p, query: new URLSearchParams(q) };
}

export function go(to, { replace = false } = {}) {
  const url = '#' + to;
  if (location.hash === url) return render();
  if (replace) history.replaceState(null, '', url); else history.pushState(null, '', url);
  render();
}

/** Met à jour la requête (?q=…) sans reconstruire la page. */
export function setQuery(params) {
  const { path: p } = path();
  const q = new URLSearchParams(params).toString();
  history.replaceState(null, '', '#' + p + (q ? '?' + q : ''));
}

// Pages autorisées (applis iPhone/Android : musiques importées uniquement). null = tout est autorisé.
let allowed = null;
export function restrictTo(list, home) { allowed = { list, home }; }

/** Relit les données puis reconstruit la page affichée, à la même hauteur. */
export async function refreshPage() {
  const { refreshData } = await import('./ui/refresh.js?v=202701012100');
  const ok = await refreshData();
  const y = window.scrollY;
  await render(true);
  requestAnimationFrame(() => window.scrollTo(0, y));
  return ok;
}

async function addRefresh(page, p) {
  const head = page.querySelector('.page-head,.vol-head,.song-head');
  if (!head || !FRESH.test(p) || head.querySelector('.refresh')) return;
  const { refreshButton } = await import('./ui/refresh.js?v=202701012100');
  if (!head.isConnected || head.querySelector('.refresh')) return;
  head.classList.add('has-refresh');
  head.append(refreshButton(refreshPage));
}

async function render(keep = false) {
  const { path: p, query } = path();
  // Un ancien fichier gardé en cache peut charger un deuxième exemplaire du routeur, jamais démarré :
  // on recharge une fois le site pour que tous les fichiers soient de la même version.
  if (!host) {
    if (!sessionStorage.getItem('au26-reload-mix')) { sessionStorage.setItem('au26-reload-mix', '1'); location.reload(); }
    return;
  }
  if (allowed && !allowed.list.some((a) => (a instanceof RegExp ? a.test(p) : a === p))) { history.replaceState(null, '', '#' + allowed.home); return render(); }
  let match = null; let params = {};
  for (const r of routes) {
    const m = r.re.exec(p);
    if (m) { match = r; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); break; }
  }
  if (!match) { match = routes.find((r) => r.tab === 'notfound'); params = {}; }
  const gen = ++generation;
  try { cleanup?.(); } catch { /* rien */ }
  cleanup = null;
  const page = h('main.page#page', { tabindex: '-1' });
  host.replaceChildren(page);
  // 26.4 : retour en haut tout de suite ; avant, il se faisait une fois la page chargée (Applications attend GitHub)
  // et ramenait en haut quelqu'un qui avait déjà commencé à lire. Le titre de l'onglet ne garde plus l'ancienne page.
  if (keep !== true) window.scrollTo(0, 0);
  document.title = 'Avant l’usine';
  emit('route', { path: p, tab: match.tab });
  try {
    const mod = await match.load();
    if (gen !== generation) return;
    const result = await mod.default(page, params, query);
    if (gen !== generation) { result?.(); return; }
    cleanup = typeof result === 'function' ? result : null;
  } catch (err) {
    console.error(err);
    if (await reloadIfNewer()) return;
    if (gen === generation) page.replaceChildren(h('div.wrap.page-head', h('h1.title', { text: 'Oups.' }), h('p.lede', { text: 'Cette page n’a pas pu s’afficher. Recharge le site ou réessaie dans un instant.' })));
  }
  if (gen === generation) {
    addRefresh(page, p).catch(() => {});
    // (le retour en haut se fait maintenant dès le changement de page, plus après le chargement)
    if (keep !== true) page.focus({ preventScroll: true });
    // 26.4 : sur téléphone, l'onglet choisi d'une rangée qui défile est ramené à l'écran (il restait coupé au bord).
    for (const list of page.querySelectorAll('.tablist')) {
      const sel = list.querySelector('[aria-selected="true"]');
      if (!sel || list.scrollWidth <= list.clientWidth) continue;
      const a = sel.getBoundingClientRect(), b = list.getBoundingClientRect();
      list.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
    }
    const h1 = page.querySelector('h1');
    const name = page.dataset.title || h1?.textContent.replace(/\.$/, '') || '';
    document.title = p === '/' || !name ? 'Avant l’usine' : /avant l’usine/i.test(name) ? name : name + ' · Avant l’usine';
  }
}

export function start(el) {
  host = el;
  setTimeout(() => sessionStorage.removeItem('au26-reload-mix'), 15000);
  // popstate couvre Précédent/Suivant et les changements d'adresse ; hashchange seul ferait doublon.
  window.addEventListener('popstate', () => render());
  // Un morceau ajouté ou retiré, un volume qui sort : les nombres affichés suivent tout seuls.
  on('catalog', () => { if (/^\/($|volumes?(\/|$))/.test(path().path)) render(true); });
  // 27.1 : une page ouverte avant que le compte soit reconnu restait sur « Connecte-toi ».
  on('member', () => { if (/^\/(ma-musique|communaute|morceau|playlist)(\/|$)/.test(path().path)) render(true); });
  render();
}

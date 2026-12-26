// Fenêtres (feuilles) et messages courts. Une seule feuille ouverte à la fois, fermée par Échap, le fond ou ✕.
import { h, icon } from '../core/dom.js?v=202612261830';
import { on } from '../core/bus.js?v=202612261830';
import { holdButton } from './motion.js?v=202612261830';

let toastEl = null;
let toastTimer = 0;

/** Message court ; `action` = { label, run } pour proposer « Annuler ». */
export function toast(message, action) {
  if (!toastEl) { toastEl = h('div.toast', { role: 'status', 'aria-live': 'polite' }); document.body.append(toastEl); }
  toastEl.replaceChildren(h('span', { text: message }));
  if (action) toastEl.append(h('button', { type: 'button', text: action.label, onclick: () => { action.run(); hideToast(); } }));
  toastEl.style.pointerEvents = action ? 'auto' : 'none';
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 6000 : 3200);
}
// Le message caché ne doit plus prendre les clics : il restait posé, invisible, par-dessus les boutons.
function hideToast() { if (!toastEl) return; toastEl.classList.remove('show'); toastEl.style.pointerEvents = 'none'; }

let openSheet = null;

/** Ouvre une feuille. Retourne { body, close }. `onClose` est appelé une fois. */
/** 27.0 : `beforeClose` peut retenir la fermeture demandée par la personne (✕, fond, Échap) en renvoyant false ;
 *  une fermeture par le site (changement de page, autre feuille) passe toujours. */
export function sheet(title, build, { onClose, beforeClose } = {}) {
  openSheet?.close();
  const ask = () => { if (beforeClose?.() !== false) api.close(); };
  const heading = h('h2', { id: 'sheet-title', text: title });
  const body = h('div.sheet-body');
  const card = h('div.sheet-card', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title' },
    h('div.sheet-head', heading, h('button.icon-btn', { type: 'button', 'aria-label': 'Fermer', onclick: ask }, icon('close'))),
    body);
  const root = h('div.sheet', { onclick: (e) => { if (e.target === root) ask(); } }, card);
  const previous = document.activeElement;
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); ask(); } };
  const api = {
    body, title: heading,
    close() {
      if (openSheet !== api) return;
      openSheet = null;
      root.classList.remove('open');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => root.remove(), 220);
      previous?.focus?.({ preventScroll: true });
      onClose?.();
    },
  };
  openSheet = api;
  document.body.append(root);
  document.addEventListener('keydown', onKey, true);
  build?.(body, api);
  requestAnimationFrame(() => { root.classList.add('open'); (body.querySelector('input,textarea,select') || card.querySelector('button'))?.focus({ preventScroll: true }); });
  return api;
}

export const closeSheet = () => openSheet?.close();

/** Confirmation explicite pour les actions définitives. */
export function confirm(title, message, { ok = 'Confirmer', danger = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    sheet(title, (body, s) => {
      const yes = () => { answered = true; resolve(true); s.close(); };
      body.append(h('p', { text: message }), h('div.row-actions',
        danger ? holdButton(ok, yes) : h('button.btn.btn-main', { type: 'button', text: ok, onclick: yes }),
        h('button.btn.btn-line', { type: 'button', text: 'Annuler', onclick: () => s.close() })));
    }, { onClose: () => { if (!answered) resolve(false); } });
  });
}

// 26.4 : changer de page (lien, Précédent) ferme la feuille ouverte ; elle restait affichée par-dessus la page suivante.
on('route', () => openSheet?.close());

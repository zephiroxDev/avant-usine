// 27.0 : bouton « Actualiser ». Relit le catalogue, les paroles, les couplets et la page affichée, sans recharger le site
// (la musique continue). Posé par l'aiguillage en haut des pages dont le contenu peut changer.
import { h, icon } from '../core/dom.js?v=202612261730';
import { emit } from '../core/bus.js?v=202612261730';
import { reloadIfNewer } from '../core/fresh.js?v=202612261730';
import * as player from '../core/player.js?v=202612261730';
import { toast } from './overlay.js?v=202612261730';

/** Vide tout ce que le site garde en mémoire, puis relit le catalogue. Renvoie false hors ligne. */
export async function refreshData() {
  if (player.el.paused && await reloadIfNewer()) return true; // nouvelle version du site : on la prend, sauf si la musique joue
  const [{ loadCatalog }, { forgetLyrics }, { forgetCredits }, { loadPrep }] = await Promise.all([
    import('../core/catalog.js?v=202612261730'), import('../core/lyrics.js?v=202612261730'),
    import('../core/credits.js?v=202612261730'), import('../core/prep.js?v=202612261730')]);
  forgetLyrics(); forgetCredits();
  const ok = await loadCatalog(true);
  loadPrep(true).catch(() => {});
  emit('refresh');
  return ok;
}

export function refreshButton(run, label = 'Actualiser') {
  let busy = false;
  const b = h('button.icon-btn.refresh', { type: 'button', 'aria-label': label, title: label, onclick: async () => {
    if (busy) return;
    busy = true; b.classList.add('turning');
    const from = Date.now();
    let ok = false;
    try { ok = (await run()) !== false; } catch { /* message ci-dessous */ }
    // Un tour complet au moins : sinon, sur une bonne connexion, on ne voit rien se passer.
    setTimeout(() => { busy = false; b.classList.remove('turning'); toast(ok ? 'C’est à jour.' : 'Impossible d’actualiser. Vérifie ta connexion.'); }, Math.max(0, 700 - (Date.now() - from)));
  } }, icon('refresh'));
  return b;
}

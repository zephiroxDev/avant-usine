// Panneau des nouveautés : s'ouvre une seule fois à l'ouverture du site. Une fois fermé, impossible de le revoir (choix d'Iloan).
// Pour annoncer autre chose : changer l'identifiant ET le texte. Même identifiant = personne ne le revoit. Jamais d'outil privé du créateur ici.
import { h } from '../core/dom.js?v=202701012000';
import { app } from '../core/platform.js?v=202701012000';
import { APP_TITLE, APP_TEXT } from './app-notice.js?v=202701012000';
import { sheet } from './overlay.js?v=202701012000';

const NEWS = {
  id: '2026-12-31',
  points: [
    'Dans « Officiel », chaque album a maintenant sa liste de titres bonus. Il en manque un ? Propose-le, il sera vérifié.',
    'Le surlignage des paroles est plus lumineux et plus net, surtout sur les featurings.',
    'Tes musiques importées affichent tout de suite la synchronisation que tu viens d’enregistrer.',
    'Dans l’Atelier, tu peux rouvrir un morceau déjà synchronisé et refaire seulement les phrases ratées.',
  ],
};
const KEY = 'au26-news-seen', APP_KEY = 'au26-app-notice-seen';
const inApp = app === 'desktop' || app === 'android';

export function showNews() {
  let news, first;
  try { news = localStorage.getItem(KEY) !== NEWS.id; first = inApp && !localStorage.getItem(APP_KEY); } catch { return; } // mémoire bloquée : il reviendrait à chaque fois, donc on ne montre rien
  if ((!news && !first) || document.querySelector('.sheet.open,.wr,.player.open')) return; // une autre fenêtre est ouverte : à la prochaine ouverture
  sheet(first ? APP_TITLE : 'Nouveautés', (b, s) => b.append(
    ...(first ? [h('p', { style: { fontSize: '19px', lineHeight: '1.55', color: 'var(--ink)' }, text: APP_TEXT })] : []),
    ...(first && news ? [h('h3', { style: { fontSize: '20px', margin: '22px 0 10px' }, text: 'Nouveautés' })] : []),
    ...(news ? [h('ul', { style: { display: 'grid', gap: '10px', paddingLeft: '20px', listStyle: 'disc' } }, NEWS.points.map((text) => h('li', { text })))] : []),
    h('div.row-actions', { style: { marginTop: '18px' } }, h('button.btn.btn-main', { type: 'button', text: 'J’ai compris', onclick: () => s.close() }))),
  { onClose: () => { try { if (news) localStorage.setItem(KEY, NEWS.id); if (first) localStorage.setItem(APP_KEY, '1'); } catch { /* rien */ } } });
}

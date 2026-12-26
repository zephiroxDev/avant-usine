// Panneau des nouveautés : s'ouvre une seule fois à l'ouverture du site. Une fois fermé, impossible de le revoir (choix d'Iloan).
// Pour annoncer autre chose : changer l'identifiant ET le texte. Même identifiant = personne ne le revoit. Jamais d'outil privé du créateur ici.
import { h } from '../core/dom.js?v=202612261535';
import { app } from '../core/platform.js?v=202612261535';
import { APP_TITLE, APP_TEXT } from './app-notice.js?v=202612261535';
import { sheet } from './overlay.js?v=202612261535';

const NEWS = {
  id: '2026-12-26',
  points: [
    'Un onglet « Officiel » réunit 46 disques de JuL, avec leurs pochettes et leurs tracklists.',
    'Touche un titre pour lire ses paroles quand elles ont été ajoutées, ou pour les chercher sur Genius.',
    'L’audio des albums officiels sera là uniquement quand on pourra le mettre officiellement.',
    'Fais glisser ton doigt sur la barre du bas pour changer d’onglet.',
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

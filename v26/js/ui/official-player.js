// Albums officiels : écoute complète chez Deezer, dans son propre lecteur, ouvert seulement quand on appuie sur le bouton.
// Le son vient de Deezer : en entier avec un compte selon l'abonnement, sinon en extraits.
import { h, icon } from '../core/dom.js?v=202612260115';
import { on } from '../core/bus.js?v=202612260115';
import * as player from '../core/player.js?v=202612260115';
import * as extracts from '../core/extracts.js?v=202612260115';

/** Renvoie { buttons, frame, off } pour un disque présent sur Deezer. */
export function officialPlayer(a) {
  const frame = h('div.dz-player', { hidden: true });
  const open = h('button.btn.btn-line', { type: 'button', 'aria-expanded': 'false', onclick: () => (frame.hidden ? show() : close()) });
  const label = () => { open.setAttribute('aria-expanded', String(!frame.hidden)); open.replaceChildren(icon(frame.hidden ? 'play' : 'close'), h('span', { text: frame.hidden ? 'Écouter en entier' : 'Fermer le lecteur' })); };
  function show() {
    extracts.stop(); player.el.pause(); // jamais deux sons à la fois
    frame.replaceChildren(h('iframe', { src: 'https://widget.deezer.com/widget/dark/album/' + Number(a.deezer), title: 'Lecteur Deezer : ' + a.title, allow: 'encrypted-media; clipboard-write', loading: 'eager' }),
      h('p.note', { text: 'Lecteur officiel Deezer. Connecte-toi à Deezer pour écouter les titres en entier, selon ton abonnement ; sinon ce sont des extraits.' }));
    frame.hidden = false; label();
  }
  function close() { if (frame.hidden) return; frame.hidden = true; frame.replaceChildren(); label(); }
  const quiet = on('extract', () => { if (extracts.playing()) close(); });
  player.el.addEventListener('play', close);
  label();
  const spotify = h('a.btn.btn-line', { href: 'https://open.spotify.com/search/' + encodeURIComponent('JuL ' + a.title) + '/albums', target: '_blank', rel: 'noopener noreferrer', text: 'Chercher sur Spotify' });
  return { buttons: [open, spotify], frame, off: () => { quiet(); player.el.removeEventListener('play', close); close(); } };
}

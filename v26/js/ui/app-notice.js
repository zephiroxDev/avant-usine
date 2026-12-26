// Message d'Iloan sur les applis (27.1) : toujours visible sur l'Accueil des applis et sur la page Applications, et une fois en grand au premier lancement (ui/news.js).
import { h } from '../core/dom.js?v=202612261830';

export const APP_TITLE = 'Les applis sont conseillées';
export const APP_TEXT = 'Les applis Windows et Android sont mises à jour un tout petit peu moins souvent que le site, car ça prend plus de temps. Mais elles sont conseillées : leurs mises à jour sont plus complètes et plus stables.';

export const appNotice = () => h('div.notice-strong', { role: 'note' },
  h('p', { style: { fontWeight: '700', color: 'var(--ink)' }, text: APP_TITLE }), h('p', { text: APP_TEXT }));

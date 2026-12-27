// Ligne de morceau réutilisée partout + actions communes (favori, playlist).
import { h, icon } from '../core/dom.js?v=202612271930';
import { popMenu, pourHeart } from './motion.js?v=202612271930';
import * as player from '../core/player.js?v=202612271930';
import * as lib from '../core/library.js?v=202612271930';
import { sheet, toast } from './overlay.js?v=202612271930';
import { go } from '../router.js?v=202612271930';
import { credits } from '../core/credits.js?v=202612271930';

export function favButton(t, cls = '.icon-btn') {
  const b = h('button' + cls, { type: 'button' });
  const paint = () => {
    const on = lib.isFavorite(t.key);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'Retirer des favoris' : 'Ajouter aux favoris');
    if (!pouring) b.replaceChildren(icon(on ? 'heartFill' : 'heart'));
  };
  let pouring = false;
  b.addEventListener('click', (e) => { e.stopPropagation(); pouring = true; const on = lib.toggleFavorite(t.key); paint(); pourHeart(b, on, () => { pouring = false; paint(); }); toast(on ? 'Ajouté aux favoris.' : 'Retiré des favoris.'); });
  paint();
  return b;
}

/** Choix de playlist ; `preferred` = playlist d'où l'on vient (ajout direct sans redemander). */
export function addToPlaylist(t, preferred) {
  if (preferred && lib.playlist(preferred)) {
    const ok = lib.addToPlaylist(preferred, t.key);
    toast(ok ? `Ajouté à « ${lib.playlist(preferred).name} ».` : lib.isFull(preferred) ? `« ${lib.playlist(preferred).name} » est pleine (${lib.MAX_KEYS} morceaux au plus).` : `Déjà dans « ${lib.playlist(preferred).name} ».`);
    return;
  }
  sheet('Ajouter à une playlist', (body, s) => {
    body.append(h('p.note', { text: t.title }));
    for (const p of lib.allPlaylists()) {
      const has = p.keys.includes(t.key);
      body.append(h('button.choice', { type: 'button', disabled: has || lib.isFull(p.id), onclick: () => { lib.addToPlaylist(p.id, t.key); s.close(); toast(`Ajouté à « ${p.name} ».`); } },
        h('span', { text: p.name }), h('small', { text: has ? 'Déjà dedans' : lib.isFull(p.id) ? 'Playlist pleine' : p.keys.length + ' morceau' + (p.keys.length > 1 ? 'x' : '') })));
    }
    const input = h('input.input', { type: 'text', maxlength: String(lib.MAX_NAME), placeholder: 'Nom de la playlist', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Nom de la nouvelle playlist' });
    const form = h('form.field', { onsubmit: (e) => { e.preventDefault(); const name = input.value.trim(); if (!name) { input.focus(); return; } const p = lib.createPlaylist(name); s.close(); if (!p) { toast('Tu as déjà ' + lib.MAX_PLAYLISTS + ' playlists : supprimes-en une pour en créer une nouvelle.'); return; } lib.addToPlaylist(p.id, t.key); toast(`Playlist « ${p.name} » créée.`); } },
      h('span', { text: 'Nouvelle playlist' }), input, h('button.btn.btn-main', { type: 'submit', text: 'Créer et ajouter' }));
    body.append(form);
  });
}

/**
 * Ligne de morceau.
 * opts : { context: [clés], cover: bool, number: 'track'|'none', tools: [éléments], sub: texte }
 */
export function trackRow(t, opts = {}) {
  const isCurrent = () => player.current()?.key === t.key;
  const where = opts.showVolume ? t.volume.label + ', piste ' + t.number : '';
  const subText = opts.sub ?? (t.feat ? credits(t, { after: where ? ' · ' + where : '' }) : where);
  const main = h('button.trk-main', { type: 'button', 'aria-label': 'Écouter ' + t.title, onclick: () => player.playKey(t.key, opts.context) },
    h('span.trk-title', { text: t.title }),
    subText ? h('span.trk-sub', subText) : null);
  const lead = opts.cover
    ? h('img.trk-cover', { src: t.volume.cover, alt: '', loading: 'lazy', width: '44', height: '44' })
    : h('span.trk-n', { text: String(t.number) });
  const more = h('button.icon-btn', { type: 'button', 'aria-label': 'Options de ' + t.title, 'aria-haspopup': 'menu', onclick: (e) => popMenu(e.currentTarget, [
    ['Voir la page du morceau', () => go('/morceau/' + t.key)],
    ['Ajouter à une playlist', () => addToPlaylist(t)],
    ['Partager ou télécharger', () => go('/morceau/' + t.key + '?partager=1')],
    opts.fromVolume ? null : ['Aller au volume', () => go('/volume/' + t.volume.number + '?morceau=' + t.key)]]) }, icon('more'));
  const tools = h('span.trk-tools', opts.tools || [favButton(t), more]);
  const row = h('div.trk' + (opts.cover ? '.with-cover' : ''), { dataset: { key: t.key } }, lead, main, tools);
  row.classList.toggle('is-current', isCurrent());
  return row;
}

/** 27.0 : ligne du morceau qui vient de nous amener ici (?morceau=clé) : ramenée à l'écran et mise en lumière. */
export function spotlight(root, key) {
  const row = key && [...root.querySelectorAll('.trk')].find((r) => r.dataset.key === key);
  if (!row) return false;
  // Après le retour en haut fait par l'aiguillage, une fois la page posée.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    row.scrollIntoView({ block: 'center', behavior: document.documentElement.dataset.motion === 'off' ? 'auto' : 'smooth' });
    row.classList.remove('spot'); void row.offsetWidth; row.classList.add('spot');
    row.addEventListener('animationend', (e) => { if (e.target === row) row.classList.remove('spot'); });
  }));
  return true;
}

/** Met à jour l'état « en cours » de toutes les lignes affichées. */
export function markCurrent(root = document) {
  const key = player.current()?.key;
  for (const r of root.querySelectorAll('.trk')) r.classList.toggle('is-current', r.dataset.key === key);
}

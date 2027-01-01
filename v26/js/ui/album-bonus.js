// 27.2 : titres bonus d'un album officiel (sortis avant ou après, absents de l'album). Les membres proposent, le créateur vérifie. Jamais de son.
import { h } from '../core/dom.js?v=202701011930';
import { act } from '../core/api.js?v=202701011930';
import { on } from '../core/bus.js?v=202701011930';
import { account, can } from '../core/account.js?v=202701011930';
import * as cat from '../core/catalog.js?v=202701011930';
import * as albums from '../core/albums.js?v=202701011930';
import { still } from './album.js?v=202701011930';
import { openSong, forgetSongs } from './album-song.js?v=202701011930';
import { sheet, toast, confirm } from './overlay.js?v=202701011930';

const field = (label, el) => h('label.field', h('span', { text: label }), el);
/** Les paroles d'un bonus sont rangées à part de celles de l'album. */
const shelf = (a) => ({ ...a, slug: a.slug + '-bonus' });
export const openBonus = (a, r) => openSong(shelf(a), Object.assign([r.t, 0, r.f, ''], { bonus: { key: r.k, edit: can('creator') ? () => editBonus(a, r) : null } }));

/** « Le même album, avec les musiques bonus », sous la tracklist. Rien ne s'affiche tant que le serveur n'a pas cette partie. */
export function bonusSection(a) {
  const box = h('section.wrap.bonus', { 'aria-label': 'Titres bonus', hidden: true });
  const paint = () => {
    const rows = albums.bonusOf(a);
    box.hidden = !rows;
    if (!rows) { box.replaceChildren(); return; }
    box.replaceChildren(
      h('div.bonus-head', still(a), h('div', h('h2', { text: a.title }), h('p', { text: 'Titres bonus' }))),
      h('p.note', { text: 'Des morceaux sortis avant ou après, qui ne sont pas sur l’album.' }),
      rows.length ? h('div.tracks', rows.map((r) => h('div.trk.trk-bonus', h('button.trk-main', { type: 'button', onclick: () => openBonus(a, r) },
        h('span.trk-title', { text: r.t }), r.f ? h('span.trk-sub', { text: 'avec ' + r.f }) : null), r.k && cat.track(r.k) ? h('span.badge', { text: 'Vol. ' + r.k.split(':')[0] }) : null)))
        : h('p.empty', { text: 'Pas encore de titre bonus.' }),
      h('div.row-actions', h('button.btn.btn-line.btn-sm', { type: 'button', text: can('creator') ? 'Ajouter un titre' : 'Proposer un titre', onclick: () => proposeBonus(a) })));
  };
  paint();
  const off = [on('album-bonus', paint), on('account', paint)];
  albums.loadBonus();
  return { el: box, off: () => off.forEach((f) => f()) };
}

export function proposeBonus(a) {
  if (!account()) {
    sheet('Proposer un titre bonus', (b) => b.append(h('div', { style: { display: 'grid', gap: '18px' } }, h('p', { text: 'Connecte-toi pour proposer un titre. Il sera vérifié avant d’apparaître.' }), h('div.row-actions', h('a.btn.btn-main', { href: '#/compte', text: 'Se connecter' })))));
    return;
  }
  const boss = can('creator');
  sheet((boss ? 'Ajouter un titre bonus' : 'Proposer un titre bonus'), (b, s) => {
    const name = h('input.input', { maxlength: '160', autocomplete: 'off', required: true }), feat = h('input.input', { maxlength: '200', autocomplete: 'off' });
    const note = h('textarea.input', { rows: '3', maxlength: '300', placeholder: 'Quand et où il est sorti, par exemple' });
    const msg = h('p.note', { role: 'alert', style: { color: 'var(--danger)' } }), send = h('button.btn.btn-main', { type: 'submit', text: boss ? 'Ajouter' : 'Envoyer pour vérification' });
    b.append(h('form', { style: { display: 'grid', gap: '14px' }, onsubmit: async (e) => {
      e.preventDefault();
      const title = name.value.trim();
      if (!title) { name.focus(); return; }
      if (albums.rowsOf(a).some((t) => cat.fold(t[0]) === cat.fold(title))) { msg.textContent = 'Ce titre est déjà sur l’album.'; return; }
      send.disabled = true; msg.textContent = '';
      try {
        const r = await act('au_album_bonus_33', 'propose', { slug: a.slug, title, feat: feat.value.trim(), note: note.value.trim() });
        s.close(); toast(r?.direct ? 'Titre ajouté : il est en ligne.' : 'Merci : ton titre sera vérifié.');
        if (r?.direct) albums.loadBonus(true);
      } catch (err) { msg.textContent = err.message; send.disabled = false; }
    } }, h('p.note', { text: 'Album : ' + a.title }), field('Titre du morceau', name), field('Invités (facultatif)', feat), boss ? null : field('Précision (facultatif)', note), h('div.row-actions', send), msg));
  });
}

/** Créateur : corriger un bonus, le relier à un morceau d'un volume, ou le retirer. */
export function editBonus(a, r, after = () => {}) {
  sheet('Titre bonus', (b, s) => {
    const name = h('input.input', { value: r.t, maxlength: '160', autocomplete: 'off' }), feat = h('input.input', { value: r.f || '', maxlength: '200', autocomplete: 'off' });
    const where = h('select.input', h('option', { value: '', text: 'Pas dans un volume' }), cat.available().map((v) => h('optgroup', { label: v.label }, v.tracks.map((t) => h('option', { value: t.key, selected: t.key === r.k, text: t.number + '. ' + t.title })))));
    const done = async (text) => { s.close(); await albums.loadBonus(true); toast(text); after(); };
    const save = h('button.btn.btn-main', { type: 'button', text: 'Enregistrer', onclick: async () => {
      const title = name.value.trim(), f = feat.value.trim();
      if (!title) { name.focus(); return; }
      save.disabled = true;
      try {
        if (title !== r.t || f !== (r.f || '')) { await act('au_album_bonus_33', 'save', { id: r.id, title, feat: f }); forgetSongs(a.slug + '-bonus'); }
        if (where.value !== (r.k || '')) await act('au_album_bonus_33', 'link', { id: r.id, track: where.value });
        await done('Titre bonus enregistré.');
      } catch (e) { toast(e.message); save.disabled = false; }
    } });
    b.append(h('div', { style: { display: 'grid', gap: '14px' } }, h('p.note', { text: 'Album : ' + a.title }), field('Titre du morceau', name), field('Invités (vide si aucun)', feat), field('Déjà dans un volume', where),
      h('p.note', { text: 'Si tu choisis un morceau, toucher ce titre affiche « Ce morceau est déjà dans Avant l’usine », puis emmène dessus.' }),
      h('div.row-actions', save, h('button.btn.btn-danger', { type: 'button', text: 'Retirer', onclick: async () => {
        if (!(await confirm('Retirer ce titre bonus ?', '« ' + r.t + ' » et ses paroles seront effacés de « ' + a.title + ' ».', { ok: 'Retirer', danger: true }))) return;
        try { await act('au_album_bonus_33', 'remove', { id: r.id }); forgetSongs(a.slug + '-bonus'); await done('Titre bonus retiré.'); } catch (e) { toast(e.message); }
      } }))));
  });
}

// Studio 27.0 : chiffres exacts du site, et suppression / archive des synchronisations (créateur, vérifié par le serveur).
import { h } from '../../core/dom.js?v=202612261326';
import { act, rpc } from '../../core/api.js?v=202612261326';
import { on } from '../../core/bus.js?v=202612261326';
import * as cat from '../../core/catalog.js?v=202612261326';
import { forgetLyrics } from '../../core/lyrics.js?v=202612261326';
import { forgetCredits } from '../../core/credits.js?v=202612261326';
import { openPreview } from '../../core/preview.js?v=202612261326';
import { toast } from '../../ui/overlay.js?v=202612261326';

const title = (key) => cat.track(key)?.title || key;
const MODE = { highlight: 'mot par mot', blocks: 'phrase par phrase' };
const when = (iso) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const btn = (text, run, kind = '.btn-line') => h('button.btn.btn-sm' + kind, { type: 'button', text, onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await run(); } catch (err) { toast(err.message); } b.disabled = false; } });
const line = (main, sub, ...actions) => h('div.draft', h('div.draft-tx', h('strong', { text: main }), h('small', { text: sub })), actions.length ? h('div.row-actions', actions) : null);

/** Un seul bouton : la synchronisation quitte le site et part dans l'archive ; « Annuler » la remet aussitôt. */
export async function deleteSync(track, after) {
  const r = await act('au_sync_archive_27', 'delete', { track });
  const fresh = () => { forgetLyrics(track); forgetCredits(track); after?.(); };
  fresh();
  toast('Synchronisation supprimée, gardée dans tes archives.', { label: 'Annuler', run: () => act('au_sync_archive_27', 'restore', { id: r.id }).then(() => { fresh(); toast('Synchronisation remise en ligne.'); }).catch((e) => toast(e.message)) });
}

export async function synchronisations(box) {
  const [pub, old] = await Promise.all([act('au_sync_archive_27', 'published'), act('au_sync_archive_27', 'list')]);
  const again = () => synchronisations(box);
  box.replaceChildren(
    h('h3', { text: 'En ligne (' + pub.length + ')' }),
    ...(pub.length ? pub.map((p) => line(title(p.track), MODE[p.mode] + ' · ' + p.lines + ' phrases · ' + when(p.updated_at), btn('Supprimer', () => deleteSync(p.track, again), '.btn-danger'))) : [h('p.empty', { text: 'Aucune synchronisation en ligne.' })]),
    h('h3', { style: { marginTop: '14px' }, text: 'Archive des supprimées (' + old.length + ')' }),
    ...(old.length ? old.map((a) => line(title(a.track_key), MODE[a.sync_mode] + ' · ' + a.line_count + ' phrases · supprimée le ' + when(a.deleted_at) + (a.restored_at ? ' · déjà remise en ligne' : ''),
      a.data ? btn('Voir', () => openPreview(a.track_key, a.data)) : null,
      btn('Remettre en ligne', async () => { await act('au_sync_archive_27', 'restore', { id: a.id }); forgetLyrics(a.track_key); forgetCredits(a.track_key); toast('Synchronisation remise en ligne.'); again(); }))) : [h('p.empty', { text: 'Rien ici. Les synchronisations que tu supprimes sont gardées dans cette liste.' })]));
}

/** Chiffres comptés par le serveur, relus toutes les 30 secondes et dès que le catalogue change. */
export async function chiffres(box) {
  let open = '';
  const read = async () => {
    const all = (await rpc('au_counts_27')) || [];
    if (!all.length) throw new Error('Le serveur n’a renvoyé aucun morceau.');
    const n = (f) => all.filter(f);
    const sets = {
      total: ['Morceaux sur le site', all], lyrics: ['Avec paroles', n((t) => t.lyrics)], none: ['Sans paroles', n((t) => !t.lyrics)],
      synced: ['Synchronisés', n((t) => t.mode)], unsynced: ['Pas synchronisés', n((t) => !t.mode)],
      highlight: ['Mot par mot (highlight)', n((t) => t.mode === 'highlight')], blocks: ['Phrase par phrase (classique)', n((t) => t.mode === 'blocks')],
    };
    const ratio = (a, b, label) => h('div', { style: { display: 'grid', gap: '6px' } }, h('div.at-prog-tx', h('span', { text: label }), h('span', { text: Math.round((sets[a][1].length / Math.max(1, sets[b][1].length)) * 100) + ' %' })), h('span.draft-bar', { style: { maxWidth: 'none', height: '9px' } }, h('i', { style: { width: (sets[a][1].length / Math.max(1, sets[b][1].length)) * 100 + '%' } })));
    box.replaceChildren(
      h('div.counts', Object.entries(sets).map(([id, [label, list]]) => h('button.tile.count' + (id === 'total' ? '.big' : ''), { type: 'button', 'aria-expanded': String(open === id), onclick: () => { open = open === id ? '' : id; read(); } }, h('b', { text: String(list.length) }), h('span', { text: label })))),
      ratio('lyrics', 'total', 'Morceaux avec paroles'), ratio('synced', 'total', 'Morceaux synchronisés'),
      open ? h('div', { style: { display: 'grid', gap: '8px' } }, h('h3', { text: sets[open][0] }), sets[open][1].map((t) => h('a.choice', { href: '#/morceau/' + t.track }, h('span', { text: title(t.track) }), h('small', { text: 'Volume ' + t.volume })))) : h('p.note', { text: 'Touche un chiffre pour voir les morceaux. Mis à jour tout seul, dernière lecture à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '.' }));
  };
  await read();
  const off = on('catalog', () => read().catch(() => {}));
  const timer = setInterval(() => { if (!box.isConnected) { clearInterval(timer); off(); return; } if (!document.hidden) read().catch(() => {}); }, 30000);
}

// Studio 27.2 : morceaux prêts à être synchronisés, et titres bonus des albums officiels (créateur, vérifié par le serveur).
import { h } from '../../core/dom.js?v=202701011930';
import { act, rpc } from '../../core/api.js?v=202701011930';
import * as cat from '../../core/catalog.js?v=202701011930';
import * as albums from '../../core/albums.js?v=202701011930';
import { toast } from '../../ui/overlay.js?v=202701011930';
import { openBonus, editBonus, proposeBonus } from '../../ui/album-bonus.js?v=202701011930';

const btn = (text, run, kind = '.btn-line') => h('button.btn.btn-sm' + kind, { type: 'button', text, onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await run(); } catch (err) { toast(err.message); } b.disabled = false; } });
const line = (main, sub, ...actions) => h('div.draft', h('div.draft-tx', h('strong', { text: main }), sub ? h('small', { text: sub }) : null), h('div.row-actions', actions));

/** Morceaux qui ont des paroles et pas encore de synchronisation. */
export async function aSynchroniser(box) {
  const [all, queue] = await Promise.all([rpc('au_counts_27'), act('au_sync_moderation', 'queue').catch(() => null)]);
  const waiting = new Set((queue?.sync || []).filter((r) => !r.status || r.status === 'pending').map((r) => r.track_key));
  const placed = (key) => { let n = 0; for (const k of Object.keys(localStorage)) if (k.startsWith('au26-studio:') && k.includes(':' + key + ':')) { try { n = Math.max(n, JSON.parse(localStorage.getItem(k)).lines.filter((l) => l.end != null).length); } catch { /* brouillon illisible */ } } return n; };
  const ready = (all || []).filter((t) => t.lyrics && !t.mode && cat.track(t.track)), done = (all || []).filter((t) => t.mode).length;
  const sync = (key) => import('../community/studio.js?v=202701011930').then((m) => m.openStudio(key, { onClose: () => setTimeout(() => { if (box.isConnected) aSynchroniser(box).catch(() => {}); }, 400) }));
  const vols = [...new Set(ready.map((t) => t.volume))].sort((a, b) => a - b);
  box.replaceChildren(
    h('p', { text: ready.length ? ready.length + (ready.length > 1 ? ' morceaux ont leurs paroles et attendent' : ' morceau a ses paroles et attend') + ' une synchronisation. ' + done + (done > 1 ? ' sont déjà synchronisés.' : ' est déjà synchronisé.') : 'Tous les morceaux qui ont des paroles sont synchronisés.' }),
    ...vols.flatMap((v) => { const list = ready.filter((t) => t.volume === v).sort((a, b) => cat.track(a.track).number - cat.track(b.track).number); return [h('h3', { style: { marginTop: '10px' }, text: 'Volume ' + v + ' (' + list.length + ')' }),
      h('div', { style: { display: 'grid', gap: '8px' } }, list.map((t) => { const s = cat.track(t.track), n = placed(t.track);
        return line(s.number + '. ' + s.title, [waiting.has(t.track) ? 'Une proposition attend ta décision' : '', n ? 'Brouillon : ' + n + (n > 1 ? ' phrases placées' : ' phrase placée') : ''].filter(Boolean).join(' · '),
          btn(n ? 'Reprendre' : 'Synchroniser', () => sync(t.track), '.btn-main')); }))]; }));
}

export async function bonus(box) {
  if (!(await albums.loadBonus(true))) { box.replaceChildren(h('p.empty', { text: 'Le serveur n’a pas encore reçu cette nouveauté, ou ne répond pas. Réessaie plus tard.' })); return; }
  const queue = (await act('au_album_bonus_33', 'queue')) || [];
  const again = () => bonus(box).catch((e) => toast(e.message));
  const nameOf = (slug) => albums.album(slug)?.title || slug;
  const decide = async (r, status) => { await act('au_album_bonus_33', 'decide', { id: r.id, status }); toast(status === 'approved' ? 'Titre accepté : il est en ligne.' : 'Titre refusé.'); await again(); };
  const pick = h('select.input', { 'aria-label': 'Album' }, albums.all().map((a) => h('option', { value: a.slug, text: a.title })));
  const online = albums.all().filter((a) => albums.bonusOf(a)?.length);
  box.replaceChildren(
    h('h3', { text: 'Proposés par les membres (' + queue.length + ')' }),
    ...(queue.length ? queue.map((r) => line(r.t + (r.f ? ' (feat. ' + r.f + ')' : ''), [nameOf(r.slug), r.profile?.nickname || 'Membre', r.note].filter(Boolean).join(' · '), btn('Accepter', () => decide(r, 'approved'), '.btn-main'), btn('Refuser', () => decide(r, 'rejected')))) : [h('p.empty', { text: 'Aucune proposition en attente.' })]),
    h('h3', { style: { marginTop: '14px' }, text: 'Ajouter un titre' }),
    h('div.cover-link', pick, h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Ajouter à cet album', onclick: () => proposeBonus(albums.album(pick.value)) })),
    h('h3', { style: { marginTop: '14px' }, text: 'En ligne' }),
    ...(online.length ? online.flatMap((a) => [h('p.note', { text: a.title }), ...albums.bonusOf(a).map((r) => line(r.t + (r.f ? ' (feat. ' + r.f + ')' : ''), r.k ? 'Relié au volume ' + r.k.split(':')[0] + ' : ' + (cat.track(r.k)?.title || r.k) : 'Pas relié à un volume',
      btn('Modifier ou relier', () => editBonus(a, r, again), '.btn-main'), r.k ? null : btn('Paroles', () => openBonus(a, r))))]) : [h('p.empty', { text: 'Aucun titre bonus pour le moment.' })]));
}

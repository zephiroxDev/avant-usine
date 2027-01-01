// Outils du Studio. Chaque fonction reçoit le conteneur de l'outil et le remplit.
import { h } from '../../core/dom.js?v=202701012200';
import { act, rpc, client } from '../../core/api.js?v=202701012200';
import * as cat from '../../core/catalog.js?v=202701012200';
import { sheet, toast, confirm } from '../../ui/overlay.js?v=202701012200';
import { forgetLyrics, dress, isSung } from '../../core/lyrics.js?v=202701012200';
import { forgetCredits } from '../../core/credits.js?v=202701012200';
import { openPreview, withText, diffLines } from '../../core/preview.js?v=202701012200';
import { fillSign, refreshLyrics } from '../../core/passages.js?v=202701012200';
import { markSheet, openPassage } from '../../ui/passage.js?v=202701012200';
import { autoRepeat } from '../../core/paste.js?v=202701012200';

const when = (iso) => { try { return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
const title = (key) => cat.track(key)?.title || key || 'Morceau';
const who = (r) => r.profile?.nickname || r.nickname || r.author_name || r.author?.nickname || (typeof r.author === 'string' ? r.author : '') || r.user_nickname || 'Membre';
const empty = (text) => h('p.empty', { text });
const row = (main, sub, ...actions) => h('div.choice', { style: { alignItems: 'flex-start', padding: '14px 16px', minHeight: '0', flexWrap: 'wrap', cursor: 'default' } },
  h('span', { style: { display: 'grid', gap: '4px', minWidth: '0', flex: '1 1 260px' } }, h('span', { text: main }), sub ? h('small', { style: { whiteSpace: 'pre-line' }, text: sub }) : null),
  actions.length ? h('span.row-actions', { style: { flex: 'none' } }, actions) : null);
// Bouton à contour : visible sur le fond des cartes (le fond « soft » s'y confondait).
const btn = (text, run, kind = '.btn-line') => h('button.btn.btn-sm' + kind, { type: 'button', text, onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await run(); } catch (err) { toast(err.message); } finally { b.disabled = false; } } });
function ask(titleText, label, { ok = 'Valider', value = '', multiline = true, required = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    sheet(titleText, (b, s) => {
      const input = multiline ? h('textarea.input', { maxlength: '1000' }) : h('input.input', { maxlength: '200', value });
      if (multiline) input.value = value;
      b.append(h('form', { style: { display: 'grid', gap: '12px' }, onsubmit: (e) => { e.preventDefault(); if (required && !input.value.trim()) { input.focus(); return; } done = true; resolve(input.value.trim()); s.close(); } },
        h('label.field', h('span', { text: label }), input), h('div.row-actions', h('button.btn.btn-main', { type: 'submit', text: ok }))));
    }, { onClose: () => { if (!done) resolve(null); } });
  });
}

/* ---------- À traiter ----------
   27.0 : « Voir le rendu » montre la proposition dans le vrai lecteur. Une proposition publiée ou refusée quitte la liste
   aussitôt, avant même la réponse du serveur (elle revient si l'envoi échoue). */
const fresh = (key) => { forgetLyrics(key); forgetCredits(key); };
/** Décision : la carte part tout de suite ; en cas d'erreur, elle revient et le message s'affiche. */
async function settle(card, run, done) {
  card.classList.add('leaving');
  try { await run(); } catch (e) { card.classList.remove('leaving'); throw e; }
  setTimeout(() => { const list = card.parentElement; card.remove(); if (list && !list.children.length) list.append(empty('Tout est traité.')); }, 260);
  toast(done);
}
const reason = (what) => ask('Refuser', 'Explique ce qu’il faut reprendre (le membre le verra)', { ok: what, required: true });
const group = (name, list, cards, none) => [h('h3', { text: name }), h('div', { style: { display: 'grid', gap: '10px' } }, list.length ? cards : [empty(none)])];
/** Carte d'une proposition, avec les trois mêmes boutons partout. */
function proposal({ key, sub, extra, render, approve, refuse }) {
  const card = h('div.tile.proposal', h('strong', { text: title(key) }), h('p.note', { text: sub }), extra || null,
    h('div.row-actions', btn('Voir le rendu', async () => openPreview(key, await render(), [['Publier', yes, true], ['Refuser', no]]), '.btn-main'), btn('Publier', yes), btn('Refuser', no)));
  function yes() { return settle(card, approve, 'Publié : c’est en ligne.').then(() => fresh(key)); }
  async function no() { const note = await reason('Refuser'); if (note == null) return false; await settle(card, () => refuse(note), 'Proposition refusée.'); return true; }
  return card;
}

export async function synchros(box) {
  const [q, voices] = await Promise.all([act('au_sync_moderation', 'queue'), act('au_couplets_27', 'queue').catch(() => [])]);
  const sync = (q?.sync || []).filter((r) => !r.status || r.status === 'pending');
  const files = (q?.files || []).filter((f) => !['accepted', 'rejected', 'archived'].includes(f.status));
  box.replaceChildren(
    ...group('Synchronisations', sync, sync.map((r) => {
      let detail = null;
      const read = async () => (detail ||= await act('au_sync', 'review', { id: r.id }));
      return proposal({ key: r.track_key, sub: who(r) + ' · ' + when(r.created_at) + (r.correction_of ? ' · correction' : '') + (r.note ? '\n' + r.note : ''),
        render: read,
        approve: async () => { const d = await read(); await act('au_sync', 'approve', { id: d.id, revision: d.revision, sync_mode: d.sync_mode || 'highlight', curves: d.curves, times: d.times, note: '' }); },
        refuse: async (note) => { const d = await read(); await act('au_sync', 'reject', { id: d.id, revision: d.revision, note }); } });
    }), 'Aucune synchronisation en attente.'),
    ...group('Qui chante quoi', voices || [], (voices || []).map((r) => proposal({ key: r.track_key, sub: who(r) + ' · ' + when(r.created_at) + ' · ' + r.artists.map((a) => a.name).join(', '),
      render: async () => {
        const pub = await act('au_sync', 'published', { track: r.track_key }).catch(() => null);
        if (pub?.lines?.length === r.lines.length && Array.isArray(pub.tracks)) return { ...pub, tracks: r.artists.map((a) => ({ ...a, artist: true })), line_tracks: r.line_tracks };
        return dress({ synced: false, lines: r.lines.filter(isSung) }, r);
      },
      approve: () => act('au_couplets_27', 'decide', { id: r.id, status: 'approved' }),
      refuse: (note) => act('au_couplets_27', 'decide', { id: r.id, status: 'rejected', note }) })), 'Aucune attribution en attente.'),
    ...group('Fichiers reçus', files, files.map((f) => {
      const card = row(title(f.track_key) + ' · ' + (f.file_name || 'fichier'), who(f) + ' · ' + when(f.created_at),
        btn('Refuser', async () => { const note = await reason('Refuser'); if (note == null) return; await settle(card, () => act('au_sync_files_api', 'decide', { id: f.id, revision: f.revision, status: 'rejected', note }), 'Fichier refusé.'); }),
        btn('Retirer de ma liste', () => settle(card, () => act('au_sync_moderation', 'archive', { kind: 'file', id: f.id }), 'Retiré de ta liste.')));
      return card;
    }), 'Aucun fichier en attente.'),
    files.length ? h('p.note', { text: 'Ces fichiers n’ont pas pu être lus tout seuls. Pour en publier un, ouvre l’' }, h('a', { href: '../ancien.html', style: { color: 'var(--accent)', fontWeight: '600' }, text: 'ancien Studio' }), '.') : null);
}

/** Texte avec ce qui change : enlevé en rouge, ajouté en vert. */
function changes(before, after) {
  const d = diffLines(before, after), plus = d.filter((x) => x[0] === '+').length, less = d.filter((x) => x[0] === '-').length;
  return h('details.changes', h('summary', { text: before.trim() ? plus + ' ligne' + (plus > 1 ? 's' : '') + ' ajoutée' + (plus > 1 ? 's' : '') + ', ' + less + ' enlevée' + (less > 1 ? 's' : '') : 'Nouveau texte · ' + plus + ' lignes' }),
    h('div.diff', d.map(([k, t]) => h('p' + (k === '+' ? '.add' : k === '-' ? '.del' : ''), { text: (k === '=' ? '' : k === '+' ? '+ ' : '− ') + t }))));
}

export async function paroles(box) {
  const [rows, old] = await Promise.all([act('au_lyrics_27', 'queue'), act('au_release22', 'proposals').catch(() => [])]);
  const past = (old || []).filter((r) => r.status === 'pending');
  const render = async (key, body) => { const r = await withText(key, body); if (r.note) toast(r.note); return r.data; };
  const all = [
    ...(rows || []).map((r) => proposal({ key: r.track_key, sub: (r.current ? 'Modification' : 'Ajout') + ' · ' + who(r) + ' · ' + when(r.created_at), extra: changes(r.current || '', r.body || ''),
      render: () => render(r.track_key, r.body),
      approve: async () => { const d = await act('au_lyrics_27', 'decide', { id: r.id, revision: r.revision, status: 'approved' }); cat.loadCatalog(true); if (d?.sync === 'ancienne') setTimeout(() => toast('Le nombre de phrases a changé : la synchronisation de « ' + title(r.track_key) + ' » est à refaire.'), 2600); },
      refuse: (note) => act('au_lyrics_27', 'decide', { id: r.id, revision: r.revision, status: 'rejected', note }) })),
    ...past.map((r) => proposal({ key: r.track, sub: 'Correction · ' + when(r.created_at) + (r.note ? '\n' + r.note : ''), extra: changes(r.original || '', r.replacement || ''),
      render: () => render(r.track, r.replacement),
      approve: () => act('au_release22', 'decide', { id: r.id, status: 'approved' }),
      refuse: () => act('au_release22', 'decide', { id: r.id, status: 'rejected' }) }))];
  box.replaceChildren(h('div', { style: { display: 'grid', gap: '10px' } }, all.length ? all : [empty('Aucune proposition de paroles en attente.')]));
}

/** 27.3 : réponses proposées pour les « ⸬ ». Les réponses identiques sont regroupées ; rien ne change en ligne sans ta décision. */
export async function passages(box) {
  const rows = (await act('au_gaps_34', 'queue')) || [];
  const pick = h('select.input', { 'aria-label': 'Morceau' }, cat.available().map((v) => h('optgroup', { label: v.label }, v.tracks.map((t) => h('option', { value: t.key, text: t.number + '. ' + t.title })))));
  const list = h('div', { style: { display: 'grid', gap: '10px' } }, rows.length ? rows.map((r) => {
    const card = h('div.tile.proposal', h('strong', { text: title(r.track) }), h('p.gap-row', { text: r.line }),
      r.answers.map((a) => {
        const p = { track: r.track, line: r.line, nth: r.nth, body: a.body };
        const line = h('div.gap-answer', h('p', { text: '« ' + a.body + ' »' }), h('p.note', { text: a.votes > 1 ? a.votes + ' personnes ont entendu ça' : (a.author?.nickname || 'Membre') }), h('p.note', { text: fillSign(r.line, r.nth, a.body) }),
          h('div.row-actions', btn('Publier', async () => { await act('au_gaps_34', 'decide', { ...p, status: 'approved' }); refreshLyrics(r.track); toast('Publié : c’est en ligne.'); await passages(box); }, '.btn-main'),
            btn('Corriger et publier', async () => { const body = await ask('Corriger', 'Texte du passage', { ok: 'Publier', value: a.body, multiline: false, required: true }); if (!body) return; await act('au_gaps_34', 'decide', { ...p, body, status: 'approved' }); refreshLyrics(r.track); toast('Publié : c’est en ligne.'); await passages(box); }),
            btn('Refuser', async () => { await act('au_gaps_34', 'decide', { ...p, status: 'rejected' }); toast('Réponse refusée.'); await passages(box); })));
        return line;
      }),
      h('div.row-actions', h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Réécouter', onclick: () => openPassage(r.track, r.line, r.nth, () => passages(box)) })));
    return card;
  }) : [empty('Aucune réponse en attente.')]);
  box.replaceChildren(list, h('div.tile', h('h3', { text: 'Marquer un passage' }), h('p', { text: 'Paroles déjà en ligne : choisis le morceau, puis touche toi-même les mots incompréhensibles.' }), h('label.field', h('span', { text: 'Morceau' }), pick),
    h('div.row-actions', h('button.btn.btn-line', { type: 'button', text: 'Choisir les mots', onclick: () => markSheet(pick.value) }))));
}

export async function signalements(box) {
  const rows = (await act('au_moderation_v12', 'reports')) || [];
  box.replaceChildren(h('div', { style: { display: 'grid', gap: '10px' } }, ...(rows.length ? rows.map((r) => {
    const done = (hide) => settle(card, async () => { if (hide) await act('au_social', 'comment_hide', { id: r.reference }); await act('au_moderation_v12', 'report_resolve', { id: r.id }); }, hide ? 'Commentaire masqué.' : 'Signalement classé.');
    const card = row((r.kind === 'comment' ? 'Commentaire' : 'Message privé') + ' de ' + (r.target_profile?.nickname || 'Membre'), '« ' + (r.snapshot || '') + ' »\nRaison : ' + (r.reason || '') + '\nSignalé par ' + who(r) + ' · ' + when(r.created_at),
      r.kind === 'comment' ? btn('Masquer', () => done(true), '.btn-main') : null, btn('Classer', () => done(false)));
    return card;
  }) : [empty('Aucun signalement en attente.')])));
}

export async function candidatures(box) {
  const rows = (await act('au_moderation_v12', 'applications')) || [];
  box.replaceChildren(...(rows.length ? rows.map((r) => row(who(r) + ' · ' + (r.status || 'en attente'), (r.body || '') + '\n' + when(r.created_at),
    btn('Accepter', async () => { await act('au_moderation_v12', 'application_status', { id: r.id, status: 'accepted' }); toast('Candidature acceptée.'); candidatures(box); }, '.btn-main'),
    btn('Refuser', async () => { await act('au_moderation_v12', 'application_status', { id: r.id, status: 'rejected' }); toast('Candidature refusée.'); candidatures(box); }),
    btn('Supprimer', async () => { if (!(await confirm('Supprimer cette candidature ?', 'Elle disparaîtra définitivement.', { ok: 'Supprimer', danger: true }))) return; await act('au_moderation_v12', 'application_delete', { id: r.id }); candidatures(box); })))
    : [empty('Aucune candidature.')]));
}

/* ---------- Catalogue ---------- */
export async function catalogue(box) {
  const vols = (await rpc('au_catalog_admin')) || [];
  box.replaceChildren(...vols.map((v) => {
    const doc = v.draft || v.published || {};
    const hasDraft = !!v.draft && JSON.stringify(v.draft) !== JSON.stringify(v.published);
    return row('Volume ' + v.number + (hasDraft ? ' · brouillon non publié' : ''), (doc.tracks?.length || 0) + ' morceaux · révision ' + v.revision,
      btn('Modifier', () => editVolume(v)));
  }));

  function editVolume(v) {
    const doc = JSON.parse(JSON.stringify(v.draft || v.published || { number: v.number, tracks: [] }));
    sheet('Volume ' + v.number, (b, s) => {
      const list = h('div', { style: { display: 'grid', gap: '8px' } });
      const paint = () => list.replaceChildren(...(doc.tracks || []).map((t) => row(t.number + '. ' + t.title, t.lyrics ? 'Paroles enregistrées' : 'Sans paroles', btn('Modifier', () => editTrack(t, paint)))));
      paint();
      const save = (publish) => btn(publish ? 'Publier' : 'Enregistrer le brouillon', async () => {
        if (publish && !(await confirm('Publier le volume ' + v.number + ' ?', 'Les modifications seront visibles par tout le monde.', { ok: 'Publier' }))) return;
        const r = await rpc('au_catalog_save', { p_number: v.number, p_document: doc, p_revision: v.revision, p_publish: publish });
        v.revision = r?.revision ?? v.revision + 1;
        toast(publish ? 'Volume publié.' : 'Brouillon enregistré.');
        if (publish) s.close();
      }, publish ? '.btn-main' : '.btn-line');
      b.append(list, h('div.row-actions', save(false), save(true)));
    });
  }

  function editTrack(t, after) {
    sheet(t.title, (b, s) => {
      const name = h('input.input', { value: t.title || '', maxlength: '200' });
      const lyrics = h('textarea.input', { style: { minHeight: '240px' }, spellcheck: 'true' }); lyrics.value = t.lyrics || '';
      autoRepeat(lyrics);
      b.append(h('form', { style: { display: 'grid', gap: '12px' }, onsubmit: (e) => { e.preventDefault(); t.title = name.value.trim(); t.lyrics = lyrics.value; delete t.genius; s.close(); after(); toast('Modifié ici : enregistre le brouillon ou publie pour le garder.'); } },
        h('label.field', h('span', { text: 'Titre' }), name),
        h('label.field', h('span', { text: 'Paroles' }), lyrics),
        h('div.row-actions', h('button.btn.btn-main', { type: 'submit', text: 'Appliquer' }))));
    });
  }
}

export async function audio(box) {
  // Le serveur renvoie une empreinte sonore par morceau : deux empreintes identiques = le même fichier audio.
  const rows = (await act('au_audio_audit', 'list')) || [];
  const groups = new Map();
  for (const r of rows) { if (!r.signature) continue; const k = JSON.stringify(r.signature); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const dupes = [...groups.values()].filter((g) => g.length > 1);
  const known = new Set(rows.map((r) => r.track_key));
  const missing = cat.allTracks().filter((t) => !known.has(t.key));
  box.replaceChildren(
    h('p.note', { text: rows.length + ' morceaux analysés sur ' + cat.trackCount() + '.' }),
    h('h3', { text: 'Doublons' }),
    ...(dupes.length ? dupes.map((g) => row(g.map((r) => title(r.track_key)).join(' = '), g.map((r) => decodeURIComponent((r.src || '').split('/').pop() || '')).join('\n'))) : [empty('Aucun doublon : chaque morceau a un audio différent.')]),
    h('h3', { style: { marginTop: '12px' }, text: 'Pas encore analysés' }),
    ...(missing.length ? missing.map((t) => row(t.title, t.volume.label + ', piste ' + t.number)) : [empty('Tous les morceaux ont été analysés.')]));
}

export async function avantPremieres(box) {
  const codes = (await act('au_activation', 'admin')) || [];
  box.replaceChildren(
    h('div.row-actions', btn('Créer un code', async () => {
      // Création en trois questions ; le code n'est montré qu'une fois.
      const feature = await ask('Nouveau code', 'Fonctionnalité concernée (identifiant)', { ok: 'Suivant', multiline: false, required: true }); if (feature == null) return;
      const days = await ask('Durée', 'Nombre de jours de validité', { ok: 'Suivant', multiline: false, value: '7', required: true }); if (days == null) return;
      const uses = await ask('Utilisations', 'Nombre maximum d’utilisations', { ok: 'Créer', multiline: false, value: '10', required: true }); if (uses == null) return;
      const r = await act('au_activation', 'create', { feature, days: Number(days), uses: Number(uses) });
      await sheet('Code créé', (b) => b.append(h('p', { text: 'Note ce code, il ne sera plus affiché :' }), h('p', { style: { fontFamily: 'monospace', fontSize: '24px' }, text: r?.code || JSON.stringify(r) })));
      avantPremieres(box);
    }, '.btn-main')),
    ...(codes.length ? codes.map((c) => row(c.feature + (c.disabled ? ' · désactivé' : ''), 'Utilisé ' + (c.uses || 0) + ' / ' + (c.max_uses || '∞') + ' · expire le ' + when(c.expires_at),
      c.disabled ? null : btn('Désactiver', async () => { await act('au_activation', 'disable', { id: c.id }); avantPremieres(box); }),
      btn('Ouvrir à tous', async () => { if (!(await confirm('Ouvrir « ' + c.feature + ' » à tout le monde ?', 'La fonctionnalité deviendra publique.', { ok: 'Ouvrir' }))) return; await act('au_activation', 'public', { feature: c.feature, enabled: true }); toast('Fonctionnalité ouverte.'); })))
      : [empty('Aucun code d’avant-première.')]));
}

/* ---------- Communauté ---------- */
export async function membres(box) {
  const input = h('input.input', { type: 'search', placeholder: 'Pseudo ou adresse', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Chercher un membre' });
  const list = h('div', { style: { display: 'grid', gap: '8px' } });
  box.replaceChildren(input, list);
  let timer = 0;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 300); });
  load();
  async function load() {
    const q = input.value.trim();
    let rows;
    try { rows = (await act('au_moderation_v12', 'members', { query: q, offset: 0 })) || []; }
    catch (e) { list.replaceChildren(empty(e.message)); return; }
    if (q !== input.value.trim()) return; // réponse d'une recherche déjà remplacée
    list.replaceChildren(...(rows.length ? rows.map((m) => row((m.nickname || m.profile?.nickname || 'Membre') + (m.moderator ? ' · modérateur' : '') + (m.sanction ? ' · suspendu' : ''), (m.created_at ? 'Inscrit le ' + when(m.created_at) : ''),
      btn('Suspendre', async () => { const minutes = await ask('Suspendre', 'Durée en minutes (ex. 1440 = 1 jour)', { ok: 'Suivant', multiline: false, value: '1440', required: true }); if (minutes == null) return; const reason = await ask('Raison', 'Explique la raison (visible par le membre)', { ok: 'Suspendre', required: true }); if (reason == null) return; await act('au_moderation_v12', 'sanction', { id: m.id, kind: 'temporary', minutes: Number(minutes), reason }); toast('Membre suspendu.'); load(); }),
      m.sanction ? btn('Lever la suspension', async () => { await act('au_moderation_v12', 'restore', { id: m.id }); toast('Suspension levée.'); load(); }) : null,
      btn(m.moderator ? 'Retirer modérateur' : 'Nommer modérateur', async () => { await act('au_moderation_v12', 'moderator_set', { id: m.id, enabled: !m.moderator }); toast('Rôle mis à jour.'); load(); })))
      : [empty('Aucun membre trouvé.')]));
  }
}

export async function contenus(box) {
  let kind = 'annotations';
  const tabs = h('div.row-actions');
  const list = h('div', { style: { display: 'grid', gap: '8px' } });
  box.replaceChildren(tabs, list);
  paint();
  async function paint() {
    tabs.replaceChildren(...[['annotations', 'Explications'], ['posts', 'Publications']].map(([id, label]) => h('button.chip', { type: 'button', 'aria-pressed': String(id === kind), text: label, onclick: () => { kind = id; paint(); } })));
    const now = kind;
    let rows;
    try { rows = (await rpc('au_admin_list', { p_kind: now, p_offset: 0 })) || []; }
    catch (e) { list.replaceChildren(empty(e.message)); return; }
    if (now !== kind) return;
    const items = Array.isArray(rows) ? rows : rows.items || [];
    list.replaceChildren(...(items.length ? items.map((r) => row((r.title || r.quote || title(r.song_key || r.track_key)) + (r.hidden_at ? ' · masqué' : ''), (r.body || '') + '\n' + (r.author_name || '') + ' · ' + when(r.created_at),
      btn(r.hidden_at ? 'Réafficher' : 'Masquer', async () => { await rpc('au_admin_moderate', { p_kind: kind, p_id: r.id, p_hidden: !r.hidden_at }); paint(); })))
      : [empty('Rien à afficher.')]));
  }
}

export async function journal(box) {
  const rows = (await act('au_repertoire', 'journal')) || [];
  box.replaceChildren(...(rows.length ? rows.map((r) => row(title(r.track_key), (r.nickname || 'Membre') + ' : ' + (r.old_date || 'aucune') + ' → ' + (r.new_date || 'aucune') + ' · ' + when(r.created_at))) : [empty('Aucune modification.')]));
}

/* ---------- Communication ---------- */
const STATE = { draft: 'brouillon', scheduled: 'programmée', paused: 'en pause', finished: 'terminée' };
const TOPIC = { patches: 'Nouveautés', community: 'Communauté', lyrics: 'Paroles', return: 'Retour', download: 'Applications' };
export async function campagnes(box) {
  const rows = (await act('au_release22', 'campaigns')) || [];
  box.replaceChildren(
    h('div.row-actions', btn('Nouvelle campagne', () => edit({}), '.btn-main')),
    ...(rows.length ? rows.map((c) => row((c.title || 'Sans titre').trim() + ' · ' + (STATE[c.state] || c.state || ''), (TOPIC[c.topic] || c.topic || '') + (c.due_at ? ' · prévue le ' + when(c.due_at) : '') + (c.claimed ? ' · ' + c.claimed + ' envoi' + (c.claimed > 1 ? 's' : '') : ''),
      btn('Dupliquer', () => edit(c)),
      c.state === 'scheduled' ? btn('Suspendre', async () => { await act('au_release22', 'campaign_state', { id: c.id, state: 'paused' }); campagnes(box); })
        : c.state === 'finished' ? null
        : btn('Programmer', async () => { if (!(await confirm('Programmer « ' + (c.title || 'cette campagne') + ' » ?', 'Elle partira à la date prévue, uniquement aux membres qui ont accepté ce sujet.', { ok: 'Programmer' }))) return; await act('au_release22', 'campaign_state', { id: c.id, state: 'scheduled' }); campagnes(box); }, '.btn-main')))
      : [empty('Aucune campagne.')]));

  function edit(c) {
    // Le serveur crée toujours une nouvelle campagne (brouillon) : « Dupliquer » repart d'une existante.
    sheet(c.id ? 'Nouvelle campagne à partir de celle-ci' : 'Nouvelle campagne', (b, s) => {
      const t = h('input.input', { value: c.title || '', maxlength: '100' });
      const body = h('textarea.input', { maxlength: '1000' }); body.value = c.body || '';
      const topic = h('select.input', [['patches', 'Nouveautés'], ['community', 'Communauté'], ['lyrics', 'Paroles'], ['return', 'Retour'], ['download', 'Applications']].map(([v, l]) => h('option', { value: v, selected: c.topic === v, text: l })));
      const due = h('input.input', { type: 'datetime-local', value: c.due_at ? new Date(new Date(c.due_at) - new Date(c.due_at).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '' });
      b.append(h('form', { style: { display: 'grid', gap: '12px' }, onsubmit: async (e) => {
        e.preventDefault();
        try { await act('au_release22', 'campaign_save', { title: t.value.trim(), body: body.value.trim(), topic: topic.value, due_at: due.value ? new Date(due.value).toISOString() : null }); s.close(); toast('Brouillon de campagne enregistré.'); campagnes(box); }
        catch (err) { toast(err.message); }
      } }, h('label.field', h('span', { text: 'Titre' }), t), h('label.field', h('span', { text: 'Message' }), body), h('label.field', h('span', { text: 'Sujet' }), topic), h('label.field', h('span', { text: 'Date d’envoi' }), due),
        h('p.note', { text: 'Rien n’est envoyé tant que la campagne n’est pas programmée. Elle ne part qu’aux membres qui ont accepté ce sujet.' }),
        h('div.row-actions', h('button.btn.btn-main', { type: 'submit', text: 'Enregistrer' }))));
    });
  }
}

export async function tests(box) {
  const c = await client();
  const { data: s } = await c.auth.getSession();
  const token = s?.session?.access_token;
  const call = (body) => fetch('https://djjfzymrkncwhrocpxjo.supabase.co/functions/v1/beta-builds', { method: 'POST', headers: { apikey: 'sb_publishable_hR4vWksXYg3TUofHVQMtLQ_q5JIHXdX', 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) }).then(async (r) => { const d = await r.json().catch(() => null); if (!r.ok) throw new Error(typeof d?.error === 'string' && !/_/.test(d.error) ? d.error : 'Service indisponible.'); return d; });
  let st = null;
  try { st = await call({ action: 'code_status' }); } catch (e) { box.replaceChildren(empty(e.message)); return; }
  box.replaceChildren(
    h('p', { text: st?.configured || st?.has_code ? 'Un code d’accès est défini.' : 'Aucun code d’accès n’est défini : les versions de test ne peuvent pas être téléchargées.' }),
    h('div.row-actions', btn('Définir un nouveau code', async () => {
      const code = await ask('Nouveau code', 'Code à 6 chiffres', { ok: 'Enregistrer', multiline: false, required: true });
      if (code == null) return;
      if (!/^\d{6}$/.test(code)) { toast('Le code doit contenir exactement 6 chiffres.'); return; }
      await call({ action: 'set_code', code }); toast('Code enregistré.'); tests(box);
    }, '.btn-main')));
}

/* ---------- Site ---------- */
const FEATURES = [['all', 'Tout le site'], ['ecoute', 'Écoute'], ['paroles', 'Paroles'], ['annotations', 'Explications'], ['sync_studio', 'Synchronisation'], ['sync_files', 'Envoi de fichiers'], ['moderation', 'Modération'], ['communaute', 'Communauté'], ['comments', 'Commentaires'], ['messages', 'Messages'], ['profiles', 'Profils'], ['decouvrir', 'Histoires et archives'], ['rankings', 'Pépites'], ['blindtest', 'Blind Test'], ['repertoire', 'Chronologie'], ['statistiques', 'Statistiques'], ['summaries', 'Résumés'], ['trophies', 'Trophées'], ['sharing', 'Partage'], ['bibliotheque', 'Bibliothèque'], ['backup_export', 'Sauvegarde (export)'], ['backup_import', 'Sauvegarde (import)'], ['telechargements', 'Téléchargements'], ['accounts', 'Comptes']];
export async function fermetures(box) {
  const r = await act('au_maintenance_19', 'read');
  const s = r?.settings || {};
  box.replaceChildren(...FEATURES.map(([key, label]) => {
    const cur = s[key];
    return row(label + (cur?.closed ? ' · fermé' : ''), cur?.closed ? cur.message : 'Ouvert',
      cur?.closed
        ? btn('Rouvrir', async () => { await act('au_maintenance_19', 'set', { key, closed: false, message: cur.message || 'Réouvert.' }); toast(label + ' rouvert.'); fermetures(box); }, '.btn-main')
        : btn('Fermer', async () => { const message = await ask('Fermer « ' + label + ' »', 'Message affiché aux visiteurs (1 à 1000 caractères)', { ok: 'Fermer', required: true }); if (message == null) return; await act('au_maintenance_19', 'set', { key, closed: true, message }); toast(label + ' fermé.'); fermetures(box); }, '.btn-danger'));
  }));
}

export async function visites(box) {
  let id = ''; try { id = localStorage.getItem('au221-visit-browser') || crypto.randomUUID(); } catch { id = crypto.randomUUID(); }
  const r = await rpc('au_visit_count_22_1', { p_browser: id.replace(/"/g, ''), p_touch: false });
  box.replaceChildren(h('p', { style: { fontFamily: 'var(--display)', fontWeight: '600', fontSize: '44px' }, text: Number(r?.total || 0).toLocaleString('fr-FR') }), h('p.note', { text: 'Navigateurs différents venus sur le site (une visite par navigateur).' }));
}

// 26.2 : outils des propositions d'infos et des volumes en préparation.
export { infos, preparation } from './prep-tools.js?v=202701012200';
export { chiffres, synchronisations } from './sync-tools.js?v=202701012200';
export { aSynchroniser, bonus } from './bonus-tools.js?v=202701012200';
export { couplets } from './couplets.js?v=202701012200';
export { pochettes } from './covers.js?v=202701012200';

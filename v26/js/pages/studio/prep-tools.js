// Studio 26.2 : propositions de modification des infos d'un morceau, et volumes préparés à l'avance.
// Les droits (créateur) sont vérifiés par le serveur à chaque appel.
import { h } from '../../core/dom.js?v=202612312330';
import { act } from '../../core/api.js?v=202612312330';
import * as cat from '../../core/catalog.js?v=202612312330';
import { sheet, toast, confirm } from '../../ui/overlay.js?v=202612312330';
import { officialPrep, editOfficial } from './official-prep.js?v=202612312330';
import { rich } from '../../ui/links.js?v=202612312330';

const when = (iso) => { try { return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
const title = (key) => cat.track(key)?.title || key || 'Morceau';
const empty = (text) => h('p.empty', { text });
const row = (main, sub, ...actions) => h('div.choice', { style: { alignItems: 'flex-start', padding: '14px 16px', minHeight: '0', flexWrap: 'wrap', cursor: 'default' } },
  h('span', { style: { display: 'grid', gap: '4px', minWidth: '0', flex: '1 1 260px' } }, h('span', { text: main }), sub ? h('small', { style: { whiteSpace: 'pre-line' }, text: sub }) : null),
  actions.length ? h('span.row-actions', { style: { flex: 'none' } }, actions) : null);
const btn = (text, run, kind = '.btn-line') => h('button.btn.btn-sm' + kind, { type: 'button', text, onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await run(); } catch (err) { toast(err.message); } finally { b.disabled = false; } } });

/* ---------- Propositions de modification des infos ---------- */
export async function infos(box) {
  const rows = (await act('au_info_proposals_26', 'queue')) || [];
  const kind = (r) => [r.proposed_title !== r.original_title ? 'titre' : '', r.proposed_feat !== r.original_feat ? 'featuring' : ''].filter(Boolean).join(' et ') || 'infos';
  const full = (t, f) => (t || '—') + (f ? ' (feat. ' + f + ')' : '');
  box.replaceChildren(...(rows.length ? rows.map((r) => h('div.tile', { style: { gap: '10px' } },
    h('p.eyebrow', { text: title(r.track_key) + ' · ' + kind(r) }),
    h('dl.dl',
      h('dt', { text: 'Actuel' }), h('dd', { style: { color: 'var(--muted)' }, text: full(r.original_title, r.original_feat) }),
      h('dt', { text: 'Proposé' }), h('dd', { style: { color: 'var(--ink)', fontWeight: '600' }, text: full(r.proposed_title, r.proposed_feat) }),
      r.note ? h('dt', { text: 'Note' }) : null, r.note ? h('dd.ugc', rich(r.note)) : null),
    h('p.note', { text: 'Proposé par ' + (r.nickname || 'Membre') + ' · ' + when(r.created_at) }),
    h('div.row-actions',
      btn('Accepter', async () => {
        if (!(await confirm('Accepter cette modification ?', 'Le morceau s’appellera « ' + full(r.proposed_title, r.proposed_feat) + ' » pour tout le monde.', { ok: 'Accepter' }))) return;
        await act('au_info_proposals_26', 'decide', { id: r.id, status: 'accepted' }); toast('Modification appliquée.'); infos(box);
      }, '.btn-main'),
      btn('Refuser', async () => { await act('au_info_proposals_26', 'decide', { id: r.id, status: 'rejected' }); toast('Proposition refusée.'); infos(box); }))))
    : [empty('Aucune proposition de modification en attente.')]));
}

/* ---------- Volumes en préparation ---------- */
const pad = (n) => String(n).padStart(2, '0');
const toLocalInput = (iso) => { if (!iso) return ''; const d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : '');
const zone = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'de l’appareil'; } catch { return 'de l’appareil'; } })();
const ARCHIVE = /^https:\/\/(archive\.org\/download\/|ia\d+\.us\.archive\.org\/)\S+\.(mp3|m4a|aac|ogg|opus|flac|wav)$/i;

/** Vérifie qu'un lien Archive.org se lit vraiment. Renvoie '' si tout va bien, sinon le problème. */
function checkAudio(url) {
  return new Promise((ok) => {
    if (!ARCHIVE.test(url)) { ok('Colle le lien direct du fichier audio, de la forme https://archive.org/download/…/fichier.mp3.'); return; }
    const a = new Audio(); let done = false;
    const end = (msg) => { if (done) return; done = true; clearTimeout(timer); a.removeAttribute('src'); a.load(); ok(msg); };
    const timer = setTimeout(() => end('Archive.org ne répond pas pour ce lien. Vérifie qu’il est public, puis réessaie.'), 20000);
    a.preload = 'metadata';
    a.onloadedmetadata = () => end(Number.isFinite(a.duration) && a.duration > 0 ? '' : 'Ce fichier ne se lit pas comme un son.');
    a.onerror = () => end('Ce lien ne mène pas à un fichier audio lisible (supprimé, privé ou mal copié).');
    a.src = url;
  });
}

const revealText = (v, t) => (v.mode === 'private' ? 'Révélé à la sortie' : !t.reveal_at ? 'Secret jusqu’à la sortie' : new Date(t.reveal_at) <= new Date() ? 'Révélé' : 'Révélation le ' + when(t.reveal_at));
const audioText = (t) => (!t.audio_ready ? 'audio pas prêt' : t.audio_ok ? 'audio prêt' : 'audio à vérifier');

export async function preparation(box, first = true) {
  const list = (await act('au_volume_prep_26', 'list')) || [];
  const byN = new Map(list.map((v) => [Number(v.number), v]));
  const wanted = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('volume')) || null;
  const numbers = [...new Set([...cat.upcoming().map((v) => v.number), ...byN.keys()])].sort((a, b) => a - b);
  const reload = () => preparation(box, false);
  const official = h('div', { style: { display: 'grid', gap: '10px', paddingBottom: '10px' } });
  officialPrep(official, new URLSearchParams(location.hash.split('?')[1] || '')&& first ? new URLSearchParams(location.hash.split('?')[1] || '').get('officiel') || '' : '');
  box.replaceChildren(official, h('h3', { style: { fontSize: '22px' }, text: 'Volumes en préparation' }),
    h('p.note', { text: 'Tout ce que tu prépares ici reste privé et s’enregistre sur le serveur avec ton compte : tu le retrouves sur le site, sur Android et sur Windows. Seul ce que tu révèles devient public, à l’heure choisie. Les heures sont celles du fuseau ' + zone + '.' }),
    ...numbers.map((n) => {
      const v = byN.get(n);
      const filled = (v?.tracks || []).filter((t) => t.title).length;
      return row('Volume ' + n + (v ? ' · ' + (v.mode === 'private' ? 'tout privé' : 'révélations progressives') : ''),
        v ? v.tracks.length + ' emplacements · ' + filled + ' titres saisis · ' + (v.release_at ? 'sortie le ' + when(v.release_at) : 'pas de date de sortie') : 'Pas encore préparé.',
        btn(v ? 'Ouvrir' : 'Préparer', () => editPrep(n, v, reload), '.btn-main'));
    }));
  if (first && wanted && numbers.includes(wanted)) editPrep(wanted, byN.get(wanted), reload);
}

function editPrep(n, v, after) {
  v = v || { number: n, mode: 'progressive', release_at: null, count_reveal_at: null, tracks: [] };
  sheet('Volume ' + n + ' en préparation', (b, s) => {
    const save = async (patch) => {
      await act('au_volume_prep_26', 'volume', { number: n, mode: v.mode, release_at: v.release_at || '', count_reveal_at: v.count_reveal_at || '', ...patch });
      Object.assign(v, patch); toast('Enregistré.'); after();
    };
    const auto = (el, fn) => el.addEventListener('change', () => fn().catch((e) => toast(e.message))); // sauvegarde automatique
    const mode = h('select.input', { 'aria-label': 'Mode de préparation' },
      h('option', { value: 'progressive', text: 'A · Révélations progressives' }),
      h('option', { value: 'private', text: 'B · Tout privé jusqu’à la sortie' }));
    mode.value = v.mode === 'private' ? 'private' : 'progressive';
    auto(mode, () => save({ mode: mode.value }).then(paint));
    const release = h('input.input', { type: 'datetime-local', value: toLocalInput(v.release_at) });
    auto(release, () => save({ release_at: fromLocalInput(release.value) }));
    const countAt = h('input.input', { type: 'datetime-local', value: toLocalInput(v.count_reveal_at) });
    auto(countAt, () => save({ count_reveal_at: fromLocalInput(countAt.value) }));
    const slots = h('input.input', { type: 'number', min: '0', max: '200', inputmode: 'numeric', value: String(v.tracks.length || ''), placeholder: 'Ex. 39', style: { maxWidth: '120px' } });
    const list = h('div', { style: { display: 'grid', gap: '8px' } });
    function paint() {
      list.replaceChildren(...v.tracks.map((t) => row(pad(t.slot) + ' · ' + (t.title || 'Sans titre') + (t.feat ? ' (feat. ' + t.feat + ')' : ''),
        revealText(v, t) + ' · ' + audioText(t), btn('Modifier', () => editSlot(n, v, t, () => { paint(); after(); })))));
    }
    paint();
    b.append(h('div', { style: { display: 'grid', gap: '16px' } },
      h('label.field', h('span', { text: 'Mode de préparation' }), mode),
      h('p.note', { text: 'A : tu révèles quand tu veux le nombre de morceaux et chaque titre. B : rien n’est montré avant la sortie complète ; la pochette et le message « Rien n’est encore prêt » restent visibles.' }),
      h('label.field', h('span', { text: 'Sortie complète du volume (affichée en bas de sa page publique)' }), release),
      h('div.row-actions', btn('Retirer la date de sortie', () => { release.value = ''; return save({ release_at: '' }); })),
      h('label.field', h('span', { text: 'Nombre de morceaux visible à partir du (mode A)' }), countAt),
      h('div.row-actions',
        btn('Le montrer maintenant', () => { const now = new Date().toISOString(); countAt.value = toLocalInput(now); return save({ count_reveal_at: now }); }),
        btn('Le garder caché', () => { countAt.value = ''; return save({ count_reveal_at: '' }); })),
      h('div.field', h('span', { text: 'Nombre de morceaux (emplacements)' }), h('div.row-actions', slots, btn('Appliquer', async () => {
        await act('au_volume_prep_26', 'slots', { number: n, count: Number(slots.value) || 0 });
        const fresh = ((await act('au_volume_prep_26', 'list')) || []).find((x) => Number(x.number) === n);
        if (fresh) Object.assign(v, fresh);
        paint(); after(); toast('Emplacements enregistrés.');
      }))),
      list,
      h('p.note', { text: '« Mettre dans Officiel » copie la date et les titres dans un nouvel album officiel. Les liens audio ne sont pas repris, et ce volume reste ici tant que tu ne supprimes pas sa préparation.' }),
      h('div.row-actions', { style: { borderTop: '1px solid var(--line)', paddingTop: '14px' } },
        btn('Mettre dans Officiel', () => { s.close(); editOfficial({ release_at: v.release_at, tracks: v.tracks.filter((t) => t.title).map((t) => ({ title: t.title, feat: t.feat || '', seconds: 0 })) }, after); }),
        btn('Supprimer la préparation', async () => {
          if (!(await confirm('Supprimer la préparation du volume ' + n + ' ?', 'Les titres, liens et dates préparés seront effacés. Le catalogue déjà publié ne change pas.', { ok: 'Supprimer', danger: true }))) return;
          await act('au_volume_prep_26', 'remove', { number: n }); s.close(); after();
        }, '.btn-soft'))));
  });
}

function editSlot(n, v, t, after) {
  sheet('Morceau ' + t.slot + ' · Volume ' + n, (b, s) => {
    const name = h('input.input', { value: t.title || '', maxlength: '200' });
    const feat = h('input.input', { value: t.feat || '', maxlength: '200', placeholder: 'Ex. Soso Maness' });
    const reveal = h('select.input', { 'aria-label': 'Révélation du titre' },
      h('option', { value: 'secret', text: 'Garder secret jusqu’à la sortie' }),
      h('option', { value: 'now', text: 'Révéler maintenant' }),
      h('option', { value: 'at', text: 'Programmer une date et une heure' }));
    reveal.value = !t.reveal_at ? 'secret' : new Date(t.reveal_at) <= new Date() ? 'now' : 'at';
    const at = h('input.input', { type: 'datetime-local', value: toLocalInput(t.reveal_at) });
    const atField = h('label.field', h('span', { text: 'Révélation le (fuseau ' + zone + ')' }), at);
    const ready = h('select.input', { 'aria-label': 'Audio' },
      h('option', { value: 'no', text: 'Non, l’audio n’est pas encore prêt' }),
      h('option', { value: 'yes', text: 'Oui, l’audio est déjà prêt' }));
    ready.value = t.audio_ready ? 'yes' : 'no';
    const url = h('input.input', { type: 'url', value: t.audio_url || '', placeholder: 'https://archive.org/download/…/fichier.mp3', spellcheck: 'false' });
    const urlField = h('label.field', h('span', { text: 'Lien Archive.org du fichier audio (obligatoire)' }), url);
    const msg = h('p.note', { role: 'status', 'aria-live': 'polite' });
    const sync = () => { atField.hidden = reveal.value !== 'at'; urlField.hidden = ready.value !== 'yes'; };
    reveal.addEventListener('change', sync); ready.addEventListener('change', sync); sync();
    const submit = h('button.btn.btn-main', { type: 'submit', text: 'Enregistrer' });
    b.append(h('form', { style: { display: 'grid', gap: '14px' }, onsubmit: async (e) => {
      e.preventDefault();
      if (reveal.value !== 'secret' && !name.value.trim()) { name.focus(); msg.textContent = 'Écris le titre avant de programmer sa révélation.'; return; }
      if (reveal.value === 'at' && !at.value) { at.focus(); return; }
      submit.disabled = true;
      try {
        let verified = false;
        if (ready.value === 'yes') {
          msg.textContent = 'Vérification du lien Archive.org…';
          const problem = await checkAudio(url.value.trim());
          if (problem) { msg.textContent = problem; url.focus(); return; }
          verified = true;
        }
        const revealAt = reveal.value === 'secret' ? '' : reveal.value === 'now' ? (t.reveal_at && new Date(t.reveal_at) <= new Date() ? t.reveal_at : new Date().toISOString()) : fromLocalInput(at.value);
        await act('au_volume_prep_26', 'track', { number: n, slot: t.slot, title: name.value.trim(), feat: feat.value.trim(), reveal_at: revealAt, audio_ready: ready.value === 'yes', audio_url: url.value.trim(), audio_verified: verified });
        Object.assign(t, { title: name.value.trim(), feat: feat.value.trim(), reveal_at: revealAt || null, audio_ready: ready.value === 'yes', audio_url: ready.value === 'yes' ? url.value.trim() : '', audio_ok: verified });
        s.close(); after(); toast('Morceau enregistré.');
      } catch (err) { msg.textContent = err.message; } finally { submit.disabled = false; }
    } },
      h('label.field', h('span', { text: 'Titre' }), name),
      h('label.field', h('span', { text: 'Featuring (facultatif)' }), feat),
      h('label.field', h('span', { text: 'Révélation du titre' }), reveal), atField,
      v.mode === 'private' ? h('p.note', { text: 'Mode « tout privé » : rien ne sera révélé avant la sortie complète, quel que soit ce réglage.' }) : null,
      h('label.field', h('span', { text: 'Audio' }), ready), urlField,
      h('p.note', { text: 'Sans audio prêt, le titre peut être révélé mais le morceau ne s’écoute pas. Avec un lien vérifié, il s’écoute dès sa révélation.' }),
      msg, h('div.row-actions', submit)));
  });
}

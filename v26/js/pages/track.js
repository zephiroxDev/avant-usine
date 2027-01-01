import { SIGN, countSigns, gapsReady } from '../core/passages.js?v=202701012200';
import { markSheet, signs } from '../ui/passage.js?v=202701012200';
import { rich } from '../ui/links.js?v=202701012200';
import { h, icon, fr } from '../core/dom.js?v=202701012200';
import { rpc, act } from '../core/api.js?v=202701012200';
import * as cat from '../core/catalog.js?v=202701012200';
import * as player from '../core/player.js?v=202701012200';
import { getLyrics, splitBacks } from '../core/lyrics.js?v=202701012200';
import { credits } from '../core/credits.js?v=202701012200';
import { account } from '../core/account.js?v=202701012200';
import { on } from '../core/bus.js?v=202701012200';
import { favButton, addToPlaylist } from '../ui/track.js?v=202701012200';
import { toast, sheet } from '../ui/overlay.js?v=202701012200';
import { progressButton } from '../ui/motion.js?v=202701012200';
import { go } from '../router.js?v=202701012200';

import { visitorToken } from '../core/visitor.js?v=202701012200';
import { noteKey, isCreator, SELF } from '../core/creator.js?v=202701012200';
const dateFr = (iso) => { try { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } };
function songDate(d) {
  if (!d) return '';
  const [y, m, day] = d.split('-');
  if (day) return new Date(+y, +m - 1, +day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  if (m) return new Date(+y, +m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return y;
}

export default function trackPage(page, { key }, query) {
  const t = cat.track(key);
  if (!t) { go('/volumes', { replace: true }); return; }
  const context = t.volume.tracks.map((x) => x.key);
  const offs = [];
  let notesPromise = null; // déclaré avant l'ouverture du premier onglet (sinon « before initialization »)

  const shareBtn = h('button.btn.btn-line', { type: 'button', onclick: share }, icon('share'), h('span', { text: 'Partager' }));
  const head = h('header.wrap.song-head',
    h('img.cover', { src: t.volume.cover, alt: '', width: '160', height: '160' }),
    h('div', { style: { display: 'grid', gap: '12px', justifyItems: 'start', minWidth: '0' } },
      h('a.eyebrow', { href: '#/volume/' + t.volume.number, text: t.volume.label + ' · piste ' + t.number }),
      h('h1', { text: t.title }),
      h('p.note', credits(t, { jul: true }))));
  const actions = h('div.wrap.row-actions', { style: { paddingBottom: '20px' } },
    h('button.btn.btn-main', { type: 'button', onclick: () => { player.playKey(t.key, context); window.AU26.openPlayer('lyrics'); } }, icon('play'), h('span', { text: 'Écouter' })),
    favButton(t, '.btn.btn-line'),
    h('button.btn.btn-line', { type: 'button', onclick: () => addToPlaylist(t) }, icon('plus'), h('span', { text: 'Playlist' })),
    shareBtn);
  // Le bouton favori en version large affiche un libellé.
  const fav = actions.children[1];
  const labelFav = () => { fav.querySelector('span')?.remove(); fav.append(h('span', { text: fav.getAttribute('aria-pressed') === 'true' ? 'Favori' : 'Ajouter aux favoris' })); };
  labelFav();
  fav.addEventListener('click', () => { fav.querySelector('span')?.remove(); labelFav(); });

  const panels = {
    paroles: { label: 'Paroles', build: buildLyrics },
    explications: { label: 'Explications', build: buildNotes },
    commentaires: { label: 'Commentaires', build: buildComments },
    infos: { label: 'Infos', build: buildInfos },
  };
  let currentTab = query.get('onglet') in panels ? query.get('onglet') : 'paroles';
  const tabBtns = Object.entries(panels).map(([id, p]) => h('button.chip', { type: 'button', role: 'tab', dataset: { id }, text: p.label, onclick: () => select(id) }));
  const panel = h('section.wrap', { role: 'tabpanel' });
  page.append(head, actions, h('div.wrap', h('div.tablist', { role: 'tablist', 'aria-label': 'Autour du morceau' }, tabBtns)), panel);
  select(currentTab);
  if (query.get('partager')) share();
  return () => offs.forEach((f) => f());

  function select(id) {
    currentTab = id;
    for (const b of tabBtns) b.setAttribute('aria-selected', String(b.dataset.id === id));
    panel.replaceChildren(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
    Promise.resolve(panels[id].build()).then((node) => { if (currentTab === id) panel.replaceChildren(node); })
      .catch((e) => { if (currentTab === id) panel.replaceChildren(h('p.empty', { text: e.message || 'Contenu indisponible pour le moment.' })); });
  }

  async function buildLyrics() {
    const data = await getLyrics(t.key);
    if (data?.failed && !data.lines.length) return h('div', h('p.empty', { text: 'Les paroles n’ont pas pu être chargées. Vérifie ta connexion.' }), h('div.row-actions', h('button.btn.btn-line', { type: 'button', text: 'Réessayer', onclick: () => select('paroles') })));
    if (!data?.lines?.length) return h('div', data?.membersOnly ? h('p.empty', 'Les paroles de ce morceau sont réservées aux membres. ', h('a', { href: '#/compte', style: { color: 'var(--accent)', fontWeight: '600' }, text: 'Se connecter' })) : h('p.empty', { text: 'Les paroles de ce morceau ne sont pas encore disponibles.' }), contribute());
    const notes = await loadNotes().catch(() => []);
    const wrap = h('div.lyrics-read');
    const again = () => { if (currentTab === 'paroles') select('paroles'); };
    for (const [n, line] of data.lines.entries()) {
      const p = h('p');
      const text = (x) => signs(x, { key: t.key, line, from: countSigns(line.slice(0, Math.max(0, line.indexOf(x)))), make: fr, done: again });
      // Le nom de la voix, à chaque changement.
      const v = data.voices?.[n];
      if (v && data.artists.length > 1) {
        if (v !== data.voices[n - 1]) wrap.append(h('p.voice-name', { style: { color: v.color || 'var(--ink)' }, text: v.name }));
        if (v.color) { p.style.borderLeft = '3px solid ' + v.color; p.style.paddingLeft = '12px'; }
      }
      const hit = notes.find((n) => n.quote && line.includes(n.quote.trim()));
      if (hit) {
        const i = line.indexOf(hit.quote.trim());
        p.append(...text(line.slice(0, i)), h('button', { type: 'button', style: { color: 'var(--accent)', textDecoration: 'underline', textDecorationStyle: 'dotted', textUnderlineOffset: '4px' }, text: hit.quote.trim(), onclick: () => select('explications') }), ...text(line.slice(i + hit.quote.trim().length)));
      } else {
        // Chœurs entre parenthèses : sous la ligne, en plus petit.
        const parts = splitBacks(line);
        if (parts.mainText) p.append(...text(parts.mainText));
        if (parts.backText) p.append(h('span.back', parts.backText.includes(SIGN) ? text(parts.backText) : parts.backText));
      }
      wrap.append(p);
    }
    // 26.1 : fichier LRC de la synchronisation publiée, pour les membres connectés.
    const lrcBtn = data.synced ? h('button.btn.btn-line.btn-sm', { type: 'button', onclick: async () => {
      if (!account()) { toast('Connecte-toi pour télécharger les paroles synchronisées.', { label: 'Se connecter', run: () => go('/compte') }); return; }
      const { downloadLrc } = await import('../core/lrc.js?v=202701012200');
      downloadLrc(t, data);
    } }, icon('download'), h('span', { text: 'Paroles synchronisées (.lrc)' })) : null;
    return h('div', verses(data), wrap, lrcBtn ? h('div.row-actions', { style: { marginTop: '16px' } }, lrcBtn,
      isCreator() ? h('button.btn.btn-danger.btn-sm', { type: 'button', text: 'Supprimer la synchronisation', onclick: async (e) => {
        const b = e.currentTarget; b.disabled = true;
        try { const m = await import('./studio/sync-tools.js?v=202701012200'); await m.deleteSync(t.key, () => { if (currentTab === 'paroles') select('paroles'); }); } catch (err) { toast(err.message); b.disabled = false; }
      } }) : null) : null, h('p.note', { style: { marginTop: '16px' }, text: (data.lines.some((l) => l.includes(SIGN)) ? '« ⸬ » : personne n’a encore compris ce passage. Touche-le si toi, tu l’entends. ' : '') + (data.synced ? 'Paroles synchronisées : elles défilent au rythme du chant dans le lecteur.' : 'Pas encore synchronisé : le lecteur fait défiler ce texte au rythme estimé.') }), contribute(data), isCreator() && await gapsReady() ? h('div.row-actions', { style: { marginTop: '10px' } }, h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Marquer un passage incompréhensible', onclick: () => markSheet(t.key, again) })) : null);
  }

  function loadNotes() {
    notesPromise ||= rpc('au_list_annotations', { p_song_key: noteKey(t.key), p_token: visitorToken(), p_offset: 0, p_sort: 'top' }).then((r) => r?.items || []);
    return notesPromise;
  }

  async function buildNotes() {
    const items = await loadNotes();
    if (!items.length) return h('div', h('p.empty', { text: 'Aucune explication pour ce morceau. Sélectionne un passage des paroles pour en proposer une.' }), contribute());
    return h('div', { style: { display: 'grid', gap: '14px' } }, items.map((n) => h('article.tile',
      h('p', { style: { fontFamily: 'var(--display)', fontWeight: '600', fontSize: '19px', color: 'var(--ink)' }, text: '« ' + n.quote.trim() + ' »' }),
      h('p.ugc', { style: { color: 'var(--ink)' } }, rich(n.body)),
      h('p.note', { text: (n.author_name || 'Anonyme') + ' · ' + dateFr(n.created_at) + ' · ' + (n.likes || 0) + ' utile' + ((n.likes || 0) > 1 ? 's' : '') }))));
  }

  async function buildComments() {
    const list = await act('au_social', 'comments', { track: t.key });
    const box = h('div', { style: { display: 'grid', gap: '18px', maxWidth: '44em' } });
    const me = account();
    if (me) {
      const input = h('textarea.input', { maxlength: '1000', placeholder: 'Ajoute un repère comme 1:45 pour parler d’un moment précis.', 'aria-label': 'Ton commentaire' });
      const send = h('button.btn.btn-main', { type: 'submit', text: 'Publier' });
      box.append(h('form.field', { onsubmit: async (e) => {
        e.preventDefault(); const body = input.value.trim(); if (!body) { input.focus(); return; }
        send.disabled = true;
        try { await act('au_social', 'comment_add', { track: t.key, body }); toast('Commentaire publié.'); select('commentaires'); }
        catch (err) { toast(err.message); send.disabled = false; }
      } }, h('span', { text: 'Ton commentaire' }), input, h('div.row-actions', send)));
    } else {
      box.append(h('p.note', h('a', { href: '#/compte', style: { color: 'var(--accent)', fontWeight: '600' }, text: 'Connecte-toi' }), ' pour laisser un commentaire.'));
    }
    if (!list?.length) box.append(h('p.empty', { text: 'Aucun commentaire pour le moment.' }));
    for (const c of list || []) {
      box.append(h('article', { style: { display: 'grid', gap: '4px', paddingBottom: '16px', borderBottom: '1px solid var(--line)' } },
        h('p', { style: { fontWeight: '600' } }, c.profile?.nickname || 'Membre', h('span.note', { style: { fontWeight: '400' }, text: ' · ' + dateFr(c.created_at) })),
        h('p.ugc', rich(c.body))));
    }
    return box;
  }

  async function buildInfos() {
    let date = '';
    try { const all = await act('au_repertoire', 'list'); date = (all || []).find((d) => d.track === t.key)?.date || ''; } catch { /* indisponible */ }
    return h('div', { style: { display: 'grid', gap: '20px' } },
      h('dl.dl',
        h('dt', { text: 'Titre' }), h('dd', { text: t.title }),
        h('dt', { text: 'Artiste' }), h('dd', credits(t, { jul: true })),
        h('dt', { text: 'Volume' }), h('dd', h('a', { href: '#/volume/' + t.volume.number, text: t.volume.title + ', piste ' + t.number })),
        h('dt', { text: 'Date' }), h('dd', { text: date ? songDate(date) : 'Inconnue pour le moment' })),
      h('div', { style: { display: 'grid', gap: '10px', justifyItems: 'start' } },
        h('a.btn.btn-line.btn-sm', { href: '#/communaute/chronologie?morceau=' + encodeURIComponent(t.key), text: date ? 'Corriger la date' : 'Proposer une date' }),
        // 26.2 : visible dès que le serveur gère les propositions (le créateur décide toujours).
        (await import('../core/prep.js?v=202701012200').then((m) => m.loadPrep().then(() => m.isSupported())).catch(() => false))
          ? h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Modifier les infos', onclick: proposeInfo }) : null));
  }

  function proposeInfo() {
    if (!account()) { toast('Connecte-toi pour proposer une modification.', { label: 'Se connecter', run: () => go('/compte') }); return; }
    sheet('Modifier les infos', (b, s) => {
      const name = h('input.input', { value: t.title, maxlength: '200', 'aria-label': 'Titre proposé' });
      const feat = h('input.input', { value: t.feat, maxlength: '200', placeholder: 'Aucun', 'aria-label': 'Featuring proposé' });
      const note = h('textarea.input', { rows: '3', maxlength: '500', placeholder: 'Facultatif : d’où vient l’info (pochette, clip, interview…)' });
      const send = h('button.btn.btn-main', { type: 'submit', text: 'Envoyer la proposition' });
      const cur = (label, value) => h('p.note', h('span', { text: label + ' : ' }), h('strong', { style: { color: 'var(--ink)' }, text: value || 'aucun' }));
      b.append(h('form', { style: { display: 'grid', gap: '14px' }, onsubmit: async (e) => {
        e.preventDefault();
        if (!name.value.trim()) { name.focus(); return; }
        if (name.value.trim() === t.title && feat.value.trim() === t.feat) { toast('Change au moins une information.'); return; }
        send.disabled = true;
        try {
          await act('au_info_proposals_26', 'propose', { track: t.key, original_title: t.title, original_feat: t.feat, title: name.value.trim(), feat: feat.value.trim(), note: note.value.trim() });
          if (isCreator()) {
            const mine = ((await act('au_info_proposals_26', 'queue')) || []).filter((r) => r.track_key === t.key && r.proposed_title === name.value.trim() && r.proposed_feat === feat.value.trim()).pop();
            if (mine) { await act('au_info_proposals_26', 'decide', { id: mine.id, status: 'accepted' }); s.close(); toast('Merci : les infos sont en ligne.' + SELF); cat.loadCatalog(true); return; }
          }
          s.close(); toast('Merci ! Ta proposition est envoyée au créateur, qui décidera.');
        } catch (err) { toast(err.message); send.disabled = false; }
      } },
        h('p', { text: 'Ta proposition ne change rien tout de suite : le créateur la lit, puis l’accepte ou la refuse.' }),
        h('div', { style: { display: 'grid', gap: '6px' } }, cur('Titre actuel', t.title), h('label.field', h('span', { text: 'Titre proposé' }), name)),
        h('div', { style: { display: 'grid', gap: '6px' } }, cur('Featuring actuel', t.feat), h('label.field', h('span', { text: 'Featuring proposé (artistes séparés par « & »)' }), feat)),
        h('label.field', h('span', { text: 'Source' }), note),
        h('div.row-actions', send)));
    });
  }

  /** 27.0 : « Qui chante quoi ? » sur tous les morceaux qui ont des paroles, synchronisés ou non. */
  function verses(data) {
    if (!data?.lines?.length) return null;
    const done = (data.artists?.length || 0) > 1;
    if (!t.feat && !done) return null; // lien discret sous les paroles (voir contribute)
    return h('div.verse-card',
      h('div.verse-card-tx',
        h('strong', { text: 'Qui chante quoi ?' }),
        h('span', { text: done
          ? 'Les voix de ce morceau sont déjà attribuées. Une erreur ? Propose une correction.'
          : 'Aide à dire qui chante chaque couplet : JuL à gauche, ' + t.feat + ' à droite, chacun dans sa couleur.' })),
      h('button.btn.btn-main.btn-sm', { type: 'button', onclick: openVerses }, h('span', { text: done ? 'Corriger les voix' : 'Attribuer les couplets' })));
  }
  function openVerses() {
    if (!account()) { toast('Connecte-toi pour proposer qui chante chaque couplet.', { label: 'Se connecter', run: () => go('/compte') }); return; }
    import('./studio/couplets.js?v=202701012200').then((m) => m.openCouplets(t.key, () => { notesPromise = null; if (currentTab === 'paroles') select('paroles'); }));
  }

  function contribute(data) {
    return h('div.row-actions', { style: { marginTop: '20px' } },
      // Pas de featuring crédité, mais une autre voix s'entend : on peut quand même l'indiquer.
      data?.lines?.length && !t.feat && !((data.artists?.length || 0) > 1) ? h('button.btn.btn-line.btn-sm', { type: 'button', text: 'Une autre voix chante ?', onclick: openVerses }) : null,
      h('a.btn.btn-line.btn-sm', { href: '#/communaute/contribuer?morceau=' + encodeURIComponent(t.key), text: 'Contribuer aux paroles' }));
  }

  /** Partager (26.2) : envoyer le lien, ou télécharger le morceau. */
  function share() {
    sheet('Partager', (b, s) => {
      b.append(h('div', { style: { display: 'grid', gap: '10px' } },
        h('button.btn.btn-line', { type: 'button', style: { justifyContent: 'flex-start' }, onclick: () => { s.close(); shareLink(); } }, icon('share'), h('span', { text: 'Partager le lien' })),
        h('button.btn.btn-line', { type: 'button', style: { justifyContent: 'flex-start' }, onclick: () => { s.close(); downloadSheet(); } }, icon('download'), h('span', { text: 'Télécharger ce morceau' }))));
    });
  }

  async function downloadSheet() {
    if (!account()) { toast('Connecte-toi pour télécharger ce morceau.', { label: 'Se connecter', run: () => go('/compte') }); return; }
    const dl = await import('../core/track-download.js?v=202701012200');
    sheet('Télécharger ce morceau', async (b, s) => {
      b.append(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
      const { data, txt, lrc } = await dl.extras(t);
      const box = (text, on) => { const input = h('input', { type: 'checkbox', checked: on, style: { width: '20px', height: '20px', accentColor: 'var(--accent)', flex: 'none' } }); return { input, row: h('label', { style: { display: 'flex', gap: '12px', alignItems: 'center', minHeight: '44px' } }, input, h('span', { text })) }; };
      const optTxt = txt ? box('Paroles (.txt)', false) : null;
      const optLrc = lrc ? box('Paroles synchronisées (.lrc)', false) : null;
      const line = h('p.note', { role: 'status', 'aria-live': 'polite' });
      let controller = null;
      const go_ = h('button.btn.btn-main', { type: 'button', onclick: async () => {
        controller = new AbortController();
        try {
          let steps = 0;
          await progressButton(go_, (report) => dl.downloadTrack(t, { txt: !!optTxt?.input.checked, lrc: !!optLrc?.input.checked, data, signal: controller.signal, onstage: (x) => { line.textContent = x; report(1 - 0.72 ** ++steps); } }));
          line.textContent = 'Le fichier est dans tes téléchargements.';
        } catch (e) { line.textContent = controller.signal.aborted ? 'Téléchargement annulé.' : 'Le téléchargement a échoué : ' + (e.message || 'erreur inconnue') + '.'; }
      } }, icon('download'), h('span', { text: 'Télécharger' }));
      b.replaceChildren(h('div', { style: { display: 'grid', gap: '12px' } },
        h('p', { text: 'Le son est téléchargé avec son titre, son numéro et sa pochette intégrés.' + (txt || lrc ? ' Tu peux y ajouter les paroles : les fichiers seront alors réunis dans un ZIP.' : '') }),
        optTxt?.row, optLrc?.row, line, h('div.row-actions', go_)));
    }, { onClose: () => {} });
  }

  async function shareLink() {
    // Lien court au format de l'ancien site (?share=…), qui garde l'auteur du partage ; repli sur l'adresse directe.
    let url = location.origin + location.pathname.replace(/v26\/(index\.html)?$/, '') + '?share=';
    try { const s = await act('au_track_share_17v06', 'create', { track: t.key }); url += s.id; }
    catch { url = location.href.split('#')[0] + '#/morceau/' + t.key; }
    const data = { title: t.title + ' · Avant l’usine', text: t.title + ' (' + t.volume.label + ')', url };
    try {
      if (navigator.share) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(url);
      toast('Lien copié.');
    } catch (e) { if (e?.name !== 'AbortError') toast('Copie impossible : ' + url); }
  }
}

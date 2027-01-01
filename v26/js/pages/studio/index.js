// Studio : outils du créateur et de la modération. Les droits sont vérifiés par le serveur à chaque appel ;
// l'interface ne fait que masquer ce qui n'est pas utile. Un outil n'est chargé qu'à son ouverture.
import { h } from '../../core/dom.js?v=202701012300';
import { account, can } from '../../core/account.js?v=202701012300';
import { on } from '../../core/bus.js?v=202701012300';
import { act } from '../../core/api.js?v=202701012300';
import { gapsReady } from '../../core/passages.js?v=202701012300';
import { loadPrep, isSupported } from '../../core/prep.js?v=202701012300';

export const TOOLS = [
  // [id, groupe, titre, description, réservé au créateur ?]
  ['synchros', 'À traiter', 'Synchronisations proposées', 'Vérifier, publier ou renvoyer les synchronisations, les voix et les fichiers reçus.', false],
  ['paroles', 'À traiter', 'Paroles proposées', 'Ajouts et modifications envoyés par les membres.', false],
  ['passages', 'À traiter', 'Passages à trouver', 'Ce que les membres ont entendu à la place des « ⸬ ».', false],
  ['infos', 'À traiter', 'Infos des morceaux', 'Titres et featurings corrigés par les membres.', true, true],
  ['bonus', 'À traiter', 'Titres bonus', 'Titres proposés pour les albums officiels, à vérifier, modifier et relier aux volumes.', true],
  ['signalements', 'À traiter', 'Signalements', 'Commentaires, messages et contenus signalés.', false],
  ['candidatures', 'À traiter', 'Candidatures', 'Membres qui veulent devenir modérateurs.', true],
  ['a-synchroniser', 'Catalogue', 'Prêts à synchroniser', 'Tous les morceaux qui ont des paroles mais pas encore de synchronisation.', true],
  ['chiffres', 'Catalogue', 'Chiffres du site', 'Morceaux, paroles et synchronisations, comptés en direct.', true],
  ['catalogue', 'Catalogue', 'Volumes et paroles', 'Titres, paroles, brouillons et publication.', true],
  ['synchronisations', 'Catalogue', 'Synchronisations en ligne', 'Supprimer une synchronisation en un bouton, retrouver celles que tu as supprimées.', true],
  ['preparation', 'Catalogue', 'Volumes et albums en préparation', 'Tracklist privée, pochettes, révélations programmées et date de sortie.', true, true],
  ['pochettes', 'Catalogue', 'Albums officiels', 'Corriger les infos et la tracklist, changer les pochettes.', true],
  ['couplets', 'Catalogue', 'Artistes des couplets', 'Attribuer chaque passage à sa voix, avec sa couleur.', true],
  ['audio', 'Catalogue', 'Contrôle audio', 'Doublons et liens Archive.org à vérifier.', true],
  ['avant-premieres', 'Catalogue', 'Avant-premières', 'Codes d’accès anticipé et ouverture au public.', true],
  ['membres', 'Communauté', 'Membres et sanctions', 'Rechercher un membre, suspendre, nommer modérateur.', false],
  ['contenus', 'Communauté', 'Contenus publiés', 'Masquer une explication ou une publication.', false],
  ['journal', 'Communauté', 'Journal de la Chronologie', 'Toutes les modifications de dates.', true],
  ['campagnes', 'Communication', 'Campagnes', 'Nouvelles envoyées par e-mail ou notification.', true],
  ['tests', 'Communication', 'Versions de test', 'Code d’accès des versions en avant-première.', true],
  ['fermetures', 'Site', 'Fermetures et maintenance', 'Fermer temporairement une fonction avec un message.', true],
  ['visites', 'Site', 'Fréquentation', 'Compteur de visites du site.', true],
];

export default async function studio(page, params, query) {
  const head = h('header.wrap.page-head', h('a.note', { href: '#/compte', text: '‹ Mon compte' }), h('h1.title', { text: 'Studio' }));
  const body = h('div.wrap', { style: { display: 'grid', gap: '28px' } });
  page.append(head, body);
  const [, gaps] = await Promise.all([loadPrep(), gapsReady()]);
  const wanted = (query || new URLSearchParams(location.hash.split('?')[1] || '')).get('outil'); // #/compte/studio?outil=…
  let current = TOOLS.some((t) => t[0] === wanted) ? wanted : '';
  const paint = () => {
    const me = account();
    if (!me) { body.replaceChildren(h('p.empty', h('a', { href: '#/compte', style: { color: 'var(--accent)', fontWeight: '600' }, text: 'Connecte-toi' }), ' avec un compte créateur ou modérateur.')); return; }
    if (!can('creator') && !can('moderator')) { body.replaceChildren(h('p.empty', { text: 'Le Studio est réservé au créateur et aux modérateurs.' })); return; }
    if (!visible().some((t) => t[0] === current)) current = ''; // un lien direct n'ouvre pas un outil réservé
    if (!current) dashboard(); else open(current);
  };
  paint();
  // Seul un changement de personne ou de droits redessine : sinon l'outil ouvert repartait de zéro.
  const rights = () => [account()?.id, can('creator'), can('moderator')].join();
  let had = rights();
  return on('account', () => { if (rights() === had) return; had = rights(); paint(); });

  // Outils 26.2 : affichés seulement quand le serveur a reçu la mise à jour correspondante.
  function visible() { return TOOLS.filter((t) => (can('creator') || !t[4]) && (!t[5] || isSupported()) && (t[0] !== 'passages' || gaps)); }

  async function dashboard() {
    const groups = [...new Set(visible().map((t) => t[1]))];
    const counts = h('div.tiles');
    body.replaceChildren(
      h('section', { style: { display: 'grid', gap: '14px' } }, h('h2', { style: { fontSize: '26px' }, text: 'En attente de ta décision' }), counts),
      ...groups.filter((g) => g !== 'À traiter').map((g) => h('section', { style: { display: 'grid', gap: '14px' } },
        h('h2', { style: { fontSize: '26px' }, text: g }),
        h('div.tiles', visible().filter((t) => t[1] === g).map(([id, , title, text]) => h('button.tile', { type: 'button', onclick: () => open(id) }, h('h3', { text: title }), h('p', { text }))))))
    );
    // Compteurs « à traiter » : chaque source est lue indépendamment, une panne n'empêche pas les autres.
    const pending = visible().filter((t) => t[1] === 'À traiter');
    counts.replaceChildren(...pending.map(([id, , title]) => {
      const n = h('p', { style: { fontFamily: 'var(--display)', fontWeight: '600', fontSize: '34px', lineHeight: '1.1' }, text: '…' });
      count(id).then((c) => { n.textContent = c == null ? '—' : String(c); }).catch(() => { n.textContent = '—'; });
      return h('button.tile', { type: 'button', onclick: () => open(id) }, n, h('p', { text: title }));
    }));
  }

  async function count(id) {
    if (id === 'synchros') { const q = await act('au_sync_moderation', 'queue'); const v = await act('au_couplets_27', 'queue').catch(() => []); return (q?.sync || []).filter((r) => !r.status || r.status === 'pending').length + (v?.length || 0) + (q?.files?.filter((f) => f.status === 'pending' || f.status === 'received').length || 0); }
    if (id === 'paroles') { const [a, b] = await Promise.all([act('au_lyrics_27', 'queue'), act('au_release22', 'proposals').catch(() => [])]); return (a || []).length + (b || []).filter((r) => r.status === 'pending').length; }
    if (id === 'passages') return ((await act('au_gaps_34', 'queue')) || []).length;
    if (id === 'infos') return ((await act('au_info_proposals_26', 'queue')) || []).length;
    if (id === 'bonus') return ((await act('au_album_bonus_33', 'queue')) || []).length;
    if (id === 'signalements') return ((await act('au_moderation_v12', 'reports')) || []).filter((r) => !r.resolved_at && r.status !== 'resolved').length;
    if (id === 'candidatures') return ((await act('au_moderation_v12', 'applications')) || []).filter((r) => r.status === 'pending' || !r.status).length;
    return null;
  }

  async function open(id) {
    current = id;
    const tool = TOOLS.find((t) => t[0] === id);
    const panel = h('div', { style: { display: 'grid', gap: '16px' } }, h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
    body.replaceChildren(h('div', { style: { display: 'grid', gap: '18px' } },
      h('button.btn.btn-soft.btn-sm', { type: 'button', style: { justifySelf: 'start' }, text: '‹ Tableau de bord', onclick: () => { current = ''; dashboard(); window.scrollTo(0, 0); } }),
      h('h2', { style: { fontSize: '30px' }, text: tool[2] }), h('p.note', { text: tool[3] }), panel));
    window.scrollTo(0, 0);
    try { const m = await import('./tools.js?v=202701012300'); if (current === id) await m[toolName(id)](panel); }
    catch (e) { panel.replaceChildren(h('p.empty', { text: e.message || 'Outil indisponible.' })); }
  }
}

const toolName = (id) => id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

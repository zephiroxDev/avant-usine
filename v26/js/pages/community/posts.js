// Publications anonymes de la communauté : histoires (story), recherches d'archives (wanted) et réponses (contribution).
import { rich } from '../../ui/links.js?v=202612312330';
import { h } from '../../core/dom.js?v=202612312330';
import { rpc } from '../../core/api.js?v=202612312330';
import { visitorToken } from '../../core/visitor.js?v=202612312330';
import { account } from '../../core/account.js?v=202612312330';
import * as cat from '../../core/catalog.js?v=202612312330';
import * as albums from '../../core/albums.js?v=202612312330';
import { sheet, toast, confirm } from '../../ui/overlay.js?v=202612312330';

const dateFr = (iso) => { try { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } };

/* Titre d'un album officiel : gardé dans le lien de la publication (page de l'album + nom du titre), le serveur n'a donc rien à changer. */
const SITE = 'https://zephiroxdev.github.io/avant-usine/v26/#/album/';
const officialUrl = (a, i) => SITE + a.slug + '?titre=' + i + '&nom=' + encodeURIComponent(albums.rowsOf(a)[i][0]);
function officialOf(url) {
  if (!String(url || '').startsWith(SITE)) return null;
  const [slug, query] = url.slice(SITE.length).split('?'), a = albums.album(slug), q = new URLSearchParams(query || '');
  if (!a) return null;
  const rows = albums.rowsOf(a), name = q.get('nom') || '';
  const i = rows[q.get('titre')]?.[0] === name ? Number(q.get('titre')) : rows.findIndex((t) => t[0] === name); // tracklist corrigée depuis : on retrouve le titre par son nom
  return { href: '#/album/' + slug + (i < 0 ? '' : '?titre=' + i), text: (i < 0 ? '' : rows[i][0] + ' · ') + a.title };
}

export function postCard(p, { onReply, onDelete } = {}) {
  const t = p.track_key ? cat.track(p.track_key) : null;
  const off = t ? null : officialOf(p.source_url);
  return h('article.tile', { style: { gap: '10px' } },
    t ? h('a.eyebrow', { href: '#/morceau/' + t.key, text: t.title }) : off ? h('a.eyebrow', off) : null,
    h('h3', { text: p.title }),
    h('p.ugc', { style: { color: 'var(--ink)', whiteSpace: 'pre-line' } }, rich(p.body)),
    p.source_url && !off ? h('p', h('a', { href: p.source_url, target: '_blank', rel: 'noopener noreferrer nofollow', style: { color: 'var(--accent)', textDecoration: 'underline', overflowWrap: 'anywhere' }, text: 'Voir la source' })) : null,
    h('p.note', { text: (p.author_name || 'Anonyme') + ' · ' + dateFr(p.created_at) }),
    (onReply || (p.mine && onDelete)) ? h('div.row-actions',
      onReply ? h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'J’ai une piste', onclick: () => onReply(p) }) : null,
      p.mine && onDelete ? h('button.btn.btn-soft.btn-sm', { type: 'button', text: 'Supprimer', onclick: () => onDelete(p) }) : null) : null);
}

export async function listPosts(kind, offset = 0) {
  return rpc('au_discovery_posts_list', { p_kind: kind, p_token: visitorToken(), p_offset: offset });
}

export async function deletePost(p, after) {
  if (!(await confirm('Supprimer cette publication ?', 'Elle disparaîtra pour tout le monde. Cette action est définitive.', { ok: 'Supprimer', danger: true }))) return;
  try { await rpc('au_discovery_post_delete', { p_token: visitorToken(), p_post_id: p.id }); toast('Publication supprimée.'); after?.(); }
  catch (e) { toast(e.message); }
}

/** Formulaire de publication. kind : story | wanted | contribution | report */
export function composer({ kind, title, parent = null, after, withTrack = true, withSource = false }) {
  sheet(title, (body, s) => {
    const pseudo = h('input.input', { maxlength: '24', autocomplete: 'nickname', spellcheck: 'false', value: account()?.name || '' });
    const subject = h('input.input', { maxlength: '120', spellcheck: 'true' });
    const text = h('textarea.input', { maxlength: '2000', spellcheck: 'true' });
    const source = h('input.input', { type: 'url', inputmode: 'url', placeholder: 'https://…', spellcheck: 'false' });
    // D'abord le disque (volume ou album officiel), puis le titre : une seule liste de plus de 1 000 titres serait illisible.
    const discs = albums.all().filter((a) => !a.soon && albums.rowsOf(a).length);
    const discSel = h('select.input', h('option', { value: '', text: 'Aucun morceau en particulier' }),
      h('optgroup', { label: 'Avant l’usine' }, cat.available().map((v) => h('option', { value: 'v:' + v.number, text: v.label }))),
      h('optgroup', { label: 'Albums officiels' }, discs.map((a) => h('option', { value: 'a:' + a.slug, text: a.title + (a.date ? ' (' + a.date.slice(0, 4) + ')' : '') }))));
    const trackSel = h('select.input');
    const trackField = h('label.field', { hidden: true }, h('span', { text: 'Morceau' }), trackSel);
    const disc = () => (discSel.value.startsWith('a:') ? albums.album(discSel.value.slice(2)) : null);
    discSel.addEventListener('change', () => {
      const a = disc(), v = cat.available().find((x) => 'v:' + x.number === discSel.value);
      trackField.hidden = !a && !v;
      trackSel.replaceChildren(h('option', { value: '', text: 'Choisis un titre' }), ...(a ? albums.rowsOf(a).map((t, i) => h('option', { value: String(i), text: t[0] })) : v ? v.tracks.map((t) => h('option', { value: t.key, text: t.title })) : []));
    });
    /** Ce qui part au serveur : la clé du catalogue, ou le lien vers le titre officiel (la source éventuelle passe alors dans le texte). */
    const chosen = () => {
      const a = disc(), link = source.value.trim(), words = text.value.trim();
      if (discSel.value && !trackSel.value) throw new Error('Choisis un titre dans la liste, ou « Aucun morceau en particulier ».');
      if (!a) return { p_track_key: trackSel.value || null, p_body: words, p_source_url: link };
      const twin = albums.twinOf(a, albums.rowsOf(a)[trackSel.value]);
      if (twin) return { p_track_key: twin.key, p_body: words, p_source_url: link }; // déjà dans un volume : même morceau
      return { p_track_key: null, p_body: words + (words && link ? '\n\nSource : ' + link : ''), p_source_url: officialUrl(a, trackSel.value) };
    };
    const msg = h('p.note', { role: 'status' });
    const send = h('button.btn.btn-main', { type: 'submit', text: 'Publier' });
    body.append(h('form', { style: { display: 'grid', gap: '14px' }, onsubmit: async (e) => {
      e.preventDefault();
      send.disabled = true; msg.textContent = '';
      try {
        await rpc('au_discovery_post_add', { p_token: visitorToken(), p_kind: kind, p_parent_id: parent, p_title: subject.value.trim(), p_author_name: pseudo.value.trim(), ...chosen() });
        s.close(); toast('Merci, c’est publié.'); after?.();
      } catch (err) { msg.textContent = err.message; msg.style.color = 'var(--danger)'; send.disabled = false; }
    } },
      h('label.field', h('span', { text: 'Pseudo (2 à 24 caractères)' }), pseudo),
      withTrack ? h('label.field', h('span', { text: 'Volume ou album (facultatif)' }), discSel) : null,
      withTrack ? trackField : null,
      h('label.field', h('span', { text: 'Titre de ta publication' }), subject),
      h('label.field', h('span', { text: 'Ton texte (10 à 2 000 caractères)' }), text),
      withSource ? h('label.field', h('span', { text: 'Lien vers une source (facultatif)' }), source) : null,
      h('p.note', { text: 'Pas de données personnelles, pas de liens de téléchargement illégal. Les publications peuvent être modérées.' }),
      h('div.row-actions', send), msg));
  });
}

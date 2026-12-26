// 27.0 : le créateur ne s'envoie plus ses propres propositions à vérifier : tout ce qu'il envoie est approuvé dans la foulée,
// par les mêmes portes que la modération (rien n'est contourné côté serveur).
import { act } from './api.js?v=202612261326';
import { can } from './account.js?v=202612261326';
import { forgetLyrics, getLyrics } from './lyrics.js?v=202612261326';
import { forgetCredits } from './credits.js?v=202612261326';
import { loadCatalog } from './catalog.js?v=202612261326';

export const isCreator = () => can('creator');
export const SELF = ' (Tu es le créateur, donc c’est déjà approuvé.)';
/** Message après un envoi : le message habituel, plus la mention créateur si c'est déjà en ligne. */
export const thanks = (usual, direct) => (direct ? 'Merci : c’est en ligne.' + SELF : usual);

/** Clé des explications d'un morceau : le serveur n'accepte pas « 3:1 » tel quel (d'où « Le service n'a pas pu répondre »). */
export const noteKey = (key) => 'manual:' + key + ':00000000';

const fresh = (track) => { forgetLyrics(track); forgetCredits(track); };

/** Envoie une synchronisation ; renvoie true si elle est déjà publiée. */
export async function sendSync({ track, hash, studio_data, correction_of, note = '' }) {
  const sent = await act('au_sync', 'submit', { track, hash, studio_data, ...(correction_of ? { correction_of } : {}) });
  if (!isCreator()) return false;
  const detail = await act('au_sync', 'review', { id: sent.id });
  await act('au_sync', 'approve', { id: sent.id, revision: detail.revision, note });
  fresh(track);
  return true;
}

/** Paroles actuelles d'un morceau, avec les titres de parties ([Refrain]…) quand on les a. */
export async function currentLyrics(track) {
  try { return await act('au_lyrics_27', 'current', { track }); }
  catch { const d = await getLyrics(track).catch(() => null); return { body: d?.lines?.join('\n') || '', synced: !!d?.synced, pending: null }; }
}

/** Envoie des paroles, que le morceau en ait déjà ou non. Réponse : { direct, sync } (sync : 'ancienne' = à resynchroniser). */
export async function sendLyrics(track, body) {
  const r = await act('au_lyrics_27', 'propose', { track, body });
  if (r?.direct) { fresh(track); loadCatalog(true); }
  return r || {};
}

// 27.0 : le créateur ne s'envoie plus ses propres propositions à vérifier : tout ce qu'il envoie est approuvé dans la foulée,
// par les mêmes portes que la modération (rien n'est contourné côté serveur).
import { act } from './api.js?v=202612241310';
import { can } from './account.js?v=202612241310';
import { forgetLyrics } from './lyrics.js?v=202612241310';
import { forgetCredits } from './credits.js?v=202612241310';

export const isCreator = () => can('creator');
export const SELF = ' (Tu es le créateur, donc c’est déjà approuvé.)';
/** Message après un envoi : le message habituel, plus la mention créateur si c'est déjà en ligne. */
export const thanks = (usual, direct) => (direct ? 'Merci : c’est en ligne.' + SELF : usual);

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

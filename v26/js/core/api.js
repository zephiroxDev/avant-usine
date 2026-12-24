// Accès au serveur Supabase existant (mêmes comptes et mêmes données que l'ancien site).
const CONFIG = {
  url: 'https://djjfzymrkncwhrocpxjo.supabase.co',
  key: 'sb_publishable_hR4vWksXYg3TUofHVQMtLQ_q5JIHXdX',
};
// Même clé de session que l'ancien site : un membre connecté le reste en changeant de version.
const STORAGE_KEY = 'au-auth-session';

let clientPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true; s.onload = resolve; s.onerror = () => reject(new Error('script'));
    document.head.append(s);
  });
}

export function client() {
  if (!clientPromise) {
    clientPromise = (async () => {
      if (!window.supabase?.createClient) await loadScript('../supabase-auth-client.js');
      return window.supabase.createClient(CONFIG.url, CONFIG.key, {
        auth: { storageKey: STORAGE_KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
    })();
    clientPromise.catch(() => { clientPromise = null; });
  }
  return clientPromise;
}

/** Message lisible pour une erreur serveur. Les erreurs métier (P0001) sont déjà rédigées en français côté serveur. */
export function friendly(error) {
  if (!error) return 'Une erreur est survenue.';
  if (error.code === 'P0001' && error.message) return error.message;
  if (/fetch|network|Failed/i.test(error.message || '')) return 'Connexion impossible. Vérifie ta connexion internet puis réessaie.';
  return 'Le service n’a pas pu répondre. Réessaie dans un instant.';
}

/** Appel d'une fonction serveur. Lève une Error au message prêt à afficher. */
export async function rpc(name, args) {
  const c = await client();
  const { data, error } = await c.rpc(name, args);
  if (error) { const e = new Error(friendly(error)); e.cause = error; throw e; }
  return data;
}

/** Envoi d'un fichier tel quel vers l'espace de stockage, avec l'avancement (0 à 1). Renvoie son adresse publique. */
export async function upload(bucket, path, file, report = () => {}) {
  const token = (await (await client()).auth.getSession()).data.session?.access_token;
  if (!token) throw new Error('Reconnecte-toi puis réessaie.');
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', CONFIG.url + '/storage/v1/object/' + bucket + '/' + path);
    x.setRequestHeader('Authorization', 'Bearer ' + token); x.setRequestHeader('apikey', CONFIG.key);
    x.setRequestHeader('Content-Type', file.type); x.setRequestHeader('Cache-Control', 'max-age=31536000');
    x.upload.onprogress = (e) => { if (e.lengthComputable) report(e.loaded / e.total); };
    x.onload = () => {
      if (x.status < 300) { ok(CONFIG.url + '/storage/v1/object/public/' + bucket + '/' + path); return; }
      no(new Error(x.status === 413 || /exceeded|too large/i.test(x.responseText) ? 'Ce fichier est trop lourd pour le serveur.' : 'L’envoi a été refusé. Réessaie dans un instant.'));
    };
    x.onerror = () => no(new Error('L’envoi a été coupé. Vérifie ta connexion internet puis réessaie.'));
    x.send(file);
  });
}
export async function removeFile(bucket, url) {
  try { const c = await client(); await c.storage.from(bucket).remove([url.split('/' + bucket + '/')[1]]); } catch { /* fichier déjà retiré */ }
}

/** Fonctions à action : rpc('au_sync', 'published', {track}) */
export function act(name, action, p = {}) {
  return rpc(name, { p_action: action, p });
}

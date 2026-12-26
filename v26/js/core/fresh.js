// Onglet resté ouvert pendant une mise à jour : ses fichiers sont gardés en mémoire jusqu'au rechargement, même s'ils étaient cassés.
// Si une version plus récente est en ligne, on recharge le site (une seule fois par version : jamais de boucle).
const mine = new URL(import.meta.url).searchParams.get('v') || '';

/** Recharge si le site en ligne est plus récent que cet onglet. Renvoie true si le rechargement est lancé. */
export async function reloadIfNewer() {
  try {
    const url = new URL('../../index.html', import.meta.url); url.search = '';
    const text = await (await fetch(url, { cache: 'reload' })).text();
    const live = /js\/main\.js\?v=(\w+)/.exec(text)?.[1] || '';
    if (!mine || !live || !(live > mine) || sessionStorage.getItem('au26-fresh') === live) return false;
    sessionStorage.setItem('au26-fresh', live);
    location.reload();
    return true;
  } catch { return false; } // hors ligne ou appli : on garde la version ouverte
}

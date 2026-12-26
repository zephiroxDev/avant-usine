// Versions légères (540 px, sans son, environ 1 Mo) des pochettes animées des albums officiels, pour les petits aperçus.
// Adresse mise par le créateur → fichier de v26/covers. Fabriquées par work/refonte-26/apercus.py ; une vidéo absente d'ici reste fixe en petit (les originales pèsent jusqu'à 50 Mo).
export const LIGHT = {
  'https://archive.org/download/la-zone-en-personne_202612/13%20organise%CC%81%20.mp4': 'apercu-13-organise.mp4',
};
export const lightOf = (url) => (LIGHT[url] ? new URL('../../covers/' + LIGHT[url], import.meta.url).href : '');

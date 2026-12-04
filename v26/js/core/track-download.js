// « Télécharger ce morceau » (patch 26.2) : le son étiqueté exactement comme dans « Emporter un volume »
// (même outil : titre, artiste, album, numéro de piste, pochette intégrés), avec en option les paroles (.txt)
// et la synchronisation (.lrc). Un seul fichier : téléchargé tel quel ; plusieurs : réunis dans « JuL - Titre.zip ».
import { getLyrics } from './lyrics.js?v=202612050100';
import { toLrc } from './lrc.js?v=202612050100';
import { isIOS } from './platform.js?v=202612050100';

const clean = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();
export const baseName = (t) => clean('JuL - ' + t.title);

/** iPhone : la feuille de partage du système (Enregistrer dans Fichiers…) ; ailleurs : téléchargement classique. */
async function save(blob, name) {
  if (isIOS) {
    try {
      const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
    } catch (e) { if (e?.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 120000);
}

/** Ce qui peut accompagner le son : paroles texte et/ou synchronisation publiée. */
export async function extras(t) {
  const data = await getLyrics(t.key).catch(() => null);
  return { data, txt: !!data?.lines?.length, lrc: !!(data?.synced && data?.times?.length) };
}

export async function downloadTrack(t, { txt = false, lrc = false, data = null, signal, onstage = () => {} } = {}) {
  const { loadExport } = await import('../pages/device.js?v=202612050100');
  onstage('Chargement des outils…');
  const { prepareAlbum } = await loadExport();
  const v = t.volume;
  const snapshot = {
    number: v.number, title: v.title, name: v.title, tracksTotal: v.tracks.length,
    cover: new URL(v.cover, location.href).href, motion: '',
    tracks: [{ number: t.number, position: t.number, title: t.fullTitle || t.title, artist: t.artist, src: t.src, filename: t.filename }],
  };
  onstage('Récupération du son…');
  const result = await prepareAlbum(snapshot, { signal, onprogress: ({ stage }) => onstage(stage + '…') });
  const track = result.tracks[0];
  if (!track) throw Error(result.missing?.[0]?.reason || 'Son introuvable.');
  const base = baseName(t);
  const ext = track.name.split('.').pop();
  const files = [{ name: base + '.' + ext, blob: track.blob }];
  if (txt && data?.lines?.length) files.push({ name: base + '.txt', blob: new Blob(['﻿' + data.lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }) });
  if (lrc && data?.synced) files.push({ name: base + '.lrc', blob: new Blob(['﻿' + toLrc(t, data)], { type: 'text/plain;charset=utf-8' }) });
  if (files.length === 1) { await save(files[0].blob, files[0].name); return; }
  onstage('Fabrication du ZIP…');
  const zip = await window.AU_LOCAL_18.zip(files.map((f) => ({ name: f.name, blob: f.blob })));
  await save(zip, base + '.zip');
}

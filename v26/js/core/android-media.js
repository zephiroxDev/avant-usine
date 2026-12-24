// 26.5 : appli Android — la phrase des paroles en cours sur l'écran de verrouillage et dans la notification,
// avec les boutons Précédent / Lecture / Suivant. Le choix de la phrase se fait côté natif (AuMediaCenter.java),
// qui continue écran éteint : ici on envoie seulement le morceau, les temps des phrases et l'état de lecture.
import { on } from './bus.js?v=202612241852';
import * as player from './player.js?v=202612241852';
import { getLyrics } from './lyrics.js?v=202612241852';
import { fr } from './dom.js?v=202612241852';
import { systemCover } from './artwork.js?v=202612241852';

export function startAndroidMedia() {
  const plugin = window.Capacitor?.Plugins?.AuMedia || window.Capacitor?.registerPlugin?.('AuMedia');
  if (!plugin) return;
  const a = player.el;
  let key = null;
  const quiet = (p) => p?.catch?.(() => {});

  const sendState = () => quiet(plugin.state({
    playing: player.isPlaying(),
    position: a.currentTime || 0,
    duration: Number.isFinite(a.duration) ? a.duration : 0,
    rate: a.playbackRate || 1,
  }));

  async function sendTrack(t) {
    key = t.key;
    // La pochette d'une musique importée est préparée d'abord (track() remet les paroles à zéro : un seul envoi).
    const art = await Promise.race([systemCover(t).catch(() => null), new Promise((ok) => setTimeout(ok, 2500, null))]);
    if (key !== t.key) return;
    quiet(plugin.track({
      title: fr(t.title),
      artist: fr(t.feat ? t.artist + ' · feat. ' + t.feat : t.artist),
      album: t.volume?.title || '',
      artwork: art?.src || '',
    }));
    sendState();
    let data = null;
    try { data = await getLyrics(t.key); } catch { /* sans paroles : le titre seul */ }
    if (key !== t.key) return;
    if (data?.synced && data.lines?.length && data.times?.length) {
      const ends = data.lines.map((_, i) => {
        const c = data.curves?.[i];
        const curveEnd = Array.isArray(c) && c.length ? c[c.length - 1][1] : 0;
        return Math.max(Number(data.ends?.[i]) || 0, curveEnd);
      });
      quiet(plugin.lyrics({ lines: data.lines.map((l) => fr(l)), times: data.times.map(Number), ends }));
    } else {
      quiet(plugin.lyrics({ lines: [], times: [], ends: [] }));
    }
    sendState();
  }

  // 27.0 : l'événement porte ses informations dans « detail » : sans lui, l'écran verrouillé restait bloqué sur le premier morceau.
  on('player', ({ detail: e }) => {
    if (e.type === 'track' && e.track) sendTrack(e.track);
    else if (e.type === 'state') sendState();
  });
  // Le natif fait avancer sa propre horloge : on ne le recale qu'aux sauts (barre déplacée, vitesse, durée connue).
  for (const ev of ['seeked', 'ratechange', 'durationchange', 'playing']) a.addEventListener(ev, sendState);

  quiet(plugin.addListener?.('action', ({ action, position }) => {
    if (action === 'play') { if (!player.isPlaying()) player.toggle(); }
    else if (action === 'pause') { if (player.isPlaying()) player.toggle(); }
    else if (action === 'next') player.next();
    else if (action === 'prev') player.prev();
    else if (action === 'seek' && Number.isFinite(position)) player.seek(position);
  }));

  const now = player.current();
  if (now) sendTrack(now);
}

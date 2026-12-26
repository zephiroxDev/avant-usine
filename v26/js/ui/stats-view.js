// 27.0 : statistiques de « Mon année » en langage simple. L'ancienne page déroulait environ 200 mesures
// (« concentration ou variété des écoutes »…) dans un tableau qui débordait de l'écran. Ici : des rubriques courtes,
// des barres, et seulement ce qui existe vraiment dans la période.
import { h } from '../core/dom.js?v=202612261830';
import { track } from '../core/catalog.js?v=202612261830';
import { PLATFORM_NAMES } from '../core/platform.js?v=202612261830';

const nf = (n, d = 0) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: d });
const many = (n, one, more) => nf(n) + ' ' + (Number(n) > 1 ? more : one);
export function duration(seconds) {
  const s = Math.round(Number(seconds) || 0);
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60);
  if (hh) return hh + ' h' + (mm ? ' ' + String(mm).padStart(2, '0') : '');
  if (mm) return mm + ' min';
  return s + ' s';
}
const song = (key) => track(key)?.title || 'Morceau retiré';
const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MOMENTS = { matin: 'Matin (6 h – 12 h)', 'après-midi': 'Après-midi (12 h – 18 h)', soirée: 'Soirée (18 h – 22 h)', nuit: 'Nuit (22 h – 6 h)' };
const day = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const month = (iso) => { const m = new Date(iso + '-15T12:00:00Z').toLocaleDateString('fr-FR', { month: 'long' }); return m[0].toUpperCase() + m.slice(1); };
const list = (x) => (Array.isArray(x) ? x : []);

/** Barres : [{ label, value, text }] ; la plus longue remplit la largeur. */
export function bars(items) {
  const max = Math.max(...items.map((x) => x.value), 0) || 1;
  return h('ul.st-bars', items.map((x) => h('li',
    h('span.st-name', { text: x.label }), h('span.st-val', { text: x.text }),
    h('span.st-bar', { 'aria-hidden': 'true' }, h('i', { style: { transform: `scaleX(${x.value ? Math.max(0.015, x.value / max) : 0})` } })))));
}
/** Petites phrases « Libellé : valeur » ; les valeurs vides disparaissent. */
const facts = (rows) => { const ok = rows.filter((x) => x && x[1] != null && x[1] !== ''); return ok.length ? h('dl.st-facts', ok.map(([k, v]) => h('div', h('dt', { text: k }), h('dd', { text: v })))) : null; };
const card = (title, intro, ...kids) => { const ok = kids.flat().filter(Boolean); return ok.length ? h('section.tile.st-card', h('h3', { text: title }), intro ? h('p.note', { text: intro }) : null, ok) : null; };

/** Appareils utilisés, du plus au moins utilisé. */
export function devices(v) {
  const time = list(v['l-6']).filter((x) => x.value > 0 && PLATFORM_NAMES[x.key]);
  const seen = list(v['l-5']).filter((x) => x.value > 0 && PLATFORM_NAMES[x.key]);
  const rows = time.length ? time.map((x) => ({ label: PLATFORM_NAMES[x.key], value: x.value, text: duration(x.value) }))
    : seen.map((x) => ({ label: PLATFORM_NAMES[x.key], value: x.value, text: many(x.value, 'visite', 'visites') }));
  return rows.length ? bars(rows) : null;
}

export function statsView(r) {
  const v = r.values || {};
  const total = Number(r.total) || 0;
  if (!total && !Number(v['k-1']) && !Number(v['i-1'])) return [h('p.empty', { text: 'Rien à afficher pour cette période. Lance un morceau : tes chiffres apparaîtront ici.' })];
  const songs = list(r.songTime).slice().sort((a, b) => b.value - a.value);
  const plays = new Map(list(r.songPlays).map((x) => [x.key, x.value]));
  const volumes = list(r.volumeTime).slice().sort((a, b) => b.value - a.value);
  // Du premier au dernier mois écouté : une année suivie depuis octobre ne montre pas neuf mois vides.
  const all = list(r.monthly);
  const heard = all.map((x) => x.value > 0);
  const months = heard.includes(true) ? all.slice(heard.indexOf(true), heard.lastIndexOf(true) + 1) : [];
  const week = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: DAYS[d], value: Number(list(v['e-7']).find((x) => Number(x.key) === d)?.value) || 0 }));
  const moments = Object.keys(MOMENTS).map((k) => ({ label: MOMENTS[k], value: Number(list(v['e-4']).find((x) => x.key === k)?.value) || 0 }));
  const time = (rows) => rows.map((x) => ({ ...x, text: duration(x.value) }));
  const best = v['a-10'];
  const before = Number(v['a-16']?.previous) || 0;
  const blind = Number(v['k-2']) || 0;
  const messages = Number(v['h-3']) || 0;
  const more = songs.length > 10 ? h('button.btn.btn-line.btn-sm', { type: 'button', style: { justifySelf: 'start' }, text: 'Voir mes ' + Math.min(50, songs.length) + ' premiers', onclick: (e) => { const b = e.currentTarget; b.previousElementSibling.replaceWith(top(50)); b.remove(); } }) : null;
  const top = (n) => bars(songs.slice(0, n).map((x, i) => ({ label: (i + 1) + '. ' + song(x.key), value: x.value, text: duration(x.value) + (plays.get(x.key) ? ' · ' + many(plays.get(x.key), 'écoute', 'écoutes') : '') })));

  return [
    card('Ton écoute', before ? (total >= before ? 'Plus que la période d’avant : ' : 'Moins que la période d’avant : ') + duration(before) + ' à ce moment-là.' : '',
      total && months.length > 1 ? bars(time(months.map((x) => ({ label: month(x.key), value: x.value })))) : null,
      total ? facts([
        ['Jours où tu as écouté', v['f-1'] ? many(v['f-1'], 'jour', 'jours') : null],
        ['Ton plus gros jour', best ? day(best.key) + ' · ' + duration(best.value) : null],
        ['Ta plus longue série', Number(v['f-4']) > 1 ? many(v['f-4'], 'jour', 'jours') + ' d’affilée' : null],
        ['Ta plus longue séance', v['d-5'] ? duration(v['d-5'].seconds) + ' · ' + many(v['d-5'].tracks, 'morceau', 'morceaux') : null],
      ]) : null),
    card('Tes morceaux', 'Classés par temps d’écoute.',
      songs.length ? top(10) : null, more,
      total ? facts([
        ['Morceaux lancés', v['b-1'] ? nf(v['b-1']) : null],
        ['Titres différents', nf(songs.length)],
        ['Découverts pendant la période', v['b-3'] ? many(v['b-3'], 'titre', 'titres') : null],
        ['Écoutés jusqu’au bout', v['b-6'] ? many(v['b-6'], 'fois', 'fois') : null],
      ]) : null),
    card('Tes volumes', '', volumes.length ? bars(time(volumes.map((x) => ({ label: x.key === 'null' || x.key === 'undefined' ? 'Autres' : 'Volume ' + x.key, value: x.value })))) : null),
    total ? card('Quand tu écoutes', v['e-2'] ? 'Ton heure préférée : ' + v['e-2'].key + ' h.' : '', bars(time(moments)), bars(time(week))) : null,
    card('Blind Test', '', blind ? facts([
      ['Parties jouées', nf(v['k-1'] || 0)],
      ['Bonnes réponses', nf(v['k-4']) + ' sur ' + nf(blind) + ' (' + Math.round((Number(v['k-6']) || 0) * 100) + ' %)'],
      ['Meilleure série', Number(v['k-13']) ? many(v['k-13'], 'bonne réponse', 'bonnes réponses') + ' de suite' : null],
      ['Réponse la plus rapide', v['k-15'] ? nf(v['k-15'] / 1000, 1) + ' s' : null],
    ]) : null),
    card('La communauté', '', Number(v['i-1']) || messages ? facts([
      ['Contributions envoyées', Number(v['i-1']) ? nf(v['i-1']) : null],
      ['Contributions publiées', Number(v['i-9']) ? nf(v['i-9']) : null],
      ['Synchronisations terminées', Number(v['j-2']) ? nf(v['j-2']) : null],
      ['Messages échangés', messages ? nf(messages) + (v['h-4'] ? ' avec ' + many(v['h-4'], 'personne', 'personnes') : '') : null],
    ]) : null),
    card('Tes playlists', '', Number(v['g-3']) ? facts([
      ['Playlists', nf(v['g-3'])],
      ['Morceaux rangés dedans', Number(v['g-8']) ? nf(v['g-8']) : null],
      ['La plus grande', v['g-10']?.name ? '« ' + v['g-10'].name + ' » · ' + many(v['g-10'].value, 'morceau', 'morceaux') : null],
    ]) : null),
    card('Tes appareils', 'Où tu ouvres Avant l’usine.', devices(v)),
  ].filter(Boolean);
}

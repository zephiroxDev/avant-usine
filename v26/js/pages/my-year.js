// « Mon année » : statistiques (moteur et libellés de l'ancien site réutilisés), résumés et trophées.
// Chaque rubrique n'est construite qu'à son ouverture : l'ancienne page fabriquait 12 000 éléments d'un coup.
import { h } from '../core/dom.js?v=202701011930';
import { rpc } from '../core/api.js?v=202701011930';
import { account } from '../core/account.js?v=202701011930';
import * as cat from '../core/catalog.js?v=202701011930';
import { statsView, duration, devices } from '../ui/stats-view.js?v=202701011930';

let enginePromise = null;
function loadEngine() {
  const add = (src) => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.append(s); });
  enginePromise ||= (async () => {
    if (!window.AU_SUMMARY_RULES) await add('../summary-rules-17v01.js');
    if (!window.AU_STATS_ENGINE) await add('../statistics-engine-17v01.js');
    return { engine: window.AU_STATS_ENGINE };
  })();
  enginePromise.catch(() => { enginePromise = null; });
  return enginePromise;
}

const nf = (n, d = 1) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: d });
function label(key) { const t = cat.track(key); return t ? t.title : key; }
export default function myYear(body, query) {
  if (!account()) {
    body.replaceChildren(h('p.empty', h('a', { href: '#/compte', style: { color: 'var(--accent)', fontWeight: '600' }, text: 'Connecte-toi' }), ' pour suivre ton temps d’écoute, tes morceaux préférés, tes résumés et tes trophées.'));
    return;
  }
  const now = new Date();
  const asked = Number(query?.get('annee'));
  let year = asked >= 2026 && asked <= now.getFullYear() ? asked : now.getFullYear();
  let turn = 0;
  let month = -1; // -1 = année complète
  const picker = h('div.row-actions');
  const launch = h('div');
  let lastFacts = null; // faits de l'année affichée (progression des trophées)
  const stats = h('div', { style: { display: 'grid', gap: '14px' } });
  const summaries = h('div', { style: { display: 'grid', gap: '10px' } });
  const trophies = h('div', { style: { display: 'grid', gap: '10px' } });
  body.replaceChildren(h('div', { style: { display: 'grid', gap: '28px' } },
    launch, picker, stats,
    h('section', { style: { display: 'grid', gap: '12px' } }, h('h2', { style: { fontSize: '26px' }, text: 'Mes résumés' }), summaries),
    h('section', { style: { display: 'grid', gap: '12px' } }, h('h2', { style: { fontSize: '26px' }, text: 'Mes trophées' }), trophies)));
  paintPicker();
  paintLaunch();
  loadStats();
  // Fin de la vidéo alors qu'on est déjà sur cette page : on remonte en haut.
  const onDone = (e) => {
    const y = Number(e.detail?.year);
    if (y && y !== year) { year = y; month = -1; paintPicker(); paintLaunch(); loadStats(); }
    body.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };
  window.addEventListener('au26-wrapped-done', onDone);

  function paintLaunch() {
    // En janvier et février, la nouvelle année est presque vide : le bouton propose l'année qui vient de finir.
    const film = year === now.getFullYear() && now.getMonth() < 2 && year > 2026 ? year - 1 : year;
    const cur = film === now.getFullYear() && now.getMonth() < 11;
    launch.replaceChildren(h('button.wr-launch', { type: 'button', onclick: async () => { const m = await import('../ui/wrapped.js?v=202701011930'); m.playWrapped(film); } },
      h('span.wr-play', { 'aria-hidden': 'true', text: '▶' }),
      h('span', h('b', { text: 'Mon année ' + film + ' en vidéo' }), h('small', { text: cur ? 'Tes chiffres jusqu’ici, en une minute.' : 'Revis ton année en une minute, avec ton morceau n°1.' })),
      h('span', { 'aria-hidden': 'true', text: '›' })));
  }
  loadSummaries();

  function paintPicker() {
    const years = [];
    for (let y = now.getFullYear(); y >= 2026; y--) years.push(y);
    const ySel = h('select.input', { 'aria-label': 'Année', style: { width: 'auto', minHeight: '44px' }, onchange: (e) => { year = Number(e.target.value); paintLaunch(); loadStats(); } }, years.map((y) => h('option', { value: String(y), selected: y === year, text: String(y) })));
    const mSel = h('select.input', { 'aria-label': 'Période', style: { width: 'auto', minHeight: '44px' }, onchange: (e) => { month = Number(e.target.value); loadStats(); } },
      h('option', { value: '-1', text: 'Année complète' }),
      Array.from({ length: 12 }, (_, i) => h('option', { value: String(i), selected: i === month, text: new Date(2026, i, 1).toLocaleDateString('fr-FR', { month: 'long' }) })));
    picker.replaceChildren(ySel, mSel);
  }

  async function loadStats() {
    const mine = ++turn; // année ou mois changé pendant le calcul : seul le dernier choix s'affiche
    stats.replaceChildren(h('div.loading', { style: { minHeight: '160px' } }, h('div.spin', { role: 'status', 'aria-label': 'Calcul de tes statistiques' })));
    // Bornes en heure de Paris, comme le serveur.
    try {
      const { engine } = await loadEngine();
      const midnight = window.AU_SUMMARY_RULES.parisMidnight;
      const start = month < 0 ? midnight(year) : midnight(year, month + 1);
      const end = month < 0 || month === 11 ? midnight(year + 1) : midnight(year, month + 2);
      const facts = await rpc('au_stats_view_17v01', { p: { start, end, kind: month < 0 ? 'annual' : 'programmed' } });
      if (mine !== turn) return;
      const result = engine.calculate(facts, facts.previous || null);
      if (month < 0) { lastFacts = facts; loadTrophies(); }
      paintStats(result);
    } catch (e) { if (mine !== turn) return; stats.replaceChildren(h('p.empty', { text: e.message || 'Statistiques indisponibles pour le moment.' })); loadTrophies(); }
  }

  function paintStats(r) {
    const v = r.values || {};
    // Le moteur renvoie des listes [{ key, value }] (et non des objets { clé: valeur }) : lues comme des
    // objets, elles donnaient « Morceau le plus écouté : 0 » et « Volume 0 ».
    const pairs = (x) => (Array.isArray(x) ? x.map((r) => [r.key, Number(r.value) || 0]) : Object.entries(x || {}));
    const songs = pairs(r.songTime).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const volumes = pairs(r.volumeTime).sort((a, b) => b[1] - a[1]);
    const card = (title, value, note) => h('div.tile', { style: { gap: '4px' } }, h('p.note', { text: title }), h('p', { style: { fontFamily: 'var(--display)', fontWeight: '600', fontSize: '30px', lineHeight: '1.15' }, text: value }), note ? h('p.note', { text: note }) : null);
    stats.replaceChildren(
      r.coverageComplete ? '' : h('p.note', { text: 'Suivi disponible depuis le ' + (r.trackingSince ? new Date(r.trackingSince).toLocaleDateString('fr-FR') : '—') + ' : la période n’est que partiellement couverte.' }),
      h('div.tiles',
        card('Temps d’écoute', duration(v['a-1'] || r.total || 0)),
        card('Morceau le plus écouté', songs[0] ? label(songs[0][0]) : '—', songs[0] ? duration(songs[0][1]) : ''),
        card('Volume favori', volumes[0] ? 'Volume ' + volumes[0][0] : '—', volumes[0] ? duration(volumes[0][1]) : '')),
      ...statsView(r));
  }

  async function loadSummaries() {
    try {
      const r = await rpc('au_summary_access_17v01', { p: { action: 'mine' } });
      const list = r?.summaries || [];
      summaries.replaceChildren(...(list.length ? list.map((s) => h('button.choice', { type: 'button', onclick: () => openSummary(s) },
        h('span', { text: s.kind === 'annual' ? 'Résumé ' + s.year : 'Résumé du ' + new Date(s.start).toLocaleDateString('fr-FR') + ' au ' + new Date(s.end).toLocaleDateString('fr-FR') }), h('small', { text: 'Ouvrir' })))
        : [h('p.empty', { text: 'Ton premier résumé annuel apparaîtra ici à la fin de l’année.' })]));
    } catch (e) { summaries.replaceChildren(h('p.note', { text: e.message })); }
  }

  async function openSummary(s) {
    const { sheet } = await import('../ui/overlay.js?v=202701011930');
    sheet(s.kind === 'annual' ? 'Résumé ' + s.year : 'Mon résumé', async (b) => {
      b.append(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
      try {
        const [{ engine }, data] = await Promise.all([loadEngine(), rpc('au_summary_access_17v01', { p: { action: 'read', summaryId: s.id } })]);
        const snap = data.snapshot || {};
        const r = snap.values ? snap : engine.calculate(snap, snap.previous || null);
        b.replaceChildren(...readable(r, s));
      } catch (e) { b.replaceChildren(h('p.empty', { text: e.message })); }
    });
  }

  /** Résumé en phrases (avant 26.5.2 : clés anglaises et identifiants bruts). */
  function readable(r, s) {
    const v = r.values || {};
    const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    const PER = { matin: 'le matin', 'après-midi': 'l’après-midi', soirée: 'le soir', nuit: 'la nuit' };
    const total = Number(v['a-1'] || r.total || 0);
    const byTime = (Array.isArray(r.songTime) ? [...r.songTime] : []).sort((a, b) => b.value - a.value);
    const topT = byTime[0];
    const rows = [
      ['Temps d’écoute', duration(total)],
      ['Morceaux lancés', v['b-1'] ? nf(v['b-1'], 0) : null],
      ['Titres différents', v['b-2'] ? nf(v['b-2'], 0) : null],
      ['Morceau n°1', topT ? label(topT.key) + ' (' + duration(topT.value) + ')' : null],
      ['Volume préféré', v['c-1']?.key ? 'Volume ' + v['c-1'].key + ' (' + duration(v['c-1'].value) + ')' : null],
      ['Heure préférée', v['e-2']?.key != null ? String(v['e-2'].key).padStart(2, '0') + ' h' + (v['e-5']?.key ? ', surtout ' + PER[v['e-5'].key] : '') : null],
      ['Jour préféré', v['e-6']?.key != null ? DAYS[Number(v['e-6'].key)] : null],
      ['Jours d’écoute', v['f-1'] ? nf(v['f-1'], 0) : null],
      ['Plus longue série', v['f-4'] ? nf(v['f-4'], 0) + (v['f-4'] > 1 ? ' jours d’affilée' : ' jour') : null],
      ['Sessions', v['d-1'] ? nf(v['d-1'], 0) : null],
      ['Parties de Blind Test', Number(v['k-1']) > 0 ? nf(v['k-1'], 0) + ' (' + Math.round((Number(v['k-6']) || 0) * 100) + ' % de bonnes réponses)' : null],
      ['Contributions', Number(v['i-1']) > 0 ? nf(v['i-1'], 0) : null],
    ].filter((x) => x[1]);
    const top = byTime.slice(0, 5);
    return [
      s.kind === 'annual' ? h('button.wr-launch', { type: 'button', onclick: async () => { const m = await import('../ui/wrapped.js?v=202701011930'); (await import('../ui/overlay.js?v=202701011930')).closeSheet(); m.playWrapped(Number(s.year)); } },
        h('span.wr-play', { 'aria-hidden': 'true', text: '▶' }), h('span', h('b', { text: 'Revoir en vidéo' }), h('small', { text: 'Ton année ' + s.year + ' en une minute.' })), h('span', { 'aria-hidden': 'true', text: '›' })) : null,
      h('dl.dl', rows.flatMap(([k, x]) => [h('dt', { text: k }), h('dd', { text: x })])),
      devices(v) ? h('div', { style: { display: 'grid', gap: '8px' } }, h('h3', { text: 'Tes appareils' }), devices(v)) : null,
      top.length ? h('div', { style: { display: 'grid', gap: '8px' } }, h('h3', { text: 'Ton top ' + top.length }), h('ol', { style: { display: 'grid', gap: '6px', paddingLeft: '22px', listStyle: 'decimal' } }, top.map((x) => h('li', { text: label(x.key) + ' · ' + duration(x.value) })))) : null,
    ].filter(Boolean);
  }

  async function loadTrophies() {
    try {
      const r = await rpc('au_trophy_collection_17v01', { p: { action: 'list' } });
      paintTrophies(r?.trophies || []);
    } catch (e) { trophies.replaceChildren(h('p.note', { text: e.message })); }
  }

  /** Trophées obtenus (à exposer sur le profil) + progression de l'année affichée. */
  function paintTrophies(list) {
    const parts = [];
    if (list.length) {
      const chosen = new Set(list.filter((t) => t.exhibited).map((t) => t.id));
      const save = h('button.btn.btn-main', { type: 'button', text: 'Enregistrer mon exposition', disabled: true, onclick: async () => {
        save.disabled = true;
        try {
          await rpc('au_trophy_collection_17v01', { p: { action: 'exhibit', selected: [...chosen] } });
          (await import('../ui/overlay.js?v=202701011930')).toast('Exposition enregistrée : ces trophées apparaissent sur ton profil.');
        } catch (e) { (await import('../ui/overlay.js?v=202701011930')).toast(e.message); save.disabled = false; }
      } });
      parts.push(h('p.note', { text: 'Coche les trophées à exposer sur ton profil.' }),
        h('div.tiles', list.map((t) => {
          const box = h('input', { type: 'checkbox', checked: chosen.has(t.id), 'aria-label': 'Exposer ' + (t.name || 'ce trophée') + ' ' + (t.rarity || '') });
          box.addEventListener('change', () => { if (box.checked) chosen.add(t.id); else chosen.delete(t.id); save.disabled = false; });
          return h('label.tile', { style: { gap: '4px', cursor: 'pointer' } },
            h('p.note', { style: { color: 'var(--accent)', fontWeight: '700', letterSpacing: '.08em', textTransform: 'uppercase' }, text: t.rarity || 'Trophée' }),
            h('h3', { text: t.name || 'Trophée' }),
            h('p', { text: nf(t.threshold, 0) + ' ' + (t.unit || '') + ' · ' + t.year }),
            h('span', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginTop: '6px' } }, box, h('span', { text: 'Exposer sur mon profil' })));
        })), h('div.row-actions', save));
    }
    // Progression de l'année affichée (les trophées sont remis avec le résumé annuel, après la fin de l'année).
    const prog = (lastFacts?.trophies || []).filter((t) => Number(t.year) === year);
    if (prog.length) {
      const fam = new Map();
      for (const t of prog) { const f = fam.get(t.family) || { name: t.name, unit: t.unit, value: t.value, best: null, next: null }; if (Number(t.progress) >= 1) { if (!f.best || t.level > f.best.level) f.best = t; } else if (!f.next || t.level < f.next.level) f.next = t; fam.set(t.family, f); }
      const reached = [...fam.values()].filter((f) => f.best);
      const awardedYear = list.some((t) => Number(t.year) === year);
      if (!awardedYear) parts.push(h('h3', { style: { marginTop: list.length ? '10px' : '0' }, text: year === now.getFullYear() ? 'En route pour tes trophées ' + year : 'Ta progression ' + year }),
        h('p.note', { text: 'Tes trophées ' + year + ' te seront remis avec ton résumé annuel. Ensuite, tu pourras les exposer sur ton profil.' }),
        h('div.tiles', [...fam.values()].sort((a, b) => (b.best?.level || 0) - (a.best?.level || 0)).map((f) => h('div.tile', { style: { gap: '4px' } },
          h('p.note', { style: { color: f.best ? 'var(--accent)' : 'var(--muted)', fontWeight: '700', letterSpacing: '.08em', textTransform: 'uppercase' }, text: f.best ? f.best.rarity : 'Pas encore' }),
          h('h3', { text: f.name }),
          h('p', { text: nf(f.value, 0) + ' ' + f.unit }),
          f.next ? h('p.note', { text: 'Prochain : ' + f.next.rarity + ' à ' + nf(f.next.threshold, 0) + ' ' + f.unit }) : h('p.note', { text: 'Niveau maximum atteint !' })))));
      if (!reached.length && !list.length) parts.push(h('p.empty', { text: 'Pas encore de trophée. Ils récompensent ton écoute, tes contributions et tes parties de Blind Test.' }));
    }
    if (!parts.length) parts.push(h('p.empty', { text: 'Pas encore de trophée. Ils récompensent ton écoute, tes contributions et tes parties de Blind Test.' }));
    trophies.replaceChildren(...parts);
  }
  return () => window.removeEventListener('au26-wrapped-done', onDone);
}

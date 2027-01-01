// 27.3 : tous les passages « ⸬ » encore à trouver, morceau par morceau.
import { h } from '../../core/dom.js?v=202701012300';
import * as cat from '../../core/catalog.js?v=202701012300';
import { on } from '../../core/bus.js?v=202701012300';
import { gapsReady, loadGaps } from '../../core/passages.js?v=202701012300';
import { signs } from '../../ui/passage.js?v=202701012300';

export default function passages(body) {
  const list = h('div.gap-list');
  body.append(list);
  paint();
  return on('lyrics', paint);

  async function paint() {
    if (!list.children.length) list.append(h('div.loading', h('div.spin', { role: 'status', 'aria-label': 'Chargement' })));
    try {
      const rows = await loadGaps(true);
      if (!(await gapsReady())) { list.replaceChildren(h('p.empty', { text: 'Cette rubrique arrive bientôt.' })); return; }
      const by = new Map();
      for (const r of rows) if (cat.track(r.track)) by.set(r.track, [...(by.get(r.track) || []), r.line]);
      list.replaceChildren(...(by.size ? [...by].map(([key, lines]) => { const t = cat.track(key); return h('article.tile',
        h('h3', h('a', { href: '#/morceau/' + key, text: t.title })), h('p.note', { text: t.volume.label }),
        lines.map((line) => h('p.gap-row', signs(line, { key, line, done: paint })))); })
        : [h('p.empty', { text: 'Tout a été trouvé pour le moment. Merci !' })]));
    } catch (e) { list.replaceChildren(h('p.empty', { text: e.message || 'Liste indisponible pour le moment.' })); }
  }
}

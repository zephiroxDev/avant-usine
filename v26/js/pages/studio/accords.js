// Studio : suivi des accords d'écoute des albums officiels. Rien ici n'ouvre le son : aucun lien audio, aucun interrupteur.
// Le suivi reste sur cet appareil (noms et adresses de contact privés).
import { h } from '../../core/dom.js?v=202612241856';
import { store } from '../../core/bus.js?v=202612241856';
import * as albums from '../../core/albums.js?v=202612241856';
import { toast } from '../../ui/overlay.js?v=202612241856';

const KEY = 'au26-accords-albums';
const STATES = [['non', 'Pas demandé'], ['demande', 'Demande envoyée'], ['recu', 'Réponse reçue, à vérifier'], ['refus', 'Refusé']];
const MAIL = `Bonjour,

Je m’occupe d’« Avant l’usine », un site de fan gratuit et sans publicité consacré à JuL.

Je souhaite proposer l’écoute de ses albums officiels sur le site, sans téléchargement. Je n’ouvrirai rien sans votre accord.

Pouvez-vous me répondre par écrit, depuis une adresse officielle, en précisant :
- le nom et la fonction de la personne qui donne l’accord ;
- les disques concernés, artistes invités compris ;
- la source des fichiers que je peux utiliser ;
- la durée de l’accord et ses conditions.

Le site : https://zephiroxdev.github.io/avant-usine/

Merci d’avance,`;

export async function accords(box) {
  const data = store.get(KEY, {}) || {};
  const list = albums.all();
  const sum = h('p.facts');
  const save = (slug, change) => {
    data[slug] = { ...(data[slug] || {}), ...change };
    if (!store.set(KEY, data)) toast('Impossible d’enregistrer sur cet appareil.');
    count();
  };
  const count = () => sum.replaceChildren(...STATES.map(([id, label]) => h('span', { text: label + ' : ' + list.filter((a) => (data[a.slug]?.etat || 'non') === id).length })));
  const field = (label, el) => h('label.field', h('span', { text: label }), el);
  const row = (a) => {
    const d = data[a.slug] || {};
    const input = (key, type, placeholder) => h('input.input', { type, value: d[key] || '', placeholder, autocomplete: 'off', onchange: (e) => save(a.slug, { [key]: e.target.value.trim() }) });
    const state = h('p.note', { text: STATES.find((s) => s[0] === (d.etat || 'non'))[1] });
    return h('details.tile', h('summary', { style: { cursor: 'pointer' } }, h('b', { text: a.title }), state),
      h('div', { style: { display: 'grid', gap: '14px', marginTop: '14px' } },
        field('Où ça en est', h('select.input', { onchange: (e) => { save(a.slug, { etat: e.target.value }); state.textContent = STATES.find((s) => s[0] === e.target.value)[1]; } },
          STATES.map(([id, label]) => h('option', { value: id, selected: id === (d.etat || 'non'), text: label })))),
        field('Nom et fonction de la personne', input('nom', 'text', 'Ex. : responsable du label')),
        field('Adresse e-mail officielle', input('mail', 'email', 'nom@label.fr')),
        field('Date de la réponse', input('date', 'date', '')),
        field('Conditions', h('textarea.input', { placeholder: 'Durée, source des fichiers, invités…', text: d.note || '', onchange: (e) => save(a.slug, { note: e.target.value.trim() }) }))));
  };
  const mail = h('textarea.input', { 'aria-label': 'Mail à envoyer', rows: '14', text: MAIL });
  count();
  box.replaceChildren(
    h('div.notice', h('p', { text: 'L’écoute est fermée, et rien ici ne l’ouvre. Quand un accord est vérifié, le lecteur se branche avec une mise à jour du site.' })),
    h('p.note', { text: 'Ce suivi est enregistré sur cet appareil seulement.' }), sum,
    h('details.tile', h('summary', { style: { cursor: 'pointer' } }, h('b', { text: 'Le mail de demande' })),
      h('div', { style: { display: 'grid', gap: '12px', marginTop: '14px' } }, mail,
        h('button.btn.btn-main.btn-sm', { type: 'button', style: { justifySelf: 'start' }, text: 'Copier le mail', onclick: async () => { try { await navigator.clipboard.writeText(mail.value); toast('Mail copié.'); } catch { mail.select(); toast('Sélectionné : copie-le à la main.'); } } }))),
    h('div', { style: { display: 'grid', gap: '10px' } }, list.map(row)));
}

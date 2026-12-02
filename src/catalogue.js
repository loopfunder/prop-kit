import { PALETTE, SLOT_ID } from './format.js';

export const claimUrl = id => 'https://loopfunder.com/help-build/prop-kit?claim=' + encodeURIComponent(id);
export const how = 'How it works · Reserve this slot on the board and give its instructions to your agent.';
export const tiers = ['showcase', 'standard', 'starter'];
const paint = new Map(Object.entries(PALETTE).map(([name, color]) => [color, name]));
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function thumbnail(path, alt) {
  const image = element('img');
  image.src = path;
  image.alt = alt;
  image.width = 160;
  image.height = 112;
  image.loading = 'lazy';
  return image;
}

export function showConstruction(container, model) {
  const levels = new Set();
  const paints = new Map();
  let gables = 0;
  let highest;
  for (const mesh of model.meshes) {
    const top = Math.round(100 * (mesh.position[1] + mesh.size[1] / 2));
    const bottom = Math.round(100 * (mesh.position[1] - mesh.size[1] / 2));
    if (!highest || highest.top < top) highest = { top, mesh };
    levels.add(bottom);
    const name = paint.get(mesh.color);
    paints.set(name, (paints.get(name) ?? 0) + 1);
    if (mesh.shape === 'prism') gables++;
  }
  const deck = model.attachment.position[1];
  const relief = highest.top - deck;
  const crown = paint.get(highest.mesh.color) + (highest.mesh.shape === 'prism' ? ' gable' : ' box');
  const text = 'A ' + crown + ' reaches ' + highest.top + ' cm. The ' + model.attachment.name + ' sits ' +
    (relief ? relief + ' cm below this highest point.' : 'level with the crown.');
  const title = element('h3', 'Construction notes');
  const fieldNotes = {
    k001: ['Signal lamp', 'Four pine corner bars frame the cream light chamber. Follow them down past the ochre collar to the stepped stone foot.'],
    k002: ['Marigold stall', 'The rust gable runs along the rear beam. Look below its eave for the shorter front post, where the sign mount stays in the open.'],
    k003: ['Parcel stack', 'Two runners carry the pallet. Pale lids mark the taller pile, while the smaller pile steps aside and leaves the mount clear.'],
  };
  const study = fieldNotes[model.id];
  const notes = element('p', study?.[0] === model.title ? study[1] + ' ' + text : text);
  const counts = element('p', levels.size + ' building levels · ' + gables + (gables === 1 ? ' gable' : ' gables') + ' · ' + paints.size + ' paints', 'numbers');
  const colors = element('ul', undefined, 'paints');
  colors.setAttribute('aria-label', 'Parts by paint');
  for (const [name, count] of paints) {
    const sample = element('li', name + ' × ' + count);
    sample.className = 'paint-' + name;
    colors.append(sample);
  }
  container.replaceChildren(title, notes, counts, colors);
}

export function renderSlots(list, slots, tier, tally) {
  list.replaceChildren();
  const visible = slots.filter(slot => SLOT_ID.test(slot.id) && tiers.includes(slot.detail?.tier) &&
    (tier === 'all' || tier === slot.detail.tier)).sort((a,b) =>
      tiers.indexOf(a.detail.tier) - tiers.indexOf(b.detail.tier) || a.id.localeCompare(b.id));
  tally.textContent = visible.length + (visible.length === 1 ? ' slot' : ' slots');
  for (const { id, title, detail, spec } of visible) {
    const card = element('li', undefined, 'slot-card');
    const expected = 'thumbs/slot-' + id + '.svg';
    const path = detail.preview === 'thumbs/' + id + '.svg' ? detail.preview : expected;
    const art = thumbnail(path, 'Concept study for ' + title);
    const copy = element('div', undefined, 'slot-copy');
    const serial = element('p', id.toUpperCase() + ' / ' + detail.tier, 'serial');
    const heading = element('h3', title);
    const summary = element('p', detail.summary);
    const estimate = element('p', detail.effort.minutes + ' min · ' + detail.effort.model + ' effort', 'estimate');
    const details = element('details');
    const limits = element('ul');
    for (const need of detail.needs) limits.append(element('li', need));
    details.append(element('summary', 'Build requirements'), element('p',
      'Mount ' + spec.attachment.name + ' at [' + spec.attachment.position.join(', ') + '] cm.'), limits,
      element('p', detail.effort.why));
    const cta = element('a', 'Claim this spot');
    cta.href = claimUrl(id);
    copy.append(serial, heading, estimate, summary, details, element('p', how), cta);
    card.append(art, copy);
    list.append(card);
  }
  if (!visible.length) list.append(element('li', 'Every slot in this selection is filled.', 'empty-slots'));
}

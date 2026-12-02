import assert from 'node:assert/strict';
import test from 'node:test';
import { renderSlots, showConstruction } from '../src/catalogue.js';
import { primitiveToMesh } from '../src/geometry.js';

// Exercise the production DOM builders without a graphical context or packages.
class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.textContent = '';
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(key, value) { this[key] = value; }
  find(tag) { return this.children.flatMap(child => [...(child.tag === tag ? [child] : []), ...child.find(tag)]); }
}
const document = { createElement: tag => new Element(tag) };

test('open-slot cards sort by tier, filter, and expose the complete brief and desk link', t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('unexpected network request'); });
  globalThis.document = document;
  t.after(() => delete globalThis.document);
  const list = new Element('ul'), tally = new Element('p');
  const slots = ['starter', 'standard', 'showcase'].map((tier, index) => ({
    id: 'k00' + (index + 4), title: tier + ' study',
    detail: { tier, summary: 'Study the mounting face.', effort: { minutes: 12, model: 'standard', why: 'Fit the frame.' },
      preview: 'thumbs/slot-k00' + (index + 4) + '.svg', needs: ['Leave the top clear.'] },
    spec: { attachment: { name: 'top-mount', position: [0, 32, 0] } }
  }));
  renderSlots(list, slots, 'all', tally);
  assert.deepEqual(list.find('h3').map(n => n.textContent), ['showcase study', 'standard study', 'starter study']);
  renderSlots(list, slots, 'standard', tally);
  assert.equal(tally.textContent, '1 slot');
  assert.equal(list.find('img')[0].src, slots[1].detail.preview);
  assert.equal(list.find('a')[0].href, 'https://loopfunder.com/help-build/prop-kit?claim=k005');
  assert.equal(list.find('a')[0].textContent, 'Claim this spot');
  assert.deepEqual(list.find('details')[0].find('li').map(n => n.textContent), slots[1].detail.needs);
  assert.ok(list.find('p').some(n => n.textContent === slots[1].detail.summary));
  assert.ok(list.find('p').some(n => n.textContent === '12 min · standard effort'));
  renderSlots(list, [], 'all', tally);
  assert.equal(tally.textContent, '0 slots');
});

test('a new arrival gets a construction record derived from its own parts', t => {
  globalThis.document = document;
  t.after(() => delete globalThis.document);
  const panel = new Element('section');
  const meshes = [
    { shape: 'box', color: '#317d79', size: [20, 8, 20], position: [0, 0, 0] },
    { shape: 'prism', color: '#dca44e', size: [10, 10, 10], position: [0, 8, 0] }
  ].map(primitiveToMesh);
  showConstruction(panel, { id: 'k011', title: 'Footway hut', attachment: { name: 'top-mount', position: [9, 8, 9] }, meshes });
  const notes = panel.find('p').map(n => n.textContent).join(' ');
  assert.match(notes, /ochre gable reaches 18 cm/);
  assert.match(notes, /10 cm below/);
  assert.match(notes, /2 building levels · 1 gable · 2 paints/);
  assert.deepEqual(panel.find('li').map(n => n.textContent), ['teal × 1', 'ochre × 1']);
});

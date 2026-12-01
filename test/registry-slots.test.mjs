import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildPropsIndex } from '../tools/registry/build-props-index.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('the published commissioning board excludes reserved slots and uses the trusted briefs', () => {
  const item = JSON.parse(read('desk/items/k004.json'));
  const { index } = buildPropsIndex([{ file: 'k002.json', text: read('test/fixtures/founding/k002.json') }]);
  assert.equal(index.openSlots?.length, 30);
  assert.deepEqual(index.openSlots[0], { id: 'k004', title: item.title, detail: item.detail, spec: item.spec });
  assert.equal(index.props[0].preview, 'thumbs/k002.svg');
  assert.equal(index.props[0].tier, JSON.parse(read('desk/items/k002.json')).detail.tier);
});

test('filling an open slot moves the commission onto the shelf', () => {
  const text = read('test/fixtures/quality/k004-pass.json');
  const { index, skipped } = buildPropsIndex([{ file: 'k004.json', text }]);
  assert.deepEqual(skipped, []);
  assert.ok(!index.openSlots.some(slot => slot.id === 'k004'));
  assert.equal(index.props[0].title, JSON.parse(text).title);
  assert.equal(index.props[0].preview, 'thumbs/k004.svg');
});

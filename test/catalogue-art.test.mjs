import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exhibitPlate, slotPlate } from '../tools/make-thumbs.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));

test('exhibit plates use actual gable and box faces, paint and geometry', () => {
  const stall = read('../test/fixtures/founding/k002.json');
  const svg = exhibitPlate(stall);
  assert.equal(svg, exhibitPlate(stall));
  assert.match(svg, /Marigold stall/);
  assert.match(svg, /<polygon/);
  assert.ok(Buffer.byteLength(svg) < 20000);
  stall.primitives[0].size[0] -= 5;
  assert.notEqual(exhibitPlate(stall), svg);
});

test('every commission has its own illustrated silhouette, footprint and tier', () => {
  const outlines = new Set();
  for (let n = 4; n <= 33; n++) {
    const item = read('../desk/items/k' + String(n).padStart(3, '0') + '.json');
    const svg = slotPlate(item);
    assert.ok(Buffer.byteLength(svg) < 20000);
    assert.ok(svg.includes(item.title) && svg.includes(item.detail.tier.toUpperCase()));
    assert.ok(svg.includes(item.spec.footprint.join('×')));
    const shape = [...svg.matchAll(/<polygon[^>]+>/g)].map(match => match[0]).join('');
    assert.ok(shape.length > 300 && !outlines.has(shape));
    outlines.add(shape);
  }
});

test('filled previews track current geometry and reopen to their original sketch', async t => {
  const { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { makeThumbs } = await import('../tools/make-thumbs.mjs');
  const root = mkdtempSync(join(tmpdir(), 'prop-plates-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'desk/items'), { recursive: true });
  mkdirSync(join(root, 'props'));
  for (const id of ['k001', 'k004']) {
    const item = read('../desk/items/' + id + '.json');
    writeFileSync(join(root, 'desk/items/' + id + '.json'), JSON.stringify(item));
  }
  const preview = name => readFileSync(join(root, 'thumbs', name), 'utf8');
  makeThumbs(root);
  const ghost = preview('slot-k004.svg');
  assert.equal(preview('k001.svg'), preview('slot-k001.svg'));
  const file = join(root, 'props/k004.json');
  const prop = { id: 'k004', title: 'Wayfinding marker', primitives: [
    { shape: 'box', color: '#263b3b', size: [10, 50, 10], position: [0, 0, 0] }
  ] };
  writeFileSync(file, JSON.stringify(prop));
  makeThumbs(root);
  assert.equal(preview('slot-k004.svg'), preview('k004.svg'));
  assert.notEqual(ghost, preview('slot-k004.svg'));
  rmSync(file);
  assert.throws(() => makeThumbs(root, { check: true }), /Out-of-date/);
  makeThumbs(root);
  assert.equal(preview('slot-k004.svg'), ghost);
  assert.equal(existsSync(join(root, 'thumbs/k004.svg')), false);
  makeThumbs(root, { check: true });
});

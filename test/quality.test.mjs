import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkProp, checkSlot, loadSpec, qualityMetrics, ROOT } from '../tools/desk-check/prop.mjs';

const fixture = (id, name) => readFileSync(new URL('./fixtures/quality/' + id + '-' + name + '.json', import.meta.url), 'utf8');
for (const [id, tier] of [['k004', 'starter'], ['k014', 'standard'], ['k024', 'showcase']]) {
  test(tier + ' worked study passes construction and abbreviated assembly fails', () => {
    const spec = loadSpec(ROOT, id);
    const judge = name => checkProp(fixture(id, name), { expectedId: id, spec });
    assert.ok(judge('pass').ok, judge('pass').errors[0]);
    assert.match(judge('lazy').errors[0], /substantial parts.*at least/);
  });
}
test('one centimetre, a new paint scheme and reordered parts still read as the same prop', t => {
  const dir = mkdtempSync(join(tmpdir(), 'prop-distance-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'k004.json'), fixture('k004', 'pass'));
  const model = JSON.parse(fixture('k004', 'pass'));
  model.id = 'k005';
  model.primitives[0].size[0]++;
  model.primitives.reverse();
  for (const p of model.primitives) if (p.color === '#317d79') p.color = '#725362';
  assert.match(checkSlot(JSON.stringify(model), model.id, { directory: dir }).errors[0], /distance.*k004.*at least/);
});

test('each craft limit returns its measured value and required minimum', () => {
  const text = fixture('k004', 'pass');
  const spec = loadSpec(ROOT, 'k004');
  for (const [key, actual, label] of [
    ['min_parts', 7, 'substantial parts'], ['min_profiles', 6, 'distinct dimension profiles'],
    ['min_levels', 5, 'separated bottom levels'], ['min_offsets', 3, 'separated plan centres on one axis'],
    ['min_colors', 6, 'palette colours on substantial parts'], ['min_span', 68, 'cm of horizontal span'],
  ]) {
    const raised = { ...spec, quality: { ...spec.quality, [key]: actual + 1 } };
    const r = checkProp(text, { expectedId: 'k004', spec: raised });
    assert.equal(r.errors[0], actual + ' ' + label + '; this slot needs at least ' + (actual + 1));
  }
});

test('the archival exemption is pinned to both the slot and the original bytes', t => {
  const root = mkdtempSync(join(tmpdir(), 'prop-history-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'desk/items'), { recursive: true });
  mkdirSync(join(root, 'props'));
  const id = 'k004';
  const item = readFileSync(join(ROOT, 'desk/items', id + '.json'));
  writeFileSync(join(root, 'desk/items', id + '.json'), item);
  const lazy = fixture(id, 'lazy');
  const hash = createHash('sha256').update(lazy).digest('hex');
  writeFileSync(join(root, 'desk/legacy.json'), JSON.stringify({ [id]: hash }));
  assert.match(checkSlot(lazy, id, { root }).errors[0], /substantial parts/);
  assert.ok(checkSlot(lazy, id, { root, published: true }).ok);
  assert.match(checkSlot(lazy + '\n', id, { root, published: true }).errors[0], /substantial parts/);
  writeFileSync(join(root, 'desk/legacy.json'), JSON.stringify({ k005: hash }));
  assert.match(checkSlot(lazy, id, { root, published: true }).errors[0], /substantial parts/);
});

test('slender decoration cannot supply missing material, span or levels', () => {
  const model = JSON.parse(fixture('k004', 'lazy'));
  const before = qualityMetrics(model.primitives);
  model.primitives.push({ shape: 'box', color: '#725362', position: [82, 0, 0], size: [2, 90, 20] });
  assert.deepEqual(qualityMetrics(model.primitives), before);
});

test('recolouring, a quarter turn and splitting an existing slab leave its voxel mask unchanged', t => {
  const dir = mkdtempSync(join(tmpdir(), 'prop-rotate-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const text = fixture('k004', 'pass');
  writeFileSync(join(dir, 'k004.json'), text);
  const model = JSON.parse(text);
  model.id = 'k005';
  const shoe = model.primitives[0];
  shoe.size[1] = 4;
  model.primitives.push({ ...structuredClone(shoe), position: [0, 4, 0] });
  for (const p of model.primitives) {
    const [x, y, z] = p.position;
    p.rotation_y = 90;
    p.position = [z, y, -x];
  }
  assert.match(checkSlot(JSON.stringify(model), model.id, { directory: dir }).errors[0], /distance.*0\.00%/);
});

test('a low-distance slot cannot invalidate a stricter accepted neighbour at publication', t => {
  const root = mkdtempSync(join(tmpdir(), 'prop-pair-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'desk/items'), { recursive: true });
  mkdirSync(join(root, 'props'));
  writeFileSync(join(root, 'desk/legacy.json'), '{}');
  for (const [id, distance] of [['k004', 95], ['k005', 1]]) {
    const item = JSON.parse(readFileSync(join(ROOT, 'desk/items', id + '.json')));
    item.spec.quality.min_distance = distance;
    writeFileSync(join(root, 'desk/items', id + '.json'), JSON.stringify(item));
  }
  const text = fixture('k004', 'pass');
  writeFileSync(join(root, 'props/k004.json'), text);
  const candidate = JSON.parse(text);
  candidate.id = 'k005';
  candidate.primitives[0].size[0] = 100;
  const verdict = checkSlot(JSON.stringify(candidate), 'k005', { root });
  assert.match(verdict.errors[0], /distance.*at least 95%/);
});

test('a distant paint chip cannot change the voxel grid of a copied marker', t => {
  const dir = mkdtempSync(join(tmpdir(), 'prop-outlier-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const text = fixture('k004', 'pass');
  writeFileSync(join(dir, 'k004.json'), text);
  const candidate = JSON.parse(text);
  candidate.id = 'k005';
  candidate.primitives.push({ shape: 'box', color: '#e6d2aa', position: [98, 0, 98], size: [1, 1, 1] });
  assert.match(checkSlot(JSON.stringify(candidate), candidate.id, { directory: dir }).errors[0], /distance.*0\.00%/);
});

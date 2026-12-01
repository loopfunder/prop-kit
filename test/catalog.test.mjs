import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import { checkProp, loadSpec, ROOT } from '../tools/desk-check/prop.mjs';
import { slotId } from '../src/format.js';
import * as catalog from '../tools/desk-check/make-items.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('33 base items agree with generation and three seeds pass for distinct geometry', () => {
  assert.deepEqual(Object.keys(catalog), ['items'], 'the public generator exports only item definitions');
  const entries = catalog.items();
  assert.deepEqual(readdirSync(new URL('../desk/items/', import.meta.url)).sort(),
    entries.map(item => `${item.item_id}.json`));
  for (const [index, tier] of ['starter', 'standard', 'showcase'].entries()) {
    const group = entries.slice(3 + index * 10, 13 + index * 10);
    assert.equal(group.length, 10);
    assert.ok(group.every(item => item.detail.tier === tier && item.points === [1, 3, 6][index]));
    assert.ok(group.every(item => item.spec.quality.min_parts <= item.spec.max_shapes));
  }
  assert.equal(new Set(entries.map(item => item.detail.summary)).size, entries.length);
  const existing = new Map();
  for (let n = 1; n <= 33; n++) {
    const id = slotId(n);
    const item = entries[n - 1];
    assert.equal(item.item_id, id);
    assert.deepEqual(item, JSON.parse(read(`desk/items/${id}.json`)));
    const spec = loadSpec(ROOT, id);
    assert.deepEqual(spec, item.spec);
    if (n > 3) continue;
    const result = checkProp(read(`test/fixtures/founding/${id}.json`), { expectedId: id, spec, existing });
    assert.equal(result.ok, true, `${id}: ${result.errors.join(' ')}`);
    existing.set(result.fingerprint, `${id}.json`);
  }
  assert.equal(existing.size, 3);
});

test('the complete format example is a passing, already merged seed', () => {
  const example = read('docs/FORMAT.md').split('```json\n')[1].split('\n```')[0];
  const { id } = JSON.parse(example);
  assert.ok(['k001', 'k002', 'k003'].includes(id), 'use a founding prop for the public example');
  assert.deepEqual(JSON.parse(example), JSON.parse(read('test/fixtures/founding/' + id + '.json')));
  const result = checkProp(example, { expectedId: id, spec: loadSpec(ROOT, id) });
  assert.ok(result.ok, result.errors[0]);
});

test('the licenses shipped by the Pages workflow exist and match the declared terms', () => {
  assert.match(read('LICENSE'), /Apache License[\s\S]*Version 2\.0/);
  assert.match(read('LICENSE-PROPS'), /Attribution 4\.0 International/);
  assert.match(read('.github/workflows/main.yml'), /cp -R index\.html src vendor props LICENSE LICENSE-PROPS NOTICE _site\//);
});


test('the catalog CLI reproduces all item files in a clean public checkout', t => {
  const dir = mkdtempSync(join(ROOT, '.catalog-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const generator = 'tools/desk-check/make-items.mjs';
  for (const subdir of ['tools/desk-check', 'src']) mkdirSync(join(dir, subdir), { recursive: true });
  for (const file of [generator, 'tools/desk-check/slot-briefs.mjs', 'src/format.js', 'package.json']) cpSync(join(ROOT, file), join(dir, file));
  const run = (...args) => spawnSync(process.execPath, [generator, ...args], { cwd: dir, encoding: 'utf8' });
  const ordinary = run();
  assert.equal(ordinary.status, 0, ordinary.stderr);
  const itemFiles = readdirSync(join(dir, 'desk/items'));
  assert.equal(itemFiles.length, 33);
  for (const file of itemFiles) assert.equal(readFileSync(join(dir, 'desk/items', file), 'utf8'), read('desk/items/' + file));
  const missing = run('--witnesses');
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /local witnesses folder/);
  assert.equal(existsSync(join(dir, 'witnesses')), false);
  mkdirSync(join(dir, 'witnesses'));
  writeFileSync(join(dir, 'witnesses/designs.mjs'), 'export const witnessFor = item => ({ id: item.item_id, tier: item.detail.tier });');
  const drafts = run('--witnesses');
  assert.equal(drafts.status, 0, drafts.stderr);
  assert.equal(readdirSync(join(dir, 'witnesses')).filter(name => name.endsWith('.json')).length, 30);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'witnesses/k004.json'))), { id: 'k004', tier: 'starter' });
});

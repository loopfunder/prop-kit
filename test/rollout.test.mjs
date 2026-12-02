import test from 'node:test';
import assert from 'node:assert/strict';
import {items} from '../tools/desk-check/make-items.mjs';

test('open briefs place the checker activation condition before each new rule', () => {
  for (const item of items().slice(3)) {
    const timing = /when the updated checker goes live/i;
    for (const text of [item.detail.summary, item.brief, item.acceptance]) {
      const condition = text.search(timing);
      const study = text.indexOf('k004, k014 and k024 teaching models are reserved');
      assert.ok(condition >= 0 && condition < study, item.item_id);
    }
    if (item.spec.quality.profile) {
      const shape = item.detail.needs.find(row => /gable|handles/.test(row));
      assert.match(shape, timing, item.item_id);
    }
  }
});

test('the guide and both gallery entry points identify the release actually installed', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const root = new URL('../', import.meta.url);
  const active = existsSync(new URL('tools/desk-check/showcase-profile.mjs', root));
  const status = active ? 'Checker update active' : 'Upcoming checker update';
  const guide = readFileSync(new URL('docs/QUALITY.md', root), 'utf8');
  const gallery = readFileSync(new URL('index.html', root), 'utf8');
  assert.ok(guide.includes(status));
  assert.equal(gallery.split(status).length - 1, 2);
  for (const item of items().slice(3)) {
    assert.match(item.detail.summary, /construction and distance from accepted props/);
    assert.match(item.detail.summary, /quality guide for its status/);
  }
});

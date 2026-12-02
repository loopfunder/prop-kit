import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {items} from '../tools/desk-check/make-items.mjs';

test('every contributor commission discloses the three teaching models and its own distance before reservation', () => {
  for (const item of items().slice(3)) {
    for (const copy of [item.detail.summary, item.brief, item.acceptance]) {
      assert.match(copy,/k004, k014 and k024 teaching models are reserved/,item.item_id);
      assert.ok(copy.includes(item.spec.quality.min_distance + '% of the cells occupied by either model must differ'), item.item_id);
    }
    assert.match(item.brief,/docs\/QUALITY\.md/);
  }
});

test('the guide names the reserved teaching models before the study links', () => {
  const guide = readFileSync(new URL('../docs/QUALITY.md',import.meta.url),'utf8');
  const firstStudy = guide.indexOf('test/fixtures/quality/');
  assert.ok(firstStudy>0);
  const copy = guide.slice(0,firstStudy);
  assert.match(copy,/k004, k014 and k024 teaching models are reserved/);
  assert.doesNotMatch(copy,/Passing study/);
});

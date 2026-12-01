import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const page = () => readFile(new URL('index.html', import.meta.url), 'utf8');

test('showcase exposes model, editable source, project, and desk without scripting', async () => {
  const html = await page();
  for (const href of ['saffron-yard.glb', 'saffron-yard-source.zip', '../../', 'https://loopfunder.com/help-build/prop-kit']) {
    assert.ok(html.includes(`href="${href}"`), href);
  }
  assert.match(html, /original curated/i);
  assert.match(html, /hero.webp/);
});

test('overview fits both dimensions with additional distance on a narrow viewport', async () => {
  const { overviewDistance } = await import('./viewer.js');
  const wide = overviewDistance(3, 2, 2.8, 2.2);
  const narrow = overviewDistance(3, 2, 2.8, .72);
  assert.ok(Number.isFinite(wide) && narrow > wide);
});

test('each named camera detail is reachable by a button and targets a different feature', async () => {
  const { details } = await import('./viewer.js');
  const html = await page();
  for (const name of ['joinery', 'produce']) {
    assert.match(html, new RegExp(`data-view="${name}"`));
    assert.equal(details[name].target.length, 3);
  }
  assert.notDeepEqual(details.joinery.target, details.produce.target);
});

test('tray fit lifts the middle tray once and restores its exact seating height', async () => {
  const { showTrayFit, details } = await import('./viewer.js');
  const html = await page();
  assert.match(html, /data-view="fit"/);
  assert.equal(details.fit.target.length, 3);
  const tray = { position: { x: 0, y: 1, z: .64 } };
  showTrayFit(tray, 1, 'fit');
  showTrayFit(tray, 1, 'fit');
  assert.deepEqual(tray.position, {x: 0, y: 1.52, z: .64});
  for (const view of ['joinery', 'produce', 'overview']) {
    showTrayFit(tray, 1, 'fit');
    showTrayFit(tray, 1, view);
    assert.deepEqual(tray.position, {x: 0, y: 1, z: .64});
  }
});

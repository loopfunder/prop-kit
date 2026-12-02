import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

async function needs(path, name) {
  const module = await import(path).catch(error => {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    return {};
  });
  assert.equal(typeof module[name], 'function', `${path} must export ${name}`);
  return module;
}

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');

test('the full registry publishes checked stats and attribution, in slot order', async () => {
  const { buildPropsIndex, authorFrom, parseLog } = await needs('../tools/registry/build-props-index.mjs', 'buildPropsIndex');
  const entries = ['k003', 'k002', 'k001'].map((id, n) => ({
    file: `${id}.json`, text: read(`./fixtures/founding/${id}.json`),
    email: n === 0 ? '23+Example-User@users.noreply.github.com' : undefined,
  }));
  const { index, skipped } = buildPropsIndex([...entries, { file: 'k004.json', text: '{}' }]);
  assert.deepEqual(index.props.map(p => p.id), ['k001', 'k002', 'k003']);
  assert.equal(index.props[2].author, 'example-user');
  assert.equal(index.props[0].author, 'loopfunder');
  assert.equal(index.props[0].file, 'props/k001.json');
  assert.equal(index.props[0].height, 190);
  assert.ok(index.props.every(p => p.triangles > 40));
  assert.deepEqual(skipped.map(p => p.file), ['k004.json']);
  assert.equal(authorFrom({ email: '363262555+loopfunder-desk[bot]@users.noreply.github.com', message: 'k004\nBuilder: ~Paper-Fan' }), '~paper-fan');
  assert.equal(authorFrom({ email: '25+alice@users.noreply.github.com', message: 'Builder: ~other' }), 'alice');
  assert.deepEqual(parseLog('a\0b\0first\x1e\nc\0d\0second\x1e'), { email: 'a', name: 'b', message: 'first' });
});

test('viewer rejects mismatched or unsafe registry links and presents authors as text', async () => {
  const { registryEntries } = await needs('../src/geometry.js', 'registryEntries');
  const good = { id: 'k003', file: 'props/k003.json', title: 'Example', author: '~alex', height: 12, shapes: 3, triangles: 32, footprint: [1, 1] };
  assert.deepEqual(registryEntries({ props: [
    { ...good, file: 'https://example.invalid/k003.json' }, good, good,
    { ...good, id: 'k004' }, { ...good, id: 'k999', file: 'props/k999.json' },
  ] }), [good]);
  const {makerProfile} = await import('../src/gallery.js');
  assert.equal(makerProfile(good).name, '~alex');
  assert.equal(makerProfile({author:'tori',edition:{github:'tori'}}).name, '@tori');
  assert.deepEqual(makerProfile({author:'tori'}), {name:'tori',href:null});
  assert.equal(makerProfile({author:'<html>'}), null);
});

test('mesh positions preserve bottom coordinates and prism winding', async () => {
  const { primitiveToMesh, prismPositions } = await needs('../src/geometry.js', 'primitiveToMesh');
  const p = primitiveToMesh({ shape: 'prism', size: [100, 50, 80], position: [20, 100, -40], rotation_y: 90, color: '#b96546' });
  assert.deepEqual(p, { shape: 'prism', size: [1, .5, .8], position: [.2, 1.25, -.4], rotation: Math.PI / 2, color: '#b96546' });
  const verts = prismPositions(...p.size);
  assert.equal(verts.length, 8 * 3 * 3);
  // Every face points away from an interior point of the prism.
  for (let i = 0; i < verts.length; i += 9) {
    const a = verts.slice(i, i + 3);
    const u = verts.slice(i + 3, i + 6).map((x, k) => x - a[k]);
    const v = verts.slice(i + 6, i + 9).map((x, k) => x - a[k]);
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(normal[0] * a[0] + normal[1] * (a[1] + .1) + normal[2] * a[2] > 0);
  }
});

test('the street gives every available piece its own pad in continuous rows', async () => {
  const { streetPositions } = await needs('../src/geometry.js', 'streetPositions');
  assert.deepEqual(streetPositions(0), []);
  assert.deepEqual(streetPositions(3), [[-2.6, -3.3], [-2.6, 3.3], [2.6, -3.3]]);
  const whole = streetPositions(33);
  assert.equal(whole.length, 33);
  assert.equal(new Set(whole.map(p => p.join(','))).size, 33);
});

test('the static page exposes keyboard navigation, a text alternative and local assets', () => {
  const html = read('../index.html');
  assert.match(html, /<canvas id="stage"[^>]+aria-describedby="stage-description"/);
  assert.match(html, /id="stage-description"/);
  for (const id of ['turn-left', 'turn-right', 'zoom-in', 'zoom-out', 'show-street', 'reset-view', 'toggle-socket']) {
    assert.match(html, new RegExp(`<button[^>]+id="${id}"`));
  }
  assert.match(html, /"three": "\.\/vendor\/three\/three\.module\.js"/);
  assert.match(html, /href="https:\/\/loopfunder\.com\/help-build\/prop-kit"[^>]*>Add a piece with your own agent/);
});

test('the individual view frames the visible model even if its slot is much larger', async () => {
  const { modelFrame } = await needs('../src/geometry.js', 'modelFrame');
  const center = modelFrame([{ shape: 'box', size: [2, 1, .5], position: [-1, .5, .3], rotation: Math.PI / 2 }]);
  assert.deepEqual(Object.values(center).map(n => Math.round(n * 100)), [95, 245, -100, 30]);
  const {makerProfile} = await import('../src/gallery.js');
  assert.equal(makerProfile({author:{toString:7}}), null);
});

test('touch users can scroll through the canvas and tap the street button', () => {
  const styles = read('../src/style.css');
  // OrbitControls installs touch-action: none inline. The stylesheet must
  // override it for touch input so a vertical swipe reaches the shelf.
  assert.match(styles, /#stage\s*\{[^}]*touch-action:\s*pan-y\s*!important/);
  assert.match(styles, /#show-street\s*\{[^}]*min-height:\s*44px/);
});

test('page assets, import map and shelf downloads resolve within a nested project', async () => {
  const html = read('../index.html');
  const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  const registry = await needs('../src/geometry.js', 'registryEntries');
  const assets = [
    ...[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]).filter(value => !value.startsWith('https:')),
    ...Object.values(imports),
    ...registry.registryEntries({props: [{
      id: 'k001', title: 'Example', file: 'props/k001.json', shapes: 1, triangles: 12, height: 1, footprint: [1, 1],
    }]}).map(entry => entry.file),
  ];
  for (const url of ['https://example.test/demo/kit/', 'https://example.test/demo/kit/index.html#k001']) {
    for (const asset of assets) {
      assert.ok(new URL(asset, url).pathname.startsWith('/demo/kit/'), asset);
    }
  }
});

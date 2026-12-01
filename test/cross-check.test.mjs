import assert from 'node:assert/strict';
import test from 'node:test';

const { checkProp, shapeFingerprint } = await import('../tools/desk-check/prop.mjs').catch(error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  return {};
});

const color = '#b96546';
const box = (x, y, z, w = 4, h = 2, d = 4) => ({
  shape: 'box', size: [w, h, d], position: [x, y, z], color,
});
const roof = (...args) => ({ ...box(...args), shape: 'prism' });
const spec = { footprint: [1, 1], max_height: 12, max_shapes: 6, attachment: { name: 'mount', position: [0, 2, 0] } };
const prop = (...primitives) => ({ id: 'k004', title: 'Small prop', attachment: spec.attachment, primitives });
const check = (value, overrides = {}, options = {}) =>
  checkProp(JSON.stringify(value), { expectedId: 'k004', spec: { ...spec, ...overrides }, ...options });

test('an exact ground-to-socket stack passes', () => {
  assert.equal(typeof checkProp, 'function', 'the prop checker must export checkProp');
  assert.equal(check(prop(box(0, 0, 0))).ok, true);
});

// For tiny integer models, enumerate probe points rather than intersect rectangles.
// The generator uses height 2 and sloped width 4 so face boundaries at the first
// half-centimetre slice lie on half-centimetres. Quarter-centimetre x/z probes
// witness every positive overlap there; shrinking sections cannot start a new one.
function oracle(model, limits) {
  function contains(p, x, y, z, closed = false) {
    const [cx, by, cz] = p.position;
    const [w, h, d] = p.size;
    const [dx, dz] = (p.rotation_y ?? 0) % 180 ? [z - cz, x - cx] : [x - cx, z - cz];
    if (y < by || y > by + h) return false;
    const taper = p.shape === 'prism' ? 1 - (y - by) / h : 1;
    return closed
      ? Math.abs(dx) <= w / 2 * taper && Math.abs(dz) <= d / 2
      : Math.abs(dx) < w / 2 * taper && Math.abs(dz) < d / 2;
  }
  const parts = model.primitives;
  function anyPoint(fn) {
    for (let x = -6.25; x <= 6.25; x += 0.25) {
      for (let z = -6.25; z <= 6.25; z += 0.25) if (fn(x, z)) return true;
    }
    return false;
  }
  for (const [i, p] of parts.entries()) {
    const y = p.position[1];
    if (y < 0 || y + p.size[1] > limits.max_height) return false;
    if (y > 0 && !parts.some(q => q.shape === 'box' && q.position[1] + q.size[1] === y &&
        anyPoint((x, z) => contains(p, x, y, z) && contains(q, x, y, z)))) return false;
    for (const q of parts.slice(0, i)) {
      const slice = Math.max(y, q.position[1]) + 0.5;
      if (slice < Math.min(y + p.size[1], q.position[1] + q.size[1]) &&
          anyPoint((x, z) => contains(p, x, slice, z) && contains(q, x, slice, z))) return false;
    }
  }
  const [x, y, z] = model.attachment.position;
  return parts.some(p => p.shape === 'box' && p.position[1] + p.size[1] === y && contains(p, x, y, z)) &&
    !parts.some(p => p.position[1] + p.size[1] > y && contains(p, x, Math.max(y, p.position[1]), z, true));
}

test('720 generated small assemblies agree with an independent geometry oracle', () => {
  let state = 727;
  const draw = n => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 2 ** 32 * n);
  };
  let passed = 0;
  for (let n = 0; n < 720; n++) {
    const parts = [box(0, 0, 0)];
    for (let i = draw(5); i > 0; i--) {
      const p = (draw(2) ? box : roof)(draw(9) - 4, draw(5), draw(9) - 4, 4, 2, 2 + draw(3));
      p.rotation_y = draw(4) * 90;
      parts.push(p);
    }
    const expected = oracle(prop(...parts), spec);
    const actual = check(prop(...parts));
    assert.equal(actual.ok, expected, JSON.stringify({ parts, actual }));
    passed += Number(expected);
  }
  assert.ok(passed > 150 && passed < 500, `sample balance: ${passed} accepted`);
});

test('invalid fields, sizes, file encodings and out-of-contract values fail closed', () => {
  const cases = [
    [p => p.id = 'k005', /file name/],
    [p => p.id = 'k999', /file name/],
    [p => p.title = '', /title/],
    [p => p.title = 'a'.repeat(61), /title/],
    [p => p.title = 'link.example', /title/],
    [p => p.title = 'a\u200bb', /title/],
    [p => p.title = 'a\nb', /title/],
    [p => p.title = '<script>', /title/],
    [p => p.extra = true, /unknown key/],
    [p => delete p.primitives, /primitives/],
    [p => p.primitives = [], /primitives/],
    [p => p.primitives = Array(7).fill(box(0, 0, 0)), /1 to 6/],
    [p => p.primitives[0] = null, /object/],
    [p => p.primitives[0].url = 'https://example.invalid', /unknown key/],
    [p => p.primitives[0].shape = 'toString', /shape/],
    [p => p.primitives[0].size = [4, 2], /size/],
    [p => p.primitives[0].size[2] = 0, /size/],
    [p => p.primitives[0].size[2] = 401, /size/],
    [p => p.primitives[0].size[2] = '4', /size/],
    [p => p.primitives[0].position = [0, 0], /position/],
    [p => p.primitives[0].position[1] = -1, /below ground/],
    [p => p.primitives[0].rotation_y = 45, /rotation_y/],
    [p => p.primitives[0].color = '#000001', /palette/],
    [p => delete p.attachment, /attachment/],
    [p => p.attachment = { ...p.attachment, second: true }, /unknown key/],
    [p => p.attachment = { ...p.attachment, name: 'unknown' }, /named mount/],
    [p => p.attachment = { ...p.attachment, position: [1, 2, 0] }, /exactly/],
  ];
  for (const [mutate, reason] of cases) {
    const p = structuredClone(prop(box(0, 0, 0)));
    mutate(p);
    assert.match(check(p).errors.join(' '), reason, JSON.stringify(p));
  }
  const valid = JSON.stringify(prop(box(0, 0, 0)));
  for (const [input, pattern] of [
    ['[]', /object/], ['{} trailing', /JSON/], ['{"id":"k004","\\u0069d":"k004"}', /duplicate key/],
    ['{"__proto__":{}}', /forbidden key/], ['[[[[[0]]]]]', /nesting/],
    [valid.replace('[4,2,4]', '[4,2.0000000000000001,4]'), /integer/],
    [valid.replace('[4,2,4]', '[4,2e0,4]'), /integer/],
    [valid.replace('[4,2,4]', '[4,1e999,4]'), /integer/],
    [valid.replace('[4,2,4]', '[4,9007199254740993,4]'), /integer/],
    [valid.padEnd(32769), /too large to verify/],
  ]) assert.match(checkProp(input, { expectedId: 'k004', spec }).errors.join(' '), pattern);
  assert.match(checkProp(valid, { expectedId: 'k004' }).errors.join(' '), /base item spec/);
  assert.match(checkProp(valid, { expectedId: 'k004', spec: { ...spec, max_shapes: 25 } }).errors.join(' '), /base item spec/);
});

test('adversarial fits, supports, slope intersections and blocked sockets', () => {
  const base = box(0, 0, 0);
  const fit = { ...box(0, 0, 98, 4, 2, 3), rotation_y: 90 };
  assert.equal(check(prop(base, fit)).ok, true);
  const narrower = { ...box(0, 0, 99, 2, 2, 9), rotation_y: 90 };
  assert.equal(check(prop(base, narrower)).ok, true);
  for (const [shapes, reason] of [
    [[base, { ...fit, position: [0, 0, 99] }], /footprint/],
    [[base, box(20, 0, 0, 4, 13, 4)], /height/],
    [[base, box(20, 1, 0)], /floats/],
    [[base, box(4, 2, 4)], /floats/],
    [[base, box(4, 2, 0)], /floats/],
    [[base, roof(20, 0, 0), box(20, 2, 0)], /floats/],
    [[base, box(0, 1, 0)], /overlap/],
    [[base, box(0, 0, 0)], /overlap/],
    [[base, roof(20, 0, 0, 8, 4, 4), box(23, 0, 0, 4, 2, 4)], /overlap/],
    [[roof(0, 0, 0)], /box top/],
    [[box(2, 0, 0)], /box top/],
    [[base, box(2, 2, 0)], /blocked/],
    [[base, box(7, 0, 0, 2, 4, 4), box(4, 4, 0, 10, 2, 4)], /blocked/],
  ]) assert.match(check(prop(...shapes)).errors.join(' '), reason, JSON.stringify(shapes));
  assert.equal(check(prop(base, box(1, 2, 0, 1, 2, 1))).ok, true, 'off-centre face contact');
  assert.equal(check(prop(base, roof(20, 0, 0, 8, 4, 4), box(26, 0, 0, 4, 1, 4))).ok, true, 'boundary touch');
  assert.equal(check(prop(base, roof(20, 0, 0, 8, 4, 4), box(26, 0, 0, 4, 2, 4),
    box(24, 2, 0, 4, 2, 4))).ok, true, 'slope can clear an upper corner inside its base bounds');
});

test('copy detection ignores presentation, order, horizontal placement and quarter turns', () => {
  const original = prop(box(0, 0, 0, 4, 2, 6), roof(20, 0, 11, 9, 5, 8), box(13, 0, -7));
  const turned = original.primitives.map(p => {
    const [x, y, z] = p.position;
    return { ...p, color: '#e6d2aa', position: [z + 3, y, 4 - x], rotation_y: 90 };
  }).reverse();
  turned[0] = { ...turned[0], rotation_y: 0 };
  assert.equal(shapeFingerprint(turned), shapeFingerprint(original.primitives));
  const rotatedSpec = { attachment: { name: 'mount', position: [3, 2, 4] } };
  const copy = { ...prop(...turned), title: 'New name', attachment: rotatedSpec.attachment };
  assert.match(check(copy, rotatedSpec, { existing: new Map([[shapeFingerprint(original.primitives), 'k001.json']]) }).errors[0], /same shapes.*k001/);
  const mirror = original.primitives.map(p => ({ ...p, position: [-p.position[0], p.position[1], p.position[2]] }));
  assert.notEqual(shapeFingerprint(mirror), shapeFingerprint(original.primitives));
  assert.notEqual(shapeFingerprint([roof(0, 0, 0, 7, 6, 4), box(16, 0, 0)]),
    shapeFingerprint([{ ...roof(0, 0, 0, 7, 6, 4), rotation_y: 90 }, box(16, 0, 0)]));
});

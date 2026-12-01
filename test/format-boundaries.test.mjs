import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { ROOT, checkProp, checkSlot, loadSpec, readText } from '../tools/desk-check/prop.mjs';

const palette = ['#263b3b', '#dca44e', '#45675a', '#e6d2aa', '#317d79', '#725362', '#b96546', '#909b91'];
// These tests isolate geometric and lexical validity. The full slot floor is
// exercised through checkSlot and the public tier witnesses in quality.test.
const geometry = id => ({ ...loadSpec(ROOT, id), quality: undefined });
const spec = geometry('k004');
const model = (id = 'k004', limits = spec) => {
  const [x, y, z] = limits.attachment.position;
  return { id, title: 'Étal', attachment: structuredClone(limits.attachment), primitives: [
    { shape: 'box', size: [1, y, 1], position: [x, 0, z], color: palette[0] },
  ] };
};
const judgeText = text => checkProp(text, { expectedId: 'k004', spec });
function checkEdit(edit, expectedError) {
  const prop = model();
  edit(prop, prop.primitives[0]);
  const result = judgeText(JSON.stringify(prop));
  if (expectedError) {
    assert.equal(result.ok, false);
    assert.match(result.errors[0], expectedError);
  } else assert.ok(result.ok, result.errors[0]);
}
function scratch(t) {
  const dir = mkdtempSync(join(ROOT, '.format-boundaries-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('UTF-8, regular files and the byte ceiling apply to actual reads', t => {
  const dir = scratch(t);
  const file = join(dir, 'k004.json');
  const text = JSON.stringify(model());
  const budget = 32768 - Buffer.byteLength(text);
  for (const spare of [1, 0]) {
    const padded = text + ' '.repeat(budget - spare);
    writeFileSync(file, padded);
    assert.ok(judgeText(readText(file)).ok);
  }
  const over = text + ' '.repeat(budget + 1);
  writeFileSync(file, over);
  assert.throws(() => readText(file), /32768/);
  assert.match(judgeText(over).errors[0], /32768/);
  for (const [bytes, reason] of [
    [[0xef, 0xbb, 0xbf], /byte order/i], [[0], /NUL/], [[0xc3], /UTF-8/], [[0x80], /UTF-8/],
  ]) {
    writeFileSync(file, Buffer.from(bytes));
    assert.throws(() => readText(file), reason);
  }
  const link = join(dir, 'linked.json');
  symlinkSync(file, link);
  assert.throws(() => readText(link), /regular file/);
  assert.throws(() => readText(dir), /regular file/);
});

test('strict JSON spelling, key decoding, depth and integer boundaries', () => {
  const text = JSON.stringify(model());
  const number = token => text.replace('"position":[0,64,0]', `"position":[${token},64,0]`);
  assert.ok(judgeText(number('-0')).ok);
  assert.ok(judgeText(` \r\n\t${text}\t`).ok);
  for (const token of ['0.0', '0e0', '01', '+0', 'NaN', '9007199254740992', '-9007199254740992']) {
    assert.match(judgeText(number(token)).errors[0], /JSON/, token);
  }
  for (const token of ['9007199254740991', '-9007199254740991']) {
    assert.match(judgeText(number(token)).errors[0], /attachment position/, token);
  }
  for (const input of ['', ' \t', text + '{}', text + '// end', text.slice(0, -1) + ',}', text.replace('"id":', '"id":"k004","\\u0069d":')]) {
    assert.match(judgeText(input).errors[0], /JSON/);
  }
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    assert.match(judgeText(text.replace('"shape":', `"${key}":0,"shape":`)).errors[0], /forbidden/);
  }
  assert.ok(judgeText(text).ok, 'primitive.size is a depth-four container');
  assert.match(judgeText(text.replace('[1,64,1]', '[[1],64,1]')).errors[0], /nesting/);
});

test('Unicode titles count code points and restrict both endpoints', () => {
  for (const title of ['7', 'Å', '工', '𝐀'.repeat(60), 'L’Étal, d\'été-2', 'a\u0301']) checkEdit(p => { p.title = title; });
  for (const title of ['', '𝐀'.repeat(61), ' A', 'A ', 'A-', ',A', '\u0301a', 'A\u00a0B', 'A\n', 'A\u200dB', 'A\ufe0f', 'A/B', 'A.B', '🧱']) {
    checkEdit(p => { p.title = title; }, /title/);
  }
});

test('required and unknown fields at all three levels', () => {
  for (const key of ['id', 'title', 'attachment', 'primitives']) checkEdit(p => { delete p[key]; }, /id|title|attachment|primitives/);
  for (const key of ['name', 'position']) checkEdit(p => { delete p.attachment[key]; }, /attachment/);
  for (const key of ['shape', 'size', 'position', 'color']) checkEdit((_, s) => { delete s[key]; }, /primitive/);
  for (const select of [p => p, p => p.attachment, p => p.primitives[0]]) checkEdit(p => { select(p).url = 'https://example.invalid'; }, /unknown key/);
  for (const id of ['k000', 'k003', 'k034', 'K004', 'k004.json']) checkEdit(p => { p.id = id; }, /id/);
  checkEdit(p => { p.attachment.name = 'other'; }, /attachment/);
  for (const coords of [[0, 63, 0], [1, 64, 0], [0, 64, -1], [0, 64], [0, '64', 0]]) checkEdit(p => { p.attachment.position = coords; }, /attachment/);
});

test('palette, rotation, vector type and dimensional boundaries', () => {
  for (const color of palette) checkEdit((_, s) => { s.color = color; });
  for (const color of ['#263B3B', '#263b3a', '#fff', null]) checkEdit((_, s) => { s.color = color; }, /color/);
  for (const rotation of [0, 90, 180, 270]) checkEdit((_, s) => { s.rotation_y = rotation; });
  for (const rotation of [-90, 1, 360, null, '90']) checkEdit((_, s) => { s.rotation_y = rotation; }, /rotation/);
  for (const shape of ['Box', 'pyramid', null]) checkEdit((_, s) => { s.shape = shape; }, /shape/);
  for (const size of [[0, 64, 1], [401, 64, 1], [1, 64], [1, 64, 1, 1], ['1', 64, 1]]) checkEdit((_, s) => { s.size = size; }, /size/);
  for (const x of [-401, 401]) checkEdit((_, s) => { s.position[0] = x; }, /position/);
  // ±400 is syntactically in range, but no positive-size part centred there fits a legal lot.
  for (const x of [-400, 400]) checkEdit((_, s) => { s.position[0] = x; }, /footprint/);
  checkEdit((_, s) => { s.position[1] = -1; }, /below ground/);
  for (const fields of [[], [0, 0], [0, 0, 0, 0], [0, null, 0]]) checkEdit((_, s) => { s.position = fields; }, /position/);
  for (const id of ['k004', 'k014', 'k024']) {
    const limits = geometry(id);
    const prop = model(id, limits);
    const fullWidth = 200 * limits.footprint[0];
    const fullDepth = 200 * limits.footprint[1];
    Object.assign(prop.primitives[0], { size: [fullDepth, limits.attachment.position[1], fullWidth], position: [0, 0, 0], rotation_y: 90 });
    const judge = () => checkProp(JSON.stringify(prop), { expectedId: id, spec: limits });
    assert.ok(judge().ok);
    prop.primitives[0].size[0] -= 1;
    prop.primitives[0].position[2] = -1;
    assert.match(judge().errors[0], /footprint/);
  }
});

test('all tier shape and height ceilings, including the 288-triangle ceiling', () => {
  for (const id of ['k004', 'k014', 'k024']) {
    const limits = geometry(id);
    const prop = model(id, limits);
    const judge = () => checkProp(JSON.stringify(prop), { expectedId: id, spec: limits });
    const mount = prop.primitives.pop();
    assert.match(judge().errors[0], /primitives/);
    prop.primitives.push(mount);
    assert.ok(judge().ok);
    for (let n = 1; n < limits.max_shapes; n++) {
      prop.primitives.push({ ...mount, size: [1, limits.max_height, 1], position: [-95 + n * 2, 0, -95] });
    }
    const full = judge();
    assert.ok(full.ok, full.errors[0]);
    assert.equal(full.stats.triangles, limits.max_shapes * 12);
    assert.equal(full.stats.height, limits.max_height);
    prop.primitives[1].size[1]++;
    assert.match(judge().errors[0], /height limit/);
    prop.primitives[1].size[1]--;
    prop.primitives.push({ ...mount, position: [94, 0, 94] });
    assert.match(judge().errors[0], /primitives/);
  }
});

function turn([x, y, z], quarterTurns) {
  for (let i = 0; i < quarterTurns; i++) [x, z] = [z, -x];
  return [x + 2, y, z - 3];
}

test('all four rotated, translated, repainted and reordered forms of each seed match', () => {
  for (const id of ['k001', 'k002', 'k003']) {
    const source = JSON.parse(readFileSync(join(ROOT, 'test/fixtures/founding', id + '.json'), 'utf8'));
    const limits = geometry(id);
    const original = checkProp(JSON.stringify(source), { expectedId: id, spec: limits });
    assert.ok(original.ok, original.errors[0]);
    const existing = new Map([[original.fingerprint, id + '.json']]);
    for (let n = 0; n < 4; n++) {
      const copy = structuredClone(source);
      copy.id = 'k033';
      copy.title = 'Variant';
      copy.attachment = { name: 'other-mount', position: turn(source.attachment.position, n) };
      for (const p of copy.primitives.reverse()) {
        p.color = palette[5];
        p.position = turn(p.position, n);
        p.rotation_y = ((p.rotation_y ?? 0) + n * 90 + (p.shape === 'box' ? 90 : 180)) % 360;
        if (p.shape === 'box') [p.size[0], p.size[2]] = [p.size[2], p.size[0]];
      }
      const options = { expectedId: copy.id, spec: { ...limits, footprint: [2, 2], attachment: copy.attachment } };
      assert.ok(checkProp(JSON.stringify(copy), options).ok);
      const compared = checkProp(JSON.stringify(copy), { ...options, existing });
      assert.equal(compared.ok, false);
      assert.match(compared.errors[0], /same shapes/);
    }
  }
});

test('a duplicate already in the merged library blocks an unrelated slot', t => {
  const directory = scratch(t);
  const fixture = id => JSON.parse(readText(join(ROOT, 'test/fixtures/quality', id + '-pass.json')));
  for (const id of ['k004', 'k005']) writeFileSync(join(directory, id + '.json'), JSON.stringify({ ...fixture('k004'), id }));
  const candidate = fixture('k014');
  const result = checkSlot(JSON.stringify(candidate), candidate.id, { directory });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /k004\.json/);
  assert.match(result.errors[0], /k005\.json/);
});

test('exact fingerprints distinguish split parts, changed dimensions and a mirror', () => {
  const id = 'k003';
  const options = { expectedId: id, spec: loadSpec(ROOT, id) };
  const source = JSON.parse(readText(join(ROOT, 'test/fixtures/founding/k003.json')));
  const original = checkProp(JSON.stringify(source), options);
  assert.ok(original.ok);
  const existing = new Map([[original.fingerprint, 'k003.json']]);
  for (const edit of [
    prop => {
      const beam = prop.primitives[0];
      const upper = structuredClone(beam);
      beam.size[1] = 4;
      upper.position[1] += 4;
      upper.size[1] -= 4;
      prop.primitives.push(upper);
    },
    prop => { prop.primitives[0].size[0]--; },
    prop => {
      for (const part of prop.primitives) part.position[0] *= -1;
      prop.attachment.position[0] *= -1;
    },
  ]) {
    const variant = structuredClone(source);
    edit(variant);
    const result = checkProp(JSON.stringify(variant), { ...options, spec: { ...options.spec, attachment: variant.attachment }, existing });
    assert.ok(result.ok, result.errors[0]);
    assert.notEqual(result.fingerprint, original.fingerprint);
  }
});

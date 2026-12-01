import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { evaluateGate } from '../tools/desk-check/gate.mjs';
import { ROOT } from '../tools/desk-check/prop.mjs';

const spec = JSON.parse(readFileSync(join(ROOT, 'desk', 'project.json'), 'utf8'));
const tools = join(ROOT, 'tools', 'desk-check');
const scratchRoot = join(ROOT, 'scratch');
const item = JSON.parse(readFileSync(join(ROOT, 'desk', 'items', 'k002.json'), 'utf8'));
const text = readFileSync(join(ROOT, 'test/fixtures/founding', item.item_id + '.json'), 'utf8');
const path = item.slot_path;

function run(cwd, name, ...args) {
  const result = spawnSync(process.execPath, [join(tools, name + '.mjs'), ...args], { cwd, encoding: 'utf8' });
  assert.ifError(result.error);
  return result;
}

function withScratch(fn) {
  mkdirSync(scratchRoot, { recursive: true });
  const root = mkdtempSync(join(scratchRoot, 'desk-flow-'));
  try {
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function runSteps(root, gate, bytes, existing, extraArgs = []) {
  const gateFile = join(root, 'gate.json');
  const evidence = bytes === undefined ? {} : {
    bytes: Buffer.byteLength(bytes), sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  writeFileSync(gateFile, JSON.stringify({ ...evidence, ...gate }));
  if (bytes) writeFileSync(join(root, 'submission.json'), bytes);
  const checked = run(root, 'prop', '--gate', gateFile, '--out', root,
    ...(existing ? ['--existing', existing] : []), ...extraArgs);
  const final = run(root, 'final', '--out', root, '--stage', 'prop');
  return { checked, final, verdict: JSON.parse(readFileSync(join(root, 'verdict.json'), 'utf8')) };
}

test('the local preview agrees with the added-file mode enforced in CI', () => {
  withScratch(root => {
    for (const path of ['tools/desk-check', 'desk', 'src/format.js', 'package.json']) {
      cpSync(join(ROOT, path), join(root, path), { recursive: true });
    }
    mkdirSync(join(root, 'props'));
    const file = join(root, item.slot_path);
    writeFileSync(file, text);
    const preview = () => spawnSync(process.execPath, ['tools/desk-check/local.mjs', item.slot_path], { cwd: root, encoding: 'utf8' });
    chmodSync(file, 0o644);
    const regular = preview();
    assert.equal(regular.status, 0, regular.stderr + regular.stdout);
    chmodSync(file, 0o755);
    const executable = preview();
    assert.equal(executable.status, 1);
    assert.match(executable.stdout, /executable/);
  });
});

test('the final verifier requires an explicit expected stage', () => {
  withScratch(root => {
    writeFileSync(join(root, 'verdict.json'), JSON.stringify({ item_id: item.item_id, accepted: true }));
    const result = run(root, 'final', '--out', root);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /REJECTED:/);
  });
});

test('the gate reports a bounded change-list read through its CLI', () => {
  withScratch(root => {
    const file = join(root, 'name-status.z');
    for (const [n, reason] of [[200, /not a slot/], [201, /too large to verify/]]) {
      writeFileSync(file, ['A', 'a'.repeat(n), ''].join('\0'));
      const result = run(root, 'gate', '--out', root, '--repo', root, '--name-status', file,
        '--project', join(ROOT, 'desk', 'project.json'));
      assert.equal(result.status, 1);
      assert.match(result.stdout, reason);
      assert.equal(JSON.parse(readFileSync(join(root, 'verdict.json'))).accepted, false);
    }
  });
});

test('gate data reaches the prop check, whose trusted item wins over an imitation in the current directory', () => {
  const bytes = Buffer.from(text);
  const accepted = evaluateGate({
    project: spec, nameStatus: `A\0${path}\0`, title: item.item_id,
    git: {
      entryAt: () => ({ mode: '100644', type: 'blob', oid: 'id' }),
      existsOnBase: () => false, size: () => bytes.length, read: () => bytes,
    },
  });
  assert.equal(accepted.ok, true, accepted.reason);
  const gate = { kind: 'add', path: accepted.path, item_id: accepted.itemId, file: 'submission.json' };
  withScratch(root => {
    const fake = join(root, 'desk', 'items');
    mkdirSync(fake, { recursive: true });
    const imitation = { ...item, spec: { ...item.spec, attachment: { name: 'other', position: [0, 64, 0] } } };
    writeFileSync(join(fake, 'k002.json'), JSON.stringify(imitation));

    const existing = join(root, 'props');
    mkdirSync(existing);
    const good = runSteps(root, gate, accepted.bytes, existing);
    assert.equal(good.checked.status, 0, good.checked.stdout + good.checked.stderr);
    assert.match(good.checked.stdout, /^ACCEPTED: k002 \(16 shapes, 188 triangles, 202 cm high, 2×1 cells\)$/m);
    assert.equal(good.verdict.stage, 'prop');
    assert.equal(good.final.status, 0);

    const hostile = JSON.stringify({ ...JSON.parse(text), attachment: imitation.spec.attachment });
    const bad = runSteps(root, gate, hostile, existing);
    assert.equal(bad.checked.status, 1);
    assert.match(bad.checked.stdout, /named sign-mount/);
    assert.equal(bad.final.status, 1);
  });
});

test('unsafe files, malformed scratch records and unreadable base comparisons cannot yield a green verdict', () => {
  withScratch(root => {
    const existing = join(root, 'props');
    mkdirSync(existing);
    const gate = { kind: 'add', path, item_id: 'k002', file: 'submission.json' };
    for (const [header, bytes, base, reason] of [
      [gate, text, undefined, /requires --existing/],
      [{ ...gate, file: '../something.json' }, text, existing, /extracted submission/],
      [{ ...gate, path: 'props/k005.json' }, text, existing, /matching slot/],
      [{ ...gate, kind: 'other' }, text, existing, /unknown kind/],
      [gate, Buffer.from([0xff, 0xfe]), existing, /valid UTF-8/],
      [gate, Buffer.from([0xef, 0xbb, 0xbf]), existing, /byte order mark/],
      [gate, Buffer.from([0]), existing, /NUL/],
      [gate, ' '.repeat(32769), existing, /too large to verify/],
    ]) {
      const state = runSteps(root, header, bytes, base);
      assert.equal(state.checked.status, 1, state.checked.stdout);
      assert.match(state.checked.stdout, reason);
      assert.equal(state.final.status, 1);
    }
    writeFileSync(join(existing, 'k001.json'), '{}');
    const badBase = runSteps(root, gate, text, existing);
    assert.match(badBase.checked.stdout, /cannot verify merged prop k001/);
    assert.equal(badBase.final.status, 1);
  });
});

test('authorized desk removal reaches the final verdict without reading submission data', () => {
  const accepted = evaluateGate({
    project: spec, nameStatus: `D\0${path}\0`, title: 'remove k002',
    pr: { authorId: String(spec.desk_bot_id), headRepo: 'loopfunder/prop-kit',
      baseRepo: 'loopfunder/prop-kit', headRef: 'desk/remove-k002-deadbeef' },
    git: {
      entryAt: () => null, existsOnBase: () => true,
      size: () => assert.fail('removal sized the deleted file'),
      read: () => assert.fail('removal read the deleted file'),
    },
  });
  assert.equal(accepted.ok, true, accepted.reason);
  withScratch(root => {
    const state = runSteps(root, { kind: accepted.kind, path: accepted.path, item_id: accepted.itemId });
    assert.equal(state.checked.status, 0, state.checked.stdout);
    assert.equal(state.final.status, 0, state.final.stdout);
    assert.equal(state.verdict.kind, 'remove');
  });
});

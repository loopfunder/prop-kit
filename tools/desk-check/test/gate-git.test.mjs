// End-to-end gate runs against real git repositories built in a temp folder,
// the way CI uses it: a merge commit whose first parent is base, a name-status
// listing written to a file, and the gate CLI reading the repository as data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE = join(dirname(fileURLToPath(import.meta.url)), '..', 'gate.mjs');
const PROP = join(dirname(fileURLToPath(import.meta.url)), '..', 'prop.mjs');
const SEEDS = new URL('../../../props/', import.meta.url);
const FINAL = join(dirname(fileURLToPath(import.meta.url)), '..', 'final.mjs');

const gitDisabled = process.env.PROP_KIT_NO_GIT === '1';
const hasGit = !gitDisabled && spawnSync('git', ['--version']).status === 0;
const gitSkip = !hasGit && (gitDisabled ? 'git explicitly disabled' : 'git not installed');

const project = {
  slug: 'test-project',
  check_name: 'desk-check',
  slots: [{ pattern: '^props/(?<item>k[0-9]{3})\\.json$', item_id: '{item}', max_bytes: 32768 }],
  protected: ['tools/**', '.github/**', 'desk/**', 'package.json'],
};

function makeRepo(prChange, proj = project) {
  const root = mkdtempSync(join(tmpdir(), 'desk-gate-'));
  const repo = join(root, 'repo');
  mkdirSync(repo);
  const env = {
    ...process.env,
    HOME: root,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 't',
    GIT_AUTHOR_EMAIL: 't@example.invalid',
    GIT_COMMITTER_NAME: 't',
    GIT_COMMITTER_EMAIL: 't@example.invalid',
  };
  const git = (...args) => execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: repo, env, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  git('init', '-q', '-b', 'main', '--template=');
  mkdirSync(join(repo, 'props'));
  writeFileSync(join(repo, 'props', 'k001.json'), '{"id":"k001"}');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  git('checkout', '-q', '-b', 'pr');
  prChange(repo, git);
  git('add', '-A');
  git('commit', '-q', '-m', 'pr');
  git('checkout', '-q', '--detach', 'main');
  git('merge', '-q', '--no-ff', '-m', 'merge', 'pr');
  const scratch = join(root, 'scratch');
  mkdirSync(scratch);
  writeFileSync(join(scratch, 'name-status.z'), execFileSync('git', ['diff', '--name-status', '-z', '--no-renames', 'HEAD^1', 'HEAD'], { cwd: repo, env, stdio: ['ignore', 'pipe', 'pipe'] }));
  writeFileSync(join(root, 'project.json'), JSON.stringify(proj));
  return { root, repo, scratch };
}

function runGate({ root, repo, scratch }, title, facts = {}) {
  // Only the variables git needs; the gate gets the title and the pull request
  // facts the way CI passes them.
  const r = spawnSync(process.execPath, [GATE, '--repo', join(repo, '.git'), '--name-status', join(scratch, 'name-status.z'), '--project', join(root, 'project.json'), '--out', scratch], {
    env: { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR ?? tmpdir(), HOME: root, ...(title === undefined ? {} : { PR_TITLE: title }), ...facts },
    encoding: 'utf8',
  });
  return r;
}

// The two steps after the gate, as the workflow runs them: the prop step only
// when the gate passed, the verdict step always.
// The merged props the prop step compares with stand in for base/props.
function runRest({ root, scratch }, gateStatus, existing) {
  const opts = { env: { PATH: process.env.PATH }, encoding: 'utf8' };
  const base = join(root, 'base-props');
  mkdirSync(base, { recursive: true });
  for (const [name, text] of Object.entries(existing ?? { 'k001.json': readFileSync(new URL('k001.json', SEEDS), 'utf8') })) writeFileSync(join(base, name), text);
  const prop = gateStatus === 0 ? spawnSync(process.execPath, [PROP, '--gate', join(scratch, 'gate.json'), '--existing', base, '--out', scratch], opts) : null;
  const final = spawnSync(process.execPath, [FINAL, '--out', scratch, '--stage', 'prop'], opts);
  return { prop, final };
}

test('real git: a single added prop passes and is extracted as data', { skip: gitSkip }, () => {
  const ctx = makeRepo((repo) => writeFileSync(join(repo, 'props', 'k002.json'), '{"id":"k002"}'));
  try {
    const r = runGate(ctx, 'k002');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^GATE OK: props\/k002\.json -> k002/m);
    assert.equal(readFileSync(join(ctx.scratch, 'submission.json'), 'utf8'), '{"id":"k002"}');
    const gate = JSON.parse(readFileSync(join(ctx.scratch, 'gate.json'), 'utf8'));
    assert.equal(gate.item_id, 'k002');
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test('real git: a symlink in the slot is rejected', { skip: gitSkip }, () => {
  const ctx = makeRepo((repo) => symlinkSync('/etc/passwd', join(repo, 'props', 'k002.json')));
  try {
    const r = runGate(ctx, 'k002');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /^REJECTED: .*regular file/m);
    assert.equal(existsSync(join(ctx.scratch, 'submission.json')), false);
    const v = JSON.parse(readFileSync(join(ctx.scratch, 'verdict.json'), 'utf8'));
    assert.equal(v.accepted, false);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test('real git: modifying an existing prop is rejected', { skip: gitSkip }, () => {
  const ctx = makeRepo((repo) => writeFileSync(join(repo, 'props', 'k001.json'), '{"id":"k001","x":1}'));
  try {
    const r = runGate(ctx, 'k001');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /^REJECTED: .*must be added/m);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test('real git: a file name with a command substitution is rejected and nothing runs', { skip: gitSkip }, () => {
  const ctx = makeRepo((repo) => writeFileSync(join(repo, 'props', '$(touch PWNED).json'), '{}'));
  try {
    const r = runGate(ctx, 'k002');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /^REJECTED: .*path/m);
    assert.equal(existsSync(join(ctx.root, 'PWNED')), false);
    assert.equal(existsSync(join(ctx.scratch, 'PWNED')), false);
    assert.equal(r.stdout.trim().split('\n').filter((l) => l.startsWith('REJECTED')).length, 1);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test('real git: two files are rejected', { skip: gitSkip }, () => {
  const ctx = makeRepo((repo) => {
    writeFileSync(join(repo, 'props', 'k002.json'), '{}');
    writeFileSync(join(repo, 'package.json'), '{}');
  });
  try {
    const r = runGate(ctx, 'k002');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /^REJECTED: .*exactly one file/m);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test('gate CLI fails closed when the title is missing', { skip: gitSkip }, () => {
  const ctx = makeRepo((repo) => writeFileSync(join(repo, 'props', 'k002.json'), '{}'));
  try {
    const r = runGate(ctx, undefined);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /^REJECTED: /m);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

// Removals by the desk.
const DESK_BOT_ID = '363262555';
const withBot = { ...project, desk_bot_id: Number(DESK_BOT_ID) };
const deskEnv = () => ({ PR_AUTHOR_ID: DESK_BOT_ID, PR_HEAD_REPO: 'loopfunder/prop-kit', PR_BASE_REPO: 'loopfunder/prop-kit', PR_HEAD_REF: 'desk/remove-k001-0a1b2c3d' });
const removeK001 = (repo) => rmSync(join(repo, 'props', 'k001.json'));

test('real git: a removal by the desk is accepted end to end (gate, prop step, verdict)', { skip: gitSkip }, () => {
  const ctx = makeRepo(removeK001, withBot);
  try {
    const r = runGate(ctx, 'remove k001', deskEnv());
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^GATE OK: removal of props\/k001\.json -> k001$/m);
    const gate = JSON.parse(readFileSync(join(ctx.scratch, 'gate.json'), 'utf8'));
    assert.equal(gate.kind, 'remove');
    assert.equal(gate.path, 'props/k001.json');
    assert.equal(gate.item_id, 'k001');
    assert.equal(gate.file, undefined, 'nothing is extracted for a removal');
    assert.equal(existsSync(join(ctx.scratch, 'submission.json')), false);
    const { prop, final } = runRest(ctx, r.status);
    assert.equal(prop.status, 0, prop.stdout + prop.stderr);
    assert.match(prop.stdout, /^ACCEPTED: removal of props\/k001\.json by the desk$/m);
    const v = JSON.parse(readFileSync(join(ctx.scratch, 'verdict.json'), 'utf8'));
    assert.deepEqual([v.stage, v.accepted, v.kind], ['prop', true, 'remove']);
    assert.equal(final.status, 0, final.stdout + final.stderr);
    assert.match(final.stdout, /^ACCEPTED: k001$/m);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test('real git: a removal fails the check when any one condition fails', { skip: gitSkip }, () => {
  const cases = [
    ['wrong author id', withBot, { PR_AUTHOR_ID: '1' }, /author/],
    ['missing desk_bot_id', project, {}, /desk_bot_id/],
    ['a fork as head', withBot, { PR_HEAD_REPO: 'mallory/prop-kit' }, /head repository/],
    ['a branch not starting with desk/remove-', withBot, { PR_HEAD_REF: 'remove-k001' }, /branch/],
    ['facts missing from env', withBot, { PR_AUTHOR_ID: undefined, PR_HEAD_REPO: undefined, PR_BASE_REPO: undefined, PR_HEAD_REF: undefined }, /author/],
    ['a malformed author id', withBot, { PR_AUTHOR_ID: `${DESK_BOT_ID}\n::error::forged` }, /author/],
    ['a malformed branch', withBot, { PR_HEAD_REF: 'desk/remove-$(touch PWNED)' }, /branch/],
  ];
  for (const [name, proj, override, reason] of cases) {
    const ctx = makeRepo(removeK001, proj);
    try {
      const env = { ...deskEnv(), ...override };
      for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
      const r = runGate(ctx, 'k001', env);
      assert.notEqual(r.status, 0, name);
      assert.match(r.stdout, reason, name);
      assert.equal(r.stdout.trim().split('\n').filter((l) => l.startsWith('REJECTED')).length, 1, name);
      assert.ok(!/^::/m.test(r.stdout), `${name}: no workflow command can be started from the output`);
      assert.equal(existsSync(join(ctx.scratch, 'gate.json')), false, name);
      assert.equal(existsSync(join(ctx.root, 'PWNED')), false);
      const { final } = runRest(ctx, r.status);
      assert.notEqual(final.status, 0, name);
      assert.match(final.stdout, /^REJECTED: /m);
    } finally {
      rmSync(ctx.root, { recursive: true, force: true });
    }
  }
});

test('real git: two deleted files, a deleted non-slot file, and a delete plus an add are rejected', { skip: gitSkip }, () => {
  const cases = [
    ['two deleted files', (repo) => (writeFileSync(join(repo, 'props', 'k002.json'), '{}'), null), (repo) => (rmSync(join(repo, 'props', 'k001.json')), rmSync(join(repo, 'props', 'k002.json'))), /exactly one file/],
    ['a deleted file outside a slot', (repo) => writeFileSync(join(repo, 'NOTES.md'), 'x'), (repo) => rmSync(join(repo, 'NOTES.md')), /not a slot/],
    ['a delete plus an add', null, (repo) => (rmSync(join(repo, 'props', 'k001.json')), writeFileSync(join(repo, 'props', 'k002.json'), '{}')), /exactly one file/],
  ];
  for (const [name, extraBase, change, reason] of cases) {
    // Extra base files go in as a first pull request commit merged before the real one.
    const ctx = makeRepo((repo, git) => {
      if (extraBase) {
        extraBase(repo);
        git('add', '-A');
        git('commit', '-q', '-m', 'more base');
        git('checkout', '-q', 'main');
        git('merge', '-q', '--ff-only', 'pr');
        git('checkout', '-q', 'pr');
      }
      change(repo);
    }, withBot);
    try {
      const r = runGate(ctx, 'k001', deskEnv());
      assert.notEqual(r.status, 0, name);
      assert.match(r.stdout, reason, name);
      const { final } = runRest(ctx, r.status);
      assert.notEqual(final.status, 0, name);
    } finally {
      rmSync(ctx.root, { recursive: true, force: true });
    }
  }
});

test('real git: an added prop passes end to end exactly as before, with the desk facts present or absent', { skip: gitSkip }, () => {
  const prop = readFileSync(new URL('k002.json', SEEDS), 'utf8');
  for (const facts of [{}, deskEnv(), { PR_AUTHOR_ID: 'junk', PR_HEAD_REPO: 'mallory/fork', PR_BASE_REPO: '', PR_HEAD_REF: 'main' }]) {
    const ctx = makeRepo((repo) => writeFileSync(join(repo, 'props', 'k002.json'), prop), withBot);
    try {
      const r = runGate(ctx, 'k002', facts);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stdout, /^GATE OK: props\/k002\.json -> k002/m);
      assert.equal(JSON.parse(readFileSync(join(ctx.scratch, 'gate.json'), 'utf8')).kind, 'add');
      const rest = runRest(ctx, r.status);
      assert.equal(rest.prop.status, 0, rest.prop.stdout);
      assert.equal(rest.final.status, 0, rest.final.stdout);
      assert.match(rest.final.stdout, /^ACCEPTED: k002$/m);
      // and the title rule still applies
      const bad = runGate(ctx, 'k003', facts);
      assert.notEqual(bad.status, 0);
      assert.match(bad.stdout, /title/);
    } finally {
      rmSync(ctx.root, { recursive: true, force: true });
    }
  }
});

test('real git: a renamed, recoloured copy of a merged prop passes the gate but fails the check', { skip: gitSkip }, () => {
  const original = {
    id: 'k004', title: 'Original marker', attachment: { name: 'top-mount', position: [0, 64, 0] },
    primitives: [
      { shape: 'box', size: [14, 63, 16], position: [0, 0, 0], color: '#b96546' },
      { shape: 'box', size: [16, 1, 17], position: [0, 63, 0], color: '#dca44e' },
    ],
  };
  const copy = {
    ...original, id: 'k005', title: 'Paper marker',
    primitives: original.primitives.map(p => ({ ...p, color: '#317d79', rotation_y: 90 })).reverse(),
  };
  const ctx = makeRepo((repo) => writeFileSync(join(repo, 'props', 'k005.json'), JSON.stringify(copy)));
  try {
    const r = runGate(ctx, 'k005');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const { prop, final } = runRest(ctx, r.status, { 'k004.json': JSON.stringify(original) });
    assert.notEqual(prop.status, 0, prop.stdout);
    assert.match(prop.stdout, /^REJECTED: this prop has the same shapes as props\/k004\.json; design a new prop$/m);
    assert.notEqual(final.status, 0);
    assert.match(final.stdout, /^REJECTED: this prop has the same shapes as props\/k004\.json/m);
  } finally {
    rmSync(ctx.root, { recursive: true, force: true });
  }
});

test('the prop step refuses a gate.json of an unknown kind', () => {
  const scratch = new URL('../../../scratch/', import.meta.url);
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(fileURLToPath(new URL('desk-prop-', scratch)));
  try {
    for (const gate of [{ kind: 'weird', item_id: 'k001' }, { kind: 'remove', item_id: 'k001' }, { kind: 'remove', path: 'props/k001.json' }]) {
      writeFileSync(join(root, 'gate.json'), JSON.stringify(gate));
      const r = spawnSync(process.execPath, [PROP, '--gate', join(root, 'gate.json'), '--out', root], { env: { PATH: process.env.PATH }, encoding: 'utf8' });
      assert.notEqual(r.status, 0, JSON.stringify(gate));
      assert.match(r.stdout, /^REJECTED: /m);
      assert.equal(JSON.parse(readFileSync(join(root, 'verdict.json'), 'utf8')).accepted, false);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

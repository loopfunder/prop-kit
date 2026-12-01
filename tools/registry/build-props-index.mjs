#!/usr/bin/env node
// Builds props/index.json from the prop files and the git history. The file
// is never committed: .github/workflows/main.yml builds it when the site is
// deployed, and you build it locally to preview.
//   node tools/registry/build-props-index.mjs           write props/index.json
//   node tools/registry/build-props-index.mjs --check   exit 1 if it would change
//   add --no-history for a local preview without repository metadata
//
// Author: the GitHub handle of whoever added the file, taken from the commit
// that added it (git log --diff-filter=A). A prop can be removed by the desk and
// added again later, so the credit comes from the most recent addition: the
// file as it exists now. With squash merges made through the
// GitHub API that commit's author is the pull request author; the handle is
// read from the noreply e-mail when present, otherwise the author name is used
// if it looks like a handle.
//
// A builder without a GitHub account: the desk's GitHub App opens the pull request and squash-merges
// it with the message "Builder: ~name". Only when the adding commit was authored by that App (its
// noreply e-mail) and its message has that exact line is the author "~name". The same line in
// anyone else's commit is ignored.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkProp, loadSpec, readText } from '../desk-check/prop.mjs';
import { SLOT_COUNT, SLOT_ID, slotId } from '../../src/format.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HANDLE_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const NOREPLY_RE = /^(?:[0-9]+\+)?([A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38})@users\.noreply\.github\.com$/i;
const DESK_APP_RE = /^\d+\+loopfunder-desk\[bot\]@users\.noreply\.github\.com$/;
const BUILDER_LINE_RE = /^Builder: ~([A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38})$/;

export function handleFrom({ email, name }) {
  const m = NOREPLY_RE.exec(email ?? '');
  if (m) return m[1].toLowerCase();
  if (typeof name === 'string' && HANDLE_RE.test(name)) return name.toLowerCase();
  return null;
}

export function authorFrom({ email, name, message }) {
  if (DESK_APP_RE.test(email ?? '')) {
    for (const line of String(message ?? '').split(/\r?\n/)) {
      const m = BUILDER_LINE_RE.exec(line);
      if (m) return `~${m[1].toLowerCase()}`;
    }
  }
  return handleFrom({ email, name });
}

// git log output, one record per adding commit ("e-mail NUL name NUL message RS"), newest first
// (--topo-order: a commit is listed before its ancestors whatever its date says). The commit that
// added the file as it exists now is the first record.
export function parseLog(out) {
  const records = String(out).split('\x1e').map((r) => r.replace(/^\n/, '')).filter((r) => r.trim());
  const newest = records[0];
  if (!newest) return {};
  const [email, name, message] = newest.split('\0');
  return { email, name, message };
}

// entries: [{ file: 'p001.json', text, email, name, message }] -> { index, skipped }
export function buildPropsIndex(entries) {
  const props = [];
  const skipped = [];
  for (const e of [...entries].sort((a, b) => a.file.localeCompare(b.file))) {
    const id = e.file.replace(/\.json$/, '');
    if (!SLOT_ID.test(id) || e.file !== `${id}.json`) continue;
    const r = checkProp(e.text, { expectedId: id, spec: loadSpec(ROOT, id) });
    if (!r.ok) {
      skipped.push({ file: e.file, reason: r.errors[0] });
      continue;
    }
    const seedAuthor = Number(id.slice(1)) <= 3 ? 'loopfunder' : 'unknown';
    props.push({ id, title: r.prop.title, author: authorFrom(e) ?? seedAuthor, file: `props/${e.file}`, ...r.stats });
  }
  return { index: { version: 1, generated_by: 'tools/registry/build-props-index.mjs', props }, skipped };
}

export function serialize(index) {
  return `${JSON.stringify(index, null, 2)}\n`;
}

export function addedBy(file, cwd = ROOT) {
  try {
    return parseLog(execFileSync('git', ['log', '--topo-order', '--diff-filter=A', '--format=%ae%x00%an%x00%B%x1e', '--', `props/${file}`], { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString());
  } catch {
    return {};
  }
}

function main() {
  const dir = join(ROOT, 'props');
  const entries = [];
  for (let n = 1; n <= SLOT_COUNT; n++) {
    const file = `${slotId(n)}.json`;
    let text;
    try {
      text = readText(join(dir, file));
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    const credit = process.argv.includes('--no-history') ? {} : addedBy(file);
    entries.push({ file, text, ...credit });
  }
  const { index, skipped } = buildPropsIndex(entries);
  for (const s of skipped) console.log(`skipped ${s.file}: ${s.reason}`);
  const next = serialize(index);
  const target = join(dir, 'index.json');
  let prev = '';
  try {
    prev = readFileSync(target, 'utf8');
  } catch {}
  if (process.argv.includes('--check')) {
    if (prev !== next) {
      console.log('props/index.json is out of date');
      process.exit(1);
    }
    return;
  }
  if (prev !== next) writeFileSync(target, next);
  console.log(`props/index.json: ${index.props.length} props${prev === next ? ' (unchanged)' : ''}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

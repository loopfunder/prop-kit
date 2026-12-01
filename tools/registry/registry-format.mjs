#!/usr/bin/env node
import { credit, addedCredit } from './history.mjs';
import { loadProject } from '../desk-check/lib/common.mjs';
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
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeThumbs } from '../make-thumbs.mjs';
import { checkPublishedProp, loadSpec, readText } from '../desk-check/prop.mjs';
import { SLOT_COUNT, SLOT_ID, slotId } from '../../src/format.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export { handleFrom, parseLog } from './history.mjs';
export function authorFrom(record) {
  return credit(record, loadProject(join(ROOT, 'desk/project.json')).desk_bot_id);
}

// entries: [{ file: 'p001.json', text, email, name, message }] -> { index, skipped }
export function buildPropsIndex(entries) {
  const props = [];
  const slots = Array.from({ length: SLOT_COUNT }, (_, i) => {
    const id = slotId(i + 1);
    const { title, detail, spec } = JSON.parse(readText(join(ROOT, 'desk/items', id + '.json')));
    return { id, title, detail, spec };
  });
  const reserved = new Set(JSON.parse(readText(join(ROOT, 'desk/kit.json'))).seedIds);
  const skipped = [];
  for (const e of [...entries].sort((a, b) => a.file.localeCompare(b.file))) {
    const id = e.file.replace(/\.json$/, '');
    if (!SLOT_ID.test(id) || e.file !== `${id}.json`) continue;
    const r = checkPublishedProp(e.text, { expectedId: id, spec: loadSpec(ROOT, id), root: ROOT });
    if (!r.ok) {
      skipped.push({ file: e.file, reason: r.errors[0] });
      continue;
    }
    const seedAuthor = reserved.has(id) ? 'loopfunder' : 'unknown';
    props.push({ id, title: r.prop.title, author: authorFrom(e) ?? seedAuthor, file: `props/${e.file}`,
      tier: slots[Number(id.slice(1)) - 1].detail.tier, preview: `thumbs/${id}.svg`, ...r.stats });
  }
  const filled = new Set(props.map(prop => prop.id));
  const openSlots = slots.filter(({ id }) => !reserved.has(id) && !filled.has(id));
  return { index: { version: 1, generated_by: 'tools/registry/build-props-index.mjs', props, openSlots }, skipped };
}

export function serialize(index) {
  return `${JSON.stringify(index, null, 2)}\n`;
}

export function addedBy(file, cwd = ROOT) {
  return addedCredit("props/" + file, cwd);
}

export function main() {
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
  if (skipped.length) throw new Error(`${skipped[0].file}: ${skipped[0].reason}`);
  makeThumbs(ROOT, { check: process.argv.includes('--check') });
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

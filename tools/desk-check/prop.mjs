#!/usr/bin/env node
// Runs only trusted code. In CI this module, the item limits and all comparison
// files come from the base checkout. The gate's one extracted file is data.
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CELL_CM, MAX_BYTES, MAX_SHAPES, PALETTE, SLOT_COUNT, SLOT_ID, TRIANGLES, TURNS, slotId } from '../../src/format.js';
import { decodeUtf8, finish, safeText, summary } from './lib/common.mjs';
import { parseStrictJson } from './lib/strict-json.mjs';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const STAGE = 'prop';
const COLORS = new Set(Object.values(PALETTE));
const TOP = new Set(['id', 'title', 'attachment', 'primitives']);
const ATTACHMENT = new Set(['name', 'position']);
const PRIMITIVE = new Set(['shape', 'size', 'position', 'color', 'rotation_y']);
const TITLE = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N} ,’'-]*[\p{L}\p{M}\p{N}])?$/u;
const INVISIBLE = /\p{Default_Ignorable_Code_Point}/u;
const NAME = /^[a-z][a-z0-9-]{0,23}$/;
const MAX_CM = CELL_CM * 2;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const integer = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const vector = (v, n, lo, hi) => Array.isArray(v) && v.length === n && v.every(x => integer(x, lo, hi));
const reject = reason => ({ ok: false, errors: [reason] });

function checkKeys(value, set, where) {
  if (!object(value)) return `${where} must be a JSON object`;
  // Object keys and their length are bounded by MAX_BYTES before parsing.
  const unknown = Object.keys(value).find(key => !set.has(key));
  if (unknown !== undefined) return `${where}: unknown key "${safeText(unknown, 36)}"`;
}

function validSpec(spec) {
  if (!object(spec) || !vector(spec.footprint, 2, 1, 2) || spec.footprint[0] < spec.footprint[1] ||
      !integer(spec.max_height, 1, MAX_CM) || !integer(spec.max_shapes, 1, MAX_SHAPES) ||
      !object(spec.attachment) || typeof spec.attachment.name !== 'string' || !NAME.test(spec.attachment.name) ||
      !vector(spec.attachment.position, 3, -MAX_CM, MAX_CM)) return false;
  const [x, y, z] = spec.attachment.position;
  return Math.abs(x) * 2 < CELL_CM * spec.footprint[0] && Math.abs(z) * 2 < CELL_CM * spec.footprint[1] &&
    y > 0 && y <= spec.max_height;
}

// Horizontal coordinates here are doubled, so a 1 cm wide face has integer
// endpoints. At a slice of a roof, the interval endpoints are fractions with
// denominator height. Comparison by multiplication stays below 300 million.
function describe(p) {
  const [w, h, d] = p.size;
  const [x, y, z] = p.position;
  const turned = (p.rotation_y ?? 0) % 180 !== 0;
  return {
    x: x * 2, z: z * 2, y, top: y + h, h, wx: turned ? d : w, wz: turned ? w : d,
    slope: p.shape === 'box' ? null : turned ? 'z' : 'x',
  };
}

function section(p, y) {
  const xRadius = p.wx * (p.slope === 'x' ? p.top - y : p.h);
  const zRadius = p.wz * (p.slope === 'z' ? p.top - y : p.h);
  return {
    left: p.x * p.h - xRadius, right: p.x * p.h + xRadius,
    near: p.z * p.h - zRadius, far: p.z * p.h + zRadius, denominator: p.h,
  };
}

function overlapping(a, b) {
  return a.left * b.denominator < b.right * a.denominator && b.left * a.denominator < a.right * b.denominator &&
    a.near * b.denominator < b.far * a.denominator && b.near * a.denominator < a.far * b.denominator;
}

function contains(rect, x, z, strict) {
  const u = 2 * x * rect.denominator;
  const v = 2 * z * rect.denominator;
  return strict ? rect.left < u && u < rect.right && rect.near < v && v < rect.far :
    rect.left <= u && u <= rect.right && rect.near <= v && v <= rect.far;
}

// City-style primitive fingerprint with exact coordinates. Compare full
// strings to avoid relying on a hash collision assumption.
export function shapeFingerprint(primitives) {
  if (primitives.length > MAX_SHAPES) throw new Error('too large to verify: shape fingerprint');
  let best;
  let coordinates = primitives.map(p => [p.position[0], p.position[2]]);
  for (let turn = 0; turn < 4; turn++) {
    const left = Math.min(...coordinates.map(([x]) => x));
    const near = Math.min(...coordinates.map(([, z]) => z));
    const lines = primitives.map((p, i) => {
      const [x, z] = coordinates[i];
      let [w, h, d] = p.size;
      let orientation = ((p.rotation_y ?? 0) / 90 + turn) % 2;
      if (p.shape === 'box') {
        if (orientation) [w, d] = [d, w];
        orientation = 0;
      }
      return `${p.shape}:${w},${h},${d}:${x - left},${p.position[1]},${z - near}:${orientation}`;
    });
    const key = [...new Set(lines)].sort().join('|');
    if (best === undefined || key < best) best = key;
    coordinates = coordinates.map(([x, z]) => [z, -x]);
  }
  return best;
}

export function checkProp(text, { expectedId, spec, existing } = {}) {
  if (typeof text !== 'string') return reject('submission must be UTF-8 JSON text');
  if (text.length > MAX_BYTES || Buffer.byteLength(text) > MAX_BYTES) return reject(`too large to verify: file exceeds ${MAX_BYTES} bytes`);
  if (!validSpec(spec)) return reject('base item spec is missing or invalid; contact the desk');
  let prop;
  try {
    prop = parseStrictJson(text, { maxDepth: 4, maxLength: MAX_BYTES, integersOnly: true });
  } catch (error) {
    return reject(`invalid prop JSON: ${safeText(error.message, 110)}`);
  }
  const propKeys = checkKeys(prop, TOP, 'file');
  if (propKeys) return reject(propKeys);
  if (typeof prop.id !== 'string' || !SLOT_ID.test(prop.id) || prop.id !== expectedId) {
    return reject(`id must equal the slot file name (${safeText(expectedId, 12)})`);
  }
  if (typeof prop.title !== 'string' || prop.title.length > 120 || [...prop.title].length > 60 ||
      !TITLE.test(prop.title) || INVISIBLE.test(prop.title)) {
    return reject('title must be 1 to 60 characters of plain text (letters, numbers, spaces, commas, apostrophes or hyphens)');
  }

  const attachmentKeys = checkKeys(prop.attachment, ATTACHMENT, 'attachment');
  if (attachmentKeys) return reject(attachmentKeys);
  if (prop.attachment.name !== spec.attachment.name) return reject(`attachment must be named ${spec.attachment.name}`);
  const socket = spec.attachment.position;
  if (!vector(prop.attachment.position, 3, -MAX_CM, MAX_CM) || prop.attachment.position.some((n, i) => n !== socket[i])) {
    return reject(`attachment position must be exactly [${socket.join(', ')}] cm`);
  }

  const { primitives } = prop;
  if (!Array.isArray(primitives) || primitives.length < 1 || primitives.length > spec.max_shapes) {
    return reject(`primitives must contain 1 to ${spec.max_shapes} shapes`);
  }
  const [width, depth] = spec.footprint.map(n => n * CELL_CM);
  const solids = [];
  let height = 0;
  let triangles = 0;
  // The previous test caps this loop at 24.
  for (const [i, p] of primitives.entries()) {
    const at = `primitive ${i + 1}`;
    const keysError = checkKeys(p, PRIMITIVE, at);
    if (keysError) return reject(keysError);
    if (p.shape !== 'box' && p.shape !== 'prism') return reject(`${at}: shape must be box or prism`);
    if (!vector(p.size, 3, 1, MAX_CM)) return reject(`${at}: size must be [width, height, depth], integers from 1 to ${MAX_CM} cm`);
    if (!vector(p.position, 3, -MAX_CM, MAX_CM)) return reject(`${at}: position must be [x, y, z], integers from -${MAX_CM} to ${MAX_CM} cm`);
    if (!TURNS.includes(p.rotation_y === undefined ? 0 : p.rotation_y)) return reject(`${at}: rotation_y must be 0, 90, 180 or 270`);
    if (!COLORS.has(p.color)) return reject(`${at}: use a lowercase hex color from the shared palette in docs/FORMAT.md`);

    const solid = describe(p);
    if (solid.y < 0) return reject(`${at}: bottom is below ground (y = 0)`);
    if (solid.top > spec.max_height) return reject(`${at}: top is ${solid.top} cm, above the ${spec.max_height} cm height limit`);
    if (Math.abs(solid.x) + solid.wx > width || Math.abs(solid.z) + solid.wz > depth) {
      return reject(`${at}: rotated shape leaves the ${width} × ${depth} cm footprint centred on [0, 0]`);
    }
    solids.push(solid);
    height = Math.max(height, solid.top);
    triangles += TRIANGLES[p.shape];
  }

  const supporting = solids.map(p => p.y === 0);
  // At most 276 pairs. Roof sections only shrink as y rises. Testing the
  // first common slice with strict inequalities is exact for solid interiors:
  // a positive overlap continues above it, and a boundary-only touch cannot grow.
  for (const [i, a] of solids.entries()) {
    for (let j = 0; j < i; j++) {
      const b = solids[j];
      const y = Math.max(a.y, b.y);
      if (y < Math.min(a.top, b.top)) {
        if (overlapping(section(a, y), section(b, y))) return reject(`primitives ${j + 1} and ${i + 1} overlap in their interiors`);
      } else if (!a.slope && a.top === b.y && overlapping(section(a, y), section(b, y))) {
        supporting[j] = true;
      } else if (!b.slope && b.top === a.y && overlapping(section(a, y), section(b, y))) {
        supporting[i] = true;
      }
    }
  }
  // Support always points to a strictly lower bottom, so it must end at y=0.
  const floats = supporting.indexOf(false);
  if (floats !== -1) return reject(`primitive ${floats + 1} floats: put its bottom on the ground or against a box top over a positive area`);

  const [x, y, z] = socket;
  if (!solids.some(p => !p.slope && p.top === y && contains(section(p, y), x, z, true))) {
    return reject('attachment must sit strictly inside a box top at the specified height');
  }
  if (solids.some(p => p.top > y && contains(section(p, Math.max(p.y, y)), x, z, false))) {
    return reject('attachment is blocked: leave the vertical ray above the specified point clear of every shape');
  }

  const fingerprint = shapeFingerprint(primitives);
  const duplicate = existing?.get(fingerprint);
  if (duplicate) return reject(`this prop has the same shapes as props/${safeText(duplicate, 20)}; design a new prop`);
  return { ok: true, errors: [], prop, fingerprint, stats: { shapes: primitives.length, triangles, height, footprint: spec.footprint } };
}

export function readText(file) {
  if (!lstatSync(file).isFile()) throw new Error('expected a regular file');
  // Check the open descriptor too. The name may change during local preview.
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stats = fstatSync(fd);
    if (!stats.isFile()) throw new Error('expected a regular file');
    if (stats.size > MAX_BYTES) throw new Error(`too large to verify: file exceeds ${MAX_BYTES} bytes`);
    const bytes = Buffer.alloc(MAX_BYTES + 1);
    let count = 0;
    while (count < bytes.length) {
      const loaded = readSync(fd, bytes, count, bytes.length - count, null);
      if (loaded === 0) break;
      count += loaded;
    }
    if (count > MAX_BYTES) throw new Error(`too large to verify: file exceeds ${MAX_BYTES} bytes`);
    const { text, reason } = decodeUtf8(bytes.subarray(0, count));
    if (reason) throw new Error(reason);
    return text;
  } finally {
    closeSync(fd);
  }
}

export function loadSpec(root, id) {
  if (typeof id !== 'string' || !SLOT_ID.test(id)) throw new Error('invalid slot id; use k001 through k033');
  let item;
  try {
    item = parseStrictJson(readText(join(root, 'desk', 'items', `${id}.json`)), { maxDepth: 5, maxLength: MAX_BYTES, integersOnly: true });
  } catch (error) {
    throw new Error(`cannot read base item spec for ${id}: ${error.message}`);
  }
  if (item?.item_id !== id || item?.slot_path !== `props/${id}.json` || !validSpec(item.spec)) {
    throw new Error(`invalid base item spec for ${id}`);
  }
  return item.spec;
}

export function loadFingerprints(root, directory, skipId) {
  if (!lstatSync(directory).isDirectory()) throw new Error('existing props path must be a directory');
  const existing = new Map();
  // Enumerate the fixed 33 slots, never an unbounded directory listing.
  for (let n = 1; n <= SLOT_COUNT; n++) {
    const id = slotId(n);
    if (id === skipId) continue;
    const name = `${id}.json`;
    let text;
    try {
      text = readText(join(directory, name));
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw new Error(`cannot read merged prop ${name}: ${error.message}`);
    }
    const result = checkProp(text, { expectedId: id, spec: loadSpec(root, id) });
    if (!result.ok) throw new Error(`cannot verify merged prop ${name}: ${result.errors[0]}`);
    const previous = existing.get(result.fingerprint);
    if (previous) throw new Error(`merged props ${previous} and ${name} have the same shapes; repair the base library`);
    existing.set(result.fingerprint, name);
  }
  return existing;
}

export function checkSlot(text, id, { root = ROOT, directory = join(root, 'props') } = {}) {
  try {
    const result = checkProp(text, { expectedId: id, spec: loadSpec(root, id) });
    if (!result.ok) return result;
    const duplicate = loadFingerprints(root, directory, id).get(result.fingerprint);
    return duplicate ? reject(`this prop has the same shapes as props/${duplicate}; design a new prop`) : result;
  } catch (error) {
    return reject(error.message);
  }
}

export function verdict(id, result) {
  const stats = result.stats;
  return {
    stage: STAGE, accepted: result.ok, item_id: id, reason: result.errors[0], stats,
    summary: stats && `${id} (${stats.shapes} shapes, ${stats.triangles} triangles, ${stats.height} cm high, ${stats.footprint.join('×')} cells)`,
  };
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { gate: { type: 'string' }, out: { type: 'string' }, id: { type: 'string' }, existing: { type: 'string' } },
  });
  let id;
  let report;
  try {
    let text;
    if (values.gate) {
      const gate = JSON.parse(readText(values.gate));
      id = gate?.item_id;
      if (typeof id !== 'string' || !SLOT_ID.test(id) || gate.path !== `props/${id}.json`) throw new Error('gate.json has no matching slot path or item id');
      if (gate.kind === 'remove') {
        report = { stage: STAGE, kind: 'remove', accepted: true, item_id: id, summary: `removal of props/${id}.json by the desk` };
      } else {
        if (gate.kind !== 'add') throw new Error('gate.json has an unknown kind');
        if (gate.file !== 'submission.json') throw new Error('gate.json did not name the extracted submission.json');
        if (!values.existing) throw new Error('the prop step requires --existing to identify merged props on base');
        text = readText(join(dirname(values.gate), gate.file));
        if (gate.bytes !== Buffer.byteLength(text) || gate.sha256 !== createHash('sha256').update(text).digest('hex')) {
          throw new Error('submission bytes do not match the gate record');
        }
      }
    } else {
      if (positionals.length !== 1) throw new Error('usage: node tools/desk-check/prop.mjs <prop.json> [--id k004] [--existing props]');
      const [file] = positionals;
      id = values.id ?? basename(file, '.json');
      text = readText(file);
    }
    report ??= verdict(id, checkSlot(text, id, { directory: values.existing }));
  } catch (error) {
    report = verdict(id, reject(error.message));
  }
  // Numeric stats and the validated ID are safe to include. Keep errors in
  // the plain-text verdict so untrusted names never become summary markup.
  if (report.accepted) summary(`### desk-check prop accepted\n\n${report.summary}`);
  process.exitCode = finish(values.out, report);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

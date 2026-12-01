// Independent geometry oracle from docs/FORMAT.md. The inputs here have valid
// schemas. The production checker is called only at the comparison boundary.
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkProp, ROOT } from '../tools/desk-check/prop.mjs';

const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const minus = (a, b) => a.map((v, i) => v - b[i]);
const cross = ([a, b, c], [d, e, f]) => [b*f - c*e, c*d - a*f, a*e - b*d];

function extrema(vertices, axis) {
  const values = vertices.map(p => dot(p, axis));
  return [Math.min(...values), Math.max(...values)];
}

// Construct actual polyhedra on the half-centimetre lattice. Keep each
// polygon's perimeter so the tested axes include every edge direction.
function hull(p) {
  const [w, h, d] = p.size;
  const floor = [[-w, 0, -d], [w, 0, -d], [w, 0, d], [-w, 0, d]];
  const box = p.shape === 'box';
  const crown = box ? floor.map(([x, , z]) => [x, 2*h, z]) : [[0, 2*h, -d], [0, 2*h, d]];
  const vertices = [...floor, ...crown].map(([x, y, z]) => {
    for (let degrees = p.rotation_y ?? 0; degrees > 0; degrees -= 90) [x, z] = [z, -x];
    return [x, y, z].map((v, i) => v + 2*p.position[i]);
  });
  const faces = box
    ? [[0,1,2,3], [4,5,6,7], [0,1,5,4], [1,2,6,5], [2,3,7,6], [3,0,4,7]]
    : [[0,1,2,3], [0,1,4], [2,3,5], [1,2,5,4], [3,0,4,5]];
  const edges = [];
  const planes = faces.map(face => {
    const points = face.map(i => vertices[i]);
    const sides = points.map((v, i) => minus(points[(i + 1) % points.length], v));
    edges.push(...sides);
    let normal = cross(sides[0], sides[1]);
    if (vertices.some(v => dot(normal, minus(v, points[0])) > 0)) normal = normal.map(v => -v);
    return { normal, bound: dot(normal, points[0]) };
  });
  return {
    vertices, edges, planes, box,
    bounds: [[1,0,0], [0,1,0], [0,0,1]].map(axis => extrema(vertices, axis)),
  };
}

function separated(a, b, axis) {
  if (axis.every(v => v === 0)) return false;
  const [low, high] = extrema(a.vertices, axis);
  const [otherLow, otherHigh] = extrema(b.vertices, axis);
  return high <= otherLow || otherHigh <= low;
}

function intersects(a, b) {
  for (const plane of [...a.planes, ...b.planes]) {
    if (separated(a, b, plane.normal)) return false;
  }
  for (const u of a.edges) {
    for (const v of b.edges) if (separated(a, b, cross(u, v))) return false;
  }
  return true;
}

// Clip the upward vertical ray to each closed face half-space. Bounds are
// fractions, including tangencies. All products for the generated cases are
// exactly representable integers.
function blocksRay(solid, [x, y, z]) {
  if (solid.bounds[1][1] <= y) return false;
  let low = [y, 1];
  let high;
  for (const { normal: [a, b, c], bound } of solid.planes) {
    const distance = bound - a*x - c*z;
    if (b === 0 && distance < 0) return false;
    if (b < 0 && -distance*low[1] > low[0]*-b) low = [-distance, -b];
    if (b > 0 && (!high || distance*high[1] < high[0]*b)) high = [distance, b];
  }
  return low[0]*high[1] <= high[0]*low[1];
}

function judge(prop, spec) {
  if (prop.primitives.length < 1 || prop.primitives.length > spec.max_shapes) return false;
  const solids = prop.primitives.map(hull);
  const socket = spec.attachment.position.map(n => 2*n);
  if (prop.attachment.name !== spec.attachment.name ||
      prop.attachment.position.some((v, i) => 2*v !== socket[i])) return false;
  const limits = [200 * spec.footprint[0], 2 * spec.max_height, 200 * spec.footprint[1]];
  if (solids.some(s => s.vertices.some(p => p.some((v, i) =>
    v < (i === 1 ? 0 : -limits[i]) || v > limits[i])))) return false;

  for (let i = 0; i < solids.length; i++) {
    for (const other of solids.slice(i + 1)) if (intersects(solids[i], other)) return false;
  }

  // Grow the entire supported assembly from the ground up.
  const reached = new Set(solids.filter(s => s.bounds[1][0] === 0));
  for (const base of reached) {
    if (!base.box) continue;
    for (const next of solids) {
      if (base.bounds[1][1] !== next.bounds[1][0]) continue;
      if ([0, 2].every(i => Math.max(base.bounds[i][0], next.bounds[i][0]) <
                            Math.min(base.bounds[i][1], next.bounds[i][1]))) reached.add(next);
    }
  }
  return reached.size === solids.length &&
    solids.some(s => s.box && s.bounds[1][1] === socket[1] &&
      [0, 2].every(i => s.bounds[i][0] < socket[i] && socket[i] < s.bounds[i][1])) &&
    solids.every(s => !blocksRay(s, socket));
}

const part = (shape, size, position, rotation_y = 0) =>
  ({ shape, size, position, rotation_y, color: '#317d79' });
const box = (size, position, rotation) => part('box', size, position, rotation);

function generator(seed) {
  let state = seed;
  return (lo, hi) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return lo + Math.floor((state / 2**32) * (hi - lo + 1));
  };
}

function example(group, rand) {
  const turn = () => 90 * rand(0, 3);
  const shape = () => rand(0, 1) ? 'prism' : 'box';
  const size = () => [rand(1, 45), rand(1, 32), rand(1, 45)];
  const h = rand(1, 35);
  const mount = [-65, h, -55];
  const parts = [box([31, h, 25], [-65, 0, -55], turn())];
  switch (group) {
    case 0: { // Two pitched or flat solids, possibly crossing on perpendicular axes.
      parts.push(part(shape(), size(), [10, 0, 10], turn()));
      parts.push(part(shape(), size(), [rand(-15, 35), 0, rand(-15, 35)], turn()));
      break;
    }
    case 1: { // Different floor elevations. Upper shapes can overhang their supports.
      const level = rand(1, 23);
      parts.push(box([9, level, 21], [30, 0, 0]));
      parts.push(part(shape(), size(), [rand(18, 36), level, 0], turn()));
      parts.push(part('prism', [rand(17, 51), rand(10, 45), 27], [0, 0, 0], turn()));
      break;
    }
    case 2: { // Exposed/blocked mount and positive-area/edge-only contact.
      const [x, , z] = mount;
      parts.push(part(shape(), [rand(1, 25), 8, rand(1, 25)],
        [x + rand(0, 30), h + rand(0, 1), z + rand(-5, 5)], turn()));
      break;
    }
    case 3: { // Odd dimensions, rotated footprint, height and floor boundaries.
      parts.push(part(shape(), size(), [rand(74, 101), rand(-1, 0), rand(65, 94)], turn()));
      break;
    }
    case 4: { // Two supports under a bridge; input order is immaterial.
      const level = rand(2, 25);
      parts.push(box([7, level, 9], [-15, 0, 0]), box([9, level, 9], [15, 0, 0]));
      parts.push(box([rand(20, 48), 5, 17], [0, level, rand(0, 14)]));
      parts.push(part(shape(), [9, 11, 7], [rand(-17, 17), level + 5, 4], turn()));
      break;
    }
    case 5: { // Explore the closed boundary of a roof at the mount's elevation.
      parts[0] = box([2, h, 2], [mount[0] + rand(-1, 1), 0, mount[2]]);
      parts.push(part('prism', [rand(10, 61), h + rand(0, 24), 18],
        [mount[0] + rand(5, 31), 0, mount[2] + rand(6, 12)], turn()));
      break;
    }
  }
  if (rand(0, 1)) parts.reverse();
  const attachment = { name: 'test-mount', position: mount };
  return {
    prop: { id: 'k004', title: 'Bench', attachment, primitives: parts },
    spec: { footprint: [1, 1], max_height: 50, max_shapes: 8, attachment },
  };
}

test('solid hull oracle agrees with the checker on 1,800 deterministic assemblies', t => {
  const rand = generator(0x1c730eab);
  const unique = new Set();
  const accepted = Array(6).fill(0);
  for (let i = 0; i < 1800; i++) {
    const group = i % accepted.length;
    const { prop, spec } = example(group, rand);
    const text = JSON.stringify(prop);
    unique.add(text);
    const expected = judge(prop, spec);
    const result = checkProp(text, { expectedId: prop.id, spec });
    assert.equal(result.ok, expected, 'case ' + i + ': ' + text + ' ' + result.errors.join(' '));
    if (expected) {
      accepted[group]++;
      assert.equal(result.stats.height, Math.max(...prop.primitives.map(p => p.position[1] + p.size[1])));
      assert.equal(result.stats.triangles, prop.primitives.reduce((n, p) => n + (p.shape === 'box' ? 12 : 8), 0));
    }
  }
  assert.equal(unique.size, 1800);
  for (const count of accepted) assert.ok(count >= 10 && count <= 290, 'both verdicts in each family');
  const total = accepted.reduce((a, b) => a + b);
  t.diagnostic(total + ' accepted, ' + (1800 - total) + ' rejected');
});

function workspace(t) {
  const dir = mkdtempSync(join(ROOT, '.judge-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function cli(...args) {
  const result = spawnSync(process.execPath, [join(ROOT, 'tools/desk-check/prop.mjs'), ...args],
    { encoding: 'utf8', timeout: 20_000 });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

test('the prop stage judges the exact bytes recorded by the addition gate', t => {
  const dir = workspace(t);
  const record = join(dir, 'gate.json');
  const existing = join(dir, 'props');
  mkdirSync(existing);
  const source = readFileSync(join(ROOT, 'test/fixtures/founding/k001.json'));
  const evidence = { bytes: source.length, sha256: createHash('sha256').update(source).digest('hex') };
  const header = { kind: 'add', item_id: 'k001', path: 'props/k001.json', file: 'submission.json' };
  writeFileSync(join(dir, header.file), source);
  const run = fields => {
    writeFileSync(record, JSON.stringify({ ...header, ...fields }));
    return cli('--gate', record, '--existing', existing, '--out', dir);
  };
  assert.equal(run(evidence).status, 0);
  for (const fields of [{ ...evidence, bytes: source.length + 1 }, { ...evidence, sha256: '0'.repeat(64) }, {}]) {
    const checked = run(fields);
    assert.equal(checked.status, 1);
    assert.match(checked.stdout, /REJECTED:.*gate/i);
    const verdict = JSON.parse(readFileSync(join(dir, 'verdict.json'), 'utf8'));
    assert.equal(verdict.accepted, false);
  }
});

test('oversized files and excessive nesting produce ordinary CLI verdicts', t => {
  const file = join(workspace(t), 'k004.json');
  writeFileSync(file, '{}');
  truncateSync(file, 16 * 1024 * 1024); // Sparse fixture, read rejected by file metadata.
  let result = cli(file);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /REJECTED:.*too large to verify/);
  writeFileSync(file, '['.repeat(2048) + '0' + ']'.repeat(2048));
  result = cli(file);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /REJECTED:.*nesting deeper than 4/);
});

test('a 0.0025 cm clearance, exact tangency and a 0.0025 cm intrusion differ', () => {
  const attachment = { name: 'test-mount', position: [-150, 100, -90] };
  const spec = { attachment, footprint: [2, 2], max_height: 300, max_shapes: 8 };
  // At y=199 the eave extends to width / 400 cm from the ridge.
  // The beam's near side is 0.5 cm from that ridge and its post is clear.
  for (const turn of [0, 90]) {
    for (const width of [199, 200, 201]) {
      const rotated = (x, y) => turn ? [0, y, -x] : [x, y, 0];
      const prop = {
        id: 'k024', title: 'Canopy', attachment,
        primitives: [
          box([6, 100, 8], [-150, 0, -90]),
          part('prism', [width, 200, 21], [0, 0, 0], turn),
          box([3, 199, 9], rotated(120, 0), turn),
          box([129, 4, 11], rotated(65, 199), turn),
        ],
      };
      const expected = width <= 200;
      assert.equal(judge(prop, spec), expected);
      const actual = checkProp(JSON.stringify(prop), { expectedId: prop.id, spec });
      assert.equal(actual.ok, expected, JSON.stringify(actual.errors));
    }
  }
});

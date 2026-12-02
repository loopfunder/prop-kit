// Display finishes for the 3D view. The piece data stays the measure: every
// part keeps its authored planes, paint and placement; only edges, surface
// response and grounding shade are added for the eye. Independent of the DOM.
import { PALETTE } from './format.js';
import { displayBox } from './geometry.js';

// Each paint stands for a finish on the street. Roughness, metal and surface
// relief follow that finish; the paint colour itself is never altered.
export const FINISHES = Object.freeze({
  ink: { finish: 'ironwork', roughness: .46, metalness: .32, relief: 'speckle', bump: .35 },
  pine: { finish: 'painted timber', roughness: .64, metalness: 0, relief: 'grain', bump: 1.1 },
  teal: { finish: 'enamel', roughness: .36, metalness: .06, relief: 'speckle', bump: .2 },
  rust: { finish: 'terracotta', roughness: .8, metalness: 0, relief: 'speckle', bump: 1 },
  ochre: { finish: 'brass paint', roughness: .5, metalness: .14, relief: 'speckle', bump: .3 },
  cream: { finish: 'limewashed board', roughness: .8, metalness: 0, relief: 'grain', bump: .45 },
  plum: { finish: 'cloth', roughness: .93, metalness: 0, relief: 'weave', bump: .6 },
  stone: { finish: 'stone', roughness: .92, metalness: 0, relief: 'speckle', bump: 1.25 },
});
const byColor = new Map(Object.entries(PALETTE).map(([name, color]) => [color, name]));
export const paintName = color => byColor.get(color);

// Shade toward the ground plane, as ambient light is blocked close to it.
export const groundShade = height => 1 - .3 * Math.exp(-Math.max(0, height) / .09);

// A gable whose broad faces stay on the authored planes. The eaves keep their
// sharp measured tips; the ridge gets a small fillet (it drops at most 2 mm)
// and the gable ends roll over into the slopes, so light catches the edges.
export function displayPrism(THREE, [width, height, depth], segments = 3) {
  const [hw, hh] = [width / 2, height / 2];
  const largest = Math.min(.028, Math.min(width, height, depth) * .18);
  const apex = 2 * Math.atan2(hw, height);
  const ridge = Math.min(largest, .002 / Math.max(1e-9, 1 / Math.sin(apex / 2) - 1));
  const roll = largest;
  const slope = Math.hypot(hw, height);
  const right = [height / slope, hw / slope], left = [-height / slope, hw / slope], down = [0, -1];
  const eave = Math.atan2(height, hw);
  const miter = (x, inward) => {
    const length = Math.min(1.6, 1 / Math.sin(eave / 2));
    return [inward * Math.cos(eave / 2) * length, Math.sin(eave / 2) * length];
  };
  // Outline in counter-clockwise order: [point, outward normal, inward shift].
  const outline = [[[-hw, -hh], down, miter(-hw, 1)], [[hw, -hh], down, miter(hw, -1)], [[hw, -hh], right, miter(hw, -1)]];
  const centre = [0, hh - ridge / Math.sin(apex / 2)];
  const [from, to] = [Math.atan2(right[1], right[0]), Math.atan2(left[1], left[0])];
  const pull = Math.min(1, ridge / roll);
  // An even count puts a sample on the crown, so the ridge keeps its height.
  const arc = 2 * Math.ceil(segments / 2);
  for (let s = 0; s <= arc; s++) {
    const angle = from + (to - from) * s / arc;
    const normal = [Math.cos(angle), Math.sin(angle)];
    outline.push([[centre[0] + ridge * normal[0], centre[1] + ridge * normal[1]], normal, [-normal[0] * pull, -normal[1] * pull]]);
  }
  outline.push([[-hw, -hh], left, miter(-hw, 1)]);
  const rings = [];
  for (let s = segments; s >= 0; s--) rings.push([-1, Math.PI / 2 * s / segments]);
  for (let s = 0; s <= segments; s++) rings.push([1, Math.PI / 2 * s / segments]);
  const position = [], normal = [], index = [];
  for (const [side, angle] of rings) {
    const [lift, out] = [1 - Math.cos(angle), Math.sin(angle)];
    for (const [[x, y], [nx, ny], [sx, sy]] of outline) {
      position.push(x + roll * lift * sx, y + roll * lift * sy, side * (depth / 2 - roll + roll * out));
      const n = [Math.cos(angle) * nx, Math.cos(angle) * ny, side * out];
      const length = Math.hypot(...n);
      normal.push(n[0] / length, n[1] / length, n[2] / length);
    }
  }
  const count = outline.length;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let k = 0; k < count; k++) {
      const a = r * count + k, b = r * count + (k + 1) % count, c = a + count, d = b + count;
      index.push(a, b, d, a, d, c);
    }
  }
  // Close each gable end with a fan over its rolled-in outline.
  for (const [ring, side] of [[0, -1], [rings.length - 1, 1]]) {
    const base = position.length / 3;
    const first = ring * count * 3;
    let [cx, cy] = [0, 0];
    for (let k = 0; k < count; k++) {
      const [x, y] = [position[first + 3 * k], position[first + 3 * k + 1]];
      position.push(x, y, side * depth / 2);
      normal.push(0, 0, side);
      cx += x / count; cy += y / count;
    }
    position.push(cx, cy, side * depth / 2);
    normal.push(0, 0, side);
    for (let k = 0; k < count; k++) {
      const [a, b] = [base + k, base + (k + 1) % count];
      index.push(...(side > 0 ? [base + count, a, b] : [base + count, b, a]));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

// Box-project texture coordinates in metres, with the part's longest side
// along U so timber grain runs down posts and along planks.
function projectUVs(positions, normals, size, density) {
  const uv = new Float32Array(positions.length / 3 * 2);
  for (let i = 0; i < positions.length / 3; i++) {
    const n = [0, 1, 2].map(axis => Math.abs(normals[3 * i + axis]));
    const facing = n.indexOf(Math.max(...n));
    const [a, b] = [0, 1, 2].filter(axis => axis !== facing).sort((p, q) => size[q] - size[p]);
    uv[2 * i] = positions[3 * i + a] * density;
    uv[2 * i + 1] = positions[3 * i + b] * density;
  }
  return uv;
}

// parts: [{ shape, size, position, rotation, color }] in metres (as from
// primitiveToMesh). Returns one merged geometry per finish, with the exact
// paint carried in vertex colours, so a whole piece draws in a few calls.
export function finishedParts(THREE, parts, { shade = groundShade, density = 2.2 } = {}) {
  const buckets = new Map();
  const color = new THREE.Color();
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const part of parts) {
    const local = part.shape === 'prism' ? displayPrism(THREE, part.size) : displayBox(THREE, part.size);
    const flat = local.index ? local.toNonIndexed() : local;
    const positions = flat.attributes.position.array;
    const uv = projectUVs(positions, flat.attributes.normal.array, part.size, density);
    flat.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    turn.setFromAxisAngle(up, part.rotation || 0);
    matrix.compose(new THREE.Vector3(...part.position), turn, new THREE.Vector3(1, 1, 1));
    flat.applyMatrix4(matrix);
    color.set(part.color);
    const world = flat.attributes.position.array;
    const colors = new Float32Array(world.length);
    for (let i = 0; i < world.length; i += 3) {
      const tone = shade(world[i + 1]);
      colors[i] = color.r * tone;
      colors[i + 1] = color.g * tone;
      colors[i + 2] = color.b * tone;
    }
    flat.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const name = paintName(part.color) ?? 'stone';
    if (!buckets.has(name)) buckets.set(name, []);
    buckets.get(name).push(flat);
    if (flat !== local) local.dispose();
  }
  return [...buckets].map(([name, list]) => ({ name, finish: FINISHES[name], geometry: mergeFlat(THREE, list) }));
}

export function mergeFlat(THREE, list) {
  const merged = new THREE.BufferGeometry();
  const keys = Object.keys(list[0].attributes).filter(key => list.every(g => g.attributes[key]));
  for (const key of keys) {
    const size = list[0].attributes[key].itemSize;
    const total = list.reduce((sum, g) => sum + g.attributes[key].array.length, 0);
    const array = new Float32Array(total);
    let offset = 0;
    for (const g of list) {
      array.set(g.attributes[key].array, offset);
      offset += g.attributes[key].array.length;
    }
    merged.setAttribute(key, new THREE.BufferAttribute(array, size));
  }
  for (const g of list) g.dispose();
  merged.computeBoundingSphere();
  return merged;
}

// Soft contact shade beneath every part that stands on the ground, merged
// into one transparent sheet. offset moves a whole piece along the street.
export function contactSheet(THREE, parts, [offsetX, offsetZ] = [0, 0], lift = 0) {
  const list = [];
  for (const part of parts) {
    if (part.position[1] - part.size[1] / 2 > .001) continue;
    const plane = new THREE.PlaneGeometry(part.size[0] * 1.52 + .06, part.size[2] * 1.52 + .06);
    plane.rotateX(-Math.PI / 2);
    plane.rotateY(part.rotation || 0);
    plane.translate(part.position[0] + offsetX, lift, part.position[2] + offsetZ);
    list.push(plane.toNonIndexed());
    plane.dispose();
  }
  return list.length ? mergeFlat(THREE, list) : null;
}

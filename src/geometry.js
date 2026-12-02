// Data-to-mesh descriptions, independent of the DOM and WebGL.
import { MAX_SHAPES, PALETTE, SLOT_COUNT, SLOT_ID, TURNS } from './format.js';

const colors = new Set(Object.values(PALETTE));
const vec = (array, size, lo, hi) => Array.isArray(array) && array.length === size &&
  array.every(n => Number.isInteger(n) && n >= lo && n <= hi);

export function registryEntries(index) {
  const entries = new Map();
  if (!Array.isArray(index?.props)) return [];
  for (const entry of index.props.slice(0, SLOT_COUNT)) {
    if (!entry || typeof entry.id !== 'string' || !SLOT_ID.test(entry.id) || entry.file !== `props/${entry.id}.json` ||
        typeof entry.title !== 'string' || entry.title.length > 120 || !vec(entry.footprint, 2, 1, 2) ||
        !vec([entry.height, entry.shapes, entry.triangles], 3, 1, 400) || entry.shapes > MAX_SHAPES) continue;
    if (entries.has(entry.id)) continue;
    const { id, file, title, author, height, shapes, triangles, footprint } = entry;
    const record = { id, file, title, author, height, shapes, triangles, footprint };
    if (['starter', 'standard', 'showcase'].includes(entry.tier)) record.tier = entry.tier;
    entries.set(id, record);
  }
  return [...entries.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function primitiveToMesh(p) {
  if (!p || (p.shape !== 'box' && p.shape !== 'prism') || !vec(p.size, 3, 1, 400) ||
      !vec(p.position, 3, -400, 400) || p.position[1] < 0 || !colors.has(p.color)) return null;
  const rotation = p.rotation_y === undefined ? 0 : p.rotation_y;
  if (!TURNS.includes(rotation)) return null;
  const [x, y, z] = p.position;
  return {
    shape: p.shape, size: p.size.map(n => n / 100), position: [x / 100, (y + p.size[1] / 2) / 100, z / 100],
    color: p.color, rotation: rotation * Math.PI / 180,
  };
}

export function propToModel(data, entry) {
  if (data?.id !== entry.id || !Array.isArray(data.primitives) || data.primitives.length !== entry.shapes ||
      !vec(data.attachment?.position, 3, -400, 400) || typeof data.attachment.name !== 'string' ||
      !/^[a-z][a-z0-9-]{0,23}$/.test(data.attachment.name)) return null;
  const meshes = data.primitives.map(primitiveToMesh);
  if (meshes.some(mesh => !mesh)) return null;
  return { ...entry, meshes, attachment: data.attachment };
}

// Frame the mesh rather than its allocated shelf footprint. A roof has the
// same horizontal extents as its rectangular base.
export function modelFrame(meshes) {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const mesh of meshes) {
    const [x, , z] = mesh.position;
    const [w, , d] = mesh.size;
    const sideways = Math.round(mesh.rotation / (Math.PI / 2)) % 2;
    const halfX = (sideways ? d : w) / 2;
    const halfZ = (sideways ? w : d) / 2;
    minX = Math.min(minX, x - halfX);
    maxX = Math.max(maxX, x + halfX);
    minZ = Math.min(minZ, z - halfZ);
    maxZ = Math.max(maxZ, z + halfZ);
  }
  return { width: maxX - minX + .45, depth: maxZ - minZ + .45, centerX: (minX + maxX) / 2, centerZ: (minZ + maxZ) / 2 };
}

// Each prop has a 4 m square clear zone, with room for curb and footway.
// Slots alternate across the street. Even a single piece is street-side.
export function streetPositions(count) {
  const columns = Math.ceil(count / 2);
  return Array.from({ length: count }, (_, n) => [
    5.2 * Math.floor(n / 2) - 2.6 * (columns - 1), n % 2 ? 3.3 : -3.3,
  ]);
}

// The supplied renderer draws these eight outward-wound triangles.
export function prismPositions(width, height, depth) {
  const [x, y, z] = [width / 2, height / 2, depth / 2];
  const A = [-x, -y, z], B = [x, -y, z], C = [0, y, z];
  const D = [-x, -y, -z], E = [x, -y, -z], F = [0, y, -z];
  return [
    [A, B, C], [E, D, F],
    [D, E, B], [D, B, A],
    [B, E, F], [B, F, C],
    [D, A, C], [D, C, F],
  ].flat(2);
}

// Round only the outer edge of the painted display mesh. Each broad face still
// lies on its authored plane; even thin handles keep their full dimensions.
export function displayBox(THREE, size) {
  const geometry = new THREE.BoxGeometry(2, 2, 2, 5, 5, 5);
  const radius = Math.min(.028, Math.min(...size) * .18);
  const {position, normal} = geometry.attributes;
  const point = new THREE.Vector3(), direction = new THREE.Vector3();
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index);
    for (let axis = 0; axis < 3; axis++) {
      const original = point.getComponent(axis);
      direction.setComponent(axis, Math.sign(original) * Math.max(0, (Math.abs(original) - .2) / .8));
      point.setComponent(axis, Math.sign(original) * (size[axis] / 2 - radius));
    }
    direction.normalize();
    point.addScaledVector(direction, radius);
    position.setXYZ(index, point.x, point.y, point.z);
    normal.setXYZ(index, direction.x, direction.y, direction.z);
  }
  return geometry;
}

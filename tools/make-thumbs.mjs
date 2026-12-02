// Build the same orthographic studies offline that the viewer uses on paper.
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectMeshes } from '../src/drawing.js';
import { primitiveToMesh } from '../src/geometry.js';
import { SLOT_ID } from '../src/format.js';
import { sketchFor } from './slot-sketches.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function plate(title, label, meshes, ghost) {
  const { faces, contacts, viewBox: [left, top, width, height] } = projectMeshes(meshes);
  const scale = Math.min(144 / width, (ghost ? 90 : 110) / height);
  const offsetX = (160 - width * scale) / 2;
  const offsetY = ((ghost ? 92 : 112) - height * scale) / 2;
  const place = points => points.map(([x, y]) => [
    ((x - left) * scale + offsetX).toFixed(2), ((y - top) * scale + offsetY).toFixed(2),
  ].join(',')).join(' ');
  const tone = (color, multiplier) => '#' + color.slice(1).match(/../g)
    .map(v => Math.min(255, Math.round(parseInt(v, 16) * multiplier)).toString(16).padStart(2, '0')).join('');
  // Each paint and face angle gets one soft top-lit gradient, as on the live paper view.
  const fills = new Map();
  const polygons = faces.map(({ points, color, shade }) => {
    const key = color + shade;
    if (!fills.has(key)) fills.set(key, '<linearGradient id="f' + fills.size + '" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="' +
      tone(color, shade * 1.09) + '"/><stop offset="1" stop-color="' + tone(color, shade * .9) + '"/></linearGradient>');
    const id = 'f' + [...fills.keys()].indexOf(key);
    return '<polygon points="' + place(points) + '" fill="url(#' + id + ')"/>';
  }).join('');
  const lift = Math.max(width, height) * scale * .018;
  const shadow = contacts.map(points => '<polygon points="' + place(points.map(([x, y]) => [x + lift / scale, y + lift / scale])) + '"/>').join('');
  const footer = ghost ? '<path d="M8 94h144" stroke="#9ea998"/><text x="8" y="106" font-family="monospace" font-size="9" fill="#274339">' + escape(label) + '</text>' : '';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="112" viewBox="0 0 160 112" role="img"><title>' + escape(title) +
    '</title><defs><filter id="s" x="-40%" y="-70%" width="180%" height="240%"><feGaussianBlur stdDeviation="1.6"/></filter>' +
    [...fills.values()].join('') + '</defs><rect width="160" height="112" fill="' + (ghost ? '#e4ece1' : '#eae5d6') +
    '"/><g fill="#3c362b" opacity=".42" filter="url(#s)">' + shadow + '</g><g stroke="' + (ghost ? '#457263' : '#35453b') + '" stroke-width="' + (ghost ? '.6' : '.28') +
    '" stroke-linejoin="round">' + polygons + '</g>' + footer + '</svg>\n';
  if (Buffer.byteLength(svg) >= 20000) throw new Error('Oversized thumbnail for ' + title);
  return svg;
}

export function exhibitPlate(prop) {
  return plate(prop.title, '', prop.primitives.map(primitiveToMesh), false);
}

export function slotPlate(item) {
  const label = [item.item_id.toUpperCase(), item.detail.tier.toUpperCase(), item.spec.footprint.join('×')].join(' · ');
  return plate(item.title, label, sketchFor(item.item_id), true);
}

export function makeThumbs(root = ROOT, { check = false } = {}) {
  const out = join(root, 'thumbs');
  if (!check) mkdirSync(out, { recursive: true });
  const expected = new Set();
  function emit(name, art) {
    expected.add(name);
    const target = join(out, name);
    if (existsSync(target) && readFileSync(target, 'utf8') === art) return;
    if (check) throw new Error('Out-of-date thumbnail ' + name);
    writeFileSync(target, art);
  }
  for (const file of readdirSync(join(root, 'desk/items')).sort()) {
    const id = file.replace(/\.json$/, '');
    if (!SLOT_ID.test(id) || file !== id + '.json') continue;
    const item = JSON.parse(readFileSync(join(root, 'desk/items', file)));
    const source = join(root, 'props', file);
    if (existsSync(source)) {
      const art = exhibitPlate(JSON.parse(readFileSync(source)));
      emit(id + '.svg', art);
      if (item.detail.preview === 'thumbs/slot-' + id + '.svg') emit('slot-' + id + '.svg', art);
    } else {
      const art = slotPlate(item);
      emit('slot-' + id + '.svg', art);
      if (item.detail.preview === 'thumbs/' + id + '.svg') emit(id + '.svg', art);
    }
  }
  for (const file of readdirSync(out)) {
    if (!/^(slot-)?k[0-9]{3}\.svg$/.test(file) || expected.has(file)) continue;
    if (check) throw new Error('Obsolete thumbnail ' + file);
    unlinkSync(join(out, file));
  }
  return expected.size;
}

if (import.meta.main) console.log(makeThumbs(ROOT, { check: process.argv.includes('--check') }) + ' thumbnails');

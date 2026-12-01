import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { authorLine, modelFrame, prismPositions, propToModel, registryEntries, streetPositions } from './geometry.js';
import { drawing } from './drawing.js';

import { renderSlots, showConstruction, thumbnail, tiers } from './catalogue.js';

const byId = id => document.getElementById(id);
const stage = byId('stage');
const viewport = byId('viewport');
const shelf = byId('shelf-list');
const heading = byId('view-title');
const status = byId('viewer-status');
const metadata = byId('metadata');
const mountButton = byId('toggle-socket');
const streetButton = byId('show-street');
const controlIds = ['turn-left', 'turn-right', 'zoom-in', 'zoom-out', 'reset-view', 'toggle-socket'];

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xeee5cf);
scene.add(new THREE.HemisphereLight(0xfff7e6, 0x687661, 2.0));
const sun = new THREE.DirectionalLight(0xffe4bb, 2.4);
sun.position.set(5, 10, 6);
scene.add(sun, sun.target);

const camera = new THREE.PerspectiveCamera(37, 1, 0.05, 900);
let renderer;
let orbit;
let world;
let marker;
let frame;
let baseDistance;
let models = [];
let entries = [];
let openSlots = [];
let pendingSelection = false;
let featuredId;
const shelfLinks = new Map();
const preference = matchMedia('(prefers-color-scheme: dark)');
let chosenTheme;
try { chosenTheme = localStorage.getItem('prop-kit-theme'); } catch {}

function setTheme() {
  const dark = chosenTheme ? chosenTheme === 'dark' : preference.matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  byId('theme').setAttribute('aria-pressed', String(dark));
  scene.background = new THREE.Color(dark ? 0x475e5b : 0xdce7dd);
  draw();
}
setTheme();
preference.addEventListener('change', setTheme);
byId('theme').addEventListener('click', () => {
  chosenTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('prop-kit-theme', chosenTheme); } catch {}
  setTheme();
});

try {
  renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = .025;
  sun.shadow.bias = -.00045;
  orbit = new OrbitControls(camera, stage);
  orbit.enableDamping = false;
  orbit.enablePan = false;
  orbit.maxPolarAngle = Math.PI * .493;
  orbit.minPolarAngle = .18;
  orbit.addEventListener('change', draw);
} catch {
  renderer = null;
  stage.hidden = true;
}

function draw() {
  if (renderer && world) renderer.render(scene, camera);
}

function say(message) {
  status.textContent = message;
  status.hidden = !message;
}

function block(size, pos, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness: .82 }));
  mesh.position.set(...pos);
  mesh.receiveShadow = true;
  return mesh;
}

function placeModel(parent, model, x, z) {
  const group = new THREE.Group();
  group.userData.piece = model.id;
  group.position.set(x, 0, z);
  for (const part of model.meshes) {
    const geometry = part.shape === 'box' ? new THREE.BoxGeometry(...part.size) : new THREE.BufferGeometry();
    if (part.shape === 'prism') {
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(prismPositions(...part.size), 3));
      geometry.computeVertexNormals();
    }
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: part.color, roughness: .78 }));
    mesh.position.set(...part.position);
    mesh.rotation.y = part.rotation;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  parent.add(group);
}

function floor(width, depth) {
  const ground = block([width, .1, depth], [0, -.32, 0], 0xd7c49c);
  world.add(ground);
}

function buildStreet() {
  const columns = Math.max(1, Math.ceil(models.length / 2));
  const length = columns * 5.2 + 1.8;
  floor(length + .35, 12);
  world.add(block([length, .18, 2.3], [0, -.18, 0], 0x8a8d77));
  for (const side of [-1, 1]) {
    world.add(block([length, .21, 4.55], [0, -.115, side * 3.52], 0xe0d1af));
    world.add(block([length, .17, .17], [0, -.115, side * 1.16], 0xb7a98b));
    for (let joint = 1; joint < columns * 3; joint++) {
      const along = length * (joint / (columns * 3) - .5);
      world.add(block([.018, .008, 4.5], [along, -.008, side * 3.52], 0xb7a98b));
    }
  }
  for (let i = 0; i < columns * 3; i++) {
    const x = (i - (columns * 3 - 1) / 2) * 1.46;
    world.add(block([.62, .011, .075], [x, -.085, 0], 0xf0d6a0));
  }
  for (const [i, [x, z]] of streetPositions(models.length).entries()) {
    const model = models[i];
    const [w, d] = model.footprint.map(n => n * 2);
    world.add(block([w, .07, d], [x, -.035, z], z < 0 ? 0xc7b893 : 0xcbbe9e));
    placeModel(world, model, x, z);
  }
  return { width: length, depth: 12, height: Math.max(1, ...models.map(m => m.height / 100)), angle: .47, elevation: .59 };
}

function buildProp(model) {
  const bounds = modelFrame(model.meshes);
  world.add(block([bounds.width, .08, bounds.depth], [bounds.centerX, -.04, bounds.centerZ], 0x8e9f94));
  placeModel(world, model, 0, 0);

  const [x, y, z] = model.attachment.position.map(n => n / 100);
  marker = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0x12674f, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(.088, .115, 24), material);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .008;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .20, 8), material);
  stem.position.y = .105;
  const tip = new THREE.Mesh(new THREE.OctahedronGeometry(.062), material);
  tip.position.y = .235;
  marker.add(ring, stem, tip);
  marker.position.set(x, y, z);
  marker.visible = false;
  world.add(marker);

  return { ...bounds, height: model.height / 100 + .08, angle: .43, elevation: .28 };
}

// Fit the perspective view to the projected bounds of all displays. The camera
// orientation is also the reset pose. Pad corners leave room for drag and zoom.
function fitDistance() {
  const target = new THREE.Vector3(frame.centerX ?? 0, frame.height * (frame.centerX === undefined ? -.32 : .42), frame.centerZ ?? 0);
  const direction = new THREE.Vector3(
    Math.sin(frame.angle) * Math.cos(frame.elevation), Math.sin(frame.elevation),
    Math.cos(frame.angle) * Math.cos(frame.elevation),
  );
  const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
  const up = direction.clone().cross(right);
  const field = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let distance = 2;
  for (const x of [-frame.width / 2, frame.width / 2]) {
    for (const z of [-frame.depth / 2, frame.depth / 2]) {
      for (const y of [0, frame.height]) {
        const p = new THREE.Vector3(x, y - target.y, z);
        const depth = Math.max(Math.abs(p.dot(right)) / (field * camera.aspect), Math.abs(p.dot(up)) / field);
        distance = Math.max(distance, p.dot(direction) + depth * 1.09);
      }
    }
  }
  return { distance, direction, target };
}

function resetView() {
  if (!orbit || !frame) return;
  const { distance, direction, target } = fitDistance();
  baseDistance = distance;
  orbit.minDistance = Math.min(1.8, distance / 3);
  orbit.maxDistance = distance * 2.4;
  orbit.target.copy(target);
  camera.position.copy(target).addScaledVector(direction, distance);
  orbit.update();
  draw();
}

function layout() {
  if (!renderer) return;
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;
  if (!width || !height) return;
  const scale = baseDistance ? camera.position.distanceTo(orbit.target) / baseDistance : 1;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  if (!frame || !baseDistance) return;
  baseDistance = fitDistance().distance;
  orbit.maxDistance = baseDistance * 2.4;
  zoomTo(baseDistance * scale);
}

function zoomTo(distance) {
  const arm = camera.position.clone().sub(orbit.target).setLength(distance);
  camera.position.copy(orbit.target).add(arm);
  orbit.update();
  draw();
}

function turn(angle) {
  const arm = camera.position.clone().sub(orbit.target);
  arm.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  camera.position.copy(orbit.target).add(arm);
  orbit.update();
  draw();
}

function rebuild(model) {
  if (!renderer || !models.length) return;
  if (world) {
    scene.remove(world);
    world.traverse(child => {
      child.geometry?.dispose();
      if (child.material) child.material.dispose();
    });
  }
  world = new THREE.Group();
  marker = null;
  frame = model ? buildProp(model) : buildStreet();
  const span = Math.max(frame.width, frame.depth, model ? 5 : 0) * .73;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: span + 32 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(world);
  renderer.shadowMap.needsUpdate = true;
  for (const id of controlIds) byId(id).disabled = false;
  resetView();
}

function itemStats(model) {
  return `${model.footprint.join(' × ')} cells · ${model.height} cm high · ${model.shapes} ${model.shapes === 1 ? 'shape' : 'shapes'} · ${model.triangles} triangles`;
}

function show() {
  const id = location.hash.slice(1) || featuredId;
  const model = models.find(entry => entry.id === id);
  const hasSelection = Boolean(model);
  for (const [key, link] of shelfLinks) {
    if (key === id) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  heading.textContent = model?.title ?? 'Street scene';
  byId('plate').textContent = model ? `Study ${model.id.toUpperCase()}` : 'Assembly table';
  document.title = `${model?.title ?? 'A street in pieces'} — Prop Kit`;
  byId('copy-status').textContent = '';
  byId('manual-link').hidden = true;
  const titles = models.map(entry => entry.title).join(', ');
  streetButton.hidden = !models.length || id === 'street';
  byId('credit').hidden = !model;
  byId('model-label').textContent = model ? `${model.height} cm high` : 'Field model';
  mountButton.hidden = !hasSelection;
  mountButton.textContent = 'Show mount';
  mountButton.setAttribute('aria-pressed', 'false');
  metadata.hidden = !hasSelection;
  if (model) {
    byId('credit').textContent = authorLine(model.author);
    showConstruction(byId('construction'), model);
    byId('stats').textContent = itemStats(model);
    byId('mount').textContent = `Mount ${model.attachment.name} at [${model.attachment.position.join(', ')}] cm`;
    byId('download').href = model.file;
    const gables = model.meshes.filter(mesh => mesh.shape === 'prism').length;
    const boxes = model.meshes.length - gables;
    byId('stage-description').textContent =
      `3D view of ${model.title}. On a display platform, ${boxes} ${boxes === 1 ? 'box' : 'boxes'} and ${gables} ${gables === 1 ? 'gable' : 'gables'}. ${itemStats(model)}. ${byId('mount').textContent}.`;
  } else {
    byId('stage-description').textContent = `Two rows of props beside one street. ${titles || 'The shelf is empty.'}`;
  }
  rebuild(model);
  const paper = byId('paper-view');
  if (!renderer && models.length) {
    const pads = streetPositions(models.length);
    paper.replaceChildren(drawing(model ? model.meshes : models.flatMap((piece, index) => piece.meshes.map(mesh => ({ ...mesh, position: mesh.position.map((value, axis) => value + (axis === 0 ? pads[index][0] : axis === 2 ? pads[index][1] : 0)) })))));
    paper.hidden = false;
  }
  document.querySelector('.controls').hidden = !renderer || !models.length;
  if (!models.length) say(entries.length ? 'The piece files could not be opened. Reload to try again.' : 'An empty street, ready for its first piece.');
  else if (id && id !== 'street' && !model) say('That prop is unavailable. Choose a prop from the shelf.');
  else if (models.length < entries.length) say('Some props could not be loaded.');
  else if (!renderer) say('Paper view · 3D rotation is unavailable on this device.');
  else say('');
  if (pendingSelection) {
    pendingSelection = false;
    heading.focus({ preventScroll: true });
    heading.closest('.viewer').scrollIntoView({ block: 'start' });
  }
}

function buildShelf() {
  shelf.setAttribute('aria-busy', 'false');
  byId('shelf-note').textContent = models.length ? 'Select a study to see its construction.' : entries.length ? 'The catalogue could not be assembled.' : 'No pieces have landed yet. Choose an open slot to start the street.';
  const rank = model => tiers.includes(model.tier) ? tiers.indexOf(model.tier) : tiers.length;
  const studies = [...models].sort((a, b) => rank(a) - rank(b));
  if (studies.length) {
    featuredId = studies[0].id;
    byId('inspect').href = `#${featuredId}`;
    byId('inspect').hidden = false;
  }
  byId('shelf-count').textContent = models.length < entries.length ? `${models.length} of ${entries.length} loaded` : `${models.length} ${models.length === 1 ? 'piece' : 'pieces'}`;
  for (const model of studies) {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'shelf-item';
    link.href = `#${model.id}`;
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.append(thumbnail('thumbs/' + model.id + '.svg', ''));
    swatch.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.className = 'item-text';
    const title = document.createElement('span');
    title.className = 'item-title';
    title.textContent = model.title;
    const detail = document.createElement('span');
    detail.className = 'item-meta';
    detail.textContent = authorLine(model.author);
    const serial = document.createElement('span');
    serial.className = 'serial';
    serial.textContent = [model.id.toUpperCase(), model.tier].filter(Boolean).join(' / ');
    const numbers = document.createElement('span');
    numbers.className = 'numbers';
    numbers.textContent = `${model.height} cm · ${model.shapes} shapes · ${model.triangles} tris`;
    text.append(serial, title, detail, numbers);
    const arrow = document.createElement('span');
    arrow.className = 'item-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '→';
    link.append(swatch, text, arrow);
    link.addEventListener('click', event => {
      if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      pendingSelection = true;
      if (location.hash === `#${model.id}`) {
        event.preventDefault();
        show();
      }
    });
    li.append(link);
    shelf.append(li);
    shelfLinks.set(model.id, link);
  }
}

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Unable to open ${path}`);
  return response.json();
}

function showSlots() {
  renderSlots(byId('slot-list'), openSlots, byId('tier-filter').value, byId('slot-count'));
}
byId('tier-filter').addEventListener('change', showSlots);

async function start() {
  try {
    const index = await fetchJson('props/index.json');
    if (!Array.isArray(index?.props)) throw new Error('Missing prop list');
    entries = registryEntries(index);
    if (index.props.length && !entries.length) throw new Error('Unreadable prop list');
    const files = await Promise.allSettled(entries.map(async entry => propToModel(await fetchJson(entry.file), entry)));
    models = files.flatMap(file => file.status === 'fulfilled' && file.value ? [file.value] : []);
    openSlots = Array.isArray(index.openSlots) ? index.openSlots : [];
    showSlots();
    byId('commission-list').hidden = false;
    buildShelf();
    pendingSelection = models.some(model => location.hash === `#${model.id}`);
    show();
    window.addEventListener('hashchange', show);
  } catch {
    shelf.setAttribute('aria-busy', 'false');
    document.querySelector('.controls').hidden = true;
    byId('shelf-note').textContent = 'Reload to try opening the catalogue again.';
    byId('shelf-count').textContent = 'Unavailable';
    say('The prop index could not be loaded.');
  }
}

new ResizeObserver(layout).observe(viewport);
layout();
let pointerStart;
stage.addEventListener('pointerdown', event => {
  pointerStart = event.isPrimary && event.button === 0 ? [event.clientX, event.clientY] : null;
});
stage.addEventListener('pointercancel', () => { pointerStart = null; });
stage.addEventListener('pointerup', event => {
  const start = pointerStart;
  pointerStart = null;
  if (!start || location.hash !== '#street' || !world || Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) return;
  const bounds = stage.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(2 * (event.clientX - bounds.left) / bounds.width - 1, 1 - 2 * (event.clientY - bounds.top) / bounds.height), camera);
  let hit = ray.intersectObjects(world.children, true)[0]?.object;
  while (hit && !hit.userData.piece) hit = hit.parent;
  if (hit) { pendingSelection = true; location.hash = hit.userData.piece; }
});
byId('turn-left').addEventListener('click', () => turn(-Math.PI / 8));
byId('turn-right').addEventListener('click', () => turn(Math.PI / 8));
byId('zoom-in').addEventListener('click', () => zoomTo(camera.position.distanceTo(orbit.target) * .8));
byId('zoom-out').addEventListener('click', () => zoomTo(camera.position.distanceTo(orbit.target) * 1.25));
byId('reset-view').addEventListener('click', resetView);
mountButton.addEventListener('click', () => {
  if (!marker) return;
  marker.visible = !marker.visible;
  mountButton.setAttribute('aria-pressed', String(marker.visible));
  mountButton.textContent = marker.visible ? 'Hide mount' : 'Show mount';
  draw();
});
streetButton.addEventListener('click', () => {
  pendingSelection = true;
  location.hash = 'street';
});

byId('inspect').addEventListener('click', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  pendingSelection = true;
  if (location.hash === byId('inspect').hash) { event.preventDefault(); show(); }
});
byId('copy-link').addEventListener('click', async () => {
  const current = location.href;
  const url = location.hash ? current : new URL(`#${featuredId}`, current).href;
  try {
    await navigator.clipboard.writeText(url);
    if (current === location.href) byId('copy-status').textContent = 'Link copied.';
  } catch {
    if (current !== location.href) return;
    const field = byId('manual-link');
    field.value = url;
    field.hidden = false;
    field.focus();
    field.select();
    byId('copy-status').textContent = 'Select and copy this link.';
  }
});

start();

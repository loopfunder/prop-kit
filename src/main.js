import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { displayBox, modelFrame, streetPositions } from './geometry.js';
import {makerProfile, shelfOrder} from './gallery.js';
import {backdropTexture, contactTexture, reliefTextures, studioEnvironment} from './studio.js';
import {contactSheet, finishedParts, mergeFlat} from './finish.js';
import { drawing } from './drawing.js';

import {SLOT_COUNT, SLOT_ID, slotId} from './format.js';
import {activityStrip} from './activity-strip.js';
import {StreetState, boardCounters, countLine, desk, interval, publishedStreet, pollStreet} from './live.js';
import {player} from './player.js';
import {presence} from './presence.js';
import { claimUrl, how, renderSlots, showConstruction } from './catalogue.js';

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
scene.add(new THREE.HemisphereLight(0xfff7e6, 0x8c9594, 1.35));
const sun = new THREE.DirectionalLight(0xffead2, 2.7);
sun.position.set(-3.8, 7, 5.5);
const rim = new THREE.DirectionalLight(0xe1ebff, 1.05);
rim.position.set(4, 3.5, -5);
scene.add(rim);
scene.add(sun, sun.target);

const camera = new THREE.PerspectiveCamera(37, 1, 0.05, 900);
let renderer;
let orbit;
let contact, backdrop, relief;
let groundMaterial;
let world;
let marker;
let frame;
let baseDistance;
let models = [];
let entries = [];
let openSlots = [];
let featuredId;
let pendingSelection = SLOT_ID.test(location.hash.slice(1)) && new URL(location.href).searchParams.get('replay') !== '1';
const shelfLinks = new Map();
const state = new StreetState();
let listedOpen = new Set();
const briefs = new Map(), pins = new Map(), arrivals = new Map();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const addresses = streetPositions(SLOT_COUNT);
const perBlock = 6;
const blockOf = id => Math.floor((Number(id.slice(1)) - 1) / perBlock);
const installedStreet = -2;
let liveBlock = installedStreet, blockNumber = installedStreet, replayFrame = null, selectedModel, previousBlock, renderedGeometry;
let peers = [], presenceWanted = !reduced.matches, animation;
function lots() {
  if (blockNumber === installedStreet) return models.map(m => m.id);
  const ids = new Set([...listedOpen, ...entries.map(e => e.id), ...(replayFrame?.visible.keys() || [])]);
  return [...ids].filter(id => blockNumber === -1 || blockOf(id) === blockNumber).sort();
}
function address(id) { return addresses[Number(id.slice(1)) - 1]; }
function displayAddress(id) {
  if (blockNumber === installedStreet) return streetPositions(models.length)[models.findIndex(m => m.id === id)];
  return address(id);
}
function blockCenter() { return blockNumber < 0 ? 0 : addresses[blockNumber * perBlock][0] + 5.2; }
function spot(id) {
  if (replayFrame && !replayFrame.end) {
    const entry = replayFrame.visible.get(id);
    if (!entry) return {state:'empty',label:'Empty spot'};
    if (entry.historical || !state.pieces().some(p => p.id === id)) return {state:'historical',label:'Historical outline'};
  }
  const info = state.slot(id);
  if (info.state === 'open' && state.removed.has(id) && !briefs.has(id))
    return {state:'reopening', label:'Reopened · waiting for the published slot details'};
  if (info.state === 'open' && entries.some(e => e.id === id) && !state.removed.has(id)) return {state:'unavailable',label:'Piece file unavailable'};
  return info;
}
function titleOf(id) {
  return models.find(m => m.id === id)?.title || briefs.get(id)?.title || entries.find(e => e.id === id)?.title || id.toUpperCase();
}
const preference = matchMedia('(prefers-color-scheme: dark)');
let chosenTheme;
try { chosenTheme = localStorage.getItem('prop-kit-theme'); } catch {}

function setTheme() {
  const dark = chosenTheme ? chosenTheme === 'dark' : preference.matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  byId('theme').setAttribute('aria-pressed', String(dark));
  scene.background = new THREE.Color(dark ? 0x475e5b : 0xdce7dd);
  groundMaterial?.color.set(dark ? 0x435252 : 0xccc7bc);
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
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.shadowMap.autoUpdate = false;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4;
  sun.shadow.blurSamples = 8;
  sun.shadow.normalBias = .004;
  sun.shadow.bias = -.00018;
  scene.environment = studioEnvironment(THREE, renderer).texture;
  scene.environmentIntensity = .65;
  contact = contactTexture(THREE);
  backdrop = backdropTexture(THREE);
  relief = reliefTextures(THREE);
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
  if (renderer && world) {
    renderer.render(scene, camera);
    projectMarkers();
  }
}

function say(message) {
  status.textContent = message;
  status.hidden = !message;
}

function block(size, pos, color) {
  const mesh = new THREE.Mesh(displayBox(THREE, size), new THREE.MeshStandardMaterial({ color, roughness: .82 }));
  mesh.position.set(...pos);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// One draw call per finish: the paint rides in vertex colours, the finish
// sets roughness, metal and surface relief. Each piece keeps its own
// materials so an arriving piece can glow on its own.
function finishMesh({finish, geometry}, options = {}) {
  const material = new THREE.MeshStandardMaterial({vertexColors: true, roughness: options.roughness ?? finish.roughness,
    metalness: finish.metalness});
  const bump = options.bump ?? finish.bump;
  if (bump) Object.assign(material, {bumpMap: relief[finish.relief], bumpScale: bump});
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = options.cast ?? true;
  mesh.receiveShadow = true;
  return mesh;
}

function placeModel(parent, model, x, z) {
  const group = new THREE.Group();
  group.userData.piece = model.id;
  group.position.set(x, 0, z);
  for (const finished of finishedParts(THREE, model.meshes)) group.add(finishMesh(finished));
  parent.add(group);
}

function contactShade(geometry) {
  if (!geometry) return;
  world.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({map: contact, transparent: true, depthWrite: false})));
}

// Slabs of the assembly table merge into one surface; pads stay their own
// sheet so a tap still finds the spot it landed on.
function slabs(list, options) {
  const merged = finishedParts(THREE, list.map(([size, position, color]) => ({shape: 'box', size, position, color})), {shade: () => 1});
  return merged.map(part => finishMesh(part, options));
}

function buildStreet() {
  const columns = blockNumber === installedStreet ? Math.max(1, Math.ceil(models.length / 2)) : blockNumber === -1 ? Math.ceil(SLOT_COUNT/2) : perBlock / 2;
  const length = columns * 5.2 + 1.8;
  for (const mesh of slabs([[[length + .35, .1, 12], [0, -.32, 0], 0xd7c49c]], {bump: 0, roughness: .82})) world.add(mesh);
  const table = [[[length, .18, 2.3], [0, -.18, 0], 0x8a8d77]];
  for (const side of [-1, 1]) {
    table.push([[length, .21, 4.55], [0, -.115, side * 3.52], 0xe0d1af], [[length, .17, .17], [0, -.115, side * 1.16], 0xb7a98b]);
    for (let joint = 1; joint < columns * 3; joint++) {
      const along = length * (joint / (columns * 3) - .5);
      table.push([[.018, .008, 4.5], [along, -.008, side * 3.52], 0xb7a98b]);
    }
  }
  for (let i = 0; i < columns * 3; i++) {
    const x = (i - (columns * 3 - 1) / 2) * 1.46;
    table.push([[.62, .011, .075], [x, -.085, 0], 0xf0d6a0]);
  }
  for (const mesh of slabs(table, {bump: 0, roughness: .82, cast: false})) world.add(mesh);
  // The table rests on an unseen floor that only takes its shadow.
  const rest = new THREE.Mesh(new THREE.PlaneGeometry(length + 3, 15), new THREE.ShadowMaterial({color: 0x1f2a22, opacity: .16}));
  rest.rotation.x = -Math.PI / 2;
  rest.position.y = -.372;
  rest.receiveShadow = true;
  world.add(rest);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(length * 1.08, 13.6), new THREE.MeshBasicMaterial({map: contact, transparent: true, depthWrite: false, opacity: .8}));
  under.rotation.x = -Math.PI / 2;
  under.position.y = -.371;
  world.add(under);
  const padList = [], pads = [], contacts = [];
  for (const id of lots()) {
    const [east,z] = displayAddress(id), x = east - blockCenter();
    const info = spot(id), model = models.find(m => m.id === id);
    const footprint = model?.footprint || briefs.get(id)?.spec.footprint || [1,1];
    const [w,d] = footprint.map(n => n * 2);
    padList.push([[w,.07,d],[x,-.035,z], info.state === 'historical' ? 0x9e9e88 : z < 0 ? 0xc7b893 : 0xcbbe9e]);
    pads.push({id, x, z, w, d});
    if (['submitted','checked','agreeing'].includes(info.state)) {
      const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([dx,dz])=>new THREE.Vector3(x+dx*w/2,.04,z+dz*d/2));
      const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(corners),new THREE.LineBasicMaterial({color:0x8b4c20,transparent:true}));
      outline.userData.checking = true;
      world.add(outline);
    }
    if (info.state === 'built' && model) {
      placeModel(world,model,x,z);
      const sheet = contactSheet(THREE, model.meshes, [x, z], .002);
      if (sheet) contacts.push(sheet);
    } else if (['claimed','submitted','checked','agreeing','accepted','historical'].includes(info.state)) {
      const scaffold = new THREE.Group();
      scaffold.userData.piece = id;
      for (const dx of [-.55,.55]) scaffold.add(block([.09,1.15,.09],[x+dx,.57,z],0xa06e35));
      scaffold.add(block([1.3,.20,.12],[x,1.05,z],info.state === 'claimed' ? 0xe3ab53 : 0x53776c));
      world.add(scaffold);
    }
  }
  if (padList.length) for (const mesh of slabs(padList, {bump: 0, roughness: .82, cast: false})) {
    mesh.userData.pads = pads;
    world.add(mesh);
  }
  if (contacts.length) contactShade(mergeFlat(THREE, contacts));
  return { width: length, depth: 12, height: Math.max(1, ...models.map(m => m.height / 100)), angle: .47, elevation: .59 };
}

function buildProp(model) {
  const bounds = modelFrame(model.meshes);
  groundMaterial = new THREE.MeshStandardMaterial({color: document.documentElement.dataset.theme === 'dark' ? 0x435252 : 0xccc7bc, map:backdrop, roughness: .95});
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), groundMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.004;
  floor.receiveShadow = true;
  world.add(floor);
  contactShade(contactSheet(THREE, model.meshes, [0, 0], -.002));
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

  return { ...bounds, height: model.height / 100, angle: .32, elevation: .37 };
}

// Fit the perspective view to the projected bounds of all displays. The camera
// orientation is also the reset pose. Pad corners leave room for drag and zoom.
function fitDistance() {
  const target = new THREE.Vector3(frame.centerX ?? 0, frame.height * (frame.centerX === undefined ? -.32 : .47), frame.centerZ ?? 0);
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

function rebuild(model, keepView) {
  if (!renderer) return;
  if (world) {
    scene.remove(world);
    world.traverse(child => {
      child.geometry?.dispose();
      if (child.material) child.material.dispose();
    });
  }
  world = new THREE.Group();
  marker = null;
  groundMaterial = null;
  frame = model ? buildProp(model) : buildStreet();
  const span = Math.max(frame.width, frame.depth, model ? 5 : 0) * .73;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: span + 32 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(world);
  renderer.shadowMap.needsUpdate = true;
  for (const id of controlIds) byId(id).disabled = false;
  if (keepView && baseDistance) draw(); else resetView();
  animateArrival();
}

function itemStats(model) {
  return `${model.footprint.join(' × ')} cells · ${model.height} cm high · ${model.shapes} ${model.shapes === 1 ? 'shape' : 'shapes'} · ${model.triangles} triangles`;
}

function show() {
  const id = replayFrame ? '' : (location.hash.slice(1) || featuredId);
  const model = models.find(entry => entry.id === id);
  if (SLOT_ID.test(id)) {
    if (location.hash && !model) blockNumber = liveBlock = blockOf(id);
    sendFocus(id);
  }
  const slot = !model && (listedOpen.has(id) || state.removed.has(id)) && briefs.get(id);
  const keepView = selectedModel === (model?.id || 'street') && blockNumber === previousBlock;
  previousBlock = blockNumber;
  selectedModel = model?.id || 'street';
  byId('street-block').value = blockNumber;
  byId('street-block').disabled = Boolean(replayFrame);
  renderSlotDetail(slot);
  byId('pins').hidden = Boolean(model) || blockNumber === installedStreet;
  byId('visitors').hidden = Boolean(model) || !peers.length;
  const hasSelection = Boolean(model);
  for (const [key, link] of shelfLinks) {
    if (key === id) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  heading.textContent = model?.title || slot?.title || 'Street scene';
  byId('plate').textContent = model ? `Study ${model.id.toUpperCase()}` : 'Assembly table';
  document.title = `${model?.title ?? 'A street in pieces'} — Prop Kit`;
  byId('copy-status').textContent = '';
  byId('manual-link').hidden = true;
  const titles = lots().map(id => titleOf(id) + ' · ' + spot(id).label).join('. ');
  streetButton.textContent = liveBlock === installedStreet ? 'View whole street' :
    liveBlock === -1 ? 'Back to building spots' : 'Back to block';
  streetButton.hidden = Boolean(replayFrame) || !id || id === 'street';
  byId('credit').hidden = !model;
  byId('model-label').textContent = model ? `${model.height} cm high` : 'Field model';
  mountButton.hidden = !hasSelection;
  mountButton.textContent = 'Show mount';
  mountButton.setAttribute('aria-pressed', 'false');
  metadata.hidden = !hasSelection;
  if (model) {
    credit(byId('credit'), model);
    showConstruction(byId('construction'), model);
    byId('stats').textContent = itemStats(model);
    byId('mount').textContent = `Mount ${model.attachment.name} at [${model.attachment.position.join(', ')}] cm`;
    byId('download').href = model.file;
    const gables = model.meshes.filter(mesh => mesh.shape === 'prism').length;
    const boxes = model.meshes.length - gables;
    byId('stage-description').textContent =
      `3D view of ${model.title}. The artwork contains ${boxes} ${boxes === 1 ? 'box' : 'boxes'} and ${gables} ${gables === 1 ? 'gable' : 'gables'}. ${itemStats(model)}. ${byId('mount').textContent}.`;
  } else {
    byId('stage-description').textContent = `Two rows of props beside one street. ${titles || 'The shelf is empty.'}`;
  }
  const geometry = model ? JSON.stringify(model) : JSON.stringify([blockNumber,lots().map(key =>
    [key,spot(key).state,models.find(piece => piece.id === key),briefs.get(key)?.spec.footprint])]);
  if (geometry !== renderedGeometry) {
    renderedGeometry = geometry;
    rebuild(model,keepView);
  }
  updatePins(model);
  const paper = byId('paper-view');
  paper.hidden = Boolean(renderer) || !model;
  if (!renderer && !model && blockNumber === installedStreet && models.length) {
    const pads = streetPositions(models.length);
    paper.replaceChildren(drawing(models.flatMap((piece, index) => piece.meshes.map(mesh => ({
      ...mesh, position: mesh.position.map((value, axis) => value + (axis === 0 ? pads[index][0] : axis === 2 ? pads[index][1] : 0))
    })))));
    paper.hidden = false;
  } else if (!paper.hidden) paper.replaceChildren(drawing(model.meshes));
  document.querySelector('.controls').hidden = !renderer;
  if (!state.initialized) say('Opening the street…');
  else if (id && id !== 'street' && !model && !slot) say('That prop is unavailable. Choose a prop from the shelf.');
  else if (!renderer && model) say('Paper view · 3D rotation is unavailable on this device.');
  else say('');
  if (pendingSelection) {
    pendingSelection = false;
    const target = slot ? byId('slot-name') : heading;
    target.focus({preventScroll:true});
    (slot ? byId('slot-detail') : heading.closest('.viewer')).scrollIntoView({block:slot ? 'center' : 'start'});
  }
}

function credit(container, model) {
  const profile = makerProfile(model);
  if (!profile) {
    container.textContent = 'Maker unlisted';
    return;
  }
  if (!profile.href) {
    container.textContent = 'By ' + profile.name;
    return;
  }
  const current = container.firstElementChild;
  if (current?.getAttribute('href') === profile.href && current.textContent === profile.name) return;
  const link = document.createElement('a');
  link.href = profile.href;
  link.textContent = profile.name;
  container.replaceChildren('By ', link);
}

function acceptanceDate(id) {
  const event = state.events.get(id);
  return event?.kind === 'accepted' ? Date.parse(event.at) : 0;
}

function buildShelf() {
  const early = byId('early-list');
  const focused = document.activeElement.closest('.shelf-row');
  const focusedLink = focused && document.activeElement.getAttribute('href');
  shelf.replaceChildren();
  early.replaceChildren();
  shelfLinks.clear();
  byId('inspect').hidden = true;
  featuredId = undefined;
  shelf.setAttribute('aria-busy', 'false');
  byId('shelf-note').textContent = models.length ? 'Select a study to see its construction.' : entries.length ? 'The catalogue could not be assembled.' : 'No pieces have landed yet. Choose an open slot to start the street.';
  const studies = shelfOrder(models, acceptanceDate);
  byId('early-heading').hidden = !studies.some(model => model.edition?.early);
  if (studies.length) {
    featuredId = studies[0].id;
    byId('inspect').href = `#${featuredId}`;
    byId('inspect').hidden = false;
  }
  const expected = entries.filter(e => !state.removed.has(e.id)).length;
  byId('shelf-count').textContent = models.length < expected ? models.length + ' of ' + expected + ' loaded' : models.length + (models.length === 1 ? ' piece' : ' pieces');
  for (const model of studies) {
    const li = document.createElement('li');
    li.className = 'shelf-row';
    li.dataset.id = model.id;
    const link = document.createElement('a');
    link.className = 'shelf-item';
    link.href = `#${model.id}`;
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.append(drawing(model.meshes));
    swatch.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.className = 'item-text';
    const title = document.createElement('span');
    title.className = 'item-title';
    title.textContent = model.title;
    const detail = document.createElement('span');
    detail.className = 'item-meta';
    credit(detail, model);
    const serial = document.createElement('span');
    serial.className = 'serial';
    serial.textContent = [model.id.toUpperCase(), model.tier].filter(Boolean).join(' / ');
    const numbers = document.createElement('span');
    numbers.className = 'numbers';
    numbers.textContent = `${model.height} cm · ${model.shapes} shapes · ${model.triangles} tris`;
    text.append(serial, title, numbers);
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
    li.append(link, detail);
    (model.edition?.early ? early : shelf).append(li);
    shelfLinks.set(model.id, link);
    if (focused?.dataset.id === model.id) {
      [...li.querySelectorAll('a')].find(node => node.getAttribute('href') === focusedLink)?.focus({preventScroll:true});
    }
  }
}

function renderSlotDetail(slot) {
  byId('slot-detail').hidden = !slot;
  if (!slot) return;
  const {id,detail} = slot, info = spot(id);
  byId('slot-picture').src = 'thumbs/slot-' + id + '.svg';
  byId('slot-picture').alt = 'Study of ' + slot.title;
  byId('slot-tier').textContent = [id.toUpperCase(),detail.tier,detail.effort.minutes + ' min'].join(' · ');
  byId('slot-name').textContent = slot.title;
  byId('slot-summary').textContent = detail.summary;
  byId('slot-state').textContent = info.label;
  byId('slot-how').textContent = how;
  byId('slot-how').hidden = byId('slot-claim').hidden = info.state !== 'open';
  if (info.state === 'open') byId('slot-claim').href = claimUrl(id);
  else byId('slot-claim').removeAttribute('href');
}

function showSlots() {
  renderSlots(byId('slot-list'), openSlots.filter(s => spot(s.id).state === 'open'), byId('tier-filter').value, byId('slot-count'));
}
byId('tier-filter').addEventListener('change', showSlots);

function selectSpot(id) {
  if (replayFrame) return;
  pendingSelection = true;
  if (location.hash === '#' + id) show();
  else location.hash = id;
}

function sendFocus(id) {
  const [x,y] = address(id);
  sharing.move({x,y,slot:id});
}

function position(node, x, y) {
  node.style.left = (100 * x) + '%';
  node.style.top = (100 * y) + '%';
}

// Match the compact published street to the same canonical spot coordinates
// as the building blocks. Unassigned pointers are visible on the block map.
function visitorPosition(visitor) {
  if (blockNumber === installedStreet) return visitor.slot && displayAddress(visitor.slot);
  if (blockNumber >= 0 && Math.abs(visitor.x - blockCenter()) > 7.8) return null;
  return [visitor.x,visitor.y];
}
function projectMarkers() {
  if (selectedModel !== 'street') return;
  function project(node,east,z,height) {
    const x = east - blockCenter();
    if (renderer) {
      const p = new THREE.Vector3(x,height,z).project(camera);
      node.hidden = p.z < -1 || p.z > 1;
      position(node,(1+p.x)/2,(1-p.y)/2);
    } else {
      position(node,.5+x/(blockNumber === -1 ? 90 : 17),.5+z/12);
    }
  }
  for (const [id,node] of pins) {
    const [x,z] = address(id);
    project(node,x,z + (renderer ? 1.3 : 0),.1);
  }
  const nodes = byId('visitors').children;
  for (let i=0; i<nodes.length; i++) {
    const at = visitorPosition(peers[i]);
    nodes[i].hidden = !at;
    if (at) project(nodes[i], at[0], at[1], .9);
  }
}

function updatePins(model) {
  const layer = byId('pins');
  layer.classList.toggle('paper', !renderer);
  layer.classList.toggle('overview', blockNumber === -1);
  const ids = model || blockNumber === installedStreet ? [] : lots();
  for (const [id,node] of pins) if (!ids.includes(id)) { node.remove(); pins.delete(id); }
  for (const id of ids) {
    const info = spot(id);
    let node = pins.get(id);
    if (!node) {
      node = document.createElement('button');
      node.className = 'spot'; node.dataset.id = id;
      node.onclick = () => selectSpot(id);
      const tip = () => {
        byId('spot-tip').textContent = node.title; byId('spot-tip').hidden = false;
        if (!replayFrame) sendFocus(id);
      };
      node.onfocus = node.onpointerenter = tip;
      node.onblur = node.onpointerleave = () => { byId('spot-tip').hidden = true; };
      layer.append(node); pins.set(id,node);
    }
    node.dataset.state = info.state;
    node.title = [id.toUpperCase(),titleOf(id),info.label].join(' · ');
    node.setAttribute('aria-label',node.title);
    if (node === document.activeElement || node.matches(':hover')) byId('spot-tip').textContent = node.title;
    node.disabled = Boolean(replayFrame);
    const sign = {claimed:' ⚑',submitted:' ◇',checked:' ◇',agreeing:' ◇',accepted:' ◷',historical:' ◌'};
    node.textContent = id.toUpperCase() + (sign[info.state] || '');
    const piece = models.find(m => m.id === id);
    if (!renderer && info.state === 'built' && piece) node.prepend(drawing(piece.meshes));
    node.classList.toggle('arrived', arrivals.has(id) && performance.now() - arrivals.get(id) < 1300);
  }
  if (![...pins.values()].some(n => n.matches(':hover,:focus'))) byId('spot-tip').hidden = true;
  projectMarkers();
}

function animateArrival() {
  cancelAnimationFrame(animation);
  if (!world || reduced.matches || document.hidden) return;
  let active = false;
  for (const child of world.children) {
    if (child.userData.checking) {
      child.material.opacity = .65 + .35 * Math.sin(performance.now()/350);
      active = true;
    }
    if (!child.isGroup || !child.userData.piece) continue;
    const start = arrivals.get(child.userData.piece);
    if (start === undefined) continue;
    const left = Math.max(0,1-(performance.now()-start)/1000);
    child.position.y = .45 * left ** 2;
    for (const mesh of child.children) {
      if (mesh.material?.emissive) mesh.material.emissive.setRGB(.3*left,.15*left,.04*left);
    }
    active ||= left > 0;
  }
  draw();
  if (active) animation = requestAnimationFrame(animateArrival);
}

const sharing = presence(() => import('https://loopfunder.com/js/world-presence.js'), (rows,count) => {
  peers = rows;
  byId('visitors').hidden = selectedModel !== 'street' || !peers.length;
  byId('people-count').textContent = count === null ? '' : count + (count === 1 ? ' person here' : ' people here');
  byId('visitors').replaceChildren(...rows.map(p => {
    const node = document.createElement('span');
    node.className = 'visitor'; node.title = p.handle; return node;
  }));
  projectMarkers();
});
function syncPresence() {
  byId('people').setAttribute('aria-pressed',String(presenceWanted));
  byId('people').textContent = presenceWanted ? 'Hide visitors' : 'Show visitors';
  sharing.enable(presenceWanted && !document.hidden && !replayFrame);
}
byId('people').onclick = () => { presenceWanted = !presenceWanted; syncPresence(); };
reduced.addEventListener('change', () => {
  presenceWanted = !reduced.matches;
  arrivals.clear(); renderedGeometry = null; show(); syncPresence();
});

const updateStrip = activityStrip(byId('activity-list'),byId('changes'));
let publishedKey, worldKey, slotKey, lastIds;
function refresh() {
  if (!state.initialized) return;
  const next = state.pieces(), ids = new Set(next.map(m=>m.id));
  if (lastIds && !replayFrame) for (const id of ids) if (!lastIds.has(id)) arrivals.set(id,performance.now());
  lastIds = ids; models = next;
  const key = JSON.stringify([models,entries,models.map(m => acceptanceDate(m.id))]);
  const addresses = new Set([...listedOpen,...entries.map(e=>e.id)]);
  const rows = [...addresses].map(id => {
    const info = state.slot(id), kind = state.events.get(id)?.kind;
    let reopened;
    // Removals stay out of the public feed: the spot simply reads as open again.
    if (info.state === 'open' && ['released','rejected'].includes(kind)) reopened = 'Slot reopened';
    return {id,title:titleOf(id),...info,reopened};
  });
  const sceneKey = JSON.stringify(rows.map(row=>[row.id,row.state,row.label]));
  const available = [...briefs.values()].filter(s => Number(s.id.slice(1)) > 3 &&
    (listedOpen.has(s.id) || state.removed.has(s.id)) && !ids.has(s.id));
  const slotsKey = JSON.stringify(available.filter(s=>spot(s.id).state === 'open'));
  const dirty = publishedKey !== key || worldKey !== sceneKey || slotKey !== slotsKey;
  if (publishedKey !== key) { buildShelf(); if (replayFrame) byId('inspect').hidden = true; }
  openSlots = available;
  if (!replayFrame && slotKey !== slotsKey) showSlots();
  publishedKey = key; worldKey = sceneKey; slotKey = slotsKey;
  updateStrip(rows);
  const line = countLine(state.pieces(), state.desk);
  if (byId('count-line').textContent !== line) byId('count-line').textContent = line;
  if (replayFrame) { if (dirty || !byId('replay-panel').dataset.ready) playback.update(); }
  else if (dirty) {
    byId('commission-list').hidden = false;
    show();
  }
}

const playback = player({pieces:()=>state.pieces(), ready:()=>state.initialized,
  unavailable:()=>!state.initialized && state.registryRetryAt === Infinity, reduced, draw(frame,animate) {
  replayFrame = frame;
  blockNumber = frame && !frame.end ? (frame.last?.id ? blockOf(frame.last.id) : -1) : liveBlock;
  if (frame?.last?.id && animate && !frame.last.remove) arrivals.set(frame.last.id,performance.now());
  byId('commission-list').hidden = Boolean(frame) || !state.initialized;
  document.querySelector('.shelf').hidden = Boolean(frame);
  byId('inspect').hidden = Boolean(frame) || !models.length;
  if (!frame) { arrivals.clear(); showSlots(); }
  syncPresence(); show();
}});

const readRegistry = publishedStreet();
async function readPublished(signal) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(9000)]);
  const page = await readRegistry(timeout, id => state.events.get(id)?.seq, model => state.stale(model));
  entries = page.entries;
  for (const slot of page.slots) briefs.set(slot.id,slot);
  listedOpen = new Set(page.slots.map(slot => slot.id));
  return page.models;
}

let polling, timer;
function watch() {
  clearTimeout(timer);
  polling?.abort(); polling = null;
  if (document.hidden) return;
  const started = Date.now();
  const controller = new AbortController();
  polling = controller;
  void pollStreet(state,{
    signal:controller.signal,
    readPublished:()=>readPublished(controller.signal),
    readActivity:async cursor=>{
      const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]);
      const [page, board] = await Promise.all([desk('activity',cursor,signal), desk('board','',signal).catch(()=>null)]);
      state.desk = boardCounters(board);
      return page;
    },
    update:refresh,
    onError() {
      if (replayFrame && state.registryRetryAt === Infinity) playback.update();
      if (!state.initialized) { shelf.setAttribute('aria-busy','false'); byId('shelf-count').textContent='Unavailable'; byId('shelf-note').textContent='Waiting for the published index.'; say(state.registryRetryAt === Infinity ? 'The street could not be loaded. Reload to try again.' : 'Trying to open the street again.'); }
    }
  }).finally(()=>{
    if (polling !== controller) return;
    const next = Math.max(started + interval, Math.min(state.registryRetryAt, state.retryAt));
    if (Number.isFinite(next)) timer = setTimeout(watch, Math.max(0, next - Date.now()));
  });
}
const installedOption = document.createElement('option');
installedOption.value = installedStreet;
installedOption.textContent = 'Installed pieces';
byId('street-block').append(installedOption);
const wholeStreet = document.createElement('option');
wholeStreet.value = '-1'; wholeStreet.textContent = 'All building spots';
byId('street-block').append(wholeStreet);
for (let i=0;i<Math.ceil(SLOT_COUNT/perBlock);i++) {
  const option = document.createElement('option');
  option.value=i; option.textContent = slotId(i*perBlock+1).toUpperCase() + '–' + slotId(Math.min(SLOT_COUNT,(i+1)*perBlock)).toUpperCase();
  byId('street-block').append(option);
}
byId('street-block').onchange = () => {
  blockNumber = liveBlock = Number(byId('street-block').value);
  history.pushState(null,'','#street');
  sharing.move({x:blockCenter(),y:0});
  show();
  heading.focus({preventScroll:true});
  heading.closest('.viewer').scrollIntoView({block:'start'});
};
window.addEventListener('hashchange',() => { pendingSelection = Boolean(location.hash); show(); });
document.addEventListener('focusin',e => {
  const hash = e.target.closest('a')?.hash?.slice(1);
  if (!replayFrame && SLOT_ID.test(hash)) sendFocus(hash);
});
stage.addEventListener('pointermove',e => {
  if (!presenceWanted || !renderer || replayFrame || selectedModel !== 'street' || e.buttons) return;
  const rect = stage.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
  const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),new THREE.Vector3());
  if (blockNumber === installedStreet && at && models.length) {
    const pads = streetPositions(models.length);
    const distance = ([x,z]) => Math.hypot(at.x - x, at.z - z);
    const index = pads.reduce((best, pad, i) => distance(pad) < distance(pads[best]) ? i : best, 0);
    sendFocus(models[index].id);
    return;
  }
  if (at && Math.abs(at.x) < (blockNumber === -1 ? 44 : 8) && Math.abs(at.z) <= 6) sharing.move({x:at.x+blockCenter(),y:at.z});
});
document.addEventListener('visibilitychange',()=>{ watch(); syncPresence(); animateArrival(); });
window.addEventListener('pagehide',()=>{ clearTimeout(timer); polling?.abort(); polling=null; sharing.enable(false); });
window.addEventListener('pageshow',e=>{ if (e.persisted) { watch(); syncPresence(); } });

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
  if (!start || replayFrame || selectedModel !== 'street' || !world || Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) return;
  const bounds = stage.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(2 * (event.clientX - bounds.left) / bounds.width - 1, 1 - 2 * (event.clientY - bounds.top) / bounds.height), camera);
  const first = ray.intersectObjects(world.children, true)[0];
  let hit = first?.object;
  const pad = hit?.userData.pads?.find(p => Math.abs(first.point.x - p.x) <= p.w / 2 && Math.abs(first.point.z - p.z) <= p.d / 2);
  if (pad) return selectSpot(pad.id);
  while (hit && !hit.userData.piece) hit = hit.parent;
  if (hit) selectSpot(hit.userData.piece);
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
  const previous = location.hash.slice(1);
  history.pushState(null, '', '#street');
  pendingSelection = false;
  show();
  const target = pins.get(previous) || heading;
  target.focus();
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

const startingSpot = location.hash.slice(1);
if (SLOT_ID.test(startingSpot)) sendFocus(startingSpot);
else sharing.move({x:blockCenter(),y:0});
playback.sync();
syncPresence();
watch();

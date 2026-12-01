const fieldOfView = 35;
const overviewDirection = [0.62, 0.39, 1];

export const details = {
  joinery: { target: [1.48, 2.22, .78], direction: [.85, -.13, 1], distance: 1.62, label: 'Front eave joint' },
  fit: { target: [0, 1.32, .64], direction: [.64, .48, 1], distance: 2.30, label: 'Citron tray lifted 520 mm above its seat' },
  produce: { target: [0, 1, .42], direction: [.24, .68, 1], distance: 2.22, label: 'Citrus trays' }
};

export function showTrayFit(tray, seatHeight, view) {
  tray.position.y = seatHeight + (view === 'fit' ? .52 : 0);
}

export function overviewDistance(width, depth, height, aspect) {
  const diagonal = Math.hypot(width, depth);
  const halfAngle = fieldOfView * Math.PI / 360;
  const horizontalFit = diagonal / Math.max(.25, aspect);
  const verticalFit = height + diagonal * .34;
  return .5 * Math.max(horizontalFit, verticalFit) / Math.tan(halfAngle) + diagonal * .23;
}

async function inspect() {
  const status = document.querySelector('#status');
  const canvas = document.querySelector('#canvas');
  const poster = document.querySelector('#poster');
  const buttons = [...document.querySelectorAll('[data-view], [data-zoom]')];

  function fallback() {
    canvas.hidden = true;
    poster.hidden = false;
    buttons.forEach(button => button.disabled = true);
    status.textContent = '3D preview unavailable. The model and source are available below.';
  }

  try {
    status.textContent = 'Loading the assembled kit…';
    const [THREE, { OrbitControls }, { loadKit }] = await Promise.all([
      import('three'),
      import('../../vendor/three/addons/controls/OrbitControls.js'),
      import('./load-kit.js')
    ]);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const kit = await loadKit(THREE, new URL('saffron-yard.glb', import.meta.url));
    const citronTray = kit.getObjectByName('Produce tray | Citrons');
    const seatHeight = citronTray.position.y;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xece8da);
    scene.fog = new THREE.FogExp2(0xece8da, .038);
    scene.add(kit);
    kit.traverse(node => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    const bounds = new THREE.Box3().setFromObject(kit);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: 0xe0d9c5, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = bounds.min.y - .004;
    ground.receiveShadow = true;
    scene.add(ground);
    scene.add(new THREE.HemisphereLight(0xfff6dc, 0x9aada2, 1.8));
    const sun = new THREE.DirectionalLight(0xffebc7, 3.2);
    sun.position.set(-3, 7, 5);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: .1, far: 20 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = .008;
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xdceaff, 1.15);
    fill.position.set(4, 3, -3);
    scene.add(fill);

    const camera = new THREE.PerspectiveCamera(fieldOfView, 1, .025, 120);
    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.minDistance = .35;
    controls.maxDistance = 22;
    controls.maxPolarAngle = Math.PI * .485;
    let selected = 'overview';
    function selectView(view) {
      showTrayFit(citronTray, seatHeight, view);
      const detail = details[view];
      controls.target.copy(detail ? new THREE.Vector3(...detail.target) : center);
      const distance = detail ? detail.distance / Math.min(1, Math.max(.65, camera.aspect)) : overviewDistance(size.x, size.z, size.y, camera.aspect);
      const direction = new THREE.Vector3(...(detail?.direction || overviewDirection)).normalize();
      camera.position.copy(controls.target).addScaledVector(direction, distance);
      controls.update();
      for (const button of document.querySelectorAll('[data-view]')) {
        button.setAttribute('aria-pressed', String(button.dataset.view === view));
      }
      status.textContent = detail?.label || 'Assembled kit';
      selected = view;
    }
    function zoom(factor) {
      const offset = camera.position.clone().sub(controls.target);
      const distance = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
      camera.position.copy(controls.target).add(offset.setLength(distance));
      controls.update();
    }
    function orbit(azimuth, elevation) {
      const sph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      sph.theta += azimuth;
      sph.phi = THREE.MathUtils.clamp(sph.phi + elevation, .09, controls.maxPolarAngle);
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
      controls.update();
    }
    canvas.addEventListener('keydown', event => {
      const actions = {
        ArrowLeft: () => orbit(-.14, 0), ArrowRight: () => orbit(.14, 0),
        ArrowUp: () => orbit(0, -.12), ArrowDown: () => orbit(0, .12),
        '+': () => zoom(.82), '=': () => zoom(.82), '-': () => zoom(1.22),
        Home: () => selectView('overview')
      };
      if (Object.hasOwn(actions, event.key)) {
        event.preventDefault();
        actions[event.key]();
      }
    });
    for (const button of buttons) {
      button.disabled = false;
      button.addEventListener('click', () => {
        if (button.dataset.view) selectView(button.dataset.view);
        else zoom(button.dataset.zoom === 'in' ? .82 : 1.22);
      });
    }
    canvas.addEventListener('webglcontextlost', fallback);
    const render = () => renderer.render(scene, camera);
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = canvas.parentElement;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      selectView(selected);
      render();
    };
    canvas.hidden = false;
    poster.hidden = true;
    controls.addEventListener('change', render);
    new ResizeObserver(resize).observe(canvas.parentElement);
    resize();
  } catch (error) {
    console.warn('Saffron Yard inspection unavailable', error);
    fallback();
  }
}

if (typeof document !== 'undefined') inspect();

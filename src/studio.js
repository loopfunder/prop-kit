// A broad studio reflection gives painted surfaces a soft edge highlight.
export function studioEnvironment(THREE, renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const light = ctx.createLinearGradient(0,0,0,128);
  for (const [at,color] of [[0,'#faf7ed'],[.44,'#888a85'],[.58,'#414749'],[1,'#978b77']]) light.addColorStop(at,color);
  ctx.fillStyle = light;
  ctx.fillRect(0,0,256,128);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(25,19,44,39);
  ctx.fillRect(161,29,17,33);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  const processor = new THREE.PMREMGenerator(renderer);
  const environment = processor.fromEquirectangular(texture);
  processor.dispose();
  texture.dispose();
  return environment;
}

export function contactTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(48,48,0,48,48,48);
  for (const [at,alpha] of [[0,.5],[.58,.32],[.82,.11],[1,0]]) gradient.addColorStop(at,'rgba(41,35,28,'+alpha+')');
  context.fillStyle = gradient;
  context.fillRect(0,0,96,96);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// A matte sweep gives the inspection surface the gradual falloff of a lit backdrop.
export function backdropTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const light = ctx.createRadialGradient(112,141,8,128,128,142);
  light.addColorStop(0,'#fffcf5');
  light.addColorStop(.5,'#eceae3');
  light.addColorStop(1,'#babbb7');
  ctx.fillStyle = light;
  ctx.fillRect(0,0,256,256);
  const image = ctx.getImageData(0,0,256,256);
  let seed = 23;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    const grain = (seed >>> 30) - 1.5;
    for (let c = 0; c < 3; c++) image.data[i+c] += grain;
  }
  ctx.putImageData(image,0,0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(22,22);
  texture.offset.set(-10.5,-10.5);
  return texture;
}

// Small tiling relief maps for the finishes: timber grain along U, a fine
// mineral speckle and a cloth weave. Height only; paint stays in the model.
export function reliefTextures(THREE) {
  const size = 128;
  let seed = 41;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const lattice = Array.from({length: 64 * 64}, random);
  // Value noise that repeats every px by py cells, so each map tiles.
  const smooth = (x, y, px, py) => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy].map(t => t * t * (3 - 2 * t));
    const at = (i, j) => lattice[(((j % py) + py) % py) * 64 + (((i % px) + px) % px)];
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
    return top + (bottom - top) * fy;
  };
  const make = height => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    const image = context.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const value = Math.max(0, Math.min(255, Math.round(128 + 127 * height(x / size, y / size))));
      const i = 4 * (y * size + x);
      image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
      image.data[i + 3] = 255;
    }
    context.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  };
  return {
    // Rings stretched along U, lightly warped, with fine fibre.
    grain: make((u, v) => .55 * Math.sin(2 * Math.PI * (8 * v + .9 * smooth(u * 2, v * 16, 2, 16) + .25 * smooth(u * 4, v * 4, 4, 4))) +
      .35 * (smooth(u * 4, v * 64, 4, 64) - .5)),
    speckle: make((u, v) => 1.1 * (smooth(u * 16, v * 16, 16, 16) - .5) + .9 * (random() - .5)),
    weave: make((u, v) => .45 * Math.sin(2 * Math.PI * 16 * u) * Math.sin(2 * Math.PI * 16 * v) + .3 * (random() - .5)),
  };
}

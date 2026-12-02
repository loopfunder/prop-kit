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

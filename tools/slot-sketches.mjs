// Drawing dimensions are in sketch units. These are concept studies for open
// commissions, not contributor files. Each study proposes a different use.
export function sketchFor(id) {
  const meshes = [];
  function block(x, bottom, z, width, height, depth, shape = 'box') {
    meshes.push({ shape, position: [x, bottom + height / 2, z], size: [width, height, depth],
      rotation: 0, color: '#a6bfac' });
  }
  function table(width, height, depth, x = 0, z = 0) {
    for (const side of [-1, 1]) block(x + side * width * .38, 0, z, 4, height - 4, depth - 3);
    block(x, height - 4, z, width, 4, depth);
  }
  function post(x, height, z = 0) {
    block(x, 0, z, 12, 4, 12);
    block(x, 4, z, 5, height - 4, 5);
  }
  function canopy(width, height, depth) {
    for (const x of [-1, 1]) for (const z of [-1, 1])
      block(x * (width / 2 - 4), 0, z * (depth / 2 - 4), 4, height, 4);
    block(0, height, 0, width, 4, depth);
    block(0, height + 4, 0, width, 11, depth, 'prism');
  }
  function books(x, bottom, z, count) {
    for (let i = 0; i < count; i++) block(x + 4 * i, bottom, z, 3, 8 + (i % 3) * 2, 8);
  }
  function pots(x, bottom, z, count) {
    for (let i = 0; i < count; i++) {
      block(x + 10 * i, bottom, z, 6, 6 + i, 6);
      block(x + 10 * i, bottom + 6 + i, z, 9, 2, 9);
    }
  }
  // Start each model at the foot and work upwards. Differences in use are
  // visible in the outline even when every open commission shares one ink.
  switch (id) {
    case 'k001':
      post(0, 37);
      block(0, 37, 0, 14, 3, 14);
      block(0, 40, 0, 12, 10, 12);
      block(0, 50, 0, 16, 3, 16);
      break;
    case 'k002':
      canopy(48, 39, 23);
      table(38, 17, 13);
      pots(-12, 17, 0, 3);
      break;
    case 'k003':
      table(39, 5, 22);
      block(-9, 5, 0, 15, 9, 16);
      block(9, 5, 0, 16, 14, 17);
      block(9, 19, 0, 14, 8, 14);
      break;
    case 'k004':
      post(0, 26);
      block(-4, 21, 0, 22, 6, 4);
      block(3, 28, 0, 20, 5, 4);
      break;
    case 'k005':
      table(23, 18, 21);
      block(0, 18, 0, 25, 3, 23);
      break;
    case 'k006':
      table(30, 13, 22);
      block(0, 13, -6, 30, 9, 10);
      pots(-10, 22, -6, 3);
      pots(-5, 13, 6, 2);
      break;
    case 'k007':
      block(0, 0, 0, 16, 4, 15);
      post(0, 32);
      block(4, 24, 0, 12, 5, 4);
      block(9, 27, 0, 3, 5, 4);
      break;
    case 'k008':
      post(0, 12);
      block(0, 12, 0, 20, 16, 16);
      block(0, 28, 0, 23, 5, 19, 'prism');
      block(0, 23, 9, 13, 2, 3);
      break;
    case 'k009':
      table(20, 14, 20);
      block(0, 14, 0, 11, 14, 11);
      block(0, 28, 0, 6, 5, 6);
      block(7, 20, 0, 4, 3, 4);
      break;
    case 'k010':
      post(0, 26);
      block(0, 26, 0, 15, 3, 15);
      block(0, 29, 0, 12, 12, 12);
      block(0, 41, 0, 18, 7, 18, 'prism');
      break;
    case 'k011':
      table(31, 10, 22);
      block(0, 10, -5, 31, 7, 11);
      pots(-9, 17, -5, 3);
      break;
    case 'k012':
      post(0, 28);
      block(0, 28, 0, 17, 14, 6);
      block(0, 31, 4, 10, 2, 3);
      break;
    case 'k013':
      post(0, 29);
      block(0, 29, 0, 22, 7, 19, 'prism');
      block(9, 29, 0, 3, 4, 19);
      block(-10, 24, 0, 12, 4, 11);
      break;
    case 'k014':
      table(46, 22, 19);
      books(-14, 22, 0, 5);
      block(-8, 35, 0, 27, 4, 12, 'prism');
      break;
    case 'k015':
      table(55, 16, 18);
      block(0, 16, -7, 55, 15, 3);
      for (const x of [-24, 24]) block(x, 16, 0, 3, 8, 18);
      break;
    case 'k016':
      table(48, 20, 26);
      block(0, 20, -7, 46, 5, 11);
      for (const x of [-14, 0, 14]) {
        block(x, 25, -7, 13, 3, 10);
        block(x, 20, 5, 13, 2, 14);
      }
      block(0, 20, 12, 46, 4, 2);
      break;
    case 'k017':
      table(40, 23, 23);
      for (const x of [-12, -2]) {
        block(x, 23, 2, 9, 5, 11);
        books(x - 2, 28, 2, 2);
      }
      block(12, 23, -5, 13, 7, 12);
      block(12, 30, -5, 15, 2, 14);
      break;
    case 'k018':
      table(42, 22, 24);
      block(-4, 22, -4, 30, 13, 9, 'prism');
      post(19, 36);
      break;
    case 'k019':
      table(46, 24, 22);
      block(-9, 24, 0, 12, 12, 12);
      block(-9, 36, 0, 8, 3, 8);
      pots(4, 24, 0, 2);
      break;
    case 'k020':
      table(48, 25, 22);
      block(-12, 25, 0, 18, 11, 15);
      block(-12, 36, 0, 13, 7, 10);
      block(13, 25, 4, 12, 6, 9);
      break;
    case 'k021':
      table(47, 24, 24);
      block(-19, 24, 0, 11, 8, 17);
      for (const z of [-5, 0, 5]) block(-19, 32, z, 4, 12 + z / 2, 4);
      block(3, 24, -10, 3, 12, 4);
      block(17, 24, -10, 3, 12, 4);
      block(10, 36, -10, 20, 2, 6);
      break;
    case 'k022':
      table(44, 21, 24);
      block(0, 21, 0, 37, 6, 18);
      for (const z of [-5, 0, 5]) block(0, 27, z, 17, 12 - z / 2, 2);
      break;
    case 'k023':
      table(48, 22, 22);
      block(-9, 22, -3, 25, 8, 12);
      pots(-17, 30, -3, 2);
      pots(11, 22, 3, 1);
      break;
    case 'k024':
      post(-12, 31);
      post(10, 34);
      block(-12, 31, 0, 10, 4, 5);
      block(10, 34, 0, 10, 4, 5);
      table(17, 19, 16, 27, -4);
      books(22, 19, -4, 3);
      break;
    case 'k025':
      canopy(63, 44, 29);
      table(48, 15, 12);
      block(0, 0, -12, 55, 35, 3);
      block(0, 43, 14, 65, 3, 4);
      break;
    case 'k026':
      canopy(34, 44, 32);
      block(0, 0, 0, 27, 21, 25);
      block(0, 21, 13, 32, 3, 8);
      block(0, 24, -13, 26, 20, 3);
      break;
    case 'k027':
      table(50, 23, 26);
      block(-13, 23, -4, 22, 3, 16);
      pots(-18, 26, -5, 2);
      block(12, 23, 3, 19, 11, 16);
      for (const x of [8, 14, 20]) block(x, 23, -9, 3, 25 + x / 4, 3);
      break;
    case 'k028':
      canopy(50, 46, 32);
      table(44, 23, 19);
      for (const x of [-13, 0, 13]) block(x, 27, -13, 10, 14, 2);
      break;
    case 'k029':
      canopy(55, 45, 38);
      post(0, 30);
      block(0, 30, 0, 31, 14, 4);
      break;
    case 'k030':
      table(54, 22, 24);
      for (const x of [-23, -5]) block(x, 22, -7, 3, 24, 3);
      block(-14, 46, -7, 25, 3, 6);
      for (let i = 0; i < 4; i++) block(-14, 22 + 3 * i, 2, 16 - i, 3, 11);
      break;
    case 'k031':
      canopy(52, 47, 33);
      table(43, 25, 17);
      pots(-11, 25, 0, 3);
      block(0, 42, 15, 44, 5, 3);
      break;
    case 'k032':
      canopy(49, 44, 32);
      block(0, 0, -12, 42, 37, 3);
      for (const x of [-12, 0, 12]) {
        block(x, 19, -8, 3, 13 + x / 4, 3);
        block(x, 32 + x / 4, -8, 7 + x / 6, 3, 3);
      }
      table(43, 18, 16);
      block(0, 0, 4, 32, 6, 16);
      break;
    case 'k033':
      table(55, 23, 26);
      block(-12, 23, -5, 16, 4, 13);
      block(-16, 27, -8, 5, 18, 5);
      block(-11, 45, -8, 15, 4, 6);
      block(-6, 37, -8, 3, 8, 3);
      pots(12, 23, 0, 1);
      break;
    default: throw new Error('Missing concept study for ' + id);
  }
  return meshes;
}

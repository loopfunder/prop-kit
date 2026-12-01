// Reader for this kit's uncompressed GLB export: indexed triangles, normals,
// solid PBR materials and independently placed module nodes.
export function decodeKit(THREE, buffer) {
  const header = new DataView(buffer);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) {
    throw new Error('Invalid kit file');
  }
  const jsonLength = header.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)));
  const binaryOffset = 28 + jsonLength;
  const types = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const widths = { SCALAR: 1, VEC3: 3 };
  function attribute(index) {
    const accessor = json.accessors[index];
    const view = json.bufferViews[accessor.bufferView];
    const Type = types[accessor.componentType];
    const width = widths[accessor.type];
    if (!Type || !width || view.byteStride) throw new Error('Unsupported kit attribute');
    const offset = binaryOffset + (view.byteOffset || 0) + (accessor.byteOffset || 0);
    return new THREE.BufferAttribute(new Type(buffer, offset, accessor.count * width), width);
  }
  const materials = json.materials.map(spec => {
    const pbr = spec.pbrMetallicRoughness;
    return new THREE.MeshStandardMaterial({
      name: spec.name,
      color: new THREE.Color(...(pbr.baseColorFactor || [1, 1, 1])),
      metalness: pbr.metallicFactor ?? 1,
      roughness: pbr.roughnessFactor ?? 1,
      side: spec.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
  });
  const scene = new THREE.Group();
  for (const index of json.scenes[json.scene].nodes) {
    const node = json.nodes[index];
    const module = new THREE.Group();
    module.name = node.name;
    if (node.translation) module.position.fromArray(node.translation);
    if (node.rotation) module.quaternion.fromArray(node.rotation);
    if (node.scale) module.scale.fromArray(node.scale);
    for (const part of json.meshes[node.mesh].primitives) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', attribute(part.attributes.POSITION));
      geometry.setAttribute('normal', attribute(part.attributes.NORMAL));
      geometry.setIndex(attribute(part.indices));
      const mesh = new THREE.Mesh(geometry, materials[part.material]);
      mesh.castShadow = mesh.receiveShadow = true;
      module.add(mesh);
    }
    scene.add(module);
  }
  return scene;
}

export async function loadKit(THREE, url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Kit download failed');
  return decodeKit(THREE, await response.arrayBuffer());
}

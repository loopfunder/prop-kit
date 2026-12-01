import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from '../../vendor/three/three.module.js';

test('imports every module with its authored insertion point and PBR mesh material', async () => {
  const loader = await import('./load-kit.js').catch(() => ({}));
  assert.equal(typeof loader.decodeKit, 'function');
  const file = await readFile(new URL('./saffron-yard.glb', import.meta.url));
  const group = loader.decodeKit(THREE, file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const doc = JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
  const nodes = doc.scenes[doc.scene].nodes.map(i => doc.nodes[i]);
  assert.equal(group.children.length,nodes.length);
  for (const [i,node] of nodes.entries()) {
    const module = group.children[i];
    assert.deepEqual(module.position.toArray(),node.translation || [0,0,0]);
    assert.equal(module.children.length,doc.meshes[node.mesh].primitives.length);
    assert.ok(module.children.every(m => m.material.isMeshStandardMaterial && m.geometry.index.count>0));
  }
});

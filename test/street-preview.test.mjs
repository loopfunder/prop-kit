import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { projectMeshes } from '../src/drawing.js';
import { propToModel } from '../src/geometry.js';

test('a shelf drawing uses the faces and paints of the real stall, including its roof', async () => {
  const data = JSON.parse(await readFile(new URL('./fixtures/founding/k002.json', import.meta.url)));
  const model = propToModel(data, { id: data.id, shapes: data.primitives.length });
  const { faces, viewBox } = projectMeshes(model.meshes);
  assert.equal(viewBox.length, 4);
  assert.ok(viewBox.every(Number.isFinite));
  assert.ok(faces.some(face => face.color === '#b96546' && face.points.length === 3));
  for (const { points } of faces) for (const [x, y] of points) {
    assert.ok(x >= viewBox[0] && x <= viewBox[0] + viewBox[2]);
    assert.ok(y >= viewBox[1] && y <= viewBox[1] + viewBox[3]);
  }
});

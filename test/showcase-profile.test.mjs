import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { checkProp, loadSpec, ROOT } from '../tools/desk-check/prop.mjs';

test('a showcase working detail has an exposed shaped profile', () => {
  const raw = readFileSync(new URL('./fixtures/quality/k024-pass.json', import.meta.url));
  const flat = JSON.parse(raw);
  for (const part of flat.primitives) part.shape = 'box';
  const result = checkProp(JSON.stringify(flat), { expectedId: flat.id, spec: loadSpec(ROOT, flat.id) });
  assert.equal(result.ok, false, 'the abridged cycle study still has all its parts but loses its shaped working detail');
  assert.match(result.errors[0], /exposed shaped profile/);
});

test('the published construction studies are reserved at every tier', async () => {
  const { checkSlot } = await import('../tools/desk-check/prop.mjs');
  for (const id of ['k004','k014','k024']) {
    const text = readFileSync(new URL('./fixtures/quality/' + id + '-pass.json', import.meta.url), 'utf8');
    const result = checkSlot(text, id);
    assert.equal(result.ok, false, 'public study must be reserved: ' + id);
    assert.match(result.errors[0], /published.*study/);
  }
});

test('exposure includes quarter-turned and stepped work but excludes concealed detail', async () => {
  const {hasShowcaseProfile} = await import('../tools/desk-check/showcase-profile.mjs');
  const part = (shape, size, position, color = '#317d79') => ({shape,size,position,color});
  const gable = part('prism',[34,18,14],[0,80,0]);
  const near = part('box',[45,56,8],[0,60,18]);
  const far = {...near,position:[0,60,-18]};
  assert.equal(hasShowcaseProfile([gable], 'shaped'), true);
  assert.equal(hasShowcaseProfile([{...gable,rotation_y:90}], 'shaped'), true);
  assert.equal(hasShowcaseProfile([gable,near,far], 'shaped'), false);
  const courses = [[40,30],[28,40],[16,50]].map(([width,y])=>part('box',[width,10,12],[0,y,0]));
  assert.equal(hasShowcaseProfile(courses, 'shaped'), true);
  assert.equal(hasShowcaseProfile(courses.slice(0,2), 'shaped'), false);
  assert.equal(hasShowcaseProfile([{...gable,size:[30,18,5]}], 'shaped'), false);
  assert.equal(hasShowcaseProfile([{...gable,size:[30,18,5]}], 'print'), true);
  assert.equal(hasShowcaseProfile([gable], 'tools'), false);
  const handle = part('box',[8,38,10],[0,42,0]);
  const nextHandle = {...handle,position:[48,42,0]};
  const mallet = part('box',[26,10,14],[48,80,0]);
  assert.equal(hasShowcaseProfile([gable,handle,nextHandle,mallet], 'tools'), true);
  assert.equal(hasShowcaseProfile([gable,handle,nextHandle,{...mallet,position:[48,85,0]}], 'tools'), false);
});

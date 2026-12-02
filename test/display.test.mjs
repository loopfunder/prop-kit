import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../vendor/three/three.module.js';
import * as geometry from '../src/geometry.js';
import {publishedStreet} from '../src/live.js';
import {projectMeshes} from '../src/drawing.js';
const data = name => JSON.parse(readFileSync(new URL('../'+name,import.meta.url)));
test('display boxes soften their normals while preserving the six measured planes',()=>{
  for(const size of [[2.82,.08,1.6],[.05,.35,.06]]){
    const box=geometry.displayBox ? geometry.displayBox(THREE,size) : new THREE.BoxGeometry(...size);
    box.computeBoundingBox();
    assert.ok(box.boundingBox.getSize(new THREE.Vector3()).distanceTo(new THREE.Vector3(...size))<1e-6);
    const n=box.attributes.normal;
    assert.ok(Array.from({length:n.count},(_,i)=>Math.abs(n.getX(i))+Math.abs(n.getY(i))+Math.abs(n.getZ(i))).some(x=>x>1.5),'a bevel reflects light between the face normals');
  }
});
test('illustrations place contact shading beneath the actual grounded parts',()=>{
  const base={shape:'box',size:[2,.2,1],position:[0,.1,0],rotation:0,color:'#45675a'};
  const shelf={...base,position:[0,1.8,0]};
  assert.equal(projectMeshes([base,shelf]).contacts?.length,1);
});
test('the historical edition follows exact artwork, including after a slot is reused',async()=>{
  const prop=data('props/k002.json');
  const entry={id:prop.id,title:prop.title,author:'msanchezgrice',file:'props/k002.json',footprint:[1,1],height:190,shapes:prop.primitives.length,triangles:100,tier:'showcase'};
  const read=()=>publishedStreet(async p=>p==='props/index.json'?{props:[entry],openSlots:[]}:prop)(new AbortController().signal);
  const original=(await read()).models[0];
  assert.equal(original.edition?.early,true);
  assert.equal(original.edition?.github,'msanchezgrice');
  prop.primitives[0].size[0]++;
  assert.equal((await read()).models[0].edition,undefined);
});

test('new showcase work leads; equal-quality editions sort newest first',async()=>{
  const {editionFor,shelfOrder}=await import('../src/gallery.js');
  const models=await Promise.all(['k025','k028','k030','k032','k002'].map(async id=>({
    id,tier:'showcase',edition:await editionFor(data('props/'+id+'.json'))
  })));
  models.push({id:'k004',tier:'showcase'});
  assert.deepEqual(shelfOrder(models,id=>id==='k004'?2e12:0).map(model=>model.id),
    ['k004','k025','k028','k030','k032','k002']);
});

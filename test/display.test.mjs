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

test('rounded gables keep their authored planes, sharp eaves and outward faces',async()=>{
  const {displayPrism}=await import('../src/finish.js');
  for(const size of [[1.88,.29,2.32],[.4,.6,.2],[1,.5,.8]]){
    const prism=displayPrism(THREE,size).toNonIndexed();
    prism.computeBoundingBox();
    const extent=prism.boundingBox.getSize(new THREE.Vector3());
    assert.ok(Math.abs(extent.x-size[0])<1e-6 && Math.abs(extent.z-size[2])<1e-6,'eaves and gable ends keep their measured extent');
    assert.ok(Math.abs(prism.boundingBox.min.y+size[1]/2)<1e-6 && size[1]-extent.y<=.002+1e-6,'the ridge fillet drops at most 2 mm');
    const [w,h,d]=size, slope=new THREE.Vector2(h,w/2).normalize();
    const p=prism.attributes.position, n=prism.attributes.normal;
    let onSlope=0;
    for(let i=0;i<p.count;i++){
      const [x,y,z]=[p.getX(i),p.getY(i),p.getZ(i)];
      // Inside both roof slopes (measured from the eave line), the base and the gable ends.
      const lean=(Math.abs(x)-w/2)*slope.x+(y+h/2)*slope.y;
      assert.ok(lean<=1e-6 && y>=-h/2-1e-6 && Math.abs(z)<=d/2+1e-6);
      if(Math.abs(lean)<1e-6) onSlope++;
    }
    assert.ok(onSlope>8,'the slopes are flat faces, not only touching edges');
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),face=new THREE.Vector3(),normal=new THREE.Vector3();
    for(let i=0;i<p.count;i+=3){
      a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2);
      face.subVectors(b,a).cross(c.clone().sub(a));
      if(face.length()<1e-10) continue;
      normal.fromBufferAttribute(n,i).add(c.fromBufferAttribute(n,i+1)).add(c.fromBufferAttribute(n,i+2));
      assert.ok(face.dot(normal)>0,'triangle '+i/3+' faces inward');
    }
  }
});

test('finishes merge a piece into a few calls and keep its exact paint, placement and stats',async()=>{
  const {FINISHES,contactSheet,finishedParts,groundShade}=await import('../src/finish.js');
  const {PALETTE}=await import('../src/format.js');
  assert.deepEqual(Object.keys(FINISHES).sort(),Object.keys(PALETTE).sort());
  const prop=data('props/k025.json');
  const entry={id:prop.id,shapes:prop.primitives.length,triangles:284};
  const model=geometry.propToModel(prop,entry);
  const before=JSON.stringify(model);
  const parts=finishedParts(THREE,model.meshes);
  assert.equal(JSON.stringify(model),before,'the piece data is not touched');
  assert.equal(model.triangles,284,'the inspector still reports the authored triangle count');
  assert.equal(parts.length,new Set(model.meshes.map(m=>m.color)).size);
  assert.ok(parts.length<=8);
  const bounds=new THREE.Box3();
  for(const {name,geometry:g} of parts){
    const expected=new THREE.Color(PALETTE[name]);
    const p=g.attributes.position,c=g.attributes.color;
    for(let i=0;i<p.count;i++){
      const tone=groundShade(p.getY(i));
      assert.ok(Math.abs(c.getX(i)-expected.r*tone)<1e-6 && Math.abs(c.getZ(i)-expected.b*tone)<1e-6);
      bounds.expandByPoint(new THREE.Vector3(p.getX(i),p.getY(i),p.getZ(i)));
    }
    assert.ok(g.attributes.uv && g.attributes.normal);
  }
  const authored=new THREE.Box3();
  for(const m of model.meshes){
    const half=new THREE.Vector3(...m.size).multiplyScalar(.5);
    if(Math.round(m.rotation/(Math.PI/2))%2) [half.x,half.z]=[half.z,half.x];
    authored.expandByPoint(new THREE.Vector3(...m.position).sub(half)).expandByPoint(new THREE.Vector3(...m.position).add(half));
  }
  // Same placement and size; only a gable crown may sit up to 2 mm lower.
  assert.ok(bounds.min.distanceTo(authored.min)<1e-5);
  assert.ok(Math.abs(bounds.max.x-authored.max.x)<1e-5 && Math.abs(bounds.max.z-authored.max.z)<1e-5);
  assert.ok(authored.max.y-bounds.max.y<=.002+1e-5 && bounds.max.y<=authored.max.y+1e-5);
  assert.equal(groundShade(3),1-.3*Math.exp(-3/.09));
  assert.ok(groundShade(0)<groundShade(.2));
  const sheet=contactSheet(THREE,model.meshes);
  const grounded=model.meshes.filter(m=>m.position[1]-m.size[1]/2<=.001).length;
  assert.equal(sheet.attributes.position.count,grounded*6);
});

test('catalogue plates carry top-lit gradients and grounded contact shade within their size limit',async()=>{
  const {exhibitPlate}=await import('../tools/make-thumbs.mjs');
  const svg=exhibitPlate(data('props/k025.json'));
  assert.match(svg,/<linearGradient id="f0"/);
  assert.match(svg,/filter="url\(#s\)"><polygon/);
  assert.ok(Buffer.byteLength(svg)<20000);
});

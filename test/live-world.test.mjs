import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {StreetState, pollStreet} from '../src/live.js';
import {makeReplay} from '../src/replay.js';
import {presence} from '../src/presence.js';

const {transitions:pages, recorded} = JSON.parse(readFileSync(new URL('./fixtures/viewer/activity.json', import.meta.url)));
const art = {id:'k004',title:'Wayfinding bollard',author:'builder',meshes:[]};

test('work markers turn into published art, disappear on removal and reopen on release', () => {
  const state = new StreetState();
  state.publish([]);
  const step = (n, expected) => { state.activity(pages[n]); assert.equal(state.slot('k004').state, expected); };
  step(0,'claimed');
  assert.equal(state.slot('k004').handle,'~pilot-builder');
  step(1,'submitted'); step(2,'accepted');
  assert.equal(state.pieces().length,0);
  state.publish([art]);
  assert.deepEqual(state.pieces(),[art]);
  assert.equal(state.slot('k004').label,'Placed by ~pilot-builder');
  step(3,'open');
  state.publish([art]);
  assert.deepEqual(state.pieces(),[]);
  step(4,'claimed'); step(5,'open');
  state.activity(pages[2]);
  assert.equal(state.slot('k004').state,'open');
});

test('offline activity clears scaffolding, backs off and continues reading published pieces', async () => {
  const state = new StreetState();
  state.activity(pages[0]);
  let reads = 0, polls = 0;
  const options = {readPublished:async()=>{reads++;return [art]}, readActivity:async()=>{polls++;throw Error('offline')}};
  await pollStreet(state,options,1000);
  await pollStreet(state,options,16000);
  assert.equal(polls,1); assert.equal(reads,2);
  assert.equal(state.slot('k004').state,'built'); assert.equal(state.live.size,0);
});

test('replay leaves the removed installation out, places the refill normally and finishes at the published world', () => {
  const dates = ['2026-12-01','2026-12-02','2026-12-03'];
  const plan = makeReplay([art,{id:'k001'}],[
    {item_id:'k004',accepted_at:dates[1],handle:'a-builder'},
    {item_id:'k004',accepted_at:dates[0],removed_at:dates[2],handle:'~former'}
  ]);
  assert.deepEqual([...plan.frame(0).visible.keys()],[]);
  assert.deepEqual(plan.steps.map(s=>s.at),[null,dates[1]]);
  assert.ok(plan.steps.every(s=>!s.remove && s.installation.handle !== '~former'));
  assert.deepEqual([...plan.frame(1).visible.keys()],['k001']);
  assert.equal(plan.frame(1).end,false);
  assert.deepEqual([...plan.frame(2).visible.keys()].sort(),['k001','k004']);
  assert.equal(plan.duration,500);
});

test('the count line separates founding and contributors\' props and takes open and ticket numbers from the desk', async () => {
  const {boardCounters,countLine} = await import('../src/live.js');
  const pieces = ['k001','k002','k003','k015','k018'].map(id => ({id}));
  const items = ['k015','k018','k019'].map((item_id,i) => ({item_id,state:i<2?'merged':'open'}));
  const desk = boardCounters({project:{slug:'prop-kit'},items,counters:{open:1,merged:2}});
  assert.equal(countLine(pieces,desk),'5 props built: 3 founding, 2 by contributors · 1 open of 3 shelf slots');
  const ahead = boardCounters({project:{slug:'prop-kit'},items,counters:{open:0,merged:3}});
  assert.match(countLine(pieces,ahead),/^6 props built: 3 founding, 3 by contributors/,'a merged ticket counts before its prop is published');
  assert.equal(countLine(pieces,null),'5 props built · 3 founding','no open or ticket numbers without the desk');
  assert.equal(boardCounters({project:{slug:'other'},items,counters:{open:1,merged:2}}),null);
  assert.equal(boardCounters({project:{slug:'prop-kit'},items,counters:{open:1}}),null);
});

test('removal events stay out of the public feed and street labels', async () => {
  const {readFileSync} = await import('node:fs');
  const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /'Removed/);
});

test('presence uses the public callback shape, drops self, clamps points and leaves cleanly', async () => {
  let callback, output, moved, leaves=0;
  const api={join:async(slug,opts)=>{assert.equal(slug,'prop-kit');callback=opts.onChange;return {active:true}},move:p=>moved=p,leave:()=>leaves++};
  const peers=presence(async()=>api,(rows,count)=>{output={rows,count}});
  await peers.enable(true);
  callback({enabled:true,count:3,selfKey:'aaa',visitors:[{key:'aaa',x:0,y:0},{key:'bbb',x:999,y:-999,handle:'<img>'},{x:NaN,y:1}]});
  assert.deepEqual(output,{count:3,rows:[{x:44,y:-6,handle:'a visitor'}]});
  peers.move({x:1,y:2,slot:'k004'});
  assert.deepEqual(moved,{x:1,y:2,slot:'k004'});
  await peers.enable(false);
  callback({enabled:true,count:9,visitors:[]});
  assert.deepEqual(output,{count:null,rows:[]}); assert.ok(leaves>0);
});

test('a publication that lags the timeline shows the last historical arrival before returning to the shelf', () => {
  const plan = makeReplay([], [{item_id:'k028',accepted_at:'2026-12-01T21:39:05Z',handle:'builder'}]);
  assert.equal(plan.frame(1).visible.get('k028')?.historical,true);
  assert.equal(plan.frame(plan.steps.length).visible.size,0);
});

test('rapid keyboard focus sends the final spot when the presence throttle reopens', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  let time = 1000, sent=[];
  t.mock.method(performance,'now',()=>time);
  const api={join:async()=>({active:true}),leave(){},move:p=>sent.push(p.slot)};
  const peer=presence(async()=>api,()=>{});
  await peer.enable(true);
  peer.move({x:0,y:1,slot:'k004'}); time+=10;
  peer.move({x:1,y:1,slot:'k005'}); time+=10;
  peer.move({x:2,y:1,slot:'k006'});
  assert.deepEqual(sent,['k004']); time+=200;
  t.mock.timers.tick(200);
  assert.deepEqual(sent,['k004','k006']);
  await peer.enable(false);
});

test('release and rejection reopen the slot, malformed handles are never public labels', () => {
  const state=new StreetState();
  state.activity({cursor:'one',live:[{item_id:'k004',state:'checked',handle:'<bad>'}],events:[]});
  assert.equal(state.slot('k004').label,'Being checked');
  state.activity({cursor:'two',live:[],events:[{seq:5,item_id:'k004',kind:'rejected'}]});
  assert.equal(state.slot('k004').state,'open');
});

test('presence caps markers and clears the count when the project turns presence off', async () => {
  let emit, rendered;
  const api={join:async(_,opts)=>{emit=opts.onChange;return {active:true}},leave(){}};
  const peer=presence(async()=>api,(rows,count)=>{rendered={rows,count}});
  await peer.enable(true);
  emit({enabled:true,count:120,visitors:Array.from({length:120},()=>({x:2,y:3}))});
  assert.equal(rendered.rows.length,50);
  emit({enabled:false,count:99,visitors:[{x:1,y:1}]});
  assert.deepEqual(rendered,{rows:[],count:null});
  await peer.enable(false);
});

test('a replacement publication recovers offline after a removed generation', () => {
  const state = new StreetState();
  state.publish([art]);
  state.activity(pages[3]);
  state.publish([art]);
  assert.equal(state.pieces().length,0);
  const replacement = {...art, meshes:[{shape:'box',size:[1,1,1]}]};
  state.publish([replacement]);
  assert.deepEqual(state.pieces(),[replacement]);
});

test('a recorded incremental desk page can be repeated without duplicating arrivals', () => {
  const state = new StreetState();
  state.activity(recorded);
  assert.equal(state.cursor,recorded.cursor);
  assert.equal(state.live.size,recorded.live.length);
  const latest = new Map();
  for (const event of recorded.events) {
    if (['accepted','removed','released','rejected'].includes(event.kind)) latest.set(event.item_id,event);
  }
  assert.deepEqual(state.events,latest);
  state.activity(recorded);
  assert.deepEqual(state.events,latest);
});

test('cold start treats a historical removal followed by acceptance as an occupied published slot', () => {
  const state = new StreetState();
  state.publish([art]);
  const removal=pages[3].events[0], replacement={...pages[2].events[0],seq:removal.seq+1};
  state.activity({cursor:'new edition',live:[],events:[removal,replacement]});
  assert.deepEqual(state.pieces(),[art]);
  assert.equal(state.slot(art.id).state,'built');
});

test('persistent failures exhaust each source independently and leave a working published fallback', async () => {
  const state = new StreetState();
  let activityReads = 0, registryReads = 0;
  const failing = {
    readActivity: async () => { activityReads++; throw Error('desk offline'); },
    readPublished: async () => { registryReads++; throw Error('site offline'); }
  };
  for (let n = 0; n < 12; n++) await pollStreet(state, failing, n * 300000);
  assert.equal(activityReads, 3);
  assert.equal(registryReads, 3);
  const fallback = new StreetState();
  registryReads = 0;
  for (let n = 0; n < 8; n++) await pollStreet(fallback, {...failing, readPublished: async () => {
    registryReads++; return [art];
  }}, n * 300000);
  assert.equal(activityReads, 6);
  assert.equal(registryReads, 8);
  assert.deepEqual(fallback.pieces(), [art]);
});

test('presence stops its hosted polling after repeated errors on one request type', async t => {
  t.mock.method(globalThis, 'fetch', async url => new Response('{"enabled":true}', {status: url.includes('action=presence&') ? 503 : 200}));
  let leaves = 0, opts;
  const api = {join: async (_, options) => { opts = options; return {active:true}; }, leave() { leaves++; }};
  const p = presence(async () => api, () => {});
  await p.enable(true);
  assert.equal(typeof opts.fetch, 'function');
  for (let n=0; n<3; n++) {
    await opts.fetch('https://loopfunder.com/api/desk?action=presence&project=prop-kit', {method:'GET'}).catch(()=>{});
    await opts.fetch('https://loopfunder.com/api/desk?action=presence_beat&project=prop-kit', {method:'POST'}).catch(()=>{});
  }
  assert.equal(leaves, 1);
});

test('the published reader uses only indexed paths, caches art and bounds broken-file reads per edition', async () => {
  const {publishedStreet} = await import('../src/live.js');
  assert.equal(typeof publishedStreet, 'function');
  const prop = JSON.parse(readFileSync(new URL('./fixtures/founding/k002.json', import.meta.url)));
  const entry = {id:'k002',title:prop.title,file:'props/k002.json',height:202,shapes:prop.primitives.length,triangles:188,footprint:[2,1]};
  const broken = {...entry,id:'k003',file:'props/k003.json'};
  const brief = JSON.parse(readFileSync(new URL('../desk/items/k004.json',import.meta.url)));
  const slot = {...brief,id:brief.item_id};
  const registry = {props:[entry,broken],openSlots:[slot]};
  const calls = [];
  const read = publishedStreet(async path => {
    calls.push(path);
    if (path === 'props/index.json') return registry;
    if (path === entry.file) return prop;
    throw Error('Missing');
  });
  for (let n=0; n<8; n++) {
    const page = await read(new AbortController().signal);
    assert.deepEqual(page.models.map(p=>p.id), ['k002']);
    assert.deepEqual(page.slots, [slot]);
  }
  assert.equal(calls.filter(path=>path===broken.file).length,3);
  assert.equal(calls.filter(path=>path===entry.file).length,1);
  assert.ok(calls.every(path=>path.startsWith('props/')));
  registry.openSlots = [{id:'k005',detail:{tier:'starter'}}];
  await assert.rejects(read(new AbortController().signal));
});

test('unusable activity cannot displace the last edition or schedule work beyond the project limits', () => {
  const state = new StreetState();
  state.activity(pages[0]);
  assert.throws(()=>state.activity({...pages[1],live:Array(1000).fill(pages[1].live[0])}));
  assert.equal(state.cursor, pages[0].cursor);
  assert.equal(state.slot('k004').state,'claimed');
});

test('a lagging replacement file gets a bounded chance to catch up after acceptance', async () => {
  const {publishedStreet} = await import('../src/live.js');
  const prop = JSON.parse(readFileSync(new URL('./fixtures/founding/k002.json', import.meta.url)));
  const entry = {id:'k002',title:prop.title,file:'props/k002.json',height:202,shapes:prop.primitives.length,triangles:188,footprint:[2,1]};
  let reads=0;
  const load=publishedStreet(async path=>{
    if (path==='props/index.json') return {props:[entry]};
    reads++;
    return prop;
  });
  const signal = new AbortController().signal;
  await load(signal);
  for (let n=0; n<12; n++) await load(signal, ()=>'replacement', () => true);
  assert.equal(reads,4);
});

test('cold replay reports an unavailable collection without presenting an empty edition', async t => {
  const {player} = await import('../src/player.js');
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id,{dataset:{}, setAttribute(){}, focus(){}});
    return elements.get(id);
  };
  for (const [name,value] of Object.entries({
    document:{getElementById:element, addEventListener(){}},
    location:new URL('https://world.example/prop-kit/?replay=1'),
    cancelAnimationFrame(){}, addEventListener(){}
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>previous ? Object.defineProperty(globalThis,name,previous) : delete globalThis[name]);
  }
  t.mock.method(globalThis,'fetch',async()=>{ throw Error('Offline'); });
  const replay = player({pieces:()=>[],ready:()=>false,unavailable:()=>true,draw(){},reduced:{matches:true,addEventListener(){}}});
  replay.sync();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(element('replay-date').textContent,'Replay is unavailable. Reload to try again.');
  assert.equal(element('replay-count').textContent,'');
  assert.equal(element('play').disabled,true);
  assert.equal(element('replay-panel').hidden,false);
});

test('a failed recheck keeps the last verified model for the same registry entry', async () => {
  const {publishedStreet} = await import('../src/live.js');
  const prop = JSON.parse(readFileSync(new URL('./fixtures/founding/k002.json', import.meta.url)));
  const entry = {id:'k002',title:prop.title,file:'props/k002.json',height:202,shapes:prop.primitives.length,triangles:188,footprint:[2,1]};
  let fileReads=0;
  const load=publishedStreet(async path=>{
    if (path==='props/index.json') return {props:[entry]};
    if (++fileReads === 1) return prop;
    throw Error('File temporarily unavailable');
  });
  const signal = new AbortController().signal;
  const original=await load(signal);
  for (let n=0;n<5;n++) {
    const next=await load(signal,()=>'new desk event');
    assert.deepEqual(next.models.map(m=>m.id),original.models.map(m=>m.id));
  }
  assert.equal(fileReads,4);
});

// Dev-only interaction checks against exactly the public project URL layout.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openViewer, localIndex} from './headless-viewer.mjs';

const read = async path => JSON.parse(await readFile(new URL('../'+path,import.meta.url)));
const {transitions:pages} = await read('test/fixtures/viewer/activity.json');
// Freeze the founding edition and all thirty briefs so future placements do not
// change the scenario. Keep the actual registry metadata for the founding art.
const index = await localIndex();
const openSlots = await Promise.all(Array.from({length:30},async (_,i)=>{
  const id = 'k'+String(i+4).padStart(3,'0');
  const {title,detail,spec} = await read('desk/items/'+id+'.json');
  return {id,title,detail,spec};
}));
const base = {...index,props:index.props.filter(m=>/^k00[123]$/.test(m.id)),openSlots};
const prop = await read('test/fixtures/quality/k004-pass.json');
const entry = {id:prop.id,title:prop.title,author:'~pilot-builder',tier:'starter',file:'props/k004.json',footprint:[1,1],shapes:prop.primitives.length,triangles:prop.primitives.length*12,height:100};
const history = {project:'prop-kit',truncated:false,items:[
  {item_id:'k002',accepted_at:'2026-12-01T18:12:00Z',removed_at:null},
  {item_id:'k004',accepted_at:'2026-12-01T18:08:26Z',removed_at:'2026-12-01T18:09:22Z',handle:'~pilot-builder'},
]};
const fakePresence = `
export function join(project,opts) {
  window.joins=(window.joins||0)+1;
  opts.onChange({enabled:true,selfKey:'self',count:2,visitors:[{key:'self',x:0,y:0},{key:'peer',x:-41,y:3.3,handle:'guest'}]});
  return {active:true};
}
export function move(p){window.lastPoint=p}
export function leave(){window.leaves=(window.leaves||0)+1}`;
for (const width of [375,1440]) {
  const viewer = await openViewer();
  try {
    const context = await viewer.browser.newContext({viewport:{width,height:900},reducedMotion:width===375?'reduce':'no-preference',serviceWorkers:'block'});
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    let activity=pages[0], published=base, offline=false, noHistory=false, noPresence=false, timelineReads=0, activityReads=0, indexReads=0;
    const errors=[],bad=[],since=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if (r.url().startsWith(viewer.url) && r.status()>=400) bad.push(r.url());});
    await context.route('**/*',async route=>{
      const r=route.request(), u=new URL(r.url());
      assert.equal(r.method(),'GET');
      const json = data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
      if (u.origin===new URL(viewer.url).origin) {
        if (u.pathname==='/prop-kit/props/index.json') { indexReads++; return json(published); }
        if (u.pathname==='/prop-kit/props/k004.json') return json(prop);
        if (u.pathname==='/prop-kit/thumbs/k004.svg') return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
        return viewer.serve(route);
      }
      assert.equal(u.hostname,'loopfunder.com');
      if (u.pathname==='/js/world-presence.js' && noPresence) return route.abort();
      if (u.pathname==='/js/world-presence.js') return route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:fakePresence});
      assert.equal(u.pathname,'/api/desk'); assert.equal(u.searchParams.get('project'),'prop-kit');
      if (u.searchParams.get('action') === 'board') {
        if (offline) return route.abort();
        const items = openSlots.map(slot => ({item_id:slot.id}));
        const open = published.openSlots.length;
        return json({project:{slug:'prop-kit'},items,counters:{open,merged:items.length - open}});
      }
      if (u.searchParams.get('action')==='timeline') {timelineReads++;return noHistory ? route.abort() : json(history);}
      assert.equal(u.searchParams.get('action'),'activity'); activityReads++; since.push(u.searchParams.get('since'));
      return offline ? route.abort() : json(activity);
    });
    const el = id=>page.locator('#'+id), pin=id=>page.locator('.spot[data-id="'+id+'"]');
    const checkState = (id,state)=>page.waitForSelector('.spot[data-id="'+id+'"][data-state="'+state+'"]');
    const refresh = async () => {
      await Promise.all([page.waitForResponse(r=>r.url().endsWith('/props/index.json')),
        page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));})]);
    };
    await page.goto(viewer.url);
    await el('metadata').waitFor();
    assert.equal(await el('credit').isVisible(),true);
    assert.equal(await page.locator('.shelf-item[aria-current=true] .item-title').innerText(),await el('view-title').innerText());
    assert.equal(await page.locator('.shelf .swatch svg').count(),base.props.length);
    await el('show-street').click();
    assert.equal(await el('street-block').inputValue(),'-2');
    await el('street-block').selectOption('0');
    await checkState('k004','claimed');
    assert.ok(await el('stage').isVisible(),'WebGL street');
    assert.ok(await el('street-block').locator('option[value="-1"]').count(),'whole street overview');
    await el('street-block').selectOption('-1');
    assert.equal(await page.locator('.spot').count(),base.props.length+base.openSlots.length);
    await el('street-block').selectOption('0');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await pin('k004').focus();
    assert.match(await el('spot-tip').innerText(),/Claimed by ~pilot-builder/);
    await page.keyboard.press('Enter'); await el('slot-detail').waitFor();
    assert.equal(await el('slot-claim').isVisible(),false);
    assert.match(await el('slot-state').innerText(),/~pilot-builder/);
    await el('show-street').click();
    if (width===375) {
      assert.equal(await page.evaluate(()=>window.joins || 0),0);
      await el('people').click();
    }
    await page.waitForFunction(()=>document.querySelector('#people-count').textContent==='2 people here');
    assert.equal(await page.locator('.visitor').count(),1);
    await pin('k005').focus();
    await page.waitForFunction(()=>window.lastPoint?.slot==='k005');
    await el('people').click();
    assert.equal(await page.locator('.visitor').count(),0);
    for (const state of ['submitted','checked','agreeing']) {
      activity={...pages[1],live:[{...pages[1].live[0],state}]};
      await refresh(); await checkState('k004',state);
      assert.match(await el('activity-list').innerText(),/Being checked · ~pilot-builder/);
    }
    activity=pages[2]; await refresh(); await checkState('k004','accepted');
    published={...base,props:[...base.props,entry],openSlots:base.openSlots.filter(s=>s.id!=='k004')};
    await refresh(); await checkState('k004','built');
    assert.match(await el('activity-list').innerText(),/Placed by ~pilot-builder/);
    await pin('k004').click(); await el('metadata').waitFor();
    assert.equal(await el('download').getAttribute('href'),'props/k004.json');
    const maker = el('credit').locator('a');
    await maker.focus();
    const focusedMaker = await maker.elementHandle();
    activity = {...pages[2],live:[{...pages[0].live[0],item_id:'k005'}]};
    await refresh();
    await page.waitForFunction(() => document.querySelector('#activity-list [data-id="k005"]')?.textContent.includes('Claimed'));
    assert.ok(await focusedMaker.evaluate(node => node.isConnected && node === document.activeElement),
      'The selected maker remains focused when another slot is claimed.');
    await focusedMaker.dispose();
    await el('show-street').click();
    activity=pages[3]; await refresh(); await checkState('k004','open');
    published=base; activity=pages[4]; await refresh(); await checkState('k004','claimed');
    activity=pages[5]; await refresh(); await checkState('k004','open');
    assert.ok(since.includes('97'));
    assert.equal(await page.locator('#slot-list a').count(),base.openSlots.length);
    for (const slot of base.openSlots) {
      const n=Number(slot.id.slice(1));
      const block = String(Math.floor((n-1)/6));
      if (await el('street-block').inputValue() !== block) await el('street-block').selectOption(block);
      if (slot.id === 'k005') {
        await pin(slot.id).focus();
        await page.keyboard.press('Space');
      } else await pin(slot.id).click();
      await page.waitForFunction(id=>location.hash==='#'+id,slot.id);
      await el('slot-detail').waitFor();
      assert.equal(await page.evaluate(()=>document.activeElement.id),'slot-name');
      assert.equal(await el('slot-name').innerText(),slot.title);
      assert.equal(await el('slot-tier').textContent(),slot.id.toUpperCase()+' · '+slot.detail.tier+' · '+slot.detail.effort.minutes+' min');
      assert.equal(await el('slot-claim').getAttribute('href'),'https://loopfunder.com/help-build/prop-kit?claim='+slot.id);
      if (slot.id === 'k005') {
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'slot-claim');
        await el('slot-claim').evaluate(a=>a.addEventListener('click',e=>{
          e.preventDefault(); window.keyboardClaim = a.href;
        },{once:true}));
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(()=>window.keyboardClaim),'https://loopfunder.com/help-build/prop-kit?claim=k005');
      }
      assert.ok(await el('slot-picture').evaluate(img=>img.complete && img.naturalWidth>0));
      await el('show-street').click();
    }
    console.log(width+'px: all street cards and live transitions passed.');
    await el('street-block').selectOption('0');
    await el('replay-link').click();
    await page.waitForSelector('#replay-panel[data-ready=true]');
    if (width===1440 && await el('play').innerText()==='Pause') await el('play').click();
    const seek = async n=>el('scrub').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'));},n);
    await seek(0); assert.equal(await el('replay-count').innerText(),'0 pieces');
    assert.equal(await page.locator('.spot[data-state=built]').count(),0);
    await el('scrub').focus(); await page.keyboard.press('ArrowRight');
    assert.equal(await el('scrub').inputValue(),'1');
    const lastStep = Number(await el('scrub').getAttribute('max'));
    assert.equal(lastStep, base.props.length, 'Only the three retained props have replay steps.');
    for (let position = 0; position <= lastStep; position++) {
      await seek(position);
      await checkState('k004', position === lastStep ? 'open' : 'empty');
    }
    await el('speed').selectOption('16'); await el('play').click();
    await page.waitForFunction(()=>document.querySelector('#play').textContent==='Play again');
    assert.equal(await el('replay-count').innerText(),base.props.length+' pieces');
    await el('back-live').click(); await checkState('k004','open');
    assert.equal(new URL(page.url()).searchParams.has('replay'),false);
    await el('replay-link').click(); await el('back-live').click();
    assert.equal(timelineReads,1);
    // Exercise a hidden tab and its first visible read with the browser clock.
    await page.clock.install();
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const stopped=[indexReads,activityReads];
    await page.clock.fastForward(60000);
    assert.deepEqual([indexReads,activityReads],stopped);
    await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
    await page.waitForFunction(()=>document.querySelector('.spot[data-id="k004"]').dataset.state==='open');
    await page.waitForTimeout(100);
    const resumed=[indexReads,activityReads];
    assert.ok(resumed[0]>stopped[0] && resumed[1]>stopped[1]);
    await page.clock.fastForward(15500);
    await page.waitForTimeout(100);
    assert.ok(indexReads>resumed[0] && activityReads>resumed[1]);

    offline=true; await refresh();
    published={...base,props:[...base.props,entry],openSlots:base.openSlots.filter(s=>s.id!=='k004')};
    const oldReads=activityReads;
    await refresh(); await checkState('k004','built'); assert.equal(activityReads,oldReads);
    // Load a built slot cold, then withdraw it while Pages still has the old index.
    // A cold page waits for the newly published brief before offering a claim.
    offline=false; activity={cursor:'cold',live:[],events:[]};
    await page.reload(); await el('shelf-list').locator('a').first().waitFor(); await el('street-block').selectOption('0'); await checkState('k004','built');
    activity=pages[3]; await refresh(); await checkState('k004','reopening');
    assert.equal(await page.locator('#slot-list a[href$="claim=k004"]').count(),0);
    published=base; await refresh(); await checkState('k004','open');
    await pin('k004').click(); await el('slot-detail').waitFor();
    assert.match(await el('slot-tier').innerText(),/8 min/i);
    assert.match(await el('slot-claim').getAttribute('href'),/claim=k004$/);
    await el('show-street').click();
    noHistory=true; noPresence=true; offline=true;
    await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};});
    published=base;
    await page.goto(viewer.url+'?replay=1');
    await page.waitForSelector('#replay-panel[data-ready=true]');
    await seek(Number(await el('scrub').getAttribute('max')));
    assert.equal(await el('replay-count').innerText(),base.props.length+' pieces');
    assert.match(await el('replay-date').innerText(),/dates unavailable/);
    await el('back-live').click(); await el('street-block').selectOption('0'); await el('pins').waitFor(); assert.equal(await el('stage').isVisible(),false);
    await pin('k001').click(); await el('paper-view').waitFor();
    assert.ok(await page.locator('#paper-view polygon').count()>0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.doesNotMatch(await page.locator('body').innerText(),/!|\b(?:token|sokoban|prize|money|openai|anthropic|claude|gemini|chatgpt)\b/i);
    assert.deepEqual(errors,[]); assert.deepEqual(bad,[]);
    console.log(width+'px: WebGL, paper view, all '+base.openSlots.length+' slot cards, activity, arrivals, presence, replay, offline fallback and nested assets passed.');
  } finally { await viewer.close(); }
}

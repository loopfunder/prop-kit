import {desk, handle} from './live.js';
import {makeReplay} from './replay.js';

const $ = id => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat(undefined, {dateStyle:'medium', timeStyle:'short', timeZone:'UTC'});

export function player({pieces, ready, unavailable, draw, reduced}) {
  const range = $('scrub'), play = $('play');
  let active = false, playing = false, position = 0, elapsed = 0, stamp, timer;
  let request, source, plan;
  function pause() {
    cancelAnimationFrame(timer);
    playing = false;
    play.textContent = plan?.steps.length && position === plan.steps.length ? 'Play again' : 'Play';
  }
  function seek(next, animate = false) {
    position = next;
    const frame = plan.frame(next), event = frame.last;
    if (frame.end) frame.visible = new Map(pieces().map(p => [p.id,p]));
    const name = handle(event?.installation?.handle);
    range.value = next;
    $('replay-count').textContent = frame.visible.size + (frame.visible.size === 1 ? ' piece' : ' pieces');
    let date = 'Before the first placement';
    if (event?.at) date = dateFormat.format(new Date(event.at)) + ' UTC';
    else if (event?.present) date = 'Published edition';
    else if (next) date = source ? 'Date unrecorded' : 'Published order · dates unavailable';
    let caption = 'Empty street';
    if (frame.end) caption = source?.truncated ? 'Present street · partial history' : 'Present street';
    else if (event) {
      const action = event.remove ? 'Removed' : ['Placed',name && 'by ' + name].filter(Boolean).join(' ');
      caption = [event.id.toUpperCase(),action].join(' · ');
      if (!event.remove && event.installation.historical) caption += ' · Historical outline';
    }
    $('replay-date').textContent = date;
    $('replay-event').textContent = caption;
    range.setAttribute('aria-valuetext', [$('replay-date').textContent,$('replay-count').textContent,$('replay-event').textContent].join(', '));
    draw(frame, animate);
  }
  function tick(now) {
    if (!playing) return;
    elapsed += (now - stamp) * Number($('speed').value);
    stamp = now;
    const step = Math.min(plan.steps.length, Math.floor(elapsed / plan.duration * plan.steps.length));
    if (step !== position) seek(step,true);
    if (step === plan.steps.length) pause();
    else timer = requestAnimationFrame(tick);
  }
  function start() {
    if (!plan?.steps.length) return;
    if (position === plan.steps.length) seek(0);
    elapsed = plan.duration * position / plan.steps.length;
    playing = true;
    play.textContent = 'Pause';
    stamp = performance.now();
    timer = requestAnimationFrame(tick);
  }
  function update() {
    if (!active) return;
    if (unavailable()) {
      $('replay-date').textContent = 'Replay is unavailable. Reload to try again.';
      return;
    }
    if (source === undefined || !ready()) return;
    if (plan && position !== plan.steps.length) return;
    const wasEnd = Boolean(plan);
    plan = makeReplay(pieces(), source?.items);
    range.max = plan.steps.length;
    play.disabled = range.disabled = !plan.steps.length;
    seek(wasEnd ? plan.steps.length : 0);
    pause();
    if (!wasEnd && !reduced.matches && !document.hidden) start();
    $('replay-panel').dataset.ready = 'true';
  }
  function sync(focus = false) {
    const next = new URL(location.href).searchParams.get('replay') === '1';
    if (next === active) return;
    active = next;
    pause();
    plan = null;
    $('replay-panel').hidden = !next;
    for (const id of ['replay-link','people','people-count','happening']) $(id).hidden = next;
    if (focus) $(next ? 'back-live' : 'replay-link').focus();
    if (!next) { draw(null); return; }
    delete $('replay-panel').dataset.ready;
    range.disabled = play.disabled = true;
    range.value = 0;
    $('replay-date').textContent = 'Opening history…';
    $('replay-count').textContent = $('replay-event').textContent = '';
    draw({visible:new Map(),end:false});
    request ??= desk('timeline',null,AbortSignal.timeout(8000)).then(data =>
      data?.project === 'prop-kit' && Array.isArray(data.items) && data.items.length <= 5000 ? data : null).catch(() => null);
    request.then(data => { source = data; if (!plan) update(); });
  }
  function change(next) {
    const url = new URL(location.href);
    if (next) url.searchParams.set('replay','1');
    else url.searchParams.delete('replay');
    history.pushState(null,'',url);
    sync(true);
  }
  $('replay-link').onclick = e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    e.preventDefault(); change(true);
  };
  $('back-live').onclick = () => change(false);
  play.onclick = () => playing ? pause() : start();
  range.oninput = () => { seek(range.valueAsNumber); pause(); };
  addEventListener('popstate', () => sync());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  reduced.addEventListener('change', () => { if (reduced.matches) pause(); });
  return {sync, update, get active() { return active; }};
}

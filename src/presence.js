import {SLOT_ID} from './format.js';
import {handle} from './live.js';

function point(p) {
  if (!Number.isFinite(p?.x) || !Number.isFinite(p.y)) return null;
  const result = {x:Math.max(-44,Math.min(44,p.x)), y:Math.max(-6,Math.min(6,p.y))};
  if (SLOT_ID.test(p.slot)) result.slot = p.slot;
  return result;
}

export function presence(load, onChange) {
  let active, generation = 0, enabled = false, last = -Infinity, focus;
  let queue = Promise.resolve(), pending;
  function send() {
    pending = null;
    if (!active || !focus) return;
    last = performance.now();
    try { Promise.resolve(active.move(focus)).catch(()=>{}); } catch {}
  }
  function clear() { onChange([],null); }
  return {
    enable(next) {
      if (next === enabled) return queue;
      enabled = next;
      const turn = ++generation;
      clearTimeout(pending);
      pending = null;
      try { Promise.resolve(active?.leave()).catch(()=>{}); } catch {}
      active = null;
      last = -Infinity;
      clear();
      queue = queue.then(async () => {
        if (!next || turn !== generation) return;
        const module = await load();
        if (turn !== generation) return;
        const api = module.createPresence?.() ?? module;
        active = api;
        const failures = new Map();
        async function boundedFetch(url, init) {
          if (turn !== generation || active !== api) throw Error('Visitors hidden');
          try {
            const response = await fetch(url, {...init, credentials:'omit', signal:AbortSignal.timeout(8000)});
            if (!response.ok) throw Error('Visitors unavailable');
            const data = await response.clone().json();
            if (typeof data?.enabled !== 'boolean') throw Error('Visitors unavailable');
            failures.delete(url);
            return response;
          } catch (error) {
            const count = (failures.get(url) || 0) + 1;
            failures.set(url, count);
            if (count >= 3 && active === api && turn === generation) {
              active = null;
              api.leave();
              clear();
            }
            throw error;
          }
        }
        const joined = await api.join('prop-kit', {initialPoint:focus, fetch:boundedFetch, onChange(state) {
          if (turn !== generation) return;
          if (!state?.enabled || !Array.isArray(state.visitors)) return clear();
          const peers = [];
          for (const visitor of state.visitors.slice(0,100)) {
            if (state.selfKey && state.selfKey === visitor?.key) continue;
            const p = point(visitor);
            if (p) peers.push({...p, handle:handle(visitor.handle) || 'a visitor'});
            if (peers.length === 50) break;
          }
          const count = state.count;
          onChange(peers, Number.isSafeInteger(count) && count >= 0 ? count : null);
        }});
        if (turn === generation && joined?.active === false) { active = null; clear(); }
      }).catch(() => { if (turn === generation) { active = null; clear(); } });
      return queue;
    },
    move(raw) {
      focus = point(raw);
      if (!active || !focus) return;
      const wait = 200 - (performance.now() - last);
      if (wait <= 0) { clearTimeout(pending); send(); }
      else pending ??= setTimeout(send,wait);
    }
  };
}

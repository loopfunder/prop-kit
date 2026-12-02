import {SLOT_ID} from './format.js';

export function makeReplay(pieces, rows) {
  const built = new Map(pieces.map(p => [p.id, p]));
  const steps = [], current = new Set(), former = new Set();
  for (const row of rows || []) {
    if (!SLOT_ID.test(row?.item_id) || !Number.isFinite(Date.parse(row.accepted_at))) continue;
    const id = row.item_id, removed = Date.parse(row.removed_at);
    const retired = Number.isFinite(removed) && removed >= Date.parse(row.accepted_at);
    const installation = {id, title:row.title, handle:row.handle, historical:retired || !built.has(id)};
    steps.push({id, installation, at:row.accepted_at, time:Date.parse(row.accepted_at)});
    if (retired) {
      former.add(id);
      steps.push({id, installation, remove:true, at:row.removed_at, time:removed});
    } else current.add(id);
  }
  for (const [id, piece] of built) {
    if (!current.has(id)) steps.push({id, installation:{id, handle:piece.author}, at:null, time:former.has(id) ? Infinity : -Infinity});
  }
  steps.sort((a,b) => a.time - b.time || a.id.localeCompare(b.id));
  // The feed may lead the currently published edition. Give its last
  // placement a frame of its own before returning to the available pieces.
  if ([...current].some(id => !built.has(id))) steps.push({present:true, at:null});
  return {
    steps, duration:Math.min(40000, steps.length * 250),
    frame(position) {
      const stop = Math.max(0, Math.min(steps.length, Math.floor(position)));
      const visible = new Map();
      for (const step of steps.slice(0,stop)) {
        if (step.present) continue;
        if (!step.remove) visible.set(step.id, step.installation);
        else if (visible.get(step.id) === step.installation) visible.delete(step.id);
      }
      const end = stop === steps.length;
      return {visible:end ? built : visible, last:steps[stop - 1], end};
    }
  };
}

import {SLOT_ID} from './format.js';

export function makeReplay(pieces, rows) {
  const built = new Map(pieces.map(p => [p.id, p]));
  const steps = [], current = new Set();
  for (const row of rows || []) {
    if (!SLOT_ID.test(row?.item_id) || !Number.isFinite(Date.parse(row.accepted_at))) continue;
    // A removed installation never appears in the public replay; a refill arrives as a normal placement.
    if (row.removed_at) continue;
    const id = row.item_id;
    const installation = {id, title:row.title, handle:row.handle, historical:!built.has(id)};
    steps.push({id, installation, at:row.accepted_at, time:Date.parse(row.accepted_at)});
    current.add(id);
  }
  for (const [id, piece] of built) {
    if (!current.has(id)) steps.push({id, installation:{id, handle:piece.author}, at:null, time:-Infinity});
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
        visible.set(step.id, step.installation);
      }
      const end = stop === steps.length;
      return {visible:end ? built : visible, last:steps[stop - 1], end};
    }
  };
}

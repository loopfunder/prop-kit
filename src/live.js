import {editionFor} from './gallery.js';
import {registryEntries, propToModel} from './geometry.js';
import {SLOT_COUNT, SLOT_ID} from './format.js';

export const interval = 15000;
const inFlight = new Set(['claimed', 'submitted', 'checked', 'agreeing']);
export function handle(value) {
  return typeof value === 'string' && value !== 'unknown' && /^~?[a-z0-9][a-z0-9-]{0,38}$/i.test(value) ? value : '';
}

export async function json(url, signal) {
  const response = await fetch(url, {credentials:'omit', cache:'no-cache', signal});
  if (!response.ok) throw Error('Data unavailable');
  return response.json();
}

export function desk(action, cursor, signal) {
  const query = new URLSearchParams({action, project:'prop-kit'});
  if (cursor) query.set('since', cursor);
  return json('https://loopfunder.com/api/desk?' + query, signal);
}

// Keep the registry as the sole catalogue. Pages publishes its briefs inside
// openSlots and supplies geometry only under the validated local file path.
export function publishedStreet(read = json) {
  const cache = new Map();
  return async function load(signal, generation = () => '', stale = () => false) {
    const index = await read('props/index.json', signal);
    if (!Array.isArray(index?.props)) throw Error('Missing published collection');
    const entries = registryEntries(index);
    const slots = index.openSlots === undefined ? [] : index.openSlots;
    if (entries.length !== index.props.length || !Array.isArray(slots) || slots.length > SLOT_COUNT)
      throw Error('Incomplete collection');
    const ids = new Set(entries.map(e => e.id));
    for (const slot of slots) {
      const {id, title, detail, spec} = slot || {};
      if (!SLOT_ID.test(id) || Number(id.slice(1)) <= 3 || ids.has(id) || typeof title !== 'string' ||
          !['starter','standard','showcase'].includes(detail?.tier) || !Number.isFinite(detail.effort?.minutes) ||
          !Array.isArray(detail.needs) || !Array.isArray(spec?.attachment?.position) ||
          !Array.isArray(spec.footprint) || spec.footprint.length !== 2) throw Error('Incomplete slot details');
      ids.add(id);
    }
    const files = await Promise.all(entries.map(async entry => {
      const metadata = JSON.stringify(entry);
      const revision = generation(entry.id);
      let item = cache.get(entry.id);
      if (!item || item.metadata !== metadata) item = {metadata, revision, failures:0};
      if (item.revision !== revision) item = {...item, revision, failures:0, recheck:true};
      if ((item.recheck || !item.model || stale(item.model)) && item.failures < 3) {
        item = {...item};
        try {
          const piece = await read(entry.file, signal);
          const next = propToModel(piece, entry);
          if (!next) throw Error('Incomplete piece');
          const edition = await editionFor(piece);
          if (edition) next.edition = edition;
          item.model = next;
          item.recheck = false;
          item.failures = stale(next) ? item.failures + 1 : 0;
        } catch { item.failures++; }
        signal.throwIfAborted();
        cache.set(entry.id, item);
      }
      return item.model;
    }));
    signal.throwIfAborted();
    const built = new Set(entries.map(e => e.id));
    for (const id of cache.keys()) if (!built.has(id)) cache.delete(id);
    return {entries, slots, models:files.filter(Boolean)};
  };
}

// Desk ticket numbers from the public board read; null when the read is missing or malformed.
export function boardCounters(board) {
  if (board?.project?.slug !== 'prop-kit' || !Array.isArray(board.items) || board.truncated) return null;
  const {open, merged} = board.counters ?? {};
  if (![open, merged].every(n => Number.isInteger(n) && n >= 0)) return null;
  return {open, merged, tickets:board.items.length, ids:new Set(board.items.map(item => item?.item_id))};
}

// One honest count: founding props are published props that are not desk tickets; contributors' props and
// the open and ticket numbers come only from the desk. Without the desk, no open or ticket numbers.
export function countLine(pieces, desk) {
  const founding = pieces.filter(p => desk ? !desk.ids.has(p.id) : Number(p.id.slice(1)) <= 3).length;
  const props = n => n + (n === 1 ? ' prop' : ' props');
  if (!desk) return props(pieces.length) + ' built · ' + founding + ' founding';
  return props(founding + desk.merged) + ' built: ' + founding + ' founding, ' + desk.merged + ' by contributors · '
    + desk.open + ' open of ' + desk.tickets + (desk.tickets === 1 ? ' shelf slot' : ' shelf slots');
}

const artwork = model => model ? JSON.stringify([model.meshes,model.attachment]) : null;

export class StreetState {
  published = new Map();
  initialized = false;
  live = new Map();
  events = new Map();
  removed = new Map();
  observed = new Map();
  desk = null;
  seq = -1;
  failures = 0;
  retryAt = 0;
  registryFailures = 0;
  registryRetryAt = 0;

  publish(models, now = Date.now()) {
    const next = new Map(models.map(model => [model.id, model]));
    for (const [id, model] of next) {
      if (!this.published.has(id) && this.initialized) this.observed.set(id, new Date(now).toISOString());
      if (this.removed.has(id)) {
        const oldArt = this.removed.get(id);
        if (oldArt === null) this.removed.set(id,artwork(model));
        else if (oldArt !== artwork(model)) {
          this.removed.delete(id);
          this.observed.set(id,new Date(now).toISOString());
        }
      }
    }
    for (const id of this.published.keys()) {
      if (next.has(id)) continue;
      this.observed.delete(id);
      if (this.events.get(id)?.kind === 'accepted') this.events.delete(id);
    }
    for (const id of this.removed.keys()) if (!next.has(id)) this.removed.delete(id);
    this.published = next;
    this.initialized = true;
  }

  activity(page) {
    if (typeof page?.cursor !== 'string' || page.cursor.length > 256 || !Array.isArray(page.live) ||
        page.live.length > SLOT_COUNT || !Array.isArray(page.events) || page.events.length > 200) throw Error('Activity unavailable');
    const firstPage = this.cursor === undefined;
    this.cursor = page.cursor;
    this.live = new Map(page.live.filter(r => SLOT_ID.test(r?.item_id) && inFlight.has(r.state)).map(r => [r.item_id, r]));
    for (const e of page.events) {
      if (!Number.isSafeInteger(e?.seq) || e.seq <= this.seq || !SLOT_ID.test(e.item_id)) continue;
      this.seq = e.seq;
      if (e.kind === 'removed') this.removed.set(e.item_id, artwork(this.published.get(e.item_id)));
      // On startup the feed includes past installations. A superseded removal
      // cannot identify the art in the edition already on the visitor's screen.
      if (firstPage && e.kind === 'accepted') this.removed.delete(e.item_id);
      if (['accepted','removed','released','rejected'].includes(e.kind)) this.events.set(e.item_id,e);
    }
  }

  stale(model) {
    return this.removed.has(model.id) && artwork(model) === this.removed.get(model.id);
  }

  pieces() { return [...this.published.values()].filter(m => !this.removed.has(m.id)); }

  slot(id) {
    const model = this.published.get(id), event = this.events.get(id), live = this.live.get(id);
    const accepted = event?.kind === 'accepted' ? event : null;
    if (model && !this.removed.has(id)) {
      const name = handle(accepted?.handle) || handle(model.author);
      return {state:'built', handle:name, label:name ? 'Placed by ' + name : 'Placed', at:accepted?.at || this.observed.get(id)};
    }
    if (live) {
      const name = handle(live.handle);
      const label = live.state === 'claimed' ? (name ? 'Claimed by ' + name : 'Claimed') : ['Being checked',name].filter(Boolean).join(' · ');
      return {state:live.state, label, handle:name, at:live.since};
    }
    if (accepted) return {state:'accepted', label:'Accepted · awaiting published piece', handle:handle(accepted.handle), at:accepted.at};
    return {state:'open', label:'Open slot', at:event?.at};
  }
}

function retryAfter(failures, now) {
  return failures >= 3 ? Infinity : now + interval * 2 ** failures;
}

export async function pollStreet(state, {readPublished, readActivity, update = () => {}, onError = () => {}, signal}, now = Date.now()) {
  // The local street can paint while the cross-origin activity read is pending.
  await Promise.all([
    now >= state.registryRetryAt && readPublished().then(models => {
      if (signal?.aborted) return;
      state.publish(models, now);
      state.registryFailures = state.registryRetryAt = 0;
      update();
    }).catch(() => {
      if (signal?.aborted) return;
      state.registryRetryAt = retryAfter(++state.registryFailures, now);
      onError();
    }),
    now >= state.retryAt && readActivity(state.cursor).then(page => {
      if (signal?.aborted) return;
      state.activity(page);
      state.failures = state.retryAt = 0;
      update();
    }).catch(() => {
      if (signal?.aborted) return;
      state.live.clear();
      state.desk = null;
      state.retryAt = retryAfter(++state.failures, now);
      update();
    })
  ]);
}

export function relative(at, now = Date.now()) {
  const minutes = Math.floor(Math.max(0, now - Date.parse(at)) / 60000);
  if (!Number.isFinite(minutes)) return '';
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  return Math.floor(minutes / 1440) + 'd ago';
}

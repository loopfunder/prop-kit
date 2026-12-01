#!/usr/bin/env node
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slotId } from '../../src/format.js';

import { summaries } from './slot-briefs.mjs';

const seeds = [
  ['Signal lamp', [1, 1], 220, 12, 'lantern-cap', [0, 190, 0]],
  ['Marigold stall', [2, 1], 220, 18, 'sign-mount', [100, 158, 38]],
  ['Parcel stack', [2, 2], 180, 18, 'parcel-mount', [31, 108, -18]],
];
const tiers = [
  {
    name: 'starter', points: 1, footprint: [1, 1], height: 185, shapes: 8, socket: 'top-mount',
    titles: ['Wayfinding bollard', 'Courtyard stool', 'Flower stand', 'Queue marker', 'Post box',
      'Water jug stand', 'Footpath lantern', 'Greengrocer riser', 'Ticket marker', 'Reading perch'],
  },
  {
    name: 'standard', points: 3, footprint: [2, 1], height: 240, shapes: 14, socket: 'display-mount',
    titles: ['Book exchange counter', 'Railway bench', 'Fruit counter', 'Seed exchange table',
      'Market map desk', 'Tea service table', 'Parcel collection point', 'Flower wrap table',
      'Record shop stand', 'Pottery display'],
  },
  {
    name: 'showcase', points: 6, footprint: [2, 2], height: 300, shapes: 24, socket: 'sign-mount',
    titles: ['Bicycle repair stand', 'Rain shelter kiosk', 'Ticket booth', 'Garden supply counter',
      'Print fair booth', 'Information pavilion', 'Tailor counter', 'Tea garden kiosk',
      'Tool exchange booth', 'Street workshop'],
  },
];

const qualityByTier = {
  starter: { min_parts: 6, min_profiles: 4, min_levels: 3, min_offsets: 2, min_colors: 3, min_distance: 16, min_span: 65 },
  standard: { min_parts: 10, min_profiles: 6, min_levels: 4, min_offsets: 3, min_colors: 4, min_distance: 22, min_span: 100 },
  showcase: { min_parts: 15, min_profiles: 8, min_levels: 5, min_offsets: 4, min_colors: 5, min_distance: 28, min_span: 150 },
};
const effortByTier = {
  starter: { minutes: 8, model: 'light', why: 'Shape a compact body, place the side details and check clearance at the mount.' },
  standard: { minutes: 18, model: 'standard', why: 'Fit a working surface and its smaller fittings across several levels, then check their supports.' },
  showcase: { minutes: 35, model: 'heavy', why: 'Lay out multiple work areas, align their supports and revise the silhouette against the collection.' },
};

function makeItem(number, title, tier, points, footprint, max_height, max_shapes, name, position) {
  const item_id = slotId(number);
  const slot_path = `props/${item_id}.json`;
  const dimensions = footprint.map(n => n * 200).join(' × ');
  const quality = { ...qualityByTier[tier] };
  if (number === 1) quality.min_span = 55;
  const summary = summaries[number - 1];
  const needs = [
    `Fit the ${dimensions} cm plot and stay within ${max_height} cm of the ground.`,
    `Reach at least ${quality.min_span} cm across the substantial assembly, along x or z.`,
    `Use ${quality.min_parts}+ substantial parts in ${quality.min_profiles}+ profiles. Each is ≥3 cm in every dimension and ≥12 cm in one. Stay within ${max_shapes} shapes.`,
    `Set part bottoms on ${quality.min_levels}+ levels ≥6 cm apart and centres at ${quality.min_offsets}+ positions ≥12 cm apart along x or z.`,
    `Use at least ${quality.min_colors} palette colours on substantial parts.`,
    `Leave an exposed box top for the ${name} at [${position.join(', ')}] cm.`,
    'Ground each part or support it on a box. Keep solid interiors apart.',
    `Reach ${quality.min_distance}% voxel distance from each neighbour, or its higher floor if it was accepted under the new rules.`,
  ];
  const brief = `${summary} This is a ${tier} shelf slot. ${needs.join(' ')} Read docs/QUALITY.md and docs/FORMAT.md. Add only ${slot_path} and title the pull request ${item_id}.`;
  const acceptance = `Submit one UTF-8 JSON file of at most 32768 bytes at ${slot_path}. The ${tier} check requires the following. ${needs.join(' ')} Exact geometry copies also fail. Run node tools/desk-check/local.mjs ${slot_path} and look for ACCEPTED.`;
  const detail = {
    summary, tier, effort: effortByTier[tier],
    preview: `thumbs/${number <= 3 ? '' : 'slot-'}${item_id}.svg`, needs,
  };
  return {
    item_id, title, brief, acceptance, slot_path, check_kind: 'auto', points, depends_on: [],
    spec: { footprint, max_height, max_shapes, attachment: { name, position }, quality }, detail,
  };
}

export function items() {
  const result = seeds.map(([title, footprint, height, shapes, name, position], i) =>
    makeItem(i + 1, title, ['starter', 'showcase', 'standard'][i], 1, footprint, height, shapes, name, position));
  for (const [t, tier] of tiers.entries()) {
    for (const [i, title] of tier.titles.entries()) {
      const offset = i % 2 ? -1 : 1;
      const position = t === 0 ? [0, 64 + Math.floor(i / 2) * 10, 0] :
        t === 1 ? [offset * (65 + i * 4), 98 + i * 4, -18 + 4 * (i % 4)] :
          [offset * (96 + i * 3), 181 + 6 * i, 36 - i * 4];
      result.push(makeItem(4 + t * 10 + i, title, tier.name, tier.points,
        tier.footprint, tier.height, tier.shapes, tier.socket, position));
    }
  }
  return result;
}

async function main() {
  const privateDrafts = process.argv.length === 3 && process.argv[2] === '--witnesses';
  if (!privateDrafts && process.argv.length > 2) throw new Error('Usage: node tools/desk-check/make-items.mjs [--witnesses]');
  const out = new URL(privateDrafts ? '../../witnesses/' : '../../desk/items/', import.meta.url);
  let design;
  if (privateDrafts) {
    const source = new URL('designs.mjs', out);
    if (!existsSync(source)) throw new Error('The optional designs are available only in the local witnesses folder.');
    ({ witnessFor: design } = await import(source));
  }
  mkdirSync(out, { recursive: true });
  const records = privateDrafts ? items().slice(seeds.length) : items();
  for (const item of records) {
    const record = privateDrafts ? design(item) : item;
    writeFileSync(new URL(`${item.item_id}.json`, out), `${JSON.stringify(record, null, 2)}\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

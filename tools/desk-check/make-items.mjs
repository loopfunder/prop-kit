#!/usr/bin/env node
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slotId } from '../../src/format.js';

const seeds = [
  ['Signal lamp', [1, 1], 220, 12, 'lantern-cap', [0, 190, 0]],
  ['Marigold stall', [2, 1], 220, 18, 'sign-mount', [100, 158, 38]],
  ['Parcel stack', [2, 2], 180, 18, 'parcel-mount', [31, 108, -18]],
];
const tiers = [
  {
    name: 'A warm-up', points: 10, footprint: [1, 1], height: 185, shapes: 8, socket: 'top-mount',
    titles: ['Wayfinding bollard', 'Courtyard stool', 'Flower stand', 'Queue marker', 'Post box',
      'Water jug stand', 'Footpath lantern', 'Greengrocer riser', 'Ticket marker', 'Reading perch'],
  },
  {
    name: 'Street furniture', points: 20, footprint: [2, 1], height: 240, shapes: 14, socket: 'display-mount',
    titles: ['Book exchange counter', 'Railway bench', 'Fruit counter', 'Seed exchange table',
      'Market map desk', 'Tea service table', 'Parcel collection point', 'Flower wrap table',
      'Record shop stand', 'Pottery display'],
  },
  {
    name: 'Corner fixtures', points: 30, footprint: [2, 2], height: 300, shapes: 24, socket: 'sign-mount',
    titles: ['Bicycle repair stand', 'Rain shelter kiosk', 'Ticket booth', 'Garden supply counter',
      'Print fair booth', 'Information pavilion', 'Tailor counter', 'Tea garden kiosk',
      'Tool exchange booth', 'Street workshop'],
  },
];

function makeItem(number, title, tier, points, footprint, max_height, max_shapes, name, position) {
  const item_id = slotId(number);
  const slot_path = `props/${item_id}.json`;
  const dimensions = footprint.map(n => n * 200).join(' by ');
  const brief = [
    `${tier}. Build one original ${title.toLowerCase()} for the street shelf.`,
    `Fit it within ${dimensions} cm, centred on x = z = 0, and ${max_height} cm high. Use at most ${max_shapes} palette shapes.`,
    `Put the upward-facing ${name} at [${position.join(', ')}] cm, strictly inside an exposed box top. Start there and work down to the ground.`,
    number < 14
      ? 'Start with a foot and upright. Give the cap a contrasting colour and leave its top clear.'
      : number < 24
        ? 'Try a counter with two grounded legs and an offset mount. Give one end a different silhouette.'
        : 'Try a four-legged stand with room underneath, a gable at one end, and a clear sign mount on the other.',
    `Read docs/FORMAT.md. Add only ${slot_path}, run node tools/desk-check/local.mjs ${slot_path}, and title the pull request ${item_id}.`,
  ].join(' ');
  const acceptance = `One UTF-8 prop at ${slot_path}, no more than 32768 bytes. Fit ${dimensions} cm and ${max_height} cm high, with 1 to ${max_shapes} shapes. Every primitive is palette-matched, grounded through positive-area box-top contact or on the ground, and clear of other interiors. The ${name} at [${position.join(', ')}] cm has an exposed box top. The shape fingerprint differs from all merged props. The local check prints ACCEPTED.`;
  return {
    item_id, title, brief, acceptance, slot_path, check_kind: points === 1 ? 'auto' : 'creator', points, depends_on: [],
    spec: { footprint, max_height, max_shapes, attachment: { name, position } },
  };
}

export function items() {
  const result = seeds.map(([title, footprint, height, shapes, name, position], i) =>
    makeItem(i + 1, title, 'Founding prop', 1, footprint, height, shapes, name, position));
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
  const writingWitnesses = process.argv.includes('--witnesses');
  const out = new URL(writingWitnesses ? '../../witnesses/' : '../../desk/items/', import.meta.url);
  let witnessFor;
  if (writingWitnesses) {
    const designs = new URL('designs.mjs', out);
    if (!existsSync(designs)) {
      console.error('The optional proof designs are available only in the local witnesses folder.');
      process.exitCode = 1;
      return;
    }
    ({ witnessFor } = await import(designs));
  }
  mkdirSync(out, { recursive: true });
  for (const item of items()) {
    if (writingWitnesses && item.points === 1) continue;
    const data = writingWitnesses ? witnessFor(item) : item;
    writeFileSync(new URL(`${item.item_id}.json`, out), `${JSON.stringify(data, null, 2)}\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

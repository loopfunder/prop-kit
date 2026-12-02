// These checked-in editions are keyed by the accepted artwork, not just a reusable slot.
// Dates and GitHub identities come from the commits that added these particular files.
import {tiers} from './catalogue.js';

const editions = new Map([
  ['b72e0fe59af893a2db6d9479245e0532fbb23e1a3bad5d6300d6a3c58929acf2', {"addedAt": 1796145907000, "early": true, "github": "msanchezgrice"}], // k001
  ['1de9e47edc8b3941958e9fbf8619ae9048f0b24df9160aa90f909e02db805b9f', {"addedAt": 1796145907000, "early": true, "github": "msanchezgrice"}], // k002
  ['492b2497bbb75c684e98f94c0ef4ae94ab861a325248df76747abf2b7e39c192', {"addedAt": 1796145907000, "early": true, "github": "msanchezgrice"}], // k003
  ['a72e6c3f36b02477898133ece16185053ac3f30561094b0a2af56cf6c88c9141', {"addedAt": 1796161970000}], // k015
  ['6a8efbbb6ac5f7636d37656c0be57dc9b39eccfc59d809e0e7bb481cd1367c6e', {"addedAt": 1796162848000, "github": "msanchezgrice"}], // k018
  ['6fecc1a609141bfe30e4375cfe4b5ac4b08f8dad1725830de528d85941761a45', {"addedAt": 1796163253000, "github": "msanchezgrice"}], // k019
  ['c0ab189e31df0350f770ad8e92a687c9766ebcae388f4fc7721b2f3123517e64', {"addedAt": 1796163332000, "github": "msanchezgrice"}], // k021
  ['4b88e9f0da83a23d478372e7374f6192dce2aa5de0d29fbfb507c547ee66e063', {"addedAt": 1796162123000}], // k022
  ['4abbbb16cd97ba1c879113156b06160498532268e525997356970c03fd4fcd63', {"addedAt": 1796162342000}], // k025
  ['e75f7cac48a2639c7a37864e9138b93261880074702bc0ac575d2918fa421643', {"addedAt": 1796161142000, "github": "msanchezgrice"}], // k028
  ['81f8dfae89a61ca811b96706a627771d2eba5b6a59519c4d7d97e7082ca9736f', {"addedAt": 1796163158000, "laterOnShelf": true, "github": "msanchezgrice"}], // k030
  ['0a3393195e8fe0ee5c04f5247adb2c894a7b5cee0dcd968f4c20db0ce9870692', {"addedAt": 1796162803000, "laterOnShelf": true, "github": "msanchezgrice"}], // k032
]);

export async function editionFor(piece) {
  if (!globalThis.crypto?.subtle) return undefined;
  const bytes = new TextEncoder().encode(JSON.stringify(piece));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return editions.get(Array.from(hash, byte => byte.toString(16).padStart(2,'0')).join(''));
}

const rank = piece => tiers.indexOf(piece.tier) === -1 ? tiers.length : tiers.indexOf(piece.tier);
export function shelfOrder(pieces, acceptanceDate) {
  const when = piece => acceptanceDate(piece.id) || piece.edition?.addedAt || 0;
  return [...pieces].sort((a,b) =>
    Number(!!a.edition?.early) - Number(!!b.edition?.early) ||
    rank(a) - rank(b) ||
    Number(!!a.edition?.laterOnShelf) - Number(!!b.edition?.laterOnShelf) ||
    when(b) - when(a) || a.id.localeCompare(b.id));
}

export function makerProfile(model) {
  const author = model.author;
  if (typeof author !== 'string' || author === 'unknown' ||
      !/^~?[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(author)) return null;
  if (author.startsWith('~')) return {name:author, href:'https://loopfunder.com/help-build/prop-kit/by/'+author};
  if (model.edition?.github === author) return {name:'@'+author, href:'https://github.com/'+author};
  return {name:author, href:null};
}

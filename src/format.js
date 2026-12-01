// Shared data constants for the registry, check and renderer.
export const CELL_CM = 200;
export const MAX_BYTES = 32768;
export const MAX_SHAPES = 24;
export const SLOT_COUNT = 33;
export const SLOT_ID = /^k(?:00[1-9]|0[12][0-9]|03[0-3])$/;
export const slotId = n => `k${String(n).padStart(3, '0')}`;
export const PALETTE = Object.freeze({
  ink: '#263b3b', pine: '#45675a', teal: '#317d79', rust: '#b96546',
  ochre: '#dca44e', cream: '#e6d2aa', plum: '#725362', stone: '#909b91',
});
export const TURNS = Object.freeze([0, 90, 180, 270]);
export const TRIANGLES = Object.freeze({ box: 12, prism: 8 });

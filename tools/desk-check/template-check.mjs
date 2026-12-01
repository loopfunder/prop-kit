// The local runner and CI use the same base-item and merged-prop checks.
import { checkSlot, verdict } from './prop.mjs';

export async function runTemplateCheck({ text, itemId, root }) {
  return verdict(itemId, checkSlot(text, itemId, { root }));
}

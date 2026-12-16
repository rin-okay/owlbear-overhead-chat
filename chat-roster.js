import { isPublicToken } from "./rules.js?v=4.8.20";
import { isOfferTarget } from "./roll-offers.js?v=4.8.20";

// The SDK can send fresh objects for the entire scene after a single move.
// Compare the fields that actually drive the two name lists and avatar picker.
export function createRoster() {
  let entries = new Map();
  let offers = [], combat = [];
  function update(items) {
    let count = 0, changed = false;
    for (const item of items) {
      if (!isPublicToken(item)) continue;
      count++;
      const old = entries.get(item.id);
      if (!old || old.name !== item.name || old.locked !== item.locked || old.offer !== isOfferTarget(item)) {
        changed = true;
        break;
      }
    }
    if (!changed && entries.size === count) return false;
    entries = new Map();
    const all = new Set(), eligible = new Set();
    for (const item of items) {
      if (!isPublicToken(item)) continue;
      const offer = isOfferTarget(item);
      entries.set(item.id, { name: item.name, locked: item.locked, offer });
      const name = item.name?.trim();
      if (!name) continue;
      all.add(name);
      if (offer) eligible.add(name);
    }
    const sort = names => [...names].sort((a, b) => a.localeCompare(b));
    offers = sort(eligible);
    combat = sort(all);
    return true;
  }
  return { update, get offers() { return offers; }, get combat() { return combat; } };
}

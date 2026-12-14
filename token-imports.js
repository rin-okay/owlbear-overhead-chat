import { CUSTOM_ID } from "./combat-catalog.js?v=4.7.23";
import { readChronicleToken } from "./chronicle-source.js?v=4.7.23";
import { tokenProfile } from "./token-profile.js?v=4.7.23";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const own = (object, id) => Object.hasOwn(object ?? {}, id);

export function splitTokenCombat(room, before, next, token) {
  const local = { ...tokenProfile(token).combatDefinitions };
  let catalog = room.catalog;
  for (const id of new Set([...Object.keys(before ?? {}), ...Object.keys(next ?? {})])) {
    const definition = next?.[id];
    if (same(before?.[id], definition)) continue;
    const owner = readChronicleToken(definition?.chronicleToken);
    if (own(local, id) || CUSTOM_ID.test(id) && owner?.id === token.id) {
      if (definition) local[id] = definition;
      else delete local[id];
    } else {
      if (catalog === room.catalog) catalog = { ...catalog };
      if (definition) catalog[id] = definition;
      else delete catalog[id];
    }
  }
  return { catalog, combatDefinitions: local };
}

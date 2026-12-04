import { cleanGenericAction, GENERIC_ID, genericActions } from "./generic-actions.js?v=4.3.12";
import { fillQuickbar, updateTokenProfile } from "./token-profile.js?v=4.3.16";

export async function writeGenericActions(obr, tokenId, changes, { allowDelete = true, ...options } = {}) {
  if (!Array.isArray(changes) || changes.length > 100) throw Error("Choose up to 100 actions.");
  const validated = changes.map(change => {
    if (!Array.isArray(change) || typeof change[0] !== "string" || !GENERIC_ID.test(change[0])) {
      throw Error("Invalid generic action.");
    }
    const [id, action] = change;
    if (action === null && !allowDelete) throw Error("Only the host can delete another token’s generic actions.");
    return [id, action === null ? null : cleanGenericAction(action)];
  });
  return updateTokenProfile(obr, tokenId, options, profile => {
    const actions = genericActions(profile.genericActions);
    const newSlots = [];
    const deleted = new Set();
    for (const [id, action] of validated) {
      if (action) {
        if (!actions[id]) newSlots.push({ kind: "generic", action: id });
        actions[id] = action;
      } else {
        delete actions[id];
        deleted.add(id);
      }
    }
    if (Object.keys(actions).length > 100) throw Error("This token already has 100 generic actions.");
    const quickbar = profile.quickbar?.map(slot => slot?.kind === "generic" && deleted.has(slot.action) ? null : slot);
    return { ...profile, genericActions: actions, quickbar: fillQuickbar(quickbar, newSlots) ?? [] };
  });
}

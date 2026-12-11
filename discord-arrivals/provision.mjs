import { ARRIVAL, avatarTokenId, character, point, smokeFields } from "./model.mjs?v=0.1.12";
import { linkedToken } from "./links.mjs?v=0.1.12";

export async function planToken({ room, player, profile, config, items, party, link }) {
  if (!config?.enabled || !point(config.spawn)) throw Error("The GM needs to enable arrivals and set a spawn point.");
  if (link && link.profile !== profile.profile) throw Error("This Owlbear player is already linked to a different Discord profile.");
  const linked = linkedToken(items, link, player);
  if (linked) {
    return { id: linked.id, existing: linked, managed: true, needsVision: linked.metadata?.[ARRIVAL]?.needsVision === true };
  }
  const id = await avatarTokenId(room, profile.profile);
  if (link && link.tokenId !== id) {
    throw Error("Your GM-linked token isn’t available in this scene. Ask the GM to check Player Links.");
  }
  const existing = items.find((item) => item.id === id);
  if (existing) {
    if (!character(existing) || existing.metadata?.[ARRIVAL]?.profile !== profile.profile) {
      throw Error("The GM needs to resolve a token ID conflict.");
    }
    if (existing.createdUserId !== player && party.some((other) => other.id === existing.createdUserId)) {
      throw Error("This Discord account already has a token controlled by a connected player.");
    }
    return { id, existing, needsVision: existing.metadata[ARRIVAL].needsVision === true };
  }
  let vision = {};
  if (config.vision === "smoke-template") {
    const template = items.find((item) => item.id === config.templateId && character(item));
    vision = smokeFields(template);
  }
  const needsVision = config.vision === "smoke-manual" ||
    (config.vision === "smoke-template" && !Object.keys(vision).length);
  return { id, needsVision, metadata: { ...vision, [ARRIVAL]: { profile:profile.profile, needsVision } } };
}

import { ARRIVAL, LINK_PREFIX, avatarTokenId, character, linkKey } from "./model.mjs?v=0.1.11";

const validId = value => typeof value === "string" && value.length > 0 && value.length <= 128;
const validLink = value => validId(value?.profile) && validId(value?.tokenId);

export function savedLinks(room) {
  return Object.entries(room ?? {}).flatMap(([key, link]) => {
    if (!key.startsWith(LINK_PREFIX) || !validLink(link)) return [];
    const playerId = key.slice(LINK_PREFIX.length);
    return validId(playerId) ? [{ playerId, link }] : [];
  });
}

export function sameLink(left, right) {
  return left?.profile === right?.profile && left?.tokenId === right?.tokenId;
}

export function canLinkToken(token, playerId, profile) {
  const arrival = token?.metadata?.[ARRIVAL];
  return character(token) && token.createdUserId === playerId && (!arrival || arrival.profile === profile);
}

export function linkedToken(items, link, playerId) {
  if (!validLink(link)) return;
  return items.find(item => item.id === link.tokenId && canLinkToken(item, playerId, link.profile));
}

export async function updatePlayerLink(obr, { playerId, tokenId, expected, current }) {
  if (!validId(playerId) || (tokenId !== null && !validId(tokenId))) throw Error("Choose a player and character token.");
  if (await obr.player.getRole() !== "GM") throw Error("Only the GM can manage player links.");
  const key = linkKey(playerId);
  let next;
  if (tokenId !== null) {
    if (!current() || !await obr.scene.isReady()) throw Error("Open the scene with the replacement token.");
    const [token] = await obr.scene.items.getItems([tokenId]);
    const profile = expected?.profile ?? token?.metadata?.[ARRIVAL]?.profile;
    if (!validId(profile) || !canLinkToken(token, playerId, profile)) {
      throw Error("Choose a character that belongs to this player and matches their Discord link.");
    }
    if (!expected && tokenId !== await avatarTokenId(obr.room.id, profile)) {
      throw Error("Choose an original token created by Discord Arrivals.");
    }
    next = { ...expected, profile, tokenId };
  }
  const [room, role] = await Promise.all([obr.room.getMetadata(), obr.player.getRole()]);
  if (role !== "GM" || !current()) throw Error("The room, scene, or your GM access changed. Try again.");
  if (!sameLink(room[key], expected)) throw Error("This player link changed. Review the current link and try again.");
  if (next && savedLinks(room).some(({ playerId: otherId, link }) =>
    otherId !== playerId && (link.tokenId === tokenId || link.profile === next.profile))) {
    throw Error("That token or Discord profile is already linked to another player.");
  }
  if (sameLink(room[key], next)) return;
  await obr.room.setMetadata({ [key]: next });
}

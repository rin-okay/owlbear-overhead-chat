export function chronicleTokenTag(token, source) {
  return readChronicleToken({ id: token.id, name: token.name?.trim().slice(0, 80) || "Unnamed token", source });
}

export function readChronicleToken(tag) {
  if (typeof tag?.id !== "string" || !tag.id || tag.id.length > 128 ||
      typeof tag.name !== "string" || !tag.name || tag.name.length > 80) return;
  return { id: tag.id, name: tag.name, ...(["Forge!", "Clash!"].includes(tag.source) ? { source: tag.source } : {}) };
}

export function matchesGrantFilters(tag, tokenId, assigned, { showOtherImports, assignedOnly }) {
  return (!tag || showOtherImports || tag.id === tokenId) && (!assignedOnly || assigned);
}

export function chronicleTokenLabel(tag, findToken) {
  return tag ? (tag.source ?? "Chronicle") + " · " + (findToken(tag.id)?.name || tag.name) : "";
}

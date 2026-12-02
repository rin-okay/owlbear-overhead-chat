export function chronicleTokenTag(token) {
  return readChronicleToken({ id: token.id, name: token.name?.trim().slice(0, 80) || "Unnamed token" });
}

export function readChronicleToken(tag) {
  if (typeof tag?.id !== "string" || !tag.id || tag.id.length > 128 ||
      typeof tag.name !== "string" || !tag.name || tag.name.length > 80) return;
  return { id: tag.id, name: tag.name };
}

export function matchesGrantFilters(tag, tokenId, assigned, { showOtherImports, assignedOnly }) {
  return (!tag || showOtherImports || tag.id === tokenId) && (!assignedOnly || assigned);
}

export function chronicleTokenLabel(tag, findToken) {
  return tag ? "Chronicle · " + (findToken(tag.id)?.name || tag.name) : "";
}

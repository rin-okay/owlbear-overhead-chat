export const TOKEN_STYLES = ["top-down", "side-facing", "face"];
export const DEFAULT_TOKEN_STYLE = "side-facing";

export function tokenStyleFromMirrors(x, y) {
  return y ? "top-down" : x ? "side-facing" : "face";
}

const key = (obr, name) => JSON.stringify([name, obr.room.id, obr.player.id]);
export const tokenStyleKey = obr => key(obr, "chat.overhead.token-style");

export function previousTokenStyle(obr, storage) {
  const x = storage.getItem(key(obr, "chat.overhead.auto-mirror-token"));
  const y = storage.getItem(key(obr, "chat.overhead.auto-mirror-token-y"));
  if (x === "on" || x === "off" || y === "on" || y === "off") return tokenStyleFromMirrors(x !== "off", y === "on");
}

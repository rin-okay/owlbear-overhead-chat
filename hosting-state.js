export const HOSTING = "chat.overhead.hosting.v1";
export const LEASE_MS = 25000;
const id = (value) => typeof value === "string" && value.length > 0 && value.length <= 128;

export function hostingRecord(metadata) {
  const state = metadata?.[HOSTING];
  if (!state || ![state.primary, state.host, state.connection, state.term].every(id) ||
      !Number.isFinite(state.expires) || typeof state.ready !== "boolean") return null;
  return state;
}

export function gmConnections(players) {
  return players.filter(({ role }) => role === "GM")
    .sort((a, b) => a.id.localeCompare(b.id) || a.connectionId.localeCompare(b.connectionId));
}

export function connectedHost(state, players, now = Date.now()) {
  const gms = gmConnections(players);
  if (!state) return gms[0];
  if (!state.ready || state.expires <= now) return undefined;
  return gms.find(player => player.id === state.host && player.connectionId === state.connection);
}

export function claimAvailable(state, now = Date.now()) {
  return !state || state.expires <= now;
}

export async function readHosting(obr) {
  return hostingRecord(await obr.room.getMetadata());
}

import { isPublicToken } from "./rules.js?v=4.2.15";

const FORGE = "com.battle-system.forge/";
export const COMBAT_APPLICATIONS = "chat.overhead.combat-applied.v1";
const changesByToken = new WeakMap();

export function forgeHpKey(roomMetadata) {
  const bid = roomMetadata?.[FORGE + "hpcurrbid"];
  if (bid == null || bid === "") return FORGE + "Z005";
  if (typeof bid !== "string" || !/^[\w-]{1,32}$/.test(bid.trim())) return;
  return FORGE + bid.trim();
}

function currentValue(raw) {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw.current : raw;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim()) && Number.isFinite(Number(value))) return Number(value);
}

export function hasForgeHp(token, key) {
  return Boolean(key && Number.isFinite(currentValue(token?.metadata?.[key])));
}

function damageReceipt(token, entryId, type) {
  const application = token?.metadata?.[COMBAT_APPLICATIONS]?.[entryId];
  const stored = type ? application?.byType?.[type] : application;
  const amount = typeof stored === "number" ? stored : stored?.amount;
  if (!Number.isSafeInteger(amount)) return;
  const key = stored?.hpKey;
  const hpKey = typeof key === "string" && key.startsWith(FORGE) && /^[\w-]{1,32}$/.test(key.slice(FORGE.length))
    ? key : undefined;
  return { amount, hpKey };
}

export function appliedCombatDamage(token, entryId, type) {
  return damageReceipt(token, entryId, type)?.amount;
}

export function applyForgeDamage(obr, tokenId, entryId, amount, current, type) {
  if (!Number.isSafeInteger(amount)) throw Error("Enter a whole number for damage or healing.");
  return queueDamageChange(obr, tokenId, () => changeDamage(obr, tokenId, entryId, current, amount, type));
}

export function undoForgeDamage(obr, tokenId, entryId, current, type) {
  return queueDamageChange(obr, tokenId, () => changeDamage(obr, tokenId, entryId, current, undefined, type));
}

function queueDamageChange(obr, tokenId, change) {
  let pending = changesByToken.get(obr);
  if (!pending) {
    pending = new Map();
    changesByToken.set(obr, pending);
  }
  const next = (pending.get(tokenId) ?? Promise.resolve()).then(change, change);
  pending.set(tokenId, next);
  const clear = () => { if (pending.get(tokenId) === next) pending.delete(tokenId); };
  void next.then(clear, clear);
  return next;
}

async function changeDamage(obr, tokenId, entryId, current, amount, type) {
  const undo = amount === undefined;
  const [role, room, ready] = await Promise.all([
    obr.player.getRole(), obr.room.getMetadata(), obr.scene.isReady(),
  ]);
  if (role !== "GM") throw Error("Only the GM can change damage.");
  if (!ready || !current()) throw Error("This combat entry belongs to another scene.");
  let found = false;
  let applied;
  await obr.scene.items.updateItems([tokenId], ([token]) => {
    if (!current() || !isPublicToken(token)) throw Error("This target is unavailable.");
    found = true;
    const receipts = { ...token.metadata[COMBAT_APPLICATIONS] };
    if (!undo && (type ? damageReceipt(token, entryId) : receipts[entryId]?.byType)) {
      throw Error("Undo the existing damage application before changing how it is applied.");
    }
    const receipt = damageReceipt(token, entryId, type);
    if (undo && !receipt) return;
    if (!undo && receipt) {
      applied = receipt.amount;
      return;
    }
    const hpKey = receipt?.hpKey ?? forgeHpKey(room);
    if (!hasForgeHp(token, hpKey)) throw Error("Set current HP for this token in Forge! first.");
    const raw = token.metadata[hpKey];
    const delta = undo ? receipt.amount : -amount;
    const hp = currentValue(raw) + delta;
    if (!Number.isFinite(hp) || Math.abs(hp) > Number.MAX_SAFE_INTEGER) throw Error("That damage amount is too large.");
    if (typeof raw === "object") {
      token.metadata[hpKey] = { ...raw, current: typeof raw.current === "string" ? String(hp) : hp };
    } else {
      token.metadata[hpKey] = typeof raw === "string" ? String(hp) : hp;
    }

    const result = { amount, hpKey };
    const byType = type ? { ...receipts[entryId]?.byType } : undefined;
    if (byType) {
      if (undo) delete byType[type];
      else byType[type] = result;
    }
    delete receipts[entryId];
    const application = byType ? (Object.keys(byType).length ? { byType } : undefined) : (undo ? undefined : result);
    if (application) receipts[entryId] = application;
    token.metadata[COMBAT_APPLICATIONS] = Object.fromEntries(Object.entries(receipts).slice(-200));
    if (!undo) applied = amount;
  });
  if (!found) throw Error("This target is unavailable.");
  return applied;
}

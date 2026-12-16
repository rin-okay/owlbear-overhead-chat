import { isPublicToken } from "./rules.js?v=4.8.13";

import { TOKEN_STATS } from "./stats.js?v=4.8.13";
import { activeConditions } from "./conditions.js?v=4.8.13";
import { sendConditionOffer } from "./roll-offers.js?v=4.8.13";
export const LAST_HIT = "chat.overhead.last-hit";
export const COMBAT_APPLICATIONS = "chat.overhead.hp-receipts.v2";
const changesByToken = new WeakMap();

export function health(token) {
  const { currentHP, maxHP, tempHP } = token?.metadata?.[TOKEN_STATS]?.details ?? {};
  return { hp: currentHP ?? maxHP, max: maxHP, temp: tempHP ?? 0 };
}

export function setHealth(token, hp, temp, max, previous) {
  const data = token.metadata[TOKEN_STATS] ?? {};
  const details = { ...data.details, currentHP: hp, tempHP: temp };
  if (max != null) details.maxHP = max;
  token.metadata[TOKEN_STATS] = { ...data, details };
  if (previous > hp) token.metadata[LAST_HIT] = { hp, previous };
  else delete token.metadata[LAST_HIT];
}

function damageReceipt(token, entryId, type) {
  const application = token?.metadata?.[COMBAT_APPLICATIONS]?.[entryId];
  const stored = type ? application?.byType?.[type] : application;
  const amount = stored?.amount;
  if (!Number.isSafeInteger(amount)) return;
  return stored;
}

export function appliedCombatDamage(token, entryId, type) {
  return damageReceipt(token, entryId, type)?.amount;
}

export function applyCombatDamage(obr, tokenId, entryId, amount, current, type) {
  if (!Number.isSafeInteger(amount)) throw Error("Enter a whole number for damage or healing.");
  return queueDamageChange(obr, tokenId, () => changeDamage(obr, tokenId, entryId, current, amount, type));
}

export function undoCombatDamage(obr, tokenId, entryId, current, type) {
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
  const [role, ready] = await Promise.all([
    obr.player.getRole(), obr.scene.isReady(),
  ]);
  if (role !== "GM") throw Error("Only the GM can change damage.");
  if (!ready || !current()) throw Error("This combat entry belongs to another scene.");
  let found = false;
  let applied, concentration;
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
    const { hp, temp, max } = health(token);
    if (!Number.isSafeInteger(hp)) throw Error("Set HP in token stats first.");
    const absorbed = undo ? -receipt.absorbed : Math.min(Math.max(amount, 0), temp);
    const next = undo ? hp + receipt.loss : hp - amount + absorbed;
    const value = Math.max(0, Math.min(next, max ?? Infinity));
    if (!Number.isSafeInteger(value)) throw Error("Invalid HP.");
    setHealth(token, value, temp - absorbed, max, undo ? undefined : hp);
    const result = { amount, absorbed, loss: hp - value };
    const byType = type ? { ...receipts[entryId]?.byType } : undefined;
    if (byType) {
      if (undo) delete byType[type];
      else byType[type] = result;
    }
    delete receipts[entryId];
    const application = byType ? (Object.keys(byType).length ? { byType } : undefined) : (undo ? undefined : result);
    if (application) receipts[entryId] = application;
    token.metadata[COMBAT_APPLICATIONS] = Object.fromEntries(Object.entries(receipts).slice(-200));
    if (!undo) {
      applied = amount;
      const cast = amount > 0 && value > 0 && activeConditions(token).find(entry => entry.id === "concentrating" && entry.castId);
      if (cast) concentration = { token, castId: cast.castId };
    }
  });
  if (!found) throw Error("This target is unavailable.");
  if (concentration && current()) await sendConditionOffer(obr, concentration.token, "save", "con", {
    purpose: "concentration-save", castId: concentration.castId, dc: Math.max(10, Math.floor(amount / 2)),
  }).catch(console.warn);
  return applied;
}

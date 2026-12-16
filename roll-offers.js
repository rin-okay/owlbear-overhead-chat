import { isPublicToken, PLAYER_CHARACTER_MARKER } from "./rules.js?v=4.8.13";
import { ABILITIES, checkLabel, isCheck, SKILL_ABILITIES } from "./stats.js?v=4.8.13";
import { activeConditions } from "./conditions.js?v=4.8.13";

export const ROLL_OFFER = "chat.overhead.roll-offer.v1";
export const CANCEL_ROLL_OFFER = ROLL_OFFER + "/cancel";
export function sendConditionOffer(obr, token, kind, key, effect, requestId = crypto.randomUUID()) {
  const privateOffer = !token.visible;
  return obr.broadcast.sendMessage(ROLL_OFFER, { requestId, tokenId: token.id, kind, key, effect, privateOffer },
    { destination: privateOffer ? "LOCAL" : "ALL" });
}

export function conditionOfferDetails(effect, token, caster, kind, key) {
  const active = activeConditions(token);
  if (effect?.purpose === "repeat-save") {
    const entry = active.find(entry => entry.instance === effect.instance);
    const repeat = entry?.definition.repeatSave;
    if (repeat && kind === "save" && key === repeat.ability) {
      return { purpose: effect.purpose, instance: entry.instance, dc: repeat.dc, name: entry.definition.name };
    }
  } else if (effect?.purpose === "concentration-save") {
    const cast = active.find(entry => entry.id === "concentrating" && entry.castId === effect.castId);
    if (cast && kind === "save" && key === "con" && Number.isSafeInteger(effect.dc) && effect.dc >= 10) {
      return { purpose: effect.purpose, castId: cast.castId, instance: cast.instance, dc: effect.dc, name: "Concentration" };
    }
  } else if (["entangle-save", "entangle-escape"].includes(effect?.purpose)) {
    const cast = activeConditions(caster).find(entry => entry.id === "concentrating" && entry.castId === effect.castId &&
      entry.zone?.targets?.includes(token.id) && !entry.zone.escaped?.includes(token.id));
    if (!cast || key !== "str") return;
    const instance = `entangle:${cast.castId}:${token.id}`;
    const escape = effect.purpose === "entangle-escape";
    const applied = active.some(entry => entry.instance === instance);
    if (kind === (escape ? "check" : "save") && (!escape || applied)) {
      return { purpose: effect.purpose, instance, castId: cast.castId, casterId: caster.id,
        casterName: caster.name || "Character", spellName: cast.spellName || "entangle", level: cast.level ?? 1,
        dc: cast.dc, name: "Entangle", applied };
    }
  }
}
export const isRollOfferCommand = text => /^\/o(?:\s|$)/i.test(text);
const order = ["perception", "persuasion"];
const options = [...new Set([...order, ...[...Object.values(ABILITIES), ...Object.keys(SKILL_ABILITIES)].sort()])]
  .flatMap(name => Object.values(ABILITIES).includes(name) ? [name + " save", name + " check"] : [name]);
options.push("initiative");
const rolls = new Map([
  ["initiative", { kind: "check", key: "initiative" }],
  ...Object.entries(ABILITIES).flatMap(([key, name]) => [key, name].flatMap(alias =>
    ["save", "check"].map(kind => [alias + " " + kind, { kind, key }]))),
  ...Object.keys(SKILL_ABILITIES).flatMap(key => [key, key + " check"].map(alias => [alias, { kind: "check", key }])),
].sort(([a], [b]) => b.length - a.length));

export function isOfferTarget(token) {
  const marker = token?.metadata?.[PLAYER_CHARACTER_MARKER];
  return isPublicToken(token) && !token.locked && Boolean(marker?.id) && marker.kind !== "npc";
}

export function validOfferedRoll(kind, key) {
  return typeof key === "string" && (kind === "save" ? Object.hasOwn(ABILITIES, key) : kind === "check" && isCheck(key));
}

export function offerLabel(kind, key) {
  return kind === "save" ? ABILITIES[key] + " save" : checkLabel(key);
}

function offerDraft(text) {
  const match = /^\/o([ \t]+)([^\r\n]*)$/i.exec(text);
  if (!match) return;
  const content = match[2];
  const standard = content.toLowerCase();
  for (const [name, roll] of rolls) {
    if (standard.startsWith(name) && /^[ \t]/.test(standard.slice(name.length))) {
      const separator = /^[ \t]+/.exec(content.slice(name.length))[0];
      const start = match[0].slice(0, 2 + match[1].length + name.length + separator.length);
      return { roll, start, recipient: text.slice(start.length) };
    }
  }
  return { query: standard, start: text.slice(0, 2 + match[1].length) };
}

export function parseRollOffer(text) {
  const draft = offerDraft(text);
  if (draft?.roll && draft.recipient.trim()) return { ...draft.roll, recipient: draft.recipient.trim() };
}

export function rollOfferRecipient(text) {
  const draft = offerDraft(text);
  return draft?.roll ? draft : undefined;
}

export function rollOfferCompletions(text, names) {
  const draft = offerDraft(text);
  if (!draft) return [];
  if (draft.roll) {
    const prefix = draft.recipient.toLowerCase();
    return names.filter(name => name.toLowerCase().startsWith(prefix))
      .map(name => draft.start + name);
  }
  const ability = Object.hasOwn(ABILITIES, draft.query) ? ABILITIES[draft.query] : undefined;
  const matches = options.filter(name => name.startsWith(ability ? ability + " " : draft.query));
  return matches.map(name => draft.start + name + (matches.length === 1 ? " " : ""));
}

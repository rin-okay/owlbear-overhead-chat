import { isPublicToken, PLAYER_CHARACTER_MARKER } from "./rules.js?v=4.7.13";
import { ABILITIES, checkLabel, isCheck, SKILL_ABILITIES } from "./stats.js?v=4.7.13";

export const ROLL_OFFER = "chat.overhead.roll-offer.v1";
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

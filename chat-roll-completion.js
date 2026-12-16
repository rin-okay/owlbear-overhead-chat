import { DICE_DUEL_COMMAND } from "./knucklebones.js?v=4.8.28";
import { gmCombatCompletions, isGMCombatCommand } from "./gm-combat-commands.js?v=4.8.28";
import { isRollOfferCommand, rollOfferCompletions, rollOfferRecipient } from "./roll-offers.js?v=4.8.28";
import { ABILITIES, isCheck, SKILL_ABILITIES } from "./stats.js?v=4.8.28";

const abilitiesByName = new Map(Object.entries(ABILITIES).map(([key, name]) => [name, key]));
const abilityRollNames = name => [name + " save", name + " check"];
const rollNames = [...new Set([
  "perception", "persuasion", "initiative", ...[...abilitiesByName.keys(), ...Object.keys(SKILL_ABILITIES)].sort(),
])].flatMap(name => abilitiesByName.has(name) ? abilityRollNames(name) : [name]);
const rollDraft = /^\/r(?:[^\S\n]+([^\r\n]*))?$/i;
const example = "1d20";

function rollQuery(text) {
  return rollDraft.exec(text)?.[1]?.trim().toLowerCase();
}

function abilityKey(name) {
  return abilitiesByName.get(name) ?? (Object.hasOwn(ABILITIES, name) ? name : undefined);
}

export function namedChatSave(text) {
  const query = rollQuery(text);
  if (query?.endsWith(" save")) return abilityKey(query.slice(0, -5));
}

export function namedChatCheck(text) {
  const query = rollQuery(text);
  if (query?.endsWith(" check")) return abilityKey(query.slice(0, -6));
  return abilityKey(query) ?? (isCheck(query) ? query : undefined);
}

export function chatRollCompletions(text) {
  const match = rollDraft.exec(text);
  if (!match) return [];
  const query = (match[1] ?? "").toLowerCase();
  if (query === example) return [];
  if (example.startsWith(query)) {
    return [text + (match[1] === undefined ? " " : "") + example.slice(query.length)];
  }
  const ability = abilityKey(query);
  const names = ability ? abilityRollNames(ABILITIES[ability]) : rollNames;
  return names.filter(name => name.startsWith(query) && name !== query)
    .map(name => text + name.slice(query.length));
}

export function setupChatRollCompletion(input, preview, offerNames = () => undefined, combatNames = () => undefined, profiles = () => [], duelNames = () => []) {
  const [prefix, suffix] = preview.children;
  let focused = false;
  let dismissed = false;
  let cycle;
  const available = () => focused && !input.disabled && !input.readOnly &&
    input.selectionStart === input.value.length && input.selectionEnd === input.value.length;

  const duelRecipient = value => {
    const match = /^(\/diceduel[ \t]+)([^\r\n]*)$/i.exec(value);
    return match && { start: match[1], recipient: match[2] };
  };

  function completions(value) {
    if (/^\/d/i.test(value) && DICE_DUEL_COMMAND.startsWith(value.toLowerCase())) return [DICE_DUEL_COMMAND + " "];
    const duel = duelRecipient(value);
    if (duel) {
      const query = duel.recipient.toLowerCase();
      return duelNames().filter(name => name.toLowerCase().startsWith(query)).map(name => duel.start + name);
    }
    if (/^\/(?:s|n|p|re|t)/i.test(value) && combatNames()) {
      return ["/start combat", "/stop combat", "/next", "/prev", "/reset combat", "/reset initiative", "/talklist", ...profiles().map(name => "/start combat " + name)]
        .filter(name => name.length > value.length && name.toLowerCase().startsWith(value.toLowerCase()));
    }
    if (isGMCombatCommand(value)) {
      const names = combatNames();
      return names ? gmCombatCompletions(value, names) : [];
    }
    if (!isRollOfferCommand(value)) return chatRollCompletions(value);
    const names = offerNames();
    return names ? rollOfferCompletions(value, names) : [];
  }

  function refresh() {
    const value = input.value;
    if (cycle?.value !== value || !available()) cycle = undefined;
    const next = available() && !dismissed && !cycle ? completions(value)[0] : undefined;
    preview.hidden = !next || next.length <= value.length || !next.toLowerCase().startsWith(value.toLowerCase());
    if (preview.hidden) return;
    prefix.textContent = value;
    suffix.textContent = next.slice(value.length);
    preview.scrollTop = input.scrollTop;
  }

  input.addEventListener("focus", () => { focused = true; dismissed = false; refresh(); });
  input.addEventListener("blur", () => { focused = false; refresh(); });
  input.addEventListener("input", () => { cycle = undefined; dismissed = false; refresh(); });
  for (const event of ["click", "keyup", "select", "scroll"]) input.addEventListener(event, refresh);
  input.addEventListener("keydown", event => {
    if (!available() || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
        event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === "Escape") {
      dismissed = true;
      cycle = undefined;
      refresh();
      return;
    }
    if (event.key !== "Tab" || dismissed) return;
    if (cycle?.value !== input.value) cycle = undefined;
    const duel = duelRecipient(input.value);
    const recipient = duel || rollOfferRecipient(input.value);
    if (recipient) {
      const names = duel ? duelNames() : offerNames();
      if (!names?.length) return;
      const value = input.value;
      const name = recipient.recipient.toLowerCase();
      const exact = names.find(candidate => candidate.toLowerCase() === name);
      const query = cycle?.recipientQuery ?? (exact ? "" : name);
      const candidates = names.filter(candidate => candidate.toLowerCase().startsWith(query));
      if (!candidates.length || candidates.length === 1 && recipient.start + candidates[0] === value) return;
      event.preventDefault();
      if (event.repeat) return;
      const index = exact === undefined ? -1 : candidates.indexOf(exact);
      const next = recipient.start + candidates[(index + 1) % candidates.length];
      input.value = next;
      input.setSelectionRange(next.length, next.length);
      cycle = { recipientQuery: query, value: next };
      refresh();
      return;
    }
    const choices = cycle?.choices ?? completions(input.value);
    if (!choices.length || choices.length === 1 && choices[0] === input.value) return;
    event.preventDefault();
    if (event.repeat) return;
    const index = ((cycle?.index ?? -1) + 1) % choices.length;
    const value = choices[index];
    input.value = value;
    input.setSelectionRange(value.length, value.length);
    cycle = choices.length > 1 ? { choices, index, value } : undefined;
    refresh();
  });
  return refresh;
}

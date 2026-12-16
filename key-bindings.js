import { tokenProfile } from "./token-profile.js?v=4.8.23";
import { GENERIC_ID, genericActions } from "./generic-actions.js?v=4.8.23";
import { conditionCatalog } from "./conditions.js?v=4.8.23";
import { CUSTOM_ID } from "./combat-catalog.js?v=4.8.23";
import { DEFAULT_WEAPON, RANGED_WEAPONS, SKILLS, WEAPONS, aimsAtLocation, syncClientSkills } from "./skills.js?v=4.8.23";

const SHIFT = 1;
const CTRL = 2;
const ALT = 4;
const META = 8;
export const MODIFIERS = [[SHIFT, "Shift"], [CTRL, "Ctrl"], [ALT, "Alt"], [META, "Meta"]];
const chord = (code, modifiers = 0) => ({ code, modifiers });
export const modifierMask = (event) => (event.shiftKey ? SHIFT : 0) | (event.ctrlKey ? CTRL : 0) |
  (event.altKey ? ALT : 0) | (event.metaKey ? META : 0);

// ANSI key widths and offsets use quarter-key units.
function row(keys, y, start = 0, fixed = false) {
  let x = start;
  return keys.split(" ").map((token) => {
    const [code, width = "4", height = "1"] = token.split(":");
    const key = { code, x, y, width: Number(width), height: Number(height), fixed };
    x += key.width;
    return key;
  });
}

export const KEYBOARD_KEYS = [
  ...row("Escape", 1),
  ...row("F1 F2 F3 F4", 1, 8, true),
  ...row("F5 F6 F7 F8", 1, 26, true),
  ...row("F9 F10 F11 F12", 1, 44, true),
  ...row("PrintScreen ScrollLock Pause", 1, 61, true),

  ...row("Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace:8", 3),
  ...row("Tab:6 KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash:6", 4),
  ...row("CapsLock:7 KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter:9", 5),
  ...row("ShiftLeft:9", 6, 0, true),
  ...row("KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period", 6, 9),
  ...row("Slash", 6, 45, true),
  ...row("ShiftRight:11", 6, 49, true),
  ...row("ControlLeft:5 MetaLeft:5 AltLeft:5", 7, 0, true),
  ...row("Space:25", 7, 15),
  ...row("AltRight:5 MetaRight:5 ContextMenu:5 ControlRight:5", 7, 40, true),

  ...row("Insert Home PageUp", 3, 61),
  ...row("Delete End PageDown", 4, 61),
  ...row("ArrowUp", 6, 65),
  ...row("ArrowLeft ArrowDown ArrowRight", 7, 61),

  ...row("NumLock NumpadDivide NumpadMultiply NumpadSubtract", 3, 74),
  ...row("Numpad7 Numpad8 Numpad9 NumpadAdd:4:2", 4, 74),
  ...row("Numpad4 Numpad5 Numpad6", 5, 74),
  ...row("Numpad1 Numpad2 Numpad3 NumpadEnter:4:2", 6, 74),
  ...row("Numpad0:8 NumpadDecimal", 7, 74),
].sort((left, right) => left.y - right.y || left.x - right.x);

export const INTERNATIONAL_KEYS = ["IntlBackslash", "IntlRo", "IntlYen"];

const printed = {
  Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\",
  Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", IntlBackslash: "<>",
  IntlRo: "ろ", IntlYen: "¥", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
  NumpadAdd: "+", NumpadSubtract: "-", NumpadMultiply: "*", NumpadDivide: "/", NumpadDecimal: ".",
  Escape: "Esc", Backspace: "Backspace", CapsLock: "Caps Lock", PageUp: "PgUp", PageDown: "PgDn",
  ShiftLeft: "Shift", ShiftRight: "Shift", ControlLeft: "Ctrl", ControlRight: "Ctrl",
  MetaLeft: "Meta", MetaRight: "Meta", AltLeft: "Alt", AltRight: "AltGr", ContextMenu: "Menu",
  NumpadEnter: "Enter", NumLock: "Num Lock", PrintScreen: "PrtSc", ScrollLock: "Scroll",
};
// Presets contain unshifted legends for physical positions that differ from US QWERTY.
const azerty = {
  Backquote: "²", KeyQ: "a", KeyW: "z", KeyA: "q", KeyZ: "w", Semicolon: "m", KeyM: ",",
  Digit1: "&", Digit2: "é", Digit3: '"', Digit4: "'", Digit5: "(", Digit7: "è", Digit9: "ç", Digit0: "à",
  Minus: ")", BracketLeft: "^", BracketRight: "$", Quote: "ù", Comma: ";", Period: ":", IntlBackslash: "<",
};
export const KEYBOARD_LAYOUTS = {
  auto: "Auto",
  us: "US QWERTY",
  fr: "French AZERTY (legacy)",
  be: "Belgian AZERTY",
  dk: "Danish",
};
const presetLabels = {
  us: {},
  fr: { ...azerty, Digit6: "-", Digit8: "_", Equal: "=", Backslash: "*", Slash: "!" },
  be: { ...azerty, Digit6: "§", Digit8: "!", Equal: "-", Backslash: "µ", Slash: "=" },
  dk: {
    Backquote: "½", Minus: "+", Equal: "´", BracketLeft: "å", BracketRight: "¨", Semicolon: "æ",
    Quote: "ø", Backslash: "'", Slash: "-", IntlBackslash: "<", NumpadDecimal: ",",
  },
};
const printableCore = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => "Key" + letter)
  .concat([..."0123456789"].map((digit) => "Digit" + digit));
const completeLayout = (map) => printableCore.every((code) => typeof map?.[code] === "string" && map[code].length > 0);
const codeSet = new Set([...KEYBOARD_KEYS.filter((key) => !key.fixed).map((key) => key.code), ...INTERNATIONAL_KEYS]);
const keyCodes = new Map([
  ...[...codeSet].filter((code) => !code.startsWith("Numpad") && !code.startsWith("Intl"))
    .map((code) => [code.replace(/^(Key|Digit)/, "").toLowerCase(), code]),
  ...Object.entries(printed).filter(([code]) => !code.startsWith("Numpad") && !code.startsWith("Intl"))
    .map(([code, label]) => [label.toLowerCase(), code]),
  [" ", "Space"],
]);
const plain = (code) => printed[code] ?? code.replace(/^(Key|Digit|Numpad)/, "");

const commands = [];
function add(id, label, code, props = {}) {
  commands.push({ id, label, defaultKey: code ? chord(code) : null, ...props });
}
const room = { group: "Other" };
add("generic-panel", "Toggle Generic Actions Panel", null, room);
add("hotbar-toggle", "Show / hide hotbar", "Equal", room);
add("hotbar-mode", "Show / hide quickbar", "Minus", room);
add("keyboard", "Open keyboard settings", null, room);
add("move-mode", "Toggle move mode", null, room);
add("combat-log", "Open combat log", null, room);
add("gm-speech", "GM • toggle speaking as GM", null, room);
add("turn-next", "GM • next turn", "Tab", room);
add("turn-prev", "GM • previous turn", null, { ...room, defaultKey: chord("Tab", SHIFT) });
add("turn-panel", "Toggle initiative", null, room);
add("turn-center", "Center active combatant", null, room);
add("roll-next", "Roll next pending dice", "KeyV", room);
add("saving-throw", "Saves and checks", null, room);

add("look-mode", "Toggle look mode", null, { group: "Other" });

for (const [dir, label, letter, arrow, offset] of [
  ["up", "up", "KeyW", "ArrowUp", [0, -1]], ["left", "left", "KeyA", "ArrowLeft", [-1, 0]],
  ["down", "down", "KeyS", "ArrowDown", [0, 1]], ["right", "right", "KeyD", "ArrowRight", [1, 0]],
]) {
  add("move-" + dir, "Move / aim " + label, letter, { group: "Other", offset });
  add("arrow-" + dir, "Move " + label + " (alternate)", null, { group: "Other", offset, alternate: true });
  add("camera-" + dir, "Pan camera " + label, arrow, { group: "Other", cameraOffset: offset });
  add("alt-camera-" + dir, "Pan camera " + label + " (Alt + movement)", null, {
    group: "Other", cameraOffset: offset, base: "move-" + dir, modifiers: ALT,
  });
  const half = offset.map((value) => value / 2);
  add("half-" + dir, "Half-step " + label, null, { group: "Other", offset: half, half: true, base: "move-" + dir, modifiers: SHIFT });
  add("half-arrow-" + dir, "Half-step " + label + " (alternate)", null, {
    group: "Other", offset: half, half: true, base: "arrow-" + dir, modifiers: SHIFT,
  });
}
add("rotate-left", "Turn left 15°", "KeyQ", { group: "Other", rotation: -15 });
add("rotate-right", "Turn right 15°", "KeyE", { group: "Other", rotation: 15 });
add("comma-turn", "Turn left 15° (alternate)", "Comma", { group: "Other", rotation: -15 });
add("period-turn", "Turn right 15° (alternate)", "Period", { group: "Other", rotation: 15 });
add("quarter-left", "Turn left 45° in Directional or 90° in Forward", null, { group: "Other", rotation: -90, base: "rotate-left", modifiers: SHIFT });
add("quarter-right", "Turn right 45° in Directional or 90° in Forward", null, { group: "Other", rotation: 90, base: "rotate-right", modifiers: SHIFT });
add("mirror", "Flip avatar", "KeyR", { group: "Other", mirror: true });
add("target", "Open / clear targeting", "KeyZ", { group: "Other" });
add("interact", "Interact", "KeyX", room);
add("confirm", "Confirm aim / return to chat", "Space", { group: "Other" });
add("cancel", "Cancel / exit move mode", "Escape", { group: "Other" });
add("send", "Send chat / exit move mode", "Enter", { group: "Other" });
add("save-options", "Open combat save options", null, { group: "Other", base: "arrow-down", fallbackBase: "camera-down", modifiers: ALT });
for (const digit of "1234567890") {
  add("slot-" + digit, "Quickbar " + digit + " / choice " + digit, "Digit" + digit, { group: "Other", digit });
  add("aim-slot-" + digit, "Aim quickbar spell " + digit, null, {
    group: "Other", digit, aim: true, base: "slot-" + digit, modifiers: CTRL,
  });
  add("upcast-slot-" + digit, "Aim and upcast quickbar spell " + digit, null, {
    group: "Other", digit, aim: true, upcast: true, base: "slot-" + digit, modifiers: CTRL | SHIFT,
  });
}
const skillKeyDefaults = { sleep: "Backslash", ranged: "KeyC" };
for (const [id, skill] of Object.entries(SKILLS)) {
  const base = "skill-" + id;
  const group = id === "spear" || id === "ranged" ? "Attacks" : Number.isInteger(skill.spellLevel) ? "Spells" : "Other";
  add(base, skill.name, skillKeyDefaults[id] ?? keyCodes.get(skill.key), { group, skill: id });
  if (skill.upcast) add("upcast-" + id, "Upcast " + skill.name, null, {
    group, skill: id, upcast: true, base, modifiers: SHIFT,
  });
  if (Number.isInteger(skill.spellLevel) && aimsAtLocation(id)) {
    add("aim-" + id, "Aim " + skill.name, null, {
      group, skill: id, aim: true, base, modifiers: CTRL,
    });
    if (skill.upcast) add("aim-upcast-" + id, "Aim and upcast " + skill.name, null, {
      group, skill: id, aim: true, upcast: true, base, modifiers: CTRL | SHIFT,
    });
  }
}

const baseConditions = conditionCatalog();
const conditionActions = new Map();
const weaponActions = new Map();

export function weaponActionId(kind, weapon) {
  return kind + ":" + weapon;
}

function validWeaponAction(id) {
  const [kind, weapon, ...rest] = id.split(":");
  const stock = kind === "weapon" ? WEAPONS : kind === "ranged-weapon" ? RANGED_WEAPONS : undefined;
  return !rest.length && stock && weapon !== DEFAULT_WEAPON && (Object.hasOwn(stock, weapon) || CUSTOM_ID.test(weapon));
}

export function weaponLabelStorageKey(obr) {
  return JSON.stringify(["chat.overhead.keyboard.weapon-labels.v1", obr.room.id, obr.player.id]);
}

function recordedWeaponActions(obr) {
  const key = weaponLabelStorageKey(obr);
  let raw;
  try { raw = localStorage.getItem(key); } catch { /* Keep labels in memory. */ }
  const previous = weaponActions.get(key);
  if (previous && previous.raw === raw) return previous;
  const labels = new Map(previous?.labels);
  try {
    for (const [id, label] of Object.entries(JSON.parse(raw) ?? {})) {
      if (validWeaponAction(id) && typeof label === "string" && label.length > 0 && label.length <= 80) labels.set(id, label);
    }
  } catch { /* Ignore an unreadable cache. */ }
  const result = { raw, labels };
  weaponActions.set(key, result);
  return result;
}

export function syncWeaponActions(obr, weapons, rangedWeapons, labels = {}) {
  const saved = recordedWeaponActions(obr);
  let changed = false;
  for (const [kind, ids] of [["weapon", weapons], ["ranged-weapon", rangedWeapons]]) {
    const stock = kind === "weapon" ? WEAPONS : RANGED_WEAPONS;
    for (const weapon of ids) {
      const id = weaponActionId(kind, weapon);
      if (!validWeaponAction(id)) continue;
      const name = labels[weapon] || saved.labels.get(id) || stock[weapon];
      if (typeof name !== "string" || name.length > 80 || saved.labels.get(id) === name) continue;
      saved.labels.set(id, name);
      changed = true;
    }
  }
  if (!changed) return;
  try {
    const raw = JSON.stringify(Object.fromEntries(saved.labels));
    localStorage.setItem(weaponLabelStorageKey(obr), raw);
    saved.raw = raw;
  } catch { /* The current avatar can still use the weapon names. */ }
}

for (const [id, definition] of Object.entries(baseConditions)) {
  add("effect-" + id, definition.name, null, { group: "Buffs", condition: id });
}

export function syncConditionActions(obr, catalog) {
  const conditions = Object.entries(catalog).map(([id, definition]) => [id, definition.name]);
  const signature = JSON.stringify(conditions);
  if (conditionActions.get(obr.room.id)?.signature === signature) return false;
  conditionActions.set(obr.room.id, { conditions, signature });
  return true;
}

export const KEY_ACTIONS = Object.fromEntries(commands.map((action) => [action.id, action]));
const builtInCommands = [...commands];
let customGeneration;
function refreshCustomActions(obr, token) {
  const { conditions, signature } = conditionActions.get(obr.room?.id) ?? {};
  const profile = tokenProfile(token);
  const tokenEffects = Object.entries(profile.conditionDefinitions ?? {}).map(([id, effect]) => [id, effect.name]);
  const generic = Object.entries(genericActions(profile.genericActions)).map(([id, action]) => [id, action.name]);
  const weapons = [...recordedWeaponActions(obr).labels];
  const generation = JSON.stringify([syncClientSkills(obr), signature, weapons, tokenEffects, generic]);
  if (generation === customGeneration) return generation;
  customGeneration = generation;
  for (const action of commands.slice(builtInCommands.length)) delete KEY_ACTIONS[action.id];
  const customActions = Object.entries(SKILLS).flatMap(([id, skill]) => skill.custom ? [
    { id: "skill-" + id, label: skill.name, defaultKey: null, group: Number.isInteger(skill.spellLevel) ? "Spells" : skill.damageRows?.length || skill.uses !== "none" ? "Attacks" : "Other", skill: id },
    { id: "aim-" + id, label: "Aim " + skill.name, base: "skill-" + id, modifiers: CTRL,
      group: Number.isInteger(skill.spellLevel) ? "Spells" : skill.damageRows?.length || skill.uses !== "none" ? "Attacks" : "Other", skill: id, aim: true },
  ] : []);
  for (const command of builtInCommands) {
    if (command.condition) command.label = conditions?.find(([id]) => id === command.condition)?.[1] ?? baseConditions[command.condition].name;
  }
  for (const [id, label] of new Map([...(conditions ?? []), ...tokenEffects])) {
    if (!Object.hasOwn(baseConditions, id)) customActions.push({
      id: "effect-" + id, label, defaultKey: null, group: "Buffs", condition: id,
    });
  }
  for (const [id, label] of generic) customActions.push({ id, label, defaultKey: null, group: "Other", generic: id });
  for (const [id, name] of weapons) {
    const [kind, weapon] = id.split(":");
    const melee = kind === "weapon";
    customActions.push({ id, label: name + (melee ? " (melee)" : " (ranged)"), defaultKey: null,
      group: "Attacks", skill: melee ? "spear" : "ranged", weapon });
  }
  commands.splice(0, commands.length, ...builtInCommands, ...customActions);
  for (const action of customActions) KEY_ACTIONS[action.id] = action;
  return generation;
}
export const FIXED_KEYS = [
  ["F1", "Chat"], ["F2", "Move token"], ["F3", "Saves and checks"], ["F4", "Generic Actions"],
  ["F5", "Token Library"], ["F6", "Camera follow"], ["F8", "GM Assign"], ["F10", "Keyboard settings"], ["Slash", "Begin chat command"],
];

export function editableTarget(target) {
  return Boolean(target?.closest?.(
    "input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset]), textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]",
  ));
}

export function keyIdentity(event) {
  return event.code && event.code !== "Unidentified"
    ? event.code : keyCodes.get(event.key?.toLowerCase());
}

export function eventChord(event) {
  if (event.key === "/" || event.isComposing || event.keyCode === 229 || event.getModifierState?.("AltGraph")) return;
  const code = keyIdentity(event);
  if (!codeSet.has(code)) return;
  return chord(code, modifierMask(event));
}

function signature(binding) {
  return binding && binding.code + ":" + binding.modifiers;
}

function isBaseBinding(binding) {
  return binding === null || codeSet.has(binding?.code) && binding.modifiers === 0;
}

function baseOverrides(overrides) {
  return Object.fromEntries(Object.entries(overrides ?? {}).filter(([id, binding]) =>
    (Object.hasOwn(KEY_ACTIONS, id) && !KEY_ACTIONS[id].base ||
      id.startsWith("skill-") && CUSTOM_ID.test(id.slice(6)) || GENERIC_ID.test(id) || validWeaponAction(id) || /^effect-condition-[a-z0-9-]{1,70}$/.test(id)) && isBaseBinding(binding)));
}

export function resolveBindings(overrides = {}, unassignedSpells = new Set()) {
  const bindings = {};
  const occupied = new Set();
  function place(id, binding) {
    const key = signature(binding);
    bindings[id] = !key || occupied.has(key) ? null : binding;
    if (bindings[id]) occupied.add(key);
  }
  for (const action of commands) {
    if (!action.base && Object.hasOwn(overrides, action.id) && isBaseBinding(overrides[action.id])) place(action.id, overrides[action.id]);
  }
  for (const action of commands) {
    if (!Object.hasOwn(bindings, action.id) && !action.base) place(action.id, unassignedSpells.has(action.skill) ? null : action.defaultKey);
  }
  for (const action of commands) {
    if (Object.hasOwn(bindings, action.id)) continue;
    const base = bindings[action.base] ?? bindings[action.fallbackBase];
    place(action.id, base ? chord(base.code, action.modifiers) : null);
  }
  return bindings;
}

export function assignBinding(overrides, id, next, unassignedSpells) {
  if (!Object.hasOwn(KEY_ACTIONS, id) || KEY_ACTIONS[id].base || !isBaseBinding(next)) return overrides;
  const old = resolveBindings(overrides, unassignedSpells);
  const key = signature(next);
  const replaced = key && Object.keys(old).find((other) => other !== id && signature(old[other]) === key);
  return { ...baseOverrides(overrides), ...(replaced ? { [replaced]: null } : {}), [id]: next };
}

export function actionForEvent(bindings, event) {
  return actionForChord(bindings, eventChord(event));
}

export function actionForChord(bindings, pressed) {
  const key = signature(pressed);
  if (!key) return;
  const id = Object.keys(bindings).find((name) => signature(bindings[name]) === key);
  return KEY_ACTIONS[id];
}

export function keyLabel(code, layout = {}) {
  return layout[code]?.toUpperCase() || plain(code);
}

export function bindingLabel(binding, layout) {
  if (!binding) return "unassigned";
  return [...MODIFIERS.filter(([bit]) => binding.modifiers & bit).map(([, label]) => label),
    (binding.code.startsWith("Numpad") ? "Num " : "") + keyLabel(binding.code, layout)].join("+");
}

export function bindingStorageKey(obr) {
  return JSON.stringify(["chat.overhead.keyboard.v1", obr.room.id, obr.player.id]);
}

export function automaticSkillHotkeys(token) {
  const grants = tokenProfile(token).grants;
  if (!Array.isArray(grants?.autoHotkeySkills)) return [];
  const granted = new Set([grants.spells, grants.skills].filter(Array.isArray).flat());
  return grants.autoHotkeySkills.filter(id => granted.has(id));
}

function assignAutomaticSkillHotkeys(overrides, token) {
  const targets = automaticSkillHotkeys(token).map(id => KEY_ACTIONS["skill-" + id])
    .filter(action => action && !Object.hasOwn(overrides, action.id));
  if (!targets.length) return overrides;
  const bindings = resolveBindings(overrides, unassignedSpellDefaults(token));
  const assignedKeys = [...Object.values(bindings), ...Object.values(overrides)];
  const used = new Set(assignedKeys.filter(binding => binding?.modifiers === 0).map(binding => binding.code));
  const defaults = new Set(commands.map(action => action.defaultKey?.code));
  const spare = [...new Set("XCVMTYABCDEFGHIJKLMNOPQRSTUVWXYZ")].map(letter => "Key" + letter)
    .filter(code => !defaults.has(code) && !used.has(code));
  const assigned = {};
  for (const { id, defaultKey } of targets) {
    const preferred = defaultKey?.code;
    const code = bindings[id]?.code ?? (preferred && !used.has(preferred) ? preferred : spare.shift());
    if (!code) continue;
    assigned[id] = chord(code);
    used.add(code);
  }
  return Object.keys(assigned).length ? { ...overrides, ...assigned } : overrides;
}

export function readKeyboard(obr, token) {
  refreshCustomActions(obr, token);
  let saved;
  try { saved = JSON.parse(localStorage.getItem(bindingStorageKey(obr))); } catch {}
  const layoutMode = Object.hasOwn(KEYBOARD_LAYOUTS, saved?.layoutMode) ? saved.layoutMode : "auto";
  const detectedLayout = completeLayout(saved?.detectedLayout) ? saved.detectedLayout : null;
  const overrides = baseOverrides(saved?.overrides);
  const settings = {
    overrides: assignAutomaticSkillHotkeys(overrides, token), layoutMode, detectedLayout,
    layout: layoutMode === "auto" ? detectedLayout ?? presetLabels.us : presetLabels[layoutMode],
  };
  if (settings.overrides !== overrides) {
    try { storeKeyboard(obr, settings); } catch { /* The shortcut is still available for this session. */ }
  }
  return settings;
}

function storeKeyboard(obr, { overrides, layoutMode, detectedLayout }) {
  localStorage.setItem(bindingStorageKey(obr), JSON.stringify({ overrides, layoutMode, detectedLayout }));
}

export function writeKeyboard(obr, { overrides }) {
  storeKeyboard(obr, { ...readKeyboard(obr), overrides: baseOverrides(overrides) });
}

export function setKeyboardLayout(obr, layoutMode) {
  if (!Object.hasOwn(KEYBOARD_LAYOUTS, layoutMode)) return;
  storeKeyboard(obr, { ...readKeyboard(obr), layoutMode });
}

export async function browserLayout(keyboard = globalThis.navigator?.keyboard) {
  try {
    const map = await keyboard?.getLayoutMap();
    return Object.fromEntries([...map ?? []].filter(([code, key]) => codeSet.has(code) && typeof key === "string" && key.length > 0 && key.length < 8));
  } catch {
    return {};
  }
}

export async function syncKeyboardLayout(obr, keyboard) {
  if (readKeyboard(obr).layoutMode !== "auto") return false;
  const map = await browserLayout(keyboard);
  if (!completeLayout(map)) return false;
  const settings = readKeyboard(obr);
  if (settings.layoutMode !== "auto") return false;
  const keys = Object.keys(map);
  if (keys.length === Object.keys(settings.detectedLayout ?? {}).length &&
      keys.every((code) => settings.detectedLayout[code] === map[code])) return true;
  try {
    storeKeyboard(obr, { ...settings, detectedLayout: map });
    return true;
  } catch { return false; }
}

const profiles = new Map();
export function unassignedSpellDefaults(token) {
  const parameters = tokenProfile(token).grants?.spellParameters;
  return new Set(Object.entries(parameters ?? {}).filter(([, grant]) => grant?.unassignedByDefault === true).map(([id]) => id));
}

export function keyboardProfile(obr, token) {
  const key = bindingStorageKey(obr);
  const unassignedSpells = unassignedSpellDefaults(token);
  const skills = JSON.stringify([refreshCustomActions(obr, token), [...unassignedSpells].sort(), automaticSkillHotkeys(token)]);
  let raw;
  try { raw = localStorage.getItem(key); } catch {}
  let profile = profiles.get(key);
  if (!profile || profile.raw !== raw || profile.skills !== skills) {
    const settings = readKeyboard(obr, token);
    profile = { raw, skills, ...settings, unassignedSpells, bindings: resolveBindings(settings.overrides, unassignedSpells) };
    profiles.set(key, profile);
  }
  return profile;
}

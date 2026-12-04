import { KEYBOARD_KEYS, INTERNATIONAL_KEYS } from "./key-bindings.js?v=4.2.14";

export const MIN_HOTBAR_SLOTS = 8;
export const MAX_HOTBAR_SLOTS = 15;
export const DEFAULT_BAR_SLOTS = 10;

const KEYS = new Set([...KEYBOARD_KEYS.map(({ code }) => code), ...INTERNATIONAL_KEYS]);
const validIndex = index => Number.isInteger(index) && index >= 0 && index < MAX_HOTBAR_SLOTS;

export function hotbarSlotKeysStorageKey(obr) {
  return JSON.stringify(["chat.overhead.hotbar.v1", obr.room.id, obr.player.id, "slot-keys"]);
}

function cleanChord(chord) {
  if (KEYS.has(chord?.code) && Number.isInteger(chord.modifiers) && chord.modifiers >= 0 && chord.modifiers <= 15) {
    return { code: chord.code, modifiers: chord.modifiers };
  }
}

export function cleanHotbarSlotKeys(value) {
  // A number references an automatic slot. Null is an explicitly empty slot.
  if (Array.isArray(value?.entries) && value.entries.length >= MIN_HOTBAR_SLOTS) {
    return { entries: value.entries.slice(0, MAX_HOTBAR_SLOTS).map(entry =>
      validIndex(entry) ? entry : cleanChord(entry) ?? null) };
  }
  return Object.fromEntries(Object.entries(value ?? {}).flatMap(([index, chord]) => {
    const clean = cleanChord(chord);
    return String(Number(index)) === index && validIndex(Number(index)) && clean ? [[index, clean]] : [];
  }));
}

function readLayout(obr) {
  try { return cleanHotbarSlotKeys(JSON.parse(localStorage.getItem(hotbarSlotKeysStorageKey(obr)))); } catch { return {}; }
}

function saveLayout(obr, value) {
  localStorage.setItem(hotbarSlotKeysStorageKey(obr), JSON.stringify(value));
}

export function savedHotbarSize(obr) {
  return readLayout(obr).entries?.length;
}

export function hotbarSlotLayout(obr, defaultSize) {
  const { entries, ...overrides } = readLayout(obr);
  if (entries) return entries;
  const length = Math.min(MAX_HOTBAR_SLOTS,
    Math.max(DEFAULT_BAR_SLOTS, defaultSize, 1 + Math.max(-1, ...Object.keys(overrides).map(Number))));
  return Array.from({ length }, (_, index) => overrides[index] ?? index);
}

export function setHotbarSlotKey(obr, index, chord) {
  const clean = cleanChord(chord);
  if (!validIndex(index) || !clean) return;
  const value = readLayout(obr);
  if (value.entries) {
    if (index >= value.entries.length) return;
    value.entries[index] = clean;
  } else value[index] = clean;
  saveLayout(obr, value);
}

export function resizeHotbarSlotLayout(obr, defaultSize, removeIndex) {
  const entries = hotbarSlotLayout(obr, defaultSize);
  if (removeIndex === undefined) {
    if (entries.length === MAX_HOTBAR_SLOTS) return;
    entries.push(null);
  } else {
    if (!validIndex(removeIndex) || removeIndex < MIN_HOTBAR_SLOTS || removeIndex >= entries.length) return;
    entries.splice(removeIndex, 1);
  }
  saveLayout(obr, { entries });
}

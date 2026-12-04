import { AVATAR, canSpeak } from "./rules.js?v=4.2.15";
import { abilityCheckAdjustment, conditionAdjustment, d20Notation, CONDITION_MODES, formatConditionDice } from "./conditions.js?v=4.2.22";
import { ABILITIES, SKILL_ABILITIES, abilitySaveModifier, checkLabel, checkModifier, isCheck, readTokenStats, signedBonus } from "./stats.js?v=4.2.22";

export function savingThrowNotation(token, ability, mode) {
  if (!Object.hasOwn(ABILITIES, ability) || !CONDITION_MODES.includes(mode)) throw Error("Choose a valid saving throw.");
  return d20Notation(abilitySaveModifier(readTokenStats(token), ability), conditionAdjustment(token, "save", ability, mode));
}

export function checkNotation(token, key, mode = "normal", requiresSight = false) {
  if (!isCheck(key) || !CONDITION_MODES.includes(mode)) throw Error("Choose a valid check.");
  const adjustment = abilityCheckAdjustment(token, requiresSight);
  if (adjustment.failed) throw Error("This check automatically fails because it requires sight.");
  if (mode !== "normal") adjustment.mode = mode;
  return d20Notation(checkModifier(readTokenStats(token), key), adjustment);
}

export function rollChoices(token) {
  const stats = readTokenStats(token);
  const checks = abilityCheckAdjustment(token);
  const choice = (kind, key, label, ability, base, { flat, dice, mode }) => ({
    kind, key, label, ability, bonus: signedBonus(base + flat) + formatConditionDice(dice), mode,
  });
  return [
    ...Object.entries(ABILITIES).map(([key, name]) =>
      choice("save", key, name + " save", key, abilitySaveModifier(stats, key), conditionAdjustment(token, "save", key))),
    ...[...Object.keys(ABILITIES), ...Object.keys(SKILL_ABILITIES)].map(key =>
      choice("check", key, checkLabel(key), SKILL_ABILITIES[key] ?? key, checkModifier(stats, key), checks)),
  ];
}

export function matchingRollChoices(choices, query) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return choices.filter(({ label, ability, kind }) => {
    const search = label + " " + ability + " " + ABILITIES[ability] + (kind === "save" ? " saving throw" : "");
    return words.every(word => search.includes(word));
  });
}

export async function savingThrowCharacter(obr, savedAvatarId, requestedTokenId) {
  if (!await obr.scene.isReady()) return {};
  const [metadata, role, permissions] = await Promise.all([
    obr.player.getMetadata(), obr.player.getRole(), obr.room.getPermissions(),
  ]);
  const actor = { role, id: obr.player.id };
  async function eligibleToken(id) {
    if (!id) return;
    const [token] = await obr.scene.items.getItems([id]);
    if (canSpeak(actor, token, permissions)) return token;
  }
  if (requestedTokenId) return { role, token: await eligibleToken(requestedTokenId) };
  const avatarId = metadata[AVATAR]?.tokenId ?? savedAvatarId;
  const avatar = await eligibleToken(avatarId);
  if (avatar) return { role, token: avatar };

  const selection = await obr.player.getSelection().catch(() => undefined);
  const selectedId = selection?.length === 1 ? selection[0] : undefined;
  const token = selectedId === avatarId ? undefined : await eligibleToken(selectedId);
  return { role, token };
}

export function bindSaveOptions(button, menu, roll, { available = () => true, arrowDown = true } = {}) {
  const open = event => {
    event.preventDefault();
    event.stopPropagation();
    if (!available()) return;
    for (const option of menu.querySelectorAll("[data-mode]")) {
      option.onclick = () => {
        menu.hidePopover();
        button.focus({ preventScroll: true });
        void roll(option.dataset.mode);
      };
    }
    if (!menu.matches(":popover-open")) menu.showPopover();
    const { left, bottom, top } = button.getBoundingClientRect();
    menu.style.left = Math.max(4, Math.min(left, window.innerWidth - menu.offsetWidth - 4)) + "px";
    menu.style.top = (bottom + menu.offsetHeight + 4 <= window.innerHeight
      ? bottom + 4 : Math.max(4, top - menu.offsetHeight - 4)) + "px";
    menu.firstElementChild.focus({ preventScroll: true });
  };
  button.addEventListener("contextmenu", open);
  button.addEventListener("keydown", event => {
    if (event.key === "ContextMenu" || event.key === "F10" && event.shiftKey || arrowDown && event.key === "ArrowDown") open(event);
  });
}

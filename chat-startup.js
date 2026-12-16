import { ABOVE_FOG, COMBINE_COMBAT_CHAT, HABBO_MODE, HIDE_MONSTER_ROLLS,
  REQUIRE_HIT_CONFIRM, ROLL_DAMAGE_FROM_COMBAT_LOG, hitConfirmMode } from "./rules.js?v=4.8.16";
import { COMBAT_HISTORY_SCENE, observeCombatLogPopover, openCombatLog, toggleCombatLog } from "./combat-log.js?v=4.8.16";

export function startChat(OBR, {
  startRolls, setupSettings, combatWindow, openCombatPanel, combatOpenButton, openPanelDialog,
  setupRoomSetting, configureCombinedCombat, setupHabboScale, setupClearHistory, setupCharacterButton, connectTranscript,
}, observe = observeCombatLogPopover) {
  startRolls();
  const updateFontRole = setupSettings();
  if (combatWindow) {
    void openCombatPanel().catch(console.error);
  } else {
    const updateCombatButton = observe(OBR, (isOpen) => {
      combatOpenButton.textContent = isOpen ? "Close detached combat log" : "Open detached combat log";
    });
    let combatLogToggle = Promise.resolve();
    combatOpenButton?.addEventListener("click", () => {
      combatLogToggle = combatLogToggle.then(() =>
        toggleCombatLog(OBR, () => openPanelDialog(() => openCombatLog(OBR))),
      ).catch((error) => {
        console.error("Overhead Chat could not toggle the combat log", error);
        void OBR.notification.show("Couldn’t toggle the combat log.").catch(console.error);
      }).finally(updateCombatButton);
    });
    setupRoomSetting("gm-fog-settings", ABOVE_FOG);
    setupRoomSetting("gm-combat-damage-settings", ROLL_DAMAGE_FROM_COMBAT_LOG);
    setupRoomSetting("gm-hit-confirm-settings", REQUIRE_HIT_CONFIRM, undefined, hitConfirmMode);
    setupRoomSetting("gm-combine-combat-settings", COMBINE_COMBAT_CHAT, configureCombinedCombat);
    setupRoomSetting("gm-monster-roll-settings", HIDE_MONSTER_ROLLS);
    setupRoomSetting("gm-habbo-settings", HABBO_MODE);
    setupHabboScale();
    setupClearHistory("gm-clear-chat", "clear-chat-history", "Chat history");
    setupClearHistory("gm-clear-combat", "clear-combat-history", "Combat log history", async () => {
      if (!await OBR.scene.isReady()) throw Error("Open the scene you want to clear.");
      const scene = (await OBR.scene.getMetadata())[COMBAT_HISTORY_SCENE];
      if (!scene) throw Error("Combat history is still loading. Try again.");
      return { scene };
    });
    setupCharacterButton();
  }
  connectTranscript();
  return updateFontRole;
}

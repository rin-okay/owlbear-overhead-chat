import { tokenProfile } from "./token-profile.js?v=4.8.35";
import { genericActions } from "./generic-actions.js?v=4.8.35";

export function playerActionsView(actions, tokenPanel, editorButton, setAvailable, displayActions) {
  return item => {
    if (actions.hidden || tokenPanel.hidden) return;
    const token = item && !item.locked ? item : undefined;
    editorButton.disabled = !token;
    setAvailable(Boolean(token));
    const { genericActions: definitions, genericActionOrder } = tokenProfile(token);
    displayActions(token?.id, genericActions(definitions, genericActionOrder));
  };
}

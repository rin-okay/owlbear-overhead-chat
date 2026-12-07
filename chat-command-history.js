const HISTORY_SIZE = 5;
const commandText = value => typeof value === "string" && /^\/[^/\s]/.test(value) && value.length <= 180;

export function setupChatCommandHistory(input, refresh, storageKey) {
  let recent = [];
  let navigation;

  function read() {
    try {
      const raw = sessionStorage.getItem(storageKey());
      if (raw === null) return recent;
      const stored = JSON.parse(raw);
      if (Array.isArray(stored)) recent = stored.filter(commandText).slice(0, HISTORY_SIZE);
    } catch { /* Keep history available while this panel is open. */ }
    return recent;
  }

  input.addEventListener("input", () => { navigation = undefined; });
  input.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || input.disabled || input.readOnly ||
        event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    if (navigation?.shown !== input.value) navigation = undefined;
    if (!navigation) {
      if (event.key !== "ArrowUp" || (input.value !== "" && input.value !== "/") ||
          input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length) return;
      const commands = read();
      if (!commands.length) return;
      navigation = { commands, initial: input.value, index: -1 };
    }
    event.preventDefault();
    const offset = event.key === "ArrowUp" ? 1 : -1;
    navigation.index = Math.max(-1, Math.min(navigation.commands.length - 1, navigation.index + offset));
    const value = navigation.commands[navigation.index] ?? navigation.initial;
    navigation.shown = value;
    input.value = value;
    input.setSelectionRange(value.length, value.length);
    refresh();
  });

  return draft => {
    const command = typeof draft === "string" ? draft.trim() : "";
    if (!commandText(command)) return;
    recent = [command, ...read()].slice(0, HISTORY_SIZE);
    navigation = undefined;
    try { sessionStorage.setItem(storageKey(), JSON.stringify(recent)); } catch {}
  };
}

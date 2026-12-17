import { resumeMoveWhenClosed } from "./chat-shortcut.js?v=4.9.11";
import OBR from "./obr.js";
import {
  activeConditions, applyManualConditions, changeConditionStacks, conditionCatalog, conditionTiming, conditionUsesIncrement, manualConditionChoices, mayControlConditions,
  removeActiveCondition, TOKEN_CONDITIONS,
} from "./conditions.js?v=4.9.11";
import { conditionStackControls } from "./condition-panel.js?v=4.9.11";
import { CONDITION_PICKER } from "./token-menu.js?v=4.9.11";
import { TOKEN_PROFILE } from "./token-profile.js?v=4.9.11";

OBR.onReady(() => {
  resumeMoveWhenClosed(OBR);
  const get = id => document.getElementById(id);
  const tokenId = new URLSearchParams(location.search).get("token");
  const form = get("condition-form");
  const duration = get("condition-duration");
  const feedback = get("condition-feedback");
  const choices = get("condition-choices");
  const list = get("active-conditions");
  const menu = get("active-menu");
  const remove = get("remove-condition");
  const checks = new Set();
  let token, role, catalog, permissions, menuEntry, menuOrigin;
  let busy = false;
  let revision = 0;
  let scene = 0;
  let closed = false;
  let choiceSignature, activeSignature, itemSignature;
  const permitted = () => mayControlConditions({ id: OBR.player.id, role }, token, permissions);
  const close = async () => { await OBR.modal.close(CONDITION_PICKER); closed = true; };

  function render() {
    const allowed = permitted();
    const active = allowed ? activeConditions(token) : [];
    const available = allowed ? manualConditionChoices(token, catalog) : [];
    const activeIds = new Set(active.map(({ id }) => id));
    get("condition-token").textContent = allowed ? token.name || "Character" : "Choose a character you own.";
    form.disabled = !allowed || busy;

    const nextChoices = JSON.stringify(available.map(({ id, definition }) => [id, definition.name, activeIds.has(id)]));
    if (nextChoices !== choiceSignature) {
      const selected = new Set(checks);
      checks.clear();
      choices.replaceChildren(...available.map(({ id, definition }) => {
        const label = document.createElement("label");
        label.className = "check";
        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = id;
        input.disabled = activeIds.has(id);
        input.checked = !input.disabled && selected.has(id);
        if (input.checked) checks.add(id);
        input.onchange = () => {
          if (input.checked) checks.add(id);
          else checks.delete(id);
          render();
        };
        label.append(input, definition.name);
        return label;
      }));
      choiceSignature = nextChoices;
    }
    const nextActive = JSON.stringify([busy, active.map(entry => [
      entry.instance, entry.remaining, entry.definition.name, conditionTiming(entry), entry.stacks, conditionUsesIncrement(entry.definition),
    ])]);
    if (nextActive !== activeSignature) {
      activeSignature = nextActive;
      menu.hidePopover();
      list.replaceChildren(...active.map(entry => {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "active-condition";
        button.disabled = busy;
        const remaining = document.createElement("small");
        remaining.textContent = conditionTiming(entry) === "manual" ? "Until removed" : entry.remaining + " remaining";
        button.append(entry.definition.name, remaining);
        const openMenu = event => {
          event.preventDefault();
          if (!permitted() || busy) return;
          menuEntry = entry.instance;
          menuOrigin = button;
          remove.textContent = "Remove " + entry.definition.name;
          if (!menu.matches(":popover-open")) menu.showPopover();
          const rect = button.getBoundingClientRect();
          const x = event.clientX || rect.left;
          const y = event.clientY || rect.bottom;
          menu.style.left = Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 4)) + "px";
          menu.style.top = Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 4)) + "px";
          remove.focus();
        };
        button.onclick = openMenu;
        button.oncontextmenu = openMenu;
        button.onkeydown = event => {
          if (event.key === "ContextMenu" || event.shiftKey && event.key === "F10") openMenu(event);
        };
        item.append(button);
        const stacks = conditionStackControls(entry, busy, delta => void run(
          current => changeConditionStacks(OBR, tokenId, entry.instance, delta, current)));
        if (stacks) {
          item.classList.add("stacked-condition");
          item.append(stacks);
        }
        return item;
      }));
      if (!active.length) {
        const empty = document.createElement("li");
        empty.textContent = "No active conditions.";
        list.append(empty);
      }
    }
    get("apply").disabled = get("apply-close").disabled = !checks.size || !allowed || busy;
  }

  async function run(change, after) {
    if (busy || !permitted()) return;
    const version = scene;
    const before = token;
    const current = () => version === scene && !closed;
    busy = true;
    feedback.textContent = "";
    render();
    try {
      const active = await change(current);
      if (!current()) return;
      if (before === token) {
        const metadata = { ...token.metadata, [TOKEN_CONDITIONS]: { ...token.metadata[TOKEN_CONDITIONS], active } };
        updateToken({ ...token, metadata });
      }
      await after?.();
    } catch (error) { if (current()) feedback.textContent = error.message; }
    finally { busy = false; if (!closed) render(); }
  }

  get("apply-conditions").onsubmit = event => {
    event.preventDefault();
    if (!checks.size) return;
    const selected = [...checks];
    const turns = duration.value === "" ? undefined : duration.valueAsNumber;
    void run(current => applyManualConditions(OBR, tokenId, selected, turns, current), async () => {
      checks.clear();
      duration.value = "";
      choiceSignature = undefined;
      if (event.submitter === get("apply-close")) await close();
    });
  };
  remove.onclick = () => {
    const instance = menuEntry;
    if (!instance) return;
    menu.hidePopover();
    menuEntry = undefined;
    void run(current => removeActiveCondition(OBR, tokenId, instance, current), () => {
      queueMicrotask(() => (list.querySelector("button") ?? duration).focus());
    });
  };
  get("close-conditions").onclick = () => void close().catch(error => { feedback.textContent = error.message; });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (menu.matches(":popover-open")) {
      menu.hidePopover();
      menuOrigin?.focus();
    } else get("close-conditions").click();
  });

  async function refresh() {
    const reading = ++revision;
    try {
      const [nextRole, nextPermissions, nextRoom, ready] = await Promise.all([
        OBR.player.getRole(), OBR.room.getPermissions(), OBR.room.getMetadata(), OBR.scene.isReady(),
      ]);
      const [item] = ready && tokenId ? await OBR.scene.items.getItems([tokenId]) : [];
      if (reading !== revision) return;
      [role, permissions, catalog] = [nextRole, nextPermissions, conditionCatalog(nextRoom)];
      updateToken(item);
      render();
    } catch (error) { if (reading === revision) feedback.textContent = error.message; }
  }

  function updateToken(item) {
    token = item;
    const next = JSON.stringify([item?.name, item?.createdUserId, item?.visible, item?.locked, item?.type, item?.layer,
      item?.metadata?.[TOKEN_CONDITIONS], item?.metadata?.[TOKEN_PROFILE]?.conditionDefinitions]);
    if (next === itemSignature) return false;
    itemSignature = next;
    return true;
  }

  const reload = () => void refresh();
  OBR.scene.onReadyChange(ready => {
    scene++;
    revision++;
    updateToken(undefined);
    checks.clear();
    render();
    if (ready) reload();
  });
  OBR.scene.items.onChange(items => {
    if (catalog && updateToken(items.find(item => item.id === tokenId))) render();
  });
  OBR.room.onMetadataChange(next => { catalog = conditionCatalog(next); render(); });
  OBR.room.onPermissionsChange(reload);
  OBR.player.onChange(next => { if (next.role !== role) reload(); });
  reload();
});

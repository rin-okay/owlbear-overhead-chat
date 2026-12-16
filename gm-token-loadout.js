import { conditionCatalog } from "./conditions.js?v=4.8.25";
import { gmQuickbarActions, QUICKBAR_TYPES, quickbarActionKey, quickbarActionName } from "./quickbar-actions.js?v=4.8.25";
import { BUILTIN_EMOTES } from "./emotes.js?v=4.8.25";
import { catalogEntries, grantedIds } from "./gm-combat.js?v=4.8.25";
import { DEFAULT_WEAPON } from "./skills.js?v=4.8.25";
import { setupFacingControl } from "./facing-control.js?v=4.8.25";
import { quickbarSlots, tokenEquipment, tokenProfile } from "./token-profile.js?v=4.8.25";

export function setupTokenLoadout(obr, byId, send) {
  const melee = byId("gm-melee"), ranged = byId("gm-ranged"), slot = byId("gm-quickbar-slot");
  const action = byId("gm-quickbar-action"), artwork = byId("gm-quickbar-art"), image = byId("gm-quickbar-image");
  const status = byId("gm-loadout-status");
  const controls = [melee, ranged, slot, action, artwork, image];
  let item, config, enabled, pending = false;
  const renderFacing = setupFacingControl(byId("gm-facing"), byId("gm-facing-preview"),
    value => void save("equipment", { field: "facing", value }));
  let effects = conditionCatalog();
  let availableActions = [];
  const options = (select, entries, value) => {
    select.replaceChildren(...entries.map(([id, label]) => new Option(label, id)));
    select.value = value;
  };
  options(slot, Array.from({ length: 10 }, (_, i) => [i, (i + 1) % 10]), "0");
  function render(next = item, settings = config, allowed = enabled) {
    if (next?.id !== item?.id) status.textContent = "";
    item = next;
    config = settings;
    enabled = allowed;
    for (const control of controls) control.disabled = !enabled || !item || pending;
    renderFacing(item, enabled && !pending);
    if (!item) return;
    const entries = catalogEntries(config);
    const weapons = kind => entries.filter(entry => entry.kind === kind && grantedIds(config, kind, item.id).includes(entry.id))
      .map(({ id, name }) => [id, name]);
    const equipment = tokenEquipment(item);
    options(melee, [["", "Default melee"], ...weapons("weapon")], equipment.weapon ?? "");
    options(ranged, [["", "None"], ...weapons("ranged-weapon")], equipment.rangedWeapon ?? "");
    const chosen = quickbarSlots(tokenProfile(item).quickbar)[Number(slot.value)];
    availableActions = gmQuickbarActions(config, item, effects);
    const actions = [["", "Empty"], ...availableActions.map(({ key, name, type }) => [key, QUICKBAR_TYPES[type] + " · " + name]),
      ...Object.keys(BUILTIN_EMOTES).map(id => ["emote/" + id, "Emote · " + id])];
    const key = quickbarActionKey(chosen) || (chosen?.emote?.id ? "emote/" + chosen.emote.id : chosen ? "image" : "");
    if (key && !actions.some(([id]) => id === key)) {
      actions.push([key, chosen.name || chosen.artwork?.name || quickbarActionName(chosen) || "Current action"]);
    }
    options(action, actions, key);
  }

  async function save(kind, data, chooseImage) {
    if (!item || !enabled || pending) return;
    const id = item.id;
    pending = true;
    render();
    try {
      if (chooseImage) {
        const [asset] = await obr.assets.downloadImages(false, undefined, chooseImage === "avatar" ? "CHARACTER" : undefined);
        if (!asset || item?.id !== id) return;
        data.value = chooseImage === "avatar" ? { kind: "avatar", artwork: asset } :
          { kind: "emote", emote: { image: asset.image }, name: asset.name };
      }
      await send(kind, { ...data, tokenId: id });
      if (item?.id === id) status.textContent = "Saved.";
    } catch (error) {
      if (item?.id === id) status.textContent = error.message || "Couldn’t save the loadout.";
    }
    finally { pending = false; render(); }
  }
  for (const [field, control] of [["weapon", melee], ["rangedWeapon", ranged]]) {
    control.addEventListener("change", () => void save("equipment", { field, value: control.value === DEFAULT_WEAPON ? "" : control.value }));
  }
  slot.addEventListener("change", () => render());
  action.addEventListener("change", () => {
    if (action.value === "image") return;
    const [kind, id] = action.value.split("/");
    const selection = availableActions.find(entry => entry.key === action.value);
    const value = selection?.slot ?? (kind === "emote" ? { kind, emote: { id } } : null);
    if (!value && action.value) return;
    void save("quickbar", { index: Number(slot.value), value });
  });
  artwork.addEventListener("click", () => void save("quickbar", { index: Number(slot.value) }, "avatar"));
  image.addEventListener("click", () => void save("quickbar", { index: Number(slot.value) }, "emote"));
  const updateEffects = metadata => { effects = conditionCatalog(metadata); render(); };
  obr.room.onMetadataChange(updateEffects);
  void obr.room.getMetadata().then(updateEffects).catch(console.error);
  return render;
}

import { assignPlayerProfile, deletePlayerProfile, mergePlayerRoster, parseProfileBackup, playerRosterBackup, playerRosterKey, readPlayerRoster } from "./player-profiles.js?v=3.6.27";
import { skillConnections } from "./skills.js?v=3.6.25";

export function setupPlayerRoster(obr, panel) {
  const saved = panel.querySelector("#saved-player-profile");
  const connected = panel.querySelector("#connected-player");
  const assign = panel.querySelector("#assign-player-profile");
  const exportButton = panel.querySelector("#export-player-profiles");
  const input = panel.querySelector("#player-profiles-file");
  const status = panel.querySelector("#player-profile-status");
  const details = panel.querySelector("#player-profile-details");
  const identifier = panel.querySelector("#player-profile-id");
  const accounts = panel.querySelector("#player-profile-accounts");
  const savedTime = panel.querySelector("#player-profile-time");
  const swatches = ["border", "fill", "color"].map((field) => [field, panel.querySelector("#player-profile-" + field)]);
  const remove = panel.querySelector("#delete-player-profile");
  const confirmation = panel.querySelector("#player-profile-delete-confirmation");
  const deleteMessage = panel.querySelector("#player-profile-delete-message");
  const confirm = panel.querySelector("#confirm-player-profile-delete");
  const cancel = panel.querySelector("#cancel-player-profile-delete");
  let deleteId;
  let profiles = [];
  let revision = 0;
  let authorized = false;

  function populate(select, entries, placeholder) {
    const prior = select.value;
    select.replaceChildren(new Option(placeholder, ""), ...entries.map(([label, id]) => new Option(label, id)));
    if (entries.some(([, id]) => id === prior)) select.value = prior;
  }

  function closeConfirmation() {
    deleteId = undefined;
    confirmation.hidden = true;
  }

  function selectionChanged() {
    const profile = authorized && profiles.find(({ id }) => id === saved.value);
    assign.disabled = !profile || !connected.value;
    remove.disabled = !profile;
    if (deleteId !== profile?.id) closeConfirmation();
    details.hidden = !profile;
    if (!profile) return;
    identifier.textContent = profile.id;
    accounts.textContent = profile.users.join(", ") || "Unlinked";
    savedTime.textContent = new Date(profile.updatedAt).toLocaleString();
    const appearance = profile.settings.appearance;
    for (const [field, swatch] of swatches) {
      const color = appearance[field];
      swatch.style.backgroundColor = color;
      swatch.title = color;
      swatch.setAttribute("aria-label", color);
    }
  }

  async function load() {
    const current = ++revision;
    const { self, gm, players } = await skillConnections(obr);
    if (current !== revision) return;
    authorized = self.role === "GM" && self.connectionId === gm?.connectionId;
    if (!authorized) {
      selectionChanged();
      return;
    }
    profiles = readPlayerRoster(obr);
    populate(saved, profiles.map(({ name, id }) => [name, id]), "Choose a saved profile");
    populate(connected, players.map(({ name, role, connectionId }) => {
      const label = connectionId === self.connectionId ? "You" : name || "Unnamed player";
      return [role === "GM" ? label + " (GM)" : label, connectionId];
    }), "Choose a connected player");
    exportButton.disabled = !profiles.length;
    selectionChanged();
  }

  function run(task) {
    void task().catch((error) => { status.textContent = error.message || "Couldn’t update player profiles."; });
  }

  saved.addEventListener("change", selectionChanged);
  connected.addEventListener("change", selectionChanged);
  remove.addEventListener("click", () => {
    const profile = authorized && profiles.find(({ id }) => id === saved.value);
    if (!profile) return;
    deleteId = profile.id;
    deleteMessage.textContent = 'Delete "' + profile.name + '" from this room’s roster?';
    confirmation.hidden = false;
    cancel.focus();
  });
  cancel.addEventListener("click", () => {
    closeConfirmation();
    remove.focus();
  });
  confirm.addEventListener("click", () => run(async () => {
    const id = deleteId;
    if (!id) return;
    closeConfirmation();
    const { self, gm } = await skillConnections(obr);
    if (self.role !== "GM" || self.connectionId !== gm?.connectionId) return;
    const removed = deletePlayerProfile(obr, id);
    await load();
    saved.focus();
    status.textContent = removed ? "Saved profile deleted." : "That profile is already gone.";
  }));
  assign.addEventListener("click", () => run(async () => {
    await assignPlayerProfile(obr, saved.value, connected.value);
    status.textContent = "Restore offer sent. The player can accept it or keep their settings.";
  }));
  exportButton.addEventListener("click", () => run(async () => {
    const { self, gm } = await skillConnections(obr);
    if (self.role !== "GM" || gm?.connectionId !== self.connectionId) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(playerRosterBackup(obr), null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "overhead-chat-player-profiles.json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }));
  panel.querySelector("#import-player-profiles").addEventListener("click", () => input.click());
  input.addEventListener("change", () => run(async () => {
    const file = input.files[0];
    input.value = "";
    const { self, gm } = await skillConnections(obr);
    if (!file || self.role !== "GM" || gm?.connectionId !== self.connectionId) return;
    if (file.size > 2 * 1024 * 1024) throw Error("The backup file is larger than 2 MB.");
    const converted = mergePlayerRoster(obr, parseProfileBackup(JSON.parse(await file.text())));
    await load();
    status.textContent = converted
      ? "Profiles copied to this room. Custom skill shortcuts were cleared. Offer the profiles to players to link them."
      : "Player profiles imported.";
  }));
  obr.party.onChange(() => run(load));
  let authority;
  obr.room.onMetadataChange?.(data => {
    const state = data["chat.overhead.hosting.v1"];
    const next = state?.term + "/" + state?.ready;
    if (next !== authority) { authority = next; run(load); }
  });
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === playerRosterKey(obr)) run(load);
  });
  run(load);
  return () => run(load);
}

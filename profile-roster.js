import { assignPlayerProfile, mergePlayerRoster, parseProfileBackup, playerRosterBackup, playerRosterKey, readPlayerRoster } from "./player-profiles.js?v=3.2.15";
import { skillConnections } from "./skills.js?v=3.2.15";

export function setupPlayerRoster(obr, panel) {
  const saved = panel.querySelector("#saved-player-profile");
  const connected = panel.querySelector("#connected-player");
  const assign = panel.querySelector("#assign-player-profile");
  const exportButton = panel.querySelector("#export-player-profiles");
  const input = panel.querySelector("#player-profiles-file");
  const status = panel.querySelector("#player-profile-status");
  const details = panel.querySelector("#player-profile-details");
  let profiles = [];
  let players = [];
  let revision = 0;
  let authorized = false;

  function populate(select, entries, placeholder) {
    const prior = select.value;
    select.replaceChildren(new Option(placeholder, ""), ...entries.map(([label, id]) => new Option(label, id)));
    if (entries.some(([, id]) => id === prior)) select.value = prior;
  }

  function selectionChanged() {
    assign.disabled = !authorized || !saved.value || !connected.value;
    const profile = profiles.find(({ id }) => id === saved.value);
    details.textContent = profile ? "Last saved " + new Date(profile.updatedAt).toLocaleString() : "";
  }

  async function load() {
    const current = ++revision;
    const { self, gm } = await skillConnections(obr);
    if (current !== revision) return;
    authorized = self.role === "GM" && self.connectionId === gm?.connectionId;
    if (!authorized) return;
    profiles = readPlayerRoster(obr);
    players = await obr.party.getPlayers();
    if (current !== revision) return;
    populate(saved, profiles.map(({ name, id }) => [name, id]), "Choose a saved profile");
    populate(connected, players.filter(({ role }) => role === "PLAYER")
      .map(({ name, connectionId }) => [name || "Unnamed player", connectionId]), "Choose a connected player");
    exportButton.disabled = !profiles.length;
    selectionChanged();
  }

  function run(task) {
    void task().catch((error) => { status.textContent = error.message || "Couldn’t update player profiles."; });
  }

  saved.addEventListener("change", selectionChanged);
  connected.addEventListener("change", selectionChanged);
  assign.addEventListener("click", () => run(async () => {
    await assignPlayerProfile(obr, saved.value, connected.value);
    status.textContent = "Restore offer sent. The player can accept it or keep their settings.";
  }));
  exportButton.addEventListener("click", () => run(async () => {
    if (await obr.player.getRole() !== "GM") return;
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
    if (!file || await obr.player.getRole() !== "GM") return;
    if (file.size > 2 * 1024 * 1024) throw Error("The backup file is larger than 2 MB.");
    const converted = mergePlayerRoster(obr, parseProfileBackup(JSON.parse(await file.text())));
    await load();
    status.textContent = converted
      ? "Profiles copied to this room. Custom skill shortcuts were cleared. Offer the profiles to players to link them."
      : "Player profiles imported.";
  }));
  obr.party.onChange(() => run(load));
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === playerRosterKey(obr)) run(load);
  });
  run(load);
}

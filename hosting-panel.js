import { hostData, hostingRecovery, savedHostSync, summarizeHostData } from "./hosting-data.js?v=3.5.0";
import { claimAvailable, HOSTING } from "./hosting-state.js?v=3.5.0";
import { claimHosting, reclaimHosting, restoreHandoffCopy, syncHostingData } from "./hosting.js?v=3.5.0";
import { skillConnections } from "./skills.js?v=3.5.0";

const fields = { catalog: "definitions", spellSounds: "spell sounds", profiles: "profiles", characters: "characters",
  sounds: "custom sounds", skills: "skill hotkeys", friendlyFire: "friendly fire" };

function describe(data) {
  return Object.entries(summarizeHostData(data)).map(([key, value]) =>
    typeof value === "number" ? value + " " + fields[key] : fields[key] + " " + value).join(", ");
}

export function setupHostingPanel(obr, byId, { autoReclaim = false } = {}) {
  const status = byId("hosting-status");
  const list = byId("hosting-gms");
  const syncStatus = byId("hosting-sync-status");
  const sync = byId("hosting-sync");
  const claim = byId("hosting-claim");
  const reclaim = byId("hosting-reclaim");
  const recovery = byId("hosting-recovery");
  const dialog = byId("hosting-confirm");
  const title = byId("hosting-confirm-title");
  const details = byId("hosting-confirm-text");
  const keep = byId("hosting-keep");
  const replace = byId("hosting-replace");
  const cancel = byId("hosting-cancel");
  let busy = false;
  let task;
  let revision = 0;

  async function refresh() {
    const seq = ++revision;
    const { self, gm, hosting, players } = await skillConnections(obr);
    if (seq !== revision) return;
    const primary = hosting?.primary ?? gm?.id;
    const currentId = hosting?.host ?? gm?.id;
    const gms = new Map(players.filter(player => player.role === "GM").map(player => [player.id, player]));
    if (primary && !gms.has(primary)) gms.set(primary, { id: primary });
    if (currentId && !gms.has(currentId)) gms.set(currentId, { id: currentId });
    list.replaceChildren(...[...gms.values()].map(player => {
      const row = document.createElement("li");
      const copy = player.metadata?.[HOSTING + "/sync"];
      row.textContent = [
        player.id === self.id ? "You" : player.name || player.id,
        ...(player.id === primary ? ["Primary GM"] : []),
        player.id === currentId && gm ? "Current host" : player.id === primary ? "" : "Co-GM",
        player.connectionId ? "Connected" : "Offline",
        Number.isFinite(copy?.at) ? "Synced " + new Date(copy.at).toLocaleString() + " · " +
          (copy.characters ? copy.characters + " saved characters" : "No saved characters") : "",
      ].filter(Boolean).join(" · ");
      return row;
    }));
    const saved = savedHostSync(obr);
    syncStatus.textContent = saved ? "Last sync on this browser " + new Date(saved.data.savedAt).toLocaleString() +
      " · " + describe(saved.data) : "This browser has no synced campaign copy.";
    const current = gm?.connectionId === self.connectionId;
    const pending = !gm && !claimAvailable(hosting);
    if (pending && !busy) status.textContent = "Waiting for the previous host’s connection to expire.";
    else if (status.textContent.startsWith("Waiting for the previous host")) status.textContent = "";
    sync.hidden = self.role !== "GM" || current || !hosting || !gm;
    claim.hidden = self.role !== "GM" || Boolean(gm) || pending;
    reclaim.hidden = self.role !== "GM" || !gm || gm.id === self.id || primary !== self.id;
    recovery.hidden = !current || !hostingRecovery(obr);
    for (const button of [sync, claim, reclaim, recovery]) button.disabled = busy;
    if (autoReclaim && !reclaim.hidden && !busy) {
      autoReclaim = false;
      reclaim.click();
    }
  }

  async function run(callback) {
    if (busy) return;
    busy = true;
    status.textContent = "";
    void refresh().catch(console.error);
    try { await callback(); } catch (error) { status.textContent = error.message || "The hosting action failed."; }
    finally { busy = false; await refresh(); }
  }

  function confirm(heading, text, first, second, dismiss, action) {
    task = action;
    title.textContent = heading;
    details.textContent = text;
    keep.textContent = first;
    replace.textContent = second ?? "";
    replace.hidden = !second;
    cancel.textContent = dismiss;
    if (!dialog.open) dialog.showModal();
    keep.focus();
  }

  sync.addEventListener("click", () => void run(async () => {
    await syncHostingData(obr);
    status.textContent = "Campaign copy saved in this browser.";
  }));
  claim.addEventListener("click", () => {
    const snapshot = savedHostSync(obr);
    const summary = snapshot ? "Your last sync was " + new Date(snapshot.data.savedAt).toLocaleString() + ". " + describe(snapshot.data) + "." :
      "No campaign copy is available. Existing scene tokens stay in place. Saved character placement and custom combat settings may be unavailable.";
    confirm("Claim hosting?", summary, snapshot ? "Claim using synced data" : "Claim with this browser’s data",
      snapshot ? "Use this browser’s own data" : undefined, "Cancel", async first => {
        await claimHosting(obr, { currentData: Boolean(snapshot) && first });
        status.textContent = "You are hosting this room.";
      });
  });
  reclaim.addEventListener("click", () => void run(async () => {
    const snapshot = await syncHostingData(obr);
    const own = hostData(obr);
    confirm("Reclaim hosting?", "Current host · " + describe(snapshot.data) + ". This browser · " + describe(own) +
      ". Using your saved data replaces the host-managed catalog, profiles, character library and sounds. Scene tokens and positions stay in place.",
    "Reclaim and keep current data", "Reclaim using my saved data", "Leave the current GM hosting", async keepCurrent => {
      await reclaimHosting(obr, keepCurrent, snapshot);
      status.textContent = "You reclaimed hosting.";
    });
  }));
  recovery.addEventListener("click", () => {
    const copy = hostingRecovery(obr);
    if (!copy) return;
    confirm("Restore the pre-handoff copy?", "Saved " + new Date(copy.savedAt).toLocaleString() + " · " + describe(copy) +
      ". This replaces the current host’s browser data without moving scene tokens.",
    "Restore pre-handoff copy", undefined, "Cancel", async () => {
      await restoreHandoffCopy(obr);
      status.textContent = "Pre-handoff data restored.";
    });
  });
  keep.addEventListener("click", () => { dialog.close(); void run(() => task(true)); });
  replace.addEventListener("click", () => { dialog.close(); void run(() => task(false)); });
  cancel.addEventListener("click", () => dialog.close());
  const update = () => void refresh().catch(console.error);
  obr.room.onMetadataChange(update);
  obr.party.onChange(update);
  const timer = setInterval(update, 4000);
  window.addEventListener("pagehide", () => clearInterval(timer), { once: true });
  update();
}

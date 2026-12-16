import { callHost } from "./hosting-rpc.js?v=4.8.27";
import { hostData, hostingRecovery, hostStorageUsage, savedCombatOffer, savedCombatSync, savedHostSync, summarizeHostData } from "./hosting-data.js?v=4.8.27";
import { claimAvailable, HOSTING } from "./hosting-state.js?v=4.8.27";
import { claimHosting, reclaimHosting, restoreHandoffCopy, syncHostingData } from "./hosting.js?v=4.8.27";
import { skillConnections } from "./skills.js?v=4.8.27";

const fields = { catalog: "definitions", spellSounds: "spell sounds", profiles: "profiles", characters: "characters",
  sounds: "custom sounds", skills: "skill hotkeys", friendlyFire: "friendly fire" };

function describe(data) {
  return Object.entries(summarizeHostData(data)).map(([key, value]) =>
    typeof value === "number" ? value + " " + fields[key] : fields[key] + " " + value).join(", ");
}

export function setupHostingPanel(obr, byId, { autoReclaim = false } = {}) {
  const panel = byId("host");
  const status = byId("hosting-status");
  const list = byId("hosting-gms");
  const syncStatus = byId("hosting-sync-status");
  const storageStatus = byId("hosting-storage-status");
  const sync = byId("hosting-sync");
  const claim = byId("hosting-claim");
  const reclaim = byId("hosting-reclaim");
  const recovery = byId("hosting-recovery");
  const offerCombat = byId("hosting-combat-offer");
  const acceptCombat = byId("hosting-combat-accept");
  const dialog = byId("hosting-confirm");
  const title = byId("hosting-confirm-title");
  const details = byId("hosting-confirm-text");
  const keep = byId("hosting-keep");
  const replace = byId("hosting-replace");
  const cancel = byId("hosting-cancel");
  let busy = false;
  let task;
  let revision = 0;
  let expiryTimer;

  async function refresh() {
    clearTimeout(expiryTimer);
    const seq = ++revision;
    if (panel.hidden) return;
    const [{ self, gm, hosting, players }, saved, combat, backup] = await Promise.all([
      skillConnections(obr), savedHostSync(obr), savedCombatSync(obr), hostingRecovery(obr),
    ]);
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
    const parts = [];
    if (saved) parts.push("Campaign sync " + new Date(saved.data.savedAt).toLocaleString() + " · " + describe(saved.data));
    if (combat) parts.push("Combat sync " + new Date(combat.savedAt).toLocaleString() +
      " · " + Object.keys(combat.catalog.catalog).length + " definitions");
    syncStatus.textContent = parts.join(" · ") || "This browser has no synced campaign copy.";
    try {
      const usage = hostStorageUsage(obr);
      const kib = bytes => (bytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 }) + " KiB";
      storageStatus.textContent = "Browser storage · " + kib(usage.campaign) + " campaign and Motif definitions · " +
        kib(usage.copies) + " hosting copies · " + kib(usage.skillCache) + " cached skills";
    } catch { storageStatus.textContent = "Browser storage usage couldn’t be read."; }
    const current = gm?.connectionId === self.connectionId;
    const pending = !gm && !claimAvailable(hosting);
    if (pending) expiryTimer = setTimeout(update, Math.max(0, hosting.expires - Date.now()) + 25);
    if (pending && !busy) status.textContent = "Waiting for the previous host’s connection to expire.";
    else if (status.textContent.startsWith("Waiting for the previous host")) status.textContent = "";
    sync.hidden = self.role !== "GM" || current || !hosting || !gm;
    claim.hidden = self.role !== "GM" || Boolean(gm) || pending;
    reclaim.hidden = self.role !== "GM" || !gm || gm.id === self.id || primary !== self.id;
    const offer = savedCombatOffer(obr);
    recovery.hidden = !current || !backup;
    offerCombat.hidden = reclaim.hidden;
    acceptCombat.hidden = !current || !offer || offer.term !== hosting?.term;
    for (const button of [sync, claim, reclaim, recovery, offerCombat, acceptCombat]) button.disabled = busy;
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
  claim.addEventListener("click", () => void run(async () => {
    const { hosting } = await skillConnections(obr);
    const [snapshot, combat] = await Promise.all([savedHostSync(obr), savedCombatSync(obr)]);
    const combatAvailable = Boolean(combat && combat.from === hosting?.host);
    const summary = snapshot ? "Your last sync was " + new Date(snapshot.data.savedAt).toLocaleString() + ". " + describe(snapshot.data) + "." :
      combatAvailable ? "Combat data was synced on " + new Date(combat.savedAt).toLocaleString() +
        ". This copy includes the catalog and combat settings. Character libraries and player profiles require a campaign sync." :
      "No campaign copy is available. Existing scene tokens stay in place. Saved character placement and custom combat settings may be unavailable.";
    const synced = snapshot ? "Claim using synced data" : combatAvailable ? "Claim using synced combat data" : null;
    confirm("Claim hosting?", summary, synced ?? "Claim with this browser’s data",
      synced ? "Use this browser’s own data" : undefined, "Cancel", async first => {
        await claimHosting(obr, { currentData: Boolean(snapshot) && first, combatData: !snapshot && combatAvailable && first });
        status.textContent = "You are hosting this room.";
      });
  }));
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
  offerCombat.addEventListener("click", () => void run(async () => {
    const { catalog } = hostData(obr);
    await callHost(obr, "offer-combat", { catalog });
    status.textContent = "Combat data sent for the current host to review.";
  }));
  acceptCombat.addEventListener("click", () => {
    const offer = savedCombatOffer(obr);
    if (!offer) return;
    const count = Object.keys(offer.catalog.catalog).length;
    confirm("Recover missing combat data?", (offer.name || "The primary GM") + " sent " + count +
      " catalog definitions plus their spell sounds and settings. Recovering adds missing entries and keeps the current host’s existing values.",
    "Recover missing entries", "Dismiss offer", "Cancel", async accept => {
      const result = await callHost(obr, "apply-combat-offer", { dismiss: !accept });
      status.textContent = result ? "Recovered " + result.definitions + " definitions, " + result.spellSounds +
        " spell sounds, and " + result.settings + " settings." : "Combat offer dismissed.";
    });
  });
  recovery.addEventListener("click", () => void run(async () => {
    const copy = await hostingRecovery(obr);
    if (!copy) return;
    confirm("Restore the pre-handoff copy?", "Saved " + new Date(copy.savedAt).toLocaleString() + " · " + describe(copy) +
      ". This replaces the current host’s browser data without moving scene tokens.",
    "Restore pre-handoff copy", undefined, "Cancel", async () => {
      await restoreHandoffCopy(obr);
      status.textContent = "Pre-handoff data restored.";
    });
  }));
  keep.addEventListener("click", () => { dialog.close(); void run(() => task(true)); });
  replace.addEventListener("click", () => { dialog.close(); void run(() => task(false)); });
  cancel.addEventListener("click", () => dialog.close());
  const update = () => void refresh().catch(console.error);
  const stopRoom = obr.room.onMetadataChange(update);
  const stopParty = obr.party.onChange(update);
  const visibility = new MutationObserver(update);
  visibility.observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  window.addEventListener("pagehide", () => {
    clearTimeout(expiryTimer);
    visibility.disconnect();
    stopRoom?.();
    stopParty?.();
  }, { once: true });
  update();
}

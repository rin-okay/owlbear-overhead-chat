import { catalogSnapshot } from "./assignment-backup.js?v=4.9.11";
import { claimAvailable, connectedHost, HOSTING, LEASE_MS, readHosting } from "./hosting-state.js?v=4.9.11";
import { hostData, hostingRecovery, installHostData, mergeMissingCombat, packHostCopy, prepareHostData, savedCombatOffer, savedCombatSync,
  savedHostSync, saveCombatOffer, saveCombatSync, saveHostingRecovery, saveHostSync, validatedCombat } from "./hosting-data.js?v=4.9.11";
import { callHost, receiveHostRequests } from "./hosting-rpc.js?v=4.9.11";
import { observeRoomActivity } from "./room-activity.js?v=4.9.11";
import { readSkills, skillConnections, SKILL_CHANGED, writeSkills } from "./skills.js?v=4.9.11";

const pause = () => new Promise(resolve => setTimeout(resolve, 650));
const timestamp = (self, primary, ready) => ({ primary, host: self.id, connection: self.connectionId,
  term: crypto.randomUUID(), expires: Date.now() + LEASE_MS, ready });
const write = (obr, state) => obr.room.setMetadata({ [HOSTING]: state });

export async function syncHostingData(obr) {
  const snapshot = await callHost(obr, "sync");
  await prepareHostData(obr, snapshot.data);
  await saveHostSync(obr, snapshot);
  await obr.player.setMetadata({ [HOSTING + "/sync"]: { at: snapshot.data.savedAt,
    from: snapshot.from, characters: snapshot.data.characters.characters.length } }).catch(console.error);
  return snapshot;
}

async function finishClaim(obr, state, prepared, recovery, combat) {
  await pause();
  const storedRecovery = recovery && await packHostCopy(recovery);
  const { self, hosting } = await skillConnections(obr);
  if (self.role !== "GM" || hosting?.term !== state.term ||
      hosting.connection !== self.connectionId || hosting.ready || hosting.expires <= Date.now()) {
    throw Error("Another GM claimed the room. Refresh the hosting list.");
  }
  if (prepared) installHostData(obr, prepared, storedRecovery);
  else if (recovery) {
    saveHostingRecovery(obr, storedRecovery);
    if (combat) writeSkills(obr, "gm", combat);
  }
  markHosted(obr);
  const latest = await readHosting(obr);
  if (latest?.term !== state.term || latest.connection !== self.connectionId) throw Error("The claim changed. Refresh before making edits.");
  await write(obr, { ...latest, ready: true, expires: Date.now() + LEASE_MS });
  await pause();
  const confirmed = await skillConnections(obr);
  if (confirmed.hosting?.term !== state.term || confirmed.gm?.connectionId !== self.connectionId) {
    throw Error("The room didn’t confirm your claim. Check the hosting list.");
  }
  await Promise.allSettled([
      obr.broadcast.sendMessage(SKILL_CHANGED, {}, { destination: "ALL" }),
      obr.broadcast.sendMessage("io.github.rin-okay.motif-v2/library-changed", {}, { destination: "LOCAL" }),
  ]);
}

export async function claimHosting(obr, { currentData = false, combatData = false } = {}) {
  const status = await skillConnections(obr);
  const { self, hosting } = status;
  if (self.role !== "GM") throw Error("Only an Owlbear GM can claim hosting.");
  const sync = currentData && await savedHostSync(obr);
  const mirror = await savedCombatSync(obr);
  const usableMirror = Boolean(mirror && mirror.from === hosting?.host);
  const newerCombat = usableMirror && (combatData || sync && mirror.savedAt > sync.data.savedAt) ? mirror.catalog : null;
  const prepared = sync ? await prepareHostData(obr, sync.data) : undefined;
  const combat = newerCombat ? validatedCombat(newerCombat) : undefined;
  if (prepared && combat) prepared.config = combat;
  const recovery = prepared || combat ? hostData(obr) : undefined;
  await pause();
  const last = await skillConnections(obr);
  if (last.self.role !== "GM" || last.hosting?.term !== hosting?.term || last.gm || !claimAvailable(last.hosting)) {
    throw Error("A GM is hosting or the current host’s grace period hasn’t expired.");
  }
  const state = timestamp(self, hosting?.primary ?? self.id, false);
  await write(obr, state);
  await finishClaim(obr, state, prepared, recovery, combat);
}

export async function reclaimHosting(obr, useCurrent, preview) {
  const { self, gm, hosting } = await skillConnections(obr);
  if (self.role !== "GM" || !gm || hosting?.primary !== self.id || gm.id === self.id) {
    throw Error("Only the returning primary GM can reclaim an active host’s room.");
  }
  const own = hostData(obr);
  if (!useCurrent) await prepareHostData(obr, own);
  if (preview?.from !== gm.id || preview?.term !== hosting.term) throw Error("The active host changed. Review the latest data.");
  const prepared = useCurrent ? await prepareHostData(obr, preview.data) : undefined;
  const transfer = await callHost(obr, "reclaim", { preview: await hostFingerprint(preview.data) });
  await finishClaim(obr, transfer.state, prepared, useCurrent ? own : preview.data);
  if (!useCurrent) {
    // The previous host's data remains available as the last private sync.
    await saveHostSync(obr, preview);
  }
}

export async function restoreHandoffCopy(obr) {
  const initial = await skillConnections(obr);
  if (!initial.hosting || initial.gm?.connectionId !== initial.self.connectionId) throw Error("Only the active host can restore this copy.");
  const recovery = await hostingRecovery(obr);
  if (!recovery) throw Error("There is no pre-handoff copy in this browser.");
  const prepared = await prepareHostData(obr, recovery);
  const before = await packHostCopy(hostData(obr));
  const current = await skillConnections(obr);
  if (current.hosting?.term !== initial.hosting.term || current.gm?.connectionId !== initial.self.connectionId) {
    throw Error("The active host changed. Refresh before restoring.");
  }
  installHostData(obr, prepared, before);
  await Promise.allSettled([
    obr.broadcast.sendMessage(SKILL_CHANGED, {}, { destination: "ALL" }),
    obr.broadcast.sendMessage("io.github.rin-okay.motif-v2/library-changed", {}, { destination: "LOCAL" }),
  ]);
}

async function hostFingerprint(data) {
  const { savedAt, ...contents } = data;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(contents)));
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
}

const browserHostKey = (obr) => JSON.stringify([HOSTING, obr.room.id, obr.player.id, "hosted"]);
const markHosted = (obr) => localStorage.setItem(browserHostKey(obr), "yes");

export function setupHosting(obr, execute, onPrimaryReturn, activity = observeRoomActivity(obr)) {
  let prompted;
  let renewing = false;
  let mirroring = false;
  let mirrorTimer;
  let pendingMirror;
  let hostIdentity;
  let renewalTimer;
  async function renew() {
    const status = activity.read();
    if (renewing || status?.self.role !== "GM") return;
    renewing = true;
    try {
      const { self, gm, hosting, players } = status;
      if (hosting?.primary === self.id && gm && gm.id !== self.id && prompted !== hosting.term) {
        prompted = hosting.term;
        await onPrimaryReturn?.();
      }
      if (!hosting && gm?.connectionId === self.connectionId) {
        const latest = await skillConnections(obr);
        if (!latest.hosting && latest.gm?.connectionId === self.connectionId) {
          markHosted(obr);
          await write(obr, timestamp(self, self.id, true));
        }
        return;
      }
      // A disconnected host may only resume its previous identity if no one has claimed the room.
      if (!hosting?.ready || hosting.host !== self.id ||
          hosting.connection !== self.connectionId && players.some(p => p.connectionId === hosting.connection)) return;
      if (hosting.connection !== self.connectionId && localStorage.getItem(browserHostKey(obr)) !== "yes") return;
      if (hosting.connection !== self.connectionId &&
          players.filter(p => p.role === "GM" && p.id === self.id).sort((a, b) => a.connectionId.localeCompare(b.connectionId))[0]?.connectionId !== self.connectionId) return;
      if (hosting.connection === self.connectionId && hosting.expires - Date.now() > LEASE_MS - 8000) return;
      const latest = await skillConnections(obr);
      const current = latest.hosting;
      if (latest.self.role === "GM" && current?.term === hosting.term && current.connection === hosting.connection && current.ready &&
          (current.connection === self.connectionId || !latest.players.some(player => player.connectionId === current.connection))) {
        const switched = current.connection !== self.connectionId || !connectedHost(current, latest.players);
        await write(obr, { ...current, connection: self.connectionId, term: switched ? crypto.randomUUID() : current.term,
          expires: Date.now() + LEASE_MS });
      }
    } finally { renewing = false; }
  }
  async function mirrorCombat() {
    const status = activity.read();
    if (!status) return;
    const { self, gm, hosting } = status;
    if (self.role !== "GM" || !hosting || !gm || gm.connectionId === self.connectionId) return;
    if (mirroring) return;
    pendingMirror = false;
    mirroring = true;
    try {
      const snapshot = await callHost(obr, "sync-combat");
      const current = activity.read();
      if (snapshot && snapshot.term === current?.hosting?.term && snapshot.from === current.gm?.id) {
        const previous = await savedCombatSync(obr);
        if (previous?.term === snapshot.term && previous.from === snapshot.from &&
            JSON.stringify(previous.catalog) === JSON.stringify(snapshot.catalog)) return;
        validatedCombat(snapshot.catalog);
        await saveCombatSync(obr, snapshot);
      }
    } catch {
      // A host can disappear during a sync. Keep the last confirmed copy.
    } finally {
      mirroring = false;
      if (pendingMirror) scheduleMirror();
    }
  }
  function scheduleMirror() {
    pendingMirror = true;
    if (mirroring || mirrorTimer) return;
    mirrorTimer = setTimeout(() => {
      mirrorTimer = undefined;
      void mirrorCombat();
    }, 100);
  }
  const tick = () => void renew().catch(console.error);
  const stopWatching = activity.subscribe(({ self, gm, hosting }) => {
    const identity = JSON.stringify([self.role, gm?.connectionId, hosting?.term, hosting?.ready]);
    if (identity === hostIdentity) return;
    hostIdentity = identity;
    clearInterval(renewalTimer);
    if (self.role === "GM" && (hosting?.host === self.id || !hosting && gm?.connectionId === self.connectionId)) {
      renewalTimer = setInterval(tick, 7500);
    }
    tick();
    if (self.role === "GM" && gm && gm.connectionId !== self.connectionId) scheduleMirror();
  });
  const stopMirroring = obr.broadcast.onMessage(SKILL_CHANGED, ({ connectionId }) => {
    const status = activity.read();
    if (status?.self.role === "GM" && status.gm?.connectionId === connectionId &&
        connectionId !== status.self.connectionId) scheduleMirror();
  });
  const stopRequests = receiveHostRequests(obr, async (authority, actor, action, data) => {
    if (action === "sync-combat") {
      const config = readSkills(obr, "gm");
      if (authority.self.id !== authority.hosting.primary && !Object.keys(config).length) return null;
      return { catalog: catalogSnapshot(config), from: authority.self.id, term: authority.hosting.term, savedAt: Date.now() };
    }
    if (action === "offer-combat") {
      if (actor.id !== authority.hosting.primary || actor.id === authority.self.id) throw Error("Only the primary GM can send recovery settings.");
      validatedCombat(data?.catalog);
      saveCombatOffer(obr, { catalog: data.catalog, from: actor.id, name: actor.name, term: authority.hosting.term });
      return true;
    }
    if (action === "apply-combat-offer") {
      if (actor.connectionId !== authority.self.connectionId) throw Error("Only the current host can accept recovery settings.");
      const offer = savedCombatOffer(obr);
      if (!offer || offer.term !== authority.hosting.term || offer.from !== authority.hosting.primary) throw Error("There is no recovery offer for this host.");
      if (data?.dismiss) { saveCombatOffer(obr, null); return null; }
      const result = mergeMissingCombat(obr, offer.catalog);
      saveCombatOffer(obr, null);
      await obr.broadcast.sendMessage(SKILL_CHANGED, {}, { destination: "ALL" }).catch(console.error);
      return result;
    }
    if (action === "sync") return { data: hostData(obr), from: authority.self.id, term: authority.hosting.term };
    if (action === "reclaim") {
      if (actor.id !== authority.hosting.primary || actor.id === authority.self.id) throw Error("Only the primary GM can reclaim hosting.");
      const snapshot = hostData(obr);
      if (await hostFingerprint(snapshot) !== data?.preview) throw Error("Campaign data changed during the handoff. Review the latest copy.");
      const latest = await readHosting(obr);
      if (latest?.term !== authority.hosting.term || latest.connection !== authority.self.connectionId || !latest.ready) {
        throw Error("The current host changed. Try again.");
      }
      const state = timestamp(actor, latest.primary, false);
      await write(obr, state);
      return { state };
    }
    return execute(authority, actor, action, data);
  });
  window.addEventListener("pagehide", () => {
    pendingMirror = false;
    clearInterval(renewalTimer);
    clearTimeout(mirrorTimer);
    stopWatching();
    stopMirroring?.();
    stopRequests();
  }, { once: true });
}

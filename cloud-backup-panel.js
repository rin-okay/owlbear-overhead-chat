import { BACKUP_PARTS, cloudCampaign, fingerprint, sectionCounts } from "./cloud-backup-format.js?v=4.7.19";
import { CLOUD_CONFIG, cloudConfig, cloudCredential, cloudKey, cloudRequest, readCloudLocal,
  requestCloudCheck, requireCloudHost, workerUrl, writeCloudLocal } from "./cloud-backup.js?v=4.7.19";

export function setupCloudBackupPanel(obr, byId, preview, usable) {
  const form = byId("cloud-backup-form");
  const url = byId("cloud-backup-url");
  const key = byId("cloud-backup-key");
  const chat = byId("cloud-backup-chat");
  const motif = byId("cloud-backup-motif");
  const status = byId("cloud-backup-status");
  const warnings = byId("cloud-backup-warnings");
  const check = byId("cloud-backup-check");
  const review = byId("cloud-backup-review");
  const keep = byId("cloud-backup-keep");
  const history = byId("cloud-backup-history");
  const historyPart = byId("cloud-backup-history-part");
  const historyVersion = byId("cloud-backup-history-version");
  const historyReview = byId("cloud-backup-history-review");
  let config;
  let busy = false;
  let notice = "";
  let historyVersions = [];
  let approvedLocal;
  let previous;
  let observed = false;
  const currentStatus = () => {
    const value = readCloudLocal(obr, "status");
    return value?.url === config?.url ? value : undefined;
  };

  function render() {
    const result = currentStatus();
    const available = Boolean(config && cloudCredential(obr, config));
    const recovery = Object.values(result?.recovery ?? {});
    const keeping = recovery.some(entry => entry.localHash);
    const last = result?.savedAt ? " Last cloud save: " + new Date(result.savedAt).toLocaleString() + "." : "";
    status.textContent = notice || (available
      ? config.parts.length ? (result?.message ?? "Waiting for the first backup check.") + last : "Automatic backups are off."
      : config ? "Enter the access key to check or restore this room’s cloud backup." : "Cloud backup is off.");
    warnings.replaceChildren();
    for (const entry of recovery) {
      const line = document.createElement("li");
      line.textContent = BACKUP_PARTS[entry.part] + (entry.reason === "loss"
        ? " has fewer records in this browser."
        : entry.reason === "conflict" ? " differs from a newer cloud version."
          : " couldn’t be read from this browser.");
      warnings.append(line);
    }
    for (const [part, failure] of Object.entries(result?.failures ?? {})) {
      const line = document.createElement("li");
      line.textContent = BACKUP_PARTS[part] + " — " + failure;
      warnings.append(line);
    }
    check.disabled = busy || !available || !config?.parts.length;
    review.disabled = busy || !available;
    history.disabled = busy || !available;
    historyPart.disabled = busy;
    historyReview.disabled = busy || !historyVersion.value || !available;
    keep.hidden = !keeping;
    keep.disabled = busy;
    byId("cloud-backup-save").disabled = busy;
  }

  function observe(metadata) {
    observed = true;
    config = cloudConfig(metadata);
    const signature = JSON.stringify(config);
    if (signature !== previous) {
      previous = signature;
      if (config) url.value = config.url;
      chat.checked = !config || config.parts.includes("catalog");
      motif.checked = !config || config.parts.includes("sounds");
    }
    render();
  }

  async function run(work) {
    if (busy) return;
    busy = true;
    notice = "";
    render();
    try {
      if (!usable()) throw Error("Open GM Assign as the current host.");
      const room = obr.room.id;
      const authority = await requireCloudHost(obr);
      const ensureHost = async () => {
        if (room !== obr.room.id || (await requireCloudHost(obr)).term !== authority.term) {
          throw Error("The active host changed. Open the Data tab again.");
        }
      };
      await work(room, ensureHost);
    } catch (error) { notice = error.message; }
    finally { busy = false; render(); }
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    void run(async (room, ensureHost) => {
      const endpoint = workerUrl(url.value.trim());
      const next = { url: endpoint, parts: [
        ...(chat.checked ? ["catalog", "roster", "characters"] : []),
        ...(motif.checked ? ["sounds"] : []),
      ] };
      const token = key.value.trim() || cloudCredential(obr, next);
      await cloudRequest(next, token, room);
      await ensureHost();
      await obr.room.setMetadata({ [CLOUD_CONFIG]: next });
      writeCloudLocal(obr, "credentials", { url: endpoint, token });
      config = next;
      key.value = "";
      requestCloudCheck(obr);
      notice = next.parts.length ? "Settings saved. Checking for changes…" : "Automatic backups are off.";
    });
  });

  check.addEventListener("click", () => void run(async () => {
    requestCloudCheck(obr);
    notice = "Checking for changes…";
  }));

  async function fetchVersion(room, selected, remote, token) {
    const data = await cloudRequest(selected, token, room, "/" + remote.part + "/" + remote.revision);
    if (data.version !== 1 || data.part !== remote.part || data.roomId !== room ||
        data.savedAt !== remote.savedAt || await fingerprint(data.data) !== remote.hash) {
      throw Error("Cloud backup integrity verification failed.");
    }
    sectionCounts(remote.part, data.data);
    return { ...data, revision: remote.revision, url: selected.url };
  }

  review.addEventListener("click", () => void run(async (room, ensureHost) => {
    const selected = config;
    const token = cloudCredential(obr, selected);
    const { latest } = await cloudRequest(selected, token, room);
    const versions = Object.values(latest);
    if (!versions.length) throw Error("This room has no cloud backups yet.");
    const snapshots = await Promise.all(versions.map(remote => fetchVersion(room, selected, remote, token)));
    await ensureHost();
    const affected = Object.keys(currentStatus()?.recovery ?? {});
    await preview(cloudCampaign(room, snapshots), snapshots, affected);
  }));

  async function loadHistory() {
    historyVersion.replaceChildren();
    historyVersions = [];
    await run(async (room, ensureHost) => {
      const selected = config;
      const token = cloudCredential(obr, selected);
      const part = historyPart.value;
      const { versions } = await cloudRequest(selected, token, room, "/" + part);
      await ensureHost();
      historyVersions = versions;
      historyVersion.replaceChildren(...versions.map((entry, index) => {
        const option = document.createElement("option");
        option.value = entry.revision;
        option.textContent = (index === 0 ? "Latest · " : "") + new Date(entry.savedAt).toLocaleString();
        return option;
      }));
      if (!versions.length) notice = "There are no saved versions for this section.";
    });
  }

  history.addEventListener("click", () => {
    const fields = byId("cloud-backup-history-fields");
    fields.hidden = !fields.hidden;
    if (!fields.hidden) void loadHistory();
  });
  historyPart.addEventListener("change", () => void loadHistory());
  historyReview.addEventListener("click", () => void run(async (room, ensureHost) => {
    const remote = historyVersions.find(entry => entry.revision === historyVersion.value);
    if (!remote) throw Error("Choose a saved version.");
    const snapshot = await fetchVersion(room, config, remote, cloudCredential(obr, config));
    await ensureHost();
    await preview(cloudCampaign(room, [snapshot]), [snapshot], [remote.part]);
  }));

  const dialog = byId("cloud-backup-keep-confirm");
  keep.addEventListener("click", () => {
    const entries = Object.values(currentStatus()?.recovery ?? {}).filter(entry => entry.localHash);
    approvedLocal = Object.fromEntries(entries.map(({ part, localHash: hash, revision }) => [part, { hash, revision }]));
    byId("cloud-backup-keep-message").textContent = "Use this browser’s copy of " +
      entries.map(entry => BACKUP_PARTS[entry.part]).join(", ") +
      " as the latest backup? Earlier cloud versions will remain in history.";
    dialog.returnValue = "";
    dialog.showModal();
    dialog.querySelector('button[value="cancel"]').focus({ preventScroll: true });
  });
  dialog.addEventListener("close", () => {
    const approval = approvedLocal;
    approvedLocal = undefined;
    if (dialog.returnValue !== "confirm" || !approval) return;
    void run(async () => {
      requestCloudCheck(obr, approval);
      notice = "Checking your browser’s copy before saving…";
    });
  });

  const unsubscribe = obr.room.onMetadataChange(observe);
  void obr.room.getMetadata().then(value => { if (!observed) observe(value); }).catch(console.error);
  function storage(event) {
    if (event.key === cloudKey(obr, "status") || event.key === cloudKey(obr, "credentials")) {
      notice = "";
      render();
    }
  }
  window.addEventListener("storage", storage);
  window.addEventListener("pagehide", () => {
    unsubscribe();
    window.removeEventListener("storage", storage);
  }, { once: true });
  render();
}

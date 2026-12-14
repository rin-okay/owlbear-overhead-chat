import { setupCloudBackupPanel } from "./cloud-backup-panel.js?v=4.7.12";
import { BACKUP_PARTS } from "./cloud-backup-format.js?v=4.7.12";
import { acceptRestoredCloudRevisions, requestCloudCheck } from "./cloud-backup.js?v=4.7.12";
import { applyChatPlan, availableRestoreParts, captureCampaign, makeRestorePlan, MAX_BACKUP_BYTES, readCampaignBackup, RESTORE_PARTS, samePreview, SECTIONS } from "./campaign-backup.js?v=4.7.12";

const byId = (id) => document.getElementById(id);
const checks = (id) => [...byId(id).querySelectorAll("input[type=checkbox]")];
const selected = (inputs) => inputs.filter(input => input.checked && !input.disabled).map(input => input.value);
const element = (tag, text) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
};
const motifModule = (sections) => sections.includes("motif")
  ? import("./motif/configuration-backup.js?v=0.5.8").catch(() => undefined) : undefined;

function download(backup, prefix) {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  if (blob.size > MAX_BACKUP_BYTES) throw Error("This backup exceeds 16 MB. Try backing up one extension at a time.");
  const url = URL.createObjectURL(blob);
  const link = element("a");
  link.href = url;
  link.download = prefix + "-" + backup.createdAt.replaceAll(":", "-").replace(/\.\d+Z$/, "Z") + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function savedWhen(fileTime, currentTime) {
  const date = new Date(fileTime);
  const milliseconds = Number(new Date(currentTime)) - Number(date);
  const magnitude = Math.abs(milliseconds);
  const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "always" });
  for (const [unit, size] of [["day", 86400000], ["hour", 3600000], ["minute", 60000]]) {
    if (magnitude >= size) {
      return date.toLocaleString() + " (" + relative.format(-Math.trunc(milliseconds / size), unit) + " at comparison)";
    }
  }
  return date.toLocaleString() + " (within a minute of comparison)";
}

function showRows(key, plan) {
  const section = element("details");
  section.className = "campaign-diff";
  section.open = true;
  section.append(element("summary", SECTIONS[key]));
  if (plan.error) {
    section.append(element("p", plan.error));
    return section;
  }
  const table = element("table");
  table.className = "campaign-table";
  table.setAttribute("aria-label", SECTIONS[key] + " restore changes");
  const headings = table.createTHead().insertRow();
  for (const name of ["Data", "Backup file", "Current", "If restored"]) {
    const cell = element("th", name);
    cell.scope = "col";
    headings.append(cell);
  }
  const body = table.createTBody();
  for (const change of plan.rows) {
    const row = body.insertRow();
    const label = element("th", change.label);
    label.scope = "row";
    row.append(label, element("td", change.incoming), element("td", change.live));
    const contents = row.insertCell();
    if (change.effect) {
      contents.textContent = change.effect;
      continue;
    }
    const actions = [["Add", change.add], ["Overwrite", change.replace], ["Skip", change.skipped], ["Unchanged", change.unchanged], ["Keep current", change.keep]];
    const count = (value) => Array.isArray(value) ? value.length : value;
    contents.append(element("span", actions.filter(([, values]) => count(values))
      .map(([action, values]) => action + " " + count(values)).join(" · ") || "No changes"));
    const lists = actions.filter(([, values]) => Array.isArray(values) && values.length);
    if (!lists.length) continue;
    const details = element("details");
    details.append(element("summary", "Show records"));
    const list = element("ul");
    for (const [action, values] of lists) for (const value of values) list.append(element("li", action + " " + value));
    details.append(list);
    contents.append(details);
  }
  section.append(table);
  return section;
}

export function setupCampaignBackup(obr, { scene, usable, refreshed, setRestoring }) {
  const exportInputs = checks("campaign-export-options");
  const restoreInputs = checks("campaign-restore-options");
  const exportOptions = byId("campaign-export-options");
  const restoreOptions = byId("campaign-restore-options");
  const downloadButton = byId("campaign-download");
  const choose = byId("campaign-choose");
  const fileInput = byId("campaign-file");
  const review = byId("campaign-review");
  const source = byId("campaign-source");
  const ageNote = byId("campaign-age-note");
  const differences = byId("campaign-differences");
  const checkpoint = byId("campaign-checkpoint");
  const apply = byId("campaign-apply");
  const status = byId("campaign-status");
  let file, reviewed, checkpointData, previewMotif, cloudSnapshots;
  let fileSections = [], plans = {};
  const partInputs = {};
  const partsFor = () => Object.fromEntries(selected(restoreInputs)
    .map(key => [key, selected(partInputs[key])]).filter(([, parts]) => parts.length));
  let busy = false;

  function sync() {
    exportOptions.disabled = restoreOptions.disabled = choose.disabled = busy;
    downloadButton.disabled = busy || !selected(exportInputs).length;
    apply.disabled = busy || !reviewed || !Object.keys(plans).length || Object.values(plans).some(plan => plan.error);
    checkpoint.disabled = busy || !checkpointData;
  }

  async function run(work) {
    if (busy) return;
    busy = true;
    sync();
    status.textContent = "";
    try {
      if (!usable()) throw Error("GM Assign is unavailable. Open the active scene and try again.");
      await work();
    } catch (error) { status.textContent = error.message || "The backup operation failed."; }
    finally { busy = false; setRestoring(false); sync(); }
  }

  function renderComparison() {
    if (!reviewed) return;
    const selection = partsFor();
    const sections = Object.keys(selection);
    plans = makeRestorePlan(obr, file, reviewed, previewMotif, sections, selection);
    for (const input of restoreInputs) byId("campaign-" + input.value + "-parts").hidden = input.disabled || !input.checked;
    differences.replaceChildren(...(sections.length ? sections.map(key => showRows(key, plans[key]))
      : [element("p", "Select the content you want to restore.")]));
    sync();
  }

  function initializeOptions(affected = []) {
    for (const input of restoreInputs) {
      const key = input.value;
      const available = availableRestoreParts(key, file.sections[key]);
      input.disabled = !available.length;
      const affectedParts = key === "chat" && affected.includes("characters")
        ? [...affected, "planner"] : affected;
      input.checked = !input.disabled && (affected.length ? available.some(part => affectedParts.includes(part))
        : key === "chat" || Boolean(cloudSnapshots && !file.sections.chat));
      byId("campaign-" + key + "-available").textContent = input.disabled ? "(absent or unavailable)" : "";
      partInputs[key] = [];
      const container = byId("campaign-" + key + "-parts");
      container.replaceChildren(...available.map(part => {
        const option = element("input");
        option.type = "checkbox";
        option.value = part;
        option.checked = !affected.length || affectedParts.includes(part);
        option.addEventListener("change", renderComparison);
        partInputs[key].push(option);
        const label = element("label");
        label.className = "check";
        label.append(option, RESTORE_PARTS[key][part]);
        return label;
      }));
    }
  }

  function show(snapshot, motif) {
    reviewed = snapshot;
    previewMotif = motif;
    checkpointData = Object.keys(snapshot.backup.sections).length ? snapshot.backup : undefined;
    source.textContent = cloudSnapshots ? "Cloud backup for this room. " +
      cloudSnapshots.map(({ part, savedAt }) => BACKUP_PARTS[part] + " saved " + savedWhen(savedAt, snapshot.backup.createdAt) + ".").join(" ") : (file.createdAt ? "Saved " + savedWhen(file.createdAt, snapshot.backup.createdAt) + ". " :
      "This catalog file has no saved date. ") + "Current state captured " +
      new Date(snapshot.backup.createdAt).toLocaleString() + ". " +
      (file.roomId === null ? "" : file.roomId === snapshot.backup.roomId ? "Same room. Check that the destination scene is open." :
        "Different room. Overhead Chat matches character names. Check the destination scene and Motif trigger coordinates.");
    ageNote.textContent = file.createdAt ? "Individual records may have been edited at different times." : "";
    ageNote.hidden = !file.createdAt;
    review.hidden = false;
    renderComparison();
  }

  const context = () => {
    const version = scene();
    const room = obr.room.id;
    return () => version === scene() && room === obr.room.id && usable();
  };

  for (const input of exportInputs) input.addEventListener("change", sync);
  for (const input of restoreInputs) input.addEventListener("change", renderComparison);

  downloadButton.addEventListener("click", () => void run(async () => {
    const sections = selected(exportInputs);
    const current = context();
    const motif = await motifModule(sections);
    const snapshot = await captureCampaign(obr, sections, motif, current);
    download(snapshot.backup, "owlbear-backup");
    status.textContent = "Backup sent to your browser’s downloads.";
  }));

  setupCloudBackupPanel(obr, byId, (backup, snapshots, affected) => run(async () => {
    const current = context();
    review.hidden = true;
    reviewed = checkpointData = undefined;
    file = backup;
    cloudSnapshots = snapshots;
    fileSections = Object.keys(file.sections);
    const motif = await motifModule(fileSections);
    initializeOptions(affected);
    show(await captureCampaign(obr, fileSections, motif, current, { preview: true }), motif);
    review.scrollIntoView({ block: "nearest" });
    status.textContent = "Cloud restore preview ready. Select the sections to apply.";
  }), usable);

  choose.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    const chosen = fileInput.files[0];
    fileInput.value = "";
    if (!chosen) return;
    void run(async () => {
      const current = context();
      review.hidden = true;
      reviewed = checkpointData = undefined;
      cloudSnapshots = undefined;
      file = await readCampaignBackup(chosen);
      fileSections = Object.keys(SECTIONS).filter(key => Object.hasOwn(file.sections, key));
      const motif = await motifModule(fileSections);
      initializeOptions();
      show(await captureCampaign(obr, fileSections, motif, current, { preview: true }), motif);
      status.textContent = "Restore preview ready. Select the sections you want to apply.";
    });
  });

  checkpoint.addEventListener("click", () => {
    try {
      download(checkpointData, "owlbear-before-restore");
      status.textContent = "Pre-restore snapshot sent to your browser’s downloads.";
    } catch (error) { status.textContent = error.message; }
  });

  apply.addEventListener("click", () => void run(async () => {
    const selection = partsFor();
    const chosen = Object.keys(selection);
    const current = context();
    const motif = previewMotif;
    const latest = await captureCampaign(obr, fileSections, motif, current, { preview: true });
    if (!samePreview(reviewed, latest)) {
      show(latest, motif);
      status.textContent = "Current data changed. Review the updated comparison before restoring.";
      return;
    }
    const freshPlans = makeRestorePlan(obr, file, latest, motif, chosen, selection);
    const invalid = chosen.find(key => freshPlans[key].error);
    if (invalid) throw Error(freshPlans[invalid].error);
    setRestoring(true);
    status.textContent = "Restoring the selected sections…";
    const completed = [];
    let failure;
    for (const key of chosen) {
      try {
        if (!current()) throw Error("The room or scene changed.");
        if (key === "chat") await applyChatPlan(obr, freshPlans.chat, current);
        else await motif.applyMotifConfiguration(freshPlans.motif.backup, current, freshPlans.motif.current, freshPlans.motif.parts);
        completed.push(SECTIONS[key]);
        restoreInputs.find(input => input.value === key).checked = false;
      } catch (error) {
        failure = SECTIONS[key] + " restore failed. " + error.message;
        break;
      }
    }
    reviewed = undefined;
    status.textContent = [
      completed.length ? "Restored " + completed.join(" and ") + "." : "",
      failure,
      cloudSnapshots ? "Review the cloud backup again to preview another restore." :
        "Choose the backup file again to preview another restore.",
    ].filter(Boolean).join(" ");
    if (chosen.includes("chat")) await refreshed().catch(console.error);
    if (cloudSnapshots && completed.length) {
      const chat = completed.includes(SECTIONS.chat) ? selection.chat : [];
      const motifParts = completed.includes(SECTIONS.motif) ? selection.motif : [];
      acceptRestoredCloudRevisions(obr, cloudSnapshots.filter(({ part, data }) =>
        part === "sounds" ? motifParts.includes("sounds") : chat.includes(part) &&
          (part !== "characters" || !data.planner || chat.includes("planner"))));
      requestCloudCheck(obr);
    }
  }));
  obr.scene.onReadyChange(() => {
    if (!reviewed) return;
    reviewed = undefined;
    sync();
    status.textContent = "The scene changed. Choose the backup file again for a new preview.";
  });
  sync();
}

import { setupPlanner } from "./combat-planner.js?v=4.8.11";
import OBR, { buildImage } from "./obr.js";
import { characterLibraryKey, playerCharacterForTemplate, readCharacterLibrary } from "./player-characters.js?v=4.8.11";
import { ABILITIES, SKILL_ABILITIES, abilitySaveModifier, checkModifier, readTokenStats, signedBonus, TOKEN_STATS } from "./stats.js?v=4.8.11";
import {
  TOKEN_LIBRARY, addLibraryFolder, deleteLibraryFolder, importSavedLibraryCharacters, libraryFolders, libraryView,
  moveLibraryEntry, placeLibraryToken, removeLibraryEntry, saveLibrarySelection, watchTokenLibrary,
} from "./token-library.js?v=4.8.11";

const params = new URL(location.href).searchParams;
const anchor = { x: Number(params.get("left")), y: Number(params.get("top")) };
const $ = id => document.getElementById(id);
const options = $("options");
let path = [];
let selected;
let organizing;
let context;
let removal;
let epoch = 0;
let busy = false;

function button(label, handler) {
  const control = document.createElement("button");
  control.type = "button";
  control.textContent = label;
  control.onclick = handler;
  return control;
}

const report = text => { $("status").textContent = text; };
async function run(callback) {
  if (busy) return;
  const at = epoch;
  busy = true;
  try { await callback(() => epoch === at); }
  catch (error) { report(error.message || "Couldn’t update the token library."); }
  finally { busy = false; }
}

function displayedEntry(entry, library) {
  const character = entry && playerCharacterForTemplate(library, entry.id);
  return character ? { ...entry, art: character.art } : entry;
}

function artwork(entry) {
  if (!entry.art.image.mime.startsWith("image/")) return;
  const img = document.createElement("img");
  img.src = entry.art.image.url;
  img.alt = "";
  img.draggable = false;
  return img;
}

function renderPreview(template, library = readCharacterLibrary(OBR)) {
  const entry = displayedEntry(template, library);
  const preview = $("preview");
  preview.replaceChildren();
  preview.hidden = !entry;
  if (!entry) return;
  const image = artwork(entry);
  if (image) preview.append(image);
  const { stats, name } = entry.art.token;
  const details = readTokenStats({ metadata: { [TOKEN_STATS]: stats } });
  const title = document.createElement("h2");
  title.textContent = name + " · Level " + details.details.level;
  preview.append(title);
  const summary = document.createElement("p");
  const { ac, maxHP, spellDC, proficiency } = details.details;
  summary.textContent = [
    "AC " + ac,
    ...(maxHP === undefined ? [] : ["Max HP " + maxHP]),
    "Spell DC " + spellDC,
    "Spell level " + details.details.spellLevel,
    "Proficiency " + signedBonus(proficiency),
  ].join(" · ");
  preview.append(summary);
  const abilities = document.createElement("dl");
  abilities.className = "preview-abilities";
  for (const [key, fullName] of Object.entries(ABILITIES)) {
    const stat = document.createElement("div");
    const label = document.createElement("dt");
    label.textContent = key.toUpperCase();
    label.title = fullName;
    const value = document.createElement("dd");
    value.textContent = details.scores[key] + " (" + signedBonus(details.modifiers[key]) + ")";
    const save = document.createElement("dd");
    save.textContent = "Save " + signedBonus(abilitySaveModifier(details, key));
    stat.append(label, value, save);
    abilities.append(stat);
  }
  preview.append(abilities);
  const skills = document.createElement("details");
  const heading = document.createElement("summary");
  heading.textContent = "Skill bonuses";
  const list = document.createElement("p");
  list.textContent = Object.keys(SKILL_ABILITIES).map(skill => skill + " " + signedBonus(checkModifier(details, skill))).join(" · ");
  skills.append(heading, list);
  preview.append(skills);
  preview.append(button("Place linked at center", () => placeAtCenter(entry.id, true)));
}

async function placeAtCenter(id, linked) {
  return run(async current => {
    const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
    const position = await OBR.viewport.inverseTransformPoint({ x: w / 2, y: h / 2 });
    await placeLibraryToken(OBR, buildImage, id, position, linked, current);
    report(linked ? "Token ready." : "Non-persistent copy placed.");
  });
}

function browse(next) {
  path = next;
  selected = undefined;
  $("search").value = "";
  $("filter").value = "";
  render();
}

function attachPlacement(tile, entry) {
  let drag;
  tile.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, epoch };
    tile.setPointerCapture(event.pointerId);
  };
  tile.onpointercancel = () => { drag = undefined; };
  tile.onlostpointercapture = () => { drag = undefined; };
  tile.onpointerup = event => {
    const start = drag;
    drag = undefined;
    if (start?.id !== event.pointerId || start.epoch !== epoch ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) return;
    if (event.clientX >= 0 && event.clientY >= 0 &&
        event.clientX < innerWidth && event.clientY < innerHeight) return;
    void run(async current => {
      const point = { x: anchor.x + event.clientX, y: anchor.y + event.clientY };
      const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
      if (point.x < 0 || point.y < 0 || point.x >= w || point.y >= h) return;
      const position = await OBR.viewport.inverseTransformPoint(point);
      await placeLibraryToken(OBR, buildImage, entry.id, position, true, current);
      report("Token ready.");
    });
  };
  tile.oncontextmenu = event => openOptions(event, { entry });
}

function openOptions(event, target) {
  event.preventDefault();
  context = target;
  if (target.entry) {
    selected = target.entry.id;
    renderPreview(target.entry);
  }
  for (const id of ["place-copy", "move-token", "remove-token"]) $(id).hidden = !target.entry;
  $("delete-folder").hidden = !target.folder;
  if (options.matches(":popover-open")) options.hidePopover();
  options.showPopover();
  options.style.left = Math.max(0, Math.min(event.clientX, innerWidth - options.offsetWidth)) + "px";
  options.style.top = Math.max(0, Math.min(event.clientY, innerHeight - options.offsetHeight)) + "px";
}

function render() {
  const library = readCharacterLibrary(OBR);
  $("import-roster").hidden = library.characters.every(character => library.tokens?.some(entry => entry.id === character.id || entry.id === character.templateId));
  const breadcrumb = $("path");
  breadcrumb.replaceChildren(button("tokens", () => browse([])));
  path.forEach((part, index) => breadcrumb.append("›", button(part, () => browse(path.slice(0, index + 1)))));
  const { children, entries } = libraryView(library, path, $("search").value, $("filter").value);
  const list = $("entries");
  list.replaceChildren();
  for (const name of children) {
    const folder = button(name, () => browse([...path, name]));
    folder.className = "folder";
    folder.oncontextmenu = event => openOptions(event, { folder: [...path, name] });
    list.append(folder);
  }
  for (const entry of entries) {
    const display = displayedEntry(entry, library);
    const token = button(display.art.token.name, () => {
      const previous = list.querySelector('[aria-pressed="true"]');
      if (previous) previous.setAttribute("aria-pressed", "false");
      token.setAttribute("aria-pressed", "true");
      selected = entry.id;
      renderPreview(entry);
    });
    token.className = "token";
    token.setAttribute("aria-pressed", String(selected === entry.id));
    const thumb = artwork(display);
    if (thumb) token.prepend(thumb);
    if ($("search").value) token.title = ["tokens", ...entry.path].join(" › ");
    attachPlacement(token, entry);
    list.append(token);
  }
  if (!children.length && !entries.length) list.textContent = "No tokens here.";
  renderPreview(entries.find(entry => entry.id === selected));
}

function editFolder(entry) {
  $("remove-form").hidden = true;
  $("organize").hidden = false;
  organizing = entry?.id;
  $("folder-label").hidden = $("folder").hidden = Boolean(entry);
  $("folder").required = !entry;
  $("destination-label").hidden = $("destination").hidden = !entry;
  if (!entry) {
    $("folder").value = "";
    $("folder").focus();
    return;
  }
  const select = $("destination");
  select.replaceChildren(...libraryFolders(readCharacterLibrary(OBR)).map(folder =>
    new Option(["tokens", ...folder].join(" › "), JSON.stringify(folder))));
  select.value = JSON.stringify(entry.path);
  select.focus();
}

function confirmRemoval(target) {
  options.hidePopover();
  $("organize").hidden = true;
  removal = target;
  $("remove-message").textContent = target.entry
    ? "Remove " + target.entry.art.token.name + " from the library? Placed copies stay on the map."
    : "Delete " + target.folder.at(-1) + "? Tokens and subfolders move up one level.";
  $("confirm-remove").textContent = target.entry ? "Remove token" : "Delete folder";
  $("remove-form").hidden = false;
  $("cancel-remove").focus();
}

OBR.onReady(async () => {
  try {
    if (await OBR.player.getRole() !== "GM") return report("The token library is for GMs.");
    setupPlanner(OBR,params.get("tab"));
    watchTokenLibrary(OBR, params.get("window"));
    OBR.scene.onReadyChange(() => { epoch++; });
    window.addEventListener("pagehide", () => { epoch++; }, { once: true });
    $("close").onclick = () => OBR.popover.close(TOKEN_LIBRARY);
    document.addEventListener("keydown", event => {
      if (event.key === "F5" || event.key === "Escape" && !options.matches(":popover-open") && $("organize").hidden && $("remove-form").hidden) {
        event.preventDefault();
        void OBR.popover.close(TOKEN_LIBRARY);
      }
    });
    $("search").oninput = $("filter").onchange = render;
    $("create").onclick = () => editFolder();
    $("cancel").onclick = () => { $("organize").hidden = true; };
    $("cancel-remove").onclick = () => { $("remove-form").hidden = true; };
    $("remove-form").onsubmit = event => {
      event.preventDefault();
      const target = removal;
      void run(async current => {
        if (target.entry) {
          await removeLibraryEntry(OBR, target.entry.id, current);
          selected = undefined;
          report("Token removed from the library.");
        } else {
          await deleteLibraryFolder(OBR, target.folder, current);
          report("Folder deleted. Its contents moved up.");
        }
        $("remove-form").hidden = true;
        render();
      });
    };
    $("import-roster").onclick = () => run(async current => {
      const count = await importSavedLibraryCharacters(OBR, current);
      report(count + (count === 1 ? " saved character imported." : " saved characters imported."));
      render();
    });
    $("save-token").onclick = () => run(async current => {
      selected = (await saveLibrarySelection(OBR, path, current)).id;
      $("search").value = $("filter").value = "";
      report("Saved as a linked library token.");
      render();
    });
    $("place-copy").onclick = () => {
      options.hidePopover();
      if (context?.entry) void placeAtCenter(context.entry.id, false);
    };
    $("move-token").onclick = () => {
      options.hidePopover();
      if (context?.entry) editFolder(context.entry);
    };
    $("remove-token").onclick = () => confirmRemoval(context);
    $("delete-folder").onclick = () => confirmRemoval(context);
    $("organize").onsubmit = event => {
      event.preventDefault();
      void run(async current => {
        const value = $("folder").value.trim();
        if (organizing) {
          await moveLibraryEntry(OBR, organizing, JSON.parse($("destination").value), current);
        } else {
          await addLibraryFolder(OBR, [...path, value], current);
        }
        $("organize").hidden = true;
        render();
        report("Library updated.");
      });
    };
    window.addEventListener("storage", event => {
      if (event.key === characterLibraryKey(OBR)) render();
    });
    render();
  } catch (error) { report(error.message); }
});

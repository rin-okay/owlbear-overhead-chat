import OBR, { buildImage } from "./obr.js?v=4.2.2";
import { characterLibraryKey, readCharacterLibrary } from "./player-characters.js?v=4.5.37";
import { SKILLS } from "./skills.js?v=4.5.0";
import {
  TOKEN_LIBRARY, addLibraryFolder, importSavedLibraryCharacters, libraryView, moveLibraryEntry, placeLibraryToken, saveLibrarySelection, watchTokenLibrary,
} from "./token-library.js?v=4.5.37";

const params = new URL(location.href).searchParams;
const anchor = { x: Number(params.get("left")), y: Number(params.get("top")) };
const $ = id => document.getElementById(id);
const options = $("options");
let path = [];
let selected;
let organizing;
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

function artwork(entry) {
  if (!entry.art.image.mime.startsWith("image/")) return;
  const img = document.createElement("img");
  img.src = entry.art.image.url;
  img.alt = "";
  img.draggable = false;
  return img;
}

function renderPreview(entry) {
  const preview = $("preview");
  preview.replaceChildren();
  preview.hidden = !entry;
  if (!entry) return;
  const image = artwork(entry);
  if (image) preview.append(image);
  const { stats, grants, setup, catalog, name } = entry.art.token;
  const paragraph = text => {
    const p = document.createElement("p");
    p.textContent = text;
    preview.append(p);
  };
  paragraph(name + " · AC " + stats.details.ac +
    (stats.details.maxHP === undefined ? "" : " · " + stats.details.maxHP + " max HP"));
  const assignments = ["weaponsByToken", "rangedWeaponsByToken", "spellsByToken", "customSkillsByToken"].flatMap(key => grants[key] ?? []);
  const labels = [...new Set(assignments)].map(id => catalog[id]?.name ?? setup.combatDefinitions?.[id]?.name ??
    SKILLS[id]?.name ?? id);
  labels.push(...Object.values(setup.genericActions ?? {}).map(action => action.name),
    ...Object.values(setup.conditionDefinitions ?? {}).map(effect => effect.name));
  if (labels.length) paragraph(labels.join(", "));
  preview.append(button("Place linked at center", () => placeAtCenter(entry.id, true)));
}

async function placeAtCenter(id, linked) {
  return run(async current => {
    const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
    const position = await OBR.viewport.inverseTransformPoint({ x: w / 2, y: h / 2 });
    await placeLibraryToken(OBR, buildImage, id, position, linked, current);
    report(linked ? "Linked token placed." : "Non-persistent copy placed.");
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
      report("Linked token placed.");
    });
  };
  tile.oncontextmenu = event => {
    event.preventDefault();
    selected = entry.id;
    renderPreview(entry);
    if (options.matches(":popover-open")) options.hidePopover();
    options.style.left = Math.max(0, Math.min(event.clientX, innerWidth - 190)) + "px";
    options.style.top = Math.max(0, Math.min(event.clientY, innerHeight - 68)) + "px";
    options.showPopover();
  };
}

function render() {
  const library = readCharacterLibrary(OBR);
  $("import-roster").hidden = library.characters.every(character => library.tokens?.some(entry => entry.id === character.id));
  const breadcrumb = $("path");
  breadcrumb.replaceChildren(button("tokens", () => browse([])));
  path.forEach((part, index) => breadcrumb.append("›", button(part, () => browse(path.slice(0, index + 1)))));
  const { children, entries } = libraryView(library, path, $("search").value, $("filter").value);
  const list = $("entries");
  list.replaceChildren();
  for (const name of children) {
    const folder = button(name, () => browse([...path, name]));
    folder.className = "folder";
    list.append(folder);
  }
  for (const entry of entries) {
    const token = button(entry.art.token.name, () => {
      const previous = list.querySelector('[aria-pressed="true"]');
      if (previous) previous.setAttribute("aria-pressed", "false");
      token.setAttribute("aria-pressed", "true");
      selected = entry.id;
      renderPreview(entry);
    });
    token.className = "token";
    token.setAttribute("aria-pressed", String(selected === entry.id));
    const thumb = artwork(entry);
    if (thumb) token.prepend(thumb);
    if ($("search").value) token.title = ["tokens", ...entry.path].join(" › ");
    attachPlacement(token, entry);
    list.append(token);
  }
  if (!children.length && !entries.length) list.textContent = "No tokens here.";
  renderPreview(entries.find(entry => entry.id === selected));
}

function editFolder(entry) {
  $("organize").hidden = false;
  organizing = entry?.id;
  $("folder-label").textContent = entry ? "Folder path" : "Folder name";
  $("folder").required = !entry;
  $("folder").value = entry?.path.join(" / ") ?? "";
  $("folder").focus();
}

OBR.onReady(async () => {
  try {
    if (await OBR.player.getRole() !== "GM") return report("The token library is for GMs.");
    watchTokenLibrary(OBR, params.get("window"));
    OBR.scene.onReadyChange(() => { epoch++; });
    window.addEventListener("pagehide", () => { epoch++; }, { once: true });
    $("close").onclick = () => OBR.popover.close(TOKEN_LIBRARY);
    document.addEventListener("keydown", event => {
      if (event.key === "F5" || event.key === "Escape" && !options.matches(":popover-open") && $("organize").hidden) {
        event.preventDefault();
        void OBR.popover.close(TOKEN_LIBRARY);
      }
    });
    $("search").oninput = $("filter").onchange = render;
    $("create").onclick = () => editFolder();
    $("cancel").onclick = () => { $("organize").hidden = true; };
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
      if (selected) void placeAtCenter(selected, false);
    };
    $("move-token").onclick = () => {
      options.hidePopover();
      const entry = readCharacterLibrary(OBR).tokens?.find(token => token.id === selected);
      if (entry) editFolder(entry);
    };
    $("organize").onsubmit = event => {
      event.preventDefault();
      void run(async current => {
        const value = $("folder").value.trim();
        if (organizing) {
          await moveLibraryEntry(OBR, organizing, value ? value.split("/").map(part => part.trim()) : [], current);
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

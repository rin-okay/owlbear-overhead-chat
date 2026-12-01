import {
  activeConditions, activateCondition, linkedSpellCondition, CONDITION_MARKERS, CONDITION_MODES, CONDITION_SCOPES,
  conditionCatalog, conditionGrants, decrementCondition, formatConditionDice, grantCondition, mayControlConditions,
  normalizeCondition, parseConditionDice, saveCondition, saveSpellCondition,
} from "./conditions.js?v=3.6.0";
import { SKILLS, SPELLS } from "./skills.js?v=3.6.0";
import { ABILITIES } from "./stats.js?v=3.6.0";

const capitalize = text => text[0].toUpperCase() + text.slice(1);
const element = (tag, text) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
};
function button(text, run) {
  const control = element("button", text);
  control.type = "button";
  control.addEventListener("click", run);
  return control;
}
function labeled(parent, text, control) {
  const label = element("label", text);
  control.setAttribute("aria-label", text);
  label.append(control);
  parent.append(label);
  return control;
}
function select(values) {
  const input = element("select");
  input.append(...values.map(([value, label]) => new Option(label, value)));
  return input;
}
function number(min, max) {
  const input = element("input");
  Object.assign(input, { type: "number", min, max, step: 1, required: true });
  return input;
}
function commitButton(text) {
  const input = element("button", text);
  input.type = "submit";
  return input;
}

export function setupConditionControls(obr, container) {
  const activeList = container.querySelector("[data-active-effects]");
  const controls = container.querySelector("[data-effect-controls]");
  const status = container.querySelector("[data-effect-status]");
  let token;
  let catalog = conditionCatalog({});
  let role;
  let permissions = [];
  let revision = 0;
  let busy = false;
  let selectedGrant = "";
  let signature;
  const grants = select([]);
  const start = button("Activate", () => run((id, current) => activateCondition(obr, id, grants.value, current)));
  grants.setAttribute("aria-label", "Granted effect");
  grants.onchange = () => { selectedGrant = grants.value; start.disabled = !grants.value; };
  controls.append(grants, start);

  function render() {
    const granted = conditionGrants(token, catalog);
    const active = activeConditions(token);
    const permitted = mayControlConditions({ id: obr.player.id, role }, token, permissions);
    const next = JSON.stringify([token?.id, granted, active, permitted, busy]);
    if (next === signature) return;
    signature = next;
    container.hidden = !token;
    controls.hidden = !permitted || !granted.length;
    if (!granted.some(({ id }) => id === selectedGrant)) selectedGrant = "";
    grants.replaceChildren(new Option("Select an effect", ""), ...granted.map(({ id, definition }) =>
      new Option(definition.name, id)));
    grants.value = selectedGrant;
    grants.disabled = busy;
    start.disabled = busy || !selectedGrant;
    activeList.replaceChildren(...active.map(entry => {
      const row = element("li");
      row.append(element("span", entry.definition.name + " · " + entry.definition.kind + " · " + entry.remaining + " remaining"));
      if (permitted) {
        const down = button("−1", () => run((id, current) => decrementCondition(obr, id, entry.instance, current)));
        down.disabled = busy;
        down.setAttribute("aria-label", "Decrement " + entry.definition.name + " duration");
        row.append(down);
      }
      return row;
    }));
    if (!active.length) activeList.append(element("li", "No active buffs or debuffs."));
  }

  async function run(change) {
    if (!token || busy) return;
    const id = token.id;
    const prior = revision;
    const current = () => revision === prior;
    busy = true;
    status.textContent = "";
    render();
    try { await change(id, current); }
    catch (error) { if (current()) status.textContent = error.message; }
    finally { busy = false; render(); }
  }

  async function refreshAccess() {
    const next = await Promise.all([obr.player.getRole(), obr.room.getPermissions(), obr.room.getMetadata()]);
    [role, permissions] = next;
    catalog = conditionCatalog(next[2]);
    render();
  }
  const refresh = () => void refreshAccess().catch(error => { status.textContent = error.message; });
  obr.room.onMetadataChange(metadata => { catalog = conditionCatalog(metadata); render(); });
  obr.room.onPermissionsChange(refresh);
  obr.player.onChange(refresh);
  refresh();
  return (next) => {
    if (token?.id !== next?.id) { revision++; status.textContent = ""; selectedGrant = ""; }
    token = next;
    render();
  };
}

function diceValue(dice) { return formatConditionDice(dice).replace(/^\+/, ""); }

function adjustmentFields(parent, title, hasMode = true) {
  const row = element("fieldset");
  row.className = "condition-adjustment";
  row.append(element("legend", title));
  const mode = hasMode ? labeled(row, title + " roll mode", select(CONDITION_MODES.map(key => [key, capitalize(key)]))) : undefined;
  const flat = labeled(row, title + " flat modifier", number(-99, 99));
  const dice = labeled(row, title + " dice", element("input"));
  dice.maxLength = 55;
  dice.placeholder = "+1d4 or -1d4";
  parent.append(row);
  return {
    fill(value) {
      if (mode) mode.value = value?.mode ?? "normal";
      flat.value = value?.flat ?? 0;
      dice.value = diceValue(value?.dice ?? []);
    },
    read() { return { ...(mode ? { mode: mode.value } : {}), flat: flat.valueAsNumber, dice: parseConditionDice(dice.value) }; },
  };
}

export function setupGMConditionPanel(obr, { onCreate, current, report }) {
  const results = document.querySelector("#condition-results");
  const options = document.querySelector("#condition-options");
  const editor = document.querySelector("#effect-definition");
  const bindings = document.querySelector("#effect-spell-binding");
  const spell = bindings.elements.namedItem("spell");
  const assigned = bindings.elements.namedItem("condition");
  const recipients = bindings.elements.namedItem("target");
  const recipientLabel = recipients.closest("label");
  spell.append(...SPELLS.filter(id => id !== "sleep").map(id => new Option(capitalize(SKILLS[id].name), id)));
  spell.value = "bless";
  const menu = document.querySelector("#condition-menu");
  const props = editor.querySelector(".condition-adjustments");
  const attack = adjustmentFields(props, "Attack rolls");
  const damage = adjustmentFields(props, "Damage", false);
  const saveFields = Object.fromEntries([["all", "All saves"], ...Object.entries(ABILITIES).map(([key, name]) =>
    [key, capitalize(name) + " saves"])].map(([key, name]) => [key, adjustmentFields(props, name)]));

  const fields = editor.elements;
  const marker = fields.namedItem("marker");
  marker.append(new Option("No animation", ""), new Option("Bless loop", "bless"),
    ...Object.entries(CONDITION_MARKERS).map(([id, name]) => new Option(capitalize(name) + " marker", id)));
  fields.namedItem("scope").append(...Object.entries(CONDITION_SCOPES).map(([id, name]) => new Option(name, id)));
  let metadata;
  let catalog = conditionCatalog();
  let editing;
  let menuId;
  let token;
  let enabled = false;
  let sideId;
  let last;
  let changing = false;

  function fill(id, copy = false) {
    const def = catalog[id];
    const title = def ? def.name + (copy ? " copy" : "") : "";
    editing = def && !copy ? id : undefined;
    editor.querySelector("h2").textContent = editing ? "Edit " + def.name : "Create a buff or debuff";
    fields.namedItem("name").value = title.slice(0, 60);
    fields.namedItem("kind").value = def?.kind ?? "buff";
    fields.namedItem("duration").value = def?.duration ?? 1;
    marker.value = def?.marker ?? "";
    fields.namedItem("scope").value = def?.damage.scope ?? "any";
    fields.namedItem("consume").checked = def?.damage.consume ?? false;
    attack.fill(def?.attack);
    damage.fill(def?.damage);
    for (const [key, control] of Object.entries(saveFields)) control.fill(def?.saves[key]);
  }

  const create = (id, copy) => { fill(id, copy); onCreate(); };
  const face = (id) => {
    sideId = id;
    options.replaceChildren();
    options.hidden = !id || !token || !Object.hasOwn(catalog, id);
    if (options.hidden) return;
    const def = conditionGrants(token, catalog).find(entry => entry.id === id)?.definition ?? catalog[id];
    const header = element("h3", def.name + " grant");
    const panel = element("form");
    const duration = labeled(panel, "Duration", number(1, 999));
    duration.value = def.duration;
    const dose = adjustmentFields(panel, "Damage", false);
    dose.fill(def.damage);
    const apply = commitButton("Save grant");
    panel.append(apply, button("Cancel", () => face(undefined)));
    panel.onsubmit = event => {
      event.preventDefault();
      void change(async () => {
        const idAtStart = token.id;
        await grantCondition(obr, idAtStart, id, { duration: duration.valueAsNumber, damage: dose.read() },
          () => enabled && token?.id === idAtStart);
        face(undefined);
      });
    };
    options.append(header, panel);
  };

  async function change(run) {
    if (!enabled || changing) return;
    changing = true;
    try { await run(); }
    catch (error) { report(error.message); }
    finally { changing = false; }
  }

  document.querySelector("#new-condition").onclick = () => fill();
  editor.onsubmit = event => {
    event.preventDefault();
    void change(async () => {
      const read = field => fields.namedItem(field);
      const value = normalizeCondition({
        name: read("name").value, kind: read("kind").value, duration: read("duration").valueAsNumber,
        marker: marker.value, attack: attack.read(), damage: { ...damage.read(), scope: read("scope").value, consume: read("consume").checked },
        saves: Object.fromEntries(Object.entries(saveFields).map(([key, control]) => [key, control.read()])
          .filter(([, value]) => value.flat || value.dice.length || value.mode !== "normal")),
      });
      const id = editing ?? "condition-" + crypto.randomUUID();
      const stillHere = current();
      await saveCondition(obr, id, value, { current: stillHere });
      editing = id;
      report(value.name + " saved.");
    });
  };
  spell.onchange = showBinding;
  bindings.onsubmit = event => {
    event.preventDefault();
    void change(async () => {
      const id = assigned.value;
      const spellId = spell.value;
      await saveSpellCondition(obr, spellId, id, spellId === "bless" ? "bless" : recipients.value, current());
      report(id ? capitalize(SKILLS[spellId].name) + " now applies " + catalog[id].name + "."
        : "Effect link removed from " + SKILLS[spellId].name + ".");
    });
  };

  function showBinding() {
    const link = linkedSpellCondition(metadata, spell.value, catalog);
    const bless = spell.value === "bless";
    assigned.replaceChildren(...(bless ? [] : [new Option("No effect", "")]),
      ...Object.entries(catalog).map(([id, def]) => new Option(def.name, id)));
    assigned.value = link?.id ?? "";
    recipients.value = link?.target === "hit" ? "hit" : "caster";
    const hitOption = recipients.querySelector('[value="hit"]');
    const skill = SKILLS[spell.value];
    hitOption.disabled = !skill || !(skill.range || skill.cone || skill.meleeReach) || skill.location === "teleport";
    if (hitOption.disabled) recipients.value = "caster";
    recipientLabel.hidden = bless;
    recipients.disabled = bless || !enabled;
  }

  menu.querySelector('[data-edit-effect]').onclick = () => { menu.hidePopover(); create(menuId, false); };
  menu.querySelector('[data-copy-effect]').onclick = () => { menu.hidePopover(); create(menuId, true); };

  function refresh() {
    const grants = new Map(conditionGrants(token, catalog).map(row => [row.id, row.definition]));
    const signature = JSON.stringify([catalog, [...grants], token?.id, enabled, SPELLS.map(id => {
      const link = linkedSpellCondition(metadata, id, catalog);
      return [link?.id, link?.target];
    })]);
    if (signature === last) return;
    last = signature;
    const elements = [];
    for (const [id, def] of Object.entries(catalog).sort(([, a], [, b]) => a.name.localeCompare(b.name))) {
      const row = element("li");
      const check = element("input");
      check.type = "checkbox";
      check.checked = grants.has(id);
      check.disabled = !token || !enabled;
      check.setAttribute("aria-label", "Grant " + def.name);
      check.onchange = () => {
        void change(async () => {
          const tokenId = token.id;
          try { await grantCondition(obr, tokenId, id, check.checked ? {} : null, () => enabled && token?.id === tokenId); }
          catch (error) { check.checked = grants.has(id); throw error; }
        });
      };
      const settings = button(def.name + " · " + def.kind, () => face(id));
      settings.disabled = !enabled || !token;
      const more = button("Options", event => openMenu(id, event.currentTarget.getBoundingClientRect()));
      more.disabled = !enabled;
      more.setAttribute("aria-label", "Options for " + def.name);
      row.append(check, settings, more);
      row.oncontextmenu = event => {
        if (!enabled) return;
        event.preventDefault();
        openMenu(id, { left: event.clientX, bottom: event.clientY });
      };
      elements.push(row);
    }
    results.replaceChildren(...elements);
    for (const control of bindings.elements) control.disabled = !enabled;
    showBinding();
    for (const control of editor.elements) control.disabled = !enabled;
  }

  function openMenu(id, { left, bottom }) {
    menuId = id;
    if (!menu.matches(":popover-open")) menu.showPopover();
    menu.style.left = Math.max(4, Math.min(left, window.innerWidth - menu.offsetWidth - 4)) + "px";
    menu.style.top = Math.max(4, Math.min(bottom, window.innerHeight - menu.offsetHeight - 4)) + "px";
    menu.querySelector('button').focus();
  }

  function readRoom(next) {
    metadata = next;
    catalog = conditionCatalog(metadata);
    refresh();
  }
  fill();
  obr.room.onMetadataChange(readRoom);
  void obr.room.getMetadata().then(readRoom).catch(error => report(error.message));
  return (next, usable) => {
    if (next?.id !== token?.id || !usable && enabled) sideId = undefined;
    token = next;
    enabled = usable;
    if (!sideId) options.hidden = true;
    refresh();
  };
}

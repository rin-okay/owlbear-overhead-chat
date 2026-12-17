import { chronicleTokenLabel, matchesGrantFilters } from "./chronicle-source.js?v=4.9.11";
import { DAMAGE_TYPES } from "./combat-catalog.js?v=4.9.11";
import {
  ABILITY_CHECK_MODES, INCOMING_ATTACK_MODES, activeConditions, activateCondition, linkedSpellCondition, CONDITION_MARKERS, CONDITION_TEXT_MARKER, CONDITION_MODES, CONDITION_SCOPES,
  changeConditionStacks, conditionCatalog, conditionGrants, conditionTiming, conditionUsesIncrement, decrementCondition,
  formatConditionDice, formatConditionModifier, grantCondition, MAX_CONDITION_STACKS, mayControlConditions, removeActiveCondition,
  normalizeCondition, parseConditionDice, parseConditionModifier, saveCondition, saveSpellCondition,
} from "./conditions.js?v=4.9.11";
import { SKILLS, SPELLS } from "./skills.js?v=4.9.11";
import { ABILITIES } from "./stats.js?v=4.9.11";
import { tokenProfile } from "./token-profile.js?v=4.9.11";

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

export function conditionStackControls(entry, disabled, change) {
  if (!conditionUsesIncrement(entry.definition)) return;
  const group = element("span");
  group.className = "condition-stack-controls";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", entry.definition.name + " stacks");
  const count = entry.stacks ?? 1;
  const minus = button("−", () => change(-1));
  const plus = button("+", () => change(1));
  minus.setAttribute("aria-label", "Remove one stack of " + entry.definition.name);
  plus.setAttribute("aria-label", "Add one stack of " + entry.definition.name);
  minus.disabled = disabled;
  plus.disabled = disabled || count >= MAX_CONDITION_STACKS;
  group.append(minus, element("span", String(count)), plus);
  return group;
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
      const manual = conditionTiming(entry) === "manual";
      row.append(element("span", entry.definition.name + " · " + entry.definition.kind + " · " +
        (manual ? "Until removed" : entry.remaining + " remaining")));
      if (permitted) {
        const stacks = conditionStackControls(entry, busy,
          delta => run((id, current) => changeConditionStacks(obr, id, entry.instance, delta, current)));
        if (stacks) row.append(stacks);
        const change = manual ? removeActiveCondition : decrementCondition;
        const down = button(manual ? "Remove" : "−1", () => run((id, current) => change(obr, id, entry.instance, current)));
        down.disabled = busy;
        down.setAttribute("aria-label", manual ? "Remove " + entry.definition.name : "Decrement " + entry.definition.name + " duration");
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
  const mode = hasMode ? labeled(row, "Roll mode", select(CONDITION_MODES.map(key => [key, capitalize(key)]))) : undefined;
  const flat = labeled(row, "Modifier (±INC per stack)", element("input"));
  flat.maxLength = 16;
  flat.placeholder = "−INC or 2 + INC";
  const dice = labeled(row, "Dice", element("input"));
  dice.maxLength = 55;
  dice.placeholder = "+1d4 or -1d4";
  parent.append(row);
  return {
    row,
    show(visible) { row.hidden = row.disabled = !visible; },
    fill(value) {
      if (mode) mode.value = value?.mode ?? "normal";
      flat.value = formatConditionModifier(value);
      dice.value = diceValue(value?.dice ?? []);
    },
    draft() { return { mode: mode?.value, flat: flat.value, dice: dice.value }; },
    restore(draft) {
      if (mode) mode.value = draft.mode;
      flat.value = draft.flat;
      dice.value = draft.dice;
    },
    read() {
      const modifier = parseConditionModifier(flat.value);
      return { ...(mode ? { mode: mode.value } : {}), flat: modifier.flat,
        ...(modifier.inc ? { inc: modifier.inc } : {}), dice: parseConditionDice(dice.value) };
    },
  };
}

const hasAdjustment = value => Boolean(value && (value.flat || value.inc || value.dice.length || value.mode !== "normal"));

function damageType(parent) {
  return labeled(parent, "Damage type", select([["", "Match attack"], ...DAMAGE_TYPES.map(type => [type, capitalize(type)])]));
}

export function setupEffectAdjustments(editor, prefix = "effect") {
  const field = name => editor.querySelector('[name="' + name + '"]');
  const props = editor.querySelector(".condition-adjustments");
  const trigger = editor.querySelector(".condition-damage-trigger");
  const enabled = Object.fromEntries(["attack", "damage", "saves"].map(kind => [kind, field("has-" + kind)]));
  const other = element("div");
  other.className = "condition-checks";
  const incomingAttack = labeled(other, "Attacks against this token", select(INCOMING_ATTACK_MODES.map(mode => [
    mode, mode === "prone" ? "Advantage within 5 ft, disadvantage farther away" : mode === "normal" ? "No modifier" : capitalize(mode),
  ])));
  const abilityCheck = labeled(other, "Ability checks", select(ABILITY_CHECK_MODES.map(mode => [
    mode, mode === "fail-sight" ? "Fail checks that require sight" : mode === "normal" ? "No modifier" : capitalize(mode),
  ])));
  let presetRules = {};

  const scope = field("scope");
  const consume = field("consume");
  scope.append(...Object.entries(CONDITION_SCOPES).map(([id, name]) => new Option(name, id)));
  const attack = adjustmentFields(props, "Attack rolls");
  attack.row.id = prefix + "-attack-options";
  const damage = adjustmentFields(props, "Damage rolls", false);
  damage.row.id = prefix + "-damage-options";
  const type = damageType(damage.row);
  damage.row.append(trigger);

  const saves = element("fieldset");
  saves.id = prefix + "-save-options";
  saves.className = "condition-save-options";
  saves.append(element("legend", "Saving throws"));
  const choices = element("div");
  choices.className = "condition-checks";
  const checkbox = (parent, title) => {
    const input = element("input");
    input.type = "checkbox";
    const label = element("label");
    label.className = "check";
    label.append(input, title);
    parent.append(label);
    return input;
  };
  const saveLabels = { all: "All saves", ...Object.fromEntries(Object.entries(ABILITIES).map(([key, name]) => [key, capitalize(name)])) };
  const picked = Object.fromEntries(Object.entries(saveLabels).map(([key, name]) => [key, checkbox(choices, name)]));
  saves.append(choices);
  const individually = checkbox(saves, "Assign saves individually");
  const shared = adjustmentFields(saves, "Shared save modifiers");
  const rows = Object.fromEntries(Object.entries(saveLabels).map(([key, name]) =>
    [key, adjustmentFields(saves, key === "all" ? "All saves · base modifiers" : name + " save")]));
  props.append(saves, other);
  let individualDrafts = false;
  const selected = () => Object.keys(picked).filter(key => picked[key].checked);

  function refresh() {
    attack.show(enabled.attack.checked);
    damage.show(enabled.damage.checked);
    saves.hidden = saves.disabled = !enabled.saves.checked;
    if (saves.hidden) return;
    const separate = individually.checked;
    shared.show(!separate && selected().length > 0);
    for (const [key, row] of Object.entries(rows)) {
      picked[key].disabled = key !== "all" && !separate && picked.all.checked;
      row.show(separate && picked[key].checked);
    }
  }

  for (const field of [...Object.values(enabled), ...Object.values(picked)]) field.addEventListener("change", refresh);
  individually.addEventListener("change", () => {
    if (individually.checked && !individualDrafts) {
      const draft = shared.draft();
      for (const row of Object.values(rows)) row.restore(draft);
      individualDrafts = true;
    }
    refresh();
  });

  return {
    fill(def) {
      incomingAttack.value = def?.incomingAttack ?? "normal";
      abilityCheck.value = def?.abilityCheck ?? "normal";
      const { criticalNear, preventsAttacks, strengthAttack } = def ?? {};
      presetRules = { criticalNear, preventsAttacks, strengthAttack };
      enabled.attack.checked = hasAdjustment(def?.attack);
      enabled.damage.checked = hasAdjustment(def?.damage) || Boolean(def?.damage.consume);
      attack.fill(def?.attack);
      damage.fill(def?.damage);
      scope.value = def?.damage.scope ?? "any";
      type.value = def?.damage.type ?? "";
      consume.checked = def?.damage.consume ?? false;
      const existing = Object.entries(def?.saves ?? {}).filter(([, value]) => hasAdjustment(value));
      const byKey = new Map(existing);
      const first = byKey.get("all") ?? existing[0]?.[1];
      const distinct = new Set(existing.map(([, value]) => JSON.stringify(value))).size > 1;
      individually.checked = individualDrafts = distinct || byKey.has("all") && byKey.size > 1;
      enabled.saves.checked = existing.length > 0;
      shared.fill(first);
      for (const [key, input] of Object.entries(picked)) {
        input.checked = byKey.has(key);
        rows[key].fill(byKey.get(key) ?? (individually.checked && byKey.has("all") ? undefined : first));
      }
      refresh();
    },
    read() {
      let saveValues = {};
      if (enabled.saves.checked) {
        const keys = !individually.checked && picked.all.checked ? ["all"] : selected();
        const common = !individually.checked && keys.length ? shared.read() : undefined;
        saveValues = Object.fromEntries(keys.map(key => [key, common ?? rows[key].read()])
          .filter(([, value]) => hasAdjustment(value)));
      }
      return {
        ...presetRules,
        incomingAttack: incomingAttack.value,
        abilityCheck: abilityCheck.value,
        attack: enabled.attack.checked ? attack.read() : undefined,
        damage: enabled.damage.checked ? { ...damage.read(), scope: scope.value, type: type.value, consume: consume.checked } : undefined,
        saves: saveValues,
      };
    },
  };
}

export function setupGMConditionPanel(obr, { onCreate, current, report, findToken, getTokens = () => [] }) {
  const results = document.querySelector("#condition-results");
  const empty = document.querySelector("#empty-condition-grants");
  const assignedOnly = document.querySelector("#assigned-effects-only");
  const showOtherImports = document.querySelector("#show-other-effect-imports");
  const options = document.querySelector("#condition-options");
  const editor = document.querySelector("#effect-definition");
  const bindings = document.querySelector("#effect-spell-binding");
  const assigned = bindings.elements.namedItem("condition");
  const recipients = bindings.elements.namedItem("target");
  const spellDuration = bindings.elements.namedItem("duration");
  const recipientLabel = recipients.closest("label");
  let spell;
  const menu = document.querySelector("#condition-menu");
  const adjustments = setupEffectAdjustments(editor);
  const editorFields = editor.querySelector(".effect-editor-fields");
  const fields = editor.elements;
  const availableToAll = fields.namedItem("available-to-all");
  const marker = fields.namedItem("marker");
  const repeatTiming = fields.namedItem("repeat-timing");
  const repeatAbility = fields.namedItem("repeat-ability");
  const repeatDC = fields.namedItem("repeat-dc");
  repeatAbility?.append(...Object.entries(ABILITIES).map(([id, name]) => new Option(capitalize(name), id)));
  marker.append(new Option("No loop animation", ""), new Option("Bless loop", "bless"),
    ...Object.entries(CONDITION_MARKERS).map(([id, name]) => new Option(capitalize(name) + " marker", id)));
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
    const source = !copy && def?.chronicleToken && findToken(def.chronicleToken.id);
    availableToAll.disabled = Boolean(source && Object.hasOwn(tokenProfile(source).conditionDefinitions ?? {}, id));
    availableToAll.checked = !availableToAll.disabled && def?.availableToAll === true;
    availableToAll.closest("label").title = availableToAll.disabled ? "Use Create from to share a token-specific effect." : "";
    marker.value = def?.marker === CONDITION_TEXT_MARKER ? "" : def?.marker ?? "";
    if (repeatTiming) {
      repeatTiming.value = def?.repeatSave?.timing ?? "";
      repeatAbility.value = def?.repeatSave?.ability ?? "str";
      repeatDC.value = def?.repeatSave?.dc ?? 10;
    }
    adjustments.fill(def);
  }

  const create = (id, copy) => { fill(id, copy); onCreate(copy ? undefined : catalog[id]?.name); };
  const face = (id) => {
    sideId = id;
    options.replaceChildren();
    options.hidden = !id || !token || !Object.hasOwn(catalog, id);
    if (options.hidden) return;
    const def = conditionGrants(token, catalog).find(entry => entry.id === id)?.definition ?? catalog[id];
    const header = element("h3", def.name + " grant");
    const panel = element("form");
    const duration = labeled(panel, "Duration in turns (0 = until removed)", number(0, 999));
    duration.value = def.duration;
    const dose = adjustmentFields(panel, "Damage", false);
    dose.fill(def.damage);
    const type = damageType(dose.row);
    type.value = def.damage.type ?? "";
    const apply = commitButton("Save grant");
    panel.append(apply, button("Cancel", () => face(undefined)));
    panel.onsubmit = event => {
      event.preventDefault();
      void change(async () => {
        const idAtStart = token.id;
        await grantCondition(obr, idAtStart, id, { duration: duration.valueAsNumber, damage: { inc: 0, ...dose.read(), type: type.value } },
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
        marker: marker.value, availableToAll: availableToAll.checked,
        chronicleToken: catalog[editing]?.chronicleToken, ...adjustments.read(),
        ...(repeatTiming?.value ? { repeatSave: { timing: repeatTiming.value, ability: repeatAbility.value, dc: repeatDC.valueAsNumber } } : {}),
      });
      const id = editing ?? "condition-" + crypto.randomUUID();
      const stillHere = current();
      const sourceToken = findToken(catalog[editing]?.chronicleToken?.id);
      await saveCondition(obr, id, value, { current: stillHere, token: sourceToken });
      editing = id;
      report(value.name + " saved.");
    });
  };
  bindings.onsubmit = event => {
    event.preventDefault();
    void change(async () => {
      const id = assigned.value;
      const spellId = spell;
      if (!spellId) return;
      await saveSpellCondition(obr, spellId, id, spellId === "bless" ? "bless" : recipients.value, current(),
        spellDuration.value === "" ? undefined : spellDuration.valueAsNumber);
      report(id ? capitalize(SKILLS[spellId].name) + " now applies " + catalog[id].name + "."
        : "Effect link removed from " + SKILLS[spellId].name + ".");
    });
  };

  function showBinding() {
    bindings.hidden = !spell;
    if (!spell) return;
    const link = linkedSpellCondition(metadata, spell, catalog);
    const bless = spell === "bless";
    assigned.replaceChildren(...(bless ? [] : [new Option("No effect", "")]),
      ...Object.entries(catalog).map(([id, def]) => new Option(def.name, id)));
    assigned.value = link?.id ?? "";
    spellDuration.value = link?.duration ?? "";
    spellDuration.disabled = !enabled;
    recipients.value = link?.target === "hit" ? "hit" : "caster";
    const hitOption = recipients.querySelector('[value="hit"]');
    const skill = SKILLS[spell];
    hitOption.disabled = !skill || !(skill.range || skill.cone || skill.meleeReach) || skill.location === "teleport";
    if (hitOption.disabled) recipients.value = "caster";
    recipientLabel.hidden = bless;
    recipients.disabled = bless || !enabled;
  }

  menu.querySelector('[data-edit-effect]').onclick = () => { menu.hidePopover(); create(menuId, false); };
  menu.querySelector('[data-copy-effect]').onclick = () => { menu.hidePopover(); create(menuId, true); };

  function refresh() {
    const grants = new Map(conditionGrants(token, catalog).map(row => [row.id, row.definition]));
    const settings = { assignedOnly: assignedOnly.checked, showOtherImports: showOtherImports.checked };
    const rows = Object.entries(catalog)
      .filter(([id, def]) => matchesGrantFilters(def.chronicleToken, token?.id, grants.has(id), settings))
      .sort(([, a], [, b]) => a.name.localeCompare(b.name))
      .map(([id, def]) => [id, def, chronicleTokenLabel(def.chronicleToken, findToken)]);
    const signature = JSON.stringify([rows, catalog, [...grants], token?.id, enabled, SPELLS.map(id => {
      const link = linkedSpellCondition(metadata, id, catalog);
      return [link?.id, link?.target, link?.duration];
    })]);
    if (signature === last) return;
    last = signature;
    const elements = [];
    for (const [id, def, importLabel] of rows) {
      const row = element("li");
      const check = element("input");
      check.type = "checkbox";
      check.checked = grants.has(id);
      check.disabled = !token || !enabled;
      check.setAttribute("aria-label", "Grant " + def.name);
      check.onchange = () => {
        void change(async () => {
          const tokenId = token.id;
          try { await grantCondition(obr, tokenId, id, check.checked ? {} : null, () => enabled && token?.id === tokenId,
            def.chronicleToken ? def : undefined); }
          catch (error) { check.checked = grants.has(id); throw error; }
        });
      };
      const settings = button(def.name + " · " + def.kind, () => face(id));
      settings.disabled = !enabled || !token;
      if (importLabel) {
        const tag = element("small", importLabel);
        tag.className = "import-token-tag";
        settings.append(tag);
      }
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
    empty.hidden = elements.length > 0;
    if (sideId && !rows.some(([id]) => id === sideId)) face(undefined);
    for (const control of bindings.elements) control.disabled = !enabled;
    showBinding();
    editorFields.disabled = !enabled;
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
    catalog = conditionCatalog(metadata, getTokens());
    refresh();
  }
  assignedOnly.addEventListener("change", refresh);
  showOtherImports.addEventListener("change", refresh);
  fill();
  obr.room.onMetadataChange(readRoom);
  void obr.room.getMetadata().then(readRoom).catch(error => report(error.message));
  return {
    render(next, usable) {
      if (next?.id !== token?.id || !usable && enabled) sideId = undefined;
      token = next;
      catalog = conditionCatalog(metadata, [...getTokens(), ...(token ? [token] : [])]);
      enabled = usable;
      if (!sideId) options.hidden = true;
      refresh();
    },
    resetEffect() { fill(); },
    showSpell(id) {
      spell = id !== "sleep" && SPELLS.includes(id) ? id : undefined;
      showBinding();
    },
  };
}

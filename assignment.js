import { resumeMoveWhenClosed } from "./chat-shortcut.js?v=4.4.20";
import { genericAnimationSources } from "./generic-animation.js?v=4.4.9";
import { writeGenericActions } from "./generic-action-profile.js?v=4.4.12";
import { setupFormulaEditor } from "./formula-editor.js?v=4.3.23";
import { chronicleTokenLabel, chronicleTokenTag, matchesGrantFilters } from "./chronicle-source.js?v=4.2.22";
import { planImportMigration, splitTokenCombat, writeMigratedImports } from "./token-import-migration.js?v=4.3.21";
import { applyConditionImport, conditionCatalog, TOKEN_CONDITIONS, writeConditionImport } from "./conditions.js?v=4.3.21";
import { setupGameplayPanel } from "./gameplay-panel.js?v=4.4.23";
import { setupConditionControls, setupGMConditionPanel } from "./condition-panel.js?v=4.4.9";
import { setupChronicleImport } from "./chronicle-panel.js?v=4.4.12";
import { gmScene } from "./gm-actions.js?v=4.4.23";
import { setupHostingPanel } from "./hosting-panel.js?v=4.4.23";
import { setupDiscordPanel } from "./discord-panel.js?v=4.4.8";
import { callHost } from "./hosting-rpc.js?v=4.4.9";
import { hostingRecord } from "./hosting-state.js?v=3.5.0";
import { setupTokenLoadout } from "./gm-token-loadout.js?v=4.4.12";
import { catalogEntries, deleteCustomDefinition, grantedIds, updateGrant } from "./gm-combat.js?v=4.4.9";
import { setupCharacterAssignment } from "./character-assignment.js?v=4.4.12";
import { CHARACTER_ID, characterLibraryKey } from "./player-characters.js?v=4.4.12";
import { setupCampaignBackup } from "./campaign-backup-panel.js?v=4.4.23";
import { setupPlayerRoster } from "./profile-roster.js?v=4.4.23";
import OBR from "./obr.js";
import { TOKEN_BACKUP, importToken, readBackup, restoredConditions, saveBackup, tokenSnapshot } from "./assignment-backup.js?v=4.4.12";
import { DEFAULT_WEAPON_DELAY, validWeaponDelay } from "./weapon-timing.js?v=4.4.9";
import { ASSIGNMENT_MODAL } from "./assignment-window.js?v=4.4.23";
import { CUSTOM_ID, customSkill, defaultSpellFormulas, isAbility, isWeapon } from "./combat-catalog.js?v=4.3.6";
import { definitionFormulas, weaponDefinition } from "./melee-damage.js?v=4.4.9";
import { skillAnimationOptions, skillAnimationSource } from "./skill-animation.js?v=4.4.9";
import { spellTemplate } from "./spell-template.js?v=4.4.9";
import { areaSound, motifSoundEffects } from "./motif-cues.js?v=4.0.0";
import {
  DEFAULT_WEAPON, RANGED_WEAPONS, SKILLS, SKILL_CHANGED, SPELLS, TEAMS, WEAPONS, canCloneSpell,
  availableCustomSkills, availableRangedWeapons, availableSpells, availableWeapons,
  readSkills, skillConnections, skillsStorageKey, spellParameter, tokenTeams, validSpellParameter, weaponNames, writeSkills,
} from "./skills.js?v=4.4.9";
import { ABILITIES, TOKEN_STATS, readTokenStats, writeTokenStats } from "./stats.js?v=4.3.6";
import { addedQuickbarGrants, fillQuickbar, isCharacter, roomCombatSettings, TOKEN_PROFILE, tokenEquipment, tokenGrants, tokenProfile, updateTokenProfile, withTokenGrants } from "./token-profile.js?v=4.3.21";
import { setupStatsEditor } from "./stats-panel.js?v=4.3.21";

const labels = { spell: "Spell", weapon: "Weapon", "ranged-weapon": "Ranged weapon", skill: "Skill", ability: "Special ability" };
const byId = (id) => document.getElementById(id);
const make = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};
const button = (text, handler, className) => {
  const element = make("button", text, className);
  element.type = "button";
  element.addEventListener("click", handler);
  return element;
};
const choices = (select, options) => select.replaceChildren(...options.map(([id, name]) => new Option(name, id)));

export { catalogEntries, updateGrant };

function formValues(form) {
  return Object.fromEntries([...form.elements]
    .filter(({ name, type }) => name && ["text", "number", "select-one", "checkbox"].includes(type))
    .map((field) => [field.name, field.type === "checkbox" ? field.checked : field.value]));
}

function formDraft(form, baseline) {
  return Object.fromEntries(Object.entries(formValues(form)).filter(([name, value]) => value !== baseline?.[name]));
}

function restoreForm(form, values, onSelect, updateInputs = false) {
  for (const [name, value] of Object.entries(values ?? {})) {
    const field = form.elements.namedItem(name);
    if (field?.type === "checkbox" && typeof value === "boolean") field.checked = value;
    else if (typeof value === "string") {
      if (field?.type === "select-one") {
        if (name.endsWith("Sound")) onSelect?.(field, value);
        if ([...field.options].some((option) => option.value === value)) field.value = value;
      } else if (field?.type === "text" || field?.type === "number") field.value = value;
    }
    if (updateInputs && field instanceof HTMLInputElement) field.dispatchEvent(new Event("input"));
  }
}

function initialize(obr) {
  const refreshPlayerRoster = setupPlayerRoster(obr, byId("players"));
  for (const button of document.querySelectorAll(".assignment-help")) {
    const help = byId(button.getAttribute("aria-controls"));
    button.addEventListener("click", () => {
      help.hidden = !help.hidden;
      button.setAttribute("aria-expanded", String(!help.hidden));
    });
  }
  const token = byId("token");
  const params = new URLSearchParams(location.search);
  const tokenInput = params.get("token");
  const explicitToken = params.has("resume") ? null : tokenInput;
  const stateKey = JSON.stringify([ASSIGNMENT_MODAL, "workspace", 1, obr.room.id, obr.player.id]);
  const search = byId("search");
  const assignedOnly = byId("assigned-only");
  const showOtherImports = byId("show-other-imports");
  const filters = [...document.querySelectorAll('input[name="filter"]')];
  const results = byId("results");
  const customize = byId("customize");
  const editor = byId("definition");
  const spellEditor = byId("spell-sounds");
  const editSpellPane = byId("spell-editor");
  const fields = editor.elements;
  fields.animationClone.append(new Option("Default for attack used", ""));
  for (const [label, options] of skillAnimationOptions()) {
    const group = make("optgroup");
    group.label = label;
    group.append(...options.map(([id, name]) => new Option(name, id)));
    fields.animationClone.append(group);
  }
  const definitionFormulaEditor = setupFormulaEditor(byId("definition-formulas"));
  const spellFormulaEditor = setupFormulaEditor(byId("spell-formulas"));
  const feedback = byId("feedback");
  const menu = byId("entry-menu");
  const menuEdit = menu.querySelector("button");
  const template = byId("create-template");
  const deleteDefinition = byId("delete-definition");
  const confirmDelete = byId("delete-definition-confirm");
  const views = [...document.querySelectorAll("nav button")];
  const tokenTabs = [...byId("token-views").querySelectorAll("button")];
  const createTabs = [...byId("create-views").querySelectorAll("button")];
  const editingNotice = byId("editing-definition-label");
  const teams = byId("teams");
  let config = {};
  let effects = conditionCatalog();
  let conditionMetadata = {};
  let spellBase;

  function spellCanBeCloned(entry) {
    return entry?.kind === "spell" ? canCloneSpell(entry.id) : entry?.category === "spell";
  }
  let tokens = new Map();
  let allowed = false;
  let isHost = false;
  let hostEditor;
  let observedTerm;
  let saving = false;
  let restoringBackup = false;
  let editing;
  let editingSpell;
  let templateEntry;
  let editorBaseline;
  let activeView = "token-panel";
  let activeCreatePane = "create-attack";
  let activeTokenPane = "skills";
  let activePane = "definition-stats";
  let resultsScroll = 0;
  let customEntry;
  let menuEntry;
  let revision = 0;
  let scene = 0;
  let firstLoad = true;
  let roster;
  let genericEditor;
  let loadingGenericEditor;

  const delegate = async (action, data) => {
    if (!allowed) throw Error("An active host is required.");
    if (["definition", "spell-sounds", "combat"].includes(action)) return callHost(obr, action, data);
    const scene = await gmScene(obr);
    if (!scene || scene !== hostEditor?.scene) throw Error("Open GM Assign with the active host in this scene.");
    return callHost(obr, action, { ...data, scene });
  };
  const characters = setupCharacterAssignment(obr, byId, () => tokens.get(token.value), () => scene, {
    isHost: () => isHost,
    library: () => ({ characters: hostEditor?.characters ?? [] }),
    delegate,
    refreshed: () => refresh(),
  });
  setupHostingPanel(obr, byId, { autoReclaim: params.has("reclaim") });
  const openDiscordPanel = setupDiscordPanel(byId("discord-settings"));
  setupGameplayPanel(obr, byId);
  const editLoadout = setupTokenLoadout(obr, byId, async (action, data) => {
    await delegate(action, { ...data, tokenId: token.value });
    await refresh();
  });
  const statsForm = byId("stats").querySelector("form");
  const showStats = setupStatsEditor(obr, statsForm, { gm: true,
    save: (id, scores, options) => isHost ? writeTokenStats(obr, id, scores, options) :
      delegate("stats", { tokenId: id, scores, expected: options.expected, editable: options.editable,
        details: options.details, saves: options.saves, skillBonuses: options.skillBonuses }),
  });
  setupCampaignBackup(obr, {
    scene: () => scene,
    usable: () => allowed && isHost && !saving,
    refreshed: () => Promise.all([refresh(), refreshPlayerRoster()]),
    setRestoring(active) {
      restoringBackup = active;
      for (const tab of views) tab.disabled = active;
      byId("close").disabled = active;
    },
  });
  const close = () => {
    if (restoringBackup) return;
    remember();
    void obr.modal.close(ASSIGNMENT_MODAL).catch(console.error);
  };
  byId("close").addEventListener("click", close);
  const closeMenu = () => { menu.hidden = true; menuEntry = undefined; };
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.target?.closest?.("dialog") || event.defaultPrevented || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (byId("condition-menu").matches(":popover-open")) {
      byId("condition-menu").hidePopover();
    } else if (!menu.hidden) {
      const origin = menuEntry?.trigger;
      closeMenu();
      origin?.focus();
    } else close();
  });
  document.addEventListener("pointerdown", (event) => { if (!menu.contains(event.target)) closeMenu(); });

  function showGenericActions() {
    if (activeView !== "token-panel" || activeTokenPane !== "token-generic-actions") return;
    const item = allowed && !restoringBackup ? tokens.get(token.value) : undefined;
    if (genericEditor) {
      genericEditor.show(item, item ? genericAnimationSources(config, item) : [], isHost, "", conditionCatalog(conditionMetadata, [item]));
      return;
    }
    if (loadingGenericEditor) return;
    const pane = byId("token-generic-actions");
    pane.textContent = "Loading Generic Actions…";
    loadingGenericEditor = Promise.all([
      import("./generic-actions-panel.js?v=4.4.23"),
      fetch(new URL("./generic-actions.html?v=4.4.23", import.meta.url), { signal: AbortSignal.timeout(10_000) }).then(response => {
        if (!response.ok) throw Error("Couldn’t load the Generic Actions editor.");
        return response.text();
      }),
    ]).then(([{ setupGenericActionEditor }, html]) => {
      const editor = new DOMParser().parseFromString(html, "text/html").querySelector(".generic-editor-shell");
      if (!editor) throw Error("Couldn’t load the Generic Actions editor.");
      pane.replaceChildren(document.importNode(editor, true));
      genericEditor = setupGenericActionEditor(pane, {
        async writeChanges(tokenId, changes, order) {
          const version = scene;
          const current = () => allowed && !restoringBackup && scene === version && token.value === tokenId;
          if (!current()) throw Error("The selected token changed.");
          if (isHost) await writeGenericActions(obr, tokenId, changes, { gm: true, current, order });
          else await delegate("generic-actions", { tokenId, changes, ...(order ? { order } : {}) });
          if (!current()) throw Error("The selected token changed.");
          const [updated] = await obr.scene.items.getItems([tokenId]);
          if (!updated || !current()) throw Error("The selected token changed.");
          return updated;
        },
      });
      showGenericActions();
    }).catch(() => { pane.textContent = "Couldn’t load Generic Actions. Open the tab again to retry."; })
      .finally(() => { loadingGenericEditor = undefined; });
  }

  function showTokenPane(name) {
    if (activeTokenPane === "skills" && !byId("skills").hidden) resultsScroll = results.scrollTop;
    activeTokenPane = name;
    for (const tab of tokenTabs) {
      const id = tab.getAttribute("aria-controls");
      tab.setAttribute("aria-pressed", String(id === name));
      byId(id).hidden = id !== name;
    }
    if (name === "skills") results.scrollTop = resultsScroll;
    showGenericActions();
    closeMenu();
  }
  for (const tab of tokenTabs) tab.addEventListener("click", () => showTokenPane(tab.getAttribute("aria-controls")));

  function showEditNavigation(name) {
    const focused = Boolean(name);
    byId("create-views").hidden = focused;
    editingNotice.hidden = byId("create-edit-actions").hidden = !focused;
    editingNotice.textContent = focused ? "Currently editing: " + name : "";
    byId("new-definition").hidden = byId("new-condition").hidden = focused;
  }

  function showCreatePane(name) {
    activeCreatePane = name;
    for (const tab of createTabs) {
      const id = tab.getAttribute("aria-controls");
      tab.setAttribute("aria-pressed", String(id === name));
      byId(id).hidden = id !== name;
    }
  }
  for (const tab of createTabs) tab.addEventListener("click", () => showCreatePane(tab.getAttribute("aria-controls")));

  const showView = (name) => {
    const enteringHost = name === "host" && activeView !== "host";
    if (activeView === "token-panel" && activeTokenPane === "skills") resultsScroll = results.scrollTop;
    activeView = name;
    for (const tab of views) {
      const active = tab.getAttribute("aria-controls") === name;
      tab.setAttribute("aria-pressed", String(active));
      byId(tab.getAttribute("aria-controls")).hidden = !active;
    }
    if (name === "token-panel" && activeTokenPane === "skills") results.scrollTop = resultsScroll;
    if (enteringHost) openDiscordPanel();
    showGenericActions();
    closeMenu();
  };
  for (const tab of views) tab.addEventListener("click", () => {
    const view = tab.getAttribute("aria-controls");
    showView(view);
  });

  choices(fields.saveAbility, [["", "None"], ...Object.entries(ABILITIES)]);
  const teamControls = new Map(TEAMS.map((name) => {
    const label = make("label", undefined, "check");
    const input = make("input");
    input.type = "checkbox";
    label.append(input, name);
    teams.append(label);
    input.addEventListener("change", () => {
      const checked = input.checked;
      void save((next, id) => {
        const assigned = new Set(tokenTeams(next, id));
        if (checked) assigned.add(name);
        else assigned.delete(name);
        next.teamsByToken = { ...next.teamsByToken, [id]: [...assigned] };
      }, { tokenRequired: true, request: ["team", { team: name, assigned: checked }] });
    });
    return [name, input];
  }));
  function render() {
    const local = tokenProfile(tokens.get(token.value)).combatDefinitions;
    if (local) config.catalog = { ...config.catalog, ...local };
    chronicle.render();
    showGenericActions();
    gmConditions.render(tokens.get(token.value), allowed && !saving);
    showConditions(tokens.get(token.value));
    token.disabled = !allowed || saving;
    characters.render(tokens.get(token.value), allowed && !saving);
    for (const [name, input] of teamControls) {
      input.disabled = !allowed || !token.value || saving;
      input.checked = tokenTeams(config, token.value).includes(name);
    }
    byId("save-definition").disabled = byId("save-spell-sounds").disabled = saving || !allowed;
    showStats(tokens.get(token.value), allowed);
    editLoadout(tokens.get(token.value), config, allowed && !saving && Boolean(hostEditor?.scene));
    for (const input of customize.elements) input.disabled = saving || !allowed;
    const storage = byId("assignment-storage");
    if (storage) {
      const selected = tokens.get(token.value);
      const stored = tokenProfile(selected).grants !== undefined;
      storage.textContent = !selected ? "Select a token to export or import."
        : stored ? "Assignments are stored on this token." : "No saved assignments for this token.";
    }
    for (const id of ["export-token", "import-token"]) byId(id).disabled = !isHost || !allowed || saving || !token.value;
    renderResults();
  }

  function renderResults() {
    const migrate = byId("migrate-import-definitions");
    if (migrate) {
      migrate.hidden = !isHost || !allowed;
      migrate.disabled = saving || restoringBackup;
    }
    const scroll = results.scrollTop;
    const filter = filters.find((input) => input.checked).value;
    const words = search.value.trim().toLowerCase().split(/\s+/);
    const catalog = catalogEntries(config);
    const known = new Set(catalog.map(({ id }) => id));
    const grants = tokenGrants(config, token.value);
    const missing = new Set([...(grants.skills ?? []), ...(grants.weapons ?? []), ...(grants.rangedWeapons ?? [])]
      .filter(id => !known.has(id)));
    const notice = byId("missing-grant-definitions");
    notice.hidden = !missing.size;
    notice.textContent = missing.size ? missing.size + " saved grants are missing definitions in the current host’s catalog. Check Data for recovery." : "";
    const settings = { assignedOnly: assignedOnly.checked, showOtherImports: showOtherImports.checked };
    const assignedByKind = new Map([...new Set(catalog.map(entry => entry.kind))].map(kind =>
      [kind, new Set(grantedIds(config, kind, token.value))]));
    const entries = catalog
      .map(entry => ({
        ...entry,
        assigned: Boolean(token.value && (entry.always || assignedByKind.get(entry.kind).has(entry.id))),
        importLabel: chronicleTokenLabel(entry.chronicleToken, id => tokens.get(id)),
      }))
      .filter(({ id, kind, category = kind, name, assigned, chronicleToken, importLabel }) =>
        matchesGrantFilters(chronicleToken, token.value, assigned, settings) &&
        (!filter || filter === category || filter === "skill" && kind === "ability") &&
        words.every(word => [name, labels[category], id, importLabel].join(" ").toLowerCase().includes(word)))
      .sort((left, right) => left.name.localeCompare(right.name) || left.kind.localeCompare(right.kind));
    byId("empty").hidden = entries.length > 0;
    const focused = document.activeElement?.closest?.("li[data-entry]");
    const target = focused && { id: focused.dataset.entry, control: document.activeElement.dataset.control };
    const rows = entries.map((entry) => {
      const { id, kind, name, category = kind, assigned, importLabel } = entry;
      const row = make("li");
      row.dataset.entry = kind + ":" + id;
      const custom = CUSTOM_ID.test(id);
      const fixed = entry.always || id === DEFAULT_WEAPON;
      const saved = config.spellParametersByToken?.[token.value]?.[id];
      const styled = Boolean(entry.fields?.length && assigned &&
        (typeof saved === "number" ? saved !== SKILLS[id].parameter?.defaultValue :
          entry.fields.some((field) => saved?.[field] !== undefined && saved[field] !== SKILLS[id][field].defaultValue)));
      const check = make("input");
      check.type = "checkbox";
      check.dataset.control = "grant";
      check.checked = assigned;
      check.disabled = saving || !allowed || !token.value || fixed;
      check.setAttribute("aria-label", (fixed ? "Always available: " : "Grant ") + name);
      check.addEventListener("change", () => {
        const checked = check.checked;
        const imported = entry.chronicleToken && config.catalog[id];
        void save((next, targetId, item) => {
          if (checked && imported && !Object.hasOwn(tokenProfile(item).combatDefinitions ?? {}, id)) {
            next.catalog = { ...next.catalog, [id]: { ...imported, chronicleToken: chronicleTokenTag(item, entry.chronicleToken.source) } };
          }
          return updateGrant(next, targetId, entry, checked);
        }, { tokenRequired: true, request: ["grant", { id, kind, granted: checked,
          ...(imported ? { sourceId: entry.chronicleToken.id } : {}) }] });
      });
      const label = entry.fields?.length
        ? button(name, () => openCustomization(entry), "entry-name")
        : make("div", name, "entry-text");
      if (custom) label.append(make("span", "Custom", "custom-definition-tag"));
      label.append(make("small", labels[category]));
      if (importLabel) label.append(make("small", importLabel, "import-token-tag"));
      if (entry.fields?.length) {
        label.dataset.control = "options";
        label.disabled = check.disabled;
        label.setAttribute("aria-pressed", String(id === customEntry?.id));
        label.setAttribute("aria-label", "Configure " + name);
        check.title = "Quick grant with default settings";
      }
      row.append(check, label);
      const actions = make("div", undefined, "entry-actions");
      row.append(actions);
      if (styled) {
        const mark = make("span", "✓✧", "configured");
        mark.title = "Granted with custom settings";
        mark.setAttribute("aria-label", mark.title);
        actions.append(mark);
      }
      if (kind === "spell" || isWeapon(kind) || isAbility(kind)) {
        const edit = button("Edit", () => editDefinition(entry), "edit");
        edit.dataset.control = "edit";
        edit.setAttribute("aria-label", "Edit " + name);
        actions.append(edit);
        row.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          menuEntry = { entry, trigger: edit };
          template.hidden = !isWeapon(kind) && !spellCanBeCloned(entry);
          template.textContent = spellCanBeCloned(entry) ? "Clone spell" : "Create from template";
          deleteDefinition.hidden = !custom || !isHost || Boolean(entry.chronicleToken && entry.chronicleToken.id !== token.value);
          deleteDefinition.disabled = !allowed || saving || restoringBackup;
          menu.hidden = false;
          menu.style.left = Math.max(0, Math.min(event.clientX || edit.getBoundingClientRect().left, innerWidth - menu.offsetWidth - 4)) + "px";
          menu.style.top = Math.max(0, Math.min(event.clientY || edit.getBoundingClientRect().bottom, innerHeight - menu.offsetHeight - 4)) + "px";
          menuEdit.focus();
        });
      }
      return row;
    });
    results.replaceChildren(...rows);
    results.scrollTop = scroll;
    if (target?.control) rows.find((row) => row.dataset.entry === target.id)
      ?.querySelector('[data-control="' + target.control + '"]')?.focus({ preventScroll: true });
  }

  function hideCustomization() {
    customEntry = undefined;
    customize.replaceChildren();
    customize.hidden = true;
  }

  function openCustomization(entry) {
    customEntry = entry;
    customize.replaceChildren(make("h2", entry.name));
    for (const field of entry.fields) {
      const parameter = SKILLS[entry.id][field];
      const label = make("label", parameter.label);
      const input = make("input");
      input.name = field;
      input.type = "number";
      input.step = parameter.integer ? "1" : "any";
      input.min = parameter.min;
      input.placeholder = String(parameter.defaultValue);
      input.value = spellParameter(config, token.value, entry.id, field);
      label.append(input);
      customize.append(label);
    }
    const actions = make("div", undefined, "form-actions");
    const submit = make("button", "Grant");
    submit.type = "submit";
    actions.append(submit, button("Cancel", () => { hideCustomization(); renderResults(); }));
    customize.append(actions);
    customize.hidden = false;
    renderResults();
    customize.querySelector("input")?.focus({ preventScroll: true });
  }

  customize.addEventListener("submit", (event) => {
    event.preventDefault();
    const entry = customEntry;
    if (!entry) return;
    const parameters = {};
    for (const field of entry.fields) {
      const input = customize.elements.namedItem(field);
      if (!input.value) continue;
      if (!validSpellParameter(entry.id, input.valueAsNumber, field)) {
        feedback.textContent = "Check the numbers for " + entry.name + ".";
        return;
      }
      if (input.valueAsNumber !== SKILLS[entry.id][field].defaultValue) parameters[field] = input.valueAsNumber;
    }
    void save((next, id) => updateGrant(next, id, entry, true, parameters), {
      tokenRequired: true, request: ["grant", { id: entry.id, kind: entry.kind, granted: true, parameters }],
      after: () => { if (customEntry === entry) hideCustomization(); },
    });
  });

  function soundChoices(select, selected) {
    const cues = motifSoundEffects();
    if (selected && !cues.has(selected)) cues.set(selected, selected + " (unavailable)");
    choices(select, [["", "None"], ...cues]);
    select.value = selected ?? "";
  }

  function effectChoices(selected = fields.appliedEffect.value) {
    const available = editing?.chronicleToken?.id === token.value
      ? conditionCatalog(conditionMetadata, [tokens.get(token.value)]) : effects;
    const options = Object.entries(available).sort(([, a], [, b]) => a.name.localeCompare(b.name))
      .map(([id, value]) => [id, value.name]);
    if (selected && !Object.hasOwn(available, selected)) options.push([selected, selected + " (unavailable)"]);
    choices(fields.appliedEffect, [["", "None"], ...options]);
    fields.appliedEffect.value = selected;
    effectTargetControl();
  }

  function effectTargetControl() {
    byId("skill-effect-target").hidden = fields.effectTarget.disabled = isWeapon(fields.kind.value) || !fields.appliedEffect.value;
    byId("skill-effect-auto").hidden = fields.autoApplyEffect.disabled = !spellBase || !fields.appliedEffect.value;
  }

  function targetingControls() {
    const mode = fields.targeting.value;
    const area = mode === "area";
    byId("area-origin").hidden = fields.areaOrigin.disabled = !area;
    byId("area-radius").hidden = fields.radius.disabled = !area;
    const inherited = !mode && spellBase && SKILLS[spellBase];
    const nativeToggle = Boolean(inherited && ["bless", "shield"].includes(spellBase));
    byId("skill-animation-source").hidden = fields.animationClone.disabled = nativeToggle;
    const areaCue = areaSound(inherited);
    byId("skill-miss-label").textContent = areaCue ? "AoE" : "On miss";
    byId("skill-miss-delay-label").textContent = areaCue ? "AoE delay after burst (ms)" : "On miss delay after impact (ms)";
    const spellArea = byId("inherited-spell-area");
    spellArea.hidden = fields.spellArea.disabled = !inherited?.parameter;
    spellArea.querySelector("span").textContent = inherited?.parameter?.label ?? "Area (cells)";
    byId("inherited-spell-targets").hidden = fields.spellTargets.disabled = !inherited?.targetLimit;
    const range = byId("cast-range");
    range.hidden = fields.range.disabled = area ? fields.areaOrigin.value === "caster" :
      !mode && (fields.uses.value !== "none" || Boolean(inherited && !inherited.range));
    range.querySelector("span").textContent = mode === "melee" ? "Reach (cells)" : "Range (cells)";
    fields.targeting.options[0].textContent = spellBase ? "Original spell targeting" : "Default for attack used";
  }

  const editorTabs = [...editor.querySelectorAll(".editor-tabs button")];
  function selectEditorPane(active) {
    activePane = active;
    for (const tab of editorTabs) {
      const id = tab.getAttribute("aria-controls");
      tab.setAttribute("aria-pressed", String(id === active));
      byId(id).hidden = id !== active;
    }
  }
  for (const tab of editorTabs) tab.addEventListener("click", () => selectEditorPane(tab.getAttribute("aria-controls")));
  editor.addEventListener("invalid", (event) => {
    const panel = event.target.closest("#definition-stats, #definition-effects");
    if (panel?.hidden) selectEditorPane(panel.id);
  }, true);

  function editorType(animation) {
    const kind = fields.kind.value;
    const weapon = isWeapon(kind);
    const customSpell = kind === "custom-spell";
    fields.uses.closest("label").hidden = customSpell;
    fields.uses.disabled = customSpell;
    if (customSpell) fields.uses.value = "none";
    byId("custom-spell-level").hidden = fields.spellLevel.disabled = !customSpell;
    byId("skill-loop-sound").hidden = fields.skillLoopSound.disabled = !customSpell;
    const usesWeapon = !weapon && fields.uses.value !== "none";
    byId("weapon-timing-help").hidden = !weapon;
    byId("weapon-effects").hidden = byId("weapon-effects").disabled = !weapon;
    byId("skill-effects").hidden = byId("skill-effects").disabled = weapon;
    byId("skill-fields").hidden = byId("skill-fields").disabled = weapon;
    targetingControls();
    definitionFormulaEditor.matchWeapon(usesWeapon);
    effectTargetControl();
    if (!weapon) return;
    const options = Object.entries(kind === "weapon" ? WEAPONS : RANGED_WEAPONS);
    choices(fields.animation, options);
    fields.animation.value = options.some(([id]) => id === animation) ? animation : options[0][0];
  }

  function startDefinition(entry, fromTemplate = false, focusEdit = false) {
    editing = fromTemplate ? undefined : entry;
    showEditNavigation(focusEdit ? editing?.name : undefined);
    templateEntry = fromTemplate ? entry : undefined;
    editingSpell = undefined;
    editor.hidden = false;
    editSpellPane.hidden = true;
    gmConditions.showSpell();
    editor.reset();
    selectEditorPane("definition-stats");
    const definition = entry && (isWeapon(entry.kind) ? weaponDefinition(config, entry.kind, entry.id) :
      entry.kind === "spell" ? spellTemplate(config, token.value, entry.id, conditionMetadata) : config.catalog?.[entry.id]);
    spellBase = definition?.spellBase;
    fields.kind.disabled = Boolean(editing || spellBase);
    fields.kind.value = Number.isInteger(definition?.spellLevel) ? "custom-spell" : definition?.kind ?? "weapon";
    fields.spellLevel.value = definition?.spellLevel ?? 0;
    byId("editor-title").textContent = fromTemplate ? "Create from " + definition.name :
      definition ? "Edit " + definition.name : "Create a definition";
    fields.name.value = fromTemplate ? definition.name.slice(0, 75) + " copy" : definition?.name ?? "";
    definitionFormulaEditor.matchWeapon(Boolean(definition?.uses && definition.uses !== "none"));
    definitionFormulaEditor.fill(definition && definitionFormulas(definition));
    fields.hitDelay.value = definition?.hitDelay ?? DEFAULT_WEAPON_DELAY;
    fields.swingDelay.value = definition?.swingDelay ?? definition?.soundDelay ?? DEFAULT_WEAPON_DELAY;
    fields.missDelay.value = definition?.missDelay ?? DEFAULT_WEAPON_DELAY;
    fields.castDelay.value = definition?.castDelay ?? 0;
    fields.skillMissDelay.value = definition && !isWeapon(definition.kind) ? definition.missDelay ?? 0 : 0;
    soundChoices(fields.swingSound, definition?.swingSound ?? definition?.sound);
    soundChoices(fields.hitSound, definition?.hitSound);
    soundChoices(fields.missSound, definition?.missSound);
    soundChoices(fields.castSound, definition?.castSound);
    soundChoices(fields.skillHitSound, definition?.hitSound);
    soundChoices(fields.skillMissSound, definition?.missSound);
    soundChoices(fields.skillLoopSound, definition?.loopSound);
    fields.uses.value = definition?.uses ?? "none";
    fields.saveAbility.value = definition?.saveAbility ?? "";
    fields.targeting.value = definition?.targeting ?? "";
    fields.range.value = definition?.range ?? (definition?.uses === "ranged-weapon" ? 30 : 6);
    fields.radius.value = definition?.radius ?? 2;
    fields.areaOrigin.value = definition?.areaOrigin ?? "target";
    fields.spellArea.value = definition?.spellArea ?? 2;
    fields.spellTargets.value = definition?.spellTargets ?? 3;
    fields.animationClone.value = definition?.animationClone ? JSON.stringify({
      kind: definition.animationClone.kind, id: definition.animationClone.id,
    }) : "";
    effectChoices(definition?.appliedEffect?.id ?? "");
    fields.effectTarget.value = definition?.appliedEffect?.target ?? "hit";
    fields.autoApplyEffect.checked = definition?.autoApplyEffect === true;
    editorType(definition?.animation);
    editorBaseline = formValues(editor);
  }
  function editDefinition(entry, focus = true) {
    if (entry.chronicleToken && entry.chronicleToken.id !== token.value) {
      if (!tokens.has(entry.chronicleToken.id)) {
        feedback.textContent = "Open the imported definition’s token before editing it.";
        return;
      }
      token.value = entry.chronicleToken.id;
      render();
    }
    if (entry.kind === "spell") {
      editingSpell = entry;
      showEditNavigation(entry.name);
      editing = templateEntry = undefined;
      editor.hidden = true;
      editSpellPane.hidden = false;
      gmConditions.showSpell(entry.id);
      const saved = config.spellSounds?.[entry.id];
      const formulas = saved?.combat ?? defaultSpellFormulas(entry.id, SKILLS[entry.id]);
      byId("spell-formulas").hidden = !formulas;
      spellFormulaEditor.fill(formulas);
      byId("spell-damage-unit").textContent = entry.id === "missile" ? "Damage is per dart."
        : entry.id === "eldritch-blast" ? "Damage is per beam." : "";
      for (const key of ["castSound", "hitSound", "missSound", "loopSound"]) soundChoices(spellEditor.elements[key], saved?.[key]);
      spellEditor.elements.castDelay.value = saved?.castDelay ?? 0;
      spellEditor.elements.missDelay.value = saved?.missDelay ?? 0;
      const area = areaSound(SKILLS[entry.id]);
      byId("spell-miss-label").textContent = area ? "AoE" : "On miss";
      byId("spell-miss-delay-label").textContent = area ? "AoE delay after burst (ms)" : "On miss delay after impact (ms)";
      byId("spell-sound-title").textContent = "Edit " + entry.name;
      byId("clone-stock-spell").hidden = !spellCanBeCloned(entry);
      editorBaseline = formValues(spellEditor);
      showCreatePane("create-attack");
      showView("create");
      if (focus) spellEditor.elements.castSound.focus();
      return;
    }
    startDefinition(entry, false, true);
    showCreatePane("create-attack");
    showView("create");
    if (focus) fields.name.focus();
  }
  function exitEdit() {
    gmConditions.resetEffect();
    startDefinition();
  }
  byId("exit-edit").addEventListener("click", exitEdit);
  byId("back-to-skills").addEventListener("click", () => { exitEdit(); showView("token-panel"); showTokenPane("skills"); });
  spellEditor.addEventListener("submit", (event) => {
    event.preventDefault();
    const entry = editingSpell;
    if (!entry || !SPELLS.includes(entry.id)) return;
    const { castSound, castDelay, hitSound, missSound, missDelay, loopSound } = spellEditor.elements;
    const delays = [castDelay.valueAsNumber, missDelay.valueAsNumber];
    if (!delays.every((value) => Number.isInteger(value) && value >= 0 && value <= 10000)) return;
    const submitted = formValues(spellEditor);
    let combat;
    try {
      if (!byId("spell-formulas").hidden) combat = spellFormulaEditor.read(true);
    } catch (error) { feedback.textContent = error.message; return; }
    const sounds = { ...(combat ? { combat } : {}), castSound: castSound.value, castDelay: delays[0],
      hitSound: hitSound.value, missSound: missSound.value, missDelay: delays[1], loopSound: loopSound.value };
    void save((next) => { next.spellSounds = { ...next.spellSounds, [entry.id]: sounds }; },
      { request: ["spell-sounds", { id: entry.id, sounds }], after: () => { if (editingSpell === entry) editorBaseline = submitted; },
        message: entry.name + " settings saved." });
  });
  menuEdit.addEventListener("click", () => { if (menuEntry) editDefinition(menuEntry.entry); });
  let pendingDeletion;
  deleteDefinition.addEventListener("click", () => {
    if (!isHost || !allowed || saving || restoringBackup || !CUSTOM_ID.test(menuEntry?.entry.id)) return;
    const { entry, trigger } = menuEntry;
    const definition = config.catalog?.[entry.id];
    if (!definition) return;
    pendingDeletion = { entry, trigger, expected: JSON.stringify(definition) };
    closeMenu();
    byId("delete-definition-title").textContent = "Delete " + definition.name + "?";
    confirmDelete.returnValue = "";
    confirmDelete.showModal();
  });
  confirmDelete.addEventListener("close", () => {
    const deletion = pendingDeletion;
    pendingDeletion = undefined;
    if (!deletion) return;
    const { entry, trigger, expected } = deletion;
    if (confirmDelete.returnValue !== "delete") {
      trigger.focus();
      return;
    }
    void save(next => deleteCustomDefinition(next, entry.id, expected), {
      tokenRequired: Boolean(tokenProfile(tokens.get(token.value)).combatDefinitions?.[entry.id]),
      after: () => {
        if (editing?.id === entry.id || templateEntry?.id === entry.id) exitEdit();
        if (customEntry?.id === entry.id) hideCustomization();
        results.focus();
      },
      message: entry.name + " deleted.",
    });
  });
  function openTemplate(entry) {
    if (!isWeapon(entry?.kind) && !spellCanBeCloned(entry)) return;
    closeMenu();
    startDefinition(entry, true);
    showCreatePane("create-attack");
    showView("create");
    fields.name.focus();
    fields.name.select();
  }
  template.addEventListener("click", () => openTemplate(menuEntry?.entry));
  byId("clone-stock-spell").addEventListener("click", () => openTemplate(editingSpell));
  byId("new-definition").addEventListener("click", () => { startDefinition(); fields.name.focus(); });
  fields.kind.addEventListener("change", () => {
    const draft = definitionFormulaEditor.draft();
    if (fields.kind.value === "ranged-weapon" && !draft.damageRows.some(row => row.expression)) {
      definitionFormulaEditor.fill({ toHit: draft.toHit }, "piercing");
    }
    editorType();
  });
  fields.uses.addEventListener("change", () => editorType());
  fields.targeting.addEventListener("change", () => {
    if (fields.targeting.value === "melee" && !["1", "2"].includes(fields.range.value)) fields.range.value = 1;
    targetingControls();
  });
  fields.areaOrigin.addEventListener("change", targetingControls);
  fields.appliedEffect.addEventListener("change", effectTargetControl);
  editor.addEventListener("submit", (event) => {
    event.preventDefault();
    const entry = editing;
    const spell = fields.kind.value === "custom-spell";
    const kind = spell ? "skill" : fields.kind.value;
    const name = fields.name.value.trim();
    let definition;
    try {
      if (!name || !Object.hasOwn(labels, kind) || kind === "spell") throw Error("Enter a name and choose a definition type.");
      const weapon = isWeapon(kind);
      definition = { name, kind, ...definitionFormulaEditor.read(weapon) };
      const previous = entry && config.catalog?.[entry.id];
      const source = previous?.chronicleToken;
      if (source) definition.chronicleToken = source;
      if (weapon) {
        const animation = fields.animation.value;
        if (!Object.hasOwn(kind === "weapon" ? WEAPONS : RANGED_WEAPONS, animation)) throw Error("Choose an animation.");
        const hitDelay = fields.hitDelay.valueAsNumber;
        const swingDelay = fields.swingDelay.valueAsNumber;
        const missDelay = fields.missDelay.valueAsNumber;
        if (![hitDelay, swingDelay, missDelay].every(validWeaponDelay)) throw Error("Enter whole percentages from 0 to 100 for attack delays.");
        Object.assign(definition, { animation, hitDelay,
          swingDelay, missDelay, swingSound: fields.swingSound.value, hitSound: fields.hitSound.value, missSound: fields.missSound.value,
          ...(fields.appliedEffect.value ? { appliedEffect: { id: fields.appliedEffect.value, target: "hit", logOnly: true } } : {}) });
      } else {
        Object.assign(definition, {
          castSound: fields.castSound.value, castDelay: fields.castDelay.valueAsNumber,
          hitSound: fields.skillHitSound.value, missSound: fields.skillMissSound.value, missDelay: fields.skillMissDelay.valueAsNumber,
          ...(spell ? { spellLevel: fields.spellLevel.valueAsNumber } : {}),
          ...(spell && fields.skillLoopSound.value ? { loopSound: fields.skillLoopSound.value } : {}),
          ...(spellBase ? { spellBase } : {}),
          ...(fields.uses.value === "none" && previous?.attackKind ? { attackKind: previous.attackKind } : {}),
          uses: fields.uses.value, saveAbility: fields.saveAbility.value || undefined,
          ...(fields.targeting.value ? { targeting: fields.targeting.value } : {}),
          ...(!fields.range.disabled || spellBase && !fields.targeting.value ? { range: fields.range.valueAsNumber } : {}),
          ...(fields.targeting.value === "area" ? { areaOrigin: fields.areaOrigin.value, radius: fields.radius.valueAsNumber } : {}),
          ...(!fields.spellArea.disabled ? { spellArea: fields.spellArea.valueAsNumber } : {}),
          ...(!fields.spellTargets.disabled ? { spellTargets: fields.spellTargets.valueAsNumber } : {}),
          ...(fields.appliedEffect.value ? { appliedEffect: { id: fields.appliedEffect.value, target: fields.effectTarget.value,
            ...(fields.effectTarget.value === "hit" ? { logOnly: true } : {}) } } : {}),
          ...(!fields.autoApplyEffect.disabled && fields.autoApplyEffect.checked ? { autoApplyEffect: true } : {}),
        });
        if (!fields.animationClone.disabled && fields.animationClone.value) {
          const animation = JSON.parse(fields.animationClone.value);
          if (!skillAnimationSource(animation.kind, animation.id)) throw Error("Choose an available animation.");
          definition.animationClone = animation;
        }
        if (!customSkill(definition)) throw Error("Check the targeting settings and add damage, a saving throw, or an applied effect.");
      }
    } catch (error) {
      feedback.textContent = error.message;
      return;
    }
    const id = entry?.id ?? "custom-" + crypto.randomUUID();
    const baseline = editorBaseline;
    void save((next) => {
      next.catalog = { ...next.catalog, [id]: definition };
    }, { tokenRequired: Boolean(definition.chronicleToken?.id === token.value),
      request: [definition.chronicleToken?.id === token.value ? "token-definition" : "definition", { id, definition }], after: () => {
      if (editorBaseline !== baseline) return;
      const pane = activePane;
      const scroll = document.scrollingElement.scrollTop;
      startDefinition({ id, kind, name }, false, !editingNotice.hidden);
      selectEditorPane(pane);
      document.scrollingElement.scrollTop = scroll;
    }, message: name + " saved." });
  });

  async function save(change, { tokenRequired = false, restoredToken, autoQuickbar = true, after, request, message = "Saved." } = {}) {
    if (saving || restoringBackup || !allowed) return;
    const id = token.value;
    const version = scene;
    const current = () => scene === version && allowed && token.value === id;
    saving = true;
    feedback.textContent = "";
    render();
    try {
      const { self, gm } = await skillConnections(obr);
      if (!isHost || request && hostEditor) {
        if (!request || restoredToken) throw Error("Only the active host can import or restore data.");
        await delegate(request[0], { ...request[1], tokenId: id });
        if (!current()) return;
        await refresh();
        after?.();
        feedback.textContent = message;
        return;
      }
      if (self.role !== "GM" || gm?.connectionId !== self.connectionId) throw Error("The active host must save changes.");
      const [item] = tokenRequired && id ? await obr.scene.items.getItems([id]) : [];
      if (tokenRequired && !isCharacter(item)) throw Error("Choose a character in the open scene.");
      if (!current()) throw Error("The scene or your GM access changed.");
      const room = roomCombatSettings(readSkills(obr, "gm"));
      const next = withTokenGrants(room, item ? [item] : []);
      const beforeCatalog = next.catalog;
      const changeResult = change(next, id, item);
      const grant = changeResult instanceof Promise ? await changeResult : changeResult;
      if (!current()) throw Error("The scene or your GM access changed.");
      if (item) {
        const grants = tokenGrants(next, id);
        const expected = tokenProfile(item);
        const { stats, setup, conditions, conditionGrants } = restoredToken?.() ?? {};
        const patch = { grants, ...setup };
        const { catalog, combatDefinitions } = splitTokenCombat(room, beforeCatalog, next.catalog, item);
        if (JSON.stringify(expected.combatDefinitions ?? {}) !== JSON.stringify(combatDefinitions) && !setup?.combatDefinitions) {
          patch.combatDefinitions = combatDefinitions;
        }
        const actions = autoQuickbar ? addedQuickbarGrants(expected.grants, grants) : [];
        if (autoQuickbar) for (const action of Object.keys(setup?.genericActions ?? {})) {
          if (!Object.hasOwn(expected.genericActions ?? {}, action)) actions.push({ kind: "generic", action });
        }
        if (autoQuickbar && conditions) {
          for (const effect of Object.keys(conditions.grants)) {
            if (!Object.hasOwn(conditions.beforeGrants, effect)) actions.push({ kind: "effect", effect });
          }
        }
        const expectedStats = JSON.stringify(item.metadata[TOKEN_STATS]);
        const catalogChanged = catalog !== room.catalog;
        const global = catalogChanged ? { ...room, catalog } : room;
        if (catalogChanged) writeSkills(obr, "gm", global);
        let rollbackEffects, conditionState, filledQuickbar;
        try {
          if (conditions) rollbackEffects = await writeConditionImport(obr, conditions, () => allowed && version === scene);
          await updateTokenProfile(obr, id, { gm: true, current }, (profile, latest) => {
            if (Object.keys(patch).some((key) => JSON.stringify(profile[key]) !== JSON.stringify(expected[key])) ||
                stats && JSON.stringify(latest.metadata[TOKEN_STATS]) !== expectedStats) {
              throw Error("The token changed. Review its current assignments and try again.");
            }
            if (conditions) {
              applyConditionImport(latest, conditions);
              conditionState = latest.metadata[TOKEN_CONDITIONS];
            }
            if (conditionGrants !== undefined) {
              conditionState = restoredConditions(latest, conditionGrants);
              latest.metadata[TOKEN_CONDITIONS] = conditionState;
            }
            if (stats) latest.metadata[TOKEN_STATS] = stats;
            const quickbar = fillQuickbar(profile.quickbar, actions);
            filledQuickbar = quickbar !== profile.quickbar ? quickbar : undefined;
            return { ...profile, ...patch, ...(filledQuickbar ? { quickbar: filledQuickbar } : {}) };
          });
        } catch (error) {
          if (rollbackEffects) await rollbackEffects().catch(console.error);
          if (catalogChanged && JSON.stringify(readSkills(obr, "gm")) === JSON.stringify(global)) {
            writeSkills(obr, "gm", room);
          }
          throw error;
        }
        const latest = tokens.get(id) ?? item;
        tokens.set(id, { ...latest, metadata: {
          ...latest.metadata, [TOKEN_PROFILE]: { ...tokenProfile(latest), ...patch,
            ...(filledQuickbar ? { quickbar: filledQuickbar } : {}) },
          ...(stats ? { [TOKEN_STATS]: stats } : {}),
          ...(conditionState ? { [TOKEN_CONDITIONS]: conditionState } : {}),
        } });
      } else {
        if (!current()) throw Error("The scene or your GM access changed.");
        writeSkills(obr, "gm", next);
      }
      config = withTokenGrants(item ? readSkills(obr, "gm") : next, tokens.values());
      after?.();
      await obr.broadcast.sendMessage(SKILL_CHANGED, grant?.id ? { grant } : {}, { destination: "ALL" }).catch(console.error);
      feedback.textContent = message;
    } catch (error) {
      feedback.textContent = error.message || "Couldn’t save changes.";
    } finally {
      saving = false;
      render();
    }
  }

  const showConditions = setupConditionControls(obr, document.querySelector("[data-condition-controls]"));
  const gmConditions = setupGMConditionPanel(obr, {
    findToken: id => tokens.get(id),
    getTokens: () => tokens.values(),
    onCreate: (name) => { showEditNavigation(name); showCreatePane("create-effect"); showView("create"); },
    current: () => {
      const version = scene;
      return () => allowed && version === scene;
    },
    report: (message) => { feedback.textContent = message; },
  });
  const chronicle = setupChronicleImport({
    active: () => allowed && isHost && !saving && !restoringBackup,
    selected: () => tokens.get(token.value),
    scene: () => scene,
    entries: () => catalogEntries(config),
    roomMetadata: () => obr.room.getMetadata(),
    report: (message) => { feedback.textContent = message; },
    save,
  });

  byId("migrate-import-definitions")?.addEventListener("click", async () => {
    if (!isHost || !allowed || saving || restoringBackup) return;
    const version = scene;
    const current = () => isHost && allowed && scene === version;
    saving = true;
    render();
    try {
      const { self, gm } = await skillConnections(obr);
      if (self.role !== "GM" || self.connectionId !== gm?.connectionId) throw Error("Only the active GM can migrate definitions.");
      const [items, metadata] = await Promise.all([obr.scene.items.getItems(isCharacter), obr.room.getMetadata()]);
      if (!current()) throw Error("The scene changed. Run the migration again.");
      const room = readSkills(obr, "gm");
      const plan = planImportMigration(room, metadata, items);
      await writeMigratedImports(obr, items, plan, current);
      if (!current() || JSON.stringify(readSkills(obr, "gm")) !== JSON.stringify(room)) {
        throw Error("The catalog changed. Token copies were kept. Run the migration again.");
      }
      if (Object.keys(plan.roomEffects).length) {
        const latest = await obr.room.getMetadata();
        if (!current() || Object.keys(plan.roomEffects).some(key => JSON.stringify(latest[key]) !== JSON.stringify(metadata[key]))) {
          throw Error("The room’s effects changed. Token copies were kept. Run the migration again.");
        }
        await obr.room.setMetadata(plan.roomEffects);
      }
      if (!current() || JSON.stringify(readSkills(obr, "gm")) !== JSON.stringify(room)) {
        throw Error("The catalog changed. Token copies were kept. Run the migration again.");
      }
      if (plan.count) writeSkills(obr, "gm", { ...room, catalog: plan.catalog });
      await refresh();
      await obr.broadcast.sendMessage(SKILL_CHANGED, {}, { destination: "ALL" }).catch(console.error);
      feedback.textContent = plan.count + " definitions moved to tokens." +
        (plan.pending.length ? " " + plan.pending.length + " left for other scenes or shared spell links." : "");
    } catch (error) { feedback.textContent = error.message || "Couldn’t migrate definitions."; }
    finally { saving = false; render(); }
  });

  const tokenFile = byId("token-file");
  byId("export-token").addEventListener("click", async () => {
    const item = tokens.get(token.value);
    if (!allowed || !isHost || saving || !item) return;
    try {
      const { self, gm } = await skillConnections(obr);
      if (self.role !== "GM" || gm?.connectionId !== self.connectionId) throw Error("Only the current host can export a token.");
      const slug = (item.name || "token").replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 50);
      saveBackup(TOKEN_BACKUP, tokenSnapshot(config, item), "overhead-chat-" + slug);
      feedback.textContent = "Backup exported.";
    } catch (error) { feedback.textContent = error.message || "Couldn’t export the backup."; }
  });
  byId("import-token").addEventListener("click", () => {
    if (allowed && !saving && token.value) tokenFile.click();
  });
  tokenFile.addEventListener("change", async () => {
    const [file] = tokenFile.files;
    tokenFile.value = "";
    if (!file) return;
    const version = scene;
    const selected = token.value;
    try {
      const data = await readBackup(file, TOKEN_BACKUP);
      if (saving || !allowed || version !== scene || selected !== token.value) {
        throw Error("The selection changed. Choose the backup again.");
      }
      if (!selected) throw Error("Choose a character to receive the backup.");
      let restored;
      await save((next, id) => { restored = importToken(next, id, data); }, {
        tokenRequired: true, restoredToken: () => restored, autoQuickbar: false, after: hideCustomization,
        message: "Token backup imported.",
      });
    } catch (error) { feedback.textContent = error.message || "Couldn’t import the backup."; }
  });

  function remember() {
    if (!allowed || firstLoad) return;
    const entryKey = (entry) => entry && entry.kind + ":" + entry.id;
    const item = tokens.get(token.value);
    const currentEditor = editingSpell ? spellEditor : editor;
    const state = {
      token: token.value,
      view: activeView,
      tokenPane: activeTokenPane,
      createPane: activeCreatePane,
      focusedEdit: !editingNotice.hidden,
      pane: activePane,
      search: search.value,
      filter: filters.find((input) => input.checked)?.value,
      assignedOnly: assignedOnly.checked,
      showOtherImports: showOtherImports.checked,
      entry: entryKey(editingSpell ?? editing),
      template: entryKey(templateEntry),
      draft: templateEntry ? formValues(editor) : formDraft(currentEditor, editorBaseline),
      formulas: (editingSpell ? spellFormulaEditor : definitionFormulaEditor).draft(),
      grant: entryKey(customEntry),
      grantDraft: customEntry && formValues(customize),
      statsVersion: item && JSON.stringify(readTokenStats(item)),
      statsDraft: item && formValues(statsForm),
      scroll: document.scrollingElement.scrollTop,
      resultsScroll: activeView === "token-panel" && activeTokenPane === "skills" ? results.scrollTop : resultsScroll,
    };
    try { sessionStorage.setItem(stateKey, JSON.stringify(state)); } catch { /* Session storage may be disabled. */ }
  }

  function recalled() {
    try {
      const state = JSON.parse(sessionStorage.getItem(stateKey));
      if (typeof state?.token === "string" && (!explicitToken || explicitToken === state.token)) return state;
    } catch { /* Ignore unavailable or corrupt session state. */ }
    return undefined;
  }

  function restore(state) {
    const entries = catalogEntries(config);
    const find = (key) => entries.find(({ kind, id }) => kind + ":" + id === key);
    const entry = find(state.entry);
    const template = find(state.template);
    const grant = find(state.grant);
    const item = tokens.get(token.value);
    if (typeof state.search === "string") search.value = state.search;
    const filter = filters.find((input) => input.value === state.filter);
    if (filter) filter.checked = true;
    assignedOnly.checked = state.assignedOnly === true;
    showOtherImports.checked = state.showOtherImports === true;
    renderResults();
    if (entry) editDefinition(entry, false);
    else if (template && (isWeapon(template.kind) || spellCanBeCloned(template))) startDefinition(template, true);
    if (!state.entry || entry) {
      if (editingSpell) {
        restoreForm(spellEditor, state.draft, soundChoices);
        if (state.formulas) spellFormulaEditor.fill(state.formulas);
      }
      else {
        if (typeof state.draft?.appliedEffect === "string") effectChoices(state.draft.appliedEffect);
        restoreForm(editor, state.draft, soundChoices);
        editorType(state.draft?.animation ?? fields.animation.value);
        effectTargetControl();
        if (state.formulas) definitionFormulaEditor.fill(state.formulas);
        if (editorTabs.some((tab) => tab.getAttribute("aria-controls") === state.pane)) selectEditorPane(state.pane);
      }
    }
    if (item && state.token === item.id) {
      if (grant?.fields?.length) {
        openCustomization(grant);
        restoreForm(customize, state.grantDraft);
      }
      if (JSON.stringify(readTokenStats(item)) === state.statsVersion) {
        restoreForm(statsForm, state.statsDraft, undefined, true);
      }
    }
    const requestedPane = state.view === "stats" ? "stats" : state.tokenPane;
    const previousPane = tokenTabs.some((tab) => tab.getAttribute("aria-controls") === requestedPane) ? requestedPane : "skills";
    const view = state.view === "create-effect" ? "create"
      : ["skills", "stats"].includes(state.view) ? "token-panel" : state.view;
    const previousCreate = state.view === "create-effect" || state.createPane === "create-effect" ? "create-effect" : "create-attack";
    showCreatePane(previousCreate);
    if (previousCreate === "create-effect" || state.focusedEdit === false) showEditNavigation();
    if (views.some((tab) => tab.getAttribute("aria-controls") === view)) showView(view);
    showTokenPane(previousPane);
    resultsScroll = Number.isFinite(state.resultsScroll) ? state.resultsScroll : 0;
    if (activeView === "token-panel" && activeTokenPane === "skills") results.scrollTop = resultsScroll;
    document.scrollingElement.scrollTop = Number.isFinite(state.scroll) ? state.scroll : 0;
  }

  window.addEventListener("pagehide", remember);

  async function refresh() {
    const requested = ++revision;
    try {
      const [{ self, gm, hosting }, ready] = await Promise.all([skillConnections(obr), obr.scene.isReady()]);
      if (requested !== revision) return;
      const eligible = self.role === "GM";
      isHost = eligible && gm?.connectionId === self.connectionId;
      observedTerm = hosting?.term + "/" + hosting?.ready;
      allowed = eligible && Boolean(gm) && ready;
      byId("access").hidden = allowed;
      byId("workspace").hidden = !eligible;
      byId("host-backup-controls").hidden = !isHost;
      for (const id of ["host-profile-controls", "token-backup", "chronicle-import"]) {
        const panel = byId(id);
        if (panel) panel.hidden = !isHost;
      }
      if (!allowed) {
        tokens.clear();
        roster = undefined;
        token.replaceChildren();
        showStats(undefined, false);
        byId("access").textContent = self.role !== "GM" ? "GM access required."
          : !ready ? "Open a scene to assign skills and equipment." : "The host is offline. Use Host to claim hosting.";
        if (eligible) { showView("host"); render(); }
        return;
      }
      const state = firstLoad ? recalled() : undefined;
      let cannotReachHost = false;
      const [items, selection, editView] = await Promise.all([
        obr.scene.items.getItems(isCharacter), firstLoad && !tokenInput ? obr.player.getSelection() : [],
        hosting ? callHost(obr, "edit-view").catch(error => {
          cannotReachHost = !isHost;
          console.error(error);
        }) : undefined,
      ]);
      if (requested !== revision) return;
      const fallback = tokenInput || (selection?.length === 1 ? selection[0] : "");
      const resumeToken = state && (!state.token || items.some(({ id }) => id === state.token));
      const selected = firstLoad ? (resumeToken ? state.token : fallback) : token.value;
      firstLoad = false;
      hostEditor = editView;
      if (cannotReachHost) {
        allowed = false;
        byId("access").hidden = false;
        byId("access").textContent = "The current host’s assignment service didn’t respond. Check Host for the active host.";
      }
      config = withTokenGrants(isHost ? readSkills(obr, "gm") : editView?.config ?? {}, items);
      tokens = new Map(items.sort((a, b) => (a.name || "").localeCompare(b.name || "")).map((item) => [item.id, item]));
      const options = [...tokens.values()].map(({ id, name }) => [id, name || "Unnamed character"]);
      const nextRoster = JSON.stringify(options);
      if (roster !== nextRoster) {
        choices(token, [["", "Choose a character"], ...options]);
        roster = nextRoster;
      }
      token.value = tokens.has(selected) ? selected : "";
      if (!token.value) hideCustomization();
      render();
      if (state) restore(state);
      if (params.has("host") || params.has("reclaim")) { showView("host"); params.delete("host"); params.delete("reclaim"); }
      else if (params.has("data")) { showView("backup"); params.delete("data"); }
      void characters.refresh().catch(console.error);
    } catch (error) {
      if (requested !== revision) return;
      allowed = false;
      byId("access").hidden = false;
      byId("access").textContent = "Couldn’t load the assignment window.";
      if (!byId("workspace").hidden) showView("host");
      console.error(error);
    }
  }
  const reload = () => void refresh();
  token.addEventListener("change", () => { hideCustomization(); feedback.textContent = ""; render(); });
  search.addEventListener("input", renderResults);
  assignedOnly.addEventListener("change", renderResults);
  showOtherImports.addEventListener("change", renderResults);
  document.querySelector(".filters").addEventListener("change", renderResults);
  obr.player.onChange(({ role }) => { if (role !== "GM" || !allowed) reload(); });
  obr.party.onChange(reload);
  obr.room.onMetadataChange(metadata => {
    conditionMetadata = metadata;
    effects = conditionCatalog(metadata);
    effectChoices();
    showGenericActions();
    const state = hostingRecord(metadata);
    if (state?.term + "/" + state?.ready !== observedTerm || !allowed) reload();
  });
  obr.broadcast.onMessage(SKILL_CHANGED, () => { if (!isHost) reload(); });
  obr.scene.onReadyChange(() => { scene++; hideCustomization(); reload(); });
  window.addEventListener("storage", ({ key }) => {
    if (!isHost || !allowed) return;
    if (key === skillsStorageKey(obr, "gm")) reload();
    if (key === characterLibraryKey(obr)) characters.render(tokens.get(token.value), !saving);
  });
  obr.scene.items.onChange((items) => {
    if (!allowed) return;
    const sceneCharacters = items.filter(isCharacter);
    const rosterChanged = sceneCharacters.length !== tokens.size ||
      sceneCharacters.some(({ id, name }) => !tokens.has(id) || tokens.get(id).name !== name);
    if (rosterChanged) { reload(); return; }

    const combatChanged = sceneCharacters.some(item => {
      const before = tokenProfile(tokens.get(item.id));
      const after = tokenProfile(item);
      return JSON.stringify([before.grants, before.combatDefinitions]) !== JSON.stringify([after.grants, after.combatDefinitions]);
    });
    const conditionCatalogChanged = sceneCharacters.some(item =>
      JSON.stringify(tokenProfile(tokens.get(item.id)).conditionDefinitions) !== JSON.stringify(tokenProfile(item).conditionDefinitions));
    const previous = tokens.get(token.value);
    tokens = new Map(sceneCharacters.map(item => [item.id, item]));
    const selected = tokens.get(token.value);
    if (combatChanged) {
      config = withTokenGrants(isHost ? readSkills(obr, "gm") : hostEditor?.config ?? {}, sceneCharacters);
      render();
      return;
    }
    const selectedMetadataChanged = key => JSON.stringify(previous?.metadata?.[key]) !== JSON.stringify(selected?.metadata?.[key]);
    const profileChanged = key => JSON.stringify(tokenProfile(previous)[key]) !== JSON.stringify(tokenProfile(selected)[key]);
    const oldEquipment = tokenEquipment(previous);
    const newEquipment = tokenEquipment(selected);
    const equipmentChanged = oldEquipment.weapon !== newEquipment.weapon || oldEquipment.rangedWeapon !== newEquipment.rangedWeapon;
    const statsChanged = selectedMetadataChanged(TOKEN_STATS);
    const conditionsChanged = selectedMetadataChanged(TOKEN_CONDITIONS);
    const genericChanged = profileChanged("genericActions");
    if (genericChanged || equipmentChanged || statsChanged) showGenericActions();
    if (conditionsChanged || statsChanged) showStats(selected, allowed);
    if (equipmentChanged || genericChanged || profileChanged("quickbar") || conditionsChanged ||
        conditionCatalogChanged || statsChanged) {
      editLoadout(selected, config, !saving && Boolean(hostEditor?.scene));
    }
    if (conditionsChanged || conditionCatalogChanged) {
      gmConditions.render(selected, !saving);
      showConditions(selected);
    }
    if (selectedMetadataChanged(CHARACTER_ID) || selected?.createdUserId !== previous?.createdUserId) {
      characters.render(selected, !saving);
    }
  });
  startDefinition();
  void obr.room.getMetadata().then(metadata => {
    conditionMetadata = metadata;
    effects = conditionCatalog(metadata);
    effectChoices();
    showGenericActions();
  }).catch(console.error);
  reload();
}

OBR.onReady(() => {
  if (new URLSearchParams(location.search).has("move")) resumeMoveWhenClosed(OBR);
  initialize(OBR);
});

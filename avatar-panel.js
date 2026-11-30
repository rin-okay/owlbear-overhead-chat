import { tokenProfile } from "./token-profile.js";
import OBR from "./obr.js";
import { setupAvatarCreator } from "./avatar-creator.js?v=3.0.2";
import { BUILTIN_EMOTES } from "./emotes.js?v=2.7.21";
import { SKILLS } from "./skills.js?v=3.1.0";
import { isPublicToken } from "./rules.js";
import {
  savedAvatarSlots, saveAvatarSlot, savedAvatarMode, saveAvatarMode,
  importLegacyQuickbar, legacyQuickbarSlots, savedQuickbarSlots, saveQuickbarSlot,
} from "./session.js?v=3.2.12";

export function setupAvatarPanel(panel, openDialog = (open) => open()) {
  const list = panel.querySelector("#avatar-slots");
  const talkPanel = panel.querySelector("#avatar-talk-panel");
  const changePanel = panel.querySelector("#avatar-change-panel");
  const talkButton = panel.querySelector("#avatar-talk");
  const changeButton = panel.querySelector("#avatar-change");
  const views = [
    ["talk", talkButton, talkPanel],
    ["change", changeButton, changePanel],
  ];
  // A cached popover can still have the two-tab markup after the JavaScript updates.
  const bindingsButton = panel.querySelector("#avatar-bindings");
  const bindingsPanel = panel.querySelector("#avatar-bindings-panel");
  if (bindingsButton && bindingsPanel) views.push(["bindings", bindingsButton, bindingsPanel]);

  const creatorButton = panel.querySelector("#avatar-creator");
  const creatorPanel = panel.querySelector("#avatar-creator-panel");
  if (creatorButton && creatorPanel) {
    views.push(["creator", creatorButton, creatorPanel]);
    setupAvatarCreator(creatorPanel, openDialog);
  }

  const status = talkPanel.querySelector("[role=status]");
  let canTalk = false;
  const selects = Array.from({ length: 9 }, (_, index) => {
    const row = document.createElement("label");
    row.append(String(index + 1));
    const select = document.createElement("select");
    select.disabled = true;
    select.addEventListener("change", () => {
      if (canTalk) saveAvatarSlot(index, select.value);
    });
    row.append(select);
    list.append(row);
    return select;
  });
  let revision = 0;
  let lastChoices;

  const { setToken: setQuickbarToken, showSpells } = setupQuickbar(changePanel, openDialog);

  let activeView = "change";
  function selectView(mode) {
    activeView = mode;
    for (const [id, button, view] of views) {
      button.setAttribute("aria-pressed", String(id === mode));
      view.hidden = id !== mode;
    }
  }

  for (const [mode, button] of views) {
    button.addEventListener("click", () => {
      if (mode === "talk" && !canTalk) return;
      if (canTalk && (mode === "talk" || mode === "change")) saveAvatarMode(mode);
      selectView(mode);
      if (mode === "talk") void loadTokens();
    });
  }
  const refresh = (items, role) => {
    const gm = role === "GM";
    if (gm !== canTalk) {
      canTalk = gm;
      talkButton.hidden = !gm;
      if (activeView === "talk" || activeView === "change") selectView(gm ? savedAvatarMode() : "change");
      ++revision;
    }
    return loadTokens(items);
  };
  return { refresh, showSpells, setQuickbarToken };

  async function loadTokens(items) {
    if (!canTalk || panel.hidden || talkPanel.hidden) return;
    const requested = ++revision;
    try {
      const ready = await OBR.scene.isReady();
      const tokens = ready ? (items ?? await OBR.scene.items.getItems()) : [];
      if (requested !== revision || panel.hidden || talkPanel.hidden) return;
      const choices = tokens.filter((token) => isPublicToken(token) && !token.locked)
        .map(({ id, name }) => ({ id, name: name || "Unnamed token" }))
        .sort((a, b) => a.name.localeCompare(b.name));
      status.textContent = ready ? "" : "Open a scene to assign avatars.";
      const signature = JSON.stringify([ready, choices, savedAvatarSlots()]);
      if (signature === lastChoices) return;
      lastChoices = signature;
      for (const [index, select] of selects.entries()) {
        const saved = savedAvatarSlots()[index];
        select.replaceChildren(new Option("No avatar", ""));
        if (saved && !choices.some(({ id }) => id === saved)) {
          select.add(new Option("Unavailable token", saved));
        }
        for (const { id, name } of choices) select.add(new Option(name, id));
        select.value = saved;
        select.disabled = !ready;
      }
    } catch {
      if (requested === revision) status.textContent = "Couldn’t load scene tokens.";
    }
  }
}

function setupQuickbar(panel, openDialog) {
  const list = panel.querySelector("#avatar-art-slots");
  const status = panel.querySelector("[role=status]");
  const picker = panel.querySelector("#avatar-scene-art");
  const source = panel.querySelector("#avatar-art-source");
  const use = panel.querySelector("#avatar-art-use");
  const cancel = panel.querySelector("#avatar-art-cancel");
  const legacyDetails = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Preview saved browser quickbar";
  const legacyList = document.createElement("ul");
  const migrate = document.createElement("button");
  migrate.type = "button";
  legacyDetails.append(summary, legacyList, migrate);
  list.before(legacyDetails);

  let token;
  let revision = 0;
  let spells = [];
  let slots = savedQuickbarSlots();
  let pending;
  let opening = false;
  let saving = false;
  const drafts = new Map();

  function closePicker(restoreFocus = false) {
    const previous = pending;
    pending = undefined;
    picker.hidden = true;
    source.replaceChildren();
    if (restoreFocus) previous?.control.focus();
  }

  function setToken(next) {
    const changed = next?.id !== token?.id;
    const profileChanged = JSON.stringify(tokenProfile(next).quickbar) !==
      JSON.stringify(tokenProfile(token).quickbar);
    const redraw = changed || profileChanged || next?.locked !== token?.locked || next?.name !== token?.name;
    token = next;
    if (changed) {
      revision++;
      drafts.clear();
      closePicker();
      legacyDetails.open = false;
      status.textContent = "";
    }
    if (redraw) render();
  }

  function selectedToken() {
    const chosen = token;
    const at = revision;
    return { chosen, current: () => at === revision && chosen?.id === token?.id && !token?.locked };
  }

  async function save(operation, message = "") {
    if (!token || token.locked || saving) return;
    const { chosen, current } = selectedToken();
    saving = true;
    status.textContent = "";
    render();
    try {
      await operation(chosen, current);
      if (current()) {
        const [updated] = await OBR.scene.items.getItems([chosen.id]);
        if (current() && updated) { token = updated; status.textContent = message; }
      }
    } catch (error) {
      if (current()) status.textContent = error.message || "Couldn’t save this quickbar.";
    } finally {
      saving = false;
      render();
    }
  }

  function saveSlot(index, value) {
    return save((chosen, current) => saveQuickbarSlot(chosen, index, value, current));
  }

  function assignImage(index, kind, asset) {
    const value = kind === "avatar" ? { kind, artwork: asset }
      : { kind, emote: { image: asset.image }, name: asset.name };
    drafts.delete(index);
    return saveSlot(index, value);
  }

  async function chooseImage(index, kind, control) {
    if (opening || saving || !token) return;
    const { current } = selectedToken();
    opening = true;
    closePicker();
    render();
    status.textContent = "";
    try {
      let assets;
      try {
        assets = await openDialog(() =>
          OBR.assets.downloadImages(false, undefined, kind === "avatar" ? "CHARACTER" : undefined));
      } catch {
        if (!await OBR.scene.isReady()) throw Error("Open a scene to choose an image from one of your tokens.");
        const tokens = await OBR.scene.items.getItems((item) => item.type === "IMAGE" &&
          item.visible === true && item.createdUserId === OBR.player.id && (kind === "emote" || isPublicToken(item)));
        if (!current() || panel.closest("[hidden]")) return;
        if (!tokens.length) throw Error("The assets picker is unavailable. Place the image in the scene first, or ask the GM to assign you as its owner.");
        tokens.sort((left, right) => (left.name || "").localeCompare(right.name || ""));
        source.replaceChildren(...tokens.map((item) => new Option(item.name || "unnamed image", item.id)));
        pending = { index, kind, control, tokens };
        picker.hidden = false;
        status.textContent = "Choose an image for slot " + ((index + 1) % 10) + ".";
        source.focus();
        return;
      }
      if (!current()) return;
      const [asset] = assets;
      if (!asset) return;
      if (kind === "avatar" && asset.type !== "CHARACTER") throw Error("Choose an image from Characters.");
      await assignImage(index, kind, asset);
    } catch (error) {
      if (current()) status.textContent = error.message || "Couldn’t load this image.";
    } finally {
      opening = false;
      render();
    }
  }

  use.addEventListener("click", () => {
    if (!pending) return;
    const { index, kind, tokens } = pending;
    const image = tokens.find(({ id }) => id === source.value);
    if (!image) return;
    closePicker(true);
    void assignImage(index, kind, image);
  });
  cancel.addEventListener("click", () => {
    closePicker(true);
    status.textContent = "";
  });

  const rows = Array.from({ length: 10 }, (_, index) => {
    const key = (index + 1) % 10;
    const number = document.createElement("span");
    number.textContent = key;
    const row = document.createElement("div");
    row.className = "avatar-art-slot";
    const type = document.createElement("select");
    type.setAttribute("aria-label", "slot " + key + " type");
    for (const [id, name] of [["", "empty"], ["avatar", "avatar"], ["emote", "emote"], ["spell", "spell"]]) {
      type.add(new Option(name, id));
    }
    const art = document.createElement("button");
    art.type = "button";
    const emote = document.createElement("select");
    emote.setAttribute("aria-label", "slot " + key + " emote");
    const spell = document.createElement("select");
    spell.setAttribute("aria-label", "slot " + key + " spell");
    type.addEventListener("change", () => {
      if (pending?.index === index) closePicker();
      if (type.value) {
        drafts.set(index, type.value);
        render();
      } else {
        drafts.delete(index);
        void saveSlot(index, null);
      }
    });
    art.addEventListener("click", () => void chooseImage(index, "avatar", art));
    emote.addEventListener("change", () => {
      if (emote.value === "custom") {
        void chooseImage(index, "emote", emote);
      } else if (Object.hasOwn(BUILTIN_EMOTES, emote.value)) {
        if (pending?.index === index) closePicker();
        drafts.delete(index);
        void saveSlot(index, { kind: "emote", emote: { id: emote.value } });
      }
    });
    spell.addEventListener("change", () => {
      if (!spells.includes(spell.value)) return;
      drafts.delete(index);
      void saveSlot(index, { kind: "spell", skill: spell.value });
    });
    row.append(number, type, art, emote, spell);
    list.append(row);
    return { type, art, emote, spell };
  });

  function render() {
    slots = savedQuickbarSlots(token);
    const disabled = !token || token.locked || saving || opening;
    const legacy = tokenProfile(token).quickbar === undefined && legacyQuickbarSlots();
    legacyDetails.hidden = !token || !legacy;
    migrate.disabled = disabled;
    migrate.textContent = "Copy to " + (token?.name || "selected token");
    if (legacy) {
      legacyList.replaceChildren(...legacy.flatMap((slot, index) => {
        if (!slot) return [];
        const li = document.createElement("li");
        const name = slot.artwork?.name ?? (slot.name || slot.emote?.id ||
          (slot.skill && (SKILLS[slot.skill]?.name ?? slot.skill)) || "image emote");
        li.textContent = ((index + 1) % 10) + " · " + name;
        return [li];
      }));
    }
    if (!token) status.textContent = "Choose an avatar to edit its quickbar.";
    if (token?.locked) status.textContent = "Unlock this token to edit its quickbar.";
    rows.forEach(({ type, art, emote, spell }, index) => {
      const value = slots[index];
      type.value = drafts.get(index) ?? value?.kind ?? "";
      type.disabled = art.disabled = emote.disabled = spell.disabled = disabled;
      art.hidden = type.value !== "avatar";
      emote.hidden = type.value !== "emote";
      spell.hidden = type.value !== "spell";
      art.textContent = value?.artwork?.name ?? "choose art";
      art.title = art.textContent;
      emote.replaceChildren(new Option("choose emote", ""),
        ...Object.entries(BUILTIN_EMOTES).map(([id, glyph]) => new Option(glyph + " " + id, id)),
        new Option("choose asset…", "custom"));
      if (value?.emote?.image) emote.add(new Option(value.name || "custom image", "image"));
      emote.value = value?.emote?.id ?? (value?.emote?.image ? "image" : "");
      const skill = value?.skill;
      spell.replaceChildren(new Option(spells.length ? "choose spell" : "no granted spells", ""),
        ...spells.map((id) => new Option(SKILLS[id].name, id)));
      if (skill && !spells.includes(skill)) {
        spell.add(new Option((SKILLS[skill]?.name ?? skill) + " (unavailable)", skill));
      }
      spell.value = skill || "";
    });
  }

  migrate.addEventListener("click", () => {
    const legacy = legacyQuickbarSlots();
    if (legacy) void save((chosen, current) => importLegacyQuickbar(chosen, legacy, current), "Saved browser quickbar copied.");
  });

  render();
  return { setToken, showSpells(available) {
    const next = available.filter((id) => id !== "spear" && id !== "ranged" && Object.hasOwn(SKILLS, id));
    if (next.join() === spells.join()) return;
    spells = next;
    render();
  } };
}

import { gmQuickbarActions, quickbarActionKey, quickbarAttack } from "../quickbar-actions.js";
import { conditionCatalog, TOKEN_CONDITIONS } from "../conditions.js";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import {
  addedQuickbarGrants, fillQuickbar, TOKEN_PROFILE, tokenEquipment,
  effectiveTokenMovement, tokenGrants, tokenMovement, tokenProfile, updateTokenProfile, withTokenGrants,
} from "../token-profile.js";
import { importToken, readTokenBackup, tokenSnapshot } from "../assignment-backup.js";
import { availableSpells, availableWeapons, tokenTeams } from "../skills.js?v=3.2.15";
import { reachableTargets } from "../target-cycle.js";
import { TOKEN_STATS } from "../stats.js?v=3.1.0";

const storage = new Map();
globalThis.window = { addEventListener() {} };
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

test("new grants fill empty quickbar slots in order and leave full bars alone", () => {
  const missile = { kind: "spell", skill: "missile" };
  const maul = { kind: "weapon", weapon: "maul" };
  const rage = { kind: "effect", effect: "rage" };
  const actions = addedQuickbarGrants({ spells: ["sleep"] }, { spells: ["sleep", "missile"], weapons: ["maul"] });
  assert.deepEqual(actions, [missile, maul]);
  const slots = fillQuickbar([null, maul], [...actions, rage]);
  assert.deepEqual(slots.slice(0, 3), [missile, maul, rage]);
  assert.deepEqual(slots[9], { kind: "spell", skill: "sleep" });
  const full = Array(10).fill(maul);
  assert.equal(fillQuickbar(full, [rage]), full);
});

const listenerKey = "io.github.rin-okay.motif-v2/audio-token";
const token = (id, overrides = {}) => ({
  id, name: id, type: "IMAGE", layer: "CHARACTER", visible: true, locked: false,
  createdUserId: "guest", image: { url: "https://example.test/avatar.png" },
  metadata: { [TOKEN_STATS]: { editable: true }, [listenerKey]: { userId: "guest" } },
  ...overrides,
});

function fakeSDK(items, role = "PLAYER") {
  let failure;
  let writeCount = 0;
  const sdk = {
    room: { id: "test", async getPermissions() { return ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"]; } },
    player: { id: role === "GM" ? "gm" : "guest", async getRole() { return role; } },
    scene: {
      async isReady() { return true; },
      items: {
        async getItems(ids) { return items.filter(({ id }) => ids.includes(id)); },
        async updateItems(ids, update) {
          const targets = items.filter(({ id }) => ids.includes(id));
          const next = structuredClone(targets);
          update(next);
          if (failure) throw failure;
          for (let index = 0; index < targets.length; index++) Object.assign(targets[index], next[index]);
          writeCount++;
        },
      },
    },
  };
  return { sdk, writes: () => writeCount, fail: (error) => { failure = error; } };
}

const avatarKey = JSON.stringify(["chat.overhead.avatar.v1", "test", "guest"]);
let playerSdk;
globalThis.profileTestOBR = {
  room: { id: "test" }, player: { id: "guest" },
  get scene() { return playerSdk.scene; },
};
globalThis.profileTestOBR.room.getPermissions = () => playerSdk.room.getPermissions();
globalThis.profileTestOBR.player.getRole = () => playerSdk.player.getRole();
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./obr.js") {
      return { url: "data:text/javascript,export default globalThis.profileTestOBR; export function buildImage() {}", shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { savedQuickbarSlots, saveQuickbarSlot } = await import("../session.js");
const { setupQuickbar, setupTokenMovementControls } = await import("../avatar-panel.js");
hooks.deregister();

test("the quickbar editor refreshes when the assigned token changes", (t) => {
  class Element {
    children = [];
    textContent = "";

    addEventListener() {}
    setAttribute() {}
    append(...children) { this.children.push(...children); }
    add(child) { this.append(child); }
    replaceChildren(...children) { this.children = children; }
  }
  const slots = new Element();
  const status = new Element();
  const controls = new Map(["#avatar-scene-art", "#avatar-art-source", "#avatar-art-use",
    "#avatar-art-cancel"].map((key) => [key, new Element()]));
  controls.set("#avatar-art-slots", slots);
  controls.set("[role=status]", status);
  const oldDocument = globalThis.document;
  const oldOption = globalThis.Option;
  globalThis.document = { createElement: () => new Element() };
  globalThis.Option = class { constructor(text, value) { this.text = text; this.value = value; } };
  t.after(() => { globalThis.document = oldDocument; globalThis.Option = oldOption; });

  const first = token("first", { metadata: { [TOKEN_PROFILE]: { quickbar: [
    { kind: "emote", emote: { id: "heart" } },
  ] } } });
  const second = token("second");
  const { setToken } = setupQuickbar({ querySelector: (selector) => controls.get(selector) ?? null });
  const [, type, , emote] = slots.children[0].children;
  assert.equal(type.disabled, true);
  setToken(first);
  assert.equal(type.disabled, false);
  assert.equal(type.value, "emote");
  assert.equal(emote.value, "heart");
  setToken(second);
  assert.equal(type.value, "");
  setToken(null);
  assert.equal(type.disabled, true);
  assert.match(status.textContent, /Choose an avatar/);
});

test("token configuration is authoritative and browser-only grants are ignored", async () => {
  const a = token("a");
  const b = token("b");
  const { sdk, writes } = fakeSDK([a, b], "GM");
  const old = { enabled: true, weaponsByToken: { a: ["maul"] }, missileTokens: ["a"],
    teamsByToken: { b: ["red"] }, spellParametersByToken: { a: { bless: 4 } } };
  await updateTokenProfile(sdk, a.id, { gm: true }, (profile) => ({
    ...profile, grants: { weapons: ["sword"], spells: ["bless"], teams: ["green"] },
  }));
  assert.equal(writes(), 1);
  const combined = withTokenGrants(old, [a, b]);
  assert.deepEqual(availableSpells(combined, a.id), ["bless"]);
  assert.deepEqual(availableWeapons(combined.weaponsByToken.a, combined), ["generic_slash", "sword"]);
  assert.deepEqual(tokenTeams(combined, b.id), []);
  assert.equal(combined.spellParametersByToken, undefined);
  assert.equal(combined.missileTokens, undefined);
  assert.deepEqual(a.metadata[TOKEN_STATS], { editable: true });
  assert.deepEqual(a.metadata[listenerKey], { userId: "guest" });
});

test("failed or stale updates keep the token unchanged and can be retried", async () => {
  const a = token("a");
  const { sdk, fail } = fakeSDK([a], "GM");
  const change = (profile) => ({ ...profile, grants: { spells: ["bless"] } });
  fail(Error("SDK write rejected"));
  await assert.rejects(updateTokenProfile(sdk, a.id, { gm: true }, change), /rejected/);
  assert.deepEqual(tokenProfile(a), {});
  fail();
  await assert.rejects(updateTokenProfile(sdk, a.id, { gm: true, current: () => false }, change), /changed/);
  await updateTokenProfile(sdk, a.id, { gm: true }, change);
  assert.deepEqual(tokenProfile(a).grants.spells, ["bless"]);
});

test("equipment is per token and respects native ownership in normal use", async () => {
  const a = token("a");
  const b = token("b", { createdUserId: "gm" });
  const { sdk } = fakeSDK([a, b]);
  const equipment = { weapon: "maul", rangedWeapon: "bolt", facing: 180 };
  const change = (profile) => ({ ...profile, equipment });
  await updateTokenProfile(sdk, a.id, {}, change);
  assert.deepEqual(tokenEquipment(a), equipment);
  await assert.rejects(updateTokenProfile(sdk, b.id, {}, change), /edit this token/);
  assert.deepEqual(tokenEquipment(b), {});
});

test("token movement controls save and retain an override while disabled, including through backup", async () => {
  const keys = ["#token-movement-override", "#token-movement-mode", "#token-style", "#token-area-preview", "[role=status]"];
  const nodes = new Map(keys.map(key => [key, {
    addEventListener(_, listener) { this.change = listener; },
  }]));
  const [override, mode, style, areaPreview] = keys.map(key => nodes.get(key));
  const a = token("a");
  const b = token("b");
  const { sdk } = fakeSDK([a, b]);
  const playerSettings = { mode: "directional", style: "side-facing" };
  const show = setupTokenMovementControls(sdk, { querySelector: key => nodes.get(key) }, playerSettings);
  const save = async control => {
    control.change();
    await new Promise(resolve => setImmediate(resolve));
  };

  show(a);
  assert.equal(override.checked, false);
  assert.ok(mode.disabled && style.disabled);
  playerSettings.style = "top-down";
  override.checked = true;
  await save(override);
  assert.deepEqual(tokenMovement(a), { ...playerSettings, override: true });
  assert.equal(mode.disabled, false);
  assert.equal(areaPreview.checked, true);
  areaPreview.checked = false;
  await save(areaPreview);
  assert.equal(effectiveTokenMovement(a, playerSettings).areaPreview, false);

  style.value = "side-facing";
  await save(style);
  assert.equal(effectiveTokenMovement(a, playerSettings).style, "side-facing");
  assert.equal(effectiveTokenMovement(b, playerSettings).style, "top-down");
  mode.value = "forward";
  await save(mode);
  assert.equal(effectiveTokenMovement(a, playerSettings).mode, "forward");
  assert.ok(style.disabled);

  override.checked = false;
  await save(override);
  assert.equal(effectiveTokenMovement(a, playerSettings), playerSettings);
  const snapshot = tokenSnapshot({}, a);
  const restored = importToken({}, "restored", snapshot);
  assert.deepEqual(restored.setup.movement, { mode: "forward", style: "side-facing", override: false, areaPreview: false });
  const oldBackup = { ...snapshot, setup: { ...snapshot.setup, movement: { mode: "directional", x: false, y: true, override: true } } };
  assert.deepEqual(importToken({}, "old-token", oldBackup).setup.movement, { mode: "directional", style: "top-down", override: true });
  assert.throws(() => importToken({}, "invalid", { ...snapshot, setup: { ...snapshot.setup, movement: { override: true } } }), /invalid movement/);
  override.checked = true;
  await save(override);
  assert.equal(effectiveTokenMovement(a, playerSettings).mode, "forward");
  show(b);
  assert.equal(override.checked, false);
});

test("quickbar slots follow the selected token and ignore old browser slots", async () => {
  const a = token("a");
  const b = token("b");
  playerSdk = fakeSDK([a, b]).sdk;
  const artwork = {
    name: "Alternate art", image: { url: "https://example.test/art.png", mime: "image/png", width: 256, height: 256 },
    grid: { dpi: 150, offset: { x: 0, y: 0 } },
  };
  storage.set(avatarKey + ":quickbar", JSON.stringify([{ kind: "avatar", artwork }]));
  assert.equal(savedQuickbarSlots(a)[0], null);
  await saveQuickbarSlot(a, 1, { kind: "avatar", artwork }, () => true);
  await saveQuickbarSlot(b, 1, { kind: "spell", skill: "bless" }, () => true);
  assert.equal(savedQuickbarSlots(b)[1].skill, "bless");
  assert.equal(savedQuickbarSlots(a)[1].artwork.name, "Alternate art");
  assert.equal(savedQuickbarSlots(a)[9].skill, "sleep");
  assert.throws(() => saveQuickbarSlot(a, 2, { kind: "avatar", artwork: { ...artwork, image: { ...artwork.image, url: "data:image/png;base64,eA==" } } }), /couldn’t be saved/);
});

const file = (type, data, version = 1) => new Blob([JSON.stringify({ type, version, data })]);

test("version-one token and standalone catalog files are rejected", async () => {
  for (const type of ["overhead-chat-catalog", "overhead-chat-token"]) {
    await assert.rejects(readTokenBackup(file(type, {})), /version 2/);
  }
});

test("token backup v2 restores image references, facing and remapped custom setup", async () => {
  const weaponId = "custom-00000000-0000-4000-8000-000000000001";
  const skillId = "custom-00000000-0000-4000-8000-000000000002";
  const weapon = { name: "Spear", kind: "weapon", toHit: "0", damageRows: [{ expression: "1d6+STR+1", type: "piercing" }], animation: "spear" };
  const skill = { name: "Trip", kind: "skill", uses: "weapon", toHit: "", damageRows: [{ expression: "1d6", type: "bludgeoning" }] };
  const emote = { kind: "emote", name: "Lantern", emote: {
    image: { url: "https://assets.owlbear.rodeo/fixture/lantern.png", mime: "image/png", width: 512, height: 512 },
  } };
  const a = token("a");
  a.metadata[TOKEN_PROFILE] = {
    grants: { weapons: [weaponId], skills: [skillId] }, equipment: { weapon: weaponId, facing: 180 },
    quickbar: [emote, { kind: "spell", skill: skillId }, { kind: "weapon", weapon: weaponId },
      { kind: "effect", effect: "rage" }, ...Array(6).fill(null)],
  };
  const snapshot = tokenSnapshot({ catalog: { [weaponId]: weapon, [skillId]: skill } }, a);
  assert.deepEqual(snapshot.setup.quickbar[0], emote);
  assert.ok(JSON.stringify(snapshot).length < 2500);
  const target = { catalog: { [weaponId]: { ...weapon, name: "Other spear" }, [skillId]: { ...skill, name: "Other skill" } } };
  const data = await readTokenBackup(file("overhead-chat-token", snapshot, 2));
  const { stats, setup } = importToken(target, "b", data);
  const grants = tokenGrants(target, "b");
  assert.ok(grants.weapons.length);
  assert.notEqual(setup.equipment.weapon, weaponId);
  assert.notEqual(setup.quickbar[1].skill, skillId);
  assert.equal(setup.equipment.weapon, grants.weapons[0]);
  assert.equal(setup.quickbar[1].skill, grants.skills[0]);
  assert.deepEqual(setup.quickbar[2], { kind: "weapon", weapon: grants.weapons[0] });
  assert.deepEqual(setup.quickbar[3], { kind: "effect", effect: "rage" });
  assert.equal(setup.equipment.facing, 180);
  assert.deepEqual(setup.quickbar[0], emote);
  assert.equal(setup.quickbar[9], null);
  assert.equal(stats.editable, true);
});

test("targeting recognizes migrated teams with no browser grants", () => {
  const at = (id, x, y, teams) => token(id, {
    position: { x, y }, scale: { x: 1, y: 1 }, rotation: 0,
    grid: { dpi: 100, offset: { x: 0, y: 0 } },
    image: { width: 40, height: 40 },
    metadata: { [TOKEN_PROFILE]: { grants: { teams } } },
  });
  const caster = at("caster", 0, 0, ["red"]);
  const ally = at("ally", 100, 0, ["red"]);
  const enemy = at("enemy", 100, 100, ["blue"]);
  const geometry = { source: { x: 0, y: 0 }, dpi: 100, items: [caster, ally, enemy] };
  assert.deepEqual(reachableTargets(geometry, caster.id, "fire-bolt", { friendlyFire: "disabled" })
    .map(({ id }) => id), ["enemy"]);
});

test("the quickbar offers granted skills, weapons and effects alongside equipped attacks", () => {
  const custom = "custom-00000000-0000-4000-8000-000000000010";
  const tokenItem = token("selected");
  tokenItem.metadata[TOKEN_CONDITIONS] = { grants: { rage: {} } };
  const config = {
    spellsByToken: { selected: ["missile"] },
    weaponsByToken: { selected: ["bite"] },
    rangedWeaponsByToken: { selected: ["dagger.throw"] },
    customSkillsByToken: { selected: [custom] },
    catalog: { [custom]: { name: "Trip", kind: "skill", uses: "weapon", toHit: "", damageRows: [] } },
  };
  const actions = new Map(gmQuickbarActions(config, tokenItem, conditionCatalog()).map(action => [action.key, action]));
  assert.equal(actions.get("spell/missile").type, "spell");
  assert.equal(actions.get("spell/" + custom).type, "skill");
  assert.equal(actions.get("spell/" + custom).name, "Trip");
  assert.deepEqual(quickbarAttack(actions.get("spell/spear").slot), { skill: "spear" });
  assert.deepEqual(quickbarAttack(actions.get("weapon/bite").slot), { skill: "spear", weapon: "bite" });
  assert.deepEqual(quickbarAttack(actions.get("ranged-weapon/dagger.throw").slot), { skill: "ranged", weapon: "dagger.throw" });
  assert.equal(quickbarActionKey(actions.get("effect/rage").slot), "effect/rage");
  assert.equal(actions.has("weapon/longsword"), false);
  assert.equal(actions.has("effect/bless"), false);
});

test("token exports store a granted token-owned definition once and restore the grant", () => {
  const id = "custom-00000000-0000-4000-8000-000000000009";
  const skill = { name: "Trip", kind: "skill", uses: "weapon", toHit: "", damageRows: [], saveAbility: "dex" };
  const source = token("source", { metadata: { [TOKEN_PROFILE]: { grants: { skills: [id] }, combatDefinitions: { [id]: skill } } } });
  const saved = tokenSnapshot({}, source);
  assert.equal(saved.catalog[id], undefined);
  assert.deepEqual(saved.setup.combatDefinitions[id], skill);
  const config = {};
  const restored = importToken(config, "destination", saved);
  assert.deepEqual(config.customSkillsByToken.destination, [id]);
  assert.equal(restored.setup.combatDefinitions[id].name, skill.name);
});

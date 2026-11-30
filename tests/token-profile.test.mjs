import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import {
  TOKEN_PROFILE, migrateTokenEquipment, migrateTokenGrants, tokenEquipment,
  tokenGrants, tokenProfile, updateTokenProfile, withTokenGrants,
} from "../token-profile.js";
import { catalogSnapshot, importCatalog, importToken, readBackup, tokenSnapshot } from "../assignment-backup.js";
import { availableSpells, availableWeapons, tokenTeams } from "../skills.js?v=3.1.0";
import { reachableTargets } from "../target-cycle.js";
import { TOKEN_STATS } from "../stats.js?v=3.1.0";

const storage = new Map();
globalThis.window = { addEventListener() {} };
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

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
      return { url: "data:text/javascript,export default globalThis.profileTestOBR", shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { savedQuickbarSlots, legacyQuickbarSlots, importLegacyQuickbar, saveQuickbarSlot } = await import("../session.js");
hooks.deregister();

test("GM migration follows token IDs, preserves metadata and is safe to repeat", async () => {
  const a = token("a");
  const b = token("b", { createdUserId: "gm" });
  const { sdk, writes } = fakeSDK([a, b], "GM");
  const legacy = { enabled: true, weaponsByToken: { a: ["maul"] }, missileTokens: ["a"],
    teamsByToken: { a: ["red"], absent: ["blue"] }, spellParametersByToken: { a: { bless: 4 } } };
  const snapshot = structuredClone(legacy);
  await migrateTokenGrants(sdk, a, legacy);
  assert.equal(migrateTokenGrants(sdk, b, legacy), undefined);
  assert.equal(migrateTokenGrants(sdk, a, legacy), undefined);
  assert.deepEqual(legacy, snapshot);
  assert.equal(writes(), 1);
  assert.deepEqual(tokenProfile(a).grants, { weapons: ["maul"], spells: ["missile"],
    teams: ["red"], spellParameters: { bless: 4 } });
  assert.deepEqual(a.metadata[TOKEN_STATS], { editable: true });
  assert.deepEqual(a.metadata[listenerKey], { userId: "guest" });

  await updateTokenProfile(sdk, a.id, { gm: true }, (profile) =>
    ({ ...profile, grants: { ...profile.grants, weapons: [], spells: [], teams: [] } }));
  const merged = withTokenGrants(legacy, [a, b]);
  assert.deepEqual(availableSpells(merged, a.id), []);
  assert.deepEqual(availableWeapons(merged.weaponsByToken.a, merged), ["generic_slash"]);
  assert.deepEqual(tokenTeams(merged, a.id), []);
  assert.equal(migrateTokenGrants(sdk, a, legacy), undefined);
});

test("a failed or stale copy leaves legacy data usable and can be retried", async () => {
  const a = token("a");
  const { sdk, fail } = fakeSDK([a], "GM");
  const legacy = { spellsByToken: { a: ["bless"] } };
  fail(Error("SDK write rejected"));
  await assert.rejects(migrateTokenGrants(sdk, a, legacy), /rejected/);
  assert.deepEqual(tokenProfile(a), {});
  assert.deepEqual(availableSpells(withTokenGrants(legacy, [a]), "a"), ["bless"]);
  fail();
  await assert.rejects(migrateTokenGrants(sdk, a, legacy, () => false), /changed/);
  await migrateTokenGrants(sdk, a, legacy);
  assert.deepEqual(tokenProfile(a).grants.spells, ["bless"]);
});

test("player equipment is per token and respects native ownership in normal use", async () => {
  const a = token("a");
  const b = token("b", { createdUserId: "gm" });
  const { sdk } = fakeSDK([a, b]);
  const old = { weaponsByToken: { a: "maul", b: "sword" }, rangedWeaponsByToken: { a: "bolt" },
    facings: { [a.image.url]: 180 } };
  await migrateTokenEquipment(sdk, a, old);
  assert.deepEqual(tokenProfile(a).equipment, { weapon: "maul", rangedWeapon: "bolt", facing: 180 });
  await assert.rejects(migrateTokenEquipment(sdk, b, old), /edit this token/);
  assert.deepEqual(tokenProfile(b), {});
  assert.equal(tokenEquipment(old, b).weapon, "sword");
  assert.equal(migrateTokenEquipment(sdk, a, old), undefined);
});

test("legacy artwork and emotes copy explicitly to one token and slots follow selection", async () => {
  const a = token("a");
  const b = token("b");
  playerSdk = fakeSDK([a, b]).sdk;
  const artwork = {
    name: "Alternate art", image: { url: "https://example.test/art.png", mime: "image/png", width: 256, height: 256 },
    grid: { dpi: 150, offset: { x: 0, y: 0 } },
  };
  storage.set(avatarKey + ":art", JSON.stringify([artwork]));
  assert.deepEqual(legacyQuickbarSlots()[0], { kind: "avatar", artwork });
  const old = [null, { kind: "avatar", artwork }, { kind: "emote", emote: { id: "heart" } }];
  storage.set(avatarKey + ":quickbar", JSON.stringify(old));
  const preview = legacyQuickbarSlots();
  assert.equal(preview[1].artwork.name, "Alternate art");
  assert.equal(preview[2].emote.id, "heart");
  assert.equal(savedQuickbarSlots(a)[1], null);
  await importLegacyQuickbar(a, preview, () => true);
  assert.deepEqual(savedQuickbarSlots(a), preview);
  assert.equal(savedQuickbarSlots(b)[1], null);
  await saveQuickbarSlot(b, 1, { kind: "spell", skill: "bless" }, () => true);
  assert.equal(savedQuickbarSlots(b)[1].skill, "bless");
  assert.equal(savedQuickbarSlots(a)[1].artwork.name, "Alternate art");
  await assert.rejects(importLegacyQuickbar(a, preview), /already has a quickbar/);
  assert.equal(storage.get(avatarKey + ":quickbar"), JSON.stringify(old));
  assert.ok(storage.has(avatarKey + ":art"));
});

test("version-one catalog and token backups still round-trip through the importer", async () => {
  const a = token("a");
  const rules = { enabled: true, friendlyFire: "disabled", spellsByToken: { a: ["bless"] },
    spellParametersByToken: { a: { bless: { parameter: 5, targetLimit: 2 } } }, teamsByToken: { a: ["green"] } };
  const file = (type, data) => new Blob([JSON.stringify({ type, version: 1, data })]);
  const catalog = {};
  importCatalog(catalog, await readBackup(file("overhead-chat-catalog", catalogSnapshot(rules)), "overhead-chat-catalog"));
  const snapshot = tokenSnapshot(rules, a);
  const stats = importToken(catalog, "b", await readBackup(file("overhead-chat-token", snapshot), "overhead-chat-token"));
  const b = token("b", { metadata: { [TOKEN_STATS]: stats, [TOKEN_PROFILE]: { grants: tokenGrants(catalog, "b") } } });
  assert.deepEqual(tokenSnapshot(withTokenGrants(catalog, [b]), b), { ...snapshot, name: "b" });
  assert.equal(catalog.enabled, true);
  assert.equal(catalog.friendlyFire, "disabled");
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

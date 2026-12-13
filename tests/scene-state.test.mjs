import test from "node:test";
import assert from "node:assert/strict";
import { createRoster } from "../chat-roster.js";
import { avatarChanges } from "../scene-state.js";
import { indexCombatScene } from "../combat-scene.js";
import { visibleCombatEntry } from "../activity-view.js";
import { PLAYER_CHARACTER_MARKER } from "../rules.js";
import { TOKEN_PROFILE } from "../token-profile.js";
import { TOKEN_CONDITIONS } from "../conditions.js";
import { TOKEN_STATS } from "../stats.js";

function player(id, name) {
  return { id, name, type: "IMAGE", layer: "CHARACTER", visible: true, locked: false,
    metadata: { [PLAYER_CHARACTER_MARKER]: { id }, [TOKEN_PROFILE]: { grants: { skills: ["spear"] } } } };
}

test("movement and reordering reuse command lists, ownership and availability changes refresh them", () => {
  const roster = createRoster();
  const a = player("1", "Zed"), b = player("2", "Ada");
  assert.ok(roster.update([a,b]));
  const names = roster.offers;
  assert.deepEqual(names, ["Ada","Zed"]);
  assert.equal(roster.update([b, { ...a, position: { x: 5 } }]), false);
  assert.equal(roster.offers, names);
  a.locked = true;
  roster.update([a,b]);
  assert.deepEqual(roster.offers, ["Ada"]);
  b.metadata[PLAYER_CHARACTER_MARKER].kind = "npc";
  roster.update([a,b]);
  assert.deepEqual(roster.offers, []);
  assert.deepEqual(roster.combat, ["Ada","Zed"]);
  b.visible = false;
  a.name = "Rin";
  roster.update([a,b]);
  assert.deepEqual(roster.combat, ["Rin"]);
  roster.update([]);
  assert.deepEqual(roster.combat, []);
});

test("a cloned movement snapshot leaves editor, bar and authority work idle", () => {
  const a = player("1", "Rin"), b = structuredClone(a);
  b.position = { x: 20, y: 10 };
  assert.ok(Object.values(avatarChanges(a,b)).every(value => !value));
  b.metadata[TOKEN_PROFILE].grants.skills.push("sleep");
  assert.ok(avatarChanges(a,b).grants);
  b.metadata[TOKEN_PROFILE].quickbar = ["sleep"];
  assert.ok(avatarChanges(a,b).bar);
  b.createdUserId = "new-owner";
  assert.ok(avatarChanges(a,b).identity);
});

test("conditions and armor changes update controls while movement preserves local receipts", () => {
  const a = player("1", "Rin"), b = structuredClone(a);
  const check = () => indexCombatScene([b], new Map([[a.id,a]]), new Set(), "hp");
  b.rotation = 15;
  const moved = check();
  assert.equal(moved.changed("1"), false);
  assert.equal(moved.tokens.get("1"), a);
  b.metadata[TOKEN_CONDITIONS] = { active: [{ id: "bless" }] };
  assert.equal(check().changed("1"), true);
  assert.ok(avatarChanges(a,b).stats && avatarChanges(a,b).bar);
  delete b.metadata[TOKEN_CONDITIONS];
  b.metadata[TOKEN_STATS] = { details: { ac: 14 } };
  assert.equal(check().changed("1"), true);
  assert.ok(avatarChanges(a,b).stats);
});

test("combined chat suppresses only the save with a matching visible chat row", () => {
  const rows = new Map([["roll", {}]]);
  assert.equal(visibleCombatEntry({ id: "save:roll", saveRoll: {} }, rows), false);
  assert.equal(visibleCombatEntry({ id: "save:other", saveRoll: {} }, rows), true);
  assert.equal(visibleCombatEntry({ id: "save:roll" }, rows), true);
});

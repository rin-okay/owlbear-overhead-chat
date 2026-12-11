import assert from "node:assert/strict";
import test from "node:test";
import { ARRIVAL, avatarTokenId, linkKey } from "../discord-arrivals/model.mjs";
import { linkedToken, savedLinks, updatePlayerLink } from "../discord-arrivals/links.mjs";
import { planToken } from "../discord-arrivals/provision.mjs";

const playerId = "player";
const roomId = "room";
const profile = "verified-profile";
const key = linkKey(playerId);
const previous = { profile, tokenId: "old-token" };
const replacement = { id: "replacement", type: "IMAGE", layer: "CHARACTER", createdUserId: playerId, metadata: {} };
const config = { enabled: true, spawn: { x: 0, y: 0 }, vision: "none" };

function fixture({ room = { [key]: previous }, tokens = [replacement], role = "GM", ready = true } = {}) {
  const writes = [];
  const obr = {
    player: { async getRole() { return role; } },
    room: {
      id: roomId,
      async getMetadata() { return { ...room }; },
      async setMetadata(changes) {
        writes.push(changes);
        for (const [key, value] of Object.entries(changes)) {
          if (value === undefined) delete room[key];
          else room[key] = value;
        }
      },
    },
    scene: {
      async isReady() { return ready; },
      items: { async getItems(ids) { return tokens.filter(token => ids.includes(token.id)); } },
    },
  };
  return { obr, room, writes };
}

test("a GM can reassign an existing link, preserving its verified profile and token data", async () => {
  const { obr, room, writes } = fixture();
  const before = structuredClone(replacement);
  assert.deepEqual(savedLinks(room), [{ playerId, link: previous }]);
  await updatePlayerLink(obr, { playerId, tokenId: replacement.id, expected: previous, current: () => true });
  assert.deepEqual(writes, [{ [key]: { profile, tokenId: replacement.id } }]);
  assert.deepEqual(replacement, before);

  const plan = await planToken({ room: roomId, player: playerId, profile: { profile }, config, items: [replacement], party: [], link: room[key] });
  assert.equal(plan.existing, replacement);
  assert.equal(plan.managed, true);
  assert.deepEqual(linkedToken([replacement], room[key], playerId), replacement);
  await assert.rejects(planToken({ room: roomId, player: playerId, profile: { profile: "another-profile" },
    config, items: [replacement], party: [], link: room[key] }), /different Discord profile/);
});

test("a GM can clear an offline link with no open scene", async () => {
  const unrelated = { profile: "other-profile", tokenId: "other-token" };
  const { obr, room, writes } = fixture({ room: { [key]: previous, [linkKey("other")]: unrelated }, ready: false });
  await updatePlayerLink(obr, { playerId, tokenId: null, expected: previous, current: () => true });
  assert.deepEqual(room, { [linkKey("other")]: unrelated });
  assert.deepEqual(writes, [{ [key]: undefined }]);
});

test("the link manager checks GM access, ownership, profile, uniqueness, and stale edits before writing", async () => {
  const values = { playerId, tokenId: replacement.id, expected: previous, current: () => true };
  for (const [options, message] of [
    [{ role: "PLAYER" }, /Only the GM/],
    [{ tokens: [{ ...replacement, createdUserId: "other" }] }, /belongs to this player/],
    [{ tokens: [{ ...replacement, metadata: { [ARRIVAL]: { profile: "other-profile" } } }] }, /matches their Discord link/],
    [{ room: { [key]: previous, [linkKey("other")]: { profile: "other-profile", tokenId: replacement.id } } }, /already linked/],
    [{ room: { [key]: { ...previous, tokenId: "changed" } } }, /link changed/],
    [{ ready: false }, /Open the scene/],
  ]) {
    const { obr, writes } = fixture(options);
    await assert.rejects(updatePlayerLink(obr, values), message);
    assert.equal(writes.length, 0);
  }
  const { obr, writes } = fixture();
  await assert.rejects(updatePlayerLink(obr, { ...values, current: () => false }), /Open the scene/);
  assert.equal(writes.length, 0);
});

test("an original verified arrival can restore a link but a copy cannot", async () => {
  const original = { ...replacement, id: await avatarTokenId(roomId, profile), metadata: { [ARRIVAL]: { profile } } };
  const copy = { ...original, id: "copy" };
  const { obr, room } = fixture({ room: {}, tokens: [original, copy] });
  const values = { playerId, expected: undefined, current: () => true };
  await assert.rejects(updatePlayerLink(obr, { ...values, tokenId: copy.id }), /original token/);
  await updatePlayerLink(obr, { ...values, tokenId: original.id });
  assert.deepEqual(room[key], { profile, tokenId: original.id });
});

test("arriving in a different scene preserves the GM's replacement link", async () => {
  const original = { ...replacement, id: await avatarTokenId(roomId, profile), metadata: { [ARRIVAL]: { profile } } };
  const input = { room: roomId, player: playerId, profile: { profile }, config, party: [] };
  const managed = { profile, tokenId: replacement.id };
  await assert.rejects(planToken({ ...input, items: [], link: managed }), /GM-linked token/);
  await assert.rejects(planToken({ ...input, items: [original], link: managed }), /GM-linked token/);
  const missingOriginal = await planToken({ ...input, items: [], link: { profile, tokenId: original.id } });
  assert.equal(missingOriginal.id, original.id);
  assert.equal(missingOriginal.existing, undefined);
});

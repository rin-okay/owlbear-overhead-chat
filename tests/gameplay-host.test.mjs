import assert from "node:assert/strict";
import test from "node:test";
import { GAMEPLAY, GAMEPLAY_MEMBER, decodeGameplay, encodeGameplay } from "../gameplay-format.js?v=3.6.8";
import { acceptGameplayCast, gameplayConnections, publishGameplay, skillExecutor } from "../gameplay.js?v=3.6.8";
import { setupSkillHost } from "../skill-host.js";
import { TOKEN_PROFILE } from "../token-profile.js?v=3.2.15";
import { TOKEN_STATS } from "../stats.js?v=3.6.0";
import { HOSTING } from "../hosting-state.js?v=3.5.0";
import { EMBERS_EFFECTS, SKILL_REQUEST, SKILL_RESULT } from "../skills.js?v=3.6.0";

const revision = "01234567-89ab-4cde-8fab-0123456789ab";
const combat = { enabled: true, friendlyFire: "disabled", catalog: {}, spellSounds: {} };
const dataset = { combat, motifSounds: { cue: { name: "Sound", audio: { url: "https://example.com/sound.mp3" } } } };
const room = "room";
const player = connectionId => ({ id: connectionId, connectionId, role: "PLAYER", name: connectionId,
  metadata: { [GAMEPLAY_MEMBER]: connectionId } });
const gm = { id: "gm", connectionId: "gm", role: "GM", metadata: {} };
const noOp = () => () => {};

function harness(self, share) {
  const handlers = new Map();
  const sends = [];
  const token = { id: "caster", createdUserId: "b", name: "Caster", type: "IMAGE", layer: "CHARACTER",
    visible: true, position: { x: 0, y: 0 }, rotation: 0, grid: { dpi: 100 },
    metadata: { [TOKEN_PROFILE]: { grants: { spells: ["missile"] } }, [TOKEN_STATS]: { details: { spellLevel: 2 } } } };
  const other = { ...token, id: "protected", createdUserId: "gm" };
  const items = [token, other];
  const obr = {
    player: { id: self.id, async getRole() { return self.role; }, async getConnectionId() { return self.connectionId; },
      async getMetadata() { return self.metadata; } },
    party: { onChange: noOp, async getPlayers() { return share.party.filter(p => p !== self); } },
    room: { id: room, async getMetadata() { return share.metadata; }, async setMetadata(patch) { Object.assign(share.metadata, patch); },
      async getPermissions() { return ["CHARACTER_UPDATE", "CHARACTER_OWNER_ONLY"]; } },
    scene: { async isReady() { return true; }, async getMetadata() { return {}; }, onReadyChange: noOp,
      local: { async getItems() { return []; } }, grid: { async getDpi() { return 100; } },
      items: { onChange: noOp, async getItems(filter) { return typeof filter === "function" ? items.filter(filter)
        : Array.isArray(filter) ? items.filter(item => filter.includes(item.id)) : items; },
      async getItemBounds() { return { center: { x: 0, y: 0 }, min: { x: -40, y: -40 }, max: { x: 40, y: 40 } }; },
      async updateItems(ids, update) { update(items.filter(item => ids.includes(item.id))); } } },
    broadcast: { onMessage(type, handler) { handlers.set(type, handler); }, async sendMessage(type, data) { sends.push({ type, data }); } },
  };
  return { obr, sends, handlers, token, other };
}

async function shareFixture() {
  return { party: [player("a"), player("b")], metadata: {
    [HOSTING]: { primary: "gm", host: "gm", connection: "gm", term: "gm-term", ready: true, expires: Date.now() + 20_000 },
    [GAMEPLAY]: { version: 1, enabled: true, revision, data: await encodeGameplay(dataset) },
  } };
}

test("the compressed rules can be restored and the returning GM takes over immediately", async () => {
  const share = await shareFixture();
  assert.deepEqual(await decodeGameplay(share.metadata[GAMEPLAY].data), dataset);
  const client = harness(share.party[1], share);
  let status = await gameplayConnections(client.obr);
  assert.equal(status.gameHost.connectionId, "a");
  assert.equal(skillExecutor(status, status.self, "cast").connectionId, "b");
  assert.equal(status.rules.sounds.cue.name, "Sound");
  assert.equal(await acceptGameplayCast(client.obr, "b", { casterId: "caster", gameplayRevision: revision }, status), true);
  assert.equal(await acceptGameplayCast(client.obr, "a", { casterId: "caster", gameplayRevision: revision }, status), false);
  assert.equal(await acceptGameplayCast(client.obr, "b", { casterId: "protected", gameplayRevision: revision }, status), false);
  share.party = share.party.slice(1);
  assert.equal((await gameplayConnections(client.obr)).gameHost.connectionId, "b");
  share.party.push(gm);
  status = await gameplayConnections(client.obr);
  assert.equal(status.gameHost.connectionId, "gm");
  assert.equal(await acceptGameplayCast(client.obr, "b", { casterId: "caster", gameplayRevision: revision }, status), false);
  share.party.pop();
  share.metadata[GAMEPLAY].enabled = false;
  assert.equal((await gameplayConnections(client.obr)).gameHost, undefined);
});

test("the elected player serves loadout and the token owner casts Magic Missile without a GM", async () => {
  const share = await shareFixture();
  const leader = harness(share.party[0], share);
  const caster = harness(share.party[1], share);
  const records = [];
  setupSkillHost(leader.obr);
  setupSkillHost(caster.obr, undefined, entry => records.push(entry));
  const payload = { requestId: crypto.randomUUID(), type: "list", tokenId: "caster",
    executor: "a", gameplayRevision: revision };
  await Promise.all([leader, caster].map(({ handlers }) => handlers.get(SKILL_REQUEST)({ connectionId: "b", data: payload })));
  assert.ok(leader.sends.find(entry => entry.type === SKILL_RESULT && entry.data.skills.includes("missile")));
  assert.equal(caster.sends.length, 0);
  const cast = { ...payload, requestId: crypto.randomUUID(), type: "cast", skill: "missile", facing: 0,
    executor: "b", spellLevel: 2 };
  await Promise.all([leader, caster].map(({ handlers }) => handlers.get(SKILL_REQUEST)({ connectionId: "b", data: cast })));
  assert.equal(records.length, 1);
  const flight = caster.sends.find(entry => entry.data.shots);
  assert.equal(flight.data.shots.length, 4);
  assert.equal(flight.data.gameplayRevision, revision);
  await caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: cast });
  assert.equal(records.length, 1);
});

test("Bite centers its effect one square ahead while checking melee hits from the caster", async () => {
  const share = await shareFixture();
  const caster = harness(share.party[1], share);
  const records = [];
  setupSkillHost(caster.obr, undefined, entry => records.push(entry));
  caster.token.metadata[TOKEN_PROFILE].grants.weapons = ["bite", "sword"];
  caster.token.metadata[TOKEN_PROFILE].equipment = { weapon: "sword" };
  caster.token.scale = { x: -1, y: 1 };
  caster.other.position = { x: 0, y: 100 };
  await caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
    requestId: crypto.randomUUID(), type: "cast", skill: "spear", weapon: "bite",
    facing: 90, tokenId: "caster", executor: "b", gameplayRevision: revision,
  } });
  const cast = caster.sends.find(entry => entry.type === EMBERS_EFFECTS);
  const [effect, hitCue] = cast.data.instructions;
  assert.equal(effect.id, "generic.creature.bite");
  assert.ok(Math.abs(effect.effectProperties.source.x) < 0.0001);
  assert.equal(effect.effectProperties.source.y, 100);
  assert.equal(hitCue.delay, 464);
  assert.equal(records[0].action, "bite");
  assert.equal(caster.token.metadata[TOKEN_PROFILE].equipment.weapon, "sword");
  assert.deepEqual(records[0].hits.map(token => token.id), ["protected"]);
});

test("edited Magic Missile damage applies to each dart without changing projectile count", async () => {
  const share = await shareFixture();
  share.metadata[GAMEPLAY].data = await encodeGameplay({
    ...dataset, combat: { ...combat, spellSounds: {
      missile: { castSound: "", hitSound: "", loopSound: "", castDelay: 0, combat: {
        toHit: "", damageRows: [{ expression: "1d4+PROF", type: "force" }, { expression: "1", type: "psychic" }],
      } },
    } },
  });
  const caster = harness(share.party[1], share);
  const records = [];
  caster.other.position = { x: 100, y: 0 };
  setupSkillHost(caster.obr, undefined, entry => records.push(entry));
  await caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
    requestId: crypto.randomUUID(), type: "cast", skill: "missile", spellLevel: 2,
    facing: 0, tokenId: "caster", executor: "b", gameplayRevision: revision,
  } });
  assert.equal(caster.sends.find(entry => entry.data.shots).data.shots.length, 4);
  assert.equal(records[0].damage.components.find(part => part.type === "psychic").amount, 4);
  assert.equal(records[0].damage.components.find(part => part.type === "force").modifier, 8);
});

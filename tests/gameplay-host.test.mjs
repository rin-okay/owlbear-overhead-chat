import assert from "node:assert/strict";
import test from "node:test";
import { GAMEPLAY, GAMEPLAY_CUES, GAMEPLAY_MEMBER, decodeGameplay, encodeGameplay } from "../gameplay-format.js?v=3.6.8";
import { acceptGameplayCast, gameplayConnections, publishGameplay, skillExecutor } from "../gameplay.js?v=4.1.2";
import { setupSkillHost } from "../skill-host.js";
import { TOKEN_PROFILE } from "../token-profile.js?v=4.1.2";
import { TOKEN_STATS } from "../stats.js?v=3.6.25";
import { activeConditions, conditionCatalog, TOKEN_CONDITIONS } from "../conditions.js";
import { HIDE_MONSTER_ROLLS, REQUIRE_HIT_CONFIRM, ROLL_DAMAGE_FROM_COMBAT_LOG } from "../rules.js";
import { damageNotation } from "../combat-log.js";
import { HIT_MARKERS, setupHitMarkers } from "../hit-markers.js";
import { MOTIF_EFFECTS } from "../motif-cues.js";
import { spellTemplate } from "../spell-template.js";
import { spellAreaAt } from "../spell-area.js";
import { ROLL_OFFER } from "../roll-offers.js";
import { setupConcentration } from "../concentration.js";
import { HOSTING } from "../hosting-state.js?v=3.5.0";
import { EMBERS_EFFECTS, SKILL_REQUEST, SKILL_RESULT } from "../skills.js?v=3.6.28";

const revision = "01234567-89ab-4cde-8fab-0123456789ab";
const combat = { enabled: true, friendlyFire: "disabled", catalog: {}, spellSounds: {} };
const dataset = { combat, motifSounds: { cue: { name: "Sound", audio: { url: "https://example.com/sound.mp3" } } } };
const room = "room";
const player = connectionId => ({ id: connectionId, connectionId, role: "PLAYER", name: connectionId,
  metadata: { [GAMEPLAY_MEMBER]: connectionId } });
const gm = { id: "gm", connectionId: "gm", role: "GM", metadata: {} };
const noOp = () => () => {};

test("area previews use the spell radius, friendly-fire rules, and wall impact", () => {
  const at = (id, x, team) => ({ id, type: "IMAGE", layer: "CHARACTER", visible: true, position: { x, y: 0 },
    metadata: { [TOKEN_PROFILE]: { grants: { teams: team ? [team] : [],
      ...(id === "caster" ? { spellParameters: { fireball: { parameter: 2 } } } : {}) } } } });
  const source = { x: 0, y: 0 };
  const wall = { type: "WALL", blocking: true, position: { x: 300, y: 0 }, points: [{ x: 0, y: -100 }, { x: 0, y: 100 }] };
  const items = [at("caster", 0, "red"), at("ally", 220, "red"), at("enemy", 250), at("behind", 350), wall];
  const geometry = { source, dpi: 100, items };
  const point = { x: 500, y: 0 };
  const preview = mode => spellAreaAt(geometry, { skill: "fireball", friendlyFire: mode }, "caster", point);
  assert.deepEqual(preview("disabled").area[0], { x: 500, y: 0 });
  assert.deepEqual(preview("disabled").tokens.map(({ id }) => id), ["enemy"]);
  assert.deepEqual(preview("aoe").tokens.map(({ id }) => id), ["ally", "enemy"]);
  assert.match(spellAreaAt(geometry, { skill: "shatter" }, "caster", point).error, /wall blocks/);
});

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
  return { obr, sends, handlers, token, other, items };
}

async function shareFixture() {
  return { party: [player("a"), player("b")], metadata: {
    [HOSTING]: { primary: "gm", host: "gm", connection: "gm", term: "gm-term", ready: true, expires: Date.now() + 20_000 },
    [GAMEPLAY]: { version: 1, enabled: true, revision, data: await encodeGameplay(dataset) },
  } };
}

test("Interact toggles the nearest door from the avatar’s live position and respects Smoke permissions", async () => {
  const share = await shareFixture();
  share.party.push(gm);
  const { handlers, items, obr, sends, token } = harness(gm, share);
  const smoke = "com.battle-system.smoke/";
  let playerDoors = false;
  obr.scene.getMetadata = async () => ({ [smoke + "playerDoors"]: playerDoors });
  const door = (id, x, extra = {}) => ({
    id, type: "CURVE", position: { x, y: 33 }, points: [{ x: 0, y: -70 }, { x: 0, y: 70 }],
    metadata: { [smoke + "isVisionLine"]: true, [smoke + "isDoor"]: true, ...extra },
  });
  token.position = { x: 16, y: 24 };
  const near = door("near", 74);
  const far = door("far", 150);
  const locked = door("locked", 3, { [smoke + "isDoorLocked"]: true });
  items.push(far, locked, near);
  setupSkillHost(obr);
  const request = (tokenId = token.id, requestId = crypto.randomUUID()) => handlers.get(SKILL_REQUEST)({
    connectionId: "b", data: { requestId, type: "interact", tokenId, executor: "gm" },
  });
  await request();
  assert.match(sends.at(-1).data.message, /hasn’t enabled/);
  playerDoors = true;
  await request("protected");
  assert.match(sends.at(-1).data.error, /can’t interact/);
  const openRequest = crypto.randomUUID();
  await request(token.id, openRequest);
  assert.equal(sends.at(-1).data.message, "Door opened.");
  assert.equal(near.metadata[smoke + "doorOpen"], true);
  assert.equal(near.metadata[smoke + "disabled"], true);
  await request(token.id, openRequest);
  assert.equal(near.metadata[smoke + "doorOpen"], true);
  await request();
  assert.equal(sends.at(-1).data.message, "Door closed.");
  assert.equal(near.metadata[smoke + "doorOpen"], false);
  assert.equal(near.metadata[smoke + "disabled"], false);
  assert.equal(far.metadata[smoke + "doorOpen"], undefined);
  assert.equal(locked.metadata[smoke + "doorOpen"], undefined);
  items.push({ ...door("wall", 42), metadata: { [smoke + "isVisionLine"]: true } });
  await request();
  assert.equal(sends.at(-1).data.message, "No unlocked door is within reach.");
  token.position = { x: 300, y: 20 };
  await request();
  assert.equal(sends.at(-1).data.message, "No unlocked door is within reach.");
});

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

test("targeted Magic Missile reaches distant single and split targets", async () => {
  for (const split of [false, true]) {
    const share = await shareFixture();
    const caster = harness(share.party[1], share);
    caster.other.position = { x: 4100, y: 0 };
    caster.items.push({ ...caster.other, id: "second", position: { x: 0, y: 5500 } });
    caster.obr.scene.items.getItemBounds = async ([id]) =>
      ({ center: caster.items.find(item => item.id === id).position });
    const records = [];
    setupSkillHost(caster.obr, undefined, entry => records.push(entry));
    const send = data => caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
      requestId: crypto.randomUUID(), skill: "missile", tokenId: "caster", executor: "b", gameplayRevision: revision, ...data,
    } });
    await send({ type: "targets" });
    assert.deepEqual(caster.sends.find(entry => entry.type === SKILL_RESULT).data.reachableIds, ["protected", "second"]);

    await send({ type: "cast", facing: 0,
      ...(split ? { targetIds: ["protected", "second"], projectileCounts: [1, 2] } : { targetId: "protected" }),
    });
    assert.deepEqual(records.flatMap(record => record.hits.map(hit => hit.id)), split ? ["protected", "second"] : ["protected"]);
    assert.deepEqual(records.map(({ dartCount }) => dartCount), split ? [1, 2] : [3]);
    const flight = caster.sends.find(entry => entry.data.shots);
    assert.deepEqual(flight.data.shots.map(({ destination: { x, y } }) => [Math.round(x), Math.round(y)]),
      split ? [[4050, 0], [0, 5450], [0, 5450]] : [[4050, 0], [4050, 0], [4050, 0]]);
  }
});

test("automatic Magic Missile rolls a concentration save for each dart", async () => {
  const share = await shareFixture();
  share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = false;
  share.metadata[REQUIRE_HIT_CONFIRM] = "automatic";
  const caster = harness(share.party[1], share);
  caster.other.position = { x: 100, y: 0 };
  caster.other.metadata[TOKEN_CONDITIONS] = { active: [
    { id: "concentrating", instance: "effect", source: caster.other.id, remaining: 2,
      definition: conditionCatalog().concentrating },
  ] };
  const records = [];
  setupSkillHost(caster.obr, undefined, entry => records.push(entry));
  await caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
    requestId: crypto.randomUUID(), type: "cast", skill: "missile", spellLevel: 2,
    facing: 0, tokenId: "caster", executor: "b", gameplayRevision: revision,
  } });
  assert.equal(records[0].dartCount, 4);
  const totals = records[0].concentrationSaves[caster.other.id];
  assert.equal(totals.length, 4);
  assert.ok(totals.every(total => Number.isInteger(total) && total >= 1 && total <= 20));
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

test("2014 Entangle offers saves to its caster and allies and stores a four-cell terrain square", async context => {
  const share = await shareFixture();
  share.party.push(gm);
  const host = harness(gm, share);
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => JSON.stringify(combat) } });
  context.after(() => oldStorage ? Object.defineProperty(globalThis, "localStorage", oldStorage) : delete globalThis.localStorage);
  host.token.metadata[TOKEN_PROFILE].grants = { spells: ["entangle"], teams: ["red"] };
  host.other.metadata = { [TOKEN_PROFILE]: { grants: { teams: ["red"] } } };
  host.other.position = { x: 200, y: 200 };
  host.items.push({ ...host.other, id: "hidden", visible: false });
  setupSkillHost(host.obr);
  const requestId = crypto.randomUUID();
  await host.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
    requestId, type: "cast", skill: "entangle", facing: 0, tokenId: "caster", executor: gm.connectionId,
    targetLocation: { x: 0, y: 0 },
  } });
  const cast = activeConditions(host.token)[0];
  assert.ok(cast, host.sends.find(({ type }) => type === SKILL_RESULT)?.data.error);
  assert.equal(cast.castId, requestId);
  assert.deepEqual(cast.zone, { center: { x: 150, y: 150 }, width: 400, dpi: 100, difficultTerrain: true,
    targets: ["caster", "protected", "hidden"] });
  const offers = host.sends.filter(({ type }) => type === ROLL_OFFER).map(({ data }) =>
    [data.tokenId, data.kind, data.key, data.privateOffer]);
  assert.deepEqual(offers, [["caster", "save", "str", false], ["protected", "save", "str", false], ["hidden", "save", "str", true]]);

  const preview = spellAreaAt({ source: host.token.position, dpi: 100, items: host.items },
    { skill: "entangle" }, host.token.id, { x: 0, y: 0 });
  const drawn = [];
  host.obr.scene.local.addItems = async items => drawn.push(...items);
  const builder = () => {
    const item = {};
    const chain = new Proxy({}, { get: (_, key) => key === "build" ? () => item
      : value => { item[key] = value; return chain; } });
    return chain;
  };
  setupConcentration(host.obr, builder, builder, { MOVE: 0, LINE: 1, CLOSE: 5 });
  await new Promise(resolve => setImmediate(resolve));
  const ground = drawn.find(item => item.name === "Entangle · Difficult terrain");
  assert.deepEqual(ground.commands.slice(0, -1).map(([, x, y]) => ({
    x: ground.position.x + x, y: ground.position.y + y,
  })), preview.area);
  assert.equal(ground.fillOpacity, 0.1);
});

test("a melee hit records damage and acknowledges the cast while its visuals are still pending", async context => {
  const share = await shareFixture();
  share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = true;
  share.party.push(gm);
  const caster = harness(gm, share);
  const storage = { getItem: () => JSON.stringify(combat) };
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  context.after(() => oldStorage ? Object.defineProperty(globalThis, "localStorage", oldStorage) : delete globalThis.localStorage);
  caster.token.metadata[TOKEN_PROFILE].grants.weapons = ["maul"];
  caster.other.position = { x: 100, y: 0 };
  const records = [];
  const visualReplies = [];
  const sendMessage = caster.obr.broadcast.sendMessage;
  caster.obr.broadcast.sendMessage = async (channel, data) => {
    await sendMessage(channel, data);
    if ([HIT_MARKERS, EMBERS_EFFECTS].includes(channel)) await new Promise(resolve => visualReplies.push(resolve));
  };
  setupSkillHost(caster.obr, undefined, entry => records.push(entry));
  const requestId = crypto.randomUUID();
  const cast = caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
    requestId, type: "cast", skill: "spear", weapon: "maul", facing: 0,
    tokenId: "caster", executor: gm.connectionId,
  } });
  let timeout;
  context.after(() => { clearTimeout(timeout); visualReplies.forEach(resolve => resolve()); });
  await Promise.race([cast, new Promise((_resolve, reject) => {
    timeout = setTimeout(() => reject(Error("The cast waited for its visuals")), 500);
  })]);
  assert.ok(visualReplies.length >= 2);
  assert.deepEqual(records[0].hits.map(token => token.id), ["protected"]);
  assert.equal(damageNotation(records[0].damageFormula), "2d6");
  assert.ok(caster.sends.some(({ type, data }) => type === SKILL_RESULT && data.requestId === requestId && !data.error));
});

test("the hit cue reaches Motif when the listener overlaps the target and the marker cannot render", async () => {
  const share = await shareFixture();
  share.party.push(gm);
  const { obr, sends, handlers, token, other } = harness(gm, share);
  token.position = other.position = { x: 120, y: 40 };
  obr.viewport = { async getScale() { throw Error("Viewport unavailable"); } };
  obr.scene.items.getItemBounds = async () => { throw Error("Marker bounds unavailable"); };
  const unexpected = () => assert.fail("The hit marker should not draw without bounds");
  setupHitMarkers(obr, unexpected, unexpected, { MOVE: 0, LINE: 1, CLOSE: 2 });
  const impact = { requestId: crypto.randomUUID(), tokenIds: [other.id], delay: 0, splat: true, hitSound: "low-knock" };
  await handlers.get(HIT_MARKERS)({ connectionId: gm.connectionId, data: impact });
  await handlers.get(HIT_MARKERS)({ connectionId: gm.connectionId, data: impact });
  const cues = sends.filter(message => message.type === MOTIF_EFFECTS);
  assert.equal(cues.length, 1);
  assert.deepEqual(cues[0].data.instructions, [{
    type: "effect", id: "low-knock", loops: 1, delay: 0,
    effectProperties: { source: other.position, actionSound: true },
  }]);
});

test("a GM's saved Maul override can land a hit when it has no stored damage rows", async context => {
  const share = await shareFixture();
  share.party.push(gm);
  share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = true;
  const host = harness(gm, share);
  const storage = { getItem: () => JSON.stringify({ ...combat, catalog: {
    maul: { kind: "weapon", name: "Maul", animation: "maul", hitDelay: 65 },
  } }) };
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  context.after(() => oldStorage ? Object.defineProperty(globalThis, "localStorage", oldStorage) : delete globalThis.localStorage);
  host.token.createdUserId = gm.id;
  host.token.metadata[TOKEN_PROFILE].grants.weapons = ["maul"];
  host.other.position = { x: 100, y: 0 };
  const records = [];
  setupSkillHost(host.obr, undefined, entry => records.push(entry));
  const requestId = crypto.randomUUID();
  await host.handlers.get(SKILL_REQUEST)({ connectionId: gm.connectionId, data: {
    requestId, type: "cast", skill: "spear", weapon: "maul", facing: 0,
    tokenId: "caster", executor: gm.connectionId,
  } });
  const reply = host.sends.find(({ type, data }) => type === SKILL_RESULT && data.requestId === requestId);
  assert.equal(reply?.data.error, undefined);
  assert.deepEqual(records[0].hits.map(token => token.id), ["protected"]);
  assert.equal(damageNotation(records[0].damageFormula), "2d6");
  assert.equal(records[0].hitBonus, 2);
  assert.ok(host.sends.some(({ type, data }) => type === EMBERS_EFFECTS &&
    data.instructions.some(({ type, delay }) => type === "action" && delay === 1840)));
});

test("a generic combat action reads the token definition during handoff and does not play an animation", async () => {
  const share = await shareFixture();
  share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = true;
  const caster = harness(share.party[1], share);
  const records = [];
  setupSkillHost(caster.obr, undefined, entry => records.push(entry));
  const skill = "generic-00000000-0000-4000-8000-000000000001";
  caster.token.metadata[TOKEN_PROFILE].genericActions = {
    [skill]: { name: "Manual bite", output: "combat", text: "Use the usual contest.",
      toHit: "+2", damageRows: [{ expression: "1d6", type: "piercing" }], saveAbility: "str" },
  };
  caster.other.position = { x: 9000, y: 0 };
  const receive = caster.handlers.get(SKILL_REQUEST);
  const data = { requestId: crypto.randomUUID(), type: "generic", skill, tokenId: "caster",
    targetId: "protected", executor: "b", gameplayRevision: revision };
  await receive({ connectionId: "b", data });
  await receive({ connectionId: "b", data });
  assert.equal(records.length, 1);
  assert.equal(records[0].definition.name, "Manual bite");
  assert.equal(records[0].hitBonus, 2);
  assert.equal(records[0].damageFormula.type, "piercing");
  assert.equal(records[0].selected.id, "protected");
  assert.equal(records[0].definition.saveAbility, "str");
  assert.ok(!caster.sends.some(entry => entry.type === EMBERS_EFFECTS));
  caster.other.visible = false;
  await receive({ connectionId: "b", data: { ...data, requestId: crypto.randomUUID() } });
  assert.equal(records.length, 1);
});

test("Generic Actions validate Target, Any and Self and keep both empty-cell rolls", async () => {
  const share = await shareFixture();
  share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = true;
  share.metadata[REQUIRE_HIT_CONFIRM] = "always";
  const caster = harness(share.party[1], share);
  const records = [];
  setupSkillHost(caster.obr, undefined, entry => records.push(entry));
  const skill = "generic-00000000-0000-4000-8000-000000000001";
  const definition = { name: "Bolt", output: "combat", toHit: "+4",
    damageRows: [{ expression: "1d6+2", type: "force" }], saveAbility: "dex" };
  caster.token.metadata[TOKEN_PROFILE].genericActions = { [skill]: definition };
  const empty = { targetLocation: { x: 200, y: 0 } };
  const receive = fields => caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
    requestId: crypto.randomUUID(), type: "generic", skill, tokenId: "caster", executor: "b", gameplayRevision: revision, ...fields,
  } });

  await receive(empty);
  assert.equal(records.length, 0);
  definition.targetMode = "any";
  await receive({ targetLocation: { x: NaN, y: 200 } });
  assert.equal(records.length, 0);
  await receive(empty);
  const manual = records.at(-1);
  assert.equal(manual.untargeted, true);
  assert.deepEqual(manual.hits, []);
  assert.equal(manual.selected, undefined);
  assert.equal(manual.hitBonus, 4);
  assert.equal(damageNotation(manual.damageFormula), "1d6+2");
  assert.equal(manual.resolution, undefined);

  await receive({ targetId: "protected" });
  assert.equal(records.at(-1).selected.id, "protected");
  share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = false;
  await receive(empty);
  const automatic = records.at(-1);
  assert.equal(automatic.resolution, "automatic");
  assert.ok(automatic.attackRoll.total >= 5);
  assert.ok(automatic.damage.amount >= 3);
  assert.equal(automatic.saves, undefined);
  assert.deepEqual(automatic.hits, []);
  assert.equal(caster.sends.some(entry => entry.type === HIT_MARKERS), false);

  definition.targetMode = "self";
  await receive({ targetId: "protected" });
  assert.equal(records.at(-1), automatic);
  await receive({ targetId: "caster" });
  assert.deepEqual(records.at(-1).hits.map(token => token.id), ["caster"]);
});

test("player hosting resolves hidden monster damage and only shares the final hit-marker amount", async () => {
  const share = await shareFixture();
  share.metadata[HIDE_MONSTER_ROLLS] = true;
  share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = true;
  const caster = harness(share.party[1], share);
  const records = [];
  setupSkillHost(caster.obr, undefined, entry => records.push(entry));
  caster.token.metadata[TOKEN_PROFILE].grants.weapons = ["bite"];
  caster.other.position = { x: 100, y: 0 };
  await caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
    requestId: crypto.randomUUID(), type: "cast", skill: "spear", weapon: "bite", facing: 0,
    tokenId: "caster", executor: "b", gameplayRevision: revision,
  } });
  const marker = caster.sends.find(entry => entry.type === HIT_MARKERS)?.data;
  assert.ok(marker);
  assert.equal(marker.hiddenRoll, true);
  assert.deepEqual(marker.damage, { amount: records[0].damage.amount, type: "piercing" });
  assert.equal(records[0].hiddenRoll, true);
  assert.equal(records[0].damageFormula, undefined);
});

test("ranged attacks pass through other tokens when aimed, while walls and forward collisions still apply", async () => {
  for (const { aim, wall, hits } of [
    { aim: { targetId: "protected" }, hits: ["protected"] },
    { aim: { targetLocation: { x: 400, y: 0 } }, hits: ["overlap"] },
    { aim: { targetId: "protected", targetLocation: { x: 400, y: 0 } }, hits: ["protected"] },
    { aim: { targetLocation: { x: 600, y: 0 } }, hits: [] },
    { aim: { targetId: "protected" }, wall: true, hits: [] },
    { aim: {}, hits: ["intervening"] },
  ]) {
    const share = await shareFixture();
    const caster = harness(share.party[1], share);
    caster.token.metadata[TOKEN_PROFILE].grants.rangedWeapons = ["arrow.green"];
    caster.other.position = { x: 400, y: 0 };
    caster.items.splice(1, 0, { ...caster.other, id: "intervening", position: { x: 150, y: 0 } },
      { ...caster.other, id: "overlap", position: { x: 375, y: 0 } });
    if (wall) caster.items.push({ type: "WALL", blocking: true, position: { x: 270, y: 0 },
      points: [{ x: 0, y: -100 }, { x: 0, y: 100 }] });
    caster.obr.scene.items.getItemBounds = async ([id]) => ({ center: caster.items.find(item => item.id === id)?.position });
    const records = [];
    setupSkillHost(caster.obr, undefined, entry => records.push(entry));
    await caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
      requestId: crypto.randomUUID(), type: "cast", skill: "ranged", weapon: "arrow.green", facing: 0,
      tokenId: "caster", executor: "b", gameplayRevision: revision, ...aim,
    } });
    assert.ok(records.length, caster.sends.find(entry => entry.type === SKILL_RESULT)?.data.error);
    assert.deepEqual(records[0].hits.map(token => token.id), hits);
  }
});

test("custom skill targeting and cloned animations keep separate gameplay and visual behavior", async () => {
  const id = "custom-00000000-0000-4000-8000-000000000001";
  const base = { kind: "skill", name: "Custom attack", uses: "none", toHit: "",
    damageRows: [{ expression: "4", type: "fire" }], saveAbility: "dex", castSound: "silver-bell", hitSound: "low-knock",
    appliedEffect: { id: "rage", target: "hit" } };
  for (const { shape, targetLocation, otherPosition, effects, expectedHits, impact } of [
    { shape: { targeting: "area", radius: 2, areaOrigin: "caster", animationClone: { kind: "spell", id: "fireball" } },
      targetLocation: { x: 600, y: 0 }, otherPosition: { x: 150, y: 0 },
      effects: ["fireball.explosion"], expectedHits: ["protected"], impact: { x: 0, y: 0 } },
    { shape: { targeting: "area", range: 6, radius: 1, areaOrigin: "target", animationClone: { kind: "spell", id: "shatter" } },
      targetLocation: { x: 500, y: 0 }, otherPosition: { x: 450, y: 0 },
      effects: ["shatter"], expectedHits: ["protected"], impact: { x: 500, y: 0 } },
    { shape: { targeting: "melee", range: 2, animationClone: { kind: "ranged-weapon", id: "arrow.green" } },
      otherPosition: { x: 150, y: 0 }, effects: ["generic.weapon_attacks.ranged.arrow.green"], expectedHits: ["protected"] },
    { shape: { targeting: "projectile", range: 2, animationClone: { kind: "weapon", id: "bite" } },
      otherPosition: { x: 400, y: 0 }, effects: ["generic.creature.bite"], expectedHits: [], impact: { x: 100, y: 0 } },
  ]) {
    const share = await shareFixture();
    share.metadata[GAMEPLAY].data = await encodeGameplay({ ...dataset,
      combat: { ...combat, catalog: { [id]: { ...base, ...shape } } } });
    const caster = harness(share.party[1], share);
    caster.token.metadata[TOKEN_PROFILE].grants.skills = [id];
    caster.other.position = otherPosition;
    const records = [];
    setupSkillHost(caster.obr, undefined, entry => records.push(entry));
    await caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
      requestId: crypto.randomUUID(), type: "cast", skill: id, facing: 0, targetLocation,
      tokenId: "caster", executor: "b", gameplayRevision: revision,
    } });
    const visual = caster.sends.find(entry => entry.type === EMBERS_EFFECTS);
    assert.ok(visual, caster.sends.find(entry => entry.type === SKILL_RESULT)?.data.error);
    const { instructions } = visual.data;
    assert.deepEqual(instructions.map(entry => entry.id), effects);
    if (impact) assert.deepEqual(instructions[0].effectProperties.source, impact);
    const cues = caster.sends.filter(entry => entry.type === GAMEPLAY_CUES).flatMap(entry => entry.data.cues ?? []);
    assert.deepEqual(cues.find(cue => cue.id === "silver-bell")?.source, { x: 0, y: 0 });
    assert.deepEqual(cues.find(cue => cue.id === "low-knock")?.source, expectedHits.length
      ? (shape.targeting === "area" ? impact : otherPosition) : undefined);
    assert.deepEqual(records[0].hits.map(token => token.id), expectedHits);
    assert.equal(records[0].definition.saveAbility, "dex");
    assert.deepEqual(records[0].appliedEffect, { id: "rage", name: "Rage", target: "hit" });
    assert.deepEqual(activeConditions(caster.other), []);
    if (expectedHits.length) assert.equal(records[0].damage.amount, 4);
  }
});

test("edited Magic Missile damage applies to each dart without changing projectile count", async () => {
  const share = await shareFixture();
  share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = false;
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

test("an independently granted Eldritch Blast clone keeps scaling beams and uses its edited formula", async () => {
  const share = await shareFixture();
  const id = "custom-00000000-0000-4000-8000-000000000059";
  const variant = { ...spellTemplate(combat, "caster", "eldritch-blast"),
    name: "Frozen Blast", range: 6, toHit: "+DEX+PROF",
    damageRows: [{ expression: "4", type: "cold" }],
  };
  share.metadata[GAMEPLAY].data = await encodeGameplay({ ...dataset, combat: { ...combat, catalog: { [id]: variant } } });
  const caster = harness(share.party[1], share);
  caster.token.metadata[TOKEN_PROFILE].grants.skills = [id];
  caster.token.metadata[TOKEN_STATS] = { scores: { dex: 16 }, details: { level: 11, proficiency: 4 } };
  caster.other.position = { x: 150, y: 0 };
  const records = [];
  setupSkillHost(caster.obr, undefined, entry => records.push(entry));
  await caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
    requestId: crypto.randomUUID(), type: "cast", skill: id, facing: 0,
    tokenId: "caster", executor: "b", gameplayRevision: revision,
  } });
  const flight = caster.sends.find(entry => entry.data.shots)?.data;
  assert.equal(flight?.effect, "eldritch_blast");
  assert.equal(flight.shots.length, 3);
  assert.equal(records[0].skill, id);
  assert.equal(records[0].definition.name, "Frozen Blast");
  assert.equal(records[0].hitBonus, 7);
  assert.equal(records.length, 3);
  assert.equal(new Set(records.map(entry => entry.requestId)).size, 3);
  assert.deepEqual(records.map(entry => entry.damage.amount), [4, 4, 4]);
  assert.ok(records.every(entry => entry.damage.type === "cold"));
  const reply = caster.sends.find(entry => entry.type === SKILL_RESULT).data;
  assert.ok(reply.skills.includes(id));
  assert.ok(!reply.skills.includes("eldritch-blast"));
});

test("silent Eldritch Blast publishes separate armor outcomes or yellow critical damage for its beams", async context => {
  for (const mode of ["automatic", "always"]) {
    const share = await shareFixture();
    share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = false;
    share.metadata[REQUIRE_HIT_CONFIRM] = mode;
    const caster = harness(share.party[1], share);
    caster.token.metadata[TOKEN_PROFILE].grants.spells = ["eldritch-blast"];
    caster.token.metadata[TOKEN_STATS] = { details: { level: 5 } };
    caster.other.metadata = { [TOKEN_STATS]: { scores: { dex: 16 }, details: { ac: 17 } } };
    caster.other.position = { x: 150, y: 0 };
    const records = [];
    setupSkillHost(caster.obr, undefined, entry => records.push(entry));
    const faces = mode === "automatic" ? [0.65, 0.75] : [0.99, 0.45, 0.55, 0.45, 0.55];
    const random = context.mock.method(Math, "random", () => faces.shift());
    try {
      await caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
        requestId: crypto.randomUUID(), type: "cast", skill: "eldritch-blast", facing: 0,
        tokenId: "caster", executor: "b", gameplayRevision: revision,
      } });
    } finally { random.mock.restore(); }
    const markers = caster.sends.filter(({ type }) => type === HIT_MARKERS).map(({ data }) => data);
    assert.equal(records.length, 2);
    assert.equal(new Set(markers.map(({ requestId }) => requestId)).size, 2);
    if (mode === "automatic") {
      assert.deepEqual(markers.map(({ defense }) => defense), ["blocked", "dodged"]);
      assert.ok(markers.every(({ damage }) => damage === undefined));
    } else {
      assert.ok(records.every(({ resolution }) => resolution === "summary"));
      assert.equal(markers[0].damage.critical, true);
      assert.equal(markers[0].damage.dice.length, 2);
      assert.equal(markers[1].damage.critical, undefined);
    }
  }
});

test("Eldritch Blast shows separate to-hit and damage rolls for each beam on shared or split targets", async () => {
  const share = await shareFixture();
  share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = true;
  for (const [aim, expectedHits] of [
    [{ targetIds: ["protected"] }, ["protected", "protected", "protected"]],
    [{ targetIds: ["protected", "second"], projectileCounts: [2, 1] }, ["protected", "protected", "second"]],
    [{ targetLocation: { x: 200, y: 0 } }, ["protected", "protected", "protected"]],
  ]) {
    const caster = harness(share.party[1], share);
    caster.token.metadata[TOKEN_PROFILE].grants.spells = ["eldritch-blast"];
    caster.token.metadata[TOKEN_STATS] = { details: { level: 11 } };
    caster.other.position = { x: 200, y: 0 };
    const second = { ...caster.other, id: "second", position: { x: 200, y: 200 } };
    caster.items.push(second);
    caster.obr.scene.items.getItemBounds = async ([id]) => ({
      center: caster.items.find(item => item.id === id)?.position,
    });
    const records = [];
    setupSkillHost(caster.obr, undefined, entry => records.push(entry));
    const requestId = crypto.randomUUID();
    await caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
      requestId, type: "cast", skill: "eldritch-blast", facing: 0, ...aim,
      tokenId: "caster", executor: "b", gameplayRevision: revision,
    } });
    assert.equal(records.length, 3);
    assert.equal(records[0].requestId, requestId);
    assert.equal(new Set(records.map(entry => entry.requestId)).size, 3);
    assert.deepEqual(records.map(entry => entry.hits[0].id), expectedHits);
    assert.deepEqual(records.map(entry => damageNotation(entry.damageFormula)), ["1d10", "1d10", "1d10"]);
    assert.ok(records.every(entry => entry.attack && Number.isInteger(entry.hitBonus) && !entry.damage));
    assert.deepEqual(records.map(entry => entry.action), [
      "eldritch blast (beam 1)", "eldritch blast (beam 2)", "eldritch blast (beam 3)",
    ]);
  }
});

test("generic actions inherit only a granted attack animation and keep their own damage", async () => {
  const share = await shareFixture();
  share.metadata[ROLL_DAMAGE_FROM_COMBAT_LOG] = true;
  const leader = harness(share.party[0], share);
  const caster = harness(share.party[1], share);
  const skill = "generic-00000000-0000-4000-8000-000000000099";
  const profile = caster.token.metadata[TOKEN_PROFILE];
  profile.grants.weapons = ["maul"];
  profile.genericActions = {
    [skill]: { name: "Arcane slam", output: "combat", toHit: "2", damageRows: [{ expression: "1d8+3", type: "force" }],
      animationFrom: { kind: "weapon", id: "maul" } },
  };
  caster.other.position = { x: 120, y: 60 };
  const records = [];
  leader.obr.scene.items.getItems = caster.obr.scene.items.getItems;
  setupSkillHost(leader.obr);
  setupSkillHost(caster.obr, undefined, entry => records.push(entry));
  const request = { tokenId: "caster", gameplayRevision: revision };
  await leader.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
    ...request, requestId: crypto.randomUUID(), type: "list", executor: "a", genericAnimations: true,
  } });
  const { genericAnimations } = leader.sends.find(entry => entry.type === SKILL_RESULT).data;
  assert.ok(genericAnimations.some(entry => entry.kind === "weapon" && entry.id === "maul"));
  assert.ok(!genericAnimations.some(entry => entry.id === "bite"));

  const cast = () => caster.handlers.get(SKILL_REQUEST)({ connectionId: "b", data: {
    ...request, requestId: crypto.randomUUID(), type: "generic", skill, targetId: "protected", executor: "b",
  } });
  await cast();
  const visual = caster.sends.find(entry => entry.type === EMBERS_EFFECTS).data.instructions[0];
  assert.equal(visual.id, "generic.weapon_attacks.melee.single.maul");
  assert.equal(visual.effectProperties.rotation, Math.atan2(60, 120) * 180 / Math.PI);
  assert.equal(records[0].hitBonus, 2);
  assert.equal(damageNotation(records[0].damageFormula), "1d8+3");
  assert.equal(records[0].damageFormula.type, "force");

  profile.genericActions[skill] = { name: "Display only", output: "announce", animationFrom: { kind: "weapon", id: "maul" } };
  await cast();
  assert.equal(caster.sends.filter(entry => entry.type === EMBERS_EFFECTS).length, 2);
  assert.equal(records.length, 1);

  profile.grants.weapons = [];
  await cast();
  assert.equal(caster.sends.filter(entry => entry.type === EMBERS_EFFECTS).length, 2);
  assert.equal(records.length, 1);
});

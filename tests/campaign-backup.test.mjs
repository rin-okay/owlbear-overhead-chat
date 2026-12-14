import { cloudCampaign } from "../cloud-backup-format.js";
import { characterLibraryKey, readCharacterLibrary } from "../player-characters.js";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { applyChatPlan, captureCampaign, makeRestorePlan, readCampaignBackup, samePreview } from "../campaign-backup.js";
import { playerRosterBackup, playerRosterKey } from "../player-profiles.js?v=3.3.6";
import { readSkills, writeSkills } from "../skills.js?v=3.3.6";
import { TOKEN_PROFILE } from "../token-profile.js?v=3.2.15";
import { TOKEN_STATS } from "../stats.js?v=3.1.0";

const APP = "io.github.rin-okay.motif-v2";
const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
};
globalThis.window = { location: new URL("https://example.test/owlbear-overhead-chat/assignment.html"), addEventListener() {} };

const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "../obr.js") {
      return { url: "data:text/javascript,export default globalThis.backupTestOBR", shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const ready = () => true;
const token = (id, name = id, ac = 10) => ({
  id, name, type: "IMAGE", layer: "CHARACTER",
  metadata: { [TOKEN_STATS]: { details: { ac } }, foreign: 1 },
});
const customSound = (name) => ({ name, audio: { url: "https://example.test/cue.ogg", category: "effect",
  tags: "", volume: .5, start: 0, end: null, loop: false } });
const room = (id, items, role = "GM") => {
  const state = { items, metadata: {}, roomMetadata: {}, calls: [], failUpdates: false, role };
  const sdk = {
    room: { id, getMetadata: async () => structuredClone(state.roomMetadata), async setMetadata(patch) { Object.assign(state.roomMetadata, patch); } },
    player: { id: "gm", getId: async () => "gm", getRole: async () => state.role, getConnectionId: async () => "gm-client" },
    party: { getPlayers: async () => [] },
    broadcast: { async sendMessage(...args) { state.calls.push(args); } },
    scene: {
      isReady: async () => true, onReadyChange: () => () => {},
      getMetadata: async () => structuredClone(state.metadata),
      async setMetadata(entries) { Object.assign(state.metadata, entries); },
      items: {
        async getItems(filter) {
          return structuredClone(Array.isArray(filter) ? state.items.filter(item => filter.includes(item.id)) : state.items.filter(filter));
        },
        async updateItems(ids, update) {
          const draft = await this.getItems(ids);
          update(draft);
          if (state.failUpdates) throw Error("Simulated scene write failure");
          state.items = state.items.map(item => draft.find(updated => updated.id === item.id) ?? item);
        },
      },
    },
  };
  return { sdk, state };
};
const a = token("source-aria", "Aria", 14);
a.metadata[TOKEN_PROFILE] = {
  equipment: { facing: 90 },
  quickbar: [{ kind: "spell", skill: "sleep" }],
};
const initial = room("source", [a, token("source-absent", "Absent", 16)]);
globalThis.backupTestOBR = {
  get room() { return currentSDK.room; }, get party() { return currentSDK.party; }, get player() { return currentSDK.player; },
  get scene() { return currentSDK.scene; }, get broadcast() { return currentSDK.broadcast; },
};
let currentSDK = initial.sdk;
const motif = await import("../motif/configuration-backup.js");
hook.deregister();

function populateMotif({ state }, cueName, listenerId) {
  storage.set(APP + "/spell-list", JSON.stringify(["cue"]));
  storage.set(APP + "/spells/cue", JSON.stringify(customSound(cueName)));
  storage.set(APP + "/audio-settings", JSON.stringify({ music: .4, effect: .6 }));
  state.items.find(item => item.id === listenerId).metadata[APP + "/audio-token"] = { userId: "player" };
}
const snapshot = (sdk, sections, optionalMotif = motif) => {
  currentSDK = sdk;
  return captureCampaign(sdk, sections, optionalMotif, ready, { preview: true });
};
const extract = (file) => readCampaignBackup(new File([JSON.stringify(file)], "owlbear-backup.json"));
const row = (plan, label) => plan.rows.find(change => change.label === label);

test("either section can be exported alone, and a combined file retains both independently", async () => {
  populateMotif(initial, "Original cue", a.id);
  const chat = await snapshot(initial.sdk, ["chat"]);
  assert.deepEqual(Object.keys(chat.backup.sections), ["chat"]);
  assert.equal(chat.backup.sections.chat.tokens[0].setup.quickbar[0].skill, "sleep");
  const onlyMotif = await snapshot(initial.sdk, ["motif"]);
  assert.deepEqual(Object.keys(onlyMotif.backup.sections), ["motif"]);
  const combined = await snapshot(initial.sdk, ["chat", "motif"]);
  assert.deepEqual(Object.keys((await extract(combined.backup)).sections), ["chat", "motif"]);
  await assert.rejects(extract({ ...combined.backup, version: 2 }), /Stage 1/);
  await assert.rejects(extract({ ...combined.backup, sections: {} }), /unknown or invalid/);
});

test("Chat-only restore matches cross-room names, skips missing characters, and keeps Motif untouched", async () => {
  writeSkills(initial.sdk, "gm", { enabled: true });
  const { backup } = await snapshot(initial.sdk, ["chat", "motif"]);
  const destination = room("destination", [token("fresh-aria", "Aria", 11), token("other", "Other", 13)]);
  populateMotif(destination, "Current cue", "other");
  const before = await snapshot(destination.sdk, ["chat", "motif"]);
  const plans = makeRestorePlan(destination.sdk, backup, before, motif, ["chat", "motif"]);
  assert.equal(plans.chat.error, undefined);
  assert.equal(plans.motif.error, undefined);
  assert.match(row(plans.chat, "Character tokens").replace[0], /Aria \(matched by name\).*stats.*quickbar/);
  assert.deepEqual(row(plans.chat, "Character tokens").skipped, ["Absent"]);
  assert.deepEqual(row(plans.motif, "Token listeners").add, ["Aria"]);
  await applyChatPlan(destination.sdk, plans.chat, ready);
  assert.equal(destination.state.items[0].metadata[TOKEN_STATS].details.ac, 14);
  assert.equal(destination.state.items[0].metadata[TOKEN_PROFILE].equipment.facing, 90);
  assert.deepEqual(destination.state.items[0].metadata[TOKEN_PROFILE].quickbar[0], { kind: "spell", skill: "sleep" });
  assert.equal(destination.state.items[0].metadata.foreign, 1);
  assert.equal(destination.state.items[1].metadata[TOKEN_STATS].details.ac, 13);
  assert.equal(JSON.parse(localStorage.getItem(APP + "/spells/cue")).name, "Current cue");
  const after = await snapshot(destination.sdk, ["chat", "motif"]);
  assert.equal(samePreview(before, after), false);
});

test("a saved stock Dagger override with missing formulas can be backed up and restored", async () => {
  const source = room("dagger-source", [token("source", "Dagger user")]);
  const dagger = { name: "dagger", kind: "weapon", animation: "dagger", hitDelay: 30, hitSound: "silver-bell" };
  writeSkills(source.sdk, "gm", { enabled: true, catalog: { dagger } });
  const sourceToken = source.state.items[0];
  sourceToken.metadata[TOKEN_PROFILE] = { grants: { weapons: ["dagger"] }, equipment: { weapon: "dagger" } };
  const { backup } = await snapshot(source.sdk, ["chat"]);
  const complete = { ...dagger, sound: "", toHit: "+FINESSE+PROF", damageRows: [{ expression: "1d4+FINESSE", type: "piercing" }] };
  assert.deepEqual(backup.sections.chat.catalog.catalog.dagger, complete);
  assert.deepEqual(backup.sections.chat.tokens[0].catalog.dagger, complete);

  // A saved copy from before the defaults were included still restores.
  backup.sections.chat.catalog.catalog.dagger = dagger;
  backup.sections.chat.tokens[0].catalog.dagger = dagger;
  const destination = room("dagger-dest", [token("target", "Dagger user")]);
  const before = await snapshot(destination.sdk, ["chat"]);
  const cloud = cloudCampaign(source.sdk.room.id, [{ part: "catalog", savedAt: backup.createdAt, data: backup.sections.chat.catalog }]);
  const cloudDestination = room("dagger-cloud-dest", [token("cloud-target", "Dagger user")]);
  const cloudBefore = await snapshot(cloudDestination.sdk, ["chat"]);
  const cloudPlan = makeRestorePlan(cloudDestination.sdk, cloud, cloudBefore, motif, ["chat"]).chat;
  assert.equal(cloudPlan.error, undefined);
  await applyChatPlan(cloudDestination.sdk, cloudPlan, ready);
  assert.deepEqual(readSkills(cloudDestination.sdk, "gm").catalog.dagger, complete);
  const localPlan = makeRestorePlan(destination.sdk, await extract(backup), before, motif, ["chat"]).chat;
  assert.equal(localPlan.error, undefined);
  await applyChatPlan(destination.sdk, localPlan, ready);
  assert.deepEqual(readSkills(destination.sdk, "gm").catalog.dagger, complete);
  assert.equal(destination.state.items[0].metadata[TOKEN_PROFILE].equipment.weapon, "dagger");
});

test("Motif-only restore reports and overwrites a cue without changing Chat", async () => {
  populateMotif(initial, "Original cue", a.id);
  const { backup } = await snapshot(initial.sdk, ["chat", "motif"]);
  const destination = room("motif-destination", [token("different-aria", "Aria", 18)]);
  writeSkills(destination.sdk, "gm", { enabled: false, friendlyFire: "aoe" });
  populateMotif(destination, "Current cue", "different-aria");
  const before = await snapshot(destination.sdk, ["chat", "motif"]);
  const { motif: plan } = makeRestorePlan(destination.sdk, backup, before, motif, ["motif"]);
  assert.deepEqual(row(plan, "Custom sounds").replace, ["Original cue"]);
  assert.deepEqual(await motif.applyMotifConfiguration(plan.backup, ready, plan.current),
    { mix: plan.backup.mix, unmatched: 0 });
  assert.equal(JSON.parse(localStorage.getItem(APP + "/spells/cue")).name, "Original cue");
  assert.equal(destination.state.items[0].metadata[TOKEN_STATS].details.ac, 18);
  assert.deepEqual(readSkills(destination.sdk, "gm"), { enabled: false, friendlyFire: "aoe" });
});

test("a failed Chat token write restores the prior roster and combat settings", async () => {
  const { backup } = await snapshot(initial.sdk, ["chat"]);
  const destination = room("rollback", [token("rollback-aria", "Aria", 8)]);
  writeSkills(destination.sdk, "gm", { enabled: false });
  const roster = { ...playerRosterBackup(destination.sdk), ignoredUsers: ["retained"] };
  localStorage.setItem(playerRosterKey(destination.sdk), JSON.stringify(roster));
  const before = await snapshot(destination.sdk, ["chat"]);
  const { chat } = makeRestorePlan(destination.sdk, backup, before, motif, ["chat"]);
  destination.state.failUpdates = true;
  await assert.rejects(applyChatPlan(destination.sdk, chat, ready), /Simulated scene write failure/);
  assert.deepEqual(readSkills(destination.sdk, "gm"), { enabled: false });
  assert.deepEqual(JSON.parse(localStorage.getItem(playerRosterKey(destination.sdk))), roster);
  assert.equal(destination.state.items[0].metadata[TOKEN_STATS].details.ac, 8);
});

test("an invalid Motif section leaves a valid Chat restore available", async () => {
  const { backup } = await snapshot(initial.sdk, ["chat", "motif"]);
  backup.sections.motif.version = -1;
  const destination = room("partial-preview", [token("fresh", "Aria")]);
  const before = await snapshot(destination.sdk, ["chat", "motif"]);
  const plans = makeRestorePlan(destination.sdk, backup, before, motif, ["chat", "motif"]);
  assert.equal(plans.chat.error, undefined);
  assert.match(plans.motif.error, /Choose a Motif configuration/);
});

test("duplicate destination names stay unmodified and non-GMs cannot read a room backup", async () => {
  const { backup } = await snapshot(initial.sdk, ["chat"]);
  const destination = room("ambiguous", [token("a-first", "Aria"), token("a-second", "Aria")]);
  const before = await snapshot(destination.sdk, ["chat"]);
  const { chat } = makeRestorePlan(destination.sdk, backup, before, motif, ["chat"]);
  assert.deepEqual(row(chat, "Character tokens").skipped, ["Aria", "Absent"]);
  assert.equal(chat.updates.size, 0);
  destination.state.role = "PLAYER";
  await assert.rejects(snapshot(destination.sdk, ["chat", "motif"]), /GM access/);
});

test("both sections can be restored in sequence and newer roster records are kept", async () => {
  const profile = (updatedAt) => ({ id: "profile-a", name: "Aria", users: ["u"], updatedAt, settings: {} });
  localStorage.setItem(playerRosterKey(initial.sdk), JSON.stringify({
    ...playerRosterBackup(initial.sdk), profiles: [profile(100)],
  }));
  populateMotif(initial, "Combined cue", a.id);
  const { backup } = await snapshot(initial.sdk, ["chat", "motif"]);
  const destination = room("source", [token("source-aria", "Renamed", 11), token("unmatched", "Unmatched")]);
  localStorage.setItem(playerRosterKey(destination.sdk), JSON.stringify({
    ...playerRosterBackup(destination.sdk), profiles: [profile(200)],
  }));
  populateMotif(destination, "Old cue", "unmatched");
  const before = await snapshot(destination.sdk, ["chat", "motif"]);
  const { chat, motif: audio } = makeRestorePlan(destination.sdk, backup, before, motif, ["chat", "motif"]);
  assert.match(row(chat, "Character tokens").replace[0], /Aria → Renamed/);
  assert.match(row(chat, "Saved player profiles").skipped[0], /as recent or newer/);
  await applyChatPlan(destination.sdk, chat, ready);
  await motif.applyMotifConfiguration(audio.backup, ready, audio.current);
  assert.equal(playerRosterBackup(destination.sdk).profiles[0].updatedAt, 200);
  assert.equal(destination.state.items[0].metadata[TOKEN_STATS].details.ac, 14);
  assert.equal(destination.state.items[0].metadata[APP + "/audio-token"].userId, "player");
  assert.equal(JSON.parse(localStorage.getItem(APP + "/spells/cue")).name, "Combined cue");
});

test("a state change after preview blocks both imports before writing", async () => {
  const { backup } = await snapshot(initial.sdk, ["chat", "motif"]);
  const destination = room("changed", [token("new-aria", "Aria", 8)]);
  populateMotif(destination, "Destination cue", "new-aria");
  const before = await snapshot(destination.sdk, ["chat", "motif"]);
  const plans = makeRestorePlan(destination.sdk, backup, before, motif, ["chat", "motif"]);
  writeSkills(destination.sdk, "gm", { enabled: false, friendlyFire: "aoe" });
  localStorage.setItem(APP + "/audio-settings", JSON.stringify({ music: .9, effect: .6 }));
  await assert.rejects(applyChatPlan(destination.sdk, plans.chat, ready), /Overhead Chat data changed/);
  await assert.rejects(motif.applyMotifConfiguration(plans.motif.backup, ready, plans.motif.current), /Motif data changed/);
  assert.equal(destination.state.items[0].metadata[TOKEN_STATS].details.ac, 8);
  assert.equal(JSON.parse(localStorage.getItem(APP + "/spells/cue")).name, "Destination cue");
});

test("catalog-only restore from a combined file leaves tokens, roster, and Motif unchanged", async () => {
  writeSkills(initial.sdk, "gm", { enabled: true, friendlyFire: "aoe" });
  const { backup } = await snapshot(initial.sdk, ["chat", "motif"]);
  const destination = room("select-catalog", [token("new-aria", "Aria", 8)]);
  writeSkills(destination.sdk, "gm", { enabled: false });
  populateMotif(destination, "Untouched cue", "new-aria");
  const savedProfiles = { ...playerRosterBackup(destination.sdk), profiles: [
    { id: "local", name: "Local profile", users: ["u"], updatedAt: 200, settings: {} },
  ] };
  localStorage.setItem(playerRosterKey(destination.sdk), JSON.stringify(savedProfiles));
  const before = await snapshot(destination.sdk, ["chat", "motif"]);
  const { chat } = makeRestorePlan(destination.sdk, backup, before, motif, ["chat"], { chat: ["catalog"] });
  assert.equal(row(chat, "Character tokens"), undefined);
  assert.equal(row(chat, "Saved player profiles"), undefined);
  assert.equal(row(chat, "Skill hotkeys").effect, "Overwrite");
  await applyChatPlan(destination.sdk, chat, ready);
  assert.equal(readSkills(destination.sdk, "gm").enabled, true);
  assert.equal(destination.state.items[0].metadata[TOKEN_STATS].details.ac, 8);
  assert.deepEqual(JSON.parse(localStorage.getItem(playerRosterKey(destination.sdk))), savedProfiles);
  assert.equal(JSON.parse(localStorage.getItem(APP + "/spells/cue")).name, "Untouched cue");
});

test("the campaign picker rejects retired standalone catalogs", async () => {
  await assert.rejects(extract({ type: "overhead-chat-catalog", version: 1, data: {} }), /campaign backup/);
});

test("Motif mix-only restore changes neither the sound library nor scene metadata", async () => {
  populateMotif(initial, "Backup cue", a.id);
  initial.state.roomMetadata[APP + "/gm-volume/music"] = .3;
  initial.state.roomMetadata[APP + "/action-audio/range"] = 30;
  const directionalKey = JSON.stringify([APP + "/disable-directional-audio", "gm"]);
  localStorage.setItem(directionalKey, "true");
  const { backup } = await snapshot(initial.sdk, ["motif"]);
  const destination = room("motif-mix", [token("fresh-aria", "Aria")]);
  populateMotif(destination, "Keep this cue", "fresh-aria");
  destination.state.metadata.unrelated = 1;
  localStorage.setItem(APP + "/audio-settings", JSON.stringify({ music: .9, effect: .9 }));
  localStorage.setItem(directionalKey, "false");
  const current = await snapshot(destination.sdk, ["motif"]);
  const { motif: plan } = makeRestorePlan(destination.sdk, backup, current, motif, ["motif"], { motif: ["mix"] });
  assert.ok(plan.rows.some(({ label, incoming }) => label === "GM music volume" && incoming === "30%"));
  assert.ok(plan.rows.some(({ label, incoming }) => label === "Sound effect hearing range" && incoming === "30 squares"));
  await motif.applyMotifConfiguration(plan.backup, ready, plan.current, plan.parts);
  assert.deepEqual(JSON.parse(localStorage.getItem(APP + "/audio-settings")), { music: .4, effect: .6 });
  assert.equal(localStorage.getItem(directionalKey), "true");
  assert.equal(destination.state.roomMetadata[APP + "/gm-volume/music"], .3);
  assert.equal(destination.state.roomMetadata[APP + "/action-audio/range"], 30);
  delete initial.state.roomMetadata[APP + "/gm-volume/music"];
  delete initial.state.roomMetadata[APP + "/action-audio/range"];
  localStorage.removeItem(directionalKey);
  assert.equal(JSON.parse(localStorage.getItem(APP + "/spells/cue")).name, "Keep this cue");
  assert.deepEqual(destination.state.metadata, { unrelated: 1 });
  assert.equal(destination.state.items[0].metadata[APP + "/audio-token"].userId, "player");
});

test("tokens-only restore applies token data without applying the room combat settings", async () => {
  writeSkills(initial.sdk, "gm", { enabled: true, friendlyFire: "aoe" });
  const { backup } = await snapshot(initial.sdk, ["chat"]);
  const destination = room("select-tokens", [token("new-aria", "Aria", 8)]);
  writeSkills(destination.sdk, "gm", { enabled: false, friendlyFire: "disabled" });
  const current = await snapshot(destination.sdk, ["chat"]);
  const { chat } = makeRestorePlan(destination.sdk, backup, current, motif, ["chat"], { chat: ["tokens"] });
  assert.equal(row(chat, "Skill hotkeys"), undefined);
  await applyChatPlan(destination.sdk, chat, ready);
  assert.equal(destination.state.items[0].metadata[TOKEN_STATS].details.ac, 14);
  assert.deepEqual(readSkills(destination.sdk, "gm"), { enabled: false, friendlyFire: "disabled" });
});

test("the character library can be restored independently into another room for owner reassignment", async () => {
  const source = room("character-library-source", [a]);
  const { backup } = await snapshot(source.sdk, ["chat"]);
  const id = crypto.randomUUID();
  backup.sections.chat.characters.characters.push({
    id, owner: "source-owner", revision: crypto.randomUUID(), updatedAt: 100,
    art: { image: { url: "https://example.test/aria.png", width: 64, height: 64, mime: "image/png" },
      grid: { dpi: 64, offset: { x: 32, y: 32 } }, scale: { x: 1, y: 1 },
      token: backup.sections.chat.tokens[0] },
  });
  const destination = room("character-library-destination", []);
  const before = await snapshot(destination.sdk, ["chat"]);
  const { chat } = makeRestorePlan(destination.sdk, backup, before, motif, ["chat"], { chat: ["characters"] });
  assert.equal(chat.error, undefined);
  assert.deepEqual(row(chat, "Player character library").add, ["Aria"]);
  await applyChatPlan(destination.sdk, chat, ready);
  const saved = readCharacterLibrary(destination.sdk).characters[0];
  assert.equal(saved.id, id);
  assert.equal(saved.owner, "");
  assert.equal(saved.art.token.setup.quickbar[0].skill, "sleep");
  assert.deepEqual(destination.state.items, []);
  assert.ok(localStorage.getItem(characterLibraryKey(destination.sdk)));
});

test("Motif backup keeps a region's audio mix, suppression threshold and repeat cadence", async () => {
  const rat = token("rat", "Rat");
  const scene = room("rat-scene", [rat]);
  populateMotif(scene, "Squeak", rat.id);
  const trigger = { id: "rat-room", name: "Rat room", kind: "region",
    points: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 6 }, { x: 0, y: 6 }] };
  const rule = { id: "squeak", triggerId: trigger.id, soundId: "$.cue", start: "enter", stop: "exit",
    loop: false, loopEvery: 12, ripple: false, audience: "token", stopTags: ["ambient"], stopVolumeThreshold: 40,
    proximity: { sourceId: rat.id, radius: 8, minDistance: 2, min: 5, max: 80, wallVolume: 25, stereo: true } };
  const ruleKey = APP + "/rule/" + rule.id;
  scene.state.metadata[APP + "/trigger/" + trigger.id] = trigger;
  scene.state.metadata[ruleKey] = rule;
  const saved = await snapshot(scene.sdk, ["motif"]);
  const backup = saved.backup.sections.motif;
  assert.deepEqual(backup.scene.rules, [rule]);
  delete scene.state.metadata[ruleKey];
  await motif.applyMotifConfiguration(backup, ready, undefined, ["scene"]);
  assert.deepEqual(scene.state.metadata[ruleKey], rule);
});

test("Motif backup moves an older trigger boundary to its rule and preserves source ripples", async () => {
  const rat = token("moving-rat", "Rat");
  const scene = room("proximity-scene", [rat]);
  populateMotif(scene, "Squeak", rat.id);
  const trigger = { id: "rat-radius", name: "Rat", kind: "proximity", sourceId: rat.id, radius: 8, walls: true };
  const rule = { id: "squeak", triggerId: trigger.id, soundId: "$.cue", start: "enter", stop: "exit",
    loop: false, loopEvery: 12, ripple: false, rippleAtSource: true, audience: "token", stopTags: [] };
  const triggerKey = APP + "/trigger/" + trigger.id, ruleKey = APP + "/rule/" + rule.id;
  Object.assign(scene.state.metadata, { [triggerKey]: trigger, [ruleKey]: rule });
  const saved = await snapshot(scene.sdk, ["motif"]);
  const normalizedTrigger = { id: trigger.id, name: trigger.name, kind: trigger.kind, sourceId: trigger.sourceId };
  const normalizedRule = { ...rule, proximityBoundary: { radius: 8, walls: true } };
  const backup = saved.backup.sections.motif;
  assert.deepEqual(backup.scene.triggers, [normalizedTrigger]);
  assert.deepEqual(backup.scene.rules, [normalizedRule]);
  backup.scene.triggers = [trigger];
  backup.scene.rules = [rule];
  delete scene.state.metadata[triggerKey];
  delete scene.state.metadata[ruleKey];
  await motif.applyMotifConfiguration(backup, ready, undefined, ["scene"]);
  assert.deepEqual(scene.state.metadata[triggerKey], normalizedTrigger);
  assert.deepEqual(scene.state.metadata[ruleKey], normalizedRule);
});

test("Motif backup restores a proximity marker, its disabled always-on rule, and a soundproof wall", async () => {
  const listener = token("marker-listener", "Listener");
  const scene = room("marker-scene", [listener]);
  populateMotif(scene, "Brazier", listener.id);
  const marker = { id: "brazier", name: "Brazier", kind: "proximity", sourceId: "brazier", position: { x: 100, y: 50 } };
  const rule = { id: "fire", triggerId: marker.id, soundId: "$.cue", start: "enter", stop: "exit",
    loop: true, disabled: true, alwaysOnSince: 123_000, ripple: false, rippleAtSource: true, audience: "token", stopTags: [], proximityBoundary: { radius: 4, walls: false },
    proximity: { sourceId: marker.id, radius: 8, min: 0, max: 100, wallVolume: 25 } };
  const markerKey = APP + "/trigger/" + marker.id, ruleKey = APP + "/rule/" + rule.id;
  const wall = { id: "wall", name: "Stone wall", kind: "soundproof", points: [{ x: 50, y: 0 }, { x: 50, y: 100 }] };
  const wallKey = APP + "/trigger/" + wall.id;
  Object.assign(scene.state.metadata, { [markerKey]: marker, [ruleKey]: rule, [wallKey]: wall });
  const saved = await snapshot(scene.sdk, ["motif"]);
  delete scene.state.metadata[markerKey];
  delete scene.state.metadata[ruleKey];
  delete scene.state.metadata[wallKey];
  await motif.applyMotifConfiguration(saved.backup.sections.motif, ready, undefined, ["scene"]);
  assert.deepEqual(scene.state.metadata[markerKey], marker);
  assert.deepEqual(scene.state.metadata[ruleKey], rule);
  assert.deepEqual(scene.state.metadata[wallKey], wall);
  assert.deepEqual(scene.state.items.map(item => item.id), [listener.id]);
});

test("planner backups remap grouped NPCs by unique name and keep unrelated encounters",async()=>{
  const key="chat.overhead.encounter.v1/plans";
  const source=room("east",[token("old","Captain")]);
  source.state.metadata[key]=[{name:"Deck",tracks:[],members:{old:{group:"a",fixed:14}}}];
  const dest=room("west",[token("new","Captain")]);
  dest.state.metadata[key]=[{name:"Docks",tracks:[],members:{}}];
  const {backup}=await snapshot(source.sdk,["chat"]);
  const current=await snapshot(dest.sdk,["chat"]);
  const {chat}=makeRestorePlan(dest.sdk,backup,current,motif,["chat"],{chat:["encounters"]});
  await applyChatPlan(dest.sdk,chat,ready);
  assert.equal(dest.state.metadata[key].length,2);
  assert.equal(dest.state.metadata[key][1].members.new.fixed,14);
});

test("restoring the campaign planner keeps other scenes local and mirrors the current scene", async () => {
  const { PLANNER_SCENE, plannerStorageKey, readPlannerCampaign } = await import("../planner-storage.js");
  const scene = crypto.randomUUID(), other = crypto.randomUUID();
  const destination = room("planner-restore", [token("npc", "Goblin")]);
  destination.state.metadata[PLANNER_SCENE] = scene;
  const makeScene = (name, pulse) => ({
    profiles: [{ name, tracks: [], members: { npc: { fixed: 12 } } }],
    settings: { pulse }, tokens: [{ id: "npc", name: "Goblin" }],
  });
  localStorage.setItem(plannerStorageKey(destination.sdk), JSON.stringify({ [other]: makeScene("Elsewhere", false) }));
  const snapshotBefore = await snapshot(destination.sdk, ["chat"]);
  const incoming = cloudCampaign(destination.sdk.room.id, [{
    part: "characters", savedAt: new Date().toISOString(),
    data: { version: 1, characters: [], excludedArrivals: [], planner: { [scene]: { ...makeScene("Ambush", true), savedAt: 7 } } },
  }]);
  const { chat } = makeRestorePlan(destination.sdk, incoming, snapshotBefore, motif, ["chat"], { chat: ["planner"] });
  await applyChatPlan(destination.sdk, chat, ready);
  const restored = readPlannerCampaign(destination.sdk);
  assert.deepEqual(restored[other], makeScene("Elsewhere", false));
  const { savedAt, ...restoredScene } = restored[scene];
  assert.equal(savedAt, 7);
  assert.deepEqual(restoredScene, makeScene("Ambush", true));
  assert.deepEqual(destination.state.metadata["chat.overhead.encounter.v1/plans"], restored[scene].profiles);
  assert.deepEqual(destination.state.metadata["chat.overhead.encounter.v1/settings"], { pulse: true });
});

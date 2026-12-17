import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { BATTLE } from "../encounter.js";
import { talkListKey } from "../initiative-window.js";
import { AVATAR } from "../rules.js";

const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier !== "./obr.js") return next(specifier, context);
    return { shortCircuit: true, url: "data:text/javascript,export default {}; export const buildLabel=0,buildBillboard=0,buildImage=0,buildPath=0,buildShape=0,Command=0" };
  },
});
test("Talk List Tab assigns an avatar in roster order and preserves chat or movement without advancing combat", async t => {
  const keys = new Map(), stored = new Map(), assigned = [], activated = [], errors = [];
  const view = {
    querySelector: () => view, addEventListener() {},
    removeAttribute() {}, matches: () => false,
  };
  const document = {
    querySelector: () => view,
    addEventListener: (event, callback) => keys.set(event, callback),
  };
  const sessionStorage = {
    getItem: key => stored.get(key),
    setItem: (key, value) => stored.set(key, value),
    removeItem: key => stored.delete(key),
  };
  const window = { addEventListener() {} };
  for (const [key, value] of Object.entries({ document, sessionStorage, window })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const { setupBattleChat } = await import("../battle-chat.js").finally(() => hook.deregister());
  const state = { active: false, turn: "one", round: 8, ids: ["one", "locked", "hidden", "two"],
    order: ["one", "locked", "hidden", "two"] };
  const before = structuredClone(state);
  let role = "GM", avatarId = "one", sceneWrites = 0;
  const obr = {
    room: { id: "room" },
    player: { id: "gm", getRole: async () => role, onChange() {},
      getMetadata: async () => ({ [AVATAR]: { tokenId: avatarId } }),
      async setMetadata(metadata) {
        avatarId = metadata[AVATAR].tokenId;
        assigned.push(avatarId);
      },
    },
    scene: { isReady: async () => true, getMetadata: async () => ({ [BATTLE]: state }),
      onMetadataChange() {}, onReadyChange() {}, async setMetadata() { sceneWrites++; },
    },
    notification: { show: message => errors.push(message) },
  };
  stored.set(talkListKey(obr), "1");
  const battle = setupBattleChat(obr, {
    onSpeakersChanged() {},
    talkListMode: event => event.editing ? undefined : event.mode,
    activate: async (token, options) => activated.push([token.id, options]),
  });
  battle.setItems(state.ids.map(id => ({ id, type: "IMAGE", layer: "CHARACTER",
    visible: id !== "hidden", locked: id === "locked", metadata: {} })));
  await new Promise(resolve => setImmediate(resolve));
  const tab = options => {
    const event = { key: "Tab", mode: "chat", preventDefault() { this.defaultPrevented = true; },
      stopImmediatePropagation() {}, ...options };
    keys.get("keydown")(event);
    return event.defaultPrevented;
  };
  assert.equal(tab({ editing: true }), undefined);
  assert.equal(tab({ ctrlKey: true }), undefined);
  assert.equal(tab({}), true);
  assert.equal(tab({ mode: "move" }), true);
  assert.equal(tab({ repeat: true }), true);
  await battle.cycleTalkList(-1, "move");
  assert.deepEqual(assigned, ["two", "one", "two"]);
  assert.deepEqual(activated, [
    ["two", { talkList: true, move: false }],
    ["one", { talkList: true, move: true }],
    ["two", { talkList: true, move: true }],
  ]);
  role = "PLAYER";
  await battle.cycleTalkList(1, "move");
  stored.delete(talkListKey(obr));
  role = "GM";
  await battle.cycleTalkList(1, "move");
  assert.equal(assigned.length, 3);
  assert.deepEqual(state, before);
  assert.equal(sceneWrites, 0);
  assert.deepEqual(errors, []);
});

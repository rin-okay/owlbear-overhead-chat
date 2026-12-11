import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ARRIVAL, CONFIG, RESULT, avatarTokenId, linkKey } from "../discord-arrivals/model.mjs";

import { CLAIM_KEY, CLAIM_KEY_REQUEST, PRIVATE_CLAIM, encryptClaim } from "../discord-arrivals/claim-privacy.mjs";

let moduleNumber = 0;
async function loadBackground(t, fixture) {
  globalThis.arrivalsTestSdk = fixture;
  t.after(() => { delete globalThis.arrivalsTestSdk; });
  const url = new URL("../discord-arrivals/background.js", import.meta.url);
  const source = (await readFile(url, "utf8"))
    .replace(/^import OBR.*$/m, "const {obr: OBR, builder, fetch, location} = globalThis.arrivalsTestSdk; const buildLight = () => builder;")
    .replace(/from "(\.\/[^"]+)"/g, (_, path) => 'from "' + new URL(path, url).href + '"');
  await import("data:text/javascript;base64," + Buffer.from(source + "\n// " + ++moduleNumber).toString("base64"));
}

test("arrival background ignores unrelated changes and reconciles native light on relevant changes", async t => {
  const calls = [];
  const listeners = {};
  const watch = name => handler => { listeners[name] = handler; };
  const read = (name, get) => async (...args) => {
    calls.push(name);
    return get?.(...args);
  };
  const token = { id: "linked-token", type: "IMAGE", layer: "CHARACTER", createdUserId: "player", visible: true };
  const settings = { enabled: true, vision: "native", radius: 12 };
  const room = { [linkKey("player")]: { tokenId: token.id, profile: "verified-profile" } };
  const obr = {
    onReady: handler => handler(),
    broadcast: { onMessage() {} },
    modal: { open: read("modal") },
    player: { id: "player", getRole: read("role", () => "PLAYER"), onChange: watch("player") },
    room: { getMetadata: read("room", () => room), onMetadataChange: watch("room") },
    scene: {
      isReady: read("ready", () => true),
      getMetadata: read("scene", () => ({ [CONFIG]: settings })),
      onReadyChange: watch("ready"),
      onMetadataChange: watch("scene"),
      items: { getItems: read("items", () => [{ ...token }]), onChange: watch("items") },
      grid: { getDpi: read("dpi", () => 150) },
      local: { addItems: read("add-light"), deleteItems: read("remove-light") },
    },
  };
  const builder = {
    position() { return this; }, attachedTo() { return this; }, attenuationRadius() { return this; },
    build() { return { id: "light" }; },
  };
  await loadBackground(t, { obr, builder });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  assert.equal(calls.filter(call => call === "add-light").length, 1);
  calls.length = 0;
  for (let n = 0; n < 100; n++) {
    listeners.room({ ...room, unrelated: n });
    listeners.scene({ [CONFIG]: { ...settings }, unrelated: n });
    listeners.items([{ ...token, position: { x: n, y: 0 } }]);
  }
  await settle();
  assert.deepEqual(calls, []);

  for (let n = 13; n <= 20; n++) listeners.scene({ [CONFIG]: { ...settings, radius: n } });
  await settle();
  assert.equal(calls.filter(call => call === "items").length, 1);
  assert.equal(calls.filter(call => call === "remove-light").length, 1);
  assert.equal(calls.filter(call => call === "add-light").length, 1);

  calls.length = 0;
  token.visible = false;
  listeners.items([token]);
  await settle();
  assert.deepEqual(calls.filter(call => call.endsWith("-light")), ["remove-light"]);
});

test("a pending portrait request does not hold up another player's sign-in", { timeout: 5000 }, async t => {
  const messages = [];
  const handlers = new Map();
  const players = ["slow", "fast"].map(id => ({ id, connectionId: id, role: "PLAYER" }));
  const profile = "fast-profile";
  const fastId = await avatarTokenId("room", profile);
  const fastToken = { id: fastId, type: "IMAGE", layer: "CHARACTER", createdUserId: "fast", metadata: { [ARRIVAL]: { profile } } };
  const metadata = {};
  const settings = { enabled: true, worker: "https://worker.example", spawn: { x: 0, y: 0 } };
  const obr = {
    onReady: handler => handler(),
    player: { id: "gm", getRole: async () => "GM", getConnectionId: async () => "gm", onChange() {} },
    broadcast: {
      onMessage: (name, handler) => handlers.set(name, handler),
      sendMessage: async (name, data) => { messages.push({name, ...data}); },
    },
    party: { getPlayers: async () => players },
    room: {
      id: "room", getMetadata: async () => ({ ...metadata }), onMetadataChange() {},
      getPermissions: async () => ["CHARACTER_UPDATE"],
      setMetadata: async changes => { Object.assign(metadata, changes); },
    },
    scene: {
      isReady: async () => true, getMetadata: async () => ({ [CONFIG]: settings }),
      onReadyChange() {}, onMetadataChange() {},
      items: { getItems: async ids => { assert.ok(ids.length > 0); return ids.includes(fastId) ? [fastToken] : []; }, onChange() {} },
    },
  };
  const started = Promise.withResolvers();
  const resume = Promise.withResolvers();
  const fetch = async (url, init) => {
    if (new URL(url).pathname === "/oauth/verify") {
      const { player } = JSON.parse(init.body);
      return Response.json({ profile: player + "-profile", tokenImage: settings.worker + "/token/v2/portrait.png" });
    }
    started.resolve();
    await resume.promise;
    return new Response("", { status: 503 });
  };
  await loadBackground(t, { obr, fetch, location: { origin: settings.worker } });
  const event = id => ({ connectionId: id, data: { request: crypto.randomUUID() } });
  const slow = event("slow");
  const fast = event("fast");
  await handlers.get(CLAIM_KEY_REQUEST)(slow);
  const key = messages.find(message => message.name === CLAIM_KEY).key;
  const send = async event => handlers.get(PRIVATE_CLAIM)({
    ...event, data: { ...event.data, gm: "gm", envelope: await encryptClaim("verified-ticket", key) },
  });
  const slowRequest = send(slow);
  try {
    await started.promise;
    await send(fast);
    assert.equal(messages.find(message => message.name === RESULT && message.connection === "fast").tokenId, fastId);
    assert.equal(metadata[linkKey("fast")].tokenId, fastId);
    assert.equal(metadata[linkKey("slow")], undefined);
  } finally {
    resume.resolve();
  }
  await slowRequest;
});

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import worker, { BackupLedger } from "../cloudflare-backup/worker.js";
import { backupDecision, cloudCampaign, fingerprint, sectionCounts, STORAGE_LIMIT, WRITE_LIMIT } from "../cloud-backup-format.js";

const origin = "https://rin-okay.github.io";
const key = "a".repeat(64);
const example = (id = "hero") => ({ version: 1, characters: [{ id }], excludedArrivals: [] });
const room = "test-room";

function server(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const sql = { exec(query, ...params) {
    if (query.trimStart().startsWith("SELECT")) {
      return { toArray: () => db.prepare(query).all(...params) };
    }
    if (!params.length && query.includes("CREATE TABLE")) return db.exec(query);
    return db.prepare(query).run(...params);
  } };
  let alarm = null;
  const objects = new Map();
  const bucket = {
    writes: 0,
    async put(id, body) { this.writes++; objects.set(id, body); },
    async get(id) { return objects.has(id) ? { body: objects.get(id) } : null; },
    async delete(id) { objects.delete(id); },
  };
  const ledger = new BackupLedger({ storage: {
    sql, async getAlarm() { return alarm; }, async setAlarm(when) { alarm = when; },
    transactionSync(action) {
      db.exec("BEGIN");
      try {
        const result = action();
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  } }, { BACKUPS: bucket, BACKUP_TOKEN: key });
  const env = { BACKUP_TOKEN: key, APP_ORIGIN: origin, BACKUPS: bucket,
    LEDGER: { getByName() { return ledger; } } };
  const call = (path, options = {}) => worker.fetch(new Request("https://worker.test" + path, {
    ...options, headers: { Origin: origin, Authorization: "Bearer " + key, ...options.headers },
  }), env);
  const upload = (data, revision, roomId = room) => call("/v1/" + roomId + "/characters", {
    method: "PUT", headers: revision ? { "If-Match": '"' + revision + '"' } : { "If-None-Match": "*" },
    body: JSON.stringify({ version: 1, roomId, part: "characters", data }),
  });
  return { call, upload, objects, bucket, ledger, db };
}

test("authorizes reads, stores changes only, and retrieves immutable versions", async t => {
  const { call, upload, bucket } = server(t);
  assert.equal((await call("/health")).status, 200);
  assert.equal((await call("/v1/test-room", { headers: { Authorization: "Bearer wrong" } })).status, 401);
  assert.equal((await call("/v1/test-room", { headers: { Origin: "https://other.test" } })).status, 403);
  const preflight = await call("/v1/test-room/characters", { method: "OPTIONS" });
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(preflight.status, 204);

  const first = await upload(example());
  assert.equal(first.status, 201);
  const saved = await first.json();
  assert.deepEqual(saved.counts, [1, 0]);
  assert.equal(saved.hash, await fingerprint(example()));
  assert.equal((await upload(example(), saved.revision)).status, 200);
  assert.equal(bucket.writes, 1);

  const second = await upload(example("edited"), saved.revision);
  assert.equal(second.status, 201);
  const secondSaved = await second.json();
  assert.equal((await upload(example("stale"), saved.revision)).status, 409);
  assert.equal((await upload(example("outside"), null, "other-room")).status, 403);
  assert.equal(bucket.writes, 2);

  const { latest } = await call("/v1/test-room").then(r => r.json());
  assert.equal(latest.characters.revision, secondSaved.revision);
  const { versions } = await call("/v1/test-room/characters").then(r => r.json());
  assert.deepEqual(versions.map(version => version.revision).sort(), [saved.revision, secondSaved.revision].sort());
  const old = await call("/v1/test-room/characters/" + saved.revision).then(r => r.json());
  assert.deepEqual(old.data, example());
  assert.equal(old.savedAt, saved.savedAt);
});

test("reserves quota before R2 writes and rejects competing updates", async t => {
  const { upload, bucket, db } = server(t);
  const initial = await upload(example()).then(r => r.json());
  const matches = await Promise.all([
    upload(example("one"), initial.revision), upload(example("two"), initial.revision),
  ]);
  assert.deepEqual(matches.map(r => r.status).sort(), [201, 409]);
  assert.equal(bucket.writes, 2);
  const latest = await matches.find(r => r.ok).json();

  const now = Date.now();
  const previousDay = new Date(now - 86_400_000).toISOString().slice(0, 10);
  db.prepare("INSERT INTO budget VALUES (?, ?)").run(previousDay, WRITE_LIMIT);
  assert.equal((await upload(example("quota"), latest.revision)).status, 429);
  db.exec("DELETE FROM budget");
  db.prepare("UPDATE versions SET bytes = ? WHERE revision = ?").run(STORAGE_LIMIT, latest.revision);
  assert.equal((await upload(example("quota"), latest.revision)).status, 507);
  assert.equal(bucket.writes, 2);
});

test("retains the latest copy when cleaning up expired or incomplete writes", async t => {
  const { upload, bucket, objects, ledger, db } = server(t);
  const first = await upload(example()).then(r => r.json());
  const current = await upload(example("new"), first.revision).then(r => r.json());
  bucket.put = async function (id, body) {
    objects.set(id, body);
    throw Error("storage response lost");
  };
  assert.equal((await upload(example("failed"), current.revision)).status, 503);
  assert.equal(objects.size, 3);
  const old = Date.now() - 35 * 86_400_000;
  db.prepare("UPDATE versions SET saved = ?").run(old);
  await ledger.alarm();
  assert.deepEqual([...objects.keys()], ["v1/test-room/characters/" + current.revision + ".json"]);
});

test("distinguishes missing records and conflicts from routine edits", async () => {
  const hash = await fingerprint({ b: 2, a: 1 });
  assert.equal(hash, await fingerprint({ a: 1, b: 2 }));
  const remote = { hash, revision: "latest", counts: [3, 0] };
  assert.equal(backupDecision({ hash, counts: [3, 0] }, remote, "old"), "unchanged");
  assert.equal(backupDecision({ hash: "new", counts: [2, 0] }, remote, "latest"), "loss");
  assert.equal(backupDecision({ hash: "new", counts: [3, 0] }, remote, "old"), "conflict");
  assert.equal(backupDecision({ hash: "new", counts: [3, 0] }, remote, "latest"), "upload");
  assert.equal(backupDecision({ hash: "new", counts: [4, 0] }, remote), "upload");
  assert.deepEqual(sectionCounts("catalog", { catalog: { sword: {} }, spellSounds: {} }), [1, 0]);
  assert.throws(() => sectionCounts("characters", { characters: [] }), /Invalid/);
});

test("cloud versions populate only the existing selected restore sections", () => {
  const savedAt = "2026-11-30T12:00:00.000Z";
  const library = example();
  const sounds = { blink: {} };
  const file = cloudCampaign(room, [
    { part: "characters", savedAt, data: library },
    { part: "sounds", savedAt, data: { sounds } },
  ]);
  assert.equal(file.roomId, room);
  assert.equal(file.createdAt, savedAt);
  assert.deepEqual(file.sections.chat, { characters: library });
  assert.deepEqual(file.sections.motif, { type: "motif-configuration", version: 1, sounds });
});

test("the host checks every 20 minutes and blocks an upload when browser records disappear", async t => {
  const { call, bucket } = server(t);
  const { CLOUD_CONFIG, cloudKey, readCloudLocal, setupCloudBackup, writeCloudLocal } = await import("../cloud-backup.js");
  const { characterLibraryKey } = await import("../player-characters.js");
  const memory = new Map();
  const events = new EventTarget();
  t.after(() => events.dispatchEvent(new Event("pagehide")));
  const listeners = new Set();
  let pulses;
  let interval;
  const alerts = [];
  const replace = (name, value) => {
    const original = globalThis[name];
    globalThis[name] = value;
    t.after(() => { globalThis[name] = original; });
  };
  replace("window", events);
  replace("localStorage", {
    getItem: id => memory.get(id) ?? null,
    setItem: (id, value) => memory.set(id, value),
  });
  replace("setInterval", (fn, length) => { pulses = fn; interval = length; return 0; });
  replace("clearInterval", () => { pulses = undefined; });
  const endpoint = "https://worker.workers.dev";
  let metadata = {
    "chat.overhead.hosting.v1": { host: "gm", primary: "gm", connection: "socket",
      term: "host-term", ready: true, expires: Date.now() + 60_000 },
    [CLOUD_CONFIG]: { url: endpoint, parts: ["characters"] },
  };
  const obr = {
    player: { id: "gm", getRole: async () => "GM", getConnectionId: async () => "socket" },
    party: { getPlayers: async () => [] },
    room: { id: room, getMetadata: async () => metadata, onMetadataChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }, async setMetadata(patch) {
      metadata = { ...metadata, ...patch };
      listeners.forEach(fn => fn(metadata));
    } },
    notification: { async show(message) { alerts.push(message); } },
  };
  let requests = 0;
  replace("fetch", (url, options) => { requests++; return call(new URL(url).pathname, options); });
  const waitFor = async predicate => {
    for (let i = 0; i < 100; i++) {
      if (predicate()) return;
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.fail("Cloud backup check did not finish");
  };
  const checked = () => readCloudLocal(obr, "status");
  writeCloudLocal(obr, "credentials", { url: endpoint, token: key });
  memory.set(characterLibraryKey(obr), JSON.stringify(example()));
  const self = { id: "gm", role: "GM", connectionId: "socket" };
  let gm = { id: "another-gm", role: "GM", connectionId: "another-socket" };
  let updateActivity;
  const activity = {
    subscribe(observe) {
      updateActivity = () => observe({ metadata, hosting: metadata["chat.overhead.hosting.v1"], self, gm });
      listeners.add(updateActivity);
      updateActivity();
      return () => listeners.delete(updateActivity);
    },
  };
  setupCloudBackup(obr, activity);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(interval, undefined);
  assert.equal(requests, 0);
  gm = self;
  updateActivity();

  await waitFor(() => checked()?.message === "Cloud backup saved.");
  assert.equal(interval, 20 * 60 * 1000);
  assert.equal(bucket.writes, 1);
  assert.equal(requests, 2);
  assert.ok(metadata[CLOUD_CONFIG + "/characters"].revision);
  await new Promise(resolve => setImmediate(resolve));
  memory.delete(cloudKey(obr, "status"));
  pulses();
  await waitFor(checked);
  assert.equal(requests, 2);
  assert.equal(bucket.writes, 1);

  memory.set(characterLibraryKey(obr), JSON.stringify(example("changed")));
  pulses();
  await waitFor(() => bucket.writes === 2 && metadata[CLOUD_CONFIG + "/characters"].revision ===
    readCloudLocal(obr, "baseline")?.revisions.characters && requests === 4);
  await new Promise(resolve => setImmediate(resolve));
  memory.delete(characterLibraryKey(obr));
  pulses();
  await waitFor(() => checked()?.recovery?.characters);
  assert.equal(bucket.writes, 2);
  assert.equal(checked().recovery.characters.reason, "loss");
  assert.equal(alerts.length, 1);
  gm = undefined;
  updateActivity();
  assert.equal(pulses, undefined);
});

test("the Discord relay is room-scoped, pauses while the GM is online, and deduplicates posts", async t => {
  const { call, upload, db } = server(t);
  await upload(example());
  const route = "/relay/v1/test-room";
  const send = (path, method, data, secret = key) => call(route + path, { method,
    headers: { Authorization: "Bearer " + secret }, body: JSON.stringify(data) });
  const webhook = "https://discord.com/api/webhooks/123456789012345678/" + "w".repeat(64);
  const configured = await send("/configure", "PUT", { enabled: true, webhook }).then(r => r.json());
  assert.ok(configured.token);
  assert.notEqual(configured.token, key);
  assert.ok(!Object.hasOwn(configured, "webhook"));
  const entry = { tab: "general", id: crypto.randomUUID(), name: "Player", text: "Hello @everyone", receivedAt: Date.now() };
  assert.equal((await send("/message", "POST", entry, configured.token)).status, 425);
  assert.equal((await send("/live", "POST", {}, configured.token)).status, 401);
  assert.equal((await call("/v1/test-room", { headers: { Authorization: "Bearer " + configured.token } })).status, 401);

  const realFetch = globalThis.fetch;
  let posts = 0;
  globalThis.fetch = async (url, { body }) => {
    assert.equal(new URL(url).origin, "https://discord.com");
    assert.deepEqual(JSON.parse(body).allowed_mentions, { parse: [] });
    posts++;
    return new Response(null, { status: 204 });
  };
  t.after(() => { globalThis.fetch = realFetch; });
  db.exec("UPDATE relay_configuration SET gm_until = 0");
  assert.equal((await send("/message", "POST", { ...entry, tab: "private" }, configured.token)).status, 400);
  assert.deepEqual(await send("/message", "POST", entry, configured.token).then(r => r.json()), { posted: true });
  assert.deepEqual(await send("/message", "POST", entry, configured.token).then(r => r.json()), { duplicate: true });
  assert.equal(posts, 1);
  assert.equal((await send("/live", "POST", {})).status, 200);
  assert.equal((await send("/message", "POST", entry, configured.token)).status, 425);
});

test("the existing R2 library section backs up planner edits and skips unchanged writes", async t => {
  const { call, upload, bucket } = server(t);
  const scene = crypto.randomUUID();
  const planner = { [scene]: { profiles: [{ name: "Ambush", members: {}, tracks: [] }], settings: {}, tokens: [] } };
  const payload = { ...example(), tokens: [{ id: "goblin" }], folders: [["monsters"]], planner };
  const initial = await upload(payload).then(response => response.json());
  const noChange = await upload(structuredClone(payload), initial.revision);
  assert.equal(noChange.status, 200);
  assert.equal(bucket.writes, 1);

  planner[scene].settings.lastHit = true;
  const edited = await upload(payload, initial.revision);
  assert.equal(edited.status, 201);
  assert.equal(bucket.writes, 2);
  const { revision } = await edited.json();
  const snapshot = await call("/v1/test-room/characters/" + revision).then(response => response.json());
  const { sections } = cloudCampaign(room, [snapshot]);
  assert.deepEqual(sections.chat.planner, planner);
  assert.deepEqual(sections.chat.characters.tokens, payload.tokens);
});

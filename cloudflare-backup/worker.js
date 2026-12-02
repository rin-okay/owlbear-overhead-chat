import { cleanupRelay, initializeRelay, relayFetch, relayRoute } from "./relay.js";
import { BACKUP_PARTS, MAX_CLOUD_BYTES, STORAGE_LIMIT, WRITE_LIMIT, fingerprint, sectionCounts } from "../cloud-backup-format.js";

const DAY = 86_400_000;
const HISTORY_MS = 30 * DAY;
const PENDING_MS = 60 * 60 * 1000;
const json = (value, status = 200) => Response.json(value, { status });
const error = (message, status) => json({ error: message }, status);
const utcDay = now => new Date(now).toISOString().slice(0, 10);

function authorized(request, secret) {
  if (typeof secret !== "string" || !/^[A-Za-z0-9_-]{43,128}$/.test(secret)) return false;
  const expected = "Bearer " + secret;
  const actual = request.headers.get("Authorization") ?? "";
  if (actual.length !== expected.length) return false;
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0;
}

function route(request) {
  const [, version, room, part, revision, extra] = new URL(request.url).pathname.split("/");
  if (version !== "v1" || !/^[\w-]{1,128}$/.test(room ?? "") || extra !== undefined ||
      part !== undefined && !Object.hasOwn(BACKUP_PARTS, part) ||
      revision !== undefined && !/^[a-f0-9-]{36}$/.test(revision)) return {};
  return { room, part, revision };
}

async function uploadData(request, room, part) {
  const reader = request.body?.getReader();
  if (!reader) return { response: error("Backup body is required.", 400) };
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_CLOUD_BYTES) {
      await reader.cancel().catch(() => {});
      return { response: error("A cloud backup section exceeds 4 MiB.", 413) };
    }
    chunks.push(value);
  }
  let payload, counts;
  try {
    payload = await new Blob(chunks).text().then(JSON.parse);
    if (payload.version !== 1 || payload.roomId !== room || payload.part !== part ||
        part === "roster" && payload.data.roomId !== room) throw Error();
    counts = sectionCounts(part, payload.data);
  } catch {
    return { response: error("Invalid backup payload.", 400) };
  }
  return { payload, counts, hash: await fingerprint(payload.data) };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const headers = {
      "Cache-Control": "no-store",
      "Vary": "Origin",
      "X-Content-Type-Options": "nosniff",
    };
    if (origin === env.APP_ORIGIN) headers["Access-Control-Allow-Origin"] = origin;
    const send = response => new Response(response.body, {
      status: response.status, headers: { ...Object.fromEntries(response.headers), ...headers },
    });
    if (origin && origin !== env.APP_ORIGIN) return send(error("Origin is not allowed.", 403));
    if (new URL(request.url).pathname === "/health" && request.method === "GET") {
      return send(json({ service: "owlbear-backup", version: 1,
        relay: true, configured: Boolean(env.BACKUPS && env.LEDGER && /^[A-Za-z0-9_-]{43,128}$/.test(env.BACKUP_TOKEN ?? "")) }));
    }
    const relay = relayRoute(request);
    if (!relay && !route(request).room) return send(error("Unknown endpoint.", 404));
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      ...headers, "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, If-Match, If-None-Match",
      "Access-Control-Max-Age": "600",
    } });
    if ((!relay || relay[2] !== "message") && !authorized(request, env.BACKUP_TOKEN)) {
      return send(error("The backup access key wasn’t accepted.", 401));
    }
    try {
      return send(await env.LEDGER.getByName("account-budget").fetch(request));
    } catch {
      return send(error("Cloud backup is temporarily unavailable.", 503));
    }
  },
};

export class BackupLedger {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.bucket = env.BACKUPS;
    this.token = env.BACKUP_TOKEN;
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS versions (
        revision TEXT PRIMARY KEY, part TEXT NOT NULL, hash TEXT NOT NULL, counts TEXT NOT NULL,
        saved INTEGER NOT NULL, bytes INTEGER NOT NULL, state TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS versions_by_part ON versions (part, state, saved);
      CREATE TABLE IF NOT EXISTS budget (day TEXT PRIMARY KEY, writes INTEGER NOT NULL);
    `);
    initializeRelay(this.sql);
    this.writing = new Set();
  }

  first(query, ...args) {
    return this.sql.exec(query, ...args).toArray()[0];
  }

  latest(part) {
    return this.first("SELECT * FROM versions WHERE part = ? AND state = 'latest'", part);
  }

  describe(row) {
    if (!row) return null;
    return { part: row.part, revision: row.revision, hash: row.hash, counts: JSON.parse(row.counts),
      savedAt: new Date(row.saved).toISOString() };
  }

  key(room, row) {
    return `v1/${room}/${row.part}/${row.revision}.json`;
  }

  async fetch(request) {
    const relay = relayRoute(request);
    if (relay) return relayFetch(this, request, relay[1], relay[2], authorized(request, this.token));
    const { room, part, revision } = route(request);
    if (!room) return error("Unknown endpoint.", 404);
    const boundRoom = this.first("SELECT value FROM settings WHERE name = 'room'")?.value;
    if (boundRoom && boundRoom !== room) return error("This Worker is paired with another Owlbear room.", 403);
    if (request.method === "GET" && !part) {
      return json({ latest: Object.fromEntries(this.sql.exec("SELECT * FROM versions WHERE state = 'latest'")
        .toArray().map(row => [row.part, this.describe(row)])) });
    }
    if (request.method === "GET" && part && !revision) {
      return json({ versions: this.sql.exec(
        "SELECT * FROM versions WHERE part = ? AND state IN ('latest','history') ORDER BY saved DESC LIMIT 250", part)
        .toArray().map(row => this.describe(row)) });
    }
    if (request.method === "GET" && revision) {
      const row = this.first("SELECT * FROM versions WHERE part = ? AND revision = ? AND state IN ('latest','history')",
        part, revision);
      if (!row) return error("This cloud backup version is unavailable.", 404);
      const object = await this.bucket.get(this.key(room, row));
      if (!object) return error("Cloud storage could not find the saved object.", 503);
      return new Response(object.body, { headers: { "Content-Type": "application/json" } });
    }
    if (request.method !== "PUT" || !part || revision) return error("Method is not supported.", 405);

    const precondition = request.headers.get("If-Match");
    const create = request.headers.get("If-None-Match") === "*";
    if (create === Boolean(precondition) || precondition && !/^"[a-f0-9-]{36}"$/.test(precondition)) {
      return error("A backup revision precondition is required.", 428);
    }
    const { payload, counts, hash, response } = await uploadData(request, room, part);
    if (response) return response;
    const now = Date.now();
    const row = { part, revision: crypto.randomUUID() };
    const savedAt = new Date(now).toISOString();
    const contents = JSON.stringify({ ...payload, savedAt });
    const bytes = new TextEncoder().encode(contents).byteLength;
    if (bytes > MAX_CLOUD_BYTES) return error("A cloud backup section exceeds 4 MiB.", 413);

    await this.scheduleCleanup(now + DAY);
    const reserved = this.ctx.storage.transactionSync(() => {
      const paired = this.first("SELECT value FROM settings WHERE name = 'room'")?.value;
      if (paired && paired !== room) return error("This Worker is paired with another Owlbear room.", 403);
      const latest = this.latest(part);
      if (latest?.hash === hash) return json(this.describe(latest));
      if (latest ? precondition !== '"' + latest.revision + '"' : !create) {
        return error("A different cloud backup was saved. Check the latest version before trying again.", 409);
      }
      if (this.first("SELECT revision FROM versions WHERE part = ? AND state = 'pending'", part)) {
        return error("A backup for this section is already being saved.", 409);
      }
      // Include any possible monthly billing window, even across a UTC month boundary.
      const day = utcDay(now);
      const writes = this.first("SELECT COALESCE(SUM(writes), 0) AS total FROM budget WHERE day >= ?",
        utcDay(now - 31 * DAY)).total;
      const stored = this.first("SELECT COALESCE(SUM(bytes), 0) AS size FROM versions").size;
      if (writes >= WRITE_LIMIT) return error("Cloud backup paused. The monthly write budget will reopen as prior usage rolls off.", 429);
      if (stored + bytes > STORAGE_LIMIT) return error("Cloud backup paused. The stored backup data limit was reached.", 507);
      this.sql.exec("INSERT OR IGNORE INTO settings VALUES ('room', ?)", room);
      this.sql.exec("INSERT INTO budget VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET writes = writes + 1", day);
      this.sql.exec("INSERT INTO versions VALUES (?, ?, ?, ?, ?, ?, 'pending')",
        row.revision, part, hash, JSON.stringify(counts), now, bytes);
      return null;
    });
    if (reserved) return reserved;

    this.writing.add(row.revision);
    try {
      await this.bucket.put(this.key(room, row), contents, { httpMetadata: { contentType: "application/json" } });
      this.ctx.storage.transactionSync(() => {
        this.sql.exec("UPDATE versions SET state = 'history' WHERE part = ? AND state = 'latest'", part);
        this.sql.exec("UPDATE versions SET state = 'latest' WHERE revision = ?", row.revision);
      });
      return json(this.describe(this.latest(part)), 201);
    } finally {
      this.writing.delete(row.revision);
    }
  }

  async scheduleCleanup(time) {
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(time);
  }

  async alarm() {
    const room = this.first("SELECT value FROM settings WHERE name = 'room'")?.value;
    if (!room) return;
    // Keep the latest entry for each section, including in inactive rooms.
    const now = Date.now();
    const expired = this.sql.exec(`SELECT * FROM versions WHERE (state = 'history' AND saved < ?)
      OR (state = 'pending' AND saved < ?) ORDER BY saved LIMIT 100`, now - HISTORY_MS, now - PENDING_MS).toArray();
    for (const row of expired) {
      if (this.writing.has(row.revision)) continue;
      await this.bucket.delete(this.key(room, row));
      this.sql.exec("DELETE FROM versions WHERE revision = ?", row.revision);
    }
    this.sql.exec("DELETE FROM budget WHERE day < ?", utcDay(now - 31 * DAY));
    cleanupRelay(this.sql, now);
    await this.ctx.storage.setAlarm(now + (expired.length === 100 ? 60_000 : DAY));
  }
}

const json = (body, status = 200) => Response.json(body, { status });
const reject = (error, status) => json({ error }, status);
const RECENT = 48 * 60 * 60 * 1000;
const GM_LEASE = 20_000;
const tokenPattern = /^[A-Za-z0-9_-]{43,128}$/;

function webhookUrl(value) {
  if (typeof value !== "string") return;
  const match = /^https:\/\/discord\.com\/api\/webhooks\/\d{17,22}\/[\w-]{30,150}(?:\?thread_id=\d{17,22})?$/.exec(value);
  if (match) return new URL(value);
}

export function relayRoute(request) {
  return /^\/relay\/v1\/([\w-]{1,128})\/(configure|live|message)$/.exec(new URL(request.url).pathname);
}

function canRelay(request, expected) {
  const actual = request.headers.get("Authorization");
  if (!tokenPattern.test(expected ?? "") || actual?.length !== expected.length + 7) return false;
  const target = "Bearer " + expected;
  let difference = 0;
  for (let i = 0; i < target.length; i++) difference |= actual.charCodeAt(i) ^ target.charCodeAt(i);
  return difference === 0;
}

export function initializeRelay(sql) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS relay_configuration (
      slot INTEGER PRIMARY KEY CHECK (slot = 1), webhook TEXT NOT NULL, token TEXT NOT NULL, gm_until INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS relay_messages (id TEXT PRIMARY KEY, posted INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS relay_time ON relay_messages (posted);
  `);
}

export function cleanupRelay(sql, now) {
  sql.exec("DELETE FROM relay_messages WHERE posted < ?", now - RECENT);
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return;
  const parts = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 8_192) { await reader.cancel(); return; }
      parts.push(value);
    }
    return JSON.parse(await new Blob(parts).text());
  } catch { return undefined; }
}

const escape = value => value.replace(/([\\*_~`|<>])/gu, "\\$1");

export async function relayFetch(ledger, request, room, action, admin) {
  const { sql } = ledger;
  const pairedRoom = ledger.first("SELECT value FROM settings WHERE name = 'room'")?.value;
  if (pairedRoom !== room) return reject("Use the Worker paired with this Owlbear room in Data.", 403);
  if (action !== "message" && !admin) return reject("Only a configured GM can manage the relay.", 401);
  const now = Date.now();
  const config = ledger.first("SELECT * FROM relay_configuration WHERE slot = 1");
  if (request.method === "PUT" && action === "configure") {
    const body = await readBody(request);
    if (typeof body?.enabled !== "boolean") return reject("Choose whether to enable the relay.", 400);
    if (!body.enabled) {
      sql.exec("DELETE FROM relay_configuration WHERE slot = 1");
      return json({ enabled: false });
    }
    const webhook = webhookUrl(body.webhook);
    if (!webhook) return reject("The Discord webhook URL is invalid.", 400);
    const token = crypto.randomUUID() + crypto.randomUUID();
    sql.exec("INSERT OR REPLACE INTO relay_configuration VALUES (1, ?, ?, ?)", webhook.href, token, now + GM_LEASE);
    return json({ enabled: true, token });
  }
  if (!config) return reject("The Discord relay is off.", 404);
  if (request.method === "POST" && action === "live") {
    sql.exec("UPDATE relay_configuration SET gm_until = ? WHERE slot = 1", now + GM_LEASE);
    return json({ online: true });
  }
  if (request.method !== "POST" || action !== "message") return reject("Method is not supported.", 405);
  if (!canRelay(request, config.token)) return reject("The room’s relay key wasn’t accepted.", 401);
  if (config.gm_until > now) return reject("The GM’s direct relay is still active.", 425);
  const entry = await readBody(request);
  if (entry?.tab !== "general" || typeof entry.id !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(entry.id) ||
      typeof entry.name !== "string" || !entry.name.trim() || entry.name.length > 120 ||
      typeof entry.text !== "string" || !entry.text.trim() || entry.text.length > 1_800 ||
      !Number.isFinite(entry.receivedAt) || Math.abs(now - entry.receivedAt) > 300_000) {
    return reject("The chat message is invalid or too old to relay.", 400);
  }
  const reservation = ledger.ctx.storage.transactionSync(() => {
    const current = ledger.first("SELECT gm_until,token FROM relay_configuration WHERE slot = 1");
    if (!canRelay(request, current?.token)) return reject("The room’s relay key changed.", 401);
    if (current.gm_until > Date.now()) return reject("The GM’s direct relay is still active.", 425);
    if (ledger.first("SELECT posted FROM relay_messages WHERE id = ?", entry.id)) return json({ duplicate: true });
    if (ledger.first("SELECT COUNT(*) AS n FROM relay_messages WHERE posted >= ?", now - 60_000).n >= 120) {
      return reject("The room’s Discord relay is busy.", 429);
    }
    const date = new Date(now).toISOString().slice(0, 10);
    const utcStart = Date.parse(date + "T00:00:00Z");
    if (ledger.first("SELECT COUNT(*) AS n FROM relay_messages WHERE posted >= ?", utcStart).n >= 2_000) {
      return reject("The room’s daily Discord relay limit was reached.", 429);
    }
    sql.exec("INSERT INTO relay_messages VALUES (?, ?)", entry.id, now);
    return null;
  });
  if (reservation) return reservation;
  const url = webhookUrl(config.webhook);
  if (!url) return reject("The saved Discord webhook is invalid.", 503);
  url.searchParams.set("wait", "true");
  const name = escape(entry.name.replace(/\s+/gu, " ").trim());
  const text = escape(entry.text);
  const content = (`**${name}** <t:${Math.floor(entry.receivedAt / 1000)}:t>\n` + text).slice(0, 2000);
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, redirect: "error",
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ content, allowed_mentions: { parse: [] }, flags: 4 }),
  });
  if (response.ok) return json({ posted: true });
  if (response.status === 429) {
    sql.exec("DELETE FROM relay_messages WHERE id = ?", entry.id);
    return reject("Discord is rate-limiting the relay.", 429);
  }
  return reject("Discord rejected the relayed message.", 502);
}

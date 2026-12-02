import { skillConnections } from "./skills.js?v=3.6.16";

export const HOST_REQUEST = "chat.overhead.hosting.v1/rpc";
const SESSION_MS = 20000;
const CHUNK = 6400;
const MAX_CHUNKS = 650;
const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });
const validId = (value) => typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value);
const encode = (value) => btoa(String.fromCharCode(...value));
const decode = (value) => Uint8Array.from(atob(value), x => x.charCodeAt(0));
const keys = () => crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]);
const publicKey = async (pair) => encode(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));

async function secret(pair, peer) {
  if (typeof peer !== "string" || peer.length !== 88) throw Error("Invalid sync key.");
  const peerKey = await crypto.subtle.importKey("raw", decode(peer), { name: "ECDH", namedCurve: "P-256" }, false, []);
  return crypto.subtle.deriveKey({ name: "ECDH", public: peerKey }, pair.privateKey,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

function aad(obr, id, sender, message) {
  return enc.encode(JSON.stringify([obr.room.id, id, sender, message.kind, message.to, message.part, message.total]));
}

async function transmit(obr, key, self, id, to, kind, payload) {
  const bytes = enc.encode(JSON.stringify(payload));
  const total = Math.max(1, Math.ceil(bytes.length / CHUNK));
  if (total > MAX_CHUNKS) throw Error("Too much campaign data to sync directly.");
  for (let part = 0; part < total; part++) {
    const frame = { kind, id, to, part, total };
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv,
      additionalData: aad(obr, id, self, frame) }, key, bytes.slice(part * CHUNK, (part + 1) * CHUNK)));
    await send(obr, self, { ...frame, iv: encode(iv), payload: encode(ciphertext) });
  }
}

async function receiveFrame(obr, session, sender, data, buffer = session.parts) {
  if (!Number.isInteger(data.total) || data.total < 1 || data.total > MAX_CHUNKS ||
      !Number.isInteger(data.part) || data.part < 0 || data.part >= data.total ||
      typeof data.iv !== "string" || data.iv.length !== 16 || typeof data.payload !== "string" || data.payload.length > 8600) return;
  if (session.total === undefined) session.total = data.total;
  if (session.total !== data.total || buffer.has(data.part)) return;
  const body = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(data.iv),
    additionalData: aad(obr, data.id, sender, data) }, session.key, decode(data.payload));
  buffer.set(data.part, new Uint8Array(body));
  if (buffer.size !== data.total || session.complete) return;
  session.complete = true;
  const parts = [...buffer].sort(([a], [b]) => a - b).map(([, value]) => value);
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.length; }
  return JSON.parse(dec.decode(bytes));
}

function send(obr, self, data) {
  return obr.broadcast.sendMessage(HOST_REQUEST, data, { destination: data.to === self ? "LOCAL" : "REMOTE" });
}

export async function callHost(obr, action, data = {}) {
  const { self, gm, hosting } = await skillConnections(obr);
  if (self.role !== "GM" || !gm || !hosting) throw Error("An active GM host is required.");
  const id = crypto.randomUUID();
  const pair = await keys();
  const key = await publicKey(pair);
  const session = { parts: new Map() };
  return new Promise((resolve, reject) => {
    let finished = false;
    const finish = (error, result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      stop();
      if (error) reject(Error(error));
      else resolve(result);
    };
    const stop = obr.broadcast.onMessage(HOST_REQUEST, ({ connectionId, data: reply }) => {
      if (connectionId !== gm.connectionId || reply?.to !== self.connectionId || reply.id !== id) return;
      void (async () => {
        if (reply.kind === "offer" && !session.key && !session.opening) {
          session.opening = true;
          session.key = await secret(pair, reply.key);
          await transmit(obr, session.key, self.connectionId, id, gm.connectionId, "request",
            { action, data, term: hosting.term });
        } else if (reply.kind === "result" && session.key) {
          const value = await receiveFrame(obr, session, connectionId, reply);
          if (value) finish(value.error, value.result);
        }
      })().catch(error => finish(error.message || "The GM sync failed."));
    });
    const timeout = setTimeout(() => finish("The active GM didn’t respond. Check the current state before retrying."), SESSION_MS);
    void send(obr, self.connectionId, { kind: "hello", id, to: gm.connectionId, key })
      .catch(error => finish(error.message || "The GM request could not be sent."));
  });
}

export function receiveHostRequests(obr, run) {
  const sessions = new Map();
  let queue = Promise.resolve();
  async function receive({ connectionId, data }) {
    if (!validId(data?.id) || !["hello", "request"].includes(data.kind)) return;
    const key = connectionId + "/" + data.id;
    if (data.kind === "hello") {
      const { self, gm, hosting, players } = await skillConnections(obr);
      if (data.to !== self.connectionId || gm?.connectionId !== self.connectionId || !hosting ||
          !players.some(p => p.connectionId === connectionId && p.role === "GM") || sessions.has(key) || sessions.size >= 24) return;
      const pair = await keys();
      if (sessions.has(key)) return;
      const session = { parts: new Map(), self: self.connectionId, term: hosting.term };
      sessions.set(key, session);
      session.expiry = setTimeout(() => sessions.delete(key), SESSION_MS);
      try {
        session.key = await secret(pair, data.key);
        await send(obr, self.connectionId, { kind: "offer", id: data.id, to: connectionId, key: await publicKey(pair) });
      } catch {
        clearTimeout(session.expiry);
        sessions.delete(key);
      }
      return;
    }
    const session = sessions.get(key);
    if (!session?.key || data.to !== session.self || session.complete) return;
    const request = await receiveFrame(obr, session, connectionId, data);
    if (!request) return;
    queue = queue.then(async () => {
      let reply;
      try {
        const current = await skillConnections(obr);
        const actor = current.players.find(p => p.connectionId === connectionId && p.role === "GM");
        if (!actor || current.self.connectionId !== current.gm?.connectionId ||
            current.hosting?.term !== session.term || request.term !== session.term) throw Error("The active host changed. Try again.");
        reply = { result: await run(current, actor, request.action, request.data) };
      } catch (error) { reply = { error: error.message || "The GM action failed." }; }
      try {
        await transmit(obr, session.key, session.self, data.id, connectionId, "result", reply);
      } catch (error) {
        if (reply.result) await transmit(obr, session.key, session.self, data.id, connectionId, "result", { error: error.message });
      }
    }).catch(console.error);
  }
  const stop = obr.broadcast.onMessage(HOST_REQUEST, (message) => void receive(message).catch(console.error));
  return () => {
    stop();
    for (const session of sessions.values()) clearTimeout(session.expiry);
    sessions.clear();
  };
}

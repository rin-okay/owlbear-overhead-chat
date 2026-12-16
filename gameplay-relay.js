import { cloudConfig, cloudCredential, cloudKey, workerUrl } from "./cloud-backup.js?v=4.8.15";
import { GAMEPLAY } from "./gameplay-format.js?v=4.8.15";
import { gameplayStatus } from "./gameplay.js?v=4.8.15";
import { GENERAL_CHAT_ROOM } from "./rules.js?v=4.8.15";

async function relayRequest(url, room, path, token, body, method = "POST") {
  const response = await fetch(workerUrl(url) + "/relay/v1/" + encodeURIComponent(room) + "/" + path, {
    method, credentials: "omit", redirect: "error",
    headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    const error = Error(result.error || "The Discord relay Worker could not process this request.");
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export async function configureGameplayRelay(obr, { enabled, webhook }) {
  const metadata = await obr.room.getMetadata();
  const config = cloudConfig(metadata);
  const credential = cloudCredential(obr, config);
  if (!credential) throw Error("Connect this browser to the Cloudflare Worker in Data first.");
  const result = await relayRequest(config.url, obr.room.id, "configure", credential, { enabled, webhook }, "PUT");
  return enabled ? { url: config.url, token: result.token } : undefined;
}

export function setupGameplayRelay(obr, activity) {
  let target;
  let timer;
  let ongoing;
  function refresh() {
    const status = activity.read();
    const relay = status?.metadata?.[GAMEPLAY]?.relay;
    const config = relay && cloudConfig(status.metadata);
    const token = config && cloudCredential(obr, config);
    const key = token && status.gm?.connectionId === status.self.connectionId
      ? JSON.stringify([status.hosting?.term, relay.token, config.url, token]) : undefined;
    if (target?.key === key) return;
    clearInterval(timer);
    target = key ? { key, url: config.url, token } : undefined;
    if (!target) return;
    const current = target;
    const pulse = () => {
      const latest = activity.read();
      if (!latest?.gm || latest.gm.connectionId !== latest.self.connectionId) {
        refresh();
        return;
      }
      if (target !== current || ongoing === current) return;
      ongoing = current;
      void relayRequest(current.url, obr.room.id, "live", current.token, {})
        .catch(error => console.warn("Couldn’t update the Discord relay status", error))
        .finally(() => { if (ongoing === current) ongoing = undefined; });
    };
    timer = setInterval(pulse, 15_000);
    pulse();
  }
  const stop = activity.subscribe(refresh);
  const credentialKey = cloudKey(obr, "credentials");
  function storage(event) {
    if (event.key === credentialKey || event.key === null) refresh();
  }
  window.addEventListener("storage", storage);
  window.addEventListener("pagehide", () => {
    clearInterval(timer);
    target = undefined;
    stop();
    window.removeEventListener("storage", storage);
  }, { once: true });
}

export function createGameplayRelay(obr, activity) {
  let pending = 0;
  let work = Promise.resolve();
  return (entry, report) => {
    const id = entry.id?.match(/(?:^|:)([a-f0-9-]{36})$/i)?.[1];
    if (!id || entry.roomId !== GENERAL_CHAT_ROOM || pending >= 60) return;
    const current = activity.read();
    if (current && (current.gm || !current.metadata[GAMEPLAY]?.relay)) return;
    pending++;
    work = work.then(async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        await activity.ready;
        const room = activity.read();
        if (!room || room.gm || !room.metadata[GAMEPLAY]?.relay) return;
        const status = await gameplayStatus(room);
        const relay = status.state?.relay;
        if (!relay || status.gm || status.gameHost?.connectionId !== status.self.connectionId) return;
        try {
          await relayRequest(relay.url, obr.room.id, "message", relay.token, {
            id, tab: entry.roomId, name: entry.name, text: entry.text, receivedAt: entry.receivedAt,
          });
          return;
        } catch (error) {
          if (error.status !== 425 || attempt) throw error;
          await new Promise(resolve => setTimeout(resolve, 20_000));
        }
      }
    }).catch(error => report(error.message)).finally(() => pending--);
  };
}

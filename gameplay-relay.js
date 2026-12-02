import { cloudConfig, cloudCredential, workerUrl } from "./cloud-backup.js?v=3.6.27";
import { GAMEPLAY } from "./gameplay-format.js?v=3.6.8";
import { gameplayConnections } from "./gameplay.js?v=3.6.27";
import { GENERAL_CHAT_ROOM } from "./rules.js?v=3.6.25";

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

export function setupGameplayRelay(obr) {
  let ongoing = false;
  async function heartbeat() {
    if (ongoing) return;
    ongoing = true;
    try {
      const status = await gameplayConnections(obr);
      if (status.gm?.connectionId !== status.self.connectionId || !status.metadata?.[GAMEPLAY]?.relay) return;
      const config = cloudConfig(status.metadata);
      const token = cloudCredential(obr, config);
      if (token) await relayRequest(config.url, obr.room.id, "live", token, {});
    } catch (error) { console.warn("Couldn’t update the Discord relay status", error); }
    finally { ongoing = false; }
  }
  const pulse = () => void heartbeat();
  let hosting;
  const unsubscribers = [
    obr.room.onMetadataChange(metadata => {
      const current = metadata["chat.overhead.hosting.v1"]?.term + "/" + metadata[GAMEPLAY]?.relay?.token;
      if (current !== hosting) { hosting = current; pulse(); }
    }),
    obr.party.onChange(pulse),
  ];
  const timer = setInterval(pulse, 10_000);
  window.addEventListener("pagehide", () => {
    clearInterval(timer);
    unsubscribers.forEach(stop => stop?.());
  }, { once: true });
  pulse();
}

export function createGameplayRelay(obr) {
  let pending = 0;
  let work = Promise.resolve();
  return (entry, report) => {
    const id = entry.id?.match(/(?:^|:)([a-f0-9-]{36})$/i)?.[1];
    if (!id || entry.roomId !== GENERAL_CHAT_ROOM || pending >= 60) return;
    pending++;
    work = work.then(async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const status = await gameplayConnections(obr);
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

import { discordSettings } from "./discord.js?v=4.7.26";
import { GAMEPLAY } from "./gameplay-format.js?v=4.7.26";
import { gameplayConnections, publishGameplay } from "./gameplay.js?v=4.7.26";
import { configureGameplayRelay } from "./gameplay-relay.js?v=4.7.26";

export function setupGameplayPanel(obr, byId) {
  const form = byId("player-hosting-form");
  const gameplay = byId("player-hosting-enabled");
  const relay = byId("player-hosting-discord");
  const save = byId("player-hosting-save");
  const status = byId("player-hosting-status");
  let saving = false;
  let dirty = false;
  let notices;
  let renderVersion = 0;
  async function render() {
    const version = ++renderVersion;
    const authority = await gameplayConnections(obr);
    if (version !== renderVersion) return;
    const settings = authority.metadata?.[GAMEPLAY];
    const editing = authority.gm?.connectionId === authority.self.connectionId;
    if (!dirty) {
      gameplay.checked = settings?.enabled === true;
      relay.checked = Boolean(settings?.relay);
    }
    gameplay.disabled = !editing || saving;
    relay.disabled = gameplay.disabled || !gameplay.checked;
    save.disabled = !editing || saving;
    status.textContent = notices ?? (settings?.enabled
      ? authority.gm ? "Automatic player hosting is ready when the GM disconnects."
        : authority.gameHost ? "Gameplay host: " + (authority.gameHost.name || "connected player") + "."
          : "Waiting for a player running the updated extension."
      : "Automatic player hosting is off.");
  }
  const refresh = () => void render().catch(console.error);
  gameplay.addEventListener("change", () => {
    if (!gameplay.checked) relay.checked = false;
    dirty = true;
    notices = undefined;
    refresh();
  });
  relay.addEventListener("change", () => { dirty = true; notices = undefined; });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (saving) return;
    saving = true;
    notices = undefined;
    refresh();
    void (async () => {
      const authority = await gameplayConnections(obr);
      if (authority.gm?.connectionId !== authority.self.connectionId) throw Error("Only the active GM can save hosting settings.");
      const previous = authority.metadata?.[GAMEPLAY];
      const enabled = gameplay.checked;
      let connection;
      if (enabled && relay.checked) {
        const { url: webhook } = discordSettings();
        if (!webhook) throw Error("Save the webhook under Discord mirroring in this Host tab first.");
        connection = await configureGameplayRelay(obr, { enabled: true, webhook });
      }
      await publishGameplay(obr, { enabled, relay: connection });
      notices = "Host settings saved.";
      dirty = false;
      if (!connection && previous?.relay) {
        await configureGameplayRelay(obr, { enabled: false }).catch(() => {
          notices = "The room relay is off. Reconnect the backup Worker in Data to revoke its previous relay key.";
        });
      }
    })().catch(error => { notices = error.message; }).finally(() => {
      saving = false;
      refresh();
    });
  });
  obr.room.onMetadataChange(refresh);
  obr.party.onChange(refresh);
  refresh();
}

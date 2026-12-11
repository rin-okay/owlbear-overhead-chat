import OBR from "./obr.js";
import { ARRIVAL, AVATAR, CONFIG, MODAL, RESULT, avatarTokenId, character, defaults, httpsOrigin, linkKey, point, smokeFields, workerOrigin } from "./model.mjs?v=0.1.12";
import { CLAIM_KEY, CLAIM_KEY_REQUEST, PRIVATE_CLAIM, encryptClaim } from "./claim-privacy.mjs";
import { setupLinkManager } from "./links-panel.js?v=0.1.12";
import { linkedToken } from "./links.mjs?v=0.1.12";

const el = (id) => document.getElementById(id);
const status = (message) => { el("status").textContent = message; };
const welcome = new URLSearchParams(location.search).has("welcome");
const setVisible = (id, show) => { el(id).hidden = !show; };
function readableError(error) { status(error.message || "Something went wrong. Try again."); }
function listen(id, action) {
  el(id).addEventListener("click", () => Promise.resolve().then(action).catch(readableError));
}
async function selectedItem() {
  const ids = await OBR.player.getSelection();
  if (ids?.length !== 1) throw Error("Select exactly one item on the map first.");
  const [item] = await OBR.scene.items.getItems(ids);
  if (!item) throw Error("The selected item is unavailable.");
  return item;
}

async function setupGM() {
  let cfg;
  let generation = 0;
  let managingLinks = false;
  const manager = setupLinkManager(OBR);
  setVisible("gm-views", true);
  function showView(links) {
    if (managingLinks === links) return;
    managingLinks = links;
    el("show-gm-links").setAttribute("aria-pressed", String(links));
    el("show-gm-scene").setAttribute("aria-pressed", String(!links));
    setVisible("status", !links);
    setVisible("gm", !links && Boolean(cfg));
    setVisible("check-scene", !links && !cfg);
    if (links) manager.open();
    else manager.close();
  }
  listen("show-gm-scene", () => showView(false));
  listen("show-gm-links", async () => {
    if (await OBR.player.getRole() !== "GM") throw Error("Only the GM can manage player links.");
    showView(true);
  });
  const select = el("vision");
  function render() {
    el("spawn-status").textContent = point(cfg.spawn)
      ? "Spawn point: " + Math.round(cfg.spawn.x) + ", " + Math.round(cfg.spawn.y)
      : "Select an item at the desired spawn point, then use the button.";
    el("template-status").textContent = cfg.templateId ? "Vision template selected." : "Select a character with Smoke & Spectre vision already enabled.";
    setVisible("smoke-options", select.value === "smoke-template");
    setVisible("native-options", select.value === "native");
  }
  function checkScene(expected) {
    if (!expected || expected !== cfg) throw Error("The scene changed. Try again once its settings load.");
  }
  select.addEventListener("change", render);
  listen("set-spawn", async () => {
    const current = cfg;
    const item = await selectedItem();
    checkScene(current);
    if (!point(item.position)) throw Error("The selected item has no usable position.");
    current.spawn = {x:item.position.x, y:item.position.y};
    render();
  });
  listen("set-template", async () => {
    const current = cfg;
    const item = await selectedItem();
    checkScene(current);
    if (!character(item) || !Object.keys(smokeFields(item)).length) {
      throw Error("No recognized Smoke & Spectre metadata was found on that character. Check its vision settings or choose the GM enable option.");
    }
    current.templateId = item.id;
    render();
  });
  listen("save", async () => {
    const current = cfg;
    if (await OBR.player.getRole() !== "GM") throw Error("Only the GM can edit these settings.");
    checkScene(current);
    const worker = el("worker").value.trim();
    const settings = {
      ...current, enabled:el("enabled").checked, worker:httpsOrigin(worker),
      vision:select.value, radius:Number(el("radius").value),
    };
    if (settings.enabled && !point(settings.spawn)) throw Error("Set the scene’s spawn point first.");
    if ((worker && !settings.worker) || (settings.enabled && !workerOrigin(settings, location.origin))) {
      throw Error("Enter the deployed Cloudflare Worker’s HTTPS address, without a path.");
    }
    if (settings.enabled && settings.vision === "smoke-template" && !settings.templateId) throw Error("Select a vision template first.");
    if (settings.vision === "native" && (!Number.isInteger(settings.radius) || settings.radius < 1 || settings.radius > 100)) {
      throw Error("Set a whole-number radius from 1 to 100.");
    }
    const permissions = await OBR.room.getPermissions();
    checkScene(current);
    await OBR.scene.setMetadata({[CONFIG]:settings});
    if (current !== cfg) return;
    status(settings.enabled && !permissions.includes("CHARACTER_UPDATE")
      ? "Saved. Enable Character Update in Owlbear’s player permissions so players can move their tokens."
      : "Scene settings saved.");
  });
  listen("migrate-portraits", async () => {
    const current = cfg;
    if (await OBR.player.getRole() !== "GM") throw Error("Only the GM can update avatar links.");
    const worker = workerOrigin(current, location.origin);
    if (!worker) throw Error("Save the Worker address for this scene first.");
    checkScene(current);
    const button = el("migrate-portraits");
    button.disabled = true;
    status("Updating legacy avatar links…");
    let updated = 0;
    let failed = 0;
    try {
      const items = await OBR.scene.items.getItems();
      for (const item of items) {
        if (!character(item) || !item.metadata?.[ARRIVAL] ||
            !item.image?.url?.startsWith(worker + "/token/v1/")) continue;
        checkScene(current);
        const previous = item.image.url;
        let portrait;
        try {
          const response = await fetch(new URL("/token/migrate", worker), {
            method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify({url:previous}), signal:AbortSignal.timeout(10000),
          });
          if (!response.ok) throw Error("Migration failed.");
          portrait = new URL((await response.json()).tokenImage);
          if (portrait.origin !== worker || !portrait.pathname.startsWith("/token/v2/")) throw Error("Invalid avatar link.");
        } catch {
          failed++;
          continue;
        }
        checkScene(current);
        await OBR.scene.items.updateItems([item.id], ([saved]) => {
          if (current === cfg && saved?.metadata?.[ARRIVAL] && saved.image?.url === previous) {
            saved.image.url = portrait.href;
            updated++;
          }
        });
      }
      checkScene(current);
      status("Updated " + updated + " legacy avatar links." + (failed ? " Couldn’t update " + failed + "." : ""));
    } finally {
      button.disabled = false;
    }
  });
  async function loadScene(ready) {
    const request = ++generation;
    cfg = undefined;
    setVisible("gm", false);
    setVisible("check-scene", false);
    status("Waiting for Owlbear to finish opening the scene…");
    try {
      const available = ready ?? await OBR.scene.isReady();
      if (request !== generation) return;
      if (!available) {
        status("Open a scene to configure Discord Arrivals.");
        return;
      }
      const metadata = await OBR.scene.getMetadata();
      if (request !== generation) return;
      cfg = {...defaults, ...metadata[CONFIG]};
      el("enabled").checked = cfg.enabled;
      el("worker").value = cfg.worker ?? "";
      select.value = cfg.vision;
      el("radius").value = cfg.radius;
      render();
      setVisible("gm", !managingLinks);
      status("");
    } catch (error) {
      if (request === generation) readableError(error);
    } finally {
      if (request === generation && !cfg && !managingLinks) setVisible("check-scene", true);
    }
  }
  listen("check-scene", () => loadScene());
  OBR.scene.onReadyChange((ready) => { void loadScene(ready); });
  await loadScene();
}

async function focusToken(tokenId) {
  const [bounds, dpi, viewportWidth, viewportHeight] = await Promise.all([
    OBR.scene.items.getItemBounds([tokenId]),
    OBR.scene.grid.getDpi(),
    OBR.viewport.getWidth(),
    OBR.viewport.getHeight(),
  ]);
  const minimumSpan = 10 * dpi;
  const maxArrivalZoom = 0.75;
  const width = Math.max(bounds.width, minimumSpan, viewportWidth / maxArrivalZoom);
  const height = Math.max(bounds.height, minimumSpan, viewportHeight / maxArrivalZoom);
  const { x, y } = bounds.center;
  await OBR.viewport.animateToBounds({
    center: bounds.center, width, height,
    min: { x: x - width / 2, y: y - height / 2 },
    max: { x: x + width / 2, y: y + height / 2 },
  });
}

async function continueToTutorial(tokenId, connection) {
  const requestId = crypto.randomUUID();
  let unsubscribe;
  let timeout;
  const opened = new Promise((resolve) => {
    unsubscribe = OBR.broadcast.onMessage("chat.overhead.arrival-guide.opened.v1", ({connectionId, data}) => {
      if (connectionId === connection && data?.requestId === requestId) resolve(true);
    });
    timeout = setTimeout(() => resolve(false), 10_000);
  });
  const button = el("continue-to-tutorial");
  button.disabled = true;
  try {
    await OBR.broadcast.sendMessage("chat.overhead.arrival-guide.v1", {tokenId, requestId}, {destination:"LOCAL"});
    if (!await opened) throw Error("Overhead Chat didn’t confirm it opened. Check that it’s enabled, then try Continue again.");
    if (welcome) await OBR.modal.close(MODAL);
    else await OBR.action.close();
  } finally {
    clearTimeout(timeout);
    unsubscribe();
    button.disabled = false;
  }
}

async function setupPlayer() {
  const [metadata, room, connection] = await Promise.all([
    OBR.scene.getMetadata(), OBR.room.getMetadata(), OBR.player.getConnectionId(),
  ]);
  if (!metadata[CONFIG]?.enabled) { status("The GM hasn’t enabled Discord Arrivals in this scene."); return false; }
  const player = OBR.player.id;
  const linked = room[linkKey(player)];
  const existing = linkedToken(linked ? await OBR.scene.items.getItems([linked.tokenId]) : [], linked, player);
  async function findCurrentLink() {
    const link = (await OBR.room.getMetadata())[linkKey(player)];
    const token = linkedToken(link ? await OBR.scene.items.getItems([link.tokenId]) : [], link, player);
    if (!token) throw Error("Your linked token isn’t in this scene. Ask the GM to check Player Links.");
    await focusToken(token.id);
  }
  if (existing) {
    if (!(await OBR.player.getMetadata())[AVATAR]?.tokenId) await OBR.player.setMetadata({[AVATAR]:{tokenId:existing.id}});
    listen("find-token", findCurrentLink);
    setVisible("find-token", true);
    status("Discord is linked and your token is in this scene.");
    return true;
  }
  if (linked?.profile && linked.tokenId !== await avatarTokenId(OBR.room.id, linked.profile)) {
    status("Your GM-linked token isn’t available in this scene. Ask the GM to check Player Links.");
    return false;
  }
  const worker = workerOrigin(metadata[CONFIG], location.origin);
  if (!worker) { status("Ask the GM to set the Cloudflare Worker address in Discord Arrivals."); return false; }
  const start = new URL("/oauth/start", worker);
  start.search = new URLSearchParams({room:OBR.room.id, player, connection}).toString();
  const connect = el("connect");
  let popup;
  let claim;
  let retry;
  function clearClaim() {
    clearInterval(retry);
    claim = undefined;
    connect.textContent = "connect discord";
  }
  async function submit(ticket) {
    if (typeof ticket !== "string" || !/^[\w-]{1,4000}\.[\w-]{43}$/.test(ticket)) throw Error("Paste the full sign-in code.");
    if (claim?.ticket === ticket) return;
    clearClaim();
    claim = {ticket, request:crypto.randomUUID(), started:Date.now()};
    connect.textContent = "restart discord sign-in";
    retry = setInterval(send, 5500);
    await send();
  }
  async function send() {
    if (!claim) return;
    if (Date.now() - claim.started > 120000) {
      clearClaim();
      status("The GM hasn’t responded. Keep the GM in this room with the scene open, then connect Discord again or re-submit your code.");
      return;
    }
    const request = claim;
    try {
      await OBR.broadcast.sendMessage(CLAIM_KEY_REQUEST, {request:request.request});
      if (claim === request) status("Discord connected. Waiting for the GM to place your token…");
    } catch {
      if (claim === request) status("Owlbear is reconnecting. Retrying…");
    }
  }
  const unsubscribeKey = OBR.broadcast.onMessage(CLAIM_KEY, async ({connectionId, data}) => {
    const request = claim;
    if (!request || data?.connection !== connection || data.request !== request.request || request.sending) return;
    request.sending = true;
    try {
      const party = await OBR.party.getPlayers();
      if (claim !== request || !party.some((entry) => entry.connectionId === connectionId && entry.role === "GM") ||
          party.some((entry) => entry.connectionId === request.gm && entry.role === "GM" && entry.connectionId !== connectionId)) return;
      if (request.key !== data.key?.n || request.gm !== connectionId) {
        request.envelope = await encryptClaim(request.ticket, data.key);
        request.key = data.key.n;
        request.gm = connectionId;
      }
      if (claim !== request) return;
      await OBR.broadcast.sendMessage(PRIVATE_CLAIM, {gm:connectionId, request:request.request, envelope:request.envelope});
    } catch {
      if (claim === request) status("Couldn’t send the private sign-in code. Retrying…");
    } finally {
      request.sending = false;
    }
  });
  const unsubscribe = OBR.broadcast.onMessage(RESULT, async ({connectionId, data}) => {
    try {
      if (!claim || connectionId !== claim.gm || data?.connection !== connection || data.request !== claim.request) return;
      const [party, items] = await Promise.all([
        OBR.party.getPlayers(), typeof data.tokenId === "string" ? OBR.scene.items.getItems([data.tokenId]) : [],
      ]);
      if (!claim || data.request !== claim.request ||
          !party.some((entry) => entry.connectionId === connectionId && entry.role === "GM")) return;
      if (data.error) {
        clearClaim();
        status(String(data.error).slice(0,240));
        return;
      }
      const [token] = items;
      if (!character(token) || token.createdUserId !== player) return;
      clearClaim();
      await OBR.player.setMetadata({[AVATAR]:{tokenId:token.id}});
      connect.disabled = true;
      el("paste-details").hidden = true;
      status(data.needsVision ? "Your token is ready. The GM can enable Smoke & Spectre vision on it." : "Your token is ready.");
      if (token.metadata?.[ARRIVAL]) {
        listen("continue-to-tutorial", () => continueToTutorial(token.id, connection));
        setVisible("continue-to-tutorial", true);
      }
      listen("find-token", findCurrentLink);
      setVisible("find-token", true);
      try {
        await focusToken(token.id);
      } catch {
        // The token stays ready if this client cannot move the camera.
      }
    } catch (error) {
      readableError(error);
    }
  });
  connect.addEventListener("click", () => {
    clearClaim();
    el("code").value = "";
    document.querySelector("#oauth-link")?.remove();
    popup = window.open(start.href, "_blank");
    if (!popup) {
      const link = document.createElement("a");
      link.id = "oauth-link";
      link.href = start.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "open discord in a new tab";
      el("player").append(link);
      status("Open the link, then copy the sign-in code back here.");
    } else {
      status("Finish signing in on Discord.");
    }
  });
  window.addEventListener("message", (event) => {
    if (event.origin !== worker || !popup || event.source !== popup ||
        event.data?.type !== "discord-arrivals/oauth") return;
    el("code").value = event.data.ticket;
    void submit(event.data.ticket).catch(readableError);
  });
  el("paste").addEventListener("submit", (event) => {
    event.preventDefault();
    void submit(el("code").value.trim()).catch(readableError);
  });
  listen("skip", async () => {
    clearClaim();
    popup = undefined;
    await OBR.modal.close(MODAL);
  });
  window.addEventListener("pagehide", () => { clearClaim(); unsubscribe(); unsubscribeKey(); }, {once:true});
  connect.disabled = false;
  setVisible("skip", welcome);
  setVisible("player", true);
  status(linked ? "Your linked token isn’t available in this scene. Connect Discord to recover it." : "");
  return true;
}

async function waitForPlayerScene() {
  let started = false;
  let checking = false;
  let readyEvent = false;
  const start = async () => {
    if (started || checking) return;
    checking = true;
    setVisible("check-scene", false);
    try {
      if (await OBR.scene.isReady() || readyEvent) {
        started = await setupPlayer();
        if (started) unsubscribe();
      } else {
        status("Waiting for the GM to open a scene in this room…");
      }
    } catch (error) {
      readableError(error);
    } finally {
      checking = false;
      if (!started) setVisible("check-scene", true);
    }
  };
  const unsubscribe = OBR.scene.onReadyChange((ready) => {
    readyEvent = ready;
    if (ready) void start().catch(readableError);
  });
  window.addEventListener("pagehide", () => { if (!started) unsubscribe(); }, {once:true});
  listen("check-scene", start);
  await start();
}

OBR.onReady(async () => {
  try {
    if (await OBR.player.getRole() === "GM") await setupGM();
    else await waitForPlayerScene();
  } catch (error) {
    readableError(error);
  }
});

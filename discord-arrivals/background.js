import OBR, { buildImage, buildLight } from "./obr.js";
import { ARRIVAL, CONFIG, MODAL, RESULT, avatarTokenId, linkKey, workerOrigin } from "./model.mjs?v=0.1.12";
import { planToken } from "./provision.mjs?v=0.1.12";
import { CLAIM_KEY, CLAIM_KEY_REQUEST, PRIVATE_CLAIM, decryptClaim, makeClaimKey } from "./claim-privacy.mjs";
import { canLinkToken, linkedToken, sameLink, savedLinks } from "./links.mjs?v=0.1.12";

let offered = false;
let sceneEpoch = 0;
let pending = Promise.resolve();
let light;
let config;
let link;
let tokenState;
let watchedTokenId;
let roomVersion = 0;
let sceneVersion = 0;
let readyVersion = 0;
let ready = false;
let viewRole;
let viewDirty = false;
let viewRunning = false;
let claimKey;
const inProgress = new Set();
const requestId = (value) => typeof value === "string" && /^[a-f\d-]{36}$/i.test(value);

const report = (error) => console.warn("Discord Arrivals:", error);
const sameScene = (epoch) => epoch === sceneEpoch;

async function offer(epoch, token) {
  if (offered || !config?.enabled || linkedToken(token ? [token] : [], link, OBR.player.id)) return;
  if (!sameScene(epoch) || viewDirty) return;
  offered = true;
  try {
    await OBR.modal.open({id:MODAL, url:new URL("./panel.html?v=0.1.12&welcome=1", import.meta.url).href, width:350, height:370});
  } catch (error) {
    offered = false;
    throw error;
  }
}

async function answer(connection, request, response) {
  await OBR.broadcast.sendMessage(RESULT, {connection, request, ...response});
}

async function provision({connectionId, data}, epoch) {
  if (!sameScene(epoch) || await OBR.player.getRole() !== "GM") return;
  if (!requestId(data?.request) ||
      typeof data.ticket !== "string" || data.ticket.length > 4096) return;
  const players = await OBR.party.getPlayers();
  const player = players.find((entry) => entry.connectionId === connectionId && entry.role === "PLAYER");
  if (!player) return;
  try {
    if (!await OBR.scene.isReady()) throw Error("Waiting for the GM to open a scene.");
    const configBefore = (await OBR.scene.getMetadata())[CONFIG];
    const worker = workerOrigin(configBefore, location.origin);
    if (!sameScene(epoch)) return;
    if (!configBefore?.enabled || !worker) throw Error("The GM needs to enable Discord Arrivals and save a Worker address in this scene.");
    const verification = await fetch(new URL("/oauth/verify", worker), {
      method:"POST", headers:{"Content-Type":"application/json"}, signal:AbortSignal.timeout(10000),
      body:JSON.stringify({ticket:data.ticket, room:OBR.room.id, player:player.id, connection:connectionId}),
    });
    if (!verification.ok) throw Error(verification.status === 403
      ? "This sign-in code expired or belongs to another connection. Connect Discord again."
      : "The Discord sign-in service is temporarily unavailable.");
    const profile = await verification.json();
    const key = linkKey(player.id);
    const original = await avatarTokenId(OBR.room.id, profile.profile);
    const readItems = (settings, selected) => OBR.scene.items.getItems(
      [...new Set([original, selected?.tokenId, settings?.templateId].filter(Boolean))]);
    const [snapshot, currentScene] = await Promise.all([OBR.room.getMetadata(), OBR.scene.getMetadata()]);
    if (!sameScene(epoch)) return;
    const settings = currentScene[CONFIG];
    const prior = snapshot[key];
    let portrait;
    // Fetch outside the write queue so another player's slow CDN response cannot block placement.
    if (settings?.enabled && (!prior || prior.profile === profile.profile) && (!prior || prior.tokenId === original)) {
      const items = await readItems(settings, prior);
      if (!sameScene(epoch)) return;
      if (!items.some(item => item.id === original)) {
        portrait = new URL(profile.tokenImage);
        if (portrait.origin !== worker || !portrait.pathname.startsWith("/token/v2/")) {
          throw Error("The Discord sign-in service needs its privacy update.");
        }
        const image = await fetch(portrait.href, { signal: AbortSignal.timeout(10000) });
        void image.body?.cancel().catch(report);
        if (!image.ok || image.headers.get("Content-Type") !== "image/png") {
          throw Error("The Discord portrait could not be framed. Try connecting again.");
        }
      }
    }
    if (!sameScene(epoch)) return;
    const commit = pending.then(async () => {
      if (!sameScene(epoch)) return;
      const [meta, room, party, role, permissions] = await Promise.all([
        OBR.scene.getMetadata(), OBR.room.getMetadata(), OBR.party.getPlayers(),
        OBR.player.getRole(), OBR.room.getPermissions(),
      ]);
      if (role !== "GM" || !sameScene(epoch) ||
          !party.some(entry => entry.id === player.id && entry.connectionId === connectionId && entry.role === "PLAYER")) return;
      if (!permissions.includes("CHARACTER_UPDATE")) throw Error("The GM needs to enable Character Update in Owlbear’s player permissions.");
      const config = meta[CONFIG];
      if (!config?.enabled || workerOrigin(config, location.origin) !== worker) {
        throw Error("Discord Arrivals settings changed. Open the panel and try again.");
      }
      const previous = room[key];
      if (!sameLink(previous, prior)) throw Error("The GM updated your player link. Reopen Discord Arrivals and try again.");
      if (savedLinks(room).some(entry => entry.playerId !== player.id && entry.link.profile === profile.profile)) {
        throw Error("This Discord profile is already linked to another player. Ask the GM to check Player Links.");
      }
      const items = await readItems(config, previous);
      if (!sameScene(epoch)) return;
      const plan = await planToken({room:OBR.room.id, player:player.id, profile, config, items, party, link:previous});
      if (!sameScene(epoch)) return;
      if (!plan.existing) {
        if (!portrait) throw Error("The linked token changed. Reopen Discord Arrivals and try again.");
        const item = buildImage({url:portrait.href, mime:"image/png", width:256, height:256},
          {dpi:256, offset:{x:128, y:128}})
          .id(plan.id).name(profile.name).layer("CHARACTER").position(config.spawn)
          .createdUserId(player.id).metadata(plan.metadata).build();
        await OBR.scene.items.addItems([item]);
      }
      if (!sameScene(epoch)) return;
      const [current] = await OBR.scene.items.getItems([plan.id]);
      if (plan.managed ? !canLinkToken(current, player.id, profile.profile) : current?.metadata?.[ARRIVAL]?.profile !== profile.profile) {
        throw Error("The linked token changed. Ask the GM to check the player link.");
      }
      if (!plan.managed && current.createdUserId !== player.id) {
        await OBR.scene.items.updateItems([plan.id], ([item]) => {
          if (sameScene(epoch) && item?.metadata?.[ARRIVAL]?.profile === profile.profile) item.createdUserId = player.id;
        });
        if (!sameScene(epoch)) return;
        const [saved] = await OBR.scene.items.getItems([plan.id]);
        if (saved?.createdUserId !== player.id) throw Error("The token is placed. The GM needs to assign its owner in Owlbear, then retry.");
      }
      const [latest, latestRole] = await Promise.all([OBR.room.getMetadata(), OBR.player.getRole()]);
      if (!sameScene(epoch) || latestRole !== "GM") return;
      if (!sameLink(latest[key], previous)) throw Error("The GM updated your player link. Reopen Discord Arrivals and try again.");
      const next = {profile:profile.profile, tokenId:plan.id};
      if (!sameLink(previous, next)) await OBR.room.setMetadata({[key]:next});
      return {tokenId:plan.id, needsVision:plan.needsVision, created:!plan.existing};
    });
    pending = commit.catch(() => {});
    const result = await commit;
    if (!result || !sameScene(epoch)) return;
    await answer(connectionId, data.request, result);
    if (result.needsVision && result.created) {
      await OBR.notification.show("Discord Arrivals: use Enable Vision on " + profile.name + " to apply the Smoke & Spectre scene defaults.");
    }
  } catch (error) {
    if (sameScene(epoch)) await answer(connectionId, data.request, {error:String(error.message).slice(0,240)});
  }
}

function watchRoom(metadata) {
  const next = metadata[linkKey(OBR.player.id)];
  if (sameLink(link, next)) return;
  link = next;
  queueView();
}

function watchConfig(metadata) {
  const next = metadata[CONFIG];
  if (config?.enabled === next?.enabled && config?.vision === next?.vision && config?.radius === next?.radius) return;
  config = next;
  queueView();
}

function viewTokenState(token) {
  return canLinkToken(token, OBR.player.id, link?.profile) ? (token.visible ? "visible" : "hidden") : "missing";
}

function watchItems(items) {
  if (!watchedTokenId || !ready) return;
  const next = viewTokenState(items.find(item => item.id === watchedTokenId));
  if (tokenState === next) return;
  tokenState = next;
  queueView();
}

function queueView() {
  viewDirty = true;
  if (ready && !viewRunning) void reconcileView();
}

async function reconcileView() {
  viewRunning = true;
  try {
    while (viewDirty && ready) {
      viewDirty = false;
      const epoch = sceneEpoch;
      const role = viewRole ?? await OBR.player.getRole();
      if (!sameScene(epoch) || viewDirty) continue;
      const isPlayer = role === "PLAYER" && config?.enabled;
      watchedTokenId = isPlayer && (!offered || config.vision === "native") ? link?.tokenId : undefined;
      const [token] = watchedTokenId ? await OBR.scene.items.getItems([watchedTokenId]) : [];
      if (!sameScene(epoch) || viewDirty) continue;
      tokenState = viewTokenState(token);
      if (isPlayer) await offer(epoch, token);
      if (!sameScene(epoch) || viewDirty) continue;
      const key = isPlayer && config.vision === "native" && tokenState === "visible" ? token.id + ":" + config.radius : undefined;
      if (key === light?.key) continue;
      if (light) {
        await OBR.scene.local.deleteItems([light.id]);
        if (!sameScene(epoch)) continue;
        light = undefined;
      }
      if (!key || viewDirty) continue;
      const dpi = await OBR.scene.grid.getDpi();
      const radius = Number(config.radius);
      if (!sameScene(epoch) || viewDirty || !Number.isFinite(dpi) || dpi <= 0 ||
          !Number.isInteger(radius) || radius < 1 || radius > 100) continue;
      const item = buildLight().position(token.position).attachedTo(token.id).attenuationRadius(radius*dpi).build();
      await OBR.scene.local.addItems([item]);
      if (sameScene(epoch)) light = { id:item.id, key };
    }
  } catch (error) {
    report(error);
  } finally {
    viewRunning = false;
    if (viewDirty && ready) void reconcileView();
  }
}

async function loadScene(available) {
  const epoch = ++sceneEpoch;
  const version = sceneVersion;
  ready = false;
  config = light = watchedTokenId = tokenState = undefined;
  if (!available) return;
  const metadata = await OBR.scene.getMetadata();
  if (!sameScene(epoch)) return;
  if (version === sceneVersion) watchConfig(metadata);
  ready = true;
  queueView();
}

OBR.onReady(() => {
  OBR.broadcast.onMessage(CLAIM_KEY_REQUEST, async ({connectionId, data}) => {
    if (!requestId(data?.request)) return;
    try {
      if (!await OBR.scene.isReady() || await OBR.player.getRole() !== "GM" ||
          !(await OBR.party.getPlayers()).some((entry) => entry.connectionId === connectionId && entry.role === "PLAYER")) return;
      claimKey ??= makeClaimKey().catch((error) => { claimKey = undefined; throw error; });
      const {publicKey} = await claimKey;
      await OBR.broadcast.sendMessage(CLAIM_KEY, {connection:connectionId, request:data.request, key:publicKey});
    } catch (error) {
      report(error);
    }
  });
  OBR.broadcast.onMessage(PRIVATE_CLAIM, async ({connectionId, data}) => {
    if (!claimKey || !requestId(data?.request) || data.gm !== await OBR.player.getConnectionId() ||
        await OBR.player.getRole() !== "GM" ||
        !(await OBR.party.getPlayers()).some((entry) => entry.connectionId === connectionId && entry.role === "PLAYER")) return;
    const id = connectionId + ":" + data.request;
    if (inProgress.has(id)) return;
    inProgress.add(id);
    const epoch = sceneEpoch;
    try {
      const ticket = await decryptClaim(data.envelope, (await claimKey).privateKey);
      await provision({connectionId, data:{request:data.request, ticket}}, epoch);
    } catch {
      // Old keys and malformed envelopes carry no usable claim.
    } finally {
      inProgress.delete(id);
    }
  });
  OBR.scene.onReadyChange(available => {
    ++readyVersion;
    void loadScene(available).catch(report);
  });
  OBR.scene.onMetadataChange(metadata => {
    ++sceneVersion;
    watchConfig(metadata);
  });
  OBR.room.onMetadataChange(metadata => {
    ++roomVersion;
    watchRoom(metadata);
  });
  OBR.player.onChange(({role}) => {
    if (!role || role === viewRole) return;
    viewRole = role;
    queueView();
  });
  OBR.scene.items.onChange(watchItems);
  void OBR.room.getMetadata().then(metadata => { if (!roomVersion) watchRoom(metadata); }).catch(report);
  void OBR.scene.isReady().then(available => { if (!readyVersion) return loadScene(available); }).catch(report);
});

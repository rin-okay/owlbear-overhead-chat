import OBR, { buildImage, buildLight } from "./obr.js";
import { ARRIVAL, CONFIG, MODAL, RESULT, character, linkKey, workerOrigin } from "./model.mjs?v=0.1.11";
import { planToken } from "./provision.mjs?v=0.1.11";
import { CLAIM_KEY, CLAIM_KEY_REQUEST, PRIVATE_CLAIM, decryptClaim, makeClaimKey } from "./claim-privacy.mjs";
import { canLinkToken, linkedToken, sameLink } from "./links.mjs?v=0.1.11";

let offered = false;
let sceneEpoch = 0;
let pending = Promise.resolve();
let lightQueue = Promise.resolve();
let light;
let nativeTokenId;
let claimKey;
const inProgress = new Set();
const requestId = (value) => typeof value === "string" && /^[a-f\d-]{36}$/i.test(value);

const report = (error) => console.warn("Discord Arrivals:", error);
const sameScene = (epoch) => epoch === sceneEpoch;

async function offer() {
  const epoch = sceneEpoch;
  if (offered || !await OBR.scene.isReady() || await OBR.player.getRole() !== "PLAYER") return;
  const player = OBR.player.id;
  const [scene, room] = await Promise.all([OBR.scene.getMetadata(), OBR.room.getMetadata()]);
  if (!sameScene(epoch) || !scene[CONFIG]?.enabled) return;
  const link = room[linkKey(player)];
  if (link?.tokenId) {
    const [token] = await OBR.scene.items.getItems([link.tokenId]);
    if (linkedToken([token].filter(Boolean), link, player)) return;
  }
  if (offered || !sameScene(epoch)) return;
  offered = true;
  try {
    await OBR.modal.open({id:MODAL, url:new URL("./panel.html?v=0.1.11&welcome=1", import.meta.url).href, width:350, height:370});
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
    const [meta, items, room, party, role, permissions] = await Promise.all([
      OBR.scene.getMetadata(), OBR.scene.items.getItems(), OBR.room.getMetadata(), OBR.party.getPlayers(),
      OBR.player.getRole(), OBR.room.getPermissions(),
    ]);
    if (role !== "GM" || !sameScene(epoch) ||
        !party.some((entry) => entry.id === player.id && entry.connectionId === connectionId && entry.role === "PLAYER")) return;
    if (!permissions.includes("CHARACTER_UPDATE")) throw Error("The GM needs to enable Character Update in Owlbear’s player permissions.");
    const config = meta[CONFIG];
    if (workerOrigin(config, location.origin) !== worker) return;
    const key = linkKey(player.id);
    const previous = room[key];
    const plan = await planToken({room:OBR.room.id, player:player.id, profile, config, items, party, link:previous});
    if (!sameScene(epoch)) return;
    if (!plan.existing) {
      const portrait = new URL(profile.tokenImage);
      if (portrait.origin !== worker || !portrait.pathname.startsWith("/token/v2/")) {
        throw Error("The Discord sign-in service needs its privacy update.");
      }
      const image = await fetch(portrait.href,{signal:AbortSignal.timeout(10000)});
      if (!image.ok || image.headers.get("Content-Type") !== "image/png") {
        throw Error("The Discord portrait could not be framed. Try connecting again.");
      }
      await image.arrayBuffer();
      if (!sameScene(epoch)) return;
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
    }
    if (!sameScene(epoch)) return;
    const [saved] = await OBR.scene.items.getItems([plan.id]);
    if (saved?.createdUserId !== player.id) {
      throw Error("The token is placed. The GM needs to assign its owner in Owlbear, then retry.");
    }
    const [latest, latestRole] = await Promise.all([OBR.room.getMetadata(), OBR.player.getRole()]);
    if (!sameScene(epoch) || latestRole !== "GM") return;
    if (!sameLink(latest[key], previous)) throw Error("The GM updated your player link. Reopen Discord Arrivals and try again.");
    const next = {profile:profile.profile, tokenId:plan.id};
    if (!sameLink(previous, next)) await OBR.room.setMetadata({[key]:next});
    await answer(connectionId, data.request, { tokenId:plan.id, needsVision:plan.needsVision, created:!plan.existing });
    if (plan.needsVision && !plan.existing) {
      await OBR.notification.show("Discord Arrivals: use Enable Vision on " + profile.name + " to apply the Smoke & Spectre scene defaults.");
    }
  } catch (error) {
    if (sameScene(epoch)) await answer(connectionId, data.request, {error:String(error.message).slice(0,240)});
  }
}

function updateLight(items) {
  if (items) {
    if (!nativeTokenId) return;
    const token = items.find((item) => item.id === nativeTokenId);
    const wanted = character(token) && token.visible && token.createdUserId === OBR.player.id;
    if (wanted === Boolean(light)) return;
  }
  const epoch = sceneEpoch;
  lightQueue = lightQueue.then(async () => {
    if (!sameScene(epoch) || !await OBR.scene.isReady()) return;
    const [role, room, metadata] = await Promise.all([OBR.player.getRole(), OBR.room.getMetadata(), OBR.scene.getMetadata()]);
    const config = metadata[CONFIG];
    if (!sameScene(epoch)) return;
    const link = role === "PLAYER" && config?.vision === "native" ? room[linkKey(OBR.player.id)] : undefined;
    nativeTokenId = link?.tokenId;
    const [token] = nativeTokenId ? await OBR.scene.items.getItems([nativeTokenId]) : [];
    const wanted = token?.visible && canLinkToken(token, OBR.player.id, link?.profile);
    const key = wanted ? token.id + ":" + config.radius : null;
    if (!sameScene(epoch) || key === light?.key) return;
    if (light) {
      await OBR.scene.local.deleteItems([light.id]);
      light = undefined;
    }
    if (!wanted || !sameScene(epoch)) return;
    const dpi = await OBR.scene.grid.getDpi();
    const radius = Number(config.radius);
    if (!sameScene(epoch) || !Number.isFinite(dpi) || dpi <= 0 || !Number.isInteger(radius) || radius < 1 || radius > 100) return;
    const item = buildLight().position(token.position).attachedTo(token.id).attenuationRadius(radius*dpi).build();
    await OBR.scene.local.addItems([item]);
    if (sameScene(epoch)) light = { id:item.id, key };
  }).catch(report);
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
      pending = pending.then(() => provision({connectionId, data:{request:data.request, ticket}}, epoch)).catch(report);
      await pending;
    } catch {
      // Old keys and malformed envelopes carry no usable claim.
    } finally {
      inProgress.delete(id);
    }
  });
  OBR.scene.onReadyChange((ready) => {
    ++sceneEpoch;
    light = undefined;
    nativeTokenId = undefined;
    if (ready) {
      void offer().catch(report);
      updateLight();
    }
  });
  OBR.scene.onMetadataChange(() => { void offer().catch(report); updateLight(); });
  OBR.room.onMetadataChange(() => updateLight());
  OBR.scene.items.onChange((items) => updateLight(items));
  void offer().catch(report);
  updateLight();
});

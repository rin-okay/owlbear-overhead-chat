import { AVATAR, avatarStorageKey, readSavedAvatar, PLAYER_CHARACTER_MARKER, ROLL_DAMAGE_FROM_COMBAT_LOG, canSpeak, roomToggle } from "./rules.js?v=4.9.11";

import { canRollOffer, isOfferTarget, offerLabel } from "./roll-offers.js?v=4.9.11";

export const rollLabel = kind => ({attack:"hit", damage:"dmg", save:"save", concentration:"save", "offer-save":"save", "offer-check":"check"})[kind];

export function pendingRolls(entries, {eligible, rollFromLog, outcomesReady, canRollAttack, concentrationCount}) {
  const jobs = new Map();
  function add(entry, tokenId, kind, extra = {}) {
    if (!eligible(tokenId)) return;
    const key = JSON.stringify([entry.id.split(".")[0], tokenId, kind, extra.concentrationIndex ?? null]);
    if (!jobs.has(key)) jobs.set(key, {key, entry, tokenId, kind, ...extra});
  }
  for (const entry of entries) {
    if (entry.resolution || !Array.isArray(entry.hits)) continue;
    const attackPending = canRollAttack(entry, rollFromLog);
    if (attackPending) add(entry, entry.casterId, "attack");
    if (!outcomesReady(entry)) continue;
    for (const hit of entry.hits) {
      if (entry.saveAbility && entry.saves?.[hit.id] == null) add(entry, hit.id, "save", {ability:entry.saveAbility});
      const count = concentrationCount(hit);
      if (count === 1 && entry.concentrationSaves?.[hit.id] == null) add(entry, hit.id, "concentration", {ability:"con"});
      if (count > 1) for (let i=0; i<count; i++) {
        if (entry.concentrationSaves?.[hit.id]?.[i] == null) add(entry, hit.id, "concentration", {ability:"con",concentrationIndex:i});
      }
    }
    if (!attackPending && entry.damageFormula && !entry.damage && (entry.hits.length || entry.untargeted)) add(entry, entry.casterId, "damage");
  }
  return [...jobs.values()];
}

export function createInbox(limit = 10) {
  let keys = [], candidates = new Map();
  const suppressed = new Set();
  return {
    reconcile(jobs, preferTokenId) {
      candidates = new Map(jobs.map(job => [job.key,job]));
      for (const key of suppressed) if (!candidates.has(key)) suppressed.delete(key);
      keys = keys.filter(key => candidates.has(key) && !suppressed.has(key));
      const retained = new Set(keys);
      for (const key of candidates.keys()) if (!retained.has(key) && !suppressed.has(key)) keys.push(key);
      const priority = preferTokenId ? keys.filter(key => candidates.get(key).tokenId === preferTokenId) : [];
      const ordinary = priority.length ? keys.filter(key => candidates.get(key).tokenId !== preferTokenId) : keys;
      const excess = Math.max(0, keys.length - limit);
      const dropped = ordinary.splice(0, excess);
      dropped.push(...priority.splice(0, excess - dropped.length));
      keys = [...priority, ...ordinary];
      dropped.forEach(key => suppressed.add(key));
      return dropped;
    },
    items: () => keys.map(key => candidates.get(key)),
    candidate: key => candidates.get(key),
    take(key = keys[0], includeDismissed = false) {
      const index = keys.indexOf(key);
      if (index < 0) return includeDismissed ? candidates.get(key) : undefined;
      keys.splice(index,1);
      suppressed.add(key);
      return candidates.get(key);
    },
    release(key) { suppressed.delete(key); },
    dismissAll() {
      for (const key of keys) suppressed.add(key);
      keys = [];
    },
    clear() { keys=[]; candidates.clear(); suppressed.clear(); },
  };
}
export function visibleTabs(items) {
  const directTabs = 6;
  return items.length <= directTabs ? items : [...items.slice(0, directTabs), { overflow: items.length - directTabs }];
}

export function setupRollInbox(obr, combat) {
  if (!obr.scene.items) return { attach() {}, update() {}, updateOffers() {}, reset() {}, handle() {} };
  const inbox = createInbox();
  const claims = new Map();
  const chatOffers = new Map();
  let entries=[], offers=[], tokens=new Map(), role, permissions, liveAvatarId, avatarId, rollFromLog=false, channel, signature;
  let itemRevision=0, roleRevision=0, permissionRevision=0, roomRevision=0;
  const id=obr.player.id;
  const eligible = tokenId => {
    const token=tokens.get(tokenId);
    if (!canSpeak({id,role},token,permissions ?? [])) return false;
    if (role === "GM") {
      const marker = token.metadata?.[PLAYER_CHARACTER_MARKER];
      return tokenId === avatarId || !marker?.id || marker.kind === "npc";
    }
    return token.createdUserId === id || tokenId === avatarId;
  };
  const post = data => channel?.postMessage(data);
  function publish(force=false) {
    const items=inbox.items().map(({key,kind,tokenId,entry,ability,concentrationIndex}) => ({
      key,kind,tokenId,tokenName:tokens.get(tokenId)?.name || entry?.actor || "character",
      action:entry?.action,ability,concentrationIndex,
      ...(kind === "damage" && combat.hasCriticalDamage?.(entry.attackRoll) ? { critical: true } : {}),
    }));
    const availableOffers = [...chatOffers.keys()].filter(key => !claims.has(key));
    const next=JSON.stringify([items, availableOffers]);
    if (!force && next===signature) return;
    signature=next;
    post({type:"roll-inbox-state",items,availableOffers});
  }
  function sync(force=false) {
    const jobs = pendingRolls(entries, { ...combat, eligible, rollFromLog });
    chatOffers.clear();
    for (const offer of offers) {
      if (!canRollOffer(offer)) continue;
      const token = tokens.get(offer.tokenId);
      const allowed = offer.privateOffer ? role === "GM" && Boolean(token)
        : canSpeak({ id, role }, token, permissions ?? []) && (offer.effect || isOfferTarget(token));
      if (!allowed) continue;
      const job = { key: offer.id, entry: { ...offer, action: offer.effect?.purpose === "entangle-escape" ? "Escape" : offerLabel(offer.kind, offer.key) },
        tokenId: offer.tokenId, kind: "offer-" + offer.kind, ability: offer.key };
      chatOffers.set(offer.id, job);
      if (!offer.status && (offer.privateOffer || eligible(offer.tokenId))) jobs.push(job);
    }
    const playerAvatar = role === "GM" && isOfferTarget(tokens.get(avatarId)) ? avatarId : undefined;
    inbox.reconcile(jobs, playerAvatar);
    for (const [key, claim] of claims) if (!inbox.candidate(key) && !chatOffers.has(key)) {
      clearTimeout(claim.timer);
      claims.delete(key);
    }
    publish(force);
  }
  function release(key, claim) {
    if (claims.get(key) !== claim) return;
    clearTimeout(claim.timer);
    claims.delete(key);
    inbox.release(key);
    sync();
  }
  function updateItems(items) {
    const next=new Map(items.map(item=>[item.id,item]));
    const state=token=>token && JSON.stringify([token.type,token.layer,token.visible,token.locked,token.createdUserId,
      token.metadata?.[PLAYER_CHARACTER_MARKER]?.id,token.metadata?.[PLAYER_CHARACTER_MARKER]?.kind,token.name]);
    const relevant = new Set(entries.flatMap(entry => [entry.casterId, ...(entry.hits ?? []).map(hit => hit.id)]));
    for (const offer of offers) relevant.add(offer.tokenId);
    const changed=[...relevant].some(key=>state(tokens.get(key))!==state(next.get(key)));
    tokens=next;
    if (changed) sync();
  }
  async function loadItems() {
    const revision=++itemRevision;
    if (!await obr.scene.isReady()) return;
    const items=await obr.scene.items.getItems();
    if (revision===itemRevision) updateItems(items);
  }
  function updatePlayer(player) {
    liveAvatarId = player.metadata?.[AVATAR]?.tokenId;
    const next = liveAvatarId ?? readSavedAvatar(obr);
    if (role === player.role && avatarId === next) return;
    role=player.role;
    avatarId=next;
    sync();
  }
  globalThis.window?.addEventListener?.("storage", event => {
    if (liveAvatarId != null || (event.key !== null && event.key !== avatarStorageKey(obr))) return;
    const next = readSavedAvatar(obr);
    if (avatarId === next) return;
    avatarId = next;
    sync();
  });
  obr.player.onChange?.(player=>{roleRevision++;updatePlayer(player);});
  obr.room.onPermissionsChange?.(value=>{permissionRevision++;permissions=value;sync();});
  obr.room.onMetadataChange?.(value=>{roomRevision++;rollFromLog=roomToggle(value, ROLL_DAMAGE_FROM_COMBAT_LOG);sync();});
  obr.scene.items.onChange?.(items=>{itemRevision++;updateItems(items);});
  obr.scene.onReadyChange?.(ready=>{itemRevision++;tokens.clear();if(ready)void loadItems().catch(console.error);});
  if (obr.player.getRole && obr.player.getMetadata) void Promise.all([obr.player.getRole(),obr.player.getMetadata()])
    .then(([role,metadata])=>{if(!roleRevision)updatePlayer({role,metadata});}).catch(console.error);
  if (obr.room.getPermissions) void obr.room.getPermissions().then(value=>{
    if(!permissionRevision){permissions=value;sync();}
  }).catch(console.error);
  if (obr.room.getMetadata) void obr.room.getMetadata().then(value=>{
    if(!roomRevision){rollFromLog=roomToggle(value, ROLL_DAMAGE_FROM_COMBAT_LOG);sync();}
  }).catch(console.error);
  if (obr.scene.items.getItems) void loadItems().catch(console.error);
  return {
    attach(value){channel=value;publish(true);},
    update(value){entries=value;sync();},
    updateOffers(value){offers=value;sync();},
    reset() {
      for (const claim of claims.values()) clearTimeout(claim.timer);
      claims.clear();
      entries = [];
      offers = [];
      inbox.clear();
      chatOffers.clear();
      publish(true);
    },
    handle(data){
      if(data?.type==="roll-inbox-history")publish(true);
      if (data?.type === "roll-inbox-take" && typeof data.client === "string") {
        const fromChat = data.fromChat === true && typeof data.key === "string" && data.key.startsWith("offer:");
        const job = !claims.has(data.key) && (fromChat ? chatOffers.get(data.key) : inbox.take(data.key));
        if (!job) {
          if (data.request) post({ type: "roll-inbox-skipped", client: data.client, request: data.request });
          return;
        }
        if (fromChat) inbox.take(data.key, true);
        const mode = data.mode === "advantage" || data.mode === "disadvantage" ? data.mode : "normal";
        const claim = { id: crypto.randomUUID(), client: data.client, job };
        // A closed panel or an interrupted roll must not take the job out of the inbox forever.
        claim.timer = setTimeout(() => release(job.key, claim), 90_000);
        claims.set(job.key, claim);
        post({
          type: "roll-inbox-start", client: claim.client, claimId: claim.id, job, request: data.request,
          mode: job.kind === "damage" ? "normal" : mode,
        });
        sync();
      }
      if (data?.type === "roll-inbox-check" || data?.type === "roll-inbox-finish") {
        const claim = claims.get(data.key);
        const ownsClaim = claim && claim.id === data.claimId && claim.client === data.client;
        if (data.type === "roll-inbox-check") {
          const current = chatOffers.get(data.key) ?? inbox.candidate(data.key);
          const valid = Boolean(ownsClaim && current &&
            (current.kind !== "damage" || current.entry.attackRollId === claim.job.entry.attackRollId));
          post({ type: "roll-inbox-checked", request: data.request, valid });
        } else if (ownsClaim && !data.completed) {
          release(data.key, claim);
        } else if (ownsClaim && claim.job.entry.effect) {
          clearTimeout(claim.timer);
          claims.delete(data.key);
          sync();
        }
      }
      if (data?.type === "roll-inbox-dismiss" && typeof data.key === "string" && inbox.take(data.key)) {
        publish();
      }
      if (data?.type === "roll-inbox-dismiss-all") {
        inbox.dismissAll();
        publish();
      }
      if (data?.type === "roll-inbox-preview") {
        post({ type: "roll-inbox-preview-result", request: data.request, job: inbox.candidate(data.key) });
      }
    }
  };
}

import { AVATAR, PLAYER_CHARACTER_MARKER, ROLL_DAMAGE_FROM_COMBAT_LOG, canSpeak } from "./rules.js?v=4.5.0";
import { ABILITIES, isCheck } from "./stats.js?v=4.5.0";
import { CONDITION_MODES } from "./conditions.js?v=4.5.3";

export const rollLabel = kind => ({attack:"hit", damage:"dmg", save:"save", concentration:"save", check:"chk"})[kind];

export function pendingRolls(entries, {eligible, rollFromLog, outcomesReady, needsConfirmation, concentrationCount}) {
  const jobs = new Map();
  function add(entry, tokenId, kind, extra = {}) {
    if (!eligible(tokenId)) return;
    const key = JSON.stringify([entry.id.split(".")[0], tokenId, kind, extra.concentrationIndex ?? null]);
    if (!jobs.has(key)) jobs.set(key, {key, entry, tokenId, kind, ...extra});
  }
  for (const entry of entries) {
    if (entry.resolution || !Array.isArray(entry.hits)) continue;
    const attackPending = !entry.attackRoll && Number.isSafeInteger(entry.hitBonus) &&
      Math.abs(entry.hitBonus) <= 10000 && (rollFromLog || needsConfirmation(entry));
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
    reconcile(jobs) {
      candidates = new Map(jobs.map(job => [job.key,job]));
      for (const key of suppressed) if (!candidates.has(key)) suppressed.delete(key);
      keys = keys.filter(key => candidates.has(key) && !suppressed.has(key));
      const retained = new Set(keys);
      for (const key of candidates.keys()) if (!retained.has(key) && !suppressed.has(key)) keys.push(key);
      const dropped = keys.splice(0, Math.max(0,keys.length-limit));
      dropped.forEach(key => suppressed.add(key));
      return dropped;
    },
    items: () => keys.map(key => candidates.get(key)),
    candidate: key => candidates.get(key),
    take(key = keys[0]) {
      const index = keys.indexOf(key);
      if (index < 0) return;
      keys.splice(index,1);
      suppressed.add(key);
      return candidates.get(key);
    },
    release(key) { suppressed.delete(key); },
    clear() { keys=[]; candidates.clear(); suppressed.clear(); },
  };
}
export function visibleTabs(items) {
  return items.length <= 4 ? items : [...items.slice(0,3), {overflow:items.length-3}];
}

export function setupRollInbox(obr, combat) {
  if (!obr.scene.items) return { attach() {}, update() {}, reset() {}, handle() {} };
  const inbox = createInbox();
  const standalone = new Map();
  const claims = new Map();
  let entries=[], tokens=new Map(), role, permissions, avatarId, rollFromLog=false, channel, signature;
  let itemRevision=0, roleRevision=0, permissionRevision=0, roomRevision=0;
  const id=obr.player.id;
  const eligible = tokenId => {
    const token=tokens.get(tokenId);
    if (!permissions || !canSpeak({id,role},token,permissions)) return false;
    return token.createdUserId===id || tokenId===avatarId ||
      (role==="GM" && token.metadata?.[PLAYER_CHARACTER_MARKER]?.kind==="npc");
  };
  const post = data => channel?.postMessage(data);
  function publish(force=false) {
    const items=inbox.items().map(({key,kind,tokenId,entry,ability,concentrationIndex,mode}) => ({
      key,kind,tokenId,tokenName:tokens.get(tokenId)?.name || entry?.actor || "character",
      action:entry?.action,ability,concentrationIndex,mode,
    }));
    const next=JSON.stringify(items);
    if (!force && next===signature) return;
    signature=next;
    post({type:"roll-inbox-state",items});
  }
  function sync(force=false) {
    const jobs=pendingRolls(entries,{...combat,eligible,rollFromLog});
    for (const job of standalone.values()) if (permissions && canSpeak({id,role},tokens.get(job.tokenId),permissions)) jobs.push(job);
    for (const key of inbox.reconcile(jobs)) standalone.delete(key);
    for (const [key, claim] of claims) if (!inbox.candidate(key)) {
      clearTimeout(claim.timer);
      claims.delete(key);
    }
    publish(force);
  }
  function release(key, claim, completed = false) {
    if (claims.get(key) !== claim) return;
    clearTimeout(claim.timer);
    claims.delete(key);
    if (completed) standalone.delete(key);
    inbox.release(key);
    sync();
  }
  function updateItems(items) {
    const next=new Map(items.map(item=>[item.id,item]));
    const state=token=>token && JSON.stringify([token.type,token.layer,token.visible,token.locked,token.createdUserId,
      token.metadata?.[PLAYER_CHARACTER_MARKER]?.kind,token.name]);
    const relevant=new Set([...entries.flatMap(e=>[e.casterId,...(e.hits??[]).map(h=>h.id)]),
      ...Array.from(standalone.values(),job=>job.tokenId)]);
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
    role=player.role;
    avatarId=player.metadata?.[AVATAR]?.tokenId;
    sync();
  }
  obr.player.onChange?.(player=>{roleRevision++;updatePlayer(player);});
  obr.room.onPermissionsChange?.(value=>{permissionRevision++;permissions=value;sync();});
  obr.room.onMetadataChange?.(value=>{roomRevision++;rollFromLog=value[ROLL_DAMAGE_FROM_COMBAT_LOG]===true;sync();});
  obr.scene.items.onChange?.(items=>{itemRevision++;updateItems(items);});
  obr.scene.onReadyChange?.(ready=>{itemRevision++;tokens.clear();if(ready)void loadItems().catch(console.error);});
  if (obr.player.getRole && obr.player.getMetadata) void Promise.all([obr.player.getRole(),obr.player.getMetadata()])
    .then(([role,metadata])=>{if(!roleRevision)updatePlayer({role,metadata});}).catch(console.error);
  if (obr.room.getPermissions) void obr.room.getPermissions().then(value=>{
    if(!permissionRevision){permissions=value;sync();}
  }).catch(console.error);
  if (obr.room.getMetadata) void obr.room.getMetadata().then(value=>{
    if(!roomRevision){rollFromLog=value[ROLL_DAMAGE_FROM_COMBAT_LOG]===true;sync();}
  }).catch(console.error);
  if (obr.scene.items.getItems) void loadItems().catch(console.error);
  return {
    attach(value){channel=value;publish(true);},
    update(value){entries=value;sync();},
    reset() {
      for (const claim of claims.values()) clearTimeout(claim.timer);
      claims.clear();
      entries = [];
      standalone.clear();
      inbox.clear();
      publish(true);
    },
    handle(data){
      if(data?.type==="roll-inbox-history")publish(true);
      if (data?.type === "roll-inbox-take" && typeof data.client === "string") {
        const job = inbox.take(data.key);
        if (!job) return;
        const claim = { id: crypto.randomUUID(), client: data.client, job };
        // A closed panel or an interrupted roll must not take the job out of the inbox forever.
        claim.timer = setTimeout(() => release(job.key, claim), 90_000);
        claims.set(job.key, claim);
        post({ type: "roll-inbox-start", client: claim.client, claimId: claim.id, job });
        sync();
      }
      if (data?.type === "roll-inbox-check" || data?.type === "roll-inbox-finish") {
        const claim = claims.get(data.key);
        const ownsClaim = claim && claim.id === data.claimId && claim.client === data.client;
        if (data.type === "roll-inbox-check") {
          const current = inbox.candidate(data.key);
          const valid = Boolean(ownsClaim && current &&
            (current.kind !== "damage" || current.entry.attackRollId === claim.job.entry.attackRollId));
          post({ type: "roll-inbox-checked", request: data.request, valid });
        } else if (ownsClaim && (!data.completed || claim.job.standalone)) {
          release(data.key, claim, data.completed === true);
        }
      }
      if(data?.type==="roll-inbox-add"){
        const {request,tokenId,kind,ability,mode}=data;
        // Explicitly initiated rolls may use any token the actor can control.
        const allowed=permissions && canSpeak({id,role},tokens.get(tokenId),permissions) &&
          ["save","check"].includes(kind) && (kind==="save"?Object.hasOwn(ABILITIES,ability):isCheck(ability)) &&
          CONDITION_MODES.includes(mode) && typeof request==="string";
        if(allowed){
          const key="standalone:"+request;
          standalone.set(key,{key,tokenId,kind,ability,mode,standalone:true});
          sync();
        }
        post({type:"roll-inbox-added",request,allowed:!!allowed});
      }
    }
  };
}

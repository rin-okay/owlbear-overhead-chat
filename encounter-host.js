import { ROLL_DAMAGE_FROM_COMBAT_LOG, roomToggle } from "./rules.js?v=4.8.33";
import { saveScenePlanner, scenePlannerData } from "./planner-storage.js?v=4.8.33";
import { BATTLE, SETTINGS, PLANS, defaults, playerId, roster, ordered, include, start, step, setRoll, updateTimers } from "./encounter.js?v=4.8.33";
import { isCharacter } from "./token-profile.js?v=4.8.33";
import { CANCEL_ROLL_OFFER, ROLL_OFFER, sendConditionOffer } from "./roll-offers.js?v=4.8.33";
import { activeConditions } from "./conditions.js?v=4.8.33";
import { playCombatSounds } from "./motif-cues.js?v=4.8.33";
import { health, setHealth } from "./combat-health.js?v=4.8.33";
import { skillConnections } from "./skills.js?v=4.8.33";

let pending = Promise.resolve();
export function changeEncounter(obr, data, current, receivedAt) {
  const job = pending.then(() => execute(obr, data, current, receivedAt));
  pending = job.catch(() => {});
  return job;
}
export async function recordInitiative(obr, token, total, current, receivedAt) {
  const { self, gm } = await skillConnections(obr);
  if (self.connectionId === gm?.connectionId && current())
    await changeEncounter(obr,{ op:"roll", id: token.id, value:total },current, receivedAt);
}
async function execute(obr, data, current, receivedAt) {
  const {op,id,value} = data;
  const [metadata,items] = await Promise.all([obr.scene.getMetadata(),obr.scene.items.getItems(isCharacter)]);
  const check = () => { if (!current()) throw Error("The scene changed."); };
  check();
  const state = structuredClone(metadata[BATTLE] ?? {});
  const settings = { ...defaults, ...metadata[SETTINGS] };
  const plans = metadata[PLANS] ?? [];
  const ids = new Set(items.map(t => t.id));
  const write = async (key,content) => {
    check();
    await obr.scene.setMetadata({[key]:JSON.parse(JSON.stringify(content))});
  };
  if (op === "settings" || op === "plans") {
    const next = scenePlannerData(metadata, items);
    if (op === "settings") next.settings = value;
    else next.profiles = value;
    return saveScenePlanner(obr, metadata, items, next, current);
  }
  if (op === "reset-combat") {
    const targets = items.filter(item => {
      const { hp, max } = health(item);
      return Number.isSafeInteger(max) && max > 0 && hp !== max;
    });
    if (targets.length) await obr.scene.items.updateItems(targets.map(item => item.id), tokens => {
      check();
      for (const token of tokens) {
        const { hp, max, temp } = health(token);
        if (isCharacter(token) && Number.isSafeInteger(max) && max > 0 && hp !== max) setHealth(token, max, temp, max);
      }
    });
    return { message: "Restored full HP to characters with a maximum HP in this scene." };
  }
  if (op === "reset-round") {
    if (!state.active) throw Error("Start combat first.");
    return write(BATTLE, { ...state, round: 1, history: [], notices: [] });
  }
  if (op === "reset-initiative") {
    Object.assign(state, { rolls: {}, round: 1, turn: null, history: [], initiativeResetAt: Date.now() });
    delete state.order;
    delete state.notices;
    delete state.transition;
    await write(BATTLE, state);
    return { message: "Initiative cleared. Round 1." };
  }
  if (op === "reset") {
    if (state.active) throw Error("Stop combat before resetting initiative.");
    return write(BATTLE,{});
  }
  let offers = [], intro, reveal = [], delta;
  const conditionOffers = [];
  function prepareParticipants(tokens, plan) {
    const groups = new Set();
    for (const t of tokens) {
      const member = state.members?.[t.id];
      if (member?.reveal && !t.visible) reveal.push(t.id);
      if (state.rolls?.[t.id] != null || member?.group && groups.has(member.group)) continue;
      const kind = playerId(t) ? "players" : "monsters";
      if (!(plan?.[kind] ?? settings[kind])) continue;
      if (member?.group) groups.add(member.group);
      offers.push(t);
    }
  }
  if (op === "start") {
    if (state.active) throw Error("Stop the current combat first.");
    const plan = value && plans.find(p => p.name.toLowerCase() === value.toLowerCase());
    if (value && !plan) throw Error("Unknown combat profile.");
    const { tokens, resume } = start(state,plan,items);
    if (!resume) {
      prepareParticipants(tokens,plan);
      intro = plan?.intro;
    }
  } else if (op === "stop") {
    state.active = false;
    delete state.audio;
  } else if (op === "offer") {
    const targets = state.active ? roster(items,state) : roster(items,{});
    offers = targets.filter(t => t.visible && playerId(t) && (!value || t.name.trim().toLowerCase() === value.toLowerCase()));
    if (!offers.length || value && offers.length > 1) throw Error("Choose a visible, uniquely named player character.");
  } else if (op === "turn") {
    const ending = state.turn;
    delta = step(state,items,value,settings);
    if (value > 0 && roomToggle(await obr.room?.getMetadata?.(), ROLL_DAMAGE_FROM_COMBAT_LOG)) {
      for (const [tokenId, timing] of [[ending, "end"], [state.turn, "start"]]) {
        const token = items.find(item => item.id === tokenId);
        if (!token) continue;
        for (const entry of activeConditions(token)) {
          if (delta.changes.some(change => change.id === token.id && change.instance === entry.instance && change.expired)) continue;
          const repeat = entry.definition.repeatSave;
          const id = crypto.randomUUID();
          if (repeat?.timing === timing) conditionOffers.push({ token, kind: "save", key: repeat.ability, id,
            effect: { purpose: "repeat-save", instance: entry.instance } });
          if (timing === "start" && entry.id === "restrained" && entry.castId && entry.instance.startsWith("entangle:")) {
            conditionOffers.push({ token, kind: "check", key: "str", id,
              effect: { purpose: "entangle-escape", casterId: entry.source, castId: entry.castId } });
          }
        }
      }
      if (conditionOffers.length) state.history.at(-1).offerIds = conditionOffers.map(offer => offer.id);
    }
    state.notices = delta.notices ?? [];
    state.transition = crypto.randomUUID();
  } else if (op === "order") {
    state.order = value.filter(key => ids.has(key));
  } else if (op === "include") {
    const selected = data.ids.filter(key => ids.has(key));
    include(state,selected,value);
    if (value && state.active) prepareParticipants(items.filter(t => selected.includes(t.id)),
      plans.find(plan => plan.name === state.profile));
    if (!value && selected.includes(state.turn)) {
      const rows=ordered(items,metadata[BATTLE]);
      const index=rows.findIndex(r=>r.id===state.turn);
      const remaining=rows.filter(r=>!selected.includes(r.id) && r.roll!=null);
      const after=rows.slice(index+1).find(r=>remaining.includes(r));
      state.turn=(after??remaining[0])?.id??null;
      if(state.turn && !after) state.round++;
      state.history=[];
    }
  } else if (op === "roll" && ids.has(id)) {
    if (receivedAt !== undefined && receivedAt < state.initiativeResetAt) return;
    include(state,[id],true);
    setRoll(state,id,value);
  } else throw Error("Unknown combat action or missing token.");
  const updates = delta?.changes ?? delta?.restore ?? [];
  const affected = [...new Set([...reveal,...updates.map(c => c.id)])].filter(key => ids.has(key));
  const edit = (reverse) => obr.scene.items.updateItems(affected, tokens => {
    check();
    for (const token of tokens) {
      if (reveal.includes(token.id)) token.visible = reverse ? items.find(t => t.id === token.id).visible : true;
      if (updates.length) updateTimers(token,updates,Boolean(delta.restore) !== reverse);
    }
  });
  if (affected.length) await edit(false);
  if (op !== "offer") {
    try { await write(BATTLE,state); }
    catch (error) { if (affected.length && current()) await edit(true); throw error; }
  }
  if (intro) playCombatSounds(obr,[{id:intro}],state.profile,obr.player.id);
  if (delta?.cancelOffers?.length) await obr.broadcast.sendMessage(CANCEL_ROLL_OFFER, { ids: delta.cancelOffers }, { destination: "ALL" });
  for (const offer of conditionOffers) {
    check();
    await sendConditionOffer(obr, offer.token, offer.kind, offer.key, offer.effect, offer.id);
  }
  for (const t of offers) {
    check();
    const privateOffer = !playerId(t) || !t.visible && !reveal.includes(t.id);
    await obr.broadcast.sendMessage(ROLL_OFFER,{ requestId:crypto.randomUUID(),tokenId:t.id,
      kind:"check",key:"initiative",privateOffer },{destination: privateOffer ? "LOCAL" : "ALL"});
  }
  return { turn: state.turn, active:state.active };
}

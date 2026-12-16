import test from "node:test";
import assert from "node:assert/strict";
import { BATTLE, PLANS, combatSpeakers, defaults, roster, ordered, include, initiativeTurnPreview, nextCombatSpeaker, step, start, setRoll, updateTimers, fraction, allegiance } from "../encounter.js";
import { changeEncounter } from "../encounter-host.js";
import { PLAYER_CHARACTER_MARKER } from "../rules.js";
import { TOKEN_PROFILE } from "../token-profile.js";
import { TOKEN_STATS } from "../stats.js";
import { conditionCatalog, TOKEN_CONDITIONS, conditionChatChanges } from "../conditions.js";
import { namedChatCheck, chatRollCompletions } from "../chat-roll-completion.js";
import { rollOfferCompletions } from "../roll-offers.js";
import { checkNotation } from "../saving-throws.js";

function token(id,pc=false) {
  return {id,name:id,type:"IMAGE",layer:"CHARACTER",visible:true,metadata:{
    ...(pc?{[PLAYER_CHARACTER_MARKER]:{id}}:{}),
    [TOKEN_STATS]:{ scores:{dex:14},details:{currentHP:8,initiative:3} }
  }};
}
test("GM speaking voices follow the visible combat roster and wrap in either direction during and outside combat", () => {
  const npc = token("npc"), pc = token("pc", true), hidden = token("hidden"), reserve = token("reserve");
  hidden.visible = false;
  const items = [pc, npc, hidden, reserve];
  const state = { active: false, ids: [npc.id, hidden.id], order: [npc.id, hidden.id, pc.id] };
  const speakers = combatSpeakers(items, state);
  assert.deepEqual(speakers.map(({ id }) => id), [npc.id, pc.id]);
  assert.equal(nextCombatSpeaker(speakers, undefined, 1), npc);
  assert.equal(nextCombatSpeaker(speakers, npc.id, 1), pc);
  assert.equal(nextCombatSpeaker(speakers, pc.id, 1), npc);
  assert.equal(nextCombatSpeaker(speakers, npc.id, -1), pc);
  const activeSpeakers = combatSpeakers(items, { ...state, active: true });
  assert.deepEqual(activeSpeakers, speakers);
  assert.equal(nextCombatSpeaker(activeSpeakers, npc.id, 1), pc);
});
test("pre-combat rolls, links, group overrides, reserves and pause survive a scene round trip",()=>{
  const a=token("pc",true), b=token("g1"), c=token("g2"), boss=token("boss");
  const items=[a,{...a,id:"copy"},b,c,boss];
  let state={};
  assert.deepEqual(roster(items,state),[a]);
  setRoll(state,a.id,18);
  const plan={name:"Ambush",members:{pc:{},g1:{group:"a",fixed:12},g2:{group:"a"},boss:{group:"b",reserve:true,fixed:20}}};
  start(state,plan,items);
  assert.deepEqual(ordered(items,state).map(r=>r.roll),[18,12,12]);
  setRoll(state,"g2",19);
  include(state,["boss"],true);
  assert.deepEqual(ordered(items,state).map(r=>r.roll),[20,19,19,18]);
  step(state,items,1,defaults);
  state.active=false;
  state=JSON.parse(JSON.stringify(state));
  assert.equal(start(state,null,items).resume,true);
  assert.equal(state.turn,"boss");
  assert.equal(state.rolls.g1,19);
  assert.equal(state.rolls.pc,18);
});
test("turn advancement warns once, expires effects, skips fallen NPCs and restores durations on previous",()=>{
  const a=token("a",true),b=token("b");
  const state={ids:["b"],rolls:{a:17,b:10}};
  b.metadata[TOKEN_STATS].details.currentHP=0;
  const effect={id:"rage",instance:"test",source:"a",definition:conditionCatalog().rage,remaining:2};
  a.metadata[TOKEN_CONDITIONS]={active:[effect]};
  start(state,null,[a,b]);
  const advance=n=>{
    const delta=step(state,[a,b],n,defaults);
    updateTimers(a,delta.changes??delta.restore,n<0);
    return delta;
  };
  advance(1);
  assert.equal(advance(1).notices.length,1);
  const before=structuredClone(a);
  advance(1);
  assert.equal(state.round,3);
  assert.match(conditionChatChanges([before],[a])[0].text,/Rage has expired/);
  advance(-1);
  assert.equal(a.metadata[TOKEN_CONDITIONS].active[0].remaining,1);
  assert.equal(state.round,2);
});
test("previous turn uses the current order after a round reset or late initiative roll", () => {
  const hero = token("hero", true), monster = token("monster"), down = token("down");
  down.metadata[TOKEN_STATS].details.currentHP = 0;
  const items = [hero, down, monster];
  const state = { active: true, ids: [down.id, monster.id], rolls: { down: 14, monster: 10 }, turn: null, round: 1 };
  step(state, items, 1, defaults);
  assert.equal(state.turn, monster.id);
  setRoll(state, hero.id, 18);
  assert.deepEqual(step(state, items, -1, defaults), { restore: [] });
  assert.equal(state.turn, hero.id);
  assert.equal(state.round, 1);

  Object.assign(state, { turn: monster.id, history: [] });
  assert.deepEqual(step(state, items, -1, defaults), { restore: [] });
  assert.equal(state.turn, hero.id);
  assert.equal(state.round, 1);
  assert.throws(() => step(state, items, -1, defaults), /first turn/);
});
test("regular conditions survive initiative unless timed, and Reckless expires at turn start", () => {
  const a = token("a", true), b = token("b");
  const items = [a, b];
  const catalog = conditionCatalog();
  const regular = ["prone", "blinded", "restrained", "paralyzed", "unconscious", "incapacitated", "concentrating", "flanking"];
  const effect = (id, timing) => ({ id, instance: id, source: a.id, definition: catalog[id], remaining: 1, timing });
  a.metadata[TOKEN_CONDITIONS] = { active: regular.map(id => effect(id)) };
  b.metadata[TOKEN_CONDITIONS] = { active: [effect("reckless"), effect("restrained", "end")] };
  const state = { active: true, ids: [b.id], rolls: { a: 17, b: 10 }, turn: b.id, round: 1 };
  const first = step(state, items, 1, defaults);
  assert.deepEqual(first.changes.map(({ instance }) => instance), ["restrained"]);
  updateTimers(b, first.changes);
  const second = step(state, items, 1, defaults);
  assert.deepEqual(second.changes.map(({ instance }) => instance), ["reckless"]);
});
test("initiative offers repeat saves at the chosen boundary and withdraws them on rewind", async () => {
  const hero = token("hero", true), enemy = token("enemy");
  hero.metadata[TOKEN_CONDITIONS] = { active: [{ id: "condition-example", instance: "repeat", source: enemy.id,
    remaining: 1, timing: "manual", definition: { ...conditionCatalog().restrained,
      repeatSave: { ability: "str", timing: "start", dc: 14 } } }] };
  const items = [hero, enemy];
  const scene = { [BATTLE]: { active: true, ids: [enemy.id], rolls: { hero: 18, enemy: 10 }, round: 1 } };
  const sent = [];
  const obr = { scene: { getMetadata: async () => scene, setMetadata: async patch => Object.assign(scene, patch),
    items: { getItems: async filter => items.filter(filter) } },
    broadcast: { sendMessage: async (_channel, data) => sent.push(data) } };
  await changeEncounter(obr, { op: "turn", value: 1 }, () => true);
  assert.deepEqual(sent[0].effect, { purpose: "repeat-save", instance: "repeat" });
  assert.equal(sent[0].key, "str");
  await changeEncounter(obr, { op: "turn", value: -1 }, () => true);
  assert.deepEqual(sent[1].ids, [sent[0].requestId]);
});

test("the chat preview follows turn eligibility, round wrap and visibility", () => {
  const hero = token("Hero", true), fallen = token("Fallen"), hidden = token("Hidden"), ally = token("Ally"), unrolled = token("Unrolled");
  hidden.visible = false;
  fallen.metadata[TOKEN_STATS].details.currentHP = 0;
  const items = [hero, fallen, hidden, ally, unrolled];
  const state = { active: true, round: 3, turn: hero.id, ids: items.map(t => t.id),
    rolls: { Hero: 20, Fallen: 19, Hidden: 18, Ally: 17 }, order: ["Hero", "Unrolled", "Fallen", "Hidden", "Ally"] };
  assert.deepEqual(initiativeTurnPreview(items, state, defaults, true), { current: "Hero", next: "Hidden" });
  assert.deepEqual(initiativeTurnPreview(items, state, defaults, false), { current: "Hero", next: "" });
  step(state, items, 1, defaults);
  assert.deepEqual(initiativeTurnPreview(items, state, defaults, false), { current: "", next: "Ally" });
  step(state, items, 1, defaults);
  assert.deepEqual(initiativeTurnPreview(items, state, defaults, false), { current: "Ally", next: "Hero" });
  step(state, items, 1, defaults);
  assert.equal(state.turn, hero.id);
  assert.equal(state.round, 4);
});
test("the host queues one GM request per NPC group, reveals selected tokens and retains roll results",async()=>{
  const items=[token("a",true),token("b"),token("c")];
  items[1].visible=false;
  const metadata={[PLANS]:[{name:"Test",members:{a:{},b:{reveal:true,group:"g"},c:{group:"g"}},players:true,monsters:true}]};
  const packets=[];
  const obr={scene:{getMetadata:async()=>metadata,setMetadata:async data=>Object.assign(metadata,data),
    items:{getItems:async()=>items,updateItems:async(ids,change)=>change(items.filter(t=>ids.includes(t.id)))}},
    broadcast:{sendMessage:async(_,data,{destination})=>packets.push([data.tokenId,destination])}};
  const run=(op,data={})=>changeEncounter(obr,{op,...data},()=>true);
  await run("start",{value:"test"});
  assert.deepEqual(packets,[["a","ALL"],["b","LOCAL"]]);
  assert.equal(items[1].visible,true);
  await Promise.all([run("roll",{id:"a",value:11}),run("roll",{id:"b",value:19})]);
  await run("stop");await run("start");
  assert.deepEqual(metadata[BATTLE].rolls,{a:11,b:19,c:19});
  assert.equal(packets.length,2);
});
test("initiative uses the shared check and offer paths, and health tiers follow GM teams",()=>{
  const pc=token("a",true),npc=token("b");
  assert.equal(namedChatCheck("/r initiative"),"initiative");
  assert.ok(chatRollCompletions("/r ini").includes("/r initiative"));
  assert.deepEqual(rollOfferCompletions("/o ini",[]),["/o initiative "]);
  assert.equal(checkNotation(pc,"initiative"),"1d20+5");
  pc.metadata[TOKEN_PROFILE]={grants:{teams:["red"]}};npc.metadata[TOKEN_PROFILE]={grants:{teams:["red"]}};
  assert.equal(allegiance([pc,npc])(npc),"ally");
  for(const n of [2,3,4,8]) assert.equal(fraction(1,100,String(n)),1/n);
});

test("combat reset heals scene characters and initiative reset clears scores and round independently", async () => {
  const hero = token("hero", true), npc = token("npc"), unknown = token("no-max");
  npc.visible = false;
  hero.metadata[TOKEN_STATS].details = { currentHP: 0, maxHP: 12, tempHP: 3 };
  npc.metadata[TOKEN_STATS].details = { currentHP: 2, maxHP: 10 };
  const items = [hero, npc, unknown];
  const original = { active: true, profile: "Ambush", round: 4, turn: "hero", ids: ["hero", "npc"],
    rolls: { hero: 15, npc: 12 }, order: ["hero", "npc"], history: [{ turn: "npc", round: 3 }],
    transition: "old", notices: [{ token: "hero" }] };
  const metadata = { [BATTLE]: structuredClone(original) };
  const obr = { scene: {
    getMetadata: async () => metadata,
    setMetadata: async data => Object.assign(metadata, data),
    items: { getItems: async filter => items.filter(filter),
      updateItems: async (ids, change) => change(items.filter(item => ids.includes(item.id))) },
  } };
  await changeEncounter(obr, { op: "reset-combat" }, () => true);
  assert.equal(hero.metadata[TOKEN_STATS].details.currentHP, 12);
  assert.equal(hero.metadata[TOKEN_STATS].details.tempHP, 3);
  assert.equal(npc.metadata[TOKEN_STATS].details.currentHP, 10);
  assert.equal(unknown.metadata[TOKEN_STATS].details.currentHP, 8);
  assert.deepEqual(metadata[BATTLE], original);

  await changeEncounter(obr, { op: "reset-initiative" }, () => true);
  const reset = metadata[BATTLE];
  assert.deepEqual(reset.rolls, {});
  assert.equal(reset.round, 1);
  assert.equal(reset.turn, null);
  assert.equal(reset.order, undefined);
  assert.equal(reset.notices, undefined);
  assert.deepEqual(reset.history, []);
  assert.equal(reset.active, true);
  assert.equal(reset.profile, "Ambush");
  assert.deepEqual(reset.ids, ["hero", "npc"]);
  await changeEncounter(obr, { op: "roll", id: "hero", value: 16 }, () => true, reset.initiativeResetAt - 1);
  assert.deepEqual(metadata[BATTLE].rolls, {});
  await changeEncounter(obr, { op: "roll", id: "hero", value: 18 }, () => true);
  assert.deepEqual(metadata[BATTLE].rolls, { hero: 18 });
  assert.equal(hero.metadata[TOKEN_STATS].details.currentHP, 12);

  Object.assign(metadata[BATTLE], { round: 5, turn: "hero", history: [{ round: 4, turn: "npc" }] });
  await changeEncounter(obr, { op: "reset-round" }, () => true);
  assert.equal(metadata[BATTLE].round, 1);
  assert.equal(metadata[BATTLE].turn, "hero");
  assert.deepEqual(metadata[BATTLE].rolls, { hero: 18 });
  assert.deepEqual(metadata[BATTLE].history, []);
});

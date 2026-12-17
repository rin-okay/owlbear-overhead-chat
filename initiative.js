import { markHudInteraction, restoreHudMoveFocus } from "./chat-shortcut.js?v=4.9.11";
import OBR from "./obr.js";
import { normalizeAppearance } from "./appearance.js?v=4.9.11";
import { executeChatRoll } from "./chat-roll.js?v=4.9.11";
import { savedAppearance } from "./session.js?v=4.9.11";
import { checkNotation } from "./saving-throws.js?v=4.9.11";
import { createRollQueue } from "./roll-presentation.js?v=4.9.11";
import { parseSpeech, GENERAL_CHAT_ROOM } from "./rules.js?v=4.9.11";
import { setupHotbarPlacement } from "./hotbar-placement.js?v=4.9.11";
import { INITIATIVE_PLACEMENT, sendInitiativeCommand, talkSpeakerKey } from "./initiative-window.js?v=4.9.11";
import { actionForEvent, keyboardProfile } from "./key-bindings.js?v=4.9.11";
import { canSpeak, isPublicToken } from "./rules.js?v=4.9.11";
import { BATTLE, SETTINGS, STYLE, defaults, ordered, allegiance, appearance, fraction, talkListTabDirection } from "./encounter.js?v=4.9.11";
import { el, button, field, positions, modes, request, report } from "./battle-ui.js?v=4.9.11";
import { health, setHealth, LAST_HIT } from "./combat-health.js?v=4.9.11";
import { activeConditions, conditionTiming, mayControlConditions, TOKEN_CONDITIONS } from "./conditions.js?v=4.9.11";
import { openConditions } from "./token-menu.js?v=4.9.11";
import { centerCombatant } from "./avatar-viewport.js?v=4.9.11";
import { isCharacter } from "./token-profile.js?v=4.9.11";

function setupInitiative() {
  const params = new URL(location.href).searchParams;
  const instance = params.get("window");
  const talkList = params.get("talklist") === "1";
  let placementFrame;
  try { placementFrame = JSON.parse(params.get("placement")) ?? undefined; } catch {}
  const send = (command, data) => sendInitiativeCommand(OBR, command, instance, data);
  const queueRoll = createRollQueue();
  async function rollInitiative(tokenId, reroll = false) {
    if (rolling.has(tokenId) || !reroll && state.rolls?.[tokenId] != null) return;
    const epoch = revision;
    rolling.add(tokenId);
    try {
      await queueRoll(() => executeChatRoll(OBR, tokenId, (token, role) => {
        if (reroll && role !== "GM") throw Error("Only the GM can re-roll initiative.");
        const notation = checkNotation(token, "initiative");
        return {
          message: { ...parseSpeech({ tokenId, text: "/r " + notation, roomId: GENERAL_CHAT_ROOM }),
            // Chat uses the rolling token's name when there is no display-name override.
            appearance: normalizeAppearance({ ...savedAppearance(), name: "" }, role), messageId: crypto.randomUUID(),
            abilityCheck: "initiative" },
          spans: [{ notation }],
        };
      }, () => epoch === revision && Boolean(state.active), { initiative: true }));
    } finally {
      rolling.delete(tokenId);
    }
  }
  const drawer = document.getElementById("initiative-drawer");
  const main = drawer.querySelector(".initiative-rows");
  const header = drawer.querySelector("header");
  const dialog = document.getElementById("initiative-dialog");
  const talkRows = new Map();
  let highlighted;
  function highlightSpeaker() {
    let speaker;
    try { speaker = talkRows.get(sessionStorage.getItem(talkSpeakerKey(OBR))); } catch {}
    if (speaker === highlighted) return;
    highlighted?.classList.remove("speaking");
    highlighted?.removeAttribute("aria-current");
    highlighted = speaker;
    if (highlighted) {
      highlighted.classList.add("speaking");
      highlighted.setAttribute("aria-current", "true");
      highlighted.scrollIntoView({ block: "nearest" });
    }
  }
  if (talkList) {
    drawer.hidden = true;
    drawer.classList.add("talk-list");
    drawer.setAttribute("aria-label", "Talk list");
    const key = talkSpeakerKey(OBR);
    window.addEventListener("storage", event => {
      if (event.storageArea === sessionStorage && (event.key === key || event.key === null)) highlightSpeaker();
    });
  }
  const rolling = new Set();
  let permissions = [];
  let items = [], state = {}, settings = defaults, gm = false, previous, dragging;
  const run = fn => event => Promise.resolve().then(() => fn(event)).catch(error => report(OBR,error));
  const turn = value => request(OBR, "turn", { value });
  function menu(title,render) {
    dialog.replaceChildren(el("p",title));
    render();
    dialog.append(button("Close",()=>dialog.close()));
    dialog.returnValue = "";
    dialog.showModal();
    markHudInteraction(OBR);
    void send("edit", true).catch(console.error);
  }
  function context(node,fn) {
    node.oncontextmenu=event=>{event.preventDefault();run(fn)();};
  }
  async function editHP(token) {
    const role=await OBR.player.getRole(), permissions=await OBR.room.getPermissions();
    if (!mayControlConditions({role,id:OBR.player.id},token,permissions) || role!=="GM" && !settings.playerHP)
      throw Error("You can’t edit this character’s HP.");
    const original=health(token), values={...original}, style={...token.metadata[STYLE]};
    menu(token.name,()=>{
      for(const [key,label] of [["hp","HP"],["max","Max HP"],["temp","Temp HP"]]) {
        if(key==="max" && !gm) continue;
        field(dialog,label,values[key],"number",v=>values[key]=v).min=0;
      }
      if(gm) {
        field(dialog,"Display",style.mode,[["","Default"],...modes],v=>style.mode=v);
        field(dialog,"Position",style.position,[["","Default"],...positions],v=>style.position=v);
        field(dialog,"Color",style.color??"#78d69d","color",v=>style.color=v);
        dialog.append(button("Team color",()=>delete style.color));
      }
      dialog.append(button("Save",run(async()=>{
        if (![values.hp,values.temp,values.max??0].every(n=>Number.isSafeInteger(n)&&n>=0) || values.hp>(values.max??Infinity))
          throw Error("Enter whole HP values within the maximum.");
        const latestRole=await OBR.player.getRole();
        await OBR.scene.items.updateItems([token.id],([t])=>{
          if (role!==latestRole || !mayControlConditions({role,id:OBR.player.id},t,permissions) ||
              JSON.stringify(health(t))!==JSON.stringify(original)) throw Error("Token changed. Reopen the editor.");
          setHealth(t,values.hp,values.temp,values.max,original.hp);
          if (gm) t.metadata[STYLE]=style;
        });
        dialog.close();
      })));
    });
  }
  function effects(token,list) {
    menu(token.name,()=>{
      for (const e of list) {
        const timing=conditionTiming(e);
        dialog.append(el("p",e.definition.name+" · "+(timing==="manual"?"∞":e.remaining)));
        if(gm) field(dialog,"Tick",timing,[["manual","Manual"],["start","Turn start"],["end","Turn end"],["source","Source end"]],runValue);
        function runValue(value) {
          void OBR.scene.items.updateItems([token.id],([t])=>{
            const effect=t.metadata[TOKEN_CONDITIONS]?.active?.find(a=>a.instance===e.instance);
            if(effect) effect.timing=value;
          }).catch(error=>report(OBR,error));
        }
      }
      if (gm) dialog.append(button("Manage", run(async () => {
        await openConditions(OBR, token.id);
        dialog.close("manage");
      })));
    });
  }
  function hover(id) {
    void OBR.broadcast.sendMessage(BATTLE+"/hover",{id},{destination:"LOCAL"}).catch(console.warn);
  }
  if (!talkList) window.addEventListener("pagehide", () => hover(null));
  function render() {
    if (talkList) {
      if (!gm) return;
      const rows = ordered(items, state);
      const key = JSON.stringify(rows.map(({ token, roll }) => [token.id, token.name, token.visible, roll]));
      if (key === previous) return;
      previous = key;
      drawer.querySelector(".initiative-round").textContent = "Talk list";
      main.replaceChildren();
      talkRows.clear();
      if (!rows.length) main.append(el("p", "Add tokens to combat to build your talk list."));
      for (const { token, id, roll } of rows) {
        const row = el("div", null, { className: "row" });
        row.classList.toggle("ghost", !isPublicToken(token));
        row.append(el("span", roll ?? "·"), el("span", token.name || "Character", { className: "talk-name" }));
        main.append(row);
        talkRows.set(id, row);
      }
      highlightSpeaker();
      fit();
      return;
    }
    if (!state.active) return;
    const rows=ordered(items,state).filter(({ token }) => gm || isPublicToken(token));
    const key=JSON.stringify([settings,gm,permissions,state.turn,state.round,rows.map(({token:t,roll})=>[t.id,t.name,t.visible,t.locked,t.createdUserId,roll,health(t),t.metadata])]);
    if(key===previous) return;
    previous=key;
    if (!placementFrame) drawer.querySelector(".initiative-round").textContent = "Round " + (state.round ?? 1);
    const side=allegiance(items);
    main.replaceChildren();
    if(!rows.length) main.append(el("p",gm?"Add tokens from the map or request initiative.":"Waiting for initiative…"));
    for(const {token:t,id,roll} of rows) {
      const row=el("div",null,{className:"row",draggable:gm});
      const {hp,max,temp}=health(t), {mode,color}=appearance(t,side(t),settings,gm);
      row.classList.toggle("down",hp===0);
      row.classList.toggle("ghost",!t.visible);
      row.classList.toggle("active",id===state.turn);
      const canRoll = roll == null && (gm || canSpeak({ role: "PLAYER", id: OBR.player.id }, t, permissions));
      const score = button(roll ?? "·", run(() => {
        if (canRoll) return rollInitiative(id);
      }), canRoll ? "Roll initiative for " + (t.name || "character") : gm ? "Right-click for initiative options" : "Initiative");
      if (canRoll) score.setAttribute("aria-label", score.title);
      const name=button(t.name||"Character",run(()=>centerCombatant(OBR,id)));
      if(gm && state.members?.[id]?.group) name.title+=" · group "+state.members[id].group;
      name.onmouseenter=()=>hover(id);
      name.onmouseleave=()=>hover(null);
      const bar=button("",()=>{},"Health");
      if(gm && hp!=null) bar.title="HP "+hp+(max?"/"+max:"")+" · temporary "+temp;
      if(mode==="number") bar.textContent=hp==null?"·":hp+(max?"/"+max:"")+(temp?"+"+temp:"");
      else if(mode!=="hidden" && max && hp!=null) {
        const rail=el("span",null,{className:"bar"}), fill=el("i");
        fill.style.width=100*fraction(hp,max,mode)+"%";fill.style.background=color;
        rail.append(fill);bar.append(rail);
        const hit=t.metadata[LAST_HIT];
        if (hp === 0) rail.style.background = "#000000";
        else if(settings.lastHit && hit?.hp===hp) rail.style.background="linear-gradient(to right,"+color+"55 "+100*fraction(hit.previous,max,mode)+"%,#0c0a11 0)";
      }
      const list=activeConditions(t);
      row.append(score,name,bar,button(list.length?"["+list.length+"]":"",()=>effects(t,list),"Effects"));
      if(gm||settings.playerHP && t.createdUserId===OBR.player.id) context(bar,()=>editHP(t));
      context(name,()=>openConditions(OBR,id));
      if(gm) {
        context(score,()=>menu(t.name,()=>{
          let value=roll;
          field(dialog,"Initiative",roll,"number",v=>value=v);
          dialog.append(button("Set",run(async()=>{await request(OBR,"roll",{id,value});dialog.close();})));
          if (roll != null) dialog.append(button("Re-roll", run(() => {
            dialog.close();
            return rollInitiative(id, true);
          })));
          dialog.append(button("Remove",run(async()=>{await request(OBR,"include",{ids:[id],value:false});dialog.close();})));
        }));
        row.ondragstart=e=>{dragging=id;e.dataTransfer.setData("text/plain",id);};
        row.ondragover=e=>e.preventDefault();
        row.ondrop=e=>{
          e.preventDefault();
          const order=rows.map(r=>r.id);
          if(!order.includes(dragging))return;
          const index=order.indexOf(id);
          order.splice(order.indexOf(dragging),1);order.splice(index,0,dragging);
          void request(OBR,"order",{value:order}).catch(error=>report(OBR,error));
        };
      }
      main.append(row);
    }
    main.querySelector(".active")?.scrollIntoView({block:"nearest"});
    fit();
  }
  function setGM(role) {
    gm = role === "GM";
    if (talkList) drawer.hidden = !gm;
    header.querySelectorAll("[data-gm-turn]").forEach(control => { control.hidden = !gm; });
    render();
  }
  for (const [label, direction, title] of talkList ? [] : [["‹", -1, "Previous turn"], ["›", 1, "Next turn"]]) {
    const control = button(label, run(() => turn(direction)), title);
    control.dataset.gmTurn = "";
    control.hidden = !gm;
    header.append(control);
  }
  const move = button(placementFrame ? "Cancel" : "⠿", null, "Move initiative panel");
  move.setAttribute("aria-label", placementFrame ? "Cancel placement" : "Move initiative panel");
  if (placementFrame) {
    const instruction = drawer.querySelector(".initiative-round");
    instruction.textContent = "Drag frame";
    instruction.title = "Drag here to reposition the initiative panel";
  }
  if (!talkList) {
    header.prepend(move);
    setupHotbarPlacement(OBR, move, placementFrame, { ...INITIATIVE_PLACEMENT, send, moveLabel: "Move initiative panel" });
  }
  const dismiss = button("×", run(() => send("dismiss")), talkList ? "Close talk list" : "Close initiative");
  header.append(dismiss);
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || dialog.open) return;
    const talkDirection = talkList && gm && talkListTabDirection(event);
    if (talkDirection) {
      event.preventDefault();
      if (!event.repeat) run(() => send(talkDirection > 0 ? "talk-next" : "talk-prev"))();
      return;
    }
    if (talkList && gm && event.key === "F2" && !event.ctrlKey && !event.altKey &&
        !event.metaKey && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) run(() => send("move-token"))();
      return;
    }
    const action = actionForEvent(keyboardProfile(OBR, null).bindings, event)?.id;
    if (!talkList && gm && ["turn-prev", "turn-next"].includes(action)) {
      event.preventDefault();
      if (!event.repeat) run(() => turn(action === "turn-next" ? 1 : -1))();
    } else if (event.key === "Escape") {
      event.preventDefault();
      run(() => send("dismiss"))();
    }
  });
  let lastHeight;
  const fit = () => {
    if (dialog.open || placementFrame || talkList && !gm) return;
    const height = Math.max(72, Math.min(320, Math.ceil(header.offsetHeight + main.scrollHeight + 2)));
    if (height !== lastHeight) {
      lastHeight = height;
      void send("resize", height).catch(console.error);
    }
  };
  new ResizeObserver(fit).observe(main);
  const restoreMove = () => void restoreHudMoveFocus(OBR).catch(console.error);
  document.addEventListener("pointerdown", () => markHudInteraction(OBR), true);
  drawer.addEventListener("click", event => {
    if (talkList || placementFrame || move.contains(event.target) || dismiss.contains(event.target)) return;
    requestAnimationFrame(() => { if (!dialog.open) restoreMove(); });
  });
  const focusHeartbeat = talkList ? undefined : setInterval(() => {
    if (document.hasFocus() && (dialog.open || placementFrame)) markHudInteraction(OBR);
  }, 500);
  dialog.addEventListener("close", () => {
    lastHeight = undefined;
    void send("edit", false).then(fit).catch(console.error);
    if (dialog.returnValue !== "manage") restoreMove();
  });
  window.addEventListener("pagehide", () => clearInterval(focusHeartbeat), { once: true });
  window.addEventListener("pagehide", () => { void send("closed").catch(console.error); }, { once: true });
  const update = meta => {
    state = meta[BATTLE] ?? {};
    settings = { ...defaults, ...meta[SETTINGS] };
    render();
    if (state.active || talkList && gm) fit();
  };
  let revision = 0, itemRevision = 0;
  async function load(ready) {
    const current = ++revision;
    const currentItems = itemRevision;
    if (!ready) {
      items = [];
      update({});
      return;
    }
    const [tokens, meta, role, roomPermissions] = await Promise.all([
      OBR.scene.items.getItems(isCharacter), OBR.scene.getMetadata(), OBR.player.getRole(), OBR.room.getPermissions(),
    ]);
    if (current !== revision) return;
    if (currentItems === itemRevision) items = tokens;
    permissions = roomPermissions;
    setGM(role);
    update(meta);
  }
  OBR.scene.onReadyChange(ready => void load(ready).catch(console.warn));
  OBR.player.onChange(player => setGM(player.role));
  OBR.room.onPermissionsChange(value => { permissions = value; render(); });
  OBR.scene.items.onChange(all => { itemRevision++; items = all.filter(isCharacter); render(); });
  OBR.scene.onMetadataChange(update);
  void OBR.scene.isReady().then(load).catch(console.warn);
}

OBR.onReady(setupInitiative);

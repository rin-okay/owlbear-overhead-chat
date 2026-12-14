import { canSpeak, isPublicToken } from "./rules.js?v=4.7.3";
import { BATTLE, SETTINGS, STYLE, defaults, ordered, allegiance, appearance, fraction } from "./encounter.js?v=4.7.3";
import { el, button, field, positions, modes, request, report } from "./battle-ui.js?v=4.7.3";
import { health, setHealth, LAST_HIT } from "./combat-health.js?v=4.7.3";
import { activeConditions, mayControlConditions, TOKEN_CONDITIONS } from "./conditions.js?v=4.7.3";
import { openConditions } from "./token-menu.js?v=4.7.3";
import { centerCombatant } from "./avatar-viewport.js?v=4.7.3";
import { isCharacter } from "./token-profile.js?v=4.7.3";

export function setupInitiative(OBR, trigger, rollInitiative) {
  const drawer = document.getElementById("initiative-drawer");
  const main = drawer.querySelector(".initiative-rows");
  const header = drawer.querySelector("header");
  const dialog = document.getElementById("initiative-dialog");
  const rolling = new Set();
  let permissions = [];
  let items = [], state = {}, settings = defaults, gm = false, previous, dragging;
  const run = fn => event => Promise.resolve().then(() => fn(event)).catch(error => report(OBR,error));
  const turn = value => request(OBR, "turn", { value });
  function setOpen(open) {
    if (open === !drawer.hidden) return;
    if (!open) {
      if (dialog.open) dialog.close();
      hover(null);
      if (drawer.contains(document.activeElement) && !trigger.hidden) trigger.focus();
    }
    drawer.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    document.body.toggleAttribute("data-initiative-open", open);
    document.dispatchEvent(new Event("initiative-resize"));
    if (open) {
      render();
      main.querySelector(".active")?.scrollIntoView({ block: "nearest" });
    }
  }
  function menu(title,render) {
    dialog.replaceChildren(el("p",title));
    render();
    dialog.append(button("Close",()=>dialog.close()));
    dialog.showModal();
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
        const timing=e.timing??(e.id==="prone"?"manual":"end");
        dialog.append(el("p",e.definition.name+" · "+(timing==="manual"?"∞":e.remaining)));
        if(gm) field(dialog,"Tick",timing,[["manual","Manual"],["start","Turn start"],["end","Turn end"],["source","Source end"]],runValue);
        function runValue(value) {
          void OBR.scene.items.updateItems([token.id],([t])=>{
            const effect=t.metadata[TOKEN_CONDITIONS]?.active?.find(a=>a.instance===e.instance);
            if(effect) effect.timing=value;
          }).catch(error=>report(OBR,error));
        }
      }
      if(gm) dialog.append(button("Manage",run(()=>{dialog.close();return openConditions(OBR,token.id);})));
    });
  }
  function hover(id) {
    void OBR.broadcast.sendMessage(BATTLE+"/hover",{id},{destination:"LOCAL"}).catch(console.warn);
  }
  window.addEventListener("pagehide", () => { if (!drawer.hidden) hover(null); });
  function render() {
    if (drawer.hidden) return;
    const rows=ordered(items,state).filter(({ token }) => gm || isPublicToken(token));
    const key=JSON.stringify([settings,gm,permissions,state.turn,state.round,rows.map(({token:t,roll})=>[t.id,t.name,t.visible,t.locked,t.createdUserId,roll,health(t),t.metadata])]);
    if(key===previous) return;
    previous=key;
    drawer.querySelector(".initiative-round").textContent="Round "+(state.round??1);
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
      const score = button(roll ?? "·", run(async () => {
        if (!canRoll || rolling.has(id) || state.rolls?.[id] != null) return;
        rolling.add(id);
        try { await rollInitiative(id); }
        finally { rolling.delete(id); }
      }), canRoll ? "Roll initiative for " + (t.name || "character") : gm ? "Right-click to set initiative" : "Initiative");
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
        if(settings.lastHit && hit?.hp===hp) rail.style.background="linear-gradient(to right,"+color+"55 "+100*fraction(hit.previous,max,mode)+"%,#0c0a11 0)";
      }
      const list=activeConditions(t);
      row.append(score,name,bar,button(list.length?"["+list.length+"]":"",()=>effects(t,list),"Effects"));
      if(gm||settings.playerHP && t.createdUserId===OBR.player.id) context(bar,()=>editHP(t));
      context(name,()=>openConditions(OBR,id));
      if(gm) {
        context(score,()=>menu(t.name,()=>{
          let value=roll;
          field(dialog,"Initiative",roll,"number",v=>value=v);
          dialog.append(button("Set",run(async()=>{await request(OBR,"roll",{id,value});dialog.close();})),
            button("Remove",run(async()=>{await request(OBR,"include",{ids:[id],value:false});dialog.close();})));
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
  }
  function setGM(role) {
    gm = role === "GM";
    header.querySelectorAll("[data-gm-turn]").forEach(control => { control.hidden = !gm; });
    render();
  }
  for (const [label, direction, title] of [["‹", -1, "Previous turn"], ["›", 1, "Next turn"]]) {
    const control = button(label, run(() => turn(direction)), title);
    control.dataset.gmTurn = "";
    control.hidden = !gm;
    header.append(control);
  }
  header.append(button("×", () => setOpen(false), "Collapse initiative"));
  drawer.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
  });
  const update = meta => {
    state = meta[BATTLE] ?? {};
    settings = { ...defaults, ...meta[SETTINGS] };
    if (!state.active) setOpen(false);
    render();
  };
  let revision = 0;
  async function load(ready) {
    const current = ++revision;
    if (!ready) {
      items = [];
      update({});
      return;
    }
    const [tokens, meta, role, roomPermissions] = await Promise.all([
      OBR.scene.items.getItems(isCharacter), OBR.scene.getMetadata(), OBR.player.getRole(), OBR.room.getPermissions(),
    ]);
    if (current !== revision) return;
    items = tokens;
    permissions = roomPermissions;
    setGM(role);
    update(meta);
  }
  OBR.scene.onReadyChange(ready => void load(ready).catch(console.warn));
  OBR.player.onChange(player => setGM(player.role));
  OBR.room.onPermissionsChange(value => { permissions = value; render(); });
  OBR.scene.items.onChange(all => { items = all.filter(isCharacter); render(); });
  OBR.scene.onMetadataChange(update);
  void OBR.scene.isReady().then(load).catch(console.warn);
  return { toggle: () => setOpen(drawer.hidden), close: () => setOpen(false) };
}

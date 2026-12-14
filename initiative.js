import OBR from "./obr.js";
import { isPublicToken } from "./rules.js?v=4.7.1";
import { BATTLE, SETTINGS, STYLE, defaults, ordered, allegiance, appearance, fraction } from "./encounter.js?v=4.7.1";
import { el, button, field, positions, modes, request, report } from "./battle-ui.js?v=4.7.1";
import { health, setHealth, LAST_HIT } from "./combat-health.js?v=4.7.1";
import { activeConditions, mayControlConditions, TOKEN_CONDITIONS } from "./conditions.js?v=4.7.1";
import { openConditions } from "./token-menu.js?v=4.7.1";
import { centerCombatant } from "./avatar-viewport.js?v=4.7.1";
import { isCharacter } from "./token-profile.js?v=4.7.1";
import { keyboardProfile, actionForEvent } from "./key-bindings.js?v=4.7.1";

const main=document.querySelector("main"), header=document.querySelector("header"), dialog=document.querySelector("dialog");
let items=[], state={}, settings=defaults, gm=false, previous, dragging;
const close=()=>OBR.popover.close(BATTLE);
const run=fn=>event=>Promise.resolve().then(()=>fn(event)).catch(error=>report(OBR,error));
const turn=value=>request(OBR,"turn",{value});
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
window.addEventListener("pagehide",()=>hover(null));
function render() {
  const rows=ordered(items,state).filter(({ token }) => gm || isPublicToken(token));
  const key=JSON.stringify([settings,gm,state.turn,state.round,rows.map(({token:t,roll})=>[t.id,t.name,t.visible,roll,health(t),t.metadata])]);
  if(key===previous) return;
  previous=key;
  document.getElementById("round").textContent="Round "+(state.round??1);
  const side=allegiance(items);
  main.replaceChildren();
  if(!rows.length) main.append(el("p",gm?"Add tokens from the map or request initiative.":"Waiting for initiative…"));
  for(const {token:t,id,roll} of rows) {
    const row=el("div",null,{className:"row",draggable:gm});
    const {hp,max,temp}=health(t), {mode,color}=appearance(t,side(t),settings,gm);
    row.classList.toggle("down",hp===0);
    row.classList.toggle("ghost",!t.visible);
    row.classList.toggle("active",id===state.turn);
    const score=button(roll??"·",()=>{},gm?"Right-click to set initiative":"Initiative");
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
OBR.onReady(run(async()=>{
  gm=await OBR.player.getRole()==="GM";
  if(gm) header.append(button("‹",run(()=>turn(-1)),"Previous turn"),button("›",run(()=>turn(1)),"Next turn"));
  header.append(button("×",close,"Collapse"));
  document.addEventListener("keydown",event=>{
    if(dialog.open) return;
    if(event.key==="Escape") return void close();
    const action=actionForEvent(keyboardProfile(OBR,null).bindings,event)?.id;
    if(gm && ["turn-prev","turn-next"].includes(action)) {
      event.preventDefault();
      if(!event.repeat) run(()=>turn(action==="turn-next"?1:-1))();
    }
  });
  const update=meta=>{
    state=meta[BATTLE]??{};settings={...defaults,...meta[SETTINGS]};
    if(!state.active) return void close();
    render();
  };
  OBR.scene.onReadyChange(()=>void close());
  OBR.player.onChange(player=>{if((player.role==="GM")!==gm) void close();});
  OBR.scene.items.onChange(all=>{items=all.filter(isCharacter);render();});
  OBR.scene.onMetadataChange(update);
  items=await OBR.scene.items.getItems(isCharacter);
  update(await OBR.scene.getMetadata());
}));

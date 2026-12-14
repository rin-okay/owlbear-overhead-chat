import { BATTLE, PLANS, SETTINGS, defaults, playerId } from "./encounter.js?v=4.7.1";
import { centerCombatant } from "./avatar-viewport.js?v=4.7.1";
import { sendHotbarCommand } from "./hotbar.js?v=4.7.1";
import { AVATAR } from "./rules.js?v=4.7.1";
import { saveAvatar, saveAvatarMode } from "./session.js?v=4.7.1";
import { request, report } from "./battle-ui.js?v=4.7.1";
import { playCombatSounds } from "./motif-cues.js?v=4.7.1";
import { toggleTokenLibrary } from "./token-library.js?v=4.7.1";

const command=/^\/(start\s+combat|stop\s+combat|next|prev|o\s+initiative)(?:\s+(.+))?$/i;
export const battleCommand=text=>command.test(text);
export function runBattleCommand(obr,text) {
  const [,verb,argument]=command.exec(text);
  const op=verb.toLowerCase().split(/\s/)[0];
  if(op==="next" || op==="prev") return request(obr,"turn",{value:op==="next"?1:-1});
  return request(obr,op==="o"?"offer":op,{value:argument??""});
}
export function setupBattleChat(obr,{action,blocked,activate}) {
  const toggle=document.querySelector("#initiative-open");
  const catchError=error=>report(obr,error);
  let state={}, plans=[], transition=Promise.resolve(), controlled=false;
  async function panel(event) {
    if(await obr.popover.getWidth(BATTLE).catch(()=>undefined)) return obr.popover.close(BATTLE);
    const [w,h]=await Promise.all([obr.viewport.getWidth(),obr.viewport.getHeight()]);
    const width=Math.min(218,w-12), height=Math.min(innerHeight,h-12);
    const x=event?.screenX ? event.screenX-window.screenX-event.clientX : 12;
    const y=event?.screenY ? event.screenY-window.screenY-event.clientY-(outerHeight-h) : 76;
    const left=x+innerWidth+width+5<=w?x+innerWidth+5:x-width-5;
    await obr.popover.open({id:BATTLE,url:new URL("./initiative.html?v=4.7.1",import.meta.url).href,width,height,
      anchorReference:"POSITION",anchorPosition:{left:Math.max(4,Math.min(w-width-4,left)),top:Math.max(4,Math.min(h-height-4,y))},
      anchorOrigin:{horizontal:"LEFT",vertical:"TOP"},transformOrigin:{horizontal:"LEFT",vertical:"TOP"},
      disableClickAway:true,hidePaper:true,marginThreshold:0});
  }
  toggle.onclick=e=>void panel(e).catch(catchError);
  document.querySelector("#planner-settings").onclick=()=>void toggleTokenLibrary(obr,"settings").catch(catchError);
  async function focus(next,options) {
    if(await obr.player.getRole()!=="GM")return;
    const [t]=next.active && next.turn ? await obr.scene.items.getItems([next.turn]):[];
    if(next.active!==state.active || next.transition!==state.transition || next.turn!==state.turn)return;
    const npc=t && !playerId(t);
    if(t && (npc||options.center)) await centerCombatant(obr,t.id);
    if(npc && t.visible && !t.locked) {
      controlled=true;
      saveAvatarMode("change");
      saveAvatar(t.id);
      await obr.player.setMetadata({[AVATAR]:{tokenId:t.id}});
      await activate(t);
      await sendHotbarCommand(obr,"open-quickbar");
    } else if(controlled) {
      controlled=false;
      saveAvatar(null);
      await obr.player.setMetadata({[AVATAR]:{tokenId:""}});
      await sendHotbarCommand(obr,"close-quickbar");
      await activate(null);
    } else if(t) await activate(null);
    const sound=next.members?.[t?.id]?.sound;
    if(sound && options.soundAll && t.visible) playCombatSounds(obr,[{id:sound}],t.name,obr.player.id);
    else if(sound) {
      const key="io.github.rin-okay.motif-v2";
      const clip=sound.startsWith("$.")?JSON.parse(localStorage.getItem(key+"/spells/"+sound.slice(2)))?.audio:
        {url:new URL("./motif/audio/"+sound+".mp3",import.meta.url).href,volume:.65};
      if(!clip || !clip.url.startsWith("https:"))return;
      const audio=new Audio(clip.url);
      const mix=JSON.parse(localStorage.getItem(key+"/audio-settings")??"{}");
      audio.volume=Math.min(1,clip.volume*(mix.effect??.85));
      audio.currentTime=clip.start??0;
      if(clip.end)audio.ontimeupdate=()=>{if(audio.currentTime>=clip.end)audio.pause();};
      await audio.play();
    }
  }
  function update(metadata,initial=false) {
    const old=state;
    state=metadata[BATTLE]??{};
    plans=metadata[PLANS]??[];
    toggle.hidden=!state.active;
    toggle.textContent="↻ "+(state.round??1);
    if(old.active && !state.active) void obr.popover.close(BATTLE).catch(()=>{});
    if(!initial && (old.transition!==state.transition || old.active!==state.active || old.turn!==state.turn)) {
      const snapshot=state;
      transition=transition.then(()=>focus(snapshot,{...defaults,...metadata[SETTINGS]})).catch(catchError);
    }
  }
  async function ready(open) { update(open?await obr.scene.getMetadata():{},true); }
  obr.scene.onMetadataChange(data=>update(data));
  obr.scene.onReadyChange(open=>void ready(open).catch(catchError));
  void obr.scene.isReady().then(ready).catch(catchError);
  document.addEventListener("keydown",event=>{
    if(!state.active || event.defaultPrevented || event.isComposing || blocked(event))return;
    const key=action(event)?.id;
    if(!key?.startsWith("turn-"))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.repeat)return;
    if(key==="turn-panel")void panel().catch(catchError);
    else if(key==="turn-center") {if(state.turn)void centerCombatant(obr,state.turn).catch(catchError);}
    else void request(obr,"turn",{value:key==="turn-next"?1:-1}).catch(catchError);
  },true);
  return ()=>plans.map(p=>p.name);
}

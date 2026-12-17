import { sendInitiativeCommand, talkListOpen } from "./initiative-window.js?v=4.9.11";
import { BATTLE, PLANS, SETTINGS, combatSpeakers, defaults, initiativeTurnPreview, nextTalkAvatar, playerId, roster, talkListTabDirection } from "./encounter.js?v=4.9.11";
import { centerCombatant } from "./avatar-viewport.js?v=4.9.11";
import { sendHotbarCommand } from "./hotbar.js?v=4.9.11";
import { AVATAR, isPublicToken } from "./rules.js?v=4.9.11";
import { savedAvatar, saveAvatar, saveAvatarMode } from "./session.js?v=4.9.11";
import { request, report } from "./battle-ui.js?v=4.9.11";
import { playCombatSounds } from "./motif-cues.js?v=4.9.11";
import { toggleTokenLibrary } from "./token-library.js?v=4.9.11";
import { isCharacter } from "./token-profile.js?v=4.9.11";

const command=/^\/(start\s+combat|stop\s+combat|next|prev|o\s+initiative)(?:\s+(.+))?$/i;
const resetCommand = /^\/reset(?:\s|$)/i;
export const isTalkListCommand = text => /^\/talklist$/i.test(text);
export const battleCommand = text => command.test(text) || resetCommand.test(text) || isTalkListCommand(text);
export async function runBattleCommand(obr,text) {
  if (isTalkListCommand(text)) {
    if (await obr.player.getRole() !== "GM") throw Error("Only the GM can open the talk list.");
    if (!await obr.scene.isReady()) throw Error("Open a scene to see the talk list.");
    return sendInitiativeCommand(obr, "talklist");
  }
  if (resetCommand.test(text)) {
    const subject = /^\/reset\s+(combat|initiative)$/i.exec(text)?.[1].toLowerCase();
    if (!subject) throw Error("Use /reset combat or /reset initiative.");
    return request(obr, "reset-" + subject);
  }
  const [,verb,argument]=command.exec(text);
  const op=verb.toLowerCase().split(/\s/)[0];
  if(op==="next" || op==="prev") return request(obr,"turn",{value:op==="next"?1:-1});
  return request(obr,op==="o"?"offer":op,{value:argument??""});
}
export function setupBattleChat(obr,{action,blocked,activate,talkListMode,onSpeakersChanged}) {
  const toggle=document.querySelector("#initiative-open");
  const roundBadge = toggle.querySelector(".initiative-round-badge");
  const currentLabel = toggle.querySelector(".initiative-current");
  const nextLabel = toggle.querySelector(".initiative-next");
  const options = document.querySelector("#initiative-options");
  const resetRound = document.querySelector("#initiative-reset-round");
  const catchError=error=>report(obr,error);
  let state={}, plans=[], transition=Promise.resolve(), controlled=false;
  let settings = defaults, items = [], gm = false, sceneRevision = 0, roleUpdated = false;
  const speakers = () => combatSpeakers(items, state);
  const panel = command => void sendInitiativeCommand(obr, command).catch(catchError);
  async function assignAvatar(token, options) {
    await obr.player.setMetadata({ [AVATAR]: { tokenId: token.id } });
    saveAvatar(token.id);
    await activate(token, options);
  }
  function cycleTalkList(direction, mode) {
    transition = transition.then(async () => {
      if (!talkListOpen(obr) || (await obr.player.getRole()) !== "GM" || !await obr.scene.isReady()) return;
      const metadata = await obr.player.getMetadata();
      const currentId = metadata[AVATAR]?.tokenId ?? savedAvatar();
      const token = nextTalkAvatar(speakers(), currentId, direction);
      if (!token || !talkListOpen(obr)) return;
      await assignAvatar(token, { talkList: true, move: mode === "move" });
    }).catch(catchError);
    return transition;
  }
  toggle.onclick = () => panel("toggle");
  function openOptions(event) {
    if (!gm || !state.active) return;
    event.preventDefault();
    event.stopPropagation();
    if (!options.matches(":popover-open")) options.showPopover();
    const { left, bottom, top } = toggle.getBoundingClientRect();
    options.style.left = Math.max(4, Math.min(left, window.innerWidth - options.offsetWidth - 4)) + "px";
    options.style.top = (bottom + options.offsetHeight + 4 <= window.innerHeight
      ? bottom + 4 : Math.max(4, top - options.offsetHeight - 4)) + "px";
    resetRound.focus({ preventScroll: true });
  }
  toggle.addEventListener("contextmenu", openOptions);
  toggle.addEventListener("keydown", event => {
    if (event.key === "ContextMenu" || event.key === "F10" && event.shiftKey) openOptions(event);
  });
  resetRound.onclick = () => {
    options.hidePopover();
    if (gm && state.active) void request(obr, "reset-round").catch(catchError);
  };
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
      await assignAvatar(t);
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
  function updatePreview() {
    toggle.hidden = !state.active;
    if (gm && state.active) toggle.setAttribute("aria-haspopup", "true");
    else {
      toggle.removeAttribute("aria-haspopup");
      if (options.matches(":popover-open")) options.hidePopover();
    }
    if (!state.active) return;
    const { current, next } = initiativeTurnPreview(items, state, settings, gm);
    const round = state.round ?? 1;
    roundBadge.textContent = "⟳" + round;
    currentLabel.textContent = "current: " + (current || "—");
    nextLabel.textContent = "next: " + (next || "—");
    const preview = ["Toggle initiative list", "Round " + round, currentLabel.textContent, nextLabel.textContent];
    toggle.title = preview.join("\n");
    toggle.setAttribute("aria-label", preview.join(", "));
  }
  function setItems(tokens) {
    items = tokens.filter(isCharacter);
    updatePreview();
    onSpeakersChanged();
  }
  function update(metadata,initial=false) {
    const old=state;
    state=metadata[BATTLE]??{};
    plans=metadata[PLANS]??[];
    settings = { ...defaults, ...metadata[SETTINGS] };
    updatePreview();
    onSpeakersChanged();
    if (!old.active && state.active) {
      panel("open");
    }
    if(!initial && (old.transition!==state.transition || old.active!==state.active || old.turn!==state.turn)) {
      const snapshot=state;
      transition=transition.then(()=>focus(snapshot,{...defaults,...metadata[SETTINGS]})).catch(catchError);
    }
  }
  async function ready(open) {
    const revision = ++sceneRevision;
    const metadata = open ? await obr.scene.getMetadata() : {};
    if (revision === sceneRevision) update(metadata, true);
  }
  obr.scene.onMetadataChange(data => { sceneRevision++; update(data); });
  obr.player.onChange(player => {
    roleUpdated = true;
    const next = player.role === "GM";
    if (gm === next) return;
    gm = next;
    updatePreview();
  });
  void obr.player.getRole().then(role => {
    if (roleUpdated) return;
    gm = role === "GM";
    updatePreview();
  }).catch(catchError);
  obr.scene.onReadyChange(open=>void ready(open).catch(catchError));
  void obr.scene.isReady().then(ready).catch(catchError);
  document.addEventListener("keydown",event=>{
    if (gm && talkListOpen(obr)) {
      const direction = talkListTabDirection(event);
      const mode = direction && talkListMode(event);
      if (mode) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) cycleTalkList(direction, mode);
      }
      return;
    }
    if(!state.active || event.defaultPrevented || event.isComposing || blocked(event))return;
    const key=action(event)?.id;
    if(!key?.startsWith("turn-"))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.repeat)return;
    if(key==="turn-panel")panel("toggle");
    else if(key==="turn-center") {if(state.turn)void centerCombatant(obr,state.turn).catch(catchError);}
    else void request(obr,"turn",{value:key==="turn-next"?1:-1}).catch(catchError);
  },true);
  return { setItems, speakers, cycleTalkList, active: () => state.active === true, profiles: () => plans.map(plan => plan.name),
    speaker: id => roster(items, state).find(token => token.id === id && isPublicToken(token)) };
}

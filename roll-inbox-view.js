import { openCombatChannel } from "./combat-log.js?v=4.8.35";
import { rollLabel, visibleTabs } from "./roll-inbox.js?v=4.8.35";

export function setupRollInboxView(obr,root,execute,preview,restoreFocus,report,onOffers){
  const client=crypto.randomUUID();
  let channel,items=[],signature;
  let availableOffers = new Set();
  const waiting=new Map();
  const tooltip = root && document.createElement("span");
  let activePreview;
  let batch;
  const options = root && document.createElement("div");
  if (options) {
    options.className = "roll-inbox-options";
    options.setAttribute("popover", "auto");
  }
  if (tooltip) {
    tooltip.id = "roll-inbox-tooltip";
    tooltip.className = "roll-inbox-tooltip";
    tooltip.setAttribute("role", "tooltip");
    tooltip.hidden = true;
  }
  function hidePreview(button) {
    if (!activePreview || (button && activePreview.button !== button)) return;
    activePreview.button.removeAttribute("aria-describedby");
    activePreview = undefined;
    tooltip.hidden = true;
  }
  function showPreview(button, key) {
    if (activePreview?.button === button) return;
    hidePreview();
    activePreview = { button, request: crypto.randomUUID() };
    channel?.postMessage({ type: "roll-inbox-preview", key, request: activePreview.request });
  }
  async function renderPreview({ request, job }) {
    const current = activePreview;
    if (!current || current.request !== request || !job) return;
    const notation = await preview(job);
    if (!notation || current !== activePreview || !current.button.isConnected) return;
    tooltip.textContent = current.button.getAttribute("aria-label") + " · " + notation;
    tooltip.style.top = (current.button.getBoundingClientRect().bottom - root.getBoundingClientRect().top + 4) + "px";
    tooltip.hidden = false;
    current.button.setAttribute("aria-describedby", tooltip.id);
  }
  function take(key, mode = "normal", request) {
    channel?.postMessage({ type: "roll-inbox-take", client, key, mode, request });
  }
  function advanceBatch() {
    const key = batch.keys.shift();
    if (!key) {
      batch = undefined;
      return;
    }
    batch.request = crypto.randomUUID();
    take(key, "normal", batch.request);
  }
  function rollAll() {
    if (batch || !channel) return;
    batch = { keys: items.map(item => item.key) };
    advanceBatch();
  }
  function clearAll() {
    batch = undefined;
    channel?.postMessage({ type: "roll-inbox-dismiss-all" });
  }
  function bindOptions(button, getChoices) {
    const open = event => {
      event.preventDefault();
      event.stopPropagation();
      hidePreview();
      options.replaceChildren(...getChoices().map(({ label, action, hint }) => {
        const choice = document.createElement("button");
        choice.type = "button";
        choice.textContent = label;
        choice.disabled = !action;
        if (hint) choice.title = hint;
        choice.onclick = () => {
          options.hidePopover();
          action();
          restoreFocus?.();
        };
        return choice;
      }));
      if (!options.matches(":popover-open")) options.showPopover();
      const { left, bottom, top } = button.getBoundingClientRect();
      options.style.left = Math.max(4, Math.min(left, window.innerWidth - options.offsetWidth - 4)) + "px";
      options.style.top = (bottom + options.offsetHeight + 4 <= window.innerHeight
        ? bottom + 4 : Math.max(4, top - options.offsetHeight - 4)) + "px";
      options.querySelector("button:enabled")?.focus({ preventScroll: true });
    };
    button.setAttribute("aria-haspopup", "true");
    button.addEventListener("contextmenu", open);
    button.addEventListener("keydown", event => {
      if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey) || event.key === "ArrowDown") open(event);
    });
    return open;
  }
  function diceTab() {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "roll-inbox-tab roll-inbox-controls";
    button.textContent = "⚄";
    button.title = "Pending roll options";
    button.setAttribute("aria-label", button.title);
    button.addEventListener("mousedown", event => event.preventDefault());
    button.onclick = bindOptions(button, () => [
      { label: "Roll all", action: batch ? undefined : rollAll },
      { label: "Clear all", action: clearAll },
    ]);
    return button;
  }
  function validate(key, claimId){
    return new Promise((resolve,reject)=>{
      if(!channel)return reject(Error("Roll queue disconnected."));
      const request=crypto.randomUUID();
      const timer=setTimeout(()=>{waiting.delete(request);reject(Error("Roll queue unavailable."));},3000);
      waiting.set(request,valid=>{clearTimeout(timer);if(valid)resolve();else reject(Error("This roll is no longer pending."));});
      channel.postMessage({ type: "roll-inbox-check", request, key, claimId, client });
    });
  }
  function tab(item,index){
    const b=document.createElement("button");
    b.type="button";
    b.className="roll-inbox-tab"+(index===0?" roll-inbox-next":"");
    if (item.critical) b.classList.add("roll-inbox-critical");
    b.textContent=item.action==="Escape" && item.kind==="offer-check" ? "escape" : item.ability==="initiative"?"init":rollLabel(item.kind);
    const label=[item.tokenName,item.action,item.ability?.toUpperCase(),item.critical ? "critical damage" : rollLabel(item.kind),
      item.concentrationIndex===undefined?"":"concentration "+(item.concentrationIndex+1)].filter(Boolean).join(" · ");
    b.setAttribute("aria-label",label);
    b.addEventListener("mouseenter", () => showPreview(b, item.key));
    b.addEventListener("mouseleave", () => hidePreview(b));
    b.addEventListener("focus", () => showPreview(b, item.key));
    b.addEventListener("blur", () => hidePreview(b));
    b.addEventListener("mousedown",e=>e.preventDefault());
    b.onclick=()=>{take(item.key);restoreFocus?.();};
    bindOptions(b, () => {
      const remove = { label: "Remove", action: () => {
        if (batch) batch.keys = batch.keys.filter(key => key !== item.key);
        channel?.postMessage({ type: "roll-inbox-dismiss", key: item.key });
      } };
      if (item.kind === "damage") {
        const hint = "Advantage and disadvantage apply to d20 rolls.";
        return [{ label: "Roll damage", action: () => take(item.key) },
          { label: "Advantage", hint }, { label: "Disadvantage", hint }, remove];
      }
      return [
        { label: "Advantage", action: () => take(item.key, "advantage") },
        { label: "Disadvantage", action: () => take(item.key, "disadvantage") },
        remove,
      ];
    });
    return b;
  }
  function render(){
    if(!root)return;
    root.hidden=!items.length;
    const next=JSON.stringify(items);
    if(next===signature)return;
    signature=next;
    hidePreview();
    if (options.matches(":popover-open")) options.hidePopover();
    root.replaceChildren(...(items.length ? [diceTab()] : []), ...visibleTabs(items).map((item,index)=>{
      if(!item.overflow)return tab(item,index);
      const wrapper=document.createElement("div");
      wrapper.className="roll-inbox-overflow";
      const b=document.createElement("button");
      b.type="button";b.className="roll-inbox-tab";b.textContent="+"+item.overflow;
      b.title=item.overflow+" more pending rolls";
      b.setAttribute("aria-label",b.title);b.setAttribute("aria-expanded","false");
      const menu=document.createElement("div");
      menu.className="roll-inbox-menu";
      menu.append(...items.slice(-item.overflow).map(item=>tab(item,-1)));
      b.onclick=()=>{const open=wrapper.classList.toggle("expanded");b.setAttribute("aria-expanded",String(open));};
      b.addEventListener("contextmenu", event => {
        event.preventDefault();
        wrapper.classList.add("expanded");
        b.setAttribute("aria-expanded", "true");
      });
      wrapper.addEventListener("mouseleave",()=>{wrapper.classList.remove("expanded");b.setAttribute("aria-expanded","false");});
      wrapper.append(b,menu);return wrapper;
    }), tooltip, options);
  }
  void openCombatChannel(obr).then(value=>{
    channel=value;
    channel.onmessage=({data})=>{
      if (data?.type === "roll-inbox-preview-result") void renderPreview(data).catch(() => {});
      if (data?.type === "roll-inbox-state") {
        items = data.items;
        availableOffers = new Set(data.availableOffers);
        render();
        onOffers?.();
      }
      if(data?.type==="roll-inbox-checked"){const resolve=waiting.get(data.request);waiting.delete(data.request);resolve?.(data.valid);}
      if (data?.type === "roll-inbox-skipped" && data.client === client && batch && batch.request === data.request) advanceBatch();
      if(data?.type==="roll-inbox-start"&&data.client===client){
        const { job, claimId, mode, request } = data;
        const finish = completed => channel?.postMessage({ type: "roll-inbox-finish", key: job.key, client, claimId, completed });
        void Promise.resolve().then(() => execute(job, () => validate(job.key, claimId), mode))
          .then(() => finish(true)).catch(error => {
            finish(false);
            report?.(error);
          }).finally(() => {
            if (batch && batch.request === request) advanceBatch();
          });
      }
    };
    channel.postMessage({type:"roll-inbox-history"});
    window.addEventListener("pagehide",()=>{channel?.close();channel=undefined;},{once:true});
  }).catch(report);
  return {
    next: () => take(),
    canTakeOffer: key => availableOffers.has(key),
    takeOffer: (key, mode) => {
      if (!availableOffers.has(key)) return;
      channel?.postMessage({ type: "roll-inbox-take", client, key, mode, fromChat: true });
      restoreFocus?.();
    },
  };
}

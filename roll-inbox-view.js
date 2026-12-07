import { openCombatChannel } from "./combat-log.js?v=4.5.10";
import { rollLabel, visibleTabs } from "./roll-inbox.js?v=4.5.10";

export function setupRollInboxView(obr,root,execute,preview,restoreFocus,report){
  const client=crypto.randomUUID();
  let channel,items=[],signature;
  const waiting=new Map();
  const tooltip = root && document.createElement("span");
  let activePreview;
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
  const take=key=>channel?.postMessage({type:"roll-inbox-take",client,key});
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
    b.textContent=rollLabel(item.kind);
    const label=[item.tokenName,item.action,item.ability?.toUpperCase(),rollLabel(item.kind),
      item.concentrationIndex===undefined?"":"concentration "+(item.concentrationIndex+1)].filter(Boolean).join(" · ");
    b.setAttribute("aria-label",label);
    b.addEventListener("mouseenter", () => showPreview(b, item.key));
    b.addEventListener("mouseleave", () => hidePreview(b));
    b.addEventListener("focus", () => showPreview(b, item.key));
    b.addEventListener("blur", () => hidePreview(b));
    b.addEventListener("mousedown",e=>e.preventDefault());
    b.onclick=()=>{take(item.key);restoreFocus?.();};
    return b;
  }
  function render(){
    if(!root)return;
    root.hidden=!items.length;
    const next=JSON.stringify(items);
    if(next===signature)return;
    signature=next;
    hidePreview();
    root.replaceChildren(...visibleTabs(items).map((item,index)=>{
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
      wrapper.addEventListener("mouseleave",()=>{wrapper.classList.remove("expanded");b.setAttribute("aria-expanded","false");});
      wrapper.append(b,menu);return wrapper;
    }), tooltip);
  }
  void openCombatChannel(obr).then(value=>{
    channel=value;
    channel.onmessage=({data})=>{
      if (data?.type === "roll-inbox-preview-result") void renderPreview(data).catch(() => {});
      if(data?.type==="roll-inbox-state"){items=data.items;render();}
      if(data?.type==="roll-inbox-checked"){const resolve=waiting.get(data.request);waiting.delete(data.request);resolve?.(data.valid);}
      if(data?.type==="roll-inbox-start"&&data.client===client){
        const { job, claimId } = data;
        const finish = completed => channel?.postMessage({ type: "roll-inbox-finish", key: job.key, client, claimId, completed });
        void Promise.resolve().then(() => execute(job, () => validate(job.key, claimId)))
          .then(() => finish(true)).catch(error => {
            finish(false);
            report?.(error);
          });
      }
    };
    channel.postMessage({type:"roll-inbox-history"});
    window.addEventListener("pagehide",()=>{channel?.close();channel=undefined;},{once:true});
  }).catch(report);
  return {next:()=>take()};
}

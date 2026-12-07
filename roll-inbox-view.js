import { openCombatChannel } from "./combat-log.js?v=4.5.8";
import { rollLabel, visibleTabs } from "./roll-inbox.js?v=4.5.8";

export async function addStandaloneRoll(obr,{tokenId,kind,ability,mode="normal"}){
  const channel=await openCombatChannel(obr);
  const request=crypto.randomUUID();
  let timeout;
  try{
    await new Promise((resolve,reject)=>{
      timeout=setTimeout(()=>reject(Error("Roll queue unavailable. Try again.")),3000);
      channel.onmessage=({data})=>{
        if(data?.type!=="roll-inbox-added" || data.request!==request)return;
        if(data.allowed)resolve();else reject(Error("You can only queue rolls for a character you control."));
      };
      channel.postMessage({type:"roll-inbox-add",request,tokenId,kind,ability,mode});
    });
  }finally{clearTimeout(timeout);channel.close();}
}

export function setupRollInboxView(obr,root,execute,restoreFocus,report){
  const client=crypto.randomUUID();
  let channel,items=[],signature;
  const waiting=new Map();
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
    b.title=[item.tokenName,item.action,item.ability?.toUpperCase(),rollLabel(item.kind),
      item.concentrationIndex===undefined?"":"concentration "+(item.concentrationIndex+1)].filter(Boolean).join(" · ");
    b.setAttribute("aria-label",b.title);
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
      menu.append(...items.slice(3).map(item=>tab(item,-1)));
      b.onclick=()=>{const open=wrapper.classList.toggle("expanded");b.setAttribute("aria-expanded",String(open));};
      wrapper.addEventListener("mouseleave",()=>{wrapper.classList.remove("expanded");b.setAttribute("aria-expanded","false");});
      wrapper.append(b,menu);return wrapper;
    }));
  }
  void openCombatChannel(obr).then(value=>{
    channel=value;
    channel.onmessage=({data})=>{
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

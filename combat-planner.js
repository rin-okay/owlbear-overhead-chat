import { BATTLE, SETTINGS, PLANS, defaults, playerId, roster } from "./encounter.js?v=4.7.18";
import { button, el, field, modes, positions, request, report } from "./battle-ui.js?v=4.7.18";
import { motifSoundEffects } from "./motif-cues.js?v=4.7.18";
import { isCharacter } from "./token-profile.js?v=4.7.18";

export function setupPlanner(obr,initial) {
  const root = document.getElementById("planner");
  const tabs = document.getElementById("planner-tabs");
  let tab, version = 0;
  const collapsedByProfile = new Map();
  const run = fn => () => Promise.resolve().then(fn).catch(e => report(obr,e));
  async function show(page,selected) {
    const revision = ++version;
    tab = page;
    document.body.classList.toggle("planning",page!=="Library");
    for (const b of tabs.children) b.setAttribute("aria-pressed",b.textContent===page);
    root.replaceChildren();
    if (page==="Library") return;
    const [meta,items,selectedIds] = await Promise.all([obr.scene.getMetadata(),obr.scene.items.getItems(isCharacter),obr.player.getSelection()]);
    if (revision !== version) return;
    const settings = {...defaults,...meta[SETTINGS]}, state = meta[BATTLE] ?? {};
    const plans = structuredClone(meta[PLANS] ?? []);
    const refresh = () => show(page,selected);
    const save = async (name) => {
      if (JSON.stringify((await obr.scene.getMetadata())[PLANS] ?? []) !== JSON.stringify(meta[PLANS] ?? []))
        throw Error("The planner changed. Reload the tab before saving.");
      if (revision!==version) throw Error("Reopen this scene.");
      await request(obr,"plans",{value:plans});
      if (collapsedByProfile.has(selected)) collapsedByProfile.set(name, new Set(collapsedByProfile.get(selected)));
      await show(page,name);
    };
    const section = text => root.append(el("h3",text));
    if (page==="Settings") {
      section("Player view · health");
      for (const [key,label] of [["pc","Player"],["ally","Allied NPC"],["enemy","Enemy"]]) {
        field(root,label,settings[key],modes,v=>settings[key]=v);
        field(root,label+" color",settings[key+"Color"],"color",v=>settings[key+"Color"]=v);
      }
      field(root,"Position",settings.position,positions,v=>settings.position=v);
      field(root,"Outside combat",settings.outside,[["off","Off"],["injured","Injured PCs"],["all","Everyone"]],v=>settings.outside=v);
      for (const [key,title,min,max] of [["thickness","Thickness",2,16],["opacity","Opacity %",10,100]]) {
        const control = field(root,title,settings[key],"number",v=>settings[key]=Math.max(min,Math.min(max,v)));
        control.min=min; control.max=max;
      }
      for (const [key,title] of Object.entries({hideFull:"Hide full bars",lastHit:"Show previous hit",playerHP:"Players edit their own HP",
        pulse:"Pulse turn ring",center:"Center player turns",skip:"Skip downed NPCs",soundAll:"Selection sound for everyone",
        players:"Generic start · ask players",monsters:"Generic start · ask NPCs"}))
        field(root,title,settings[key],"checkbox",v=>settings[key]=v);
      root.append(button("Save settings",run(async()=>{await request(obr,"settings",{value:settings}); await refresh(); await obr.notification.show("Combat settings saved.");})));
      section("Initiative");
      root.append(el("p","Stopping combat keeps the order, round and scores. Reset between encounters to return to the default player roster."),
        button("Reset initiative",run(async()=>{if (confirm("Clear saved rolls and return to the player roster?")) {await request(obr,"reset");await refresh();}})));
      return;
    }
    const pick = el("select");
    pick.add(new Option("New encounter…",""));
    for (const p of plans) pick.add(new Option(p.name,p.name));
    pick.value = selected ?? "";
    pick.onchange = run(()=>show(page,pick.value));
    root.append(pick);
    const plan = plans.find(p=>p.name===selected);
    const collapsed = collapsedByProfile.get(selected) ?? new Set();
    collapsedByProfile.set(selected, collapsed);
    const draft = structuredClone(plan ?? {name:"",members:{},tracks:[],players:true,monsters:true});
    const commit = async duplicate => {
      const name = draft.name.trim();
      if (!name || name.length>60 || plans.some(p=>(duplicate || p!==plan) && p.name.toLowerCase()===name.toLowerCase()))
        throw Error("Enter a unique encounter name, up to 60 characters.");
      draft.name = name;
      if (plan && !duplicate) plans[plans.indexOf(plan)]=draft;
      else plans.push(draft);
      await save(name);
    };
    field(root,"Name",draft.name,"text",v=>draft.name=v);
    const actions = el("div",null,{className:"plan-actions"});
    actions.append(button("Save",run(()=>commit(false))),button("Save & start",run(async()=>{
      await commit(false); await request(obr,"start",{value:draft.name});
    })));
    if (plan) actions.append(button("Duplicate",run(async()=>{draft.name+=" copy";await commit(true);})),
      button("Delete",run(async()=>{if(confirm("Delete "+plan.name+"?")) { plans.splice(plans.indexOf(plan),1);collapsedByProfile.delete(selected);await save(""); }})));
    root.append(actions);
    section("On start");
    for (const [key,label] of [["players","Request player rolls"],["monsters","Request monster rolls"]])
      field(root,label,draft[key],"checkbox",v=>draft[key]=v);
    const sounds = [["","None"],...motifSoundEffects()];
    field(root,"Opening sound",draft.intro,sounds,v=>draft.intro=v);
    const tracks = [["iron-pulse","Iron Pulse"],["stillwater","Stillwater"],["lantern-lane","Lantern Lane"],["lantern-mist","Lantern Mist"]];
    const base="io.github.rin-okay.motif-v2";
    try {
      for (const id of JSON.parse(localStorage.getItem(base+"/spell-list") ?? "[]")) {
        const clip=JSON.parse(localStorage.getItem(base+"/spells/"+id));
        if (clip?.audio?.category==="music") tracks.push(["$."+id,clip.name]);
      }
    } catch {}
    const list=el("div");
    function playlist() {
      list.replaceChildren(...draft.tracks.map((id,i)=>button((i+1)+". "+(new Map(tracks).get(id) ?? "Missing track")+" ×",()=>{
        draft.tracks.splice(i,1);playlist();
      },"Remove track")));
    }
    const track=field(root,"Loop playlist","",[["","Add track…"],...tracks],v=>{
      if (v) draft.tracks.push(v);
      track.value="";playlist();
    });
    root.append(list);playlist();
    section("Participants");
    root.append(el("p","Check a token to include it. Matching group names share one roll. Set a fixed score on one member or leave blank to roll. Reserves wait until added."));
    const rows=el("div"), search=el("input",null,{type:"search",placeholder:"Find a scene token…"});
    const add = ids => {for(const id of ids) draft.members[id] ??= {}; render();};
    root.append(search,button("Add selected ("+(selectedIds?.length??0)+")",()=>add(items.filter(t=>selectedIds?.includes(t.id)).map(t=>t.id))),
      button("Add PCs",()=>add(roster(items,{}).map(t=>t.id))),button("Pre-roll NPCs",run(async()=>{
        const {checkNotation}=await import("./saving-throws.js?v=4.7.18");
        const {scoreDice,parseDice}=await import("./dice.js?v=4.7.18");
        const groups=new Map();
        for(const t of items) {
          const m=draft.members[t.id];
          if (!m || playerId(t)) continue;
          m.fixed=(m.group ? groups.get(m.group) : undefined) ?? scoreDice(parseDice(checkNotation(t,"initiative"))).total;
          if(m.group) groups.set(m.group,m.fixed);
        }
        render();
      })),rows);
    search.oninput=()=>render();
    function render() {
      rows.replaceChildren();
      for (const id of Object.keys(draft.members)) if(!items.some(t=>t.id===id))
        rows.append(button("Missing token "+id.slice(0,8)+" · remove",()=>{delete draft.members[id];render();}));
      for (const t of [...items].sort((a,b)=>Number(!!draft.members[b.id])-Number(!!draft.members[a.id]) || a.name.localeCompare(b.name))) {
        if(!t.name.toLowerCase().includes(search.value.toLowerCase())) continue;
        const box = el("div",null,{className:"plan-member"}), m=draft.members[t.id];
        rows.append(box);
        const heading = el("div", null, { className: "plan-member-heading" });
        box.append(heading);
        const name = t.name || "Character";
        field(heading, name + (t.visible ? "" : " · hidden") + " · " + t.id.slice(0,4), !!m, "checkbox", included => {
          if (included) draft.members[t.id] = {};
          else delete draft.members[t.id];
          collapsed.delete(t.id);
          render();
        });
        if (!m) continue;

        const details = el("div", null, { id: "plan-settings-" + t.id });
        const toggle = button("", () => {
          if (collapsed.has(t.id)) collapsed.delete(t.id);
          else collapsed.add(t.id);
          updateDisclosure();
        });
        toggle.setAttribute("aria-controls", details.id);
        function updateDisclosure() {
          details.hidden = collapsed.has(t.id);
          toggle.textContent = details.hidden ? "▸" : "▾";
          const label = (details.hidden ? "Expand settings for " : "Collapse settings for ") + name;
          toggle.title = label;
          toggle.setAttribute("aria-label", label);
          toggle.setAttribute("aria-expanded", String(!details.hidden));
        }
        updateDisclosure();
        heading.append(toggle);
        box.append(details);
        field(details,"Group",m.group,"text",v=>m.group=v.trim().toLowerCase());
        field(details,"Fixed initiative",m.fixed,"number",v=>m.fixed=v);
        field(details,"Reveal on entry",m.reveal,"checkbox",v=>m.reveal=v);
        field(details,"Reserve",m.reserve,"checkbox",v=>m.reserve=v);
        field(details,"Selection sound",m.sound,sounds,v=>m.sound=v);
        if(state.active && !roster(items,state).some(x=>x.id===t.id)) details.append(button("Join now",run(async()=>{
          await request(obr,"include",{ids:[t.id],value:true});await refresh();
        })));
      }
    }
    render();
  }
  for(const page of ["Library","Combat planner","Settings"]) tabs.append(button(page,run(()=>show(page))));
  obr.scene.onReadyChange(ready=>{version++; collapsedByProfile.clear(); root.replaceChildren();if(ready) run(()=>show(tab))();});
  run(()=>show(initial==="settings"?"Settings":initial==="planner"?"Combat planner":"Library"))();
}

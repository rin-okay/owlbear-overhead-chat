import { BATTLE, SETTINGS, defaults, roster, allegiance, appearance, fraction } from "./encounter.js?v=4.9.11";
import { health, LAST_HIT } from "./combat-health.js?v=4.9.11";
import { callHost } from "./hosting-rpc.js?v=4.9.11";
import { isCharacter } from "./token-profile.js?v=4.9.11";

export function setupBattleMap(obr, shape, buildPath, command, announce) {
  let tokens = [], state = {}, settings = defaults, gm = false, dpi = 150, epoch = 0;
  let menuKey, scheduled = false, work = Promise.resolve(), ring, pulse;
  const drawn = new Map();
  let hover;
  const ownConnection = obr.player.getConnectionId();
  obr.broadcast.onMessage(BATTLE+"/hover",async ({connectionId,data})=>{
    if(connectionId!==await ownConnection) return;
    hover=data?.id;
    schedule();
  });
  const report = error => console.warn("Combat display",error);
  async function menu() {
    const ids = new Set(roster(tokens,state).map(t => t.id));
    const key = JSON.stringify([...ids].sort());
    if (key === menuKey) return;
    const common = [{key:"type",value:"IMAGE"},{key:"layer",value:"CHARACTER"}];
    const icon = new URL("./combat.svg",import.meta.url).href;
    const choice = (label,every) => ({icon,label,filter:{min:1,roles:["GM"],every}});
    if (menuKey !== undefined) await obr.contextMenu.remove(BATTLE);
    await obr.contextMenu.create({id:BATTLE,icons:[
      choice("Add to combat",[...common,...[...ids].map(value => ({key:"id",operator:"!=",value}))]),
      choice("Remove from combat",common)
    ],onClick:({items}) => {
      const selected = items.map(t => t.id);
      void callHost(obr,"encounter",{op:"include",ids:selected,value:!selected.some(id => ids.has(id))})
        .catch(error => obr.notification.show(error.message));
    }});
    menuKey = key;
  }
  function pieces(t, bounds, style, size, active, show) {
    const out = [], {hp,max,temp} = health(t), origin = bounds?.center ?? t.position;
    function attach(builder, name, position, color, opacity) {
      const piece = builder.name(name).position(position).layer("ATTACHMENT").attachedTo(t.id)
        .fillColor(color).fillOpacity(opacity).locked(true).disableHit(true).build();
      piece.disableAttachmentBehavior = ["ROTATION", "SCALE", "COPY", "LOCKED"];
      piece.zIndex = out.length + 1;
      piece.disableAutoZIndex = true;
      out.push(piece);
      return piece;
    }
    function add(name, w, h, x, y, color, opacity = 1, circle = false, stroke = 0) {
      const builder = shape().shapeType(circle ? "CIRCLE" : "RECTANGLE").width(w).height(h)
        .strokeColor(color).strokeWidth(stroke).strokeOpacity(stroke ? 1 : 0);
      return attach(builder, name, { x: origin.x + x, y: origin.y + y }, color, opacity);
    }
    if (hover===t.id) add("Initiative preview",size*1.2,size*1.2,0,0,"#ddc9fa",0,true,dpi*.018);
    if (active) {
      const d = size * 1.11;
      ring = add("Current turn",d,d,0,0,style.color,0,true,dpi*0.035).id;
      add("Turn pointer",dpi*.075,dpi*.075,0,-d/2,"#fff5cd",1,true);
    }
    if (hp === 0) {
      const arm = size * .30;
      const mark = buildPath().commands([
        [command.MOVE, -arm, -arm], [command.LINE, arm, arm],
        [command.MOVE, -arm, arm], [command.LINE, arm, -arm],
      ]).strokeColor("#ef3038").strokeWidth(size * .065).strokeOpacity(1);
      attach(mark, "Down", origin, "#ef3038", 0);
    }
    if (show && max > 0 && hp != null && style.mode !== "hidden" && !(settings.hideFull && hp >= max && !temp)) {
      const w = size*.84, h = dpi*settings.thickness/100*Math.sqrt(size/dpi);
      const above = style.position === "above";
      const direction = above ? -1 : 1;
      // Use the artwork's unrotated footprint rather than its changing world bounds.
      const { width: artWidth, height: artHeight } = t.image ?? {};
      const { dpi: artDpi, offset } = t.grid ?? {};
      const validArt = [artWidth, artHeight, artDpi].every(value => Number.isFinite(value) && value > 0);
      const scaleX = dpi / artDpi * Math.abs(t.scale?.x ?? 1);
      const scaleY = dpi / artDpi * Math.abs(t.scale?.y ?? 1);
      const anchor = validArt ? {
        x: t.position.x + (artWidth / 2 - (offset?.x ?? artWidth / 2)) * scaleX,
        y: t.position.y + (artHeight / 2 - (offset?.y ?? artHeight / 2)) * scaleY,
      } : t.position;
      const halfHeight = validArt ? artHeight * scaleY / 2 : size / 2;
      const y = direction * (halfHeight + size * .06 + h);
      function segment(name, left, right, top, bottom, color, opacity) {
        if (right <= left) return;
        const builder = buildPath().commands([
          [command.MOVE, left, top], [command.LINE, right, top],
          [command.LINE, right, bottom], [command.LINE, left, bottom], [command.CLOSE],
        ]).strokeOpacity(0);
        attach(builder, name, anchor, color, opacity);
      }
      const width = n => w*fraction(n,max,style.mode);
      const alpha = settings.opacity/100, fill = width(hp);
      const hit = t.metadata[LAST_HIT];
      const left = -w / 2;
      const top = y - h / 2, bottom = y + h / 2;
      const inset = h * .16;
      const edgeOfFill = left + fill;
      segment("HP track", left - inset, left + w + inset, top - inset, bottom + inset, hp === 0 ? "#000000" : "#09090e", alpha);
      if (hp === 0) return out;
      if (settings.lastHit && hit?.hp === hp && width(hit.previous) > fill) {
        segment("Last hit", edgeOfFill, left + width(hit.previous), top, bottom, style.color, alpha * .33);
        segment("HP boundary", edgeOfFill - h * .09, edgeOfFill + h * .09, top, bottom, "#fff4df", alpha);
      }
      segment("HP", left, edgeOfFill, top, bottom, style.color, alpha);
      if (temp) segment("Temporary HP", left, left + width(temp), y - h * .58, y - h * .26, "#91e9ff", alpha);
    }
    return out;
  }
  async function draw(version) {
    if (version !== epoch) return;
    if (gm) await menu().catch(report);
    const side = allegiance(tokens), next = new Map(), remove = [], add = [], rebuild = [];
    for (const t of tokens) {
      if (!t.visible) continue;
      const kind = side(t), style = appearance(t,kind,settings,gm), {hp,max} = health(t);
      const active = state.active && state.turn === t.id;
      const show = state.active || settings.outside === "all" ||
        settings.outside === "injured" && kind === "pc" && hp < max;
      if (hover!==t.id && !active && hp !== 0 && !(show && max)) continue;
      const size = dpi*Math.max(1,Math.round((t.image?.width/t.grid?.dpi || 1)*Math.abs(t.scale?.x ?? 1)));
      const needsBounds = hover === t.id || active || hp === 0;
      // Attached shapes follow translation. Only artwork-centered markers depend on rotation.
      const transform = needsBounds ? [t.scale, t.rotation] : [Math.abs(t.scale?.x ?? 1), Math.abs(t.scale?.y ?? 1)];
      const key = JSON.stringify([size,dpi,t.image?.width,t.image?.height,t.grid,transform,
        active,hover===t.id,show,style,health(t),t.metadata[LAST_HIT],settings]);
      if (drawn.get(t.id)?.key === key) { next.set(t.id,drawn.get(t.id)); continue; }
      rebuild.push({ token: t, key, style, size, active, show, needsBounds });
    }
    const bounds = await Promise.all(rebuild.map(({ token, needsBounds }) => needsBounds ?
      obr.scene.items.getItemBounds([token.id]).catch(() => null) : undefined));
    if (version !== epoch) return;
    for (const [index, { token, key, style, size, active, show }] of rebuild.entries()) {
      const list = pieces(token,bounds[index],style,size,active,show);
      add.push(...list);
      next.set(token.id,{key,ids:list.map(i => i.id)});
    }
    for (const [id,old] of drawn) if (next.get(id)!==old) remove.push(...old.ids);
    if (version !== epoch) return;
    if (remove.length) await obr.scene.local.deleteItems(remove);
    if (version !== epoch) return;
    if (add.length) await obr.scene.local.addItems(add);
    if (version !== epoch) return;
    drawn.clear();
    for (const [id,item] of next) drawn.set(id,item);
    if (!drawn.get(state.turn)?.ids.includes(ring)) ring = null;
    if (!ring || !settings.pulse) { clearInterval(pulse); pulse = null; }
    else if (!pulse) pulse = setInterval(() => {
      if (ring) void obr.scene.local.updateItems([ring], ([item]) => {
        if (item) item.style.strokeOpacity = .73+.26*Math.sin(Date.now()/480);
      }).catch(report);
    },140);
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    const version = epoch;
    work = work.then(() => { scheduled = false; return draw(version); }).catch(report);
  }
  function metadata(data, initial=false) {
    const previous = state.transition;
    state = data[BATTLE] ?? {};
    settings = {...defaults,...data[SETTINGS]};
    if (!initial && state.transition && previous !== state.transition) {
      for (const n of state.notices ?? []) {
        const t = tokens.find(t => t.id === n.token);
        if (t && (gm || t.visible)) announce({id:"expiry:"+n.instance,name:t.name,text:n.text,localNotice:!t.visible});
      }
    }
    schedule();
  }
  async function load(ready) {
    const version = ++epoch;
    drawn.clear(); tokens=[]; state={}; ring=null; clearInterval(pulse); pulse=null;
    if (!ready) return;
    const [items,data,role,scale] = await Promise.all([obr.scene.items.getItems(isCharacter),obr.scene.getMetadata(),obr.player.getRole(),obr.scene.grid.getDpi()]);
    if (version !== epoch) return;
    gm = role === "GM"; tokens=items; dpi=scale; metadata(data,true);
  }
  obr.scene.onReadyChange(ready => void load(ready).catch(report));
  obr.scene.onMetadataChange(data => metadata(data));
  obr.scene.items.onChange(items => { tokens=items.filter(isCharacter); schedule(); });
  obr.scene.grid.onChange(grid => { dpi=grid.dpi; schedule(); });
  obr.player.onChange(player => { gm=player.role==="GM"; schedule(); });
  void obr.scene.isReady().then(load).catch(report);
}

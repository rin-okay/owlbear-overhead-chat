import K from "../obr.js";
const w = "io.github.rin-okay.motif-v2";
new URL("/owlbear-overhead-chat/motif/", window.location.origin).href;
const T = { radius: 8, walls: !1 }, _ = (t) => typeof t == "number" && Number.isFinite(t) && t >= 0.1 && t <= 1e3;
function L(t) {
  const n = t;
  return !!(n && _(n.radius) && typeof n.walls == "boolean");
}
function q(t) {
  const n = t;
  return !!(n && typeof n.sourceId == "string" && n.sourceId.length > 0 && n.sourceId.length <= 128);
}
function U(t, n) {
  const a = L(t) ? t : L(n) ? n : T;
  return { radius: a.radius, walls: a.walls };
}
function V(t, { radius: n, minDistance: a = 0, min: s, max: e }, o = 3) {
  if (!Number.isFinite(t) || t > n) return 0;
  const i = Math.max(0, (t - a) / (n - a));
  return (s + (e - s) * (1 - i) / (1 + o * i)) / 100;
}
function X(t, n, a, s = () => !1) {
  return t <= 0 ? t : s() ? 0 : n === 100 ? t : t * (n / 100) ** a(n === 0);
}
const O = (t) => t === "top-down" || t === "side-facing" || t === "face", R = (t, n) => n ? "top-down" : t ? "side-facing" : "face", C = (t, n, a) => JSON.stringify([t, n, a]), B = ["chat.overhead.token-style", "chat.overhead.movement-mode", "chat.overhead.auto-mirror-token", "chat.overhead.auto-mirror-token-y"];
function ct(t, n, a = globalThis.localStorage) {
  try {
    const [s, e, o, i] = B.map((r) => a.getItem(C(r, t, n)));
    return { mode: e === "forward" ? "forward" : "directional", style: O(s) ? s : R(o !== "off", i === "on") };
  } catch {
    return { mode: "directional", style: "side-facing" };
  }
}
function lt(t, n, a) {
  return t === null || B.some((s) => t === C(s, n, a));
}
const S = { pan: 0, rear: 0 }, A = (t) => Math.abs(t) < 1e-7 || !Number.isFinite(t) ? 0 : Math.max(-1, Math.min(1, t));
function ut(t, n, a, s, e = !1) {
  var v;
  if (e) return S;
  const o = t.x - n.position.x, i = t.y - n.position.y, r = Math.hypot(o, i);
  if (!Number.isFinite(r) || r === 0 || r <= a * 0.2) return S;
  const d = n.metadata["chat.overhead.token-profile.v1"], l = d == null ? void 0 : d.movement, f = O(l == null ? void 0 : l.style) ? l.style : (l == null ? void 0 : l.style) === void 0 && typeof (l == null ? void 0 : l.x) == "boolean" && typeof l.y == "boolean" ? R(l.x, l.y) : void 0, m = l != null && l.override && f && (l.mode === "directional" || l.mode === "forward") ? { mode: l.mode, style: f } : s;
  if (m.mode === "directional" && m.style === "face")
    return { pan: A(o / r), rear: Math.max(0, i / r) };
  const h = (v = d == null ? void 0 : d.equipment) == null ? void 0 : v.facing, p = typeof h == "number" && h >= 0 && h < 360 && h % 45 === 0 ? h * Math.PI / 180 : 0, u = Math.cos(p) * (n.scale.x < 0 ? -1 : 1), c = Math.sin(p) * (n.scale.y < 0 ? -1 : 1), y = n.rotation * Math.PI / 180 + Math.atan2(c, u), x = A((Math.cos(y) * o + Math.sin(y) * i) / r);
  if (m.mode === "directional" && m.style === "side-facing") {
    const M = 1 - Math.max(0, x);
    return { pan: A(o / r * M), rear: M };
  }
  const b = (-Math.sin(y) * o + Math.cos(y) * i) / r;
  return { pan: A(b), rear: Math.max(0, -x) };
}
const Y = "com.battle-system.smoke/isVisionLine", J = w + "/soundproof-wall", g = "com.battle-system.smoke/", N = (t) => Number.isFinite(t == null ? void 0 : t.x) && Number.isFinite(t == null ? void 0 : t.y), F = (t) => t.type === "LINE", k = (t) => t.type === "CURVE", E = (t) => t.type === "WALL";
function dt(t, n = []) {
  const a = [], s = [...n];
  for (const e of t) {
    const o = e.metadata, i = (F(e) || k(e)) && o[Y] === !0, r = i && !o[g + "disabled"] && !o[g + "doorOpen"] && (!o[g + "isWindow"] || o[g + "blocking"] === !0) && !Array.isArray(o[g + "wallViewers"]), d = i && o[J] === !0 && !o[g + "doorOpen"], l = r || E(e) && e.blocking && e.visible !== !1 && !o[g + "isVisionWall"];
    if (!d && !l) continue;
    const f = F(e) ? [e.startPosition, e.endPosition] : k(e) || E(e) ? e.points : [];
    if (!N(e.position) || !f.every(N)) continue;
    const m = e.rotation * Math.PI / 180, h = Math.cos(m), p = Math.sin(m), u = f.map(({ x: c, y }) => ({
      x: e.position.x + c * e.scale.x * h - y * e.scale.y * p,
      y: e.position.y + c * e.scale.x * p + y * e.scale.y * h
    }));
    k(e) && e.style.closed && u.length && u.push(u[0]);
    for (let c = 1; c < u.length; c++) {
      const y = { a: u[c - 1], b: u[c] };
      l && a.push(y), d && s.push(y);
    }
  }
  return { walls: a, solid: s };
}
function W(t, n, a, s = !1) {
  const e = n.x - t.x, o = n.y - t.y, i = Math.min(t.x, n.x), r = Math.max(t.x, n.x), d = Math.min(t.y, n.y), l = Math.max(t.y, n.y), f = 1e-7;
  let m;
  for (const { a: u, b: c } of a) {
    if (Math.max(u.x, c.x) < i || Math.min(u.x, c.x) > r || Math.max(u.y, c.y) < d || Math.min(u.y, c.y) > l) continue;
    const y = c.x - u.x, x = c.y - u.y, b = u.x - t.x, v = u.y - t.y, M = e * x - o * y;
    if (Math.abs(M) < f) continue;
    const I = (b * x - v * y) / M, P = (b * o - v * e) / M;
    if (I > f && I < 1 - f && P >= -f && P <= 1 + f) {
      if (s) return 1;
      (m ?? (m = [])).push(I);
    }
  }
  if (!m) return 0;
  m.sort((u, c) => u - c);
  let h = 1, p = m[0];
  for (const u of m)
    u - p <= f || (h++, p = u);
  return h;
}
function j(t, n, a) {
  return W(t, n, a, !0) > 0;
}
const H = {
  range: { label: "Hearing range", min: 2, max: 100, initial: 12, unit: " squares" },
  fullDistance: { label: "Full volume within", min: 0, max: 99, initial: 1, unit: " squares" },
  falloff: { label: "Falloff strength", min: 0, max: 100, initial: 50, unit: "%" },
  wallLoss: { label: "Volume lost per wall", min: 0, max: 100, initial: 65, unit: "%" }
}, Q = (t) => w + "/action-audio/" + t;
function ft(t) {
  function n(s) {
    const e = t[Q(s)], { min: o, max: i, initial: r } = H[s];
    return typeof e == "number" && Number.isFinite(e) ? Math.min(i, Math.max(o, Math.round(e))) : r;
  }
  const a = n("range");
  return { range: a, fullDistance: Math.min(a - 1, n("fullDistance")), falloff: n("falloff"), wallLoss: n("wallLoss") };
}
function z(t, n) {
  return V(t, { radius: n.range, minDistance: n.fullDistance, min: 0, max: 100 }, n.falloff * 0.06);
}
function mt(t, n, a, s, { walls: e, solid: o }) {
  const i = z(Math.hypot(t.x - n.x, t.y - n.y) / a, s);
  return X(
    i,
    100 - s.wallLoss,
    (r) => W(t, n, e, r),
    () => j(t, n, o)
  );
}
const Z = w + "/trigger/", $ = w + "/rule/", tt = w + "/audio-token", D = "chat.overhead.avatar.v1";
function G(t) {
  const n = t;
  return !!(n && Number.isFinite(n.x) && Number.isFinite(n.y));
}
function nt(t) {
  if (!q(t)) return !1;
  const n = t;
  return n.position === void 0 || n.sourceId === n.id && G(n.position);
}
function yt(t) {
  return t.flatMap((n) => n.kind === "soundproof" && Array.isArray(n.points) && n.points.length === 2 && n.points.every(G) ? [{ a: n.points[0], b: n.points[1] }] : []);
}
function ht(t) {
  const n = Object.entries(t).flatMap(([e, o]) => e.startsWith(Z) && o && (o.kind !== "proximity" || nt(o)) ? [o] : []), a = new Map(n.map((e) => [e.id, e])), s = Object.entries(t).flatMap(([e, o]) => {
    if (!e.startsWith($) || !o) return [];
    const i = o, r = a.get(i.triggerId);
    return !r || r.kind === "soundproof" ? [] : [r.kind === "proximity" ? { ...i, proximityBoundary: U(i.proximityBoundary, r) } : i];
  });
  return { triggers: n.flatMap((e) => {
    if (e.kind !== "proximity") return [e];
    const { id: o, name: i, kind: r, sourceId: d, position: l } = e;
    return [{ id: o, name: i, kind: r, sourceId: d, ...l && { position: l } }];
  }), rules: s };
}
function ot(t) {
  return t.layer === "CHARACTER" && t.type === "IMAGE";
}
const et = (t, n) => JSON.stringify([D, t, n]);
function it(t, n, a, s) {
  var r, d;
  const o = ((r = n[D]) == null ? void 0 : r.tokenId) ?? s;
  if (typeof o != "string" || !o || !a) return;
  const i = t.find((l) => l.id === o);
  if (i && ot(i) && ((d = i.metadata[tt]) == null ? void 0 : d.userId) === a)
    return o;
}
function pt(t, n = K) {
  let a, s, e, o = 0, i = !0, r;
  const d = et(n.room.id, n.player.id);
  function l() {
    try {
      return localStorage.getItem(d);
    } catch {
      return null;
    }
  }
  function f() {
    const c = a && s ? it(s, a, n.player.id, l()) : void 0;
    c !== e && (e = c, t(c));
  }
  function m(c) {
    const y = ++o;
    r == null || r(), r = void 0, s = void 0, f(), c && (r = n.scene.items.onChange((x) => {
      i && y === o && (s = x, f());
    }), n.scene.items.getItems().then((x) => {
      i && y === o && !s && (s = x, f());
    }).catch(console.warn));
  }
  const h = (c) => {
    (c.key === d || c.key === null) && f();
  };
  window.addEventListener("storage", h);
  const p = n.player.onChange((c) => {
    a = c.metadata, f();
  }), u = n.scene.onReadyChange(m);
  return n.player.getMetadata().then((c) => {
    i && !a && (a = c, f());
  }).catch(console.warn), n.scene.isReady().then((c) => {
    i && !o && m(c);
  }).catch(console.warn), () => {
    i = !1, r == null || r(), u(), p(), window.removeEventListener("storage", h);
  };
}
const at = (t) => JSON.stringify([w + "/disable-directional-audio", t]);
function xt(t, n = globalThis.localStorage) {
  try {
    return n.getItem(at(t)) === "true";
  } catch {
    return !1;
  }
}
const rt = (t) => 2e4 * Math.pow(0.15, t);
function gt(t, n, a, s, e = 0) {
  if ((t == null ? void 0 : t.state) !== "running" || !a) return;
  let o, i;
  try {
    o = t.createStereoPanner(), o.pan.value = s, o.connect(t.destination), i = t.createBiquadFilter(), i.type = "lowpass", i.frequency.value = rt(e), i.Q.value = -3, i.connect(o);
    const r = t.createMediaElementSource(n);
    return r.connect(i), { source: r, panner: o, filter: i };
  } catch {
    i == null || i.disconnect(), o == null || o.disconnect();
  }
}
export {
  mt as actionSpatialGain,
  dt as actionWallGeometry,
  gt as connectStereoPanner,
  xt as directionalAudioDisabled,
  at as directionalAudioKey,
  ht as getAuto,
  lt as listenerMovementChanged,
  ut as proximityDirection,
  ft as readActionAudio,
  ct as readListenerMovement,
  rt as rearCutoff,
  yt as soundproofSegments,
  pt as watchAudioAvatar
};

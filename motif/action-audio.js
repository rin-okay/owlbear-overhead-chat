import T from "../obr.js";
const w = "io.github.rin-okay.motif-v2";
new URL("/owlbear-overhead-chat/motif/", window.location.origin).href;
const _ = { radius: 8, walls: !1 }, q = (t) => typeof t == "number" && Number.isFinite(t) && t >= 0.1 && t <= 1e3;
function S(t) {
  const n = t;
  return !!(n && q(n.radius) && typeof n.walls == "boolean");
}
function U(t) {
  const n = t;
  return !!(n && typeof n.sourceId == "string" && n.sourceId.length > 0 && n.sourceId.length <= 128);
}
function V(t, n) {
  const o = S(t) ? t : S(n) ? n : _;
  return { radius: o.radius, walls: o.walls };
}
function X(t, { radius: n, minDistance: o = 0, min: a, max: s }, e = 3) {
  if (!Number.isFinite(t) || t > n) return 0;
  const i = Math.max(0, (t - o) / (n - o));
  return (a + (s - a) * (1 - i) / (1 + e * i)) / 100;
}
function Y(t, n, o, a = () => !1) {
  return t <= 0 ? t : a() ? 0 : n === 100 ? t : t * (n / 100) ** o(n === 0);
}
const R = (t) => t === "top-down" || t === "side-facing" || t === "face", C = (t, n) => n ? "top-down" : t ? "side-facing" : "face", B = (t, n, o) => JSON.stringify([t, n, o]), W = ["chat.overhead.token-style", "chat.overhead.movement-mode", "chat.overhead.auto-mirror-token", "chat.overhead.auto-mirror-token-y"];
function lt(t, n, o = globalThis.localStorage) {
  try {
    const [a, s, e, i] = W.map((r) => o.getItem(B(r, t, n)));
    return { mode: s === "forward" ? "forward" : "directional", style: R(a) ? a : C(e !== "off", i === "on") };
  } catch {
    return { mode: "directional", style: "side-facing" };
  }
}
function ut(t, n, o) {
  return t === null || W.some((a) => t === B(a, n, o));
}
const L = { pan: 0, rear: 0 }, A = (t) => Math.abs(t) < 1e-7 || !Number.isFinite(t) ? 0 : Math.max(-1, Math.min(1, t));
function dt(t, n, o, a, s = !1) {
  var v;
  if (s) return L;
  const e = t.x - n.position.x, i = t.y - n.position.y, r = Math.hypot(e, i);
  if (!Number.isFinite(r) || r === 0 || r <= o * 0.2) return L;
  const d = n.metadata["chat.overhead.token-profile.v1"], c = d == null ? void 0 : d.movement, u = R(c == null ? void 0 : c.style) ? c.style : (c == null ? void 0 : c.style) === void 0 && typeof (c == null ? void 0 : c.x) == "boolean" && typeof c.y == "boolean" ? C(c.x, c.y) : void 0, f = c != null && c.override && u && (c.mode === "directional" || c.mode === "forward") ? { mode: c.mode, style: u } : a;
  if (f.mode === "directional" && f.style === "face")
    return { pan: A(e / r), rear: Math.max(0, i / r) };
  const m = (v = d == null ? void 0 : d.equipment) == null ? void 0 : v.facing, x = typeof m == "number" && m >= 0 && m < 360 && m % 45 === 0 ? m * Math.PI / 180 : 0, y = Math.cos(x) * (n.scale.x < 0 ? -1 : 1), l = Math.sin(x) * (n.scale.y < 0 ? -1 : 1), h = n.rotation * Math.PI / 180 + Math.atan2(l, y), p = A((Math.cos(h) * e + Math.sin(h) * i) / r);
  if (f.mode === "directional" && f.style === "side-facing") {
    const g = 1 - Math.max(0, p);
    return { pan: A(e / r * g), rear: g };
  }
  const b = (-Math.sin(h) * e + Math.cos(h) * i) / r;
  return { pan: A(b), rear: Math.max(0, -p) };
}
const J = "com.battle-system.smoke/isVisionLine", j = w + "/soundproof-wall", M = "com.battle-system.smoke/", N = (t) => Number.isFinite(t == null ? void 0 : t.x) && Number.isFinite(t == null ? void 0 : t.y), F = (t) => t.type === "LINE", k = (t) => t.type === "CURVE", E = (t) => t.type === "WALL";
function O(t, n = !1) {
  return t.flatMap((o) => {
    const a = o.metadata, s = (F(o) || k(o)) && a[J] === !0, e = s && !a[M + "disabled"] && !a[M + "doorOpen"] && (!a[M + "isWindow"] || a[M + "blocking"] === !0) && !Array.isArray(a[M + "wallViewers"]);
    if (n) {
      if (!s || a[j] !== !0 || a[M + "doorOpen"]) return [];
    } else if (!(e || E(o) && o.blocking && o.visible !== !1 && !a[M + "isVisionWall"])) return [];
    const i = F(o) ? [o.startPosition, o.endPosition] : k(o) || E(o) ? o.points : [];
    if (!N(o.position) || !i.every(N)) return [];
    const r = o.rotation * Math.PI / 180, d = Math.cos(r), c = Math.sin(r), u = i.map(({ x: f, y: m }) => ({
      x: o.position.x + f * o.scale.x * d - m * o.scale.y * c,
      y: o.position.y + f * o.scale.x * c + m * o.scale.y * d
    }));
    return k(o) && o.style.closed && u.length && u.push(u[0]), u.slice(1).map((f, m) => ({ a: u[m], b: f }));
  });
}
function D(t, n, o, a = !1) {
  const s = n.x - t.x, e = n.y - t.y, i = Math.min(t.x, n.x), r = Math.max(t.x, n.x), d = Math.min(t.y, n.y), c = Math.max(t.y, n.y), u = 1e-7;
  let f;
  for (const { a: y, b: l } of o) {
    if (Math.max(y.x, l.x) < i || Math.min(y.x, l.x) > r || Math.max(y.y, l.y) < d || Math.min(y.y, l.y) > c) continue;
    const h = l.x - y.x, p = l.y - y.y, b = y.x - t.x, v = y.y - t.y, g = s * p - e * h;
    if (Math.abs(g) < u) continue;
    const I = (b * p - v * h) / g, P = (b * e - v * s) / g;
    if (I > u && I < 1 - u && P >= -u && P <= 1 + u) {
      if (a) return 1;
      (f ?? (f = [])).push(I);
    }
  }
  if (!f) return 0;
  f.sort((y, l) => y - l);
  let m = 1, x = f[0];
  for (const y of f)
    y - x <= u || (m++, x = y);
  return m;
}
function H(t, n, o) {
  return D(t, n, o, !0) > 0;
}
const Q = {
  range: { label: "Hearing range", min: 2, max: 100, initial: 12, unit: " squares" },
  fullDistance: { label: "Full volume within", min: 0, max: 99, initial: 1, unit: " squares" },
  falloff: { label: "Falloff strength", min: 0, max: 100, initial: 50, unit: "%" },
  wallLoss: { label: "Volume lost per wall", min: 0, max: 100, initial: 65, unit: "%" }
}, z = (t) => w + "/action-audio/" + t;
function ft(t) {
  function n(a) {
    const s = t[z(a)], { min: e, max: i, initial: r } = Q[a];
    return typeof s == "number" && Number.isFinite(s) ? Math.min(i, Math.max(e, Math.round(s))) : r;
  }
  const o = n("range");
  return { range: o, fullDistance: Math.min(o - 1, n("fullDistance")), falloff: n("falloff"), wallLoss: n("wallLoss") };
}
function Z(t, n) {
  return X(t, { radius: n.range, minDistance: n.fullDistance, min: 0, max: 100 }, n.falloff * 0.06);
}
function yt(t, n = []) {
  return { walls: O(t), solid: [...n, ...O(t, !0)] };
}
function mt(t, n, o, a, { walls: s, solid: e }) {
  const i = Z(Math.hypot(t.x - n.x, t.y - n.y) / o, a);
  return Y(
    i,
    100 - a.wallLoss,
    (r) => D(t, n, s, r),
    () => H(t, n, e)
  );
}
const $ = w + "/trigger/", tt = w + "/rule/", nt = w + "/audio-token", G = "chat.overhead.avatar.v1";
function K(t) {
  const n = t;
  return !!(n && Number.isFinite(n.x) && Number.isFinite(n.y));
}
function ot(t) {
  if (!U(t)) return !1;
  const n = t;
  return n.position === void 0 || n.sourceId === n.id && K(n.position);
}
function ht(t) {
  return t.flatMap((n) => n.kind === "soundproof" && Array.isArray(n.points) && n.points.length === 2 && n.points.every(K) ? [{ a: n.points[0], b: n.points[1] }] : []);
}
function pt(t) {
  const n = Object.entries(t).flatMap(([s, e]) => s.startsWith($) && e && (e.kind !== "proximity" || ot(e)) ? [e] : []), o = new Map(n.map((s) => [s.id, s])), a = Object.entries(t).flatMap(([s, e]) => {
    if (!s.startsWith(tt) || !e) return [];
    const i = e, r = o.get(i.triggerId);
    return !r || r.kind === "soundproof" ? [] : [r.kind === "proximity" ? { ...i, proximityBoundary: V(i.proximityBoundary, r) } : i];
  });
  return { triggers: n.flatMap((s) => {
    if (s.kind !== "proximity") return [s];
    const { id: e, name: i, kind: r, sourceId: d, position: c } = s;
    return [{ id: e, name: i, kind: r, sourceId: d, ...c && { position: c } }];
  }), rules: a };
}
function et(t) {
  return t.layer === "CHARACTER" && t.type === "IMAGE";
}
const it = (t, n) => JSON.stringify([G, t, n]);
function at(t, n, o, a) {
  var r, d;
  const e = ((r = n[G]) == null ? void 0 : r.tokenId) ?? a;
  if (typeof e != "string" || !e || !o) return;
  const i = t.find((c) => c.id === e);
  if (i && et(i) && ((d = i.metadata[nt]) == null ? void 0 : d.userId) === o)
    return e;
}
function xt(t, n = T) {
  let o, a, s, e = 0, i = !0, r;
  const d = it(n.room.id, n.player.id);
  function c() {
    try {
      return localStorage.getItem(d);
    } catch {
      return null;
    }
  }
  function u() {
    const l = o && a ? at(a, o, n.player.id, c()) : void 0;
    l !== s && (s = l, t(l));
  }
  function f(l) {
    const h = ++e;
    r == null || r(), r = void 0, a = void 0, u(), l && (r = n.scene.items.onChange((p) => {
      i && h === e && (a = p, u());
    }), n.scene.items.getItems().then((p) => {
      i && h === e && !a && (a = p, u());
    }).catch(console.warn));
  }
  const m = (l) => {
    (l.key === d || l.key === null) && u();
  };
  window.addEventListener("storage", m);
  const x = n.player.onChange((l) => {
    o = l.metadata, u();
  }), y = n.scene.onReadyChange(f);
  return n.player.getMetadata().then((l) => {
    i && !o && (o = l, u());
  }).catch(console.warn), n.scene.isReady().then((l) => {
    i && !e && f(l);
  }).catch(console.warn), () => {
    i = !1, r == null || r(), y(), x(), window.removeEventListener("storage", m);
  };
}
const rt = (t) => JSON.stringify([w + "/disable-directional-audio", t]);
function Mt(t, n = globalThis.localStorage) {
  try {
    return n.getItem(rt(t)) === "true";
  } catch {
    return !1;
  }
}
const st = (t) => 2e4 * Math.pow(0.15, t);
function gt(t, n, o, a, s = 0) {
  if ((t == null ? void 0 : t.state) !== "running" || !o) return;
  let e, i;
  try {
    e = t.createStereoPanner(), e.pan.value = a, e.connect(t.destination), i = t.createBiquadFilter(), i.type = "lowpass", i.frequency.value = st(s), i.Q.value = -3, i.connect(e);
    const r = t.createMediaElementSource(n);
    return r.connect(i), { source: r, panner: e, filter: i };
  } catch {
    i == null || i.disconnect(), e == null || e.disconnect();
  }
}
export {
  mt as actionSpatialGain,
  yt as actionWallGeometry,
  gt as connectStereoPanner,
  Mt as directionalAudioDisabled,
  rt as directionalAudioKey,
  pt as getAuto,
  ut as listenerMovementChanged,
  dt as proximityDirection,
  ft as readActionAudio,
  lt as readListenerMovement,
  st as rearCutoff,
  ht as soundproofSegments,
  xt as watchAudioAvatar
};

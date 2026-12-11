import T from "../obr.js";
const g = "io.github.rin-okay.motif-v2";
new URL("/owlbear-overhead-chat/motif/", window.location.origin).href;
const _ = { radius: 8, walls: !1 }, K = (t) => typeof t == "number" && Number.isFinite(t) && t >= 0.1 && t <= 1e3;
function S(t) {
  const n = t;
  return !!(n && K(n.radius) && typeof n.walls == "boolean");
}
function q(t) {
  const n = t;
  return !!(n && typeof n.sourceId == "string" && n.sourceId.length > 0 && n.sourceId.length <= 128);
}
function U(t, n) {
  const o = S(t) ? t : S(n) ? n : _;
  return { radius: o.radius, walls: o.walls };
}
function V(t, { radius: n, minDistance: o = 0, min: e, max: s }, i = 3) {
  if (!Number.isFinite(t) || t > n) return 0;
  const a = Math.max(0, (t - o) / (n - o));
  return (e + (s - e) * (1 - a) / (1 + i * a)) / 100;
}
function X(t, n, o, e = () => !1) {
  return t <= 0 ? t : e() ? 0 : n === 100 ? t : t * (n / 100) ** o(n === 0);
}
const E = (t) => t === "top-down" || t === "side-facing" || t === "face", B = (t, n) => n ? "top-down" : t ? "side-facing" : "face", C = (t, n, o) => JSON.stringify([t, n, o]), W = ["chat.overhead.token-style", "chat.overhead.movement-mode", "chat.overhead.auto-mirror-token", "chat.overhead.auto-mirror-token-y"];
function ct(t, n, o = globalThis.localStorage) {
  try {
    const [e, s, i, a] = W.map((r) => o.getItem(C(r, t, n)));
    return { mode: s === "forward" ? "forward" : "directional", style: E(e) ? e : B(i !== "off", a === "on") };
  } catch {
    return { mode: "directional", style: "side-facing" };
  }
}
function lt(t, n, o) {
  return t === null || W.some((e) => t === C(e, n, o));
}
const F = { pan: 0, rear: 0 }, A = (t) => Math.abs(t) < 1e-7 || !Number.isFinite(t) ? 0 : Math.max(-1, Math.min(1, t));
function ut(t, n, o, e, s = !1) {
  var b;
  if (s) return F;
  const i = t.x - n.position.x, a = t.y - n.position.y, r = Math.hypot(i, a);
  if (!Number.isFinite(r) || r === 0 || r <= o * 0.2) return F;
  const u = n.metadata["chat.overhead.token-profile.v1"], c = u == null ? void 0 : u.movement, d = E(c == null ? void 0 : c.style) ? c.style : (c == null ? void 0 : c.style) === void 0 && typeof (c == null ? void 0 : c.x) == "boolean" && typeof c.y == "boolean" ? B(c.x, c.y) : void 0, y = c != null && c.override && d && (c.mode === "directional" || c.mode === "forward") ? { mode: c.mode, style: d } : e;
  if (y.mode === "directional" && y.style === "face")
    return { pan: A(i / r), rear: Math.max(0, a / r) };
  const l = (b = u == null ? void 0 : u.equipment) == null ? void 0 : b.facing, h = typeof l == "number" && l >= 0 && l < 360 && l % 45 === 0 ? l * Math.PI / 180 : 0, f = Math.cos(h) * (n.scale.x < 0 ? -1 : 1), m = Math.sin(h) * (n.scale.y < 0 ? -1 : 1), p = n.rotation * Math.PI / 180 + Math.atan2(m, f), w = A((Math.cos(p) * i + Math.sin(p) * a) / r);
  if (y.mode === "directional" && y.style === "side-facing") {
    const M = 1 - Math.max(0, w);
    return { pan: A(i / r * M), rear: M };
  }
  const v = (-Math.sin(p) * i + Math.cos(p) * a) / r;
  return { pan: A(v), rear: Math.max(0, -w) };
}
const Y = "com.battle-system.smoke/isVisionLine", j = g + "/soundproof-wall", x = "com.battle-system.smoke/", L = (t) => Number.isFinite(t == null ? void 0 : t.x) && Number.isFinite(t == null ? void 0 : t.y), N = (t) => t.type === "LINE", P = (t) => t.type === "CURVE", R = (t) => t.type === "WALL";
function O(t, n = !1) {
  return t.flatMap((o) => {
    const e = o.metadata, s = (N(o) || P(o)) && e[Y] === !0, i = s && !e[x + "disabled"] && !e[x + "doorOpen"] && (!e[x + "isWindow"] || e[x + "blocking"] === !0) && !Array.isArray(e[x + "wallViewers"]);
    if (n) {
      if (!s || e[j] !== !0 || e[x + "doorOpen"]) return [];
    } else if (!(i || R(o) && o.blocking && o.visible !== !1 && !e[x + "isVisionWall"])) return [];
    const a = N(o) ? [o.startPosition, o.endPosition] : P(o) || R(o) ? o.points : [];
    if (!L(o.position) || !a.every(L)) return [];
    const r = o.rotation * Math.PI / 180, u = Math.cos(r), c = Math.sin(r), d = a.map(({ x: y, y: l }) => ({
      x: o.position.x + y * o.scale.x * u - l * o.scale.y * c,
      y: o.position.y + y * o.scale.x * c + l * o.scale.y * u
    }));
    return P(o) && o.style.closed && d.length && d.push(d[0]), d.slice(1).map((y, l) => ({ a: d[l], b: y }));
  });
}
function D(t, n, o, e = !1) {
  const s = n.x - t.x, i = n.y - t.y, a = Math.min(t.x, n.x), r = Math.max(t.x, n.x), u = Math.min(t.y, n.y), c = Math.max(t.y, n.y), d = 1e-7;
  let y;
  for (const { a: f, b: m } of o) {
    if (Math.max(f.x, m.x) < a || Math.min(f.x, m.x) > r || Math.max(f.y, m.y) < u || Math.min(f.y, m.y) > c) continue;
    const p = m.x - f.x, w = m.y - f.y, v = f.x - t.x, b = f.y - t.y, M = s * w - i * p;
    if (Math.abs(M) < d) continue;
    const I = (v * w - b * p) / M, k = (v * i - b * s) / M;
    if (I > d && I < 1 - d && k >= -d && k <= 1 + d) {
      if (e) return 1;
      (y ?? (y = [])).push(I);
    }
  }
  if (!y) return 0;
  y.sort((f, m) => f - m);
  let l = 1, h = y[0];
  for (const f of y)
    f - h <= d || (l++, h = f);
  return l;
}
function H(t, n, o) {
  return D(t, n, o, !0) > 0;
}
const J = {
  range: { label: "Hearing range", min: 2, max: 100, initial: 12, unit: " squares" },
  fullDistance: { label: "Full volume within", min: 0, max: 99, initial: 1, unit: " squares" },
  falloff: { label: "Falloff strength", min: 0, max: 100, initial: 50, unit: "%" },
  wallLoss: { label: "Volume lost per wall", min: 0, max: 100, initial: 65, unit: "%" }
}, Q = (t) => g + "/action-audio/" + t;
function ft(t) {
  function n(e) {
    const s = t[Q(e)], { min: i, max: a, initial: r } = J[e];
    return typeof s == "number" && Number.isFinite(s) ? Math.min(a, Math.max(i, Math.round(s))) : r;
  }
  const o = n("range");
  return { range: o, fullDistance: Math.min(o - 1, n("fullDistance")), falloff: n("falloff"), wallLoss: n("wallLoss") };
}
function z(t, n) {
  return V(t, { radius: n.range, minDistance: n.fullDistance, min: 0, max: 100 }, n.falloff * 0.06);
}
function dt(t, n = []) {
  return { walls: O(t), solid: [...n, ...O(t, !0)] };
}
function yt(t, n, o, e, { walls: s, solid: i }) {
  const a = z(Math.hypot(t.x - n.x, t.y - n.y) / o, e);
  return X(
    a,
    100 - e.wallLoss,
    (r) => D(t, n, s, r),
    () => H(t, n, i)
  );
}
const Z = g + "/trigger/", $ = g + "/rule/", tt = g + "/audio-token", nt = "chat.overhead.avatar.v1";
function G(t) {
  const n = t;
  return !!(n && Number.isFinite(n.x) && Number.isFinite(n.y));
}
function ot(t) {
  if (!q(t)) return !1;
  const n = t;
  return n.position === void 0 || n.sourceId === n.id && G(n.position);
}
function mt(t) {
  return t.flatMap((n) => n.kind === "soundproof" && Array.isArray(n.points) && n.points.length === 2 && n.points.every(G) ? [{ a: n.points[0], b: n.points[1] }] : []);
}
function ht(t) {
  const n = Object.entries(t).flatMap(([s, i]) => s.startsWith(Z) && i && (i.kind !== "proximity" || ot(i)) ? [i] : []), o = new Map(n.map((s) => [s.id, s])), e = Object.entries(t).flatMap(([s, i]) => {
    if (!s.startsWith($) || !i) return [];
    const a = i, r = o.get(a.triggerId);
    return !r || r.kind === "soundproof" ? [] : [r.kind === "proximity" ? { ...a, proximityBoundary: U(a.proximityBoundary, r) } : a];
  });
  return { triggers: n.flatMap((s) => {
    if (s.kind !== "proximity") return [s];
    const { id: i, name: a, kind: r, sourceId: u, position: c } = s;
    return [{ id: i, name: a, kind: r, sourceId: u, ...c && { position: c } }];
  }), rules: e };
}
function et(t) {
  return t.layer === "CHARACTER" && t.type === "IMAGE";
}
function it(t, n, o) {
  var i, a;
  const e = (i = n[nt]) == null ? void 0 : i.tokenId;
  if (typeof e != "string" || !e || !o) return;
  const s = t.find((r) => r.id === e);
  if (s && et(s) && ((a = s.metadata[tt]) == null ? void 0 : a.userId) === o)
    return e;
}
function pt(t, n = T) {
  let o, e, s, i = 0, a = !0, r;
  function u() {
    const l = o && e ? it(e, o, n.player.id) : void 0;
    l !== s && (s = l, t(l));
  }
  function c(l) {
    const h = ++i;
    r == null || r(), r = void 0, e = void 0, u(), l && (r = n.scene.items.onChange((f) => {
      a && h === i && (e = f, u());
    }), n.scene.items.getItems().then((f) => {
      a && h === i && !e && (e = f, u());
    }).catch(console.warn));
  }
  const d = n.player.onChange((l) => {
    o = l.metadata, u();
  }), y = n.scene.onReadyChange(c);
  return n.player.getMetadata().then((l) => {
    a && !o && (o = l, u());
  }).catch(console.warn), n.scene.isReady().then((l) => {
    a && !i && c(l);
  }).catch(console.warn), () => {
    a = !1, r == null || r(), y(), d();
  };
}
const at = (t) => JSON.stringify([g + "/disable-directional-audio", t]);
function xt(t, n = globalThis.localStorage) {
  try {
    return n.getItem(at(t)) === "true";
  } catch {
    return !1;
  }
}
const rt = (t) => 2e4 * Math.pow(0.15, t);
function Mt(t, n, o, e, s = 0) {
  if ((t == null ? void 0 : t.state) !== "running" || !o) return;
  let i, a;
  try {
    i = t.createStereoPanner(), i.pan.value = e, i.connect(t.destination), a = t.createBiquadFilter(), a.type = "lowpass", a.frequency.value = rt(s), a.Q.value = -3, a.connect(i);
    const r = t.createMediaElementSource(n);
    return r.connect(a), { source: r, panner: i, filter: a };
  } catch {
    a == null || a.disconnect(), i == null || i.disconnect();
  }
}
export {
  yt as actionSpatialGain,
  dt as actionWallGeometry,
  Mt as connectStereoPanner,
  xt as directionalAudioDisabled,
  at as directionalAudioKey,
  ht as getAuto,
  lt as listenerMovementChanged,
  ut as proximityDirection,
  ft as readActionAudio,
  ct as readListenerMovement,
  rt as rearCutoff,
  mt as soundproofSegments,
  pt as watchAudioAvatar
};

import $ from "../obr.js";
const X = "io.github.rin-okay.motif-v2", te = new URL("/owlbear-overhead-chat/motif/", window.location.origin).href, ee = (i) => new URL(i, te).href, yt = (i) => typeof i == "number" && Number.isFinite(i) && i >= 0 && i <= 100, ne = { radius: 8, walls: !1 }, jt = (i) => typeof i == "number" && Number.isFinite(i) && i >= 0.1 && i <= 1e3;
function It(i) {
  const l = i;
  return !!(l && jt(l.radius) && typeof l.walls == "boolean");
}
function Nt(i) {
  const l = i;
  return !!(l && typeof l.sourceId == "string" && l.sourceId.length > 0 && l.sourceId.length <= 128);
}
function Ot(i, l) {
  const p = It(i) ? i : It(l) ? l : ne;
  return { radius: p.radius, walls: p.walls };
}
function re(i) {
  const l = i;
  if (!Nt(i) || !l || !jt(l.radius) || (l.wallVolume === void 0 ? typeof l.walls != "boolean" : !yt(l.wallVolume)) || !yt(l.min) || !yt(l.max) || l.min > l.max || l.stereo !== void 0 && typeof l.stereo != "boolean") return !1;
  const p = l.minDistance === void 0 ? 0 : l.minDistance;
  return Number.isFinite(p) && p >= 0 && p < l.radius;
}
function oe(i) {
  return typeof i == "number" && Number.isFinite(i) && i >= 1 && i <= 3600;
}
function ie(i) {
  return typeof i == "number" && Number.isFinite(i) && i >= 0 && i <= 100;
}
function se(i, l, p, L = i.connectionId) {
  const v = [i, ...l.filter((U) => U.connectionId !== i.connectionId)], E = p["chat.overhead.hosting.v1"], T = v.filter((U) => U.role === "GM").sort((U, O) => U.id.localeCompare(O.id) || U.connectionId.localeCompare(O.connectionId)), x = E ? E.ready && typeof E.expires == "number" && E.expires > Date.now() ? T.find((U) => U.id === E.host && U.connectionId === E.connection) : void 0 : T[0];
  return {
    host: (x == null ? void 0 : x.connectionId) === i.connectionId,
    actor: v.find((U) => U.connectionId === L),
    self: i.connectionId,
    gm: x,
    players: v
  };
}
async function pt(i) {
  const [l, p, L, v, E] = await Promise.all([
    $.player.getId(),
    $.player.getRole(),
    $.player.getConnectionId(),
    $.party.getPlayers(),
    $.room.getMetadata()
  ]);
  return se({ id: l, role: p, connectionId: L }, v, E, i);
}
const Ft = {
  SPELL_LIST_METADATA_KEY: `${X}/spell-list`
}, Dt = X + "/trigger/", Pt = X + "/rule/", Rt = X + "/audio-token", ae = (i) => typeof i == "number" && Number.isSafeInteger(i) && i > 0;
function ue(i) {
  const l = i;
  return !!(l && Number.isFinite(l.x) && Number.isFinite(l.y));
}
function Yt(i) {
  if (!Nt(i)) return !1;
  const l = i;
  return l.position === void 0 || l.sourceId === l.id && ue(l.position);
}
function ce(i) {
  const l = Object.entries(i).flatMap(([v, E]) => v.startsWith(Dt) && E && (E.kind !== "proximity" || Yt(E)) ? [E] : []), p = new Map(l.map((v) => [v.id, v])), L = Object.entries(i).flatMap(([v, E]) => {
    if (!v.startsWith(Pt) || !E) return [];
    const T = E, x = p.get(T.triggerId);
    return !x || x.kind === "soundproof" ? [] : [x.kind === "proximity" ? { ...T, proximityBoundary: Ot(T.proximityBoundary, x) } : T];
  });
  return { triggers: l.flatMap((v) => {
    if (v.kind !== "proximity") return [v];
    const { id: E, name: T, kind: x, sourceId: U, position: O } = v;
    return [{ id: E, name: T, kind: x, sourceId: U, ...O && { position: O } }];
  }), rules: L };
}
function at(i) {
  return i.layer === "CHARACTER" && i.type === "IMAGE";
}
function le(i) {
  return i.flatMap((l) => {
    const p = l.metadata[Rt];
    return at(l) && (p != null && p.userId) ? [{
      tokenId: l.id,
      userId: p.userId,
      name: l.name || "Character",
      position: l.position
    }] : [];
  });
}
function Bt(i) {
  return i === "soundproof" ? [] : i === "line" ? ["cross"] : ["enter", "exit"];
}
const rt = 1e-7, bt = (i, l) => ({ x: i.x - l.x, y: i.y - l.y }), dt = (i, l) => i.x * l.y - i.y * l.x, Mt = (i, l) => Math.hypot(i.x - l.x, i.y - l.y) < rt;
function fe(i, l, p, L) {
  const v = bt(l, i), E = bt(L, p), T = bt(p, i), x = dt(v, E);
  if (Math.abs(x) < rt) return;
  const U = dt(T, E) / x, O = dt(T, v) / x;
  if (U >= -rt && U <= 1 + rt && O >= -rt && O <= 1 + rt)
    return Math.max(0, Math.min(1, U));
}
function de(i, l) {
  if (!l.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) return !1;
  if (i === "line" || i === "soundproof") return l.length === 2 && !Mt(l[0], l[1]);
  if (l.length < 3 || l.length > 64 || l.some((p, L) => l.slice(L + 1).some((v) => Mt(p, v)))) return !1;
  for (let p = 0; p < l.length; p++)
    for (let L = p + 2; L < l.length; L++)
      if (!(p === 0 && L === l.length - 1) && fe(l[p], l[(p + 1) % l.length], l[L], l[(L + 1) % l.length]) !== void 0)
        return !1;
  return Math.abs(l.reduce((p, L, v) => p + dt(L, l[(v + 1) % l.length]), 0)) > rt;
}
const At = {
  range: { label: "Hearing range", min: 2, max: 100, initial: 12, unit: " squares" },
  fullDistance: { label: "Full volume within", min: 0, max: 99, initial: 1, unit: " squares" },
  falloff: { label: "Falloff strength", min: 0, max: 100, initial: 50, unit: "%" },
  wallLoss: { label: "Volume lost per wall", min: 0, max: 100, initial: 65, unit: "%" }
}, Vt = (i) => X + "/action-audio/" + i;
function $t(i) {
  function l(L) {
    const v = i[Vt(L)], { min: E, max: T, initial: x } = At[L];
    return typeof v == "number" && Number.isFinite(v) ? Math.min(T, Math.max(E, Math.round(v))) : x;
  }
  const p = l("range");
  return { range: p, fullDistance: Math.min(p - 1, l("fullDistance")), falloff: l("falloff"), wallLoss: l("wallLoss") };
}
const Kt = (i) => JSON.stringify([X + "/disable-directional-audio", i]);
function pe(i, l = globalThis.localStorage) {
  try {
    return l.getItem(Kt(i)) === "true";
  } catch {
    return !1;
  }
}
const he = {
  PLAYERS_CAN_CAST_SPELLS: "players-cast-spells"
};
function Jt(i) {
  return i.hostname === "suno.com" || i.hostname === "www.suno.com";
}
function Ht(i) {
  var L;
  let l;
  try {
    l = new URL(i);
  } catch {
    return;
  }
  if (l.protocol !== "https:" || l.username || l.password || l.port || !Jt(l)) return;
  const p = (L = /^\/(?:embed|song)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(l.pathname)) == null ? void 0 : L[1];
  return p ? "https://suno.com/embed/" + p.toLowerCase() : void 0;
}
const _t = {
  music: X + "/gm-volume/music",
  effect: X + "/gm-volume/effect"
};
function ht(i) {
  return typeof i == "number" && Number.isFinite(i) ? Math.max(0, Math.min(1, i)) : 1;
}
function qt(i) {
  return { music: ht(i[_t.music]), effect: ht(i[_t.effect]) };
}
const Gt = X + "/audio-settings";
function ge(i = globalThis.localStorage) {
  try {
    const l = JSON.parse(i.getItem(Gt) ?? "{}");
    return {
      music: Number.isFinite(l == null ? void 0 : l.music) ? ht(l.music) : 0.7,
      effect: Number.isFinite(l == null ? void 0 : l.effect) ? ht(l.effect) : 0.85
    };
  } catch {
    return { music: 0.7, effect: 0.85 };
  }
}
function me(i) {
  return typeof i.loop == "boolean" && Number.isFinite(i.volume) && i.volume >= 0 && i.volume <= 1 && Number.isFinite(i.start) && i.start >= 0 && (i.end === null || Number.isFinite(i.end) && i.end > i.start);
}
function ye(i) {
  if (i.length > 1200) throw Error("The audio URL is too long.");
  const l = new URL(i);
  if (l.protocol !== "https:" || l.username || l.password) throw Error("Use a public HTTPS audio URL.");
  if (Jt(l)) {
    const p = Ht(l.href);
    if (!p) throw Error("Paste the Suno embed or song URL with its full song ID.");
    return p;
  }
  return (l.hostname === "www.dropbox.com" || l.hostname === "dropbox.com") && (l.searchParams.delete("dl"), l.searchParams.set("raw", "1")), l.href;
}
const Tt = "https://rin-okay.github.io/motif-audio/", be = [
  ["stillwater", "Stillwater", "music", "ambient", "loop, ambient, music", 8],
  ["lantern-lane", "Lantern Lane", "music", "town-themes", "loop, town, music", 12],
  ["iron-pulse", "Iron Pulse", "music", "combat", "loop, combat, music", 10],
  ["silver-bell", "Silver Bell", "effect", "combat", "bell, magic", 1.45],
  ["low-knock", "Low Knock", "effect", "others", "door, impact", 0.85],
  ["soft-sweep", "Soft Sweep", "effect", "others", "wind, motion", 1.15],
  ["lantern-mist", "Lantern Mist", "music", "ambient", "loop, ambient, bells", 12, Tt + "music/lantern-mist.mp3"],
  ["fireball-explosion", "Fireball Explosion", "effect", "combat", "fire, explosion, magic", 1.65, Tt + "sfx/fireball-explosion.mp3"]
], Wt = Object.fromEntries(be.map(([i, l, p, L, v, E, T]) => [
  i,
  { name: l, audio: { url: T ?? ee("audio/" + i + ".mp3"), category: p, folder: L, tags: v, duration: E, volume: 0.65, start: 0, end: null, loop: p === "music" } }
])), we = Object.keys(Wt);
function zt(i, l = !1) {
  var p;
  if (i.startsWith("$.")) {
    const L = i.substring(2);
    try {
      const v = localStorage.getItem(
        l ? `${X}/spells/${L}` : `${X}/spells/${$.room.id}/${L}`
      ), E = JSON.parse(v ?? "null");
      if (typeof (E == null ? void 0 : E.name) == "string" && typeof ((p = E.audio) == null ? void 0 : p.url) == "string" && (E.audio.category === "music" || E.audio.category === "effect"))
        return typeof E.audio.tags == "string" ? E : { ...E, audio: { ...E.audio, tags: "" } };
    } catch {
    }
    return;
  }
  return Wt[i];
}
const Ct = Gt;
function ve(i) {
  return i && i.__esModule && Object.prototype.hasOwnProperty.call(i, "default") ? i.default : i;
}
function lt(i) {
  throw new Error('Could not dynamically require "' + i + '". Please configure the dynamicRequireTargets or/and ignoreDynamicRequires option of @rollup/plugin-commonjs appropriately for this require call to work.');
}
var wt = { exports: {} }, Ut;
function Ie() {
  return Ut || (Ut = 1, function(i, l) {
    (function(p) {
      i.exports = p();
    })(function() {
      return function p(L, v, E) {
        function T(O, P) {
          if (!v[O]) {
            if (!L[O]) {
              var q = typeof lt == "function" && lt;
              if (!P && q) return q(O, !0);
              if (x) return x(O, !0);
              throw new Error("Cannot find module '" + O + "'");
            }
            P = v[O] = { exports: {} }, L[O][0].call(P.exports, function(Y) {
              var A = L[O][1][Y];
              return T(A || Y);
            }, P, P.exports, p, L, v, E);
          }
          return v[O].exports;
        }
        for (var x = typeof lt == "function" && lt, U = 0; U < E.length; U++) T(E[U]);
        return T;
      }({ 1: [function(p, L, v) {
        (function(E, T, x, U, O, P, q, Y, A) {
          var h = p("crypto");
          function _(a, f) {
            f = I(a, f);
            var n;
            return (n = f.algorithm !== "passthrough" ? h.createHash(f.algorithm) : new M()).write === void 0 && (n.write = n.update, n.end = n.update), b(f, n).dispatch(a), n.update || n.end(""), n.digest ? n.digest(f.encoding === "buffer" ? void 0 : f.encoding) : (a = n.read(), f.encoding !== "buffer" ? a.toString(f.encoding) : a);
          }
          (v = L.exports = _).sha1 = function(a) {
            return _(a);
          }, v.keys = function(a) {
            return _(a, { excludeValues: !0, algorithm: "sha1", encoding: "hex" });
          }, v.MD5 = function(a) {
            return _(a, { algorithm: "md5", encoding: "hex" });
          }, v.keysMD5 = function(a) {
            return _(a, { algorithm: "md5", encoding: "hex", excludeValues: !0 });
          };
          var d = h.getHashes ? h.getHashes().slice() : ["sha1", "md5"], g = (d.push("passthrough"), ["buffer", "hex", "binary", "base64"]);
          function I(a, f) {
            var n = {};
            if (n.algorithm = (f = f || {}).algorithm || "sha1", n.encoding = f.encoding || "hex", n.excludeValues = !!f.excludeValues, n.algorithm = n.algorithm.toLowerCase(), n.encoding = n.encoding.toLowerCase(), n.ignoreUnknown = f.ignoreUnknown === !0, n.respectType = f.respectType !== !1, n.respectFunctionNames = f.respectFunctionNames !== !1, n.respectFunctionProperties = f.respectFunctionProperties !== !1, n.unorderedArrays = f.unorderedArrays === !0, n.unorderedSets = f.unorderedSets !== !1, n.unorderedObjects = f.unorderedObjects !== !1, n.replacer = f.replacer || void 0, n.excludeKeys = f.excludeKeys || void 0, a === void 0) throw new Error("Object argument required.");
            for (var o = 0; o < d.length; ++o) d[o].toLowerCase() === n.algorithm.toLowerCase() && (n.algorithm = d[o]);
            if (d.indexOf(n.algorithm) === -1) throw new Error('Algorithm "' + n.algorithm + '"  not supported. supported values: ' + d.join(", "));
            if (g.indexOf(n.encoding) === -1 && n.algorithm !== "passthrough") throw new Error('Encoding "' + n.encoding + '"  not supported. supported values: ' + g.join(", "));
            return n;
          }
          function m(a) {
            if (typeof a == "function") return /^function\s+\w*\s*\(\s*\)\s*{\s+\[native code\]\s+}$/i.exec(Function.prototype.toString.call(a)) != null;
          }
          function b(a, f, n) {
            n = n || [];
            function o(e) {
              return f.update ? f.update(e, "utf8") : f.write(e, "utf8");
            }
            return { dispatch: function(e) {
              return this["_" + ((e = a.replacer ? a.replacer(e) : e) === null ? "null" : typeof e)](e);
            }, _object: function(e) {
              var u, c = Object.prototype.toString.call(e), j = /\[object (.*)\]/i.exec(c);
              if (j = (j = j ? j[1] : "unknown:[" + c + "]").toLowerCase(), 0 <= (c = n.indexOf(e))) return this.dispatch("[CIRCULAR:" + c + "]");
              if (n.push(e), x !== void 0 && x.isBuffer && x.isBuffer(e)) return o("buffer:"), o(e);
              if (j === "object" || j === "function" || j === "asyncfunction") return c = Object.keys(e), a.unorderedObjects && (c = c.sort()), a.respectType === !1 || m(e) || c.splice(0, 0, "prototype", "__proto__", "constructor"), a.excludeKeys && (c = c.filter(function(C) {
                return !a.excludeKeys(C);
              })), o("object:" + c.length + ":"), u = this, c.forEach(function(C) {
                u.dispatch(C), o(":"), a.excludeValues || u.dispatch(e[C]), o(",");
              });
              if (!this["_" + j]) {
                if (a.ignoreUnknown) return o("[" + j + "]");
                throw new Error('Unknown object type "' + j + '"');
              }
              this["_" + j](e);
            }, _array: function(e, C) {
              C = C !== void 0 ? C : a.unorderedArrays !== !1;
              var c = this;
              if (o("array:" + e.length + ":"), !C || e.length <= 1) return e.forEach(function(N) {
                return c.dispatch(N);
              });
              var j = [], C = e.map(function(N) {
                var B = new M(), V = n.slice();
                return b(a, B, V).dispatch(N), j = j.concat(V.slice(n.length)), B.read().toString();
              });
              return n = n.concat(j), C.sort(), this._array(C, !1);
            }, _date: function(e) {
              return o("date:" + e.toJSON());
            }, _symbol: function(e) {
              return o("symbol:" + e.toString());
            }, _error: function(e) {
              return o("error:" + e.toString());
            }, _boolean: function(e) {
              return o("bool:" + e.toString());
            }, _string: function(e) {
              o("string:" + e.length + ":"), o(e.toString());
            }, _function: function(e) {
              o("fn:"), m(e) ? this.dispatch("[native]") : this.dispatch(e.toString()), a.respectFunctionNames !== !1 && this.dispatch("function-name:" + String(e.name)), a.respectFunctionProperties && this._object(e);
            }, _number: function(e) {
              return o("number:" + e.toString());
            }, _xml: function(e) {
              return o("xml:" + e.toString());
            }, _null: function() {
              return o("Null");
            }, _undefined: function() {
              return o("Undefined");
            }, _regexp: function(e) {
              return o("regex:" + e.toString());
            }, _uint8array: function(e) {
              return o("uint8array:"), this.dispatch(Array.prototype.slice.call(e));
            }, _uint8clampedarray: function(e) {
              return o("uint8clampedarray:"), this.dispatch(Array.prototype.slice.call(e));
            }, _int8array: function(e) {
              return o("int8array:"), this.dispatch(Array.prototype.slice.call(e));
            }, _uint16array: function(e) {
              return o("uint16array:"), this.dispatch(Array.prototype.slice.call(e));
            }, _int16array: function(e) {
              return o("int16array:"), this.dispatch(Array.prototype.slice.call(e));
            }, _uint32array: function(e) {
              return o("uint32array:"), this.dispatch(Array.prototype.slice.call(e));
            }, _int32array: function(e) {
              return o("int32array:"), this.dispatch(Array.prototype.slice.call(e));
            }, _float32array: function(e) {
              return o("float32array:"), this.dispatch(Array.prototype.slice.call(e));
            }, _float64array: function(e) {
              return o("float64array:"), this.dispatch(Array.prototype.slice.call(e));
            }, _arraybuffer: function(e) {
              return o("arraybuffer:"), this.dispatch(new Uint8Array(e));
            }, _url: function(e) {
              return o("url:" + e.toString());
            }, _map: function(e) {
              return o("map:"), e = Array.from(e), this._array(e, a.unorderedSets !== !1);
            }, _set: function(e) {
              return o("set:"), e = Array.from(e), this._array(e, a.unorderedSets !== !1);
            }, _file: function(e) {
              return o("file:"), this.dispatch([e.name, e.size, e.type, e.lastModfied]);
            }, _blob: function() {
              if (a.ignoreUnknown) return o("[blob]");
              throw Error(`Hashing Blob objects is currently not supported
(see https://github.com/puleos/object-hash/issues/26)
Use "options.replacer" or "options.ignoreUnknown"
`);
            }, _domwindow: function() {
              return o("domwindow");
            }, _bigint: function(e) {
              return o("bigint:" + e.toString());
            }, _process: function() {
              return o("process");
            }, _timer: function() {
              return o("timer");
            }, _pipe: function() {
              return o("pipe");
            }, _tcp: function() {
              return o("tcp");
            }, _udp: function() {
              return o("udp");
            }, _tty: function() {
              return o("tty");
            }, _statwatcher: function() {
              return o("statwatcher");
            }, _securecontext: function() {
              return o("securecontext");
            }, _connection: function() {
              return o("connection");
            }, _zlib: function() {
              return o("zlib");
            }, _context: function() {
              return o("context");
            }, _nodescript: function() {
              return o("nodescript");
            }, _httpparser: function() {
              return o("httpparser");
            }, _dataview: function() {
              return o("dataview");
            }, _signal: function() {
              return o("signal");
            }, _fsevent: function() {
              return o("fsevent");
            }, _tlswrap: function() {
              return o("tlswrap");
            } };
          }
          function M() {
            return { buf: "", write: function(a) {
              this.buf += a;
            }, end: function(a) {
              this.buf += a;
            }, read: function() {
              return this.buf;
            } };
          }
          v.writeToStream = function(a, f, n) {
            return n === void 0 && (n = f, f = {}), b(f = I(a, f), n).dispatch(a);
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/fake_9a5aa49d.js", "/");
      }, { buffer: 3, crypto: 5, lYpoI2: 11 }], 2: [function(p, L, v) {
        (function(E, T, x, U, O, P, q, Y, A) {
          (function(h) {
            var _ = typeof Uint8Array < "u" ? Uint8Array : Array, d = 43, g = 47, I = 48, m = 97, b = 65, M = 45, a = 95;
            function f(n) {
              return n = n.charCodeAt(0), n === d || n === M ? 62 : n === g || n === a ? 63 : n < I ? -1 : n < I + 10 ? n - I + 26 + 26 : n < b + 26 ? n - b : n < m + 26 ? n - m + 26 : void 0;
            }
            h.toByteArray = function(n) {
              var o, e;
              if (0 < n.length % 4) throw new Error("Invalid string. Length must be a multiple of 4");
              var u = n.length, u = n.charAt(u - 2) === "=" ? 2 : n.charAt(u - 1) === "=" ? 1 : 0, c = new _(3 * n.length / 4 - u), j = 0 < u ? n.length - 4 : n.length, C = 0;
              function N(B) {
                c[C++] = B;
              }
              for (o = 0; o < j; o += 4, 0) N((16711680 & (e = f(n.charAt(o)) << 18 | f(n.charAt(o + 1)) << 12 | f(n.charAt(o + 2)) << 6 | f(n.charAt(o + 3)))) >> 16), N((65280 & e) >> 8), N(255 & e);
              return u == 2 ? N(255 & (e = f(n.charAt(o)) << 2 | f(n.charAt(o + 1)) >> 4)) : u == 1 && (N((e = f(n.charAt(o)) << 10 | f(n.charAt(o + 1)) << 4 | f(n.charAt(o + 2)) >> 2) >> 8 & 255), N(255 & e)), c;
            }, h.fromByteArray = function(n) {
              var o, e, u, c, j = n.length % 3, C = "";
              function N(B) {
                return "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".charAt(B);
              }
              for (o = 0, u = n.length - j; o < u; o += 3) e = (n[o] << 16) + (n[o + 1] << 8) + n[o + 2], C += N((c = e) >> 18 & 63) + N(c >> 12 & 63) + N(c >> 6 & 63) + N(63 & c);
              switch (j) {
                case 1:
                  C = (C += N((e = n[n.length - 1]) >> 2)) + N(e << 4 & 63) + "==";
                  break;
                case 2:
                  C = (C = (C += N((e = (n[n.length - 2] << 8) + n[n.length - 1]) >> 10)) + N(e >> 4 & 63)) + N(e << 2 & 63) + "=";
              }
              return C;
            };
          })(v === void 0 ? this.base64js = {} : v);
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/base64-js/lib/b64.js", "/node_modules/gulp-browserify/node_modules/base64-js/lib");
      }, { buffer: 3, lYpoI2: 11 }], 3: [function(p, L, v) {
        (function(E, T, d, U, O, P, q, Y, A) {
          var h = p("base64-js"), _ = p("ieee754");
          function d(t, r, s) {
            if (!(this instanceof d)) return new d(t, r, s);
            var w, y, k, D, J = typeof t;
            if (r === "base64" && J == "string") for (t = (D = t).trim ? D.trim() : D.replace(/^\s+|\s+$/g, ""); t.length % 4 != 0; ) t += "=";
            if (J == "number") w = z(t);
            else if (J == "string") w = d.byteLength(t, r);
            else {
              if (J != "object") throw new Error("First argument needs to be a number, array or string.");
              w = z(t.length);
            }
            if (d._useTypedArrays ? y = d._augment(new Uint8Array(w)) : ((y = this).length = w, y._isBuffer = !0), d._useTypedArrays && typeof t.byteLength == "number") y._set(t);
            else if (K(D = t) || d.isBuffer(D) || D && typeof D == "object" && typeof D.length == "number") for (k = 0; k < w; k++) d.isBuffer(t) ? y[k] = t.readUInt8(k) : y[k] = t[k];
            else if (J == "string") y.write(t, 0, r);
            else if (J == "number" && !d._useTypedArrays && !s) for (k = 0; k < w; k++) y[k] = 0;
            return y;
          }
          function g(t, r, s, w) {
            return d._charsWritten = ct(function(y) {
              for (var k = [], D = 0; D < y.length; D++) k.push(255 & y.charCodeAt(D));
              return k;
            }(r), t, s, w);
          }
          function I(t, r, s, w) {
            return d._charsWritten = ct(function(y) {
              for (var k, D, J = [], G = 0; G < y.length; G++) D = y.charCodeAt(G), k = D >> 8, D = D % 256, J.push(D), J.push(k);
              return J;
            }(r), t, s, w);
          }
          function m(t, r, s) {
            var w = "";
            s = Math.min(t.length, s);
            for (var y = r; y < s; y++) w += String.fromCharCode(t[y]);
            return w;
          }
          function b(t, r, s, k) {
            k || (S(typeof s == "boolean", "missing or invalid endian"), S(r != null, "missing offset"), S(r + 1 < t.length, "Trying to read beyond buffer length"));
            var y, k = t.length;
            if (!(k <= r)) return s ? (y = t[r], r + 1 < k && (y |= t[r + 1] << 8)) : (y = t[r] << 8, r + 1 < k && (y |= t[r + 1])), y;
          }
          function M(t, r, s, k) {
            k || (S(typeof s == "boolean", "missing or invalid endian"), S(r != null, "missing offset"), S(r + 3 < t.length, "Trying to read beyond buffer length"));
            var y, k = t.length;
            if (!(k <= r)) return s ? (r + 2 < k && (y = t[r + 2] << 16), r + 1 < k && (y |= t[r + 1] << 8), y |= t[r], r + 3 < k && (y += t[r + 3] << 24 >>> 0)) : (r + 1 < k && (y = t[r + 1] << 16), r + 2 < k && (y |= t[r + 2] << 8), r + 3 < k && (y |= t[r + 3]), y += t[r] << 24 >>> 0), y;
          }
          function a(t, r, s, w) {
            if (w || (S(typeof s == "boolean", "missing or invalid endian"), S(r != null, "missing offset"), S(r + 1 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return w = b(t, r, s, !0), 32768 & w ? -1 * (65535 - w + 1) : w;
          }
          function f(t, r, s, w) {
            if (w || (S(typeof s == "boolean", "missing or invalid endian"), S(r != null, "missing offset"), S(r + 3 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return w = M(t, r, s, !0), 2147483648 & w ? -1 * (4294967295 - w + 1) : w;
          }
          function n(t, r, s, w) {
            return w || (S(typeof s == "boolean", "missing or invalid endian"), S(r + 3 < t.length, "Trying to read beyond buffer length")), _.read(t, r, s, 23, 4);
          }
          function o(t, r, s, w) {
            return w || (S(typeof s == "boolean", "missing or invalid endian"), S(r + 7 < t.length, "Trying to read beyond buffer length")), _.read(t, r, s, 52, 8);
          }
          function e(t, r, s, w, y) {
            if (y || (S(r != null, "missing value"), S(typeof w == "boolean", "missing or invalid endian"), S(s != null, "missing offset"), S(s + 1 < t.length, "trying to write beyond buffer length"), gt(r, 65535)), y = t.length, !(y <= s)) for (var k = 0, D = Math.min(y - s, 2); k < D; k++) t[s + k] = (r & 255 << 8 * (w ? k : 1 - k)) >>> 8 * (w ? k : 1 - k);
          }
          function u(t, r, s, w, y) {
            if (y || (S(r != null, "missing value"), S(typeof w == "boolean", "missing or invalid endian"), S(s != null, "missing offset"), S(s + 3 < t.length, "trying to write beyond buffer length"), gt(r, 4294967295)), y = t.length, !(y <= s)) for (var k = 0, D = Math.min(y - s, 4); k < D; k++) t[s + k] = r >>> 8 * (w ? k : 3 - k) & 255;
          }
          function c(t, r, s, w, y) {
            y || (S(r != null, "missing value"), S(typeof w == "boolean", "missing or invalid endian"), S(s != null, "missing offset"), S(s + 1 < t.length, "Trying to write beyond buffer length"), mt(r, 32767, -32768)), t.length <= s || e(t, 0 <= r ? r : 65535 + r + 1, s, w, y);
          }
          function j(t, r, s, w, y) {
            y || (S(r != null, "missing value"), S(typeof w == "boolean", "missing or invalid endian"), S(s != null, "missing offset"), S(s + 3 < t.length, "Trying to write beyond buffer length"), mt(r, 2147483647, -2147483648)), t.length <= s || u(t, 0 <= r ? r : 4294967295 + r + 1, s, w, y);
          }
          function C(t, r, s, w, y) {
            y || (S(r != null, "missing value"), S(typeof w == "boolean", "missing or invalid endian"), S(s != null, "missing offset"), S(s + 3 < t.length, "Trying to write beyond buffer length"), Lt(r, 34028234663852886e22, -34028234663852886e22)), t.length <= s || _.write(t, r, s, w, 23, 4);
          }
          function N(t, r, s, w, y) {
            y || (S(r != null, "missing value"), S(typeof w == "boolean", "missing or invalid endian"), S(s != null, "missing offset"), S(s + 7 < t.length, "Trying to write beyond buffer length"), Lt(r, 17976931348623157e292, -17976931348623157e292)), t.length <= s || _.write(t, r, s, w, 52, 8);
          }
          v.Buffer = d, v.SlowBuffer = d, v.INSPECT_MAX_BYTES = 50, d.poolSize = 8192, d._useTypedArrays = function() {
            try {
              var t = new ArrayBuffer(0), r = new Uint8Array(t);
              return r.foo = function() {
                return 42;
              }, r.foo() === 42 && typeof r.subarray == "function";
            } catch {
              return !1;
            }
          }(), d.isEncoding = function(t) {
            switch (String(t).toLowerCase()) {
              case "hex":
              case "utf8":
              case "utf-8":
              case "ascii":
              case "binary":
              case "base64":
              case "raw":
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                return !0;
              default:
                return !1;
            }
          }, d.isBuffer = function(t) {
            return !(t == null || !t._isBuffer);
          }, d.byteLength = function(t, r) {
            var s;
            switch (t += "", r || "utf8") {
              case "hex":
                s = t.length / 2;
                break;
              case "utf8":
              case "utf-8":
                s = nt(t).length;
                break;
              case "ascii":
              case "binary":
              case "raw":
                s = t.length;
                break;
              case "base64":
                s = xt(t).length;
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                s = 2 * t.length;
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return s;
          }, d.concat = function(t, r) {
            if (S(K(t), `Usage: Buffer.concat(list, [totalLength])
list should be an Array.`), t.length === 0) return new d(0);
            if (t.length === 1) return t[0];
            if (typeof r != "number") for (y = r = 0; y < t.length; y++) r += t[y].length;
            for (var s = new d(r), w = 0, y = 0; y < t.length; y++) {
              var k = t[y];
              k.copy(s, w), w += k.length;
            }
            return s;
          }, d.prototype.write = function(t, r, s, w) {
            isFinite(r) ? isFinite(s) || (w = s, s = void 0) : (G = w, w = r, r = s, s = G), r = Number(r) || 0;
            var y, k, D, J, G = this.length - r;
            switch ((!s || G < (s = Number(s))) && (s = G), w = String(w || "utf8").toLowerCase()) {
              case "hex":
                y = function(et, Q, Z, W) {
                  Z = Number(Z) || 0;
                  var H = et.length - Z;
                  (!W || H < (W = Number(W))) && (W = H), S((H = Q.length) % 2 == 0, "Invalid hex string"), H / 2 < W && (W = H / 2);
                  for (var ot = 0; ot < W; ot++) {
                    var kt = parseInt(Q.substr(2 * ot, 2), 16);
                    S(!isNaN(kt), "Invalid hex string"), et[Z + ot] = kt;
                  }
                  return d._charsWritten = 2 * ot, ot;
                }(this, t, r, s);
                break;
              case "utf8":
              case "utf-8":
                k = this, D = r, J = s, y = d._charsWritten = ct(nt(t), k, D, J);
                break;
              case "ascii":
              case "binary":
                y = g(this, t, r, s);
                break;
              case "base64":
                k = this, D = r, J = s, y = d._charsWritten = ct(xt(t), k, D, J);
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                y = I(this, t, r, s);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return y;
          }, d.prototype.toString = function(t, r, s) {
            var w, y, k, D, J = this;
            if (t = String(t || "utf8").toLowerCase(), r = Number(r) || 0, (s = s !== void 0 ? Number(s) : J.length) === r) return "";
            switch (t) {
              case "hex":
                w = function(G, et, Q) {
                  var Z = G.length;
                  (!et || et < 0) && (et = 0), (!Q || Q < 0 || Z < Q) && (Q = Z);
                  for (var W = "", H = et; H < Q; H++) W += R(G[H]);
                  return W;
                }(J, r, s);
                break;
              case "utf8":
              case "utf-8":
                w = function(G, et, Q) {
                  var Z = "", W = "";
                  Q = Math.min(G.length, Q);
                  for (var H = et; H < Q; H++) G[H] <= 127 ? (Z += St(W) + String.fromCharCode(G[H]), W = "") : W += "%" + G[H].toString(16);
                  return Z + St(W);
                }(J, r, s);
                break;
              case "ascii":
              case "binary":
                w = m(J, r, s);
                break;
              case "base64":
                y = J, D = s, w = (k = r) === 0 && D === y.length ? h.fromByteArray(y) : h.fromByteArray(y.slice(k, D));
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                w = function(G, et, Q) {
                  for (var Z = G.slice(et, Q), W = "", H = 0; H < Z.length; H += 2) W += String.fromCharCode(Z[H] + 256 * Z[H + 1]);
                  return W;
                }(J, r, s);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return w;
          }, d.prototype.toJSON = function() {
            return { type: "Buffer", data: Array.prototype.slice.call(this._arr || this, 0) };
          }, d.prototype.copy = function(t, r, s, w) {
            if (r = r || 0, (w = w || w === 0 ? w : this.length) !== (s = s || 0) && t.length !== 0 && this.length !== 0) {
              S(s <= w, "sourceEnd < sourceStart"), S(0 <= r && r < t.length, "targetStart out of bounds"), S(0 <= s && s < this.length, "sourceStart out of bounds"), S(0 <= w && w <= this.length, "sourceEnd out of bounds"), w > this.length && (w = this.length);
              var y = (w = t.length - r < w - s ? t.length - r + s : w) - s;
              if (y < 100 || !d._useTypedArrays) for (var k = 0; k < y; k++) t[k + r] = this[k + s];
              else t._set(this.subarray(s, s + y), r);
            }
          }, d.prototype.slice = function(t, r) {
            var s = this.length;
            if (t = V(t, s, 0), r = V(r, s, s), d._useTypedArrays) return d._augment(this.subarray(t, r));
            for (var w = r - t, y = new d(w, void 0, !0), k = 0; k < w; k++) y[k] = this[k + t];
            return y;
          }, d.prototype.get = function(t) {
            return console.log(".get() is deprecated. Access using array indexes instead."), this.readUInt8(t);
          }, d.prototype.set = function(t, r) {
            return console.log(".set() is deprecated. Access using array indexes instead."), this.writeUInt8(t, r);
          }, d.prototype.readUInt8 = function(t, r) {
            if (r || (S(t != null, "missing offset"), S(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return this[t];
          }, d.prototype.readUInt16LE = function(t, r) {
            return b(this, t, !0, r);
          }, d.prototype.readUInt16BE = function(t, r) {
            return b(this, t, !1, r);
          }, d.prototype.readUInt32LE = function(t, r) {
            return M(this, t, !0, r);
          }, d.prototype.readUInt32BE = function(t, r) {
            return M(this, t, !1, r);
          }, d.prototype.readInt8 = function(t, r) {
            if (r || (S(t != null, "missing offset"), S(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return 128 & this[t] ? -1 * (255 - this[t] + 1) : this[t];
          }, d.prototype.readInt16LE = function(t, r) {
            return a(this, t, !0, r);
          }, d.prototype.readInt16BE = function(t, r) {
            return a(this, t, !1, r);
          }, d.prototype.readInt32LE = function(t, r) {
            return f(this, t, !0, r);
          }, d.prototype.readInt32BE = function(t, r) {
            return f(this, t, !1, r);
          }, d.prototype.readFloatLE = function(t, r) {
            return n(this, t, !0, r);
          }, d.prototype.readFloatBE = function(t, r) {
            return n(this, t, !1, r);
          }, d.prototype.readDoubleLE = function(t, r) {
            return o(this, t, !0, r);
          }, d.prototype.readDoubleBE = function(t, r) {
            return o(this, t, !1, r);
          }, d.prototype.writeUInt8 = function(t, r, s) {
            s || (S(t != null, "missing value"), S(r != null, "missing offset"), S(r < this.length, "trying to write beyond buffer length"), gt(t, 255)), r >= this.length || (this[r] = t);
          }, d.prototype.writeUInt16LE = function(t, r, s) {
            e(this, t, r, !0, s);
          }, d.prototype.writeUInt16BE = function(t, r, s) {
            e(this, t, r, !1, s);
          }, d.prototype.writeUInt32LE = function(t, r, s) {
            u(this, t, r, !0, s);
          }, d.prototype.writeUInt32BE = function(t, r, s) {
            u(this, t, r, !1, s);
          }, d.prototype.writeInt8 = function(t, r, s) {
            s || (S(t != null, "missing value"), S(r != null, "missing offset"), S(r < this.length, "Trying to write beyond buffer length"), mt(t, 127, -128)), r >= this.length || (0 <= t ? this.writeUInt8(t, r, s) : this.writeUInt8(255 + t + 1, r, s));
          }, d.prototype.writeInt16LE = function(t, r, s) {
            c(this, t, r, !0, s);
          }, d.prototype.writeInt16BE = function(t, r, s) {
            c(this, t, r, !1, s);
          }, d.prototype.writeInt32LE = function(t, r, s) {
            j(this, t, r, !0, s);
          }, d.prototype.writeInt32BE = function(t, r, s) {
            j(this, t, r, !1, s);
          }, d.prototype.writeFloatLE = function(t, r, s) {
            C(this, t, r, !0, s);
          }, d.prototype.writeFloatBE = function(t, r, s) {
            C(this, t, r, !1, s);
          }, d.prototype.writeDoubleLE = function(t, r, s) {
            N(this, t, r, !0, s);
          }, d.prototype.writeDoubleBE = function(t, r, s) {
            N(this, t, r, !1, s);
          }, d.prototype.fill = function(t, r, s) {
            if (r = r || 0, s = s || this.length, S(typeof (t = typeof (t = t || 0) == "string" ? t.charCodeAt(0) : t) == "number" && !isNaN(t), "value is not a number"), S(r <= s, "end < start"), s !== r && this.length !== 0) {
              S(0 <= r && r < this.length, "start out of bounds"), S(0 <= s && s <= this.length, "end out of bounds");
              for (var w = r; w < s; w++) this[w] = t;
            }
          }, d.prototype.inspect = function() {
            for (var t = [], r = this.length, s = 0; s < r; s++) if (t[s] = R(this[s]), s === v.INSPECT_MAX_BYTES) {
              t[s + 1] = "...";
              break;
            }
            return "<Buffer " + t.join(" ") + ">";
          }, d.prototype.toArrayBuffer = function() {
            if (typeof Uint8Array > "u") throw new Error("Buffer.toArrayBuffer not supported in this browser");
            if (d._useTypedArrays) return new d(this).buffer;
            for (var t = new Uint8Array(this.length), r = 0, s = t.length; r < s; r += 1) t[r] = this[r];
            return t.buffer;
          };
          var B = d.prototype;
          function V(t, r, s) {
            return typeof t != "number" ? s : r <= (t = ~~t) ? r : 0 <= t || 0 <= (t += r) ? t : 0;
          }
          function z(t) {
            return (t = ~~Math.ceil(+t)) < 0 ? 0 : t;
          }
          function K(t) {
            return (Array.isArray || function(r) {
              return Object.prototype.toString.call(r) === "[object Array]";
            })(t);
          }
          function R(t) {
            return t < 16 ? "0" + t.toString(16) : t.toString(16);
          }
          function nt(t) {
            for (var r = [], s = 0; s < t.length; s++) {
              var w = t.charCodeAt(s);
              if (w <= 127) r.push(t.charCodeAt(s));
              else for (var y = s, k = (55296 <= w && w <= 57343 && s++, encodeURIComponent(t.slice(y, s + 1)).substr(1).split("%")), D = 0; D < k.length; D++) r.push(parseInt(k[D], 16));
            }
            return r;
          }
          function xt(t) {
            return h.toByteArray(t);
          }
          function ct(t, r, s, w) {
            for (var y = 0; y < w && !(y + s >= r.length || y >= t.length); y++) r[y + s] = t[y];
            return y;
          }
          function St(t) {
            try {
              return decodeURIComponent(t);
            } catch {
              return "�";
            }
          }
          function gt(t, r) {
            S(typeof t == "number", "cannot write a non-number as a number"), S(0 <= t, "specified a negative value for writing an unsigned value"), S(t <= r, "value is larger than maximum value for type"), S(Math.floor(t) === t, "value has a fractional component");
          }
          function mt(t, r, s) {
            S(typeof t == "number", "cannot write a non-number as a number"), S(t <= r, "value larger than maximum allowed value"), S(s <= t, "value smaller than minimum allowed value"), S(Math.floor(t) === t, "value has a fractional component");
          }
          function Lt(t, r, s) {
            S(typeof t == "number", "cannot write a non-number as a number"), S(t <= r, "value larger than maximum allowed value"), S(s <= t, "value smaller than minimum allowed value");
          }
          function S(t, r) {
            if (!t) throw new Error(r || "Failed assertion");
          }
          d._augment = function(t) {
            return t._isBuffer = !0, t._get = t.get, t._set = t.set, t.get = B.get, t.set = B.set, t.write = B.write, t.toString = B.toString, t.toLocaleString = B.toString, t.toJSON = B.toJSON, t.copy = B.copy, t.slice = B.slice, t.readUInt8 = B.readUInt8, t.readUInt16LE = B.readUInt16LE, t.readUInt16BE = B.readUInt16BE, t.readUInt32LE = B.readUInt32LE, t.readUInt32BE = B.readUInt32BE, t.readInt8 = B.readInt8, t.readInt16LE = B.readInt16LE, t.readInt16BE = B.readInt16BE, t.readInt32LE = B.readInt32LE, t.readInt32BE = B.readInt32BE, t.readFloatLE = B.readFloatLE, t.readFloatBE = B.readFloatBE, t.readDoubleLE = B.readDoubleLE, t.readDoubleBE = B.readDoubleBE, t.writeUInt8 = B.writeUInt8, t.writeUInt16LE = B.writeUInt16LE, t.writeUInt16BE = B.writeUInt16BE, t.writeUInt32LE = B.writeUInt32LE, t.writeUInt32BE = B.writeUInt32BE, t.writeInt8 = B.writeInt8, t.writeInt16LE = B.writeInt16LE, t.writeInt16BE = B.writeInt16BE, t.writeInt32LE = B.writeInt32LE, t.writeInt32BE = B.writeInt32BE, t.writeFloatLE = B.writeFloatLE, t.writeFloatBE = B.writeFloatBE, t.writeDoubleLE = B.writeDoubleLE, t.writeDoubleBE = B.writeDoubleBE, t.fill = B.fill, t.inspect = B.inspect, t.toArrayBuffer = B.toArrayBuffer, t;
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/buffer/index.js", "/node_modules/gulp-browserify/node_modules/buffer");
      }, { "base64-js": 2, buffer: 3, ieee754: 10, lYpoI2: 11 }], 4: [function(p, L, v) {
        (function(E, T, h, U, O, P, q, Y, A) {
          var h = p("buffer").Buffer, _ = 4, d = new h(_);
          d.fill(0), L.exports = { hash: function(g, I, m, b) {
            for (var M = I(function(e, u) {
              e.length % _ != 0 && (c = e.length + (_ - e.length % _), e = h.concat([e, d], c));
              for (var c, j = [], C = u ? e.readInt32BE : e.readInt32LE, N = 0; N < e.length; N += _) j.push(C.call(e, N));
              return j;
            }(g = h.isBuffer(g) ? g : new h(g), b), 8 * g.length), I = b, a = new h(m), f = I ? a.writeInt32BE : a.writeInt32LE, n = 0; n < M.length; n++) f.call(a, M[n], 4 * n, !0);
            return a;
          } };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/helpers.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 5: [function(p, L, v) {
        (function(E, T, h, U, O, P, q, Y, A) {
          var h = p("buffer").Buffer, _ = p("./sha"), d = p("./sha256"), g = p("./rng"), I = { sha1: _, sha256: d, md5: p("./md5") }, m = 64, b = new h(m);
          function M(e, u) {
            var c = I[e = e || "sha1"], j = [];
            return c || a("algorithm:", e, "is not yet supported"), { update: function(C) {
              return h.isBuffer(C) || (C = new h(C)), j.push(C), C.length, this;
            }, digest: function(C) {
              var N = h.concat(j), N = u ? function(B, V, z) {
                h.isBuffer(V) || (V = new h(V)), h.isBuffer(z) || (z = new h(z)), V.length > m ? V = B(V) : V.length < m && (V = h.concat([V, b], m));
                for (var K = new h(m), R = new h(m), nt = 0; nt < m; nt++) K[nt] = 54 ^ V[nt], R[nt] = 92 ^ V[nt];
                return z = B(h.concat([K, z])), B(h.concat([R, z]));
              }(c, u, N) : c(N);
              return j = null, C ? N.toString(C) : N;
            } };
          }
          function a() {
            var e = [].slice.call(arguments).join(" ");
            throw new Error([e, "we accept pull requests", "http://github.com/dominictarr/crypto-browserify"].join(`
`));
          }
          b.fill(0), v.createHash = function(e) {
            return M(e);
          }, v.createHmac = M, v.randomBytes = function(e, u) {
            if (!u || !u.call) return new h(g(e));
            try {
              u.call(this, void 0, new h(g(e)));
            } catch (c) {
              u(c);
            }
          };
          var f, n = ["createCredentials", "createCipher", "createCipheriv", "createDecipher", "createDecipheriv", "createSign", "createVerify", "createDiffieHellman", "pbkdf2"], o = function(e) {
            v[e] = function() {
              a("sorry,", e, "is not implemented yet");
            };
          };
          for (f in n) o(n[f]);
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/index.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./md5": 6, "./rng": 7, "./sha": 8, "./sha256": 9, buffer: 3, lYpoI2: 11 }], 6: [function(p, L, v) {
        (function(E, T, x, U, O, P, q, Y, A) {
          var h = p("./helpers");
          function _(a, f) {
            a[f >> 5] |= 128 << f % 32, a[14 + (f + 64 >>> 9 << 4)] = f;
            for (var n = 1732584193, o = -271733879, e = -1732584194, u = 271733878, c = 0; c < a.length; c += 16) {
              var j = n, C = o, N = e, B = u, n = g(n, o, e, u, a[c + 0], 7, -680876936), u = g(u, n, o, e, a[c + 1], 12, -389564586), e = g(e, u, n, o, a[c + 2], 17, 606105819), o = g(o, e, u, n, a[c + 3], 22, -1044525330);
              n = g(n, o, e, u, a[c + 4], 7, -176418897), u = g(u, n, o, e, a[c + 5], 12, 1200080426), e = g(e, u, n, o, a[c + 6], 17, -1473231341), o = g(o, e, u, n, a[c + 7], 22, -45705983), n = g(n, o, e, u, a[c + 8], 7, 1770035416), u = g(u, n, o, e, a[c + 9], 12, -1958414417), e = g(e, u, n, o, a[c + 10], 17, -42063), o = g(o, e, u, n, a[c + 11], 22, -1990404162), n = g(n, o, e, u, a[c + 12], 7, 1804603682), u = g(u, n, o, e, a[c + 13], 12, -40341101), e = g(e, u, n, o, a[c + 14], 17, -1502002290), n = I(n, o = g(o, e, u, n, a[c + 15], 22, 1236535329), e, u, a[c + 1], 5, -165796510), u = I(u, n, o, e, a[c + 6], 9, -1069501632), e = I(e, u, n, o, a[c + 11], 14, 643717713), o = I(o, e, u, n, a[c + 0], 20, -373897302), n = I(n, o, e, u, a[c + 5], 5, -701558691), u = I(u, n, o, e, a[c + 10], 9, 38016083), e = I(e, u, n, o, a[c + 15], 14, -660478335), o = I(o, e, u, n, a[c + 4], 20, -405537848), n = I(n, o, e, u, a[c + 9], 5, 568446438), u = I(u, n, o, e, a[c + 14], 9, -1019803690), e = I(e, u, n, o, a[c + 3], 14, -187363961), o = I(o, e, u, n, a[c + 8], 20, 1163531501), n = I(n, o, e, u, a[c + 13], 5, -1444681467), u = I(u, n, o, e, a[c + 2], 9, -51403784), e = I(e, u, n, o, a[c + 7], 14, 1735328473), n = m(n, o = I(o, e, u, n, a[c + 12], 20, -1926607734), e, u, a[c + 5], 4, -378558), u = m(u, n, o, e, a[c + 8], 11, -2022574463), e = m(e, u, n, o, a[c + 11], 16, 1839030562), o = m(o, e, u, n, a[c + 14], 23, -35309556), n = m(n, o, e, u, a[c + 1], 4, -1530992060), u = m(u, n, o, e, a[c + 4], 11, 1272893353), e = m(e, u, n, o, a[c + 7], 16, -155497632), o = m(o, e, u, n, a[c + 10], 23, -1094730640), n = m(n, o, e, u, a[c + 13], 4, 681279174), u = m(u, n, o, e, a[c + 0], 11, -358537222), e = m(e, u, n, o, a[c + 3], 16, -722521979), o = m(o, e, u, n, a[c + 6], 23, 76029189), n = m(n, o, e, u, a[c + 9], 4, -640364487), u = m(u, n, o, e, a[c + 12], 11, -421815835), e = m(e, u, n, o, a[c + 15], 16, 530742520), n = b(n, o = m(o, e, u, n, a[c + 2], 23, -995338651), e, u, a[c + 0], 6, -198630844), u = b(u, n, o, e, a[c + 7], 10, 1126891415), e = b(e, u, n, o, a[c + 14], 15, -1416354905), o = b(o, e, u, n, a[c + 5], 21, -57434055), n = b(n, o, e, u, a[c + 12], 6, 1700485571), u = b(u, n, o, e, a[c + 3], 10, -1894986606), e = b(e, u, n, o, a[c + 10], 15, -1051523), o = b(o, e, u, n, a[c + 1], 21, -2054922799), n = b(n, o, e, u, a[c + 8], 6, 1873313359), u = b(u, n, o, e, a[c + 15], 10, -30611744), e = b(e, u, n, o, a[c + 6], 15, -1560198380), o = b(o, e, u, n, a[c + 13], 21, 1309151649), n = b(n, o, e, u, a[c + 4], 6, -145523070), u = b(u, n, o, e, a[c + 11], 10, -1120210379), e = b(e, u, n, o, a[c + 2], 15, 718787259), o = b(o, e, u, n, a[c + 9], 21, -343485551), n = M(n, j), o = M(o, C), e = M(e, N), u = M(u, B);
            }
            return Array(n, o, e, u);
          }
          function d(a, f, n, o, e, u) {
            return M((f = M(M(f, a), M(o, u))) << e | f >>> 32 - e, n);
          }
          function g(a, f, n, o, e, u, c) {
            return d(f & n | ~f & o, a, f, e, u, c);
          }
          function I(a, f, n, o, e, u, c) {
            return d(f & o | n & ~o, a, f, e, u, c);
          }
          function m(a, f, n, o, e, u, c) {
            return d(f ^ n ^ o, a, f, e, u, c);
          }
          function b(a, f, n, o, e, u, c) {
            return d(n ^ (f | ~o), a, f, e, u, c);
          }
          function M(a, f) {
            var n = (65535 & a) + (65535 & f);
            return (a >> 16) + (f >> 16) + (n >> 16) << 16 | 65535 & n;
          }
          L.exports = function(a) {
            return h.hash(a, _, 16);
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/md5.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 7: [function(p, L, v) {
        (function(E, T, x, U, O, P, q, Y, A) {
          L.exports = function(h) {
            for (var _, d = new Array(h), g = 0; g < h; g++) (3 & g) == 0 && (_ = 4294967296 * Math.random()), d[g] = _ >>> ((3 & g) << 3) & 255;
            return d;
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/rng.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 8: [function(p, L, v) {
        (function(E, T, x, U, O, P, q, Y, A) {
          var h = p("./helpers");
          function _(I, m) {
            I[m >> 5] |= 128 << 24 - m % 32, I[15 + (m + 64 >> 9 << 4)] = m;
            for (var b, M, a, f = Array(80), n = 1732584193, o = -271733879, e = -1732584194, u = 271733878, c = -1009589776, j = 0; j < I.length; j += 16) {
              for (var C = n, N = o, B = e, V = u, z = c, K = 0; K < 80; K++) {
                f[K] = K < 16 ? I[j + K] : g(f[K - 3] ^ f[K - 8] ^ f[K - 14] ^ f[K - 16], 1);
                var R = d(d(g(n, 5), (R = o, M = e, a = u, (b = K) < 20 ? R & M | ~R & a : !(b < 40) && b < 60 ? R & M | R & a | M & a : R ^ M ^ a)), d(d(c, f[K]), (b = K) < 20 ? 1518500249 : b < 40 ? 1859775393 : b < 60 ? -1894007588 : -899497514)), c = u, u = e, e = g(o, 30), o = n, n = R;
              }
              n = d(n, C), o = d(o, N), e = d(e, B), u = d(u, V), c = d(c, z);
            }
            return Array(n, o, e, u, c);
          }
          function d(I, m) {
            var b = (65535 & I) + (65535 & m);
            return (I >> 16) + (m >> 16) + (b >> 16) << 16 | 65535 & b;
          }
          function g(I, m) {
            return I << m | I >>> 32 - m;
          }
          L.exports = function(I) {
            return h.hash(I, _, 20, !0);
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 9: [function(p, L, v) {
        (function(E, T, x, U, O, P, q, Y, A) {
          function h(m, b) {
            var M = (65535 & m) + (65535 & b);
            return (m >> 16) + (b >> 16) + (M >> 16) << 16 | 65535 & M;
          }
          function _(m, b) {
            var M, a = new Array(1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298), f = new Array(1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225), n = new Array(64);
            m[b >> 5] |= 128 << 24 - b % 32, m[15 + (b + 64 >> 9 << 4)] = b;
            for (var o, e, u = 0; u < m.length; u += 16) {
              for (var c = f[0], j = f[1], C = f[2], N = f[3], B = f[4], V = f[5], z = f[6], K = f[7], R = 0; R < 64; R++) n[R] = R < 16 ? m[R + u] : h(h(h((e = n[R - 2], g(e, 17) ^ g(e, 19) ^ I(e, 10)), n[R - 7]), (e = n[R - 15], g(e, 7) ^ g(e, 18) ^ I(e, 3))), n[R - 16]), M = h(h(h(h(K, g(e = B, 6) ^ g(e, 11) ^ g(e, 25)), B & V ^ ~B & z), a[R]), n[R]), o = h(g(o = c, 2) ^ g(o, 13) ^ g(o, 22), c & j ^ c & C ^ j & C), K = z, z = V, V = B, B = h(N, M), N = C, C = j, j = c, c = h(M, o);
              f[0] = h(c, f[0]), f[1] = h(j, f[1]), f[2] = h(C, f[2]), f[3] = h(N, f[3]), f[4] = h(B, f[4]), f[5] = h(V, f[5]), f[6] = h(z, f[6]), f[7] = h(K, f[7]);
            }
            return f;
          }
          var d = p("./helpers"), g = function(m, b) {
            return m >>> b | m << 32 - b;
          }, I = function(m, b) {
            return m >>> b;
          };
          L.exports = function(m) {
            return d.hash(m, _, 32, !0);
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha256.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 10: [function(p, L, v) {
        (function(E, T, x, U, O, P, q, Y, A) {
          v.read = function(h, _, d, g, u) {
            var m, b, M = 8 * u - g - 1, a = (1 << M) - 1, f = a >> 1, n = -7, o = d ? u - 1 : 0, e = d ? -1 : 1, u = h[_ + o];
            for (o += e, m = u & (1 << -n) - 1, u >>= -n, n += M; 0 < n; m = 256 * m + h[_ + o], o += e, n -= 8) ;
            for (b = m & (1 << -n) - 1, m >>= -n, n += g; 0 < n; b = 256 * b + h[_ + o], o += e, n -= 8) ;
            if (m === 0) m = 1 - f;
            else {
              if (m === a) return b ? NaN : 1 / 0 * (u ? -1 : 1);
              b += Math.pow(2, g), m -= f;
            }
            return (u ? -1 : 1) * b * Math.pow(2, m - g);
          }, v.write = function(h, _, d, g, I, c) {
            var b, M, a = 8 * c - I - 1, f = (1 << a) - 1, n = f >> 1, o = I === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, e = g ? 0 : c - 1, u = g ? 1 : -1, c = _ < 0 || _ === 0 && 1 / _ < 0 ? 1 : 0;
            for (_ = Math.abs(_), isNaN(_) || _ === 1 / 0 ? (M = isNaN(_) ? 1 : 0, b = f) : (b = Math.floor(Math.log(_) / Math.LN2), _ * (g = Math.pow(2, -b)) < 1 && (b--, g *= 2), 2 <= (_ += 1 <= b + n ? o / g : o * Math.pow(2, 1 - n)) * g && (b++, g /= 2), f <= b + n ? (M = 0, b = f) : 1 <= b + n ? (M = (_ * g - 1) * Math.pow(2, I), b += n) : (M = _ * Math.pow(2, n - 1) * Math.pow(2, I), b = 0)); 8 <= I; h[d + e] = 255 & M, e += u, M /= 256, I -= 8) ;
            for (b = b << I | M, a += I; 0 < a; h[d + e] = 255 & b, e += u, b /= 256, a -= 8) ;
            h[d + e - u] |= 128 * c;
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/ieee754/index.js", "/node_modules/gulp-browserify/node_modules/ieee754");
      }, { buffer: 3, lYpoI2: 11 }], 11: [function(p, L, v) {
        (function(E, T, x, U, O, P, q, Y, A) {
          var h, _, d;
          function g() {
          }
          (E = L.exports = {}).nextTick = (_ = typeof window < "u" && window.setImmediate, d = typeof window < "u" && window.postMessage && window.addEventListener, _ ? function(I) {
            return window.setImmediate(I);
          } : d ? (h = [], window.addEventListener("message", function(I) {
            var m = I.source;
            m !== window && m !== null || I.data !== "process-tick" || (I.stopPropagation(), 0 < h.length && h.shift()());
          }, !0), function(I) {
            h.push(I), window.postMessage("process-tick", "*");
          }) : function(I) {
            setTimeout(I, 0);
          }), E.title = "browser", E.browser = !0, E.env = {}, E.argv = [], E.on = g, E.addListener = g, E.once = g, E.off = g, E.removeListener = g, E.removeAllListeners = g, E.emit = g, E.binding = function(I) {
            throw new Error("process.binding is not supported");
          }, E.cwd = function() {
            return "/";
          }, E.chdir = function(I) {
            throw new Error("process.chdir is not supported");
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/process/browser.js", "/node_modules/gulp-browserify/node_modules/process");
      }, { buffer: 3, lYpoI2: 11 }] }, {}, [1])(1);
    });
  }(wt)), wt.exports;
}
var Ae = Ie();
const _e = /* @__PURE__ */ ve(Ae), Ee = `${X}/library-changed`, xe = `${X}/setup`;
async function Se(i) {
  if (!(await pt()).host) return;
  const l = localStorage.getItem(Ft.SPELL_LIST_METADATA_KEY), L = JSON.parse(l ?? "[]").map(
    (v) => [v, zt(`$.${v}`, !0)]
  ).filter(
    (v) => v[1] != null
  ).map(
    ([v, E]) => [v, _e.sha1(E)]
  );
  await $.broadcast.sendMessage(
    xe,
    {
      type: "LOCAL_SPELLS_LIST",
      destination: i,
      localSpells: [],
      localSpellsList: L
    },
    { destination: "REMOTE" }
  );
}
const ut = "motif-configuration", Xt = X + "/settings/" + he.PLAYERS_CAN_CAST_SPELLS, Et = Ft.SPELL_LIST_METADATA_KEY, Le = (i) => X + "/spells/" + i, tt = (i) => i !== null && typeof i == "object" && !Array.isArray(i), it = (i) => typeof i == "boolean", st = (i) => typeof i == "string" && /^[\w-]{1,128}$/.test(i), vt = (i) => typeof i == "string" && i.trim().length > 0 && i.length <= 255, ft = (i) => typeof i == "number" && Number.isFinite(i) && i >= 0 && i <= 1;
function F(i, l) {
  if (!i) throw Error(l);
}
function Qt() {
  const i = JSON.parse(localStorage.getItem(Et) ?? "[]");
  return Array.isArray(i) ? i.filter(st) : [];
}
async function ke(i, l) {
  const [p, L] = await Promise.all([pt(), $.room.getMetadata()]);
  F(p.host && p.actor, "Only the current host can export Motif configuration.");
  let v = null;
  if (await $.scene.isReady()) {
    const [T, x] = await Promise.all([$.scene.getMetadata(), i ?? $.scene.items.getItems(at)]);
    v = {
      ...ce(T),
      playersCanCast: T[Xt] === !0,
      listeners: le(x).map(({ tokenId: U, userId: O, name: P }) => ({ tokenId: U, userId: O, name: P }))
    };
  }
  const E = Object.fromEntries(Qt().flatMap((T) => {
    const x = zt("$." + T, !0);
    return x ? [[T, x]] : [];
  }));
  return {
    type: ut,
    version: 1,
    mix: l ?? ge(),
    sounds: E,
    scene: v,
    roomAudio: { mix: qt(L), action: $t(L) },
    directionalAudioDisabled: pe(p.actor.id)
  };
}
function Zt(i, l) {
  F(tt(i) && i.type === ut && i.version === 1, "Choose a Motif configuration backup."), F(tt(i.mix) && ft(i.mix.music) && ft(i.mix.effect), "The backup has invalid mix levels."), F(tt(i.sounds) && Object.keys(i.sounds).length <= 50, "The backup has an invalid sound library.");
  const p = i.mix, L = Object.keys(At);
  let v;
  if (i.roomAudio !== void 0) {
    const A = i.roomAudio;
    F(tt(A) && tt(A.mix) && ft(A.mix.music) && ft(A.mix.effect) && tt(A.action), "The backup has invalid room audio settings.");
    const h = A.action;
    for (const _ of L) {
      const { min: d, max: g } = At[_], I = h[_];
      F(
        typeof I == "number" && Number.isInteger(I) && I >= d && I <= g,
        "The backup has invalid positional audio settings."
      );
    }
    F(Number(h.fullDistance) < Number(h.range), "The backup has invalid audio distances."), v = {
      mix: { music: A.mix.music, effect: A.mix.effect },
      action: Object.fromEntries(L.map((_) => [_, h[_]]))
    };
  }
  F(i.directionalAudioDisabled === void 0 || it(i.directionalAudioDisabled), "The backup has an invalid directional audio setting.");
  const E = {
    ...v && { roomAudio: v },
    ...typeof i.directionalAudioDisabled == "boolean" && { directionalAudioDisabled: i.directionalAudioDisabled }
  }, T = {};
  for (const [A, h] of Object.entries(i.sounds)) {
    F(/^[\w-]{1,80}$/.test(A) && !Object.hasOwn(Object.prototype, A) && tt(h) && vt(h.name) && tt(h.audio), "A sound definition is invalid.");
    const _ = h.audio;
    F(typeof _.url == "string" && (_.category === "music" || _.category === "effect") && typeof _.tags == "string" && _.tags.length <= 120 && (_.folder === void 0 || typeof _.folder == "string" && _.folder.length <= 80) && (_.duration === void 0 || Number.isFinite(_.duration) && Number(_.duration) > 0) && me(_), "Invalid sound settings for " + h.name);
    const d = ye(_.url);
    F(!Ht(d) || _.category === "music", "A Suno track must be in Music.");
    const { category: g, folder: I, duration: m, tags: b, volume: M, start: a, end: f, loop: n } = _;
    T[A] = { name: h.name, audio: { url: d, category: g, folder: I, duration: m, tags: b, volume: M, start: a, end: f, loop: n } };
  }
  if (i.scene === null) return { type: ut, version: 1, mix: p, sounds: T, scene: null, ...E };
  const x = i.scene;
  F(
    tt(x) && it(x.playersCanCast) && Array.isArray(x.triggers) && x.triggers.length <= 250 && Array.isArray(x.rules) && x.rules.length <= 250 && Array.isArray(x.listeners) && x.listeners.length <= 1e3,
    "The backup has invalid scene settings."
  );
  const U = /* @__PURE__ */ new Map(), O = /* @__PURE__ */ new Map();
  for (const A of x.triggers) {
    F(tt(A) && st(A.id) && vt(A.name), "Invalid trigger.");
    const h = A.id, _ = A.name;
    if (A.kind === "proximity") {
      F(Yt(A), "Invalid proximity trigger.");
      const { sourceId: d, position: g } = A;
      O.set(h, A), U.set(h, { id: h, name: _, kind: "proximity", sourceId: d, ...g && { position: { x: g.x, y: g.y } } });
    } else
      F((A.kind === "line" || A.kind === "region" || A.kind === "soundproof") && Array.isArray(A.points) && A.points.length <= 64 && A.points.every((d) => tt(d) && Number.isFinite(d.x) && Number.isFinite(d.y)) && de(A.kind, A.points), "Invalid trigger geometry."), U.set(h, { id: h, name: _, kind: A.kind, points: A.points.map(({ x: d, y: g }) => ({ x: d, y: g })) });
  }
  F(U.size === x.triggers.length, "The backup has duplicate trigger IDs.");
  const P = /* @__PURE__ */ new Map(), q = /* @__PURE__ */ new Set([...we, ...l.concat(Object.keys(T)).map((A) => "$." + A)]);
  for (const A of x.rules) {
    F(tt(A) && st(A.id) && typeof A.triggerId == "string" && typeof A.soundId == "string" && q.has(A.soundId) && it(A.loop) && it(A.ripple) && (A.audience === "all" || A.audience === "token") && Array.isArray(A.stopTags) && A.stopTags.length <= 100 && A.stopTags.every((C) => typeof C == "string" && C.length <= 120), "An automation has invalid settings.");
    const h = U.get(A.triggerId);
    F(h && h.kind !== "soundproof" && ["none", ...Bt(h.kind)].includes(String(A.start)) && ["none", ...Bt(h.kind)].includes(String(A.stop)), "An automation references a missing trigger or event."), F(A.disabled === void 0 || it(A.disabled), "Invalid rule disabled setting."), F(A.proximity === void 0 || re(A.proximity), "Invalid proximity audio settings."), F(A.loopEvery === void 0 || h.kind !== "line" && oe(A.loopEvery), "Invalid repeat interval."), F(A.rippleAtSource === void 0 || h.kind === "proximity" && it(A.rippleAtSource), "Invalid source ripple setting."), F(A.proximityBoundary === void 0 || h.kind === "proximity" && It(A.proximityBoundary), "Invalid proximity rule boundary."), F(A.stopVolumeThreshold === void 0 || ie(A.stopVolumeThreshold), "Invalid sound suppression threshold."), F(A.alwaysOnSince === void 0 || h.kind === "proximity" && ae(A.alwaysOnSince), "Invalid always-on clock.");
    const { id: _, triggerId: d, soundId: g, start: I, stop: m, loop: b, audience: M, ripple: a, rippleAtSource: f, stopTags: n, stopVolumeThreshold: o, proximity: e, loopEvery: u, alwaysOnSince: c, disabled: j } = A;
    P.set(_, {
      id: _,
      triggerId: d,
      soundId: g,
      start: I,
      stop: m,
      loop: b,
      audience: M,
      ripple: a,
      stopTags: n,
      ...e && { proximity: {
        sourceId: e.sourceId,
        radius: e.radius,
        min: e.min,
        max: e.max,
        ...e.wallVolume !== void 0 ? { wallVolume: e.wallVolume } : { walls: e.walls },
        ...e.minDistance !== void 0 && { minDistance: e.minDistance },
        ...e.stereo !== void 0 && { stereo: e.stereo }
      } },
      ...u !== void 0 && { loopEvery: u },
      ...f !== void 0 && { rippleAtSource: f },
      ...c !== void 0 && { alwaysOnSince: c },
      ...j !== void 0 && { disabled: j },
      ...o !== void 0 && { stopVolumeThreshold: o },
      ...h.kind === "proximity" && { proximityBoundary: Ot(A.proximityBoundary, O.get(d)) }
    });
  }
  F(P.size === x.rules.length, "The backup has duplicate automation IDs.");
  const Y = /* @__PURE__ */ new Map();
  for (const A of x.listeners) {
    F(tt(A) && st(A.tokenId) && st(A.userId) && vt(A.name), "A token listener is invalid.");
    const { tokenId: h, name: _, userId: d } = A;
    Y.set(h, { tokenId: h, name: _, userId: d });
  }
  return F(Y.size === x.listeners.length, "The backup has duplicate token listeners."), { type: ut, version: 1, mix: p, sounds: T, ...E, scene: {
    triggers: [...U.values()],
    rules: [...P.values()],
    listeners: [...Y.values()],
    playersCanCast: x.playersCanCast
  } };
}
function Ce(i) {
  return Zt({ type: ut, version: 1, sounds: i, mix: { music: 0.7, effect: 0.85 }, scene: null }, []).sounds;
}
function Be(i, l) {
  const p = /* @__PURE__ */ new Map(), L = [], v = /* @__PURE__ */ new Set(), E = new Map(l.map((x) => [x.id, x]));
  for (const x of i)
    E.has(x.tokenId) && (p.set(x.tokenId, x.userId), v.add(x.tokenId));
  const T = /* @__PURE__ */ new Map();
  for (const { name: x } of i) T.set(x, (T.get(x) ?? 0) + 1);
  for (const x of i) {
    if (E.has(x.tokenId) || T.get(x.name) !== 1) continue;
    const U = l.filter((O) => O.name === x.name);
    U.length === 1 && !p.has(U[0].id) && (p.set(U[0].id, x.userId), v.add(x.tokenId));
  }
  for (const x of i) v.has(x.tokenId) || L.push(x.name);
  return { matches: p, skipped: L };
}
function Me(i, l) {
  var E;
  const p = Qt(), L = Zt(i, p), v = [.../* @__PURE__ */ new Set([...p, ...Object.keys(L.sounds)])];
  return F(v.length <= 50, "The combined library would exceed Motif’s 50 custom sounds."), { backup: L, ids: v, ...Be(((E = L.scene) == null ? void 0 : E.listeners) ?? [], l) };
}
async function Ue(i, l = () => !0, p, L = ["sounds", "mix", "scene"]) {
  var d;
  const v = L.includes("sounds"), E = L.includes("mix"), T = await pt();
  F(T.host && T.actor, "Only the current host can import Motif configuration.");
  let x = !1;
  const U = $.scene.onReadyChange(() => {
    x = !0;
  }), O = /* @__PURE__ */ new Map(), P = {};
  let q = !1;
  const Y = {}, A = {};
  let h = !1;
  function _(g, I) {
    O.set(g, localStorage.getItem(g)), localStorage.setItem(g, JSON.stringify(I));
  }
  try {
    const g = await $.scene.isReady(), I = g ? await $.scene.items.getItems(at) : [], { backup: m, ids: b, matches: M } = Me(i, I);
    if (p) {
      const f = await ke(I);
      F(JSON.stringify(f) === JSON.stringify(p), "Motif data changed. Preview the backup again.");
    }
    F(!m.scene || g, "Open a scene before importing this backup’s automations.");
    const a = v ? { [Et]: b } : {};
    if (L.includes("scene") && m.scene) {
      const { triggers: f, rules: n, playersCanCast: o } = m.scene;
      for (const e of f) a[Dt + e.id] = e;
      for (const e of n) a[Pt + e.id] = e;
      a[Xt] = o;
    }
    if (g) {
      const f = await $.scene.getMetadata();
      for (const n of Object.keys(a)) P[n] = f[n];
    }
    if (E && m.roomAudio) {
      const { mix: f, action: n } = m.roomAudio, o = await $.room.getMetadata(), e = qt(o), u = $t(o);
      for (const c of ["music", "effect"])
        f[c] !== e[c] && (Y[_t[c]] = f[c]);
      for (const c of Object.keys(n))
        n[c] !== u[c] && (Y[Vt(c)] = n[c]);
      for (const c of Object.keys(Y)) A[c] = o[c];
    }
    if (F((await pt()).host && !x && l(), "The scene or your GM access changed."), v) {
      for (const [f, n] of Object.entries(m.sounds)) _(Le(f), n);
      _(Et, b);
    }
    if (E && (_(Ct, m.mix), m.directionalAudioDisabled !== void 0 && _(Kt(T.actor.id), m.directionalAudioDisabled)), Object.keys(Y).length && (await $.room.setMetadata(Y), h = !0, F(!x && l(), "The scene changed during import.")), g && Object.keys(a).length && (await $.scene.setMetadata(a), q = !0, F(!x && l(), "The scene changed during import."), L.includes("scene") && M.size && await $.scene.items.updateItems([...M.keys()], (f) => {
      F(!x && l(), "The scene changed during import.");
      const n = new Set(f.filter(at).map((o) => o.id));
      F([...M.keys()].every((o) => n.has(o)), "A Motif listener token disappeared.");
      for (const o of f) at(o) && (o.metadata[Rt] = { userId: M.get(o.id) });
    })), g && v)
      try {
        await Se("all");
      } catch (f) {
        console.warn(f);
      }
    return await Promise.allSettled([
      ...v ? [$.broadcast.sendMessage(Ee, {}, { destination: "LOCAL" })] : [],
      ...E ? [$.broadcast.sendMessage(Ct, {}, { destination: "LOCAL" })] : []
    ]), { mix: m.mix, unmatched: (((d = m.scene) == null ? void 0 : d.listeners.length) ?? 0) - M.size };
  } catch (g) {
    if (q && !x && await $.scene.setMetadata(P).catch(console.warn), h)
      try {
        const I = await $.room.getMetadata(), m = Object.fromEntries(Object.entries(A).filter(([b]) => I[b] === Y[b]));
        Object.keys(m).length && await $.room.setMetadata(m);
      } catch (I) {
        console.warn(I);
      }
    for (const [I, m] of O)
      try {
        m === null ? localStorage.removeItem(I) : localStorage.setItem(I, m);
      } catch (b) {
        console.warn(b);
      }
    throw g;
  } finally {
    U();
  }
}
export {
  Ue as applyMotifConfiguration,
  Me as planMotifConfiguration,
  ke as snapshotMotifConfiguration,
  Ce as validateHostedSounds
};

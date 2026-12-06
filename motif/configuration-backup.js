import G from "../obr.js";
const tt = "io.github.rin-okay.motif-v2", Kt = new URL("/owlbear-overhead-chat/motif/", window.location.origin).href, Gt = (a) => new URL(a, Kt).href, gt = (a) => typeof a == "number" && Number.isFinite(a) && a >= 0 && a <= 100, Wt = { radius: 8, walls: !1 }, Ct = (a) => typeof a == "number" && Number.isFinite(a) && a >= 0.1 && a <= 1e3;
function bt(a) {
  const d = a;
  return !!(d && Ct(d.radius) && typeof d.walls == "boolean");
}
function Mt(a) {
  const d = a;
  return !!(d && typeof d.sourceId == "string" && d.sourceId.length > 0 && d.sourceId.length <= 128);
}
function Ut(a, d) {
  const p = bt(a) ? a : bt(d) ? d : Wt;
  return { radius: p.radius, walls: p.walls };
}
function qt(a) {
  const d = a;
  if (!Mt(a) || !d || !Ct(d.radius) || (d.wallVolume === void 0 ? typeof d.walls != "boolean" : !gt(d.wallVolume)) || !gt(d.min) || !gt(d.max) || d.min > d.max || d.stereo !== void 0 && typeof d.stereo != "boolean") return !1;
  const p = d.minDistance === void 0 ? 0 : d.minDistance;
  return Number.isFinite(p) && p >= 0 && p < d.radius;
}
function zt(a) {
  return typeof a == "number" && Number.isFinite(a) && a >= 1 && a <= 3600;
}
function Xt(a) {
  return typeof a == "number" && Number.isFinite(a) && a >= 0 && a <= 100;
}
async function dt(a) {
  const [d, p, A, m, x] = await Promise.all([
    G.player.getId(),
    G.player.getRole(),
    G.player.getConnectionId(),
    G.party.getPlayers(),
    G.room.getMetadata()
  ]), C = [{ id: d, connectionId: A, role: p }, ...m.filter((h) => h.connectionId !== A)], B = x["chat.overhead.hosting.v1"], D = C.filter((h) => h.role === "GM").sort((h, M) => h.id.localeCompare(M.id) || h.connectionId.localeCompare(M.connectionId)), j = B ? B.ready && typeof B.expires == "number" && B.expires > Date.now() ? D.find((h) => h.id === B.host && h.connectionId === B.connection) : void 0 : D[0];
  return { host: (j == null ? void 0 : j.connectionId) === A, actor: C.find((h) => h.connectionId === A), self: A, gm: j };
}
const jt = {
  SPELL_LIST_METADATA_KEY: `${tt}/spell-list`
}, Nt = tt + "/trigger/", Ot = tt + "/rule/", Ft = tt + "/audio-token", Qt = (a) => typeof a == "number" && Number.isSafeInteger(a) && a > 0;
function Zt(a) {
  const d = a;
  return !!(d && Number.isFinite(d.x) && Number.isFinite(d.y));
}
function Pt(a) {
  if (!Mt(a)) return !1;
  const d = a;
  return d.position === void 0 || d.sourceId === d.id && Zt(d.position);
}
function te(a) {
  const d = Object.entries(a).flatMap(([m, x]) => m.startsWith(Nt) && x && (x.kind !== "proximity" || Pt(x)) ? [x] : []), p = new Map(d.map((m) => [m.id, m])), A = Object.entries(a).flatMap(([m, x]) => {
    if (!m.startsWith(Ot) || !x) return [];
    const C = x, B = p.get(C.triggerId);
    return !B || B.kind === "soundproof" ? [] : [B.kind === "proximity" ? { ...C, proximityBoundary: Ut(C.proximityBoundary, B) } : C];
  });
  return { triggers: d.flatMap((m) => {
    if (m.kind !== "proximity") return [m];
    const { id: x, name: C, kind: B, sourceId: D, position: j } = m;
    return [{ id: x, name: C, kind: B, sourceId: D, ...j && { position: j } }];
  }), rules: A };
}
function at(a) {
  return a.layer === "CHARACTER" && a.type === "IMAGE";
}
function ee(a) {
  return a.flatMap((d) => {
    const p = d.metadata[Ft];
    return at(d) && (p != null && p.userId) ? [{
      tokenId: d.id,
      userId: p.userId,
      name: d.name || "Character",
      position: d.position
    }] : [];
  });
}
function xt(a) {
  return a === "soundproof" ? [] : a === "line" ? ["cross"] : ["enter", "exit"];
}
const rt = 1e-7, mt = (a, d) => ({ x: a.x - d.x, y: a.y - d.y }), ft = (a, d) => a.x * d.y - a.y * d.x, Lt = (a, d) => Math.hypot(a.x - d.x, a.y - d.y) < rt;
function ne(a, d, p, A) {
  const m = mt(d, a), x = mt(A, p), C = mt(p, a), B = ft(m, x);
  if (Math.abs(B) < rt) return;
  const D = ft(C, x) / B, j = ft(C, m) / B;
  if (D >= -rt && D <= 1 + rt && j >= -rt && j <= 1 + rt)
    return Math.max(0, Math.min(1, D));
}
function re(a, d) {
  if (!d.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) return !1;
  if (a === "line" || a === "soundproof") return d.length === 2 && !Lt(d[0], d[1]);
  if (d.length < 3 || d.length > 64 || d.some((p, A) => d.slice(A + 1).some((m) => Lt(p, m)))) return !1;
  for (let p = 0; p < d.length; p++)
    for (let A = p + 2; A < d.length; A++)
      if (!(p === 0 && A === d.length - 1) && ne(d[p], d[(p + 1) % d.length], d[A], d[(A + 1) % d.length]) !== void 0)
        return !1;
  return Math.abs(d.reduce((p, A, m) => p + ft(A, d[(m + 1) % d.length]), 0)) > rt;
}
const oe = {
  PLAYERS_CAN_CAST_SPELLS: "players-cast-spells"
};
function Rt(a) {
  return a.hostname === "suno.com" || a.hostname === "www.suno.com";
}
function Dt(a) {
  var A;
  let d;
  try {
    d = new URL(a);
  } catch {
    return;
  }
  if (d.protocol !== "https:" || d.username || d.password || d.port || !Rt(d)) return;
  const p = (A = /^\/(?:embed|song)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(d.pathname)) == null ? void 0 : A[1];
  return p ? "https://suno.com/embed/" + p.toLowerCase() : void 0;
}
function ie(a) {
  return a && a.__esModule && Object.prototype.hasOwnProperty.call(a, "default") ? a.default : a;
}
function ct(a) {
  throw new Error('Could not dynamically require "' + a + '". Please configure the dynamicRequireTargets or/and ignoreDynamicRequires option of @rollup/plugin-commonjs appropriately for this require call to work.');
}
var yt = { exports: {} }, Bt;
function se() {
  return Bt || (Bt = 1, function(a, d) {
    (function(p) {
      a.exports = p();
    })(function() {
      return function p(A, m, x) {
        function C(j, h) {
          if (!m[j]) {
            if (!A[j]) {
              var M = typeof ct == "function" && ct;
              if (!h && M) return M(j, !0);
              if (B) return B(j, !0);
              throw new Error("Cannot find module '" + j + "'");
            }
            h = m[j] = { exports: {} }, A[j][0].call(h.exports, function(F) {
              var P = A[j][1][F];
              return C(P || F);
            }, h, h.exports, p, A, m, x);
          }
          return m[j].exports;
        }
        for (var B = typeof ct == "function" && ct, D = 0; D < x.length; D++) C(x[D]);
        return C;
      }({ 1: [function(p, A, m) {
        (function(x, C, B, D, j, h, M, F, P) {
          var w = p("crypto");
          function L(s, l) {
            l = _(s, l);
            var n;
            return (n = l.algorithm !== "passthrough" ? w.createHash(l.algorithm) : new k()).write === void 0 && (n.write = n.update, n.end = n.update), g(l, n).dispatch(s), n.update || n.end(""), n.digest ? n.digest(l.encoding === "buffer" ? void 0 : l.encoding) : (s = n.read(), l.encoding !== "buffer" ? s.toString(l.encoding) : s);
          }
          (m = A.exports = L).sha1 = function(s) {
            return L(s);
          }, m.keys = function(s) {
            return L(s, { excludeValues: !0, algorithm: "sha1", encoding: "hex" });
          }, m.MD5 = function(s) {
            return L(s, { algorithm: "md5", encoding: "hex" });
          }, m.keysMD5 = function(s) {
            return L(s, { algorithm: "md5", encoding: "hex", excludeValues: !0 });
          };
          var f = w.getHashes ? w.getHashes().slice() : ["sha1", "md5"], I = (f.push("passthrough"), ["buffer", "hex", "binary", "base64"]);
          function _(s, l) {
            var n = {};
            if (n.algorithm = (l = l || {}).algorithm || "sha1", n.encoding = l.encoding || "hex", n.excludeValues = !!l.excludeValues, n.algorithm = n.algorithm.toLowerCase(), n.encoding = n.encoding.toLowerCase(), n.ignoreUnknown = l.ignoreUnknown === !0, n.respectType = l.respectType !== !1, n.respectFunctionNames = l.respectFunctionNames !== !1, n.respectFunctionProperties = l.respectFunctionProperties !== !1, n.unorderedArrays = l.unorderedArrays === !0, n.unorderedSets = l.unorderedSets !== !1, n.unorderedObjects = l.unorderedObjects !== !1, n.replacer = l.replacer || void 0, n.excludeKeys = l.excludeKeys || void 0, s === void 0) throw new Error("Object argument required.");
            for (var o = 0; o < f.length; ++o) f[o].toLowerCase() === n.algorithm.toLowerCase() && (n.algorithm = f[o]);
            if (f.indexOf(n.algorithm) === -1) throw new Error('Algorithm "' + n.algorithm + '"  not supported. supported values: ' + f.join(", "));
            if (I.indexOf(n.encoding) === -1 && n.algorithm !== "passthrough") throw new Error('Encoding "' + n.encoding + '"  not supported. supported values: ' + I.join(", "));
            return n;
          }
          function b(s) {
            if (typeof s == "function") return /^function\s+\w*\s*\(\s*\)\s*{\s+\[native code\]\s+}$/i.exec(Function.prototype.toString.call(s)) != null;
          }
          function g(s, l, n) {
            n = n || [];
            function o(e) {
              return l.update ? l.update(e, "utf8") : l.write(e, "utf8");
            }
            return { dispatch: function(e) {
              return this["_" + ((e = s.replacer ? s.replacer(e) : e) === null ? "null" : typeof e)](e);
            }, _object: function(e) {
              var u, c = Object.prototype.toString.call(e), N = /\[object (.*)\]/i.exec(c);
              if (N = (N = N ? N[1] : "unknown:[" + c + "]").toLowerCase(), 0 <= (c = n.indexOf(e))) return this.dispatch("[CIRCULAR:" + c + "]");
              if (n.push(e), B !== void 0 && B.isBuffer && B.isBuffer(e)) return o("buffer:"), o(e);
              if (N === "object" || N === "function" || N === "asyncfunction") return c = Object.keys(e), s.unorderedObjects && (c = c.sort()), s.respectType === !1 || b(e) || c.splice(0, 0, "prototype", "__proto__", "constructor"), s.excludeKeys && (c = c.filter(function(U) {
                return !s.excludeKeys(U);
              })), o("object:" + c.length + ":"), u = this, c.forEach(function(U) {
                u.dispatch(U), o(":"), s.excludeValues || u.dispatch(e[U]), o(",");
              });
              if (!this["_" + N]) {
                if (s.ignoreUnknown) return o("[" + N + "]");
                throw new Error('Unknown object type "' + N + '"');
              }
              this["_" + N](e);
            }, _array: function(e, U) {
              U = U !== void 0 ? U : s.unorderedArrays !== !1;
              var c = this;
              if (o("array:" + e.length + ":"), !U || e.length <= 1) return e.forEach(function(O) {
                return c.dispatch(O);
              });
              var N = [], U = e.map(function(O) {
                var T = new k(), V = n.slice();
                return g(s, T, V).dispatch(O), N = N.concat(V.slice(n.length)), T.read().toString();
              });
              return n = n.concat(N), U.sort(), this._array(U, !1);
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
              o("fn:"), b(e) ? this.dispatch("[native]") : this.dispatch(e.toString()), s.respectFunctionNames !== !1 && this.dispatch("function-name:" + String(e.name)), s.respectFunctionProperties && this._object(e);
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
              return o("map:"), e = Array.from(e), this._array(e, s.unorderedSets !== !1);
            }, _set: function(e) {
              return o("set:"), e = Array.from(e), this._array(e, s.unorderedSets !== !1);
            }, _file: function(e) {
              return o("file:"), this.dispatch([e.name, e.size, e.type, e.lastModfied]);
            }, _blob: function() {
              if (s.ignoreUnknown) return o("[blob]");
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
          function k() {
            return { buf: "", write: function(s) {
              this.buf += s;
            }, end: function(s) {
              this.buf += s;
            }, read: function() {
              return this.buf;
            } };
          }
          m.writeToStream = function(s, l, n) {
            return n === void 0 && (n = l, l = {}), g(l = _(s, l), n).dispatch(s);
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/fake_9a5aa49d.js", "/");
      }, { buffer: 3, crypto: 5, lYpoI2: 11 }], 2: [function(p, A, m) {
        (function(x, C, B, D, j, h, M, F, P) {
          (function(w) {
            var L = typeof Uint8Array < "u" ? Uint8Array : Array, f = 43, I = 47, _ = 48, b = 97, g = 65, k = 45, s = 95;
            function l(n) {
              return n = n.charCodeAt(0), n === f || n === k ? 62 : n === I || n === s ? 63 : n < _ ? -1 : n < _ + 10 ? n - _ + 26 + 26 : n < g + 26 ? n - g : n < b + 26 ? n - b + 26 : void 0;
            }
            w.toByteArray = function(n) {
              var o, e;
              if (0 < n.length % 4) throw new Error("Invalid string. Length must be a multiple of 4");
              var u = n.length, u = n.charAt(u - 2) === "=" ? 2 : n.charAt(u - 1) === "=" ? 1 : 0, c = new L(3 * n.length / 4 - u), N = 0 < u ? n.length - 4 : n.length, U = 0;
              function O(T) {
                c[U++] = T;
              }
              for (o = 0; o < N; o += 4, 0) O((16711680 & (e = l(n.charAt(o)) << 18 | l(n.charAt(o + 1)) << 12 | l(n.charAt(o + 2)) << 6 | l(n.charAt(o + 3)))) >> 16), O((65280 & e) >> 8), O(255 & e);
              return u == 2 ? O(255 & (e = l(n.charAt(o)) << 2 | l(n.charAt(o + 1)) >> 4)) : u == 1 && (O((e = l(n.charAt(o)) << 10 | l(n.charAt(o + 1)) << 4 | l(n.charAt(o + 2)) >> 2) >> 8 & 255), O(255 & e)), c;
            }, w.fromByteArray = function(n) {
              var o, e, u, c, N = n.length % 3, U = "";
              function O(T) {
                return "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".charAt(T);
              }
              for (o = 0, u = n.length - N; o < u; o += 3) e = (n[o] << 16) + (n[o + 1] << 8) + n[o + 2], U += O((c = e) >> 18 & 63) + O(c >> 12 & 63) + O(c >> 6 & 63) + O(63 & c);
              switch (N) {
                case 1:
                  U = (U += O((e = n[n.length - 1]) >> 2)) + O(e << 4 & 63) + "==";
                  break;
                case 2:
                  U = (U = (U += O((e = (n[n.length - 2] << 8) + n[n.length - 1]) >> 10)) + O(e >> 4 & 63)) + O(e << 2 & 63) + "=";
              }
              return U;
            };
          })(m === void 0 ? this.base64js = {} : m);
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/base64-js/lib/b64.js", "/node_modules/gulp-browserify/node_modules/base64-js/lib");
      }, { buffer: 3, lYpoI2: 11 }], 3: [function(p, A, m) {
        (function(x, C, f, D, j, h, M, F, P) {
          var w = p("base64-js"), L = p("ieee754");
          function f(t, r, i) {
            if (!(this instanceof f)) return new f(t, r, i);
            var v, y, S, R, H = typeof t;
            if (r === "base64" && H == "string") for (t = (R = t).trim ? R.trim() : R.replace(/^\s+|\s+$/g, ""); t.length % 4 != 0; ) t += "=";
            if (H == "number") v = z(t);
            else if (H == "string") v = f.byteLength(t, r);
            else {
              if (H != "object") throw new Error("First argument needs to be a number, array or string.");
              v = z(t.length);
            }
            if (f._useTypedArrays ? y = f._augment(new Uint8Array(v)) : ((y = this).length = v, y._isBuffer = !0), f._useTypedArrays && typeof t.byteLength == "number") y._set(t);
            else if (J(R = t) || f.isBuffer(R) || R && typeof R == "object" && typeof R.length == "number") for (S = 0; S < v; S++) f.isBuffer(t) ? y[S] = t.readUInt8(S) : y[S] = t[S];
            else if (H == "string") y.write(t, 0, r);
            else if (H == "number" && !f._useTypedArrays && !i) for (S = 0; S < v; S++) y[S] = 0;
            return y;
          }
          function I(t, r, i, v) {
            return f._charsWritten = lt(function(y) {
              for (var S = [], R = 0; R < y.length; R++) S.push(255 & y.charCodeAt(R));
              return S;
            }(r), t, i, v);
          }
          function _(t, r, i, v) {
            return f._charsWritten = lt(function(y) {
              for (var S, R, H = [], W = 0; W < y.length; W++) R = y.charCodeAt(W), S = R >> 8, R = R % 256, H.push(R), H.push(S);
              return H;
            }(r), t, i, v);
          }
          function b(t, r, i) {
            var v = "";
            i = Math.min(t.length, i);
            for (var y = r; y < i; y++) v += String.fromCharCode(t[y]);
            return v;
          }
          function g(t, r, i, S) {
            S || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length"));
            var y, S = t.length;
            if (!(S <= r)) return i ? (y = t[r], r + 1 < S && (y |= t[r + 1] << 8)) : (y = t[r] << 8, r + 1 < S && (y |= t[r + 1])), y;
          }
          function k(t, r, i, S) {
            S || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length"));
            var y, S = t.length;
            if (!(S <= r)) return i ? (r + 2 < S && (y = t[r + 2] << 16), r + 1 < S && (y |= t[r + 1] << 8), y |= t[r], r + 3 < S && (y += t[r + 3] << 24 >>> 0)) : (r + 1 < S && (y = t[r + 1] << 16), r + 2 < S && (y |= t[r + 2] << 8), r + 3 < S && (y |= t[r + 3]), y += t[r] << 24 >>> 0), y;
          }
          function s(t, r, i, v) {
            if (v || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return v = g(t, r, i, !0), 32768 & v ? -1 * (65535 - v + 1) : v;
          }
          function l(t, r, i, v) {
            if (v || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return v = k(t, r, i, !0), 2147483648 & v ? -1 * (4294967295 - v + 1) : v;
          }
          function n(t, r, i, v) {
            return v || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 3 < t.length, "Trying to read beyond buffer length")), L.read(t, r, i, 23, 4);
          }
          function o(t, r, i, v) {
            return v || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 7 < t.length, "Trying to read beyond buffer length")), L.read(t, r, i, 52, 8);
          }
          function e(t, r, i, v, y) {
            if (y || (E(r != null, "missing value"), E(typeof v == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "trying to write beyond buffer length"), pt(r, 65535)), y = t.length, !(y <= i)) for (var S = 0, R = Math.min(y - i, 2); S < R; S++) t[i + S] = (r & 255 << 8 * (v ? S : 1 - S)) >>> 8 * (v ? S : 1 - S);
          }
          function u(t, r, i, v, y) {
            if (y || (E(r != null, "missing value"), E(typeof v == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "trying to write beyond buffer length"), pt(r, 4294967295)), y = t.length, !(y <= i)) for (var S = 0, R = Math.min(y - i, 4); S < R; S++) t[i + S] = r >>> 8 * (v ? S : 3 - S) & 255;
          }
          function c(t, r, i, v, y) {
            y || (E(r != null, "missing value"), E(typeof v == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "Trying to write beyond buffer length"), ht(r, 32767, -32768)), t.length <= i || e(t, 0 <= r ? r : 65535 + r + 1, i, v, y);
          }
          function N(t, r, i, v, y) {
            y || (E(r != null, "missing value"), E(typeof v == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), ht(r, 2147483647, -2147483648)), t.length <= i || u(t, 0 <= r ? r : 4294967295 + r + 1, i, v, y);
          }
          function U(t, r, i, v, y) {
            y || (E(r != null, "missing value"), E(typeof v == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), At(r, 34028234663852886e22, -34028234663852886e22)), t.length <= i || L.write(t, r, i, v, 23, 4);
          }
          function O(t, r, i, v, y) {
            y || (E(r != null, "missing value"), E(typeof v == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 7 < t.length, "Trying to write beyond buffer length"), At(r, 17976931348623157e292, -17976931348623157e292)), t.length <= i || L.write(t, r, i, v, 52, 8);
          }
          m.Buffer = f, m.SlowBuffer = f, m.INSPECT_MAX_BYTES = 50, f.poolSize = 8192, f._useTypedArrays = function() {
            try {
              var t = new ArrayBuffer(0), r = new Uint8Array(t);
              return r.foo = function() {
                return 42;
              }, r.foo() === 42 && typeof r.subarray == "function";
            } catch {
              return !1;
            }
          }(), f.isEncoding = function(t) {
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
          }, f.isBuffer = function(t) {
            return !(t == null || !t._isBuffer);
          }, f.byteLength = function(t, r) {
            var i;
            switch (t += "", r || "utf8") {
              case "hex":
                i = t.length / 2;
                break;
              case "utf8":
              case "utf-8":
                i = nt(t).length;
                break;
              case "ascii":
              case "binary":
              case "raw":
                i = t.length;
                break;
              case "base64":
                i = _t(t).length;
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                i = 2 * t.length;
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return i;
          }, f.concat = function(t, r) {
            if (E(J(t), `Usage: Buffer.concat(list, [totalLength])
list should be an Array.`), t.length === 0) return new f(0);
            if (t.length === 1) return t[0];
            if (typeof r != "number") for (y = r = 0; y < t.length; y++) r += t[y].length;
            for (var i = new f(r), v = 0, y = 0; y < t.length; y++) {
              var S = t[y];
              S.copy(i, v), v += S.length;
            }
            return i;
          }, f.prototype.write = function(t, r, i, v) {
            isFinite(r) ? isFinite(i) || (v = i, i = void 0) : (W = v, v = r, r = i, i = W), r = Number(r) || 0;
            var y, S, R, H, W = this.length - r;
            switch ((!i || W < (i = Number(i))) && (i = W), v = String(v || "utf8").toLowerCase()) {
              case "hex":
                y = function(Z, X, Q, q) {
                  Q = Number(Q) || 0;
                  var K = Z.length - Q;
                  (!q || K < (q = Number(q))) && (q = K), E((K = X.length) % 2 == 0, "Invalid hex string"), K / 2 < q && (q = K / 2);
                  for (var ot = 0; ot < q; ot++) {
                    var St = parseInt(X.substr(2 * ot, 2), 16);
                    E(!isNaN(St), "Invalid hex string"), Z[Q + ot] = St;
                  }
                  return f._charsWritten = 2 * ot, ot;
                }(this, t, r, i);
                break;
              case "utf8":
              case "utf-8":
                S = this, R = r, H = i, y = f._charsWritten = lt(nt(t), S, R, H);
                break;
              case "ascii":
              case "binary":
                y = I(this, t, r, i);
                break;
              case "base64":
                S = this, R = r, H = i, y = f._charsWritten = lt(_t(t), S, R, H);
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                y = _(this, t, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return y;
          }, f.prototype.toString = function(t, r, i) {
            var v, y, S, R, H = this;
            if (t = String(t || "utf8").toLowerCase(), r = Number(r) || 0, (i = i !== void 0 ? Number(i) : H.length) === r) return "";
            switch (t) {
              case "hex":
                v = function(W, Z, X) {
                  var Q = W.length;
                  (!Z || Z < 0) && (Z = 0), (!X || X < 0 || Q < X) && (X = Q);
                  for (var q = "", K = Z; K < X; K++) q += $(W[K]);
                  return q;
                }(H, r, i);
                break;
              case "utf8":
              case "utf-8":
                v = function(W, Z, X) {
                  var Q = "", q = "";
                  X = Math.min(W.length, X);
                  for (var K = Z; K < X; K++) W[K] <= 127 ? (Q += Et(q) + String.fromCharCode(W[K]), q = "") : q += "%" + W[K].toString(16);
                  return Q + Et(q);
                }(H, r, i);
                break;
              case "ascii":
              case "binary":
                v = b(H, r, i);
                break;
              case "base64":
                y = H, R = i, v = (S = r) === 0 && R === y.length ? w.fromByteArray(y) : w.fromByteArray(y.slice(S, R));
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                v = function(W, Z, X) {
                  for (var Q = W.slice(Z, X), q = "", K = 0; K < Q.length; K += 2) q += String.fromCharCode(Q[K] + 256 * Q[K + 1]);
                  return q;
                }(H, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return v;
          }, f.prototype.toJSON = function() {
            return { type: "Buffer", data: Array.prototype.slice.call(this._arr || this, 0) };
          }, f.prototype.copy = function(t, r, i, v) {
            if (r = r || 0, (v = v || v === 0 ? v : this.length) !== (i = i || 0) && t.length !== 0 && this.length !== 0) {
              E(i <= v, "sourceEnd < sourceStart"), E(0 <= r && r < t.length, "targetStart out of bounds"), E(0 <= i && i < this.length, "sourceStart out of bounds"), E(0 <= v && v <= this.length, "sourceEnd out of bounds"), v > this.length && (v = this.length);
              var y = (v = t.length - r < v - i ? t.length - r + i : v) - i;
              if (y < 100 || !f._useTypedArrays) for (var S = 0; S < y; S++) t[S + r] = this[S + i];
              else t._set(this.subarray(i, i + y), r);
            }
          }, f.prototype.slice = function(t, r) {
            var i = this.length;
            if (t = V(t, i, 0), r = V(r, i, i), f._useTypedArrays) return f._augment(this.subarray(t, r));
            for (var v = r - t, y = new f(v, void 0, !0), S = 0; S < v; S++) y[S] = this[S + t];
            return y;
          }, f.prototype.get = function(t) {
            return console.log(".get() is deprecated. Access using array indexes instead."), this.readUInt8(t);
          }, f.prototype.set = function(t, r) {
            return console.log(".set() is deprecated. Access using array indexes instead."), this.writeUInt8(t, r);
          }, f.prototype.readUInt8 = function(t, r) {
            if (r || (E(t != null, "missing offset"), E(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return this[t];
          }, f.prototype.readUInt16LE = function(t, r) {
            return g(this, t, !0, r);
          }, f.prototype.readUInt16BE = function(t, r) {
            return g(this, t, !1, r);
          }, f.prototype.readUInt32LE = function(t, r) {
            return k(this, t, !0, r);
          }, f.prototype.readUInt32BE = function(t, r) {
            return k(this, t, !1, r);
          }, f.prototype.readInt8 = function(t, r) {
            if (r || (E(t != null, "missing offset"), E(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return 128 & this[t] ? -1 * (255 - this[t] + 1) : this[t];
          }, f.prototype.readInt16LE = function(t, r) {
            return s(this, t, !0, r);
          }, f.prototype.readInt16BE = function(t, r) {
            return s(this, t, !1, r);
          }, f.prototype.readInt32LE = function(t, r) {
            return l(this, t, !0, r);
          }, f.prototype.readInt32BE = function(t, r) {
            return l(this, t, !1, r);
          }, f.prototype.readFloatLE = function(t, r) {
            return n(this, t, !0, r);
          }, f.prototype.readFloatBE = function(t, r) {
            return n(this, t, !1, r);
          }, f.prototype.readDoubleLE = function(t, r) {
            return o(this, t, !0, r);
          }, f.prototype.readDoubleBE = function(t, r) {
            return o(this, t, !1, r);
          }, f.prototype.writeUInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "trying to write beyond buffer length"), pt(t, 255)), r >= this.length || (this[r] = t);
          }, f.prototype.writeUInt16LE = function(t, r, i) {
            e(this, t, r, !0, i);
          }, f.prototype.writeUInt16BE = function(t, r, i) {
            e(this, t, r, !1, i);
          }, f.prototype.writeUInt32LE = function(t, r, i) {
            u(this, t, r, !0, i);
          }, f.prototype.writeUInt32BE = function(t, r, i) {
            u(this, t, r, !1, i);
          }, f.prototype.writeInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "Trying to write beyond buffer length"), ht(t, 127, -128)), r >= this.length || (0 <= t ? this.writeUInt8(t, r, i) : this.writeUInt8(255 + t + 1, r, i));
          }, f.prototype.writeInt16LE = function(t, r, i) {
            c(this, t, r, !0, i);
          }, f.prototype.writeInt16BE = function(t, r, i) {
            c(this, t, r, !1, i);
          }, f.prototype.writeInt32LE = function(t, r, i) {
            N(this, t, r, !0, i);
          }, f.prototype.writeInt32BE = function(t, r, i) {
            N(this, t, r, !1, i);
          }, f.prototype.writeFloatLE = function(t, r, i) {
            U(this, t, r, !0, i);
          }, f.prototype.writeFloatBE = function(t, r, i) {
            U(this, t, r, !1, i);
          }, f.prototype.writeDoubleLE = function(t, r, i) {
            O(this, t, r, !0, i);
          }, f.prototype.writeDoubleBE = function(t, r, i) {
            O(this, t, r, !1, i);
          }, f.prototype.fill = function(t, r, i) {
            if (r = r || 0, i = i || this.length, E(typeof (t = typeof (t = t || 0) == "string" ? t.charCodeAt(0) : t) == "number" && !isNaN(t), "value is not a number"), E(r <= i, "end < start"), i !== r && this.length !== 0) {
              E(0 <= r && r < this.length, "start out of bounds"), E(0 <= i && i <= this.length, "end out of bounds");
              for (var v = r; v < i; v++) this[v] = t;
            }
          }, f.prototype.inspect = function() {
            for (var t = [], r = this.length, i = 0; i < r; i++) if (t[i] = $(this[i]), i === m.INSPECT_MAX_BYTES) {
              t[i + 1] = "...";
              break;
            }
            return "<Buffer " + t.join(" ") + ">";
          }, f.prototype.toArrayBuffer = function() {
            if (typeof Uint8Array > "u") throw new Error("Buffer.toArrayBuffer not supported in this browser");
            if (f._useTypedArrays) return new f(this).buffer;
            for (var t = new Uint8Array(this.length), r = 0, i = t.length; r < i; r += 1) t[r] = this[r];
            return t.buffer;
          };
          var T = f.prototype;
          function V(t, r, i) {
            return typeof t != "number" ? i : r <= (t = ~~t) ? r : 0 <= t || 0 <= (t += r) ? t : 0;
          }
          function z(t) {
            return (t = ~~Math.ceil(+t)) < 0 ? 0 : t;
          }
          function J(t) {
            return (Array.isArray || function(r) {
              return Object.prototype.toString.call(r) === "[object Array]";
            })(t);
          }
          function $(t) {
            return t < 16 ? "0" + t.toString(16) : t.toString(16);
          }
          function nt(t) {
            for (var r = [], i = 0; i < t.length; i++) {
              var v = t.charCodeAt(i);
              if (v <= 127) r.push(t.charCodeAt(i));
              else for (var y = i, S = (55296 <= v && v <= 57343 && i++, encodeURIComponent(t.slice(y, i + 1)).substr(1).split("%")), R = 0; R < S.length; R++) r.push(parseInt(S[R], 16));
            }
            return r;
          }
          function _t(t) {
            return w.toByteArray(t);
          }
          function lt(t, r, i, v) {
            for (var y = 0; y < v && !(y + i >= r.length || y >= t.length); y++) r[y + i] = t[y];
            return y;
          }
          function Et(t) {
            try {
              return decodeURIComponent(t);
            } catch {
              return "�";
            }
          }
          function pt(t, r) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(0 <= t, "specified a negative value for writing an unsigned value"), E(t <= r, "value is larger than maximum value for type"), E(Math.floor(t) === t, "value has a fractional component");
          }
          function ht(t, r, i) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(t <= r, "value larger than maximum allowed value"), E(i <= t, "value smaller than minimum allowed value"), E(Math.floor(t) === t, "value has a fractional component");
          }
          function At(t, r, i) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(t <= r, "value larger than maximum allowed value"), E(i <= t, "value smaller than minimum allowed value");
          }
          function E(t, r) {
            if (!t) throw new Error(r || "Failed assertion");
          }
          f._augment = function(t) {
            return t._isBuffer = !0, t._get = t.get, t._set = t.set, t.get = T.get, t.set = T.set, t.write = T.write, t.toString = T.toString, t.toLocaleString = T.toString, t.toJSON = T.toJSON, t.copy = T.copy, t.slice = T.slice, t.readUInt8 = T.readUInt8, t.readUInt16LE = T.readUInt16LE, t.readUInt16BE = T.readUInt16BE, t.readUInt32LE = T.readUInt32LE, t.readUInt32BE = T.readUInt32BE, t.readInt8 = T.readInt8, t.readInt16LE = T.readInt16LE, t.readInt16BE = T.readInt16BE, t.readInt32LE = T.readInt32LE, t.readInt32BE = T.readInt32BE, t.readFloatLE = T.readFloatLE, t.readFloatBE = T.readFloatBE, t.readDoubleLE = T.readDoubleLE, t.readDoubleBE = T.readDoubleBE, t.writeUInt8 = T.writeUInt8, t.writeUInt16LE = T.writeUInt16LE, t.writeUInt16BE = T.writeUInt16BE, t.writeUInt32LE = T.writeUInt32LE, t.writeUInt32BE = T.writeUInt32BE, t.writeInt8 = T.writeInt8, t.writeInt16LE = T.writeInt16LE, t.writeInt16BE = T.writeInt16BE, t.writeInt32LE = T.writeInt32LE, t.writeInt32BE = T.writeInt32BE, t.writeFloatLE = T.writeFloatLE, t.writeFloatBE = T.writeFloatBE, t.writeDoubleLE = T.writeDoubleLE, t.writeDoubleBE = T.writeDoubleBE, t.fill = T.fill, t.inspect = T.inspect, t.toArrayBuffer = T.toArrayBuffer, t;
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/buffer/index.js", "/node_modules/gulp-browserify/node_modules/buffer");
      }, { "base64-js": 2, buffer: 3, ieee754: 10, lYpoI2: 11 }], 4: [function(p, A, m) {
        (function(x, C, w, D, j, h, M, F, P) {
          var w = p("buffer").Buffer, L = 4, f = new w(L);
          f.fill(0), A.exports = { hash: function(I, _, b, g) {
            for (var k = _(function(e, u) {
              e.length % L != 0 && (c = e.length + (L - e.length % L), e = w.concat([e, f], c));
              for (var c, N = [], U = u ? e.readInt32BE : e.readInt32LE, O = 0; O < e.length; O += L) N.push(U.call(e, O));
              return N;
            }(I = w.isBuffer(I) ? I : new w(I), g), 8 * I.length), _ = g, s = new w(b), l = _ ? s.writeInt32BE : s.writeInt32LE, n = 0; n < k.length; n++) l.call(s, k[n], 4 * n, !0);
            return s;
          } };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/helpers.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 5: [function(p, A, m) {
        (function(x, C, w, D, j, h, M, F, P) {
          var w = p("buffer").Buffer, L = p("./sha"), f = p("./sha256"), I = p("./rng"), _ = { sha1: L, sha256: f, md5: p("./md5") }, b = 64, g = new w(b);
          function k(e, u) {
            var c = _[e = e || "sha1"], N = [];
            return c || s("algorithm:", e, "is not yet supported"), { update: function(U) {
              return w.isBuffer(U) || (U = new w(U)), N.push(U), U.length, this;
            }, digest: function(U) {
              var O = w.concat(N), O = u ? function(T, V, z) {
                w.isBuffer(V) || (V = new w(V)), w.isBuffer(z) || (z = new w(z)), V.length > b ? V = T(V) : V.length < b && (V = w.concat([V, g], b));
                for (var J = new w(b), $ = new w(b), nt = 0; nt < b; nt++) J[nt] = 54 ^ V[nt], $[nt] = 92 ^ V[nt];
                return z = T(w.concat([J, z])), T(w.concat([$, z]));
              }(c, u, O) : c(O);
              return N = null, U ? O.toString(U) : O;
            } };
          }
          function s() {
            var e = [].slice.call(arguments).join(" ");
            throw new Error([e, "we accept pull requests", "http://github.com/dominictarr/crypto-browserify"].join(`
`));
          }
          g.fill(0), m.createHash = function(e) {
            return k(e);
          }, m.createHmac = k, m.randomBytes = function(e, u) {
            if (!u || !u.call) return new w(I(e));
            try {
              u.call(this, void 0, new w(I(e)));
            } catch (c) {
              u(c);
            }
          };
          var l, n = ["createCredentials", "createCipher", "createCipheriv", "createDecipher", "createDecipheriv", "createSign", "createVerify", "createDiffieHellman", "pbkdf2"], o = function(e) {
            m[e] = function() {
              s("sorry,", e, "is not implemented yet");
            };
          };
          for (l in n) o(n[l]);
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/index.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./md5": 6, "./rng": 7, "./sha": 8, "./sha256": 9, buffer: 3, lYpoI2: 11 }], 6: [function(p, A, m) {
        (function(x, C, B, D, j, h, M, F, P) {
          var w = p("./helpers");
          function L(s, l) {
            s[l >> 5] |= 128 << l % 32, s[14 + (l + 64 >>> 9 << 4)] = l;
            for (var n = 1732584193, o = -271733879, e = -1732584194, u = 271733878, c = 0; c < s.length; c += 16) {
              var N = n, U = o, O = e, T = u, n = I(n, o, e, u, s[c + 0], 7, -680876936), u = I(u, n, o, e, s[c + 1], 12, -389564586), e = I(e, u, n, o, s[c + 2], 17, 606105819), o = I(o, e, u, n, s[c + 3], 22, -1044525330);
              n = I(n, o, e, u, s[c + 4], 7, -176418897), u = I(u, n, o, e, s[c + 5], 12, 1200080426), e = I(e, u, n, o, s[c + 6], 17, -1473231341), o = I(o, e, u, n, s[c + 7], 22, -45705983), n = I(n, o, e, u, s[c + 8], 7, 1770035416), u = I(u, n, o, e, s[c + 9], 12, -1958414417), e = I(e, u, n, o, s[c + 10], 17, -42063), o = I(o, e, u, n, s[c + 11], 22, -1990404162), n = I(n, o, e, u, s[c + 12], 7, 1804603682), u = I(u, n, o, e, s[c + 13], 12, -40341101), e = I(e, u, n, o, s[c + 14], 17, -1502002290), n = _(n, o = I(o, e, u, n, s[c + 15], 22, 1236535329), e, u, s[c + 1], 5, -165796510), u = _(u, n, o, e, s[c + 6], 9, -1069501632), e = _(e, u, n, o, s[c + 11], 14, 643717713), o = _(o, e, u, n, s[c + 0], 20, -373897302), n = _(n, o, e, u, s[c + 5], 5, -701558691), u = _(u, n, o, e, s[c + 10], 9, 38016083), e = _(e, u, n, o, s[c + 15], 14, -660478335), o = _(o, e, u, n, s[c + 4], 20, -405537848), n = _(n, o, e, u, s[c + 9], 5, 568446438), u = _(u, n, o, e, s[c + 14], 9, -1019803690), e = _(e, u, n, o, s[c + 3], 14, -187363961), o = _(o, e, u, n, s[c + 8], 20, 1163531501), n = _(n, o, e, u, s[c + 13], 5, -1444681467), u = _(u, n, o, e, s[c + 2], 9, -51403784), e = _(e, u, n, o, s[c + 7], 14, 1735328473), n = b(n, o = _(o, e, u, n, s[c + 12], 20, -1926607734), e, u, s[c + 5], 4, -378558), u = b(u, n, o, e, s[c + 8], 11, -2022574463), e = b(e, u, n, o, s[c + 11], 16, 1839030562), o = b(o, e, u, n, s[c + 14], 23, -35309556), n = b(n, o, e, u, s[c + 1], 4, -1530992060), u = b(u, n, o, e, s[c + 4], 11, 1272893353), e = b(e, u, n, o, s[c + 7], 16, -155497632), o = b(o, e, u, n, s[c + 10], 23, -1094730640), n = b(n, o, e, u, s[c + 13], 4, 681279174), u = b(u, n, o, e, s[c + 0], 11, -358537222), e = b(e, u, n, o, s[c + 3], 16, -722521979), o = b(o, e, u, n, s[c + 6], 23, 76029189), n = b(n, o, e, u, s[c + 9], 4, -640364487), u = b(u, n, o, e, s[c + 12], 11, -421815835), e = b(e, u, n, o, s[c + 15], 16, 530742520), n = g(n, o = b(o, e, u, n, s[c + 2], 23, -995338651), e, u, s[c + 0], 6, -198630844), u = g(u, n, o, e, s[c + 7], 10, 1126891415), e = g(e, u, n, o, s[c + 14], 15, -1416354905), o = g(o, e, u, n, s[c + 5], 21, -57434055), n = g(n, o, e, u, s[c + 12], 6, 1700485571), u = g(u, n, o, e, s[c + 3], 10, -1894986606), e = g(e, u, n, o, s[c + 10], 15, -1051523), o = g(o, e, u, n, s[c + 1], 21, -2054922799), n = g(n, o, e, u, s[c + 8], 6, 1873313359), u = g(u, n, o, e, s[c + 15], 10, -30611744), e = g(e, u, n, o, s[c + 6], 15, -1560198380), o = g(o, e, u, n, s[c + 13], 21, 1309151649), n = g(n, o, e, u, s[c + 4], 6, -145523070), u = g(u, n, o, e, s[c + 11], 10, -1120210379), e = g(e, u, n, o, s[c + 2], 15, 718787259), o = g(o, e, u, n, s[c + 9], 21, -343485551), n = k(n, N), o = k(o, U), e = k(e, O), u = k(u, T);
            }
            return Array(n, o, e, u);
          }
          function f(s, l, n, o, e, u) {
            return k((l = k(k(l, s), k(o, u))) << e | l >>> 32 - e, n);
          }
          function I(s, l, n, o, e, u, c) {
            return f(l & n | ~l & o, s, l, e, u, c);
          }
          function _(s, l, n, o, e, u, c) {
            return f(l & o | n & ~o, s, l, e, u, c);
          }
          function b(s, l, n, o, e, u, c) {
            return f(l ^ n ^ o, s, l, e, u, c);
          }
          function g(s, l, n, o, e, u, c) {
            return f(n ^ (l | ~o), s, l, e, u, c);
          }
          function k(s, l) {
            var n = (65535 & s) + (65535 & l);
            return (s >> 16) + (l >> 16) + (n >> 16) << 16 | 65535 & n;
          }
          A.exports = function(s) {
            return w.hash(s, L, 16);
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/md5.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 7: [function(p, A, m) {
        (function(x, C, B, D, j, h, M, F, P) {
          A.exports = function(w) {
            for (var L, f = new Array(w), I = 0; I < w; I++) (3 & I) == 0 && (L = 4294967296 * Math.random()), f[I] = L >>> ((3 & I) << 3) & 255;
            return f;
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/rng.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 8: [function(p, A, m) {
        (function(x, C, B, D, j, h, M, F, P) {
          var w = p("./helpers");
          function L(_, b) {
            _[b >> 5] |= 128 << 24 - b % 32, _[15 + (b + 64 >> 9 << 4)] = b;
            for (var g, k, s, l = Array(80), n = 1732584193, o = -271733879, e = -1732584194, u = 271733878, c = -1009589776, N = 0; N < _.length; N += 16) {
              for (var U = n, O = o, T = e, V = u, z = c, J = 0; J < 80; J++) {
                l[J] = J < 16 ? _[N + J] : I(l[J - 3] ^ l[J - 8] ^ l[J - 14] ^ l[J - 16], 1);
                var $ = f(f(I(n, 5), ($ = o, k = e, s = u, (g = J) < 20 ? $ & k | ~$ & s : !(g < 40) && g < 60 ? $ & k | $ & s | k & s : $ ^ k ^ s)), f(f(c, l[J]), (g = J) < 20 ? 1518500249 : g < 40 ? 1859775393 : g < 60 ? -1894007588 : -899497514)), c = u, u = e, e = I(o, 30), o = n, n = $;
              }
              n = f(n, U), o = f(o, O), e = f(e, T), u = f(u, V), c = f(c, z);
            }
            return Array(n, o, e, u, c);
          }
          function f(_, b) {
            var g = (65535 & _) + (65535 & b);
            return (_ >> 16) + (b >> 16) + (g >> 16) << 16 | 65535 & g;
          }
          function I(_, b) {
            return _ << b | _ >>> 32 - b;
          }
          A.exports = function(_) {
            return w.hash(_, L, 20, !0);
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 9: [function(p, A, m) {
        (function(x, C, B, D, j, h, M, F, P) {
          function w(b, g) {
            var k = (65535 & b) + (65535 & g);
            return (b >> 16) + (g >> 16) + (k >> 16) << 16 | 65535 & k;
          }
          function L(b, g) {
            var k, s = new Array(1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298), l = new Array(1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225), n = new Array(64);
            b[g >> 5] |= 128 << 24 - g % 32, b[15 + (g + 64 >> 9 << 4)] = g;
            for (var o, e, u = 0; u < b.length; u += 16) {
              for (var c = l[0], N = l[1], U = l[2], O = l[3], T = l[4], V = l[5], z = l[6], J = l[7], $ = 0; $ < 64; $++) n[$] = $ < 16 ? b[$ + u] : w(w(w((e = n[$ - 2], I(e, 17) ^ I(e, 19) ^ _(e, 10)), n[$ - 7]), (e = n[$ - 15], I(e, 7) ^ I(e, 18) ^ _(e, 3))), n[$ - 16]), k = w(w(w(w(J, I(e = T, 6) ^ I(e, 11) ^ I(e, 25)), T & V ^ ~T & z), s[$]), n[$]), o = w(I(o = c, 2) ^ I(o, 13) ^ I(o, 22), c & N ^ c & U ^ N & U), J = z, z = V, V = T, T = w(O, k), O = U, U = N, N = c, c = w(k, o);
              l[0] = w(c, l[0]), l[1] = w(N, l[1]), l[2] = w(U, l[2]), l[3] = w(O, l[3]), l[4] = w(T, l[4]), l[5] = w(V, l[5]), l[6] = w(z, l[6]), l[7] = w(J, l[7]);
            }
            return l;
          }
          var f = p("./helpers"), I = function(b, g) {
            return b >>> g | b << 32 - g;
          }, _ = function(b, g) {
            return b >>> g;
          };
          A.exports = function(b) {
            return f.hash(b, L, 32, !0);
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha256.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 10: [function(p, A, m) {
        (function(x, C, B, D, j, h, M, F, P) {
          m.read = function(w, L, f, I, u) {
            var b, g, k = 8 * u - I - 1, s = (1 << k) - 1, l = s >> 1, n = -7, o = f ? u - 1 : 0, e = f ? -1 : 1, u = w[L + o];
            for (o += e, b = u & (1 << -n) - 1, u >>= -n, n += k; 0 < n; b = 256 * b + w[L + o], o += e, n -= 8) ;
            for (g = b & (1 << -n) - 1, b >>= -n, n += I; 0 < n; g = 256 * g + w[L + o], o += e, n -= 8) ;
            if (b === 0) b = 1 - l;
            else {
              if (b === s) return g ? NaN : 1 / 0 * (u ? -1 : 1);
              g += Math.pow(2, I), b -= l;
            }
            return (u ? -1 : 1) * g * Math.pow(2, b - I);
          }, m.write = function(w, L, f, I, _, c) {
            var g, k, s = 8 * c - _ - 1, l = (1 << s) - 1, n = l >> 1, o = _ === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, e = I ? 0 : c - 1, u = I ? 1 : -1, c = L < 0 || L === 0 && 1 / L < 0 ? 1 : 0;
            for (L = Math.abs(L), isNaN(L) || L === 1 / 0 ? (k = isNaN(L) ? 1 : 0, g = l) : (g = Math.floor(Math.log(L) / Math.LN2), L * (I = Math.pow(2, -g)) < 1 && (g--, I *= 2), 2 <= (L += 1 <= g + n ? o / I : o * Math.pow(2, 1 - n)) * I && (g++, I /= 2), l <= g + n ? (k = 0, g = l) : 1 <= g + n ? (k = (L * I - 1) * Math.pow(2, _), g += n) : (k = L * Math.pow(2, n - 1) * Math.pow(2, _), g = 0)); 8 <= _; w[f + e] = 255 & k, e += u, k /= 256, _ -= 8) ;
            for (g = g << _ | k, s += _; 0 < s; w[f + e] = 255 & g, e += u, g /= 256, s -= 8) ;
            w[f + e - u] |= 128 * c;
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/ieee754/index.js", "/node_modules/gulp-browserify/node_modules/ieee754");
      }, { buffer: 3, lYpoI2: 11 }], 11: [function(p, A, m) {
        (function(x, C, B, D, j, h, M, F, P) {
          var w, L, f;
          function I() {
          }
          (x = A.exports = {}).nextTick = (L = typeof window < "u" && window.setImmediate, f = typeof window < "u" && window.postMessage && window.addEventListener, L ? function(_) {
            return window.setImmediate(_);
          } : f ? (w = [], window.addEventListener("message", function(_) {
            var b = _.source;
            b !== window && b !== null || _.data !== "process-tick" || (_.stopPropagation(), 0 < w.length && w.shift()());
          }, !0), function(_) {
            w.push(_), window.postMessage("process-tick", "*");
          }) : function(_) {
            setTimeout(_, 0);
          }), x.title = "browser", x.browser = !0, x.env = {}, x.argv = [], x.on = I, x.addListener = I, x.once = I, x.off = I, x.removeListener = I, x.removeAllListeners = I, x.emit = I, x.binding = function(_) {
            throw new Error("process.binding is not supported");
          }, x.cwd = function() {
            return "/";
          }, x.chdir = function(_) {
            throw new Error("process.chdir is not supported");
          };
        }).call(this, p("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, p("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/process/browser.js", "/node_modules/gulp-browserify/node_modules/process");
      }, { buffer: 3, lYpoI2: 11 }] }, {}, [1])(1);
    });
  }(yt)), yt.exports;
}
var ae = se();
const ue = /* @__PURE__ */ ie(ae), le = `${tt}/library-changed`, ce = `${tt}/setup`;
async function fe(a) {
  if (!(await dt()).host) return;
  const d = localStorage.getItem(jt.SPELL_LIST_METADATA_KEY), A = JSON.parse(d ?? "[]").map(
    (m) => [m, $t(`$.${m}`, !0)]
  ).filter(
    (m) => m[1] != null
  ).map(
    ([m, x]) => [m, ue.sha1(x)]
  );
  G.broadcast.sendMessage(
    ce,
    {
      type: "LOCAL_SPELLS_LIST",
      destination: a,
      localSpells: [],
      localSpellsList: A
    },
    { destination: "REMOTE" }
  );
}
Promise.resolve();
function de(a) {
  return typeof a.loop == "boolean" && Number.isFinite(a.volume) && a.volume >= 0 && a.volume <= 1 && Number.isFinite(a.start) && a.start >= 0 && (a.end === null || Number.isFinite(a.end) && a.end > a.start);
}
function pe(a) {
  if (a.length > 1200) throw Error("The audio URL is too long.");
  const d = new URL(a);
  if (d.protocol !== "https:" || d.username || d.password) throw Error("Use a public HTTPS audio URL.");
  if (Rt(d)) {
    const p = Dt(d.href);
    if (!p) throw Error("Paste the Suno embed or song URL with its full song ID.");
    return p;
  }
  return (d.hostname === "www.dropbox.com" || d.hostname === "dropbox.com") && (d.searchParams.delete("dl"), d.searchParams.set("raw", "1")), d.href;
}
const kt = "https://rin-okay.github.io/motif-audio/", he = [
  ["stillwater", "Stillwater", "music", "ambient", "loop, ambient, music", 8],
  ["lantern-lane", "Lantern Lane", "music", "town-themes", "loop, town, music", 12],
  ["iron-pulse", "Iron Pulse", "music", "combat", "loop, combat, music", 10],
  ["silver-bell", "Silver Bell", "effect", "combat", "bell, magic", 1.45],
  ["low-knock", "Low Knock", "effect", "others", "door, impact", 0.85],
  ["soft-sweep", "Soft Sweep", "effect", "others", "wind, motion", 1.15],
  ["lantern-mist", "Lantern Mist", "music", "ambient", "loop, ambient, bells", 12, kt + "music/lantern-mist.mp3"],
  ["fireball-explosion", "Fireball Explosion", "effect", "combat", "fire, explosion, magic", 1.65, kt + "sfx/fireball-explosion.mp3"]
], Yt = Object.fromEntries(he.map(([a, d, p, A, m, x, C]) => [
  a,
  { name: d, audio: { url: C ?? Gt("audio/" + a + ".mp3"), category: p, folder: A, tags: m, duration: x, volume: 0.65, start: 0, end: null, loop: p === "music" } }
])), ge = Object.keys(Yt);
function $t(a, d = !1) {
  if (a.startsWith("$.")) {
    const p = a.substring(2), A = localStorage.getItem(
      d ? `${tt}/spells/${p}` : `${tt}/spells/${G.room.id}/${p}`
    );
    return A == null ? void 0 : JSON.parse(A);
  }
  return Yt[a];
}
const vt = tt + "/audio-settings", ut = "motif-configuration", Vt = tt + "/settings/" + oe.PLAYERS_CAN_CAST_SPELLS, It = jt.SPELL_LIST_METADATA_KEY, me = (a) => tt + "/spells/" + a, et = (a) => a !== null && typeof a == "object" && !Array.isArray(a), it = (a) => typeof a == "boolean", st = (a) => typeof a == "string" && /^[\w-]{1,128}$/.test(a), wt = (a) => typeof a == "string" && a.trim().length > 0 && a.length <= 255, Tt = (a) => typeof a == "number" && Number.isFinite(a) && a >= 0 && a <= 1;
function Y(a, d) {
  if (!a) throw Error(d);
}
function Jt() {
  const a = JSON.parse(localStorage.getItem(It) ?? "[]");
  return Array.isArray(a) ? a.filter(st) : [];
}
async function ye(a, d) {
  Y((await dt()).host, "Only the current host can export Motif configuration.");
  let p = null;
  if (await G.scene.isReady()) {
    const [C, B] = await Promise.all([G.scene.getMetadata(), a ?? G.scene.items.getItems(at)]);
    p = {
      ...te(C),
      playersCanCast: C[Vt] === !0,
      listeners: ee(B).map(({ tokenId: D, userId: j, name: h }) => ({ tokenId: D, userId: j, name: h }))
    };
  }
  const A = Object.fromEntries(Jt().flatMap((C) => {
    const B = $t("$." + C, !0);
    return B ? [[C, B]] : [];
  })), { music: m = 0.7, effect: x = 0.85 } = d ?? JSON.parse(localStorage.getItem(vt) ?? "{}");
  return { type: ut, version: 1, mix: { music: m, effect: x }, sounds: A, scene: p };
}
function Ht(a, d) {
  Y(et(a) && a.type === ut && a.version === 1, "Choose a Motif configuration backup."), Y(et(a.mix) && Tt(a.mix.music) && Tt(a.mix.effect), "The backup has invalid mix levels."), Y(et(a.sounds) && Object.keys(a.sounds).length <= 50, "The backup has an invalid sound library.");
  const p = a.mix, A = {};
  for (const [h, M] of Object.entries(a.sounds)) {
    Y(/^[\w-]{1,80}$/.test(h) && !Object.hasOwn(Object.prototype, h) && et(M) && wt(M.name) && et(M.audio), "A sound definition is invalid.");
    const F = M.audio;
    Y(typeof F.url == "string" && (F.category === "music" || F.category === "effect") && typeof F.tags == "string" && F.tags.length <= 120 && (F.folder === void 0 || typeof F.folder == "string" && F.folder.length <= 80) && (F.duration === void 0 || Number.isFinite(F.duration) && Number(F.duration) > 0) && de(F), "Invalid sound settings for " + M.name);
    const P = pe(F.url);
    Y(!Dt(P) || F.category === "music", "A Suno track must be in Music.");
    const { category: w, folder: L, duration: f, tags: I, volume: _, start: b, end: g, loop: k } = F;
    A[h] = { name: M.name, audio: { url: P, category: w, folder: L, duration: f, tags: I, volume: _, start: b, end: g, loop: k } };
  }
  if (a.scene === null) return { type: ut, version: 1, mix: p, sounds: A, scene: null };
  const m = a.scene;
  Y(
    et(m) && it(m.playersCanCast) && Array.isArray(m.triggers) && m.triggers.length <= 250 && Array.isArray(m.rules) && m.rules.length <= 250 && Array.isArray(m.listeners) && m.listeners.length <= 1e3,
    "The backup has invalid scene settings."
  );
  const x = /* @__PURE__ */ new Map(), C = /* @__PURE__ */ new Map();
  for (const h of m.triggers) {
    Y(et(h) && st(h.id) && wt(h.name), "Invalid trigger.");
    const M = h.id, F = h.name;
    if (h.kind === "proximity") {
      Y(Pt(h), "Invalid proximity trigger.");
      const { sourceId: P, position: w } = h;
      C.set(M, h), x.set(M, { id: M, name: F, kind: "proximity", sourceId: P, ...w && { position: { x: w.x, y: w.y } } });
    } else
      Y((h.kind === "line" || h.kind === "region" || h.kind === "soundproof") && Array.isArray(h.points) && h.points.length <= 64 && h.points.every((P) => et(P) && Number.isFinite(P.x) && Number.isFinite(P.y)) && re(h.kind, h.points), "Invalid trigger geometry."), x.set(M, { id: M, name: F, kind: h.kind, points: h.points.map(({ x: P, y: w }) => ({ x: P, y: w })) });
  }
  Y(x.size === m.triggers.length, "The backup has duplicate trigger IDs.");
  const B = /* @__PURE__ */ new Map(), D = /* @__PURE__ */ new Set([...ge, ...d.concat(Object.keys(A)).map((h) => "$." + h)]);
  for (const h of m.rules) {
    Y(et(h) && st(h.id) && typeof h.triggerId == "string" && typeof h.soundId == "string" && D.has(h.soundId) && it(h.loop) && it(h.ripple) && (h.audience === "all" || h.audience === "token") && Array.isArray(h.stopTags) && h.stopTags.length <= 100 && h.stopTags.every((u) => typeof u == "string" && u.length <= 120), "An automation has invalid settings.");
    const M = x.get(h.triggerId);
    Y(M && M.kind !== "soundproof" && ["none", ...xt(M.kind)].includes(String(h.start)) && ["none", ...xt(M.kind)].includes(String(h.stop)), "An automation references a missing trigger or event."), Y(h.disabled === void 0 || it(h.disabled), "Invalid rule disabled setting."), Y(h.proximity === void 0 || qt(h.proximity), "Invalid proximity audio settings."), Y(h.loopEvery === void 0 || M.kind !== "line" && zt(h.loopEvery), "Invalid repeat interval."), Y(h.rippleAtSource === void 0 || M.kind === "proximity" && it(h.rippleAtSource), "Invalid source ripple setting."), Y(h.proximityBoundary === void 0 || M.kind === "proximity" && bt(h.proximityBoundary), "Invalid proximity rule boundary."), Y(h.stopVolumeThreshold === void 0 || Xt(h.stopVolumeThreshold), "Invalid sound suppression threshold."), Y(h.alwaysOnSince === void 0 || M.kind === "proximity" && Qt(h.alwaysOnSince), "Invalid always-on clock.");
    const { id: F, triggerId: P, soundId: w, start: L, stop: f, loop: I, audience: _, ripple: b, rippleAtSource: g, stopTags: k, stopVolumeThreshold: s, proximity: l, loopEvery: n, alwaysOnSince: o, disabled: e } = h;
    B.set(F, {
      id: F,
      triggerId: P,
      soundId: w,
      start: L,
      stop: f,
      loop: I,
      audience: _,
      ripple: b,
      stopTags: k,
      ...l && { proximity: {
        sourceId: l.sourceId,
        radius: l.radius,
        min: l.min,
        max: l.max,
        ...l.wallVolume !== void 0 ? { wallVolume: l.wallVolume } : { walls: l.walls },
        ...l.minDistance !== void 0 && { minDistance: l.minDistance },
        ...l.stereo !== void 0 && { stereo: l.stereo }
      } },
      ...n !== void 0 && { loopEvery: n },
      ...g !== void 0 && { rippleAtSource: g },
      ...o !== void 0 && { alwaysOnSince: o },
      ...e !== void 0 && { disabled: e },
      ...s !== void 0 && { stopVolumeThreshold: s },
      ...M.kind === "proximity" && { proximityBoundary: Ut(h.proximityBoundary, C.get(P)) }
    });
  }
  Y(B.size === m.rules.length, "The backup has duplicate automation IDs.");
  const j = /* @__PURE__ */ new Map();
  for (const h of m.listeners) {
    Y(et(h) && st(h.tokenId) && st(h.userId) && wt(h.name), "A token listener is invalid.");
    const { tokenId: M, name: F, userId: P } = h;
    j.set(M, { tokenId: M, name: F, userId: P });
  }
  return Y(j.size === m.listeners.length, "The backup has duplicate token listeners."), { type: ut, version: 1, mix: p, sounds: A, scene: {
    triggers: [...x.values()],
    rules: [...B.values()],
    listeners: [...j.values()],
    playersCanCast: m.playersCanCast
  } };
}
function Ie(a) {
  return Ht({ type: ut, version: 1, sounds: a, mix: { music: 0.7, effect: 0.85 }, scene: null }, []).sounds;
}
function we(a, d) {
  const p = /* @__PURE__ */ new Map(), A = [], m = /* @__PURE__ */ new Set(), x = new Map(d.map((B) => [B.id, B]));
  for (const B of a)
    x.has(B.tokenId) && (p.set(B.tokenId, B.userId), m.add(B.tokenId));
  const C = /* @__PURE__ */ new Map();
  for (const { name: B } of a) C.set(B, (C.get(B) ?? 0) + 1);
  for (const B of a) {
    if (x.has(B.tokenId) || C.get(B.name) !== 1) continue;
    const D = d.filter((j) => j.name === B.name);
    D.length === 1 && !p.has(D[0].id) && (p.set(D[0].id, B.userId), m.add(B.tokenId));
  }
  for (const B of a) m.has(B.tokenId) || A.push(B.name);
  return { matches: p, skipped: A };
}
function be(a, d) {
  var x;
  const p = Jt(), A = Ht(a, p), m = [.../* @__PURE__ */ new Set([...p, ...Object.keys(A.sounds)])];
  return Y(m.length <= 50, "The combined library would exceed Motif’s 50 custom sounds."), { backup: A, ids: m, ...we(((x = A.scene) == null ? void 0 : x.listeners) ?? [], d) };
}
async function _e(a, d = () => !0, p, A = ["sounds", "mix", "scene"]) {
  var F;
  const m = A.includes("sounds"), x = A.includes("mix");
  Y((await dt()).host, "Only the current host can import Motif configuration.");
  let C = !1;
  const B = G.scene.onReadyChange(() => {
    C = !0;
  }), D = /* @__PURE__ */ new Map(), j = {};
  let h = !1;
  function M(P, w) {
    D.set(P, localStorage.getItem(P)), localStorage.setItem(P, JSON.stringify(w));
  }
  try {
    const P = await G.scene.isReady(), w = P ? await G.scene.items.getItems(at) : [], { backup: L, ids: f, matches: I } = be(a, w);
    if (p) {
      const b = await ye(w);
      Y(JSON.stringify(b) === JSON.stringify(p), "Motif data changed. Preview the backup again.");
    }
    Y(!L.scene || P, "Open a scene before importing this backup’s automations.");
    const _ = m ? { [It]: f } : {};
    if (A.includes("scene") && L.scene) {
      const { triggers: b, rules: g, playersCanCast: k } = L.scene;
      for (const s of b) _[Nt + s.id] = s;
      for (const s of g) _[Ot + s.id] = s;
      _[Vt] = k;
    }
    if (P) {
      const b = await G.scene.getMetadata();
      for (const g of Object.keys(_)) j[g] = b[g];
    }
    if (Y((await dt()).host && !C && d(), "The scene or your GM access changed."), m) {
      for (const [b, g] of Object.entries(L.sounds)) M(me(b), g);
      M(It, f);
    }
    if (x && M(vt, L.mix), P && Object.keys(_).length && (await G.scene.setMetadata(_), h = !0, Y(!C && d(), "The scene changed during import."), A.includes("scene") && I.size && await G.scene.items.updateItems([...I.keys()], (b) => {
      Y(!C && d(), "The scene changed during import.");
      const g = new Set(b.filter(at).map((k) => k.id));
      Y([...I.keys()].every((k) => g.has(k)), "A Motif listener token disappeared.");
      for (const k of b) at(k) && (k.metadata[Ft] = { userId: I.get(k.id) });
    })), P && m)
      try {
        await fe("all");
      } catch (b) {
        console.warn(b);
      }
    return await Promise.allSettled([
      ...m ? [G.broadcast.sendMessage(le, {}, { destination: "LOCAL" })] : [],
      ...x ? [G.broadcast.sendMessage(vt, {}, { destination: "LOCAL" })] : []
    ]), { mix: L.mix, unmatched: (((F = L.scene) == null ? void 0 : F.listeners.length) ?? 0) - I.size };
  } catch (P) {
    h && !C && await G.scene.setMetadata(j).catch(console.warn);
    for (const [w, L] of D)
      try {
        L === null ? localStorage.removeItem(w) : localStorage.setItem(w, L);
      } catch (f) {
        console.warn(f);
      }
    throw P;
  } finally {
    B();
  }
}
export {
  _e as applyMotifConfiguration,
  be as planMotifConfiguration,
  ye as snapshotMotifConfiguration,
  Ie as validateHostedSounds
};

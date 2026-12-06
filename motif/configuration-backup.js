import V from "../obr.js";
const gt = (u) => typeof u == "number" && Number.isFinite(u) && u >= 0 && u <= 100, Kt = { radius: 8, walls: !1 }, Tt = (u) => typeof u == "number" && Number.isFinite(u) && u >= 0.1 && u <= 1e3;
function bt(u) {
  const p = u;
  return !!(p && Tt(p.radius) && typeof p.walls == "boolean");
}
function _t(u) {
  const p = u;
  return !!(p && typeof p.sourceId == "string" && p.sourceId.length > 0 && p.sourceId.length <= 128);
}
function Ut(u, p) {
  const d = bt(u) ? u : bt(p) ? p : Kt;
  return { radius: d.radius, walls: d.walls };
}
function Gt(u) {
  const p = u;
  if (!_t(u) || !p || !Tt(p.radius) || (p.wallVolume === void 0 ? typeof p.walls != "boolean" : !gt(p.wallVolume)) || !gt(p.min) || !gt(p.max) || p.min > p.max || p.stereo !== void 0 && typeof p.stereo != "boolean") return !1;
  const d = p.minDistance === void 0 ? 0 : p.minDistance;
  return Number.isFinite(d) && d >= 0 && d < p.radius;
}
function Vt(u) {
  return typeof u == "number" && Number.isFinite(u) && u >= 1 && u <= 3600;
}
async function dt(u) {
  const [p, d, A, h, L] = await Promise.all([
    V.player.getId(),
    V.player.getRole(),
    V.player.getConnectionId(),
    V.party.getPlayers(),
    V.room.getMetadata()
  ]), M = [{ id: p, connectionId: A, role: d }, ...h.filter((b) => b.connectionId !== A)], B = L["chat.overhead.hosting.v1"], D = M.filter((b) => b.role === "GM").sort((b, U) => b.id.localeCompare(U.id) || b.connectionId.localeCompare(U.connectionId)), P = B ? B.ready && typeof B.expires == "number" && B.expires > Date.now() ? D.find((b) => b.id === B.host && b.connectionId === B.connection) : void 0 : D[0];
  return { host: (P == null ? void 0 : P.connectionId) === A, actor: M.find((b) => b.connectionId === A), self: A, gm: P };
}
const tt = "io.github.rin-okay.motif-v2", Wt = new URL("/owlbear-overhead-chat/motif/", window.location.origin).href, qt = (u) => new URL(u, Wt).href, jt = {
  SPELL_LIST_METADATA_KEY: `${tt}/spell-list`
}, Nt = tt + "/trigger/", Ot = tt + "/rule/", Ft = tt + "/audio-token";
function zt(u) {
  const p = Object.entries(u).flatMap(([h, L]) => h.startsWith(Nt) && L ? [L] : []), d = new Map(p.map((h) => [h.id, h])), A = Object.entries(u).flatMap(([h, L]) => {
    if (!h.startsWith(Ot) || !L) return [];
    const M = L, B = d.get(M.triggerId);
    return B ? [B.kind === "proximity" ? { ...M, proximityBoundary: Ut(M.proximityBoundary, B) } : M] : [];
  });
  return { triggers: p.flatMap((h) => {
    if (h.kind !== "proximity") return [h];
    if (!_t(h)) return [];
    const { id: L, name: M, kind: B, sourceId: D } = h;
    return [{ id: L, name: M, kind: B, sourceId: D }];
  }), rules: A };
}
function st(u) {
  return u.layer === "CHARACTER" && u.type === "IMAGE";
}
function Xt(u) {
  return u.flatMap((p) => {
    const d = p.metadata[Ft];
    return st(p) && (d != null && d.userId) ? [{
      tokenId: p.id,
      userId: d.userId,
      name: p.name || "Character",
      position: p.position
    }] : [];
  });
}
function Lt(u) {
  return u === "line" ? ["cross"] : ["enter", "exit"];
}
const rt = 1e-7, mt = (u, p) => ({ x: u.x - p.x, y: u.y - p.y }), ft = (u, p) => u.x * p.y - u.y * p.x, Bt = (u, p) => Math.hypot(u.x - p.x, u.y - p.y) < rt;
function Qt(u, p, d, A) {
  const h = mt(p, u), L = mt(A, d), M = mt(d, u), B = ft(h, L);
  if (Math.abs(B) < rt) return;
  const D = ft(M, L) / B, P = ft(M, h) / B;
  if (D >= -rt && D <= 1 + rt && P >= -rt && P <= 1 + rt)
    return Math.max(0, Math.min(1, D));
}
function Zt(u, p) {
  if (!p.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y))) return !1;
  if (u === "line") return p.length === 2 && !Bt(p[0], p[1]);
  if (p.length < 3 || p.length > 64 || p.some((d, A) => p.slice(A + 1).some((h) => Bt(d, h)))) return !1;
  for (let d = 0; d < p.length; d++)
    for (let A = d + 2; A < p.length; A++)
      if (!(d === 0 && A === p.length - 1) && Qt(p[d], p[(d + 1) % p.length], p[A], p[(A + 1) % p.length]) !== void 0)
        return !1;
  return Math.abs(p.reduce((d, A, h) => d + ft(A, p[(h + 1) % p.length]), 0)) > rt;
}
function Pt(u) {
  return u.hostname === "suno.com" || u.hostname === "www.suno.com";
}
function Rt(u) {
  var A;
  let p;
  try {
    p = new URL(u);
  } catch {
    return;
  }
  if (p.protocol !== "https:" || p.username || p.password || p.port || !Pt(p)) return;
  const d = (A = /^\/(?:embed|song)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(p.pathname)) == null ? void 0 : A[1];
  return d ? "https://suno.com/embed/" + d.toLowerCase() : void 0;
}
const te = {
  PLAYERS_CAN_CAST_SPELLS: "players-cast-spells"
};
function ee(u) {
  return u && u.__esModule && Object.prototype.hasOwnProperty.call(u, "default") ? u.default : u;
}
function ct(u) {
  throw new Error('Could not dynamically require "' + u + '". Please configure the dynamicRequireTargets or/and ignoreDynamicRequires option of @rollup/plugin-commonjs appropriately for this require call to work.');
}
var yt = { exports: {} }, kt;
function ne() {
  return kt || (kt = 1, function(u, p) {
    (function(d) {
      u.exports = d();
    })(function() {
      return function d(A, h, L) {
        function M(P, b) {
          if (!h[P]) {
            if (!A[P]) {
              var U = typeof ct == "function" && ct;
              if (!b && U) return U(P, !0);
              if (B) return B(P, !0);
              throw new Error("Cannot find module '" + P + "'");
            }
            b = h[P] = { exports: {} }, A[P][0].call(b.exports, function(O) {
              var F = A[P][1][O];
              return M(F || O);
            }, b, b.exports, d, A, h, L);
          }
          return h[P].exports;
        }
        for (var B = typeof ct == "function" && ct, D = 0; D < L.length; D++) M(L[D]);
        return M;
      }({ 1: [function(d, A, h) {
        (function(L, M, B, D, P, b, U, O, F) {
          var v = d("crypto");
          function x(s, f) {
            f = _(s, f);
            var n;
            return (n = f.algorithm !== "passthrough" ? v.createHash(f.algorithm) : new k()).write === void 0 && (n.write = n.update, n.end = n.update), g(f, n).dispatch(s), n.update || n.end(""), n.digest ? n.digest(f.encoding === "buffer" ? void 0 : f.encoding) : (s = n.read(), f.encoding !== "buffer" ? s.toString(f.encoding) : s);
          }
          (h = A.exports = x).sha1 = function(s) {
            return x(s);
          }, h.keys = function(s) {
            return x(s, { excludeValues: !0, algorithm: "sha1", encoding: "hex" });
          }, h.MD5 = function(s) {
            return x(s, { algorithm: "md5", encoding: "hex" });
          }, h.keysMD5 = function(s) {
            return x(s, { algorithm: "md5", encoding: "hex", excludeValues: !0 });
          };
          var l = v.getHashes ? v.getHashes().slice() : ["sha1", "md5"], I = (l.push("passthrough"), ["buffer", "hex", "binary", "base64"]);
          function _(s, f) {
            var n = {};
            if (n.algorithm = (f = f || {}).algorithm || "sha1", n.encoding = f.encoding || "hex", n.excludeValues = !!f.excludeValues, n.algorithm = n.algorithm.toLowerCase(), n.encoding = n.encoding.toLowerCase(), n.ignoreUnknown = f.ignoreUnknown === !0, n.respectType = f.respectType !== !1, n.respectFunctionNames = f.respectFunctionNames !== !1, n.respectFunctionProperties = f.respectFunctionProperties !== !1, n.unorderedArrays = f.unorderedArrays === !0, n.unorderedSets = f.unorderedSets !== !1, n.unorderedObjects = f.unorderedObjects !== !1, n.replacer = f.replacer || void 0, n.excludeKeys = f.excludeKeys || void 0, s === void 0) throw new Error("Object argument required.");
            for (var o = 0; o < l.length; ++o) l[o].toLowerCase() === n.algorithm.toLowerCase() && (n.algorithm = l[o]);
            if (l.indexOf(n.algorithm) === -1) throw new Error('Algorithm "' + n.algorithm + '"  not supported. supported values: ' + l.join(", "));
            if (I.indexOf(n.encoding) === -1 && n.algorithm !== "passthrough") throw new Error('Encoding "' + n.encoding + '"  not supported. supported values: ' + I.join(", "));
            return n;
          }
          function y(s) {
            if (typeof s == "function") return /^function\s+\w*\s*\(\s*\)\s*{\s+\[native code\]\s+}$/i.exec(Function.prototype.toString.call(s)) != null;
          }
          function g(s, f, n) {
            n = n || [];
            function o(e) {
              return f.update ? f.update(e, "utf8") : f.write(e, "utf8");
            }
            return { dispatch: function(e) {
              return this["_" + ((e = s.replacer ? s.replacer(e) : e) === null ? "null" : typeof e)](e);
            }, _object: function(e) {
              var a, c = Object.prototype.toString.call(e), j = /\[object (.*)\]/i.exec(c);
              if (j = (j = j ? j[1] : "unknown:[" + c + "]").toLowerCase(), 0 <= (c = n.indexOf(e))) return this.dispatch("[CIRCULAR:" + c + "]");
              if (n.push(e), B !== void 0 && B.isBuffer && B.isBuffer(e)) return o("buffer:"), o(e);
              if (j === "object" || j === "function" || j === "asyncfunction") return c = Object.keys(e), s.unorderedObjects && (c = c.sort()), s.respectType === !1 || y(e) || c.splice(0, 0, "prototype", "__proto__", "constructor"), s.excludeKeys && (c = c.filter(function(T) {
                return !s.excludeKeys(T);
              })), o("object:" + c.length + ":"), a = this, c.forEach(function(T) {
                a.dispatch(T), o(":"), s.excludeValues || a.dispatch(e[T]), o(",");
              });
              if (!this["_" + j]) {
                if (s.ignoreUnknown) return o("[" + j + "]");
                throw new Error('Unknown object type "' + j + '"');
              }
              this["_" + j](e);
            }, _array: function(e, T) {
              T = T !== void 0 ? T : s.unorderedArrays !== !1;
              var c = this;
              if (o("array:" + e.length + ":"), !T || e.length <= 1) return e.forEach(function(N) {
                return c.dispatch(N);
              });
              var j = [], T = e.map(function(N) {
                var C = new k(), J = n.slice();
                return g(s, C, J).dispatch(N), j = j.concat(J.slice(n.length)), C.read().toString();
              });
              return n = n.concat(j), T.sort(), this._array(T, !1);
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
              o("fn:"), y(e) ? this.dispatch("[native]") : this.dispatch(e.toString()), s.respectFunctionNames !== !1 && this.dispatch("function-name:" + String(e.name)), s.respectFunctionProperties && this._object(e);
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
          h.writeToStream = function(s, f, n) {
            return n === void 0 && (n = f, f = {}), g(f = _(s, f), n).dispatch(s);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/fake_9a5aa49d.js", "/");
      }, { buffer: 3, crypto: 5, lYpoI2: 11 }], 2: [function(d, A, h) {
        (function(L, M, B, D, P, b, U, O, F) {
          (function(v) {
            var x = typeof Uint8Array < "u" ? Uint8Array : Array, l = 43, I = 47, _ = 48, y = 97, g = 65, k = 45, s = 95;
            function f(n) {
              return n = n.charCodeAt(0), n === l || n === k ? 62 : n === I || n === s ? 63 : n < _ ? -1 : n < _ + 10 ? n - _ + 26 + 26 : n < g + 26 ? n - g : n < y + 26 ? n - y + 26 : void 0;
            }
            v.toByteArray = function(n) {
              var o, e;
              if (0 < n.length % 4) throw new Error("Invalid string. Length must be a multiple of 4");
              var a = n.length, a = n.charAt(a - 2) === "=" ? 2 : n.charAt(a - 1) === "=" ? 1 : 0, c = new x(3 * n.length / 4 - a), j = 0 < a ? n.length - 4 : n.length, T = 0;
              function N(C) {
                c[T++] = C;
              }
              for (o = 0; o < j; o += 4, 0) N((16711680 & (e = f(n.charAt(o)) << 18 | f(n.charAt(o + 1)) << 12 | f(n.charAt(o + 2)) << 6 | f(n.charAt(o + 3)))) >> 16), N((65280 & e) >> 8), N(255 & e);
              return a == 2 ? N(255 & (e = f(n.charAt(o)) << 2 | f(n.charAt(o + 1)) >> 4)) : a == 1 && (N((e = f(n.charAt(o)) << 10 | f(n.charAt(o + 1)) << 4 | f(n.charAt(o + 2)) >> 2) >> 8 & 255), N(255 & e)), c;
            }, v.fromByteArray = function(n) {
              var o, e, a, c, j = n.length % 3, T = "";
              function N(C) {
                return "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".charAt(C);
              }
              for (o = 0, a = n.length - j; o < a; o += 3) e = (n[o] << 16) + (n[o + 1] << 8) + n[o + 2], T += N((c = e) >> 18 & 63) + N(c >> 12 & 63) + N(c >> 6 & 63) + N(63 & c);
              switch (j) {
                case 1:
                  T = (T += N((e = n[n.length - 1]) >> 2)) + N(e << 4 & 63) + "==";
                  break;
                case 2:
                  T = (T = (T += N((e = (n[n.length - 2] << 8) + n[n.length - 1]) >> 10)) + N(e >> 4 & 63)) + N(e << 2 & 63) + "=";
              }
              return T;
            };
          })(h === void 0 ? this.base64js = {} : h);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/base64-js/lib/b64.js", "/node_modules/gulp-browserify/node_modules/base64-js/lib");
      }, { buffer: 3, lYpoI2: 11 }], 3: [function(d, A, h) {
        (function(L, M, l, D, P, b, U, O, F) {
          var v = d("base64-js"), x = d("ieee754");
          function l(t, r, i) {
            if (!(this instanceof l)) return new l(t, r, i);
            var w, m, S, R, K = typeof t;
            if (r === "base64" && K == "string") for (t = (R = t).trim ? R.trim() : R.replace(/^\s+|\s+$/g, ""); t.length % 4 != 0; ) t += "=";
            if (K == "number") w = z(t);
            else if (K == "string") w = l.byteLength(t, r);
            else {
              if (K != "object") throw new Error("First argument needs to be a number, array or string.");
              w = z(t.length);
            }
            if (l._useTypedArrays ? m = l._augment(new Uint8Array(w)) : ((m = this).length = w, m._isBuffer = !0), l._useTypedArrays && typeof t.byteLength == "number") m._set(t);
            else if (H(R = t) || l.isBuffer(R) || R && typeof R == "object" && typeof R.length == "number") for (S = 0; S < w; S++) l.isBuffer(t) ? m[S] = t.readUInt8(S) : m[S] = t[S];
            else if (K == "string") m.write(t, 0, r);
            else if (K == "number" && !l._useTypedArrays && !i) for (S = 0; S < w; S++) m[S] = 0;
            return m;
          }
          function I(t, r, i, w) {
            return l._charsWritten = ut(function(m) {
              for (var S = [], R = 0; R < m.length; R++) S.push(255 & m.charCodeAt(R));
              return S;
            }(r), t, i, w);
          }
          function _(t, r, i, w) {
            return l._charsWritten = ut(function(m) {
              for (var S, R, K = [], W = 0; W < m.length; W++) R = m.charCodeAt(W), S = R >> 8, R = R % 256, K.push(R), K.push(S);
              return K;
            }(r), t, i, w);
          }
          function y(t, r, i) {
            var w = "";
            i = Math.min(t.length, i);
            for (var m = r; m < i; m++) w += String.fromCharCode(t[m]);
            return w;
          }
          function g(t, r, i, S) {
            S || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length"));
            var m, S = t.length;
            if (!(S <= r)) return i ? (m = t[r], r + 1 < S && (m |= t[r + 1] << 8)) : (m = t[r] << 8, r + 1 < S && (m |= t[r + 1])), m;
          }
          function k(t, r, i, S) {
            S || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length"));
            var m, S = t.length;
            if (!(S <= r)) return i ? (r + 2 < S && (m = t[r + 2] << 16), r + 1 < S && (m |= t[r + 1] << 8), m |= t[r], r + 3 < S && (m += t[r + 3] << 24 >>> 0)) : (r + 1 < S && (m = t[r + 1] << 16), r + 2 < S && (m |= t[r + 2] << 8), r + 3 < S && (m |= t[r + 3]), m += t[r] << 24 >>> 0), m;
          }
          function s(t, r, i, w) {
            if (w || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return w = g(t, r, i, !0), 32768 & w ? -1 * (65535 - w + 1) : w;
          }
          function f(t, r, i, w) {
            if (w || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return w = k(t, r, i, !0), 2147483648 & w ? -1 * (4294967295 - w + 1) : w;
          }
          function n(t, r, i, w) {
            return w || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 3 < t.length, "Trying to read beyond buffer length")), x.read(t, r, i, 23, 4);
          }
          function o(t, r, i, w) {
            return w || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 7 < t.length, "Trying to read beyond buffer length")), x.read(t, r, i, 52, 8);
          }
          function e(t, r, i, w, m) {
            if (m || (E(r != null, "missing value"), E(typeof w == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "trying to write beyond buffer length"), pt(r, 65535)), m = t.length, !(m <= i)) for (var S = 0, R = Math.min(m - i, 2); S < R; S++) t[i + S] = (r & 255 << 8 * (w ? S : 1 - S)) >>> 8 * (w ? S : 1 - S);
          }
          function a(t, r, i, w, m) {
            if (m || (E(r != null, "missing value"), E(typeof w == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "trying to write beyond buffer length"), pt(r, 4294967295)), m = t.length, !(m <= i)) for (var S = 0, R = Math.min(m - i, 4); S < R; S++) t[i + S] = r >>> 8 * (w ? S : 3 - S) & 255;
          }
          function c(t, r, i, w, m) {
            m || (E(r != null, "missing value"), E(typeof w == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "Trying to write beyond buffer length"), ht(r, 32767, -32768)), t.length <= i || e(t, 0 <= r ? r : 65535 + r + 1, i, w, m);
          }
          function j(t, r, i, w, m) {
            m || (E(r != null, "missing value"), E(typeof w == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), ht(r, 2147483647, -2147483648)), t.length <= i || a(t, 0 <= r ? r : 4294967295 + r + 1, i, w, m);
          }
          function T(t, r, i, w, m) {
            m || (E(r != null, "missing value"), E(typeof w == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), St(r, 34028234663852886e22, -34028234663852886e22)), t.length <= i || x.write(t, r, i, w, 23, 4);
          }
          function N(t, r, i, w, m) {
            m || (E(r != null, "missing value"), E(typeof w == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 7 < t.length, "Trying to write beyond buffer length"), St(r, 17976931348623157e292, -17976931348623157e292)), t.length <= i || x.write(t, r, i, w, 52, 8);
          }
          h.Buffer = l, h.SlowBuffer = l, h.INSPECT_MAX_BYTES = 50, l.poolSize = 8192, l._useTypedArrays = function() {
            try {
              var t = new ArrayBuffer(0), r = new Uint8Array(t);
              return r.foo = function() {
                return 42;
              }, r.foo() === 42 && typeof r.subarray == "function";
            } catch {
              return !1;
            }
          }(), l.isEncoding = function(t) {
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
          }, l.isBuffer = function(t) {
            return !(t == null || !t._isBuffer);
          }, l.byteLength = function(t, r) {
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
                i = Et(t).length;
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
          }, l.concat = function(t, r) {
            if (E(H(t), `Usage: Buffer.concat(list, [totalLength])
list should be an Array.`), t.length === 0) return new l(0);
            if (t.length === 1) return t[0];
            if (typeof r != "number") for (m = r = 0; m < t.length; m++) r += t[m].length;
            for (var i = new l(r), w = 0, m = 0; m < t.length; m++) {
              var S = t[m];
              S.copy(i, w), w += S.length;
            }
            return i;
          }, l.prototype.write = function(t, r, i, w) {
            isFinite(r) ? isFinite(i) || (w = i, i = void 0) : (W = w, w = r, r = i, i = W), r = Number(r) || 0;
            var m, S, R, K, W = this.length - r;
            switch ((!i || W < (i = Number(i))) && (i = W), w = String(w || "utf8").toLowerCase()) {
              case "hex":
                m = function(Z, X, Q, q) {
                  Q = Number(Q) || 0;
                  var G = Z.length - Q;
                  (!q || G < (q = Number(q))) && (q = G), E((G = X.length) % 2 == 0, "Invalid hex string"), G / 2 < q && (q = G / 2);
                  for (var ot = 0; ot < q; ot++) {
                    var xt = parseInt(X.substr(2 * ot, 2), 16);
                    E(!isNaN(xt), "Invalid hex string"), Z[Q + ot] = xt;
                  }
                  return l._charsWritten = 2 * ot, ot;
                }(this, t, r, i);
                break;
              case "utf8":
              case "utf-8":
                S = this, R = r, K = i, m = l._charsWritten = ut(nt(t), S, R, K);
                break;
              case "ascii":
              case "binary":
                m = I(this, t, r, i);
                break;
              case "base64":
                S = this, R = r, K = i, m = l._charsWritten = ut(Et(t), S, R, K);
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                m = _(this, t, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return m;
          }, l.prototype.toString = function(t, r, i) {
            var w, m, S, R, K = this;
            if (t = String(t || "utf8").toLowerCase(), r = Number(r) || 0, (i = i !== void 0 ? Number(i) : K.length) === r) return "";
            switch (t) {
              case "hex":
                w = function(W, Z, X) {
                  var Q = W.length;
                  (!Z || Z < 0) && (Z = 0), (!X || X < 0 || Q < X) && (X = Q);
                  for (var q = "", G = Z; G < X; G++) q += $(W[G]);
                  return q;
                }(K, r, i);
                break;
              case "utf8":
              case "utf-8":
                w = function(W, Z, X) {
                  var Q = "", q = "";
                  X = Math.min(W.length, X);
                  for (var G = Z; G < X; G++) W[G] <= 127 ? (Q += At(q) + String.fromCharCode(W[G]), q = "") : q += "%" + W[G].toString(16);
                  return Q + At(q);
                }(K, r, i);
                break;
              case "ascii":
              case "binary":
                w = y(K, r, i);
                break;
              case "base64":
                m = K, R = i, w = (S = r) === 0 && R === m.length ? v.fromByteArray(m) : v.fromByteArray(m.slice(S, R));
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                w = function(W, Z, X) {
                  for (var Q = W.slice(Z, X), q = "", G = 0; G < Q.length; G += 2) q += String.fromCharCode(Q[G] + 256 * Q[G + 1]);
                  return q;
                }(K, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return w;
          }, l.prototype.toJSON = function() {
            return { type: "Buffer", data: Array.prototype.slice.call(this._arr || this, 0) };
          }, l.prototype.copy = function(t, r, i, w) {
            if (r = r || 0, (w = w || w === 0 ? w : this.length) !== (i = i || 0) && t.length !== 0 && this.length !== 0) {
              E(i <= w, "sourceEnd < sourceStart"), E(0 <= r && r < t.length, "targetStart out of bounds"), E(0 <= i && i < this.length, "sourceStart out of bounds"), E(0 <= w && w <= this.length, "sourceEnd out of bounds"), w > this.length && (w = this.length);
              var m = (w = t.length - r < w - i ? t.length - r + i : w) - i;
              if (m < 100 || !l._useTypedArrays) for (var S = 0; S < m; S++) t[S + r] = this[S + i];
              else t._set(this.subarray(i, i + m), r);
            }
          }, l.prototype.slice = function(t, r) {
            var i = this.length;
            if (t = J(t, i, 0), r = J(r, i, i), l._useTypedArrays) return l._augment(this.subarray(t, r));
            for (var w = r - t, m = new l(w, void 0, !0), S = 0; S < w; S++) m[S] = this[S + t];
            return m;
          }, l.prototype.get = function(t) {
            return console.log(".get() is deprecated. Access using array indexes instead."), this.readUInt8(t);
          }, l.prototype.set = function(t, r) {
            return console.log(".set() is deprecated. Access using array indexes instead."), this.writeUInt8(t, r);
          }, l.prototype.readUInt8 = function(t, r) {
            if (r || (E(t != null, "missing offset"), E(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return this[t];
          }, l.prototype.readUInt16LE = function(t, r) {
            return g(this, t, !0, r);
          }, l.prototype.readUInt16BE = function(t, r) {
            return g(this, t, !1, r);
          }, l.prototype.readUInt32LE = function(t, r) {
            return k(this, t, !0, r);
          }, l.prototype.readUInt32BE = function(t, r) {
            return k(this, t, !1, r);
          }, l.prototype.readInt8 = function(t, r) {
            if (r || (E(t != null, "missing offset"), E(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return 128 & this[t] ? -1 * (255 - this[t] + 1) : this[t];
          }, l.prototype.readInt16LE = function(t, r) {
            return s(this, t, !0, r);
          }, l.prototype.readInt16BE = function(t, r) {
            return s(this, t, !1, r);
          }, l.prototype.readInt32LE = function(t, r) {
            return f(this, t, !0, r);
          }, l.prototype.readInt32BE = function(t, r) {
            return f(this, t, !1, r);
          }, l.prototype.readFloatLE = function(t, r) {
            return n(this, t, !0, r);
          }, l.prototype.readFloatBE = function(t, r) {
            return n(this, t, !1, r);
          }, l.prototype.readDoubleLE = function(t, r) {
            return o(this, t, !0, r);
          }, l.prototype.readDoubleBE = function(t, r) {
            return o(this, t, !1, r);
          }, l.prototype.writeUInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "trying to write beyond buffer length"), pt(t, 255)), r >= this.length || (this[r] = t);
          }, l.prototype.writeUInt16LE = function(t, r, i) {
            e(this, t, r, !0, i);
          }, l.prototype.writeUInt16BE = function(t, r, i) {
            e(this, t, r, !1, i);
          }, l.prototype.writeUInt32LE = function(t, r, i) {
            a(this, t, r, !0, i);
          }, l.prototype.writeUInt32BE = function(t, r, i) {
            a(this, t, r, !1, i);
          }, l.prototype.writeInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "Trying to write beyond buffer length"), ht(t, 127, -128)), r >= this.length || (0 <= t ? this.writeUInt8(t, r, i) : this.writeUInt8(255 + t + 1, r, i));
          }, l.prototype.writeInt16LE = function(t, r, i) {
            c(this, t, r, !0, i);
          }, l.prototype.writeInt16BE = function(t, r, i) {
            c(this, t, r, !1, i);
          }, l.prototype.writeInt32LE = function(t, r, i) {
            j(this, t, r, !0, i);
          }, l.prototype.writeInt32BE = function(t, r, i) {
            j(this, t, r, !1, i);
          }, l.prototype.writeFloatLE = function(t, r, i) {
            T(this, t, r, !0, i);
          }, l.prototype.writeFloatBE = function(t, r, i) {
            T(this, t, r, !1, i);
          }, l.prototype.writeDoubleLE = function(t, r, i) {
            N(this, t, r, !0, i);
          }, l.prototype.writeDoubleBE = function(t, r, i) {
            N(this, t, r, !1, i);
          }, l.prototype.fill = function(t, r, i) {
            if (r = r || 0, i = i || this.length, E(typeof (t = typeof (t = t || 0) == "string" ? t.charCodeAt(0) : t) == "number" && !isNaN(t), "value is not a number"), E(r <= i, "end < start"), i !== r && this.length !== 0) {
              E(0 <= r && r < this.length, "start out of bounds"), E(0 <= i && i <= this.length, "end out of bounds");
              for (var w = r; w < i; w++) this[w] = t;
            }
          }, l.prototype.inspect = function() {
            for (var t = [], r = this.length, i = 0; i < r; i++) if (t[i] = $(this[i]), i === h.INSPECT_MAX_BYTES) {
              t[i + 1] = "...";
              break;
            }
            return "<Buffer " + t.join(" ") + ">";
          }, l.prototype.toArrayBuffer = function() {
            if (typeof Uint8Array > "u") throw new Error("Buffer.toArrayBuffer not supported in this browser");
            if (l._useTypedArrays) return new l(this).buffer;
            for (var t = new Uint8Array(this.length), r = 0, i = t.length; r < i; r += 1) t[r] = this[r];
            return t.buffer;
          };
          var C = l.prototype;
          function J(t, r, i) {
            return typeof t != "number" ? i : r <= (t = ~~t) ? r : 0 <= t || 0 <= (t += r) ? t : 0;
          }
          function z(t) {
            return (t = ~~Math.ceil(+t)) < 0 ? 0 : t;
          }
          function H(t) {
            return (Array.isArray || function(r) {
              return Object.prototype.toString.call(r) === "[object Array]";
            })(t);
          }
          function $(t) {
            return t < 16 ? "0" + t.toString(16) : t.toString(16);
          }
          function nt(t) {
            for (var r = [], i = 0; i < t.length; i++) {
              var w = t.charCodeAt(i);
              if (w <= 127) r.push(t.charCodeAt(i));
              else for (var m = i, S = (55296 <= w && w <= 57343 && i++, encodeURIComponent(t.slice(m, i + 1)).substr(1).split("%")), R = 0; R < S.length; R++) r.push(parseInt(S[R], 16));
            }
            return r;
          }
          function Et(t) {
            return v.toByteArray(t);
          }
          function ut(t, r, i, w) {
            for (var m = 0; m < w && !(m + i >= r.length || m >= t.length); m++) r[m + i] = t[m];
            return m;
          }
          function At(t) {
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
          function St(t, r, i) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(t <= r, "value larger than maximum allowed value"), E(i <= t, "value smaller than minimum allowed value");
          }
          function E(t, r) {
            if (!t) throw new Error(r || "Failed assertion");
          }
          l._augment = function(t) {
            return t._isBuffer = !0, t._get = t.get, t._set = t.set, t.get = C.get, t.set = C.set, t.write = C.write, t.toString = C.toString, t.toLocaleString = C.toString, t.toJSON = C.toJSON, t.copy = C.copy, t.slice = C.slice, t.readUInt8 = C.readUInt8, t.readUInt16LE = C.readUInt16LE, t.readUInt16BE = C.readUInt16BE, t.readUInt32LE = C.readUInt32LE, t.readUInt32BE = C.readUInt32BE, t.readInt8 = C.readInt8, t.readInt16LE = C.readInt16LE, t.readInt16BE = C.readInt16BE, t.readInt32LE = C.readInt32LE, t.readInt32BE = C.readInt32BE, t.readFloatLE = C.readFloatLE, t.readFloatBE = C.readFloatBE, t.readDoubleLE = C.readDoubleLE, t.readDoubleBE = C.readDoubleBE, t.writeUInt8 = C.writeUInt8, t.writeUInt16LE = C.writeUInt16LE, t.writeUInt16BE = C.writeUInt16BE, t.writeUInt32LE = C.writeUInt32LE, t.writeUInt32BE = C.writeUInt32BE, t.writeInt8 = C.writeInt8, t.writeInt16LE = C.writeInt16LE, t.writeInt16BE = C.writeInt16BE, t.writeInt32LE = C.writeInt32LE, t.writeInt32BE = C.writeInt32BE, t.writeFloatLE = C.writeFloatLE, t.writeFloatBE = C.writeFloatBE, t.writeDoubleLE = C.writeDoubleLE, t.writeDoubleBE = C.writeDoubleBE, t.fill = C.fill, t.inspect = C.inspect, t.toArrayBuffer = C.toArrayBuffer, t;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/buffer/index.js", "/node_modules/gulp-browserify/node_modules/buffer");
      }, { "base64-js": 2, buffer: 3, ieee754: 10, lYpoI2: 11 }], 4: [function(d, A, h) {
        (function(L, M, v, D, P, b, U, O, F) {
          var v = d("buffer").Buffer, x = 4, l = new v(x);
          l.fill(0), A.exports = { hash: function(I, _, y, g) {
            for (var k = _(function(e, a) {
              e.length % x != 0 && (c = e.length + (x - e.length % x), e = v.concat([e, l], c));
              for (var c, j = [], T = a ? e.readInt32BE : e.readInt32LE, N = 0; N < e.length; N += x) j.push(T.call(e, N));
              return j;
            }(I = v.isBuffer(I) ? I : new v(I), g), 8 * I.length), _ = g, s = new v(y), f = _ ? s.writeInt32BE : s.writeInt32LE, n = 0; n < k.length; n++) f.call(s, k[n], 4 * n, !0);
            return s;
          } };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/helpers.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 5: [function(d, A, h) {
        (function(L, M, v, D, P, b, U, O, F) {
          var v = d("buffer").Buffer, x = d("./sha"), l = d("./sha256"), I = d("./rng"), _ = { sha1: x, sha256: l, md5: d("./md5") }, y = 64, g = new v(y);
          function k(e, a) {
            var c = _[e = e || "sha1"], j = [];
            return c || s("algorithm:", e, "is not yet supported"), { update: function(T) {
              return v.isBuffer(T) || (T = new v(T)), j.push(T), T.length, this;
            }, digest: function(T) {
              var N = v.concat(j), N = a ? function(C, J, z) {
                v.isBuffer(J) || (J = new v(J)), v.isBuffer(z) || (z = new v(z)), J.length > y ? J = C(J) : J.length < y && (J = v.concat([J, g], y));
                for (var H = new v(y), $ = new v(y), nt = 0; nt < y; nt++) H[nt] = 54 ^ J[nt], $[nt] = 92 ^ J[nt];
                return z = C(v.concat([H, z])), C(v.concat([$, z]));
              }(c, a, N) : c(N);
              return j = null, T ? N.toString(T) : N;
            } };
          }
          function s() {
            var e = [].slice.call(arguments).join(" ");
            throw new Error([e, "we accept pull requests", "http://github.com/dominictarr/crypto-browserify"].join(`
`));
          }
          g.fill(0), h.createHash = function(e) {
            return k(e);
          }, h.createHmac = k, h.randomBytes = function(e, a) {
            if (!a || !a.call) return new v(I(e));
            try {
              a.call(this, void 0, new v(I(e)));
            } catch (c) {
              a(c);
            }
          };
          var f, n = ["createCredentials", "createCipher", "createCipheriv", "createDecipher", "createDecipheriv", "createSign", "createVerify", "createDiffieHellman", "pbkdf2"], o = function(e) {
            h[e] = function() {
              s("sorry,", e, "is not implemented yet");
            };
          };
          for (f in n) o(n[f]);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/index.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./md5": 6, "./rng": 7, "./sha": 8, "./sha256": 9, buffer: 3, lYpoI2: 11 }], 6: [function(d, A, h) {
        (function(L, M, B, D, P, b, U, O, F) {
          var v = d("./helpers");
          function x(s, f) {
            s[f >> 5] |= 128 << f % 32, s[14 + (f + 64 >>> 9 << 4)] = f;
            for (var n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, c = 0; c < s.length; c += 16) {
              var j = n, T = o, N = e, C = a, n = I(n, o, e, a, s[c + 0], 7, -680876936), a = I(a, n, o, e, s[c + 1], 12, -389564586), e = I(e, a, n, o, s[c + 2], 17, 606105819), o = I(o, e, a, n, s[c + 3], 22, -1044525330);
              n = I(n, o, e, a, s[c + 4], 7, -176418897), a = I(a, n, o, e, s[c + 5], 12, 1200080426), e = I(e, a, n, o, s[c + 6], 17, -1473231341), o = I(o, e, a, n, s[c + 7], 22, -45705983), n = I(n, o, e, a, s[c + 8], 7, 1770035416), a = I(a, n, o, e, s[c + 9], 12, -1958414417), e = I(e, a, n, o, s[c + 10], 17, -42063), o = I(o, e, a, n, s[c + 11], 22, -1990404162), n = I(n, o, e, a, s[c + 12], 7, 1804603682), a = I(a, n, o, e, s[c + 13], 12, -40341101), e = I(e, a, n, o, s[c + 14], 17, -1502002290), n = _(n, o = I(o, e, a, n, s[c + 15], 22, 1236535329), e, a, s[c + 1], 5, -165796510), a = _(a, n, o, e, s[c + 6], 9, -1069501632), e = _(e, a, n, o, s[c + 11], 14, 643717713), o = _(o, e, a, n, s[c + 0], 20, -373897302), n = _(n, o, e, a, s[c + 5], 5, -701558691), a = _(a, n, o, e, s[c + 10], 9, 38016083), e = _(e, a, n, o, s[c + 15], 14, -660478335), o = _(o, e, a, n, s[c + 4], 20, -405537848), n = _(n, o, e, a, s[c + 9], 5, 568446438), a = _(a, n, o, e, s[c + 14], 9, -1019803690), e = _(e, a, n, o, s[c + 3], 14, -187363961), o = _(o, e, a, n, s[c + 8], 20, 1163531501), n = _(n, o, e, a, s[c + 13], 5, -1444681467), a = _(a, n, o, e, s[c + 2], 9, -51403784), e = _(e, a, n, o, s[c + 7], 14, 1735328473), n = y(n, o = _(o, e, a, n, s[c + 12], 20, -1926607734), e, a, s[c + 5], 4, -378558), a = y(a, n, o, e, s[c + 8], 11, -2022574463), e = y(e, a, n, o, s[c + 11], 16, 1839030562), o = y(o, e, a, n, s[c + 14], 23, -35309556), n = y(n, o, e, a, s[c + 1], 4, -1530992060), a = y(a, n, o, e, s[c + 4], 11, 1272893353), e = y(e, a, n, o, s[c + 7], 16, -155497632), o = y(o, e, a, n, s[c + 10], 23, -1094730640), n = y(n, o, e, a, s[c + 13], 4, 681279174), a = y(a, n, o, e, s[c + 0], 11, -358537222), e = y(e, a, n, o, s[c + 3], 16, -722521979), o = y(o, e, a, n, s[c + 6], 23, 76029189), n = y(n, o, e, a, s[c + 9], 4, -640364487), a = y(a, n, o, e, s[c + 12], 11, -421815835), e = y(e, a, n, o, s[c + 15], 16, 530742520), n = g(n, o = y(o, e, a, n, s[c + 2], 23, -995338651), e, a, s[c + 0], 6, -198630844), a = g(a, n, o, e, s[c + 7], 10, 1126891415), e = g(e, a, n, o, s[c + 14], 15, -1416354905), o = g(o, e, a, n, s[c + 5], 21, -57434055), n = g(n, o, e, a, s[c + 12], 6, 1700485571), a = g(a, n, o, e, s[c + 3], 10, -1894986606), e = g(e, a, n, o, s[c + 10], 15, -1051523), o = g(o, e, a, n, s[c + 1], 21, -2054922799), n = g(n, o, e, a, s[c + 8], 6, 1873313359), a = g(a, n, o, e, s[c + 15], 10, -30611744), e = g(e, a, n, o, s[c + 6], 15, -1560198380), o = g(o, e, a, n, s[c + 13], 21, 1309151649), n = g(n, o, e, a, s[c + 4], 6, -145523070), a = g(a, n, o, e, s[c + 11], 10, -1120210379), e = g(e, a, n, o, s[c + 2], 15, 718787259), o = g(o, e, a, n, s[c + 9], 21, -343485551), n = k(n, j), o = k(o, T), e = k(e, N), a = k(a, C);
            }
            return Array(n, o, e, a);
          }
          function l(s, f, n, o, e, a) {
            return k((f = k(k(f, s), k(o, a))) << e | f >>> 32 - e, n);
          }
          function I(s, f, n, o, e, a, c) {
            return l(f & n | ~f & o, s, f, e, a, c);
          }
          function _(s, f, n, o, e, a, c) {
            return l(f & o | n & ~o, s, f, e, a, c);
          }
          function y(s, f, n, o, e, a, c) {
            return l(f ^ n ^ o, s, f, e, a, c);
          }
          function g(s, f, n, o, e, a, c) {
            return l(n ^ (f | ~o), s, f, e, a, c);
          }
          function k(s, f) {
            var n = (65535 & s) + (65535 & f);
            return (s >> 16) + (f >> 16) + (n >> 16) << 16 | 65535 & n;
          }
          A.exports = function(s) {
            return v.hash(s, x, 16);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/md5.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 7: [function(d, A, h) {
        (function(L, M, B, D, P, b, U, O, F) {
          A.exports = function(v) {
            for (var x, l = new Array(v), I = 0; I < v; I++) (3 & I) == 0 && (x = 4294967296 * Math.random()), l[I] = x >>> ((3 & I) << 3) & 255;
            return l;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/rng.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 8: [function(d, A, h) {
        (function(L, M, B, D, P, b, U, O, F) {
          var v = d("./helpers");
          function x(_, y) {
            _[y >> 5] |= 128 << 24 - y % 32, _[15 + (y + 64 >> 9 << 4)] = y;
            for (var g, k, s, f = Array(80), n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, c = -1009589776, j = 0; j < _.length; j += 16) {
              for (var T = n, N = o, C = e, J = a, z = c, H = 0; H < 80; H++) {
                f[H] = H < 16 ? _[j + H] : I(f[H - 3] ^ f[H - 8] ^ f[H - 14] ^ f[H - 16], 1);
                var $ = l(l(I(n, 5), ($ = o, k = e, s = a, (g = H) < 20 ? $ & k | ~$ & s : !(g < 40) && g < 60 ? $ & k | $ & s | k & s : $ ^ k ^ s)), l(l(c, f[H]), (g = H) < 20 ? 1518500249 : g < 40 ? 1859775393 : g < 60 ? -1894007588 : -899497514)), c = a, a = e, e = I(o, 30), o = n, n = $;
              }
              n = l(n, T), o = l(o, N), e = l(e, C), a = l(a, J), c = l(c, z);
            }
            return Array(n, o, e, a, c);
          }
          function l(_, y) {
            var g = (65535 & _) + (65535 & y);
            return (_ >> 16) + (y >> 16) + (g >> 16) << 16 | 65535 & g;
          }
          function I(_, y) {
            return _ << y | _ >>> 32 - y;
          }
          A.exports = function(_) {
            return v.hash(_, x, 20, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 9: [function(d, A, h) {
        (function(L, M, B, D, P, b, U, O, F) {
          function v(y, g) {
            var k = (65535 & y) + (65535 & g);
            return (y >> 16) + (g >> 16) + (k >> 16) << 16 | 65535 & k;
          }
          function x(y, g) {
            var k, s = new Array(1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298), f = new Array(1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225), n = new Array(64);
            y[g >> 5] |= 128 << 24 - g % 32, y[15 + (g + 64 >> 9 << 4)] = g;
            for (var o, e, a = 0; a < y.length; a += 16) {
              for (var c = f[0], j = f[1], T = f[2], N = f[3], C = f[4], J = f[5], z = f[6], H = f[7], $ = 0; $ < 64; $++) n[$] = $ < 16 ? y[$ + a] : v(v(v((e = n[$ - 2], I(e, 17) ^ I(e, 19) ^ _(e, 10)), n[$ - 7]), (e = n[$ - 15], I(e, 7) ^ I(e, 18) ^ _(e, 3))), n[$ - 16]), k = v(v(v(v(H, I(e = C, 6) ^ I(e, 11) ^ I(e, 25)), C & J ^ ~C & z), s[$]), n[$]), o = v(I(o = c, 2) ^ I(o, 13) ^ I(o, 22), c & j ^ c & T ^ j & T), H = z, z = J, J = C, C = v(N, k), N = T, T = j, j = c, c = v(k, o);
              f[0] = v(c, f[0]), f[1] = v(j, f[1]), f[2] = v(T, f[2]), f[3] = v(N, f[3]), f[4] = v(C, f[4]), f[5] = v(J, f[5]), f[6] = v(z, f[6]), f[7] = v(H, f[7]);
            }
            return f;
          }
          var l = d("./helpers"), I = function(y, g) {
            return y >>> g | y << 32 - g;
          }, _ = function(y, g) {
            return y >>> g;
          };
          A.exports = function(y) {
            return l.hash(y, x, 32, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha256.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 10: [function(d, A, h) {
        (function(L, M, B, D, P, b, U, O, F) {
          h.read = function(v, x, l, I, a) {
            var y, g, k = 8 * a - I - 1, s = (1 << k) - 1, f = s >> 1, n = -7, o = l ? a - 1 : 0, e = l ? -1 : 1, a = v[x + o];
            for (o += e, y = a & (1 << -n) - 1, a >>= -n, n += k; 0 < n; y = 256 * y + v[x + o], o += e, n -= 8) ;
            for (g = y & (1 << -n) - 1, y >>= -n, n += I; 0 < n; g = 256 * g + v[x + o], o += e, n -= 8) ;
            if (y === 0) y = 1 - f;
            else {
              if (y === s) return g ? NaN : 1 / 0 * (a ? -1 : 1);
              g += Math.pow(2, I), y -= f;
            }
            return (a ? -1 : 1) * g * Math.pow(2, y - I);
          }, h.write = function(v, x, l, I, _, c) {
            var g, k, s = 8 * c - _ - 1, f = (1 << s) - 1, n = f >> 1, o = _ === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, e = I ? 0 : c - 1, a = I ? 1 : -1, c = x < 0 || x === 0 && 1 / x < 0 ? 1 : 0;
            for (x = Math.abs(x), isNaN(x) || x === 1 / 0 ? (k = isNaN(x) ? 1 : 0, g = f) : (g = Math.floor(Math.log(x) / Math.LN2), x * (I = Math.pow(2, -g)) < 1 && (g--, I *= 2), 2 <= (x += 1 <= g + n ? o / I : o * Math.pow(2, 1 - n)) * I && (g++, I /= 2), f <= g + n ? (k = 0, g = f) : 1 <= g + n ? (k = (x * I - 1) * Math.pow(2, _), g += n) : (k = x * Math.pow(2, n - 1) * Math.pow(2, _), g = 0)); 8 <= _; v[l + e] = 255 & k, e += a, k /= 256, _ -= 8) ;
            for (g = g << _ | k, s += _; 0 < s; v[l + e] = 255 & g, e += a, g /= 256, s -= 8) ;
            v[l + e - a] |= 128 * c;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/ieee754/index.js", "/node_modules/gulp-browserify/node_modules/ieee754");
      }, { buffer: 3, lYpoI2: 11 }], 11: [function(d, A, h) {
        (function(L, M, B, D, P, b, U, O, F) {
          var v, x, l;
          function I() {
          }
          (L = A.exports = {}).nextTick = (x = typeof window < "u" && window.setImmediate, l = typeof window < "u" && window.postMessage && window.addEventListener, x ? function(_) {
            return window.setImmediate(_);
          } : l ? (v = [], window.addEventListener("message", function(_) {
            var y = _.source;
            y !== window && y !== null || _.data !== "process-tick" || (_.stopPropagation(), 0 < v.length && v.shift()());
          }, !0), function(_) {
            v.push(_), window.postMessage("process-tick", "*");
          }) : function(_) {
            setTimeout(_, 0);
          }), L.title = "browser", L.browser = !0, L.env = {}, L.argv = [], L.on = I, L.addListener = I, L.once = I, L.off = I, L.removeListener = I, L.removeAllListeners = I, L.emit = I, L.binding = function(_) {
            throw new Error("process.binding is not supported");
          }, L.cwd = function() {
            return "/";
          }, L.chdir = function(_) {
            throw new Error("process.chdir is not supported");
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/process/browser.js", "/node_modules/gulp-browserify/node_modules/process");
      }, { buffer: 3, lYpoI2: 11 }] }, {}, [1])(1);
    });
  }(yt)), yt.exports;
}
var re = ne();
const oe = /* @__PURE__ */ ee(re), ie = `${tt}/library-changed`, se = `${tt}/setup`;
async function ae(u) {
  if (!(await dt()).host) return;
  const p = localStorage.getItem(jt.SPELL_LIST_METADATA_KEY), A = JSON.parse(p ?? "[]").map(
    (h) => [h, Yt(`$.${h}`, !0)]
  ).filter(
    (h) => h[1] != null
  ).map(
    ([h, L]) => [h, oe.sha1(L)]
  );
  V.broadcast.sendMessage(
    se,
    {
      type: "LOCAL_SPELLS_LIST",
      destination: u,
      localSpells: [],
      localSpellsList: A
    },
    { destination: "REMOTE" }
  );
}
Promise.resolve();
function ue(u) {
  return typeof u.loop == "boolean" && Number.isFinite(u.volume) && u.volume >= 0 && u.volume <= 1 && Number.isFinite(u.start) && u.start >= 0 && (u.end === null || Number.isFinite(u.end) && u.end > u.start);
}
function ce(u) {
  if (u.length > 1200) throw Error("The audio URL is too long.");
  const p = new URL(u);
  if (p.protocol !== "https:" || p.username || p.password) throw Error("Use a public HTTPS audio URL.");
  if (Pt(p)) {
    const d = Rt(p.href);
    if (!d) throw Error("Paste the Suno embed or song URL with its full song ID.");
    return d;
  }
  return (p.hostname === "www.dropbox.com" || p.hostname === "dropbox.com") && (p.searchParams.delete("dl"), p.searchParams.set("raw", "1")), p.href;
}
const Ct = "https://rin-okay.github.io/motif-audio/", le = [
  ["stillwater", "Stillwater", "music", "ambient", "loop, ambient, music", 8],
  ["lantern-lane", "Lantern Lane", "music", "town-themes", "loop, town, music", 12],
  ["iron-pulse", "Iron Pulse", "music", "combat", "loop, combat, music", 10],
  ["silver-bell", "Silver Bell", "effect", "combat", "bell, magic", 1.45],
  ["low-knock", "Low Knock", "effect", "others", "door, impact", 0.85],
  ["soft-sweep", "Soft Sweep", "effect", "others", "wind, motion", 1.15],
  ["lantern-mist", "Lantern Mist", "music", "ambient", "loop, ambient, bells", 12, Ct + "music/lantern-mist.mp3"],
  ["fireball-explosion", "Fireball Explosion", "effect", "combat", "fire, explosion, magic", 1.65, Ct + "sfx/fireball-explosion.mp3"]
], Dt = Object.fromEntries(le.map(([u, p, d, A, h, L, M]) => [
  u,
  { name: p, audio: { url: M ?? qt("audio/" + u + ".mp3"), category: d, folder: A, tags: h, duration: L, volume: 0.65, start: 0, end: null, loop: d === "music" } }
])), fe = Object.keys(Dt);
function Yt(u, p = !1) {
  if (u.startsWith("$.")) {
    const d = u.substring(2), A = localStorage.getItem(
      p ? `${tt}/spells/${d}` : `${tt}/spells/${V.room.id}/${d}`
    );
    return A == null ? void 0 : JSON.parse(A);
  }
  return Dt[u];
}
const vt = tt + "/audio-settings", at = "motif-configuration", $t = tt + "/settings/" + te.PLAYERS_CAN_CAST_SPELLS, It = jt.SPELL_LIST_METADATA_KEY, de = (u) => tt + "/spells/" + u, et = (u) => u !== null && typeof u == "object" && !Array.isArray(u), lt = (u) => typeof u == "boolean", it = (u) => typeof u == "string" && /^[\w-]{1,128}$/.test(u), wt = (u) => typeof u == "string" && u.trim().length > 0 && u.length <= 255, Mt = (u) => typeof u == "number" && Number.isFinite(u) && u >= 0 && u <= 1;
function Y(u, p) {
  if (!u) throw Error(p);
}
function Jt() {
  const u = JSON.parse(localStorage.getItem(It) ?? "[]");
  return Array.isArray(u) ? u.filter(it) : [];
}
async function pe(u, p) {
  Y((await dt()).host, "Only the current host can export Motif configuration.");
  let d = null;
  if (await V.scene.isReady()) {
    const [M, B] = await Promise.all([V.scene.getMetadata(), u ?? V.scene.items.getItems(st)]);
    d = {
      ...zt(M),
      playersCanCast: M[$t] === !0,
      listeners: Xt(B).map(({ tokenId: D, userId: P, name: b }) => ({ tokenId: D, userId: P, name: b }))
    };
  }
  const A = Object.fromEntries(Jt().flatMap((M) => {
    const B = Yt("$." + M, !0);
    return B ? [[M, B]] : [];
  })), { music: h = 0.7, effect: L = 0.85 } = p ?? JSON.parse(localStorage.getItem(vt) ?? "{}");
  return { type: at, version: 1, mix: { music: h, effect: L }, sounds: A, scene: d };
}
function Ht(u, p) {
  Y(et(u) && u.type === at && u.version === 1, "Choose a Motif configuration backup."), Y(et(u.mix) && Mt(u.mix.music) && Mt(u.mix.effect), "The backup has invalid mix levels."), Y(et(u.sounds) && Object.keys(u.sounds).length <= 50, "The backup has an invalid sound library.");
  const d = u.mix, A = {};
  for (const [b, U] of Object.entries(u.sounds)) {
    Y(/^[\w-]{1,80}$/.test(b) && !Object.hasOwn(Object.prototype, b) && et(U) && wt(U.name) && et(U.audio), "A sound definition is invalid.");
    const O = U.audio;
    Y(typeof O.url == "string" && (O.category === "music" || O.category === "effect") && typeof O.tags == "string" && O.tags.length <= 120 && (O.folder === void 0 || typeof O.folder == "string" && O.folder.length <= 80) && (O.duration === void 0 || Number.isFinite(O.duration) && Number(O.duration) > 0) && ue(O), "Invalid sound settings for " + U.name);
    const F = ce(O.url);
    Y(!Rt(F) || O.category === "music", "A Suno track must be in Music.");
    const { category: v, folder: x, duration: l, tags: I, volume: _, start: y, end: g, loop: k } = O;
    A[b] = { name: U.name, audio: { url: F, category: v, folder: x, duration: l, tags: I, volume: _, start: y, end: g, loop: k } };
  }
  if (u.scene === null) return { type: at, version: 1, mix: d, sounds: A, scene: null };
  const h = u.scene;
  Y(
    et(h) && lt(h.playersCanCast) && Array.isArray(h.triggers) && h.triggers.length <= 250 && Array.isArray(h.rules) && h.rules.length <= 250 && Array.isArray(h.listeners) && h.listeners.length <= 1e3,
    "The backup has invalid scene settings."
  );
  const L = /* @__PURE__ */ new Map(), M = /* @__PURE__ */ new Map();
  for (const b of h.triggers) {
    Y(et(b) && it(b.id) && wt(b.name), "Invalid trigger.");
    const U = b.id, O = b.name;
    if (b.kind === "proximity") {
      Y(_t(b), "Invalid proximity trigger.");
      const { sourceId: F } = b;
      M.set(U, b), L.set(U, { id: U, name: O, kind: "proximity", sourceId: F });
    } else
      Y((b.kind === "line" || b.kind === "region") && Array.isArray(b.points) && b.points.length <= 64 && b.points.every((F) => et(F) && Number.isFinite(F.x) && Number.isFinite(F.y)) && Zt(b.kind, b.points), "Invalid trigger geometry."), L.set(U, { id: U, name: O, kind: b.kind, points: b.points.map(({ x: F, y: v }) => ({ x: F, y: v })) });
  }
  Y(L.size === h.triggers.length, "The backup has duplicate trigger IDs.");
  const B = /* @__PURE__ */ new Map(), D = /* @__PURE__ */ new Set([...fe, ...p.concat(Object.keys(A)).map((b) => "$." + b)]);
  for (const b of h.rules) {
    Y(et(b) && it(b.id) && typeof b.triggerId == "string" && typeof b.soundId == "string" && D.has(b.soundId) && lt(b.loop) && lt(b.ripple) && (b.audience === "all" || b.audience === "token") && Array.isArray(b.stopTags) && b.stopTags.length <= 100 && b.stopTags.every((n) => typeof n == "string" && n.length <= 120), "An automation has invalid settings.");
    const U = L.get(b.triggerId);
    Y(U && ["none", ...Lt(U.kind)].includes(String(b.start)) && ["none", ...Lt(U.kind)].includes(String(b.stop)), "An automation references a missing trigger or event."), Y(b.proximity === void 0 || Gt(b.proximity), "Invalid proximity audio settings."), Y(b.loopEvery === void 0 || U.kind !== "line" && Vt(b.loopEvery), "Invalid repeat interval."), Y(b.rippleAtSource === void 0 || U.kind === "proximity" && lt(b.rippleAtSource), "Invalid source ripple setting."), Y(b.proximityBoundary === void 0 || U.kind === "proximity" && bt(b.proximityBoundary), "Invalid proximity rule boundary.");
    const { id: O, triggerId: F, soundId: v, start: x, stop: l, loop: I, audience: _, ripple: y, rippleAtSource: g, stopTags: k, proximity: s, loopEvery: f } = b;
    B.set(O, {
      id: O,
      triggerId: F,
      soundId: v,
      start: x,
      stop: l,
      loop: I,
      audience: _,
      ripple: y,
      stopTags: k,
      ...s && { proximity: {
        sourceId: s.sourceId,
        radius: s.radius,
        min: s.min,
        max: s.max,
        ...s.wallVolume !== void 0 ? { wallVolume: s.wallVolume } : { walls: s.walls },
        ...s.minDistance !== void 0 && { minDistance: s.minDistance },
        ...s.stereo !== void 0 && { stereo: s.stereo }
      } },
      ...f !== void 0 && { loopEvery: f },
      ...g !== void 0 && { rippleAtSource: g },
      ...U.kind === "proximity" && { proximityBoundary: Ut(b.proximityBoundary, M.get(F)) }
    });
  }
  Y(B.size === h.rules.length, "The backup has duplicate automation IDs.");
  const P = /* @__PURE__ */ new Map();
  for (const b of h.listeners) {
    Y(et(b) && it(b.tokenId) && it(b.userId) && wt(b.name), "A token listener is invalid.");
    const { tokenId: U, name: O, userId: F } = b;
    P.set(U, { tokenId: U, name: O, userId: F });
  }
  return Y(P.size === h.listeners.length, "The backup has duplicate token listeners."), { type: at, version: 1, mix: d, sounds: A, scene: {
    triggers: [...L.values()],
    rules: [...B.values()],
    listeners: [...P.values()],
    playersCanCast: h.playersCanCast
  } };
}
function ye(u) {
  return Ht({ type: at, version: 1, sounds: u, mix: { music: 0.7, effect: 0.85 }, scene: null }, []).sounds;
}
function he(u, p) {
  const d = /* @__PURE__ */ new Map(), A = [], h = /* @__PURE__ */ new Set(), L = new Map(p.map((B) => [B.id, B]));
  for (const B of u)
    L.has(B.tokenId) && (d.set(B.tokenId, B.userId), h.add(B.tokenId));
  const M = /* @__PURE__ */ new Map();
  for (const { name: B } of u) M.set(B, (M.get(B) ?? 0) + 1);
  for (const B of u) {
    if (L.has(B.tokenId) || M.get(B.name) !== 1) continue;
    const D = p.filter((P) => P.name === B.name);
    D.length === 1 && !d.has(D[0].id) && (d.set(D[0].id, B.userId), h.add(B.tokenId));
  }
  for (const B of u) h.has(B.tokenId) || A.push(B.name);
  return { matches: d, skipped: A };
}
function ge(u, p) {
  var L;
  const d = Jt(), A = Ht(u, d), h = [.../* @__PURE__ */ new Set([...d, ...Object.keys(A.sounds)])];
  return Y(h.length <= 50, "The combined library would exceed Motif’s 50 custom sounds."), { backup: A, ids: h, ...he(((L = A.scene) == null ? void 0 : L.listeners) ?? [], p) };
}
async function we(u, p = () => !0, d, A = ["sounds", "mix", "scene"]) {
  var O;
  const h = A.includes("sounds"), L = A.includes("mix");
  Y((await dt()).host, "Only the current host can import Motif configuration.");
  let M = !1;
  const B = V.scene.onReadyChange(() => {
    M = !0;
  }), D = /* @__PURE__ */ new Map(), P = {};
  let b = !1;
  function U(F, v) {
    D.set(F, localStorage.getItem(F)), localStorage.setItem(F, JSON.stringify(v));
  }
  try {
    const F = await V.scene.isReady(), v = F ? await V.scene.items.getItems(st) : [], { backup: x, ids: l, matches: I } = ge(u, v);
    if (d) {
      const y = await pe(v);
      Y(JSON.stringify(y) === JSON.stringify(d), "Motif data changed. Preview the backup again.");
    }
    Y(!x.scene || F, "Open a scene before importing this backup’s automations.");
    const _ = h ? { [It]: l } : {};
    if (A.includes("scene") && x.scene) {
      const { triggers: y, rules: g, playersCanCast: k } = x.scene;
      for (const s of y) _[Nt + s.id] = s;
      for (const s of g) _[Ot + s.id] = s;
      _[$t] = k;
    }
    if (F) {
      const y = await V.scene.getMetadata();
      for (const g of Object.keys(_)) P[g] = y[g];
    }
    if (Y((await dt()).host && !M && p(), "The scene or your GM access changed."), h) {
      for (const [y, g] of Object.entries(x.sounds)) U(de(y), g);
      U(It, l);
    }
    if (L && U(vt, x.mix), F && Object.keys(_).length && (await V.scene.setMetadata(_), b = !0, Y(!M && p(), "The scene changed during import."), A.includes("scene") && I.size && await V.scene.items.updateItems([...I.keys()], (y) => {
      Y(!M && p(), "The scene changed during import.");
      const g = new Set(y.filter(st).map((k) => k.id));
      Y([...I.keys()].every((k) => g.has(k)), "A Motif listener token disappeared.");
      for (const k of y) st(k) && (k.metadata[Ft] = { userId: I.get(k.id) });
    })), F && h)
      try {
        await ae("all");
      } catch (y) {
        console.warn(y);
      }
    return await Promise.allSettled([
      ...h ? [V.broadcast.sendMessage(ie, {}, { destination: "LOCAL" })] : [],
      ...L ? [V.broadcast.sendMessage(vt, {}, { destination: "LOCAL" })] : []
    ]), { mix: x.mix, unmatched: (((O = x.scene) == null ? void 0 : O.listeners.length) ?? 0) - I.size };
  } catch (F) {
    b && !M && await V.scene.setMetadata(P).catch(console.warn);
    for (const [v, x] of D)
      try {
        x === null ? localStorage.removeItem(v) : localStorage.setItem(v, x);
      } catch (l) {
        console.warn(l);
      }
    throw F;
  } finally {
    B();
  }
}
export {
  we as applyMotifConfiguration,
  ge as planMotifConfiguration,
  pe as snapshotMotifConfiguration,
  ye as validateHostedSounds
};

import W from "../obr.js";
const At = (f) => typeof f == "number" && Number.isFinite(f) && f >= 0 && f <= 100;
function Dt(f) {
  const h = f;
  return !!(h && typeof h.sourceId == "string" && h.sourceId.length > 0 && h.sourceId.length <= 128 && typeof h.radius == "number" && Number.isFinite(h.radius) && h.radius >= 0.1 && h.radius <= 1e3 && At(h.min) && At(h.max) && h.min <= h.max && typeof h.walls == "boolean");
}
function $t(f) {
  return typeof f == "number" && Number.isFinite(f) && f >= 1 && f <= 3600;
}
async function lt(f) {
  const [h, d, A, w, x] = await Promise.all([
    W.player.getId(),
    W.player.getRole(),
    W.player.getConnectionId(),
    W.party.getPlayers(),
    W.room.getMetadata()
  ]), j = [{ id: h, connectionId: A, role: d }, ...w.filter((T) => T.connectionId !== A)], C = x["chat.overhead.hosting.v1"], R = j.filter((T) => T.role === "GM").sort((T, U) => T.id.localeCompare(U.id) || T.connectionId.localeCompare(U.connectionId)), I = C ? C.ready && typeof C.expires == "number" && C.expires > Date.now() ? R.find((T) => T.id === C.host && T.connectionId === C.connection) : void 0 : R[0];
  return { host: (I == null ? void 0 : I.connectionId) === A, actor: j.find((T) => T.connectionId === A), self: A, gm: I };
}
const tt = "io.github.rin-okay.motif-v2", Jt = new URL("/owlbear-overhead-chat/motif/", window.location.origin).href, Ht = (f) => new URL(f, Jt).href, Ct = {
  SPELL_LIST_METADATA_KEY: `${tt}/spell-list`
}, Tt = tt + "/trigger/", Mt = tt + "/rule/", Ut = tt + "/audio-token";
function Kt(f) {
  const h = Object.entries(f).flatMap(([w, x]) => w.startsWith(Tt) && x ? [x] : []), d = new Set(h.map((w) => w.id)), A = Object.entries(f).flatMap(([w, x]) => w.startsWith(Mt) && x && d.has(x.triggerId) ? [x] : []);
  return { triggers: h, rules: A };
}
function st(f) {
  return f.layer === "CHARACTER" && f.type === "IMAGE";
}
function Gt(f) {
  return f.flatMap((h) => {
    const d = h.metadata[Ut];
    return st(h) && (d != null && d.userId) ? [{
      tokenId: h.id,
      userId: d.userId,
      name: h.name || "Character",
      position: h.position
    }] : [];
  });
}
function St(f) {
  return f === "region" ? ["enter", "exit"] : ["cross"];
}
const rt = 1e-7, pt = (f, h) => ({ x: f.x - h.x, y: f.y - h.y }), ct = (f, h) => f.x * h.y - f.y * h.x, Lt = (f, h) => Math.hypot(f.x - h.x, f.y - h.y) < rt;
function Wt(f, h, d, A) {
  const w = pt(h, f), x = pt(A, d), j = pt(d, f), C = ct(w, x);
  if (Math.abs(C) < rt) return;
  const R = ct(j, x) / C, I = ct(j, w) / C;
  if (R >= -rt && R <= 1 + rt && I >= -rt && I <= 1 + rt)
    return Math.max(0, Math.min(1, R));
}
function qt(f, h) {
  if (!h.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y))) return !1;
  if (f === "line") return h.length === 2 && !Lt(h[0], h[1]);
  if (h.length < 3 || h.length > 64 || h.some((d, A) => h.slice(A + 1).some((w) => Lt(d, w)))) return !1;
  for (let d = 0; d < h.length; d++)
    for (let A = d + 2; A < h.length; A++)
      if (!(d === 0 && A === h.length - 1) && Wt(h[d], h[(d + 1) % h.length], h[A], h[(A + 1) % h.length]) !== void 0)
        return !1;
  return Math.abs(h.reduce((d, A, w) => d + ct(A, h[(w + 1) % h.length]), 0)) > rt;
}
function jt(f) {
  return f.hostname === "suno.com" || f.hostname === "www.suno.com";
}
function Nt(f) {
  var A;
  let h;
  try {
    h = new URL(f);
  } catch {
    return;
  }
  if (h.protocol !== "https:" || h.username || h.password || h.port || !jt(h)) return;
  const d = (A = /^\/(?:embed|song)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(h.pathname)) == null ? void 0 : A[1];
  return d ? "https://suno.com/embed/" + d.toLowerCase() : void 0;
}
const zt = {
  PLAYERS_CAN_CAST_SPELLS: "players-cast-spells"
};
function Vt(f) {
  return f && f.__esModule && Object.prototype.hasOwnProperty.call(f, "default") ? f.default : f;
}
function ft(f) {
  throw new Error('Could not dynamically require "' + f + '". Please configure the dynamicRequireTargets or/and ignoreDynamicRequires option of @rollup/plugin-commonjs appropriately for this require call to work.');
}
var gt = { exports: {} }, xt;
function Xt() {
  return xt || (xt = 1, function(f, h) {
    (function(d) {
      f.exports = d();
    })(function() {
      return function d(A, w, x) {
        function j(I, T) {
          if (!w[I]) {
            if (!A[I]) {
              var U = typeof ft == "function" && ft;
              if (!T && U) return U(I, !0);
              if (C) return C(I, !0);
              throw new Error("Cannot find module '" + I + "'");
            }
            T = w[I] = { exports: {} }, A[I][0].call(T.exports, function(Y) {
              var P = A[I][1][Y];
              return j(P || Y);
            }, T, T.exports, d, A, w, x);
          }
          return w[I].exports;
        }
        for (var C = typeof ft == "function" && ft, R = 0; R < x.length; R++) j(x[R]);
        return j;
      }({ 1: [function(d, A, w) {
        (function(x, j, C, R, I, T, U, Y, P) {
          var b = d("crypto");
          function L(s, l) {
            l = _(s, l);
            var n;
            return (n = l.algorithm !== "passthrough" ? b.createHash(l.algorithm) : new k()).write === void 0 && (n.write = n.update, n.end = n.update), p(l, n).dispatch(s), n.update || n.end(""), n.digest ? n.digest(l.encoding === "buffer" ? void 0 : l.encoding) : (s = n.read(), l.encoding !== "buffer" ? s.toString(l.encoding) : s);
          }
          (w = A.exports = L).sha1 = function(s) {
            return L(s);
          }, w.keys = function(s) {
            return L(s, { excludeValues: !0, algorithm: "sha1", encoding: "hex" });
          }, w.MD5 = function(s) {
            return L(s, { algorithm: "md5", encoding: "hex" });
          }, w.keysMD5 = function(s) {
            return L(s, { algorithm: "md5", encoding: "hex", excludeValues: !0 });
          };
          var c = b.getHashes ? b.getHashes().slice() : ["sha1", "md5"], v = (c.push("passthrough"), ["buffer", "hex", "binary", "base64"]);
          function _(s, l) {
            var n = {};
            if (n.algorithm = (l = l || {}).algorithm || "sha1", n.encoding = l.encoding || "hex", n.excludeValues = !!l.excludeValues, n.algorithm = n.algorithm.toLowerCase(), n.encoding = n.encoding.toLowerCase(), n.ignoreUnknown = l.ignoreUnknown === !0, n.respectType = l.respectType !== !1, n.respectFunctionNames = l.respectFunctionNames !== !1, n.respectFunctionProperties = l.respectFunctionProperties !== !1, n.unorderedArrays = l.unorderedArrays === !0, n.unorderedSets = l.unorderedSets !== !1, n.unorderedObjects = l.unorderedObjects !== !1, n.replacer = l.replacer || void 0, n.excludeKeys = l.excludeKeys || void 0, s === void 0) throw new Error("Object argument required.");
            for (var o = 0; o < c.length; ++o) c[o].toLowerCase() === n.algorithm.toLowerCase() && (n.algorithm = c[o]);
            if (c.indexOf(n.algorithm) === -1) throw new Error('Algorithm "' + n.algorithm + '"  not supported. supported values: ' + c.join(", "));
            if (v.indexOf(n.encoding) === -1 && n.algorithm !== "passthrough") throw new Error('Encoding "' + n.encoding + '"  not supported. supported values: ' + v.join(", "));
            return n;
          }
          function m(s) {
            if (typeof s == "function") return /^function\s+\w*\s*\(\s*\)\s*{\s+\[native code\]\s+}$/i.exec(Function.prototype.toString.call(s)) != null;
          }
          function p(s, l, n) {
            n = n || [];
            function o(e) {
              return l.update ? l.update(e, "utf8") : l.write(e, "utf8");
            }
            return { dispatch: function(e) {
              return this["_" + ((e = s.replacer ? s.replacer(e) : e) === null ? "null" : typeof e)](e);
            }, _object: function(e) {
              var a, u = Object.prototype.toString.call(e), N = /\[object (.*)\]/i.exec(u);
              if (N = (N = N ? N[1] : "unknown:[" + u + "]").toLowerCase(), 0 <= (u = n.indexOf(e))) return this.dispatch("[CIRCULAR:" + u + "]");
              if (n.push(e), C !== void 0 && C.isBuffer && C.isBuffer(e)) return o("buffer:"), o(e);
              if (N === "object" || N === "function" || N === "asyncfunction") return u = Object.keys(e), s.unorderedObjects && (u = u.sort()), s.respectType === !1 || m(e) || u.splice(0, 0, "prototype", "__proto__", "constructor"), s.excludeKeys && (u = u.filter(function(M) {
                return !s.excludeKeys(M);
              })), o("object:" + u.length + ":"), a = this, u.forEach(function(M) {
                a.dispatch(M), o(":"), s.excludeValues || a.dispatch(e[M]), o(",");
              });
              if (!this["_" + N]) {
                if (s.ignoreUnknown) return o("[" + N + "]");
                throw new Error('Unknown object type "' + N + '"');
              }
              this["_" + N](e);
            }, _array: function(e, M) {
              M = M !== void 0 ? M : s.unorderedArrays !== !1;
              var u = this;
              if (o("array:" + e.length + ":"), !M || e.length <= 1) return e.forEach(function(O) {
                return u.dispatch(O);
              });
              var N = [], M = e.map(function(O) {
                var B = new k(), J = n.slice();
                return p(s, B, J).dispatch(O), N = N.concat(J.slice(n.length)), B.read().toString();
              });
              return n = n.concat(N), M.sort(), this._array(M, !1);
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
              o("fn:"), m(e) ? this.dispatch("[native]") : this.dispatch(e.toString()), s.respectFunctionNames !== !1 && this.dispatch("function-name:" + String(e.name)), s.respectFunctionProperties && this._object(e);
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
          w.writeToStream = function(s, l, n) {
            return n === void 0 && (n = l, l = {}), p(l = _(s, l), n).dispatch(s);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/fake_9a5aa49d.js", "/");
      }, { buffer: 3, crypto: 5, lYpoI2: 11 }], 2: [function(d, A, w) {
        (function(x, j, C, R, I, T, U, Y, P) {
          (function(b) {
            var L = typeof Uint8Array < "u" ? Uint8Array : Array, c = 43, v = 47, _ = 48, m = 97, p = 65, k = 45, s = 95;
            function l(n) {
              return n = n.charCodeAt(0), n === c || n === k ? 62 : n === v || n === s ? 63 : n < _ ? -1 : n < _ + 10 ? n - _ + 26 + 26 : n < p + 26 ? n - p : n < m + 26 ? n - m + 26 : void 0;
            }
            b.toByteArray = function(n) {
              var o, e;
              if (0 < n.length % 4) throw new Error("Invalid string. Length must be a multiple of 4");
              var a = n.length, a = n.charAt(a - 2) === "=" ? 2 : n.charAt(a - 1) === "=" ? 1 : 0, u = new L(3 * n.length / 4 - a), N = 0 < a ? n.length - 4 : n.length, M = 0;
              function O(B) {
                u[M++] = B;
              }
              for (o = 0; o < N; o += 4, 0) O((16711680 & (e = l(n.charAt(o)) << 18 | l(n.charAt(o + 1)) << 12 | l(n.charAt(o + 2)) << 6 | l(n.charAt(o + 3)))) >> 16), O((65280 & e) >> 8), O(255 & e);
              return a == 2 ? O(255 & (e = l(n.charAt(o)) << 2 | l(n.charAt(o + 1)) >> 4)) : a == 1 && (O((e = l(n.charAt(o)) << 10 | l(n.charAt(o + 1)) << 4 | l(n.charAt(o + 2)) >> 2) >> 8 & 255), O(255 & e)), u;
            }, b.fromByteArray = function(n) {
              var o, e, a, u, N = n.length % 3, M = "";
              function O(B) {
                return "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".charAt(B);
              }
              for (o = 0, a = n.length - N; o < a; o += 3) e = (n[o] << 16) + (n[o + 1] << 8) + n[o + 2], M += O((u = e) >> 18 & 63) + O(u >> 12 & 63) + O(u >> 6 & 63) + O(63 & u);
              switch (N) {
                case 1:
                  M = (M += O((e = n[n.length - 1]) >> 2)) + O(e << 4 & 63) + "==";
                  break;
                case 2:
                  M = (M = (M += O((e = (n[n.length - 2] << 8) + n[n.length - 1]) >> 10)) + O(e >> 4 & 63)) + O(e << 2 & 63) + "=";
              }
              return M;
            };
          })(w === void 0 ? this.base64js = {} : w);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/base64-js/lib/b64.js", "/node_modules/gulp-browserify/node_modules/base64-js/lib");
      }, { buffer: 3, lYpoI2: 11 }], 3: [function(d, A, w) {
        (function(x, j, c, R, I, T, U, Y, P) {
          var b = d("base64-js"), L = d("ieee754");
          function c(t, r, i) {
            if (!(this instanceof c)) return new c(t, r, i);
            var y, g, S, F, K = typeof t;
            if (r === "base64" && K == "string") for (t = (F = t).trim ? F.trim() : F.replace(/^\s+|\s+$/g, ""); t.length % 4 != 0; ) t += "=";
            if (K == "number") y = V(t);
            else if (K == "string") y = c.byteLength(t, r);
            else {
              if (K != "object") throw new Error("First argument needs to be a number, array or string.");
              y = V(t.length);
            }
            if (c._useTypedArrays ? g = c._augment(new Uint8Array(y)) : ((g = this).length = y, g._isBuffer = !0), c._useTypedArrays && typeof t.byteLength == "number") g._set(t);
            else if (H(F = t) || c.isBuffer(F) || F && typeof F == "object" && typeof F.length == "number") for (S = 0; S < y; S++) c.isBuffer(t) ? g[S] = t.readUInt8(S) : g[S] = t[S];
            else if (K == "string") g.write(t, 0, r);
            else if (K == "number" && !c._useTypedArrays && !i) for (S = 0; S < y; S++) g[S] = 0;
            return g;
          }
          function v(t, r, i, y) {
            return c._charsWritten = ut(function(g) {
              for (var S = [], F = 0; F < g.length; F++) S.push(255 & g.charCodeAt(F));
              return S;
            }(r), t, i, y);
          }
          function _(t, r, i, y) {
            return c._charsWritten = ut(function(g) {
              for (var S, F, K = [], q = 0; q < g.length; q++) F = g.charCodeAt(q), S = F >> 8, F = F % 256, K.push(F), K.push(S);
              return K;
            }(r), t, i, y);
          }
          function m(t, r, i) {
            var y = "";
            i = Math.min(t.length, i);
            for (var g = r; g < i; g++) y += String.fromCharCode(t[g]);
            return y;
          }
          function p(t, r, i, S) {
            S || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length"));
            var g, S = t.length;
            if (!(S <= r)) return i ? (g = t[r], r + 1 < S && (g |= t[r + 1] << 8)) : (g = t[r] << 8, r + 1 < S && (g |= t[r + 1])), g;
          }
          function k(t, r, i, S) {
            S || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length"));
            var g, S = t.length;
            if (!(S <= r)) return i ? (r + 2 < S && (g = t[r + 2] << 16), r + 1 < S && (g |= t[r + 1] << 8), g |= t[r], r + 3 < S && (g += t[r + 3] << 24 >>> 0)) : (r + 1 < S && (g = t[r + 1] << 16), r + 2 < S && (g |= t[r + 2] << 8), r + 3 < S && (g |= t[r + 3]), g += t[r] << 24 >>> 0), g;
          }
          function s(t, r, i, y) {
            if (y || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return y = p(t, r, i, !0), 32768 & y ? -1 * (65535 - y + 1) : y;
          }
          function l(t, r, i, y) {
            if (y || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return y = k(t, r, i, !0), 2147483648 & y ? -1 * (4294967295 - y + 1) : y;
          }
          function n(t, r, i, y) {
            return y || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 3 < t.length, "Trying to read beyond buffer length")), L.read(t, r, i, 23, 4);
          }
          function o(t, r, i, y) {
            return y || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 7 < t.length, "Trying to read beyond buffer length")), L.read(t, r, i, 52, 8);
          }
          function e(t, r, i, y, g) {
            if (g || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "trying to write beyond buffer length"), dt(r, 65535)), g = t.length, !(g <= i)) for (var S = 0, F = Math.min(g - i, 2); S < F; S++) t[i + S] = (r & 255 << 8 * (y ? S : 1 - S)) >>> 8 * (y ? S : 1 - S);
          }
          function a(t, r, i, y, g) {
            if (g || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "trying to write beyond buffer length"), dt(r, 4294967295)), g = t.length, !(g <= i)) for (var S = 0, F = Math.min(g - i, 4); S < F; S++) t[i + S] = r >>> 8 * (y ? S : 3 - S) & 255;
          }
          function u(t, r, i, y, g) {
            g || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "Trying to write beyond buffer length"), ht(r, 32767, -32768)), t.length <= i || e(t, 0 <= r ? r : 65535 + r + 1, i, y, g);
          }
          function N(t, r, i, y, g) {
            g || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), ht(r, 2147483647, -2147483648)), t.length <= i || a(t, 0 <= r ? r : 4294967295 + r + 1, i, y, g);
          }
          function M(t, r, i, y, g) {
            g || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), _t(r, 34028234663852886e22, -34028234663852886e22)), t.length <= i || L.write(t, r, i, y, 23, 4);
          }
          function O(t, r, i, y, g) {
            g || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 7 < t.length, "Trying to write beyond buffer length"), _t(r, 17976931348623157e292, -17976931348623157e292)), t.length <= i || L.write(t, r, i, y, 52, 8);
          }
          w.Buffer = c, w.SlowBuffer = c, w.INSPECT_MAX_BYTES = 50, c.poolSize = 8192, c._useTypedArrays = function() {
            try {
              var t = new ArrayBuffer(0), r = new Uint8Array(t);
              return r.foo = function() {
                return 42;
              }, r.foo() === 42 && typeof r.subarray == "function";
            } catch {
              return !1;
            }
          }(), c.isEncoding = function(t) {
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
          }, c.isBuffer = function(t) {
            return !(t == null || !t._isBuffer);
          }, c.byteLength = function(t, r) {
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
                i = vt(t).length;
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
          }, c.concat = function(t, r) {
            if (E(H(t), `Usage: Buffer.concat(list, [totalLength])
list should be an Array.`), t.length === 0) return new c(0);
            if (t.length === 1) return t[0];
            if (typeof r != "number") for (g = r = 0; g < t.length; g++) r += t[g].length;
            for (var i = new c(r), y = 0, g = 0; g < t.length; g++) {
              var S = t[g];
              S.copy(i, y), y += S.length;
            }
            return i;
          }, c.prototype.write = function(t, r, i, y) {
            isFinite(r) ? isFinite(i) || (y = i, i = void 0) : (q = y, y = r, r = i, i = q), r = Number(r) || 0;
            var g, S, F, K, q = this.length - r;
            switch ((!i || q < (i = Number(i))) && (i = q), y = String(y || "utf8").toLowerCase()) {
              case "hex":
                g = function(Z, X, Q, z) {
                  Q = Number(Q) || 0;
                  var G = Z.length - Q;
                  (!z || G < (z = Number(z))) && (z = G), E((G = X.length) % 2 == 0, "Invalid hex string"), G / 2 < z && (z = G / 2);
                  for (var ot = 0; ot < z; ot++) {
                    var Et = parseInt(X.substr(2 * ot, 2), 16);
                    E(!isNaN(Et), "Invalid hex string"), Z[Q + ot] = Et;
                  }
                  return c._charsWritten = 2 * ot, ot;
                }(this, t, r, i);
                break;
              case "utf8":
              case "utf-8":
                S = this, F = r, K = i, g = c._charsWritten = ut(nt(t), S, F, K);
                break;
              case "ascii":
              case "binary":
                g = v(this, t, r, i);
                break;
              case "base64":
                S = this, F = r, K = i, g = c._charsWritten = ut(vt(t), S, F, K);
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                g = _(this, t, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return g;
          }, c.prototype.toString = function(t, r, i) {
            var y, g, S, F, K = this;
            if (t = String(t || "utf8").toLowerCase(), r = Number(r) || 0, (i = i !== void 0 ? Number(i) : K.length) === r) return "";
            switch (t) {
              case "hex":
                y = function(q, Z, X) {
                  var Q = q.length;
                  (!Z || Z < 0) && (Z = 0), (!X || X < 0 || Q < X) && (X = Q);
                  for (var z = "", G = Z; G < X; G++) z += D(q[G]);
                  return z;
                }(K, r, i);
                break;
              case "utf8":
              case "utf-8":
                y = function(q, Z, X) {
                  var Q = "", z = "";
                  X = Math.min(q.length, X);
                  for (var G = Z; G < X; G++) q[G] <= 127 ? (Q += It(z) + String.fromCharCode(q[G]), z = "") : z += "%" + q[G].toString(16);
                  return Q + It(z);
                }(K, r, i);
                break;
              case "ascii":
              case "binary":
                y = m(K, r, i);
                break;
              case "base64":
                g = K, F = i, y = (S = r) === 0 && F === g.length ? b.fromByteArray(g) : b.fromByteArray(g.slice(S, F));
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                y = function(q, Z, X) {
                  for (var Q = q.slice(Z, X), z = "", G = 0; G < Q.length; G += 2) z += String.fromCharCode(Q[G] + 256 * Q[G + 1]);
                  return z;
                }(K, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return y;
          }, c.prototype.toJSON = function() {
            return { type: "Buffer", data: Array.prototype.slice.call(this._arr || this, 0) };
          }, c.prototype.copy = function(t, r, i, y) {
            if (r = r || 0, (y = y || y === 0 ? y : this.length) !== (i = i || 0) && t.length !== 0 && this.length !== 0) {
              E(i <= y, "sourceEnd < sourceStart"), E(0 <= r && r < t.length, "targetStart out of bounds"), E(0 <= i && i < this.length, "sourceStart out of bounds"), E(0 <= y && y <= this.length, "sourceEnd out of bounds"), y > this.length && (y = this.length);
              var g = (y = t.length - r < y - i ? t.length - r + i : y) - i;
              if (g < 100 || !c._useTypedArrays) for (var S = 0; S < g; S++) t[S + r] = this[S + i];
              else t._set(this.subarray(i, i + g), r);
            }
          }, c.prototype.slice = function(t, r) {
            var i = this.length;
            if (t = J(t, i, 0), r = J(r, i, i), c._useTypedArrays) return c._augment(this.subarray(t, r));
            for (var y = r - t, g = new c(y, void 0, !0), S = 0; S < y; S++) g[S] = this[S + t];
            return g;
          }, c.prototype.get = function(t) {
            return console.log(".get() is deprecated. Access using array indexes instead."), this.readUInt8(t);
          }, c.prototype.set = function(t, r) {
            return console.log(".set() is deprecated. Access using array indexes instead."), this.writeUInt8(t, r);
          }, c.prototype.readUInt8 = function(t, r) {
            if (r || (E(t != null, "missing offset"), E(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return this[t];
          }, c.prototype.readUInt16LE = function(t, r) {
            return p(this, t, !0, r);
          }, c.prototype.readUInt16BE = function(t, r) {
            return p(this, t, !1, r);
          }, c.prototype.readUInt32LE = function(t, r) {
            return k(this, t, !0, r);
          }, c.prototype.readUInt32BE = function(t, r) {
            return k(this, t, !1, r);
          }, c.prototype.readInt8 = function(t, r) {
            if (r || (E(t != null, "missing offset"), E(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return 128 & this[t] ? -1 * (255 - this[t] + 1) : this[t];
          }, c.prototype.readInt16LE = function(t, r) {
            return s(this, t, !0, r);
          }, c.prototype.readInt16BE = function(t, r) {
            return s(this, t, !1, r);
          }, c.prototype.readInt32LE = function(t, r) {
            return l(this, t, !0, r);
          }, c.prototype.readInt32BE = function(t, r) {
            return l(this, t, !1, r);
          }, c.prototype.readFloatLE = function(t, r) {
            return n(this, t, !0, r);
          }, c.prototype.readFloatBE = function(t, r) {
            return n(this, t, !1, r);
          }, c.prototype.readDoubleLE = function(t, r) {
            return o(this, t, !0, r);
          }, c.prototype.readDoubleBE = function(t, r) {
            return o(this, t, !1, r);
          }, c.prototype.writeUInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "trying to write beyond buffer length"), dt(t, 255)), r >= this.length || (this[r] = t);
          }, c.prototype.writeUInt16LE = function(t, r, i) {
            e(this, t, r, !0, i);
          }, c.prototype.writeUInt16BE = function(t, r, i) {
            e(this, t, r, !1, i);
          }, c.prototype.writeUInt32LE = function(t, r, i) {
            a(this, t, r, !0, i);
          }, c.prototype.writeUInt32BE = function(t, r, i) {
            a(this, t, r, !1, i);
          }, c.prototype.writeInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "Trying to write beyond buffer length"), ht(t, 127, -128)), r >= this.length || (0 <= t ? this.writeUInt8(t, r, i) : this.writeUInt8(255 + t + 1, r, i));
          }, c.prototype.writeInt16LE = function(t, r, i) {
            u(this, t, r, !0, i);
          }, c.prototype.writeInt16BE = function(t, r, i) {
            u(this, t, r, !1, i);
          }, c.prototype.writeInt32LE = function(t, r, i) {
            N(this, t, r, !0, i);
          }, c.prototype.writeInt32BE = function(t, r, i) {
            N(this, t, r, !1, i);
          }, c.prototype.writeFloatLE = function(t, r, i) {
            M(this, t, r, !0, i);
          }, c.prototype.writeFloatBE = function(t, r, i) {
            M(this, t, r, !1, i);
          }, c.prototype.writeDoubleLE = function(t, r, i) {
            O(this, t, r, !0, i);
          }, c.prototype.writeDoubleBE = function(t, r, i) {
            O(this, t, r, !1, i);
          }, c.prototype.fill = function(t, r, i) {
            if (r = r || 0, i = i || this.length, E(typeof (t = typeof (t = t || 0) == "string" ? t.charCodeAt(0) : t) == "number" && !isNaN(t), "value is not a number"), E(r <= i, "end < start"), i !== r && this.length !== 0) {
              E(0 <= r && r < this.length, "start out of bounds"), E(0 <= i && i <= this.length, "end out of bounds");
              for (var y = r; y < i; y++) this[y] = t;
            }
          }, c.prototype.inspect = function() {
            for (var t = [], r = this.length, i = 0; i < r; i++) if (t[i] = D(this[i]), i === w.INSPECT_MAX_BYTES) {
              t[i + 1] = "...";
              break;
            }
            return "<Buffer " + t.join(" ") + ">";
          }, c.prototype.toArrayBuffer = function() {
            if (typeof Uint8Array > "u") throw new Error("Buffer.toArrayBuffer not supported in this browser");
            if (c._useTypedArrays) return new c(this).buffer;
            for (var t = new Uint8Array(this.length), r = 0, i = t.length; r < i; r += 1) t[r] = this[r];
            return t.buffer;
          };
          var B = c.prototype;
          function J(t, r, i) {
            return typeof t != "number" ? i : r <= (t = ~~t) ? r : 0 <= t || 0 <= (t += r) ? t : 0;
          }
          function V(t) {
            return (t = ~~Math.ceil(+t)) < 0 ? 0 : t;
          }
          function H(t) {
            return (Array.isArray || function(r) {
              return Object.prototype.toString.call(r) === "[object Array]";
            })(t);
          }
          function D(t) {
            return t < 16 ? "0" + t.toString(16) : t.toString(16);
          }
          function nt(t) {
            for (var r = [], i = 0; i < t.length; i++) {
              var y = t.charCodeAt(i);
              if (y <= 127) r.push(t.charCodeAt(i));
              else for (var g = i, S = (55296 <= y && y <= 57343 && i++, encodeURIComponent(t.slice(g, i + 1)).substr(1).split("%")), F = 0; F < S.length; F++) r.push(parseInt(S[F], 16));
            }
            return r;
          }
          function vt(t) {
            return b.toByteArray(t);
          }
          function ut(t, r, i, y) {
            for (var g = 0; g < y && !(g + i >= r.length || g >= t.length); g++) r[g + i] = t[g];
            return g;
          }
          function It(t) {
            try {
              return decodeURIComponent(t);
            } catch {
              return "�";
            }
          }
          function dt(t, r) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(0 <= t, "specified a negative value for writing an unsigned value"), E(t <= r, "value is larger than maximum value for type"), E(Math.floor(t) === t, "value has a fractional component");
          }
          function ht(t, r, i) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(t <= r, "value larger than maximum allowed value"), E(i <= t, "value smaller than minimum allowed value"), E(Math.floor(t) === t, "value has a fractional component");
          }
          function _t(t, r, i) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(t <= r, "value larger than maximum allowed value"), E(i <= t, "value smaller than minimum allowed value");
          }
          function E(t, r) {
            if (!t) throw new Error(r || "Failed assertion");
          }
          c._augment = function(t) {
            return t._isBuffer = !0, t._get = t.get, t._set = t.set, t.get = B.get, t.set = B.set, t.write = B.write, t.toString = B.toString, t.toLocaleString = B.toString, t.toJSON = B.toJSON, t.copy = B.copy, t.slice = B.slice, t.readUInt8 = B.readUInt8, t.readUInt16LE = B.readUInt16LE, t.readUInt16BE = B.readUInt16BE, t.readUInt32LE = B.readUInt32LE, t.readUInt32BE = B.readUInt32BE, t.readInt8 = B.readInt8, t.readInt16LE = B.readInt16LE, t.readInt16BE = B.readInt16BE, t.readInt32LE = B.readInt32LE, t.readInt32BE = B.readInt32BE, t.readFloatLE = B.readFloatLE, t.readFloatBE = B.readFloatBE, t.readDoubleLE = B.readDoubleLE, t.readDoubleBE = B.readDoubleBE, t.writeUInt8 = B.writeUInt8, t.writeUInt16LE = B.writeUInt16LE, t.writeUInt16BE = B.writeUInt16BE, t.writeUInt32LE = B.writeUInt32LE, t.writeUInt32BE = B.writeUInt32BE, t.writeInt8 = B.writeInt8, t.writeInt16LE = B.writeInt16LE, t.writeInt16BE = B.writeInt16BE, t.writeInt32LE = B.writeInt32LE, t.writeInt32BE = B.writeInt32BE, t.writeFloatLE = B.writeFloatLE, t.writeFloatBE = B.writeFloatBE, t.writeDoubleLE = B.writeDoubleLE, t.writeDoubleBE = B.writeDoubleBE, t.fill = B.fill, t.inspect = B.inspect, t.toArrayBuffer = B.toArrayBuffer, t;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/buffer/index.js", "/node_modules/gulp-browserify/node_modules/buffer");
      }, { "base64-js": 2, buffer: 3, ieee754: 10, lYpoI2: 11 }], 4: [function(d, A, w) {
        (function(x, j, b, R, I, T, U, Y, P) {
          var b = d("buffer").Buffer, L = 4, c = new b(L);
          c.fill(0), A.exports = { hash: function(v, _, m, p) {
            for (var k = _(function(e, a) {
              e.length % L != 0 && (u = e.length + (L - e.length % L), e = b.concat([e, c], u));
              for (var u, N = [], M = a ? e.readInt32BE : e.readInt32LE, O = 0; O < e.length; O += L) N.push(M.call(e, O));
              return N;
            }(v = b.isBuffer(v) ? v : new b(v), p), 8 * v.length), _ = p, s = new b(m), l = _ ? s.writeInt32BE : s.writeInt32LE, n = 0; n < k.length; n++) l.call(s, k[n], 4 * n, !0);
            return s;
          } };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/helpers.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 5: [function(d, A, w) {
        (function(x, j, b, R, I, T, U, Y, P) {
          var b = d("buffer").Buffer, L = d("./sha"), c = d("./sha256"), v = d("./rng"), _ = { sha1: L, sha256: c, md5: d("./md5") }, m = 64, p = new b(m);
          function k(e, a) {
            var u = _[e = e || "sha1"], N = [];
            return u || s("algorithm:", e, "is not yet supported"), { update: function(M) {
              return b.isBuffer(M) || (M = new b(M)), N.push(M), M.length, this;
            }, digest: function(M) {
              var O = b.concat(N), O = a ? function(B, J, V) {
                b.isBuffer(J) || (J = new b(J)), b.isBuffer(V) || (V = new b(V)), J.length > m ? J = B(J) : J.length < m && (J = b.concat([J, p], m));
                for (var H = new b(m), D = new b(m), nt = 0; nt < m; nt++) H[nt] = 54 ^ J[nt], D[nt] = 92 ^ J[nt];
                return V = B(b.concat([H, V])), B(b.concat([D, V]));
              }(u, a, O) : u(O);
              return N = null, M ? O.toString(M) : O;
            } };
          }
          function s() {
            var e = [].slice.call(arguments).join(" ");
            throw new Error([e, "we accept pull requests", "http://github.com/dominictarr/crypto-browserify"].join(`
`));
          }
          p.fill(0), w.createHash = function(e) {
            return k(e);
          }, w.createHmac = k, w.randomBytes = function(e, a) {
            if (!a || !a.call) return new b(v(e));
            try {
              a.call(this, void 0, new b(v(e)));
            } catch (u) {
              a(u);
            }
          };
          var l, n = ["createCredentials", "createCipher", "createCipheriv", "createDecipher", "createDecipheriv", "createSign", "createVerify", "createDiffieHellman", "pbkdf2"], o = function(e) {
            w[e] = function() {
              s("sorry,", e, "is not implemented yet");
            };
          };
          for (l in n) o(n[l]);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/index.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./md5": 6, "./rng": 7, "./sha": 8, "./sha256": 9, buffer: 3, lYpoI2: 11 }], 6: [function(d, A, w) {
        (function(x, j, C, R, I, T, U, Y, P) {
          var b = d("./helpers");
          function L(s, l) {
            s[l >> 5] |= 128 << l % 32, s[14 + (l + 64 >>> 9 << 4)] = l;
            for (var n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, u = 0; u < s.length; u += 16) {
              var N = n, M = o, O = e, B = a, n = v(n, o, e, a, s[u + 0], 7, -680876936), a = v(a, n, o, e, s[u + 1], 12, -389564586), e = v(e, a, n, o, s[u + 2], 17, 606105819), o = v(o, e, a, n, s[u + 3], 22, -1044525330);
              n = v(n, o, e, a, s[u + 4], 7, -176418897), a = v(a, n, o, e, s[u + 5], 12, 1200080426), e = v(e, a, n, o, s[u + 6], 17, -1473231341), o = v(o, e, a, n, s[u + 7], 22, -45705983), n = v(n, o, e, a, s[u + 8], 7, 1770035416), a = v(a, n, o, e, s[u + 9], 12, -1958414417), e = v(e, a, n, o, s[u + 10], 17, -42063), o = v(o, e, a, n, s[u + 11], 22, -1990404162), n = v(n, o, e, a, s[u + 12], 7, 1804603682), a = v(a, n, o, e, s[u + 13], 12, -40341101), e = v(e, a, n, o, s[u + 14], 17, -1502002290), n = _(n, o = v(o, e, a, n, s[u + 15], 22, 1236535329), e, a, s[u + 1], 5, -165796510), a = _(a, n, o, e, s[u + 6], 9, -1069501632), e = _(e, a, n, o, s[u + 11], 14, 643717713), o = _(o, e, a, n, s[u + 0], 20, -373897302), n = _(n, o, e, a, s[u + 5], 5, -701558691), a = _(a, n, o, e, s[u + 10], 9, 38016083), e = _(e, a, n, o, s[u + 15], 14, -660478335), o = _(o, e, a, n, s[u + 4], 20, -405537848), n = _(n, o, e, a, s[u + 9], 5, 568446438), a = _(a, n, o, e, s[u + 14], 9, -1019803690), e = _(e, a, n, o, s[u + 3], 14, -187363961), o = _(o, e, a, n, s[u + 8], 20, 1163531501), n = _(n, o, e, a, s[u + 13], 5, -1444681467), a = _(a, n, o, e, s[u + 2], 9, -51403784), e = _(e, a, n, o, s[u + 7], 14, 1735328473), n = m(n, o = _(o, e, a, n, s[u + 12], 20, -1926607734), e, a, s[u + 5], 4, -378558), a = m(a, n, o, e, s[u + 8], 11, -2022574463), e = m(e, a, n, o, s[u + 11], 16, 1839030562), o = m(o, e, a, n, s[u + 14], 23, -35309556), n = m(n, o, e, a, s[u + 1], 4, -1530992060), a = m(a, n, o, e, s[u + 4], 11, 1272893353), e = m(e, a, n, o, s[u + 7], 16, -155497632), o = m(o, e, a, n, s[u + 10], 23, -1094730640), n = m(n, o, e, a, s[u + 13], 4, 681279174), a = m(a, n, o, e, s[u + 0], 11, -358537222), e = m(e, a, n, o, s[u + 3], 16, -722521979), o = m(o, e, a, n, s[u + 6], 23, 76029189), n = m(n, o, e, a, s[u + 9], 4, -640364487), a = m(a, n, o, e, s[u + 12], 11, -421815835), e = m(e, a, n, o, s[u + 15], 16, 530742520), n = p(n, o = m(o, e, a, n, s[u + 2], 23, -995338651), e, a, s[u + 0], 6, -198630844), a = p(a, n, o, e, s[u + 7], 10, 1126891415), e = p(e, a, n, o, s[u + 14], 15, -1416354905), o = p(o, e, a, n, s[u + 5], 21, -57434055), n = p(n, o, e, a, s[u + 12], 6, 1700485571), a = p(a, n, o, e, s[u + 3], 10, -1894986606), e = p(e, a, n, o, s[u + 10], 15, -1051523), o = p(o, e, a, n, s[u + 1], 21, -2054922799), n = p(n, o, e, a, s[u + 8], 6, 1873313359), a = p(a, n, o, e, s[u + 15], 10, -30611744), e = p(e, a, n, o, s[u + 6], 15, -1560198380), o = p(o, e, a, n, s[u + 13], 21, 1309151649), n = p(n, o, e, a, s[u + 4], 6, -145523070), a = p(a, n, o, e, s[u + 11], 10, -1120210379), e = p(e, a, n, o, s[u + 2], 15, 718787259), o = p(o, e, a, n, s[u + 9], 21, -343485551), n = k(n, N), o = k(o, M), e = k(e, O), a = k(a, B);
            }
            return Array(n, o, e, a);
          }
          function c(s, l, n, o, e, a) {
            return k((l = k(k(l, s), k(o, a))) << e | l >>> 32 - e, n);
          }
          function v(s, l, n, o, e, a, u) {
            return c(l & n | ~l & o, s, l, e, a, u);
          }
          function _(s, l, n, o, e, a, u) {
            return c(l & o | n & ~o, s, l, e, a, u);
          }
          function m(s, l, n, o, e, a, u) {
            return c(l ^ n ^ o, s, l, e, a, u);
          }
          function p(s, l, n, o, e, a, u) {
            return c(n ^ (l | ~o), s, l, e, a, u);
          }
          function k(s, l) {
            var n = (65535 & s) + (65535 & l);
            return (s >> 16) + (l >> 16) + (n >> 16) << 16 | 65535 & n;
          }
          A.exports = function(s) {
            return b.hash(s, L, 16);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/md5.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 7: [function(d, A, w) {
        (function(x, j, C, R, I, T, U, Y, P) {
          A.exports = function(b) {
            for (var L, c = new Array(b), v = 0; v < b; v++) (3 & v) == 0 && (L = 4294967296 * Math.random()), c[v] = L >>> ((3 & v) << 3) & 255;
            return c;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/rng.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 8: [function(d, A, w) {
        (function(x, j, C, R, I, T, U, Y, P) {
          var b = d("./helpers");
          function L(_, m) {
            _[m >> 5] |= 128 << 24 - m % 32, _[15 + (m + 64 >> 9 << 4)] = m;
            for (var p, k, s, l = Array(80), n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, u = -1009589776, N = 0; N < _.length; N += 16) {
              for (var M = n, O = o, B = e, J = a, V = u, H = 0; H < 80; H++) {
                l[H] = H < 16 ? _[N + H] : v(l[H - 3] ^ l[H - 8] ^ l[H - 14] ^ l[H - 16], 1);
                var D = c(c(v(n, 5), (D = o, k = e, s = a, (p = H) < 20 ? D & k | ~D & s : !(p < 40) && p < 60 ? D & k | D & s | k & s : D ^ k ^ s)), c(c(u, l[H]), (p = H) < 20 ? 1518500249 : p < 40 ? 1859775393 : p < 60 ? -1894007588 : -899497514)), u = a, a = e, e = v(o, 30), o = n, n = D;
              }
              n = c(n, M), o = c(o, O), e = c(e, B), a = c(a, J), u = c(u, V);
            }
            return Array(n, o, e, a, u);
          }
          function c(_, m) {
            var p = (65535 & _) + (65535 & m);
            return (_ >> 16) + (m >> 16) + (p >> 16) << 16 | 65535 & p;
          }
          function v(_, m) {
            return _ << m | _ >>> 32 - m;
          }
          A.exports = function(_) {
            return b.hash(_, L, 20, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 9: [function(d, A, w) {
        (function(x, j, C, R, I, T, U, Y, P) {
          function b(m, p) {
            var k = (65535 & m) + (65535 & p);
            return (m >> 16) + (p >> 16) + (k >> 16) << 16 | 65535 & k;
          }
          function L(m, p) {
            var k, s = new Array(1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298), l = new Array(1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225), n = new Array(64);
            m[p >> 5] |= 128 << 24 - p % 32, m[15 + (p + 64 >> 9 << 4)] = p;
            for (var o, e, a = 0; a < m.length; a += 16) {
              for (var u = l[0], N = l[1], M = l[2], O = l[3], B = l[4], J = l[5], V = l[6], H = l[7], D = 0; D < 64; D++) n[D] = D < 16 ? m[D + a] : b(b(b((e = n[D - 2], v(e, 17) ^ v(e, 19) ^ _(e, 10)), n[D - 7]), (e = n[D - 15], v(e, 7) ^ v(e, 18) ^ _(e, 3))), n[D - 16]), k = b(b(b(b(H, v(e = B, 6) ^ v(e, 11) ^ v(e, 25)), B & J ^ ~B & V), s[D]), n[D]), o = b(v(o = u, 2) ^ v(o, 13) ^ v(o, 22), u & N ^ u & M ^ N & M), H = V, V = J, J = B, B = b(O, k), O = M, M = N, N = u, u = b(k, o);
              l[0] = b(u, l[0]), l[1] = b(N, l[1]), l[2] = b(M, l[2]), l[3] = b(O, l[3]), l[4] = b(B, l[4]), l[5] = b(J, l[5]), l[6] = b(V, l[6]), l[7] = b(H, l[7]);
            }
            return l;
          }
          var c = d("./helpers"), v = function(m, p) {
            return m >>> p | m << 32 - p;
          }, _ = function(m, p) {
            return m >>> p;
          };
          A.exports = function(m) {
            return c.hash(m, L, 32, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha256.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 10: [function(d, A, w) {
        (function(x, j, C, R, I, T, U, Y, P) {
          w.read = function(b, L, c, v, a) {
            var m, p, k = 8 * a - v - 1, s = (1 << k) - 1, l = s >> 1, n = -7, o = c ? a - 1 : 0, e = c ? -1 : 1, a = b[L + o];
            for (o += e, m = a & (1 << -n) - 1, a >>= -n, n += k; 0 < n; m = 256 * m + b[L + o], o += e, n -= 8) ;
            for (p = m & (1 << -n) - 1, m >>= -n, n += v; 0 < n; p = 256 * p + b[L + o], o += e, n -= 8) ;
            if (m === 0) m = 1 - l;
            else {
              if (m === s) return p ? NaN : 1 / 0 * (a ? -1 : 1);
              p += Math.pow(2, v), m -= l;
            }
            return (a ? -1 : 1) * p * Math.pow(2, m - v);
          }, w.write = function(b, L, c, v, _, u) {
            var p, k, s = 8 * u - _ - 1, l = (1 << s) - 1, n = l >> 1, o = _ === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, e = v ? 0 : u - 1, a = v ? 1 : -1, u = L < 0 || L === 0 && 1 / L < 0 ? 1 : 0;
            for (L = Math.abs(L), isNaN(L) || L === 1 / 0 ? (k = isNaN(L) ? 1 : 0, p = l) : (p = Math.floor(Math.log(L) / Math.LN2), L * (v = Math.pow(2, -p)) < 1 && (p--, v *= 2), 2 <= (L += 1 <= p + n ? o / v : o * Math.pow(2, 1 - n)) * v && (p++, v /= 2), l <= p + n ? (k = 0, p = l) : 1 <= p + n ? (k = (L * v - 1) * Math.pow(2, _), p += n) : (k = L * Math.pow(2, n - 1) * Math.pow(2, _), p = 0)); 8 <= _; b[c + e] = 255 & k, e += a, k /= 256, _ -= 8) ;
            for (p = p << _ | k, s += _; 0 < s; b[c + e] = 255 & p, e += a, p /= 256, s -= 8) ;
            b[c + e - a] |= 128 * u;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/ieee754/index.js", "/node_modules/gulp-browserify/node_modules/ieee754");
      }, { buffer: 3, lYpoI2: 11 }], 11: [function(d, A, w) {
        (function(x, j, C, R, I, T, U, Y, P) {
          var b, L, c;
          function v() {
          }
          (x = A.exports = {}).nextTick = (L = typeof window < "u" && window.setImmediate, c = typeof window < "u" && window.postMessage && window.addEventListener, L ? function(_) {
            return window.setImmediate(_);
          } : c ? (b = [], window.addEventListener("message", function(_) {
            var m = _.source;
            m !== window && m !== null || _.data !== "process-tick" || (_.stopPropagation(), 0 < b.length && b.shift()());
          }, !0), function(_) {
            b.push(_), window.postMessage("process-tick", "*");
          }) : function(_) {
            setTimeout(_, 0);
          }), x.title = "browser", x.browser = !0, x.env = {}, x.argv = [], x.on = v, x.addListener = v, x.once = v, x.off = v, x.removeListener = v, x.removeAllListeners = v, x.emit = v, x.binding = function(_) {
            throw new Error("process.binding is not supported");
          }, x.cwd = function() {
            return "/";
          }, x.chdir = function(_) {
            throw new Error("process.chdir is not supported");
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/process/browser.js", "/node_modules/gulp-browserify/node_modules/process");
      }, { buffer: 3, lYpoI2: 11 }] }, {}, [1])(1);
    });
  }(gt)), gt.exports;
}
var Qt = Xt();
const Zt = /* @__PURE__ */ Vt(Qt), te = `${tt}/library-changed`, ee = `${tt}/setup`;
async function ne(f) {
  if (!(await lt()).host) return;
  const h = localStorage.getItem(Ct.SPELL_LIST_METADATA_KEY), A = JSON.parse(h ?? "[]").map(
    (w) => [w, Ft(`$.${w}`, !0)]
  ).filter(
    (w) => w[1] != null
  ).map(
    ([w, x]) => [w, Zt.sha1(x)]
  );
  W.broadcast.sendMessage(
    ee,
    {
      type: "LOCAL_SPELLS_LIST",
      destination: f,
      localSpells: [],
      localSpellsList: A
    },
    { destination: "REMOTE" }
  );
}
Promise.resolve();
function re(f) {
  return typeof f.loop == "boolean" && Number.isFinite(f.volume) && f.volume >= 0 && f.volume <= 1 && Number.isFinite(f.start) && f.start >= 0 && (f.end === null || Number.isFinite(f.end) && f.end > f.start);
}
function oe(f) {
  if (f.length > 1200) throw Error("The audio URL is too long.");
  const h = new URL(f);
  if (h.protocol !== "https:" || h.username || h.password) throw Error("Use a public HTTPS audio URL.");
  if (jt(h)) {
    const d = Nt(h.href);
    if (!d) throw Error("Paste the Suno embed or song URL with its full song ID.");
    return d;
  }
  return (h.hostname === "www.dropbox.com" || h.hostname === "dropbox.com") && (h.searchParams.delete("dl"), h.searchParams.set("raw", "1")), h.href;
}
const Bt = "https://rin-okay.github.io/motif-audio/", ie = [
  ["stillwater", "Stillwater", "music", "ambient", "loop, ambient, music", 8],
  ["lantern-lane", "Lantern Lane", "music", "town-themes", "loop, town, music", 12],
  ["iron-pulse", "Iron Pulse", "music", "combat", "loop, combat, music", 10],
  ["silver-bell", "Silver Bell", "effect", "combat", "bell, magic", 1.45],
  ["low-knock", "Low Knock", "effect", "others", "door, impact", 0.85],
  ["soft-sweep", "Soft Sweep", "effect", "others", "wind, motion", 1.15],
  ["lantern-mist", "Lantern Mist", "music", "ambient", "loop, ambient, bells", 12, Bt + "music/lantern-mist.mp3"],
  ["fireball-explosion", "Fireball Explosion", "effect", "combat", "fire, explosion, magic", 1.65, Bt + "sfx/fireball-explosion.mp3"]
], Ot = Object.fromEntries(ie.map(([f, h, d, A, w, x, j]) => [
  f,
  { name: h, audio: { url: j ?? Ht("audio/" + f + ".mp3"), category: d, folder: A, tags: w, duration: x, volume: 0.65, start: 0, end: null, loop: d === "music" } }
])), se = Object.keys(Ot);
function Ft(f, h = !1) {
  if (f.startsWith("$.")) {
    const d = f.substring(2), A = localStorage.getItem(
      h ? `${tt}/spells/${d}` : `${tt}/spells/${W.room.id}/${d}`
    );
    return A == null ? void 0 : JSON.parse(A);
  }
  return Ot[f];
}
const wt = tt + "/audio-settings", at = "motif-configuration", Rt = tt + "/settings/" + zt.PLAYERS_CAN_CAST_SPELLS, bt = Ct.SPELL_LIST_METADATA_KEY, ae = (f) => tt + "/spells/" + f, et = (f) => f !== null && typeof f == "object" && !Array.isArray(f), mt = (f) => typeof f == "boolean", it = (f) => typeof f == "string" && /^[\w-]{1,128}$/.test(f), yt = (f) => typeof f == "string" && f.trim().length > 0 && f.length <= 255, kt = (f) => typeof f == "number" && Number.isFinite(f) && f >= 0 && f <= 1;
function $(f, h) {
  if (!f) throw Error(h);
}
function Pt() {
  const f = JSON.parse(localStorage.getItem(bt) ?? "[]");
  return Array.isArray(f) ? f.filter(it) : [];
}
async function ue(f, h) {
  $((await lt()).host, "Only the current host can export Motif configuration.");
  let d = null;
  if (await W.scene.isReady()) {
    const [j, C] = await Promise.all([W.scene.getMetadata(), f ?? W.scene.items.getItems(st)]);
    d = {
      ...Kt(j),
      playersCanCast: j[Rt] === !0,
      listeners: Gt(C).map(({ tokenId: R, userId: I, name: T }) => ({ tokenId: R, userId: I, name: T }))
    };
  }
  const A = Object.fromEntries(Pt().flatMap((j) => {
    const C = Ft("$." + j, !0);
    return C ? [[j, C]] : [];
  })), { music: w = 0.7, effect: x = 0.85 } = h ?? JSON.parse(localStorage.getItem(wt) ?? "{}");
  return { type: at, version: 1, mix: { music: w, effect: x }, sounds: A, scene: d };
}
function Yt(f, h) {
  $(et(f) && f.type === at && f.version === 1, "Choose a Motif configuration backup."), $(et(f.mix) && kt(f.mix.music) && kt(f.mix.effect), "The backup has invalid mix levels."), $(et(f.sounds) && Object.keys(f.sounds).length <= 50, "The backup has an invalid sound library.");
  const d = f.mix, A = {};
  for (const [I, T] of Object.entries(f.sounds)) {
    $(/^[\w-]{1,80}$/.test(I) && !Object.hasOwn(Object.prototype, I) && et(T) && yt(T.name) && et(T.audio), "A sound definition is invalid.");
    const U = T.audio;
    $(typeof U.url == "string" && (U.category === "music" || U.category === "effect") && typeof U.tags == "string" && U.tags.length <= 120 && (U.folder === void 0 || typeof U.folder == "string" && U.folder.length <= 80) && (U.duration === void 0 || Number.isFinite(U.duration) && Number(U.duration) > 0) && re(U), "Invalid sound settings for " + T.name);
    const Y = oe(U.url);
    $(!Nt(Y) || U.category === "music", "A Suno track must be in Music.");
    const { category: P, folder: b, duration: L, tags: c, volume: v, start: _, end: m, loop: p } = U;
    A[I] = { name: T.name, audio: { url: Y, category: P, folder: b, duration: L, tags: c, volume: v, start: _, end: m, loop: p } };
  }
  if (f.scene === null) return { type: at, version: 1, mix: d, sounds: A, scene: null };
  const w = f.scene;
  $(
    et(w) && mt(w.playersCanCast) && Array.isArray(w.triggers) && w.triggers.length <= 250 && Array.isArray(w.rules) && w.rules.length <= 250 && Array.isArray(w.listeners) && w.listeners.length <= 1e3,
    "The backup has invalid scene settings."
  );
  const x = /* @__PURE__ */ new Map();
  for (const I of w.triggers) {
    $(et(I) && it(I.id) && yt(I.name) && (I.kind === "line" || I.kind === "region") && Array.isArray(I.points) && I.points.length <= 64 && I.points.every((Y) => et(Y) && Number.isFinite(Y.x) && Number.isFinite(Y.y)) && qt(I.kind, I.points), "Invalid trigger geometry.");
    const { kind: T, points: U } = I;
    x.set(I.id, { id: I.id, name: I.name, kind: T, points: U.map(({ x: Y, y: P }) => ({ x: Y, y: P })) });
  }
  $(x.size === w.triggers.length, "The backup has duplicate trigger IDs.");
  const j = /* @__PURE__ */ new Map(), C = /* @__PURE__ */ new Set([...se, ...h.concat(Object.keys(A)).map((I) => "$." + I)]);
  for (const I of w.rules) {
    $(et(I) && it(I.id) && typeof I.triggerId == "string" && typeof I.soundId == "string" && C.has(I.soundId) && mt(I.loop) && mt(I.ripple) && (I.audience === "all" || I.audience === "token") && Array.isArray(I.stopTags) && I.stopTags.length <= 100 && I.stopTags.every((s) => typeof s == "string" && s.length <= 120), "An automation has invalid settings.");
    const T = x.get(I.triggerId);
    $(T && ["none", ...St(T.kind)].includes(String(I.start)) && ["none", ...St(T.kind)].includes(String(I.stop)), "An automation references a missing trigger or event."), $(I.proximity === void 0 || Dt(I.proximity), "Invalid proximity audio settings."), $(I.loopEvery === void 0 || T.kind === "region" && $t(I.loopEvery), "Invalid region repeat interval.");
    const { id: U, triggerId: Y, soundId: P, start: b, stop: L, loop: c, audience: v, ripple: _, stopTags: m, proximity: p, loopEvery: k } = I;
    j.set(U, {
      id: U,
      triggerId: Y,
      soundId: P,
      start: b,
      stop: L,
      loop: c,
      audience: v,
      ripple: _,
      stopTags: m,
      ...p && { proximity: {
        sourceId: p.sourceId,
        radius: p.radius,
        min: p.min,
        max: p.max,
        walls: p.walls
      } },
      ...k !== void 0 && { loopEvery: k }
    });
  }
  $(j.size === w.rules.length, "The backup has duplicate automation IDs.");
  const R = /* @__PURE__ */ new Map();
  for (const I of w.listeners) {
    $(et(I) && it(I.tokenId) && it(I.userId) && yt(I.name), "A token listener is invalid.");
    const { tokenId: T, name: U, userId: Y } = I;
    R.set(T, { tokenId: T, name: U, userId: Y });
  }
  return $(R.size === w.listeners.length, "The backup has duplicate token listeners."), { type: at, version: 1, mix: d, sounds: A, scene: {
    triggers: [...x.values()],
    rules: [...j.values()],
    listeners: [...R.values()],
    playersCanCast: w.playersCanCast
  } };
}
function de(f) {
  return Yt({ type: at, version: 1, sounds: f, mix: { music: 0.7, effect: 0.85 }, scene: null }, []).sounds;
}
function fe(f, h) {
  const d = /* @__PURE__ */ new Map(), A = [], w = /* @__PURE__ */ new Set(), x = new Map(h.map((C) => [C.id, C]));
  for (const C of f)
    x.has(C.tokenId) && (d.set(C.tokenId, C.userId), w.add(C.tokenId));
  const j = /* @__PURE__ */ new Map();
  for (const { name: C } of f) j.set(C, (j.get(C) ?? 0) + 1);
  for (const C of f) {
    if (x.has(C.tokenId) || j.get(C.name) !== 1) continue;
    const R = h.filter((I) => I.name === C.name);
    R.length === 1 && !d.has(R[0].id) && (d.set(R[0].id, C.userId), w.add(C.tokenId));
  }
  for (const C of f) w.has(C.tokenId) || A.push(C.name);
  return { matches: d, skipped: A };
}
function ce(f, h) {
  var x;
  const d = Pt(), A = Yt(f, d), w = [.../* @__PURE__ */ new Set([...d, ...Object.keys(A.sounds)])];
  return $(w.length <= 50, "The combined library would exceed Motif’s 50 custom sounds."), { backup: A, ids: w, ...fe(((x = A.scene) == null ? void 0 : x.listeners) ?? [], h) };
}
async function he(f, h = () => !0, d, A = ["sounds", "mix", "scene"]) {
  var Y;
  const w = A.includes("sounds"), x = A.includes("mix");
  $((await lt()).host, "Only the current host can import Motif configuration.");
  let j = !1;
  const C = W.scene.onReadyChange(() => {
    j = !0;
  }), R = /* @__PURE__ */ new Map(), I = {};
  let T = !1;
  function U(P, b) {
    R.set(P, localStorage.getItem(P)), localStorage.setItem(P, JSON.stringify(b));
  }
  try {
    const P = await W.scene.isReady(), b = P ? await W.scene.items.getItems(st) : [], { backup: L, ids: c, matches: v } = ce(f, b);
    if (d) {
      const m = await ue(b);
      $(JSON.stringify(m) === JSON.stringify(d), "Motif data changed. Preview the backup again.");
    }
    $(!L.scene || P, "Open a scene before importing this backup’s automations.");
    const _ = w ? { [bt]: c } : {};
    if (A.includes("scene") && L.scene) {
      const { triggers: m, rules: p, playersCanCast: k } = L.scene;
      for (const s of m) _[Tt + s.id] = s;
      for (const s of p) _[Mt + s.id] = s;
      _[Rt] = k;
    }
    if (P) {
      const m = await W.scene.getMetadata();
      for (const p of Object.keys(_)) I[p] = m[p];
    }
    if ($((await lt()).host && !j && h(), "The scene or your GM access changed."), w) {
      for (const [m, p] of Object.entries(L.sounds)) U(ae(m), p);
      U(bt, c);
    }
    if (x && U(wt, L.mix), P && Object.keys(_).length && (await W.scene.setMetadata(_), T = !0, $(!j && h(), "The scene changed during import."), A.includes("scene") && v.size && await W.scene.items.updateItems([...v.keys()], (m) => {
      $(!j && h(), "The scene changed during import.");
      const p = new Set(m.filter(st).map((k) => k.id));
      $([...v.keys()].every((k) => p.has(k)), "A Motif listener token disappeared.");
      for (const k of m) st(k) && (k.metadata[Ut] = { userId: v.get(k.id) });
    })), P && w)
      try {
        await ne("all");
      } catch (m) {
        console.warn(m);
      }
    return await Promise.allSettled([
      ...w ? [W.broadcast.sendMessage(te, {}, { destination: "LOCAL" })] : [],
      ...x ? [W.broadcast.sendMessage(wt, {}, { destination: "LOCAL" })] : []
    ]), { mix: L.mix, unmatched: (((Y = L.scene) == null ? void 0 : Y.listeners.length) ?? 0) - v.size };
  } catch (P) {
    T && !j && await W.scene.setMetadata(I).catch(console.warn);
    for (const [b, L] of R)
      try {
        L === null ? localStorage.removeItem(b) : localStorage.setItem(b, L);
      } catch (c) {
        console.warn(c);
      }
    throw P;
  } finally {
    C();
  }
}
export {
  he as applyMotifConfiguration,
  ce as planMotifConfiguration,
  ue as snapshotMotifConfiguration,
  de as validateHostedSounds
};

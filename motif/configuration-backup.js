import W from "../obr.js";
async function lt(l) {
  const [v, d, A, m, x] = await Promise.all([
    W.player.getId(),
    W.player.getRole(),
    W.player.getConnectionId(),
    W.party.getPlayers(),
    W.room.getMetadata()
  ]), j = [{ id: v, connectionId: A, role: d }, ...m.filter((T) => T.connectionId !== A)], C = x["chat.overhead.hosting.v1"], R = j.filter((T) => T.role === "GM").sort((T, U) => T.id.localeCompare(U.id) || T.connectionId.localeCompare(U.connectionId)), I = C ? C.ready && typeof C.expires == "number" && C.expires > Date.now() ? R.find((T) => T.id === C.host && T.connectionId === C.connection) : void 0 : R[0];
  return { host: (I == null ? void 0 : I.connectionId) === A, actor: j.find((T) => T.connectionId === A), self: A, gm: I };
}
const tt = "io.github.rin-okay.motif-v2", Yt = new URL("/owlbear-overhead-chat/motif/", window.location.origin).href, Dt = (l) => new URL(l, Yt).href, kt = {
  SPELL_LIST_METADATA_KEY: `${tt}/spell-list`
}, Ct = tt + "/trigger/", Tt = tt + "/rule/", Mt = tt + "/audio-token";
function $t(l) {
  const v = Object.entries(l).flatMap(([m, x]) => m.startsWith(Ct) && x ? [x] : []), d = new Set(v.map((m) => m.id)), A = Object.entries(l).flatMap(([m, x]) => m.startsWith(Tt) && x && d.has(x.triggerId) ? [x] : []);
  return { triggers: v, rules: A };
}
function st(l) {
  return l.layer === "CHARACTER" && l.type === "IMAGE";
}
function Jt(l) {
  return l.flatMap((v) => {
    const d = v.metadata[Mt];
    return st(v) && (d != null && d.userId) ? [{
      tokenId: v.id,
      userId: d.userId,
      name: v.name || "Character",
      position: v.position
    }] : [];
  });
}
function At(l) {
  return l === "region" ? ["enter", "exit"] : ["cross"];
}
const rt = 1e-7, pt = (l, v) => ({ x: l.x - v.x, y: l.y - v.y }), ct = (l, v) => l.x * v.y - l.y * v.x, St = (l, v) => Math.hypot(l.x - v.x, l.y - v.y) < rt;
function Ht(l, v, d, A) {
  const m = pt(v, l), x = pt(A, d), j = pt(d, l), C = ct(m, x);
  if (Math.abs(C) < rt) return;
  const R = ct(j, x) / C, I = ct(j, m) / C;
  if (R >= -rt && R <= 1 + rt && I >= -rt && I <= 1 + rt)
    return Math.max(0, Math.min(1, R));
}
function Kt(l, v) {
  if (!v.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y))) return !1;
  if (l === "line") return v.length === 2 && !St(v[0], v[1]);
  if (v.length < 3 || v.length > 64 || v.some((d, A) => v.slice(A + 1).some((m) => St(d, m)))) return !1;
  for (let d = 0; d < v.length; d++)
    for (let A = d + 2; A < v.length; A++)
      if (!(d === 0 && A === v.length - 1) && Ht(v[d], v[(d + 1) % v.length], v[A], v[(A + 1) % v.length]) !== void 0)
        return !1;
  return Math.abs(v.reduce((d, A, m) => d + ct(A, v[(m + 1) % v.length]), 0)) > rt;
}
function Ut(l) {
  return l.hostname === "suno.com" || l.hostname === "www.suno.com";
}
function jt(l) {
  var A;
  let v;
  try {
    v = new URL(l);
  } catch {
    return;
  }
  if (v.protocol !== "https:" || v.username || v.password || v.port || !Ut(v)) return;
  const d = (A = /^\/(?:embed|song)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(v.pathname)) == null ? void 0 : A[1];
  return d ? "https://suno.com/embed/" + d.toLowerCase() : void 0;
}
const Gt = {
  PLAYERS_CAN_CAST_SPELLS: "players-cast-spells"
};
function Wt(l) {
  return l && l.__esModule && Object.prototype.hasOwnProperty.call(l, "default") ? l.default : l;
}
function ft(l) {
  throw new Error('Could not dynamically require "' + l + '". Please configure the dynamicRequireTargets or/and ignoreDynamicRequires option of @rollup/plugin-commonjs appropriately for this require call to work.');
}
var gt = { exports: {} }, Lt;
function qt() {
  return Lt || (Lt = 1, function(l, v) {
    (function(d) {
      l.exports = d();
    })(function() {
      return function d(A, m, x) {
        function j(I, T) {
          if (!m[I]) {
            if (!A[I]) {
              var U = typeof ft == "function" && ft;
              if (!T && U) return U(I, !0);
              if (C) return C(I, !0);
              throw new Error("Cannot find module '" + I + "'");
            }
            T = m[I] = { exports: {} }, A[I][0].call(T.exports, function(Y) {
              var P = A[I][1][Y];
              return j(P || Y);
            }, T, T.exports, d, A, m, x);
          }
          return m[I].exports;
        }
        for (var C = typeof ft == "function" && ft, R = 0; R < x.length; R++) j(x[R]);
        return j;
      }({ 1: [function(d, A, m) {
        (function(x, j, C, R, I, T, U, Y, P) {
          var w = d("crypto");
          function L(s, c) {
            c = _(s, c);
            var n;
            return (n = c.algorithm !== "passthrough" ? w.createHash(c.algorithm) : new k()).write === void 0 && (n.write = n.update, n.end = n.update), h(c, n).dispatch(s), n.update || n.end(""), n.digest ? n.digest(c.encoding === "buffer" ? void 0 : c.encoding) : (s = n.read(), c.encoding !== "buffer" ? s.toString(c.encoding) : s);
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
          var f = w.getHashes ? w.getHashes().slice() : ["sha1", "md5"], b = (f.push("passthrough"), ["buffer", "hex", "binary", "base64"]);
          function _(s, c) {
            var n = {};
            if (n.algorithm = (c = c || {}).algorithm || "sha1", n.encoding = c.encoding || "hex", n.excludeValues = !!c.excludeValues, n.algorithm = n.algorithm.toLowerCase(), n.encoding = n.encoding.toLowerCase(), n.ignoreUnknown = c.ignoreUnknown === !0, n.respectType = c.respectType !== !1, n.respectFunctionNames = c.respectFunctionNames !== !1, n.respectFunctionProperties = c.respectFunctionProperties !== !1, n.unorderedArrays = c.unorderedArrays === !0, n.unorderedSets = c.unorderedSets !== !1, n.unorderedObjects = c.unorderedObjects !== !1, n.replacer = c.replacer || void 0, n.excludeKeys = c.excludeKeys || void 0, s === void 0) throw new Error("Object argument required.");
            for (var o = 0; o < f.length; ++o) f[o].toLowerCase() === n.algorithm.toLowerCase() && (n.algorithm = f[o]);
            if (f.indexOf(n.algorithm) === -1) throw new Error('Algorithm "' + n.algorithm + '"  not supported. supported values: ' + f.join(", "));
            if (b.indexOf(n.encoding) === -1 && n.algorithm !== "passthrough") throw new Error('Encoding "' + n.encoding + '"  not supported. supported values: ' + b.join(", "));
            return n;
          }
          function g(s) {
            if (typeof s == "function") return /^function\s+\w*\s*\(\s*\)\s*{\s+\[native code\]\s+}$/i.exec(Function.prototype.toString.call(s)) != null;
          }
          function h(s, c, n) {
            n = n || [];
            function o(e) {
              return c.update ? c.update(e, "utf8") : c.write(e, "utf8");
            }
            return { dispatch: function(e) {
              return this["_" + ((e = s.replacer ? s.replacer(e) : e) === null ? "null" : typeof e)](e);
            }, _object: function(e) {
              var a, u = Object.prototype.toString.call(e), N = /\[object (.*)\]/i.exec(u);
              if (N = (N = N ? N[1] : "unknown:[" + u + "]").toLowerCase(), 0 <= (u = n.indexOf(e))) return this.dispatch("[CIRCULAR:" + u + "]");
              if (n.push(e), C !== void 0 && C.isBuffer && C.isBuffer(e)) return o("buffer:"), o(e);
              if (N === "object" || N === "function" || N === "asyncfunction") return u = Object.keys(e), s.unorderedObjects && (u = u.sort()), s.respectType === !1 || g(e) || u.splice(0, 0, "prototype", "__proto__", "constructor"), s.excludeKeys && (u = u.filter(function(M) {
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
                var B = new k(), $ = n.slice();
                return h(s, B, $).dispatch(O), N = N.concat($.slice(n.length)), B.read().toString();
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
              o("fn:"), g(e) ? this.dispatch("[native]") : this.dispatch(e.toString()), s.respectFunctionNames !== !1 && this.dispatch("function-name:" + String(e.name)), s.respectFunctionProperties && this._object(e);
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
          m.writeToStream = function(s, c, n) {
            return n === void 0 && (n = c, c = {}), h(c = _(s, c), n).dispatch(s);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/fake_9a5aa49d.js", "/");
      }, { buffer: 3, crypto: 5, lYpoI2: 11 }], 2: [function(d, A, m) {
        (function(x, j, C, R, I, T, U, Y, P) {
          (function(w) {
            var L = typeof Uint8Array < "u" ? Uint8Array : Array, f = 43, b = 47, _ = 48, g = 97, h = 65, k = 45, s = 95;
            function c(n) {
              return n = n.charCodeAt(0), n === f || n === k ? 62 : n === b || n === s ? 63 : n < _ ? -1 : n < _ + 10 ? n - _ + 26 + 26 : n < h + 26 ? n - h : n < g + 26 ? n - g + 26 : void 0;
            }
            w.toByteArray = function(n) {
              var o, e;
              if (0 < n.length % 4) throw new Error("Invalid string. Length must be a multiple of 4");
              var a = n.length, a = n.charAt(a - 2) === "=" ? 2 : n.charAt(a - 1) === "=" ? 1 : 0, u = new L(3 * n.length / 4 - a), N = 0 < a ? n.length - 4 : n.length, M = 0;
              function O(B) {
                u[M++] = B;
              }
              for (o = 0; o < N; o += 4, 0) O((16711680 & (e = c(n.charAt(o)) << 18 | c(n.charAt(o + 1)) << 12 | c(n.charAt(o + 2)) << 6 | c(n.charAt(o + 3)))) >> 16), O((65280 & e) >> 8), O(255 & e);
              return a == 2 ? O(255 & (e = c(n.charAt(o)) << 2 | c(n.charAt(o + 1)) >> 4)) : a == 1 && (O((e = c(n.charAt(o)) << 10 | c(n.charAt(o + 1)) << 4 | c(n.charAt(o + 2)) >> 2) >> 8 & 255), O(255 & e)), u;
            }, w.fromByteArray = function(n) {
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
          })(m === void 0 ? this.base64js = {} : m);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/base64-js/lib/b64.js", "/node_modules/gulp-browserify/node_modules/base64-js/lib");
      }, { buffer: 3, lYpoI2: 11 }], 3: [function(d, A, m) {
        (function(x, j, f, R, I, T, U, Y, P) {
          var w = d("base64-js"), L = d("ieee754");
          function f(t, r, i) {
            if (!(this instanceof f)) return new f(t, r, i);
            var y, p, S, F, K = typeof t;
            if (r === "base64" && K == "string") for (t = (F = t).trim ? F.trim() : F.replace(/^\s+|\s+$/g, ""); t.length % 4 != 0; ) t += "=";
            if (K == "number") y = V(t);
            else if (K == "string") y = f.byteLength(t, r);
            else {
              if (K != "object") throw new Error("First argument needs to be a number, array or string.");
              y = V(t.length);
            }
            if (f._useTypedArrays ? p = f._augment(new Uint8Array(y)) : ((p = this).length = y, p._isBuffer = !0), f._useTypedArrays && typeof t.byteLength == "number") p._set(t);
            else if (H(F = t) || f.isBuffer(F) || F && typeof F == "object" && typeof F.length == "number") for (S = 0; S < y; S++) f.isBuffer(t) ? p[S] = t.readUInt8(S) : p[S] = t[S];
            else if (K == "string") p.write(t, 0, r);
            else if (K == "number" && !f._useTypedArrays && !i) for (S = 0; S < y; S++) p[S] = 0;
            return p;
          }
          function b(t, r, i, y) {
            return f._charsWritten = ut(function(p) {
              for (var S = [], F = 0; F < p.length; F++) S.push(255 & p.charCodeAt(F));
              return S;
            }(r), t, i, y);
          }
          function _(t, r, i, y) {
            return f._charsWritten = ut(function(p) {
              for (var S, F, K = [], q = 0; q < p.length; q++) F = p.charCodeAt(q), S = F >> 8, F = F % 256, K.push(F), K.push(S);
              return K;
            }(r), t, i, y);
          }
          function g(t, r, i) {
            var y = "";
            i = Math.min(t.length, i);
            for (var p = r; p < i; p++) y += String.fromCharCode(t[p]);
            return y;
          }
          function h(t, r, i, S) {
            S || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length"));
            var p, S = t.length;
            if (!(S <= r)) return i ? (p = t[r], r + 1 < S && (p |= t[r + 1] << 8)) : (p = t[r] << 8, r + 1 < S && (p |= t[r + 1])), p;
          }
          function k(t, r, i, S) {
            S || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length"));
            var p, S = t.length;
            if (!(S <= r)) return i ? (r + 2 < S && (p = t[r + 2] << 16), r + 1 < S && (p |= t[r + 1] << 8), p |= t[r], r + 3 < S && (p += t[r + 3] << 24 >>> 0)) : (r + 1 < S && (p = t[r + 1] << 16), r + 2 < S && (p |= t[r + 2] << 8), r + 3 < S && (p |= t[r + 3]), p += t[r] << 24 >>> 0), p;
          }
          function s(t, r, i, y) {
            if (y || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return y = h(t, r, i, !0), 32768 & y ? -1 * (65535 - y + 1) : y;
          }
          function c(t, r, i, y) {
            if (y || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return y = k(t, r, i, !0), 2147483648 & y ? -1 * (4294967295 - y + 1) : y;
          }
          function n(t, r, i, y) {
            return y || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 3 < t.length, "Trying to read beyond buffer length")), L.read(t, r, i, 23, 4);
          }
          function o(t, r, i, y) {
            return y || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 7 < t.length, "Trying to read beyond buffer length")), L.read(t, r, i, 52, 8);
          }
          function e(t, r, i, y, p) {
            if (p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "trying to write beyond buffer length"), dt(r, 65535)), p = t.length, !(p <= i)) for (var S = 0, F = Math.min(p - i, 2); S < F; S++) t[i + S] = (r & 255 << 8 * (y ? S : 1 - S)) >>> 8 * (y ? S : 1 - S);
          }
          function a(t, r, i, y, p) {
            if (p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "trying to write beyond buffer length"), dt(r, 4294967295)), p = t.length, !(p <= i)) for (var S = 0, F = Math.min(p - i, 4); S < F; S++) t[i + S] = r >>> 8 * (y ? S : 3 - S) & 255;
          }
          function u(t, r, i, y, p) {
            p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "Trying to write beyond buffer length"), ht(r, 32767, -32768)), t.length <= i || e(t, 0 <= r ? r : 65535 + r + 1, i, y, p);
          }
          function N(t, r, i, y, p) {
            p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), ht(r, 2147483647, -2147483648)), t.length <= i || a(t, 0 <= r ? r : 4294967295 + r + 1, i, y, p);
          }
          function M(t, r, i, y, p) {
            p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), _t(r, 34028234663852886e22, -34028234663852886e22)), t.length <= i || L.write(t, r, i, y, 23, 4);
          }
          function O(t, r, i, y, p) {
            p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 7 < t.length, "Trying to write beyond buffer length"), _t(r, 17976931348623157e292, -17976931348623157e292)), t.length <= i || L.write(t, r, i, y, 52, 8);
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
          }, f.concat = function(t, r) {
            if (E(H(t), `Usage: Buffer.concat(list, [totalLength])
list should be an Array.`), t.length === 0) return new f(0);
            if (t.length === 1) return t[0];
            if (typeof r != "number") for (p = r = 0; p < t.length; p++) r += t[p].length;
            for (var i = new f(r), y = 0, p = 0; p < t.length; p++) {
              var S = t[p];
              S.copy(i, y), y += S.length;
            }
            return i;
          }, f.prototype.write = function(t, r, i, y) {
            isFinite(r) ? isFinite(i) || (y = i, i = void 0) : (q = y, y = r, r = i, i = q), r = Number(r) || 0;
            var p, S, F, K, q = this.length - r;
            switch ((!i || q < (i = Number(i))) && (i = q), y = String(y || "utf8").toLowerCase()) {
              case "hex":
                p = function(Z, X, Q, z) {
                  Q = Number(Q) || 0;
                  var G = Z.length - Q;
                  (!z || G < (z = Number(z))) && (z = G), E((G = X.length) % 2 == 0, "Invalid hex string"), G / 2 < z && (z = G / 2);
                  for (var ot = 0; ot < z; ot++) {
                    var Et = parseInt(X.substr(2 * ot, 2), 16);
                    E(!isNaN(Et), "Invalid hex string"), Z[Q + ot] = Et;
                  }
                  return f._charsWritten = 2 * ot, ot;
                }(this, t, r, i);
                break;
              case "utf8":
              case "utf-8":
                S = this, F = r, K = i, p = f._charsWritten = ut(nt(t), S, F, K);
                break;
              case "ascii":
              case "binary":
                p = b(this, t, r, i);
                break;
              case "base64":
                S = this, F = r, K = i, p = f._charsWritten = ut(vt(t), S, F, K);
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                p = _(this, t, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return p;
          }, f.prototype.toString = function(t, r, i) {
            var y, p, S, F, K = this;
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
                y = g(K, r, i);
                break;
              case "base64":
                p = K, F = i, y = (S = r) === 0 && F === p.length ? w.fromByteArray(p) : w.fromByteArray(p.slice(S, F));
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
          }, f.prototype.toJSON = function() {
            return { type: "Buffer", data: Array.prototype.slice.call(this._arr || this, 0) };
          }, f.prototype.copy = function(t, r, i, y) {
            if (r = r || 0, (y = y || y === 0 ? y : this.length) !== (i = i || 0) && t.length !== 0 && this.length !== 0) {
              E(i <= y, "sourceEnd < sourceStart"), E(0 <= r && r < t.length, "targetStart out of bounds"), E(0 <= i && i < this.length, "sourceStart out of bounds"), E(0 <= y && y <= this.length, "sourceEnd out of bounds"), y > this.length && (y = this.length);
              var p = (y = t.length - r < y - i ? t.length - r + i : y) - i;
              if (p < 100 || !f._useTypedArrays) for (var S = 0; S < p; S++) t[S + r] = this[S + i];
              else t._set(this.subarray(i, i + p), r);
            }
          }, f.prototype.slice = function(t, r) {
            var i = this.length;
            if (t = $(t, i, 0), r = $(r, i, i), f._useTypedArrays) return f._augment(this.subarray(t, r));
            for (var y = r - t, p = new f(y, void 0, !0), S = 0; S < y; S++) p[S] = this[S + t];
            return p;
          }, f.prototype.get = function(t) {
            return console.log(".get() is deprecated. Access using array indexes instead."), this.readUInt8(t);
          }, f.prototype.set = function(t, r) {
            return console.log(".set() is deprecated. Access using array indexes instead."), this.writeUInt8(t, r);
          }, f.prototype.readUInt8 = function(t, r) {
            if (r || (E(t != null, "missing offset"), E(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return this[t];
          }, f.prototype.readUInt16LE = function(t, r) {
            return h(this, t, !0, r);
          }, f.prototype.readUInt16BE = function(t, r) {
            return h(this, t, !1, r);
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
            return c(this, t, !0, r);
          }, f.prototype.readInt32BE = function(t, r) {
            return c(this, t, !1, r);
          }, f.prototype.readFloatLE = function(t, r) {
            return n(this, t, !0, r);
          }, f.prototype.readFloatBE = function(t, r) {
            return n(this, t, !1, r);
          }, f.prototype.readDoubleLE = function(t, r) {
            return o(this, t, !0, r);
          }, f.prototype.readDoubleBE = function(t, r) {
            return o(this, t, !1, r);
          }, f.prototype.writeUInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "trying to write beyond buffer length"), dt(t, 255)), r >= this.length || (this[r] = t);
          }, f.prototype.writeUInt16LE = function(t, r, i) {
            e(this, t, r, !0, i);
          }, f.prototype.writeUInt16BE = function(t, r, i) {
            e(this, t, r, !1, i);
          }, f.prototype.writeUInt32LE = function(t, r, i) {
            a(this, t, r, !0, i);
          }, f.prototype.writeUInt32BE = function(t, r, i) {
            a(this, t, r, !1, i);
          }, f.prototype.writeInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "Trying to write beyond buffer length"), ht(t, 127, -128)), r >= this.length || (0 <= t ? this.writeUInt8(t, r, i) : this.writeUInt8(255 + t + 1, r, i));
          }, f.prototype.writeInt16LE = function(t, r, i) {
            u(this, t, r, !0, i);
          }, f.prototype.writeInt16BE = function(t, r, i) {
            u(this, t, r, !1, i);
          }, f.prototype.writeInt32LE = function(t, r, i) {
            N(this, t, r, !0, i);
          }, f.prototype.writeInt32BE = function(t, r, i) {
            N(this, t, r, !1, i);
          }, f.prototype.writeFloatLE = function(t, r, i) {
            M(this, t, r, !0, i);
          }, f.prototype.writeFloatBE = function(t, r, i) {
            M(this, t, r, !1, i);
          }, f.prototype.writeDoubleLE = function(t, r, i) {
            O(this, t, r, !0, i);
          }, f.prototype.writeDoubleBE = function(t, r, i) {
            O(this, t, r, !1, i);
          }, f.prototype.fill = function(t, r, i) {
            if (r = r || 0, i = i || this.length, E(typeof (t = typeof (t = t || 0) == "string" ? t.charCodeAt(0) : t) == "number" && !isNaN(t), "value is not a number"), E(r <= i, "end < start"), i !== r && this.length !== 0) {
              E(0 <= r && r < this.length, "start out of bounds"), E(0 <= i && i <= this.length, "end out of bounds");
              for (var y = r; y < i; y++) this[y] = t;
            }
          }, f.prototype.inspect = function() {
            for (var t = [], r = this.length, i = 0; i < r; i++) if (t[i] = D(this[i]), i === m.INSPECT_MAX_BYTES) {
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
          var B = f.prototype;
          function $(t, r, i) {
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
              else for (var p = i, S = (55296 <= y && y <= 57343 && i++, encodeURIComponent(t.slice(p, i + 1)).substr(1).split("%")), F = 0; F < S.length; F++) r.push(parseInt(S[F], 16));
            }
            return r;
          }
          function vt(t) {
            return w.toByteArray(t);
          }
          function ut(t, r, i, y) {
            for (var p = 0; p < y && !(p + i >= r.length || p >= t.length); p++) r[p + i] = t[p];
            return p;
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
          f._augment = function(t) {
            return t._isBuffer = !0, t._get = t.get, t._set = t.set, t.get = B.get, t.set = B.set, t.write = B.write, t.toString = B.toString, t.toLocaleString = B.toString, t.toJSON = B.toJSON, t.copy = B.copy, t.slice = B.slice, t.readUInt8 = B.readUInt8, t.readUInt16LE = B.readUInt16LE, t.readUInt16BE = B.readUInt16BE, t.readUInt32LE = B.readUInt32LE, t.readUInt32BE = B.readUInt32BE, t.readInt8 = B.readInt8, t.readInt16LE = B.readInt16LE, t.readInt16BE = B.readInt16BE, t.readInt32LE = B.readInt32LE, t.readInt32BE = B.readInt32BE, t.readFloatLE = B.readFloatLE, t.readFloatBE = B.readFloatBE, t.readDoubleLE = B.readDoubleLE, t.readDoubleBE = B.readDoubleBE, t.writeUInt8 = B.writeUInt8, t.writeUInt16LE = B.writeUInt16LE, t.writeUInt16BE = B.writeUInt16BE, t.writeUInt32LE = B.writeUInt32LE, t.writeUInt32BE = B.writeUInt32BE, t.writeInt8 = B.writeInt8, t.writeInt16LE = B.writeInt16LE, t.writeInt16BE = B.writeInt16BE, t.writeInt32LE = B.writeInt32LE, t.writeInt32BE = B.writeInt32BE, t.writeFloatLE = B.writeFloatLE, t.writeFloatBE = B.writeFloatBE, t.writeDoubleLE = B.writeDoubleLE, t.writeDoubleBE = B.writeDoubleBE, t.fill = B.fill, t.inspect = B.inspect, t.toArrayBuffer = B.toArrayBuffer, t;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/buffer/index.js", "/node_modules/gulp-browserify/node_modules/buffer");
      }, { "base64-js": 2, buffer: 3, ieee754: 10, lYpoI2: 11 }], 4: [function(d, A, m) {
        (function(x, j, w, R, I, T, U, Y, P) {
          var w = d("buffer").Buffer, L = 4, f = new w(L);
          f.fill(0), A.exports = { hash: function(b, _, g, h) {
            for (var k = _(function(e, a) {
              e.length % L != 0 && (u = e.length + (L - e.length % L), e = w.concat([e, f], u));
              for (var u, N = [], M = a ? e.readInt32BE : e.readInt32LE, O = 0; O < e.length; O += L) N.push(M.call(e, O));
              return N;
            }(b = w.isBuffer(b) ? b : new w(b), h), 8 * b.length), _ = h, s = new w(g), c = _ ? s.writeInt32BE : s.writeInt32LE, n = 0; n < k.length; n++) c.call(s, k[n], 4 * n, !0);
            return s;
          } };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/helpers.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 5: [function(d, A, m) {
        (function(x, j, w, R, I, T, U, Y, P) {
          var w = d("buffer").Buffer, L = d("./sha"), f = d("./sha256"), b = d("./rng"), _ = { sha1: L, sha256: f, md5: d("./md5") }, g = 64, h = new w(g);
          function k(e, a) {
            var u = _[e = e || "sha1"], N = [];
            return u || s("algorithm:", e, "is not yet supported"), { update: function(M) {
              return w.isBuffer(M) || (M = new w(M)), N.push(M), M.length, this;
            }, digest: function(M) {
              var O = w.concat(N), O = a ? function(B, $, V) {
                w.isBuffer($) || ($ = new w($)), w.isBuffer(V) || (V = new w(V)), $.length > g ? $ = B($) : $.length < g && ($ = w.concat([$, h], g));
                for (var H = new w(g), D = new w(g), nt = 0; nt < g; nt++) H[nt] = 54 ^ $[nt], D[nt] = 92 ^ $[nt];
                return V = B(w.concat([H, V])), B(w.concat([D, V]));
              }(u, a, O) : u(O);
              return N = null, M ? O.toString(M) : O;
            } };
          }
          function s() {
            var e = [].slice.call(arguments).join(" ");
            throw new Error([e, "we accept pull requests", "http://github.com/dominictarr/crypto-browserify"].join(`
`));
          }
          h.fill(0), m.createHash = function(e) {
            return k(e);
          }, m.createHmac = k, m.randomBytes = function(e, a) {
            if (!a || !a.call) return new w(b(e));
            try {
              a.call(this, void 0, new w(b(e)));
            } catch (u) {
              a(u);
            }
          };
          var c, n = ["createCredentials", "createCipher", "createCipheriv", "createDecipher", "createDecipheriv", "createSign", "createVerify", "createDiffieHellman", "pbkdf2"], o = function(e) {
            m[e] = function() {
              s("sorry,", e, "is not implemented yet");
            };
          };
          for (c in n) o(n[c]);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/index.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./md5": 6, "./rng": 7, "./sha": 8, "./sha256": 9, buffer: 3, lYpoI2: 11 }], 6: [function(d, A, m) {
        (function(x, j, C, R, I, T, U, Y, P) {
          var w = d("./helpers");
          function L(s, c) {
            s[c >> 5] |= 128 << c % 32, s[14 + (c + 64 >>> 9 << 4)] = c;
            for (var n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, u = 0; u < s.length; u += 16) {
              var N = n, M = o, O = e, B = a, n = b(n, o, e, a, s[u + 0], 7, -680876936), a = b(a, n, o, e, s[u + 1], 12, -389564586), e = b(e, a, n, o, s[u + 2], 17, 606105819), o = b(o, e, a, n, s[u + 3], 22, -1044525330);
              n = b(n, o, e, a, s[u + 4], 7, -176418897), a = b(a, n, o, e, s[u + 5], 12, 1200080426), e = b(e, a, n, o, s[u + 6], 17, -1473231341), o = b(o, e, a, n, s[u + 7], 22, -45705983), n = b(n, o, e, a, s[u + 8], 7, 1770035416), a = b(a, n, o, e, s[u + 9], 12, -1958414417), e = b(e, a, n, o, s[u + 10], 17, -42063), o = b(o, e, a, n, s[u + 11], 22, -1990404162), n = b(n, o, e, a, s[u + 12], 7, 1804603682), a = b(a, n, o, e, s[u + 13], 12, -40341101), e = b(e, a, n, o, s[u + 14], 17, -1502002290), n = _(n, o = b(o, e, a, n, s[u + 15], 22, 1236535329), e, a, s[u + 1], 5, -165796510), a = _(a, n, o, e, s[u + 6], 9, -1069501632), e = _(e, a, n, o, s[u + 11], 14, 643717713), o = _(o, e, a, n, s[u + 0], 20, -373897302), n = _(n, o, e, a, s[u + 5], 5, -701558691), a = _(a, n, o, e, s[u + 10], 9, 38016083), e = _(e, a, n, o, s[u + 15], 14, -660478335), o = _(o, e, a, n, s[u + 4], 20, -405537848), n = _(n, o, e, a, s[u + 9], 5, 568446438), a = _(a, n, o, e, s[u + 14], 9, -1019803690), e = _(e, a, n, o, s[u + 3], 14, -187363961), o = _(o, e, a, n, s[u + 8], 20, 1163531501), n = _(n, o, e, a, s[u + 13], 5, -1444681467), a = _(a, n, o, e, s[u + 2], 9, -51403784), e = _(e, a, n, o, s[u + 7], 14, 1735328473), n = g(n, o = _(o, e, a, n, s[u + 12], 20, -1926607734), e, a, s[u + 5], 4, -378558), a = g(a, n, o, e, s[u + 8], 11, -2022574463), e = g(e, a, n, o, s[u + 11], 16, 1839030562), o = g(o, e, a, n, s[u + 14], 23, -35309556), n = g(n, o, e, a, s[u + 1], 4, -1530992060), a = g(a, n, o, e, s[u + 4], 11, 1272893353), e = g(e, a, n, o, s[u + 7], 16, -155497632), o = g(o, e, a, n, s[u + 10], 23, -1094730640), n = g(n, o, e, a, s[u + 13], 4, 681279174), a = g(a, n, o, e, s[u + 0], 11, -358537222), e = g(e, a, n, o, s[u + 3], 16, -722521979), o = g(o, e, a, n, s[u + 6], 23, 76029189), n = g(n, o, e, a, s[u + 9], 4, -640364487), a = g(a, n, o, e, s[u + 12], 11, -421815835), e = g(e, a, n, o, s[u + 15], 16, 530742520), n = h(n, o = g(o, e, a, n, s[u + 2], 23, -995338651), e, a, s[u + 0], 6, -198630844), a = h(a, n, o, e, s[u + 7], 10, 1126891415), e = h(e, a, n, o, s[u + 14], 15, -1416354905), o = h(o, e, a, n, s[u + 5], 21, -57434055), n = h(n, o, e, a, s[u + 12], 6, 1700485571), a = h(a, n, o, e, s[u + 3], 10, -1894986606), e = h(e, a, n, o, s[u + 10], 15, -1051523), o = h(o, e, a, n, s[u + 1], 21, -2054922799), n = h(n, o, e, a, s[u + 8], 6, 1873313359), a = h(a, n, o, e, s[u + 15], 10, -30611744), e = h(e, a, n, o, s[u + 6], 15, -1560198380), o = h(o, e, a, n, s[u + 13], 21, 1309151649), n = h(n, o, e, a, s[u + 4], 6, -145523070), a = h(a, n, o, e, s[u + 11], 10, -1120210379), e = h(e, a, n, o, s[u + 2], 15, 718787259), o = h(o, e, a, n, s[u + 9], 21, -343485551), n = k(n, N), o = k(o, M), e = k(e, O), a = k(a, B);
            }
            return Array(n, o, e, a);
          }
          function f(s, c, n, o, e, a) {
            return k((c = k(k(c, s), k(o, a))) << e | c >>> 32 - e, n);
          }
          function b(s, c, n, o, e, a, u) {
            return f(c & n | ~c & o, s, c, e, a, u);
          }
          function _(s, c, n, o, e, a, u) {
            return f(c & o | n & ~o, s, c, e, a, u);
          }
          function g(s, c, n, o, e, a, u) {
            return f(c ^ n ^ o, s, c, e, a, u);
          }
          function h(s, c, n, o, e, a, u) {
            return f(n ^ (c | ~o), s, c, e, a, u);
          }
          function k(s, c) {
            var n = (65535 & s) + (65535 & c);
            return (s >> 16) + (c >> 16) + (n >> 16) << 16 | 65535 & n;
          }
          A.exports = function(s) {
            return w.hash(s, L, 16);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/md5.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 7: [function(d, A, m) {
        (function(x, j, C, R, I, T, U, Y, P) {
          A.exports = function(w) {
            for (var L, f = new Array(w), b = 0; b < w; b++) (3 & b) == 0 && (L = 4294967296 * Math.random()), f[b] = L >>> ((3 & b) << 3) & 255;
            return f;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/rng.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 8: [function(d, A, m) {
        (function(x, j, C, R, I, T, U, Y, P) {
          var w = d("./helpers");
          function L(_, g) {
            _[g >> 5] |= 128 << 24 - g % 32, _[15 + (g + 64 >> 9 << 4)] = g;
            for (var h, k, s, c = Array(80), n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, u = -1009589776, N = 0; N < _.length; N += 16) {
              for (var M = n, O = o, B = e, $ = a, V = u, H = 0; H < 80; H++) {
                c[H] = H < 16 ? _[N + H] : b(c[H - 3] ^ c[H - 8] ^ c[H - 14] ^ c[H - 16], 1);
                var D = f(f(b(n, 5), (D = o, k = e, s = a, (h = H) < 20 ? D & k | ~D & s : !(h < 40) && h < 60 ? D & k | D & s | k & s : D ^ k ^ s)), f(f(u, c[H]), (h = H) < 20 ? 1518500249 : h < 40 ? 1859775393 : h < 60 ? -1894007588 : -899497514)), u = a, a = e, e = b(o, 30), o = n, n = D;
              }
              n = f(n, M), o = f(o, O), e = f(e, B), a = f(a, $), u = f(u, V);
            }
            return Array(n, o, e, a, u);
          }
          function f(_, g) {
            var h = (65535 & _) + (65535 & g);
            return (_ >> 16) + (g >> 16) + (h >> 16) << 16 | 65535 & h;
          }
          function b(_, g) {
            return _ << g | _ >>> 32 - g;
          }
          A.exports = function(_) {
            return w.hash(_, L, 20, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 9: [function(d, A, m) {
        (function(x, j, C, R, I, T, U, Y, P) {
          function w(g, h) {
            var k = (65535 & g) + (65535 & h);
            return (g >> 16) + (h >> 16) + (k >> 16) << 16 | 65535 & k;
          }
          function L(g, h) {
            var k, s = new Array(1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298), c = new Array(1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225), n = new Array(64);
            g[h >> 5] |= 128 << 24 - h % 32, g[15 + (h + 64 >> 9 << 4)] = h;
            for (var o, e, a = 0; a < g.length; a += 16) {
              for (var u = c[0], N = c[1], M = c[2], O = c[3], B = c[4], $ = c[5], V = c[6], H = c[7], D = 0; D < 64; D++) n[D] = D < 16 ? g[D + a] : w(w(w((e = n[D - 2], b(e, 17) ^ b(e, 19) ^ _(e, 10)), n[D - 7]), (e = n[D - 15], b(e, 7) ^ b(e, 18) ^ _(e, 3))), n[D - 16]), k = w(w(w(w(H, b(e = B, 6) ^ b(e, 11) ^ b(e, 25)), B & $ ^ ~B & V), s[D]), n[D]), o = w(b(o = u, 2) ^ b(o, 13) ^ b(o, 22), u & N ^ u & M ^ N & M), H = V, V = $, $ = B, B = w(O, k), O = M, M = N, N = u, u = w(k, o);
              c[0] = w(u, c[0]), c[1] = w(N, c[1]), c[2] = w(M, c[2]), c[3] = w(O, c[3]), c[4] = w(B, c[4]), c[5] = w($, c[5]), c[6] = w(V, c[6]), c[7] = w(H, c[7]);
            }
            return c;
          }
          var f = d("./helpers"), b = function(g, h) {
            return g >>> h | g << 32 - h;
          }, _ = function(g, h) {
            return g >>> h;
          };
          A.exports = function(g) {
            return f.hash(g, L, 32, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha256.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 10: [function(d, A, m) {
        (function(x, j, C, R, I, T, U, Y, P) {
          m.read = function(w, L, f, b, a) {
            var g, h, k = 8 * a - b - 1, s = (1 << k) - 1, c = s >> 1, n = -7, o = f ? a - 1 : 0, e = f ? -1 : 1, a = w[L + o];
            for (o += e, g = a & (1 << -n) - 1, a >>= -n, n += k; 0 < n; g = 256 * g + w[L + o], o += e, n -= 8) ;
            for (h = g & (1 << -n) - 1, g >>= -n, n += b; 0 < n; h = 256 * h + w[L + o], o += e, n -= 8) ;
            if (g === 0) g = 1 - c;
            else {
              if (g === s) return h ? NaN : 1 / 0 * (a ? -1 : 1);
              h += Math.pow(2, b), g -= c;
            }
            return (a ? -1 : 1) * h * Math.pow(2, g - b);
          }, m.write = function(w, L, f, b, _, u) {
            var h, k, s = 8 * u - _ - 1, c = (1 << s) - 1, n = c >> 1, o = _ === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, e = b ? 0 : u - 1, a = b ? 1 : -1, u = L < 0 || L === 0 && 1 / L < 0 ? 1 : 0;
            for (L = Math.abs(L), isNaN(L) || L === 1 / 0 ? (k = isNaN(L) ? 1 : 0, h = c) : (h = Math.floor(Math.log(L) / Math.LN2), L * (b = Math.pow(2, -h)) < 1 && (h--, b *= 2), 2 <= (L += 1 <= h + n ? o / b : o * Math.pow(2, 1 - n)) * b && (h++, b /= 2), c <= h + n ? (k = 0, h = c) : 1 <= h + n ? (k = (L * b - 1) * Math.pow(2, _), h += n) : (k = L * Math.pow(2, n - 1) * Math.pow(2, _), h = 0)); 8 <= _; w[f + e] = 255 & k, e += a, k /= 256, _ -= 8) ;
            for (h = h << _ | k, s += _; 0 < s; w[f + e] = 255 & h, e += a, h /= 256, s -= 8) ;
            w[f + e - a] |= 128 * u;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/ieee754/index.js", "/node_modules/gulp-browserify/node_modules/ieee754");
      }, { buffer: 3, lYpoI2: 11 }], 11: [function(d, A, m) {
        (function(x, j, C, R, I, T, U, Y, P) {
          var w, L, f;
          function b() {
          }
          (x = A.exports = {}).nextTick = (L = typeof window < "u" && window.setImmediate, f = typeof window < "u" && window.postMessage && window.addEventListener, L ? function(_) {
            return window.setImmediate(_);
          } : f ? (w = [], window.addEventListener("message", function(_) {
            var g = _.source;
            g !== window && g !== null || _.data !== "process-tick" || (_.stopPropagation(), 0 < w.length && w.shift()());
          }, !0), function(_) {
            w.push(_), window.postMessage("process-tick", "*");
          }) : function(_) {
            setTimeout(_, 0);
          }), x.title = "browser", x.browser = !0, x.env = {}, x.argv = [], x.on = b, x.addListener = b, x.once = b, x.off = b, x.removeListener = b, x.removeAllListeners = b, x.emit = b, x.binding = function(_) {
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
var zt = qt();
const Vt = /* @__PURE__ */ Wt(zt), Xt = `${tt}/library-changed`, Qt = `${tt}/setup`;
async function Zt(l) {
  if (!(await lt()).host) return;
  const v = localStorage.getItem(kt.SPELL_LIST_METADATA_KEY), A = JSON.parse(v ?? "[]").map(
    (m) => [m, Ot(`$.${m}`, !0)]
  ).filter(
    (m) => m[1] != null
  ).map(
    ([m, x]) => [m, Vt.sha1(x)]
  );
  W.broadcast.sendMessage(
    Qt,
    {
      type: "LOCAL_SPELLS_LIST",
      destination: l,
      localSpells: [],
      localSpellsList: A
    },
    { destination: "REMOTE" }
  );
}
Promise.resolve();
function te(l) {
  return typeof l.loop == "boolean" && Number.isFinite(l.volume) && l.volume >= 0 && l.volume <= 1 && Number.isFinite(l.start) && l.start >= 0 && (l.end === null || Number.isFinite(l.end) && l.end > l.start);
}
function ee(l) {
  if (l.length > 1200) throw Error("The audio URL is too long.");
  const v = new URL(l);
  if (v.protocol !== "https:" || v.username || v.password) throw Error("Use a public HTTPS audio URL.");
  if (Ut(v)) {
    const d = jt(v.href);
    if (!d) throw Error("Paste the Suno embed or song URL with its full song ID.");
    return d;
  }
  return (v.hostname === "www.dropbox.com" || v.hostname === "dropbox.com") && (v.searchParams.delete("dl"), v.searchParams.set("raw", "1")), v.href;
}
const xt = "https://rin-okay.github.io/motif-audio/", ne = [
  ["stillwater", "Stillwater", "music", "ambient", "loop, ambient, music", 8],
  ["lantern-lane", "Lantern Lane", "music", "town-themes", "loop, town, music", 12],
  ["iron-pulse", "Iron Pulse", "music", "combat", "loop, combat, music", 10],
  ["silver-bell", "Silver Bell", "effect", "combat", "bell, magic", 1.45],
  ["low-knock", "Low Knock", "effect", "others", "door, impact", 0.85],
  ["soft-sweep", "Soft Sweep", "effect", "others", "wind, motion", 1.15],
  ["lantern-mist", "Lantern Mist", "music", "ambient", "loop, ambient, bells", 12, xt + "music/lantern-mist.mp3"],
  ["fireball-explosion", "Fireball Explosion", "effect", "combat", "fire, explosion, magic", 1.65, xt + "sfx/fireball-explosion.mp3"]
], Nt = Object.fromEntries(ne.map(([l, v, d, A, m, x, j]) => [
  l,
  { name: v, audio: { url: j ?? Dt("audio/" + l + ".mp3"), category: d, folder: A, tags: m, duration: x, volume: 0.65, start: 0, end: null, loop: d === "music" } }
])), re = Object.keys(Nt);
function Ot(l, v = !1) {
  if (l.startsWith("$.")) {
    const d = l.substring(2), A = localStorage.getItem(
      v ? `${tt}/spells/${d}` : `${tt}/spells/${W.room.id}/${d}`
    );
    return A == null ? void 0 : JSON.parse(A);
  }
  return Nt[l];
}
const wt = tt + "/audio-settings", at = "motif-configuration", Ft = tt + "/settings/" + Gt.PLAYERS_CAN_CAST_SPELLS, bt = kt.SPELL_LIST_METADATA_KEY, oe = (l) => tt + "/spells/" + l, et = (l) => l !== null && typeof l == "object" && !Array.isArray(l), yt = (l) => typeof l == "boolean", it = (l) => typeof l == "string" && /^[\w-]{1,128}$/.test(l), mt = (l) => typeof l == "string" && l.trim().length > 0 && l.length <= 255, Bt = (l) => typeof l == "number" && Number.isFinite(l) && l >= 0 && l <= 1;
function J(l, v) {
  if (!l) throw Error(v);
}
function Rt() {
  const l = JSON.parse(localStorage.getItem(bt) ?? "[]");
  return Array.isArray(l) ? l.filter(it) : [];
}
async function ie(l, v) {
  J((await lt()).host, "Only the current host can export Motif configuration.");
  let d = null;
  if (await W.scene.isReady()) {
    const [j, C] = await Promise.all([W.scene.getMetadata(), l ?? W.scene.items.getItems(st)]);
    d = {
      ...$t(j),
      playersCanCast: j[Ft] === !0,
      listeners: Jt(C).map(({ tokenId: R, userId: I, name: T }) => ({ tokenId: R, userId: I, name: T }))
    };
  }
  const A = Object.fromEntries(Rt().flatMap((j) => {
    const C = Ot("$." + j, !0);
    return C ? [[j, C]] : [];
  })), { music: m = 0.7, effect: x = 0.85 } = v ?? JSON.parse(localStorage.getItem(wt) ?? "{}");
  return { type: at, version: 1, mix: { music: m, effect: x }, sounds: A, scene: d };
}
function Pt(l, v) {
  J(et(l) && l.type === at && l.version === 1, "Choose a Motif configuration backup."), J(et(l.mix) && Bt(l.mix.music) && Bt(l.mix.effect), "The backup has invalid mix levels."), J(et(l.sounds) && Object.keys(l.sounds).length <= 50, "The backup has an invalid sound library.");
  const d = l.mix, A = {};
  for (const [I, T] of Object.entries(l.sounds)) {
    J(/^[\w-]{1,80}$/.test(I) && !Object.hasOwn(Object.prototype, I) && et(T) && mt(T.name) && et(T.audio), "A sound definition is invalid.");
    const U = T.audio;
    J(typeof U.url == "string" && (U.category === "music" || U.category === "effect") && typeof U.tags == "string" && U.tags.length <= 120 && (U.folder === void 0 || typeof U.folder == "string" && U.folder.length <= 80) && (U.duration === void 0 || Number.isFinite(U.duration) && Number(U.duration) > 0) && te(U), "Invalid sound settings for " + T.name);
    const Y = ee(U.url);
    J(!jt(Y) || U.category === "music", "A Suno track must be in Music.");
    const { category: P, folder: w, duration: L, tags: f, volume: b, start: _, end: g, loop: h } = U;
    A[I] = { name: T.name, audio: { url: Y, category: P, folder: w, duration: L, tags: f, volume: b, start: _, end: g, loop: h } };
  }
  if (l.scene === null) return { type: at, version: 1, mix: d, sounds: A, scene: null };
  const m = l.scene;
  J(
    et(m) && yt(m.playersCanCast) && Array.isArray(m.triggers) && m.triggers.length <= 250 && Array.isArray(m.rules) && m.rules.length <= 250 && Array.isArray(m.listeners) && m.listeners.length <= 1e3,
    "The backup has invalid scene settings."
  );
  const x = /* @__PURE__ */ new Map();
  for (const I of m.triggers) {
    J(et(I) && it(I.id) && mt(I.name) && (I.kind === "line" || I.kind === "region") && Array.isArray(I.points) && I.points.length <= 64 && I.points.every((Y) => et(Y) && Number.isFinite(Y.x) && Number.isFinite(Y.y)) && Kt(I.kind, I.points), "Invalid trigger geometry.");
    const { kind: T, points: U } = I;
    x.set(I.id, { id: I.id, name: I.name, kind: T, points: U.map(({ x: Y, y: P }) => ({ x: Y, y: P })) });
  }
  J(x.size === m.triggers.length, "The backup has duplicate trigger IDs.");
  const j = /* @__PURE__ */ new Map(), C = /* @__PURE__ */ new Set([...re, ...v.concat(Object.keys(A)).map((I) => "$." + I)]);
  for (const I of m.rules) {
    J(et(I) && it(I.id) && typeof I.triggerId == "string" && typeof I.soundId == "string" && C.has(I.soundId) && yt(I.loop) && yt(I.ripple) && (I.audience === "all" || I.audience === "token") && Array.isArray(I.stopTags) && I.stopTags.length <= 100 && I.stopTags.every((h) => typeof h == "string" && h.length <= 120), "An automation has invalid settings.");
    const T = x.get(I.triggerId);
    J(T && ["none", ...At(T.kind)].includes(String(I.start)) && ["none", ...At(T.kind)].includes(String(I.stop)), "An automation references a missing trigger or event.");
    const { id: U, triggerId: Y, soundId: P, start: w, stop: L, loop: f, audience: b, ripple: _, stopTags: g } = I;
    j.set(U, { id: U, triggerId: Y, soundId: P, start: w, stop: L, loop: f, audience: b, ripple: _, stopTags: g });
  }
  J(j.size === m.rules.length, "The backup has duplicate automation IDs.");
  const R = /* @__PURE__ */ new Map();
  for (const I of m.listeners) {
    J(et(I) && it(I.tokenId) && it(I.userId) && mt(I.name), "A token listener is invalid.");
    const { tokenId: T, name: U, userId: Y } = I;
    R.set(T, { tokenId: T, name: U, userId: Y });
  }
  return J(R.size === m.listeners.length, "The backup has duplicate token listeners."), { type: at, version: 1, mix: d, sounds: A, scene: {
    triggers: [...x.values()],
    rules: [...j.values()],
    listeners: [...R.values()],
    playersCanCast: m.playersCanCast
  } };
}
function fe(l) {
  return Pt({ type: at, version: 1, sounds: l, mix: { music: 0.7, effect: 0.85 }, scene: null }, []).sounds;
}
function se(l, v) {
  const d = /* @__PURE__ */ new Map(), A = [], m = /* @__PURE__ */ new Set(), x = new Map(v.map((C) => [C.id, C]));
  for (const C of l)
    x.has(C.tokenId) && (d.set(C.tokenId, C.userId), m.add(C.tokenId));
  const j = /* @__PURE__ */ new Map();
  for (const { name: C } of l) j.set(C, (j.get(C) ?? 0) + 1);
  for (const C of l) {
    if (x.has(C.tokenId) || j.get(C.name) !== 1) continue;
    const R = v.filter((I) => I.name === C.name);
    R.length === 1 && !d.has(R[0].id) && (d.set(R[0].id, C.userId), m.add(C.tokenId));
  }
  for (const C of l) m.has(C.tokenId) || A.push(C.name);
  return { matches: d, skipped: A };
}
function ae(l, v) {
  var x;
  const d = Rt(), A = Pt(l, d), m = [.../* @__PURE__ */ new Set([...d, ...Object.keys(A.sounds)])];
  return J(m.length <= 50, "The combined library would exceed Motif’s 50 custom sounds."), { backup: A, ids: m, ...se(((x = A.scene) == null ? void 0 : x.listeners) ?? [], v) };
}
async function ce(l, v = () => !0, d, A = ["sounds", "mix", "scene"]) {
  var Y;
  const m = A.includes("sounds"), x = A.includes("mix");
  J((await lt()).host, "Only the current host can import Motif configuration.");
  let j = !1;
  const C = W.scene.onReadyChange(() => {
    j = !0;
  }), R = /* @__PURE__ */ new Map(), I = {};
  let T = !1;
  function U(P, w) {
    R.set(P, localStorage.getItem(P)), localStorage.setItem(P, JSON.stringify(w));
  }
  try {
    const P = await W.scene.isReady(), w = P ? await W.scene.items.getItems(st) : [], { backup: L, ids: f, matches: b } = ae(l, w);
    if (d) {
      const g = await ie(w);
      J(JSON.stringify(g) === JSON.stringify(d), "Motif data changed. Preview the backup again.");
    }
    J(!L.scene || P, "Open a scene before importing this backup’s automations.");
    const _ = m ? { [bt]: f } : {};
    if (A.includes("scene") && L.scene) {
      const { triggers: g, rules: h, playersCanCast: k } = L.scene;
      for (const s of g) _[Ct + s.id] = s;
      for (const s of h) _[Tt + s.id] = s;
      _[Ft] = k;
    }
    if (P) {
      const g = await W.scene.getMetadata();
      for (const h of Object.keys(_)) I[h] = g[h];
    }
    if (J((await lt()).host && !j && v(), "The scene or your GM access changed."), m) {
      for (const [g, h] of Object.entries(L.sounds)) U(oe(g), h);
      U(bt, f);
    }
    if (x && U(wt, L.mix), P && Object.keys(_).length && (await W.scene.setMetadata(_), T = !0, J(!j && v(), "The scene changed during import."), A.includes("scene") && b.size && await W.scene.items.updateItems([...b.keys()], (g) => {
      J(!j && v(), "The scene changed during import.");
      const h = new Set(g.filter(st).map((k) => k.id));
      J([...b.keys()].every((k) => h.has(k)), "A Motif listener token disappeared.");
      for (const k of g) st(k) && (k.metadata[Mt] = { userId: b.get(k.id) });
    })), P && m)
      try {
        await Zt("all");
      } catch (g) {
        console.warn(g);
      }
    return await Promise.allSettled([
      ...m ? [W.broadcast.sendMessage(Xt, {}, { destination: "LOCAL" })] : [],
      ...x ? [W.broadcast.sendMessage(wt, {}, { destination: "LOCAL" })] : []
    ]), { mix: L.mix, unmatched: (((Y = L.scene) == null ? void 0 : Y.listeners.length) ?? 0) - b.size };
  } catch (P) {
    T && !j && await W.scene.setMetadata(I).catch(console.warn);
    for (const [w, L] of R)
      try {
        L === null ? localStorage.removeItem(w) : localStorage.setItem(w, L);
      } catch (f) {
        console.warn(f);
      }
    throw P;
  } finally {
    C();
  }
}
export {
  ce as applyMotifConfiguration,
  ae as planMotifConfiguration,
  ie as snapshotMotifConfiguration,
  fe as validateHostedSounds
};

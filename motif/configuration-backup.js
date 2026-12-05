import W from "../obr.js";
const At = (u) => typeof u == "number" && Number.isFinite(u) && u >= 0 && u <= 100;
function Ct(u) {
  const h = u;
  return !!(h && typeof h.sourceId == "string" && h.sourceId.length > 0 && h.sourceId.length <= 128 && typeof h.radius == "number" && Number.isFinite(h.radius) && h.radius >= 0.1 && h.radius <= 1e3 && typeof h.walls == "boolean");
}
function $t(u) {
  const h = u;
  return !!(Ct(u) && h && At(h.min) && At(h.max) && h.min <= h.max);
}
function Jt(u) {
  return typeof u == "number" && Number.isFinite(u) && u >= 1 && u <= 3600;
}
async function dt(u) {
  const [h, d, A, b, k] = await Promise.all([
    W.player.getId(),
    W.player.getRole(),
    W.player.getConnectionId(),
    W.party.getPlayers(),
    W.room.getMetadata()
  ]), j = [{ id: h, connectionId: A, role: d }, ...b.filter((C) => C.connectionId !== A)], T = k["chat.overhead.hosting.v1"], P = j.filter((C) => C.role === "GM").sort((C, U) => C.id.localeCompare(U.id) || C.connectionId.localeCompare(U.connectionId)), w = T ? T.ready && typeof T.expires == "number" && T.expires > Date.now() ? P.find((C) => C.id === T.host && C.connectionId === T.connection) : void 0 : P[0];
  return { host: (w == null ? void 0 : w.connectionId) === A, actor: j.find((C) => C.connectionId === A), self: A, gm: w };
}
const tt = "io.github.rin-okay.motif-v2", Ht = new URL("/owlbear-overhead-chat/motif/", window.location.origin).href, Kt = (u) => new URL(u, Ht).href, Tt = {
  SPELL_LIST_METADATA_KEY: `${tt}/spell-list`
}, Mt = tt + "/trigger/", Ut = tt + "/rule/", jt = tt + "/audio-token";
function Gt(u) {
  const h = Object.entries(u).flatMap(([b, k]) => b.startsWith(Mt) && k ? [k] : []), d = new Set(h.map((b) => b.id)), A = Object.entries(u).flatMap(([b, k]) => b.startsWith(Ut) && k && d.has(k.triggerId) ? [k] : []);
  return { triggers: h, rules: A };
}
function st(u) {
  return u.layer === "CHARACTER" && u.type === "IMAGE";
}
function Wt(u) {
  return u.flatMap((h) => {
    const d = h.metadata[jt];
    return st(h) && (d != null && d.userId) ? [{
      tokenId: h.id,
      userId: d.userId,
      name: h.name || "Character",
      position: h.position
    }] : [];
  });
}
function St(u) {
  return u === "line" ? ["cross"] : ["enter", "exit"];
}
const rt = 1e-7, gt = (u, h) => ({ x: u.x - h.x, y: u.y - h.y }), lt = (u, h) => u.x * h.y - u.y * h.x, xt = (u, h) => Math.hypot(u.x - h.x, u.y - h.y) < rt;
function qt(u, h, d, A) {
  const b = gt(h, u), k = gt(A, d), j = gt(d, u), T = lt(b, k);
  if (Math.abs(T) < rt) return;
  const P = lt(j, k) / T, w = lt(j, b) / T;
  if (P >= -rt && P <= 1 + rt && w >= -rt && w <= 1 + rt)
    return Math.max(0, Math.min(1, P));
}
function zt(u, h) {
  if (!h.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y))) return !1;
  if (u === "line") return h.length === 2 && !xt(h[0], h[1]);
  if (h.length < 3 || h.length > 64 || h.some((d, A) => h.slice(A + 1).some((b) => xt(d, b)))) return !1;
  for (let d = 0; d < h.length; d++)
    for (let A = d + 2; A < h.length; A++)
      if (!(d === 0 && A === h.length - 1) && qt(h[d], h[(d + 1) % h.length], h[A], h[(A + 1) % h.length]) !== void 0)
        return !1;
  return Math.abs(h.reduce((d, A, b) => d + lt(A, h[(b + 1) % h.length]), 0)) > rt;
}
function Nt(u) {
  return u.hostname === "suno.com" || u.hostname === "www.suno.com";
}
function Ot(u) {
  var A;
  let h;
  try {
    h = new URL(u);
  } catch {
    return;
  }
  if (h.protocol !== "https:" || h.username || h.password || h.port || !Nt(h)) return;
  const d = (A = /^\/(?:embed|song)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(h.pathname)) == null ? void 0 : A[1];
  return d ? "https://suno.com/embed/" + d.toLowerCase() : void 0;
}
const Vt = {
  PLAYERS_CAN_CAST_SPELLS: "players-cast-spells"
};
function Xt(u) {
  return u && u.__esModule && Object.prototype.hasOwnProperty.call(u, "default") ? u.default : u;
}
function ct(u) {
  throw new Error('Could not dynamically require "' + u + '". Please configure the dynamicRequireTargets or/and ignoreDynamicRequires option of @rollup/plugin-commonjs appropriately for this require call to work.');
}
var mt = { exports: {} }, Lt;
function Qt() {
  return Lt || (Lt = 1, function(u, h) {
    (function(d) {
      u.exports = d();
    })(function() {
      return function d(A, b, k) {
        function j(w, C) {
          if (!b[w]) {
            if (!A[w]) {
              var U = typeof ct == "function" && ct;
              if (!C && U) return U(w, !0);
              if (T) return T(w, !0);
              throw new Error("Cannot find module '" + w + "'");
            }
            C = b[w] = { exports: {} }, A[w][0].call(C.exports, function(Y) {
              var R = A[w][1][Y];
              return j(R || Y);
            }, C, C.exports, d, A, b, k);
          }
          return b[w].exports;
        }
        for (var T = typeof ct == "function" && ct, P = 0; P < k.length; P++) j(k[P]);
        return j;
      }({ 1: [function(d, A, b) {
        (function(k, j, T, P, w, C, U, Y, R) {
          var v = d("crypto");
          function x(s, l) {
            l = _(s, l);
            var n;
            return (n = l.algorithm !== "passthrough" ? v.createHash(l.algorithm) : new L()).write === void 0 && (n.write = n.update, n.end = n.update), g(l, n).dispatch(s), n.update || n.end(""), n.digest ? n.digest(l.encoding === "buffer" ? void 0 : l.encoding) : (s = n.read(), l.encoding !== "buffer" ? s.toString(l.encoding) : s);
          }
          (b = A.exports = x).sha1 = function(s) {
            return x(s);
          }, b.keys = function(s) {
            return x(s, { excludeValues: !0, algorithm: "sha1", encoding: "hex" });
          }, b.MD5 = function(s) {
            return x(s, { algorithm: "md5", encoding: "hex" });
          }, b.keysMD5 = function(s) {
            return x(s, { algorithm: "md5", encoding: "hex", excludeValues: !0 });
          };
          var f = v.getHashes ? v.getHashes().slice() : ["sha1", "md5"], I = (f.push("passthrough"), ["buffer", "hex", "binary", "base64"]);
          function _(s, l) {
            var n = {};
            if (n.algorithm = (l = l || {}).algorithm || "sha1", n.encoding = l.encoding || "hex", n.excludeValues = !!l.excludeValues, n.algorithm = n.algorithm.toLowerCase(), n.encoding = n.encoding.toLowerCase(), n.ignoreUnknown = l.ignoreUnknown === !0, n.respectType = l.respectType !== !1, n.respectFunctionNames = l.respectFunctionNames !== !1, n.respectFunctionProperties = l.respectFunctionProperties !== !1, n.unorderedArrays = l.unorderedArrays === !0, n.unorderedSets = l.unorderedSets !== !1, n.unorderedObjects = l.unorderedObjects !== !1, n.replacer = l.replacer || void 0, n.excludeKeys = l.excludeKeys || void 0, s === void 0) throw new Error("Object argument required.");
            for (var o = 0; o < f.length; ++o) f[o].toLowerCase() === n.algorithm.toLowerCase() && (n.algorithm = f[o]);
            if (f.indexOf(n.algorithm) === -1) throw new Error('Algorithm "' + n.algorithm + '"  not supported. supported values: ' + f.join(", "));
            if (I.indexOf(n.encoding) === -1 && n.algorithm !== "passthrough") throw new Error('Encoding "' + n.encoding + '"  not supported. supported values: ' + I.join(", "));
            return n;
          }
          function p(s) {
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
              var a, c = Object.prototype.toString.call(e), N = /\[object (.*)\]/i.exec(c);
              if (N = (N = N ? N[1] : "unknown:[" + c + "]").toLowerCase(), 0 <= (c = n.indexOf(e))) return this.dispatch("[CIRCULAR:" + c + "]");
              if (n.push(e), T !== void 0 && T.isBuffer && T.isBuffer(e)) return o("buffer:"), o(e);
              if (N === "object" || N === "function" || N === "asyncfunction") return c = Object.keys(e), s.unorderedObjects && (c = c.sort()), s.respectType === !1 || p(e) || c.splice(0, 0, "prototype", "__proto__", "constructor"), s.excludeKeys && (c = c.filter(function(M) {
                return !s.excludeKeys(M);
              })), o("object:" + c.length + ":"), a = this, c.forEach(function(M) {
                a.dispatch(M), o(":"), s.excludeValues || a.dispatch(e[M]), o(",");
              });
              if (!this["_" + N]) {
                if (s.ignoreUnknown) return o("[" + N + "]");
                throw new Error('Unknown object type "' + N + '"');
              }
              this["_" + N](e);
            }, _array: function(e, M) {
              M = M !== void 0 ? M : s.unorderedArrays !== !1;
              var c = this;
              if (o("array:" + e.length + ":"), !M || e.length <= 1) return e.forEach(function(O) {
                return c.dispatch(O);
              });
              var N = [], M = e.map(function(O) {
                var B = new L(), J = n.slice();
                return g(s, B, J).dispatch(O), N = N.concat(J.slice(n.length)), B.read().toString();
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
              o("fn:"), p(e) ? this.dispatch("[native]") : this.dispatch(e.toString()), s.respectFunctionNames !== !1 && this.dispatch("function-name:" + String(e.name)), s.respectFunctionProperties && this._object(e);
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
          function L() {
            return { buf: "", write: function(s) {
              this.buf += s;
            }, end: function(s) {
              this.buf += s;
            }, read: function() {
              return this.buf;
            } };
          }
          b.writeToStream = function(s, l, n) {
            return n === void 0 && (n = l, l = {}), g(l = _(s, l), n).dispatch(s);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/fake_9a5aa49d.js", "/");
      }, { buffer: 3, crypto: 5, lYpoI2: 11 }], 2: [function(d, A, b) {
        (function(k, j, T, P, w, C, U, Y, R) {
          (function(v) {
            var x = typeof Uint8Array < "u" ? Uint8Array : Array, f = 43, I = 47, _ = 48, p = 97, g = 65, L = 45, s = 95;
            function l(n) {
              return n = n.charCodeAt(0), n === f || n === L ? 62 : n === I || n === s ? 63 : n < _ ? -1 : n < _ + 10 ? n - _ + 26 + 26 : n < g + 26 ? n - g : n < p + 26 ? n - p + 26 : void 0;
            }
            v.toByteArray = function(n) {
              var o, e;
              if (0 < n.length % 4) throw new Error("Invalid string. Length must be a multiple of 4");
              var a = n.length, a = n.charAt(a - 2) === "=" ? 2 : n.charAt(a - 1) === "=" ? 1 : 0, c = new x(3 * n.length / 4 - a), N = 0 < a ? n.length - 4 : n.length, M = 0;
              function O(B) {
                c[M++] = B;
              }
              for (o = 0; o < N; o += 4, 0) O((16711680 & (e = l(n.charAt(o)) << 18 | l(n.charAt(o + 1)) << 12 | l(n.charAt(o + 2)) << 6 | l(n.charAt(o + 3)))) >> 16), O((65280 & e) >> 8), O(255 & e);
              return a == 2 ? O(255 & (e = l(n.charAt(o)) << 2 | l(n.charAt(o + 1)) >> 4)) : a == 1 && (O((e = l(n.charAt(o)) << 10 | l(n.charAt(o + 1)) << 4 | l(n.charAt(o + 2)) >> 2) >> 8 & 255), O(255 & e)), c;
            }, v.fromByteArray = function(n) {
              var o, e, a, c, N = n.length % 3, M = "";
              function O(B) {
                return "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".charAt(B);
              }
              for (o = 0, a = n.length - N; o < a; o += 3) e = (n[o] << 16) + (n[o + 1] << 8) + n[o + 2], M += O((c = e) >> 18 & 63) + O(c >> 12 & 63) + O(c >> 6 & 63) + O(63 & c);
              switch (N) {
                case 1:
                  M = (M += O((e = n[n.length - 1]) >> 2)) + O(e << 4 & 63) + "==";
                  break;
                case 2:
                  M = (M = (M += O((e = (n[n.length - 2] << 8) + n[n.length - 1]) >> 10)) + O(e >> 4 & 63)) + O(e << 2 & 63) + "=";
              }
              return M;
            };
          })(b === void 0 ? this.base64js = {} : b);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/base64-js/lib/b64.js", "/node_modules/gulp-browserify/node_modules/base64-js/lib");
      }, { buffer: 3, lYpoI2: 11 }], 3: [function(d, A, b) {
        (function(k, j, f, P, w, C, U, Y, R) {
          var v = d("base64-js"), x = d("ieee754");
          function f(t, r, i) {
            if (!(this instanceof f)) return new f(t, r, i);
            var y, m, S, F, K = typeof t;
            if (r === "base64" && K == "string") for (t = (F = t).trim ? F.trim() : F.replace(/^\s+|\s+$/g, ""); t.length % 4 != 0; ) t += "=";
            if (K == "number") y = V(t);
            else if (K == "string") y = f.byteLength(t, r);
            else {
              if (K != "object") throw new Error("First argument needs to be a number, array or string.");
              y = V(t.length);
            }
            if (f._useTypedArrays ? m = f._augment(new Uint8Array(y)) : ((m = this).length = y, m._isBuffer = !0), f._useTypedArrays && typeof t.byteLength == "number") m._set(t);
            else if (H(F = t) || f.isBuffer(F) || F && typeof F == "object" && typeof F.length == "number") for (S = 0; S < y; S++) f.isBuffer(t) ? m[S] = t.readUInt8(S) : m[S] = t[S];
            else if (K == "string") m.write(t, 0, r);
            else if (K == "number" && !f._useTypedArrays && !i) for (S = 0; S < y; S++) m[S] = 0;
            return m;
          }
          function I(t, r, i, y) {
            return f._charsWritten = ut(function(m) {
              for (var S = [], F = 0; F < m.length; F++) S.push(255 & m.charCodeAt(F));
              return S;
            }(r), t, i, y);
          }
          function _(t, r, i, y) {
            return f._charsWritten = ut(function(m) {
              for (var S, F, K = [], q = 0; q < m.length; q++) F = m.charCodeAt(q), S = F >> 8, F = F % 256, K.push(F), K.push(S);
              return K;
            }(r), t, i, y);
          }
          function p(t, r, i) {
            var y = "";
            i = Math.min(t.length, i);
            for (var m = r; m < i; m++) y += String.fromCharCode(t[m]);
            return y;
          }
          function g(t, r, i, S) {
            S || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length"));
            var m, S = t.length;
            if (!(S <= r)) return i ? (m = t[r], r + 1 < S && (m |= t[r + 1] << 8)) : (m = t[r] << 8, r + 1 < S && (m |= t[r + 1])), m;
          }
          function L(t, r, i, S) {
            S || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length"));
            var m, S = t.length;
            if (!(S <= r)) return i ? (r + 2 < S && (m = t[r + 2] << 16), r + 1 < S && (m |= t[r + 1] << 8), m |= t[r], r + 3 < S && (m += t[r + 3] << 24 >>> 0)) : (r + 1 < S && (m = t[r + 1] << 16), r + 2 < S && (m |= t[r + 2] << 8), r + 3 < S && (m |= t[r + 3]), m += t[r] << 24 >>> 0), m;
          }
          function s(t, r, i, y) {
            if (y || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return y = g(t, r, i, !0), 32768 & y ? -1 * (65535 - y + 1) : y;
          }
          function l(t, r, i, y) {
            if (y || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return y = L(t, r, i, !0), 2147483648 & y ? -1 * (4294967295 - y + 1) : y;
          }
          function n(t, r, i, y) {
            return y || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 3 < t.length, "Trying to read beyond buffer length")), x.read(t, r, i, 23, 4);
          }
          function o(t, r, i, y) {
            return y || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 7 < t.length, "Trying to read beyond buffer length")), x.read(t, r, i, 52, 8);
          }
          function e(t, r, i, y, m) {
            if (m || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "trying to write beyond buffer length"), ht(r, 65535)), m = t.length, !(m <= i)) for (var S = 0, F = Math.min(m - i, 2); S < F; S++) t[i + S] = (r & 255 << 8 * (y ? S : 1 - S)) >>> 8 * (y ? S : 1 - S);
          }
          function a(t, r, i, y, m) {
            if (m || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "trying to write beyond buffer length"), ht(r, 4294967295)), m = t.length, !(m <= i)) for (var S = 0, F = Math.min(m - i, 4); S < F; S++) t[i + S] = r >>> 8 * (y ? S : 3 - S) & 255;
          }
          function c(t, r, i, y, m) {
            m || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "Trying to write beyond buffer length"), pt(r, 32767, -32768)), t.length <= i || e(t, 0 <= r ? r : 65535 + r + 1, i, y, m);
          }
          function N(t, r, i, y, m) {
            m || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), pt(r, 2147483647, -2147483648)), t.length <= i || a(t, 0 <= r ? r : 4294967295 + r + 1, i, y, m);
          }
          function M(t, r, i, y, m) {
            m || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), _t(r, 34028234663852886e22, -34028234663852886e22)), t.length <= i || x.write(t, r, i, y, 23, 4);
          }
          function O(t, r, i, y, m) {
            m || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 7 < t.length, "Trying to write beyond buffer length"), _t(r, 17976931348623157e292, -17976931348623157e292)), t.length <= i || x.write(t, r, i, y, 52, 8);
          }
          b.Buffer = f, b.SlowBuffer = f, b.INSPECT_MAX_BYTES = 50, f.poolSize = 8192, f._useTypedArrays = function() {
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
            if (typeof r != "number") for (m = r = 0; m < t.length; m++) r += t[m].length;
            for (var i = new f(r), y = 0, m = 0; m < t.length; m++) {
              var S = t[m];
              S.copy(i, y), y += S.length;
            }
            return i;
          }, f.prototype.write = function(t, r, i, y) {
            isFinite(r) ? isFinite(i) || (y = i, i = void 0) : (q = y, y = r, r = i, i = q), r = Number(r) || 0;
            var m, S, F, K, q = this.length - r;
            switch ((!i || q < (i = Number(i))) && (i = q), y = String(y || "utf8").toLowerCase()) {
              case "hex":
                m = function(Z, X, Q, z) {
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
                S = this, F = r, K = i, m = f._charsWritten = ut(nt(t), S, F, K);
                break;
              case "ascii":
              case "binary":
                m = I(this, t, r, i);
                break;
              case "base64":
                S = this, F = r, K = i, m = f._charsWritten = ut(vt(t), S, F, K);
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
          }, f.prototype.toString = function(t, r, i) {
            var y, m, S, F, K = this;
            if (t = String(t || "utf8").toLowerCase(), r = Number(r) || 0, (i = i !== void 0 ? Number(i) : K.length) === r) return "";
            switch (t) {
              case "hex":
                y = function(q, Z, X) {
                  var Q = q.length;
                  (!Z || Z < 0) && (Z = 0), (!X || X < 0 || Q < X) && (X = Q);
                  for (var z = "", G = Z; G < X; G++) z += $(q[G]);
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
                y = p(K, r, i);
                break;
              case "base64":
                m = K, F = i, y = (S = r) === 0 && F === m.length ? v.fromByteArray(m) : v.fromByteArray(m.slice(S, F));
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
              var m = (y = t.length - r < y - i ? t.length - r + i : y) - i;
              if (m < 100 || !f._useTypedArrays) for (var S = 0; S < m; S++) t[S + r] = this[S + i];
              else t._set(this.subarray(i, i + m), r);
            }
          }, f.prototype.slice = function(t, r) {
            var i = this.length;
            if (t = J(t, i, 0), r = J(r, i, i), f._useTypedArrays) return f._augment(this.subarray(t, r));
            for (var y = r - t, m = new f(y, void 0, !0), S = 0; S < y; S++) m[S] = this[S + t];
            return m;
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
            return L(this, t, !0, r);
          }, f.prototype.readUInt32BE = function(t, r) {
            return L(this, t, !1, r);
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
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "trying to write beyond buffer length"), ht(t, 255)), r >= this.length || (this[r] = t);
          }, f.prototype.writeUInt16LE = function(t, r, i) {
            e(this, t, r, !0, i);
          }, f.prototype.writeUInt16BE = function(t, r, i) {
            e(this, t, r, !1, i);
          }, f.prototype.writeUInt32LE = function(t, r, i) {
            a(this, t, r, !0, i);
          }, f.prototype.writeUInt32BE = function(t, r, i) {
            a(this, t, r, !1, i);
          }, f.prototype.writeInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "Trying to write beyond buffer length"), pt(t, 127, -128)), r >= this.length || (0 <= t ? this.writeUInt8(t, r, i) : this.writeUInt8(255 + t + 1, r, i));
          }, f.prototype.writeInt16LE = function(t, r, i) {
            c(this, t, r, !0, i);
          }, f.prototype.writeInt16BE = function(t, r, i) {
            c(this, t, r, !1, i);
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
            for (var t = [], r = this.length, i = 0; i < r; i++) if (t[i] = $(this[i]), i === b.INSPECT_MAX_BYTES) {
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
          function $(t) {
            return t < 16 ? "0" + t.toString(16) : t.toString(16);
          }
          function nt(t) {
            for (var r = [], i = 0; i < t.length; i++) {
              var y = t.charCodeAt(i);
              if (y <= 127) r.push(t.charCodeAt(i));
              else for (var m = i, S = (55296 <= y && y <= 57343 && i++, encodeURIComponent(t.slice(m, i + 1)).substr(1).split("%")), F = 0; F < S.length; F++) r.push(parseInt(S[F], 16));
            }
            return r;
          }
          function vt(t) {
            return v.toByteArray(t);
          }
          function ut(t, r, i, y) {
            for (var m = 0; m < y && !(m + i >= r.length || m >= t.length); m++) r[m + i] = t[m];
            return m;
          }
          function It(t) {
            try {
              return decodeURIComponent(t);
            } catch {
              return "�";
            }
          }
          function ht(t, r) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(0 <= t, "specified a negative value for writing an unsigned value"), E(t <= r, "value is larger than maximum value for type"), E(Math.floor(t) === t, "value has a fractional component");
          }
          function pt(t, r, i) {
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
      }, { "base64-js": 2, buffer: 3, ieee754: 10, lYpoI2: 11 }], 4: [function(d, A, b) {
        (function(k, j, v, P, w, C, U, Y, R) {
          var v = d("buffer").Buffer, x = 4, f = new v(x);
          f.fill(0), A.exports = { hash: function(I, _, p, g) {
            for (var L = _(function(e, a) {
              e.length % x != 0 && (c = e.length + (x - e.length % x), e = v.concat([e, f], c));
              for (var c, N = [], M = a ? e.readInt32BE : e.readInt32LE, O = 0; O < e.length; O += x) N.push(M.call(e, O));
              return N;
            }(I = v.isBuffer(I) ? I : new v(I), g), 8 * I.length), _ = g, s = new v(p), l = _ ? s.writeInt32BE : s.writeInt32LE, n = 0; n < L.length; n++) l.call(s, L[n], 4 * n, !0);
            return s;
          } };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/helpers.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 5: [function(d, A, b) {
        (function(k, j, v, P, w, C, U, Y, R) {
          var v = d("buffer").Buffer, x = d("./sha"), f = d("./sha256"), I = d("./rng"), _ = { sha1: x, sha256: f, md5: d("./md5") }, p = 64, g = new v(p);
          function L(e, a) {
            var c = _[e = e || "sha1"], N = [];
            return c || s("algorithm:", e, "is not yet supported"), { update: function(M) {
              return v.isBuffer(M) || (M = new v(M)), N.push(M), M.length, this;
            }, digest: function(M) {
              var O = v.concat(N), O = a ? function(B, J, V) {
                v.isBuffer(J) || (J = new v(J)), v.isBuffer(V) || (V = new v(V)), J.length > p ? J = B(J) : J.length < p && (J = v.concat([J, g], p));
                for (var H = new v(p), $ = new v(p), nt = 0; nt < p; nt++) H[nt] = 54 ^ J[nt], $[nt] = 92 ^ J[nt];
                return V = B(v.concat([H, V])), B(v.concat([$, V]));
              }(c, a, O) : c(O);
              return N = null, M ? O.toString(M) : O;
            } };
          }
          function s() {
            var e = [].slice.call(arguments).join(" ");
            throw new Error([e, "we accept pull requests", "http://github.com/dominictarr/crypto-browserify"].join(`
`));
          }
          g.fill(0), b.createHash = function(e) {
            return L(e);
          }, b.createHmac = L, b.randomBytes = function(e, a) {
            if (!a || !a.call) return new v(I(e));
            try {
              a.call(this, void 0, new v(I(e)));
            } catch (c) {
              a(c);
            }
          };
          var l, n = ["createCredentials", "createCipher", "createCipheriv", "createDecipher", "createDecipheriv", "createSign", "createVerify", "createDiffieHellman", "pbkdf2"], o = function(e) {
            b[e] = function() {
              s("sorry,", e, "is not implemented yet");
            };
          };
          for (l in n) o(n[l]);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/index.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./md5": 6, "./rng": 7, "./sha": 8, "./sha256": 9, buffer: 3, lYpoI2: 11 }], 6: [function(d, A, b) {
        (function(k, j, T, P, w, C, U, Y, R) {
          var v = d("./helpers");
          function x(s, l) {
            s[l >> 5] |= 128 << l % 32, s[14 + (l + 64 >>> 9 << 4)] = l;
            for (var n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, c = 0; c < s.length; c += 16) {
              var N = n, M = o, O = e, B = a, n = I(n, o, e, a, s[c + 0], 7, -680876936), a = I(a, n, o, e, s[c + 1], 12, -389564586), e = I(e, a, n, o, s[c + 2], 17, 606105819), o = I(o, e, a, n, s[c + 3], 22, -1044525330);
              n = I(n, o, e, a, s[c + 4], 7, -176418897), a = I(a, n, o, e, s[c + 5], 12, 1200080426), e = I(e, a, n, o, s[c + 6], 17, -1473231341), o = I(o, e, a, n, s[c + 7], 22, -45705983), n = I(n, o, e, a, s[c + 8], 7, 1770035416), a = I(a, n, o, e, s[c + 9], 12, -1958414417), e = I(e, a, n, o, s[c + 10], 17, -42063), o = I(o, e, a, n, s[c + 11], 22, -1990404162), n = I(n, o, e, a, s[c + 12], 7, 1804603682), a = I(a, n, o, e, s[c + 13], 12, -40341101), e = I(e, a, n, o, s[c + 14], 17, -1502002290), n = _(n, o = I(o, e, a, n, s[c + 15], 22, 1236535329), e, a, s[c + 1], 5, -165796510), a = _(a, n, o, e, s[c + 6], 9, -1069501632), e = _(e, a, n, o, s[c + 11], 14, 643717713), o = _(o, e, a, n, s[c + 0], 20, -373897302), n = _(n, o, e, a, s[c + 5], 5, -701558691), a = _(a, n, o, e, s[c + 10], 9, 38016083), e = _(e, a, n, o, s[c + 15], 14, -660478335), o = _(o, e, a, n, s[c + 4], 20, -405537848), n = _(n, o, e, a, s[c + 9], 5, 568446438), a = _(a, n, o, e, s[c + 14], 9, -1019803690), e = _(e, a, n, o, s[c + 3], 14, -187363961), o = _(o, e, a, n, s[c + 8], 20, 1163531501), n = _(n, o, e, a, s[c + 13], 5, -1444681467), a = _(a, n, o, e, s[c + 2], 9, -51403784), e = _(e, a, n, o, s[c + 7], 14, 1735328473), n = p(n, o = _(o, e, a, n, s[c + 12], 20, -1926607734), e, a, s[c + 5], 4, -378558), a = p(a, n, o, e, s[c + 8], 11, -2022574463), e = p(e, a, n, o, s[c + 11], 16, 1839030562), o = p(o, e, a, n, s[c + 14], 23, -35309556), n = p(n, o, e, a, s[c + 1], 4, -1530992060), a = p(a, n, o, e, s[c + 4], 11, 1272893353), e = p(e, a, n, o, s[c + 7], 16, -155497632), o = p(o, e, a, n, s[c + 10], 23, -1094730640), n = p(n, o, e, a, s[c + 13], 4, 681279174), a = p(a, n, o, e, s[c + 0], 11, -358537222), e = p(e, a, n, o, s[c + 3], 16, -722521979), o = p(o, e, a, n, s[c + 6], 23, 76029189), n = p(n, o, e, a, s[c + 9], 4, -640364487), a = p(a, n, o, e, s[c + 12], 11, -421815835), e = p(e, a, n, o, s[c + 15], 16, 530742520), n = g(n, o = p(o, e, a, n, s[c + 2], 23, -995338651), e, a, s[c + 0], 6, -198630844), a = g(a, n, o, e, s[c + 7], 10, 1126891415), e = g(e, a, n, o, s[c + 14], 15, -1416354905), o = g(o, e, a, n, s[c + 5], 21, -57434055), n = g(n, o, e, a, s[c + 12], 6, 1700485571), a = g(a, n, o, e, s[c + 3], 10, -1894986606), e = g(e, a, n, o, s[c + 10], 15, -1051523), o = g(o, e, a, n, s[c + 1], 21, -2054922799), n = g(n, o, e, a, s[c + 8], 6, 1873313359), a = g(a, n, o, e, s[c + 15], 10, -30611744), e = g(e, a, n, o, s[c + 6], 15, -1560198380), o = g(o, e, a, n, s[c + 13], 21, 1309151649), n = g(n, o, e, a, s[c + 4], 6, -145523070), a = g(a, n, o, e, s[c + 11], 10, -1120210379), e = g(e, a, n, o, s[c + 2], 15, 718787259), o = g(o, e, a, n, s[c + 9], 21, -343485551), n = L(n, N), o = L(o, M), e = L(e, O), a = L(a, B);
            }
            return Array(n, o, e, a);
          }
          function f(s, l, n, o, e, a) {
            return L((l = L(L(l, s), L(o, a))) << e | l >>> 32 - e, n);
          }
          function I(s, l, n, o, e, a, c) {
            return f(l & n | ~l & o, s, l, e, a, c);
          }
          function _(s, l, n, o, e, a, c) {
            return f(l & o | n & ~o, s, l, e, a, c);
          }
          function p(s, l, n, o, e, a, c) {
            return f(l ^ n ^ o, s, l, e, a, c);
          }
          function g(s, l, n, o, e, a, c) {
            return f(n ^ (l | ~o), s, l, e, a, c);
          }
          function L(s, l) {
            var n = (65535 & s) + (65535 & l);
            return (s >> 16) + (l >> 16) + (n >> 16) << 16 | 65535 & n;
          }
          A.exports = function(s) {
            return v.hash(s, x, 16);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/md5.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 7: [function(d, A, b) {
        (function(k, j, T, P, w, C, U, Y, R) {
          A.exports = function(v) {
            for (var x, f = new Array(v), I = 0; I < v; I++) (3 & I) == 0 && (x = 4294967296 * Math.random()), f[I] = x >>> ((3 & I) << 3) & 255;
            return f;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/rng.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 8: [function(d, A, b) {
        (function(k, j, T, P, w, C, U, Y, R) {
          var v = d("./helpers");
          function x(_, p) {
            _[p >> 5] |= 128 << 24 - p % 32, _[15 + (p + 64 >> 9 << 4)] = p;
            for (var g, L, s, l = Array(80), n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, c = -1009589776, N = 0; N < _.length; N += 16) {
              for (var M = n, O = o, B = e, J = a, V = c, H = 0; H < 80; H++) {
                l[H] = H < 16 ? _[N + H] : I(l[H - 3] ^ l[H - 8] ^ l[H - 14] ^ l[H - 16], 1);
                var $ = f(f(I(n, 5), ($ = o, L = e, s = a, (g = H) < 20 ? $ & L | ~$ & s : !(g < 40) && g < 60 ? $ & L | $ & s | L & s : $ ^ L ^ s)), f(f(c, l[H]), (g = H) < 20 ? 1518500249 : g < 40 ? 1859775393 : g < 60 ? -1894007588 : -899497514)), c = a, a = e, e = I(o, 30), o = n, n = $;
              }
              n = f(n, M), o = f(o, O), e = f(e, B), a = f(a, J), c = f(c, V);
            }
            return Array(n, o, e, a, c);
          }
          function f(_, p) {
            var g = (65535 & _) + (65535 & p);
            return (_ >> 16) + (p >> 16) + (g >> 16) << 16 | 65535 & g;
          }
          function I(_, p) {
            return _ << p | _ >>> 32 - p;
          }
          A.exports = function(_) {
            return v.hash(_, x, 20, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 9: [function(d, A, b) {
        (function(k, j, T, P, w, C, U, Y, R) {
          function v(p, g) {
            var L = (65535 & p) + (65535 & g);
            return (p >> 16) + (g >> 16) + (L >> 16) << 16 | 65535 & L;
          }
          function x(p, g) {
            var L, s = new Array(1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298), l = new Array(1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225), n = new Array(64);
            p[g >> 5] |= 128 << 24 - g % 32, p[15 + (g + 64 >> 9 << 4)] = g;
            for (var o, e, a = 0; a < p.length; a += 16) {
              for (var c = l[0], N = l[1], M = l[2], O = l[3], B = l[4], J = l[5], V = l[6], H = l[7], $ = 0; $ < 64; $++) n[$] = $ < 16 ? p[$ + a] : v(v(v((e = n[$ - 2], I(e, 17) ^ I(e, 19) ^ _(e, 10)), n[$ - 7]), (e = n[$ - 15], I(e, 7) ^ I(e, 18) ^ _(e, 3))), n[$ - 16]), L = v(v(v(v(H, I(e = B, 6) ^ I(e, 11) ^ I(e, 25)), B & J ^ ~B & V), s[$]), n[$]), o = v(I(o = c, 2) ^ I(o, 13) ^ I(o, 22), c & N ^ c & M ^ N & M), H = V, V = J, J = B, B = v(O, L), O = M, M = N, N = c, c = v(L, o);
              l[0] = v(c, l[0]), l[1] = v(N, l[1]), l[2] = v(M, l[2]), l[3] = v(O, l[3]), l[4] = v(B, l[4]), l[5] = v(J, l[5]), l[6] = v(V, l[6]), l[7] = v(H, l[7]);
            }
            return l;
          }
          var f = d("./helpers"), I = function(p, g) {
            return p >>> g | p << 32 - g;
          }, _ = function(p, g) {
            return p >>> g;
          };
          A.exports = function(p) {
            return f.hash(p, x, 32, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha256.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 10: [function(d, A, b) {
        (function(k, j, T, P, w, C, U, Y, R) {
          b.read = function(v, x, f, I, a) {
            var p, g, L = 8 * a - I - 1, s = (1 << L) - 1, l = s >> 1, n = -7, o = f ? a - 1 : 0, e = f ? -1 : 1, a = v[x + o];
            for (o += e, p = a & (1 << -n) - 1, a >>= -n, n += L; 0 < n; p = 256 * p + v[x + o], o += e, n -= 8) ;
            for (g = p & (1 << -n) - 1, p >>= -n, n += I; 0 < n; g = 256 * g + v[x + o], o += e, n -= 8) ;
            if (p === 0) p = 1 - l;
            else {
              if (p === s) return g ? NaN : 1 / 0 * (a ? -1 : 1);
              g += Math.pow(2, I), p -= l;
            }
            return (a ? -1 : 1) * g * Math.pow(2, p - I);
          }, b.write = function(v, x, f, I, _, c) {
            var g, L, s = 8 * c - _ - 1, l = (1 << s) - 1, n = l >> 1, o = _ === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, e = I ? 0 : c - 1, a = I ? 1 : -1, c = x < 0 || x === 0 && 1 / x < 0 ? 1 : 0;
            for (x = Math.abs(x), isNaN(x) || x === 1 / 0 ? (L = isNaN(x) ? 1 : 0, g = l) : (g = Math.floor(Math.log(x) / Math.LN2), x * (I = Math.pow(2, -g)) < 1 && (g--, I *= 2), 2 <= (x += 1 <= g + n ? o / I : o * Math.pow(2, 1 - n)) * I && (g++, I /= 2), l <= g + n ? (L = 0, g = l) : 1 <= g + n ? (L = (x * I - 1) * Math.pow(2, _), g += n) : (L = x * Math.pow(2, n - 1) * Math.pow(2, _), g = 0)); 8 <= _; v[f + e] = 255 & L, e += a, L /= 256, _ -= 8) ;
            for (g = g << _ | L, s += _; 0 < s; v[f + e] = 255 & g, e += a, g /= 256, s -= 8) ;
            v[f + e - a] |= 128 * c;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/ieee754/index.js", "/node_modules/gulp-browserify/node_modules/ieee754");
      }, { buffer: 3, lYpoI2: 11 }], 11: [function(d, A, b) {
        (function(k, j, T, P, w, C, U, Y, R) {
          var v, x, f;
          function I() {
          }
          (k = A.exports = {}).nextTick = (x = typeof window < "u" && window.setImmediate, f = typeof window < "u" && window.postMessage && window.addEventListener, x ? function(_) {
            return window.setImmediate(_);
          } : f ? (v = [], window.addEventListener("message", function(_) {
            var p = _.source;
            p !== window && p !== null || _.data !== "process-tick" || (_.stopPropagation(), 0 < v.length && v.shift()());
          }, !0), function(_) {
            v.push(_), window.postMessage("process-tick", "*");
          }) : function(_) {
            setTimeout(_, 0);
          }), k.title = "browser", k.browser = !0, k.env = {}, k.argv = [], k.on = I, k.addListener = I, k.once = I, k.off = I, k.removeListener = I, k.removeAllListeners = I, k.emit = I, k.binding = function(_) {
            throw new Error("process.binding is not supported");
          }, k.cwd = function() {
            return "/";
          }, k.chdir = function(_) {
            throw new Error("process.chdir is not supported");
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/process/browser.js", "/node_modules/gulp-browserify/node_modules/process");
      }, { buffer: 3, lYpoI2: 11 }] }, {}, [1])(1);
    });
  }(mt)), mt.exports;
}
var Zt = Qt();
const te = /* @__PURE__ */ Xt(Zt), ee = `${tt}/library-changed`, ne = `${tt}/setup`;
async function re(u) {
  if (!(await dt()).host) return;
  const h = localStorage.getItem(Tt.SPELL_LIST_METADATA_KEY), A = JSON.parse(h ?? "[]").map(
    (b) => [b, Pt(`$.${b}`, !0)]
  ).filter(
    (b) => b[1] != null
  ).map(
    ([b, k]) => [b, te.sha1(k)]
  );
  W.broadcast.sendMessage(
    ne,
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
function oe(u) {
  return typeof u.loop == "boolean" && Number.isFinite(u.volume) && u.volume >= 0 && u.volume <= 1 && Number.isFinite(u.start) && u.start >= 0 && (u.end === null || Number.isFinite(u.end) && u.end > u.start);
}
function ie(u) {
  if (u.length > 1200) throw Error("The audio URL is too long.");
  const h = new URL(u);
  if (h.protocol !== "https:" || h.username || h.password) throw Error("Use a public HTTPS audio URL.");
  if (Nt(h)) {
    const d = Ot(h.href);
    if (!d) throw Error("Paste the Suno embed or song URL with its full song ID.");
    return d;
  }
  return (h.hostname === "www.dropbox.com" || h.hostname === "dropbox.com") && (h.searchParams.delete("dl"), h.searchParams.set("raw", "1")), h.href;
}
const kt = "https://rin-okay.github.io/motif-audio/", se = [
  ["stillwater", "Stillwater", "music", "ambient", "loop, ambient, music", 8],
  ["lantern-lane", "Lantern Lane", "music", "town-themes", "loop, town, music", 12],
  ["iron-pulse", "Iron Pulse", "music", "combat", "loop, combat, music", 10],
  ["silver-bell", "Silver Bell", "effect", "combat", "bell, magic", 1.45],
  ["low-knock", "Low Knock", "effect", "others", "door, impact", 0.85],
  ["soft-sweep", "Soft Sweep", "effect", "others", "wind, motion", 1.15],
  ["lantern-mist", "Lantern Mist", "music", "ambient", "loop, ambient, bells", 12, kt + "music/lantern-mist.mp3"],
  ["fireball-explosion", "Fireball Explosion", "effect", "combat", "fire, explosion, magic", 1.65, kt + "sfx/fireball-explosion.mp3"]
], Ft = Object.fromEntries(se.map(([u, h, d, A, b, k, j]) => [
  u,
  { name: h, audio: { url: j ?? Kt("audio/" + u + ".mp3"), category: d, folder: A, tags: b, duration: k, volume: 0.65, start: 0, end: null, loop: d === "music" } }
])), ae = Object.keys(Ft);
function Pt(u, h = !1) {
  if (u.startsWith("$.")) {
    const d = u.substring(2), A = localStorage.getItem(
      h ? `${tt}/spells/${d}` : `${tt}/spells/${W.room.id}/${d}`
    );
    return A == null ? void 0 : JSON.parse(A);
  }
  return Ft[u];
}
const wt = tt + "/audio-settings", at = "motif-configuration", Rt = tt + "/settings/" + Vt.PLAYERS_CAN_CAST_SPELLS, bt = Tt.SPELL_LIST_METADATA_KEY, ue = (u) => tt + "/spells/" + u, et = (u) => u !== null && typeof u == "object" && !Array.isArray(u), ft = (u) => typeof u == "boolean", it = (u) => typeof u == "string" && /^[\w-]{1,128}$/.test(u), yt = (u) => typeof u == "string" && u.trim().length > 0 && u.length <= 255, Bt = (u) => typeof u == "number" && Number.isFinite(u) && u >= 0 && u <= 1;
function D(u, h) {
  if (!u) throw Error(h);
}
function Yt() {
  const u = JSON.parse(localStorage.getItem(bt) ?? "[]");
  return Array.isArray(u) ? u.filter(it) : [];
}
async function ce(u, h) {
  D((await dt()).host, "Only the current host can export Motif configuration.");
  let d = null;
  if (await W.scene.isReady()) {
    const [j, T] = await Promise.all([W.scene.getMetadata(), u ?? W.scene.items.getItems(st)]);
    d = {
      ...Gt(j),
      playersCanCast: j[Rt] === !0,
      listeners: Wt(T).map(({ tokenId: P, userId: w, name: C }) => ({ tokenId: P, userId: w, name: C }))
    };
  }
  const A = Object.fromEntries(Yt().flatMap((j) => {
    const T = Pt("$." + j, !0);
    return T ? [[j, T]] : [];
  })), { music: b = 0.7, effect: k = 0.85 } = h ?? JSON.parse(localStorage.getItem(wt) ?? "{}");
  return { type: at, version: 1, mix: { music: b, effect: k }, sounds: A, scene: d };
}
function Dt(u, h) {
  D(et(u) && u.type === at && u.version === 1, "Choose a Motif configuration backup."), D(et(u.mix) && Bt(u.mix.music) && Bt(u.mix.effect), "The backup has invalid mix levels."), D(et(u.sounds) && Object.keys(u.sounds).length <= 50, "The backup has an invalid sound library.");
  const d = u.mix, A = {};
  for (const [w, C] of Object.entries(u.sounds)) {
    D(/^[\w-]{1,80}$/.test(w) && !Object.hasOwn(Object.prototype, w) && et(C) && yt(C.name) && et(C.audio), "A sound definition is invalid.");
    const U = C.audio;
    D(typeof U.url == "string" && (U.category === "music" || U.category === "effect") && typeof U.tags == "string" && U.tags.length <= 120 && (U.folder === void 0 || typeof U.folder == "string" && U.folder.length <= 80) && (U.duration === void 0 || Number.isFinite(U.duration) && Number(U.duration) > 0) && oe(U), "Invalid sound settings for " + C.name);
    const Y = ie(U.url);
    D(!Ot(Y) || U.category === "music", "A Suno track must be in Music.");
    const { category: R, folder: v, duration: x, tags: f, volume: I, start: _, end: p, loop: g } = U;
    A[w] = { name: C.name, audio: { url: Y, category: R, folder: v, duration: x, tags: f, volume: I, start: _, end: p, loop: g } };
  }
  if (u.scene === null) return { type: at, version: 1, mix: d, sounds: A, scene: null };
  const b = u.scene;
  D(
    et(b) && ft(b.playersCanCast) && Array.isArray(b.triggers) && b.triggers.length <= 250 && Array.isArray(b.rules) && b.rules.length <= 250 && Array.isArray(b.listeners) && b.listeners.length <= 1e3,
    "The backup has invalid scene settings."
  );
  const k = /* @__PURE__ */ new Map();
  for (const w of b.triggers) {
    D(et(w) && it(w.id) && yt(w.name), "Invalid trigger.");
    const C = w.id, U = w.name;
    if (w.kind === "proximity") {
      D(Ct(w), "Invalid proximity trigger.");
      const { sourceId: Y, radius: R, walls: v } = w;
      k.set(C, { id: C, name: U, kind: "proximity", sourceId: Y, radius: R, walls: v });
    } else
      D((w.kind === "line" || w.kind === "region") && Array.isArray(w.points) && w.points.length <= 64 && w.points.every((Y) => et(Y) && Number.isFinite(Y.x) && Number.isFinite(Y.y)) && zt(w.kind, w.points), "Invalid trigger geometry."), k.set(C, { id: C, name: U, kind: w.kind, points: w.points.map(({ x: Y, y: R }) => ({ x: Y, y: R })) });
  }
  D(k.size === b.triggers.length, "The backup has duplicate trigger IDs.");
  const j = /* @__PURE__ */ new Map(), T = /* @__PURE__ */ new Set([...ae, ...h.concat(Object.keys(A)).map((w) => "$." + w)]);
  for (const w of b.rules) {
    D(et(w) && it(w.id) && typeof w.triggerId == "string" && typeof w.soundId == "string" && T.has(w.soundId) && ft(w.loop) && ft(w.ripple) && (w.audience === "all" || w.audience === "token") && Array.isArray(w.stopTags) && w.stopTags.length <= 100 && w.stopTags.every((l) => typeof l == "string" && l.length <= 120), "An automation has invalid settings.");
    const C = k.get(w.triggerId);
    D(C && ["none", ...St(C.kind)].includes(String(w.start)) && ["none", ...St(C.kind)].includes(String(w.stop)), "An automation references a missing trigger or event."), D(w.proximity === void 0 || $t(w.proximity), "Invalid proximity audio settings."), D(w.loopEvery === void 0 || C.kind !== "line" && Jt(w.loopEvery), "Invalid repeat interval."), D(w.rippleAtSource === void 0 || C.kind === "proximity" && ft(w.rippleAtSource), "Invalid source ripple setting.");
    const { id: U, triggerId: Y, soundId: R, start: v, stop: x, loop: f, audience: I, ripple: _, rippleAtSource: p, stopTags: g, proximity: L, loopEvery: s } = w;
    j.set(U, {
      id: U,
      triggerId: Y,
      soundId: R,
      start: v,
      stop: x,
      loop: f,
      audience: I,
      ripple: _,
      stopTags: g,
      ...L && { proximity: {
        sourceId: L.sourceId,
        radius: L.radius,
        min: L.min,
        max: L.max,
        walls: L.walls
      } },
      ...s !== void 0 && { loopEvery: s },
      ...p !== void 0 && { rippleAtSource: p }
    });
  }
  D(j.size === b.rules.length, "The backup has duplicate automation IDs.");
  const P = /* @__PURE__ */ new Map();
  for (const w of b.listeners) {
    D(et(w) && it(w.tokenId) && it(w.userId) && yt(w.name), "A token listener is invalid.");
    const { tokenId: C, name: U, userId: Y } = w;
    P.set(C, { tokenId: C, name: U, userId: Y });
  }
  return D(P.size === b.listeners.length, "The backup has duplicate token listeners."), { type: at, version: 1, mix: d, sounds: A, scene: {
    triggers: [...k.values()],
    rules: [...j.values()],
    listeners: [...P.values()],
    playersCanCast: b.playersCanCast
  } };
}
function he(u) {
  return Dt({ type: at, version: 1, sounds: u, mix: { music: 0.7, effect: 0.85 }, scene: null }, []).sounds;
}
function fe(u, h) {
  const d = /* @__PURE__ */ new Map(), A = [], b = /* @__PURE__ */ new Set(), k = new Map(h.map((T) => [T.id, T]));
  for (const T of u)
    k.has(T.tokenId) && (d.set(T.tokenId, T.userId), b.add(T.tokenId));
  const j = /* @__PURE__ */ new Map();
  for (const { name: T } of u) j.set(T, (j.get(T) ?? 0) + 1);
  for (const T of u) {
    if (k.has(T.tokenId) || j.get(T.name) !== 1) continue;
    const P = h.filter((w) => w.name === T.name);
    P.length === 1 && !d.has(P[0].id) && (d.set(P[0].id, T.userId), b.add(T.tokenId));
  }
  for (const T of u) b.has(T.tokenId) || A.push(T.name);
  return { matches: d, skipped: A };
}
function le(u, h) {
  var k;
  const d = Yt(), A = Dt(u, d), b = [.../* @__PURE__ */ new Set([...d, ...Object.keys(A.sounds)])];
  return D(b.length <= 50, "The combined library would exceed Motif’s 50 custom sounds."), { backup: A, ids: b, ...fe(((k = A.scene) == null ? void 0 : k.listeners) ?? [], h) };
}
async function pe(u, h = () => !0, d, A = ["sounds", "mix", "scene"]) {
  var Y;
  const b = A.includes("sounds"), k = A.includes("mix");
  D((await dt()).host, "Only the current host can import Motif configuration.");
  let j = !1;
  const T = W.scene.onReadyChange(() => {
    j = !0;
  }), P = /* @__PURE__ */ new Map(), w = {};
  let C = !1;
  function U(R, v) {
    P.set(R, localStorage.getItem(R)), localStorage.setItem(R, JSON.stringify(v));
  }
  try {
    const R = await W.scene.isReady(), v = R ? await W.scene.items.getItems(st) : [], { backup: x, ids: f, matches: I } = le(u, v);
    if (d) {
      const p = await ce(v);
      D(JSON.stringify(p) === JSON.stringify(d), "Motif data changed. Preview the backup again.");
    }
    D(!x.scene || R, "Open a scene before importing this backup’s automations.");
    const _ = b ? { [bt]: f } : {};
    if (A.includes("scene") && x.scene) {
      const { triggers: p, rules: g, playersCanCast: L } = x.scene;
      for (const s of p) _[Mt + s.id] = s;
      for (const s of g) _[Ut + s.id] = s;
      _[Rt] = L;
    }
    if (R) {
      const p = await W.scene.getMetadata();
      for (const g of Object.keys(_)) w[g] = p[g];
    }
    if (D((await dt()).host && !j && h(), "The scene or your GM access changed."), b) {
      for (const [p, g] of Object.entries(x.sounds)) U(ue(p), g);
      U(bt, f);
    }
    if (k && U(wt, x.mix), R && Object.keys(_).length && (await W.scene.setMetadata(_), C = !0, D(!j && h(), "The scene changed during import."), A.includes("scene") && I.size && await W.scene.items.updateItems([...I.keys()], (p) => {
      D(!j && h(), "The scene changed during import.");
      const g = new Set(p.filter(st).map((L) => L.id));
      D([...I.keys()].every((L) => g.has(L)), "A Motif listener token disappeared.");
      for (const L of p) st(L) && (L.metadata[jt] = { userId: I.get(L.id) });
    })), R && b)
      try {
        await re("all");
      } catch (p) {
        console.warn(p);
      }
    return await Promise.allSettled([
      ...b ? [W.broadcast.sendMessage(ee, {}, { destination: "LOCAL" })] : [],
      ...k ? [W.broadcast.sendMessage(wt, {}, { destination: "LOCAL" })] : []
    ]), { mix: x.mix, unmatched: (((Y = x.scene) == null ? void 0 : Y.listeners.length) ?? 0) - I.size };
  } catch (R) {
    C && !j && await W.scene.setMetadata(w).catch(console.warn);
    for (const [v, x] of P)
      try {
        x === null ? localStorage.removeItem(v) : localStorage.setItem(v, x);
      } catch (f) {
        console.warn(f);
      }
    throw R;
  } finally {
    T();
  }
}
export {
  pe as applyMotifConfiguration,
  le as planMotifConfiguration,
  ce as snapshotMotifConfiguration,
  he as validateHostedSounds
};

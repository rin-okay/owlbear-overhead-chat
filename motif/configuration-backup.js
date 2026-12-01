import z from "../obr.js";
const tt = "io.github.rin-okay.motif-v2", Ft = new URL("/owlbear-overhead-chat/motif/", window.location.origin).href, Yt = (l) => new URL(l, Ft).href, Bt = {
  SPELL_LIST_METADATA_KEY: `${tt}/spell-list`
}, kt = tt + "/trigger/", Mt = tt + "/rule/", Tt = tt + "/audio-token";
function Pt(l) {
  const v = Object.entries(l).flatMap(([m, B]) => m.startsWith(kt) && B ? [B] : []), d = new Set(v.map((m) => m.id)), S = Object.entries(l).flatMap(([m, B]) => m.startsWith(Mt) && B && d.has(B.triggerId) ? [B] : []);
  return { triggers: v, rules: S };
}
function st(l) {
  return l.layer === "CHARACTER" && l.type === "IMAGE";
}
function Dt(l) {
  return l.flatMap((v) => {
    const d = v.metadata[Tt];
    return st(v) && (d != null && d.userId) ? [{
      tokenId: v.id,
      userId: d.userId,
      name: v.name || "Character",
      position: v.position
    }] : [];
  });
}
function Et(l) {
  return l === "region" ? ["enter", "exit"] : ["cross"];
}
const rt = 1e-7, ht = (l, v) => ({ x: l.x - v.x, y: l.y - v.y }), ft = (l, v) => l.x * v.y - l.y * v.x, At = (l, v) => Math.hypot(l.x - v.x, l.y - v.y) < rt;
function $t(l, v, d, S) {
  const m = ht(v, l), B = ht(S, d), N = ht(d, l), M = ft(m, B);
  if (Math.abs(M) < rt) return;
  const F = ft(N, B) / M, _ = ft(N, m) / M;
  if (F >= -rt && F <= 1 + rt && _ >= -rt && _ <= 1 + rt)
    return Math.max(0, Math.min(1, F));
}
function Gt(l, v) {
  if (!v.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y))) return !1;
  if (l === "line") return v.length === 2 && !At(v[0], v[1]);
  if (v.length < 3 || v.length > 64 || v.some((d, S) => v.slice(S + 1).some((m) => At(d, m)))) return !1;
  for (let d = 0; d < v.length; d++)
    for (let S = d + 2; S < v.length; S++)
      if (!(d === 0 && S === v.length - 1) && $t(v[d], v[(d + 1) % v.length], v[S], v[(S + 1) % v.length]) !== void 0)
        return !1;
  return Math.abs(v.reduce((d, S, m) => d + ft(S, v[(m + 1) % v.length]), 0)) > rt;
}
function Ct(l) {
  return l.hostname === "suno.com" || l.hostname === "www.suno.com";
}
function Ut(l) {
  var S;
  let v;
  try {
    v = new URL(l);
  } catch {
    return;
  }
  if (v.protocol !== "https:" || v.username || v.password || v.port || !Ct(v)) return;
  const d = (S = /^\/(?:embed|song)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(v.pathname)) == null ? void 0 : S[1];
  return d ? "https://suno.com/embed/" + d.toLowerCase() : void 0;
}
const Jt = {
  PLAYERS_CAN_CAST_SPELLS: "players-cast-spells"
};
function Kt(l) {
  return l && l.__esModule && Object.prototype.hasOwnProperty.call(l, "default") ? l.default : l;
}
function ut(l) {
  throw new Error('Could not dynamically require "' + l + '". Please configure the dynamicRequireTargets or/and ignoreDynamicRequires option of @rollup/plugin-commonjs appropriately for this require call to work.');
}
var pt = { exports: {} }, St;
function Ht() {
  return St || (St = 1, function(l, v) {
    (function(d) {
      l.exports = d();
    })(function() {
      return function d(S, m, B) {
        function N(_, O) {
          if (!m[_]) {
            if (!S[_]) {
              var j = typeof ut == "function" && ut;
              if (!O && j) return j(_, !0);
              if (M) return M(_, !0);
              throw new Error("Cannot find module '" + _ + "'");
            }
            O = m[_] = { exports: {} }, S[_][0].call(O.exports, function(P) {
              var Y = S[_][1][P];
              return N(Y || P);
            }, O, O.exports, d, S, m, B);
          }
          return m[_].exports;
        }
        for (var M = typeof ut == "function" && ut, F = 0; F < B.length; F++) N(B[F]);
        return N;
      }({ 1: [function(d, S, m) {
        (function(B, N, M, F, _, O, j, P, Y) {
          var w = d("crypto");
          function L(s, c) {
            c = I(s, c);
            var n;
            return (n = c.algorithm !== "passthrough" ? w.createHash(c.algorithm) : new k()).write === void 0 && (n.write = n.update, n.end = n.update), h(c, n).dispatch(s), n.update || n.end(""), n.digest ? n.digest(c.encoding === "buffer" ? void 0 : c.encoding) : (s = n.read(), c.encoding !== "buffer" ? s.toString(c.encoding) : s);
          }
          (m = S.exports = L).sha1 = function(s) {
            return L(s);
          }, m.keys = function(s) {
            return L(s, { excludeValues: !0, algorithm: "sha1", encoding: "hex" });
          }, m.MD5 = function(s) {
            return L(s, { algorithm: "md5", encoding: "hex" });
          }, m.keysMD5 = function(s) {
            return L(s, { algorithm: "md5", encoding: "hex", excludeValues: !0 });
          };
          var f = w.getHashes ? w.getHashes().slice() : ["sha1", "md5"], b = (f.push("passthrough"), ["buffer", "hex", "binary", "base64"]);
          function I(s, c) {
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
              var a, u = Object.prototype.toString.call(e), C = /\[object (.*)\]/i.exec(u);
              if (C = (C = C ? C[1] : "unknown:[" + u + "]").toLowerCase(), 0 <= (u = n.indexOf(e))) return this.dispatch("[CIRCULAR:" + u + "]");
              if (n.push(e), M !== void 0 && M.isBuffer && M.isBuffer(e)) return o("buffer:"), o(e);
              if (C === "object" || C === "function" || C === "asyncfunction") return u = Object.keys(e), s.unorderedObjects && (u = u.sort()), s.respectType === !1 || g(e) || u.splice(0, 0, "prototype", "__proto__", "constructor"), s.excludeKeys && (u = u.filter(function(T) {
                return !s.excludeKeys(T);
              })), o("object:" + u.length + ":"), a = this, u.forEach(function(T) {
                a.dispatch(T), o(":"), s.excludeValues || a.dispatch(e[T]), o(",");
              });
              if (!this["_" + C]) {
                if (s.ignoreUnknown) return o("[" + C + "]");
                throw new Error('Unknown object type "' + C + '"');
              }
              this["_" + C](e);
            }, _array: function(e, T) {
              T = T !== void 0 ? T : s.unorderedArrays !== !1;
              var u = this;
              if (o("array:" + e.length + ":"), !T || e.length <= 1) return e.forEach(function(U) {
                return u.dispatch(U);
              });
              var C = [], T = e.map(function(U) {
                var x = new k(), $ = n.slice();
                return h(s, x, $).dispatch(U), C = C.concat($.slice(n.length)), x.read().toString();
              });
              return n = n.concat(C), T.sort(), this._array(T, !1);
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
            return n === void 0 && (n = c, c = {}), h(c = I(s, c), n).dispatch(s);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/fake_9a5aa49d.js", "/");
      }, { buffer: 3, crypto: 5, lYpoI2: 11 }], 2: [function(d, S, m) {
        (function(B, N, M, F, _, O, j, P, Y) {
          (function(w) {
            var L = typeof Uint8Array < "u" ? Uint8Array : Array, f = 43, b = 47, I = 48, g = 97, h = 65, k = 45, s = 95;
            function c(n) {
              return n = n.charCodeAt(0), n === f || n === k ? 62 : n === b || n === s ? 63 : n < I ? -1 : n < I + 10 ? n - I + 26 + 26 : n < h + 26 ? n - h : n < g + 26 ? n - g + 26 : void 0;
            }
            w.toByteArray = function(n) {
              var o, e;
              if (0 < n.length % 4) throw new Error("Invalid string. Length must be a multiple of 4");
              var a = n.length, a = n.charAt(a - 2) === "=" ? 2 : n.charAt(a - 1) === "=" ? 1 : 0, u = new L(3 * n.length / 4 - a), C = 0 < a ? n.length - 4 : n.length, T = 0;
              function U(x) {
                u[T++] = x;
              }
              for (o = 0; o < C; o += 4, 0) U((16711680 & (e = c(n.charAt(o)) << 18 | c(n.charAt(o + 1)) << 12 | c(n.charAt(o + 2)) << 6 | c(n.charAt(o + 3)))) >> 16), U((65280 & e) >> 8), U(255 & e);
              return a == 2 ? U(255 & (e = c(n.charAt(o)) << 2 | c(n.charAt(o + 1)) >> 4)) : a == 1 && (U((e = c(n.charAt(o)) << 10 | c(n.charAt(o + 1)) << 4 | c(n.charAt(o + 2)) >> 2) >> 8 & 255), U(255 & e)), u;
            }, w.fromByteArray = function(n) {
              var o, e, a, u, C = n.length % 3, T = "";
              function U(x) {
                return "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".charAt(x);
              }
              for (o = 0, a = n.length - C; o < a; o += 3) e = (n[o] << 16) + (n[o + 1] << 8) + n[o + 2], T += U((u = e) >> 18 & 63) + U(u >> 12 & 63) + U(u >> 6 & 63) + U(63 & u);
              switch (C) {
                case 1:
                  T = (T += U((e = n[n.length - 1]) >> 2)) + U(e << 4 & 63) + "==";
                  break;
                case 2:
                  T = (T = (T += U((e = (n[n.length - 2] << 8) + n[n.length - 1]) >> 10)) + U(e >> 4 & 63)) + U(e << 2 & 63) + "=";
              }
              return T;
            };
          })(m === void 0 ? this.base64js = {} : m);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/base64-js/lib/b64.js", "/node_modules/gulp-browserify/node_modules/base64-js/lib");
      }, { buffer: 3, lYpoI2: 11 }], 3: [function(d, S, m) {
        (function(B, N, f, F, _, O, j, P, Y) {
          var w = d("base64-js"), L = d("ieee754");
          function f(t, r, i) {
            if (!(this instanceof f)) return new f(t, r, i);
            var y, p, A, R, K = typeof t;
            if (r === "base64" && K == "string") for (t = (R = t).trim ? R.trim() : R.replace(/^\s+|\s+$/g, ""); t.length % 4 != 0; ) t += "=";
            if (K == "number") y = V(t);
            else if (K == "string") y = f.byteLength(t, r);
            else {
              if (K != "object") throw new Error("First argument needs to be a number, array or string.");
              y = V(t.length);
            }
            if (f._useTypedArrays ? p = f._augment(new Uint8Array(y)) : ((p = this).length = y, p._isBuffer = !0), f._useTypedArrays && typeof t.byteLength == "number") p._set(t);
            else if (J(R = t) || f.isBuffer(R) || R && typeof R == "object" && typeof R.length == "number") for (A = 0; A < y; A++) f.isBuffer(t) ? p[A] = t.readUInt8(A) : p[A] = t[A];
            else if (K == "string") p.write(t, 0, r);
            else if (K == "number" && !f._useTypedArrays && !i) for (A = 0; A < y; A++) p[A] = 0;
            return p;
          }
          function b(t, r, i, y) {
            return f._charsWritten = at(function(p) {
              for (var A = [], R = 0; R < p.length; R++) A.push(255 & p.charCodeAt(R));
              return A;
            }(r), t, i, y);
          }
          function I(t, r, i, y) {
            return f._charsWritten = at(function(p) {
              for (var A, R, K = [], W = 0; W < p.length; W++) R = p.charCodeAt(W), A = R >> 8, R = R % 256, K.push(R), K.push(A);
              return K;
            }(r), t, i, y);
          }
          function g(t, r, i) {
            var y = "";
            i = Math.min(t.length, i);
            for (var p = r; p < i; p++) y += String.fromCharCode(t[p]);
            return y;
          }
          function h(t, r, i, A) {
            A || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length"));
            var p, A = t.length;
            if (!(A <= r)) return i ? (p = t[r], r + 1 < A && (p |= t[r + 1] << 8)) : (p = t[r] << 8, r + 1 < A && (p |= t[r + 1])), p;
          }
          function k(t, r, i, A) {
            A || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length"));
            var p, A = t.length;
            if (!(A <= r)) return i ? (r + 2 < A && (p = t[r + 2] << 16), r + 1 < A && (p |= t[r + 1] << 8), p |= t[r], r + 3 < A && (p += t[r + 3] << 24 >>> 0)) : (r + 1 < A && (p = t[r + 1] << 16), r + 2 < A && (p |= t[r + 2] << 8), r + 3 < A && (p |= t[r + 3]), p += t[r] << 24 >>> 0), p;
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
            if (p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "trying to write beyond buffer length"), lt(r, 65535)), p = t.length, !(p <= i)) for (var A = 0, R = Math.min(p - i, 2); A < R; A++) t[i + A] = (r & 255 << 8 * (y ? A : 1 - A)) >>> 8 * (y ? A : 1 - A);
          }
          function a(t, r, i, y, p) {
            if (p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "trying to write beyond buffer length"), lt(r, 4294967295)), p = t.length, !(p <= i)) for (var A = 0, R = Math.min(p - i, 4); A < R; A++) t[i + A] = r >>> 8 * (y ? A : 3 - A) & 255;
          }
          function u(t, r, i, y, p) {
            p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "Trying to write beyond buffer length"), dt(r, 32767, -32768)), t.length <= i || e(t, 0 <= r ? r : 65535 + r + 1, i, y, p);
          }
          function C(t, r, i, y, p) {
            p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), dt(r, 2147483647, -2147483648)), t.length <= i || a(t, 0 <= r ? r : 4294967295 + r + 1, i, y, p);
          }
          function T(t, r, i, y, p) {
            p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), It(r, 34028234663852886e22, -34028234663852886e22)), t.length <= i || L.write(t, r, i, y, 23, 4);
          }
          function U(t, r, i, y, p) {
            p || (E(r != null, "missing value"), E(typeof y == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 7 < t.length, "Trying to write beyond buffer length"), It(r, 17976931348623157e292, -17976931348623157e292)), t.length <= i || L.write(t, r, i, y, 52, 8);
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
                i = bt(t).length;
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
            if (typeof r != "number") for (p = r = 0; p < t.length; p++) r += t[p].length;
            for (var i = new f(r), y = 0, p = 0; p < t.length; p++) {
              var A = t[p];
              A.copy(i, y), y += A.length;
            }
            return i;
          }, f.prototype.write = function(t, r, i, y) {
            isFinite(r) ? isFinite(i) || (y = i, i = void 0) : (W = y, y = r, r = i, i = W), r = Number(r) || 0;
            var p, A, R, K, W = this.length - r;
            switch ((!i || W < (i = Number(i))) && (i = W), y = String(y || "utf8").toLowerCase()) {
              case "hex":
                p = function(Z, X, Q, q) {
                  Q = Number(Q) || 0;
                  var H = Z.length - Q;
                  (!q || H < (q = Number(q))) && (q = H), E((H = X.length) % 2 == 0, "Invalid hex string"), H / 2 < q && (q = H / 2);
                  for (var ot = 0; ot < q; ot++) {
                    var _t = parseInt(X.substr(2 * ot, 2), 16);
                    E(!isNaN(_t), "Invalid hex string"), Z[Q + ot] = _t;
                  }
                  return f._charsWritten = 2 * ot, ot;
                }(this, t, r, i);
                break;
              case "utf8":
              case "utf-8":
                A = this, R = r, K = i, p = f._charsWritten = at(nt(t), A, R, K);
                break;
              case "ascii":
              case "binary":
                p = b(this, t, r, i);
                break;
              case "base64":
                A = this, R = r, K = i, p = f._charsWritten = at(bt(t), A, R, K);
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                p = I(this, t, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return p;
          }, f.prototype.toString = function(t, r, i) {
            var y, p, A, R, K = this;
            if (t = String(t || "utf8").toLowerCase(), r = Number(r) || 0, (i = i !== void 0 ? Number(i) : K.length) === r) return "";
            switch (t) {
              case "hex":
                y = function(W, Z, X) {
                  var Q = W.length;
                  (!Z || Z < 0) && (Z = 0), (!X || X < 0 || Q < X) && (X = Q);
                  for (var q = "", H = Z; H < X; H++) q += D(W[H]);
                  return q;
                }(K, r, i);
                break;
              case "utf8":
              case "utf-8":
                y = function(W, Z, X) {
                  var Q = "", q = "";
                  X = Math.min(W.length, X);
                  for (var H = Z; H < X; H++) W[H] <= 127 ? (Q += vt(q) + String.fromCharCode(W[H]), q = "") : q += "%" + W[H].toString(16);
                  return Q + vt(q);
                }(K, r, i);
                break;
              case "ascii":
              case "binary":
                y = g(K, r, i);
                break;
              case "base64":
                p = K, R = i, y = (A = r) === 0 && R === p.length ? w.fromByteArray(p) : w.fromByteArray(p.slice(A, R));
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                y = function(W, Z, X) {
                  for (var Q = W.slice(Z, X), q = "", H = 0; H < Q.length; H += 2) q += String.fromCharCode(Q[H] + 256 * Q[H + 1]);
                  return q;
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
              if (p < 100 || !f._useTypedArrays) for (var A = 0; A < p; A++) t[A + r] = this[A + i];
              else t._set(this.subarray(i, i + p), r);
            }
          }, f.prototype.slice = function(t, r) {
            var i = this.length;
            if (t = $(t, i, 0), r = $(r, i, i), f._useTypedArrays) return f._augment(this.subarray(t, r));
            for (var y = r - t, p = new f(y, void 0, !0), A = 0; A < y; A++) p[A] = this[A + t];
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
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "trying to write beyond buffer length"), lt(t, 255)), r >= this.length || (this[r] = t);
          }, f.prototype.writeUInt16LE = function(t, r, i) {
            e(this, t, r, !0, i);
          }, f.prototype.writeUInt16BE = function(t, r, i) {
            e(this, t, r, !1, i);
          }, f.prototype.writeUInt32LE = function(t, r, i) {
            a(this, t, r, !0, i);
          }, f.prototype.writeUInt32BE = function(t, r, i) {
            a(this, t, r, !1, i);
          }, f.prototype.writeInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "Trying to write beyond buffer length"), dt(t, 127, -128)), r >= this.length || (0 <= t ? this.writeUInt8(t, r, i) : this.writeUInt8(255 + t + 1, r, i));
          }, f.prototype.writeInt16LE = function(t, r, i) {
            u(this, t, r, !0, i);
          }, f.prototype.writeInt16BE = function(t, r, i) {
            u(this, t, r, !1, i);
          }, f.prototype.writeInt32LE = function(t, r, i) {
            C(this, t, r, !0, i);
          }, f.prototype.writeInt32BE = function(t, r, i) {
            C(this, t, r, !1, i);
          }, f.prototype.writeFloatLE = function(t, r, i) {
            T(this, t, r, !0, i);
          }, f.prototype.writeFloatBE = function(t, r, i) {
            T(this, t, r, !1, i);
          }, f.prototype.writeDoubleLE = function(t, r, i) {
            U(this, t, r, !0, i);
          }, f.prototype.writeDoubleBE = function(t, r, i) {
            U(this, t, r, !1, i);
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
          var x = f.prototype;
          function $(t, r, i) {
            return typeof t != "number" ? i : r <= (t = ~~t) ? r : 0 <= t || 0 <= (t += r) ? t : 0;
          }
          function V(t) {
            return (t = ~~Math.ceil(+t)) < 0 ? 0 : t;
          }
          function J(t) {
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
              else for (var p = i, A = (55296 <= y && y <= 57343 && i++, encodeURIComponent(t.slice(p, i + 1)).substr(1).split("%")), R = 0; R < A.length; R++) r.push(parseInt(A[R], 16));
            }
            return r;
          }
          function bt(t) {
            return w.toByteArray(t);
          }
          function at(t, r, i, y) {
            for (var p = 0; p < y && !(p + i >= r.length || p >= t.length); p++) r[p + i] = t[p];
            return p;
          }
          function vt(t) {
            try {
              return decodeURIComponent(t);
            } catch {
              return "�";
            }
          }
          function lt(t, r) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(0 <= t, "specified a negative value for writing an unsigned value"), E(t <= r, "value is larger than maximum value for type"), E(Math.floor(t) === t, "value has a fractional component");
          }
          function dt(t, r, i) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(t <= r, "value larger than maximum allowed value"), E(i <= t, "value smaller than minimum allowed value"), E(Math.floor(t) === t, "value has a fractional component");
          }
          function It(t, r, i) {
            E(typeof t == "number", "cannot write a non-number as a number"), E(t <= r, "value larger than maximum allowed value"), E(i <= t, "value smaller than minimum allowed value");
          }
          function E(t, r) {
            if (!t) throw new Error(r || "Failed assertion");
          }
          f._augment = function(t) {
            return t._isBuffer = !0, t._get = t.get, t._set = t.set, t.get = x.get, t.set = x.set, t.write = x.write, t.toString = x.toString, t.toLocaleString = x.toString, t.toJSON = x.toJSON, t.copy = x.copy, t.slice = x.slice, t.readUInt8 = x.readUInt8, t.readUInt16LE = x.readUInt16LE, t.readUInt16BE = x.readUInt16BE, t.readUInt32LE = x.readUInt32LE, t.readUInt32BE = x.readUInt32BE, t.readInt8 = x.readInt8, t.readInt16LE = x.readInt16LE, t.readInt16BE = x.readInt16BE, t.readInt32LE = x.readInt32LE, t.readInt32BE = x.readInt32BE, t.readFloatLE = x.readFloatLE, t.readFloatBE = x.readFloatBE, t.readDoubleLE = x.readDoubleLE, t.readDoubleBE = x.readDoubleBE, t.writeUInt8 = x.writeUInt8, t.writeUInt16LE = x.writeUInt16LE, t.writeUInt16BE = x.writeUInt16BE, t.writeUInt32LE = x.writeUInt32LE, t.writeUInt32BE = x.writeUInt32BE, t.writeInt8 = x.writeInt8, t.writeInt16LE = x.writeInt16LE, t.writeInt16BE = x.writeInt16BE, t.writeInt32LE = x.writeInt32LE, t.writeInt32BE = x.writeInt32BE, t.writeFloatLE = x.writeFloatLE, t.writeFloatBE = x.writeFloatBE, t.writeDoubleLE = x.writeDoubleLE, t.writeDoubleBE = x.writeDoubleBE, t.fill = x.fill, t.inspect = x.inspect, t.toArrayBuffer = x.toArrayBuffer, t;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/buffer/index.js", "/node_modules/gulp-browserify/node_modules/buffer");
      }, { "base64-js": 2, buffer: 3, ieee754: 10, lYpoI2: 11 }], 4: [function(d, S, m) {
        (function(B, N, w, F, _, O, j, P, Y) {
          var w = d("buffer").Buffer, L = 4, f = new w(L);
          f.fill(0), S.exports = { hash: function(b, I, g, h) {
            for (var k = I(function(e, a) {
              e.length % L != 0 && (u = e.length + (L - e.length % L), e = w.concat([e, f], u));
              for (var u, C = [], T = a ? e.readInt32BE : e.readInt32LE, U = 0; U < e.length; U += L) C.push(T.call(e, U));
              return C;
            }(b = w.isBuffer(b) ? b : new w(b), h), 8 * b.length), I = h, s = new w(g), c = I ? s.writeInt32BE : s.writeInt32LE, n = 0; n < k.length; n++) c.call(s, k[n], 4 * n, !0);
            return s;
          } };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/helpers.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 5: [function(d, S, m) {
        (function(B, N, w, F, _, O, j, P, Y) {
          var w = d("buffer").Buffer, L = d("./sha"), f = d("./sha256"), b = d("./rng"), I = { sha1: L, sha256: f, md5: d("./md5") }, g = 64, h = new w(g);
          function k(e, a) {
            var u = I[e = e || "sha1"], C = [];
            return u || s("algorithm:", e, "is not yet supported"), { update: function(T) {
              return w.isBuffer(T) || (T = new w(T)), C.push(T), T.length, this;
            }, digest: function(T) {
              var U = w.concat(C), U = a ? function(x, $, V) {
                w.isBuffer($) || ($ = new w($)), w.isBuffer(V) || (V = new w(V)), $.length > g ? $ = x($) : $.length < g && ($ = w.concat([$, h], g));
                for (var J = new w(g), D = new w(g), nt = 0; nt < g; nt++) J[nt] = 54 ^ $[nt], D[nt] = 92 ^ $[nt];
                return V = x(w.concat([J, V])), x(w.concat([D, V]));
              }(u, a, U) : u(U);
              return C = null, T ? U.toString(T) : U;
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
      }, { "./md5": 6, "./rng": 7, "./sha": 8, "./sha256": 9, buffer: 3, lYpoI2: 11 }], 6: [function(d, S, m) {
        (function(B, N, M, F, _, O, j, P, Y) {
          var w = d("./helpers");
          function L(s, c) {
            s[c >> 5] |= 128 << c % 32, s[14 + (c + 64 >>> 9 << 4)] = c;
            for (var n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, u = 0; u < s.length; u += 16) {
              var C = n, T = o, U = e, x = a, n = b(n, o, e, a, s[u + 0], 7, -680876936), a = b(a, n, o, e, s[u + 1], 12, -389564586), e = b(e, a, n, o, s[u + 2], 17, 606105819), o = b(o, e, a, n, s[u + 3], 22, -1044525330);
              n = b(n, o, e, a, s[u + 4], 7, -176418897), a = b(a, n, o, e, s[u + 5], 12, 1200080426), e = b(e, a, n, o, s[u + 6], 17, -1473231341), o = b(o, e, a, n, s[u + 7], 22, -45705983), n = b(n, o, e, a, s[u + 8], 7, 1770035416), a = b(a, n, o, e, s[u + 9], 12, -1958414417), e = b(e, a, n, o, s[u + 10], 17, -42063), o = b(o, e, a, n, s[u + 11], 22, -1990404162), n = b(n, o, e, a, s[u + 12], 7, 1804603682), a = b(a, n, o, e, s[u + 13], 12, -40341101), e = b(e, a, n, o, s[u + 14], 17, -1502002290), n = I(n, o = b(o, e, a, n, s[u + 15], 22, 1236535329), e, a, s[u + 1], 5, -165796510), a = I(a, n, o, e, s[u + 6], 9, -1069501632), e = I(e, a, n, o, s[u + 11], 14, 643717713), o = I(o, e, a, n, s[u + 0], 20, -373897302), n = I(n, o, e, a, s[u + 5], 5, -701558691), a = I(a, n, o, e, s[u + 10], 9, 38016083), e = I(e, a, n, o, s[u + 15], 14, -660478335), o = I(o, e, a, n, s[u + 4], 20, -405537848), n = I(n, o, e, a, s[u + 9], 5, 568446438), a = I(a, n, o, e, s[u + 14], 9, -1019803690), e = I(e, a, n, o, s[u + 3], 14, -187363961), o = I(o, e, a, n, s[u + 8], 20, 1163531501), n = I(n, o, e, a, s[u + 13], 5, -1444681467), a = I(a, n, o, e, s[u + 2], 9, -51403784), e = I(e, a, n, o, s[u + 7], 14, 1735328473), n = g(n, o = I(o, e, a, n, s[u + 12], 20, -1926607734), e, a, s[u + 5], 4, -378558), a = g(a, n, o, e, s[u + 8], 11, -2022574463), e = g(e, a, n, o, s[u + 11], 16, 1839030562), o = g(o, e, a, n, s[u + 14], 23, -35309556), n = g(n, o, e, a, s[u + 1], 4, -1530992060), a = g(a, n, o, e, s[u + 4], 11, 1272893353), e = g(e, a, n, o, s[u + 7], 16, -155497632), o = g(o, e, a, n, s[u + 10], 23, -1094730640), n = g(n, o, e, a, s[u + 13], 4, 681279174), a = g(a, n, o, e, s[u + 0], 11, -358537222), e = g(e, a, n, o, s[u + 3], 16, -722521979), o = g(o, e, a, n, s[u + 6], 23, 76029189), n = g(n, o, e, a, s[u + 9], 4, -640364487), a = g(a, n, o, e, s[u + 12], 11, -421815835), e = g(e, a, n, o, s[u + 15], 16, 530742520), n = h(n, o = g(o, e, a, n, s[u + 2], 23, -995338651), e, a, s[u + 0], 6, -198630844), a = h(a, n, o, e, s[u + 7], 10, 1126891415), e = h(e, a, n, o, s[u + 14], 15, -1416354905), o = h(o, e, a, n, s[u + 5], 21, -57434055), n = h(n, o, e, a, s[u + 12], 6, 1700485571), a = h(a, n, o, e, s[u + 3], 10, -1894986606), e = h(e, a, n, o, s[u + 10], 15, -1051523), o = h(o, e, a, n, s[u + 1], 21, -2054922799), n = h(n, o, e, a, s[u + 8], 6, 1873313359), a = h(a, n, o, e, s[u + 15], 10, -30611744), e = h(e, a, n, o, s[u + 6], 15, -1560198380), o = h(o, e, a, n, s[u + 13], 21, 1309151649), n = h(n, o, e, a, s[u + 4], 6, -145523070), a = h(a, n, o, e, s[u + 11], 10, -1120210379), e = h(e, a, n, o, s[u + 2], 15, 718787259), o = h(o, e, a, n, s[u + 9], 21, -343485551), n = k(n, C), o = k(o, T), e = k(e, U), a = k(a, x);
            }
            return Array(n, o, e, a);
          }
          function f(s, c, n, o, e, a) {
            return k((c = k(k(c, s), k(o, a))) << e | c >>> 32 - e, n);
          }
          function b(s, c, n, o, e, a, u) {
            return f(c & n | ~c & o, s, c, e, a, u);
          }
          function I(s, c, n, o, e, a, u) {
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
          S.exports = function(s) {
            return w.hash(s, L, 16);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/md5.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 7: [function(d, S, m) {
        (function(B, N, M, F, _, O, j, P, Y) {
          S.exports = function(w) {
            for (var L, f = new Array(w), b = 0; b < w; b++) (3 & b) == 0 && (L = 4294967296 * Math.random()), f[b] = L >>> ((3 & b) << 3) & 255;
            return f;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/rng.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 8: [function(d, S, m) {
        (function(B, N, M, F, _, O, j, P, Y) {
          var w = d("./helpers");
          function L(I, g) {
            I[g >> 5] |= 128 << 24 - g % 32, I[15 + (g + 64 >> 9 << 4)] = g;
            for (var h, k, s, c = Array(80), n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, u = -1009589776, C = 0; C < I.length; C += 16) {
              for (var T = n, U = o, x = e, $ = a, V = u, J = 0; J < 80; J++) {
                c[J] = J < 16 ? I[C + J] : b(c[J - 3] ^ c[J - 8] ^ c[J - 14] ^ c[J - 16], 1);
                var D = f(f(b(n, 5), (D = o, k = e, s = a, (h = J) < 20 ? D & k | ~D & s : !(h < 40) && h < 60 ? D & k | D & s | k & s : D ^ k ^ s)), f(f(u, c[J]), (h = J) < 20 ? 1518500249 : h < 40 ? 1859775393 : h < 60 ? -1894007588 : -899497514)), u = a, a = e, e = b(o, 30), o = n, n = D;
              }
              n = f(n, T), o = f(o, U), e = f(e, x), a = f(a, $), u = f(u, V);
            }
            return Array(n, o, e, a, u);
          }
          function f(I, g) {
            var h = (65535 & I) + (65535 & g);
            return (I >> 16) + (g >> 16) + (h >> 16) << 16 | 65535 & h;
          }
          function b(I, g) {
            return I << g | I >>> 32 - g;
          }
          S.exports = function(I) {
            return w.hash(I, L, 20, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 9: [function(d, S, m) {
        (function(B, N, M, F, _, O, j, P, Y) {
          function w(g, h) {
            var k = (65535 & g) + (65535 & h);
            return (g >> 16) + (h >> 16) + (k >> 16) << 16 | 65535 & k;
          }
          function L(g, h) {
            var k, s = new Array(1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298), c = new Array(1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225), n = new Array(64);
            g[h >> 5] |= 128 << 24 - h % 32, g[15 + (h + 64 >> 9 << 4)] = h;
            for (var o, e, a = 0; a < g.length; a += 16) {
              for (var u = c[0], C = c[1], T = c[2], U = c[3], x = c[4], $ = c[5], V = c[6], J = c[7], D = 0; D < 64; D++) n[D] = D < 16 ? g[D + a] : w(w(w((e = n[D - 2], b(e, 17) ^ b(e, 19) ^ I(e, 10)), n[D - 7]), (e = n[D - 15], b(e, 7) ^ b(e, 18) ^ I(e, 3))), n[D - 16]), k = w(w(w(w(J, b(e = x, 6) ^ b(e, 11) ^ b(e, 25)), x & $ ^ ~x & V), s[D]), n[D]), o = w(b(o = u, 2) ^ b(o, 13) ^ b(o, 22), u & C ^ u & T ^ C & T), J = V, V = $, $ = x, x = w(U, k), U = T, T = C, C = u, u = w(k, o);
              c[0] = w(u, c[0]), c[1] = w(C, c[1]), c[2] = w(T, c[2]), c[3] = w(U, c[3]), c[4] = w(x, c[4]), c[5] = w($, c[5]), c[6] = w(V, c[6]), c[7] = w(J, c[7]);
            }
            return c;
          }
          var f = d("./helpers"), b = function(g, h) {
            return g >>> h | g << 32 - h;
          }, I = function(g, h) {
            return g >>> h;
          };
          S.exports = function(g) {
            return f.hash(g, L, 32, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha256.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 10: [function(d, S, m) {
        (function(B, N, M, F, _, O, j, P, Y) {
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
          }, m.write = function(w, L, f, b, I, u) {
            var h, k, s = 8 * u - I - 1, c = (1 << s) - 1, n = c >> 1, o = I === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, e = b ? 0 : u - 1, a = b ? 1 : -1, u = L < 0 || L === 0 && 1 / L < 0 ? 1 : 0;
            for (L = Math.abs(L), isNaN(L) || L === 1 / 0 ? (k = isNaN(L) ? 1 : 0, h = c) : (h = Math.floor(Math.log(L) / Math.LN2), L * (b = Math.pow(2, -h)) < 1 && (h--, b *= 2), 2 <= (L += 1 <= h + n ? o / b : o * Math.pow(2, 1 - n)) * b && (h++, b /= 2), c <= h + n ? (k = 0, h = c) : 1 <= h + n ? (k = (L * b - 1) * Math.pow(2, I), h += n) : (k = L * Math.pow(2, n - 1) * Math.pow(2, I), h = 0)); 8 <= I; w[f + e] = 255 & k, e += a, k /= 256, I -= 8) ;
            for (h = h << I | k, s += I; 0 < s; w[f + e] = 255 & h, e += a, h /= 256, s -= 8) ;
            w[f + e - a] |= 128 * u;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/ieee754/index.js", "/node_modules/gulp-browserify/node_modules/ieee754");
      }, { buffer: 3, lYpoI2: 11 }], 11: [function(d, S, m) {
        (function(B, N, M, F, _, O, j, P, Y) {
          var w, L, f;
          function b() {
          }
          (B = S.exports = {}).nextTick = (L = typeof window < "u" && window.setImmediate, f = typeof window < "u" && window.postMessage && window.addEventListener, L ? function(I) {
            return window.setImmediate(I);
          } : f ? (w = [], window.addEventListener("message", function(I) {
            var g = I.source;
            g !== window && g !== null || I.data !== "process-tick" || (I.stopPropagation(), 0 < w.length && w.shift()());
          }, !0), function(I) {
            w.push(I), window.postMessage("process-tick", "*");
          }) : function(I) {
            setTimeout(I, 0);
          }), B.title = "browser", B.browser = !0, B.env = {}, B.argv = [], B.on = b, B.addListener = b, B.once = b, B.off = b, B.removeListener = b, B.removeAllListeners = b, B.emit = b, B.binding = function(I) {
            throw new Error("process.binding is not supported");
          }, B.cwd = function() {
            return "/";
          }, B.chdir = function(I) {
            throw new Error("process.chdir is not supported");
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/process/browser.js", "/node_modules/gulp-browserify/node_modules/process");
      }, { buffer: 3, lYpoI2: 11 }] }, {}, [1])(1);
    });
  }(pt)), pt.exports;
}
var Wt = Ht();
const qt = /* @__PURE__ */ Kt(Wt), zt = `${tt}/library-changed`, Vt = `${tt}/setup`;
function Xt(l) {
  const v = localStorage.getItem(Bt.SPELL_LIST_METADATA_KEY), S = JSON.parse(v ?? "[]").map(
    (m) => [m, Nt(`$.${m}`, !0)]
  ).filter(
    (m) => m[1] != null
  ).map(
    ([m, B]) => [m, qt.sha1(B)]
  );
  z.broadcast.sendMessage(
    Vt,
    {
      type: "LOCAL_SPELLS_LIST",
      destination: l,
      localSpells: [],
      localSpellsList: S
    },
    { destination: "REMOTE" }
  );
}
Promise.resolve();
function Qt(l) {
  return typeof l.loop == "boolean" && Number.isFinite(l.volume) && l.volume >= 0 && l.volume <= 1 && Number.isFinite(l.start) && l.start >= 0 && (l.end === null || Number.isFinite(l.end) && l.end > l.start);
}
function Zt(l) {
  if (l.length > 1200) throw Error("The audio URL is too long.");
  const v = new URL(l);
  if (v.protocol !== "https:" || v.username || v.password) throw Error("Use a public HTTPS audio URL.");
  if (Ct(v)) {
    const d = Ut(v.href);
    if (!d) throw Error("Paste the Suno embed or song URL with its full song ID.");
    return d;
  }
  return (v.hostname === "www.dropbox.com" || v.hostname === "dropbox.com") && (v.searchParams.delete("dl"), v.searchParams.set("raw", "1")), v.href;
}
const Lt = "https://rin-okay.github.io/motif-audio/", te = [
  ["stillwater", "Stillwater", "music", "ambient", "loop, ambient, music", 8],
  ["lantern-lane", "Lantern Lane", "music", "town-themes", "loop, town, music", 12],
  ["iron-pulse", "Iron Pulse", "music", "combat", "loop, combat, music", 10],
  ["silver-bell", "Silver Bell", "effect", "combat", "bell, magic", 1.45],
  ["low-knock", "Low Knock", "effect", "others", "door, impact", 0.85],
  ["soft-sweep", "Soft Sweep", "effect", "others", "wind, motion", 1.15],
  ["lantern-mist", "Lantern Mist", "music", "ambient", "loop, ambient, bells", 12, Lt + "music/lantern-mist.mp3"],
  ["fireball-explosion", "Fireball Explosion", "effect", "combat", "fire, explosion, magic", 1.65, Lt + "sfx/fireball-explosion.mp3"]
], jt = Object.fromEntries(te.map(([l, v, d, S, m, B, N]) => [
  l,
  { name: v, audio: { url: N ?? Yt("audio/" + l + ".mp3"), category: d, folder: S, tags: m, duration: B, volume: 0.65, start: 0, end: null, loop: d === "music" } }
])), ee = Object.keys(jt);
function Nt(l, v = !1) {
  if (l.startsWith("$.")) {
    const d = l.substring(2), S = localStorage.getItem(
      v ? `${tt}/spells/${d}` : `${tt}/spells/${z.room.id}/${d}`
    );
    return S == null ? void 0 : JSON.parse(S);
  }
  return jt[l];
}
const mt = tt + "/audio-settings", ct = "motif-configuration", Ot = tt + "/settings/" + Jt.PLAYERS_CAN_CAST_SPELLS, wt = Bt.SPELL_LIST_METADATA_KEY, ne = (l) => tt + "/spells/" + l, et = (l) => l !== null && typeof l == "object" && !Array.isArray(l), gt = (l) => typeof l == "boolean", it = (l) => typeof l == "string" && /^[\w-]{1,128}$/.test(l), yt = (l) => typeof l == "string" && l.trim().length > 0 && l.length <= 255, xt = (l) => typeof l == "number" && Number.isFinite(l) && l >= 0 && l <= 1;
function G(l, v) {
  if (!l) throw Error(v);
}
function Rt() {
  const l = JSON.parse(localStorage.getItem(wt) ?? "[]");
  return Array.isArray(l) ? l.filter(it) : [];
}
async function re(l, v) {
  G(await z.player.getRole() === "GM", "Only the GM can export a Motif configuration.");
  let d = null;
  if (await z.scene.isReady()) {
    const [N, M] = await Promise.all([z.scene.getMetadata(), l ?? z.scene.items.getItems(st)]);
    d = {
      ...Pt(N),
      playersCanCast: N[Ot] === !0,
      listeners: Dt(M).map(({ tokenId: F, userId: _, name: O }) => ({ tokenId: F, userId: _, name: O }))
    };
  }
  const S = Object.fromEntries(Rt().flatMap((N) => {
    const M = Nt("$." + N, !0);
    return M ? [[N, M]] : [];
  })), { music: m = 0.7, effect: B = 0.85 } = v ?? JSON.parse(localStorage.getItem(mt) ?? "{}");
  return { type: ct, version: 1, mix: { music: m, effect: B }, sounds: S, scene: d };
}
function oe(l, v) {
  G(et(l) && l.type === ct && l.version === 1, "Choose a Motif configuration backup."), G(et(l.mix) && xt(l.mix.music) && xt(l.mix.effect), "The backup has invalid mix levels."), G(et(l.sounds) && Object.keys(l.sounds).length <= 50, "The backup has an invalid sound library.");
  const d = l.mix, S = {};
  for (const [_, O] of Object.entries(l.sounds)) {
    G(/^[\w-]{1,80}$/.test(_) && !Object.hasOwn(Object.prototype, _) && et(O) && yt(O.name) && et(O.audio), "A sound definition is invalid.");
    const j = O.audio;
    G(typeof j.url == "string" && (j.category === "music" || j.category === "effect") && typeof j.tags == "string" && j.tags.length <= 120 && (j.folder === void 0 || typeof j.folder == "string" && j.folder.length <= 80) && (j.duration === void 0 || Number.isFinite(j.duration) && Number(j.duration) > 0) && Qt(j), "Invalid sound settings for " + O.name);
    const P = Zt(j.url);
    G(!Ut(P) || j.category === "music", "A Suno track must be in Music.");
    const { category: Y, folder: w, duration: L, tags: f, volume: b, start: I, end: g, loop: h } = j;
    S[_] = { name: O.name, audio: { url: P, category: Y, folder: w, duration: L, tags: f, volume: b, start: I, end: g, loop: h } };
  }
  if (l.scene === null) return { type: ct, version: 1, mix: d, sounds: S, scene: null };
  const m = l.scene;
  G(
    et(m) && gt(m.playersCanCast) && Array.isArray(m.triggers) && m.triggers.length <= 250 && Array.isArray(m.rules) && m.rules.length <= 250 && Array.isArray(m.listeners) && m.listeners.length <= 1e3,
    "The backup has invalid scene settings."
  );
  const B = /* @__PURE__ */ new Map();
  for (const _ of m.triggers) {
    G(et(_) && it(_.id) && yt(_.name) && (_.kind === "line" || _.kind === "region") && Array.isArray(_.points) && _.points.length <= 64 && _.points.every((P) => et(P) && Number.isFinite(P.x) && Number.isFinite(P.y)) && Gt(_.kind, _.points), "Invalid trigger geometry.");
    const { kind: O, points: j } = _;
    B.set(_.id, { id: _.id, name: _.name, kind: O, points: j.map(({ x: P, y: Y }) => ({ x: P, y: Y })) });
  }
  G(B.size === m.triggers.length, "The backup has duplicate trigger IDs.");
  const N = /* @__PURE__ */ new Map(), M = /* @__PURE__ */ new Set([...ee, ...v.concat(Object.keys(S)).map((_) => "$." + _)]);
  for (const _ of m.rules) {
    G(et(_) && it(_.id) && typeof _.triggerId == "string" && typeof _.soundId == "string" && M.has(_.soundId) && gt(_.loop) && gt(_.ripple) && (_.audience === "all" || _.audience === "token") && Array.isArray(_.stopTags) && _.stopTags.length <= 100 && _.stopTags.every((h) => typeof h == "string" && h.length <= 120), "An automation has invalid settings.");
    const O = B.get(_.triggerId);
    G(O && ["none", ...Et(O.kind)].includes(String(_.start)) && ["none", ...Et(O.kind)].includes(String(_.stop)), "An automation references a missing trigger or event.");
    const { id: j, triggerId: P, soundId: Y, start: w, stop: L, loop: f, audience: b, ripple: I, stopTags: g } = _;
    N.set(j, { id: j, triggerId: P, soundId: Y, start: w, stop: L, loop: f, audience: b, ripple: I, stopTags: g });
  }
  G(N.size === m.rules.length, "The backup has duplicate automation IDs.");
  const F = /* @__PURE__ */ new Map();
  for (const _ of m.listeners) {
    G(et(_) && it(_.tokenId) && it(_.userId) && yt(_.name), "A token listener is invalid.");
    const { tokenId: O, name: j, userId: P } = _;
    F.set(O, { tokenId: O, name: j, userId: P });
  }
  return G(F.size === m.listeners.length, "The backup has duplicate token listeners."), { type: ct, version: 1, mix: d, sounds: S, scene: {
    triggers: [...B.values()],
    rules: [...N.values()],
    listeners: [...F.values()],
    playersCanCast: m.playersCanCast
  } };
}
function ie(l, v) {
  const d = /* @__PURE__ */ new Map(), S = [], m = /* @__PURE__ */ new Set(), B = new Map(v.map((M) => [M.id, M]));
  for (const M of l)
    B.has(M.tokenId) && (d.set(M.tokenId, M.userId), m.add(M.tokenId));
  const N = /* @__PURE__ */ new Map();
  for (const { name: M } of l) N.set(M, (N.get(M) ?? 0) + 1);
  for (const M of l) {
    if (B.has(M.tokenId) || N.get(M.name) !== 1) continue;
    const F = v.filter((_) => _.name === M.name);
    F.length === 1 && !d.has(F[0].id) && (d.set(F[0].id, M.userId), m.add(M.tokenId));
  }
  for (const M of l) m.has(M.tokenId) || S.push(M.name);
  return { matches: d, skipped: S };
}
function se(l, v) {
  var B;
  const d = Rt(), S = oe(l, d), m = [.../* @__PURE__ */ new Set([...d, ...Object.keys(S.sounds)])];
  return G(m.length <= 50, "The combined library would exceed Motif’s 50 custom sounds."), { backup: S, ids: m, ...ie(((B = S.scene) == null ? void 0 : B.listeners) ?? [], v) };
}
async function ue(l, v = () => !0, d, S = ["sounds", "mix", "scene"]) {
  var P;
  const m = S.includes("sounds"), B = S.includes("mix");
  G(await z.player.getRole() === "GM", "Only the GM can import a Motif configuration.");
  let N = !1;
  const M = z.scene.onReadyChange(() => {
    N = !0;
  }), F = /* @__PURE__ */ new Map(), _ = {};
  let O = !1;
  function j(Y, w) {
    F.set(Y, localStorage.getItem(Y)), localStorage.setItem(Y, JSON.stringify(w));
  }
  try {
    const Y = await z.scene.isReady(), w = Y ? await z.scene.items.getItems(st) : [], { backup: L, ids: f, matches: b } = se(l, w);
    if (d) {
      const g = await re(w);
      G(JSON.stringify(g) === JSON.stringify(d), "Motif data changed. Preview the backup again.");
    }
    G(!L.scene || Y, "Open a scene before importing this backup’s automations.");
    const I = m ? { [wt]: f } : {};
    if (S.includes("scene") && L.scene) {
      const { triggers: g, rules: h, playersCanCast: k } = L.scene;
      for (const s of g) I[kt + s.id] = s;
      for (const s of h) I[Mt + s.id] = s;
      I[Ot] = k;
    }
    if (Y) {
      const g = await z.scene.getMetadata();
      for (const h of Object.keys(I)) _[h] = g[h];
    }
    if (G(await z.player.getRole() === "GM" && !N && v(), "The scene or your GM access changed."), m) {
      for (const [g, h] of Object.entries(L.sounds)) j(ne(g), h);
      j(wt, f);
    }
    if (B && j(mt, L.mix), Y && Object.keys(I).length && (await z.scene.setMetadata(I), O = !0, G(!N && v(), "The scene changed during import."), S.includes("scene") && b.size && await z.scene.items.updateItems([...b.keys()], (g) => {
      G(!N && v(), "The scene changed during import.");
      const h = new Set(g.filter(st).map((k) => k.id));
      G([...b.keys()].every((k) => h.has(k)), "A Motif listener token disappeared.");
      for (const k of g) st(k) && (k.metadata[Tt] = { userId: b.get(k.id) });
    })), Y && m)
      try {
        Xt("all");
      } catch (g) {
        console.warn(g);
      }
    return await Promise.allSettled([
      ...m ? [z.broadcast.sendMessage(zt, {}, { destination: "LOCAL" })] : [],
      ...B ? [z.broadcast.sendMessage(mt, {}, { destination: "LOCAL" })] : []
    ]), { mix: L.mix, unmatched: (((P = L.scene) == null ? void 0 : P.listeners.length) ?? 0) - b.size };
  } catch (Y) {
    O && !N && await z.scene.setMetadata(_).catch(console.warn);
    for (const [w, L] of F)
      try {
        L === null ? localStorage.removeItem(w) : localStorage.setItem(w, L);
      } catch (f) {
        console.warn(f);
      }
    throw Y;
  } finally {
    M();
  }
}
export {
  ue as applyMotifConfiguration,
  se as planMotifConfiguration,
  re as snapshotMotifConfiguration
};

import z from "../obr.js";
const tt = "io.github.rin-okay.motif-v2", Ft = new URL("/owlbear-overhead-chat/motif/", window.location.origin).href, Yt = (l) => new URL(l, Ft).href, Bt = {
  SPELL_LIST_METADATA_KEY: `${tt}/spell-list`
}, kt = tt + "/trigger/", Mt = tt + "/rule/", Tt = tt + "/audio-token";
function Pt(l) {
  const I = Object.entries(l).flatMap(([b, B]) => b.startsWith(kt) && B ? [B] : []), d = new Set(I.map((b) => b.id)), S = Object.entries(l).flatMap(([b, B]) => b.startsWith(Mt) && B && d.has(B.triggerId) ? [B] : []);
  return { triggers: I, rules: S };
}
function st(l) {
  return l.layer === "CHARACTER" && l.type === "IMAGE";
}
function Dt(l) {
  return l.flatMap((I) => {
    const d = I.metadata[Tt];
    return st(I) && (d != null && d.userId) ? [{
      tokenId: I.id,
      userId: d.userId,
      name: I.name || "Character",
      position: I.position
    }] : [];
  });
}
function Et(l) {
  return l === "region" ? ["enter", "exit"] : ["cross"];
}
const rt = 1e-7, ht = (l, I) => ({ x: l.x - I.x, y: l.y - I.y }), ft = (l, I) => l.x * I.y - l.y * I.x, At = (l, I) => Math.hypot(l.x - I.x, l.y - I.y) < rt;
function $t(l, I, d, S) {
  const b = ht(I, l), B = ht(S, d), R = ht(d, l), k = ft(b, B);
  if (Math.abs(k) < rt) return;
  const Y = ft(R, B) / k, _ = ft(R, b) / k;
  if (Y >= -rt && Y <= 1 + rt && _ >= -rt && _ <= 1 + rt)
    return Math.max(0, Math.min(1, Y));
}
function Gt(l, I) {
  if (!I.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y))) return !1;
  if (l === "line") return I.length === 2 && !At(I[0], I[1]);
  if (I.length < 3 || I.length > 64 || I.some((d, S) => I.slice(S + 1).some((b) => At(d, b)))) return !1;
  for (let d = 0; d < I.length; d++)
    for (let S = d + 2; S < I.length; S++)
      if (!(d === 0 && S === I.length - 1) && $t(I[d], I[(d + 1) % I.length], I[S], I[(S + 1) % I.length]) !== void 0)
        return !1;
  return Math.abs(I.reduce((d, S, b) => d + ft(S, I[(b + 1) % I.length]), 0)) > rt;
}
function Ct(l) {
  return l.hostname === "suno.com" || l.hostname === "www.suno.com";
}
function Ut(l) {
  var S;
  let I;
  try {
    I = new URL(l);
  } catch {
    return;
  }
  if (I.protocol !== "https:" || I.username || I.password || I.port || !Ct(I)) return;
  const d = (S = /^\/(?:embed|song)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i.exec(I.pathname)) == null ? void 0 : S[1];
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
  return St || (St = 1, function(l, I) {
    (function(d) {
      l.exports = d();
    })(function() {
      return function d(S, b, B) {
        function R(_, T) {
          if (!b[_]) {
            if (!S[_]) {
              var U = typeof ut == "function" && ut;
              if (!T && U) return U(_, !0);
              if (k) return k(_, !0);
              throw new Error("Cannot find module '" + _ + "'");
            }
            T = b[_] = { exports: {} }, S[_][0].call(T.exports, function(O) {
              var $ = S[_][1][O];
              return R($ || O);
            }, T, T.exports, d, S, b, B);
          }
          return b[_].exports;
        }
        for (var k = typeof ut == "function" && ut, Y = 0; Y < B.length; Y++) R(B[Y]);
        return R;
      }({ 1: [function(d, S, b) {
        (function(B, R, k, Y, _, T, U, O, $) {
          var w = d("crypto");
          function x(s, c) {
            c = v(s, c);
            var n;
            return (n = c.algorithm !== "passthrough" ? w.createHash(c.algorithm) : new M()).write === void 0 && (n.write = n.update, n.end = n.update), m(c, n).dispatch(s), n.update || n.end(""), n.digest ? n.digest(c.encoding === "buffer" ? void 0 : c.encoding) : (s = n.read(), c.encoding !== "buffer" ? s.toString(c.encoding) : s);
          }
          (b = S.exports = x).sha1 = function(s) {
            return x(s);
          }, b.keys = function(s) {
            return x(s, { excludeValues: !0, algorithm: "sha1", encoding: "hex" });
          }, b.MD5 = function(s) {
            return x(s, { algorithm: "md5", encoding: "hex" });
          }, b.keysMD5 = function(s) {
            return x(s, { algorithm: "md5", encoding: "hex", excludeValues: !0 });
          };
          var u = w.getHashes ? w.getHashes().slice() : ["sha1", "md5"], g = (u.push("passthrough"), ["buffer", "hex", "binary", "base64"]);
          function v(s, c) {
            var n = {};
            if (n.algorithm = (c = c || {}).algorithm || "sha1", n.encoding = c.encoding || "hex", n.excludeValues = !!c.excludeValues, n.algorithm = n.algorithm.toLowerCase(), n.encoding = n.encoding.toLowerCase(), n.ignoreUnknown = c.ignoreUnknown === !0, n.respectType = c.respectType !== !1, n.respectFunctionNames = c.respectFunctionNames !== !1, n.respectFunctionProperties = c.respectFunctionProperties !== !1, n.unorderedArrays = c.unorderedArrays === !0, n.unorderedSets = c.unorderedSets !== !1, n.unorderedObjects = c.unorderedObjects !== !1, n.replacer = c.replacer || void 0, n.excludeKeys = c.excludeKeys || void 0, s === void 0) throw new Error("Object argument required.");
            for (var o = 0; o < u.length; ++o) u[o].toLowerCase() === n.algorithm.toLowerCase() && (n.algorithm = u[o]);
            if (u.indexOf(n.algorithm) === -1) throw new Error('Algorithm "' + n.algorithm + '"  not supported. supported values: ' + u.join(", "));
            if (g.indexOf(n.encoding) === -1 && n.algorithm !== "passthrough") throw new Error('Encoding "' + n.encoding + '"  not supported. supported values: ' + g.join(", "));
            return n;
          }
          function y(s) {
            if (typeof s == "function") return /^function\s+\w*\s*\(\s*\)\s*{\s+\[native code\]\s+}$/i.exec(Function.prototype.toString.call(s)) != null;
          }
          function m(s, c, n) {
            n = n || [];
            function o(e) {
              return c.update ? c.update(e, "utf8") : c.write(e, "utf8");
            }
            return { dispatch: function(e) {
              return this["_" + ((e = s.replacer ? s.replacer(e) : e) === null ? "null" : typeof e)](e);
            }, _object: function(e) {
              var a, f = Object.prototype.toString.call(e), j = /\[object (.*)\]/i.exec(f);
              if (j = (j = j ? j[1] : "unknown:[" + f + "]").toLowerCase(), 0 <= (f = n.indexOf(e))) return this.dispatch("[CIRCULAR:" + f + "]");
              if (n.push(e), k !== void 0 && k.isBuffer && k.isBuffer(e)) return o("buffer:"), o(e);
              if (j === "object" || j === "function" || j === "asyncfunction") return f = Object.keys(e), s.unorderedObjects && (f = f.sort()), s.respectType === !1 || y(e) || f.splice(0, 0, "prototype", "__proto__", "constructor"), s.excludeKeys && (f = f.filter(function(C) {
                return !s.excludeKeys(C);
              })), o("object:" + f.length + ":"), a = this, f.forEach(function(C) {
                a.dispatch(C), o(":"), s.excludeValues || a.dispatch(e[C]), o(",");
              });
              if (!this["_" + j]) {
                if (s.ignoreUnknown) return o("[" + j + "]");
                throw new Error('Unknown object type "' + j + '"');
              }
              this["_" + j](e);
            }, _array: function(e, C) {
              C = C !== void 0 ? C : s.unorderedArrays !== !1;
              var f = this;
              if (o("array:" + e.length + ":"), !C || e.length <= 1) return e.forEach(function(N) {
                return f.dispatch(N);
              });
              var j = [], C = e.map(function(N) {
                var L = new M(), D = n.slice();
                return m(s, L, D).dispatch(N), j = j.concat(D.slice(n.length)), L.read().toString();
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
          function M() {
            return { buf: "", write: function(s) {
              this.buf += s;
            }, end: function(s) {
              this.buf += s;
            }, read: function() {
              return this.buf;
            } };
          }
          b.writeToStream = function(s, c, n) {
            return n === void 0 && (n = c, c = {}), m(c = v(s, c), n).dispatch(s);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/fake_9a5aa49d.js", "/");
      }, { buffer: 3, crypto: 5, lYpoI2: 11 }], 2: [function(d, S, b) {
        (function(B, R, k, Y, _, T, U, O, $) {
          (function(w) {
            var x = typeof Uint8Array < "u" ? Uint8Array : Array, u = 43, g = 47, v = 48, y = 97, m = 65, M = 45, s = 95;
            function c(n) {
              return n = n.charCodeAt(0), n === u || n === M ? 62 : n === g || n === s ? 63 : n < v ? -1 : n < v + 10 ? n - v + 26 + 26 : n < m + 26 ? n - m : n < y + 26 ? n - y + 26 : void 0;
            }
            w.toByteArray = function(n) {
              var o, e;
              if (0 < n.length % 4) throw new Error("Invalid string. Length must be a multiple of 4");
              var a = n.length, a = n.charAt(a - 2) === "=" ? 2 : n.charAt(a - 1) === "=" ? 1 : 0, f = new x(3 * n.length / 4 - a), j = 0 < a ? n.length - 4 : n.length, C = 0;
              function N(L) {
                f[C++] = L;
              }
              for (o = 0; o < j; o += 4, 0) N((16711680 & (e = c(n.charAt(o)) << 18 | c(n.charAt(o + 1)) << 12 | c(n.charAt(o + 2)) << 6 | c(n.charAt(o + 3)))) >> 16), N((65280 & e) >> 8), N(255 & e);
              return a == 2 ? N(255 & (e = c(n.charAt(o)) << 2 | c(n.charAt(o + 1)) >> 4)) : a == 1 && (N((e = c(n.charAt(o)) << 10 | c(n.charAt(o + 1)) << 4 | c(n.charAt(o + 2)) >> 2) >> 8 & 255), N(255 & e)), f;
            }, w.fromByteArray = function(n) {
              var o, e, a, f, j = n.length % 3, C = "";
              function N(L) {
                return "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".charAt(L);
              }
              for (o = 0, a = n.length - j; o < a; o += 3) e = (n[o] << 16) + (n[o + 1] << 8) + n[o + 2], C += N((f = e) >> 18 & 63) + N(f >> 12 & 63) + N(f >> 6 & 63) + N(63 & f);
              switch (j) {
                case 1:
                  C = (C += N((e = n[n.length - 1]) >> 2)) + N(e << 4 & 63) + "==";
                  break;
                case 2:
                  C = (C = (C += N((e = (n[n.length - 2] << 8) + n[n.length - 1]) >> 10)) + N(e >> 4 & 63)) + N(e << 2 & 63) + "=";
              }
              return C;
            };
          })(b === void 0 ? this.base64js = {} : b);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/base64-js/lib/b64.js", "/node_modules/gulp-browserify/node_modules/base64-js/lib");
      }, { buffer: 3, lYpoI2: 11 }], 3: [function(d, S, b) {
        (function(B, R, u, Y, _, T, U, O, $) {
          var w = d("base64-js"), x = d("ieee754");
          function u(t, r, i) {
            if (!(this instanceof u)) return new u(t, r, i);
            var p, h, A, F, K = typeof t;
            if (r === "base64" && K == "string") for (t = (F = t).trim ? F.trim() : F.replace(/^\s+|\s+$/g, ""); t.length % 4 != 0; ) t += "=";
            if (K == "number") p = V(t);
            else if (K == "string") p = u.byteLength(t, r);
            else {
              if (K != "object") throw new Error("First argument needs to be a number, array or string.");
              p = V(t.length);
            }
            if (u._useTypedArrays ? h = u._augment(new Uint8Array(p)) : ((h = this).length = p, h._isBuffer = !0), u._useTypedArrays && typeof t.byteLength == "number") h._set(t);
            else if (J(F = t) || u.isBuffer(F) || F && typeof F == "object" && typeof F.length == "number") for (A = 0; A < p; A++) u.isBuffer(t) ? h[A] = t.readUInt8(A) : h[A] = t[A];
            else if (K == "string") h.write(t, 0, r);
            else if (K == "number" && !u._useTypedArrays && !i) for (A = 0; A < p; A++) h[A] = 0;
            return h;
          }
          function g(t, r, i, p) {
            return u._charsWritten = at(function(h) {
              for (var A = [], F = 0; F < h.length; F++) A.push(255 & h.charCodeAt(F));
              return A;
            }(r), t, i, p);
          }
          function v(t, r, i, p) {
            return u._charsWritten = at(function(h) {
              for (var A, F, K = [], W = 0; W < h.length; W++) F = h.charCodeAt(W), A = F >> 8, F = F % 256, K.push(F), K.push(A);
              return K;
            }(r), t, i, p);
          }
          function y(t, r, i) {
            var p = "";
            i = Math.min(t.length, i);
            for (var h = r; h < i; h++) p += String.fromCharCode(t[h]);
            return p;
          }
          function m(t, r, i, A) {
            A || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length"));
            var h, A = t.length;
            if (!(A <= r)) return i ? (h = t[r], r + 1 < A && (h |= t[r + 1] << 8)) : (h = t[r] << 8, r + 1 < A && (h |= t[r + 1])), h;
          }
          function M(t, r, i, A) {
            A || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length"));
            var h, A = t.length;
            if (!(A <= r)) return i ? (r + 2 < A && (h = t[r + 2] << 16), r + 1 < A && (h |= t[r + 1] << 8), h |= t[r], r + 3 < A && (h += t[r + 3] << 24 >>> 0)) : (r + 1 < A && (h = t[r + 1] << 16), r + 2 < A && (h |= t[r + 2] << 8), r + 3 < A && (h |= t[r + 3]), h += t[r] << 24 >>> 0), h;
          }
          function s(t, r, i, p) {
            if (p || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return p = m(t, r, i, !0), 32768 & p ? -1 * (65535 - p + 1) : p;
          }
          function c(t, r, i, p) {
            if (p || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return p = M(t, r, i, !0), 2147483648 & p ? -1 * (4294967295 - p + 1) : p;
          }
          function n(t, r, i, p) {
            return p || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 3 < t.length, "Trying to read beyond buffer length")), x.read(t, r, i, 23, 4);
          }
          function o(t, r, i, p) {
            return p || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 7 < t.length, "Trying to read beyond buffer length")), x.read(t, r, i, 52, 8);
          }
          function e(t, r, i, p, h) {
            if (h || (E(r != null, "missing value"), E(typeof p == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "trying to write beyond buffer length"), lt(r, 65535)), h = t.length, !(h <= i)) for (var A = 0, F = Math.min(h - i, 2); A < F; A++) t[i + A] = (r & 255 << 8 * (p ? A : 1 - A)) >>> 8 * (p ? A : 1 - A);
          }
          function a(t, r, i, p, h) {
            if (h || (E(r != null, "missing value"), E(typeof p == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "trying to write beyond buffer length"), lt(r, 4294967295)), h = t.length, !(h <= i)) for (var A = 0, F = Math.min(h - i, 4); A < F; A++) t[i + A] = r >>> 8 * (p ? A : 3 - A) & 255;
          }
          function f(t, r, i, p, h) {
            h || (E(r != null, "missing value"), E(typeof p == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "Trying to write beyond buffer length"), dt(r, 32767, -32768)), t.length <= i || e(t, 0 <= r ? r : 65535 + r + 1, i, p, h);
          }
          function j(t, r, i, p, h) {
            h || (E(r != null, "missing value"), E(typeof p == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), dt(r, 2147483647, -2147483648)), t.length <= i || a(t, 0 <= r ? r : 4294967295 + r + 1, i, p, h);
          }
          function C(t, r, i, p, h) {
            h || (E(r != null, "missing value"), E(typeof p == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), It(r, 34028234663852886e22, -34028234663852886e22)), t.length <= i || x.write(t, r, i, p, 23, 4);
          }
          function N(t, r, i, p, h) {
            h || (E(r != null, "missing value"), E(typeof p == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 7 < t.length, "Trying to write beyond buffer length"), It(r, 17976931348623157e292, -17976931348623157e292)), t.length <= i || x.write(t, r, i, p, 52, 8);
          }
          b.Buffer = u, b.SlowBuffer = u, b.INSPECT_MAX_BYTES = 50, u.poolSize = 8192, u._useTypedArrays = function() {
            try {
              var t = new ArrayBuffer(0), r = new Uint8Array(t);
              return r.foo = function() {
                return 42;
              }, r.foo() === 42 && typeof r.subarray == "function";
            } catch {
              return !1;
            }
          }(), u.isEncoding = function(t) {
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
          }, u.isBuffer = function(t) {
            return !(t == null || !t._isBuffer);
          }, u.byteLength = function(t, r) {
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
          }, u.concat = function(t, r) {
            if (E(J(t), `Usage: Buffer.concat(list, [totalLength])
list should be an Array.`), t.length === 0) return new u(0);
            if (t.length === 1) return t[0];
            if (typeof r != "number") for (h = r = 0; h < t.length; h++) r += t[h].length;
            for (var i = new u(r), p = 0, h = 0; h < t.length; h++) {
              var A = t[h];
              A.copy(i, p), p += A.length;
            }
            return i;
          }, u.prototype.write = function(t, r, i, p) {
            isFinite(r) ? isFinite(i) || (p = i, i = void 0) : (W = p, p = r, r = i, i = W), r = Number(r) || 0;
            var h, A, F, K, W = this.length - r;
            switch ((!i || W < (i = Number(i))) && (i = W), p = String(p || "utf8").toLowerCase()) {
              case "hex":
                h = function(Z, X, Q, q) {
                  Q = Number(Q) || 0;
                  var H = Z.length - Q;
                  (!q || H < (q = Number(q))) && (q = H), E((H = X.length) % 2 == 0, "Invalid hex string"), H / 2 < q && (q = H / 2);
                  for (var ot = 0; ot < q; ot++) {
                    var _t = parseInt(X.substr(2 * ot, 2), 16);
                    E(!isNaN(_t), "Invalid hex string"), Z[Q + ot] = _t;
                  }
                  return u._charsWritten = 2 * ot, ot;
                }(this, t, r, i);
                break;
              case "utf8":
              case "utf-8":
                A = this, F = r, K = i, h = u._charsWritten = at(nt(t), A, F, K);
                break;
              case "ascii":
              case "binary":
                h = g(this, t, r, i);
                break;
              case "base64":
                A = this, F = r, K = i, h = u._charsWritten = at(bt(t), A, F, K);
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                h = v(this, t, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return h;
          }, u.prototype.toString = function(t, r, i) {
            var p, h, A, F, K = this;
            if (t = String(t || "utf8").toLowerCase(), r = Number(r) || 0, (i = i !== void 0 ? Number(i) : K.length) === r) return "";
            switch (t) {
              case "hex":
                p = function(W, Z, X) {
                  var Q = W.length;
                  (!Z || Z < 0) && (Z = 0), (!X || X < 0 || Q < X) && (X = Q);
                  for (var q = "", H = Z; H < X; H++) q += P(W[H]);
                  return q;
                }(K, r, i);
                break;
              case "utf8":
              case "utf-8":
                p = function(W, Z, X) {
                  var Q = "", q = "";
                  X = Math.min(W.length, X);
                  for (var H = Z; H < X; H++) W[H] <= 127 ? (Q += vt(q) + String.fromCharCode(W[H]), q = "") : q += "%" + W[H].toString(16);
                  return Q + vt(q);
                }(K, r, i);
                break;
              case "ascii":
              case "binary":
                p = y(K, r, i);
                break;
              case "base64":
                h = K, F = i, p = (A = r) === 0 && F === h.length ? w.fromByteArray(h) : w.fromByteArray(h.slice(A, F));
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                p = function(W, Z, X) {
                  for (var Q = W.slice(Z, X), q = "", H = 0; H < Q.length; H += 2) q += String.fromCharCode(Q[H] + 256 * Q[H + 1]);
                  return q;
                }(K, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return p;
          }, u.prototype.toJSON = function() {
            return { type: "Buffer", data: Array.prototype.slice.call(this._arr || this, 0) };
          }, u.prototype.copy = function(t, r, i, p) {
            if (r = r || 0, (p = p || p === 0 ? p : this.length) !== (i = i || 0) && t.length !== 0 && this.length !== 0) {
              E(i <= p, "sourceEnd < sourceStart"), E(0 <= r && r < t.length, "targetStart out of bounds"), E(0 <= i && i < this.length, "sourceStart out of bounds"), E(0 <= p && p <= this.length, "sourceEnd out of bounds"), p > this.length && (p = this.length);
              var h = (p = t.length - r < p - i ? t.length - r + i : p) - i;
              if (h < 100 || !u._useTypedArrays) for (var A = 0; A < h; A++) t[A + r] = this[A + i];
              else t._set(this.subarray(i, i + h), r);
            }
          }, u.prototype.slice = function(t, r) {
            var i = this.length;
            if (t = D(t, i, 0), r = D(r, i, i), u._useTypedArrays) return u._augment(this.subarray(t, r));
            for (var p = r - t, h = new u(p, void 0, !0), A = 0; A < p; A++) h[A] = this[A + t];
            return h;
          }, u.prototype.get = function(t) {
            return console.log(".get() is deprecated. Access using array indexes instead."), this.readUInt8(t);
          }, u.prototype.set = function(t, r) {
            return console.log(".set() is deprecated. Access using array indexes instead."), this.writeUInt8(t, r);
          }, u.prototype.readUInt8 = function(t, r) {
            if (r || (E(t != null, "missing offset"), E(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return this[t];
          }, u.prototype.readUInt16LE = function(t, r) {
            return m(this, t, !0, r);
          }, u.prototype.readUInt16BE = function(t, r) {
            return m(this, t, !1, r);
          }, u.prototype.readUInt32LE = function(t, r) {
            return M(this, t, !0, r);
          }, u.prototype.readUInt32BE = function(t, r) {
            return M(this, t, !1, r);
          }, u.prototype.readInt8 = function(t, r) {
            if (r || (E(t != null, "missing offset"), E(t < this.length, "Trying to read beyond buffer length")), !(t >= this.length)) return 128 & this[t] ? -1 * (255 - this[t] + 1) : this[t];
          }, u.prototype.readInt16LE = function(t, r) {
            return s(this, t, !0, r);
          }, u.prototype.readInt16BE = function(t, r) {
            return s(this, t, !1, r);
          }, u.prototype.readInt32LE = function(t, r) {
            return c(this, t, !0, r);
          }, u.prototype.readInt32BE = function(t, r) {
            return c(this, t, !1, r);
          }, u.prototype.readFloatLE = function(t, r) {
            return n(this, t, !0, r);
          }, u.prototype.readFloatBE = function(t, r) {
            return n(this, t, !1, r);
          }, u.prototype.readDoubleLE = function(t, r) {
            return o(this, t, !0, r);
          }, u.prototype.readDoubleBE = function(t, r) {
            return o(this, t, !1, r);
          }, u.prototype.writeUInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "trying to write beyond buffer length"), lt(t, 255)), r >= this.length || (this[r] = t);
          }, u.prototype.writeUInt16LE = function(t, r, i) {
            e(this, t, r, !0, i);
          }, u.prototype.writeUInt16BE = function(t, r, i) {
            e(this, t, r, !1, i);
          }, u.prototype.writeUInt32LE = function(t, r, i) {
            a(this, t, r, !0, i);
          }, u.prototype.writeUInt32BE = function(t, r, i) {
            a(this, t, r, !1, i);
          }, u.prototype.writeInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "Trying to write beyond buffer length"), dt(t, 127, -128)), r >= this.length || (0 <= t ? this.writeUInt8(t, r, i) : this.writeUInt8(255 + t + 1, r, i));
          }, u.prototype.writeInt16LE = function(t, r, i) {
            f(this, t, r, !0, i);
          }, u.prototype.writeInt16BE = function(t, r, i) {
            f(this, t, r, !1, i);
          }, u.prototype.writeInt32LE = function(t, r, i) {
            j(this, t, r, !0, i);
          }, u.prototype.writeInt32BE = function(t, r, i) {
            j(this, t, r, !1, i);
          }, u.prototype.writeFloatLE = function(t, r, i) {
            C(this, t, r, !0, i);
          }, u.prototype.writeFloatBE = function(t, r, i) {
            C(this, t, r, !1, i);
          }, u.prototype.writeDoubleLE = function(t, r, i) {
            N(this, t, r, !0, i);
          }, u.prototype.writeDoubleBE = function(t, r, i) {
            N(this, t, r, !1, i);
          }, u.prototype.fill = function(t, r, i) {
            if (r = r || 0, i = i || this.length, E(typeof (t = typeof (t = t || 0) == "string" ? t.charCodeAt(0) : t) == "number" && !isNaN(t), "value is not a number"), E(r <= i, "end < start"), i !== r && this.length !== 0) {
              E(0 <= r && r < this.length, "start out of bounds"), E(0 <= i && i <= this.length, "end out of bounds");
              for (var p = r; p < i; p++) this[p] = t;
            }
          }, u.prototype.inspect = function() {
            for (var t = [], r = this.length, i = 0; i < r; i++) if (t[i] = P(this[i]), i === b.INSPECT_MAX_BYTES) {
              t[i + 1] = "...";
              break;
            }
            return "<Buffer " + t.join(" ") + ">";
          }, u.prototype.toArrayBuffer = function() {
            if (typeof Uint8Array > "u") throw new Error("Buffer.toArrayBuffer not supported in this browser");
            if (u._useTypedArrays) return new u(this).buffer;
            for (var t = new Uint8Array(this.length), r = 0, i = t.length; r < i; r += 1) t[r] = this[r];
            return t.buffer;
          };
          var L = u.prototype;
          function D(t, r, i) {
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
          function P(t) {
            return t < 16 ? "0" + t.toString(16) : t.toString(16);
          }
          function nt(t) {
            for (var r = [], i = 0; i < t.length; i++) {
              var p = t.charCodeAt(i);
              if (p <= 127) r.push(t.charCodeAt(i));
              else for (var h = i, A = (55296 <= p && p <= 57343 && i++, encodeURIComponent(t.slice(h, i + 1)).substr(1).split("%")), F = 0; F < A.length; F++) r.push(parseInt(A[F], 16));
            }
            return r;
          }
          function bt(t) {
            return w.toByteArray(t);
          }
          function at(t, r, i, p) {
            for (var h = 0; h < p && !(h + i >= r.length || h >= t.length); h++) r[h + i] = t[h];
            return h;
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
          u._augment = function(t) {
            return t._isBuffer = !0, t._get = t.get, t._set = t.set, t.get = L.get, t.set = L.set, t.write = L.write, t.toString = L.toString, t.toLocaleString = L.toString, t.toJSON = L.toJSON, t.copy = L.copy, t.slice = L.slice, t.readUInt8 = L.readUInt8, t.readUInt16LE = L.readUInt16LE, t.readUInt16BE = L.readUInt16BE, t.readUInt32LE = L.readUInt32LE, t.readUInt32BE = L.readUInt32BE, t.readInt8 = L.readInt8, t.readInt16LE = L.readInt16LE, t.readInt16BE = L.readInt16BE, t.readInt32LE = L.readInt32LE, t.readInt32BE = L.readInt32BE, t.readFloatLE = L.readFloatLE, t.readFloatBE = L.readFloatBE, t.readDoubleLE = L.readDoubleLE, t.readDoubleBE = L.readDoubleBE, t.writeUInt8 = L.writeUInt8, t.writeUInt16LE = L.writeUInt16LE, t.writeUInt16BE = L.writeUInt16BE, t.writeUInt32LE = L.writeUInt32LE, t.writeUInt32BE = L.writeUInt32BE, t.writeInt8 = L.writeInt8, t.writeInt16LE = L.writeInt16LE, t.writeInt16BE = L.writeInt16BE, t.writeInt32LE = L.writeInt32LE, t.writeInt32BE = L.writeInt32BE, t.writeFloatLE = L.writeFloatLE, t.writeFloatBE = L.writeFloatBE, t.writeDoubleLE = L.writeDoubleLE, t.writeDoubleBE = L.writeDoubleBE, t.fill = L.fill, t.inspect = L.inspect, t.toArrayBuffer = L.toArrayBuffer, t;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/buffer/index.js", "/node_modules/gulp-browserify/node_modules/buffer");
      }, { "base64-js": 2, buffer: 3, ieee754: 10, lYpoI2: 11 }], 4: [function(d, S, b) {
        (function(B, R, w, Y, _, T, U, O, $) {
          var w = d("buffer").Buffer, x = 4, u = new w(x);
          u.fill(0), S.exports = { hash: function(g, v, y, m) {
            for (var M = v(function(e, a) {
              e.length % x != 0 && (f = e.length + (x - e.length % x), e = w.concat([e, u], f));
              for (var f, j = [], C = a ? e.readInt32BE : e.readInt32LE, N = 0; N < e.length; N += x) j.push(C.call(e, N));
              return j;
            }(g = w.isBuffer(g) ? g : new w(g), m), 8 * g.length), v = m, s = new w(y), c = v ? s.writeInt32BE : s.writeInt32LE, n = 0; n < M.length; n++) c.call(s, M[n], 4 * n, !0);
            return s;
          } };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/helpers.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 5: [function(d, S, b) {
        (function(B, R, w, Y, _, T, U, O, $) {
          var w = d("buffer").Buffer, x = d("./sha"), u = d("./sha256"), g = d("./rng"), v = { sha1: x, sha256: u, md5: d("./md5") }, y = 64, m = new w(y);
          function M(e, a) {
            var f = v[e = e || "sha1"], j = [];
            return f || s("algorithm:", e, "is not yet supported"), { update: function(C) {
              return w.isBuffer(C) || (C = new w(C)), j.push(C), C.length, this;
            }, digest: function(C) {
              var N = w.concat(j), N = a ? function(L, D, V) {
                w.isBuffer(D) || (D = new w(D)), w.isBuffer(V) || (V = new w(V)), D.length > y ? D = L(D) : D.length < y && (D = w.concat([D, m], y));
                for (var J = new w(y), P = new w(y), nt = 0; nt < y; nt++) J[nt] = 54 ^ D[nt], P[nt] = 92 ^ D[nt];
                return V = L(w.concat([J, V])), L(w.concat([P, V]));
              }(f, a, N) : f(N);
              return j = null, C ? N.toString(C) : N;
            } };
          }
          function s() {
            var e = [].slice.call(arguments).join(" ");
            throw new Error([e, "we accept pull requests", "http://github.com/dominictarr/crypto-browserify"].join(`
`));
          }
          m.fill(0), b.createHash = function(e) {
            return M(e);
          }, b.createHmac = M, b.randomBytes = function(e, a) {
            if (!a || !a.call) return new w(g(e));
            try {
              a.call(this, void 0, new w(g(e)));
            } catch (f) {
              a(f);
            }
          };
          var c, n = ["createCredentials", "createCipher", "createCipheriv", "createDecipher", "createDecipheriv", "createSign", "createVerify", "createDiffieHellman", "pbkdf2"], o = function(e) {
            b[e] = function() {
              s("sorry,", e, "is not implemented yet");
            };
          };
          for (c in n) o(n[c]);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/index.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./md5": 6, "./rng": 7, "./sha": 8, "./sha256": 9, buffer: 3, lYpoI2: 11 }], 6: [function(d, S, b) {
        (function(B, R, k, Y, _, T, U, O, $) {
          var w = d("./helpers");
          function x(s, c) {
            s[c >> 5] |= 128 << c % 32, s[14 + (c + 64 >>> 9 << 4)] = c;
            for (var n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, f = 0; f < s.length; f += 16) {
              var j = n, C = o, N = e, L = a, n = g(n, o, e, a, s[f + 0], 7, -680876936), a = g(a, n, o, e, s[f + 1], 12, -389564586), e = g(e, a, n, o, s[f + 2], 17, 606105819), o = g(o, e, a, n, s[f + 3], 22, -1044525330);
              n = g(n, o, e, a, s[f + 4], 7, -176418897), a = g(a, n, o, e, s[f + 5], 12, 1200080426), e = g(e, a, n, o, s[f + 6], 17, -1473231341), o = g(o, e, a, n, s[f + 7], 22, -45705983), n = g(n, o, e, a, s[f + 8], 7, 1770035416), a = g(a, n, o, e, s[f + 9], 12, -1958414417), e = g(e, a, n, o, s[f + 10], 17, -42063), o = g(o, e, a, n, s[f + 11], 22, -1990404162), n = g(n, o, e, a, s[f + 12], 7, 1804603682), a = g(a, n, o, e, s[f + 13], 12, -40341101), e = g(e, a, n, o, s[f + 14], 17, -1502002290), n = v(n, o = g(o, e, a, n, s[f + 15], 22, 1236535329), e, a, s[f + 1], 5, -165796510), a = v(a, n, o, e, s[f + 6], 9, -1069501632), e = v(e, a, n, o, s[f + 11], 14, 643717713), o = v(o, e, a, n, s[f + 0], 20, -373897302), n = v(n, o, e, a, s[f + 5], 5, -701558691), a = v(a, n, o, e, s[f + 10], 9, 38016083), e = v(e, a, n, o, s[f + 15], 14, -660478335), o = v(o, e, a, n, s[f + 4], 20, -405537848), n = v(n, o, e, a, s[f + 9], 5, 568446438), a = v(a, n, o, e, s[f + 14], 9, -1019803690), e = v(e, a, n, o, s[f + 3], 14, -187363961), o = v(o, e, a, n, s[f + 8], 20, 1163531501), n = v(n, o, e, a, s[f + 13], 5, -1444681467), a = v(a, n, o, e, s[f + 2], 9, -51403784), e = v(e, a, n, o, s[f + 7], 14, 1735328473), n = y(n, o = v(o, e, a, n, s[f + 12], 20, -1926607734), e, a, s[f + 5], 4, -378558), a = y(a, n, o, e, s[f + 8], 11, -2022574463), e = y(e, a, n, o, s[f + 11], 16, 1839030562), o = y(o, e, a, n, s[f + 14], 23, -35309556), n = y(n, o, e, a, s[f + 1], 4, -1530992060), a = y(a, n, o, e, s[f + 4], 11, 1272893353), e = y(e, a, n, o, s[f + 7], 16, -155497632), o = y(o, e, a, n, s[f + 10], 23, -1094730640), n = y(n, o, e, a, s[f + 13], 4, 681279174), a = y(a, n, o, e, s[f + 0], 11, -358537222), e = y(e, a, n, o, s[f + 3], 16, -722521979), o = y(o, e, a, n, s[f + 6], 23, 76029189), n = y(n, o, e, a, s[f + 9], 4, -640364487), a = y(a, n, o, e, s[f + 12], 11, -421815835), e = y(e, a, n, o, s[f + 15], 16, 530742520), n = m(n, o = y(o, e, a, n, s[f + 2], 23, -995338651), e, a, s[f + 0], 6, -198630844), a = m(a, n, o, e, s[f + 7], 10, 1126891415), e = m(e, a, n, o, s[f + 14], 15, -1416354905), o = m(o, e, a, n, s[f + 5], 21, -57434055), n = m(n, o, e, a, s[f + 12], 6, 1700485571), a = m(a, n, o, e, s[f + 3], 10, -1894986606), e = m(e, a, n, o, s[f + 10], 15, -1051523), o = m(o, e, a, n, s[f + 1], 21, -2054922799), n = m(n, o, e, a, s[f + 8], 6, 1873313359), a = m(a, n, o, e, s[f + 15], 10, -30611744), e = m(e, a, n, o, s[f + 6], 15, -1560198380), o = m(o, e, a, n, s[f + 13], 21, 1309151649), n = m(n, o, e, a, s[f + 4], 6, -145523070), a = m(a, n, o, e, s[f + 11], 10, -1120210379), e = m(e, a, n, o, s[f + 2], 15, 718787259), o = m(o, e, a, n, s[f + 9], 21, -343485551), n = M(n, j), o = M(o, C), e = M(e, N), a = M(a, L);
            }
            return Array(n, o, e, a);
          }
          function u(s, c, n, o, e, a) {
            return M((c = M(M(c, s), M(o, a))) << e | c >>> 32 - e, n);
          }
          function g(s, c, n, o, e, a, f) {
            return u(c & n | ~c & o, s, c, e, a, f);
          }
          function v(s, c, n, o, e, a, f) {
            return u(c & o | n & ~o, s, c, e, a, f);
          }
          function y(s, c, n, o, e, a, f) {
            return u(c ^ n ^ o, s, c, e, a, f);
          }
          function m(s, c, n, o, e, a, f) {
            return u(n ^ (c | ~o), s, c, e, a, f);
          }
          function M(s, c) {
            var n = (65535 & s) + (65535 & c);
            return (s >> 16) + (c >> 16) + (n >> 16) << 16 | 65535 & n;
          }
          S.exports = function(s) {
            return w.hash(s, x, 16);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/md5.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 7: [function(d, S, b) {
        (function(B, R, k, Y, _, T, U, O, $) {
          S.exports = function(w) {
            for (var x, u = new Array(w), g = 0; g < w; g++) (3 & g) == 0 && (x = 4294967296 * Math.random()), u[g] = x >>> ((3 & g) << 3) & 255;
            return u;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/rng.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 8: [function(d, S, b) {
        (function(B, R, k, Y, _, T, U, O, $) {
          var w = d("./helpers");
          function x(v, y) {
            v[y >> 5] |= 128 << 24 - y % 32, v[15 + (y + 64 >> 9 << 4)] = y;
            for (var m, M, s, c = Array(80), n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, f = -1009589776, j = 0; j < v.length; j += 16) {
              for (var C = n, N = o, L = e, D = a, V = f, J = 0; J < 80; J++) {
                c[J] = J < 16 ? v[j + J] : g(c[J - 3] ^ c[J - 8] ^ c[J - 14] ^ c[J - 16], 1);
                var P = u(u(g(n, 5), (P = o, M = e, s = a, (m = J) < 20 ? P & M | ~P & s : !(m < 40) && m < 60 ? P & M | P & s | M & s : P ^ M ^ s)), u(u(f, c[J]), (m = J) < 20 ? 1518500249 : m < 40 ? 1859775393 : m < 60 ? -1894007588 : -899497514)), f = a, a = e, e = g(o, 30), o = n, n = P;
              }
              n = u(n, C), o = u(o, N), e = u(e, L), a = u(a, D), f = u(f, V);
            }
            return Array(n, o, e, a, f);
          }
          function u(v, y) {
            var m = (65535 & v) + (65535 & y);
            return (v >> 16) + (y >> 16) + (m >> 16) << 16 | 65535 & m;
          }
          function g(v, y) {
            return v << y | v >>> 32 - y;
          }
          S.exports = function(v) {
            return w.hash(v, x, 20, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 9: [function(d, S, b) {
        (function(B, R, k, Y, _, T, U, O, $) {
          function w(y, m) {
            var M = (65535 & y) + (65535 & m);
            return (y >> 16) + (m >> 16) + (M >> 16) << 16 | 65535 & M;
          }
          function x(y, m) {
            var M, s = new Array(1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298), c = new Array(1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225), n = new Array(64);
            y[m >> 5] |= 128 << 24 - m % 32, y[15 + (m + 64 >> 9 << 4)] = m;
            for (var o, e, a = 0; a < y.length; a += 16) {
              for (var f = c[0], j = c[1], C = c[2], N = c[3], L = c[4], D = c[5], V = c[6], J = c[7], P = 0; P < 64; P++) n[P] = P < 16 ? y[P + a] : w(w(w((e = n[P - 2], g(e, 17) ^ g(e, 19) ^ v(e, 10)), n[P - 7]), (e = n[P - 15], g(e, 7) ^ g(e, 18) ^ v(e, 3))), n[P - 16]), M = w(w(w(w(J, g(e = L, 6) ^ g(e, 11) ^ g(e, 25)), L & D ^ ~L & V), s[P]), n[P]), o = w(g(o = f, 2) ^ g(o, 13) ^ g(o, 22), f & j ^ f & C ^ j & C), J = V, V = D, D = L, L = w(N, M), N = C, C = j, j = f, f = w(M, o);
              c[0] = w(f, c[0]), c[1] = w(j, c[1]), c[2] = w(C, c[2]), c[3] = w(N, c[3]), c[4] = w(L, c[4]), c[5] = w(D, c[5]), c[6] = w(V, c[6]), c[7] = w(J, c[7]);
            }
            return c;
          }
          var u = d("./helpers"), g = function(y, m) {
            return y >>> m | y << 32 - m;
          }, v = function(y, m) {
            return y >>> m;
          };
          S.exports = function(y) {
            return u.hash(y, x, 32, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha256.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 10: [function(d, S, b) {
        (function(B, R, k, Y, _, T, U, O, $) {
          b.read = function(w, x, u, g, a) {
            var y, m, M = 8 * a - g - 1, s = (1 << M) - 1, c = s >> 1, n = -7, o = u ? a - 1 : 0, e = u ? -1 : 1, a = w[x + o];
            for (o += e, y = a & (1 << -n) - 1, a >>= -n, n += M; 0 < n; y = 256 * y + w[x + o], o += e, n -= 8) ;
            for (m = y & (1 << -n) - 1, y >>= -n, n += g; 0 < n; m = 256 * m + w[x + o], o += e, n -= 8) ;
            if (y === 0) y = 1 - c;
            else {
              if (y === s) return m ? NaN : 1 / 0 * (a ? -1 : 1);
              m += Math.pow(2, g), y -= c;
            }
            return (a ? -1 : 1) * m * Math.pow(2, y - g);
          }, b.write = function(w, x, u, g, v, f) {
            var m, M, s = 8 * f - v - 1, c = (1 << s) - 1, n = c >> 1, o = v === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, e = g ? 0 : f - 1, a = g ? 1 : -1, f = x < 0 || x === 0 && 1 / x < 0 ? 1 : 0;
            for (x = Math.abs(x), isNaN(x) || x === 1 / 0 ? (M = isNaN(x) ? 1 : 0, m = c) : (m = Math.floor(Math.log(x) / Math.LN2), x * (g = Math.pow(2, -m)) < 1 && (m--, g *= 2), 2 <= (x += 1 <= m + n ? o / g : o * Math.pow(2, 1 - n)) * g && (m++, g /= 2), c <= m + n ? (M = 0, m = c) : 1 <= m + n ? (M = (x * g - 1) * Math.pow(2, v), m += n) : (M = x * Math.pow(2, n - 1) * Math.pow(2, v), m = 0)); 8 <= v; w[u + e] = 255 & M, e += a, M /= 256, v -= 8) ;
            for (m = m << v | M, s += v; 0 < s; w[u + e] = 255 & m, e += a, m /= 256, s -= 8) ;
            w[u + e - a] |= 128 * f;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/ieee754/index.js", "/node_modules/gulp-browserify/node_modules/ieee754");
      }, { buffer: 3, lYpoI2: 11 }], 11: [function(d, S, b) {
        (function(B, R, k, Y, _, T, U, O, $) {
          var w, x, u;
          function g() {
          }
          (B = S.exports = {}).nextTick = (x = typeof window < "u" && window.setImmediate, u = typeof window < "u" && window.postMessage && window.addEventListener, x ? function(v) {
            return window.setImmediate(v);
          } : u ? (w = [], window.addEventListener("message", function(v) {
            var y = v.source;
            y !== window && y !== null || v.data !== "process-tick" || (v.stopPropagation(), 0 < w.length && w.shift()());
          }, !0), function(v) {
            w.push(v), window.postMessage("process-tick", "*");
          }) : function(v) {
            setTimeout(v, 0);
          }), B.title = "browser", B.browser = !0, B.env = {}, B.argv = [], B.on = g, B.addListener = g, B.once = g, B.off = g, B.removeListener = g, B.removeAllListeners = g, B.emit = g, B.binding = function(v) {
            throw new Error("process.binding is not supported");
          }, B.cwd = function() {
            return "/";
          }, B.chdir = function(v) {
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
  const I = localStorage.getItem(Bt.SPELL_LIST_METADATA_KEY), S = JSON.parse(I ?? "[]").map(
    (b) => [b, Nt(`$.${b}`, !0)]
  ).filter(
    (b) => b[1] != null
  ).map(
    ([b, B]) => [b, qt.sha1(B)]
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
  const I = new URL(l);
  if (I.protocol !== "https:" || I.username || I.password) throw Error("Use a public HTTPS audio URL.");
  if (Ct(I)) {
    const d = Ut(I.href);
    if (!d) throw Error("Paste the Suno embed or song URL with its full song ID.");
    return d;
  }
  return (I.hostname === "www.dropbox.com" || I.hostname === "dropbox.com") && (I.searchParams.delete("dl"), I.searchParams.set("raw", "1")), I.href;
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
], jt = Object.fromEntries(te.map(([l, I, d, S, b, B, R]) => [
  l,
  { name: I, audio: { url: R ?? Yt("audio/" + l + ".mp3"), category: d, folder: S, tags: b, duration: B, volume: 0.65, start: 0, end: null, loop: d === "music" } }
])), ee = Object.keys(jt);
function Nt(l, I = !1) {
  if (l.startsWith("$.")) {
    const d = l.substring(2), S = localStorage.getItem(
      I ? `${tt}/spells/${d}` : `${tt}/spells/${z.room.id}/${d}`
    );
    return S == null ? void 0 : JSON.parse(S);
  }
  return jt[l];
}
const mt = tt + "/audio-settings", ct = "motif-configuration", Ot = tt + "/settings/" + Jt.PLAYERS_CAN_CAST_SPELLS, wt = Bt.SPELL_LIST_METADATA_KEY, ne = (l) => tt + "/spells/" + l, et = (l) => l !== null && typeof l == "object" && !Array.isArray(l), gt = (l) => typeof l == "boolean", it = (l) => typeof l == "string" && /^[\w-]{1,128}$/.test(l), yt = (l) => typeof l == "string" && l.trim().length > 0 && l.length <= 255, xt = (l) => typeof l == "number" && Number.isFinite(l) && l >= 0 && l <= 1;
function G(l, I) {
  if (!l) throw Error(I);
}
function Rt() {
  const l = JSON.parse(localStorage.getItem(wt) ?? "[]");
  return Array.isArray(l) ? l.filter(it) : [];
}
async function re(l, I) {
  G(await z.player.getRole() === "GM", "Only the GM can export a Motif configuration.");
  let d = null;
  if (await z.scene.isReady()) {
    const [R, k] = await Promise.all([z.scene.getMetadata(), l ?? z.scene.items.getItems(st)]);
    d = {
      ...Pt(R),
      playersCanCast: R[Ot] === !0,
      listeners: Dt(k).map(({ tokenId: Y, userId: _, name: T }) => ({ tokenId: Y, userId: _, name: T }))
    };
  }
  const S = Object.fromEntries(Rt().flatMap((R) => {
    const k = Nt("$." + R, !0);
    return k ? [[R, k]] : [];
  })), { music: b = 0.7, effect: B = 0.85 } = I ?? JSON.parse(localStorage.getItem(mt) ?? "{}");
  return { type: ct, version: 1, mix: { music: b, effect: B }, sounds: S, scene: d };
}
function oe(l, I) {
  G(et(l) && l.type === ct && l.version === 1, "Choose a Motif configuration backup."), G(et(l.mix) && xt(l.mix.music) && xt(l.mix.effect), "The backup has invalid mix levels."), G(et(l.sounds) && Object.keys(l.sounds).length <= 50, "The backup has an invalid sound library.");
  const d = l.mix, S = {};
  for (const [_, T] of Object.entries(l.sounds)) {
    G(/^[\w-]{1,80}$/.test(_) && !Object.hasOwn(Object.prototype, _) && et(T) && yt(T.name) && et(T.audio), "A sound definition is invalid.");
    const U = T.audio;
    G(typeof U.url == "string" && (U.category === "music" || U.category === "effect") && typeof U.tags == "string" && U.tags.length <= 120 && (U.folder === void 0 || typeof U.folder == "string" && U.folder.length <= 80) && (U.duration === void 0 || Number.isFinite(U.duration) && Number(U.duration) > 0) && Qt(U), "Invalid sound settings for " + T.name);
    const O = Zt(U.url);
    G(!Ut(O) || U.category === "music", "A Suno track must be in Music.");
    const { category: $, folder: w, duration: x, tags: u, volume: g, start: v, end: y, loop: m } = U;
    S[_] = { name: T.name, audio: { url: O, category: $, folder: w, duration: x, tags: u, volume: g, start: v, end: y, loop: m } };
  }
  if (l.scene === null) return { type: ct, version: 1, mix: d, sounds: S, scene: null };
  const b = l.scene;
  G(
    et(b) && gt(b.playersCanCast) && Array.isArray(b.triggers) && b.triggers.length <= 250 && Array.isArray(b.rules) && b.rules.length <= 250 && Array.isArray(b.listeners) && b.listeners.length <= 1e3,
    "The backup has invalid scene settings."
  );
  const B = /* @__PURE__ */ new Map();
  for (const _ of b.triggers) {
    G(et(_) && it(_.id) && yt(_.name) && (_.kind === "line" || _.kind === "region") && Array.isArray(_.points) && _.points.length <= 64 && _.points.every((O) => et(O) && Number.isFinite(O.x) && Number.isFinite(O.y)) && Gt(_.kind, _.points), "Invalid trigger geometry.");
    const { kind: T, points: U } = _;
    B.set(_.id, { id: _.id, name: _.name, kind: T, points: U.map(({ x: O, y: $ }) => ({ x: O, y: $ })) });
  }
  G(B.size === b.triggers.length, "The backup has duplicate trigger IDs.");
  const R = /* @__PURE__ */ new Map(), k = /* @__PURE__ */ new Set([...ee, ...I.concat(Object.keys(S)).map((_) => "$." + _)]);
  for (const _ of b.rules) {
    G(et(_) && it(_.id) && typeof _.triggerId == "string" && typeof _.soundId == "string" && k.has(_.soundId) && gt(_.loop) && gt(_.ripple) && (_.audience === "all" || _.audience === "token") && Array.isArray(_.stopTags) && _.stopTags.length <= 100 && _.stopTags.every((m) => typeof m == "string" && m.length <= 120), "An automation has invalid settings.");
    const T = B.get(_.triggerId);
    G(T && ["none", ...Et(T.kind)].includes(String(_.start)) && ["none", ...Et(T.kind)].includes(String(_.stop)), "An automation references a missing trigger or event.");
    const { id: U, triggerId: O, soundId: $, start: w, stop: x, loop: u, audience: g, ripple: v, stopTags: y } = _;
    R.set(U, { id: U, triggerId: O, soundId: $, start: w, stop: x, loop: u, audience: g, ripple: v, stopTags: y });
  }
  G(R.size === b.rules.length, "The backup has duplicate automation IDs.");
  const Y = /* @__PURE__ */ new Map();
  for (const _ of b.listeners) {
    G(et(_) && it(_.tokenId) && it(_.userId) && yt(_.name), "A token listener is invalid.");
    const { tokenId: T, name: U, userId: O } = _;
    Y.set(T, { tokenId: T, name: U, userId: O });
  }
  return G(Y.size === b.listeners.length, "The backup has duplicate token listeners."), { type: ct, version: 1, mix: d, sounds: S, scene: {
    triggers: [...B.values()],
    rules: [...R.values()],
    listeners: [...Y.values()],
    playersCanCast: b.playersCanCast
  } };
}
function ie(l, I) {
  const d = /* @__PURE__ */ new Map(), S = [], b = /* @__PURE__ */ new Set(), B = new Map(I.map((k) => [k.id, k]));
  for (const k of l)
    B.has(k.tokenId) && (d.set(k.tokenId, k.userId), b.add(k.tokenId));
  const R = /* @__PURE__ */ new Map();
  for (const { name: k } of l) R.set(k, (R.get(k) ?? 0) + 1);
  for (const k of l) {
    if (B.has(k.tokenId) || R.get(k.name) !== 1) continue;
    const Y = I.filter((_) => _.name === k.name);
    Y.length === 1 && !d.has(Y[0].id) && (d.set(Y[0].id, k.userId), b.add(k.tokenId));
  }
  for (const k of l) b.has(k.tokenId) || S.push(k.name);
  return { matches: d, skipped: S };
}
function se(l, I) {
  var B;
  const d = Rt(), S = oe(l, d), b = [.../* @__PURE__ */ new Set([...d, ...Object.keys(S.sounds)])];
  return G(b.length <= 50, "The combined library would exceed Motif’s 50 custom sounds."), { backup: S, ids: b, ...ie(((B = S.scene) == null ? void 0 : B.listeners) ?? [], I) };
}
async function ue(l, I = () => !0, d) {
  var _;
  G(await z.player.getRole() === "GM", "Only the GM can import a Motif configuration.");
  let S = !1;
  const b = z.scene.onReadyChange(() => {
    S = !0;
  }), B = /* @__PURE__ */ new Map(), R = {};
  let k = !1;
  function Y(T, U) {
    B.set(T, localStorage.getItem(T)), localStorage.setItem(T, JSON.stringify(U));
  }
  try {
    const T = await z.scene.isReady(), U = T ? await z.scene.items.getItems(st) : [], { backup: O, ids: $, matches: w } = se(l, U);
    if (d) {
      const u = await re(U);
      G(JSON.stringify(u) === JSON.stringify(d), "Motif data changed. Preview the backup again.");
    }
    G(!O.scene || T, "Open a scene before importing this backup’s automations.");
    const x = { [wt]: $ };
    if (O.scene) {
      const { triggers: u, rules: g, playersCanCast: v } = O.scene;
      for (const y of u) x[kt + y.id] = y;
      for (const y of g) x[Mt + y.id] = y;
      x[Ot] = v;
    }
    if (T) {
      const u = await z.scene.getMetadata();
      for (const g of Object.keys(x)) R[g] = u[g];
    }
    G(await z.player.getRole() === "GM" && !S && I(), "The scene or your GM access changed.");
    for (const [u, g] of Object.entries(O.sounds)) Y(ne(u), g);
    if (Y(wt, $), Y(mt, O.mix), T && (await z.scene.setMetadata(x), k = !0, G(!S && I(), "The scene changed during import."), w.size && await z.scene.items.updateItems([...w.keys()], (u) => {
      G(!S && I(), "The scene changed during import.");
      const g = new Set(u.filter(st).map((v) => v.id));
      G([...w.keys()].every((v) => g.has(v)), "A Motif listener token disappeared.");
      for (const v of u) st(v) && (v.metadata[Tt] = { userId: w.get(v.id) });
    })), T)
      try {
        Xt("all");
      } catch (u) {
        console.warn(u);
      }
    return await Promise.allSettled([
      z.broadcast.sendMessage(zt, {}, { destination: "LOCAL" }),
      z.broadcast.sendMessage(mt, {}, { destination: "LOCAL" })
    ]), { mix: O.mix, unmatched: (((_ = O.scene) == null ? void 0 : _.listeners.length) ?? 0) - w.size };
  } catch (T) {
    k && !S && await z.scene.setMetadata(R).catch(console.warn);
    for (const [U, O] of B)
      try {
        O === null ? localStorage.removeItem(U) : localStorage.setItem(U, O);
      } catch ($) {
        console.warn($);
      }
    throw T;
  } finally {
    b();
  }
}
export {
  ue as applyMotifConfiguration,
  se as planMotifConfiguration,
  re as snapshotMotifConfiguration
};

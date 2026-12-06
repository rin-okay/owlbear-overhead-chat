import G from "../obr.js";
const gt = (u) => typeof u == "number" && Number.isFinite(u) && u >= 0 && u <= 100, Ht = { radius: 8, walls: !1 }, Tt = (u) => typeof u == "number" && Number.isFinite(u) && u >= 0.1 && u <= 1e3;
function bt(u) {
  const p = u;
  return !!(p && Tt(p.radius) && typeof p.walls == "boolean");
}
function _t(u) {
  const p = u;
  return !!(p && typeof p.sourceId == "string" && p.sourceId.length > 0 && p.sourceId.length <= 128);
}
function Ut(u, p) {
  const d = bt(u) ? u : bt(p) ? p : Ht;
  return { radius: d.radius, walls: d.walls };
}
function Kt(u) {
  const p = u;
  if (!_t(u) || !p || !Tt(p.radius) || (p.wallVolume === void 0 ? typeof p.walls != "boolean" : !gt(p.wallVolume)) || !gt(p.min) || !gt(p.max) || p.min > p.max || p.stereo !== void 0 && typeof p.stereo != "boolean") return !1;
  const d = p.minDistance === void 0 ? 0 : p.minDistance;
  return Number.isFinite(d) && d >= 0 && d < p.radius;
}
function Gt(u) {
  return typeof u == "number" && Number.isFinite(u) && u >= 1 && u <= 3600;
}
function Wt(u) {
  return typeof u == "number" && Number.isFinite(u) && u >= 0 && u <= 100;
}
async function dt(u) {
  const [p, d, A, h, L] = await Promise.all([
    G.player.getId(),
    G.player.getRole(),
    G.player.getConnectionId(),
    G.party.getPlayers(),
    G.room.getMetadata()
  ]), M = [{ id: p, connectionId: A, role: d }, ...h.filter((m) => m.connectionId !== A)], B = L["chat.overhead.hosting.v1"], D = M.filter((m) => m.role === "GM").sort((m, U) => m.id.localeCompare(U.id) || m.connectionId.localeCompare(U.connectionId)), P = B ? B.ready && typeof B.expires == "number" && B.expires > Date.now() ? D.find((m) => m.id === B.host && m.connectionId === B.connection) : void 0 : D[0];
  return { host: (P == null ? void 0 : P.connectionId) === A, actor: M.find((m) => m.connectionId === A), self: A, gm: P };
}
const tt = "io.github.rin-okay.motif-v2", qt = new URL("/owlbear-overhead-chat/motif/", window.location.origin).href, zt = (u) => new URL(u, qt).href, jt = {
  SPELL_LIST_METADATA_KEY: `${tt}/spell-list`
}, Nt = tt + "/trigger/", Ot = tt + "/rule/", Ft = tt + "/audio-token";
function Xt(u) {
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
function Qt(u) {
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
function Zt(u, p, d, A) {
  const h = mt(p, u), L = mt(A, d), M = mt(d, u), B = ft(h, L);
  if (Math.abs(B) < rt) return;
  const D = ft(M, L) / B, P = ft(M, h) / B;
  if (D >= -rt && D <= 1 + rt && P >= -rt && P <= 1 + rt)
    return Math.max(0, Math.min(1, D));
}
function te(u, p) {
  if (!p.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y))) return !1;
  if (u === "line") return p.length === 2 && !Bt(p[0], p[1]);
  if (p.length < 3 || p.length > 64 || p.some((d, A) => p.slice(A + 1).some((h) => Bt(d, h)))) return !1;
  for (let d = 0; d < p.length; d++)
    for (let A = d + 2; A < p.length; A++)
      if (!(d === 0 && A === p.length - 1) && Zt(p[d], p[(d + 1) % p.length], p[A], p[(A + 1) % p.length]) !== void 0)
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
const ee = {
  PLAYERS_CAN_CAST_SPELLS: "players-cast-spells"
};
function ne(u) {
  return u && u.__esModule && Object.prototype.hasOwnProperty.call(u, "default") ? u.default : u;
}
function lt(u) {
  throw new Error('Could not dynamically require "' + u + '". Please configure the dynamicRequireTargets or/and ignoreDynamicRequires option of @rollup/plugin-commonjs appropriately for this require call to work.');
}
var yt = { exports: {} }, kt;
function re() {
  return kt || (kt = 1, function(u, p) {
    (function(d) {
      u.exports = d();
    })(function() {
      return function d(A, h, L) {
        function M(P, m) {
          if (!h[P]) {
            if (!A[P]) {
              var U = typeof lt == "function" && lt;
              if (!m && U) return U(P, !0);
              if (B) return B(P, !0);
              throw new Error("Cannot find module '" + P + "'");
            }
            m = h[P] = { exports: {} }, A[P][0].call(m.exports, function(O) {
              var F = A[P][1][O];
              return M(F || O);
            }, m, m.exports, d, A, h, L);
          }
          return h[P].exports;
        }
        for (var B = typeof lt == "function" && lt, D = 0; D < L.length; D++) M(L[D]);
        return M;
      }({ 1: [function(d, A, h) {
        (function(L, M, B, D, P, m, U, O, F) {
          var v = d("crypto");
          function x(s, l) {
            l = _(s, l);
            var n;
            return (n = l.algorithm !== "passthrough" ? v.createHash(l.algorithm) : new k()).write === void 0 && (n.write = n.update, n.end = n.update), g(l, n).dispatch(s), n.update || n.end(""), n.digest ? n.digest(l.encoding === "buffer" ? void 0 : l.encoding) : (s = n.read(), l.encoding !== "buffer" ? s.toString(l.encoding) : s);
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
          var f = v.getHashes ? v.getHashes().slice() : ["sha1", "md5"], I = (f.push("passthrough"), ["buffer", "hex", "binary", "base64"]);
          function _(s, l) {
            var n = {};
            if (n.algorithm = (l = l || {}).algorithm || "sha1", n.encoding = l.encoding || "hex", n.excludeValues = !!l.excludeValues, n.algorithm = n.algorithm.toLowerCase(), n.encoding = n.encoding.toLowerCase(), n.ignoreUnknown = l.ignoreUnknown === !0, n.respectType = l.respectType !== !1, n.respectFunctionNames = l.respectFunctionNames !== !1, n.respectFunctionProperties = l.respectFunctionProperties !== !1, n.unorderedArrays = l.unorderedArrays === !0, n.unorderedSets = l.unorderedSets !== !1, n.unorderedObjects = l.unorderedObjects !== !1, n.replacer = l.replacer || void 0, n.excludeKeys = l.excludeKeys || void 0, s === void 0) throw new Error("Object argument required.");
            for (var o = 0; o < f.length; ++o) f[o].toLowerCase() === n.algorithm.toLowerCase() && (n.algorithm = f[o]);
            if (f.indexOf(n.algorithm) === -1) throw new Error('Algorithm "' + n.algorithm + '"  not supported. supported values: ' + f.join(", "));
            if (I.indexOf(n.encoding) === -1 && n.algorithm !== "passthrough") throw new Error('Encoding "' + n.encoding + '"  not supported. supported values: ' + I.join(", "));
            return n;
          }
          function w(s) {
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
              var a, c = Object.prototype.toString.call(e), j = /\[object (.*)\]/i.exec(c);
              if (j = (j = j ? j[1] : "unknown:[" + c + "]").toLowerCase(), 0 <= (c = n.indexOf(e))) return this.dispatch("[CIRCULAR:" + c + "]");
              if (n.push(e), B !== void 0 && B.isBuffer && B.isBuffer(e)) return o("buffer:"), o(e);
              if (j === "object" || j === "function" || j === "asyncfunction") return c = Object.keys(e), s.unorderedObjects && (c = c.sort()), s.respectType === !1 || w(e) || c.splice(0, 0, "prototype", "__proto__", "constructor"), s.excludeKeys && (c = c.filter(function(T) {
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
                var C = new k(), V = n.slice();
                return g(s, C, V).dispatch(N), j = j.concat(V.slice(n.length)), C.read().toString();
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
              o("fn:"), w(e) ? this.dispatch("[native]") : this.dispatch(e.toString()), s.respectFunctionNames !== !1 && this.dispatch("function-name:" + String(e.name)), s.respectFunctionProperties && this._object(e);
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
          h.writeToStream = function(s, l, n) {
            return n === void 0 && (n = l, l = {}), g(l = _(s, l), n).dispatch(s);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/fake_9a5aa49d.js", "/");
      }, { buffer: 3, crypto: 5, lYpoI2: 11 }], 2: [function(d, A, h) {
        (function(L, M, B, D, P, m, U, O, F) {
          (function(v) {
            var x = typeof Uint8Array < "u" ? Uint8Array : Array, f = 43, I = 47, _ = 48, w = 97, g = 65, k = 45, s = 95;
            function l(n) {
              return n = n.charCodeAt(0), n === f || n === k ? 62 : n === I || n === s ? 63 : n < _ ? -1 : n < _ + 10 ? n - _ + 26 + 26 : n < g + 26 ? n - g : n < w + 26 ? n - w + 26 : void 0;
            }
            v.toByteArray = function(n) {
              var o, e;
              if (0 < n.length % 4) throw new Error("Invalid string. Length must be a multiple of 4");
              var a = n.length, a = n.charAt(a - 2) === "=" ? 2 : n.charAt(a - 1) === "=" ? 1 : 0, c = new x(3 * n.length / 4 - a), j = 0 < a ? n.length - 4 : n.length, T = 0;
              function N(C) {
                c[T++] = C;
              }
              for (o = 0; o < j; o += 4, 0) N((16711680 & (e = l(n.charAt(o)) << 18 | l(n.charAt(o + 1)) << 12 | l(n.charAt(o + 2)) << 6 | l(n.charAt(o + 3)))) >> 16), N((65280 & e) >> 8), N(255 & e);
              return a == 2 ? N(255 & (e = l(n.charAt(o)) << 2 | l(n.charAt(o + 1)) >> 4)) : a == 1 && (N((e = l(n.charAt(o)) << 10 | l(n.charAt(o + 1)) << 4 | l(n.charAt(o + 2)) >> 2) >> 8 & 255), N(255 & e)), c;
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
        (function(L, M, f, D, P, m, U, O, F) {
          var v = d("base64-js"), x = d("ieee754");
          function f(t, r, i) {
            if (!(this instanceof f)) return new f(t, r, i);
            var b, y, S, R, H = typeof t;
            if (r === "base64" && H == "string") for (t = (R = t).trim ? R.trim() : R.replace(/^\s+|\s+$/g, ""); t.length % 4 != 0; ) t += "=";
            if (H == "number") b = z(t);
            else if (H == "string") b = f.byteLength(t, r);
            else {
              if (H != "object") throw new Error("First argument needs to be a number, array or string.");
              b = z(t.length);
            }
            if (f._useTypedArrays ? y = f._augment(new Uint8Array(b)) : ((y = this).length = b, y._isBuffer = !0), f._useTypedArrays && typeof t.byteLength == "number") y._set(t);
            else if (J(R = t) || f.isBuffer(R) || R && typeof R == "object" && typeof R.length == "number") for (S = 0; S < b; S++) f.isBuffer(t) ? y[S] = t.readUInt8(S) : y[S] = t[S];
            else if (H == "string") y.write(t, 0, r);
            else if (H == "number" && !f._useTypedArrays && !i) for (S = 0; S < b; S++) y[S] = 0;
            return y;
          }
          function I(t, r, i, b) {
            return f._charsWritten = ut(function(y) {
              for (var S = [], R = 0; R < y.length; R++) S.push(255 & y.charCodeAt(R));
              return S;
            }(r), t, i, b);
          }
          function _(t, r, i, b) {
            return f._charsWritten = ut(function(y) {
              for (var S, R, H = [], W = 0; W < y.length; W++) R = y.charCodeAt(W), S = R >> 8, R = R % 256, H.push(R), H.push(S);
              return H;
            }(r), t, i, b);
          }
          function w(t, r, i) {
            var b = "";
            i = Math.min(t.length, i);
            for (var y = r; y < i; y++) b += String.fromCharCode(t[y]);
            return b;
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
          function s(t, r, i, b) {
            if (b || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 1 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return b = g(t, r, i, !0), 32768 & b ? -1 * (65535 - b + 1) : b;
          }
          function l(t, r, i, b) {
            if (b || (E(typeof i == "boolean", "missing or invalid endian"), E(r != null, "missing offset"), E(r + 3 < t.length, "Trying to read beyond buffer length")), !(t.length <= r)) return b = k(t, r, i, !0), 2147483648 & b ? -1 * (4294967295 - b + 1) : b;
          }
          function n(t, r, i, b) {
            return b || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 3 < t.length, "Trying to read beyond buffer length")), x.read(t, r, i, 23, 4);
          }
          function o(t, r, i, b) {
            return b || (E(typeof i == "boolean", "missing or invalid endian"), E(r + 7 < t.length, "Trying to read beyond buffer length")), x.read(t, r, i, 52, 8);
          }
          function e(t, r, i, b, y) {
            if (y || (E(r != null, "missing value"), E(typeof b == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "trying to write beyond buffer length"), pt(r, 65535)), y = t.length, !(y <= i)) for (var S = 0, R = Math.min(y - i, 2); S < R; S++) t[i + S] = (r & 255 << 8 * (b ? S : 1 - S)) >>> 8 * (b ? S : 1 - S);
          }
          function a(t, r, i, b, y) {
            if (y || (E(r != null, "missing value"), E(typeof b == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "trying to write beyond buffer length"), pt(r, 4294967295)), y = t.length, !(y <= i)) for (var S = 0, R = Math.min(y - i, 4); S < R; S++) t[i + S] = r >>> 8 * (b ? S : 3 - S) & 255;
          }
          function c(t, r, i, b, y) {
            y || (E(r != null, "missing value"), E(typeof b == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 1 < t.length, "Trying to write beyond buffer length"), ht(r, 32767, -32768)), t.length <= i || e(t, 0 <= r ? r : 65535 + r + 1, i, b, y);
          }
          function j(t, r, i, b, y) {
            y || (E(r != null, "missing value"), E(typeof b == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), ht(r, 2147483647, -2147483648)), t.length <= i || a(t, 0 <= r ? r : 4294967295 + r + 1, i, b, y);
          }
          function T(t, r, i, b, y) {
            y || (E(r != null, "missing value"), E(typeof b == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 3 < t.length, "Trying to write beyond buffer length"), St(r, 34028234663852886e22, -34028234663852886e22)), t.length <= i || x.write(t, r, i, b, 23, 4);
          }
          function N(t, r, i, b, y) {
            y || (E(r != null, "missing value"), E(typeof b == "boolean", "missing or invalid endian"), E(i != null, "missing offset"), E(i + 7 < t.length, "Trying to write beyond buffer length"), St(r, 17976931348623157e292, -17976931348623157e292)), t.length <= i || x.write(t, r, i, b, 52, 8);
          }
          h.Buffer = f, h.SlowBuffer = f, h.INSPECT_MAX_BYTES = 50, f.poolSize = 8192, f._useTypedArrays = function() {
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
          }, f.concat = function(t, r) {
            if (E(J(t), `Usage: Buffer.concat(list, [totalLength])
list should be an Array.`), t.length === 0) return new f(0);
            if (t.length === 1) return t[0];
            if (typeof r != "number") for (y = r = 0; y < t.length; y++) r += t[y].length;
            for (var i = new f(r), b = 0, y = 0; y < t.length; y++) {
              var S = t[y];
              S.copy(i, b), b += S.length;
            }
            return i;
          }, f.prototype.write = function(t, r, i, b) {
            isFinite(r) ? isFinite(i) || (b = i, i = void 0) : (W = b, b = r, r = i, i = W), r = Number(r) || 0;
            var y, S, R, H, W = this.length - r;
            switch ((!i || W < (i = Number(i))) && (i = W), b = String(b || "utf8").toLowerCase()) {
              case "hex":
                y = function(Z, X, Q, q) {
                  Q = Number(Q) || 0;
                  var K = Z.length - Q;
                  (!q || K < (q = Number(q))) && (q = K), E((K = X.length) % 2 == 0, "Invalid hex string"), K / 2 < q && (q = K / 2);
                  for (var ot = 0; ot < q; ot++) {
                    var xt = parseInt(X.substr(2 * ot, 2), 16);
                    E(!isNaN(xt), "Invalid hex string"), Z[Q + ot] = xt;
                  }
                  return f._charsWritten = 2 * ot, ot;
                }(this, t, r, i);
                break;
              case "utf8":
              case "utf-8":
                S = this, R = r, H = i, y = f._charsWritten = ut(nt(t), S, R, H);
                break;
              case "ascii":
              case "binary":
                y = I(this, t, r, i);
                break;
              case "base64":
                S = this, R = r, H = i, y = f._charsWritten = ut(Et(t), S, R, H);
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
            var b, y, S, R, H = this;
            if (t = String(t || "utf8").toLowerCase(), r = Number(r) || 0, (i = i !== void 0 ? Number(i) : H.length) === r) return "";
            switch (t) {
              case "hex":
                b = function(W, Z, X) {
                  var Q = W.length;
                  (!Z || Z < 0) && (Z = 0), (!X || X < 0 || Q < X) && (X = Q);
                  for (var q = "", K = Z; K < X; K++) q += $(W[K]);
                  return q;
                }(H, r, i);
                break;
              case "utf8":
              case "utf-8":
                b = function(W, Z, X) {
                  var Q = "", q = "";
                  X = Math.min(W.length, X);
                  for (var K = Z; K < X; K++) W[K] <= 127 ? (Q += At(q) + String.fromCharCode(W[K]), q = "") : q += "%" + W[K].toString(16);
                  return Q + At(q);
                }(H, r, i);
                break;
              case "ascii":
              case "binary":
                b = w(H, r, i);
                break;
              case "base64":
                y = H, R = i, b = (S = r) === 0 && R === y.length ? v.fromByteArray(y) : v.fromByteArray(y.slice(S, R));
                break;
              case "ucs2":
              case "ucs-2":
              case "utf16le":
              case "utf-16le":
                b = function(W, Z, X) {
                  for (var Q = W.slice(Z, X), q = "", K = 0; K < Q.length; K += 2) q += String.fromCharCode(Q[K] + 256 * Q[K + 1]);
                  return q;
                }(H, r, i);
                break;
              default:
                throw new Error("Unknown encoding");
            }
            return b;
          }, f.prototype.toJSON = function() {
            return { type: "Buffer", data: Array.prototype.slice.call(this._arr || this, 0) };
          }, f.prototype.copy = function(t, r, i, b) {
            if (r = r || 0, (b = b || b === 0 ? b : this.length) !== (i = i || 0) && t.length !== 0 && this.length !== 0) {
              E(i <= b, "sourceEnd < sourceStart"), E(0 <= r && r < t.length, "targetStart out of bounds"), E(0 <= i && i < this.length, "sourceStart out of bounds"), E(0 <= b && b <= this.length, "sourceEnd out of bounds"), b > this.length && (b = this.length);
              var y = (b = t.length - r < b - i ? t.length - r + i : b) - i;
              if (y < 100 || !f._useTypedArrays) for (var S = 0; S < y; S++) t[S + r] = this[S + i];
              else t._set(this.subarray(i, i + y), r);
            }
          }, f.prototype.slice = function(t, r) {
            var i = this.length;
            if (t = V(t, i, 0), r = V(r, i, i), f._useTypedArrays) return f._augment(this.subarray(t, r));
            for (var b = r - t, y = new f(b, void 0, !0), S = 0; S < b; S++) y[S] = this[S + t];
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
            a(this, t, r, !0, i);
          }, f.prototype.writeUInt32BE = function(t, r, i) {
            a(this, t, r, !1, i);
          }, f.prototype.writeInt8 = function(t, r, i) {
            i || (E(t != null, "missing value"), E(r != null, "missing offset"), E(r < this.length, "Trying to write beyond buffer length"), ht(t, 127, -128)), r >= this.length || (0 <= t ? this.writeUInt8(t, r, i) : this.writeUInt8(255 + t + 1, r, i));
          }, f.prototype.writeInt16LE = function(t, r, i) {
            c(this, t, r, !0, i);
          }, f.prototype.writeInt16BE = function(t, r, i) {
            c(this, t, r, !1, i);
          }, f.prototype.writeInt32LE = function(t, r, i) {
            j(this, t, r, !0, i);
          }, f.prototype.writeInt32BE = function(t, r, i) {
            j(this, t, r, !1, i);
          }, f.prototype.writeFloatLE = function(t, r, i) {
            T(this, t, r, !0, i);
          }, f.prototype.writeFloatBE = function(t, r, i) {
            T(this, t, r, !1, i);
          }, f.prototype.writeDoubleLE = function(t, r, i) {
            N(this, t, r, !0, i);
          }, f.prototype.writeDoubleBE = function(t, r, i) {
            N(this, t, r, !1, i);
          }, f.prototype.fill = function(t, r, i) {
            if (r = r || 0, i = i || this.length, E(typeof (t = typeof (t = t || 0) == "string" ? t.charCodeAt(0) : t) == "number" && !isNaN(t), "value is not a number"), E(r <= i, "end < start"), i !== r && this.length !== 0) {
              E(0 <= r && r < this.length, "start out of bounds"), E(0 <= i && i <= this.length, "end out of bounds");
              for (var b = r; b < i; b++) this[b] = t;
            }
          }, f.prototype.inspect = function() {
            for (var t = [], r = this.length, i = 0; i < r; i++) if (t[i] = $(this[i]), i === h.INSPECT_MAX_BYTES) {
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
          var C = f.prototype;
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
              var b = t.charCodeAt(i);
              if (b <= 127) r.push(t.charCodeAt(i));
              else for (var y = i, S = (55296 <= b && b <= 57343 && i++, encodeURIComponent(t.slice(y, i + 1)).substr(1).split("%")), R = 0; R < S.length; R++) r.push(parseInt(S[R], 16));
            }
            return r;
          }
          function Et(t) {
            return v.toByteArray(t);
          }
          function ut(t, r, i, b) {
            for (var y = 0; y < b && !(y + i >= r.length || y >= t.length); y++) r[y + i] = t[y];
            return y;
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
          f._augment = function(t) {
            return t._isBuffer = !0, t._get = t.get, t._set = t.set, t.get = C.get, t.set = C.set, t.write = C.write, t.toString = C.toString, t.toLocaleString = C.toString, t.toJSON = C.toJSON, t.copy = C.copy, t.slice = C.slice, t.readUInt8 = C.readUInt8, t.readUInt16LE = C.readUInt16LE, t.readUInt16BE = C.readUInt16BE, t.readUInt32LE = C.readUInt32LE, t.readUInt32BE = C.readUInt32BE, t.readInt8 = C.readInt8, t.readInt16LE = C.readInt16LE, t.readInt16BE = C.readInt16BE, t.readInt32LE = C.readInt32LE, t.readInt32BE = C.readInt32BE, t.readFloatLE = C.readFloatLE, t.readFloatBE = C.readFloatBE, t.readDoubleLE = C.readDoubleLE, t.readDoubleBE = C.readDoubleBE, t.writeUInt8 = C.writeUInt8, t.writeUInt16LE = C.writeUInt16LE, t.writeUInt16BE = C.writeUInt16BE, t.writeUInt32LE = C.writeUInt32LE, t.writeUInt32BE = C.writeUInt32BE, t.writeInt8 = C.writeInt8, t.writeInt16LE = C.writeInt16LE, t.writeInt16BE = C.writeInt16BE, t.writeInt32LE = C.writeInt32LE, t.writeInt32BE = C.writeInt32BE, t.writeFloatLE = C.writeFloatLE, t.writeFloatBE = C.writeFloatBE, t.writeDoubleLE = C.writeDoubleLE, t.writeDoubleBE = C.writeDoubleBE, t.fill = C.fill, t.inspect = C.inspect, t.toArrayBuffer = C.toArrayBuffer, t;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/buffer/index.js", "/node_modules/gulp-browserify/node_modules/buffer");
      }, { "base64-js": 2, buffer: 3, ieee754: 10, lYpoI2: 11 }], 4: [function(d, A, h) {
        (function(L, M, v, D, P, m, U, O, F) {
          var v = d("buffer").Buffer, x = 4, f = new v(x);
          f.fill(0), A.exports = { hash: function(I, _, w, g) {
            for (var k = _(function(e, a) {
              e.length % x != 0 && (c = e.length + (x - e.length % x), e = v.concat([e, f], c));
              for (var c, j = [], T = a ? e.readInt32BE : e.readInt32LE, N = 0; N < e.length; N += x) j.push(T.call(e, N));
              return j;
            }(I = v.isBuffer(I) ? I : new v(I), g), 8 * I.length), _ = g, s = new v(w), l = _ ? s.writeInt32BE : s.writeInt32LE, n = 0; n < k.length; n++) l.call(s, k[n], 4 * n, !0);
            return s;
          } };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/helpers.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 5: [function(d, A, h) {
        (function(L, M, v, D, P, m, U, O, F) {
          var v = d("buffer").Buffer, x = d("./sha"), f = d("./sha256"), I = d("./rng"), _ = { sha1: x, sha256: f, md5: d("./md5") }, w = 64, g = new v(w);
          function k(e, a) {
            var c = _[e = e || "sha1"], j = [];
            return c || s("algorithm:", e, "is not yet supported"), { update: function(T) {
              return v.isBuffer(T) || (T = new v(T)), j.push(T), T.length, this;
            }, digest: function(T) {
              var N = v.concat(j), N = a ? function(C, V, z) {
                v.isBuffer(V) || (V = new v(V)), v.isBuffer(z) || (z = new v(z)), V.length > w ? V = C(V) : V.length < w && (V = v.concat([V, g], w));
                for (var J = new v(w), $ = new v(w), nt = 0; nt < w; nt++) J[nt] = 54 ^ V[nt], $[nt] = 92 ^ V[nt];
                return z = C(v.concat([J, z])), C(v.concat([$, z]));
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
          var l, n = ["createCredentials", "createCipher", "createCipheriv", "createDecipher", "createDecipheriv", "createSign", "createVerify", "createDiffieHellman", "pbkdf2"], o = function(e) {
            h[e] = function() {
              s("sorry,", e, "is not implemented yet");
            };
          };
          for (l in n) o(n[l]);
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/index.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./md5": 6, "./rng": 7, "./sha": 8, "./sha256": 9, buffer: 3, lYpoI2: 11 }], 6: [function(d, A, h) {
        (function(L, M, B, D, P, m, U, O, F) {
          var v = d("./helpers");
          function x(s, l) {
            s[l >> 5] |= 128 << l % 32, s[14 + (l + 64 >>> 9 << 4)] = l;
            for (var n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, c = 0; c < s.length; c += 16) {
              var j = n, T = o, N = e, C = a, n = I(n, o, e, a, s[c + 0], 7, -680876936), a = I(a, n, o, e, s[c + 1], 12, -389564586), e = I(e, a, n, o, s[c + 2], 17, 606105819), o = I(o, e, a, n, s[c + 3], 22, -1044525330);
              n = I(n, o, e, a, s[c + 4], 7, -176418897), a = I(a, n, o, e, s[c + 5], 12, 1200080426), e = I(e, a, n, o, s[c + 6], 17, -1473231341), o = I(o, e, a, n, s[c + 7], 22, -45705983), n = I(n, o, e, a, s[c + 8], 7, 1770035416), a = I(a, n, o, e, s[c + 9], 12, -1958414417), e = I(e, a, n, o, s[c + 10], 17, -42063), o = I(o, e, a, n, s[c + 11], 22, -1990404162), n = I(n, o, e, a, s[c + 12], 7, 1804603682), a = I(a, n, o, e, s[c + 13], 12, -40341101), e = I(e, a, n, o, s[c + 14], 17, -1502002290), n = _(n, o = I(o, e, a, n, s[c + 15], 22, 1236535329), e, a, s[c + 1], 5, -165796510), a = _(a, n, o, e, s[c + 6], 9, -1069501632), e = _(e, a, n, o, s[c + 11], 14, 643717713), o = _(o, e, a, n, s[c + 0], 20, -373897302), n = _(n, o, e, a, s[c + 5], 5, -701558691), a = _(a, n, o, e, s[c + 10], 9, 38016083), e = _(e, a, n, o, s[c + 15], 14, -660478335), o = _(o, e, a, n, s[c + 4], 20, -405537848), n = _(n, o, e, a, s[c + 9], 5, 568446438), a = _(a, n, o, e, s[c + 14], 9, -1019803690), e = _(e, a, n, o, s[c + 3], 14, -187363961), o = _(o, e, a, n, s[c + 8], 20, 1163531501), n = _(n, o, e, a, s[c + 13], 5, -1444681467), a = _(a, n, o, e, s[c + 2], 9, -51403784), e = _(e, a, n, o, s[c + 7], 14, 1735328473), n = w(n, o = _(o, e, a, n, s[c + 12], 20, -1926607734), e, a, s[c + 5], 4, -378558), a = w(a, n, o, e, s[c + 8], 11, -2022574463), e = w(e, a, n, o, s[c + 11], 16, 1839030562), o = w(o, e, a, n, s[c + 14], 23, -35309556), n = w(n, o, e, a, s[c + 1], 4, -1530992060), a = w(a, n, o, e, s[c + 4], 11, 1272893353), e = w(e, a, n, o, s[c + 7], 16, -155497632), o = w(o, e, a, n, s[c + 10], 23, -1094730640), n = w(n, o, e, a, s[c + 13], 4, 681279174), a = w(a, n, o, e, s[c + 0], 11, -358537222), e = w(e, a, n, o, s[c + 3], 16, -722521979), o = w(o, e, a, n, s[c + 6], 23, 76029189), n = w(n, o, e, a, s[c + 9], 4, -640364487), a = w(a, n, o, e, s[c + 12], 11, -421815835), e = w(e, a, n, o, s[c + 15], 16, 530742520), n = g(n, o = w(o, e, a, n, s[c + 2], 23, -995338651), e, a, s[c + 0], 6, -198630844), a = g(a, n, o, e, s[c + 7], 10, 1126891415), e = g(e, a, n, o, s[c + 14], 15, -1416354905), o = g(o, e, a, n, s[c + 5], 21, -57434055), n = g(n, o, e, a, s[c + 12], 6, 1700485571), a = g(a, n, o, e, s[c + 3], 10, -1894986606), e = g(e, a, n, o, s[c + 10], 15, -1051523), o = g(o, e, a, n, s[c + 1], 21, -2054922799), n = g(n, o, e, a, s[c + 8], 6, 1873313359), a = g(a, n, o, e, s[c + 15], 10, -30611744), e = g(e, a, n, o, s[c + 6], 15, -1560198380), o = g(o, e, a, n, s[c + 13], 21, 1309151649), n = g(n, o, e, a, s[c + 4], 6, -145523070), a = g(a, n, o, e, s[c + 11], 10, -1120210379), e = g(e, a, n, o, s[c + 2], 15, 718787259), o = g(o, e, a, n, s[c + 9], 21, -343485551), n = k(n, j), o = k(o, T), e = k(e, N), a = k(a, C);
            }
            return Array(n, o, e, a);
          }
          function f(s, l, n, o, e, a) {
            return k((l = k(k(l, s), k(o, a))) << e | l >>> 32 - e, n);
          }
          function I(s, l, n, o, e, a, c) {
            return f(l & n | ~l & o, s, l, e, a, c);
          }
          function _(s, l, n, o, e, a, c) {
            return f(l & o | n & ~o, s, l, e, a, c);
          }
          function w(s, l, n, o, e, a, c) {
            return f(l ^ n ^ o, s, l, e, a, c);
          }
          function g(s, l, n, o, e, a, c) {
            return f(n ^ (l | ~o), s, l, e, a, c);
          }
          function k(s, l) {
            var n = (65535 & s) + (65535 & l);
            return (s >> 16) + (l >> 16) + (n >> 16) << 16 | 65535 & n;
          }
          A.exports = function(s) {
            return v.hash(s, x, 16);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/md5.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 7: [function(d, A, h) {
        (function(L, M, B, D, P, m, U, O, F) {
          A.exports = function(v) {
            for (var x, f = new Array(v), I = 0; I < v; I++) (3 & I) == 0 && (x = 4294967296 * Math.random()), f[I] = x >>> ((3 & I) << 3) & 255;
            return f;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/rng.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { buffer: 3, lYpoI2: 11 }], 8: [function(d, A, h) {
        (function(L, M, B, D, P, m, U, O, F) {
          var v = d("./helpers");
          function x(_, w) {
            _[w >> 5] |= 128 << 24 - w % 32, _[15 + (w + 64 >> 9 << 4)] = w;
            for (var g, k, s, l = Array(80), n = 1732584193, o = -271733879, e = -1732584194, a = 271733878, c = -1009589776, j = 0; j < _.length; j += 16) {
              for (var T = n, N = o, C = e, V = a, z = c, J = 0; J < 80; J++) {
                l[J] = J < 16 ? _[j + J] : I(l[J - 3] ^ l[J - 8] ^ l[J - 14] ^ l[J - 16], 1);
                var $ = f(f(I(n, 5), ($ = o, k = e, s = a, (g = J) < 20 ? $ & k | ~$ & s : !(g < 40) && g < 60 ? $ & k | $ & s | k & s : $ ^ k ^ s)), f(f(c, l[J]), (g = J) < 20 ? 1518500249 : g < 40 ? 1859775393 : g < 60 ? -1894007588 : -899497514)), c = a, a = e, e = I(o, 30), o = n, n = $;
              }
              n = f(n, T), o = f(o, N), e = f(e, C), a = f(a, V), c = f(c, z);
            }
            return Array(n, o, e, a, c);
          }
          function f(_, w) {
            var g = (65535 & _) + (65535 & w);
            return (_ >> 16) + (w >> 16) + (g >> 16) << 16 | 65535 & g;
          }
          function I(_, w) {
            return _ << w | _ >>> 32 - w;
          }
          A.exports = function(_) {
            return v.hash(_, x, 20, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 9: [function(d, A, h) {
        (function(L, M, B, D, P, m, U, O, F) {
          function v(w, g) {
            var k = (65535 & w) + (65535 & g);
            return (w >> 16) + (g >> 16) + (k >> 16) << 16 | 65535 & k;
          }
          function x(w, g) {
            var k, s = new Array(1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298), l = new Array(1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225), n = new Array(64);
            w[g >> 5] |= 128 << 24 - g % 32, w[15 + (g + 64 >> 9 << 4)] = g;
            for (var o, e, a = 0; a < w.length; a += 16) {
              for (var c = l[0], j = l[1], T = l[2], N = l[3], C = l[4], V = l[5], z = l[6], J = l[7], $ = 0; $ < 64; $++) n[$] = $ < 16 ? w[$ + a] : v(v(v((e = n[$ - 2], I(e, 17) ^ I(e, 19) ^ _(e, 10)), n[$ - 7]), (e = n[$ - 15], I(e, 7) ^ I(e, 18) ^ _(e, 3))), n[$ - 16]), k = v(v(v(v(J, I(e = C, 6) ^ I(e, 11) ^ I(e, 25)), C & V ^ ~C & z), s[$]), n[$]), o = v(I(o = c, 2) ^ I(o, 13) ^ I(o, 22), c & j ^ c & T ^ j & T), J = z, z = V, V = C, C = v(N, k), N = T, T = j, j = c, c = v(k, o);
              l[0] = v(c, l[0]), l[1] = v(j, l[1]), l[2] = v(T, l[2]), l[3] = v(N, l[3]), l[4] = v(C, l[4]), l[5] = v(V, l[5]), l[6] = v(z, l[6]), l[7] = v(J, l[7]);
            }
            return l;
          }
          var f = d("./helpers"), I = function(w, g) {
            return w >>> g | w << 32 - g;
          }, _ = function(w, g) {
            return w >>> g;
          };
          A.exports = function(w) {
            return f.hash(w, x, 32, !0);
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/crypto-browserify/sha256.js", "/node_modules/gulp-browserify/node_modules/crypto-browserify");
      }, { "./helpers": 4, buffer: 3, lYpoI2: 11 }], 10: [function(d, A, h) {
        (function(L, M, B, D, P, m, U, O, F) {
          h.read = function(v, x, f, I, a) {
            var w, g, k = 8 * a - I - 1, s = (1 << k) - 1, l = s >> 1, n = -7, o = f ? a - 1 : 0, e = f ? -1 : 1, a = v[x + o];
            for (o += e, w = a & (1 << -n) - 1, a >>= -n, n += k; 0 < n; w = 256 * w + v[x + o], o += e, n -= 8) ;
            for (g = w & (1 << -n) - 1, w >>= -n, n += I; 0 < n; g = 256 * g + v[x + o], o += e, n -= 8) ;
            if (w === 0) w = 1 - l;
            else {
              if (w === s) return g ? NaN : 1 / 0 * (a ? -1 : 1);
              g += Math.pow(2, I), w -= l;
            }
            return (a ? -1 : 1) * g * Math.pow(2, w - I);
          }, h.write = function(v, x, f, I, _, c) {
            var g, k, s = 8 * c - _ - 1, l = (1 << s) - 1, n = l >> 1, o = _ === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, e = I ? 0 : c - 1, a = I ? 1 : -1, c = x < 0 || x === 0 && 1 / x < 0 ? 1 : 0;
            for (x = Math.abs(x), isNaN(x) || x === 1 / 0 ? (k = isNaN(x) ? 1 : 0, g = l) : (g = Math.floor(Math.log(x) / Math.LN2), x * (I = Math.pow(2, -g)) < 1 && (g--, I *= 2), 2 <= (x += 1 <= g + n ? o / I : o * Math.pow(2, 1 - n)) * I && (g++, I /= 2), l <= g + n ? (k = 0, g = l) : 1 <= g + n ? (k = (x * I - 1) * Math.pow(2, _), g += n) : (k = x * Math.pow(2, n - 1) * Math.pow(2, _), g = 0)); 8 <= _; v[f + e] = 255 & k, e += a, k /= 256, _ -= 8) ;
            for (g = g << _ | k, s += _; 0 < s; v[f + e] = 255 & g, e += a, g /= 256, s -= 8) ;
            v[f + e - a] |= 128 * c;
          };
        }).call(this, d("lYpoI2"), typeof self < "u" ? self : typeof window < "u" ? window : {}, d("buffer").Buffer, arguments[3], arguments[4], arguments[5], arguments[6], "/node_modules/gulp-browserify/node_modules/ieee754/index.js", "/node_modules/gulp-browserify/node_modules/ieee754");
      }, { buffer: 3, lYpoI2: 11 }], 11: [function(d, A, h) {
        (function(L, M, B, D, P, m, U, O, F) {
          var v, x, f;
          function I() {
          }
          (L = A.exports = {}).nextTick = (x = typeof window < "u" && window.setImmediate, f = typeof window < "u" && window.postMessage && window.addEventListener, x ? function(_) {
            return window.setImmediate(_);
          } : f ? (v = [], window.addEventListener("message", function(_) {
            var w = _.source;
            w !== window && w !== null || _.data !== "process-tick" || (_.stopPropagation(), 0 < v.length && v.shift()());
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
var oe = re();
const ie = /* @__PURE__ */ ne(oe), se = `${tt}/library-changed`, ae = `${tt}/setup`;
async function ue(u) {
  if (!(await dt()).host) return;
  const p = localStorage.getItem(jt.SPELL_LIST_METADATA_KEY), A = JSON.parse(p ?? "[]").map(
    (h) => [h, Yt(`$.${h}`, !0)]
  ).filter(
    (h) => h[1] != null
  ).map(
    ([h, L]) => [h, ie.sha1(L)]
  );
  G.broadcast.sendMessage(
    ae,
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
function le(u) {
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
const Ct = "https://rin-okay.github.io/motif-audio/", fe = [
  ["stillwater", "Stillwater", "music", "ambient", "loop, ambient, music", 8],
  ["lantern-lane", "Lantern Lane", "music", "town-themes", "loop, town, music", 12],
  ["iron-pulse", "Iron Pulse", "music", "combat", "loop, combat, music", 10],
  ["silver-bell", "Silver Bell", "effect", "combat", "bell, magic", 1.45],
  ["low-knock", "Low Knock", "effect", "others", "door, impact", 0.85],
  ["soft-sweep", "Soft Sweep", "effect", "others", "wind, motion", 1.15],
  ["lantern-mist", "Lantern Mist", "music", "ambient", "loop, ambient, bells", 12, Ct + "music/lantern-mist.mp3"],
  ["fireball-explosion", "Fireball Explosion", "effect", "combat", "fire, explosion, magic", 1.65, Ct + "sfx/fireball-explosion.mp3"]
], Dt = Object.fromEntries(fe.map(([u, p, d, A, h, L, M]) => [
  u,
  { name: p, audio: { url: M ?? zt("audio/" + u + ".mp3"), category: d, folder: A, tags: h, duration: L, volume: 0.65, start: 0, end: null, loop: d === "music" } }
])), de = Object.keys(Dt);
function Yt(u, p = !1) {
  if (u.startsWith("$.")) {
    const d = u.substring(2), A = localStorage.getItem(
      p ? `${tt}/spells/${d}` : `${tt}/spells/${G.room.id}/${d}`
    );
    return A == null ? void 0 : JSON.parse(A);
  }
  return Dt[u];
}
const vt = tt + "/audio-settings", at = "motif-configuration", $t = tt + "/settings/" + ee.PLAYERS_CAN_CAST_SPELLS, It = jt.SPELL_LIST_METADATA_KEY, pe = (u) => tt + "/spells/" + u, et = (u) => u !== null && typeof u == "object" && !Array.isArray(u), ct = (u) => typeof u == "boolean", it = (u) => typeof u == "string" && /^[\w-]{1,128}$/.test(u), wt = (u) => typeof u == "string" && u.trim().length > 0 && u.length <= 255, Mt = (u) => typeof u == "number" && Number.isFinite(u) && u >= 0 && u <= 1;
function Y(u, p) {
  if (!u) throw Error(p);
}
function Vt() {
  const u = JSON.parse(localStorage.getItem(It) ?? "[]");
  return Array.isArray(u) ? u.filter(it) : [];
}
async function he(u, p) {
  Y((await dt()).host, "Only the current host can export Motif configuration.");
  let d = null;
  if (await G.scene.isReady()) {
    const [M, B] = await Promise.all([G.scene.getMetadata(), u ?? G.scene.items.getItems(st)]);
    d = {
      ...Xt(M),
      playersCanCast: M[$t] === !0,
      listeners: Qt(B).map(({ tokenId: D, userId: P, name: m }) => ({ tokenId: D, userId: P, name: m }))
    };
  }
  const A = Object.fromEntries(Vt().flatMap((M) => {
    const B = Yt("$." + M, !0);
    return B ? [[M, B]] : [];
  })), { music: h = 0.7, effect: L = 0.85 } = p ?? JSON.parse(localStorage.getItem(vt) ?? "{}");
  return { type: at, version: 1, mix: { music: h, effect: L }, sounds: A, scene: d };
}
function Jt(u, p) {
  Y(et(u) && u.type === at && u.version === 1, "Choose a Motif configuration backup."), Y(et(u.mix) && Mt(u.mix.music) && Mt(u.mix.effect), "The backup has invalid mix levels."), Y(et(u.sounds) && Object.keys(u.sounds).length <= 50, "The backup has an invalid sound library.");
  const d = u.mix, A = {};
  for (const [m, U] of Object.entries(u.sounds)) {
    Y(/^[\w-]{1,80}$/.test(m) && !Object.hasOwn(Object.prototype, m) && et(U) && wt(U.name) && et(U.audio), "A sound definition is invalid.");
    const O = U.audio;
    Y(typeof O.url == "string" && (O.category === "music" || O.category === "effect") && typeof O.tags == "string" && O.tags.length <= 120 && (O.folder === void 0 || typeof O.folder == "string" && O.folder.length <= 80) && (O.duration === void 0 || Number.isFinite(O.duration) && Number(O.duration) > 0) && le(O), "Invalid sound settings for " + U.name);
    const F = ce(O.url);
    Y(!Rt(F) || O.category === "music", "A Suno track must be in Music.");
    const { category: v, folder: x, duration: f, tags: I, volume: _, start: w, end: g, loop: k } = O;
    A[m] = { name: U.name, audio: { url: F, category: v, folder: x, duration: f, tags: I, volume: _, start: w, end: g, loop: k } };
  }
  if (u.scene === null) return { type: at, version: 1, mix: d, sounds: A, scene: null };
  const h = u.scene;
  Y(
    et(h) && ct(h.playersCanCast) && Array.isArray(h.triggers) && h.triggers.length <= 250 && Array.isArray(h.rules) && h.rules.length <= 250 && Array.isArray(h.listeners) && h.listeners.length <= 1e3,
    "The backup has invalid scene settings."
  );
  const L = /* @__PURE__ */ new Map(), M = /* @__PURE__ */ new Map();
  for (const m of h.triggers) {
    Y(et(m) && it(m.id) && wt(m.name), "Invalid trigger.");
    const U = m.id, O = m.name;
    if (m.kind === "proximity") {
      Y(_t(m), "Invalid proximity trigger.");
      const { sourceId: F } = m;
      M.set(U, m), L.set(U, { id: U, name: O, kind: "proximity", sourceId: F });
    } else
      Y((m.kind === "line" || m.kind === "region") && Array.isArray(m.points) && m.points.length <= 64 && m.points.every((F) => et(F) && Number.isFinite(F.x) && Number.isFinite(F.y)) && te(m.kind, m.points), "Invalid trigger geometry."), L.set(U, { id: U, name: O, kind: m.kind, points: m.points.map(({ x: F, y: v }) => ({ x: F, y: v })) });
  }
  Y(L.size === h.triggers.length, "The backup has duplicate trigger IDs.");
  const B = /* @__PURE__ */ new Map(), D = /* @__PURE__ */ new Set([...de, ...p.concat(Object.keys(A)).map((m) => "$." + m)]);
  for (const m of h.rules) {
    Y(et(m) && it(m.id) && typeof m.triggerId == "string" && typeof m.soundId == "string" && D.has(m.soundId) && ct(m.loop) && ct(m.ripple) && (m.audience === "all" || m.audience === "token") && Array.isArray(m.stopTags) && m.stopTags.length <= 100 && m.stopTags.every((o) => typeof o == "string" && o.length <= 120), "An automation has invalid settings.");
    const U = L.get(m.triggerId);
    Y(U && ["none", ...Lt(U.kind)].includes(String(m.start)) && ["none", ...Lt(U.kind)].includes(String(m.stop)), "An automation references a missing trigger or event."), Y(m.proximity === void 0 || Kt(m.proximity), "Invalid proximity audio settings."), Y(m.loopEvery === void 0 || U.kind !== "line" && Gt(m.loopEvery), "Invalid repeat interval."), Y(m.rippleAtSource === void 0 || U.kind === "proximity" && ct(m.rippleAtSource), "Invalid source ripple setting."), Y(m.proximityBoundary === void 0 || U.kind === "proximity" && bt(m.proximityBoundary), "Invalid proximity rule boundary."), Y(m.stopVolumeThreshold === void 0 || Wt(m.stopVolumeThreshold), "Invalid sound suppression threshold.");
    const { id: O, triggerId: F, soundId: v, start: x, stop: f, loop: I, audience: _, ripple: w, rippleAtSource: g, stopTags: k, stopVolumeThreshold: s, proximity: l, loopEvery: n } = m;
    B.set(O, {
      id: O,
      triggerId: F,
      soundId: v,
      start: x,
      stop: f,
      loop: I,
      audience: _,
      ripple: w,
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
      ...s !== void 0 && { stopVolumeThreshold: s },
      ...U.kind === "proximity" && { proximityBoundary: Ut(m.proximityBoundary, M.get(F)) }
    });
  }
  Y(B.size === h.rules.length, "The backup has duplicate automation IDs.");
  const P = /* @__PURE__ */ new Map();
  for (const m of h.listeners) {
    Y(et(m) && it(m.tokenId) && it(m.userId) && wt(m.name), "A token listener is invalid.");
    const { tokenId: U, name: O, userId: F } = m;
    P.set(U, { tokenId: U, name: O, userId: F });
  }
  return Y(P.size === h.listeners.length, "The backup has duplicate token listeners."), { type: at, version: 1, mix: d, sounds: A, scene: {
    triggers: [...L.values()],
    rules: [...B.values()],
    listeners: [...P.values()],
    playersCanCast: h.playersCanCast
  } };
}
function we(u) {
  return Jt({ type: at, version: 1, sounds: u, mix: { music: 0.7, effect: 0.85 }, scene: null }, []).sounds;
}
function ge(u, p) {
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
function me(u, p) {
  var L;
  const d = Vt(), A = Jt(u, d), h = [.../* @__PURE__ */ new Set([...d, ...Object.keys(A.sounds)])];
  return Y(h.length <= 50, "The combined library would exceed Motif’s 50 custom sounds."), { backup: A, ids: h, ...ge(((L = A.scene) == null ? void 0 : L.listeners) ?? [], p) };
}
async function be(u, p = () => !0, d, A = ["sounds", "mix", "scene"]) {
  var O;
  const h = A.includes("sounds"), L = A.includes("mix");
  Y((await dt()).host, "Only the current host can import Motif configuration.");
  let M = !1;
  const B = G.scene.onReadyChange(() => {
    M = !0;
  }), D = /* @__PURE__ */ new Map(), P = {};
  let m = !1;
  function U(F, v) {
    D.set(F, localStorage.getItem(F)), localStorage.setItem(F, JSON.stringify(v));
  }
  try {
    const F = await G.scene.isReady(), v = F ? await G.scene.items.getItems(st) : [], { backup: x, ids: f, matches: I } = me(u, v);
    if (d) {
      const w = await he(v);
      Y(JSON.stringify(w) === JSON.stringify(d), "Motif data changed. Preview the backup again.");
    }
    Y(!x.scene || F, "Open a scene before importing this backup’s automations.");
    const _ = h ? { [It]: f } : {};
    if (A.includes("scene") && x.scene) {
      const { triggers: w, rules: g, playersCanCast: k } = x.scene;
      for (const s of w) _[Nt + s.id] = s;
      for (const s of g) _[Ot + s.id] = s;
      _[$t] = k;
    }
    if (F) {
      const w = await G.scene.getMetadata();
      for (const g of Object.keys(_)) P[g] = w[g];
    }
    if (Y((await dt()).host && !M && p(), "The scene or your GM access changed."), h) {
      for (const [w, g] of Object.entries(x.sounds)) U(pe(w), g);
      U(It, f);
    }
    if (L && U(vt, x.mix), F && Object.keys(_).length && (await G.scene.setMetadata(_), m = !0, Y(!M && p(), "The scene changed during import."), A.includes("scene") && I.size && await G.scene.items.updateItems([...I.keys()], (w) => {
      Y(!M && p(), "The scene changed during import.");
      const g = new Set(w.filter(st).map((k) => k.id));
      Y([...I.keys()].every((k) => g.has(k)), "A Motif listener token disappeared.");
      for (const k of w) st(k) && (k.metadata[Ft] = { userId: I.get(k.id) });
    })), F && h)
      try {
        await ue("all");
      } catch (w) {
        console.warn(w);
      }
    return await Promise.allSettled([
      ...h ? [G.broadcast.sendMessage(se, {}, { destination: "LOCAL" })] : [],
      ...L ? [G.broadcast.sendMessage(vt, {}, { destination: "LOCAL" })] : []
    ]), { mix: x.mix, unmatched: (((O = x.scene) == null ? void 0 : O.listeners.length) ?? 0) - I.size };
  } catch (F) {
    m && !M && await G.scene.setMetadata(P).catch(console.warn);
    for (const [v, x] of D)
      try {
        x === null ? localStorage.removeItem(v) : localStorage.setItem(v, x);
      } catch (f) {
        console.warn(f);
      }
    throw F;
  } finally {
    B();
  }
}
export {
  be as applyMotifConfiguration,
  me as planMotifConfiguration,
  he as snapshotMotifConfiguration,
  we as validateHostedSounds
};

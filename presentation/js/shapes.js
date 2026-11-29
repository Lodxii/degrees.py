/* =========================================================
   shapes.js — مكتبة الأشكال
   ---------------------------------------------------------
   كل شكل = Float32Array فيها N نقطة × (x,y,z) بوحدات بكسل المسرح.
   المحاور: x لليمين، y للأعلى، z باتجاه الكاميرا. مركز الشكل (0,0,0).

   المجسمات تُبنى بنثر النقاط على الأسطح حسب مساحتها:
     Shapes.box / boxEdges / cylinder / revolve / curve / line / plane / dots
   ثم Shapes.compose([...]) يوزّع N نقطة على القطع حسب وزن كل قطعة
   (الأسطح بالمساحة، والخطوط بالطول × LINE_W).

   تعريف شكل جديد:
     Shapes.define('name', function (S) { return S.compose([ ... ]); });
   الأشكال تُبنى عند أول طلب وتُحفظ.
   ========================================================= */
(function () {
  'use strict';

  var LINE_W = 7; // «عرض» افتراضي للخط عشان يتقارن وزنه مع الأسطح

  function rng(seed) { // mulberry32 — عشوائي ثابت عشان كل تشغيل يطلع نفس الشكل
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function gauss(r) { return (r() + r() + r() - 1.5) * 0.8165; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }

  /* ---------- القطع ----------
     كل قطعة: { w: الوزن, s: function(r) → [x,y,z] } */

  // سطح صندوق. faces: أي وجوه ('+x','-x','+y','-y','+z','-z')؛ الافتراضي كلها
  function box(w, h, d, at, opt) {
    opt = opt || {}; at = at || [0, 0, 0];
    var all = { '+x': [d * h], '-x': [d * h], '+y': [w * d], '-y': [w * d], '+z': [w * h], '-z': [w * h] };
    var faces = opt.faces || Object.keys(all), areas = [], tot = 0;
    faces.forEach(function (f) { areas.push(all[f][0]); tot += all[f][0]; });
    return { w: tot * (opt.weight || 1), s: function (r) {
      var k = r() * tot, i = 0; while (k > areas[i] && i < areas.length - 1) { k -= areas[i]; i++; }
      var f = faces[i], u = r() - 0.5, v = r() - 0.5, p;
      if (f[1] === 'x') p = [(f[0] === '+' ? 0.5 : -0.5) * w, u * h, v * d];
      else if (f[1] === 'y') p = [u * w, (f[0] === '+' ? 0.5 : -0.5) * h, v * d];
      else p = [u * w, v * h, (f[0] === '+' ? 0.5 : -0.5) * d];
      return add(p, at);
    } };
  }

  // حواف صندوق (12 خط)
  function boxEdges(w, h, d, at, opt) {
    opt = opt || {}; at = at || [0, 0, 0];
    var x = w / 2, y = h / 2, z = d / 2, E = [];
    [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) {
      E.push([[-x, a * y, b * z], [x, a * y, b * z]]);
      E.push([[a * x, -y, b * z], [a * x, y, b * z]]);
      E.push([[a * x, b * y, -z], [a * x, b * y, z]]);
    }); });
    return lines(E.map(function (e) { return [add(e[0], at), add(e[1], at)]; }), opt);
  }

  // خط مستقيم أو مجموعة خطوط
  function line(a, b, opt) { return lines([[a, b]], opt); }
  function lines(list, opt) {
    opt = opt || {};
    var lens = list.map(function (e) { return Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1], e[1][2] - e[0][2]); });
    var tot = lens.reduce(function (a, b) { return a + b; }, 0), j = opt.jitter || 0;
    return { w: tot * LINE_W * (opt.weight || 1), s: function (r) {
      var k = r() * tot, i = 0; while (k > lens[i] && i < lens.length - 1) { k -= lens[i]; i++; }
      var t = r(), a = list[i][0], b = list[i][1];
      return [a[0] + (b[0] - a[0]) * t + gauss(r) * j, a[1] + (b[1] - a[1]) * t + gauss(r) * j, a[2] + (b[2] - a[2]) * t + gauss(r) * j];
    } };
  }

  // منحنى: fn(t) → [x,y,z] لـ t من 0 إلى 1
  function curve(fn, opt) {
    opt = opt || {};
    var M = 200, pts = [], len = [0], tot = 0;
    for (var i = 0; i <= M; i++) pts.push(fn(i / M));
    for (i = 1; i <= M; i++) { tot += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); len.push(tot); }
    var j = opt.jitter || 0;
    return { w: tot * LINE_W * (opt.weight || 1), s: function (r) {
      var k = r() * tot, lo = 0, hi = M;
      while (hi - lo > 1) { var m = (lo + hi) >> 1; if (len[m] < k) lo = m; else hi = m; }
      var f = (k - len[lo]) / Math.max(1e-6, len[hi] - len[lo]), a = pts[lo], b = pts[hi];
      return [a[0] + (b[0] - a[0]) * f + gauss(r) * j, a[1] + (b[1] - a[1]) * f + gauss(r) * j, a[2] + (b[2] - a[2]) * f + gauss(r) * j];
    } };
  }

  // سطح دوران حول المحور y: profile(t) → [نصف القطر, y]
  function revolve(profile, at, opt) {
    opt = opt || {}; at = at || [0, 0, 0];
    var M = 120, P = [], A = [0], tot = 0;
    for (var i = 0; i <= M; i++) P.push(profile(i / M));
    for (i = 1; i <= M; i++) { // مساحة الحلقة ≈ 2π · r̄ · طول المقطع
      var seg = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      tot += 2 * Math.PI * (P[i][0] + P[i - 1][0]) / 2 * seg; A.push(tot);
    }
    var a0 = opt.arc || Math.PI * 2;
    return { w: tot * (a0 / (Math.PI * 2)) * (opt.weight || 1), s: function (r) {
      var k = r() * tot, lo = 0, hi = M;
      while (hi - lo > 1) { var m = (lo + hi) >> 1; if (A[m] < k) lo = m; else hi = m; }
      var f = r(), rr = P[lo][0] + (P[hi][0] - P[lo][0]) * f, yy = P[lo][1] + (P[hi][1] - P[lo][1]) * f, th = r() * a0;
      return add([Math.cos(th) * rr, yy, Math.sin(th) * rr], at);
    } };
  }

  // أسطوانة على المحور y (مع أو بدون أغطية)
  function cylinder(rad, h, at, opt) {
    opt = opt || {};
    var side = revolve(function (t) { return [rad, -h / 2 + h * t]; }, at, opt);
    if (!opt.caps) return side;
    var cap = Math.PI * rad * rad, tot = side.w + 2 * cap * (opt.weight || 1);
    at = at || [0, 0, 0];
    return { w: tot, s: function (r) {
      if (r() < side.w / tot) return side.s(r);
      var rr = rad * Math.sqrt(r()), th = r() * Math.PI * 2;
      return add([Math.cos(th) * rr, (r() < 0.5 ? -h / 2 : h / 2), Math.sin(th) * rr], at);
    } };
  }

  // سطح مستوٍ أفقي (XZ) عند ارتفاع y
  function plane(w, d, at, opt) {
    opt = opt || {}; at = at || [0, 0, 0];
    return { w: w * d * (opt.weight || 1), s: function (r) { return add([(r() - 0.5) * w, 0, (r() - 0.5) * d], at); } };
  }

  // نقاط محددة (مثل الأضواء، أو شكل محوّل من صورة)
  function dots(list, opt) {
    opt = opt || {}; var j = opt.jitter || 0;
    return { w: list.length * (opt.each || 40) * (opt.weight || 1), s: function (r) {
      var p = list[(r() * list.length) | 0]; return [p[0] + gauss(r) * j, p[1] + gauss(r) * j, p[2] + gauss(r) * j];
    } };
  }

  // يوزّع N نقطة على القطع حسب الوزن، ثم يخلط ترتيبها (عشان كل نقطة تاخذ طريق مختلف في التحوّل)
  function compose(parts, N, r) {
    var tot = 0; parts.forEach(function (p) { tot += p.w; });
    var counts = parts.map(function (p) { return Math.floor(N * p.w / tot); });
    var left = N - counts.reduce(function (a, b) { return a + b; }, 0);
    var order = parts.map(function (p, i) { return [N * p.w / tot - counts[i], i]; }).sort(function (a, b) { return b[0] - a[0]; });
    for (var i = 0; i < left; i++) counts[order[i % order.length][1]]++;
    var out = new Float32Array(N * 3), n = 0;
    parts.forEach(function (p, pi) { for (var k = 0; k < counts[pi]; k++) { var q = p.s(r); out[n++] = q[0]; out[n++] = q[1]; out[n++] = q[2]; } });
    for (i = N - 1; i > 0; i--) { // خلط Fisher–Yates
      var j = (r() * (i + 1)) | 0;
      for (var c = 0; c < 3; c++) { var t = out[i * 3 + c]; out[i * 3 + c] = out[j * 3 + c]; out[j * 3 + c] = t; }
    }
    return out;
  }

  var defs = {}, cache = {};
  var Shapes = window.Shapes = {
    N: 0,
    box: box, boxEdges: boxEdges, line: line, lines: lines, curve: curve,
    revolve: revolve, cylinder: cylinder, plane: plane, dots: dots,
    define: function (name, fn) { defs[name] = fn; delete cache[name]; },
    has: function (name) { return !!defs[name]; },
    names: function () { return Object.keys(defs); },
    get: function (name) {
      if (cache[name]) return cache[name];
      if (!defs[name]) throw new Error('شكل غير معرّف: ' + name);
      var r = rng(hashStr(name));
      var api = {
        r: r, N: Shapes.N,
        compose: function (parts) { return compose(parts, Shapes.N, r); }
      };
      ['box', 'boxEdges', 'line', 'lines', 'curve', 'revolve', 'cylinder', 'plane', 'dots'].forEach(function (k) { api[k] = Shapes[k]; });
      var arr = defs[name](api);
      if (!(arr instanceof Float32Array) || arr.length !== Shapes.N * 3) throw new Error('الشكل ' + name + ' لازم يرجّع Float32Array بطول N×3');
      return (cache[name] = arr);
    }
  };

  /* =========================================================
     أشكال العرض — «سلامة مراكز البيانات»
     ========================================================= */

  // خزانة سيرفرات واحدة (rack): حواف + خطوط وحدات U على الوجه الأمامي + أضواء
  function rackParts(S, w, h, d, at, opt) {
    opt = opt || {};
    var parts = [S.boxEdges(w, h, d, at, { weight: opt.edgeW || 1.6 })];
    var U = opt.units || 14, slots = [], leds = [];
    for (var i = 1; i < U; i++) {
      var y = at[1] - h / 2 + (h * i) / U;
      slots.push([[at[0] - w * 0.44, y, at[2] + d / 2], [at[0] + w * 0.44, y, at[2] + d / 2]]);
      leds.push([at[0] + w * 0.36, y + h / U * 0.5, at[2] + d / 2 + 1]);
      if (i % 3 === 0) leds.push([at[0] + w * 0.28, y + h / U * 0.5, at[2] + d / 2 + 1]);
    }
    parts.push(S.lines(slots, { weight: opt.slotW || 0.55, jitter: 0.5 }));
    parts.push(S.dots(leds, { each: opt.ledEach || 30, jitter: 1.2 }));
    if (opt.fill) parts.push(S.box(w * 0.98, h * 0.98, d * 0.98, at, { faces: ['+z'], weight: opt.fill }));
    return parts;
  }

  // صالة بيانات: صفّين خزائن على جانبي ممر، أرضية مرفوعة، ومسارات كيابل فوق
  Shapes.define('hall', function (S) {
    var parts = [], RW = 70, RH = 230, RD = 120, n = 8, gap = 4, aisle = 170;
    var len = n * (RW + gap);
    for (var i = 0; i < n; i++) {
      var x = -len / 2 + i * (RW + gap) + RW / 2;
      [-1, 1].forEach(function (side) {
        rackParts(S, RW, RH, RD, [x, 0, side * (aisle / 2 + RD / 2)], { units: 10, edgeW: 1.2, slotW: 0.7, ledEach: 40 })
          .forEach(function (p) { parts.push(p); });
      });
    }
    // بلاط الأرضية المرفوعة: شبكة نقاط
    var floor = [], T = 60, fw = len + 260, fd = aisle + RD * 2 + 260;
    for (var gx = -fw / 2; gx <= fw / 2; gx += T) for (var gz = -fd / 2; gz <= fd / 2; gz += T) floor.push([gx, -RH / 2 - 2, gz]);
    parts.push(S.dots(floor, { each: 5, jitter: 1.5, weight: 1 }));
    // مسارات الكيابل فوق الصفّين
    [-1, 1].forEach(function (side) {
      var z = side * (aisle / 2 + RD / 2), y = RH / 2 + 40;
      parts.push(S.lines([[[-len / 2, y, z - 18], [len / 2, y, z - 18]], [[-len / 2, y, z + 18], [len / 2, y, z + 18]]], { weight: 0.5 }));
    });
    return S.compose(parts);
  });

  // خزانة واحدة من قريب: هيكل + سيرفرات + أضواء
  Shapes.define('rack', function (S) {
    var w = 300, h = 660, d = 340, parts = [];
    parts.push(S.boxEdges(w, h, d, [0, 0, 0], { weight: 2.2, jitter: 0.6 }));
    var U = 18, uh = (h - 40) / U;
    for (var i = 0; i < U; i++) {
      var y = -h / 2 + 20 + uh * (i + 0.5);
      if (i % 5 === 4) continue; // فراغات
      parts.push(S.box(w * 0.86, uh * 0.78, 6, [0, y, d / 2 - 6], { faces: ['+z'], weight: 0.12 }));
      parts.push(S.lines([[[-w * 0.43, y - uh * 0.39, d / 2 - 3], [w * 0.43, y - uh * 0.39, d / 2 - 3]], [[-w * 0.43, y + uh * 0.39, d / 2 - 3], [w * 0.43, y + uh * 0.39, d / 2 - 3]]], { weight: 0.9 }));
      parts.push(S.dots([[w * 0.30, y, d / 2 - 2], [w * 0.35, y, d / 2 - 2], [w * 0.40, y, d / 2 - 2]], { each: 90, jitter: 1.4 }));
    }
    // أرجل وقاعدة
    parts.push(S.box(w, 8, d, [0, -h / 2 - 10, 0], { faces: ['-y'], weight: 0.15 }));
    return S.compose(parts);
  });

  // مخطط الصالة من فوق (خريطة): مستطيلات الخزائن + الممرات
  Shapes.define('floorplan', function (S) {
    var parts = [], RW = 70, RD = 120, n = 8, gap = 6, aisle = 170, rows = 4;
    var len = n * (RW + gap), E = [];
    for (var row = 0; row < rows; row++) {
      var z = -((rows - 1) * (RD + aisle * 0.5)) / 2 + row * (RD + aisle * 0.5);
      for (var i = 0; i < n; i++) {
        var x = -len / 2 + i * (RW + gap) + RW / 2, a = RW / 2, b = RD / 2;
        E.push([[x - a, 0, z - b], [x + a, 0, z - b]], [[x - a, 0, z + b], [x + a, 0, z + b]], [[x - a, 0, z - b], [x - a, 0, z + b]], [[x + a, 0, z - b], [x + a, 0, z + b]]);
      }
    }
    parts.push(S.lines(E, { weight: 1 }));
    // حدود الصالة
    var W2 = len / 2 + 90, D2 = 2 * (RD + aisle * 0.5) + 60;
    parts.push(S.lines([[[-W2, 0, -D2], [W2, 0, -D2]], [[W2, 0, -D2], [W2, 0, D2]], [[W2, 0, D2], [-W2, 0, D2]], [[-W2, 0, D2], [-W2, 0, -D2]]], { weight: 0.8, jitter: 0.8 }));
    return S.compose(parts);
  });
})();

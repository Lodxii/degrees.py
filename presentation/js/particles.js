/* =========================================================
   particles.js — الخلفية الحية (WebGL): تدرّج + آلاف النقاط
   ---------------------------------------------------------
   كل شي يتحكم فيه كائن واحد: Particles.P
   الخط الزمني يغيّره بـ .to()/.set() فقط، والرسم يقرأه كل إطار.

   الضوابط (P):
     shapeA, shapeB, mix  التحوّل: من شكل A إلى B (mix من 0 إلى 1)
     stagger              توزيع وقت بدء كل نقطة أثناء التحوّل (0..0.9)
     swirl                مقدار اللف أثناء التحوّل (راديان)
     x, y                 مركز الشكل على المسرح (بكسل، 0..1920 / 0..1080)
     z                    قرب/بعد الشكل من الكاميرا (موجب = أقرب)
     scale                الحجم
     tiltX, tiltZ, yaw    الميلان (درجات)؛ yaw دوران ثابت حول y
     spin                 سرعة الدوران حول y (درجة/ثانية)
     lock                 0..1 — يوقف الدوران ويوجّه الشكل للأمام
     wobble               التمايل
     opacity              الشفافية
     size                 حجم النقطة (بكسل)
     breathe              التنفّس (تكبير وتصغير خفيف)
     wave                 الموجة
     explode              الانفجار للخارج (0..1)
     c1, c2               لونين للنقاط
     bgA, bgB             تدرّج الخلفية: المركز والأطراف
     glowX, glowY         مكان مركز الإضاءة على المسرح

   ---------------------------------------------------------
   معادلات الكاميرا (عشان تثبّت كلام على نقطة معينة):
     1) p = موضع النقطة في الشكل (بعد التحوّل)
     2) p = p × scale
     3) دوران: أولاً حول y بزاوية Ry، ثم حول x بزاوية tiltX، ثم حول z بزاوية tiltZ
          Ry = yaw + (1 − lock) × spinAngle        (spinAngle = تراكم spin × الزمن)
     4) p.z += z
     5) f = D / (D − p.z)          حيث D = 1600 (بُعد الكاميرا بالبكسل)
     6) شاشة:  X = x + p.x × f     ،   Y = y − p.y × f
   عند p.z = 0 كل وحدة = بكسل واحد على المسرح.
   الدالة الجاهزة: Particles.project(px, py, pz) → {x, y, f}
   (تستخدم الحالة الحالية؛ مع lock = 1 النتيجة ثابتة ما تتأثر بالدوران)
   ========================================================= */
(function () {
  'use strict';
  var W = 1920, H = 1080, D = 1600;
  var params = new URLSearchParams(location.search);
  var COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900; // جوال
  var LITE = params.has('lite') || COARSE || params.get('mode') === 'mirror' || params.get('mode') === 'preview';
  var N = LITE ? 4500 : 16000;
  Shapes.N = N;

  function cssVar(n, fb) { var v = getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return v || fb; }

  var P = {
    shapeA: 'hall', shapeB: 'hall', mix: 1, stagger: 0.55, swirl: 1.4,
    x: 960, y: 560, z: 0, scale: 1,
    tiltX: 18, tiltZ: 0, yaw: -28, spin: 0, lock: 0, wobble: 0.3,
    opacity: 0.8, size: 2.6, breathe: 0.4, wave: 0, explode: 0,
    c1: cssVar('--p1', '#7fd3ff'), c2: cssVar('--p2', '#2f6dff'),
    bgA: cssVar('--bg-inner', '#0b1622'), bgB: cssVar('--bg-outer', '#020407'),
    glowX: 960, glowY: 540
  };

  var canvas, gl, progP, progB, buf = {}, rndBuf, qBuf, triBuf, res = 1, loc = {}, locB = {};
  var spinAngle = 0, lastT = null, ok = false;

  function parseColor(s) {
    if (parseColor.c[s]) return parseColor.c[s];
    var m, out = [1, 1, 1];
    if ((m = /^#([0-9a-f]{3})$/i.exec(s))) out = [0, 1, 2].map(function (i) { return parseInt(m[1][i] + m[1][i], 16) / 255; });
    else if ((m = /^#([0-9a-f]{6})/i.exec(s))) out = [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16) / 255; });
    else if ((m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(s))) out = [+m[1] / 255, +m[2] / 255, +m[3] / 255];
    return (parseColor.c[s] = out);
  }
  parseColor.c = {};

  var VS = [
    'precision highp float;',
    'attribute vec3 aA; attribute vec3 aB; attribute vec4 aR; attribute vec2 aQ;',
    'uniform float uMix, uStagger, uSwirl, uTime, uScale, uSize, uBreathe, uWave, uExplode, uOpacity, uRes;',
    'uniform vec3 uRot; uniform vec3 uPos; uniform vec3 uC1; uniform vec3 uC2;',
    'varying vec3 vC; varying float vA;',
    'vec2 r2(vec2 v, float a){ float c=cos(a), s=sin(a); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }',
    'void main(){',
    '  float seed = aR.w;',
    '  float t = clamp((uMix - seed*uStagger) / (1.0 - uStagger), 0.0, 1.0);',
    '  t = t*t*(3.0 - 2.0*t);',
    '  vec3 p = mix(aA, aB, t);',
    '  float arc = sin(3.14159265*t);',
    '  p.xz = r2(p.xz, uSwirl * arc * (0.6 + seed));',     // لف أثناء الطريق
    '  p.y += uSwirl * arc * (seed - 0.5) * 120.0;',
    '  p *= 1.0 + uBreathe * 0.03 * sin(uTime*1.2 + seed*0.6);',
    '  p.y += uWave * 26.0 * sin(p.x*0.011 + p.z*0.006 + uTime*1.7);',
    '  p += aR.xyz * uExplode * (260.0 + 340.0*seed);',
    '  p *= uScale;',
    '  p.xz = r2(p.xz, uRot.y);',  // حول y
    '  p.yz = r2(p.yz, uRot.x);',  // حول x
    '  p.xy = r2(p.xy, uRot.z);',  // حول z
    '  p.z += uPos.z;',
    '  float den = ' + D.toFixed(1) + ' - p.z;',
    '  float f = ' + D.toFixed(1) + ' / max(den, 1.0);',
    '  vec2 s = vec2(uPos.x + p.x*f, uPos.y - p.y*f);',
    '  gl_Position = vec4(s.x/' + (W / 2).toFixed(1) + ' - 1.0, 1.0 - s.y/' + (H / 2).toFixed(1) + ', 0.0, den < 60.0 ? -2.0 : 1.0);',
    '  gl_PointSize = max(1.0, uSize * aQ.y * f * uRes);',
    '  float tw = 0.78 + 0.22*sin(uTime*2.1 + seed*41.0);',
    '  vA = uOpacity * tw * clamp(0.25 + 0.75*f, 0.0, 1.4) * (1.0 - 0.35*uExplode);',
    '  vC = mix(uC1, uC2, aQ.x);',
    '}'
  ].join('\n');
  var FS = [
    'precision mediump float; varying vec3 vC; varying float vA;',
    'void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d);',
    '  float a = smoothstep(0.5, 0.05, r); a *= a;',
    '  gl_FragColor = vec4(vC * a * vA, 1.0); }'
  ].join('\n');
  var VSB = 'attribute vec2 aP; void main(){ gl_Position = vec4(aP, 0.0, 1.0); }';
  var FSB = [
    'precision highp float; uniform vec3 uA; uniform vec3 uB; uniform vec2 uG; uniform float uRes;',
    'float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }',
    'void main(){ vec2 s = vec2(gl_FragCoord.x/uRes, ' + H.toFixed(1) + ' - gl_FragCoord.y/uRes);',
    '  float d = length((s - uG) * vec2(1.0, 1.25)) / 1250.0;',
    '  vec3 c = mix(uA, uB, smoothstep(0.0, 1.0, d));',
    '  c += (h(gl_FragCoord.xy) - 0.5) / 255.0;',          // تنعيم التدرّج (بدون خطوط)
    '  gl_FragColor = vec4(c, 1.0); }'
  ].join('\n');

  function compile(vs, fs) {
    function sh(t, src) { var s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
    var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  function shapeBuf(name) {
    if (!buf[name]) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, Shapes.get(name), gl.STATIC_DRAW); buf[name] = b; }
    return buf[name];
  }

  function init() {
    canvas = document.getElementById('gl');
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) { console.warn('WebGL غير متاح — الخلفية ثابتة'); return; }
    progP = compile(VS, FS); progB = compile(VSB, FSB);
    ['aA', 'aB', 'aR', 'aQ'].forEach(function (n) { loc[n] = gl.getAttribLocation(progP, n); });
    ['uMix', 'uStagger', 'uSwirl', 'uTime', 'uScale', 'uSize', 'uBreathe', 'uWave', 'uExplode', 'uOpacity', 'uRes', 'uRot', 'uPos', 'uC1', 'uC2']
      .forEach(function (n) { loc[n] = gl.getUniformLocation(progP, n); });
    locB.aP = gl.getAttribLocation(progB, 'aP');
    ['uA', 'uB', 'uG', 'uRes'].forEach(function (n) { locB[n] = gl.getUniformLocation(progB, n); });

    // لكل نقطة: اتجاه انفجار عشوائي + بذرة + لون + حجم — ثابتة
    var r = (function (a) { return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })(7);
    var R = new Float32Array(N * 4), Q = new Float32Array(N * 2);
    for (var i = 0; i < N; i++) {
      var u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      R[i * 4] = s * Math.cos(th); R[i * 4 + 1] = u; R[i * 4 + 2] = s * Math.sin(th); R[i * 4 + 3] = r();
      Q[i * 2] = Math.pow(r(), 1.6); Q[i * 2 + 1] = 0.55 + Math.pow(r(), 3) * 1.4;
    }
    rndBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, rndBuf); gl.bufferData(gl.ARRAY_BUFFER, R, gl.STATIC_DRAW);
    qBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qBuf); gl.bufferData(gl.ARRAY_BUFFER, Q, gl.STATIC_DRAW);
    triBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, triBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    ok = true;
    resize();
  }

  // حجم الرسم الفعلي = حجم المسرح على الشاشة × كثافة البكسل (بحد أعلى للأداء)
  function resize() {
    if (!canvas) return;
    var s = Math.min(innerWidth / W, innerHeight / H) * (devicePixelRatio || 1);
    res = Math.max(0.3, Math.min(s, LITE ? 1 : 1.5));
    var w = Math.round(W * res), h = Math.round(H * res);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  function wrap180(a) { a = ((a + 180) % 360 + 360) % 360 - 180; return a; }
  function angles(t) {
    var ry = P.yaw + (1 - P.lock) * wrap180(spinAngle);
    var wx = P.wobble * 4 * Math.sin(t * 0.55), wz = P.wobble * 2.5 * Math.sin(t * 0.41 + 1.3);
    var k = Math.PI / 180;
    return [(P.tiltX + wx * (1 - P.lock)) * k, ry * k, (P.tiltZ + wz * (1 - P.lock)) * k];
  }

  function render() {
    if (!ok) return;
    var t = Deck.now();
    if (Deck.frozen()) { spinAngle = 0; lastT = null; }
    else { if (lastT !== null) spinAngle += P.spin * Math.min(0.1, t - lastT); lastT = t; }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND);
    // الخلفية
    gl.useProgram(progB);
    var a = parseColor(P.bgA), b = parseColor(P.bgB);
    gl.uniform3f(locB.uA, a[0], a[1], a[2]); gl.uniform3f(locB.uB, b[0], b[1], b[2]);
    gl.uniform2f(locB.uG, P.glowX, P.glowY); gl.uniform1f(locB.uRes, res);
    gl.bindBuffer(gl.ARRAY_BUFFER, triBuf); gl.enableVertexAttribArray(locB.aP); gl.vertexAttribPointer(locB.aP, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(locB.aP);
    if (P.opacity <= 0.001) return;
    // النقاط (جمع ضوئي)
    gl.useProgram(progP);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    function attr(l, bufr, size) { gl.bindBuffer(gl.ARRAY_BUFFER, bufr); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); }
    attr(loc.aA, shapeBuf(P.shapeA), 3); attr(loc.aB, shapeBuf(P.shapeB), 3); attr(loc.aR, rndBuf, 4); attr(loc.aQ, qBuf, 2);
    var r = angles(t), c1 = parseColor(P.c1), c2 = parseColor(P.c2);
    gl.uniform1f(loc.uMix, P.mix); gl.uniform1f(loc.uStagger, Math.min(0.9, Math.max(0, P.stagger)));
    gl.uniform1f(loc.uSwirl, P.swirl); gl.uniform1f(loc.uTime, t); gl.uniform1f(loc.uScale, P.scale);
    gl.uniform1f(loc.uSize, P.size); gl.uniform1f(loc.uBreathe, P.breathe); gl.uniform1f(loc.uWave, P.wave);
    gl.uniform1f(loc.uExplode, P.explode); gl.uniform1f(loc.uOpacity, Math.min(1, P.opacity) * (LITE ? 1.9 : 1.15)); gl.uniform1f(loc.uRes, res);
    gl.uniform3f(loc.uRot, r[0], r[1], r[2]); gl.uniform3f(loc.uPos, P.x, P.y, P.z);
    gl.uniform3f(loc.uC1, c1[0], c1[1], c1[2]); gl.uniform3f(loc.uC2, c2[0], c2[1], c2[2]);
    gl.drawArrays(gl.POINTS, 0, N);
    [loc.aA, loc.aB, loc.aR, loc.aQ].forEach(function (l) { gl.disableVertexAttribArray(l); });
  }

  // نفس معادلات الكاميرا في JS — لتثبيت عناصر HTML على نقطة من الشكل
  function project(px, py, pz) {
    var r = angles(Deck.now()), p = [px * P.scale, py * P.scale, pz * P.scale], c, s, x, y;
    c = Math.cos(r[1]); s = Math.sin(r[1]); x = c * p[0] - s * p[2]; p[2] = s * p[0] + c * p[2]; p[0] = x;
    c = Math.cos(r[0]); s = Math.sin(r[0]); y = c * p[1] - s * p[2]; p[2] = s * p[1] + c * p[2]; p[1] = y;
    c = Math.cos(r[2]); s = Math.sin(r[2]); x = c * p[0] - s * p[1]; p[1] = s * p[0] + c * p[1]; p[0] = x;
    p[2] += P.z;
    var f = D / Math.max(1, D - p[2]);
    return { x: P.x + p[0] * f, y: P.y - p[1] * f, f: f };
  }

  window.Particles = { P: P, N: N, init: init, render: render, resize: resize, project: project, lite: LITE };
})();

/* =========================================================
   deck.js — حركة العرض: 4 شرائح، 20 نقرة
   النصوص والملاحظات في js/content.js — هذا الملف للحركة والأماكن فقط.
   كل الأماكن بإحداثيات المسرح 1920×1080 (مركز العنصر).
   ========================================================= */
Deck.start(function (B) {
  var NS = 'http://www.w3.org/2000/svg', wiresEl = document.getElementById('wires');
  var $ = function (s) { return document.querySelector(s); };
  var E = { power: 'power2.inOut', out: 'power3.out' };

  /* ---------- أدوات صغيرة ---------- */
  // العقد: مكانها بمركز الدائرة (disc) — نصف ارتفاع الدائرة 88px
  var NODE_W = { 'p-tech': 520, 'p-test': 520 };
  function at(id, cx, cy, s) { var w = NODE_W[id] || 360; return { x: cx - w / 2, y: cy - 88, scale: s === undefined ? 1 : s }; }
  function nodeSet(id, cx, cy, s, extra) { var v = at(id, cx, cy, s); for (var k in extra || {}) v[k] = extra[k]; B.set('#' + id, v); }
  function nodeTo(t, id, cx, cy, s, pos, extra) {
    var v = at(id, cx, cy, s); v.duration = (extra && extra.duration) || 1.4; v.ease = E.power;
    for (var k in extra || {}) if (k !== 'duration') v[k] = extra[k];
    t.to('#' + id, v, pos);
  }
  // خط واصل متصل مع رأس سهم — يُرسم بالكشف التدريجي
  function wire(id, d, cls) {
    var g = document.createElementNS(NS, 'g'); g.id = id;
    var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', 'wire ' + (cls || ''));
    g.appendChild(p); wiresEl.appendChild(g);
    var L = p.getTotalLength(), a = p.getPointAtLength(L), b = p.getPointAtLength(Math.max(0, L - 4));
    var ang = Math.atan2(a.y - b.y, a.x - b.x), c = Math.cos(ang), s = Math.sin(ang), len = 22, hw = 11;
    var bx = a.x - c * len, by = a.y - s * len;
    var ah = document.createElementNS(NS, 'path');
    ah.setAttribute('d', 'M' + (a.x + c * 2) + ' ' + (a.y + s * 2) + 'L' + (bx - s * hw) + ' ' + (by + c * hw) + 'L' + (bx + s * hw) + ' ' + (by - c * hw) + 'Z');
    ah.setAttribute('class', 'ah ' + (cls || ''));
    g.appendChild(ah);
    B.drawable(p); B.set(ah, { opacity: 0 }); B.set(g, { opacity: 1 });
    return { g: g, p: p, ah: ah };
  }
  function draw(t, w, pos, dur) {
    dur = dur || 0.9;
    t.to(w.p, { strokeDashoffset: 0, duration: dur, ease: 'power1.inOut' }, pos)
      .to(w.ah, { opacity: 1, duration: 0.2 }, pos + dur - 0.12);
  }
  function words(sel) { var w = B.words(sel); B.set(w, { opacity: 0, y: 26 }); return w; }
  function reveal(t, w, pos, stagger) { t.to(w, { opacity: 1, y: 0, duration: 0.7, stagger: stagger || 0.06, ease: E.out }, pos); }
  function show(t, sel, pos, dur) { t.to(sel, { opacity: 1, y: 0, scale: 1, duration: dur || 0.8, ease: E.out }, pos); }
  function hide(t, sel, pos, dur) { t.to(sel, { opacity: 0, duration: dur || 0.5, ease: 'power1.in' }, pos); }

  /* ---------- الحالات الابتدائية ---------- */
  B.set('.node', { transformOrigin: '180px 88px', opacity: 0 });
  B.set(['#p-tech', '#p-test'], { width: 520, transformOrigin: '260px 88px' });
  B.set(['#p-tech .label', '#p-test .label'], { opacity: 1 });
  B.set(['.chip', '.card', '.out4', '.compare-label', '.closing'], { xPercent: -50, yPercent: -50, opacity: 0 });
  B.set('.colhead', { xPercent: -100, yPercent: -50, opacity: 0 });
  B.set('#logo', { x: 120, y: 96, scale: 1, transformOrigin: '0 0', opacity: 0 });
  B.set('#glow-a', { x: 560, y: 520, opacity: 0, scale: 0.9 });
  B.set('#glow-b', { x: 1500, y: 700, opacity: 0, scale: 0.9 });

  // الشريحة 1
  var s1title = words('#s1-title');
  var kicker = words('#cover-kicker'), title = words('#cover-title'), audience = words('#cover-audience'), tagline = words('#cover-tagline');
  B.set('#cover-rule', { scaleX: 0 });
  B.set('#cover', { x: 0, y: 0, scale: 1, opacity: 1 });
  nodeSet('n-plat', 560, 520, 1.5, { opacity: 0 });
  B.set(['#n-plat .label', '#plat-tag'], { opacity: 0 });
  nodeSet('n-fac', 1480, 640, 0.9, { opacity: 0 });
  nodeSet('n-res', 440, 640, 0.9, { opacity: 0 });
  var w1a = wire('w1a', 'M1372 640H1088'), w1b = wire('w1b', 'M832 640H548');

  // الشريحة 2 (تدفق أفقي من اليمين لليسار على y=560، بمقياس 0.85)
  var Y2 = 560, S2 = 0.85;
  B.set(['#chip-1', '#chip-2', '#chip-3'], { x: 1300, y: function (i) { return 830 + i * 68; }, scale: 0.9 });
  nodeSet('n-team', 940, Y2, 0.75, { opacity: 0 });
  nodeSet('n-route', 580, Y2, 0.75, { opacity: 0 });
  nodeSet('p-tech', 210, 360, 0.7, { opacity: 0 });
  nodeSet('p-test', 210, 770, 0.7, { opacity: 0 });
  var w2a = wire('w2a', 'M1566 560H1394'), w2b = wire('w2b', 'M1206 560H1034'), w2c = wire('w2c', 'M846 560H674');
  var w2t = wire('w2t', 'M486 560C400 560 400 360 304 360', 'tech'), w2e = wire('w2e', 'M486 560C400 560 400 770 304 770', 'test');

  // الشريحة 3 (عمودين: التقني يمين، الاختبار العملي يسار)
  // رأس كل عمود: أيقونة المسار (نفس العقدة من الشريحة 2) + عنوان بجانبها
  var XT = 1400, XE = 520, HEAD = 255, HS = 0.62, YC1 = 430, YC2 = 605, YOUT = 790;
  var HX = function (x) { return x + 350 - 56; };             // مركز الأيقونة عند الحافة اليمنى للعمود
  B.set('#h-tech', { x: HX(XT) - 82, y: HEAD }); B.set('#h-test', { x: HX(XE) - 82, y: HEAD });
  B.set('#tech-s1', { x: XT, y: YC1 }); B.set('#tech-out', { x: XT, y: YOUT });
  B.set('#test-s1', { x: XE, y: YC1 }); B.set('#test-s2', { x: XE, y: YC2 }); B.set('#test-out', { x: XE, y: YOUT });
  B.set('#s3-compare', { x: 960, y: 935 });
  var w3t1 = wire('w3t1', 'M1400 318V352', 'tech'), w3t2 = wire('w3t2', 'M1400 502V718', 'tech');
  var w3e1 = wire('w3e1', 'M520 318V352', 'test'), w3e2 = wire('w3e2', 'M520 502V528', 'test'), w3e3 = wire('w3e3', 'M520 678V712', 'test');
  var w3c = wire('w3c', 'M1400 862V888H520V862');
  B.set(w3c.ah, { display: 'none' }); // خط مقارنة بدون سهم

  // الشريحة 4
  var Y4 = 470;
  B.set('#o-reports', { x: 1440, y: Y4, scale: 0.92 });
  B.set('#o-recs', { x: 960, y: Y4, scale: 0.92 });
  B.set('#o-nocost', { x: 480, y: Y4, scale: 0.92 });
  var models = ['#m-1', '#m-2', '#m-3', '#m-4'];
  B.set(models, { yPercent: -50, opacity: 0, y: 830 });
  // صف نموذج التنفيذ: نوزّعه من اليمين لليسار حسب عرض كل عنصر
  (function () {
    var gap = 22, widths = models.map(function (s) { return $(s).offsetWidth; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + gap * (models.length - 1), xr = 960 + total / 2;
    models.forEach(function (s, i) { B.set(s, { x: xr - widths[i] }); xr -= widths[i] + gap; });
  })();
  B.set('#closing', { x: 960, y: 860 });
  B.set('#m-head', { xPercent: -50, yPercent: -50, x: 960, y: 752, opacity: 0 });

  /* ======================================================
     الشريحة 1 — مبادرة مركز ابتكار الأمن الصناعي (4 دقائق)
     ====================================================== */
  B.scene('مبادرة مركز ابتكار الأمن الصناعي', { root: '#s1' });

  B.beat('cover');
  B.t()
    .to('#glow-a', { opacity: 1, scale: 1, duration: 2.2, ease: 'power1.out' }, 0)
    .to('#logo', { opacity: 1, duration: 0.8 }, 0.1)
    .to('#n-plat', { opacity: 1, duration: 1.4, ease: 'power1.out' }, 0.2);
  reveal(B.t(), kicker, 0.3);
  reveal(B.t(), title, 0.5, 0.08);
  B.t().to('#cover-rule', { scaleX: 1, duration: 0.8, ease: E.out }, 1.1);
  reveal(B.t(), audience, 1.3);

  B.beat('cover-tagline');
  reveal(B.t(), tagline, 0, 0.09);

  B.beat('s1-facilities');
  B.t()
    .to('#cover', { y: -200, opacity: 0, duration: 0.9, ease: 'power2.in' }, 0)
    .to('#logo', { scale: 0.6, y: 74, duration: 1.2, ease: E.power }, 0.2)
    .to('#glow-a', { x: 960, y: 640, duration: 2, ease: E.power }, 0.2);
  nodeTo(B.t(), 'n-plat', 960, 640, 0.9, 0.4, { opacity: 0.28, duration: 1.6 });
  B.t().to('#n-fac', { opacity: 1, scale: 1, duration: 1, ease: E.out }, 1.0);
  reveal(B.t(), s1title, 0.7);

  B.beat('s1-platform');
  draw(B.t(), w1a, 0);
  B.t().to('#n-plat', { opacity: 1, scale: 1, duration: 0.8, ease: E.out }, 0.6)
    .to('#n-plat .label', { opacity: 1, duration: 0.6 }, 0.9)
    .to('#plat-tag', { opacity: 1, duration: 0.6 }, 1.2);

  B.beat('s1-results');
  draw(B.t(), w1b, 0);
  B.t().to('#n-res', { opacity: 1, scale: 1, duration: 1, ease: E.out }, 0.6)
    .to('#glow-b', { x: 440, y: 640, opacity: 0.8, scale: 0.7, duration: 1.6 }, 0.4);

  /* ======================================================
     الشريحة 2 — من استقبال المشاركة إلى توجيهها (5 دقائق)
     ====================================================== */
  B.scene('من استقبال المشاركة إلى توجيهها', { root: '#s2' });
  var s2title = words('#s2-title');

  B.beat('s2-receive');
  hide(B.t(), ['#w1a', '#w1b', '#n-res'], 0, 0.5);
  nodeTo(B.t(), 'n-fac', 1660, Y2, S2, 0.3);
  nodeTo(B.t(), 'n-plat', 1300, Y2, S2, 0.3);
  B.t().to('#glow-a', { x: 1300, y: 560, scale: 1.1, duration: 1.6, ease: E.power }, 0.3)
    .to('#glow-b', { opacity: 0, duration: 0.8 }, 0);
  reveal(B.t(), s2title, 0.6);
  draw(B.t(), w2a, 1.5, 0.6);
  B.t().to(['#chip-1', '#chip-2', '#chip-3'], { opacity: 1, scale: 1, duration: 0.6, stagger: 0.25, ease: E.out }, 2.0);

  B.beat('s2-team');
  B.t().to(['#chip-1', '#chip-2', '#chip-3'], { opacity: 0.45, duration: 0.6 }, 0);
  draw(B.t(), w2b, 0.1, 0.6);
  B.t().to('#n-team', { opacity: 1, scale: S2, duration: 0.9, ease: E.out }, 0.5)
    .to('#glow-a', { x: 940, duration: 1.4, ease: E.power }, 0.2);

  B.beat('s2-route');
  draw(B.t(), w2c, 0, 0.6);
  B.t().to('#n-route', { opacity: 1, scale: S2, duration: 0.9, ease: E.out }, 0.4)
    .to('#glow-a', { x: 580, duration: 1.4, ease: E.power }, 0.1);

  B.beat('s2-branch');
  draw(B.t(), w2t, 0, 0.9); draw(B.t(), w2e, 0.15, 0.9);
  B.t().to('#p-tech', { opacity: 1, scale: S2, duration: 0.9, ease: E.out }, 0.7)
    .to('#p-test', { opacity: 1, scale: S2, duration: 0.9, ease: E.out }, 0.85)
    .to('#glow-a', { x: 300, y: 360, scale: 0.8, duration: 1.6, ease: E.power }, 0.2)
    .to('#glow-b', { x: 300, y: 770, scale: 0.8, opacity: 1, duration: 1.6, ease: E.power }, 0.3);

  /* ======================================================
     الشريحة 3 — الدراسة التقنية والاختبار العملي (7 دقائق)
     ====================================================== */
  B.scene('الدراسة التقنية والاختبار العملي', { root: '#s3' });
  var s3title = words('#s3-title');
  B.set(['#tech-s1', '#tech-out', '#test-s1', '#test-s2', '#test-out'], { y: '+=30' });

  B.beat('s3-tech');
  hide(B.t(), ['#w2a', '#w2b', '#w2c', '#w2t', '#w2e', '#n-fac', '#n-plat', '#n-team', '#n-route'], 0, 0.6);
  B.t().to(['#p-tech .label', '#p-test .label'], { opacity: 0, duration: 0.4 }, 0.3);
  nodeTo(B.t(), 'p-tech', HX(XT), HEAD, HS, 0.4, { duration: 1.6 });
  nodeTo(B.t(), 'p-test', HX(XE), HEAD, HS, 0.4, { duration: 1.6, opacity: 0.25 });
  B.t().to('#h-tech', { opacity: 1, duration: 0.7 }, 1.5)
    .to('#glow-a', { x: XT, y: 520, scale: 1.2, duration: 1.8, ease: E.power }, 0.3)
    .to('#glow-b', { x: XE, y: 520, scale: 1.2, opacity: 0.3, duration: 1.8, ease: E.power }, 0.3);
  reveal(B.t(), s3title, 0.8);

  B.beat('s3-tech-study');
  draw(B.t(), w3t1, 0, 0.4);
  B.t().to('#tech-s1', { opacity: 1, y: YC1, duration: 0.8, ease: E.out }, 0.3);

  B.beat('s3-tech-out');
  draw(B.t(), w3t2, 0, 0.8);
  B.t().to('#tech-out', { opacity: 1, y: YOUT, duration: 0.8, ease: E.out }, 0.6);

  B.beat('s3-test');
  B.t().to(['#p-tech', '#h-tech', '#tech-s1', '#tech-out', '#w3t1', '#w3t2'], { opacity: 0.4, duration: 0.7 }, 0)
    .to('#glow-a', { opacity: 0.35, duration: 0.8 }, 0)
    .to('#glow-b', { opacity: 1, duration: 0.8 }, 0)
    .to('#p-test', { opacity: 1, duration: 0.7 }, 0.2)
    .to('#h-test', { opacity: 1, duration: 0.6 }, 0.4);
  draw(B.t(), w3e1, 0.6, 0.4);
  B.t().to('#test-s1', { opacity: 1, y: YC1, duration: 0.8, ease: E.out }, 0.9);

  B.beat('s3-test-proposer');
  draw(B.t(), w3e2, 0, 0.4);
  B.t().to('#test-s2', { opacity: 1, y: YC2, duration: 0.8, ease: E.out }, 0.3);

  B.beat('s3-test-out');
  draw(B.t(), w3e3, 0, 0.4);
  B.t().to('#test-out', { opacity: 1, y: YOUT, duration: 0.8, ease: E.out }, 0.3);

  B.beat('s3-compare');
  B.t().to(['#p-tech', '#h-tech', '#tech-s1', '#tech-out', '#w3t1', '#w3t2'], { opacity: 1, duration: 0.7 }, 0)
    .to('#glow-a', { opacity: 1, duration: 0.8 }, 0);
  draw(B.t(), w3c, 0.4, 1.0);
  B.t().to('#s3-compare', { opacity: 1, duration: 0.7, ease: E.out }, 1.1);

  /* ======================================================
     الشريحة 4 — مخرجات المبادرة ونموذج التنفيذ (4 دقائق)
     ====================================================== */
  B.scene('مخرجات المبادرة ونموذج التنفيذ', { root: '#s4' });
  var s4title = words('#s4-title');

  B.beat('s4-reports');
  hide(B.t(), ['#w3t1', '#w3t2', '#w3e1', '#w3e2', '#w3e3', '#w3c', '#p-tech', '#p-test'], 0, 0.5);
  B.t().to('#test-out', { opacity: 0.3, duration: 0.6 }, 0)
    // مخرج المسار التقني يتحول لبطاقة المخرج الأول
    .to('#tech-out', { x: 1440, y: Y4, scale: 0.75, duration: 1.2, ease: E.power }, 0.3)
    .to('#tech-out', { opacity: 0, duration: 0.4 }, 1.1)
    .to('#o-reports', { opacity: 1, scale: 1, duration: 0.8, ease: E.out }, 1.1)
    .to('#glow-a', { x: 1440, y: 470, scale: 0.9, duration: 1.6, ease: E.power }, 0.3)
    .to('#glow-b', { x: 960, y: 470, opacity: 0.2, scale: 0.9, duration: 1.6, ease: E.power }, 0.3);
  reveal(B.t(), s4title, 0.5);

  B.beat('s4-recs');
  B.t().to('#test-out', { x: 960, y: Y4, scale: 0.75, opacity: 1, duration: 1.2, ease: E.power }, 0)
    .to('#test-out', { opacity: 0, duration: 0.4 }, 0.8)
    .to('#o-recs', { opacity: 1, scale: 1, duration: 0.8, ease: E.out }, 0.8)
    .to('#glow-b', { opacity: 0.9, duration: 1 }, 0.2);

  B.beat('s4-model');
  B.t().to('#m-head', { opacity: 1, duration: 0.5 }, 0)
    .to(models, { opacity: 1, duration: 0.6, stagger: 0.3, ease: E.out }, 0.2)
    .to('#o-nocost', { opacity: 1, scale: 1, duration: 0.9, ease: E.out }, 1.5)
    .to('#glow-a', { x: 480, y: 470, duration: 1.4, ease: E.power }, 1.2);

  B.beat('s4-close');
  B.t().to(models.concat('#m-head'), { opacity: 0, duration: 0.5 }, 0)
    .to(['#o-reports', '#o-recs', '#o-nocost'], { y: 500, scale: 1.05, duration: 1.1, ease: E.power }, 0.2)
    .to('#closing', { opacity: 1, duration: 0.9, ease: E.out }, 0.9)
    .to('#glow-a', { x: 960, y: 520, scale: 1.6, opacity: 0.8, duration: 1.6, ease: E.power }, 0.2)
    .to('#glow-b', { opacity: 0.3, duration: 1 }, 0.2);
});

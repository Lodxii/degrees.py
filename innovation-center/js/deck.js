/* =========================================================
   deck.js — حركة العرض: 4 شرائح، 20 نقرة
   النصوص والملاحظات في js/content.js، وهذا الملف للحركة والأماكن فقط.
   الأماكن بإحداثيات المسرح 1920×1080 (مركز العنصر)، والمحتوى تحت الترويسة (y > 300).
   ========================================================= */
Deck.start(function (B) {
  var NS = 'http://www.w3.org/2000/svg', wiresEl = document.getElementById('wires');
  var $ = function (s) { return document.querySelector(s); };
  var E = { power: 'power2.inOut', out: 'power3.out' };

  /* ---------- أدوات صغيرة ---------- */
  // العقد: مكانها بمركز الدائرة، ونصف قطرها 88px
  var NODE_W = { 'p-tech': 520, 'p-test': 520 };
  function at(id, cx, cy, s) { var w = NODE_W[id] || 360; return { x: cx - w / 2, y: cy - 88, scale: s === undefined ? 1 : s }; }
  function nodeSet(id, cx, cy, s, extra) { var v = at(id, cx, cy, s); for (var k in extra || {}) v[k] = extra[k]; B.set('#' + id, v); }
  function nodeTo(t, id, cx, cy, s, pos, extra) {
    var v = at(id, cx, cy, s); v.duration = (extra && extra.duration) || 1.4; v.ease = E.power;
    for (var k in extra || {}) if (k !== 'duration') v[k] = extra[k];
    t.to('#' + id, v, pos);
  }
  // خط واصل متصل مع رأس سهم، يرسم بالكشف التدريجي
  function wire(id, d, cls, noHead) {
    var g = document.createElementNS(NS, 'g'); g.id = id;
    var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', 'wire ' + (cls || ''));
    g.appendChild(p); wiresEl.appendChild(g);
    var L = p.getTotalLength(), a = p.getPointAtLength(L), b = p.getPointAtLength(Math.max(0, L - 4));
    var ang = Math.atan2(a.y - b.y, a.x - b.x), c = Math.cos(ang), s = Math.sin(ang), len = 20, hw = 10;
    var bx = a.x - c * len, by = a.y - s * len;
    var ah = document.createElementNS(NS, 'path');
    ah.setAttribute('d', 'M' + (a.x + c * 2) + ' ' + (a.y + s * 2) + 'L' + (bx - s * hw) + ' ' + (by + c * hw) + 'L' + (bx + s * hw) + ' ' + (by - c * hw) + 'Z');
    ah.setAttribute('class', 'ah ' + (cls || ''));
    if (!noHead) g.appendChild(ah);
    B.drawable(p); B.set(ah, { opacity: 0 }); B.set(g, { opacity: 1 });
    return { g: g, p: p, ah: ah };
  }
  function draw(t, w, pos, dur) {
    dur = dur || 0.9;
    t.to(w.p, { strokeDashoffset: 0, duration: dur, ease: 'power1.inOut' }, pos)
      .to(w.ah, { opacity: 1, duration: 0.2 }, pos + dur - 0.12);
  }
  function words(sel) { var w = B.words(sel); B.set(w, { opacity: 0, y: 24 }); return w; }
  function reveal(t, w, pos, stagger) { t.to(w, { opacity: 1, y: 0, duration: 0.7, stagger: stagger || 0.05, ease: E.out }, pos); }
  function hide(t, sel, pos, dur) { t.to(sel, { opacity: 0, duration: dur || 0.5, ease: 'power1.in' }, pos); }
  function h(sel) { return $(sel).offsetHeight; }
  // صف من العناصر يتوزع من اليمين لليسار حول مركز cx
  function row(ids, cx, y, gap) {
    var widths = ids.map(function (s) { return $(s).offsetWidth; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + gap * (ids.length - 1), xr = cx + total / 2;
    ids.forEach(function (s, i) { B.set(s, { x: xr - widths[i], y: y, yPercent: -50 }); xr -= widths[i] + gap; });
  }

  /* ---------- الحالات الابتدائية ---------- */
  B.set('.node', { transformOrigin: '180px 88px', opacity: 0 });
  B.set(['#p-tech', '#p-test'], { width: 520, transformOrigin: '260px 88px' });
  B.set(['#p-tech .label', '#p-test .label'], { opacity: 1 });
  B.set(['.card', '.out4', '.compare-label', '.closing'], { xPercent: -50, yPercent: -50, opacity: 0 });
  B.set('.colhead', { xPercent: -100, yPercent: -50, opacity: 0 });
  B.set('.chip', { opacity: 0 });
  // الشعار: كبير على يسار الغلاف، ثم صغير أعلى اليسار
  B.set('#logo', { x: 200, y: 400, scale: 1.7, transformOrigin: '0 0', opacity: 0 });
  B.set('#veil-cover', { opacity: 1 });
  B.set('#footer', { opacity: 0 });

  // الشريحة 1 (تدفق أفقي من اليمين لليسار)
  var Y1 = 610;
  var s1title = words('#s1-title');
  B.set('#s1-head', { opacity: 0 });
  var kicker = words('#cover-kicker'), title = words('#cover-title'), audience = words('#cover-audience'), tagline = words('#cover-tagline');
  B.set('#cover-rule', { scaleX: 0 });
  B.set('#cover', { y: 0, opacity: 1 });
  nodeSet('n-fac', 1480, Y1, 0.9);
  nodeSet('n-plat', 960, Y1, 0.9);
  nodeSet('n-res', 440, Y1, 0.9);
  B.set(['#n-plat .label', '#plat-tag'], { opacity: 0 });
  var w1a = wire('w1a', 'M1372 ' + Y1 + 'H1088'), w1b = wire('w1b', 'M832 ' + Y1 + 'H548');

  // الشريحة 2
  var Y2 = 640, S2 = 0.85, YT = 430, YE = 840;
  row(['#chip-1', '#chip-2', '#chip-3'], 1480, 420, 18);
  B.set('.chip', { scale: 0.92 });
  nodeSet('n-team', 940, Y2, 0.75);
  nodeSet('n-route', 580, Y2, 0.75);
  nodeSet('p-tech', 210, YT, 0.7);
  nodeSet('p-test', 210, YE, 0.7);
  var w2a = wire('w2a', 'M1566 ' + Y2 + 'H1394'), w2b = wire('w2b', 'M1206 ' + Y2 + 'H1034'), w2c = wire('w2c', 'M846 ' + Y2 + 'H674');
  var w2t = wire('w2t', 'M486 ' + Y2 + 'C400 ' + Y2 + ' 400 ' + YT + ' 304 ' + YT, 'tech');
  var w2e = wire('w2e', 'M486 ' + Y2 + 'C400 ' + Y2 + ' 400 ' + YE + ' 304 ' + YE, 'test');

  // الشريحة 3: عمودان، التقني يمين والاختبار العملي يسار. الأماكن تحسب من ارتفاع البطاقات الفعلي
  var XT = 1390, XE = 530, HEAD = 340, HS = 0.62, GAP = 34, TOP = 430;
  var HX = function (x) { return x + 390 - 56; };
  B.set('#h-tech', { x: HX(XT) - 84, y: HEAD }); B.set('#h-test', { x: HX(XE) - 84, y: HEAD });
  var hs1 = h('#test-s1'), hs2 = h('#test-s2'), hto = h('#test-out'), ht1 = h('#tech-s1'), hTo = h('#tech-out');
  var top1 = TOP, top2 = top1 + hs1 + GAP, topOut = top2 + hs2 + GAP, outH = Math.max(hto, hTo);
  var YC1e = top1 + hs1 / 2, YC2 = top2 + hs2 / 2, YOUT = topOut + outH / 2, YC1t = top1 + ht1 / 2;
  B.set('#tech-s1', { x: XT, y: YC1t + 30 }); B.set('#tech-out', { x: XT, y: YOUT + 30 });
  B.set('#test-s1', { x: XE, y: YC1e + 30 }); B.set('#test-s2', { x: XE, y: YC2 + 30 }); B.set('#test-out', { x: XE, y: YOUT + 30 });
  var discB = HEAD + 55 + 8, outB = YOUT + outH / 2;
  B.set('#s3-compare', { x: 960, y: outB + 62 });
  var w3t1 = wire('w3t1', 'M' + XT + ' ' + discB + 'V' + (top1 - 8), 'tech'), w3t2 = wire('w3t2', 'M' + XT + ' ' + (top1 + ht1 + 8) + 'V' + (YOUT - hTo / 2 - 8), 'tech');
  var w3e1 = wire('w3e1', 'M' + XE + ' ' + discB + 'V' + (top1 - 8), 'test'), w3e2 = wire('w3e2', 'M' + XE + ' ' + (top1 + hs1 + 8) + 'V' + (top2 - 8), 'test');
  var w3e3 = wire('w3e3', 'M' + XE + ' ' + (top2 + hs2 + 8) + 'V' + (YOUT - hto / 2 - 8), 'test');
  var w3c = wire('w3c', 'M' + XT + ' ' + (outB + 8) + 'V' + (outB + 30) + 'H' + XE + 'V' + (outB + 8), '', true);

  // الشريحة 4
  var Y4 = 560;
  B.set('#o-reports', { x: 1440, y: Y4, scale: 0.92 });
  B.set('#o-recs', { x: 960, y: Y4, scale: 0.92 });
  B.set('#o-nocost', { x: 480, y: Y4, scale: 0.92 });
  var models = ['#m-1', '#m-2', '#m-3', '#m-4'];
  row(models, 960, 875, 20);
  B.set(models, { opacity: 0 });
  B.set('#m-head', { xPercent: -50, yPercent: -50, x: 960, y: 800, opacity: 0 });
  B.set('#closing', { x: 960, y: 900 });

  /* ======================================================
     الشريحة 1: مبادرة مركز ابتكار الأمن الصناعي (4 دقائق)
     ====================================================== */
  B.scene('مبادرة مركز ابتكار الأمن الصناعي', { root: '#s1' });

  B.beat('cover');
  B.t().to('#logo', { opacity: 1, duration: 1 }, 0.1)
    .to('#footer', { opacity: 1, duration: 1 }, 0.4);
  reveal(B.t(), kicker, 0.3);
  reveal(B.t(), title, 0.5, 0.08);
  B.t().to('#cover-rule', { scaleX: 1, duration: 0.8, ease: E.out }, 1.1);
  reveal(B.t(), audience, 1.3);

  B.beat('cover-tagline');
  reveal(B.t(), tagline, 0, 0.08);

  B.beat('s1-facilities');
  B.t()
    .to('#cover', { y: -160, opacity: 0, duration: 0.9, ease: 'power2.in' }, 0)
    .to('#logo', { x: 120, y: 58, scale: 0.58, duration: 1.3, ease: E.power }, 0.2)
    .to('#veil-cover', { opacity: 0, duration: 1.4 }, 0.2)
    .to('#s1-head', { opacity: 1, duration: 0.01 }, 0.7)
    .to('#n-plat', { opacity: 0.3, duration: 1 }, 1.0)
    .to('#n-fac', { opacity: 1, scale: 1, duration: 1, ease: E.out }, 1.0);
  reveal(B.t(), s1title, 0.8, 0.04);

  B.beat('s1-platform');
  draw(B.t(), w1a, 0);
  B.t().to('#n-plat', { opacity: 1, scale: 1, duration: 0.8, ease: E.out }, 0.6)
    .to('#n-plat .label', { opacity: 1, duration: 0.6 }, 0.9)
    .to('#plat-tag', { opacity: 1, duration: 0.6 }, 1.2);

  B.beat('s1-results');
  draw(B.t(), w1b, 0);
  B.t().to('#n-res', { opacity: 1, scale: 1, duration: 1, ease: E.out }, 0.6);

  /* ======================================================
     الشريحة 2: من استقبال المشاركة إلى توجيهها (5 دقائق)
     ====================================================== */
  B.scene('من استقبال المشاركة إلى توجيهها', { root: '#s2' });
  var s2title = words('#s2-title');

  B.beat('s2-receive');
  hide(B.t(), ['#w1a', '#w1b', '#n-res'], 0, 0.5);
  nodeTo(B.t(), 'n-fac', 1660, Y2, S2, 0.3);
  nodeTo(B.t(), 'n-plat', 1300, Y2, S2, 0.3);
  reveal(B.t(), s2title, 0.5, 0.04);
  draw(B.t(), w2a, 1.5, 0.6);
  B.t().to(['#chip-1', '#chip-2', '#chip-3'], { opacity: 1, scale: 1, duration: 0.6, stagger: 0.25, ease: E.out }, 1.9);

  B.beat('s2-team');
  B.t().to(['#chip-1', '#chip-2', '#chip-3'], { opacity: 0.5, duration: 0.6 }, 0);
  draw(B.t(), w2b, 0.1, 0.6);
  B.t().to('#n-team', { opacity: 1, scale: S2, duration: 0.9, ease: E.out }, 0.5);

  B.beat('s2-route');
  draw(B.t(), w2c, 0, 0.6);
  B.t().to('#n-route', { opacity: 1, scale: S2, duration: 0.9, ease: E.out }, 0.4);

  B.beat('s2-branch');
  draw(B.t(), w2t, 0, 0.9); draw(B.t(), w2e, 0.15, 0.9);
  B.t().to('#p-tech', { opacity: 1, scale: S2, duration: 0.9, ease: E.out }, 0.7)
    .to('#p-test', { opacity: 1, scale: S2, duration: 0.9, ease: E.out }, 0.85);

  /* ======================================================
     الشريحة 3: الدراسة التقنية والاختبار العملي (7 دقائق)
     ====================================================== */
  B.scene('الدراسة التقنية والاختبار العملي', { root: '#s3' });
  var s3title = words('#s3-title');

  B.beat('s3-tech');
  hide(B.t(), ['#w2a', '#w2b', '#w2c', '#w2t', '#w2e', '#n-fac', '#n-plat', '#n-team', '#n-route'], 0, 0.6);
  B.t().to(['#p-tech .label', '#p-test .label'], { opacity: 0, duration: 0.4 }, 0.3);
  nodeTo(B.t(), 'p-tech', HX(XT), HEAD, HS, 0.4, { duration: 1.6 });
  nodeTo(B.t(), 'p-test', HX(XE), HEAD, HS, 0.4, { duration: 1.6, opacity: 0.25 });
  B.t().to('#h-tech', { opacity: 1, duration: 0.7 }, 1.5);
  reveal(B.t(), s3title, 0.7, 0.04);

  B.beat('s3-tech-study');
  draw(B.t(), w3t1, 0, 0.4);
  B.t().to('#tech-s1', { opacity: 1, y: YC1t, duration: 0.8, ease: E.out }, 0.3);

  B.beat('s3-tech-out');
  draw(B.t(), w3t2, 0, 0.8);
  B.t().to('#tech-out', { opacity: 1, y: YOUT, duration: 0.8, ease: E.out }, 0.6);

  B.beat('s3-test');
  B.t().to(['#p-tech', '#h-tech', '#tech-s1', '#tech-out', '#w3t1', '#w3t2'], { opacity: 0.4, duration: 0.7 }, 0)
    .to('#p-test', { opacity: 1, duration: 0.7 }, 0.2)
    .to('#h-test', { opacity: 1, duration: 0.6 }, 0.4);
  draw(B.t(), w3e1, 0.6, 0.4);
  B.t().to('#test-s1', { opacity: 1, y: YC1e, duration: 0.8, ease: E.out }, 0.9);

  B.beat('s3-test-proposer');
  draw(B.t(), w3e2, 0, 0.4);
  B.t().to('#test-s2', { opacity: 1, y: YC2, duration: 0.8, ease: E.out }, 0.3);

  B.beat('s3-test-out');
  draw(B.t(), w3e3, 0, 0.4);
  B.t().to('#test-out', { opacity: 1, y: YOUT, duration: 0.8, ease: E.out }, 0.3);

  B.beat('s3-compare');
  B.t().to(['#p-tech', '#h-tech', '#tech-s1', '#tech-out', '#w3t1', '#w3t2'], { opacity: 1, duration: 0.7 }, 0);
  draw(B.t(), w3c, 0.4, 1.0);
  B.t().to('#s3-compare', { opacity: 1, duration: 0.7, ease: E.out }, 1.1);

  /* ======================================================
     الشريحة 4: مخرجات المبادرة ونموذج التنفيذ (4 دقائق)
     ====================================================== */
  B.scene('مخرجات المبادرة ونموذج التنفيذ', { root: '#s4' });
  var s4title = words('#s4-title');

  B.beat('s4-reports');
  hide(B.t(), ['#w3t1', '#w3t2', '#w3e1', '#w3e2', '#w3e3', '#w3c', '#p-tech', '#p-test'], 0, 0.5);
  B.t().to('#test-out', { opacity: 0.3, duration: 0.6 }, 0)
    // مخرج المسار التقني يتحول إلى بطاقة المخرج الأول
    .to('#tech-out', { x: 1440, y: Y4, scale: 0.7, duration: 1.2, ease: E.power }, 0.3)
    .to('#tech-out', { opacity: 0, duration: 0.4 }, 1.1)
    .to('#o-reports', { opacity: 1, scale: 1, duration: 0.8, ease: E.out }, 1.1);
  reveal(B.t(), s4title, 0.5, 0.04);

  B.beat('s4-recs');
  B.t().to('#test-out', { x: 960, y: Y4, scale: 0.7, opacity: 1, duration: 1.2, ease: E.power }, 0)
    .to('#test-out', { opacity: 0, duration: 0.4 }, 0.8)
    .to('#o-recs', { opacity: 1, scale: 1, duration: 0.8, ease: E.out }, 0.8);

  B.beat('s4-model');
  B.t().to('#m-head', { opacity: 1, duration: 0.5 }, 0)
    .to(models, { opacity: 1, duration: 0.6, stagger: 0.3, ease: E.out }, 0.2)
    .to('#o-nocost', { opacity: 1, scale: 1, duration: 0.9, ease: E.out }, 1.5);

  B.beat('s4-close');
  B.t().to(models.concat('#m-head'), { opacity: 0, duration: 0.5 }, 0)
    .to(['#o-reports', '#o-recs', '#o-nocost'], { y: Y4 + 20, scale: 1.04, duration: 1.1, ease: E.power }, 0.2)
    .to('#closing', { opacity: 1, duration: 0.9, ease: E.out }, 0.9);
});

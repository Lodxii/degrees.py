/* =========================================================
   deck.js — محتوى العرض: الصفحات والنقرات
   ---------------------------------------------------------
   الصفحة 0: شاشة البداية (الخلفية فقط)
   الصفحة 1: Test — لتجربة الريموت والأدوات (تنحذف لما تجي الشرائح الحقيقية)
   راجع رأس js/engine.js للقواعد.
   ========================================================= */
Deck.start(function (B) {
  var P = B.P, $ = function (s) { return document.querySelector(s); };

  /* ---------- الحالة الأولى للنقاط ---------- */
  B.set(P, {
    shapeA: 'hall', shapeB: 'hall', mix: 1,
    x: 960, y: 560, z: -60, scale: 1.3,
    tiltX: 20, yaw: -30, spin: 3, lock: 0, wobble: 0.35,
    opacity: 0.85, size: 2.8, breathe: 0.4, wave: 0, explode: 0,
    glowX: 960, glowY: 520
  });

  /* ======================================================
     الصفحة 0 — شاشة البداية
     ====================================================== */
  B.scene('البداية');
  B.beat('start', 'شاشة البداية: الخلفية بس. اتركها لين يجلس الجمهور، واضغط التالي لما تبدأ.');

  /* ======================================================
     الصفحة 1 — Test
     ====================================================== */
  var title = B.words('#t-title'), sub = B.words('#t-sub'), lb = B.words('#t-count-lb');
  B.set([].concat(title, sub, lb), { opacity: 0, y: 36 });
  B.set('#t-sub', { opacity: 1 });
  B.set('#t-count-wrap', { opacity: 0 });
  B.set('#t-count', { opacity: 0, y: 30 });
  var lineLen = B.drawable('#t-line');
  var cnt = { v: 0 };
  B.watch(cnt, function (o) { $('#t-count').textContent = Math.round(o.v); });

  B.scene('Test', { root: '#s-test' });

  B.beat('test-1', 'صفحة تجربة. جرّب التالي والسابق من الريموت. النقاط تتحول من صالة البيانات إلى خزانة وحدة على اليسار.');
  B.morph('rack', { at: 0, duration: 2.6 });
  B.t()
    .to(P, { x: 560, y: 560, z: 0, scale: 0.95, tiltX: 10, yaw: -24, spin: 6, glowX: 620, duration: 2.6, ease: 'power2.inOut' }, 0)
    .to(title, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' }, 0.9)
    .to(sub, { opacity: 1, y: 0, duration: 0.7, stagger: 0.07, ease: 'power2.out' }, 1.3);

  B.beat('test-2', 'العدّاد يعد من 0 إلى 100 والخط يرسم نفسه. النقاط تقفل وتتجه للأمام وتخفت عشان الانتباه يروح للرقم.');
  B.t()
    .to(P, { lock: 1, opacity: 0.45, duration: 1.2, ease: 'power2.inOut' }, 0)
    .to('#t-count-wrap', { opacity: 1, duration: 0.01 }, 0)
    .to('#t-count', { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 0)
    .to(cnt, { v: 100, duration: 1.6, ease: 'power2.out' }, 0.1)
    .to('#t-line', { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut' }, 0.2)
    .to(lb, { opacity: 1, y: 0, duration: 0.6, stagger: 0.06, ease: 'power2.out' }, 0.5);

  B.beat('test-3', 'انفجار خفيف ثم تتجمع النقاط على شكل مخطط الصالة من فوق، ولون الخلفية يتغير. الكلام يخفت.');
  B.morph('floorplan', { at: 0.5, duration: 2.6 });
  B.t()
    .to(['#t-count-wrap', '#t-sub'], { opacity: 0.25, duration: 0.8 }, 0)
    .to(P, { explode: 0.3, lock: 0, spin: 0, duration: 0.8, ease: 'power2.out' }, 0)
    .to(P, { explode: 0, duration: 1.8, ease: 'power2.inOut' }, 0.8)
    .to(P, { opacity: 0.8, tiltX: 58, yaw: -12, x: 540, y: 580, scale: 0.72, duration: 2.6, ease: 'power2.inOut' }, 0.5)
    .to(P, { bgA: '#0a1d1f', glowX: 540, glowY: 580, duration: 2.6 }, 0.4);
});

/* =========================================================
   engine.js — المحرّك: المسرح، الخط الزمني، التنقّل، الأدوات
   ---------------------------------------------------------
   «النقرة» (beat) = نقطة يوقف عندها العرض.  «الصفحة» (scene) = نقرة أو أكثر.
   العرض كله خط زمني GSAP واحد متوقف (Deck.tl).

   التأليف (في js/deck.js):
     Deck.start(function (B) {
       B.scene('عنوان الصفحة', { root: '#s-id' });   // root يظهر مع الصفحة ويختفي بعدها تلقائياً
       B.beat('اسم-النقرة', 'ملاحظات المتحدث');
       B.t().to(el, {...}, 0).to(P, {...}, 0.3);      // B.t() = الخط الزمني لهذي النقرة (يبدأ من 0)
       B.morph('rack', { at: 0, duration: 2.2 });     // تحويل النقاط لشكل
     });

   قواعد (عشان التقدّم والرجوع والقفز يعطون نفس الصورة):
     • كل حالة بداية تنحط مقدماً بـ B.set / gsap.set (خارج الخط الزمني).
     • على الخط الزمني .to() و .set() فقط — لا .from() ولا .fromTo().
     • أي شي مرسوم بالكود يتحرك بكائن حالة + Deck.watch(obj, fn).
     • كل صفحة تخفي عناصرها لما تنتهي (root يسويها تلقائياً).
   ========================================================= */
(function () {
  'use strict';
  var W = 1920, H = 1080, MIN_BEAT = 0.05, GAP = 0.02; // GAP: فراغ بين النقرات عشان أي .set عند بداية نقرة ما يقع على نقطة وقوف السابقة
  var qs = new URLSearchParams(location.search);
  var MODE = qs.get('mode') || 'main'; // main | mirror | preview | check
  var EMBED = MODE !== 'main';
  if (EMBED) document.documentElement.classList.add('embed');

  var Deck = window.Deck = {
    W: W, H: H, MODE: MODE,
    beats: [], scenes: [], tl: null, cur: 0,
    ready: null
  };
  var $ = function (s, r) { return typeof s === 'string' ? (r || document).querySelector(s) : s; };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    sget: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    sset: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  };

  /* ---------- الساعة (تتجمّد في وضع الفحص) ---------- */
  var frozenAt = MODE === 'check' ? 0 : null, t0 = performance.now();
  Deck.now = function () { return frozenAt !== null ? frozenAt : (performance.now() - t0) / 1000; };
  Deck.frozen = function () { return frozenAt !== null; };
  Deck.freeze = function (t) { frozenAt = (t === undefined || t === null) ? null : t; };

  /* ---------- المراقبون: يعيدون رسم أي شي مرسوم بالكود ---------- */
  var watchers = [];
  function sig(o) { var s = ''; for (var k in o) if (k !== '_gsap' && Object.prototype.hasOwnProperty.call(o, k)) s += k + ':' + o[k] + ';'; return s; }
  Deck.watch = function (obj, fn) { watchers.push({ o: obj, fn: fn, s: null }); };
  function runWatchers(force) {
    for (var i = 0; i < watchers.length; i++) {
      var w = watchers[i], s = sig(w.o);
      if (force || s !== w.s) { w.s = s; w.fn(w.o); }
    }
  }
  // تحويل كائن لـ JSON بدون _gsap
  Deck.json = function (o) { return JSON.stringify(o, function (k, v) { return k === '_gsap' ? undefined : v; }); };

  /* ---------- أدوات صغيرة للتأليف ---------- */
  // يلف كل كلمة في <span class="w"> — كلمات فقط، لا حروف (عشان ما ينكسر اتصال الحروف العربية)
  Deck.words = function (el) {
    el = $(el);
    if (el.dataset.split) return Array.prototype.slice.call(el.querySelectorAll('.w'));
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var parts = n.textContent.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(p));
            else { var s = document.createElement('span'); s.className = 'w'; s.textContent = p; frag.appendChild(s); }
          });
          n.parentNode.replaceChild(frag, n);
        } else if (n.nodeType === 1 && !n.classList.contains('w')) walk(n);
      });
    })(el);
    el.dataset.split = '1';
    return Array.prototype.slice.call(el.querySelectorAll('.w'));
  };
  // يجهّز مسار SVG يرسم نفسه: بعدها حرّك strokeDashoffset إلى 0
  Deck.drawable = function (path) {
    path = $(path); var L = Math.ceil(path.getTotalLength()) + 1;
    gsap.set(path, { strokeDasharray: L, strokeDashoffset: L });
    return L;
  };

  /* ---------- البناء ---------- */
  var buildFn = null;
  Deck.start = function (fn) { buildFn = fn; };

  function build() {
    var tl = gsap.timeline({ paused: true });
    Deck.tl = tl;
    var beatTl = null, scene = null, enter = null, shapeNow = Particles.P.shapeB;
    var P = Particles.P, names = {};

    function closeBeat() {
      if (!beatTl) return;
      var d = beatTl.duration();
      if (d < MIN_BEAT) beatTl.to({}, { duration: MIN_BEAT - d }, d);
      var start = tl.duration() + GAP;
      tl.add(beatTl, start);
      var b = Deck.beats[Deck.beats.length - 1];
      b.start = start; b.stop = start + beatTl.duration();
      beatTl = null;
    }
    var B = {
      P: P,
      set: function (t, v) { return gsap.set(t, v); },
      watch: Deck.watch,
      words: Deck.words,
      drawable: Deck.drawable,
      scene: function (title, opt) {
        closeBeat();
        opt = opt || {};
        var prev = scene;
        scene = { index: Deck.scenes.length, title: title, root: opt.root ? $(opt.root) : null, first: Deck.beats.length };
        if (opt.root && !scene.root) console.error('root غير موجود: ' + opt.root);
        if (scene.root) gsap.set(scene.root, { autoAlpha: 0 });
        Deck.scenes.push(scene);
        enter = { prev: prev, next: scene };
      },
      beat: function (name, notes) {
        if (!scene) throw new Error('B.beat قبل B.scene');
        closeBeat();
        if (names[name]) console.error('اسم نقرة مكرر: ' + name);
        names[name] = 1;
        beatTl = gsap.timeline();
        Deck.beats.push({ index: Deck.beats.length, name: name, notes: notes || '', scene: scene.index });
        scene.last = Deck.beats.length - 1;
        if (enter) {
          if (enter.prev && enter.prev.root) beatTl.to(enter.prev.root, { autoAlpha: 0, duration: 0.6, ease: 'power2.in' }, 0);
          if (enter.next.root) beatTl.to(enter.next.root, { autoAlpha: 1, duration: 0.01 }, 0);
          enter = null;
        }
      },
      t: function () { if (!beatTl) throw new Error('B.t قبل B.beat'); return beatTl; },
      // تحويل النقاط من الشكل الحالي إلى شكل جديد
      morph: function (to, opt) {
        opt = opt || {};
        if (!Shapes.has(to)) console.error('شكل غير معرّف: ' + to);
        var at = opt.at || 0;
        B.t().set(P, { shapeA: shapeNow, shapeB: to, mix: 0 }, at)
          .to(P, { mix: 1, duration: opt.duration || 2.4, ease: opt.ease || 'power1.inOut' }, at);
        shapeNow = to;
        return B.t();
      }
    };
    buildFn(B);
    closeBeat();
    if (!Deck.beats.length) throw new Error('ما فيه ولا نقرة');
    // ارسم مرة عند لحظة صغيرة بعد الصفر وارجع للصفر — عشان أي .set عند الصفر يطلع نفس الشي أول مرة وبعد الرجوع
    tl.seek(0.001, true); tl.seek(0, true);
  }

  /* ---------- التنقّل ---------- */
  var tw = null, flashTw = null;
  function n() { return Deck.beats.length; }
  function clampI(i) { return Math.max(0, Math.min(n() - 1, i)); }
  function finish() { if (tw) { var t = tw; tw = null; t.progress(1); t.kill(); runWatchers(); } }
  function seekBeat(i) { Deck.tl.seek(Deck.beats[i].stop, true); runWatchers(); }

  function go(i, opt) {
    opt = opt || {};
    i = clampI(i);
    finish(); // ضغطة أثناء حركة: خلّص الحركة فوراً
    if (i === Deck.cur && !opt.force) return;
    var d = i - Deck.cur, from = Deck.cur;
    Deck.cur = i;
    if (opt.instant || MODE === 'check' || MODE === 'preview') {
      seekBeat(i);
    } else if (Math.abs(d) === 1) {
      tw = Deck.tl.tweenFromTo(Deck.beats[from].stop, Deck.beats[i].stop, { ease: 'none', onComplete: function () { tw = null; } });
      if (d < 0) tw.timeScale(1.8);
    } else {
      // قفز أكثر من نقرة: فوري خلف ومضة سوداء
      if (flashTw) flashTw.kill();
      var f = $('#flash');
      gsap.set(f, { opacity: 1 });
      seekBeat(i);
      flashTw = gsap.to(f, { opacity: 0, duration: 0.45, delay: 0.08, ease: 'power1.out' });
    }
    changed();
  }
  Deck.goto = go;
  Deck.next = function () { go(Deck.cur + 1); };
  Deck.prev = function () { go(Deck.cur - 1); };
  Deck.finish = finish;
  Deck.step = function (p) { if (tw) { tw.progress(p); runWatchers(); } };   // للأدوات: نص الحركة
  Deck.seekTime = function (t) { finish(); Deck.tl.seek(t, true); runWatchers(); };
  Deck.list = function () {
    return Deck.beats.map(function (b) {
      var s = Deck.scenes[b.scene];
      return { i: b.index, name: b.name, notes: b.notes, scene: b.scene, sceneTitle: s.title, start: b.start, stop: b.stop, firstOfScene: s.first === b.index };
    });
  };
  Deck.byName = function (name) { for (var i = 0; i < n(); i++) if (Deck.beats[i].name === name) return i; return -1; };
  // ينتظر إطارين عشان WebGL يرسم الحالة الحالية (للفحص والصور)
  Deck.settle = function () {
    runWatchers(true);
    return new Promise(function (res) { requestAnimationFrame(function () { requestAnimationFrame(function () { res(true); }); }); });
  };
  // لقطة نصية لحالة المسرح (للمقارنة في الفحص)
  Deck.state = function () {
    var out = {};
    document.querySelectorAll('#scenes [style], #scenes [id]').forEach(function (el, k) {
      var key = el.id || (el.tagName + ':' + k);
      out[key] = (el.getAttribute('style') || '') + (el.dataset.watch ? '|' + el.textContent : '');
    });
    out.__P = Deck.json(Particles.P);
    return out;
  };

  function sceneNumber(i) { return Deck.beats[i].scene; } // الصفحة 0 = شاشة البداية

  var startedAt = parseFloat(store.sget('deck-started')) || null;
  function changed() {
    var b = Deck.beats[Deck.cur];
    if (MODE === 'main') {
      try { history.replaceState(null, '', '#' + encodeURIComponent(b.name)); } catch (e) {}
      ui.page();
      send();
    }
  }

  /* ---------- الحلقة ---------- */
  var grain = null, grainT = 0;
  function loop() {
    runWatchers();
    Particles.render();
    if (grain) { // حبيبات: تقفز كل ~50ms (transform فقط)
      var t = Deck.now();
      if (Deck.frozen()) grain.style.transform = 'translate(0,0)';
      else if (t - grainT > 0.05) { grainT = t; grain.style.transform = 'translate(' + ((Math.random() * 8 - 4) | 0) + '%,' + ((Math.random() * 8 - 4) | 0) + '%)'; }
    }
    requestAnimationFrame(loop);
  }

  function makeGrain() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var x = c.getContext('2d'), d = x.createImageData(256, 256);
    var a = 99; function r() { a = (a * 16807) % 2147483647; return a / 2147483647; }
    for (var i = 0; i < d.data.length; i += 4) { var v = (r() * 255) | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    grain = $('#grain');
    grain.style.backgroundImage = 'url(' + c.toDataURL() + ')'; // صورة صنعناها بأنفسنا — مسموحة على file://
  }

  /* ---------- تكبير المسرح ---------- */
  function fit() {
    var s = Math.min(innerWidth / W, innerHeight / H);
    $('#stage').style.transform = 'translate(' + (-W * s / 2) + 'px,' + (-H * s / 2) + 'px) scale(' + s + ')';
    Particles.resize();
  }

  /* ---------- الواجهة: رقم الصفحة، التقدّم، الشاشات، اللوحات ---------- */
  var ui = {
    blank: null, panel: null, typed: '',
    page: function () {
      var b = Deck.beats[Deck.cur], sc = sceneNumber(Deck.cur), el = $('#pageno');
      var total = Deck.scenes.length - 1;
      el.textContent = sc + ' / ' + total;
      el.classList.toggle('hidden', sc === 0);
      $('#progress-fill').style.transform = 'scaleX(' + (n() > 1 ? Deck.cur / (n() - 1) : 0) + ')';
      if (ui.panel === 'overview') markOverview();
    },
    setBlank: function (k) {
      ui.blank = k;
      $('#blank-black').classList.toggle('blank-on', k === 'black');
      $('#blank-white').classList.toggle('blank-on', k === 'white');
      send();
    },
    open: function (name) {
      ui.close();
      ui.panel = name;
      $('#' + name).classList.add('open');
      if (name === 'overview') buildOverview();
    },
    close: function () {
      if (!ui.panel) return;
      $('#' + ui.panel).classList.remove('open');
      ui.panel = null;
    },
    type: function (s) {
      ui.typed = s;
      var el = $('#typed'); el.textContent = s ? 'الصفحة ' + s : ''; el.classList.toggle('on', !!s);
    }
  };
  Deck.ui = ui;

  function buildHelp() {
    var rows = [
      ['التالي', '<kbd>→</kbd><kbd>↓</kbd><kbd>PageDown</kbd><kbd>Space</kbd><kbd>N</kbd><kbd>Enter</kbd> أو ضغطة الماوس'],
      ['السابق', '<kbd>←</kbd><kbd>↑</kbd><kbd>PageUp</kbd><kbd>Backspace</kbd> أو الزر الأيمن'],
      ['أول / آخر نقرة', '<kbd>Home</kbd> / <kbd>End</kbd>'],
      ['انتقال لصفحة', 'اكتب الرقم ثم <kbd>Enter</kbd> (الصفحة 0 = شاشة البداية)'],
      ['ملء الشاشة', '<kbd>F</kbd> أو <kbd>F5</kbd>'],
      ['شاشة سوداء', '<kbd>B</kbd> أو <kbd>.</kbd> — أول ضغطة بعدها ترجّع الصورة بس'],
      ['شاشة بيضاء', '<kbd>W</kbd> أو <kbd>,</kbd>'],
      ['شاشة المقدّم', '<kbd>P</kbd> (نافذة ثانية)'],
      ['النظرة العامة', '<kbd>G</kbd> أو <kbd>O</kbd> — الأسهم للاختيار و <kbd>Enter</kbd> للانتقال'],
      ['خط التقدّم', '<kbd>L</kbd>'],
      ['فاحص أزرار الريموت', '<kbd>D</kbd>'],
      ['المساعدة', '<kbd>H</kbd> أو <kbd>?</kbd>'],
      ['إغلاق', '<kbd>Esc</kbd>'],
      ['أجهزة ضعيفة', 'افتح <kbd>index.html?lite</kbd> (نقاط أقل)']
    ];
    $('#help').innerHTML = '<h2>الأزرار</h2><table>' + rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</table>';
  }

  var ovSel = 0;
  function buildOverview() {
    var thumbs = window.DECK_THUMBS || {}, html = '<h2>النظرة العامة</h2><div class="hint">اضغط على أي نقرة للانتقال لها. الصور من tools/make-thumbnails.</div>';
    Deck.scenes.forEach(function (s) {
      html += '<div class="sc"><div class="sc-title"><b>' + s.index + '</b>' + esc(s.title) + '</div><div class="row">';
      for (var i = s.first; i <= s.last; i++) {
        var b = Deck.beats[i], th = thumbs[b.name];
        html += '<div class="card" data-i="' + i + '"><div class="th"' + (th ? ' style="background-image:url(\'' + th + '\')"' : '') + '>' + (th ? '' : esc(b.name)) + '</div>' +
          '<div class="lb"><span>' + esc(b.name) + '</span><span>' + s.index + '.' + (i - s.first + 1) + '</span></div></div>';
      }
      html += '</div></div>';
    });
    var el = $('#overview'); el.innerHTML = html;
    ovSel = Deck.cur; markOverview();
    var c = el.querySelector('.card.cur'); if (c) c.scrollIntoView({ block: 'center' });
  }
  function markOverview() {
    document.querySelectorAll('#overview .card').forEach(function (c) {
      var i = +c.dataset.i; c.classList.toggle('cur', i === Deck.cur); c.classList.toggle('sel', i === ovSel && i !== Deck.cur);
    });
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- فاحص الأزرار ---------- */
  var ktLog = [];
  function keyAction(e) {
    var k = e.key, c = e.code;
    if (/^(ArrowRight|ArrowDown|PageDown| |n|N|Enter)$/.test(k) || c === 'Space') return 'التالي';
    if (/^(ArrowLeft|ArrowUp|PageUp|Backspace)$/.test(k)) return 'السابق';
    if (k === 'b' || k === 'B' || k === '.') return 'شاشة سوداء';
    if (k === 'w' || k === 'W' || k === ',') return 'شاشة بيضاء';
    if (k === 'F5' || k === 'f' || k === 'F') return 'ملء الشاشة';
    if (k === 'Escape') return 'إغلاق';
    if (k === 'Home') return 'أول نقرة';
    if (k === 'End') return 'آخر نقرة';
    if (/^[0-9]$/.test(k)) return 'رقم صفحة';
    if (k === 'p' || k === 'P') return 'شاشة المقدّم';
    if (/^[gGoO]$/.test(k)) return 'النظرة العامة';
    return '— بدون وظيفة —';
  }
  function keytest(label, detail, action) {
    if (label !== null) { ktLog.unshift([label, detail, action]); ktLog = ktLog.slice(0, 14); }
    var el = $('#keytest');
    el.innerHTML = '<h2>فاحص أزرار الريموت</h2><div class="hint">اضغط أي زر في الريموت وشوف وش يرسل. الأزرار هنا ما تحرّك العرض. للخروج: <kbd>Esc</kbd> أو <kbd>D</kbd>.</div>' +
      '<div class="last">' + esc(ktLog.length ? ktLog[0][0] : '…') + '</div><div class="act">' + esc(ktLog.length ? ktLog[0][2] : '') + '</div>' +
      '<table><tr><th>key</th><th>code / button</th><th>الوظيفة</th></tr>' + ktLog.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td style="direction:rtl;text-align:right">' + esc(r[2]) + '</td></tr>'; }).join('') + '</table>';
  }

  /* ---------- الأزرار ---------- */
  function fullscreen() {
    var d = document;
    if (d.fullscreenElement) d.exitFullscreen && d.exitFullscreen();
    else d.documentElement.requestFullscreen && d.documentElement.requestFullscreen().catch(function () {});
  }
  var presenterWin = null;
  function openPresenter() {
    presenterWin = window.open('presenter.html', 'deck-presenter', 'width=1440,height=900');
  }
  function markStarted() {
    if (!startedAt) { startedAt = Date.now(); store.sset('deck-started', String(startedAt)); }
  }

  // ترجع true لو الضغطة استُخدمت
  function handleKey(e) {
    var k = e.key;
    if (e.ctrlKey || e.altKey || e.metaKey) return false;
    if (ui.panel === 'keytest') {
      if (k === 'Escape' || k === 'd' || k === 'D') { ui.close(); return true; }
      keytest(k === ' ' ? 'Space' : k, e.code + ' · keyCode ' + e.keyCode, keyAction(e));
      return true;
    }
    if (k === 'F5' || k === 'f' || k === 'F') { fullscreen(); return true; }
    // شاشة سوداء/بيضاء: أول ضغطة بعدها ترجّع الصورة بس
    if (ui.blank) { if (!/^(Shift|Control|Alt|Meta)$/.test(k)) ui.setBlank(null); return true; }
    if (k === 'b' || k === 'B' || k === '.') { ui.setBlank('black'); return true; }
    if (k === 'w' || k === 'W' || k === ',') { ui.setBlank('white'); return true; }

    if (ui.panel === 'overview') {
      var cols = Math.max(1, Math.floor(($('#overview').clientWidth - 128) / 270));
      if (k === 'Escape' || /^[gGoO]$/.test(k)) { ui.close(); return true; }
      if (k === 'ArrowLeft') ovSel = clampI(ovSel + 1);      // RTL: اليسار = التالي
      else if (k === 'ArrowRight') ovSel = clampI(ovSel - 1);
      else if (k === 'ArrowDown') ovSel = clampI(ovSel + cols);
      else if (k === 'ArrowUp') ovSel = clampI(ovSel - cols);
      else if (k === 'Enter' || k === ' ') { ui.close(); go(ovSel); markStarted(); return true; }
      else return true;
      markOverview();
      var c = document.querySelector('#overview .card[data-i="' + ovSel + '"]'); if (c) c.scrollIntoView({ block: 'nearest' });
      return true;
    }
    if (ui.panel && (k === 'Escape' || ((k === 'h' || k === 'H' || k === '?') && ui.panel === 'help'))) { ui.close(); return true; }

    if (/^[0-9]$/.test(k)) { ui.type((ui.typed + k).slice(-3)); return true; }
    if (ui.typed) {
      if (k === 'Enter') {
        var s = Deck.scenes[Math.min(Deck.scenes.length - 1, parseInt(ui.typed, 10))];
        ui.type(''); if (s) { go(s.first); markStarted(); } return true;
      }
      if (k === 'Backspace') { ui.type(ui.typed.slice(0, -1)); return true; }
      if (k === 'Escape') { ui.type(''); return true; }
    }
    if (/^(ArrowRight|ArrowDown|PageDown|n|N|Enter| )$/.test(k) || e.code === 'Space') { ui.close(); markStarted(); go(Deck.cur + 1); return true; }
    if (/^(ArrowLeft|ArrowUp|PageUp|Backspace)$/.test(k)) { ui.close(); markStarted(); go(Deck.cur - 1); return true; }
    if (k === 'Home') { go(0); return true; }
    if (k === 'End') { go(n() - 1); return true; }
    if (k === 'p' || k === 'P') { openPresenter(); return true; }
    if (/^[gGoO]$/.test(k)) { ui.open('overview'); return true; }
    if (k === 'h' || k === 'H' || k === '?') { ui.open('help'); return true; }
    if (k === 'd' || k === 'D') { ktLog = []; ui.open('keytest'); keytest(null); return true; }
    if (k === 'l' || k === 'L') { var on = !$('#progress').classList.contains('on'); $('#progress').classList.toggle('on', on); store.set('deck-progress', on ? '1' : ''); return true; }
    if (k === 'Escape') { ui.close(); return true; }
    return false;
  }

  function bindInput() {
    addEventListener('keydown', function (e) { if (handleKey(e)) e.preventDefault(); });
    addEventListener('contextmenu', function (e) { e.preventDefault(); });
    addEventListener('mousedown', function (e) {
      if (ui.panel === 'keytest') { keytest('Mouse ' + e.button, 'button ' + e.button, e.button === 0 ? 'التالي' : e.button === 2 ? 'السابق' : '—'); e.preventDefault(); return; }
      if (ui.blank) { ui.setBlank(null); return; }
      if (ui.panel === 'overview') {
        var c = e.target.closest && e.target.closest('.card');
        if (c && e.button === 0) { ui.close(); go(+c.dataset.i); markStarted(); }
        return;
      }
      if (ui.panel) { ui.close(); return; }
      if (e.button === 0) { markStarted(); go(Deck.cur + 1); }
      else if (e.button === 2) { markStarted(); go(Deck.cur - 1); }
    });
    // اللمس (جوال/تابلت): سحب لليسار = التالي، لليمين = السابق. الضغطة العادية = التالي (عن طريق mousedown)
    var tx = null, ty = null;
    addEventListener('touchstart', function (e) { var t = e.changedTouches[0]; tx = t.clientX; ty = t.clientY; }, { passive: true });
    addEventListener('touchend', function (e) {
      if (tx === null) return;
      var t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty; tx = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
      if (ui.blank) { ui.setBlank(null); return; }
      if (ui.panel) return;
      markStarted(); go(Deck.cur + (dx < 0 ? 1 : -1));
    }, { passive: true });
    // إخفاء الماوس بعد ثانيتين بدون حركة
    var hideT = null;
    addEventListener('mousemove', function () {
      document.body.classList.remove('hide-cursor');
      clearTimeout(hideT); hideT = setTimeout(function () { document.body.classList.add('hide-cursor'); }, 2000);
    });
    addEventListener('hashchange', function () { var i = Deck.byName(decodeURIComponent(location.hash.slice(1))); if (i >= 0 && i !== Deck.cur) go(i); });
  }

  /* ---------- شاشة المقدّم: postMessage (يشتغل على file://) ---------- */
  var peers = [];
  function send() {
    if (MODE !== 'main') return;
    var msg = { deck: 1, type: 'state', cur: Deck.cur, blank: ui.blank, startedAt: startedAt, beats: Deck.list() };
    peers = peers.filter(function (p) { try { p.postMessage(msg, '*'); return !p.closed; } catch (e) { return false; } });
  }
  function bindMessages() {
    addEventListener('message', function (ev) {
      var m = ev.data; if (!m || m.deck !== 1) return;
      if (MODE === 'main') {
        if (m.type === 'hello') { if (peers.indexOf(ev.source) < 0) peers.push(ev.source); send(); }
        else if (m.type === 'cmd') {
          if (m.cmd === 'next') { markStarted(); ui.blank ? ui.setBlank(null) : go(Deck.cur + 1); }
          else if (m.cmd === 'prev') { markStarted(); ui.blank ? ui.setBlank(null) : go(Deck.cur - 1); }
          else if (m.cmd === 'black') ui.setBlank(ui.blank ? null : 'black');
          else if (m.cmd === 'goto') { markStarted(); go(m.i); }
          else if (m.cmd === 'resetTimer') { startedAt = null; store.sset('deck-started', ''); send(); }
        } else if (m.type === 'key') {
          handleKey({ key: m.key, code: m.code || '', keyCode: 0 });
        }
      } else {
        // مرآة / معاينة
        if (m.type === 'goto') go(m.i, { instant: m.instant || MODE === 'preview' });
        else if (m.type === 'blank' && MODE === 'mirror') {
          $('#blank-black').classList.toggle('blank-on', m.v === 'black');
          $('#blank-white').classList.toggle('blank-on', m.v === 'white');
        }
      }
    });
  }

  /* ---------- التشغيل ---------- */
  function timeout(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function waitFonts() {
    if (!document.fonts) return Promise.resolve();
    var loads = [300, 400, 600, 700].map(function (w) { return document.fonts.load(w + ' 40px "Plex Arabic"', 'سلامة Test 0123'); });
    return Promise.race([Promise.all(loads).catch(function () {}), timeout(5000)]);
  }
  function waitImages() {
    var imgs = Array.prototype.slice.call(document.querySelectorAll('#scenes img'));
    var all = Promise.all(imgs.map(function (im) {
      if (im.complete) return true;
      return new Promise(function (r) { im.addEventListener('load', r); im.addEventListener('error', r); });
    }));
    return Promise.race([all, timeout(8000)]);
  }

  Deck.ready = new Promise(function (resolve) {
    function boot() {
      Promise.all([waitFonts(), waitImages()]).then(function () {
        try {
          Particles.init();
          makeGrain();
          build();
        } catch (err) { console.error(err); $('#loader').innerHTML = '<div style="color:#f66;font-size:20px;padding:40px;direction:ltr">' + esc(err.stack || err) + '</div>'; return; }
        fit(); addEventListener('resize', fit);
        buildHelp();
        if (MODE === 'main') {
          bindInput();
          if (store.get('deck-progress')) $('#progress').classList.add('on');
        }
        bindMessages();
        // ارجع لنفس النقرة بعد التحديث
        var i = (MODE === 'main' || MODE === 'check') ? Deck.byName(decodeURIComponent(location.hash.slice(1))) : -1;
        Deck.cur = 0; seekBeat(0);
        if (i > 0) go(i, { instant: true });
        changed(); ui.page();
        requestAnimationFrame(loop);
        $('#loader').classList.add('done');
        if (EMBED && window.parent !== window) window.parent.postMessage({ deck: 1, type: 'ready', mode: MODE }, '*');
        resolve(true);
      });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  });
})();

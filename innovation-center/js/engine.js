/* =========================================================
   engine.js — المحرك: المسرح، الخط الزمني، التنقل، الأدوات
   ---------------------------------------------------------
   «النقرة» (beat) = نقطة توقف مسماة.  «الشريحة» (scene) = نقرة أو أكثر.
   العرض كله خط زمني GSAP واحد متوقف (Deck.tl).

   التأليف (js/deck.js):
     Deck.start(function (B) {
       B.set(el, {...});                        // حالات البداية — مقدما
       B.scene('عنوان', { root: '#s2' });       // root يظهر مع الشريحة ويختفي بعدها
       B.beat('اسم-النقرة');                    // الملاحظات والوقت من CONTENT.beats
       B.t().to(el, {...}, 0.3);                // خط زمني النقرة يبدأ من 0
     });

   قواعد التطابق (التقدم = الرجوع = القفز):
     • كل حالة بداية بـ B.set قبل الخط الزمني.
     • على الخط الزمني .to() و .set() فقط.
     • أي رسم برمجي يتحرك بكائن حالة + Deck.watch(obj, fn).
     • الشريحة تخفي عناصرها لما تنتهي (root يسويها تلقائيا).
   ========================================================= */
(function () {
  'use strict';
  var W = 1920, H = 1080, MIN_BEAT = 0.05, GAP = 0.02; // GAP: فراغ بين النقرات عشان .set عند بداية نقرة ما يقع على نقطة توقف السابقة
  var qs = new URLSearchParams(location.search);
  var MODE = qs.get('mode') || 'main'; // main | mirror | preview | check
  var EMBED = MODE !== 'main';
  var COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  var LITE = qs.has('lite') || COARSE || MODE === 'mirror' || MODE === 'preview';
  var root = document.documentElement;
  if (EMBED) root.classList.add('embed');
  if (LITE) root.classList.add('lite');

  var Deck = window.Deck = { W: W, H: H, MODE: MODE, LITE: LITE, beats: [], scenes: [], tl: null, cur: 0, ready: null };
  var C = window.CONTENT || { text: {}, beats: {} };
  var $ = function (s, r) { return typeof s === 'string' ? (r || document).querySelector(s) : s; };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    sget: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    sset: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- النصوص من content.js ---------- */
  function fillText() {
    document.querySelectorAll('[data-t]').forEach(function (el) {
      var k = el.getAttribute('data-t');
      if (C.text[k] === undefined) { console.error('نص ناقص في content.js: ' + k); return; }
      // {{كلمات}} تظهر بالذهبي
      el.innerHTML = esc(C.text[k]).replace(/\{\{(.+?)\}\}/g, '<span class="hl">$1</span>');
    });
  }
  // الشعار: صورة أصلية بارتفاع ثابت والعرض حسب نسبتها؛ أو مكان محجوز لين يتوفر الملف
  function setupLogo() {
    document.querySelectorAll('.logo').forEach(function (box) {
      if (C.logo) {
        var im = document.createElement('img');
        im.src = C.logo; im.alt = 'شعار الهيئة العليا للأمن الصناعي'; im.draggable = false;
        box.appendChild(im); box.classList.add('has-img');
      } else {
        box.innerHTML = '<span>شعار الهيئة</span>';
      }
    });
  }

  /* ---------- المراقبون ---------- */
  var watchers = [];
  function sig(o) { var s = ''; for (var k in o) if (k !== '_gsap' && Object.prototype.hasOwnProperty.call(o, k)) s += k + ':' + o[k] + ';'; return s; }
  Deck.watch = function (obj, fn) { watchers.push({ o: obj, fn: fn, s: null }); };
  function runWatchers(force) {
    for (var i = 0; i < watchers.length; i++) { var w = watchers[i], s = sig(w.o); if (force || s !== w.s) { w.s = s; w.fn(w.o); } }
  }
  Deck.json = function (o) { return JSON.stringify(o, function (k, v) { return k === '_gsap' ? undefined : v; }); };

  /* ---------- أدوات صغيرة ---------- */
  // يلف كل كلمة في <span class="w"> — كلمات فقط، لا حروف (عشان ما ينكسر اتصال الحروف العربية)
  Deck.words = function (el) {
    el = $(el);
    if (!el.dataset.split) {
      (function walk(node) {
        Array.prototype.slice.call(node.childNodes).forEach(function (n) {
          if (n.nodeType === 3) {
            var frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach(function (p) {
              if (!p) return;
              if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(p));
              else { var s = document.createElement('span'); s.className = 'w'; s.textContent = p; frag.appendChild(s); }
            });
            n.parentNode.replaceChild(frag, n);
          } else if (n.nodeType === 1 && !n.classList.contains('w')) walk(n);
        });
      })(el);
      el.dataset.split = '1';
    }
    return Array.prototype.slice.call(el.querySelectorAll('.w'));
  };
  // مسار SVG يرسم نفسه بخط متصل: بعدها حرك strokeDashoffset إلى 0
  Deck.drawable = function (path) {
    var list = typeof path === 'string' ? document.querySelectorAll(path) : [path];
    Array.prototype.forEach.call(list, function (p) {
      var L = Math.ceil(p.getTotalLength()) + 2;
      gsap.set(p, { strokeDasharray: L + ' ' + L, strokeDashoffset: L });
    });
  };

  /* ---------- البناء ---------- */
  var buildFn = null;
  Deck.start = function (fn) { buildFn = fn; };

  function build() {
    var tl = gsap.timeline({ paused: true });
    Deck.tl = tl;
    var beatTl = null, scene = null, enter = null, names = {};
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
      set: function (t, v) { return gsap.set(t, v); },
      watch: Deck.watch, words: Deck.words, drawable: Deck.drawable,
      scene: function (title, opt) {
        closeBeat(); opt = opt || {};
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
        var info = C.beats[name] || {};
        if (!C.beats[name]) console.error('ملاحظات ناقصة في content.js للنقرة: ' + name);
        beatTl = gsap.timeline();
        Deck.beats.push({ index: Deck.beats.length, name: name, notes: notes || info.notes || '', time: info.time || 0, scene: scene.index });
        scene.last = Deck.beats.length - 1;
        if (enter) {
          if (enter.prev && enter.prev.root) beatTl.to(enter.prev.root, { autoAlpha: 0, duration: 0.5, ease: 'power2.in' }, 0);
          if (enter.next.root) beatTl.to(enter.next.root, { autoAlpha: 1, duration: 0.01 }, 0);
          enter = null;
        }
      },
      t: function () { if (!beatTl) throw new Error('B.t قبل B.beat'); return beatTl; }
    };
    buildFn(B);
    closeBeat();
    if (!Deck.beats.length) throw new Error('ما فيه ولا نقرة');
    // ارسم مرة عند لحظة صغيرة بعد الصفر وارجع للصفر — عشان .set عند الصفر يطلع نفس الشي أول مرة وبعد الرجوع
    tl.seek(0.001, true); tl.seek(0, true);
  }

  /* ---------- التنقل ---------- */
  var tw = null, flashTw = null;
  function n() { return Deck.beats.length; }
  function clampI(i) { return Math.max(0, Math.min(n() - 1, i)); }
  function finish() { if (tw) { var t = tw; tw = null; t.progress(1); t.kill(); runWatchers(); } }
  function seekBeat(i) { Deck.tl.seek(Deck.beats[i].stop, true); runWatchers(); }

  function go(i, opt) {
    opt = opt || {};
    i = clampI(i);
    finish(); // ضغطة أثناء حركة: أكمل الانتقال الجاري فورا ثم استجب
    if (i === Deck.cur && !opt.force) return;
    var d = i - Deck.cur, from = Deck.cur;
    Deck.cur = i;
    var far = Math.abs(d) > 1;
    if (opt.instant || MODE === 'check' || MODE === 'preview') {
      seekBeat(i);
    } else if (!far) {
      tw = Deck.tl.tweenFromTo(Deck.beats[from].stop, Deck.beats[i].stop, { ease: 'none', onComplete: function () { tw = null; } });
      if (d < 0) tw.timeScale(LITE ? 3 : 2); // الرجوع أسرع
      else if (LITE) tw.timeScale(1.4);
    } else {
      // قفز: قطع سريع خلف ومضة سوداء
      if (flashTw) flashTw.kill();
      var f = $('#flash');
      gsap.set(f, { opacity: 1 });
      seekBeat(i);
      flashTw = gsap.to(f, { opacity: 0, duration: 0.4, delay: 0.06, ease: 'power1.out' });
    }
    changed();
  }
  Deck.goto = go;
  Deck.next = function () { go(Deck.cur + 1); };
  Deck.prev = function () { go(Deck.cur - 1); };
  Deck.finish = finish;
  Deck.step = function (p) { if (tw) { tw.progress(p); runWatchers(); } };
  Deck.seekTime = function (t) { finish(); Deck.tl.seek(t, true); runWatchers(); };
  Deck.list = function () {
    return Deck.beats.map(function (b) {
      var s = Deck.scenes[b.scene];
      return { i: b.index, name: b.name, notes: b.notes, time: b.time, scene: b.scene, slide: b.scene + 1, sceneTitle: s.title, start: b.start, stop: b.stop, firstOfScene: s.first === b.index, nth: b.index - s.first + 1, count: s.last - s.first + 1 };
    });
  };
  Deck.byName = function (name) { for (var i = 0; i < n(); i++) if (Deck.beats[i].name === name) return i; return -1; };
  Deck.settle = function () {
    runWatchers(true);
    return new Promise(function (res) { requestAnimationFrame(function () { requestAnimationFrame(function () { res(true); }); }); });
  };
  Deck.state = function () {
    var out = {};
    document.querySelectorAll('#world [style], #world [id]').forEach(function (el, k) {
      var key = el.id || (el.tagName + ':' + k);
      out[key] = (el.getAttribute('style') || '') + (el.dataset.watch ? '|' + el.textContent : '');
    });
    return out;
  };

  var startedAt = parseFloat(store.sget('deck-started')) || null;
  function changed() {
    if (MODE !== 'main') return;
    try { history.replaceState(null, '', '#' + encodeURIComponent(Deck.beats[Deck.cur].name)); } catch (e) {}
    ui.page(); send();
  }

  function loop() { runWatchers(); requestAnimationFrame(loop); }

  /* ---------- المسرح ---------- */
  function fit() {
    var s = Math.min(innerWidth / W, innerHeight / H);
    $('#stage').style.transform = 'translate(' + (-W * s / 2) + 'px,' + (-H * s / 2) + 'px) scale(' + s + ')';
  }

  /* ---------- الواجهة ---------- */
  var ui = {
    blank: null, panel: null, typed: '',
    page: function () {
      var b = Deck.beats[Deck.cur];
      $('#pageno').textContent = (b.scene + 1) + ' / ' + Deck.scenes.length;
      $('#progress-fill').style.transform = 'scaleX(' + (n() > 1 ? Deck.cur / (n() - 1) : 0) + ')';
      if (ui.panel === 'overview') markOverview();
    },
    setBlank: function (k) {
      ui.blank = k;
      $('#blank-black').classList.toggle('blank-on', k === 'black');
      $('#blank-white').classList.toggle('blank-on', k === 'white');
      send();
    },
    open: function (name) { ui.close(); ui.panel = name; $('#' + name).classList.add('open'); if (name === 'overview') buildOverview(); },
    close: function () { if (!ui.panel) return; $('#' + ui.panel).classList.remove('open'); ui.panel = null; },
    type: function (s) { ui.typed = s; var el = $('#typed'); el.textContent = s ? 'الشريحة ' + s : ''; el.classList.toggle('on', !!s); }
  };
  Deck.ui = ui;

  function buildHelp() {
    var rows = [
      ['التالي', '<kbd>→</kbd><kbd>↓</kbd><kbd>PageDown</kbd><kbd>Space</kbd><kbd>Enter</kbd><kbd>N</kbd> أو زر الماوس الأيسر'],
      ['السابق', '<kbd>←</kbd><kbd>↑</kbd><kbd>PageUp</kbd><kbd>Backspace</kbd> أو زر الماوس الأيمن'],
      ['الأول / الأخير', '<kbd>Home</kbd> / <kbd>End</kbd>'],
      ['القفز لشريحة', 'رقم من <kbd>1</kbd> إلى <kbd>' + Deck.scenes.length + '</kbd> ثم <kbd>Enter</kbd>'],
      ['ملء الشاشة', '<kbd>F</kbd> أو <kbd>F5</kbd>'],
      ['شاشة سوداء / بيضاء', '<kbd>B</kbd> / <kbd>W</kbd> — أول ضغطة بعدها تستعيد العرض فقط'],
      ['شاشة المقدم', '<kbd>P</kbd>'],
      ['النظرة العامة', '<kbd>G</kbd> أو <kbd>O</kbd> — الأسهم للاختيار و <kbd>Enter</kbd> للانتقال'],
      ['خط التقدم', '<kbd>L</kbd>'],
      ['فحص أزرار الريموت', '<kbd>D</kbd>'],
      ['المساعدة', '<kbd>H</kbd> أو <kbd>?</kbd>'],
      ['إغلاق', '<kbd>Esc</kbd>'],
      ['أجهزة ضعيفة', '<kbd>index.html?lite</kbd> — مؤثرات أخف بنفس المحتوى']
    ];
    $('#help').innerHTML = '<h2>أزرار العرض</h2><table>' + rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</table>';
  }

  var ovSel = 0;
  function buildOverview() {
    var thumbs = window.DECK_THUMBS || {}, html = '<h2>النظرة العامة</h2><div class="hint">اضغط على أي نقرة للانتقال إليها.</div>';
    Deck.scenes.forEach(function (s) {
      html += '<div class="sc"><div class="sc-title"><b>' + (s.index + 1) + '</b>' + esc(s.title) + '</div><div class="row">';
      for (var i = s.first; i <= s.last; i++) {
        var b = Deck.beats[i], th = thumbs[b.name];
        html += '<div class="card" data-i="' + i + '"><div class="th"' + (th ? ' style="background-image:url(\'' + th + '\')"' : '') + '>' + (th ? '' : esc(b.name)) + '</div>' +
          '<div class="lb"><span>' + esc(b.name) + '</span><span>' + (s.index + 1) + '.' + (i - s.first + 1) + '</span></div></div>';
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

  /* ---------- فحص أزرار الريموت ---------- */
  var ktLog = [];
  function keyAction(e) {
    var k = e.key, c = e.code;
    if (/^(ArrowRight|ArrowDown|PageDown| |n|N|Enter)$/.test(k) || c === 'Space') return 'التالي';
    if (/^(ArrowLeft|ArrowUp|PageUp|Backspace)$/.test(k)) return 'السابق';
    if (k === 'b' || k === 'B' || k === '.') return 'شاشة سوداء';
    if (k === 'w' || k === 'W' || k === ',') return 'شاشة بيضاء';
    if (k === 'F5' || k === 'f' || k === 'F') return 'ملء الشاشة';
    if (k === 'Escape') return 'إغلاق';
    if (k === 'Home') return 'الأول';
    if (k === 'End') return 'الأخير';
    if (/^[0-9]$/.test(k)) return 'رقم شريحة';
    if (k === 'p' || k === 'P') return 'شاشة المقدم';
    if (/^[gGoO]$/.test(k)) return 'النظرة العامة';
    return '— بدون وظيفة —';
  }
  function keytest(label, detail, action) {
    if (label !== null) { ktLog.unshift([label, detail, action]); ktLog = ktLog.slice(0, 14); }
    $('#keytest').innerHTML = '<h2>فحص أزرار الريموت</h2><div class="hint">اضغط أي زر في الريموت وشاهد ما يرسله. الأزرار هنا لا تحرك العرض. للخروج: <kbd>Esc</kbd> أو <kbd>D</kbd>.</div>' +
      '<div class="last">' + esc(ktLog.length ? ktLog[0][0] : '…') + '</div><div class="act">' + esc(ktLog.length ? ktLog[0][2] : '') + '</div>' +
      '<table><tr><th>key</th><th>code / button</th><th>الوظيفة</th></tr>' + ktLog.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td class="ar">' + esc(r[2]) + '</td></tr>'; }).join('') + '</table>';
  }

  /* ---------- الأزرار ---------- */
  function fullscreen() {
    var d = document;
    if (d.fullscreenElement) { if (d.exitFullscreen) d.exitFullscreen(); }
    else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(function () {});
  }
  function markStarted() { if (!startedAt) { startedAt = Date.now(); store.sset('deck-started', String(startedAt)); } }
  function forward() { markStarted(); go(Deck.cur + 1); }
  function back() { go(Deck.cur - 1); }

  function handleKey(e) {
    var k = e.key;
    if (e.ctrlKey || e.altKey || e.metaKey) return false;
    if (ui.panel === 'keytest') {
      if (k === 'Escape' || k === 'd' || k === 'D') { ui.close(); return true; }
      keytest(k === ' ' ? 'Space' : k, (e.code || '') + ' · keyCode ' + (e.keyCode || 0), keyAction(e));
      return true;
    }
    if (k === 'F5' || k === 'f' || k === 'F') { fullscreen(); return true; }
    if (ui.blank) { if (!/^(Shift|Control|Alt|Meta)$/.test(k)) ui.setBlank(null); return true; } // أول ضغطة تستعيد العرض فقط
    if (k === 'b' || k === 'B' || k === '.') { ui.setBlank('black'); return true; }
    if (k === 'w' || k === 'W' || k === ',') { ui.setBlank('white'); return true; }

    if (ui.panel === 'overview') {
      var cols = Math.max(1, Math.floor(($('#overview').clientWidth - 128) / 270));
      if (k === 'Escape' || /^[gGoO]$/.test(k)) { ui.close(); return true; }
      if (k === 'ArrowLeft') ovSel = clampI(ovSel + 1);
      else if (k === 'ArrowRight') ovSel = clampI(ovSel - 1);
      else if (k === 'ArrowDown') ovSel = clampI(ovSel + cols);
      else if (k === 'ArrowUp') ovSel = clampI(ovSel - cols);
      else if (k === 'Enter' || k === ' ') { ui.close(); markStarted(); go(ovSel); return true; }
      else return true;
      markOverview();
      var c = document.querySelector('#overview .card[data-i="' + ovSel + '"]'); if (c) c.scrollIntoView({ block: 'nearest' });
      return true;
    }
    if (ui.panel && (k === 'Escape' || ((k === 'h' || k === 'H' || k === '?') && ui.panel === 'help'))) { ui.close(); return true; }

    if (/^[0-9]$/.test(k)) { ui.type((ui.typed + k).slice(-2)); return true; }
    if (ui.typed) {
      if (k === 'Enter') {
        var num = parseInt(ui.typed, 10), s = Deck.scenes[num - 1];
        ui.type(''); if (s) { markStarted(); go(s.first); } return true;
      }
      if (k === 'Backspace') { ui.type(ui.typed.slice(0, -1)); return true; }
      if (k === 'Escape') { ui.type(''); return true; }
    }
    if (/^(ArrowRight|ArrowDown|PageDown|n|N|Enter| )$/.test(k) || e.code === 'Space') { ui.close(); forward(); return true; }
    if (/^(ArrowLeft|ArrowUp|PageUp|Backspace)$/.test(k)) { ui.close(); back(); return true; }
    if (k === 'Home') { go(0); return true; }
    if (k === 'End') { go(n() - 1); return true; }
    if (k === 'p' || k === 'P') { window.open('presenter.html', 'deck-presenter', 'width=1440,height=900'); return true; }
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
        if (c && e.button === 0) { ui.close(); markStarted(); go(+c.dataset.i); }
        return;
      }
      if (ui.panel) { ui.close(); return; }
      if (e.button === 0) forward(); else if (e.button === 2) back();
    });
    // لمس: سحب لليسار = التالي، لليمين = السابق
    var tx = null, ty = null;
    addEventListener('touchstart', function (e) { var t = e.changedTouches[0]; tx = t.clientX; ty = t.clientY; }, { passive: true });
    addEventListener('touchend', function (e) {
      if (tx === null) return;
      var t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty; tx = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
      if (ui.blank) { ui.setBlank(null); return; }
      if (ui.panel) return;
      if (dx < 0) forward(); else back();
    }, { passive: true });
    // إخفاء المؤشر بعد ثانيتين بدون حركة
    var hideT = null;
    addEventListener('mousemove', function () {
      document.body.classList.remove('hide-cursor');
      clearTimeout(hideT); hideT = setTimeout(function () { document.body.classList.add('hide-cursor'); }, 2000);
    });
    addEventListener('hashchange', function () { var i = Deck.byName(decodeURIComponent(location.hash.slice(1))); if (i >= 0 && i !== Deck.cur) go(i); });
  }

  /* ---------- شاشة المقدم (postMessage — يعمل على file://) ---------- */
  var peers = [];
  function send() {
    if (MODE !== 'main') return;
    var msg = { deck: 1, type: 'state', cur: Deck.cur, blank: ui.blank, startedAt: startedAt, beats: Deck.list(), slides: Deck.scenes.length };
    peers = peers.filter(function (p) { try { p.postMessage(msg, '*'); return !p.closed; } catch (e) { return false; } });
  }
  function bindMessages() {
    addEventListener('message', function (ev) {
      var m = ev.data; if (!m || m.deck !== 1) return;
      if (MODE === 'main') {
        if (m.type === 'hello') { if (peers.indexOf(ev.source) < 0) peers.push(ev.source); send(); }
        else if (m.type === 'cmd') {
          if (m.cmd === 'next') { ui.blank ? ui.setBlank(null) : forward(); }
          else if (m.cmd === 'prev') { ui.blank ? ui.setBlank(null) : back(); }
          else if (m.cmd === 'black') ui.setBlank(ui.blank ? null : 'black');
          else if (m.cmd === 'goto') { markStarted(); go(m.i); }
          else if (m.cmd === 'resetTimer') { startedAt = null; store.sset('deck-started', ''); send(); }
        } else if (m.type === 'key') handleKey({ key: m.key, code: m.code || '', keyCode: 0 });
      } else {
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
    var loads = [300, 400, 600, 700].map(function (w) { return document.fonts.load(w + ' 40px "Plex Arabic"', 'مبادرة Test 0123'); });
    return Promise.race([Promise.all(loads).catch(function () {}), timeout(5000)]);
  }
  // صورة الخلفية الحقيقية (اختيارية): خام تصبغ هنا، أو معالجة مسبقا بأداة tint.py
  var bgReady = Promise.resolve();
  function setupBackground() {
    var b = C.background || {}, bg = $('#bg');
    if (!b.src || !bg) return;
    bg.classList.add(b.tinted ? 'tinted' : 'raw');
    $('#bg-photo').style.backgroundImage = 'url("' + b.src + '")';
    bgReady = new Promise(function (r) { var im = new Image(); im.onload = r; im.onerror = function () { console.error('تعذر تحميل صورة الخلفية: ' + b.src); r(); }; im.src = b.src; });
  }
  function waitImages() {
    var imgs = Array.prototype.slice.call(document.querySelectorAll('#world img'));
    return Promise.race([Promise.all(imgs.map(function (im) {
      if (im.complete) return true;
      return new Promise(function (r) { im.addEventListener('load', r); im.addEventListener('error', r); });
    }).concat([bgReady])), timeout(8000)]);
  }

  Deck.ready = new Promise(function (resolve) {
    function boot() {
      fillText(); setupLogo(); setupBackground();
      Promise.all([waitFonts(), waitImages()]).then(function () {
        try { build(); }
        catch (err) { console.error(err); $('#loader').innerHTML = '<div style="color:#f66;font-size:20px;padding:40px;direction:ltr">' + esc(err.stack || err) + '</div>'; return; }
        fit(); addEventListener('resize', fit);
        buildHelp();
        if (MODE === 'main') { bindInput(); if (store.get('deck-progress')) $('#progress').classList.add('on'); }
        bindMessages();
        var i = (MODE === 'main' || MODE === 'check') ? Deck.byName(decodeURIComponent(location.hash.slice(1))) : -1;
        Deck.cur = 0; seekBeat(0);
        if (i > 0) go(i, { instant: true });
        else if (MODE === 'main') { // أول فتح: الغلاف يدخل بحركته بدل ما يظهر جاهز
          Deck.tl.seek(0, true);
          tw = Deck.tl.tweenFromTo(0, Deck.beats[0].stop, { ease: 'none', onComplete: function () { tw = null; } });
        }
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

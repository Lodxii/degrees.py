/* =========================================================
   presenter.js — شاشة المقدّم
   تتواصل مع نافذة العرض (window.opener) بـ postMessage — يعمل على file://
   • تسلّم على العرض كل ثانيتين: لو حُدّث العرض، يرجع الاتصال تلقائياً.
   • لو حُدّثت شاشة المقدّم نفسها: window.opener يبقى، فيرجع الاتصال كذلك.
   ========================================================= */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var deck = window.opener, state = null, lastSeen = 0;
  var ready = { mirror: false, preview: false };
  var mirror = $('#mirror').contentWindow, preview = $('#preview').contentWindow;

  function post(m) { if (!deck || deck.closed) return; m.deck = 1; try { deck.postMessage(m, '*'); } catch (e) {} }
  function hello() { post({ type: 'hello' }); }
  if (!deck) $('#noopener').classList.add('on');
  hello(); setInterval(hello, 2000);

  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function planEnd(i) { var t = 0; for (var k = 0; k <= i; k++) t += state.beats[k].time || 0; return t; }

  setInterval(function () {
    var d = new Date();
    $('#clock').textContent = (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
    var el = (state && state.startedAt) ? (Date.now() - state.startedAt) / 1000 : 0;
    $('#timer').textContent = fmt(el);
    $('#timer').classList.toggle('late', !!(state && state.startedAt && el > planEnd(state.cur) + 30));
    var on = Date.now() - lastSeen < 5000;
    $('#status').classList.toggle('off', !on);
    $('#status').textContent = on ? 'متصل' : 'غير متصل';
  }, 250);

  function syncFrames() {
    if (!state) return;
    var n = state.beats.length, nx = state.cur + 1;
    if (ready.mirror) { mirror.postMessage({ deck: 1, type: 'goto', i: state.cur }, '*'); mirror.postMessage({ deck: 1, type: 'blank', v: state.blank }, '*'); }
    if (ready.preview && nx < n) preview.postMessage({ deck: 1, type: 'goto', i: nx, instant: true }, '*');
    $('#end').classList.toggle('on', nx >= n);
  }
  function renderNotes(text) {
    // [بين قوسين] = توجيه للمتحدث، يظهر بلون مختلف
    var box = $('#notes'); box.textContent = '';
    (text || '—').split(/(\[[^\]]*\])/).forEach(function (part) {
      if (!part) return;
      if (/^\[.*\]$/.test(part)) { var s = document.createElement('span'); s.className = 'cue'; s.textContent = part; box.appendChild(s); }
      else box.appendChild(document.createTextNode(part));
    });
    box.scrollTop = 0;
  }

  addEventListener('message', function (ev) {
    var m = ev.data; if (!m || m.deck !== 1) return;
    if (m.type === 'ready') {
      if (ev.source === mirror) ready.mirror = true;
      if (ev.source === preview) ready.preview = true;
      syncFrames(); return;
    }
    if (m.type !== 'state') return;
    if (!deck || deck.closed) deck = ev.source;
    lastSeen = Date.now();
    var changedBeat = !state || state.cur !== m.cur;
    state = m;
    var b = m.beats[m.cur], nb = m.beats[m.cur + 1];
    $('#pos').textContent = 'الشريحة ' + b.slide + ' من ' + m.slides + ' · النقرة ' + b.nth + ' من ' + b.count;
    $('#beat-name').textContent = b.sceneTitle;
    $('#next-name').textContent = nb ? (nb.slide !== b.slide ? 'الشريحة ' + nb.slide + ': ' + nb.sceneTitle : 'النقرة ' + nb.nth + ' من ' + nb.count) : '';
    $('#beat-time').textContent = '≈ ' + fmt(b.time);
    $('#plan').textContent = fmt(planEnd(m.cur));
    if (changedBeat) renderNotes(b.notes);
    // شريط الشرائح الأربع مع مدتها المخططة
    var per = {}; m.beats.forEach(function (x) { per[x.slide] = per[x.slide] || { t: 0, title: x.sceneTitle }; per[x.slide].t += x.time; });
    $('#slides').innerHTML = Object.keys(per).map(function (k) {
      return '<div class="' + (+k === b.slide ? 'cur' : '') + '"><b>' + k + '</b>' + per[k].title + ' · ' + Math.round(per[k].t / 60) + ' د</div>';
    }).join('');
    var bd = $('#badge');
    bd.classList.toggle('on', !!m.blank);
    bd.textContent = m.blank === 'white' ? 'الشاشة بيضاء' : 'الشاشة سوداء';
    bd.style.background = m.blank === 'white' ? '#fff' : '#ff6b6b';
    $('#noopener').classList.remove('on');
    syncFrames();
  });

  $('#b-next').onclick = function () { post({ type: 'cmd', cmd: 'next' }); };
  $('#b-prev').onclick = function () { post({ type: 'cmd', cmd: 'prev' }); };
  $('#b-black').onclick = function () { post({ type: 'cmd', cmd: 'black' }); };
  $('#b-reset').onclick = function () { post({ type: 'cmd', cmd: 'resetTimer' }); };

  // أزرار الريموت تعمل حتى لو كانت شاشة المقدّم هي النافذة المختارة
  // (أزرار اللوحات مثل G و H لا تُرسل، حتى لا تظهر للجمهور)
  var FWD = /^(ArrowRight|ArrowDown|PageDown|ArrowLeft|ArrowUp|PageUp|Backspace|Enter| |n|N|b|B|\.|w|W|,|Home|End|[0-9]|Escape)$/;
  addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'F5') { e.preventDefault(); return; }
    if (FWD.test(e.key) || e.code === 'Space') { e.preventDefault(); post({ type: 'key', key: e.key, code: e.code }); }
  });
  addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();

/* =========================================================
   presenter.js — شاشة المقدّم
   تتكلم مع نافذة العرض (window.opener) بـ postMessage — يشتغل على file://
   تسلّم على العرض كل ثانيتين، عشان يرجع الاتصال لو حدّثت العرض.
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

  function fmt(ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    s = s % 60;
    return (h ? h + ':' : '') + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  setInterval(function () {
    var d = new Date();
    $('#clock').textContent = (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
    $('#timer').textContent = state && state.startedAt ? fmt(Date.now() - state.startedAt) : '00:00';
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
    state = m;
    var b = m.beats[m.cur], nb = m.beats[m.cur + 1];
    $('#pos').textContent = 'صفحة ' + b.scene + ' · نقرة ' + (m.cur + 1) + ' / ' + m.beats.length;
    $('#beat-name').textContent = b.name;
    $('#next-name').textContent = nb ? nb.name : '';
    $('#notes').textContent = b.notes || '—';
    var bd = $('#badge');
    bd.classList.toggle('on', !!m.blank);
    bd.textContent = m.blank === 'white' ? 'الشاشة بيضاء' : 'الشاشة سوداء';
    bd.style.background = m.blank === 'white' ? '#fff' : '#ff5a5a';
    $('#noopener').classList.remove('on');
    syncFrames();
  });

  $('#b-next').onclick = function () { post({ type: 'cmd', cmd: 'next' }); };
  $('#b-prev').onclick = function () { post({ type: 'cmd', cmd: 'prev' }); };
  $('#b-black').onclick = function () { post({ type: 'cmd', cmd: 'black' }); };
  $('#b-reset').onclick = function () { post({ type: 'cmd', cmd: 'resetTimer' }); };

  // أزرار الريموت تشتغل حتى لو شاشة المقدّم هي المختارة — تنرسل للعرض
  // (أزرار اللوحات مثل G و H ما تنرسل، عشان ما تطلع للجمهور)
  var FWD = /^(ArrowRight|ArrowDown|PageDown|ArrowLeft|ArrowUp|PageUp|Backspace|Enter| |n|N|b|B|\.|w|W|,|Home|End|[0-9]|Escape)$/;
  addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'F5') { e.preventDefault(); return; }
    if (FWD.test(e.key) || e.code === 'Space') { e.preventDefault(); post({ type: 'key', key: e.key, code: e.code }); }
  });
  addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();

/* =========================================================
   cdp.js — كروم مخفي عن طريق DevTools protocol
   Node 22 فقط (فيه WebSocket و fetch جاهزين) — بدون حزم npm.
   ========================================================= */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..', '..');

function findChrome() {
  const c = [];
  if (process.env.CHROME_PATH) c.push(process.env.CHROME_PATH);
  if (process.platform === 'darwin') {
    c.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else if (process.platform === 'win32') {
    const pf = [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env['LOCALAPPDATA']].filter(Boolean);
    pf.forEach(p => c.push(path.join(p, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(p, 'Microsoft', 'Edge', 'Application', 'msedge.exe')));
  } else {
    c.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium/chrome-linux/chrome', '/usr/bin/microsoft-edge');
  }
  for (const p of c) { try { if (fs.statSync(p).isFile()) return p; } catch (e) {} }
  throw new Error('ما لقيت كروم أو إيدج. حدّد المسار في CHROME_PATH');
}

async function launch() {
  if (typeof WebSocket === 'undefined') throw new Error('يحتاج Node 22 أو أحدث (WebSocket مدمج)');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-chrome-'));
  const args = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
    '--allow-file-access-from-files', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--force-color-profile=srgb', '--disable-component-update', '--disable-background-networking'];
  if (process.platform === 'linux' && process.getuid && process.getuid() === 0) args.push('--no-sandbox');
  args.push('about:blank');
  const proc = spawn(findChrome(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => {
    let buf = '';
    const t = setTimeout(() => rej(new Error('كروم ما اشتغل خلال 20 ثانية')), 20000);
    proc.stderr.on('data', d => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) { clearTimeout(t); res(m[1]); } });
    proc.on('exit', code => rej(new Error('كروم طلع (' + code + '): ' + buf.slice(-500))));
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map(), handlers = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else if (m.method) handlers.forEach(h => h(m));
  };
  function send(method, params, sessionId) {
    return new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params: params || {}, sessionId })); });
  }
  const browser = {
    send,
    async newPage(width, height, existingTargetId) {
      const targetId = existingTargetId || (await send('Target.createTarget', { url: 'about:blank' })).targetId;
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const s = (m, p) => send(m, p, sessionId);
      const listeners = {};
      handlers.push(m => { if (m.sessionId === sessionId && listeners[m.method]) listeners[m.method].forEach(f => f(m.params)); });
      const page = {
        send: s,
        on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); },
        errors: [],
        async goto(url) {
          const loaded = new Promise(r => page.on('Page.loadEventFired', r));
          await s('Page.navigate', { url });
          await loaded;
        },
        async eval(expr) {
          const r = await s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
          if (r.exceptionDetails) throw new Error('خطأ في الصفحة: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
          return r.result.value;
        },
        async shot(opt) {
          opt = opt || {};
          const r = await s('Page.captureScreenshot', { format: opt.format || 'png', quality: opt.quality, captureBeyondViewport: false });
          return Buffer.from(r.data, 'base64');
        },
        async size(w, h) { await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); }
      };
      await s('Page.enable'); await s('Runtime.enable'); await s('Log.enable');
      page.on('Runtime.consoleAPICalled', p => { if (p.type === 'error' || p.type === 'warning' || p.type === 'assert') page.errors.push('[console.' + p.type + '] ' + p.args.map(a => a.value !== undefined ? a.value : a.description).join(' ')); });
      page.on('Runtime.exceptionThrown', p => page.errors.push('[exception] ' + (p.exceptionDetails.exception && p.exceptionDetails.exception.description || p.exceptionDetails.text)));
      page.on('Log.entryAdded', p => { if (p.entry.level === 'error') page.errors.push('[log] ' + p.entry.text + (p.entry.url ? ' (' + p.entry.url + ')' : '')); });
      await page.size(width || 1920, height || 1080);
      return page;
    },
    async close() {
      try { await send('Browser.close'); } catch (e) {}
      try { proc.kill(); } catch (e) {}
      setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }, 500);
    }
  };
  return browser;
}

function deckUrl(query, hash) {
  return pathToFileURL(path.join(ROOT, 'index.html')).href + (query ? '?' + query : '') + (hash ? '#' + encodeURIComponent(hash) : '');
}

// فك PNG (8 بت، RGB/RGBA، بدون interlace — اللي يطلعه كروم)
function decodePNG(buf) {
  let p = 8, w, h, ct, idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]; if (data[8] !== 8 || data[12] !== 0) throw new Error('PNG غير مدعوم'); }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : (() => { throw new Error('PNG color type ' + ct); })();
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(w * h * bpp);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0, b = y ? out[dst - stride + x] : 0, c = (x >= bpp && y) ? out[dst - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += (pa <= pb && pa <= pc) ? a : pb <= pc ? b : c; }
      out[dst + x] = v & 255;
    }
  }
  return { w, h, bpp, data: out };
}

// فرق صورتين: نسبة البكسلات اللي تختلف بأكثر من tol
function diffPNG(a, b, tol) {
  tol = tol || 24;
  const A = decodePNG(a), Bm = decodePNG(b);
  if (A.w !== Bm.w || A.h !== Bm.h) return { ratio: 1, max: 255 };
  let bad = 0, max = 0;
  for (let i = 0, j = 0; i < A.data.length; i += A.bpp, j += Bm.bpp) {
    const d = Math.max(Math.abs(A.data[i] - Bm.data[j]), Math.abs(A.data[i + 1] - Bm.data[j + 1]), Math.abs(A.data[i + 2] - Bm.data[j + 2]));
    if (d > max) max = d;
    if (d > tol) bad++;
  }
  return { ratio: bad / (A.w * A.h), max };
}

module.exports = { launch, deckUrl, decodePNG, diffPNG, ROOT };

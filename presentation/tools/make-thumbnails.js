#!/usr/bin/env node
/* =========================================================
   make-thumbnails.js — يصوّر كل نقرة للنظرة العامة
   يحتاج Node 22 + كروم أو إيدج. بدون حزم npm.
   التشغيل: دبل كلك على make-thumbnails.command (ماك) أو make-thumbnails.bat (ويندوز)
            أو: node tools/make-thumbnails.js
   الناتج: assets/thumbs/*.jpg و assets/thumbs/thumbs.js (الصور مربوطة باسم النقرة)
   ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, deckUrl, ROOT } = require('./lib/cdp');

const DIR = path.join(ROOT, 'assets', 'thumbs');

function fileFor(name) {
  let h = 0; for (const ch of name) h = (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0;
  return (name.replace(/[^A-Za-z0-9-]+/g, '_').slice(0, 40) || 'beat') + '-' + h.toString(36) + '.jpg';
}

(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  const browser = await launch();
  try {
    const page = await browser.newPage(640, 360);
    await page.goto(deckUrl('mode=check'));
    await page.eval('Deck.ready');
    const list = await page.eval('Deck.list()');
    const map = {}, keep = new Set(['thumbs.js']);
    for (const b of list) {
      await page.eval('Deck.goto(' + b.i + ',{instant:true,force:true})');
      await page.eval('Deck.settle()');
      const f = fileFor(b.name);
      fs.writeFileSync(path.join(DIR, f), await page.shot({ format: 'jpeg', quality: 78 }));
      map[b.name] = 'assets/thumbs/' + f; keep.add(f);
      process.stdout.write('  ✓ ' + b.name + '\n');
    }
    for (const f of fs.readdirSync(DIR)) if (!keep.has(f)) fs.unlinkSync(path.join(DIR, f)); // حذف الصور القديمة
    fs.writeFileSync(path.join(DIR, 'thumbs.js'),
      '/* يُكتب تلقائياً بـ tools/make-thumbnails.js — لا تعدّله يدوياً */\nwindow.DECK_THUMBS = ' + JSON.stringify(map, null, 2) + ';\n');
    if (page.errors.length) { console.log('\nأخطاء الكونسول:'); page.errors.forEach(e => console.log('  ' + e)); }
    console.log('\nخلصت: ' + list.length + ' صورة في assets/thumbs');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); }
})();

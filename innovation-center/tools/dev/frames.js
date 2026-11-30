#!/usr/bin/env node
/* =========================================================
   frames.js — لقطات من نص الحركة (عشان تشوف الانتقال، مو بس آخره)
   التشغيل:
     node tools/dev/frames.js                 كل النقرات
     node tools/dev/frames.js test-2 test-3   نقرات معيّنة (بالاسم أو الرقم)
     --steps=0.15,0.35,0.6,1   نسب اللقطات داخل الانتقال
     --full                    بدقة 1920×1080 (الافتراضي 960×540)
   الناتج: tools/dev/out/frames/<رقم>-<اسم>-<نسبة>.jpg
   ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, deckUrl } = require('../lib/cdp');

const args = process.argv.slice(2);
const full = args.includes('--full');
const stepsArg = args.find(a => a.startsWith('--steps='));
const steps = stepsArg ? stepsArg.slice(8).split(',').map(Number) : [0.15, 0.35, 0.6, 1];
const want = args.filter(a => !a.startsWith('--'));
const OUT = path.join(__dirname, 'out', 'frames');

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const browser = await launch();
  try {
    const page = await browser.newPage(full ? 1920 : 960, full ? 1080 : 540);
    await page.goto(deckUrl('mode=check'));
    await page.eval('Deck.ready');
    const list = await page.eval('Deck.list()');
    const pick = want.length ? list.filter(b => want.includes(b.name) || want.includes(String(b.i))) : list;
    for (const b of pick) {
      const from = b.i > 0 ? list[b.i - 1].stop : 0;
      if (b.i > 0) await page.eval('Deck.goto(' + (b.i - 1) + ',{instant:true,force:true})');
      for (const s of steps) {
        await page.eval('Deck.seekTime(' + (from + (b.stop - from) * s) + ')');
        await page.eval('Deck.settle()');
        const img = await page.shot({ format: 'jpeg', quality: 82 });
        const f = String(b.i).padStart(3, '0') + '-' + b.name.replace(/[^\w-]+/g, '_') + '-' + String(Math.round(s * 100)).padStart(3, '0') + '.jpg';
        fs.writeFileSync(path.join(OUT, f), img);
      }
      console.log('  ✓ ' + b.name);
    }
    if (page.errors.length) { console.log('\nأخطاء الكونسول:'); page.errors.forEach(e => console.log('  ' + e)); }
    console.log('\nاللقطات في ' + path.relative(process.cwd(), OUT));
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); }
})();

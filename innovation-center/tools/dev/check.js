#!/usr/bin/env node
/* =========================================================
   check.js — يفحص إن كل نقرة تطلع نفس الصورة بكل الطرق:
     1) التقدّم للأمام (مع لقطات من نص الحركة)
     2) الرجوع للخلف
     3) القفز لها مباشرة (بترتيب عشوائي ثابت)
     4) فتح الصفحة من جديد على رابطها (#اسم-النقرة)
   ويطبع أخطاء الكونسول.
   التشغيل:  node tools/dev/check.js   [--quick = بدون الخطوة 4]
   الصور المختلفة تنحفظ في tools/dev/out/check/
   ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, deckUrl, diffPNG } = require('../lib/cdp');

const QUICK = process.argv.includes('--quick');
const W = 960, H = 540, RATIO_LIMIT = 0.0015;
const OUT = path.join(__dirname, 'out', 'check');

(async () => {
  const t0 = Date.now();
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const browser = await launch();
  let page = await browser.newPage(W, H);
  const allErrors = [];
  try {
    await page.goto(deckUrl('mode=check'));
    await page.eval('Deck.ready');
    const list = await page.eval('Deck.list()');
    const shot = async () => { await page.eval('Deck.settle()'); return page.shot(); };
    const state = () => page.eval('Deck.state()');

    console.log('\nالصفحات والنقرات (' + list.length + ' نقرة):');
    let lastScene = -1;
    list.forEach(b => {
      if (b.scene !== lastScene) { console.log('  [' + b.scene + '] ' + b.sceneTitle); lastScene = b.scene; }
      console.log('      ' + String(b.i).padStart(3) + '  ' + b.name + '   (' + b.start.toFixed(2) + 's → ' + b.stop.toFixed(2) + 's)');
    });

    // فحوص المحتوى: عدد الشرائح، التوقيت، الملاحظات
    const problems = [];
    const EXPECT = { slides: 4, total: 1200, perSlide: [240, 300, 420, 240] };
    const slides = [...new Set(list.map(b => b.scene))].length;
    if (slides !== EXPECT.slides) problems.push('عدد الشرائح ' + slides + ' والمطلوب ' + EXPECT.slides);
    const per = []; list.forEach(b => { per[b.scene] = (per[b.scene] || 0) + (b.time || 0); });
    const total = per.reduce((a, b) => a + b, 0);
    console.log('\nالتوقيت: ' + per.map((t, i) => 'الشريحة ' + (i + 1) + ' = ' + (t / 60) + ' د').join(' · ') + ' · المجموع ' + (total / 60) + ' دقيقة');
    if (total !== EXPECT.total) problems.push('مجموع التوقيت ' + total + ' ثانية والمطلوب ' + EXPECT.total);
    per.forEach((t, i) => { if (EXPECT.perSlide[i] !== undefined && t !== EXPECT.perSlide[i]) problems.push('الشريحة ' + (i + 1) + ': ' + t + ' ثانية والمطلوب ' + EXPECT.perSlide[i]); });
    list.forEach(b => { if (!b.notes || b.notes.length < 20) problems.push('ملاحظات ناقصة: ' + b.name); });
    // فحص الكتابة (القسمان 16 و 18 من التفضيلات): النص الظاهر والملاحظات
    const texts = await page.eval("[...document.querySelectorAll('#world [data-t]')].map(e => e.getAttribute('data-t') + '|' + e.textContent)");
    const all = texts.map(t => ['الشاشة', t]).concat(list.map(b => ['ملاحظات ' + b.name, b.notes]));
    const RULES = [
      [/[\u064B-\u0652\u0670]/, 'حركات على الحروف'],
      [/؛|;/, 'فاصلة منقوطة'],
      [/[≠→←=]/, 'رمز رياضي أو سهم في النص'],
      [/(^|\s)تمت? /, '«تم» الزائدة'],
      [/[٠-٩]/, 'أرقام هندية']
    ];
    all.forEach(([where, t]) => RULES.forEach(([re, msg]) => { if (re.test(t)) problems.push(where + ': ' + msg + ' — ' + t.slice(0, 60)); }));
    const ready = ['وفق الإجراءات المعتمدة', 'حسب الحاجة', 'ذات العلاقة'];
    ready.forEach(r => { const n = all.filter(([, t]) => t.includes(r)).length; if (n > 1) problems.push('عبارة جاهزة مكررة ' + n + ' مرات: ' + r); });

    // عند كل نقطة توقف: لا خط واصل نصف مرسوم أو متقطع
    const WIRE_CHECK = `(() => { const bad = []; document.querySelectorAll('#wires path.wire').forEach(p => {
        const g = p.parentNode, cs = getComputedStyle(g); if (+cs.opacity < 0.01) return;
        const L = p.getTotalLength(), off = parseFloat(getComputedStyle(p).strokeDashoffset) || 0;
        const arr = getComputedStyle(p).strokeDasharray.split(/[ ,]+/).map(parseFloat).filter(x => !isNaN(x));
        if (arr.length && Math.min(...arr) < L) bad.push(g.id + ': متقطع');
        else if (off > 0.5 && off < L - 0.5) bad.push(g.id + ': نصف مرسوم');
      }); return bad; })()`;

    const fwd = [], fwdState = [];
    // 1) للأمام
    fwd[0] = await shot(); fwdState[0] = await state();
    for (let i = 1; i < list.length; i++) {
      await page.eval('Deck.next()');
      for (const p of [0.25, 0.5, 0.75]) { await page.eval('Deck.step(' + p + ')'); await page.eval('Deck.settle()'); }
      await page.eval('Deck.finish()');
      fwd[i] = await shot(); fwdState[i] = await state();
      (await page.eval(WIRE_CHECK)).forEach(x => problems.push(list[i].name + ' — ' + x));
    }
    const results = list.map(() => []);
    const compare = async (i, label, img, st) => {
      const d = diffPNG(fwd[i], img);
      const ok = d.ratio <= RATIO_LIMIT;
      const stDiff = Object.keys(Object.assign({}, fwdState[i], st)).filter(k => fwdState[i][k] !== st[k]);
      results[i].push({ label, ok, ratio: d.ratio, stDiff });
      if (!ok) {
        fs.writeFileSync(path.join(OUT, i + '-' + list[i].name + '-forward.png'), fwd[i]);
        fs.writeFileSync(path.join(OUT, i + '-' + list[i].name + '-' + label + '.png'), img);
      }
    };
    // 2) للخلف
    for (let i = list.length - 2; i >= 0; i--) {
      await page.eval('Deck.prev()');
      await page.eval('Deck.step(0.5)'); await page.eval('Deck.settle()');
      await page.eval('Deck.finish()');
      await compare(i, 'back', await shot(), await state());
    }
    // 3) قفز بترتيب عشوائي ثابت
    const order = list.map((b, i) => i);
    let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    for (const i of order) {
      await page.eval('Deck.goto(' + i + ', {instant:true, force:true})');
      await compare(i, 'jump', await shot(), await state());
    }
    allErrors.push(...page.errors);
    // 4) فتح جديد على الرابط
    if (!QUICK) {
      for (let i = 0; i < list.length; i++) {
        const p = await browser.newPage(W, H);
        await p.goto(deckUrl('mode=check', list[i].name));
        await p.eval('Deck.ready');
        if (await p.eval('Deck.cur') !== i) throw new Error('الرابط ما رجّع النقرة ' + list[i].name);
        await p.eval('Deck.settle()');
        const img = await p.shot();
        page = p;
        await compare(i, 'reload', img, await p.eval('Deck.state()'));
        allErrors.push(...p.errors);
        await p.send('Page.close').catch(() => {});
      }
    }

    // التقرير
    let bad = 0;
    console.log('\nالمقارنة مع التقدّم للأمام:');
    list.forEach((b, i) => {
      const r = results[i];
      const okAll = r.every(x => x.ok);
      if (!okAll) bad++;
      const parts = r.map(x => x.label + (x.ok ? ' ✓' : ' ✗ ' + (x.ratio * 100).toFixed(2) + '%'));
      console.log('  ' + (okAll ? '✓' : '✗') + ' ' + String(i).padStart(3) + ' ' + b.name.padEnd(24) + parts.join('   '));
      r.filter(x => x.stDiff.length).forEach(x => console.log('        ملاحظة (' + x.label + '): الحالة النصية تختلف في: ' + x.stDiff.slice(0, 6).join(', ')));
    });
    const errs = [...new Set(allErrors)];
    console.log('\nأخطاء الكونسول: ' + (errs.length ? '' : 'لا يوجد'));
    errs.forEach(e => console.log('  ' + e));
    console.log('\nفحوص المحتوى: ' + (problems.length ? '' : 'سليمة (4 شرائح، 20 دقيقة، ملاحظات لكل نقرة، الخطوط متصلة، الكتابة بلا حركات ولا فاصلة منقوطة ولا رموز)'));
    problems.forEach(p => console.log('  ✗ ' + p));
    const pass = bad === 0 && errs.length === 0 && problems.length === 0;
    console.log('\n' + (pass ? '✓ كل النقرات (' + list.length + ') متطابقة وما فيه أخطاء.' : '✗ فيه ' + bad + ' نقرة مختلفة و ' + errs.length + ' خطأ. الصور في ' + path.relative(process.cwd(), OUT)) +
      '   (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)\n');
    process.exitCode = pass ? 0 : 1;
  } catch (e) {
    console.error(e); console.error(page.errors.join('\n')); process.exitCode = 2;
  } finally { await browser.close(); }
})();

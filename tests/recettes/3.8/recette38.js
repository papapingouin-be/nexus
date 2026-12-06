const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const [before, after, outDir] = process.argv.slice(2); const T = '/root/t/tools/';
const res = []; const ok = (id, pass, info = '') => res.push([pass ? 'PASS' : 'FAIL', id, typeof info === 'string' ? info : JSON.stringify(info)]);
const overlap = () => { const root = document.getElementById('viewEmb'); const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; };
  const els = [...root.querySelectorAll('section.box, .bar, #eFlow .efc')].filter(vis); const bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue; const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) bad.push((a.id || a.textContent.slice(0, 25)) + ' × ' + (b.id || b.textContent.slice(0, 25))); }
  return bad; };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (file, opt = {}) => { const ctx = await b.newContext(opt.ctx || { viewport: { width: 1366, height: 900 } }); if (opt.lang) await ctx.addInitScript(l => localStorage.setItem('nexus.lang', l), opt.lang);
    const p = await ctx.newPage(); const errs = [], net = []; p.on('pageerror', e => errs.push(e.message)); p.on('request', r => { if (!/^(file|blob|data):/.test(r.url())) net.push(r.url()); });
    await p.goto('file://' + file); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    return {ctx, p, errs, net}; };
  const activate = async (p, ids) => { await p.click('[data-mode=acquire]'); await p.setInputFiles('#toolInput', ['pdf.min.mjs', 'pdf.worker.min.mjs', 'tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'eng.traineddata.gz', 'fra.traineddata.gz'].map(n => T + n)); await p.waitForFunction(() => DTS.pdf.state === 'verified' && DTS.ocr.state === 'verified', null, {timeout: 30000});
    for (const id of ids) { await p.click('[data-tool-on=' + id + ']'); await p.waitForFunction(id => DTS[id].state === 'active', id, {timeout: 90000}); } await p.click('[data-mode=embed]'); await p.waitForTimeout(300); };
  const srcBtns = p => p.evaluate(() => [...document.querySelectorAll('#efSrc button')].map(x => x.textContent + (x.classList.contains('on') ? ' [allumé]' : '')));
  // AVANT (3.7)
  { const {ctx, p, errs} = await mk(before); await activate(p, ['pdf']);
    const s0 = await srcBtns(p); await p.click('#efSrc [data-ef=index]:nth-of-type(3)').catch(() => {}); 
    await p.evaluate(() => [...document.querySelectorAll('#efSrc button')].find(x => /^PDF/.test(x.textContent)).click()); await p.waitForTimeout(300);
    const v = await p.evaluate(() => S.view);
    ok('AVANT-3.7 clic PDF → change de vue', v === 'index', {boutons: s0, vue_apres_clic: v});
    await p.screenshot({ path: outDir + '/avant-3.7-apres-clic-pdf.png' }); ok('AVANT-3.7 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  // APRÈS (3.8)
  { const {ctx, p, errs, net} = await mk(after);
    await p.click('[data-mode=embed]'); await p.waitForTimeout(200); const s00 = await srcBtns(p);
    await p.evaluate(() => [...document.querySelectorAll('#efSrc button')].find(x => /^PDF/.test(x.textContent)).click()); await p.waitForTimeout(300);
    ok('A-01 outil PDF non chargé : grisé, le clic mène à Téléchargement → Outils', s00.includes('PDF : outil non chargé') && await p.evaluate(() => S.view) === 'acquire', s00);
    await activate(p, ['pdf', 'ocr']);
    const s1 = await srcBtns(p); ok('A-02 outils actifs : sources « PDF » et « Images · OCR », « Texte saisi » allumé', s1.includes('PDF') && s1.includes('Images · OCR') && s1.includes('● Texte saisi [allumé]'), s1);
    await (await p.$('#eFlow')).screenshot({ path: outDir + '/apres-3.8-1-flux-avant-clic.png' });
    let [fc] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => [...document.querySelectorAll('#efSrc button')].find(x => x.textContent === 'PDF').click())]);
    const acc = await p.evaluate(() => document.getElementById('eDocInput').accept);
    await fc.setFiles('/root/t/texte.pdf'); await p.waitForFunction(() => EMB_SRC.kind === 'pdf', null, {timeout: 20000}); await p.waitForTimeout(200);
    const r1 = await p.evaluate(() => ({vue: S.view, textes: document.getElementById('eTexts').value, hint: document.getElementById('eSrcNote').innerText, overlay: document.getElementById('eXchg').innerText.replace(/\n/g, ' / ')}));
    const s2 = await srcBtns(p);
    ok('B-01 clic PDF : sélecteur de fichier PDF, on reste dans Embedding', r1.vue === 'embed' && /\.pdf/.test(acc), {accept: acc, vue: r1.vue});
    ok('B-02 texte du PDF dans « Textes à encoder »', /relais R17 coupe le chauffage/.test(r1.textes) && /serre Lumen/.test(r1.textes), r1.textes);
    ok('B-03 source allumée « ● PDF · texte.pdf », « Texte saisi » éteint', s2.includes('● PDF · texte.pdf [allumé]') && s2.includes('Texte saisi'), s2);
    ok('B-04 message d\'une ligne avec la méthode d\'extraction', /texte\.pdf lu : PDF · pdf\.js 4\.10\.38 · 2 page\(s\) · 3 passage\(s\) sur 3 copiés dans « Textes à encoder »/.test(r1.hint), r1.hint);
    ok('B-05 overlay des échanges : lecture du fichier', /texte\.pdf/.test(r1.overlay), r1.overlay);
    await p.screenshot({ path: outDir + '/apres-3.8-2-pdf-lu.png' });
    [fc] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => [...document.querySelectorAll('#efSrc button')].find(x => x.textContent === 'Images · OCR').click())]);
    await fc.setFiles('/root/t/scan.png'); await p.waitForFunction(() => EMB_SRC.kind === 'img', null, {timeout: 60000}); await p.waitForTimeout(200);
    const r2 = await p.evaluate(() => ({textes: document.getElementById('eTexts').value, hint: document.getElementById('eSrcNote').innerText})); const s3 = await srcBtns(p);
    ok('C-01 image : texte lu par OCR dans « Textes à encoder »', /relay R17 switches off the heater/i.test(r2.textes) && s3.includes('● Image · scan.png [allumé]'), {r2, s3});
    await p.screenshot({ path: outDir + '/apres-3.8-3-image-lue.png' });
    await p.click('#eTexts'); await p.keyboard.press('End'); await p.keyboard.type(' (modifié)'); await p.waitForTimeout(150);
    const s4 = await srcBtns(p); ok('D-01 texte modifié à la main : la source repasse à « ● Texte saisi »', s4.includes('● Texte saisi [allumé]'), s4);
    ok('D-02 aucune requête réseau', net.length === 0, net);
    const o = await p.evaluate(overlap); ok('D-03 aucun chevauchement (vue Embedding)', !o.length, o);
    ok('D-04 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  // téléphone et anglais
  for (const [n, opt] of [['tel-390', {ctx: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, deviceScaleFactor: 2}}], ['en-GB', {lang: 'en-GB'}]]) {
    const {ctx, p, errs} = await mk(after, opt); await activate(p, ['pdf']);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => [...document.querySelectorAll('#efSrc button')].find(x => /^PDF$/.test(x.textContent)).click())]);
    await fc.setFiles('/root/t/texte.pdf'); await p.waitForFunction(() => EMB_SRC.kind === 'pdf', null, {timeout: 20000}); await p.waitForTimeout(300);
    const o = await p.evaluate(overlap); ok(n + ' E-01 aucun chevauchement après lecture du PDF', !o.length, o);
    if (n === 'en-GB') { const t = await p.evaluate(() => ({src: document.getElementById('efSrc').innerText.replace(/\n/g, ' / '), hint: document.getElementById('eSrcNote').innerText})); ok('en-GB E-02 textes en anglais', /Typed text/.test(t.src) && /texte\.pdf/.test(t.src) && /texte\.pdf read: PDF/.test(t.hint) && /copied into/.test(t.hint) && !/copiés|lu :/.test(t.hint), t); }
    await (await p.$('#eFlow')).screenshot({ path: outDir + '/apres-3.8-' + n + '-flux.png' });
    ok(n + ' E-03 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  await b.close();
  for (const r of res) console.log(r[0], r[1], r[2] ? '· ' + r[2].slice(0, 400) : '');
  console.log(res.filter(r => r[0] === 'PASS').length + '/' + res.length + ' PASS');
})();

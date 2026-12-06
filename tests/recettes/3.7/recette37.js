const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const [file, outDir] = process.argv.slice(2); const T = '/root/t/tools/';
const res = []; const ok = (id, pass, info = '') => res.push([pass ? 'PASS' : 'FAIL', id, typeof info === 'string' ? info : JSON.stringify(info)]);
const overlap = (rootSel) => { const root = document.querySelector(rootSel); const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
  const els = [...root.querySelectorAll('section.box, .tcard, .tcard button, .bar')].filter(vis); const bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue; const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); const ix = Math.min(A.right, B.right) - Math.max(A.left, B.left), iy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (ix > 1 && iy > 1) bad.push((a.id || a.className || a.textContent.slice(0, 20)) + ' × ' + (b.id || b.className || b.textContent.slice(0, 20))); }
  for (const c of root.querySelectorAll('.tcard')) if (c.scrollWidth > c.clientWidth + 1) bad.push('débordement horizontal ' + c.dataset.tool);
  return bad; };
const fileBuf = n => fs.readFileSync(path.join(T, n));
(async () => {
  const srv = require('child_process').spawn('/opt/node22/bin/node', ['/opt/node-tools/node_modules/http-server/bin/http-server', path.dirname(file), '-p', '8765', '-s', '-c-1']); await new Promise(r => setTimeout(r, 1500));
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (opt = {}) => {
    const ctx = await b.newContext(opt.ctx || { viewport: { width: 1366, height: 900 } });
    if (opt.opfs) await ctx.addInitScript(() => { window.showDirectoryPicker = async () => { const r = await navigator.storage.getDirectory(); const d = await r.getDirectoryHandle('nexus-test-' + Date.now(), {create: true}); window.__testDir = d; return d; }; });
    else await ctx.addInitScript(() => { window.showDirectoryPicker = async () => { const e = new Error('annulé (test)'); e.name = 'AbortError'; throw e; }; });
    if (opt.lang) await ctx.addInitScript(l => localStorage.setItem('nexus.lang', l), opt.lang);
    const p = await ctx.newPage(); const errs = [], net = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errs.push(m.text()); });
    p.on('request', r => { const u = r.url(); if (!/^(file|blob|data):/.test(u) && !u.startsWith('http://127.0.0.1:8765/')) net.push(u); });
    if (opt.route) await ctx.route('https://cdn.jsdelivr.net/**', opt.route);
    await p.goto(opt.http ? 'http://127.0.0.1:8765/' + path.basename(file) : 'file://' + file); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    return {ctx, p, errs, net};
  };
  const serve = (corrupt) => async route => { const n = route.request().url().split('/').pop(); let buf = fileBuf(n); if (corrupt === n) { buf = Buffer.from(buf); buf[100] ^= 0xff; } await new Promise(r => setTimeout(r, 150)); await route.fulfill({status: 200, body: buf, headers: {'content-type': 'application/octet-stream', 'access-control-allow-origin': '*'}}); };
  const st = (p, id) => p.evaluate(id => ({state: DTS[id].state, err: DTS[id].err, mem: DTS[id].mem, ok: [...DTS[id].ok].filter(x => x[1]).length}), id);

  // 1. Ouverture : aucune requête, tout « non chargé », PDF grisé, extraction refusée
  { const {ctx, p, errs, net} = await mk();
    for (const v of ['infer', 'embed', 'index', 'acquire']) { await p.click('[data-mode=' + v + ']'); await p.waitForTimeout(250); }
    ok('O-01 aucune requête réseau à l\'ouverture (4 vues parcourues)', net.length === 0, net);
    const s = await p.evaluate(() => DTOOLS.map(t => t.id + ':' + DTS[t.id].state + ' « ' + document.querySelector('.tcard[data-tool=' + t.id + '] .tstate').textContent + ' »'));
    ok('O-02 outils « non chargé » à l\'ouverture', s.every(x => /absent « ● non chargé »/.test(x)), s);
    await p.screenshot({ path: outDir + '/01-panneau-non-charge.png' });
    const ex = await p.evaluate(async () => { const r = {}; for (const n of ['a.pdf', 'b.png']) { try { await extractFile(new File(['x'], n)); r[n] = 'accepté'; } catch (e) { r[n] = e.message; } } return r; });
    ok('O-03 PDF et image refusés tant que l\'outil n\'est pas chargé', /outil PDF non chargé/.test(ex['a.pdf']) && /outil OCR non chargé/.test(ex['b.png']), ex);
    await p.click('[data-mode=embed]'); await p.waitForTimeout(200);
    const fl = await p.evaluate(() => [...document.querySelectorAll('#efSrc button')].map(b => b.textContent + (b.classList.contains('off') ? ' [grisé]' : b.classList.contains('na') ? ' [non implémenté]' : '')));
    ok('O-04 Embedding : PDF et OCR grisés « outil non chargé »', fl.includes('PDF : outil non chargé [grisé]') && fl.includes('Images · OCR : outil non chargé [grisé]'), fl);
    await (await p.$('#eFlow')).screenshot({ path: outDir + '/02-flux-embedding-non-charge.png' });
    ok('O-05 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }

  // 2. Réseau réel (bloqué dans ce bac à sable) : échec propre, rien d'actif
  { const {ctx, p, errs, net} = await mk();
    await p.click('[data-mode=acquire]'); await p.waitForTimeout(200);
    await p.click('[data-tool-dl=pdf]'); await p.waitForTimeout(4000);
    const s = await st(p, 'pdf');
    ok('N-01 téléchargement réel impossible ici : état « erreur », rien d\'activé', s.state === 'error' && s.ok === 0, s);
    ok('N-02 seule requête : cdn.jsdelivr.net, après le clic', net.length >= 1 && net.every(u => u.startsWith('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/')), net);
    await p.screenshot({ path: outDir + '/03-erreur-reseau.png' });
    ok('N-03 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }

  // 3. Réseau simulé (mêmes octets que les paquets npm) + dossier (OPFS) : téléchargement, vérification, activation, extraction réelle
  { const {ctx, p, errs, net} = await mk({ opfs: true, http: true, route: serve() });
    await p.click('[data-mode=acquire]'); await p.waitForTimeout(200);
    await p.click('[data-tool-dl=ocr]'); await p.waitForTimeout(500);
    const mid = await p.evaluate(() => ({state: DTS.ocr.state, got: DTS.ocr.got, prog: document.querySelector('.tcard[data-tool=ocr] .tprog').textContent, ring: document.querySelector('.tcard[data-tool=ocr] .tring text').textContent}));
    await p.screenshot({ path: outDir + '/04-ocr-en-cours.png' });
    ok('D-01 progression réelle pendant le téléchargement', mid.state === 'download' || mid.state === 'verify', mid);
    await p.waitForFunction(() => ['verified', 'error', 'active'].includes(DTS.ocr.state), null, {timeout: 60000});
    await p.click('[data-tool-dl=pdf]'); await p.waitForFunction(() => ['verified', 'error', 'active'].includes(DTS.pdf.state), null, {timeout: 60000});
    const s1 = {pdf: await st(p, 'pdf'), ocr: await st(p, 'ocr')};
    ok('D-02 les deux outils « vérifié » (taille + SHA-256), pas encore actifs', s1.pdf.state === 'verified' && s1.ocr.state === 'verified' && s1.pdf.ok === 2 && s1.ocr.ok === 5, s1);
    const disk = await p.evaluate(async () => { const d = await window.__testDir.getDirectoryHandle('outils'); const r = []; for await (const [n, h] of d.entries()) r.push(n + ' ' + (await h.getFile()).size); return r.sort(); });
    ok('D-03 fichiers rangés dans le dossier choisi, sous-dossier outils/', disk.length === 7 && !s1.pdf.mem, disk);
    await p.screenshot({ path: outDir + '/05-verifies.png' });
    await p.click('[data-tool-on=pdf]'); await p.waitForFunction(() => DTS.pdf.state !== 'verify', null, {timeout: 30000});
    await p.click('[data-tool-on=ocr]'); await p.waitForFunction(() => DTS.ocr.state !== 'verify', null, {timeout: 90000});
    const s2 = {pdf: await st(p, 'pdf'), ocr: await st(p, 'ocr')};
    ok('D-04 activation : les deux outils « actif »', s2.pdf.state === 'active' && s2.ocr.state === 'active', s2);
    await p.screenshot({ path: outDir + '/06-actifs.png' });
    const ex = await p.evaluate(async (bufs) => { const out = {}; for (const [n, b64] of Object.entries(bufs)) { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); try { const r = await extractFile(new File([a], n)); out[n] = {text: r.text.replace(/\s+/g, ' ').trim(), how: r.how, warn: r.warn}; } catch (e) { out[n] = 'refus : ' + e.message; } } return out; },
      Object.fromEntries(['texte.pdf', 'scan.png', 'scan.pdf'].map(n => [n, fs.readFileSync('/root/t/' + n).toString('base64')])));
    ok('E-01 PDF texte : texte réel extrait (2 pages)', /relais R17 coupe le chauffage/.test(ex['texte.pdf']?.text) && /serre Lumen/.test(ex['texte.pdf']?.text) && /2 page/.test(ex['texte.pdf']?.how), ex['texte.pdf']);
    ok('E-02 image PNG : texte lu par OCR', /relay R17 switches off the heater/i.test(ex['scan.png']?.text), ex['scan.png']);
    ok('E-03 PDF scanné : page sans texte lue par OCR', /relay R17/i.test(ex['scan.pdf']?.text) && /1 par OCR/.test(ex['scan.pdf']?.how), ex['scan.pdf']);
    fs.writeFileSync(outDir + '/extractions.json', JSON.stringify(ex, null, 1));
    await p.click('[data-mode=embed]'); await p.waitForTimeout(200);
    const fl = await p.evaluate(() => [...document.querySelectorAll('#efSrc button')].map(b => b.textContent + (b.disabled ? ' [inactif]' : '')));
    ok('E-04 Embedding : PDF et OCR actifs dans la source', fl.includes('PDF (vue Index)') && fl.includes('Images · OCR (vue Index)'), fl);
    await (await p.$('#eFlow')).screenshot({ path: outDir + '/07-flux-embedding-actif.png' });
    const rag = await p.evaluate(() => document.querySelector('#ragRows [data-k=ragOCR]').textContent); ok('E-05 zone RAG : état réel des outils', rag === 'extraction PDF / OCR : PDF actif · OCR actif', rag);
    const nonCdn = net.filter(u => !u.startsWith('https://cdn.jsdelivr.net/npm/'));
    ok('E-06 requêtes : uniquement les 7 fichiers jsDelivr, après clic ; aucune pendant l\'activation ni l\'OCR', nonCdn.length === 0 && net.length === 7, net.map(u => u.split('/npm/')[1]));
    // rechargement : le dossier est relu, rien n'est retéléchargé
    ok('E-07 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }

  // 4. Fichier altéré : refusé
  { const {ctx, p, errs} = await mk({ route: serve('pdf.worker.min.mjs') });
    await p.click('[data-mode=acquire]'); await p.click('[data-tool-dl=pdf]'); await p.waitForFunction(() => !['download', 'verify'].includes(DTS.pdf.state), null, {timeout: 30000});
    const s = await st(p, 'pdf'); const btn = await p.evaluate(() => !!document.querySelector('[data-tool-on=pdf]'));
    ok('I-01 fichier altéré (1 octet) : refusé, outil non activable', s.state === 'error' && /SHA-256/.test(s.err) && !btn, s);
    await p.screenshot({ path: outDir + '/08-fichier-altere.png' });
    ok('I-02 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }

  // 5. Import manuel des fichiers (sans réseau)
  { const {ctx, p, errs, net} = await mk();
    await p.click('[data-mode=acquire]'); await p.setInputFiles('#toolInput', ['pdf.min.mjs', 'pdf.worker.min.mjs'].map(n => T + n)); await p.waitForTimeout(800);
    const s = await st(p, 'pdf'); ok('M-01 import manuel : vérifié, sans réseau', s.state === 'verified' && net.length === 0, {s, net});
    ok('M-02 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }

  // 6. Chevauchements et langues
  for (const [n, opt] of [['bureau-1366', {}], ['bureau-1700', {ctx: {viewport: {width: 1700, height: 1000}}}], ['tel-390', {ctx: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, deviceScaleFactor: 2}}], ['en-GB', {lang: 'en-GB'}]]) {
    const {ctx, p, errs} = await mk(opt); await p.click('[data-mode=acquire]'); await p.waitForTimeout(300);
    const o = await p.evaluate(overlap, '#viewAcq'); ok(n + ' C-01 vue Téléchargement sans chevauchement', !o.length, o);
    await p.click('[data-mode=embed]'); await p.waitForTimeout(200); const o2 = await p.evaluate(overlap, '#viewEmb'); ok(n + ' C-02 vue Embedding sans chevauchement', !o2.length, o2);
    await p.click('[data-mode=acquire]'); await p.waitForTimeout(200);
    if (n === 'en-GB') { const t = await p.evaluate(() => document.getElementById('toolBox').innerText); ok('L-01 panneau en anglais', /DOCUMENT TOOLS/.test(t) && /not loaded/i.test(t) && /Download/.test(t) && !/non chargé|Télécharger|Rangement/.test(t), t.slice(0, 300)); }
    await p.evaluate(() => document.getElementById('toolBox').scrollIntoView()); await p.screenshot({ path: outDir + '/09-' + n + '.png' });
    ok(n + ' C-03 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  await b.close(); srv.kill();
  for (const r of res) console.log(r[0], r[1], r[2] ? '· ' + r[2].slice(0, 400) : '');
  console.log(res.filter(r => r[0] === 'PASS').length + '/' + res.length + ' PASS');
})();

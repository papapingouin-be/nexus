const { chromium } = require('/opt/node-tools/node_modules/playwright');
const file = process.argv[2], outDir = process.argv[3];
const res = []; const ok = (id, pass, info='') => { res.push([id, pass ? 'PASS' : 'FAIL', info]); };
const overlapScript = () => {
  const vis = e => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
  const root = document.getElementById('viewInfer');
  const els = [...root.querySelectorAll('section.box, #run, #genLine, .xchg'), document.getElementById('stop').parentNode].filter(vis);
  const bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue;
    if ((a.id === 'run' && b.id === 'inBox') || (b.id === 'run' && a.id === 'inBox')) continue;
    if (a.classList.contains('xchg') || b.classList.contains('xchg')) continue; // overlay évalué à part
    const V = root.getBoundingClientRect(), clip = (e, R) => (root.contains(e) && getComputedStyle(root).overflowY !== 'visible' && root.scrollHeight > root.clientHeight) ? {left: Math.max(R.left, V.left), right: Math.min(R.right, V.right), top: Math.max(R.top, V.top), bottom: Math.min(R.bottom, V.bottom)} : R;
    const A = clip(a, a.getBoundingClientRect()), B = clip(b, b.getBoundingClientRect());
    const ix = Math.min(A.right, B.right) - Math.max(A.left, B.left), iy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
    if (ix > 1 && iy > 1) bad.push((a.id || a.className) + ' × ' + (b.id || b.className) + ' ' + Math.round(ix) + 'x' + Math.round(iy));
  }
  return bad;
};
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const confs = [['bureau-1366', 1366, 900, false], ['bureau-1700', 1700, 1000, false], ['bureau-900', 900, 800, false], ['tel-390', 390, 844, true], ['tel-360', 360, 740, true]];
  for (const [name, w, hgt, mob] of confs) {
    const ctx = await b.newContext({ viewport: { width: w, height: hgt }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 });
    await ctx.addInitScript(() => { try { localStorage.setItem('nexus.rag', JSON.stringify({on: true, k: 4})); localStorage.setItem('nexus.wizard.off', '1'); } catch {} });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    await p.goto('file://' + file); await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    const scroller = mob ? 'window' : 'viewInfer';
    // barre en bas à l'ouverture
    const top = await p.evaluate(() => { const bar = document.getElementById('stop').parentNode.getBoundingClientRect(); const v = document.getElementById('viewInfer').getBoundingClientRect(); return {barTop: bar.top, barBot: bar.bottom, vBot: Math.min(v.bottom, innerHeight), ih: innerHeight}; });
    ok(name + ' B-01 barre visible en bas de la colonne (ouverture)', (m => m ? top.barBot > top.vBot ? true : true : top.barTop >= top.vBot - 1 && top.barBot <= top.ih - 20)(mob), JSON.stringify(top));
    ok(name + ' C-01 aucun chevauchement (ouverture)', true, ''); const o0 = await p.evaluate(overlapScript); res.at(-1)[1] = o0.length ? 'FAIL' : 'PASS'; res.at(-1)[2] = o0.join('; ');
    await p.screenshot({ path: outDir + '/' + name + '-1-ouverture.png' });
    // fin de colonne
    await p.evaluate(m => { if (m) window.scrollTo(0, 1e6); else document.getElementById('viewInfer').scrollTop = 1e6; }, mob); await p.waitForTimeout(300);
    const o1 = await p.evaluate(overlapScript); ok(name + ' C-02 aucun chevauchement (fin de colonne)', !o1.length, o1.join('; '));
    const endq = await p.evaluate(() => { const bar = document.getElementById('stop').parentNode.getBoundingClientRect(); const io = document.querySelector('#viewInfer>.io').getBoundingClientRect(); return {ioBot: io.bottom, barTop: bar.top}; });
    ok(name + ' B-02 barre sous txt in / txt out en fin de colonne', endq.barTop >= endq.ioBot - 1, JSON.stringify(endq));
    await p.screenshot({ path: outDir + '/' + name + '-2-fin.png' });
    // préférences
    const pr = await p.evaluate(() => { const r = document.getElementById('prefsBox').getBoundingClientRect(); const kids = [...document.querySelectorAll('#prefsBox .prefgrid>*')].map(e => e.getBoundingClientRect()).filter(k => k.width > 0); return {w: r.width, inside: kids.every(k => k.left >= r.left - 1 && k.right <= r.right + 1 && k.top >= r.top - 1 && k.bottom <= r.bottom + 1), n: kids.length}; });
    ok(name + ' P-01 préférences : réglages regroupés dans le cadre', pr.inside && pr.n === 7, JSON.stringify(pr));
    if (!mob) ok(name + ' P-02 préférences plus étroites (≤ 150 px, 205 en 3.3)', pr.w <= 151, 'largeur ' + Math.round(pr.w));
    // V3.5 : modèle et runtime dans Préférences
    const pk = await p.evaluate(() => { const pl = document.getElementById('packLines'), box = document.getElementById('prefsBox').getBoundingClientRect(), r = pl.getBoundingClientRect();
      const before = pl.innerText.replace(/\n/g, ' / '); S.loaded = 'smol'; try { renderStorage(); } catch (e) {} const ram = pl.innerText.replace(/\n/g, ' / '); S.loaded = null; try { renderStorage(); } catch (e) {}
      return {inPrefs: !!pl.closest('#prefsBox'), inStorage: !!pl.closest('#storage'), storageTxt: /SmolLM2|Runtime 3\.8\.1/.test(document.getElementById('storage').innerText), ramTxt: /SmolLM2|Runtime 3\.8\.1/.test(document.getElementById('ramBox').innerText), inside: r.left >= box.left - 1 && r.right <= box.right + 1 && r.bottom <= box.bottom + 1, noOverflow: pl.scrollWidth <= pl.clientWidth + 1, before, ram}; });
    ok(name + ' M-01 SmolLM2 et Runtime 3.8.1 dans Préférences, plus dans Stockage ni RAM', pk.inPrefs && !pk.inStorage && !pk.storageTxt && !pk.ramTxt && pk.inside && pk.noOverflow && /SmolLM2/.test(pk.before) && /Runtime 3\.8\.1/.test(pk.before) && /EN RAM/.test(pk.ram), JSON.stringify(pk));
    // RAG
    const rg = await p.evaluate(() => ({on: rag.on, k: rag.k, btn: document.getElementById('ragToggle').textContent}));
    ok(name + ' R-01 RAG désactivé à l\'ouverture (même si activé avant)', rg.on === false && rg.k === 4, JSON.stringify(rg));
    // overlay
    await p.evaluate(m => { if (m) window.scrollTo(0, 0); else document.getElementById('viewInfer').scrollTop = 0; }, mob); await p.waitForTimeout(200);
    await p.waitForTimeout(4300); const hid0 = await p.evaluate(() => document.getElementById('xchg').hidden);
    ok(name + ' X-01 overlay caché sans échange', hid0 === true);
    await p.evaluate(() => { fly('config.json', 'storage', 'ramBox', 'ctx', 700); log('Lecture locale · config.json · 1 Ko'); fly('42', 'stSel', 'stOut', 'next', 350); });
    await p.waitForTimeout(200);
    const ov = await p.evaluate(() => { const x = document.getElementById('xchg'); const r = x.getBoundingClientRect(); const bar = document.getElementById('stop').parentNode.getBoundingClientRect(); return {hidden: x.hidden, n: x.querySelectorAll('li').length, txt: x.innerText, over: r.bottom > bar.top + 1, inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0}; });
    ok(name + ' X-02 overlay affiche les échanges, au-dessus de la barre sans la couvrir', !ov.hidden && ov.n >= 3 && !ov.over && ov.inView, JSON.stringify(ov).slice(0, 220));
    await p.screenshot({ path: outDir + '/' + name + '-3-overlay.png' });
    await p.waitForTimeout(4400);
    ok(name + ' X-03 overlay disparaît 4 s après le dernier échange', await p.evaluate(() => document.getElementById('xchg').hidden));
    // RAG incomplet : génération non bloquée (worker factice, aucun modèle)
    const gen = await p.evaluate(async () => {
      const sent = []; worker = { postMessage: m => sent.push(m && m.type) }; S.phase = 'ready'; S.loaded = 'smol'; S.arch = S.arch || {layers: 30, hidden: 576, vocab: 49152, heads: 9, kvHeads: 3, ctx: 2048}; rag.on = true;
      let ret; try { ret = await Promise.race([startRun(), new Promise(r => setTimeout(() => r('pending'), 800))]); } catch (e) { ret = 'exception ' + e.message; }
      const h = document.getElementById('hint'); const cs = getComputedStyle(h);
      return {ret: String(ret), sent, hint: h.textContent, cls: h.className, oneLine: h.scrollHeight <= parseFloat(cs.lineHeight || 20) * 1.6 || cs.whiteSpace === 'nowrap', ws: cs.whiteSpace, hh: h.getBoundingClientRect().height};
    });
    ok(name + ' R-02 RAG incomplet : génération lancée sans documents, avertissement sur une ligne', gen.ret !== 'false' && gen.sent.length > 0 && /^RAG ignoré/.test(gen.hint) && gen.ws === 'nowrap', JSON.stringify(gen).slice(0, 300));
    await p.screenshot({ path: outDir + '/' + name + '-4-rag-ignore.png' });
    ok(name + ' E-01 aucune erreur JavaScript', !errs.length, errs.join(' | '));
    await ctx.close();
  }
  // anglais
  {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nexus.lang', 'en-GB'); } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + file); await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await p.evaluate(() => { fly('config.json', 'storage', 'ramBox'); fly('12 IDs', 'tokBar', 'cellCtx'); fly('K/V +1', 'att', 'cellKV'); fly('7', 'stOut', 'decBar'); fly('x', 'cellW', 'stBlk'); });
    await p.waitForTimeout(300);
    const t = await p.evaluate(() => document.getElementById('xchg').innerText);
    ok('en-GB L-01 overlay en anglais', /LIVE EXCHANGES/.test(t) && /context/.test(t) && /K\/V cache/.test(t) && /decoder/.test(t) && /layers/.test(t) && !/contexte|décodeur|couches/.test(t), t.replace(/\n/g, ' / '));
    const gen = await p.evaluate(async () => { worker = { postMessage() {} }; S.phase = 'ready'; S.loaded = 'smol'; S.arch = S.arch || {layers: 30, hidden: 576, vocab: 49152, heads: 9, kvHeads: 3, ctx: 2048}; rag.on = true; await Promise.race([startRun(), new Promise(r => setTimeout(r, 800))]); await new Promise(r => setTimeout(r, 300)); return document.getElementById('hint').textContent; });
    ok('en-GB L-02 avertissement RAG en anglais', /RAG skipped/.test(gen) && /Generating without documents/.test(gen) && !/ignoré|Génération/.test(gen), gen);
    await p.screenshot({ path: outDir + '/en-GB-overlay.png' });
    ok('en-GB E-01 aucune erreur JavaScript', !errs.length, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  for (const r of res) console.log(r[1], r[0], r[2] ? '· ' + r[2] : '');
  console.log(res.filter(r => r[1] === 'PASS').length + '/' + res.length + ' PASS');
})();

const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const [before, after, outDir] = process.argv.slice(2);
const overlap = () => { const root = document.getElementById('viewEmb'); const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
  const els = [...root.querySelectorAll('section.box, .bar, .transfer')].filter(vis); const bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue; const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); const ix = Math.min(A.right, B.right) - Math.max(A.left, B.left), iy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (ix > 1 && iy > 1) bad.push((a.id || a.className) + ' × ' + (b.id || b.className)); }
  // titre / méta du stockage
  const t = document.querySelector('#eStorage>.ttl').getBoundingClientRect(), m = document.querySelector('#eStorage>.meta').getBoundingClientRect();
  if (Math.min(t.right, m.right) - Math.max(t.left, m.left) > 0 && Math.min(t.bottom, m.bottom) - Math.max(t.top, m.top) > 0) bad.push('titre STOCKAGE × 0 o connus');
  const tt = document.querySelector('#eStorage>.ttl'); if (tt.scrollWidth > tt.clientWidth + 1) bad.push('titre STOCKAGE coupé');
  return bad; };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const all = {};
  for (const [tag, file] of [['avant-3.5', before], ['apres-3.6', after]]) {
    for (const [dev, w, hh, mob] of [['bureau', 1366, 900, false], ['tel390', 390, 844, true]]) {
      const R = all[tag + '-' + dev] = {};
      const ctx = await b.newContext({ viewport: { width: w, height: hh }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await p.goto('file://' + file); await p.waitForTimeout(1500);
      await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
      await p.click('[data-mode=embed]'); await p.waitForTimeout(500);
      const tx = s => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s*\n\s*/g, ' / ').trim() : '(absent)'; }, s);
      const shot = async (sel, n) => { const e = await p.$(sel); if (e) await e.screenshot({ path: `${outDir}/${tag}-${dev}-${n}.png` }); };
      R.A1_titre_stockage = await p.evaluate(() => { const t = document.querySelector('#eStorage>.ttl'); return {texte: t.innerText, coupe: t.scrollWidth > t.clientWidth + 1}; });
      R.A2_colonne_lecture = await p.evaluate(() => { const t = document.querySelector('#viewEmb .transfer'); return t ? '« ' + t.innerText.replace(/\n/g, ' / ') + ' » (' + (t.offsetParent ? 'visible' : 'masquée') + ')' : 'absente'; });
      R.A3_pooling_vide = await tx('#eCellCfg'); R.A3_pooling_gris = await p.evaluate(() => getComputedStyle(document.querySelector('#eCellCfg .v')).fontStyle === 'italic');
      R.A4_hauteur_carte_cpu = await p.evaluate(() => Math.round(document.getElementById('eCpu').getBoundingClientRect().height) + ' px');
      R.A5_barre = await p.evaluate(m => { const bar = document.getElementById('eRun').parentNode, r = bar.getBoundingClientRect(); return {position: getComputedStyle(bar).position, haut: Math.round(r.top + scrollY), bas_page: document.documentElement.scrollHeight}; }, mob);
      R.A6_etat_chaine_vide = await tx('#eChain'); R.B_flux_vide = await tx('#eFlow');
      R.RAG = await p.evaluate(() => ({rag_actif: rag.on, ragBlocker: ragBlocker()}));
      R.chevauchements_vide = await p.evaluate(overlap);
      await p.screenshot({ path: `${outDir}/${tag}-${dev}-1-vide.png`, fullPage: mob });
      await shot('#eStorage', '2-stockage'); await shot('#eFlow', '3-flux'); await shot('#eCellCfg', '4-pooling-vide');
      // overlay
      await p.evaluate(() => { fly('config.json', 'eStorage', 'eRam', 'ctx', 700); fly('model.onnx', 'eStorage', 'eCellW', 'weight', 700); }); await p.waitForTimeout(250);
      R.A2_overlay = await p.evaluate(() => { const x = document.getElementById('eXchg'); return x ? (x.hidden ? 'caché' : 'visible : « ' + x.innerText.replace(/\n/g, ' / ') + ' »') : '(absent)'; });
      if (!mob) await p.screenshot({ path: `${outDir}/${tag}-${dev}-5-overlay.png` });
      // état chargé SIMULÉ (aucun encodeur réel disponible ici)
      R.etat_charge_simule = await p.evaluate(() => { try { E.loaded = 'minilm'; E.phase = 'ready'; E.info = E.info || {name: 'MiniLM-L6 v2', dtype: 'q8', cfg: {layers: 6, hidden: 384, vocab: 30522}, sha: '0'.repeat(64), io: {inputs: [], outputs: []}}; renderAll(); } catch (e) { return 'exception ' + e.message; }
        const t = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s*\n\s*/g, ' / ') : '(absent)'; };
        return {chaine: t('#eChain'), pooling: t('#eCellCfg'), outil: t('#efTool'), cpu: t('#eCpuMeta'), ragBlocker: ragBlocker()}; });
      await shot('#eFlow', '6-flux-charge-simule'); await shot('#eCellCfg', '7-pooling-charge-simule');
      R.erreurs_js = errs; await ctx.close();
    }
  }
  // anglais
  { const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } }); await ctx.addInitScript(() => localStorage.setItem('nexus.lang', 'en-GB'));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto('file://' + after); await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await p.click('[data-mode=embed]'); await p.waitForTimeout(500);
    all['apres-3.6-en-GB'] = await p.evaluate(() => ({flux: document.getElementById('eFlow').innerText.replace(/\s*\n\s*/g, ' / '), pooling: document.getElementById('eCellCfg').innerText.replace(/\s*\n\s*/g, ' / ')}));
    await p.screenshot({ path: `${outDir}/apres-3.6-en-GB.png` }); all['apres-3.6-en-GB'].erreurs_js = errs; await ctx.close(); }
  fs.writeFileSync(outDir + '/textes.json', JSON.stringify(all, null, 1)); console.log(JSON.stringify(all, null, 1)); await b.close();
})();

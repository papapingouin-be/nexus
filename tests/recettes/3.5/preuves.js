const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const [before, after, outDir] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const all = {};
  for (const [tag, file] of [['avant-3.3', before], ['apres-3.5', after]]) {
    const R = all[tag] = {};
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nexus.rag', JSON.stringify({on: true})); } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + file); await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    const shot = async (sel, n) => { const e = await p.$(sel); if (e) await e.screenshot({ path: `${outDir}/${tag}-${n}.png` }); };
    const txt = s => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s*\n\s*/g, ' / ').trim() : '(absent)'; }, s);
    // 2, 3, 4 : Préférences
    R.p2_controles_gpu = await p.evaluate(() => [...document.querySelectorAll('#prefsBox button, #prefsBox select')].filter(e => e.offsetParent && /GPU/.test(e.innerText)).map(e => e.tagName + ' « ' + e.innerText.replace(/\n/g, ' ') + ' »'));
    R.p3_preferences = await txt('#prefsBox'); R.p3_stockage = await txt('#storage'); R.p3_ram = await txt('#ramBox');
    await p.evaluate(() => { S.loaded = 'smol'; renderStorage(); });
    R.p3_preferences_modele_en_ram = await txt('#prefsBox'); await shot('#prefsBox', '03-preferences-en-ram');
    await p.evaluate(() => { S.loaded = null; renderStorage(); });
    R.p4_largeur_preferences = await p.evaluate(() => Math.round(document.getElementById('prefsBox').getBoundingClientRect().width) + ' px');
    R.p8_hauteur_hdd_ssd_usb_ramdisk = await p.evaluate(() => { const els = [...document.querySelectorAll('#storage .stgc.na, #storage .stgicons, #storage .stgicap')]; if (!els.length) return '(absent)'; const t = Math.min(...els.map(e => e.getBoundingClientRect().top)), b = Math.max(...els.map(e => e.getBoundingClientRect().bottom)); return Math.round(b - t) + ' px'; }); R.p8_stockage_infobulles = await p.evaluate(() => [...document.querySelectorAll('#storage .stgi')].map(e => e.innerText.replace(/\n/g, ' ') + ' — ' + e.title));
    await shot('#prefsBox', '02-04-preferences'); await shot('#storage', '08-stockage');
    // 5 : lecture / session prête
    R.p5_colonne_lecture = await p.evaluate(() => { const t = document.querySelector('#topInf .transfer'); return t ? 'présente : « ' + t.innerText.replace(/\n/g, ' / ') + ' »' : 'absente'; });
    await shot('#topInf', '05-ligne-haute');
    // 6, 9 : texte visible de la vue principale, CPU puis GPU forcé
    const vis = () => p.evaluate(() => { const t = document.getElementById('viewInfer').innerText; return {parcours: (t.match(/Parcours pédagogique[^\n]*/) || ['(absent)'])[0], etapes: (t.match(/1 · CPU prépare le mot/) || ['(absent)'])[0], cpuRam: (t.match(/▦ CPU · mémoire RAM/) || ['(absent)'])[0]}; });
    R.p6_p9_cpu = await vis(); await shot('#cpuBox', '06-09-carte-cpu');
    await p.evaluate(() => { const d = document.getElementById('devSel'); d.value = 'webgpu'; d.dispatchEvent(new Event('change', {bubbles: true})); try { renderAll(); } catch {} }); await p.waitForTimeout(300);
    R.p6_p9_gpu_choisi = await vis(); await shot('#cpuBox', '06-09-carte-gpu-choisi');
    // 10 : Index · RAG
    R.p10_rag = await p.evaluate(() => { const r = document.getElementById('ragRows'); const cs = getComputedStyle(r); const rows = [...r.children]; return {colonnes: cs.gridTemplateColumns.split(' ').length, lignes: rows.length, grisees: rows.filter(x => getComputedStyle(x).fontStyle === 'italic' && !x.classList.contains('on')).length, barrees_non_implemente: rows.filter(x => x.classList.contains('na')).map(x => x.innerText)}; });
    await shot('#ragSk', '10-index-rag');
    // 7 : barre
    R.p7_barre = await p.evaluate(() => { const bar = document.getElementById('stop').parentNode, r = bar.getBoundingClientRect(), v = document.getElementById('viewInfer').getBoundingClientRect(); return {texte: bar.innerText.replace(/\s*\n\s*/g, ' / '), haut_barre: Math.round(r.top), bas_zone_principale_visible: Math.round(Math.min(v.bottom, innerHeight)), dans_zone_qui_defile: document.getElementById('viewInfer').contains(bar)}; });
    await p.screenshot({ path: `${outDir}/${tag}-07-ecran-ouverture.png` });
    // 1 : Générer avec RAG activé sans encodeur (worker factice, pas de modèle)
    R.p1_rag_actif_a_l_ouverture = await p.evaluate(() => rag.on);
    R.p1_generer = await p.evaluate(async () => { const sent = []; worker = {postMessage: m => sent.push(m && m.type)}; S.phase = 'ready'; S.loaded = 'smol'; S.arch = S.arch || {layers: 30, hidden: 576, vocab: 49152}; rag.on = true;
      let ret; try { ret = await Promise.race([startRun(), new Promise(r => setTimeout(() => r('en cours'), 800))]); } catch (e) { ret = 'exception ' + e.message; }
      return {startRun: String(ret), messages_au_worker: sent, hint: document.getElementById('hint').textContent}; });
    const bar = await p.evaluate(() => document.getElementById('stop').parentNode.id || (document.getElementById('stop').parentNode.id = 'barProof'));
    await shot('#' + bar, '01-barre-apres-generer');
    // overlay (5)
    await p.waitForTimeout(200); R.p5_overlay = await p.evaluate(() => { const x = document.getElementById('xchg'); return x ? (x.hidden ? 'caché' : 'visible : « ' + x.innerText.replace(/\n/g, ' / ') + ' »') : '(absent)'; });
    await p.screenshot({ path: `${outDir}/${tag}-05-overlay.png` });
    R.erreurs_js = errs;
    await ctx.close();
  }
  // téléphone 390
  for (const [tag, file] of [['avant-3.3', before], ['apres-3.5', after]]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + file); await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await (await p.$('#prefsBox')).screenshot({ path: `${outDir}/${tag}-tel390-preferences.png` });
    await p.evaluate(() => window.scrollTo(0, 1e6)); await p.waitForTimeout(300);
    await p.screenshot({ path: `${outDir}/${tag}-tel390-fin.png` });
    all[tag].tel390_erreurs_js = errs; await ctx.close();
  }
  fs.writeFileSync(outDir + '/textes.json', JSON.stringify(all, null, 1));
  console.log(JSON.stringify(all, null, 1));
  await b.close();
})();

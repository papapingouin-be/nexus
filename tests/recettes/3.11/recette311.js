// Recette NEXUS 3.11 : chemin des flux + métriques réelles + mode GPU de l'encodeur. Vrai MiniLM-L6 v2 (FP32), IndexedDB réel.
// GPU : Chrome sans option = pas d'adaptateur (repli CPU) ; Chrome avec --enable-unsafe-webgpu = adaptateur LOGICIEL SwiftShader (pas un vrai GPU).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const [before, after, outDir] = process.argv.slice(2); const DD = '/root/t/d39/';
fs.mkdirSync(outDir, {recursive: true});
const RT = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(f => '/root/enc/rt/' + f), MI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => '/root/enc/mini/' + f);
const res = []; const ok = (id, pass, info = '') => res.push([pass ? 'PASS' : 'FAIL', id, typeof info === 'string' ? info : JSON.stringify(info)]);
const overlap = ({rootId, sel}) => { const root = document.getElementById(rootId); const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; };
  const els = [...root.querySelectorAll(sel)].filter(vis); const bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue; const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) bad.push((a.id || a.className + ':' + a.textContent.slice(0, 20)) + ' × ' + (b.id || b.className + ':' + b.textContent.slice(0, 20))); }
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('défilement horizontal');
  for (const e of root.querySelectorAll('.epn')) if (e.offsetParent && e.scrollWidth > e.clientWidth + 2) bad.push(e.id + ' contenu coupé en largeur');
  return bad; };
const SEL = 'section.box, .bar, #eFlow .efc, .epn, #eStep, .edev, #eSrcNote, #eChain';
const TXT = 'A relay is an electrically operated switch.\nAn electromagnet pulls a contact to open or close a circuit.\nThe cat is sleeping on the sofa.';
(async () => {
  const launch = gpu => chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', ...(gpu ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader'] : [])] });
  let b = await launch(false);
  const mk = async (file, opt = {}) => { const ctx = await b.newContext(opt.ctx || { viewport: { width: 1366, height: 900 } }); if (opt.lang) await ctx.addInitScript(l => localStorage.setItem('nexus.lang', l), opt.lang);
    const p = await ctx.newPage(); const errs = [], net = []; p.on('pageerror', e => errs.push(e.message)); ctx.on('request', r => { if (!/^(file|blob|data):/.test(r.url())) net.push(r.url()); });
    await p.goto('file://' + file); await p.waitForFunction(() => X.persist !== null); await p.waitForTimeout(800); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await p.setInputFiles('#fileInput', RT); await p.click('[data-mode=embed]'); await p.fill('#eTexts', TXT); return {ctx, p, errs, net}; };
  const loadEnc = async p => { await p.evaluate(() => { importTarget = 'minilm'; encActive = 'minilm'; renderAll(); }); await p.setInputFiles('#fileInput', MI); await p.evaluate(() => { encActive = 'minilm'; renderAll(); }); await p.click('#eBtnLoad'); await p.waitForFunction(() => E.phase === 'ready', null, {timeout: 180000}); await p.waitForTimeout(200); };
  const card = p => p.evaluate(() => ({path: document.getElementById('ePath')?.innerText.replace(/\n/g, ' | ').replace(/[\u202f\u00a0]/g, ' '), etape: document.getElementById('eStep')?.innerText.replace(/[\u202f\u00a0]/g, ' '), calcul: document.querySelector('#eFlow .edev')?.innerText.replace(/\n/g, ' '), titre_cpu: document.getElementById('eCpuTtl')?.textContent || document.querySelector('#eCpu>.ttl').textContent}));
  const textes = {};
  // ---------- AVANT (3.10) ----------
  { const {ctx, p, errs} = await mk(before); await loadEnc(p); await p.click('#eRun'); await p.waitForFunction(() => E.last, null, {timeout: 60000}); await p.waitForTimeout(300);
    textes.avant_carte_chaine = await p.evaluate(() => document.getElementById('eFlow').innerText.replace(/\n+/g, ' | ')); textes.avant_titre_cpu = await p.evaluate(() => document.querySelector('#eCpu>.ttl').textContent);
    ok('AVANT-3.10 pas de chemin des flux ni de choix CPU/GPU pour l\'encodeur', !(await p.$('#ePath')) && !(await p.$('[data-encdev]')), textes.avant_carte_chaine);
    await (await p.$('#eFlow')).screenshot({path: outDir + '/avant-3.10-carte-chaine.png'}); await p.screenshot({path: outDir + '/avant-3.10-embedding.png'});
    ok('AVANT-3.10 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  // ---------- APRÈS (3.11), Chrome sans WebGPU ----------
  let cpuVec;
  { const {ctx, p, errs, net} = await mk(after);
    const c0 = await card(p); textes.apres_avant_chargement = c0;
    ok('A-01 avant chargement : chemin à « — », étape en attente, mode CPU par défaut', /^① SOURCE \| — /.test(c0.path) && /Étape : en attente · ▶ Encoder/.test(c0.etape) && /● CPU/.test(c0.calcul) && /mode choisi : CPU · appareil : — \(encodeur non chargé\)/.test(c0.calcul), c0);
    await p.click('[data-encdev=webgpu]'); const c1 = await card(p); textes.apres_gpu_choisi = c1.calcul;
    ok('A-02 mode GPU choisi : annoncé avec le repli sur CPU, mémorisé', /● GPU/.test(c1.calcul) && /mode choisi : GPU · appareil : — \(encodeur non chargé\) · repli sur CPU si le GPU est indisponible/.test(c1.calcul) && await p.evaluate(() => localStorage.getItem('nexus.encDevice')) === 'webgpu', c1.calcul);
    await loadEnc(p); const c2 = await card(p); textes.apres_gpu_repli = c2;
    ok('A-03 GPU demandé, aucun adaptateur : repli CPU avec la raison exacte', /mode : GPU · appareil utilisé : CPU · WASM · 1 thread · repli : aucun adaptateur WebGPU fourni par le navigateur · essais : sans option → null/.test(c2.calcul) && /^▦ CPU/.test(c2.titre_cpu) && await p.evaluate(() => E.dev.used === 'wasm' && E.dev.requested === 'webgpu'), c2);
    await (await p.$('#eFlow')).screenshot({path: outDir + '/apres-3.11-1-gpu-repli-cpu.png'});
    // Encoder (similarité) : métriques
    await p.click('#eRun'); await p.waitForFunction(() => FP && !FP.run && E.last, null, {timeout: 60000}); await p.waitForTimeout(150);
    const c3 = await card(p), m = await p.evaluate(() => ({ms: E.last.ms, n: E.last.res.length, dim: E.last.res[0].dim, vec: Array.from(E.last.res[0].vec)})); cpuVec = m.vec; textes.apres_encodage_similarite = c3;
    const msTxt = Math.round(m.ms).toLocaleString('fr-FR').replace(/ | /g, ' ');
    ok('B-01 étape terminée : passages, dimension et temps mesurés (= E.last)', c3.etape.replace(/ | /g, ' ').includes('Terminé : 3 passage(s) · 384 dimensions · ' + msTxt + ' ms · CPU · WASM'), {etape: c3.etape, mesure_ms: m.ms});
    ok('B-02 chemin : Texte saisi → 3 passage(s) → 3 × 384 → Similarité (cette page)', /Texte saisi \| 1\d\d caractères/.test(c3.path) && /3 passage\(s\) \| une ligne = un passage/.test(c3.path) && /3 × 384 \| encodage [\d  ]+ ms · [\d  ]+ ms \/ passage · CPU · WASM/.test(c3.path) && /Similarité \(cette page\) \| matrice de similarité calculée, non conservée/.test(c3.path), c3.path);
    await p.screenshot({path: outDir + '/apres-3.11-2-encodage-cpu.png'}); await (await p.$('#eFlow')).screenshot({path: outDir + '/apres-3.11-2b-carte-encodage.png'});
    let o = await p.evaluate(overlap, {rootId: 'viewEmb', sel: SEL}); ok('B-03 aucun chevauchement (bureau 1366 × 900)', !o.length, o);
    // Destination Index : document long, étape en cours capturée
    await p.click('[data-mode=docs]'); await p.setInputFiles('#dFileInput', [DD + 'long.txt']); await p.waitForFunction(() => DOCS.length && DOCS[0].state === 'ready', null, {timeout: 20000});
    await p.click('.drow[data-doc] >> text=long.txt'); await p.click('#dToEmb'); await p.waitForTimeout(150);
    await p.evaluate(() => [...document.querySelectorAll('#efDst button')].find(x => /Index · RAG/.test(x.textContent)).click()); await p.waitForTimeout(100);
    await p.click('#eRun'); await p.waitForFunction(() => FP && FP.run && FP.step === 3 && FP.done >= 1, null, {timeout: 60000, polling: 20});
    const live = await card(p); textes.apres_index_en_cours = live; await (await p.$('#eFlow')).screenshot({path: outDir + '/apres-3.11-3-index-en-cours.png'});
    ok('C-01 pendant l\'indexation : étape en cours « ③ VECTEURS · encodage k / n » allumée', /Étape en cours : ③ VECTEURS · encodage \d+ \/ \d+/.test(live.etape) && await p.evaluate(() => document.getElementById('eP3').classList.contains('live')), live.etape);
    await p.waitForFunction(() => FP && !FP.run, null, {timeout: 180000}); await p.waitForTimeout(200);
    const c4 = await card(p), J = await p.evaluate(() => ({n: X.lastJob.n, enc: X.lastJob.ms.enc, store: X.lastJob.ms.store, docs: X.docs.length, chunks: X.chunks.length})); textes.apres_index_termine = c4; textes.apres_index_mesures = J;
    ok('C-02 après : chemin long.txt → n passages (découpage de l\'Index) → n × 384 → IndexedDB (+1 document, stockage mesuré)', new RegExp('long\\.txt \\| \\d[ \\d]* caractères').test(c4.path.replace(/ | /g, ' ')) && c4.path.includes(J.n + ' passage(s) | découpage de l\'Index :') && c4.path.includes(J.n + ' × 384') && /IndexedDB \| \+1 document · \d+ passage\(s\) · stockage [\d ,.]+ ms · index : 1 doc \/ \d+ pass\./.test(c4.path.replace(/ | /g, ' ')), {path: c4.path, J});
    ok('C-03 étape terminée avec le temps d\'encodage de l\'indexation', c4.etape.includes('Terminé : ' + J.n + ' passage(s) · 384 dimensions'), c4.etape);
    await p.screenshot({path: outDir + '/apres-3.11-4-index-termine.png'});
    o = await p.evaluate(overlap, {rootId: 'viewEmb', sel: SEL}); ok('C-04 aucun chevauchement (destination Index)', !o.length, o);
    // changement de mode pendant que l'encodeur est chargé
    await p.click('[data-encdev=wasm]'); const c5 = await card(p); textes.apres_changement_mode = c5.calcul;
    ok('D-01 mode changé encodeur chargé : appliqué au prochain chargement, annoncé', /prochain chargement : CPU \(Décharger puis Charger\)/.test(c5.calcul), c5.calcul);
    ok('D-02 aucune requête réseau', net.length === 0, net); ok('D-03 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  await b.close();
  // ---------- APRÈS (3.11), Chrome avec adaptateur WebGPU LOGICIEL (SwiftShader) ----------
  b = await launch(true);
  { const {ctx, p, errs} = await mk(after); await p.click('[data-encdev=webgpu]'); await loadEnc(p);
    await p.click('#eRun'); await p.waitForFunction(() => FP && !FP.run && E.last, null, {timeout: 180000}); await p.waitForTimeout(200);
    const c = await card(p), g = await p.evaluate(() => ({dev: E.dev, vec: Array.from(E.last.res[0].vec), ms: E.last.ms, cls: document.getElementById('eCpu').className})); textes.apres_gpu_logiciel = {...c, dev: g.dev};
    const diff = Math.max(...g.vec.map((x, i) => Math.abs(x - cpuVec[i])));
    ok('E-01 mode GPU : session WebGPU créée, adaptateur affiché comme LOGICIEL (pas un vrai GPU)', g.dev.used === 'webgpu' && /mode : GPU · appareil utilisé : GPU · WebGPU · google swiftshader \(adaptateur logiciel, pas un vrai GPU\)/.test(c.calcul), c.calcul);
    ok('E-02 carte de calcul en mode GPU (titre et couleur)', /^◆ GPU · ENCODEUR DOCUMENTAIRE · ONNX Runtime WebGPU/.test(c.titre_cpu) && /gpu/.test(g.cls), c.titre_cpu);
    ok('E-03 vecteurs GPU = vecteurs CPU (écart max < 1e-5)', diff < 1e-5, {ecart_max: diff});
    ok('E-04 étape terminée : appareil GPU · WebGPU, temps mesuré', /Terminé : 3 passage\(s\) · 384 dimensions · [\d  ]+ ms · GPU · WebGPU/.test(c.etape), c.etape);
    textes.ecart_vecteurs_gpu_cpu = diff;
    await p.screenshot({path: outDir + '/apres-3.11-5-gpu-logiciel.png'}); await (await p.$('#eFlow')).screenshot({path: outDir + '/apres-3.11-5b-carte-gpu-logiciel.png'});
    const o = await p.evaluate(overlap, {rootId: 'viewEmb', sel: SEL}); ok('E-05 aucun chevauchement (mode GPU)', !o.length, o);
    ok('E-06 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  await b.close(); b = await launch(false);
  // ---------- téléphone et anglais ----------
  for (const [n, opt] of [['tel-390', {ctx: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, deviceScaleFactor: 2}}], ['en-GB', {lang: 'en-GB'}], ['bureau-1366x768', {ctx: {viewport: {width: 1366, height: 768}}}]]) {
    const {ctx, p, errs} = await mk(after, opt); await p.click('[data-encdev=webgpu]'); await loadEnc(p); await p.click('#eRun'); await p.waitForFunction(() => FP && !FP.run && E.last, null, {timeout: 60000}); await p.waitForTimeout(250);
    const o = await p.evaluate(overlap, {rootId: 'viewEmb', sel: SEL}); ok(n + ' F-01 aucun chevauchement', !o.length, o);
    if (n === 'tel-390') { const small = await p.evaluate(() => [...document.querySelectorAll('[data-encdev]')].filter(e => e.getBoundingClientRect().height < 44).length); ok('tel-390 F-02 boutons CPU / GPU ≥ 44 px', small === 0, small); }
    if (n === 'en-GB') { const c = await card(p); textes.en_GB = c;
      ok('en-GB F-03 carte en anglais', /Typed text \| 1\d\d characters/.test(c.path) && /3 passage\(s\) \| one line = one passage/.test(c.path) && /Similarity \(this page\)/.test(c.path) && /^Done: 3 passage\(s\) · 384 dimensions/.test(c.etape) && /mode: GPU · device used: CPU · WASM · 1 thread · fallback: no WebGPU adapter provided by the browser · attempts:/.test(c.calcul) && !/caractères|Terminé|appareil|repli :|fourni|essais/.test(c.path + c.etape + c.calcul), c); }
    await (await p.$('#eFlow')).screenshot({path: outDir + '/apres-3.11-' + n + '-carte.png'});
    ok(n + ' F-04 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  await b.close();
  fs.writeFileSync(outDir + '/textes-avant-apres.json', JSON.stringify(textes, null, 1));
  for (const r of res) console.log(r[0], r[1], r[2] ? '· ' + r[2].slice(0, 600) : '');
  console.log(res.filter(r => r[0] === 'PASS').length + '/' + res.length + ' PASS');
})();

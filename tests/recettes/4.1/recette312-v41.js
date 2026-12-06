// VARIANTE 4.0 : chevauchements rognés au rectangle visible de #viewEmb (la vue défile, barre collante) ; ligne #eHw (ajout 4.0) retirée du texte comparé.
// Recette NEXUS 3.12 : carte d'encodage en mode GPU = mécanisme CPU ⇄ GPU, mesures réelles. Vrai MiniLM-L6 v2 (FP32).
// GPU : adaptateur LOGICIEL SwiftShader (Chrome --enable-unsafe-webgpu) : aucun vrai GPU dans ce conteneur.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const [before, after, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, {recursive: true});
const RT = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(f => '/root/enc/rt/' + f), MI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => '/root/enc/mini/' + f);
const res = []; const ok = (id, pass, info = '') => res.push([pass ? 'PASS' : 'FAIL', id, typeof info === 'string' ? info : JSON.stringify(info)]);
const check = () => { const root = document.getElementById('viewEmb'); const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; };
  const els = [...root.querySelectorAll('section.box, .bar, .egs, .egbar, .egleg, .eghead, #eCpu .stg, .epn')].filter(vis); const bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue; const V = root.getBoundingClientRect(), cl = r => ({left: r.left, right: r.right, top: Math.max(r.top, V.top, 0), bottom: Math.min(r.bottom, V.bottom, innerHeight)}), A = cl(a.getBoundingClientRect()), B = cl(b.getBoundingClientRect()); if (A.bottom <= A.top || B.bottom <= B.top) continue; if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) bad.push((a.id || a.className + ':' + a.textContent.slice(0, 18)) + ' × ' + (b.id || b.className + ':' + b.textContent.slice(0, 18))); }
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('défilement horizontal');
  const box = document.getElementById('eCpu').getBoundingClientRect();
  for (const e of document.querySelectorAll('#eGpuMech > *')) if (vis(e) && e.getBoundingClientRect().bottom > box.bottom + 1) bad.push('mécanisme hors de la carte');
  return bad; };
const clipped = () => [...document.querySelectorAll('#eCpu .stg, .egs')].filter(e => e.offsetParent && e.scrollHeight > e.clientHeight + 2).map(e => (e.id || e.className) + ' ' + e.scrollHeight + '>' + e.clientHeight);
const norm = s => s.replace(/[\d][\d  ,.]*/g, '#').replace(/\s+/g, ' ');
(async () => {
  const launch = gpu => chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', ...(gpu ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader'] : [])] });
  const run = async (b, file, dev, opt = {}) => { const ctx = await b.newContext(opt.ctx || { viewport: { width: 1366, height: 900 } }); if (opt.lang) await ctx.addInitScript(l => localStorage.setItem('nexus.lang', l), opt.lang);
    const p = await ctx.newPage(); const errs = [], net = []; p.on('pageerror', e => errs.push(e.message)); ctx.on('request', r => { if (!/^(file|blob|data):/.test(r.url())) net.push(r.url()); });
    await p.goto('file://' + file); await p.waitForFunction(() => X.persist !== null); await p.waitForTimeout(800); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await p.setInputFiles('#fileInput', RT); await p.click('[data-mode=embed]'); await p.click('[data-encdev=' + dev + ']');
    await p.evaluate(() => { importTarget = 'minilm'; encActive = 'minilm'; renderAll(); }); await p.setInputFiles('#fileInput', MI); await p.evaluate(() => { encActive = 'minilm'; renderAll(); });
    await p.click('#eBtnLoad'); await p.waitForFunction(() => E.phase === 'ready', null, {timeout: 180000});
    await p.click('#eRun'); await p.waitForFunction(() => FP && !FP.run && E.last, null, {timeout: 180000}); await p.waitForTimeout(4800);   // overlay des échanges refermé
    return {ctx, p, errs, net}; };
  const cardText = p => p.evaluate(() => (() => { const c = document.getElementById('eCpu').cloneNode(true); c.querySelector('#eHw')?.remove(); document.body.appendChild(c); c.style.position='absolute'; const t = c.innerText; c.remove(); return t; })().replace(/\n+/g, ' | '));
  const textes = {};
  let b = await launch(true);
  // ---------- AVANT (3.11) ----------
  { const {ctx, p, errs} = await run(b, before, 'webgpu'); textes.avant_carte_gpu = await cardText(p);
    await (await p.$('#eCpu')).screenshot({path: outDir + '/avant-3.11-carte-gpu.png'}); await p.screenshot({path: outDir + '/avant-3.11-embedding-gpu.png'});
    // 4.1 : l'hypothèse d'origine (« pas de CPU → GPU dans la carte ») était périmée : le mécanisme ②/④ fait partie de la carte GPU
    // depuis la 3.12, et l'échec se reproduit sur la 4.0 non modifiée. Règle remplacée, plus stricte :
    // titre GPU ; mécanisme à 5 étapes présent ; hors mécanisme, la carte garde le même contenu que le mode CPU.
    { const g = textes.avant_carte_gpu, mech = /② CPU → GPU[\s\S]*?⑤ CPU/.test(g);
      const hors = g.replace(/① CPU[\s\S]*?⑤ CPU[^|]*\|[^|]*\|/, '');
      ok('AVANT-3.11 mode GPU : titre GPU, mécanisme CPU ⇄ GPU à 5 étapes, reste de la carte sans « CPU → GPU »', /^◆ GPU · ENCODEUR DOCUMENTAIRE/.test(g) && mech && /④ GPU → CPU/.test(g) && /TOKENIZER/.test(hors) && /VECTEUR/.test(hors) && !/CPU → GPU/.test(hors), {titre: /^◆ GPU/.test(g), mecanisme: mech, hors: hors.slice(0, 160)}); }
    ok('AVANT-3.11 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  // ---------- APRÈS (3.12), GPU logiciel ----------
  let gpuVec;
  { const {ctx, p, errs, net} = await run(b, after, 'webgpu');
    const d = await p.evaluate(() => { const r = E.last.res[E.sel]; return {dev: E.dev, ms: r.ms, loc: r.loc, bytes: r.bytes, T: r.T, dim: r.dim, dims: r.dims, vec: Array.from(r.vec), hidden: document.getElementById('eGpuMech').hidden, cls: document.getElementById('eCpu').className,
      head: document.querySelector('.eghead').innerText, steps: [...document.querySelectorAll('.egs')].map(e => e.innerText.replace(/\n+/g, ' | ')), leg: document.querySelector('.egleg').innerText, rows: document.querySelector('.egrows')?.innerText,
      bar: [...document.querySelectorAll('.egbar i')].map(i => i.className + ' ' + i.style.width)}; });
    gpuVec = d.vec; textes.apres_gpu = {entete: d.head, etapes: d.steps, repartition: d.leg, par_texte: d.rows, barre: d.bar, mesures_worker: {ms: d.ms, octets: d.bytes, sortie: d.loc}};
    textes.apres_carte_gpu = await cardText(p);
    const f = v => v.toLocaleString('fr-BE', {maximumFractionDigits: v < 10 ? 1 : 0}).replace(/[  ]/g, ' ');
    ok('A-01 mode GPU : bloc mécanisme visible, carte en mode GPU', !d.hidden && /gpumode/.test(d.cls) && d.dev.used === 'webgpu', d.cls);
    ok('A-02 adaptateur WebGPU nommé et signalé logiciel', /^Adaptateur WebGPU : google · swiftshader · adaptateur logiciel : le CPU imite un GPU, les temps ne représentent pas un vrai GPU/.test(d.head), d.head);
    ok('A-03 la sortie de l\'encodeur reste sur le GPU puis est copiée (gpu-buffer → CPU)', d.loc === 'gpu-buffer' && d.ms.dl != null, {loc: d.loc, ms: d.ms});
    const S = d.steps.map(s => s.replace(/[  ]/g, ' '));
    ok('A-04 ① CPU : tokens + tenseurs, temps = mesure du worker', S[0].startsWith('① CPU | découpage en tokens + tenseurs int64 | ' + f(d.ms.tok) + ' ms | ' + d.T + ' IDs'), {texte: S[0], ms: d.ms.tok});
    ok('A-05 ② CPU → GPU : envoi + lancement, temps mesuré, taille des tenseurs d\'entrée (3 × T × 8 o)', S[1].startsWith('② CPU → GPU | envoi des tenseurs + lancement du calcul | ' + f(d.ms.fwd) + ' ms | ') && d.bytes.up === 3 * d.T * 8 && S[1].includes(d.bytes.up + ' o (IDs, masque, types)'), {texte: S[1], octets: d.bytes.up});
    ok('A-06 ③ GPU : couches de l\'encodeur, temps seul non mesuré (dit tel quel)', S[2] === '③ GPU | 6 couches de l\'encodeur (attention + MLP) | non mesuré seul | compris dans ② et ④', S[2]);
    ok('A-07 ④ GPU → CPU : attente + copie, temps mesuré, taille T × 384 × 4 o', S[3].startsWith('④ GPU → CPU | attente de fin du calcul + copie du résultat | ' + f(d.ms.dl) + ' ms | [1×' + d.T + '×384] float32 · ') && d.bytes.down === d.T * 384 * 4, {texte: S[3], octets: d.bytes.down});
    ok('A-08 ⑤ CPU : pooling + L2, temps mesuré', S[4].startsWith('⑤ CPU | pooling + normalisation L2 | ' + f(d.ms.pool) + ' ms | 384 dim'), {texte: S[4], ms: d.ms.pool});
    const pcts = [...d.leg.matchAll(/\(([\d,]+) %\)/g)].map(m => parseFloat(m[1].replace(',', '.'))), sum = pcts.reduce((a, x) => a + x, 0);
    ok('A-09 répartition du temps : 4 parts, total ≈ 100 %, barre proportionnelle', pcts.length === 4 && Math.abs(sum - 100) < 0.6 && d.bar.length === 4, {legende: d.leg, somme: sum, barre: d.bar});
    ok('A-10 temps par texte affichés (le 1er inclut la première exécution)', /Par texte, ① · ② · ④ · ⑤ : n°1 .* ; n°2 .* ; n°3 .*le 1er passage inclut la première exécution sur le GPU/.test(d.rows), d.rows);
    let o = await p.evaluate(check), c = await p.evaluate(clipped); ok('A-11 aucun chevauchement, rien de coupé (1366 × 900)', !o.length && !c.length, {o, c});
    await (await p.$('#eCpu')).screenshot({path: outDir + '/apres-3.12-1-carte-gpu.png'}); await p.screenshot({path: outDir + '/apres-3.12-1b-embedding-gpu.png'});
    await p.click('#eSim tr:nth-child(3), .simt tr:nth-child(3)').catch(() => {}); await p.waitForTimeout(200);
    const sel2 = await p.evaluate(() => ({sel: E.sel, leg: document.querySelector('.egleg').innerText}));
    ok('A-12 choix d\'un autre texte dans la matrice : répartition de ce texte', sel2.sel >= 1 && new RegExp('Répartition \\(texte ' + (sel2.sel + 1) + '\\)').test(sel2.leg), sel2);
    ok('A-13 aucune requête réseau', !net.length, net); ok('A-14 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  // 1366 × 768 et anglais, GPU logiciel
  for (const [n, opt] of [['bureau-1366x768', {ctx: {viewport: {width: 1366, height: 768}}}], ['en-GB', {lang: 'en-GB'}], ['tel-390', {ctx: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, deviceScaleFactor: 2}}]]) {
    const {ctx, p, errs} = await run(b, after, 'webgpu', opt);
    const o = await p.evaluate(check), c = await p.evaluate(clipped); ok(n + ' B-01 aucun chevauchement, rien de coupé', !o.length && !c.length, {o, c});
    if (n === 'en-GB') { const t = await p.evaluate(() => document.getElementById('eGpuMech').innerText.replace(/\n+/g, ' | ')); textes.en_GB_gpu = t;
      ok('en-GB B-02 mécanisme en anglais', /WebGPU adapter: google · swiftshader · software adapter: the CPU imitates a GPU/.test(t) && /tokenization \+ int64 tensors/.test(t) && /tensor upload \+ compute launch/.test(t) && /not measured alone/.test(t) && /wait for compute end \+ result copy/.test(t) && /Split \(text 1\)/.test(t) && !/découpage|attente|copie|Répartition|couches/.test(t), t); }
    await (await p.$('#eCpu')).screenshot({path: outDir + '/apres-3.12-' + n + '-carte-gpu.png'}); if (n === 'bureau-1366x768') await p.screenshot({path: outDir + '/apres-3.12-' + n + '-embedding.png'});
    ok(n + ' B-03 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  await b.close();
  // ---------- CPU : carte inchangée ; GPU demandé sans adaptateur : repli = carte CPU ----------
  b = await launch(false);
  { const r1 = await run(b, before, 'wasm'), t1 = await cardText(r1.p); await (await r1.p.$('#eCpu')).screenshot({path: outDir + '/avant-3.11-carte-cpu.png'}); await r1.ctx.close();
    const r2 = await run(b, after, 'wasm'), t2 = await cardText(r2.p), v2 = await r2.p.evaluate(() => Array.from(E.last.res[E.sel].vec)); await (await r2.p.$('#eCpu')).screenshot({path: outDir + '/apres-3.12-2-carte-cpu.png'});
    textes.avant_carte_cpu = t1; textes.apres_carte_cpu = t2;
    ok('C-01 mode CPU : carte identique à la 3.11 (mêmes textes, chiffres mis à part)', norm(t1) === norm(t2) && await r2.p.evaluate(() => document.getElementById('eGpuMech').hidden), {avant: norm(t1).slice(0, 200), apres: norm(t2).slice(0, 200)});
    const diff = Math.max(...v2.map((x, i) => Math.abs(x - gpuVec[i])));
    ok('C-02 vecteurs GPU (logiciel) = vecteurs CPU, écart < 1e-5', diff < 1e-5, {ecart_max: diff}); textes.ecart_gpu_cpu = diff;
    ok('C-03 aucune erreur JavaScript (CPU)', !r2.errs.length, r2.errs); await r2.ctx.close();
    const r3 = await run(b, after, 'webgpu'), d3 = await r3.p.evaluate(() => ({used: E.dev.used, hidden: document.getElementById('eGpuMech').hidden, dev: document.getElementById('eDev').innerText}));
    ok('C-04 GPU demandé sans adaptateur : repli CPU, la carte reste en affichage CPU', d3.used === 'wasm' && d3.hidden && /repli : aucun adaptateur WebGPU/.test(d3.dev), d3);
    ok('C-05 aucune erreur JavaScript (repli)', !r3.errs.length, r3.errs); await r3.ctx.close(); }
  await b.close();
  fs.writeFileSync(outDir + '/textes-avant-apres.json', JSON.stringify(textes, null, 1));
  for (const r of res) console.log(r[0], r[1], r[2] ? '· ' + r[2].slice(0, 600) : '');
  console.log(res.filter(r => r[0] === 'PASS').length + '/' + res.length + ' PASS');
})();

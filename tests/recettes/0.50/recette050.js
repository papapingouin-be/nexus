// Recette NEXUS 0.50 — embedding documentaire. Chromium (Playwright), file://, vrais workers.
// Encodeurs : all-MiniLM-L6-v2 RÉEL (poids FP32 du modèle sentence-transformers, export ONNX), sa quantification INT8 faite localement pour le test,
// et un PACK DE TEST encodeur à poids aléatoires avec tokenizer de la famille XLM-R (chemin E5 : préfixes).
// Référence indépendante : tokenizers (Rust) + onnxruntime (Python) + numpy sur les mêmes fichiers.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const DIR = __dirname, HTML = process.argv[2] || path.join(DIR, 'nexus-v0.50.html');
const VER = process.env.VER || '0.50';
const SHOTS = path.join(DIR, 'shots050'); fs.mkdirSync(SHOTS, { recursive: true });
const RT = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(f => path.join(DIR, 'modelsdir', f));
const LLM = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'model_q4.onnx'].map(f => path.join(DIR, 'modelsdir', f));
const PK = (d, w) => ['config.json', 'tokenizer.json', 'tokenizer_config.json'].map(f => path.join(DIR, d, f)).concat([path.join(DIR, d, w)]);
const results = [];
const rec = (id, status, proof) => { results.push({ id, status, proof }); console.log(`${status.padEnd(12)} ${id} — ${proof}`); };
const ref = (dir, w, max, prefix, texts) => JSON.parse(cp.execFileSync('python3', ['-I', path.join(DIR, '..', 'scripts', 'ref_embed.py'), path.join(DIR, dir), w, String(max), prefix], { input: texts.join('\n') }).toString());
const maxAbs = (a, b) => a.reduce((m, x, i) => Math.max(m, Math.abs(x - b[i])), 0);
const cos = (a, b) => { let s = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return s / Math.sqrt(na * nb); };
const EX = ['A relay is an electrically operated switch.', 'An electromagnet pulls a contact to open or close a circuit.', 'The cat is sleeping on the sofa.', 'Un relais est un interrupteur commandé électriquement.', 'Paris is the capital of France.'];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [], net = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  ctx.on('request', r => { const u = r.url(); if (!/^(file|blob|data):/.test(u)) net.push(u); });
  page.on('worker', w => { w.on('console', m => { if (m.type() === 'error') errors.push('worker: ' + m.text()); }); });
  const ev = (f, a) => page.evaluate(f, a);
  const waitE = async (re, ms = 120000) => page.waitForFunction(r => new RegExp(r).test(document.getElementById('ePhase').textContent), re.source, { timeout: ms });
  const geom = async (view, ids) => ev(([view, ids]) => {
    const W = innerWidth, H = innerHeight, out = [];
    for (const id of ids) { const r = document.getElementById(id).getBoundingClientRect(); if (r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || r.top < -1 || r.width < 2 || r.height < 2) out.push(id + ' hors cadre ' + JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))); }
    const boxes = [...document.querySelectorAll('#' + view + ' > .top > .box, #' + view + ' > .box, #' + view + ' > .io > .box')].map(e => [e.id, e.getBoundingClientRect()]);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, A] = boxes[i], [b, B] = boxes[j]; if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) out.push('chevauchement ' + a + '/' + b); }
    if (document.documentElement.scrollWidth > W + 1) out.push('défilement horizontal');
    for (const e of document.querySelectorAll('#' + view + ' .stg, #' + view + ' .cell')) if (e.offsetParent && e.scrollHeight > e.clientHeight + 2) out.push((e.id || e.className) + ' contenu coupé ' + e.scrollHeight + '>' + e.clientHeight);
    return out;
  }, [view, ids]);
  const EIDS = ['eStorage', 'eRam', 'eCpu', 'eInBox', 'eSimBox', 'eRun', 'eBtnVec', 'eBtnArch', 'eTexts', 'eSim'];

  await page.goto('file://' + HTML); await page.waitForTimeout(400);
  // EMB-NAV
  await page.click('#modes button[data-mode=embed]'); await page.waitForTimeout(200);
  let g = await geom('viewEmb', EIDS);
  const nav = await ev(() => ({ inf: document.getElementById('viewInfer').hidden, emb: document.getElementById('viewEmb').hidden, acq: document.getElementById('viewAcq').hidden, run: document.getElementById('eRun').disabled, hint: document.getElementById('eHint').textContent, title: document.title }));
  await page.screenshot({ path: path.join(SHOTS, '30-embedding-repos.png') });
  rec('EMB-NAV', nav.inf && !nav.emb && nav.acq && nav.run && g.length === 0 && nav.title.includes(VER) ? 'PASS' : 'FAIL', `vue Embedding seule visible, ▶ désactivé sans encodeur, consigne « ${nav.hint} », géométrie ${g.length ? g.join('; ') : 'OK'}`);

  // EMB-DISK : pack incomplet puis complet (MiniLM réel FP32, dans minilm/)
  await page.setInputFiles('#fileInput', RT);
  await ev(() => { importTarget = 'minilm'; });
  await page.setInputFiles('#fileInput', PK('minilm_real', 'model.onnx').slice(0, 3));
  const inc = await ev(() => ({ load: document.getElementById('eBtnLoad').disabled, hint: document.getElementById('eHint').textContent }));
  await ev(() => { importTarget = 'minilm'; });
  await page.setInputFiles('#fileInput', [path.join(DIR, 'minilm_real', 'model.onnx')]);
  const inc2 = await ev(() => ({ load: document.getElementById('eBtnLoad').disabled, line: document.getElementById('ePackLines').textContent }));
  rec('EMB-DISK', inc.load && /model_quantized\.onnx/.test(inc.hint) && !inc2.load && /FP32/.test(inc2.line) ? 'PASS' : 'FAIL', `sans poids : Charger désactivé, « ${inc.hint} » ; model.onnx (FP32) accepté à la place de model_quantized.onnx : « ${inc2.line.slice(0, 60)} »`);

  // EMB-LOAD-01 : MiniLM réel
  await page.click('#eBtnLoad'); await page.waitForTimeout(120); await page.screenshot({ path: path.join(SHOTS, '31-embedding-chargement.png') });
  await waitE(/PRÊT|ERREUR/);
  const ld = await ev(() => ({ phase: E.phase, info: E.info && { cfg: E.info.cfg, sha: E.info.sha, dtype: E.info.dtype, params: E.info.params.total, io: E.info.io, tokClass: E.info.tokClass }, wasm: E.wasm, ms: E.loadMs, llmWasm: S.wasm }));
  const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(DIR, 'minilm_real', 'model.onnx'))).digest('hex');
  const initCount = Number(cp.execFileSync('python3', ['-I', '-c', 'import onnx,numpy as np,sys;m=onnx.load(sys.argv[1]);print(sum(int(np.prod(t.dims)) for t in m.graph.initializer if t.name!="embeddings.position_ids"))', path.join(DIR, 'minilm_real', 'model.onnx')]).toString());
  rec('EMB-LOAD-01', ld.phase === 'ready' && ld.info.cfg.layers === 6 && ld.info.cfg.hidden === 384 && ld.info.sha === sha && ld.info.dtype === 'fp32' ? 'PASS' : 'FAIL', `MiniLM-L6 v2 réel (FP32) prêt en ${(ld.ms / 1000).toFixed(2)} s ; config 6 couches, d=384 ; SHA-256 lu par le worker = sha256sum (${sha.slice(0, 16)}…) ; graphe : entrées ${ld.info.io.inputs.join(', ')} → ${ld.info.io.outputs.join(', ')} ; tokenizer ${ld.info.tokClass} ; WASM encodeur ${ld.wasm} o ; aucun LLM chargé (WASM LLM ${ld.llmWasm})`);
  rec('EMB-PARAM', ld.info.params === initCount ? 'PASS' : 'FAIL', `paramètres estimés depuis config.json (formule BERT sans pooler) ${ld.info.params} = somme des initialiseurs du graphe ONNX ${initCount} (hors tampon position_ids)`);

  // EMB-01 : vecteurs réels vs référence Python
  await page.click('#eExamples'); await page.click('#eRun'); await waitE(/PRÊT/);
  await page.waitForTimeout(2700); await page.screenshot({ path: path.join(SHOTS, '32-embedding-resultats.png') });
  const nx = await ev(() => E.last.res.map(r => ({ ids: r.ids, vec: Array.from(r.vec), T: r.T, dim: r.dim, normPre: r.normPre, libDiff: r.libDiff, dims: r.dims })));
  const rf = ref('minilm_real', 'model.onnx', 256, '', EX);
  const idsOK = nx.every((r, i) => JSON.stringify(r.ids) === JSON.stringify(rf[i].ids));
  const vDiff = Math.max(...nx.map((r, i) => maxAbs(r.vec, rf[i].vec)));
  rec('EMB-01 (vecteurs réels)', idsOK && vDiff < 1e-4 && nx.every(r => r.dim === 384 && r.dims[2] === 384) ? 'PASS' : 'FAIL', `5 textes : IDs identiques à tokenizers (Python) : ${idsOK} ; sortie [1, T, 384] ; écart max. des vecteurs avec onnxruntime+numpy (Python) : ${vDiff.toExponential(2)} ; normes avant normalisation ${nx.map(r => r.normPre.toFixed(3)).join(', ')}`);
  // EMB-02 : cosinus
  const C = await ev(() => { const V = E.last.res.map(r => r.vec); return V.map(a => V.map(b => cosine(a, b))); });
  let cDiff = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) cDiff = Math.max(cDiff, Math.abs(C[i][j] - cos(rf[i].vec, rf[j].vec)));
  const chk = await ev(() => embChecks());
  const shown = await ev(() => document.querySelector('#eSim .simt tr[data-row="0"] td').nextElementSibling.textContent);
  rec('EMB-02 (cosinus)', cDiff < 1e-5 && chk.normErr < 1e-6 && chk.selfErr < 1e-6 && chk.symErr < 1e-7 && chk.dotErr < 1e-6 && C[0][1] > C[0][2] && shown === C[0][1].toFixed(3) ? 'PASS' : 'FAIL', `matrice 5×5 = référence Python à ${cDiff.toExponential(1)} près ; |v|−1 ≤ ${chk.normErr.toExponential(1)}, cos(a,a)−1 ≤ ${chk.selfErr.toExponential(1)}, symétrie ${chk.symErr.toExponential(1)}, a·b − cos ${chk.dotErr.toExponential(1)} ; relais~électroaimant ${C[0][1].toFixed(3)} > relais~chat ${C[0][2].toFixed(3)} ; relais EN~FR ${C[0][3].toFixed(3)} ; affiché « ${shown} »`);
  rec('EMB-03 (bibliothèque)', chk.lib < 1e-6 ? 'PASS' : 'FAIL', `écart max. entre le pooling/normalisation de NEXUS et mean_pooling + normalize de Transformers.js : ${chk.lib.toExponential(2)}`);
  // EMB-04 : déterminisme
  await page.click('#eRun'); await waitE(/PRÊT/);
  const nx2 = await ev(() => E.last.res.map(r => Array.from(r.vec)));
  const same = nx2.every((v, i) => v.every((x, j) => x === nx[i].vec[j]));
  rec('EMB-04 (reproductible)', same ? 'PASS' : 'FAIL', `même texte, même encodeur : vecteurs identiques bit à bit sur un second encodage : ${same}`);
  // EMB-05 : troncature
  const long = Array.from({ length: 120 }, (_, i) => 'relay contact number ' + i).join(', ');
  await page.fill('#eTexts', long); await page.click('#eRun'); await waitE(/PRÊT/);
  const tr = await ev(() => ({ T: E.last.res[0].T, Tf: E.last.res[0].Tfull, note: document.getElementById('eTokNote').textContent }));
  const rfl = ref('minilm_real', 'model.onnx', 256, '', [long]);
  const nxl = await ev(() => Array.from(E.last.res[0].vec));
  rec('EMB-05 (troncature)', tr.T === 256 && tr.Tf > 256 && /tronqué/.test(tr.note) && maxAbs(nxl, rfl[0].vec) < 1e-4 ? 'PASS' : 'FAIL', `texte de ${tr.Tf} tokens tronqué à ${tr.T} (limite 256 de la carte du modèle), signalé « ${tr.note} » ; vecteur = référence tronquée (écart ${maxAbs(nxl, rfl[0].vec).toExponential(1)})`);
  await page.fill('#eTexts', EX.join('\n')); await page.click('#eRun'); await waitE(/PRÊT/); await page.waitForTimeout(300);
  // EMB-UI
  g = await geom('viewEmb', EIDS);
  rec('EMB-UI (1366×768)', g.length === 0 ? 'PASS' : 'FAIL', g.length ? g.join('; ') : 'aucun débordement, chevauchement ni coupure');
  await page.setViewportSize({ width: 1700, height: 900 }); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, '33-embedding-1700.png') });
  g = await geom('viewEmb', EIDS);
  rec('EMB-UI (1700×900)', g.length === 0 ? 'PASS' : 'FAIL', g.length ? g.join('; ') : 'aucun débordement, chevauchement ni coupure');
  await page.setViewportSize({ width: 1366, height: 768 });
  // Inspecteurs
  for (const [b, name] of [['#eBtnVec', '34-vecteurs'], ['#eBtnArch', '35-architecture-encodeur'], ['#eCard', '36-catalogue-encodeurs']]) { await page.click(b); await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); await page.click('#modalClose'); }
  const ins = await ev(() => document.getElementById('modal').open);
  rec('EMB-INSPECT', !ins && errors.length === 0 ? 'PASS' : 'FAIL', 'inspecteurs Vecteurs, Architecture, Catalogue encodeurs ouverts et fermés sans erreur');

  // EMB-06 : coexistence avec le LLM (deux workers, deux mémoires WASM)
  await page.click('#modes button[data-mode=infer]');
  await ev(() => { importTarget = 'smol'; });
  await page.setInputFiles('#fileInput', LLM);
  await page.click('#btnLoad'); await page.waitForFunction(() => /PRÊT/.test(document.getElementById('phase').textContent), null, { timeout: 120000 });
  await ev(() => { gen.max = 20; });
  await page.click('#run'); await page.waitForFunction(() => /TERMINÉ/.test(document.getElementById('phase').textContent), null, { timeout: 60000 });
  const co = await ev(() => ({ llm: S.loaded, n: R.outIds.length, enc: E.loaded, llmW: S.wasm, encW: E.wasm, meas: measures().filter(r => r.grp === 'Encodeur').map(r => r.name + '=' + r.v) }));
  await page.click('#modes button[data-mode=embed]'); await page.click('#eRun'); await waitE(/PRÊT/);
  const co2 = await ev(() => ({ enc: E.loaded, n: E.last.res.length, meta: document.getElementById('eRamMeta').textContent }));
  await page.click('#eBtnLoad'); await waitE(/DÉCHARGÉ/);
  const co3 = await ev(() => ({ llm: S.loaded, enc: E.loaded, phase: S.phase }));
  rec('EMB-06 (coexistence)', co.llm === 'smol' && co.n > 0 && co.enc === 'minilm' && co2.n === 5 && co3.llm === 'smol' && !co3.enc && co3.phase === 'ready' ? 'PASS' : 'FAIL', `LLM (pack de test) et encodeur chargés ensemble : génération de ${co.n} IDs, puis 5 vecteurs ; RAM : « ${co2.meta} » ; déchargement de l'encodeur sans effet sur le LLM (toujours ${co3.llm}, phase ${co3.phase}) ; registre : ${co.meas.slice(0, 3).join(' · ')}`);

  // EMB-07 : INT8 (quantification locale de test du même modèle)
  await ev(() => { importTarget = 'minilm'; packFiles(packById('minilm')).delete('model.onnx'); });
  await page.setInputFiles('#fileInput', [path.join(DIR, 'minilm_q8', 'model_quantized.onnx')]);
  await page.click('#eBtnLoad'); await waitE(/PRÊT|ERREUR/);
  const q8 = await ev(() => ({ dtype: E.info?.dtype, w: E.info?.weight, size: E.info?.size }));
  await page.click('#eRun'); await waitE(/PRÊT/);
  const nq = await ev(() => E.last.res.map(r => Array.from(r.vec)));
  const cq = nq.map((v, i) => cos(v, nx[i].vec));
  const Cq = nq.map(a => nq.map(b => cos(a, b)));
  rec('EMB-07 (INT8)', q8.dtype === 'q8' && q8.w === 'model_quantized.onnx' && Math.min(...cq) > 0.95 && Cq[0][1] > Cq[0][2] ? 'PASS' : 'FAIL', `model_quantized.onnx (${(q8.size / 1e6).toFixed(1)} Mo, quantification dynamique faite localement avec onnxruntime, PAS le fichier Xenova) chargé en dtype q8 ; cosinus INT8 vs FP32 par texte : ${cq.map(x => x.toFixed(4)).join(', ')} ; classement conservé (${Cq[0][1].toFixed(3)} > ${Cq[0][2].toFixed(3)})`);
  await page.click('#eBtnLoad'); await waitE(/DÉCHARGÉ/);

  // EMB-08 : chemin E5 (préfixes) sur pack de test XLM-R
  await ev(() => { importTarget = 'e5small'; encActive = 'e5small'; renderAll(); });
  await page.setInputFiles('#fileInput', PK('encpack_e5test', 'onnx/model_quantized.onnx'));
  await ev(() => { encActive = 'e5small'; renderAll(); });
  await page.click('#eBtnLoad'); await waitE(/PRÊT|ERREUR/);
  const e5 = await ev(() => ({ phase: E.phase, tok: E.info?.tokClass, layers: E.info?.cfg.layers }));
  const T2 = ['how does a relay work', 'Un relais est un interrupteur commandé électriquement.'];
  await page.fill('#eTexts', T2.join('\n'));
  const roles = {};
  for (const role of ['query', 'passage', 'none']) {
    await page.selectOption('#eRole', role); await page.click('#eRun'); await waitE(/PRÊT/);
    roles[role] = await ev(() => E.last.res.map(r => ({ full: r.full, ids: r.ids, vec: Array.from(r.vec), pieces: r.pieces })));
  }
  const rq = ref('encpack_e5test', 'onnx/model_quantized.onnx', 512, 'query: ', T2), rp = ref('encpack_e5test', 'onnx/model_quantized.onnx', 512, 'passage: ', T2);
  const e5ok = roles.query[0].full === 'query: ' + T2[0] && roles.passage[1].full === 'passage: ' + T2[1] && roles.none[0].full === T2[0] &&
    roles.query.every((r, i) => JSON.stringify(r.ids) === JSON.stringify(rq[i].ids) && maxAbs(r.vec, rq[i].vec) < 1e-5) && roles.passage.every((r, i) => JSON.stringify(r.ids) === JSON.stringify(rp[i].ids) && maxAbs(r.vec, rp[i].vec) < 1e-5);
  await page.screenshot({ path: path.join(SHOTS, '37-e5-pack-de-test.png') });
  rec('EMB-08 (E5 : préfixes, pack de test)', e5.phase === 'ready' && e5ok ? 'PASS' : 'FAIL', `tokenizer ${e5.tok} (famille XLM-R, comme E5) ; texte envoyé « ${roles.query[0].full} » / « ${roles.passage[1].full.slice(0, 30)}… » / sans préfixe ; IDs et vecteurs = référence Python avec le même préfixe ; tokens « ${roles.query[0].pieces.slice(0, 6).join(' ')} … » ; poids ALÉATOIRES : ne valide pas les vecteurs E5`);
  await page.click('#eBtnLoad'); await waitE(/DÉCHARGÉ/);

  // EMB-09 : ONNX corrompu
  await ev(() => { importTarget = 'minilm'; encActive = 'minilm'; });
  await page.setInputFiles('#fileInput', [path.join(DIR, 'corrupt', 'model_q4.onnx')].map(f => f)); // ignoré (nom inconnu pour un encodeur)
  fs.mkdirSync(path.join(DIR, 'corrupt_enc'), { recursive: true }); fs.writeFileSync(path.join(DIR, 'corrupt_enc', 'model_quantized.onnx'), fs.readFileSync(path.join(DIR, 'minilm_q8', 'model_quantized.onnx')).subarray(0, 4000));
  await page.setInputFiles('#fileInput', [path.join(DIR, 'corrupt_enc', 'model_quantized.onnx')]);
  const errN = errors.length;
  await page.click('#eBtnLoad'); await waitE(/PRÊT|ERREUR/);
  const bad = await ev(() => ({ phase: E.phase, loaded: E.loaded, run: document.getElementById('eRun').disabled, load: document.getElementById('eBtnLoad').disabled, hint: document.getElementById('eHint').textContent }));
  errors.length = errN;
  rec('EMB-09 (encodeur corrompu)', bad.phase === 'error' && !bad.loaded && bad.run && !bad.load ? 'PASS' : 'FAIL', `ONNX tronqué : phase ${bad.phase}, aucune session, ▶ désactivé, Charger réactivé ; « ${bad.hint.slice(0, 120)} »`);

  await page.setViewportSize({ width: 900, height: 800 }); await page.waitForTimeout(200);
  const narrow = await ev(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const wide = await ev(() => [...document.querySelectorAll('body *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map(e => e.id || e.className));
  await page.screenshot({ path: path.join(SHOTS, '38-embedding-900.png'), fullPage: true });
  rec('EMB-UI (900 px)', narrow ? 'PASS' : 'FAIL', 'une colonne, sans défilement horizontal' + (wide.length ? ' · dépassent : ' + wide.join(', ') : ''));
  rec('OFF-01*', net.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales émises : ${net.length}${net.length ? ' → ' + net.slice(0, 5).join(', ') : ''}`);
  rec('ERR', errors.length === 0 ? 'PASS' : 'FAIL', `erreurs JS/console (hors EMB-09) : ${errors.length}${errors.length ? ' → ' + errors.slice(0, 5).join(' | ') : ''}`);
  fs.writeFileSync(path.join(DIR, 'recette050.json'), JSON.stringify(results, null, 1));
  await browser.close();
})().catch(e => { console.error('ÉCHEC DU SCRIPT', e); process.exit(1); });

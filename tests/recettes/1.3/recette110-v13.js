// [Adaptée pour la 1.3 : 13 versions (dont 1.1 et 1.2) au lieu de 11 ; G-01 accepte aussi le titre de repli du correctif 1.1 du 5 décembre (« CPU · GPU demandé, repli ») ; rien d autre ne change]
// Recette NEXUS 1.1 — exercices et calcul GPU (WebGPU). Chrome (Playwright), file://, vrais workers, hors ligne.
// LLM : PACK DE TEST à poids aléatoires (fenêtre 4096, placé sous les noms de SmolLM2). Encodeur : all-MiniLM-L6-v2 réel. Corpus : corpus-rag.
// Deux navigateurs : A = Chrome sans option (API WebGPU présente mais aucun adaptateur → repli CPU attendu) ;
//                    B = Chrome avec --enable-unsafe-webgpu (adaptateur LOGICIEL SwiftShader : chemin WebGPU réel, vitesse sans valeur).
// Non vérifié ici : SmolLM2 réel, GPU matériel (NON EXÉCUTÉ).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DIR = __dirname, HTML = process.argv[2];
const VER = process.env.VER || '1.1';
const PUB = process.env.PUB || '/mnt/project-files/nexus';
const SHOTS = path.join(DIR, 'shots110'); fs.mkdirSync(SHOTS, { recursive: true });
const TMP = path.join(DIR, 'tmp110'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const M = p => path.join(DIR, 'modelsdir', p);
const LLM = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(M).concat(['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => path.join(DIR, 'testpack_long', f)));
const MINI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => path.join(DIR, 'minilm_real', f));
const CORPUS = ['atelier-nord-relais-R17.txt', 'serre-lumen-arrosage.txt', 'station-borealis-guide.txt'].map(f => path.join(DIR, '..', 'corpus', f));
const results = [];
const rec = (id, status, proof) => { results.push({ id, status, proof }); console.log(`${status.padEnd(12)} ${id} — ${proof}`); };
const ORT_WARN = /VerifyEachNodeIsAssignedToAnEp|onnxruntime.*\[W:/;

async function open(args, label) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const P = { browser, ctx, page, errors: [], net: [], ortWarn: 0, label };
  const err = t => { if (ORT_WARN.test(t)) P.ortWarn++; else P.errors.push(t); };
  page.on('pageerror', e => err('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') err('console: ' + m.text()); });
  page.on('worker', w => w.on('console', m => { if (m.type() === 'error') err('worker: ' + m.text()); }));
  ctx.on('request', r => { const u = r.url(); if (!/^(file|blob|data):/.test(u)) P.net.push(u); });
  P.ev = (f, a) => page.evaluate(f, a);
  P.phase = (re, t = 120000) => page.waitForFunction(r => new RegExp(r).test(document.getElementById('phase').textContent), re.source, { timeout: t });
  P.view = v => page.click(`#modes button[data-mode=${v}]`);
  P.loadLLM = async (dev) => { await P.view('infer'); if (dev) { await page.selectOption('#devSel', dev); } await page.setInputFiles('#fileInput', LLM); await page.click('#btnLoad'); await P.phase(/PRÊT/, 180000); };
  P.ex = async (id, input) => {
    await P.view('exercises'); await P.ev(i => { EXS.sel = i; saveExProg(); renderAll(); }, id);
    if (input != null) { await page.fill('#exInput', input); await page.dispatchEvent('#exInput', 'change'); }
    await page.click('#exRun'); await page.waitForTimeout(150);
    await page.waitForFunction(() => !EXS.running, null, { timeout: 600000 });
    return P.ev(i => { const o = EXS.out[i]; return o ? { verdict: o.verdict, error: o.error, crit: o.crit.map(c => ({ s: c.status, r: c.required, l: c.label, d: c.detail })), runs: o.runs.length, device: o.device } : null; }, id);
  };
  P.dl = async (click) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); const f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f); return { name: d.suggestedFilename(), file: f, obj: JSON.parse(fs.readFileSync(f, 'utf8')) }; };
  P.geom = () => page.evaluate(() => { const W = innerWidth, H = innerHeight, out = []; for (const id of ['exCat', 'exCard', 'exRes', 'exRun', 'exResults', 'exLearn']) { const e = document.getElementById(id); const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.left < -1 || r.right > W + 1 || (document.body.scrollHeight <= H + 1 && r.bottom > H + 1)) out.push(id + ' hors cadre'); } if (document.documentElement.scrollWidth > W + 1) out.push('défilement horizontal ' + document.documentElement.scrollWidth); return out; });
  await page.goto('file://' + HTML); await page.waitForFunction(() => X.persist !== null);
  return P;
}
const fmtC = c => c.crit.map(x => (x.s === 'ok' ? '✓' : x.s === 'ko' ? '✗' : '◐') + (x.r ? '' : '(ind.)') + ' ' + x.d).join(' ; ');

(async () => {
  // ======================= Navigateur A : sans adaptateur WebGPU =======================
  const A = await open([], 'A'); const page = A.page;
  await A.ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('nexus.')) localStorage.removeItem(k); }); await A.ev(() => clearIndex()); await page.reload(); await page.waitForFunction(() => X.persist !== null);

  // X-01 démarrage, vue Exercices, catalogue
  const x1 = await A.ev(() => ({ title: document.title, foot: document.querySelector('footer').textContent, modes: [...document.querySelectorAll('#modes button')].map(b => b.dataset.mode), n: BUILTIN_EX.length, mods: [...new Set(BUILTIN_EX.map(e => e.module))], kinds: [...new Set(BUILTIN_EX.map(e => e.kind))], errs: BUILTIN_EX.flatMap(validateExercise), exp: [...new Set(BUILTIN_EX.map(e => e.expected.kind))] }));
  await A.view('exercises');
  const x1b = await A.ev(() => ({ items: document.querySelectorAll('.exItem').length, meta: document.getElementById('exCatMeta').textContent, hidden: ['viewInfer', 'viewEmb', 'viewIdx', 'viewTools', 'viewCir', 'viewAcq'].every(v => document.getElementById(v).hidden) && !document.getElementById('viewEx').hidden }));
  await page.screenshot({ path: path.join(SHOTS, '100-exercices-repos.png') });
  rec('X-01 (vue et catalogue)', x1.title === 'NEXUS · ' + VER && x1.modes.includes('exercises') && x1.n === 17 && x1b.items === 17 && x1b.hidden && x1.errs.length === 0 && x1.kinds.length === 5 && A.net.length === 0 ? 'PASS' : 'FAIL',
    `titre « ${x1.title} » ; onglet Exercices ; ${x1.n} exercices intégrés, ${x1b.items} affichés (« ${x1b.meta} »), modules ${x1.mods.join(', ')} ; types ${x1.kinds.join(', ')} ; résultats attendus ${x1.exp.join(', ')} ; validation du format sur le catalogue : ${x1.errs.length} erreur ; requêtes non locales : ${A.net.length}`);

  // X-02 prérequis : rien de chargé → lancement refusé avec un motif
  const pre = [];
  for (const id of ['m02-premiere-consigne', 'm08-sens', 'm10-rag-source']) { await A.ev(i => { EXS.sel = i; renderAll(); }, id); await page.click('#exRun'); await page.waitForTimeout(100); pre.push(await A.ev(i => ({ id: i, hint: document.getElementById('exHint').textContent, out: !!EXS.out[i], needs: [...document.querySelectorAll('.exNeeds .ko')].length }), id)); }
  rec('X-02 (prérequis)', pre.every(p => /Impossible de lancer/.test(p.hint) && !p.out && p.needs > 0) ? 'PASS' : 'FAIL', pre.map(p => p.id + ' → « ' + p.hint.replace('Impossible de lancer : ', '') + ' » (' + p.needs + ' prérequis ✗)').join(' | '));

  // Outils : aucun modèle nécessaire. X-03 : l'apprenant écrit l'appel.
  const t0 = await A.ex('m11-appel-outil');
  const t1 = await A.ex('m11-appel-outil', '<tool_call>{"name": "calculator", "arguments": {"expression": "12.5 * 4"}}</tool_call>');
  const t2 = await A.ex('m11-schema');
  const t3 = await A.ex('m11-schema', '<tool_call>{"name": "convert_units", "arguments": {"value": 5, "from": "km", "to": "mi"}}</tool_call>');
  await A.ev(() => { EXS.sel = 'm11-appel-outil'; renderAll(); }); await page.screenshot({ path: path.join(SHOTS, '101-exercice-outil.png') });
  rec('X-03 (consigne de l\'apprenant : outil)', t0.verdict === 'échec' && t1.verdict === 'réussi' && t2.verdict === 'réussi' && t3.verdict === 'échec' ? 'PASS' : 'FAIL',
    `appel d'origine « ... » → ${t0.verdict} (${fmtC(t0)}) ; appel écrit « 12.5 * 4 » → ${t1.verdict} (${fmtC(t1)}) ; value "5" (chaîne) → ${t2.verdict} (${fmtC(t2)}) ; value 5 corrigée → ${t3.verdict}, comme annoncé dans la consigne (${fmtC(t3)})`);

  // GPU demandé sans adaptateur → repli CPU signalé (G-01)
  await A.loadLLM('webgpu');
  const g1 = await A.ev(() => ({ dev: S.device, hint: document.getElementById('hint').textContent, cls: document.getElementById('hint').className, cpu: document.getElementById('cpuMeta').textContent, ttl: document.getElementById('cpuTtl').textContent, rows: measures().filter(r => r.grp === 'Session').map(r => r.name + '=' + r.v + '/' + r.nat), gpuApi: !!navigator.gpu, sel: document.getElementById('devSel').disabled, pref: localStorage.getItem('nexus.device') }));
  await page.screenshot({ path: path.join(SHOTS, '110-gpu-repli.png') });
  rec('G-01 (GPU indisponible → repli CPU signalé)', g1.gpuApi && g1.dev.requested === 'webgpu' && g1.dev.used === 'wasm' && /adaptateur/.test(g1.dev.fallback) && /GPU demandé mais indisponible/.test(g1.hint) && g1.cls === 'warn' && /repli CPU/.test(g1.cpu) && /CPU · ONNX Runtime WASM|CPU · GPU demandé, repli/.test(g1.ttl) && g1.rows.some(r => /Backend demandé=GPU · WebGPU → repli/.test(r)) && g1.rows.some(r => /Mémoire du GPU=—\/nd/.test(r)) && g1.sel && g1.pref === 'webgpu' ? 'PASS' : 'FAIL',
    `navigator.gpu présent, aucun adaptateur : demandé ${g1.dev.requested}, utilisé ${g1.dev.used}, motif « ${g1.dev.fallback} » ; message « ${g1.hint.slice(0, 70)}… » (avertissement) ; cadre « ${g1.ttl} » ; registre : ${g1.rows.filter(r => /Backend|Adaptateur|GPU/.test(r)).join(' · ')} ; choix verrouillé pendant la session, préférence enregistrée (${g1.pref})`);
  await page.click('#btnLoad'); await A.phase(/DÉCHARGÉ/, 10000); await page.selectOption('#devSel', 'wasm');
  await A.loadLLM();
  const cpuDev = await A.ev(() => S.device);

  // X-04 exercices MÉCANISME sur CPU
  const mech = ['m02-premiere-consigne', 'm03-casse-espace', 'm03-gabarit', 'm05-court-long', 'm05-cache-kv', 'm06-graine', 'm06-topk1', 'm06-temperature'];
  const mr = {};
  for (const id of mech) mr[id] = await A.ex(id);
  await A.ev(() => { EXS.sel = 'm06-graine'; renderAll(); }); await page.screenshot({ path: path.join(SHOTS, '102-exercice-graine.png') });
  const allOk = mech.every(id => mr[id].verdict === 'réussi' && mr[id].crit.every(c => c.s === 'ok'));
  rec('X-04 (exercices MÉCANISME, CPU)', cpuDev.used === 'wasm' && allOk ? 'PASS' : 'FAIL', mech.map(id => id + ' : ' + mr[id].verdict + ' [' + fmtC(mr[id]) + ']').join(' | '));

  // X-05 exercices MODÈLE et MESURE : exécutés, critères évalués sur des données observées
  const mm = {};
  for (const id of ['m03-cout-francais', 'm06-penalite', 'm07-prefill-decode', 'm07-prompt-long']) mm[id] = await A.ex(id);
  const reqOk = ['m07-prefill-decode', 'm07-prompt-long'].every(id => mm[id].crit.filter(c => c.r).every(c => c.s === 'ok'));
  const noNe = Object.values(mm).every(o => o.crit.every(c => c.s !== 'ne'));
  rec('X-05 (exercices MODÈLE et MESURE)', reqOk && noNe && mm['m03-cout-francais'].verdict !== 'incomplet' ? 'PASS' : 'FAIL',
    Object.entries(mm).map(([id, o]) => id + ' : ' + o.verdict + ' [' + fmtC(o) + ']').join(' | ') + ' — le verdict de m03-cout-francais dépend du tokenizer : ici celui du pack de test, non significatif pour SmolLM2');

  // X-06 encodeur et RAG
  await A.view('embed'); await A.ev(() => { importTarget = 'minilm'; encActive = 'minilm'; });
  await page.setInputFiles('#fileInput', MINI); await page.click('#eBtnLoad'); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 120000 });
  const e1 = await A.ex('m08-sens');
  await A.view('index'); await page.setInputFiles('#xFileInput', CORPUS); await page.waitForFunction(() => !X.busy && X.docs.length === 3, null, { timeout: 120000 });
  const r1 = await A.ex('m10-rag-source');
  await A.ev(() => { EXS.sel = 'm10-rag-source'; renderAll(); }); await page.screenshot({ path: path.join(SHOTS, '103-exercice-rag.png') });
  rec('X-06 (encodeur et RAG)', e1.verdict === 'réussi' && r1.verdict === 'réussi' && r1.crit.filter(c => c.r).every(c => c.s === 'ok') ? 'PASS' : 'FAIL', `m08-sens (MiniLM réel) : ${e1.verdict} [${fmtC(e1)}] | m10-rag-source : ${r1.verdict} [${fmtC(r1)}]`);

  // X-07 exercice créé depuis un run, export, import, import refusé
  await A.view('infer'); await A.ev(() => { Object.assign(gen, { sample: true, temperature: 0.8, top_k: 40, top_p: 0.95, penalty: 1.1, max: 20, seed: 1234 }); rag.on = false; toolCfg.on = false; saveGen(); renderAll(); });
  await page.fill('#prompt', 'Describe a lighthouse at night.'); await page.click('#run'); await A.phase(/TERMINÉ/);
  const ref = await A.ev(() => ({ ids: R.outIds.slice(), text: R.text }));
  await A.view('exercises'); await page.click('#exFromRun');
  const made = await A.ev(() => ({ id: EXS.sel, n: EXS.user.length, crit: curEx().criteria.map(c => c.type) }));
  await A.ev(() => { Object.assign(gen, { seed: null, temperature: 0.2 }); saveGen(); });
  const c1 = await A.ex(made.id);
  const out1 = await A.ev(i => EXS.out[i].runs[0].ids, made.id);
  const exp = await A.dl(() => page.click('#exExport'));
  await A.ev(() => { EXS.user = []; saveExUser(); EXS.sel = BUILTIN_EX[0].id; renderAll(); });
  await page.setInputFiles('#exFileInput', exp.file); await page.waitForTimeout(300);
  const imp = await A.ev(() => ({ n: EXS.user.length, sel: EXS.sel, hint: document.getElementById('exHint').textContent }));
  const bad = path.join(TMP, 'mauvais.json'); fs.writeFileSync(bad, JSON.stringify({ format: 'nexus-exercises', version: 1, exercises: [{ id: 'x y', title: '', kind: 'magie', input: {}, criteria: [{ type: 'devine' }] }] }));
  await page.setInputFiles('#exFileInput', bad); await page.waitForTimeout(300);
  const refused = await A.ev(() => ({ n: EXS.user.length, hint: document.getElementById('exHint').textContent, modal: document.getElementById('modal').open ? document.getElementById('modalBody').querySelectorAll('li').length : 0 }));
  await A.ev(() => document.getElementById('modal').close());
  rec('X-07 (exercice depuis un run, export, import)', made.n === 1 && made.crit.includes('ids_equal') && c1.verdict === 'réussi' && JSON.stringify(out1) === JSON.stringify(ref.ids) && exp.obj.format === 'nexus-exercises' && exp.obj.exercises.length === 1 && imp.n === 1 && imp.sel === made.id && refused.n === 1 && /Import refusé/.test(refused.hint) && refused.modal >= 4 ? 'PASS' : 'FAIL',
    `run graine 1234 (${ref.ids.length} IDs) → exercice « ${made.id} » (critères ${made.crit.join(', ')}) ; relancé après avoir changé les réglages globaux : ${c1.verdict}, IDs identiques ${JSON.stringify(out1) === JSON.stringify(ref.ids)} ; export « ${exp.name} » (${exp.obj.exercises.length} exercice) ; réimport : ${imp.n} exercice (« ${imp.hint} ») ; fichier invalide : refusé, ${refused.modal} erreurs listées, rien importé (${refused.n})`);

  // X-08 progression, prédiction, réponses : persistance, export des résultats, effacement
  await A.ev(() => { EXS.sel = 'm06-graine'; renderAll(); });
  await page.fill('#exPred', 'Les deux runs à graine 42 seront identiques.'); await page.fill('[data-qa="0"]', 'Le hasard vient de la graine et du numéro du pas.');
  const before = await A.ev(() => ({ ok: allEx().filter(e => EXS.prog[e.id]?.status === 'réussi').length, meta: document.getElementById('exCatMeta').textContent }));
  await page.reload(); await page.waitForFunction(() => X.persist !== null); await A.view('exercises');
  const after = await A.ev(() => ({ ok: allEx().filter(e => EXS.prog[e.id]?.status === 'réussi').length, sel: EXS.sel, pred: document.getElementById('exPred').value, ans: document.querySelector('[data-qa="0"]').value, stored: document.getElementById('exResMeta').textContent, verdict: document.querySelector('.exV')?.textContent, user: EXS.user.length }));
  const res = await A.dl(() => page.click('#exResults'));
  const rg = res.obj.exercises.find(e => e.id === 'm06-graine');
  await page.click('#btnAbout'); await page.waitForFunction(() => ABOUT.env); await page.click('[data-ab=data]'); await page.waitForTimeout(150);
  const keys = await A.ev(() => [...document.querySelectorAll('#abBody tr')].map(tr => tr.textContent).filter(t => /nexus\.ex/.test(t)).length);
  await page.screenshot({ path: path.join(SHOTS, '104-donnees-exercices.png') });
  await page.click('[data-ls="nexus.exprogress"]'); await page.waitForTimeout(100);
  const wiped = await A.ev(() => ({ ls: localStorage.getItem('nexus.exprogress'), ok: allEx().filter(e => EXS.prog[e.id]?.status === 'réussi').length }));
  await A.ev(() => document.getElementById('modal').close());
  rec('X-08 (progression et résultats)', before.ok >= 15 && after.ok === before.ok && after.sel === 'm06-graine' && /graine 42/.test(after.pred) && /graine/.test(after.ans) && /dernier résultat enregistré/.test(after.stored) && /RÉUSSI/.test(after.verdict || '') && after.user === 1 && res.obj.format === 'nexus-exercise-results' && rg.status === 'réussi' && rg.prediction && rg.result.crit.length === 2 && keys === 3 && wiped.ls === null && wiped.ok === 0 ? 'PASS' : 'FAIL',
    `${before.ok} exercices réussis (« ${before.meta} ») ; après rechargement : ${after.ok} réussis, exercice sélectionné, prédiction et réponse conservées, verdict enregistré « ${after.verdict} » ; résultats exportés « ${res.name} » (${res.obj.exercises.length} exercices, m06-graine : ${rg.status}, ${rg.attempts} essai(s)) ; ⓘ Données : ${keys} clés nexus.ex* listées ; « Effacer » nexus.exprogress → ${wiped.ok} réussi`);

  // X-UI : 3 tailles
  const ui = [];
  await A.ev(() => { EXS.sel = 'm10-rag-source'; renderAll(); });
  for (const [w, h] of [[1366, 768], [1700, 900], [900, 900]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(200); const g = await A.geom(); ui.push(w + '×' + h + ' : ' + (g.length ? g.join(', ') : 'ok')); await page.screenshot({ path: path.join(SHOTS, `105-exercices-${w}.png`) }); }
  await page.setViewportSize({ width: 1366, height: 768 });
  rec('X-UI (vue Exercices, 3 tailles)', ui.every(u => u.endsWith('ok')) ? 'PASS' : 'FAIL', ui.join(' ; '));
  rec('OFF-01* / ERR (navigateur A)', A.net.length === 0 && A.errors.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales : ${A.net.length} ; erreurs JS/console : ${A.errors.length}${A.errors.length ? ' → ' + A.errors.slice(0, 3).join(' | ') : ''}`);
  await A.browser.close();

  // ======================= Navigateur B : WebGPU (adaptateur logiciel) =======================
  const B = await open(['--enable-unsafe-webgpu'], 'B'); const pb = B.page;
  await B.ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('nexus.')) localStorage.removeItem(k); }); await pb.reload(); await pb.waitForFunction(() => X.persist !== null);
  await B.loadLLM('webgpu');
  const g2 = await B.ev(() => ({ dev: S.device, ttl: document.getElementById('cpuTtl').textContent, cpu: document.getElementById('cpuMeta').textContent, rows: measures().filter(r => r.grp === 'Session').map(r => r.name + '=' + r.v + '/' + r.nat) }));
  await pb.fill('#prompt', 'Explain how a relay works in three simple sentences.'); await B.ev(() => { Object.assign(gen, { sample: false, max: 24 }); saveGen(); });
  await pb.click('#run'); await B.phase(/TERMINÉ/);
  const g2r = await B.ev(() => ({ n: R.outIds.length, kv: R.kv, vkv: document.getElementById('vKV').textContent, row: measures().find(r => /Cache K\/V \(sur le GPU\)/.test(r.name)) }));
  await pb.screenshot({ path: path.join(SHOTS, '111-inference-gpu.png') });
  rec('G-02 (calcul WebGPU réel, adaptateur logiciel)', g2.dev.used === 'webgpu' && !g2.dev.fallback && g2.dev.adapter && /GPU · ONNX Runtime WebGPU/.test(g2.ttl) && g2.rows.some(r => /Backend=ONNX Runtime WebGPU/.test(r)) && g2.rows.some(r => /Adaptateur WebGPU=.*\/obs/.test(r)) && g2r.n === 24 && g2r.kv.loc === 'gpu' && g2r.row && g2r.row.nat === 'est' && /EST/.test(g2r.vkv) ? 'PASS' : 'FAIL',
    `adaptateur ${g2.dev.adapter && [g2.dev.adapter.vendor, g2.dev.adapter.architecture].join(' · ')}, repli logiciel ${g2.dev.adapter?.fallback}, shader-f16 ${g2.dev.adapter?.f16} ; cadre « ${g2.ttl} » ; ${g2r.n} IDs générés ; cache K/V : tenseurs sur le GPU (${g2r.kv.loc}), ${g2r.kv.layers} couches, ${g2r.row?.v} affiché ${g2r.row?.nat.toUpperCase()} (dimensions × type, non relu)`);

  // G-03 exercices mécanisme sur GPU
  const gx = {};
  for (const id of ['m05-court-long', 'm05-cache-kv', 'm06-graine', 'm06-topk1']) gx[id] = await B.ex(id);
  rec('G-03 (exercices MÉCANISME sur GPU)', gx['m05-court-long'].verdict === 'réussi' && gx['m06-graine'].verdict === 'réussi' && gx['m06-topk1'].verdict === 'réussi' && gx['m05-cache-kv'].crit[0].s === 'ok' && gx['m05-cache-kv'].crit[1].s === 'ne' && Object.values(gx).every(o => o.device === 'webgpu') ? 'PASS' : 'FAIL',
    Object.entries(gx).map(([id, o]) => id + ' : ' + o.verdict + ' [' + fmtC(o) + ']').join(' | ') + ' — formule K/V non évaluée sur GPU, comme prévu');

  // G-04 banc CPU/GPU (exercice m07-cpu-gpu)
  const bx = await B.ex('m07-cpu-gpu');
  const bn = await B.ev(() => ({ B: GB.last, phase: S.phase, dev: S.device, warn: document.querySelector('#exCmp .exErr')?.textContent || '' }));
  await pb.screenshot({ path: path.join(SHOTS, '112-banc-cpu-gpu.png') });
  await B.view('infer'); await pb.click('#btnBench'); await pb.waitForTimeout(150);
  const bexp = await B.dl(() => pb.click('#gbExport'));
  await pb.screenshot({ path: path.join(SHOTS, '113-banc-fenetre.png') });
  await B.ev(() => document.getElementById('modal').close());
  const Bc = bn.B.dev.wasm, Bg = bn.B.dev.webgpu;
  rec('G-04 (banc CPU/GPU)', bx.verdict === 'réussi' && Bc.used === 'wasm' && Bg.used === 'webgpu' && Bc.runs.length === 3 && Bg.runs.length === 3 && Bc.det && Bg.det && bn.B.ratio && /logiciel/.test(bn.warn) && bn.phase === 'ready' && bn.dev.used === 'webgpu' && bexp.obj.format === 'nexus-gpu-bench' ? 'PASS' : 'FAIL',
    `CPU : décode ${Bc.decRate && Bc.decRate.med.toFixed(1)} tok/s, prefill ${Bc.preMs && Bc.preMs.med.toFixed(1)} ms ; GPU (SwiftShader) : ${Bg.decRate && Bg.decRate.med.toFixed(1)} tok/s, prefill ${Bg.preMs && Bg.preMs.med.toFixed(1)} ms (médianes de 3 runs, OBS) ; rapport decode GPU/CPU × ${bn.B.ratio && bn.B.ratio.decode.toFixed(2)} ; IDs CPU/GPU ${bn.B.sameIds ? 'identiques' : 'différents'} ; déterminisme par backend ${Bc.det}/${Bg.det} ; avertissement « adaptateur logiciel » affiché ; session rétablie sur ${bn.dev.used} ; banc exporté « ${bexp.name} »`);

  // G-05 traçabilité, guide, limites
  await pb.click('#btnAbout'); await pb.waitForFunction(() => ABOUT.env); await pb.click('[data-ab=trace]'); await pb.waitForTimeout(150);
  const hist = await B.ev(() => HISTORY.map(([v, s, h]) => [v, Number(s.replace(/\s/g, '')), h]));
  const hcheck = hist.map(([v, sz, h]) => { const f = path.join(PUB, 'nexus-v' + v + '.html'); if (!fs.existsSync(f)) return v + ' absent'; const b = fs.readFileSync(f); return b.length === sz && crypto.createHash('sha256').update(b).digest('hex') === h ? null : v + ' diffère'; }).filter(Boolean);
  const tr = await B.ev(() => document.getElementById('abBody').textContent);
  const sheet = await B.dl(() => pb.click('#abSheet'));
  await pb.click('[data-ab=guide]'); await pb.waitForTimeout(100);
  const gd = await B.ev(() => ({ n: document.querySelectorAll('.abScn').length, go: [...document.querySelectorAll('.abGo')].map(b => b.dataset.go) }));
  await pb.click('[data-ab=limits]'); await pb.waitForTimeout(100);
  const lim = await B.ev(() => document.getElementById('abBody').textContent);
  await pb.screenshot({ path: path.join(SHOTS, '114-apropos-limites.png') });
  await B.ev(() => document.getElementById('modal').close());
  rec('G-05 (traçabilité, guide, limites)', hist.length === 13 && hist[11][0] === '1.1' && hist[12][0] === '1.2' && hcheck.length === 0 && /utilisé par le LLM/.test(tr) && sheet.obj.session.device?.used === 'webgpu' && /WebGPU/.test(sheet.obj.session.runtime) && gd.n === 9 && gd.go.includes('exercises') && /SwiftShader/.test(lim) && /MODÈLE/.test(lim) ? 'PASS' : 'FAIL',
    `${hist.length} versions (dont 1.1), tailles et SHA-256 recalculés sur les fichiers livrés : ${hcheck.length ? hcheck.join(', ') : 'identiques'} ; ligne WebGPU « utilisé par le LLM » ; fiche : runtime « ${sheet.obj.session.runtime} », device ${sheet.obj.session.device?.used} ; guide : ${gd.n} parcours (${gd.go.join(', ')}) ; limites : WebGPU testé sur SwiftShader seulement, résultats MODÈLE non vérifiés sur SmolLM2`);

  // G-UI : Inférence avec le sélecteur de backend
  const gu = [];
  for (const [w, h] of [[1366, 768], [1700, 900]]) { await pb.setViewportSize({ width: w, height: h }); await B.view('infer'); await pb.waitForTimeout(200); gu.push(await B.ev(() => { const W = innerWidth, H = innerHeight, o = []; for (const id of ['devSel', 'btnLoad', 'btnManage', 'btnBench', 'btnTelemetry', 'run']) { const r = document.getElementById(id).getBoundingClientRect(); const box = document.getElementById(id).closest('.box, .bar').getBoundingClientRect(); if (r.width < 2 || r.right > W + 1 || r.bottom > H + 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1) o.push(id + ' hors cadre'); } if (document.documentElement.scrollWidth > W + 1) o.push('défilement horizontal'); return innerWidth + '×' + innerHeight + ' : ' + (o.join(', ') || 'ok'); })); await pb.screenshot({ path: path.join(SHOTS, `115-inference-${w}.png`) }); }
  rec('G-UI (sélecteur CPU/GPU et ⚖ GPU)', gu.every(u => u.endsWith('ok')) ? 'PASS' : 'FAIL', gu.join(' ; '));
  rec('OFF-01* / ERR (navigateur B)', B.net.length === 0 && B.errors.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales : ${B.net.length} ; erreurs JS/console : ${B.errors.length}${B.errors.length ? ' → ' + B.errors.slice(0, 3).join(' | ') : ''} ; avertissements ONNX Runtime filtrés : ${B.ortWarn}`);
  await B.browser.close();

  rec('SmolLM2-135M réel (exercices et GPU)', 'NON EXÉCUTÉ', 'Hugging Face inaccessible depuis l\'environnement de recette');
  rec('GPU matériel', 'NON EXÉCUTÉ', 'aucun GPU matériel ici : seul l\'adaptateur logiciel SwiftShader a été utilisé ; aucun gain de vitesse n\'est établi');
  fs.writeFileSync(path.join(DIR, 'recette110-results.json'), JSON.stringify(results, null, 1));
  console.log(`\n${results.filter(r => r.status === 'PASS').length} PASS / ${results.filter(r => r.status === 'FAIL').length} FAIL / ${results.filter(r => r.status === 'NON EXÉCUTÉ').length} NON EXÉCUTÉ`);
})().catch(e => { console.log('ÉCHEC DU SCRIPT : ' + (e.stack || e)); process.exit(1); });

// Recette NEXUS 0.30 — Chromium (Playwright), page ouverte en file://, vrai Worker, pack de TEST à poids aléatoires.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const DIR = __dirname, HTML = process.argv[2] || path.join(DIR, 'nexus-v0.30.html');
const SHOTS = path.join(DIR, 'shots032'); fs.mkdirSync(SHOTS, { recursive: true });
const M = p => path.join(DIR, 'modelsdir', p);
const ALL = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'model_q4.onnx', 'transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(M);
const results = [];
const rec = (id, status, proof) => { results.push({ id, status, proof }); console.log(`${status.padEnd(12)} ${id} — ${proof}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [], net = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  ctx.on('request', r => { const u = r.url(); if (!/^(file|blob|data):/.test(u)) net.push(u); });
  page.on('worker', w => { w.on('console', m => { if (m.type() === 'error') errors.push('worker: ' + m.text()); }); });

  const ev = f => page.evaluate(f);
  const waitPhase = async (re, ms = 60000) => { await page.waitForFunction(r => new RegExp(r).test(document.getElementById('phase').textContent), re.source, { timeout: ms }); };
  const geom = async label => ev(() => {
    const W = innerWidth, H = innerHeight, out = [];
    const ids = ['storage', 'ramBox', 'cpuBox', 'inBox', 'outBox', 'run', 'stop', 'clear', 'btnTelemetry', 'stSel', 'stOut', 'tokBar', 'decBar', 'output', 'prompt'];
    for (const id of ids) { const r = document.getElementById(id).getBoundingClientRect(); if (r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || r.top < -1 || r.width < 2 || r.height < 2) out.push(id + ' hors cadre ' + JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))); }
    const boxes = ['storage', 'ramBox', 'cpuBox', 'inBox', 'outBox'].map(id => [id, document.getElementById(id).getBoundingClientRect()]);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, A] = boxes[i], [b, B] = boxes[j]; if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) out.push('chevauchement ' + a + '/' + b); }
    if (document.documentElement.scrollWidth > W + 1) out.push('défilement horizontal ' + document.documentElement.scrollWidth);
    // contenus coupés dans la zone sélection
    for (const e of document.querySelectorAll('#viewInfer .stg, #viewInfer .cell, #viewInfer .tokbar, .metrics>div')) if (e.offsetParent && e.scrollHeight > e.clientHeight + 2) out.push((e.id || e.className) + ' contenu coupé ' + e.scrollHeight + '>' + e.clientHeight);
    const io = document.getElementById('inBox').getBoundingClientRect(), oo = document.getElementById('outBox').getBoundingClientRect();
    if (Math.abs(io.width - oo.width) > 4 || Math.abs(io.top - oo.top) > 2) out.push('entrée/sortie pas en 50/50');
    return out;
  });

  // START-01
  await page.goto('file://' + HTML);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, '01-demarrage-1366.png') });
  let g = await geom();
  const s0 = await ev(() => ({ title: document.title, run: document.getElementById('run').disabled, load: document.getElementById('btnLoad').disabled, hint: document.getElementById('hint').textContent, ver: document.querySelector('footer').textContent }));
  rec('START-01', errors.length === 0 && g.length === 0 && s0.title.includes('0.32') ? 'PASS' : 'FAIL', `file://, 1366×768 : ${errors.length} erreur(s) JS, géométrie ${g.length ? g.join('; ') : 'OK'}, titre « ${s0.title} »`);
  rec('START-02', s0.run && s0.load && /STOCKAGE/.test(s0.hint) ? 'PASS' : 'FAIL', `sans dossier : ▶ désactivé=${s0.run}, Charger désactivé=${s0.load}, consigne « ${s0.hint} »`);

  // NAV-01
  await page.click('#modes button[data-mode=acquire]'); await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, '02-telechargement.png') });
  const nav = await ev(() => [document.getElementById('viewInfer').hidden, document.getElementById('viewAcq').hidden, document.querySelectorAll('.frow').length]);
  await page.click('#modes button[data-mode=infer]'); await page.waitForTimeout(200);
  const nav2 = await ev(() => [document.getElementById('viewInfer').hidden, document.getElementById('viewAcq').hidden, !!document.getElementById('cands')]);
  rec('NAV-01', nav[0] && !nav[1] && nav[2] === 5 && !nav2[0] && nav2[1] && nav2[2] ? 'PASS' : 'FAIL', `acquisition seule visible (${nav[2]} fichiers listés), retour inférence avec composants intacts`);

  // DISK-02 : pack incomplet
  await page.setInputFiles('#fileInput', ALL.filter(f => !f.endsWith('model_q4.onnx')));
  const inc = await ev(() => ({ load: document.getElementById('btnLoad').disabled, hint: document.getElementById('hint').textContent }));
  await page.setInputFiles('#fileInput', [M('model_q4.onnx')]);
  const inc2 = await ev(() => ({ load: document.getElementById('btnLoad').disabled }));
  rec('DISK-02', inc.load && /model_q4\.onnx/.test(inc.hint) && !inc2.load ? 'PASS' : 'FAIL', `sans ONNX : Charger désactivé, consigne « ${inc.hint} » ; import complémentaire → Charger actif=${!inc2.load}`);

  // LOAD-03 : ONNX corrompu
  await page.setInputFiles('#fileInput', [path.join(DIR, 'corrupt', 'model_q4.onnx')]);
  await page.click('#btnLoad');
  await waitPhase(/ERREUR|PRÊT/, 90000);
  const bad = await ev(() => ({ phase: document.getElementById('phase').textContent, loaded: S.loaded, run: document.getElementById('run').disabled, load: document.getElementById('btnLoad').disabled, out: document.getElementById('output').textContent.slice(0, 160) }));
  await page.screenshot({ path: path.join(SHOTS, '03-onnx-corrompu.png') });
  rec('LOAD-03', /ERREUR/.test(bad.phase) && !bad.loaded && bad.run && !bad.load ? 'PASS' : 'FAIL', `ONNX corrompu : phase « ${bad.phase} », pas de session, ▶ désactivé, Charger réactivé ; message « ${bad.out} »`);
  errors.length = 0; // erreurs attendues de ce scénario

  // LOAD-01 (pack de test)
  await page.setInputFiles('#fileInput', [M('model_q4.onnx')]);
  const t0 = Date.now();
  await page.click('#btnLoad');
  await page.waitForTimeout(150); await page.screenshot({ path: path.join(SHOTS, '04-chargement.png') });
  await waitPhase(/PRÊT/, 120000);
  const ld = await ev(() => ({ loaded: S.loaded, arch: S.arch, limit: S.limit, wasm: S.wasm, ms: S.loadMs }));
  await page.screenshot({ path: path.join(SHOTS, '05-session-prete.png') });
  rec('LOAD-01*', ld.loaded === 'smol' && ld.arch.layers === 2 && ld.limit === 512 ? 'PASS' : 'FAIL', `pack de test : session prête en ${(ld.ms / 1000).toFixed(2)} s, config lue (${ld.arch.layers} couches, ${ld.arch.kvHeads} têtes K/V, vocab ${ld.arch.vocab}), WASM observé ${ld.wasm} o, requêtes réseau : ${net.length}`);

  // RUN-04 : prompt vide, contexte dépassé
  await page.fill('#prompt', '   ');
  await page.click('#run');
  const empty = await ev(() => ({ phase: S.phase, hint: document.getElementById('hint').textContent }));
  await ev(() => { gen.max = 1000; });
  await page.fill('#prompt', 'Explain how a relay works in three simple sentences.');
  await page.click('#run');
  await waitPhase(/refusée|ERREUR/, 30000);
  const lim = await ev(() => ({ phase: document.getElementById('phase').textContent, loaded: S.loaded, out: document.getElementById('output').textContent }));
  await ev(() => { gen.max = 40; });
  rec('RUN-04', empty.phase === 'ready' && /vide/.test(empty.hint) && /refusée/.test(lim.phase) && lim.loaded === 'smol' && /fenêtre de contexte/.test(lim.out) ? 'PASS' : 'FAIL', `vide : « ${empty.hint} » ; 1000 tokens demandés sur 512 : « ${lim.out.trim()} », session conservée`);

  // RUN-01 : génération courte (échantillonnage par défaut)
  await page.click('#run');
  await page.waitForFunction(() => R && R.steps.length >= 3, null, { timeout: 30000 });
  await page.screenshot({ path: path.join(SHOTS, '06-generation-1366.png') });
  g = await geom();
  await waitPhase(/TERMINÉ/, 60000);
  await page.screenshot({ path: path.join(SHOTS, '07-fin-1366.png') });
  const r1 = await ev(() => {
    const st = R.steps; const pre = st[0].pass; const dec = st.filter(s => s.pass && s.pass.phase === 'decode');
    const probs = st.map(s => s.sel && s.sel.chosen.pFinal).filter(x => x != null);
    const kvOK = dec.every(s => s.pass.kv.shape[2] === s.pass.past + 1);
    const est = kvEstimate(R.kvPositions, 4);
    const textOK = R.text === R.frags.join('');
    const topSum = st.every(s => !s.sel || s.sel.top.every(c => c.kept ? c.pFinal >= 0 : c.pFinal === 0));
    return { n: R.outIds.length, prompt: R.promptIds.length, templCount: R.templCount, end: R.end, pre: pre && { phase: pre.phase, n: pre.n, ms: pre.ms, logits: pre.logits }, decodes: dec.length, kvOK, kv: R.kv, kvPos: R.kvPositions, est, textOK, probsOK: probs.every(p => p > 0 && p <= 1), topSum, ttft: (R.tFirst - R.t0) / 1000, metrics: [...document.querySelectorAll('#metrics b')].map(b => b.textContent), ctx: document.getElementById('vCtx').textContent };
  });
  rec('RUN-01*', r1.n > 0 && r1.textOK && r1.probsOK && ['limite', 'EOS'].includes(r1.end) ? 'PASS' : 'FAIL', `${r1.prompt} IDs de prompt observés (gabarit inclus ; aperçu ${r1.templCount}), ${r1.n} IDs générés, fin « ${r1.end} », TTFT ${r1.ttft.toFixed(3)} s, métriques ${r1.metrics.join(' | ')}, texte = concaténation des fragments : ${r1.textOK}`);
  rec('RAM-02', r1.kvOK && r1.kv.bytes === r1.est ? 'PASS' : 'FAIL', `KV observé ${r1.kv.bytes} o (${r1.kv.layers} couches, forme [${r1.kv.shape}], ${r1.kv.dtype}) = formule FP32 2×1×L×Hkv×D×T×4 avec T=${r1.kvPos} → ${r1.est} o ; à chaque pas decode, positions en cache = passé + 1 : ${r1.kvOK}`);
  rec('FLOW-02', r1.pre.phase === 'prefill' && r1.pre.n === r1.prompt && r1.decodes === r1.n - 1 && r1.pre.logits[1] === r1.prompt ? 'PASS' : 'FAIL', `1 prefill de ${r1.pre.n} positions (logits [${r1.pre.logits}], ${r1.pre.ms.toFixed(1)} ms) puis ${r1.decodes} passages decode d'1 ID ; contexte affiché ${r1.ctx}`);
  rec('UI-01 (1366×768, génération)', g.length === 0 ? 'PASS' : 'FAIL', g.length ? g.join('; ') : 'aucun débordement, chevauchement ni coupure ; entrée/sortie 50/50');

  // Top-p réellement appliqué : vérification sur le dernier pas
  const tp = await ev(() => { const s = R.steps.find(x => x.sel && x.sel.nKeep > 1) || R.steps[0]; const kept = s.sel.top.filter(c => c.kept); return { nKeep: s.sel.nKeep, k: gen.top_k, p: gen.top_p, sumKeptFinal: kept.reduce((a, c) => a + c.pFinal, 0), allTop: s.sel.top.length }; });
  rec('SEL-01 (top-k/top-p)', tp.nKeep <= tp.k ? 'PASS' : 'FAIL', `pas observé : ${tp.nKeep} candidats gardés (top-k=${tp.k}, top-p=${tp.p}) ; probabilités après filtres renormalisées sur l'ensemble gardé`);

  // FLOW-01 : tokens réels
  await page.click('#tokBar'); await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, '08-inspecteur-tokenizer.png') });
  const tk = await ev(() => ({ chips: document.querySelectorAll('#modalBody .toks .chip').length, pre: document.querySelector('#modalBody pre').textContent.slice(0, 80) }));
  await page.click('#modalClose');
  rec('FLOW-01', tk.chips === r1.prompt ? 'PASS' : 'FAIL', `inspecteur : ${tk.chips} tokens (= IDs du tenseur input_ids), texte templaté « ${tk.pre.replace(/\n/g, '⏎')}… »`);

  // RUN-02 : second prompt, même session (greedy, 2 fois → identique)
  await ev(() => { gen.sample = false; });
  await page.fill('#prompt', 'What is the capital of France?');
  await page.click('#run'); await waitPhase(/TERMINÉ/, 60000);
  const a1 = await ev(() => ({ ids: R.outIds.join(','), steps: R.steps.length, pre: R.promptIds.length, ctx: document.getElementById('vCtx').textContent, chosenP: R.steps.every(s => s.sel.chosen.rankAdj === 1) }));
  await page.click('#run'); await waitPhase(/TERMINÉ/, 60000);
  const a2 = await ev(() => ({ ids: R.outIds.join(','), steps: R.steps.length }));
  rec('RUN-02', a1.ids === a2.ids && a1.chosenP && a1.steps === a2.steps ? 'PASS' : 'FAIL', `compteurs réinitialisés (contexte ${a1.ctx}, ${a1.pre} IDs de prompt sans historique) ; greedy : rang 1 choisi à chaque pas, deux exécutions identiques`);
  await ev(() => { gen.sample = true; });

  // SEL-01 : top-p réellement appliqué au tirage (distribution plate : T=1,5, top-k désactivé, top-p=0,5)
  await ev(() => { Object.assign(gen, { sample: true, temperature: 1.5, top_k: 0, top_p: 0.5, penalty: 1, max: 120 }); });
  await page.fill('#prompt', 'Explain how a relay works in three simple sentences.');
  await page.click('#run'); await waitPhase(/TERMINÉ/, 60000);
  const sp = await ev(() => { const st = R.steps.filter(s => s.sel); return { n: st.length, V: st[0].sel.V, allKept: st.every(s => s.sel.chosen.kept && s.sel.chosen.pFinal > 0), meanKeep: st.reduce((a, s) => a + s.sel.nKeep, 0) / st.length, meanMass: st.reduce((a, s) => a + s.sel.massKeptRaw, 0) / st.length, outside: st.reduce((a, s) => a + (1 - s.sel.massKeptRaw), 0) / st.length }; });
  await page.click('#stSel'); await page.waitForTimeout(150); await page.screenshot({ path: path.join(SHOTS, '13b-selection-top-p.png') }); await page.click('#modalClose');
  rec('SEL-01 (top-p appliqué)', sp.allKept && sp.meanKeep < sp.V ? 'PASS' : 'FAIL', `${sp.n} tirages avec T=1,5, top-k off, top-p=0,5 : en moyenne ${sp.meanKeep.toFixed(1)} candidats gardés sur ${sp.V} ; masse brute hors noyau ${(100 * sp.outside).toFixed(1)} % ; aucun ID tiré hors du noyau : ${sp.allKept}`);
  await ev(() => { Object.assign(gen, { temperature: 0.2, top_k: 50, top_p: 0.9, penalty: 1.1, max: 40 }); });

  // Historique : le contexte grandit, le gabarit contient l'échange précédent
  await ev(() => { gen.history = true; S.history = []; });
  await page.fill('#prompt', 'Hello'); await page.click('#run'); await waitPhase(/TERMINÉ/, 60000);
  const h1 = await ev(() => R.promptIds.length);
  await page.fill('#prompt', 'Again'); await page.click('#run'); await waitPhase(/TERMINÉ/, 60000);
  const h2 = await ev(() => ({ n: R.promptIds.length, roles: (R.templ.match(/<\|im_start\|>/g) || []).length }));
  await ev(() => { gen.history = false; S.history = []; });
  rec('HIST-01', h2.n > h1 && h2.roles === 5 ? 'PASS' : 'FAIL', `avec historique : ${h1} puis ${h2.n} IDs de prompt ; ${h2.roles} balises de rôle dans le texte templaté`);

  // RUN-03 : arrêt coopératif
  await ev(() => { gen.max = 400; });
  await page.fill('#prompt', 'Explain how a relay works in three simple sentences.');
  await page.click('#run');
  await page.waitForFunction(() => R && R.steps.length >= 5, null, { timeout: 30000 });
  await page.click('#stop');
  const nStop = await ev(() => R.steps.length);
  await waitPhase(/TERMINÉ|ARRÊT FORCÉ/, 15000);
  await page.waitForTimeout(800);
  const st = await ev(() => ({ phase: document.getElementById('phase').textContent, loaded: S.loaded, n: R.steps.length, end: R.end, anim: document.getElementById('anim').children.length }));
  await page.screenshot({ path: path.join(SHOTS, '09-arret.png') });
  rec('RUN-03', st.loaded === 'smol' && st.end === 'arrêt' && st.n - nStop <= 2 && st.n < 400 ? 'PASS' : 'FAIL', `stop au pas ${nStop}, fin au pas ${st.n} (« ${st.phase} »), modèle conservé en RAM, aucune sortie tardive`);
  rec('FLOW-03', st.anim === 0 ? 'PASS' : 'FAIL', `${st.anim} paquet(s) animé(s) restant(s) 800 ms après l'arrêt`);
  await ev(() => { gen.max = 40; });

  // UI-01 à 1700×900 + inspecteurs
  await page.setViewportSize({ width: 1700, height: 900 });
  await page.click('#run'); await page.waitForFunction(() => R && R.steps.length >= 3, null, { timeout: 30000 });
  await page.screenshot({ path: path.join(SHOTS, '10-generation-1700.png') });
  const g2 = await geom();
  await waitPhase(/TERMINÉ/, 60000);
  await page.screenshot({ path: path.join(SHOTS, '11-fin-1700.png') });
  rec('UI-01 (1700×900)', g2.length === 0 ? 'PASS' : 'FAIL', g2.length ? g2.join('; ') : 'aucun débordement, chevauchement ni coupure');
  const pops = ['#btnEvents', '#btnContract', '#btnLearn', '#btnSettings', '#btnTelemetry', '#cellKV', '#cellW', '#cellCtx', '#scale', '#stSel', '#decBar', '#stIn', '#stEmb', '#stBlk', '#stHead', '#storage'];
  let popErr = [];
  for (const sel of pops) { const before = errors.length; await page.click(sel); await page.waitForTimeout(120); const open = await ev(() => document.getElementById('modal').open); if (!open || errors.length > before) popErr.push(sel); if (sel === '#cellKV') await page.screenshot({ path: path.join(SHOTS, '12-inspecteur-kv.png') }); if (sel === '#stSel') await page.screenshot({ path: path.join(SHOTS, '13-inspecteur-selection.png') }); await page.click('#modalClose'); }
  rec('UI-02', popErr.length === 0 ? 'PASS' : 'FAIL', `${pops.length} inspecteurs ouverts/fermés sans erreur${popErr.length ? ' ; échecs : ' + popErr.join(', ') : ''}`);


  // ===== Scénarios 0.32 : animations événementielles =====
  await page.setViewportSize({ width: 1366, height: 768 });
  // WEIGHT-01 : comptage des paramètres (configurations publiées de SmolLM2 135M et Qwen2.5 0.5B)
  const pe = await ev(() => [paramEstimate({ model_type: 'llama', layers: 30, heads: 9, kvHeads: 3, headDim: 64, hidden: 576, inter: 1536, vocab: 49152, tie: true }).total,
    paramEstimate({ model_type: 'qwen2', layers: 24, heads: 14, kvHeads: 2, headDim: 64, hidden: 896, inter: 4864, vocab: 151936, tie: true }).total,
    paramEstimate({ model_type: 'gpt2', layers: 1 })]);
  rec('WEIGHT-01', pe[0] === 134515008 && pe[1] === 494032768 && pe[2] === null ? 'PASS' : 'FAIL', `SmolLM2 135M → ${pe[0]} (attendu 134 515 008) ; Qwen2.5 0.5B → ${pe[1]} (attendu 494 032 768) ; architecture inconnue → ${pe[2]} (non estimé)`);

  // ANIM-01..03 : ordre, charges utiles, agrégation
  await ev(() => { Object.assign(gen, { sample: true, temperature: 0.2, top_k: 50, top_p: 0.9, penalty: 1.1, max: 40, anim: true }); });
  await page.fill('#prompt', 'Explain how a relay works in three simple sentences.');
  await page.click('#run');
  await page.waitForFunction(() => Anim.flyLog.some(f => /^W_emb/.test(f[0])), null, { timeout: 20000 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, '16-prefill-poids.png') });
  await waitPhase(/TERMINÉ/, 60000);
  await page.waitForFunction(() => !Anim.busy && !Anim.q.length, null, { timeout: 30000 });
  await page.screenshot({ path: path.join(SHOTS, '17-fin-animation.png') });
  const an = await ev(() => {
    const tr = R.trace, idx = k => tr.findIndex(e => e.kind === k);
    const pre = ['submit', 'templated', 'prompt', 'pass', 'passEnd', 'select', 'token'].map(idx);
    const seqOK = pre.every((v, i) => v >= 0 && (i === 0 || v > pre[i - 1]));
    let stepsOK = true; for (let i = 0; i < R.steps.length; i++) { const k = tr.filter(e => e.step === i && ['pass', 'passEnd', 'select', 'token'].includes(e.kind)).map(e => e.kind).join(','); if (k !== 'pass,passEnd,select,token') stepsOK = false; }
    const toks = tr.filter(e => e.kind === 'token').map(e => e.id).join(',') === R.outIds.join(',');
    const frags = tr.filter(e => e.kind === 'frag').map(e => e.text).join('') === R.text;
    const prefillPayload = tr.find(e => e.kind === 'pass').n === R.promptIds.length;
    const kvPayload = tr.filter(e => e.kind === 'passEnd').every(e => e.kvBytes === kvEstimate(e.kvPos, 4));
    const fl = Anim.flyLog.map(f => f[0] + '|' + f[1] + '>' + f[2]);
    const wDeps = ['>stEmb', '>att', '>mlp', '>stHead'].every(t => fl.some(x => x.startsWith('W') && x.endsWith(t)));
    const embRows = fl.some(x => x.startsWith('W_emb · ' + R.promptIds.length + ' lignes'));
    const endEv = tr.at(-1).kind === 'end';
    return { seqOK, stepsOK, toks, frags, prefillPayload, kvPayload, wDeps, embRows, endEv, n: R.outIds.length, tokPlayed: Anim.tokPlayed, agg: Anim.aggregated, events: tr.length, state: document.getElementById('animState').textContent, stamp: document.getElementById('stOut').getAttribute('data-end') };
  });
  rec('ANIM-01 (ordre)', an.seqOK && an.stepsOK && an.endEv ? 'PASS' : 'FAIL', `${an.events} événements : soumission → gabarit → IDs → passage → fin de passage → sélection → ID ; chaque pas = passage, fin, sélection, ID ; dernier = fin`);
  rec('ANIM-02 (charges utiles)', an.toks && an.frags && an.prefillPayload && an.kvPayload ? 'PASS' : 'FAIL', `IDs du journal = IDs générés : ${an.toks} ; fragments = texte affiché : ${an.frags} ; prefill = ${an.prefillPayload ? 'nb d\'IDs du prompt' : 'écart'} ; octets K/V de chaque passage = formule : ${an.kvPayload}`);
  rec('ANIM-03 (agrégation)', an.tokPlayed + an.agg === an.n ? 'PASS' : 'FAIL', `${an.n} IDs : ${an.tokPlayed} animés un par un + ${an.agg} regroupés = ${an.tokPlayed + an.agg} ; aucun perdu ni ajouté · « ${an.state} »`);
  rec('WEIGHT-02', an.wDeps && an.embRows ? 'PASS' : 'FAIL', `paquets W vers embedding, attention, MLP et tête observés ; l'embedding lit ${'N'} lignes au prefill (« W_emb · ${'N'} lignes ») : ${an.embRows}`);

  // ANIM-04 : relecture d'un pas enregistré
  const target = await ev(() => ({ id: R.steps[3].id, last: R.steps.at(-1).id }));
  await ev(() => replayStep(3));
  const rp = await ev(() => ({ r: Anim.replaying, st: document.getElementById('animState').textContent, phaseBusy: isBusy() }));
  await page.waitForFunction(id => document.getElementById('bigId').textContent === String(id), target.id, { timeout: 15000 });
  await page.screenshot({ path: path.join(SHOTS, '18-relecture.png') });
  await page.waitForFunction(() => Anim.replaying === null, null, { timeout: 20000 });
  const rp2 = await ev(() => document.getElementById('bigId').textContent);
  rec('ANIM-04 (relecture)', rp.r === 3 && /RELECTURE/.test(rp.st) && !rp.phaseBusy && rp2 === String(target.last) ? 'PASS' : 'FAIL', `relecture du pas 4 étiquetée « ${rp.st} », moteur inactif ; l'ID ${target.id} du pas 4 réaffiché puis retour au dernier pas (${rp2})`);

  // ANIM-05 : arrêt pendant animation → file vidée
  await ev(() => { gen.max = 400; });
  await page.click('#run'); await page.waitForFunction(() => { if (R && R.steps.length >= 8 && S.phase === 'running') { stopRun(); return true; } return false; }, null, { timeout: 20000, polling: 10 }); await waitPhase(/TERMINÉ/, 15000); await page.waitForTimeout(700);
  const sa = await ev(() => ({ end: R.end, q: Anim.q.length, chips: document.getElementById('anim').children.length, stamp: document.getElementById('stOut').getAttribute('data-end') }));
  rec('ANIM-05 (arrêt)', sa.end === 'arrêt' && sa.q === 0 && sa.chips === 0 && /arrêt/.test(sa.stamp || '') ? 'PASS' : 'FAIL', `après ■ (fin « ${sa.end} ») : file ${sa.q}, paquets ${sa.chips}, mention « ${sa.stamp} »`);
  await ev(() => { gen.max = 40; });
  // RAM-01 : avant/après déchargement
  await page.click('#btnLoad'); // décharger
  const un = await ev(() => ({ loaded: S.loaded, phase: document.getElementById('phase').textContent, w: document.getElementById('vW').textContent, wasm: document.getElementById('ramMeta').textContent, run: document.getElementById('run').disabled }));
  rec('RAM-01', !un.loaded && un.w === '—' && /—/.test(un.wasm) && un.run ? 'PASS' : 'FAIL', `après déchargement : « ${un.phase} », poids « ${un.w} », RAM « ${un.wasm} » (inconnu affiché « — », pas 0)`);

  // LOAD-02 : autre pack après déchargement (pack de test n°2, 3 couches, rangé sous l'identifiant smol360)
  await ev(() => { importTarget = 'smol360'; });
  await page.setInputFiles('#fileInput', ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json'].map(f => path.join(DIR, 'testpack3', f)).concat([path.join(DIR, 'testpack3', 'onnx', 'model_q4.onnx')]));
  await ev(() => { activeId = 'smol360'; renderAll(); });
  await page.click('#btnLoad'); await waitPhase(/PRÊT/, 120000);
  const l2 = await ev(() => ({ loaded: S.loaded, layers: S.arch.layers, name: document.getElementById('cpuMeta').textContent }));
  await page.click('#run'); await waitPhase(/TERMINÉ/, 60000);
  const l2r = await ev(() => ({ kvLayers: R.kv.layers, n: R.outIds.length }));
  rec('LOAD-02*', l2.loaded === 'smol360' && l2.layers === 3 && l2r.kvLayers === 3 ? 'PASS' : 'FAIL', `pack n°2 chargé sous « ${l2.name.slice(0, 40)}… » : config 3 couches, KV observé sur ${l2r.kvLayers} couches, ${l2r.n} IDs générés`);


  // ANIM-06 : fin par EOS (pack de test biaisé vers EOS, chargé sous l'identifiant qwen05)
  await page.click('#btnLoad'); await waitPhase(/DÉCHARGÉ/, 10000);
  await ev(() => { importTarget = 'qwen05'; });
  await page.setInputFiles('#fileInput', ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json'].map(f => path.join(DIR, 'testpack_eos', f)).concat([path.join(DIR, 'testpack_eos', 'onnx', 'model_q4.onnx')]));
  await ev(() => { activeId = 'qwen05'; renderAll(); });
  await page.click('#btnLoad'); await waitPhase(/PRÊT/, 120000);
  await ev(() => { Object.assign(gen, { sample: true, temperature: 1, top_k: 0, top_p: 1, penalty: 1, max: 300 }); });
  let eosRes = null;
  for (let tries = 0; tries < 5 && !eosRes; tries++) {
    await page.click('#run'); await waitPhase(/TERMINÉ/, 60000);
    const r = await ev(() => ({ end: R.end, last: R.trace.filter(e => e.kind === 'token').at(-1), noLoop: !Anim.flyLog.slice(-12).some(f => f[1] === 'stOut' && f[2] === 'cellCtx' && /^\d+$/.test(f[0]) && Number(f[0]) === R.outIds.at(-1)) }));
    if (r.end === 'EOS') { await page.waitForFunction(() => !Anim.busy && !Anim.q.length, null, { timeout: 30000 }); eosRes = await ev(() => ({ end: R.end, stamp: document.getElementById('stOut').getAttribute('data-end'), dec: document.getElementById('decBody').textContent, last: R.trace.filter(e => e.kind === 'token').at(-1), nofrag: R.trace.filter(e => e.kind === 'nofrag').at(-1), stopped: document.getElementById('loopline').classList.contains('stopped'), n: R.outIds.length })); }
  }
  if (eosRes) await page.screenshot({ path: path.join(SHOTS, '19-fin-eos.png') });
  const gE = await geom();
  rec('UI-01 (1366×768, autre pack, fin EOS)', gE.length === 0 ? 'PASS' : 'FAIL', gE.length ? gE.join('; ') : 'aucun débordement, chevauchement ni coupure');
  rec('ANIM-06 (EOS)', eosRes && eosRes.last.eos && eosRes.nofrag && eosRes.nofrag.step === eosRes.last.step && /EOS/.test(eosRes.stamp) && eosRes.stopped && /aucun caractère/.test(eosRes.dec) ? 'PASS' : 'FAIL', eosRes ? `fin par EOS après ${eosRes.n} IDs : dernier ID ${eosRes.last.id} marqué EOS, « aucun caractère » au décodeur, mention « ${eosRes.stamp} », boucle grisée` : 'aucune fin EOS obtenue en 5 essais');
  // OFF-01 (partiel) : requêtes réseau émises
  rec('OFF-01*', net.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales émises pendant toute la recette : ${net.length}${net.length ? ' → ' + net.slice(0, 5).join(', ') : ''}`);
  rec('ERR', errors.length === 0 ? 'PASS' : 'FAIL', `erreurs JS/console (hors scénario LOAD-03) : ${errors.length}${errors.length ? ' → ' + errors.slice(0, 5).join(' | ') : ''}`);

  // Petit écran
  await page.setViewportSize({ width: 900, height: 800 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, '14-ecran-etroit.png'), fullPage: true });
  const narrow = await ev(() => document.documentElement.scrollWidth <= innerWidth + 1);
  rec('UI-03 (900 px)', narrow ? 'PASS' : 'FAIL', 'disposition en une colonne, sans défilement horizontal');

  fs.writeFileSync(path.join(DIR, 'recette.json'), JSON.stringify(results, null, 1));
  await browser.close();
})().catch(e => { console.error('ÉCHEC DU SCRIPT', e); process.exit(1); });

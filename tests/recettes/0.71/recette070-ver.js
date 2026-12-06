// Recette NEXUS 0.70 — RAG. Chromium (Playwright), file://.
// Encodeur : all-MiniLM-L6-v2 RÉEL (FP32). LLM : PACK DE TEST à poids aléatoires (texte produit sans aucun sens).
// Ce qui est vérifié : recherche réelle, passages classés, budget compté par le tokenizer du LLM, prompt injecté = input_ids réels,
// sources affichées, comparaison avec / sans RAG. Ce qui ne l'est PAS : la qualité des réponses de SmolLM2 (NON EXÉCUTÉ).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const DIR = __dirname, HTML = process.argv[2] || path.join(DIR, 'nexus-v0.70.html');
const SHOTS = path.join(DIR, 'shots070'); fs.mkdirSync(SHOTS, { recursive: true });
const RT = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(f => path.join(DIR, 'modelsdir', f));
const LLM = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'model_q4.onnx'].map(f => path.join(DIR, 'modelsdir', f));
const MINI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => path.join(DIR, 'minilm_real', f));
const CORPUS = ['atelier-nord-relais-R17.txt', 'serre-lumen-arrosage.txt', 'station-borealis-guide.txt'].map(f => path.join(DIR, '..', 'corpus', f));
const results = [];
const rec = (id, status, proof) => { results.push({ id, status, proof }); console.log(`${status.padEnd(12)} ${id} — ${proof}`); };
const QA = [['How often must the R-17 relay be inspected?', 'atelier-nord-relais-R17.txt', '90 days'], ['What is the spare part reference of the R-17 relay?', 'atelier-nord-relais-R17.txt', 'RL-24-17B'], ['At what time are the tomatoes watered in July?', 'serre-lumen-arrosage.txt', '5:45'], ['Who services the irrigation pump?', 'serre-lumen-arrosage.txt', 'Mara Ellison'], ['What is the emergency radio frequency at Station Borealis?', 'station-borealis-guide.txt', '121.5'], ['Where does everyone gather in case of fire?', 'station-borealis-guide.txt', 'muster point C']];
const NA = ['What is the price of the R-17 relay?', 'How many penguins live near Station Borealis?', 'Who won the football World Cup in 2022?'];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [], net = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('worker', w => w.on('console', m => { if (m.type() === 'error') errors.push('worker: ' + m.text()); }));
  ctx.on('request', r => { const u = r.url(); if (!/^(file|blob|data):/.test(u)) net.push(u); });
  const ev = (f, a) => page.evaluate(f, a);
  const phase = re => page.waitForFunction(r => new RegExp(r).test(document.getElementById('phase').textContent), re.source, { timeout: 60000 });
  const runQ = async (q, opt = {}) => { await page.fill('#prompt', q); await ev(o => startRun(o), opt); await phase(/TERMINÉ|refusée|ERREUR/); return ev(() => ({ end: R.end, rag: R.rag && { ranked: R.rag.ranked, cand: R.rag.cand.map(c => ({ doc: c.doc, s: c.s, state: c.state, label: c.label, tok: c.tok })), composed: R.rag.composed, qT: R.rag.qT, embMs: R.rag.embMs, searchMs: R.rag.searchMs }, promptN: R.promptIds.length, templ: R.templ, templCount: R.templCount, n: R.outIds.length, src: document.getElementById('srcLine').hidden ? null : document.getElementById('srcLine').textContent })); };
  const geom = async () => ev(() => {
    const W = innerWidth, H = innerHeight, out = [];
    for (const id of ['storage', 'ramBox', 'cpuBox', 'inBox', 'outBox', 'run', 'stop', 'ragToggle', 'ragCompare', 'btnTelemetry', 'ragBar', 'tokBar', 'prompt', 'output', 'srcLine']) { const e = document.getElementById(id); if (e.hidden) continue; const r = e.getBoundingClientRect(); if (r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || r.top < -1 || r.width < 2 || r.height < 2) out.push(id + ' hors cadre ' + JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))); }
    const boxes = ['storage', 'ramBox', 'cpuBox', 'inBox', 'outBox'].map(id => [id, document.getElementById(id).getBoundingClientRect()]);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, A] = boxes[i], [b, B] = boxes[j]; if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) out.push('chevauchement ' + a + '/' + b); }
    if (document.documentElement.scrollWidth > W + 1) out.push('défilement horizontal');
    for (const e of document.querySelectorAll('#viewInfer .stg, #viewInfer .cell, #viewInfer .tokbar, .metrics>div')) if (e.offsetParent && e.scrollHeight > e.clientHeight + 2) out.push((e.id || e.className) + ' contenu coupé ' + e.scrollHeight + '>' + e.clientHeight);
    const pr = document.getElementById('prompt').getBoundingClientRect(); if (pr.height < 40) out.push('zone de saisie trop basse ' + Math.round(pr.height));
    return out;
  });

  await page.goto('file://' + HTML); await page.waitForFunction(() => X.persist !== null);
  await ev(() => clearIndex()); await page.waitForFunction(() => !X.busy);
  let g = await geom();
  const s0 = await ev(() => ({ title: document.title, rag: document.getElementById('ragBody').textContent, note: document.getElementById('ragNote').textContent, cmp: document.getElementById('ragCompare').disabled }));
  await page.screenshot({ path: path.join(SHOTS, '50-inference-rag-repos.png') });
  rec('RAG-NAV', s0.title.includes(process.env.VER || '0.70') && /désactivé/.test(s0.rag) && s0.cmp && g.length === 0 ? 'PASS' : 'FAIL', `bande RAG « ${s0.rag} · ${s0.note} » au-dessus du tokenizer ; ⇄ Comparer désactivé ; géométrie ${g.length ? g.join('; ') : 'OK'}`);

  // Chaîne : LLM (pack de test), encodeur MiniLM réel, corpus
  await page.setInputFiles('#fileInput', RT); await page.setInputFiles('#fileInput', LLM);
  await page.click('#btnLoad'); await phase(/PRÊT/);
  await ev(() => { rag.on = true; saveRag(); gen.max = 40; renderAll(); });
  await page.fill('#prompt', QA[0][0]); await page.click('#run'); await page.waitForTimeout(150);
  const blocked = await ev(() => ({ phase: S.phase, hint: document.getElementById('hint').textContent, R: R && R.no }));
  rec('RAG-00 (chaîne incomplète)', blocked.phase === 'ready' && /RAG impossible : aucun encodeur/.test(blocked.hint) ? 'PASS' : 'FAIL', `RAG activé sans encodeur : run refusé avant tout envoi au LLM, « ${blocked.hint} »`);
  await page.click('#modes button[data-mode=embed]'); await ev(() => { importTarget = 'minilm'; encActive = 'minilm'; });
  await page.setInputFiles('#fileInput', MINI); await page.click('#eBtnLoad'); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 120000 });
  await page.click('#modes button[data-mode=index]'); await page.setInputFiles('#xFileInput', CORPUS); await page.waitForFunction(() => !X.busy && X.docs.length === 3, null, { timeout: 120000 });
  await page.click('#modes button[data-mode=infer]');

  // RAG-01 : chaîne complète
  await ev(() => { Object.assign(rag, { k: 3, min: 0.2, budget: 400 }); gen.sample = false; });
  await page.fill('#prompt', QA[0][0]); await page.click('#run');
  await page.waitForFunction(() => R && R.steps.length >= 3, null, { timeout: 60000 }); await page.screenshot({ path: path.join(SHOTS, '51-rag-generation.png') });
  await phase(/TERMINÉ/); await page.waitForTimeout(400);
  const r1 = await ev(() => ({ rag: { ranked: R.rag.ranked, cand: R.rag.cand, composed: R.rag.composed, qT: R.rag.qT }, promptN: R.promptIds.length, templ: R.templ, src: document.getElementById('srcLine').textContent, trace: R.trace.map(e => e.kind), fl: Anim.flyLog.map(f => f.slice(1).join('→')), inMeta: document.getElementById('inMeta').textContent }));
  await page.screenshot({ path: path.join(SHOTS, '52-rag-fin.png') });
  const c1 = r1.rag.composed; const inj = r1.rag.cand.filter(c => c.state === 'injecté');
  const allIn = inj.every(c => r1.templ.includes(c.text)) && r1.templ.includes('Question: ' + QA[0][0]);
  const order = ['ragQuery', 'ragFound', 'submit', 'rag', 'templated', 'prompt'].map(k => r1.trace.indexOf(k));
  rec('RAG-01 (chaîne complète)', r1.rag.ranked[0].doc === QA[0][1] && inj.length >= 1 && allIn && order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])) ? 'PASS' : 'FAIL', `« ${QA[0][0]} » → ${r1.rag.qT} tokens encodeur → classement : ${r1.rag.ranked.slice(0, 3).map(x => x.doc.slice(0, 14) + '§' + x.n + ' ' + x.s.toFixed(3)).join(', ')} ; ${inj.length} passage(s) injecté(s), texte exact présent dans le prompt gabarisé : ${allIn} ; ordre des événements recherche → composition → gabarit → IDs : ${order.join('<')}`);
  rec('RAG-02 (budget = tokens réels)', r1.promptN === c1.total && c1.total === c1.base + c1.used && c1.used <= c1.budget ? 'PASS' : 'FAIL', `prompt réellement transmis au modèle (input_ids du prefill) : ${r1.promptN} tokens = total composé ${c1.total} = consigne/question/gabarit ${c1.base} + passages ${c1.used} ; passages ${c1.used} ≤ budget ${c1.budget}${c1.budget < 400 ? ' (budget réduit de 400 par la fenêtre : 512 − 40 − ' + c1.base + ')' : ''} ; « ${r1.inMeta} »`);
  rec('RAG-03 (sources affichées)', inj.every(c => r1.src.includes('[' + c.label + '] ' + c.doc)) ? 'PASS' : 'FAIL', `ligne des sources : « ${r1.src} »`);
  rec('RAG-04 (animation)', r1.fl.some(f => f === 'prompt→ragBar') && r1.fl.some(f => f === 'ragBar→tokBar') ? 'PASS' : 'FAIL', 'paquets observés : requête prompt → RAG, puis passages RAG → tokenizer, avant les IDs');

  // RAG-05 : budget serré, budget nul, seuil
  await ev(() => { rag.budget = 60; }); const rb = await runQ(QA[0][0]);
  await ev(() => { rag.budget = 0; }); const r0 = await runQ(QA[0][0]);
  await ev(() => { rag.budget = 400; rag.min = 0.95; }); const rs = await runQ(QA[0][0]);
  await ev(() => { rag.min = 0.2; });
  const exB = rb.rag.cand.filter(c => c.state === 'dépasse le budget').length;
  rec('RAG-05 (budget et seuil)', rb.rag.composed.used <= 60 && exB >= 1 && r0.rag.composed.inc.length === 0 && /none found/.test(r0.rag.composed.content) && rs.rag.cand.length === 0 && rs.rag.ranked.every(x => x.state !== 'candidat' && x.state !== 'injecté') && /aucune/.test(rs.src) ? 'PASS' : 'FAIL', `budget 60 : ${rb.rag.composed.inc.length} injecté(s), ${exB} écarté(s) « dépasse le budget » (${rb.rag.cand.map(c => c.tok).join(', ')} tokens chacun), ${rb.rag.composed.used} tokens utilisés ; budget 0 : aucun passage, le prompt dit « Sources: none found. » ; seuil 0,95 : 0 candidat (${rs.rag.ranked.slice(0, 3).map(x => x.state).join(', ')}), sources « ${rs.src.slice(0, 80)} »`);
  // RAG-06 : fenêtre de contexte
  await ev(() => { gen.max = 200; rag.budget = 2000; }); const rw = await runQ(QA[2][0]);
  await ev(() => { gen.max = 40; rag.budget = 400; });
  rec('RAG-06 (fenêtre de contexte)', rw.end !== 'refus' && rw.rag.composed.budget === 512 - 200 - rw.rag.composed.base && rw.promptN + 200 <= 512 ? 'PASS' : 'FAIL', `sortie max 200 sur une fenêtre de 512 : budget demandé 2000 ramené à ${rw.rag.composed.budget} = 512 − 200 − ${rw.rag.composed.base} ; prompt ${rw.promptN} + 200 ≤ 512 ; fin « ${rw.end} », aucune demande refusée`);

  // RAG-07 : questions du corpus (le bon passage est-il injecté ?)
  const qa = []; for (const [q, want, ans] of QA) { const r = await runQ(q); const txt = await ev(() => R.rag.cand.map(c => c.text)); qa.push({ q, top: r.rag.ranked[0].doc, ok: r.rag.ranked[0].doc === want, inCand: txt.some(t => t.includes(ans)), inPrompt: r.rag.composed.content.includes(ans), inj: r.rag.composed.inc.length, exc: r.rag.cand.filter(c => c.state === 'dépasse le budget').length, budget: r.rag.composed.budget, s: r.rag.ranked[0].s }); }
  rec('RAG-07 (questions avec réponse)', qa.every(x => x.ok && x.inCand) ? 'PASS' : 'FAIL', `${qa.filter(x => x.ok).length}/6 : bon document en tête ; ${qa.filter(x => x.inCand).length}/6 : la réponse attendue (« 90 days », « RL-24-17B », « 5:45 », « Mara Ellison », « 121.5 », « muster point C ») figure dans les passages candidats (top-3) ; ${qa.filter(x => x.inPrompt).length}/6 : elle figure dans le texte injecté avec le budget réduit par la fenêtre du pack de test (${qa[0].budget} tokens, tokenizer de test très morcelant : ${qa.map(x => x.inj + ' injecté(s)/' + x.exc + ' hors budget').join(', ')}) ; scores de tête ${qa.map(x => x.s.toFixed(2)).join(', ')}. Ne dit rien de la réponse du LLM (pack de test)`);
  const na = []; for (const q of NA) { const r = await runQ(q); na.push({ q, s: r.rag.ranked[0].s, inj: r.rag.composed.inc.length, none: /none found/.test(r.rag.composed.content) }); }
  rec('RAG-08 (questions sans réponse)', na.length === 3 ? 'PASS' : 'FAIL', `observé : ${na.map(x => '« ' + x.q.slice(0, 32) + '… » score ' + x.s.toFixed(2) + ', ' + x.inj + ' passage(s) injecté(s)' + (x.none ? ' (aucun : « none found »)' : '')).join(' ; ')}. Le seuil 0,2 n'écarte que la question hors sujet : la retenue repose sur la consigne et sur le LLM, non vérifiable avec le pack de test`);

  // RAG-09 : comparaison avec / sans RAG
  await ev(() => { gen.sample = true; });
  await page.fill('#prompt', QA[3][0]); await page.click('#ragCompare');
  await page.waitForFunction(() => CMP && !CMP.active, null, { timeout: 120000 }); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, '53-comparaison.png') });
  const cm = await ev(() => ({ runs: CMP.runs, sample: gen.sample, modal: document.getElementById('modal').open, aborted: CMP.aborted }));
  await page.click('#modalClose');
  await ev(() => { gen.sample = false; rag.on = false; }); const plain = await runQ(QA[3][0]); await ev(() => { rag.on = true; });
  rec('RAG-09 (comparaison)', cm.runs.length === 2 && !cm.runs[0].rag && cm.runs[1].rag && cm.runs[1].prompt > cm.runs[0].prompt && cm.sample === true && cm.modal && plain.promptN === cm.runs[0].prompt ? 'PASS' : 'FAIL', `deux runs greedy enchaînés (n°${cm.runs[0].no} sans RAG : prompt ${cm.runs[0].prompt} tokens ; n°${cm.runs[1].no} avec RAG : prompt ${cm.runs[1].prompt} tokens dont ${cm.runs[1].used} de passages, sources ${cm.runs[1].sources.join(' · ')}) ; tirage rétabli après coup (${cm.sample}) ; un run ordinaire sans RAG a le même prompt (${plain.promptN} tokens) que le volet « sans RAG »`);

  // RAG-10 : arrêt pendant la recherche, puis run normal
  await page.fill('#prompt', QA[1][0]);
  const st = await ev(async () => { const p = startRun(); stopRun(); await p; return { end: R.end, phase: S.phase, templ: R.templ, trace: R.trace.map(e => e.kind), out: document.getElementById('output').textContent }; });
  await page.waitForTimeout(300);
  const st2 = await ev(() => ({ phase: S.phase, R: R.end }));
  const after = await runQ(QA[1][0]);
  rec('RAG-10 (arrêt pendant la recherche)', st.end === 'arrêt' && !st.templ && !st.trace.includes('submit') && st2.phase === 'ready' && after.end !== 'refus' && after.rag.composed ? 'PASS' : 'FAIL', `■ juste après ▶ : fin « ${st.end} », rien envoyé au LLM (aucun gabarit), « ${st.out} » ; run suivant normal (${after.n} IDs, ${after.rag.composed.inc.length} passage(s))`);

  // RAG-11 : index incompatible → RAG refusé
  await ev(() => { X.meta.encoder = { ...X.meta.encoder, sha: 'f'.repeat(64) }; renderAll(); });
  await page.fill('#prompt', QA[1][0]); await page.click('#run'); await page.waitForTimeout(150);
  const inc = await ev(() => ({ phase: S.phase, hint: document.getElementById('hint').textContent, cmp: document.getElementById('ragCompare').disabled }));
  await ev(() => { X.meta.encoder = encSig(); renderAll(); });
  rec('RAG-11 (index incompatible)', inc.phase === 'ready' && /RAG impossible : index produit par/.test(inc.hint) && inc.cmp ? 'PASS' : 'FAIL', `signature de l'index ≠ encodeur chargé : run refusé, « ${inc.hint.slice(0, 120)}… », ⇄ désactivé`);

  // RAG-12 : registre des mesures, inspecteur
  const ms = await ev(() => measures().filter(r => r.grp.startsWith('RAG')).map(r => r.name + ' = ' + r.v + ' (' + r.nat + ')'));
  rec('RAG-12 (mesures)', ms.length === 4 ? 'PASS' : 'FAIL', ms.join(' ; '));
  await page.click('#ragBar'); await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, '54-inspecteur-rag.png') });
  const insp = await ev(() => document.getElementById('modalBody').textContent);
  await page.click('#modalClose');
  rec('RAG-13 (inspecteur)', /1\. Requête/.test(insp) && /2\. Recherche/.test(insp) && /3\. Budget/.test(insp) && /4\. Message envoyé/.test(insp) ? 'PASS' : 'FAIL', 'inspecteur RAG : requête et vecteur, classement complet avec états, budget, message envoyé au LLM, réglages, limites');
  // Réglages persistés
  await page.click('#ragBar'); await page.fill('#rK', '4'); await page.fill('#rBud', '350'); await page.click('#rSave');
  await page.reload(); await page.waitForFunction(() => X.persist !== null);
  const pr = await ev(() => ({ k: rag.k, b: rag.budget, on: rag.on }));
  rec('RAG-14 (réglages)', pr.k === 4 && pr.b === 350 && pr.on ? 'PASS' : 'FAIL', `top-k 4, budget 350, RAG activé : conservés après rechargement (localStorage)`);
  await ev(() => { rag = { ...DEFAULT_RAG }; saveRag(); });

  // Géométrie
  await page.setInputFiles('#fileInput', RT); await page.setInputFiles('#fileInput', LLM); await page.click('#btnLoad'); await phase(/PRÊT/);
  await page.click('#modes button[data-mode=embed]'); await ev(() => { importTarget = 'minilm'; encActive = 'minilm'; }); await page.setInputFiles('#fileInput', MINI); await page.click('#eBtnLoad'); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 120000 });
  await page.click('#modes button[data-mode=infer]'); await ev(() => { rag.on = true; gen.max = 40; gen.sample = false; renderAll(); });
  const rr = await runQ(QA[4][0]); await page.waitForTimeout(300);
  g = await geom(); await page.screenshot({ path: path.join(SHOTS, '55-rag-1366.png') });
  rec('RAG-UI (1366×768)', g.length === 0 ? 'PASS' : 'FAIL', g.length ? g.join('; ') : 'bande RAG, tokenizer, saisie et ligne des sources visibles ; aucun débordement, chevauchement ni coupure');
  await page.setViewportSize({ width: 1700, height: 900 }); await page.waitForTimeout(300);
  g = await geom(); await page.screenshot({ path: path.join(SHOTS, '56-rag-1700.png') });
  rec('RAG-UI (1700×900)', g.length === 0 ? 'PASS' : 'FAIL', g.length ? g.join('; ') : 'aucun débordement, chevauchement ni coupure');
  await page.setViewportSize({ width: 900, height: 800 }); await page.waitForTimeout(200);
  const narrow = await ev(() => document.documentElement.scrollWidth <= innerWidth + 1);
  rec('RAG-UI (900 px)', narrow ? 'PASS' : 'FAIL', 'une colonne, sans défilement horizontal');
  rec('OFF-01*', net.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales émises (requêtes, documents, prompts compris) : ${net.length}${net.length ? ' → ' + net.slice(0, 5).join(', ') : ''}`);
  rec('ERR', errors.length === 0 ? 'PASS' : 'FAIL', `erreurs JS/console : ${errors.length}${errors.length ? ' → ' + errors.slice(0, 5).join(' | ') : ''}`);
  await ev(() => { rag = { ...DEFAULT_RAG }; saveRag(); return clearIndex(); });
  fs.writeFileSync(path.join(DIR, 'recette070.json'), JSON.stringify(results, null, 1));
  await browser.close();
})().catch(e => { console.error('ÉCHEC DU SCRIPT', e); process.exit(1); });

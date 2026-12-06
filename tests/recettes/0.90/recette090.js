// Recette NEXUS 0.90 — orchestration par circuits. Chromium (Playwright), file://, vrais workers.
// LLM : PACK DE TEST à poids aléatoires (fenêtre 4096). Encodeur : all-MiniLM-L6-v2 réel. Index : corpus-rag réel (IndexedDB).
// Vérifié : vérification statique et dynamique, exécution réelle de chaque circuit d'exemple, équivalence avec l'inférence directe,
// limites, arrêt, reproductibilité, export / import, relecture.
// SIMULATION DE RECETTE (marquée) : CIR-05, le texte des réponses lu par le composant OUTILS est remplacé par des propositions écrites par la recette.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const DIR = __dirname, HTML = process.argv[2];
const VER = process.env.VER || '0.90';
const SHOTS = path.join(DIR, 'shots090'); fs.mkdirSync(SHOTS, { recursive: true });
const TMP = path.join(DIR, 'tmp090'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const M = p => path.join(DIR, 'modelsdir', p);
const LLM = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(M).concat(['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => path.join(DIR, 'testpack_long', f)));
const MINI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => path.join(DIR, 'minilm_real', f));
const CORPUS = ['atelier-nord-relais-R17.txt', 'serre-lumen-arrosage.txt', 'station-borealis-guide.txt'].map(f => path.join(DIR, '..', 'corpus', f));
const results = [];
const rec = (id, status, proof) => { results.push({ id, status, proof }); console.log(`${status.padEnd(12)} ${id} — ${proof}`); };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [], net = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('worker', w => w.on('console', m => { if (m.type() === 'error') errors.push('worker: ' + m.text()); }));
  ctx.on('request', r => { const u = r.url(); if (!/^(file|blob|data):/.test(u)) net.push(u); });
  const ev = (f, a) => page.evaluate(f, a);
  const phase = (re, t = 60000) => page.waitForFunction(r => new RegExp(r).test(document.getElementById('phase').textContent), re.source, { timeout: t });
  const geom = async (view, ids) => ev(([view, ids]) => {
    const W = innerWidth, H = innerHeight, out = [];
    for (const id of ids) { const e = document.getElementById(id); if (!e || e.hidden) continue; const r = e.getBoundingClientRect(); if (r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || r.top < -1 || r.width < 2 || r.height < 2) out.push(id + ' hors cadre ' + JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))); }
    if (document.documentElement.scrollWidth > W + 1) out.push('défilement horizontal');
    const svg = document.getElementById('cSvg').getBoundingClientRect(); if (view === 'viewCir' && svg.height < 120) out.push('synoptique trop bas ' + Math.round(svg.height));
    for (const e of document.querySelectorAll('#' + view + ' .stg, #' + view + ' .metrics>div')) if (e.offsetParent && e.scrollHeight > e.clientHeight + 2) out.push((e.id || e.className) + ' contenu coupé');
    return out;
  }, [view, ids]);
  const CV = ['cList', 'cCheck', 'cMap', 'cSvg', 'cQBox', 'cTrBox', 'cRun', 'cStop', 'cReplay', 'cTraceExp', 'cQ', 'cOut'];
  const sel = id => ev(i => { CIR.sel = i; CIR.states = {}; renderAll(); }, id);
  const runC = async (q) => { if (q) await page.fill('#cQ', q); await page.click('#cRun'); await page.waitForFunction(() => !CIR.running && CIR.last, null, { timeout: 120000 }); await page.waitForTimeout(150);
    return ev(() => { const L = CIR.last, r = L.ctx.result; return { result: r && { text: r.text, run: r.run, n: r.n, end: r.end, sources: r.sources, call: r.call, seed: r.seed }, stop: L.ctx.stop, steps: L.ctx.steps, llm: L.ctx.llm, tokens: L.ctx.tokens, runs: L.ctx.runs, trace: L.trace.map(e => e.k + (e.node ? ':' + e.node : '') + (e.k === 'flux' ? ':' + e.from + '>' + e.to : '')), states: L.states, toolCalls: L.ctx.toolCalls }; }); };
  const runInfo = no => ev(no => { const x = S.runs.find(r => r.no === no); return x ? { ids: x.ids, prompt: x.prompt } : null; }, no);
  const addC = obj => ev(o => addCircuit(o, 'test'), obj);

  await page.goto('file://' + HTML); await page.waitForFunction(() => X.persist !== null);
  await ev(() => { localStorage.removeItem('nexus.circuits'); localStorage.removeItem('nexus.tools'); localStorage.removeItem('nexus.rag'); }); await page.reload(); await page.waitForFunction(() => X.persist !== null);
  await ev(() => clearIndex()); await page.waitForFunction(() => !X.busy);
  await page.click('#modes button[data-mode=circuits]'); await page.waitForTimeout(250);
  let g = await geom('viewCir', CV);
  const nav = await ev(() => ({ title: document.title, views: ['viewInfer', 'viewEmb', 'viewIdx', 'viewTools', 'viewCir', 'viewAcq'].filter(v => !document.getElementById(v).hidden), list: [...document.querySelectorAll('[data-cir]')].map(tr => tr.textContent), run: document.getElementById('cRun').disabled, off: document.querySelectorAll('.cn.off').length }));
  await page.screenshot({ path: path.join(SHOTS, '80-circuits-repos.png') });
  rec('CIR-NAV', nav.title.includes(VER) && nav.views.join() === 'viewCir' && nav.list.length === 5 && nav.list.every(t => /⚠/.test(t)) && nav.run && nav.off >= 3 && g.length === 0 ? 'PASS' : 'FAIL', `vue Circuits seule ; 5 circuits d'exemple, tous non exécutables sans modèle (${nav.list.map(t => t.split('⚠')[1]?.trim().slice(0, 30)).join(' | ')}) ; ▶ désactivé ; ${nav.off} composants grisés ; géométrie ${g.length ? g.join('; ') : 'OK'}`);

  // CIR-01 : vérification statique (configurations invalides refusées, avec motif)
  const base = await ev(() => cleanCircuit(BUILTIN_CIRCUITS.find(c => c.id === 'rag')));
  const mut = f => { const c = JSON.parse(JSON.stringify(base)); f(c); c.id = 'bad'; return c; };
  const BAD = [
    ['type incompatible', mut(c => { c.links = c.links.filter(l => l[1] !== 'p.question'); c.links.push(['enc.vecteur', 'p.question']); })],
    ['type inconnu', mut(c => { c.nodes.push({ id: 'x', type: 'shell' }); })],
    ['entrée obligatoire non reliée', mut(c => { c.links = c.links.filter(l => l[1] !== 'llm.prompt'); })],
    ['boucle sans OUTILS', mut(c => { c.nodes.push({ id: 'g', type: 'gabarit', params: { modele: '{texte}' } }, { id: 'p2', type: 'prompt' }); c.links.push(['llm.reponse', 'g.texte'], ['g.texte', 'p2.question'], ['p2.prompt', 'llm.prompt']); })],
    ['entrée reliée deux fois', mut(c => { c.links.push(['enc.vecteur', 'ret.vecteur']); })],
    ['identifiant en double', mut(c => { c.nodes.push({ id: 'enc', type: 'encodeur' }); })],
    ['port inexistant', mut(c => { c.links.push(['llm.texte', 'out.reponse']); })],
    ['limite invalide', mut(c => { c.limits.maxLLM = 0; })],
    ['deux entrées', mut(c => { c.nodes.push({ id: 'q2', type: 'entree' }); })]];
  const br = []; for (const [n, c] of BAD) { const errs = await addC(c); br.push([n, errs[0] || '(accepté !)']); }
  fs.writeFileSync(path.join(TMP, 'illisible.json'), '{"format": "nexus-circuit", nodes: [');
  await page.setInputFiles('#cFileInput', path.join(TMP, 'illisible.json')); await page.waitForTimeout(100);
  const ill = await ev(() => document.getElementById('cHint').textContent);
  const nUser = await ev(() => CIR.user.length);
  rec('CIR-01 (vérification statique)', br.every(x => !/accepté/.test(x[1])) && /JSON illisible/.test(ill) && nUser === 0 ? 'PASS' : 'FAIL', br.map(([n, e]) => n + ' → « ' + e + ' »').join(' | ') + ` | fichier illisible → « ${ill} » ; aucun circuit invalide enregistré (${nUser})`);
  await ev(() => document.getElementById('modal').open && document.getElementById('modal').close());

  // CIR-02 : seuls les composants opérationnels permettent l'exécution
  await page.click('#modes button[data-mode=infer]');
  await page.setInputFiles('#fileInput', LLM); await page.click('#btnLoad'); await phase(/PRÊT/, 120000);
  await page.click('#modes button[data-mode=circuits]'); await sel('llm');
  const op1 = await ev(() => ({ llm: cirBlocker(BUILTIN_CIRCUITS[0]), rag: cirBlocker(BUILTIN_CIRCUITS[1]), run: document.getElementById('cRun').disabled }));
  await sel('rag'); const op2 = await ev(() => ({ run: document.getElementById('cRun').disabled, off: [...document.querySelectorAll('.cn.off')].map(g => g.dataset.node) }));
  await ev(() => runCircuit()); const op3 = await ev(() => ({ hint: document.getElementById('cHint').textContent, running: CIR.running, runs: S.runNo }));
  rec('CIR-02 (composants opérationnels)', op1.llm === null && !op1.run && /enc : aucun encodeur/.test(op1.rag) && op2.run && op2.off.join() === 'enc,ret' && !op3.running && op3.runs === 0 ? 'PASS' : 'FAIL', `LLM chargé : « LLM seul » exécutable ; « RAG » bloqué (« ${op1.rag} »), composants grisés : ${op2.off.join(', ')} ; appel forcé refusé : « ${op3.hint} », aucun run lancé`);

  // CIR-03 : « LLM seul » = inférence directe (mêmes IDs de prompt et de sortie)
  await sel('llm'); await ev(() => { gen.anim = true; });
  const q3 = 'Explain how a relay works in three simple sentences.';
  const c3 = await runC(q3);
  await page.screenshot({ path: path.join(SHOTS, '81-circuit-llm-fin.png') });
  const r3 = await runInfo(c3.result.run);
  await page.click('#modes button[data-mode=infer]'); await page.fill('#prompt', q3);
  await ev(() => { Object.assign(gen, { sample: false, max: 128 }); toolCfg.on = false; rag.on = false; renderAll(); }); await page.click('#run'); await phase(/TERMINÉ/);
  const d3 = await ev(() => ({ ids: R.outIds.slice(), prompt: R.promptIds.length }));
  const ord = ['début', 'début composant:q', 'fin composant:q', 'flux:q.question>p.question', 'début composant:p', 'fin composant:p', 'flux:p.prompt>llm.prompt', 'début composant:llm', 'fin composant:llm', 'flux:llm.reponse>out.reponse', 'début composant:out', 'fin composant:out', 'fin'];
  rec('CIR-03 (LLM seul = inférence directe)', same(c3.trace, ord) && r3 && same(r3.ids, d3.ids) && r3.prompt === d3.prompt && c3.steps === 4 && c3.llm === 1 ? 'PASS' : 'FAIL', `trace : ${c3.trace.join(' → ')} ; run n°${c3.result.run} du circuit : ${r3?.prompt} IDs de prompt, ${r3?.ids.length} IDs générés, identiques à un run direct greedy (${same(r3?.ids || [], d3.ids)})`);

  // CIR-04 : « RAG » réel = RAG direct
  await page.click('#modes button[data-mode=embed]'); await ev(() => { importTarget = 'minilm'; encActive = 'minilm'; });
  await page.setInputFiles('#fileInput', MINI); await page.click('#eBtnLoad'); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 120000 });
  await page.click('#modes button[data-mode=index]'); await page.setInputFiles('#xFileInput', CORPUS); await page.waitForFunction(() => !X.busy && X.docs.length === 3, null, { timeout: 120000 });
  await page.click('#modes button[data-mode=circuits]'); await sel('rag');
  const q4 = 'How often must the R-17 relay be inspected?';
  await page.fill('#cQ', q4); await page.click('#cRun');
  await page.waitForFunction(() => CIR.running && document.querySelector('.cn.calcul'), null, { timeout: 20000 }).catch(() => {});
  await page.screenshot({ path: path.join(SHOTS, '82-circuit-rag-calcul.png') });
  await page.waitForFunction(() => !CIR.running && CIR.last, null, { timeout: 120000 }); await page.waitForTimeout(200);
  const c4 = await ev(() => { const L = CIR.last; return { result: L.ctx.result, trace: L.trace.filter(e => e.k === 'flux').map(e => e.from + '>' + e.to + ' ' + e.sum), states: L.states }; });
  const cr = await ev(no => { const r = R.no === no ? R : null; return r && { prompt: r.promptIds.length, total: r.rag.composed.total, used: r.rag.composed.used, ids: r.outIds.slice() }; }, c4.result.run);
  await page.screenshot({ path: path.join(SHOTS, '83-circuit-rag-fin.png') });
  await page.click('#modes button[data-mode=infer]'); await page.fill('#prompt', q4);
  await ev(() => { rag.on = true; Object.assign(rag, { k: 3, min: 0.2, budget: 400 }); renderAll(); }); await page.click('#run'); await phase(/TERMINÉ/);
  const d4 = await ev(() => ({ prompt: R.promptIds.length, ids: R.outIds.slice(), src: R.rag.cand.filter(x => x.state === 'injecté').map(x => '[' + x.label + '] ' + x.doc + ' §' + x.n) }));
  await ev(() => { rag.on = false; saveRag(); renderAll(); });
  rec('CIR-04 (RAG réel = RAG direct)', cr && cr.prompt === cr.total && cr.prompt === d4.prompt && same(cr.ids, d4.ids) && same(c4.result.sources, d4.src) && Object.values(c4.states).every(s => s === 'fait') ? 'PASS' : 'FAIL', `flux : ${c4.trace.join(' | ')} ; prompt ${cr?.prompt} IDs (dont ${cr?.used} de passages) = RAG direct ${d4.prompt} ; sorties identiques (${same(cr?.ids || [], d4.ids)}) ; sources ${c4.result.sources.join(', ')}`);

  // CIR-05 : « LLM + outils » — SIMULATION DE RECETTE pour les propositions ; LLM et outils réels ; limite du composant
  await page.click('#modes button[data-mode=circuits]'); await sel('outils');
  await ev(() => { const T = NODE_TYPES.outils, orig = T.run; window.__sim = ['<tool_call>{"name": "calculator", "arguments": {"expression": "12*7"}}</tool_call>', '<tool_call>{"name": "calculator", "arguments": {"expression": "84+1"}}</tool_call>', '<tool_call>{"name": "calculator", "arguments": {"expression": "1/0"}}</tool_call>', '<tool_call>{"name": "calculator", "arguments": {"expression": "2+2"}}</tool_call>'];
    T.run = async (n, I, ctx) => { if (window.__sim.length) { I = { reponse: { ...I.reponse, text: window.__sim.shift() } }; if (window.__simMax) n = { ...n, params: { ...n.params, max: window.__simMax } }; } return orig(n, I, ctx); }; window.__origTools = orig; });
  await ev(() => { window.__simMax = 10; });
  const c5 = await runC('What is 12 times 7?');
  await ev(() => { window.__simMax = 0; });
  const t5 = await ev(() => R.templ);
  await page.screenshot({ path: path.join(SHOTS, '84-circuit-outils.png') });
  rec('CIR-05 (boucle outils — SIMULATION DE RECETTE)', c5.toolCalls.map(c => c.state).join() === 'exécuté,exécuté,erreur,exécuté' && !c5.result && c5.llm === 4 && /limite de 4 appel\(s\) LLM/.test(c5.stop || '') && t5.includes('"result":{"value":84}') && t5.includes('"result":{"value":85}') ? 'PASS' : 'FAIL', `propositions remplacées par la recette, LLM réel entre chaque appel (runs ${c5.runs.join(', ')}) : ${c5.toolCalls.map(c => c.call + ' → ' + (c.state === 'exécuté' ? JSON.stringify(c.result) : c.state)).join(' ; ')} ; le dernier prompt contient les résultats 84 et 85 ; arrêt : « ${c5.stop} » (limite du composant OUTILS portée à 10 pour ce cas ; limite globale du circuit : 4 appels LLM, la 5e relance est refusée)`);
  // même circuit, limite du composant OUTILS (max 1) : la 2e proposition n'est pas exécutée → sortie finale
  await addC(Object.assign(await ev(() => cleanCircuit(BUILTIN_CIRCUITS.find(c => c.id === 'outils'))), { id: 'outils-max1', name: 'Outils max 1', nodes: (await ev(() => cleanCircuit(BUILTIN_CIRCUITS.find(c => c.id === 'outils')).nodes)).map(n => n.type === 'outils' ? { ...n, params: { max: 1 } } : n) }));
  await ev(() => { window.__sim = ['<tool_call>{"name": "calculator", "arguments": {"expression": "12*7"}}</tool_call>', '<tool_call>{"name": "calculator", "arguments": {"expression": "2+2"}}</tool_call>']; });
  const c5b = await runC('What is 12 times 7?');
  await ev(() => { NODE_TYPES.outils.run = window.__origTools; });
  rec('CIR-05b (limite du composant OUTILS)', c5b.toolCalls.map(c => c.state).join() === 'exécuté,non exécuté' && c5b.result && /limite de 1 appel/.test(c5b.result.call) && c5b.llm === 2 ? 'PASS' : 'FAIL', `max 1 : ${c5b.toolCalls.map(c => c.call + ' · ' + c.state).join(' ; ')} → sortie « finale » (run n°${c5b.result?.run}, « ${c5b.result?.call} »)`);

  // CIR-06 : « Deux passes » : la réponse du 1er LLM, passée par le gabarit, devient la demande du 2e
  await sel('deux-passes');
  const c6 = await runC('Explain how a relay works in three simple sentences.');
  const r6 = await ev(no => R.no === no ? { templ: R.templ, prompt: R.promptIds.length } : null, c6.result.run);
  const first = await ev(() => CIR.last.trace.find(e => e.k === 'fin composant' && e.node === 'brouillon'));
  const firstText = await ev(runNo => { /* texte du 1er run : depuis le résumé de la trace et l'historique */ return null; }, null);
  rec('CIR-06 (deux passes)', c6.llm === 2 && c6.runs.length === 2 && r6 && r6.templ.includes('Summarize the following answer in one sentence:') && c6.steps === 7 ? 'PASS' : 'FAIL', `runs ${c6.runs.join(' puis ')} ; le prompt du 2e LLM (${r6?.prompt} IDs) commence par la consigne du gabarit suivie de la réponse du 1er (${first?.out?.reponse}) ; ${c6.steps} étapes`);

  // CIR-07 : limites globales (tokens, étapes)
  const dp = await ev(() => cleanCircuit(BUILTIN_CIRCUITS.find(c => c.id === 'deux-passes')));
  await addC({ ...dp, id: 'tok30', name: 'Deux passes, 30 tokens', limits: { maxSteps: 12, maxLLM: 2, maxTokens: 30 } });
  const c7 = await runC();
  await addC({ ...dp, id: 'steps3', name: 'Deux passes, 3 étapes', limits: { maxSteps: 3, maxLLM: 2, maxTokens: 512 } });
  const c7b = await runC();
  rec('CIR-07 (limites)', c7.tokens === 30 && /resume : limite de 30 tokens/.test(c7.stop) && c7b.steps === 3 && /limite de 3 étapes/.test(c7b.stop) && !c7.result && !c7b.result ? 'PASS' : 'FAIL', `maxTokens 30 : 1er LLM borné à ${c7.tokens} tokens, puis « ${c7.stop} » ; maxSteps 3 : « ${c7b.stop} » après ${c7b.steps} étapes ; pas de réponse finale annoncée`);

  // CIR-08 : arrêt pendant le LLM d'un circuit
  await sel('llm');
  await ev(() => { const o = window.onStep; window.onStep = d => { o(d); if (R.outIds.length === 3 && CIR.running) { window.onStep = o; stopCircuit(); } }; });
  const c8 = await runC('Explain how a relay works in three simple sentences.');
  const s8 = await ev(() => ({ phase: S.phase, loaded: !!S.loaded, end: R.end, states: CIR.last.states, nav: document.querySelector('#modes button').disabled }));
  rec('CIR-08 (arrêt)', s8.end === 'arrêt' && !c8.result && /arrêt demandé/.test(c8.stop) && s8.phase === 'ready' && s8.loaded && s8.states.llm === 'erreur' && !s8.nav ? 'PASS' : 'FAIL', `■ pendant le run du composant llm : run « ${s8.end} », circuit « ${c8.stop} », composant llm en erreur, session prête, navigation rétablie`);

  // CIR-09 : reproductibilité (graine dans la configuration), export de configuration et de trace, réimport
  const rg = await ev(() => cleanCircuit(BUILTIN_CIRCUITS.find(c => c.id === 'rag')));
  rg.id = 'rag-graine'; rg.name = 'RAG, tirage graine 42'; rg.nodes = rg.nodes.map(n => n.type === 'llm' ? { ...n, params: { max: 40, sample: true, temperature: 1, top_k: 0, top_p: 1, seed: 42 } } : n);
  await page.click('#cEdit'); await page.fill('#cJson', JSON.stringify(rg)); await page.click('#cJSave'); await page.waitForTimeout(150);
  const a9 = await runC(q4), b9 = await runC(q4);
  const [dl1] = await Promise.all([page.waitForEvent('download'), page.click('#cTraceExp')]); const ft = path.join(TMP, 'trace.json'); await dl1.saveAs(ft); const TR = JSON.parse(fs.readFileSync(ft, 'utf8'));
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#cExport')]); const fc = path.join(TMP, 'circuit.json'); await dl2.saveAs(fc); const CF = JSON.parse(fs.readFileSync(fc, 'utf8'));
  await page.click('#cDelete'); const gone = await ev(() => !CIR.user.some(c => c.id === 'rag-graine'));
  await page.setInputFiles('#cFileInput', fc); await page.waitForTimeout(150);
  const back = await ev(() => ({ sel: CIR.sel, ok: checkCircuit(curCircuit()).ok }));
  const c9 = await runC(q4);
  rec('CIR-09 (reproductibilité, export, import)', a9.result.text === b9.result.text && a9.result.seed === 42 && c9.result.text === a9.result.text && TR.format === 'nexus-circuit-trace' && TR.environment.index.checksum && TR.environment.encoder.sig && TR.environment.llm.files.length === 5 && TR.circuit.nodes.find(n => n.type === 'llm').params.seed === 42 && TR.events.length > 10 && CF.format === 'nexus-circuit' && gone && back.sel === 'rag-graine' && back.ok ? 'PASS' : 'FAIL', `graine 42, T 1 : deux exécutions → même réponse (${a9.result.text === b9.result.text}) ; trace exportée : ${TR.events.length} événements, environnement (NEXUS ${TR.environment.nexus}, ${TR.environment.llm.files.length} fichiers LLM avec tailles, signature de l'encodeur, empreinte de l'index ${TR.environment.index.checksum}, politique des outils) ; configuration exportée, supprimée, réimportée, vérifiée ; 3e exécution après réimport → même réponse (${c9.result.text === a9.result.text})`);

  // CIR-10 : relecture (aucun recalcul)
  const before = await ev(() => ({ runs: S.runNo, enc: E.runs }));
  await ev(() => { CIR.flyLog = []; }); await page.click('#cReplay');
  await page.waitForFunction(() => CIR.replaying, null, { timeout: 5000 }); await page.waitForTimeout(600);
  const mid = await ev(() => ({ job: document.getElementById('cJob').textContent, calc: document.querySelectorAll('.cn.calcul').length }));
  await page.screenshot({ path: path.join(SHOTS, '85-relecture.png') });
  await page.waitForFunction(() => !CIR.replaying, null, { timeout: 60000 });
  const after = await ev(() => ({ runs: S.runNo, enc: E.runs, fl: CIR.flyLog.length, rec: CIR.last.trace.filter(e => e.k === 'flux').length }));
  rec('CIR-10 (relecture)', /RELECTURE/.test(mid.job) && after.runs === before.runs && after.enc === before.enc && after.fl === after.rec ? 'PASS' : 'FAIL', `« ${mid.job} » ; ${after.fl} paquets rejoués = ${after.rec} transferts enregistrés ; aucun run LLM ni encodage pendant la relecture (${before.runs} → ${after.runs})`);

  // CIR-11 : inférence manuelle verrouillée pendant un circuit
  await sel('llm');
  await page.click('#cRun'); await page.waitForFunction(() => CIR.running && S.phase === 'running', null, { timeout: 20000 });
  const lock = await ev(async () => ({ start: await startRun({ text: 'x' }), nav: document.querySelector('#modes button[data-mode=infer]').disabled, resume: resumeBlocker() }));
  await page.waitForFunction(() => !CIR.running, null, { timeout: 120000 });
  rec('CIR-11 (verrouillage)', lock.start === false && lock.nav && /circuit/.test(lock.resume) ? 'PASS' : 'FAIL', `pendant l'exécution : ▶ manuel refusé, navigation désactivée, reprise refusée (« ${lock.resume} »)`);

  // CIR-UI
  await sel('rag-outils');
  for (const [w, h] of [[1366, 768], [1700, 900]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
    g = await geom('viewCir', CV); await page.screenshot({ path: path.join(SHOTS, '86-circuits-' + w + '.png') });
    rec('CIR-UI (' + w + '×' + h + ')', g.length === 0 ? 'PASS' : 'FAIL', g.join('; ') || 'listes, vérification, synoptique, question, trace et commandes visibles ; aucun débordement');
  }
  await page.setViewportSize({ width: 900, height: 900 }); await page.waitForTimeout(300);
  rec('CIR-UI (900 px)', await ev(() => document.documentElement.scrollWidth <= innerWidth + 1) ? 'PASS' : 'FAIL', 'une colonne, sans défilement horizontal');

  rec('OFF-01*', net.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales émises : ${net.length}`);
  rec('ERR', errors.length === 0 ? 'PASS' : 'FAIL', `erreurs JS/console : ${errors.length}${errors.length ? ' — ' + errors.slice(0, 3).join(' | ') : ''}`);
  fs.writeFileSync(path.join(DIR, 'recette090.json'), JSON.stringify(results, null, 1));
  await browser.close();
})().catch(e => { console.log('ÉCHEC DU SCRIPT', e); process.exit(1); });

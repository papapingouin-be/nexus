// [Adaptée pour la 1.2 : 9 parcours, 12 versions, 13 limites ; rien d'autre ne change] Recette globale NEXUS 1.0 — un parcours complet dans une seule session, hors ligne. Chromium (Playwright), file://, vrais workers.
// LLM : PACK DE TEST à poids aléatoires (fenêtre 4096). Encodeur : all-MiniLM-L6-v2 réel. Index : corpus-rag réel (IndexedDB).
// Vérifié : enchaînement Inférence → Embedding → Index → RAG → Outils → Circuits (dont les 7 exemples livrés),
// panneau À propos (guide, données et mémoire, traçabilité, limites), effacement des données, persistance après rechargement.
// Non vérifié ici : SmolLM2 et E5 réels (NON EXÉCUTÉ, Hugging Face inaccessible depuis l'environnement de recette).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DIR = __dirname, HTML = process.argv[2];
const VER = process.env.VER || '1.0';
const PUB = process.env.PUB || '/mnt/project-files/nexus';
const EX = process.env.EX || path.join(DIR, '..', 'exemples');
const SHOTS = path.join(DIR, 'shots100'); fs.mkdirSync(SHOTS, { recursive: true });
const TMP = path.join(DIR, 'tmp100'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const M = p => path.join(DIR, 'modelsdir', p);
const LLM = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(M).concat(['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => path.join(DIR, 'testpack_long', f)));
const MINI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => path.join(DIR, 'minilm_real', f));
const CORPUS = ['atelier-nord-relais-R17.txt', 'serre-lumen-arrosage.txt', 'station-borealis-guide.txt'].map(f => path.join(DIR, '..', 'corpus', f));
const results = [];
const rec = (id, status, proof) => { results.push({ id, status, proof }); console.log(`${status.padEnd(12)} ${id} — ${proof}`); };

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
  const view = v => page.click(`#modes button[data-mode=${v}]`);
  const about = async tab => { if (!(await ev(() => document.getElementById('modal').open))) { await page.click('#btnAbout'); await page.waitForFunction(() => ABOUT.env); } await page.click(`[data-ab=${tab}]`); await page.waitForTimeout(150); };
  const closeModal = () => ev(() => document.getElementById('modal').open && document.getElementById('modal').close());
  const dlJSON = async (click) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); const f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f); return { name: d.suggestedFilename(), obj: JSON.parse(fs.readFileSync(f, 'utf8')) }; };

  // ---------- G-01 : démarrage hors ligne, état vierge ----------
  await page.goto('file://' + HTML); await page.waitForFunction(() => X.persist !== null);
  await ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('nexus.')) localStorage.removeItem(k); }); await ev(() => clearIndex()); await page.reload(); await page.waitForFunction(() => X.persist !== null);
  const g1 = await ev(() => ({ title: document.title, brand: document.querySelector('.brand').textContent, foot: document.querySelector('footer').textContent, ver: VERSION, phase: document.getElementById('phase').textContent }));
  const views = [];
  for (const v of ['embed', 'index', 'tools', 'circuits', 'acquire', 'infer']) { await view(v); views.push(await ev(() => ['viewInfer', 'viewEmb', 'viewIdx', 'viewTools', 'viewCir', 'viewAcq'].filter(x => !document.getElementById(x).hidden).join())); }
  await page.screenshot({ path: path.join(SHOTS, '90-demarrage.png') });
  rec('G-01 (démarrage hors ligne)', g1.title === 'NEXUS · ' + VER && g1.brand.includes(VER) && g1.foot.includes('NEXUS ' + VER) && /VEILLE/.test(g1.phase) && views.join('|') === 'viewEmb|viewIdx|viewTools|viewCir|viewAcq|viewInfer' && net.length === 0 ? 'PASS' : 'FAIL',
    `titre « ${g1.title} », en-tête et pied ${VER}, phase « ${g1.phase} » ; 6 vues ouvertes une à une : ${views.join(' → ')} ; requêtes non locales : ${net.length}`);

  // ---------- G-02 : guide des scénarios (À propos → Guide) ----------
  await about('guide');
  const guide = await ev(() => ({ n: document.querySelectorAll('.abScn').length, go: [...document.querySelectorAll('.abGo')].map(b => b.dataset.go) }));
  await page.screenshot({ path: path.join(SHOTS, '91-apropos-guide.png') });
  const gone = [];
  for (let i = 0; i < guide.go.length; i++) { await about('guide'); await page.locator('.abGo').nth(i).click(); await page.waitForTimeout(100); gone.push(await ev(() => S.view + (document.getElementById('modal').open ? '(fenêtre ouverte)' : ''))); }
  rec('G-02 (guide)', guide.n === 9 && gone.join() === guide.go.join() ? 'PASS' : 'FAIL', `${guide.n} scénarios ; « Aller à la vue » : ${gone.join(', ')} (attendu ${guide.go.join(', ')}), fenêtre refermée`);

  // ---------- G-03 : inférence réelle ----------
  await view('infer');
  await page.setInputFiles('#fileInput', LLM); await page.click('#btnLoad'); await phase(/PRÊT/, 120000);
  await ev(() => { Object.assign(gen, { sample: false, max: 40 }); saveGen(); renderAll(); });
  await page.fill('#prompt', 'Explain how a relay works.'); await page.click('#run'); await phase(/TERMINÉ/);
  const g3 = await ev(() => ({ n: R.outIds.length, prompt: R.promptIds.length, end: R.end, arch: S.arch && S.arch.layers, ttft: document.getElementById('kpiFirst')?.textContent || null }));
  await page.screenshot({ path: path.join(SHOTS, '92-inference.png') });
  rec('G-03 (inférence)', g3.n > 0 && g3.n <= 40 && g3.prompt > 0 && g3.arch > 0 ? 'PASS' : 'FAIL', `pack de test chargé (${g3.arch} couches lues dans config.json) ; ${g3.prompt} IDs de prompt, ${g3.n} IDs générés, fin « ${g3.end} »`);

  // ---------- G-04 : encodeur, index, RAG ----------
  await view('embed'); await ev(() => { importTarget = 'minilm'; encActive = 'minilm'; });
  await page.setInputFiles('#fileInput', MINI); await page.click('#eBtnLoad'); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 120000 });
  const dim = await ev(async () => (await encEmbed(['relay maintenance'], { role: 'query' }))[0].vec.length);
  await view('index'); await page.setInputFiles('#xFileInput', CORPUS); await page.waitForFunction(() => !X.busy && X.docs.length === 3, null, { timeout: 120000 });
  const idx = await ev(() => ({ docs: X.docs.length, chunks: X.chunks.length }));
  await view('infer'); await ev(() => { rag.on = true; saveRag(); renderAll(); });
  await page.fill('#prompt', 'How often must the R-17 relay be inspected?'); await page.click('#run'); await phase(/TERMINÉ/, 120000);
  const g4 = await ev(() => ({ inj: R.rag ? R.rag.cand.filter(c => c.state === 'injecté').map(c => c.doc) : [], src: document.getElementById('ragSrc')?.textContent || '', used: R.rag?.composed?.used, budget: R.rag?.composed?.budget }));
  await ev(() => { rag.on = false; saveRag(); renderAll(); });
  await page.screenshot({ path: path.join(SHOTS, '93-rag.png') });
  rec('G-04 (embedding, index, RAG)', dim === 384 && idx.docs === 3 && idx.chunks > 3 && g4.inj.length > 0 && g4.inj.includes('atelier-nord-relais-R17.txt') && g4.used <= g4.budget ? 'PASS' : 'FAIL',
    `MiniLM réel : vecteur ${dim} dimensions ; index : ${idx.docs} documents, ${idx.chunks} passages ; RAG : passages injectés de ${[...new Set(g4.inj)].join(', ')} ; ${g4.used} tokens de passages ≤ budget ${g4.budget}`);

  // ---------- G-05 : outils (fonction locale réelle, proposition saisie) ----------
  const g5 = await ev(async () => { const a = await toolProcess('<tool_call>{"name": "calculator", "arguments": {"expression": "(12+3)*4"}}</tool_call>', 'saisie'); const b = await toolProcess('<tool_call>{"name": "calculator", "arguments": {"expression": "alert(1)"}}</tool_call>', 'saisie'); return { a: [a.state, JSON.stringify(a.result)], b: [b.state, b.error] }; });
  rec('G-05 (outils)', g5.a[0] === 'exécuté' && g5.a[1] === '{"value":60}' && g5.b[0] !== 'exécuté' ? 'PASS' : 'FAIL', `(12+3)*4 → ${g5.a[0]} ${g5.a[1]} ; alert(1) → ${g5.b[0]} (« ${g5.b[1]} »)`);

  // ---------- G-06 : les 7 circuits d'exemple livrés (5 intégrés exportés + 2 fichiers), import et exécution ----------
  await view('circuits');
  const builtins = await ev(() => BUILTIN_CIRCUITS.map(c => cleanCircuit(c)));
  const NAMES = { llm: 'llm-seul', rag: 'rag', outils: 'llm-outils', 'rag-outils': 'rag-outils', 'deux-passes': 'deux-passes' };
  fs.mkdirSync(EX, { recursive: true });
  for (const c of builtins) fs.writeFileSync(path.join(EX, NAMES[c.id] + '.json'), JSON.stringify(c, null, 1) + '\n');
  const files = fs.readdirSync(EX).filter(f => f.endsWith('.json')).sort();
  const g6 = [];
  for (const f of files) {
    await page.setInputFiles('#cFileInput', path.join(EX, f)); await page.waitForTimeout(150);
    const st = await ev(() => ({ hint: document.getElementById('cHint').textContent, sel: CIR.sel, block: cirBlocker(curCircuit()), run: document.getElementById('cRun').disabled }));
    await closeModal();
    if (st.block || st.run) { g6.push({ f, ok: false, why: st.hint + ' / ' + st.block }); continue; }
    await page.fill('#cQ', 'How often must the R-17 relay be inspected?'); await page.click('#cRun');
    await page.waitForFunction(() => !CIR.running && CIR.last, null, { timeout: 180000 }); await page.waitForTimeout(150);
    const r = await ev(() => ({ result: !!CIR.last.ctx.result, stop: CIR.last.ctx.stop, llm: CIR.last.ctx.llm, steps: CIR.last.ctx.steps }));
    g6.push({ f, ok: /importé et vérifié/.test(st.hint) && r.result && !r.stop, why: `${r.steps} étapes, ${r.llm} LLM` + (r.stop ? ', arrêt : ' + r.stop : '') });
  }
  await page.screenshot({ path: path.join(SHOTS, '94-circuit-exemple.png') });
  rec('G-06 (exemples de circuits)', files.length === 7 && g6.every(x => x.ok) ? 'PASS' : 'FAIL', g6.map(x => x.f + ' : ' + (x.ok ? 'importé, vérifié, exécuté (' + x.why + ')' : 'ÉCHEC ' + x.why)).join(' | '));

  // ---------- G-07 : traçabilité ----------
  await about('trace');
  await page.screenshot({ path: path.join(SHOTS, '95-apropos-tracabilite.png') });
  const hist = await ev(() => HISTORY.map(([v, s, h]) => [v, Number(s.replace(/\s/g, '')), h]));
  const hcheck = hist.map(([v, sz, h]) => { const f = path.join(PUB, 'nexus-v' + v + '.html'); if (!fs.existsSync(f)) return v + ' absent'; const b = fs.readFileSync(f); const H = crypto.createHash('sha256').update(b).digest('hex'); return b.length === sz && H === h ? null : v + ' diffère'; }).filter(Boolean);
  const sheet = await dlJSON(() => page.click('#abSheet'));
  const sh = sheet.obj;
  rec('G-07 (traçabilité)', hist.length === 12 && hcheck.length === 0 && sh.format === 'nexus-traceability' && sh.nexus === VER && sh.session.llm && sh.session.encoder && sh.session.index.checksum && sh.environment.protocol === 'file:' && sh.history.length === 12 ? 'PASS' : 'FAIL',
    `${hist.length} versions listées, tailles et SHA-256 recalculés sur les fichiers livrés : ${hcheck.length ? hcheck.join(', ') : 'tous identiques'} ; fiche « ${sheet.name} » : LLM ${sh.session.llm?.name}, encodeur ${sh.session.encoder?.name}, index ${sh.session.index.docs} doc. empreinte ${sh.session.index.checksum}, protocole ${sh.environment.protocol}, ${sh.environment.cores} cœurs, WebGPU ${sh.environment.webgpu}`);

  // ---------- G-08 : limites connues ----------
  await about('limits');
  const lim = await ev(() => ({ rows: document.querySelectorAll('#abBody tr').length, txt: document.getElementById('abBody').textContent }));
  rec('G-08 (limites connues)', lim.rows === 13 && /WebGPU/.test(lim.txt) && /NON EXÉCUTÉ|n'ont pas pu être exécutés/.test(lim.txt) ? 'PASS' : 'FAIL', `${lim.rows} limites affichées (modèles, calcul, mémoire, qualité, RAG, documents, outils, circuits, stockage, reproductibilité, recette)`);

  // ---------- G-09 : données et mémoire ----------
  await ev(() => { toolCfg.max = 5; saveTools(); });
  await about('data');
  await page.screenshot({ path: path.join(SHOTS, '96-apropos-donnees.png') });
  const d1 = await ev(() => ({ rows: [...document.querySelectorAll('#abBody tr')].map(tr => tr.textContent), real: Object.fromEntries(LS_KEYS.map(([k]) => [k, localStorage.getItem(k) == null ? null : bytes(new Blob([k + localStorage.getItem(k)]).size)])) }));
  const shown = Object.entries(d1.real).filter(([, v]) => v != null);
  await page.click('[data-ls="nexus.tools"]'); await page.waitForTimeout(100);
  const d2 = await ev(() => ({ ls: localStorage.getItem('nexus.tools'), max: toolCfg.max, msg: document.getElementById('abMsg').textContent }));
  await page.click('#abUnLLM'); await page.waitForTimeout(300);
  const d3 = await ev(() => ({ loaded: S.loaded, enc: !!E.loaded, cell: document.getElementById('abBody').textContent.includes('non chargé') }));
  await page.click('#abWipe'); await page.waitForTimeout(100);
  const armed = await ev(() => document.getElementById('abWipe').textContent);
  await page.click('#abWipe'); await page.waitForFunction(() => /effacés/.test(document.getElementById('abMsg')?.textContent || ''), null, { timeout: 30000 });
  const d4 = await ev(() => ({ keys: Object.keys(localStorage).filter(k => k.startsWith('nexus.')), docs: X.docs.length, chunks: X.chunks.length, cir: CIR.user.length, gen: JSON.stringify(gen) === JSON.stringify(DEFAULT_GEN), msg: document.getElementById('abMsg').textContent }));
  await page.reload(); await page.waitForFunction(() => X.persist !== null);
  const d5 = await ev(() => ({ docs: X.docs.length, chunks: X.chunks.length, cir: CIR.user.length, tools: JSON.stringify(toolCfg) === JSON.stringify(DEFAULT_TOOLCFG) }));
  rec('G-09 (données et mémoire)', shown.length >= 3 && shown.every(([k, v]) => d1.rows.some(r => r.includes(k) && r.includes(v))) && d2.ls === null && d2.max === 3 && d3.loaded == null && d3.enc && /Confirmer/.test(armed) && d4.keys.length === 0 && d4.docs === 0 && d4.cir === 0 && d4.gen && d5.docs === 0 && d5.chunks === 0 && d5.cir === 0 && d5.tools ? 'PASS' : 'FAIL',
    `tailles affichées = tailles réelles (${shown.map(([k, v]) => k + ' ' + v).join(', ')}) ; « Effacer » nexus.tools → clé absente, limite revenue à ${d2.max} ; ⏏ LLM déchargé (encodeur conservé : ${d3.enc}) ; « Tout effacer » demande confirmation (« ${armed} ») puis : ${d4.keys.length} clé, ${d4.docs} document, ${d4.cir} circuit personnel ; après rechargement : index ${d5.docs}/${d5.chunks}, circuits ${d5.cir}, outils par défaut ${d5.tools}`);

  // ---------- G-UI : fenêtre À propos à trois tailles ----------
  const uiRes = [];
  for (const [w, h] of [[1366, 768], [1700, 900], [900, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const t of ['guide', 'data', 'trace', 'limits']) {
      await about(t);
      const bad = await ev(() => { const d = document.getElementById('modal').getBoundingClientRect(), b = document.getElementById('modalBody'); const o = []; if (d.right > innerWidth + 1 || d.bottom > innerHeight + 1 || d.left < -1 || d.top < -1) o.push('fenêtre hors cadre'); if (b.scrollWidth > b.clientWidth + 2) o.push('défilement horizontal'); if (document.getElementById('btnAbout').getBoundingClientRect().right > innerWidth) o.push('bouton ⓘ hors cadre'); return o; });
      if (bad.length) uiRes.push(w + '×' + h + ' ' + t + ' : ' + bad.join(', '));
    }
    await page.screenshot({ path: path.join(SHOTS, `97-apropos-${w}.png`) });
  }
  await closeModal(); await page.setViewportSize({ width: 1366, height: 768 });
  rec('G-UI (À propos 1366×768, 1700×900, 900 px)', uiRes.length === 0 ? 'PASS' : 'FAIL', uiRes.length ? uiRes.join(' ; ') : '4 onglets × 3 tailles : fenêtre dans le cadre, sans défilement horizontal, bouton ⓘ visible');

  rec('OFF-01*', net.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales émises pendant tout le parcours : ${net.length}${net.length ? ' (' + net.slice(0, 3).join(', ') + ')' : ''}`);
  rec('ERR', errors.length === 0 ? 'PASS' : 'FAIL', `erreurs JS/console : ${errors.length}${errors.length ? ' — ' + errors.slice(0, 3).join(' | ') : ''}`);
  fs.writeFileSync(path.join(DIR, 'recette100-results.json'), JSON.stringify(results, null, 1));
  await browser.close();
})().catch(e => { console.log('ÉCHEC DU SCRIPT : ' + e.stack); process.exit(1); });

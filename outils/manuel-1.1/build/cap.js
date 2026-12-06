// Captures du manuel NEXUS 1.1 — pack de test à poids aléatoires (pas SmolLM2), MiniLM réel, corpus-rag. Aucune modification du HTML.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const HTML = '/mnt/project-files/nexus/nexus-v1.1.html', R = '/root/work/r', OUT = '/root/work/cap/shots';
fs.mkdirSync(OUT, { recursive: true });
const LLM = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(f => path.join(R, 'models', f)).concat(['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => path.join(R, 'tp', f)));
const MINI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => path.join(R, 'mini/onnx', f));
const CORPUS = ['atelier-nord-relais-R17.txt', 'serre-lumen-arrosage.txt', 'station-borealis-guide.txt'].map(f => path.join('/mnt/project-files/nexus/corpus-rag', f));
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const ev = (f, a) => page.evaluate(f, a);
  const phase = (re, t = 120000) => page.waitForFunction(r => new RegExp(r).test(document.getElementById('phase').textContent), re.source, { timeout: t });
  const view = v => page.click(`#modes button[data-mode=${v}]`);
  const shot = async n => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };
  const closeModal = () => ev(() => document.getElementById('modal').open && document.getElementById('modal').close());
  const step = async (name, fn) => { try { await fn(); } catch (e) { console.log('ERREUR', name, e.message.split('\n')[0]); await closeModal().catch(() => {}); } };
  const about = async tab => { if (!(await ev(() => document.getElementById('modal').open))) { await page.click('#btnAbout'); await page.waitForFunction(() => ABOUT.env); } await page.click(`[data-ab=${tab}]`); await page.waitForTimeout(200); };

  await page.goto('file://' + HTML); await page.waitForFunction(() => X.persist !== null);
  await ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('nexus.')) localStorage.removeItem(k); }); await ev(() => clearIndex()); await page.reload(); await page.waitForFunction(() => X.persist !== null);

  await step('demarrage', async () => { await view('infer'); await shot('01-demarrage'); });
  await step('contrat', async () => { await page.click('#btnContract'); await shot('02-contrat'); await closeModal(); });
  await step('guide', async () => { await about('guide'); await shot('03-guide'); await closeModal(); });
  await step('telechargement', async () => { await view('acquire'); await shot('04-telechargement'); });
  await step('charger', async () => { await view('infer'); await page.setInputFiles('#fileInput', LLM); await shot('05-fichiers-importes'); await page.click('#btnLoad'); await phase(/PRÊT/, 180000); await shot('06-pret'); });
  await step('gen', async () => {
    await ev(() => { Object.assign(gen, { sample: false, max: 40 }); saveGen(); renderAll(); });
    await page.fill('#prompt', 'Explain how a relay works in three simple sentences.'); await page.click('#run'); await phase(/TERMINÉ/); await shot('07-generation-fin');
  });
  await step('tokenizer', async () => { await page.click('#tokTry, [data-insp=tok], #insTok').catch(() => {}); });
  await step('mesures', async () => { await page.click('#btnTelemetry'); await shot('08-mesures'); await closeModal(); });
  await step('arch', async () => { await page.click('#btnArch'); await shot('09-architecture'); await closeModal(); });
  await step('events', async () => { await page.click('#btnEvents'); await shot('10-evenements'); await closeModal(); });
  await step('kv', async () => { await page.click('#cellKV'); await shot('11-cache-kv'); await closeModal(); });
  await step('w', async () => { await page.click('#cellW'); await shot('12-poids'); await closeModal(); });
  await step('settings', async () => { await page.click('#btnSettings'); await shot('13-reglages'); await closeModal(); });
  await step('seed', async () => {
    await ev(() => { Object.assign(gen, { sample: true, temperature: 0.7, top_k: 50, top_p: 0.9, seed: 42, max: 24 }); saveGen(); renderAll(); });
    await page.fill('#prompt', 'Write a short poem about the sea.'); await page.click('#run'); await phase(/TERMINÉ/); await shot('14-tirage-graine');
  });
  await step('stop', async () => {
    await ev(() => { Object.assign(gen, { sample: false, max: 400 }); saveGen(); renderAll(); });
    await page.click('#run'); await page.waitForFunction(() => R.outIds && R.outIds.length > 30, null, { timeout: 60000 }); await page.click('#stop'); await phase(/ARRÊT|TERMIN|INTERROMP/, 60000).catch(() => {}); await shot('15-arret');
  });
  // Encodeur
  await step('embed', async () => {
    await view('embed'); await ev(() => { importTarget = 'minilm'; encActive = 'minilm'; });
    await page.setInputFiles('#fileInput', MINI); await page.click('#eBtnLoad'); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 180000 });
    await page.fill('#eInput', 'The cat sleeps on the sofa\nA kitten is napping on the couch\nThe stock market fell today').catch(async () => { await page.click('#eExamples'); });
    await page.click('#eRun'); await page.waitForTimeout(3000); await shot('20-embedding');
    await page.click('#eBtnVec'); await shot('21-vecteurs'); await closeModal();
  });
  await step('index', async () => {
    await view('index'); await shot('22-index-vide');
    await page.setInputFiles('#xFileInput', CORPUS); await page.waitForFunction(() => !X.busy && X.docs.length === 3, null, { timeout: 180000 });
    await shot('23-index-corpus');
    await page.fill('#xQuery, #xQ', 'Where does everyone gather in case of fire?').catch(() => {}); await page.click('#xSearch'); await page.waitForTimeout(1500); await shot('24-recherche');
  });
  await step('rag', async () => {
    await view('infer'); await ev(() => { Object.assign(gen, { sample: false, max: 48 }); saveGen(); rag.on = true; saveRag(); renderAll(); });
    await page.fill('#prompt', 'How often must the R-17 relay be inspected?'); await page.click('#run'); await phase(/TERMINÉ/, 120000); await shot('25-rag');
    await page.click('#ragCompare'); await page.waitForTimeout(500); await page.waitForFunction(() => document.getElementById('phase').textContent.match(/TERMINÉ/), null, { timeout: 180000 }); await page.waitForTimeout(4000); await shot('26-comparer');
    await closeModal(); await ev(() => { rag.on = false; saveRag(); renderAll(); });
  });
  await step('outils', async () => {
    await view('tools'); await shot('30-outils-repos');
    await page.fill('#tInput, #tCallText, textarea#tIn', '<tool_call>{"name": "calculator", "arguments": {"expression": "(12+3)*4"}}</tool_call>').catch(async () => { await page.click('#tFill'); });
    await page.click('#tCall'); await page.waitForTimeout(1500); await shot('31-outil-calcul');
  });
  await step('outils-invalide', async () => {
    const sel = await ev(() => { const t = document.querySelector('#viewTools textarea'); return t ? '#' + t.id : null; });
    if (sel) { await page.fill(sel, '<tool_call>{"name": "convert_units", "arguments": {"value": "5", "from": "km", "to": "mi"}}</tool_call>'); await page.click('#tCall'); await page.waitForTimeout(1500); await shot('32-outil-invalide'); }
  });
  await step('circuits', async () => {
    await view('circuits'); await shot('40-circuits-repos');
    await ev(() => { const b = [...document.querySelectorAll('#viewCir button, #viewCir .cItem, #viewCir [data-cid]')].find(x => /^RAG$/.test((x.textContent || '').trim().split('\n')[0])); b && b.click(); });
    await page.fill('#cQ', 'How often must the R-17 relay be inspected?'); await page.click('#cRun');
    await page.waitForFunction(() => !CIR.running && CIR.last, null, { timeout: 180000 }); await page.waitForTimeout(800); await shot('41-circuit-rag');
    await page.click('#cEdit'); await shot('42-circuit-json'); await closeModal();
  });
  await step('exercices', async () => {
    await view('exercises'); await shot('50-exercices');
    for (const id of ['m06-graine', 'm11-appel-outil', 'm10-rag-source', 'm03-casse-espace', 'm05-court-long']) {
      await ev(i => { EXS.sel = i; saveExProg(); renderAll(); }, id);
      if (id === 'm11-appel-outil') { await page.fill('#exInput', '<tool_call>{"name": "calculator", "arguments": {"expression": "12.5 * 4"}}</tool_call>'); await page.dispatchEvent('#exInput', 'change'); }
      await page.fill('#exPred', 'Ma prédiction : ' + ({ 'm06-graine': 'les deux runs à graine 42 seront identiques.', 'm11-appel-outil': 'le résultat sera 50.', 'm10-rag-source': 'le passage du relais R-17 sera injecté.', 'm03-casse-espace': 'trois suites d’IDs différentes.', 'm05-court-long': 'la sortie courte est le début de la longue.' })[id]).catch(() => {});
      await page.click('#exRun'); await page.waitForTimeout(200); await page.waitForFunction(() => !EXS.running, null, { timeout: 600000 }); await shot('51-ex-' + id);
    }
    await page.click('#exLearn'); await shot('52-ex-comment'); await closeModal();
  });
  await step('apropos', async () => { for (const t of ['data', 'trace', 'limits']) { await about(t); await shot('60-apropos-' + t); } await closeModal(); });
  await step('comprendre', async () => { await view('infer'); await page.click('#btnLearn'); await shot('61-comprendre'); await closeModal(); });
  console.log('erreurs page', errs.length, errs.slice(0, 3));
  await browser.close();
})().catch(e => { console.log('ÉCHEC', e.stack); process.exit(1); });

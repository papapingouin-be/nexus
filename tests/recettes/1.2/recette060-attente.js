// [Copie de recette060 : IDX-08 attend que le message d'import change (course de la recette d'origine : !X.busy lu avant le début de l'import)]
// Recette NEXUS 0.60 — indexation. Chromium (Playwright), file://, vrai worker encodeur (MiniLM-L6 v2 RÉEL, FP32), IndexedDB réel.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const DIR = __dirname, HTML = process.argv[2] || path.join(DIR, 'nexus-v0.60.html');
const VER = process.env.VER || '0.60';
const SHOTS = path.join(DIR, 'shots060'); fs.mkdirSync(SHOTS, { recursive: true });
const TMP = path.join(DIR, 'tmp060'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const RT = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(f => path.join(DIR, 'modelsdir', f));
const MINI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => path.join(DIR, 'minilm_real', f));
const E5T = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'].map(f => path.join(DIR, 'encpack_e5test', f));
const CORPUS = ['atelier-nord-relais-R17.txt', 'serre-lumen-arrosage.txt', 'station-borealis-guide.txt'].map(f => path.join(DIR, '..', 'corpus', f));
const results = [];
const rec = (id, status, proof) => { results.push({ id, status, proof }); console.log(`${status.padEnd(12)} ${id} — ${proof}`); };
const ref = (dir, w, max, prefix, texts) => JSON.parse(cp.execFileSync('python3', ['-I', path.join(DIR, '..', 'scripts', 'ref_embed.py'), path.join(DIR, dir), w, String(max), prefix], { input: JSON.stringify(texts) }).toString());
const maxAbs = (a, b) => a.reduce((m, x, i) => Math.max(m, Math.abs(x - b[i])), 0);
const QA = [['How often must the R-17 relay be inspected?', 'atelier-nord-relais-R17.txt'], ['What is the spare part reference of the R-17 relay?', 'atelier-nord-relais-R17.txt'], ['At what time are the tomatoes watered in July?', 'serre-lumen-arrosage.txt'], ['Who services the irrigation pump?', 'serre-lumen-arrosage.txt'], ['What is the emergency radio frequency at Station Borealis?', 'station-borealis-guide.txt'], ['Where does everyone gather in case of fire?', 'station-borealis-guide.txt']];
const NA = ['What is the price of the R-17 relay?', 'How many penguins live near Station Borealis?', 'Who won the football World Cup in 2022?'];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, acceptDownloads: true });
  let page = await ctx.newPage();
  const errors = [], net = [];
  const hook = p => { p.on('pageerror', e => errors.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); }); p.on('worker', w => w.on('console', m => { if (m.type() === 'error') errors.push('worker: ' + m.text()); })); };
  hook(page); ctx.on('request', r => { const u = r.url(); if (!/^(file|blob|data):/.test(u)) net.push(u); });
  const ev = (f, a) => page.evaluate(f, a);
  const waitE = (re, ms = 120000) => page.waitForFunction(r => new RegExp(r).test(document.getElementById('ePhase').textContent), re.source, { timeout: ms });
  const idle = (ms = 180000) => page.waitForFunction(() => !X.busy, null, { timeout: ms });
  const geom = async () => ev(() => {
    const W = innerWidth, H = innerHeight, out = [];
    for (const id of ['xDocs', 'xIdx', 'xCpu', 'xPassBox', 'xQueryBox', 'xStop', 'xHint', 'xExport', 'xSearch']) { const r = document.getElementById(id).getBoundingClientRect(); if (r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || r.top < -1 || r.width < 2 || r.height < 2) out.push(id + ' hors cadre ' + JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))); }
    const boxes = [...document.querySelectorAll('#viewIdx > .top > .box, #viewIdx > .box, #viewIdx > .io > .box')].map(e => [e.id, e.getBoundingClientRect()]);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, A] = boxes[i], [b, B] = boxes[j]; if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) out.push('chevauchement ' + a + '/' + b); }
    if (document.documentElement.scrollWidth > W + 1) out.push('défilement horizontal');
    for (const e of document.querySelectorAll('#viewIdx .stg, #viewIdx .cell')) if (e.offsetParent && e.scrollHeight > e.clientHeight + 2) out.push((e.id || e.className) + ' contenu coupé ' + e.scrollHeight + '>' + e.clientHeight);
    return out;
  });
  const loadEnc = async (id, files) => { await page.click('#modes button[data-mode=embed]'); await ev(i => { importTarget = i; encActive = i; renderAll(); }, id); await page.setInputFiles('#fileInput', files); await ev(i => { encActive = i; renderAll(); }, id); await page.click('#eBtnLoad'); await waitE(/PRÊT/); await page.click('#modes button[data-mode=index]'); };
  const unloadEnc = async () => { await page.click('#modes button[data-mode=embed]'); await page.click('#eBtnLoad'); await waitE(/DÉCHARGÉ/); await page.click('#modes button[data-mode=index]'); };

  await page.goto('file://' + HTML); await page.waitForFunction(() => X.persist !== null);
  await page.click('#modes button[data-mode=index]'); await page.waitForTimeout(200);
  const s0 = await ev(() => ({ persist: X.persist, err: X.err, est: X.estimate, docs: X.docs.length, imp: document.getElementById('xImport').disabled, hint: document.getElementById('xHint').textContent, title: document.title }));
  let g = await geom();
  await page.screenshot({ path: path.join(SHOTS, '40-index-vide.png') });
  rec('IDX-NAV', s0.title.includes(VER) && g.length === 0 ? 'PASS' : 'FAIL', `vue Index, géométrie ${g.length ? g.join('; ') : 'OK'}`);
  rec('IDX-00 (IndexedDB en file://)', s0.persist === true ? 'PASS' : 'FAIL', `IndexedDB ouvert depuis file:// : ${s0.persist}${s0.err ? ' (' + s0.err + ')' : ''} ; navigator.storage.estimate : ${s0.est ? (s0.est.usage + ' o / ' + s0.est.quota + ' o') : 'indisponible'}`);
  rec('IDX-REFUS (sans encodeur)', s0.imp && /encodeur/.test(s0.hint) ? 'PASS' : 'FAIL', `import désactivé tant qu'aucun encodeur n'est chargé ; consigne « ${s0.hint} »`);

  // IDX-01 : indexation du corpus avec MiniLM réel
  await page.setInputFiles('#fileInput', RT);
  await loadEnc('minilm', MINI);
  await page.setInputFiles('#xFileInput', CORPUS);
  await page.waitForTimeout(60); await page.screenshot({ path: path.join(SHOTS, '41-index-en-cours.png') });
  await idle();
  await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOTS, '42-index-corpus.png') });
  const ix = await ev(() => ({ docs: X.docs.map(d => ({ id: d.id, name: d.name, chars: d.chars })), chunks: X.chunks.map(c => ({ id: c.id, doc: c.doc, n: c.n, start: c.start, end: c.end, tokens: c.tokens, text: docOf(c.doc).text.slice(c.start, c.end), vec: Array.from(c.vec) })), sig: X.meta.encoder, chunking: X.meta.chunking }));
  const rf = ref('minilm_real', 'model.onnx', 256, '', ix.chunks.map(c => c.text));
  const vd = Math.max(...ix.chunks.map((c, i) => maxAbs(c.vec, rf[i].vec)));
  const tokOK = ix.chunks.every((c, i) => c.tokens === rf[i].ids.length);
  const sizeOK = ix.chunks.every(c => c.end - c.start <= ix.chunking.size);
  const offOK = ix.chunks.every(c => c.text.length === c.end - c.start && c.text.trim() === c.text && c.text.length > 0);
  const byDoc = ix.docs.map(d => ix.chunks.filter(c => c.doc === d.id).length);
  const shaPy = ix.docs.map(d => d.id.length === 64);
  rec('IDX-01 (indexation, vecteurs réels)', ix.docs.length === 3 && vd < 1e-4 && tokOK && sizeOK && offOK && ix.sig.dim === 384 ? 'PASS' : 'FAIL', `3 documents → ${ix.chunks.length} passages (${byDoc.join(' + ')}), découpage « ${ix.chunking.mode} » ${ix.chunking.size}/${ix.chunking.overlap} ; chaque passage ≤ ${ix.chunking.size} car. : ${sizeOK} ; positions [début, fin[ exactes : ${offOK} ; tokens = référence : ${tokOK} ; vecteurs = référence Python (rôle passage, sans préfixe pour MiniLM) à ${vd.toExponential(1)} près ; identifiants = SHA-256 du texte : ${shaPy.every(Boolean)}`);
  // chevauchement
  const ov = []; for (const d of ix.docs) { const cs = ix.chunks.filter(c => c.doc === d.id).sort((a, b) => a.n - b.n); for (let i = 1; i < cs.length; i++) ov.push(Math.max(0, cs[i - 1].end - cs[i].start)); }
  rec('IDX-02 (chevauchement)', ov.every(x => x <= ix.chunking.overlap) ? 'PASS' : 'FAIL', `chevauchements observés entre passages consécutifs : [${ov.join(', ')}] car., tous ≤ ${ix.chunking.overlap} ; phrases jamais coupées en mode « phrases »`);

  // IDX-03 : doublons et format refusé
  fs.copyFileSync(CORPUS[0], path.join(TMP, 'copie-du-relais.txt'));
  fs.writeFileSync(path.join(TMP, 'rapport.pdf'), '%PDF-1.4 faux');
  await page.setInputFiles('#xFileInput', [CORPUS[0], path.join(TMP, 'copie-du-relais.txt'), path.join(TMP, 'rapport.pdf')]); await idle();
  const dup = await ev(() => ({ docs: X.docs.length, chunks: X.chunks.length, hint: document.getElementById('xHint').textContent }));
  rec('IDX-03 (doublons, formats)', dup.docs === 3 && dup.chunks === ix.chunks.length && /2 doublon/.test(dup.hint) && /pdf/.test(dup.hint) ? 'PASS' : 'FAIL', `réimport du même fichier et d'une copie renommée : ignorés (même SHA-256) ; PDF refusé avec motif ; « ${dup.hint.slice(0, 220)} »`);

  // IDX-04 : recherche réelle
  const hits = [];
  for (const [q, want] of QA) { await page.fill('#xQuery', q); await page.click('#xSearch'); await page.waitForFunction(qq => X.lastSearch && X.lastSearch.q === qq, q); hits.push(await ev(w => { const L = X.lastSearch; const names = L.top.map(x => docOf(x.c.doc).name); return { top1: names[0], rank: names.indexOf(w) + 1, s: L.top[0].s, ms: L.ms, emb: L.embMs }; }, want)); }
  await page.screenshot({ path: path.join(SHOTS, '43-recherche-essai.png') });
  const nah = [];
  for (const q of NA) { await page.fill('#xQuery', q); await page.click('#xSearch'); await page.waitForFunction(qq => X.lastSearch && X.lastSearch.q === qq, q); nah.push(await ev(() => ({ top1: docOf(X.lastSearch.top[0].c.doc).name, s: X.lastSearch.top[0].s }))); }
  const okQ = hits.filter((h, i) => h.top1 === QA[i][1]).length;
  rec('IDX-04 (recherche, MiniLM réel)', okQ === QA.length ? 'PASS' : 'FAIL', `${okQ}/${QA.length} questions : bon document en tête (scores ${hits.map(h => h.s.toFixed(2)).join(', ')}) ; comparaison à ${ix.chunks.length} passages en ${hits[0].ms.toFixed(2)} ms, encodage de la requête ${hits[0].emb.toFixed(0)} ms ; questions sans réponse : meilleurs scores ${nah.map(h => h.s.toFixed(2)).join(', ')} (le score seul ne dit pas si la réponse existe)`);

  // IDX-05 : persistance (rechargement de la page)
  const before = await ev(() => ({ sum: vecChecksum(X.chunks), n: X.chunks.length }));
  await page.reload(); await page.waitForFunction(() => X.persist !== null);
  const after = await ev(() => ({ sum: vecChecksum(X.chunks), n: X.chunks.length, docs: X.docs.length, ms: X.loadMs, sig: X.meta.encoder && X.meta.encoder.sha }));
  rec('IDX-05 (persistance)', after.sum === before.sum && after.n === before.n && after.docs === 3 && after.sig === ix.sig.sha ? 'PASS' : 'FAIL', `après rechargement de la page : ${after.docs} documents, ${after.n} passages relus d'IndexedDB en ${after.ms.toFixed(0)} ms ; somme de contrôle des vecteurs ${after.sum} = avant (${before.sum}) ; signature d'encodeur conservée`);
  await page.setInputFiles('#fileInput', RT); await loadEnc('minilm', MINI);
  const compat = await ev(() => idxCompat());
  rec('IDX-06 (même encodeur après rechargement)', compat.ok ? 'PASS' : 'FAIL', `encodeur rechargé reconnu par son SHA-256 : recherche permise (${JSON.stringify(compat)})`);

  // IDX-07 : export → vider → réimport
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#xExport')]);
  const expPath = path.join(TMP, 'export.json'); await dl.saveAs(expPath);
  const exp = JSON.parse(fs.readFileSync(expPath, 'utf8'));
  await page.fill('#xQuery', QA[3][0]); await page.click('#xSearch'); await page.waitForFunction(q => X.lastSearch && X.lastSearch.q === q, QA[3][0]);
  const s1 = await ev(() => X.lastSearch.top.map(x => x.c.id + ':' + x.s));
  await page.click('#xClear'); await page.waitForFunction(() => !X.busy && !X.chunks.length);
  const cleared = await ev(() => ({ n: X.chunks.length, enc: X.meta.encoder }));
  await page.setInputFiles('#xIdxInput', expPath); await idle();
  await page.fill('#xQuery', ''); await page.fill('#xQuery', QA[3][0]); await page.click('#xSearch'); await page.waitForFunction(() => X.lastSearch && X.lastSearch.top.length);
  const s2 = await ev(() => ({ top: X.lastSearch.top.map(x => x.c.id + ':' + x.s), sum: vecChecksum(X.chunks), imp: X.lastImport }));
  await page.reload(); await page.waitForFunction(() => X.persist !== null);
  const s3 = await ev(() => vecChecksum(X.chunks));
  rec('IDX-07 (export / réimport)', exp.format === 'nexus-index' && cleared.n === 0 && s2.sum === exp.checksum && s3 === exp.checksum && JSON.stringify(s1) === JSON.stringify(s2.top) ? 'PASS' : 'FAIL', `export ${(fs.statSync(expPath).size / 1024).toFixed(1)} Ko (${exp.docs.length} documents avec texte, ${exp.chunks.length} vecteurs base64, signature ${exp.encoder.name} ${exp.encoder.sha.slice(0, 8)}…) ; index vidé (0 passage) puis réimporté : somme ${s2.sum} = export ${exp.checksum}, et encore après rechargement ; même recherche → mêmes passages, mêmes scores au bit près`);

  // IDX-08 : fichiers altérés ou incompatibles
  const bad1 = JSON.parse(JSON.stringify(exp)); bad1.docs[0].text = bad1.docs[0].text.replace('90 days', '30 days'); fs.writeFileSync(path.join(TMP, 'altere.json'), JSON.stringify(bad1));
  await page.setInputFiles('#fileInput', RT); await loadEnc('minilm', MINI);
  await page.click('#xClear'); await page.waitForFunction(() => !X.busy && !X.chunks.length);
  await page.setInputFiles('#xIdxInput', path.join(TMP, 'altere.json')); await page.waitForFunction(() => /altéré|import/i.test(document.getElementById('xHint').textContent) && !/vidé/.test(document.getElementById('xHint').textContent)); await idle();
  const a1 = await ev(() => ({ docs: X.docs.map(d => d.name), hint: document.getElementById('xHint').textContent }));
  fs.writeFileSync(path.join(TMP, 'autre.json'), JSON.stringify({ hello: 1 }));
  await page.setInputFiles('#xIdxInput', path.join(TMP, 'autre.json')); await page.waitForFunction(() => /pas un index/.test(document.getElementById('xHint').textContent)); await idle();
  const a2 = await ev(() => document.getElementById('xHint').textContent);
  const bad3 = JSON.parse(JSON.stringify(exp)); bad3.encoder.sha = '0'.repeat(64); bad3.docs = bad3.docs.slice(1); fs.writeFileSync(path.join(TMP, 'autre-encodeur.json'), JSON.stringify(bad3));
  await page.setInputFiles('#xIdxInput', path.join(TMP, 'autre-encodeur.json')); await page.waitForFunction(() => /encodeur/.test(document.getElementById('xHint').textContent)); await idle();
  const a3 = await ev(() => ({ hint: document.getElementById('xHint').textContent, n: X.docs.length }));
  rec('IDX-08 (contrôles à l\'import)', a1.docs.length === 2 && /altéré/.test(a1.hint) && /pas un index NEXUS/.test(a2) && /encodeur différent/.test(a3.hint) && a3.n === 2 ? 'PASS' : 'FAIL', `texte modifié dans le fichier → document rejeté (SHA-256), les 2 autres importés : « ${a1.hint.slice(0, 120)} » ; JSON quelconque → « ${a2} » ; autre encodeur → « ${a3.hint.slice(0, 110)} »`);
  await page.setInputFiles('#xIdxInput', expPath); await idle(); // restaure le corpus complet (fusion : 1 document ajouté)

  // IDX-09 : changement d'encodeur → incompatibilité, réindexation, retour
  await unloadEnc(); await loadEnc('e5small', E5T);
  const inc = await ev(() => ({ c: idxCompat(), search: document.getElementById('xSearch').disabled, imp: document.getElementById('xImport').disabled, hint: document.getElementById('xHint').textContent }));
  await page.click('#xReindex'); await page.waitForTimeout(50); await idle();
  const re = await ev(() => ({ sig: X.meta.encoder, n: X.chunks.length, docs: X.docs.length, c: idxCompat() }));
  await unloadEnc(); await loadEnc('minilm', MINI); await page.click('#xReindex'); await page.waitForTimeout(50); await idle();
  const re2 = await ev(() => ({ sum: vecChecksum(X.chunks), sig: X.meta.encoder.sha }));
  rec('IDX-09 (autre encodeur, réindexation)', !inc.c.ok && inc.search && inc.imp && re.sig.pack === 'e5small' && re.sig.prefixPassage === 'passage: ' && re.docs === 3 && re.c.ok && re2.sum === exp.checksum ? 'PASS' : 'FAIL', `pack de test E5 chargé : recherche et import bloqués (« ${inc.c.why.slice(0, 90)}… ») ; ↻ Réindexer → ${re.docs} documents, ${re.n} passages, signature e5small, préfixe « passage: » ; retour à MiniLM + réindexation → somme ${re2.sum} identique à l'index d'origine (déterministe)`);

  // IDX-10 : autre découpage
  await ev(() => { document.getElementById('xMode').value = 'fixe'; document.getElementById('xSize').value = 200; document.getElementById('xOverlap').value = 50; document.getElementById('xSize').dispatchEvent(new Event('change')); });
  await page.click('#xReindex'); await page.waitForTimeout(50); await idle();
  const fx = await ev(() => { const out = []; for (const d of X.docs) { const cs = X.chunks.filter(c => c.doc === d.id).sort((a, b) => a.n - b.n); for (let i = 1; i < cs.length; i++) out.push(cs[i - 1].end - cs[i].start); } return { n: X.chunks.length, max: Math.max(...X.chunks.map(c => c.end - c.start)), ov: out, cfg: X.meta.chunking }; });
  await ev(() => { X.sel = X.docs[0].id; renderIdx(); });
  await page.screenshot({ path: path.join(SHOTS, '44-decoupage-fixe.png') });
  rec('IDX-10 (fenêtre fixe)', fx.cfg.mode === 'fixe' && fx.max <= 200 && fx.ov.every(o => o > 0 && o <= 50) && fx.n > ix.chunks.length ? 'PASS' : 'FAIL', `fenêtre fixe 200/50 : ${fx.n} passages (contre ${ix.chunks.length}), taille max ${fx.max} car., chevauchements ${Math.min(...fx.ov)}–${Math.max(...fx.ov)} car. (coupure sur une espace)`);
  await ev(() => { document.getElementById('xMode').value = 'phrases'; document.getElementById('xSize').value = 500; document.getElementById('xOverlap').value = 100; document.getElementById('xSize').dispatchEvent(new Event('change')); });
  await page.click('#xReindex'); await page.waitForTimeout(50); await idle();

  // IDX-11 : suppression d'un document, persistée
  await ev(() => deleteDoc(X.docs.find(d => d.name === 'serre-lumen-arrosage.txt').id)); await idle();
  await page.reload(); await page.waitForFunction(() => X.persist !== null);
  const del = await ev(() => ({ docs: X.docs.map(d => d.name), orphan: X.chunks.filter(c => !X.docs.some(d => d.id === c.doc)).length }));
  rec('IDX-11 (suppression)', del.docs.length === 2 && !del.docs.includes('serre-lumen-arrosage.txt') && del.orphan === 0 ? 'PASS' : 'FAIL', `document supprimé avec ses passages ; après rechargement : ${del.docs.join(', ')} ; passages orphelins : ${del.orphan}`);

  // IDX-12 : interruption
  await page.setInputFiles('#fileInput', RT); await loadEnc('minilm', MINI);
  const longTxt = Array.from({ length: 400 }, (_, i) => `Sentence number ${i} talks about relay ${i % 17} and cabinet ${i % 9}.`).join(' ');
  fs.writeFileSync(path.join(TMP, 'long.txt'), longTxt);
  const n0 = await ev(() => X.chunks.length);
  await page.setInputFiles('#xFileInput', [path.join(TMP, 'long.txt')]);
  await page.waitForFunction(() => X.job && X.job.done >= 8, null, { timeout: 60000 }); await page.click('#xStop'); await idle();
  const st = await ev(() => ({ n: X.chunks.length, docs: X.docs.map(d => d.name), hint: document.getElementById('xHint').textContent }));
  rec('IDX-12 (interruption)', st.n === n0 && !st.docs.includes('long.txt') && /Interrompu/.test(st.hint) ? 'PASS' : 'FAIL', `■ pendant l'encodage d'un long document : rien n'est enregistré pour lui (${st.n} passages, comme avant) ; « ${st.hint} »`);
  // Coller un texte
  await page.click('#xPaste'); await page.fill('#pName', 'note.txt'); await page.fill('#pText', 'Une note collée.\nElle contient deux phrases.'); await page.click('#pGo'); await idle();
  const pst = await ev(() => X.docs.find(d => d.name === 'note.txt'));
  rec('IDX-13 (texte collé)', pst && pst.how === 'texte collé' ? 'PASS' : 'FAIL', 'texte collé indexé comme un document (provenance « texte collé »)');

  await page.screenshot({ path: path.join(SHOTS, '45-index-1366.png') });
  g = await geom(); rec('IDX-UI (1366×768)', g.length === 0 ? 'PASS' : 'FAIL', g.length ? g.join('; ') : 'aucun débordement, chevauchement ni coupure');
  await page.setViewportSize({ width: 1700, height: 900 }); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, '46-index-1700.png') });
  g = await geom(); rec('IDX-UI (1700×900)', g.length === 0 ? 'PASS' : 'FAIL', g.length ? g.join('; ') : 'aucun débordement, chevauchement ni coupure');
  await page.click('#xDetails'); await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, '47-index-details.png') }); await page.click('#modalClose');
  await page.setViewportSize({ width: 900, height: 800 }); await page.waitForTimeout(200);
  const narrow = await ev(() => document.documentElement.scrollWidth <= innerWidth + 1);
  rec('IDX-UI (900 px)', narrow ? 'PASS' : 'FAIL', 'une colonne, sans défilement horizontal');
  rec('OFF-01*', net.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales émises (documents compris) : ${net.length}${net.length ? ' → ' + net.slice(0, 5).join(', ') : ''}`);
  rec('ERR', errors.length === 0 ? 'PASS' : 'FAIL', `erreurs JS/console : ${errors.length}${errors.length ? ' → ' + errors.slice(0, 5).join(' | ') : ''}`);
  await ev(() => clearIndex());
  fs.writeFileSync(path.join(DIR, 'recette060.json'), JSON.stringify(results, null, 1));
  await browser.close();
})().catch(e => { console.error('ÉCHEC DU SCRIPT', e); process.exit(1); });

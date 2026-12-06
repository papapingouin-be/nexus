// Recette NEXUS 4.0 : migration IndexedDB v1 → v2 (sauvegarde, restauration), bibliothèque de textes, collections, ressources du modèle.
// Encodeur : all-MiniLM-L6-v2 RÉEL (FP32). LLM : PACK DE TEST à poids aléatoires (texte sans sens) : il ne valide PAS la génération SmolLM2.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const [before, after, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, {recursive: true});
const RT = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(f => '/root/enc/rt/' + f), MI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => '/root/enc/mini/' + f);
const LLM = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => '/root/tp/' + f);
const PDFT = ['/root/t/tools/pdf.min.mjs', '/root/t/tools/pdf.worker.min.mjs'], PDF = '/root/t/d40/cours-electrotechnique.pdf';
const res = [], textes = {}; const ok = (id, pass, info = '') => { res.push([pass ? 'PASS' : 'FAIL', id, typeof info === 'string' ? info : JSON.stringify(info)]); console.log(pass ? 'PASS' : 'FAIL', id); };
const close = p => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'nx40-'));
const launch = (opt = {}) => chromium.launchPersistentContext(PROFILE, {executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], viewport: {width: 1366, height: 900}, acceptDownloads: true, ...opt});
async function page(ctx, file, errs) {
  const p = ctx.pages()[0] || await ctx.newPage(); p.removeAllListeners('pageerror'); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.addInitScript(() => { try { localStorage.setItem('nexus.wizard.off', '1'); } catch {} });
  await p.goto('file://' + file); await p.waitForFunction(() => X.persist !== null, null, {timeout: 30000}); await p.waitForTimeout(600); await close(p); return p; }
async function loadEnc(p) {
  await p.setInputFiles('#fileInput', RT); await p.click('[data-mode=embed]');
  await p.evaluate(() => { importTarget = 'minilm'; encActive = 'minilm'; renderAll(); }); await p.setInputFiles('#fileInput', MI); await p.evaluate(() => { encActive = 'minilm'; renderAll(); });
  await p.click('#eBtnLoad'); await p.waitForFunction(() => E.phase === 'ready', null, {timeout: 180000}); }
const overlaps = view => { const root = document.getElementById(view); const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; };
  const els = [...root.querySelectorAll('section.box, .bar, .rescol, .rflow, .epn, .emb')].filter(vis), bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue; if (a.classList.contains('bar') || b.classList.contains('bar')) continue;
    const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) bad.push((a.id || a.className) + ' × ' + (b.id || b.className)); }
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('défilement horizontal de la page');
  return bad; };
(async () => {
  const errs = [];
  // ================= A. Base v1 réelle produite par la 3.12 =================
  let ctx = await launch(); let p = await page(ctx, before, errs);
  await loadEnc(p); await p.click('[data-mode=infer]'); await p.waitForTimeout(300);
  await (await p.$('#ragSk')).screenshot({path: outDir + '/avant-3.12-inference-carte-rag.png'});
  textes.avant_carte_rag = await p.evaluate(() => document.getElementById('ragSk').innerText);
  await p.click('[data-mode=index]'); await p.click('#xExample'); await p.waitForFunction(() => X.docs.length === 3 && !X.busy, null, {timeout: 180000});
  const v1 = await p.evaluate(() => ({docs: X.docs.map(d => d.id), names: X.docs.map(d => d.name), chunks: X.chunks.length, ids: X.chunks.map(c => c.id), sum: vecChecksum(X.chunks), enc: X.meta.encoder.name}));
  await p.waitForTimeout(500); await p.screenshot({path: outDir + '/avant-3.12-onglet-index.png'});
  await p.click('[data-mode=embed]'); await p.waitForTimeout(300); await p.screenshot({path: outDir + '/avant-3.12-embedding.png'});
  await p.click('[data-mode=docs]'); await p.waitForTimeout(300); await p.screenshot({path: outDir + '/avant-3.12-documents.png'});
  textes.avant_menu = await p.evaluate(() => [...document.querySelectorAll('#modes button')].map(b => b.textContent));
  ok('A-01 base v1 réelle produite par la 3.12 (corpus d\'exemple, MiniLM réel)', v1.docs.length === 3 && v1.chunks > 3, v1);
  await ctx.close();
  // ================= B. Ouverture de la 4.0 : sauvegarde vérifiée puis migration =================
  ctx = await launch(); p = await page(ctx, after, errs);
  const mg = await p.evaluate(async () => { const dbs = await indexedDB.databases(); return {dbs: dbs.map(d => d.name + ' v' + d.version), bak: X.bak, migr: X.migr, cols: X.cols.map(c => ({id: c.id, name: c.name, migrated: c.migrated})),
    docs: X.docs.map(d => ({id: d.id, sha: d.sha, col: d.collection})), chunks: X.chunks.length, ids: X.chunks.map(c => c.id), sum: vecChecksum(X.chunks.map(c => ({...c, id: c.id.slice(8)}))), log: X.log.slice(0, 5)}; });
  textes.migration = mg;
  ok('B-01 sauvegarde v1 complète et vérifiée avant migration (base « nexus-index-sauvegarde-v1 »)', mg.bak && mg.bak.docs === 3 && mg.bak.chunks === v1.chunks && mg.bak.checksum === v1.sum && mg.dbs.includes('nexus-index-sauvegarde-v1 v1'), {bak: mg.bak, v1sum: v1.sum});
  ok('B-02 base migrée en v2, tout dans « Par défaut » (mêmes comptes, même somme des vecteurs)', mg.dbs.includes('nexus-index v2') && mg.cols[0].name === 'Par défaut' && mg.docs.length === 3 && mg.docs.every(d => d.col === 'default' && d.id === 'default:' + d.sha && v1.docs.includes(d.sha)) && mg.chunks === v1.chunks && mg.sum === v1.sum && mg.migr.checksum === v1.sum, {ids: mg.ids, sum: mg.sum, migr: mg.migr});
  ok('B-03 identifiants de passages préfixés par la collection', mg.ids.length === v1.ids.length && v1.ids.every(x => mg.ids.includes('default/' + x)), {avant: v1.ids.slice(0, 2), apres: v1.ids.slice(0, 2).map(x => mg.ids.find(y => y.endsWith('/' + x)))});
  ok('B-04 onglet Index retiré du menu', await p.evaluate(() => !document.querySelector('[data-mode=index]') && !document.getElementById('viewIdx')), textes.menu = await p.evaluate(() => [...document.querySelectorAll('#modes button')].map(b => b.textContent)));
  // Export de la sauvegarde au format v1, puis réimport dans la 3.12 (retour arrière réel)
  await p.click('[data-mode=embed]'); await p.waitForTimeout(300);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#eBakExp')]); const bakFile = outDir + '/sauvegarde-v1.json'; await dl.saveAs(bakFile);
  const bj = JSON.parse(fs.readFileSync(bakFile, 'utf8'));
  ok('B-05 sauvegarde exportée en JSON format v1 (mêmes documents, passages, somme)', bj.version === 1 && bj.docs.length === 3 && bj.chunks.length === v1.chunks && bj.checksum === v1.sum, {version: bj.version, docs: bj.docs.length, chunks: bj.chunks.length, checksum: bj.checksum});
  const rs = await p.evaluate(() => bakRestore());
  ok('B-06 restauration de la sauvegarde dans une nouvelle collection (comptes et somme identiques)', rs && rs.ok && rs.docs === 3 && rs.chunks === v1.chunks && rs.checksum === v1.sum, rs);
  const noCol = await p.evaluate(() => { const ids = X.chunks.map(c => c.id); return {n: ids.length, uniq: new Set(ids).size, docs: X.docs.length, uniqDocs: new Set(X.docs.map(d => d.id)).size}; });
  ok('B-07 même texte dans deux collections : aucune collision d\'identifiants (mémoire)', noCol.n === 2 * v1.chunks && noCol.uniq === noCol.n && noCol.uniqDocs === 6, noCol);
  const idbN = await p.evaluate(async () => { const [d, c] = await idbAll(X.db, ['docs', 'chunks']); return {d: d.length, c: c.length}; });
  ok('B-08 même texte dans deux collections : IndexedDB contient bien les deux copies', idbN.d === 6 && idbN.c === 2 * v1.chunks, idbN);
  await p.screenshot({path: outDir + '/apres-4.0-1-embedding-migration-restauration.png'});
  // Suppression avec confirmation de la collection restaurée
  const rid = rs.col; await p.click('[data-erm="' + rid + '"]'); await p.waitForSelector('#cDelGo'); await p.screenshot({path: outDir + '/apres-4.0-2-confirmation-suppression.png'});
  textes.confirmation_suppression = await p.evaluate(() => document.getElementById('modalBody').innerText);
  await p.click('#cDelGo'); await p.waitForFunction(id => !colById(id) && !X.busy, rid);
  const af = await p.evaluate(async () => { const [d, c, cs] = await idbAll(X.db, ['docs', 'chunks', 'collections']); return {d: d.length, c: c.length, cs: cs.length, mem: X.chunks.length}; });
  ok('B-09 suppression d\'une collection après confirmation (« Par défaut » intacte)', af.d === 3 && af.c === v1.chunks && af.cs === 1 && af.mem === v1.chunks, af);
  await ctx.close();
  // Retour arrière : le JSON v1 se réimporte dans la 3.12 (profil vierge)
  { const b2 = await chromium.launch({executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox']}); const c2 = await b2.newContext(); await c2.addInitScript(() => localStorage.setItem('nexus.wizard.off', '1')); const q = await c2.newPage();
    await q.goto('file://' + before); await q.waitForFunction(() => X.persist !== null); await q.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await q.click('[data-mode=index]'); await q.setInputFiles('#xIdxInput', bakFile); await q.waitForFunction(() => X.docs.length === 3 && !X.busy, null, {timeout: 30000}).catch(() => {});
    const r3 = await q.evaluate(() => ({docs: X.docs.length, chunks: X.chunks.length, sum: X.chunks.length ? vecChecksum(X.chunks) : null}));
    ok('B-10 retour arrière réel : la sauvegarde JSON v1 se réimporte dans la 3.12', r3.docs === 3 && r3.chunks === v1.chunks && r3.sum === v1.sum, r3); await b2.close(); }
  fs.writeFileSync(outDir + '/etat-A-B.json', JSON.stringify({v1, PROFILE}, null, 1));
  // ================= C. Parcours complet =================
  ctx = await launch(); p = await page(ctx, after, errs);
  await p.setInputFiles('#fileInput', RT); await p.setInputFiles('#fileInput', LLM); await p.click('#btnLoad'); await p.waitForFunction(() => S.phase === 'ready', null, {timeout: 120000});
  await loadEnc(p);
  // C1. Documents : PDF → texte (pdf.js, sans OCR)
  await p.click('[data-mode=acquire]'); await p.setInputFiles('#toolInput', PDFT); await p.click('[data-tool-on=pdf]'); await p.waitForFunction(() => toolActive('pdf'), null, {timeout: 60000});
  await p.click('[data-mode=docs]'); await p.setInputFiles('#dFileInput', PDF);
  await p.waitForFunction(() => DOCS.some(d => d.name === 'cours-electrotechnique.pdf' && d.state === 'ready'), null, {timeout: 60000}); await p.waitForTimeout(300);
  const d1 = await p.evaluate(() => { const d = DOCS.find(x => x.name === 'cours-electrotechnique.pdf'); return {id: d.id, how: d.how, chars: d.text.length, path: d.path, pg: d.pg, br: [...document.querySelectorAll('.dbn')].map(e => e.className.replace('dbn ', '') + ' : ' + e.innerText.replace(/\n/g, ' ')), start: d.text.slice(0, 80)}; });
  textes.documents_pdf = d1;
  ok('C-01 PDF importé, texte extrait par pdf.js, branche PDF allumée, OCR non utilisé', /pdf\.js/.test(d1.how) && !/OCR/.test(d1.how) && d1.chars > 500 && d1.br[0].startsWith('on') && !d1.br[1].startsWith('on') && d1.pg.n === 3 && d1.pg.ocr === 0, d1);
  await p.screenshot({path: outDir + '/apres-4.0-3-documents-pdf.png'});
  const lib1 = await p.evaluate(async () => { const [r] = await idbAll(LIB.db, ['texts']); return r.map(x => ({id: x.id, name: x.name, state: x.state, chars: x.text?.length, file: !!x.file})); });
  ok('C-02 texte enregistré dans la bibliothèque persistante (IndexedDB nexus-library)', lib1.some(x => x.id === d1.id && x.state === 'ready' && x.chars === d1.chars && x.file), lib1);
  // C2. Embedding : le texte apparaît automatiquement ; collection Électrotechnique ; indexation
  await p.click('[data-mode=embed]'); await p.waitForTimeout(300);
  const src1 = await p.evaluate(() => document.getElementById('efSrc').innerText);
  ok('C-03 le texte apparaît automatiquement dans SOURCE (Embedding)', src1.includes('cours-electrotechnique.pdf'), src1);
  await p.click('.emb:nth-child(2)'); await p.fill('#eColName', 'Électrotechnique'); await p.click('#eColNew'); await p.waitForFunction(() => X.cols.some(x => x.name === 'Électrotechnique') && EMB_COL !== 'default', null, {timeout: 10000}).catch(() => {});
  const col = await p.evaluate(() => { const c = X.cols.find(x => x.name === 'Électrotechnique'); return c && {id: c.id, dst: EMB_COL === c.id}; });
  ok('C-04 collection « Électrotechnique » créée et choisie comme destination', col && col.dst, col);
  await p.click('[data-ef="sel:' + d1.id + '"]'); await p.waitForTimeout(150);
  const chk = await p.evaluate(() => ({band: document.querySelectorAll('#eBand .eseg').length, ov: document.querySelectorAll('#eBand .eov').length, note: document.getElementById('eChkNote').innerText, run: document.getElementById('eRun').innerText}));
  textes.decoupage_avant = chk;
  ok('C-05 DÉCOUPAGE : passages calculés avant la vectorisation, zones de chevauchement dessinées', chk.band > 1 && chk.ov >= 1 && /passage\(s\)/.test(chk.note), chk);
  await p.click('#eRun'); await p.waitForFunction(() => X.job && X.job.done > 0, null, {timeout: 60000}).catch(() => {});
  await p.screenshot({path: outDir + '/apres-4.0-4-embedding-indexation-en-cours.png'});
  textes.indexation_en_cours = await p.evaluate(() => ({feed: document.getElementById('eFeed').innerText, path: document.getElementById('ePath').innerText.replace(/\n/g, ' | '), cur: document.querySelectorAll('#eBand .eseg.cur').length}));
  await p.waitForFunction(() => !X.busy && FP && !FP.run, null, {timeout: 180000}); await p.waitForTimeout(400);
  const ix = await p.evaluate(id => { const ch = colChunks(id); return {docs: colDocs(id).map(d => d.name), n: ch.length, ids: ch.slice(0, 2).map(c => c.id), path: document.getElementById('ePath').innerText.replace(/\n/g, ' | '), rec: document.getElementById('eRec').innerText, step: document.getElementById('eStep').innerText}; }, col.id);
  textes.indexation_fin = ix;
  ok('C-06 document vectorisé et indexé dans « Électrotechnique » (ids préfixés par la collection)', ix.docs.length === 1 && ix.n > 2 && ix.ids.every(x => x.startsWith(col.id + '/')) && /④ INDEXATION/.test(ix.path) && /Float32Array\(384\)/.test(ix.rec), ix);
  ok('C-07 pendant l\'indexation : passage courant k / n et progression réelle affichés', /passages encodés \d+ \/ \d+/.test(textes.indexation_en_cours.feed) && textes.indexation_en_cours.cur === 1, textes.indexation_en_cours);
  await p.screenshot({path: outDir + '/apres-4.0-5-embedding-indexe.png'});
  // C3. Inférence : la collection apparaît automatiquement
  await p.click('[data-mode=infer]'); await p.waitForTimeout(300);
  const inf0 = await p.evaluate(() => ({txt: document.getElementById('resCols').innerText, states: [...document.querySelectorAll('#resCols .rpill')].map(e => e.textContent)}));
  ok('C-08 la collection apparaît automatiquement dans Inférence (état « disponible »)', inf0.txt.includes('Électrotechnique') && inf0.states.every(s => s === 'disponible'), inf0);
  await p.check('[data-rsel="' + col.id + '"]'); await p.waitForTimeout(200);
  const st1 = await p.evaluate(id => ({st: colState(colById(id)), pill: document.querySelector('#resCols .rrow.on .rpill').textContent}), col.id);
  ok('C-09 collection cochée : état « prêt » (encodeur et LLM chargés)', st1.st === 'ready' && st1.pill === 'prêt', st1);
  await p.evaluate(() => { gen.max = 12; });
  await p.fill('#prompt', 'Quelle est la résistance de la bobine du relais R-40 ?'); await p.click('#run');
  await p.waitForFunction(() => RF && RF.stage === 'pass' || RF?.stage === 'done', null, {timeout: 60000}).catch(() => {});
  await (await p.$('#memBox')).screenshot({path: outDir + '/apres-4.0-6-flux-rag-en-cours.png'});
  await p.waitForFunction(() => R && R.end && S.phase === 'ready', null, {timeout: 180000}); await p.waitForTimeout(600);
  const q1 = await p.evaluate(() => ({injText: R.rag.cand.filter(x => x.state === 'injecté').map(x => x.text.trim().slice(0, 60)), sentAll: R.sent.map(m => m.content).join('\n'), cols: R.rag.cols, inj: R.rag.cand.filter(x => x.state === 'injecté').map(x => x.col + ' · ' + x.doc + ' §' + x.n + ' · ' + x.s.toFixed(3) + ' · ' + x.text.slice(0, 70)), ranked: R.rag.ranked.map(x => x.col), sent: R.sent.map(m => m.content).join('\n').slice(0, 900), rf: [...document.querySelectorAll('#rfRag .rfn')].map(e => e.className.replace('rfn ', '') + ' : ' + e.innerText.replace(/\n/g, ' ')), src: document.getElementById('srcLine').innerText}));
  textes.question_1 = q1;
  const r410 = await p.evaluate(() => { const i = R.rag.ranked.findIndex(x => /410 ohms/.test(chunkText_(X.chunks.find(c => c.id === x.id)))); return i < 0 ? null : {rang: i + 1, etat: R.rag.ranked[i].state, score: R.rag.ranked[i].s.toFixed(3)}; });
  q1.passage_410_ohms = r410;
  ok('C-10 question posée : passages de « Électrotechnique » injectés, visibles (sources sous la réponse) et présents dans le message envoyé', q1.cols.length === 1 && q1.cols[0] === 'Électrotechnique' && q1.inj.length >= 1 && q1.inj.every(x => x.startsWith('Électrotechnique')) && /Sources injectées/.test(q1.src) && q1.injText.every(t => q1.sentAll.includes(t)), {inj: q1.inj, rang_du_passage_410_ohms: r410});
  ok('C-11 flux RAG : les 7 étapes réellement passées', q1.rf.length === 7 && q1.rf.every(x => x.startsWith('done')), q1.rf);
  await (await p.$('#memBox')).screenshot({path: outDir + '/apres-4.0-7-ressources-apres-question.png'});
  await p.screenshot({path: outDir + '/apres-4.0-7b-inference-apres-question.png'});
  // C4. Collection désactivée : absente de la recherche
  await p.uncheck('[data-rsel="' + col.id + '"]'); await p.check('[data-rsel="default"]'); await p.waitForTimeout(200);
  await p.fill('#prompt', 'Quelle est la résistance de la bobine du relais R-40 ?'); await p.click('#run'); await p.waitForFunction(() => R && R.end && S.phase === 'ready' && R.rag?.composed, null, {timeout: 180000}); await p.waitForTimeout(300);
  const q2 = await p.evaluate(() => ({cols: R.rag.cols, ranked: [...new Set(R.rag.ranked.map(x => x.col))], n: R.rag.n}));
  ok('C-12 « Électrotechnique » décochée : absente de la recherche (seule « Par défaut » est comparée)', q2.cols.join() === 'Par défaut' && q2.ranked.join() === 'Par défaut' && q2.n === v1chunks(), q2);
  await p.uncheck('[data-rsel="default"]'); await p.waitForTimeout(100);
  await p.fill('#prompt', 'Hello'); await p.click('#run'); await p.waitForFunction(() => R && R.end && S.phase === 'ready', null, {timeout: 180000});
  const q3 = await p.evaluate(() => ({rag: !!R.rag, tools: R.tools, sent: R.sent.length, flow: !document.getElementById('rfRag').hidden}));
  ok('C-13 aucune ressource : génération normale, sans recherche ni outil', !q3.rag && !q3.tools && q3.sent === 1, q3);
  // C5. Outils cochés un par un
  await p.check('[data-tuse=calculator]'); await p.waitForTimeout(100);
  const t1 = await p.evaluate(() => ({offered: offeredTools().map(t => t.name), sys: toolSystem()}));
  ok('C-14 un seul outil coché (calculator) : seul outil décrit au modèle', t1.offered.join() === 'calculator' && t1.sys.includes('"calculator"') && !t1.sys.includes('"convert_units"'), t1.offered);
  const t2 = await p.evaluate(async () => { const a = await toolProcess('<tool_call>{"name": "convert_units", "arguments": {"value": 1, "from": "m", "to": "cm"}}</tool_call>', 'modèle', 0); const b = await toolProcess('<tool_call>{"name": "calculator", "arguments": {"expression": "24/410"}}</tool_call>', 'modèle', 0); return {a: a.state + ' · ' + a.error, b: b.state + ' · ' + JSON.stringify(b.result)}; });
  ok('C-15 outil décoché proposé par le modèle : refusé ; outil coché : exécuté', /^refusé · outil non proposé/.test(t2.a) && /^exécuté/.test(t2.b), t2);
  await p.check('[data-tuse=convert_units]'); await p.uncheck('[data-tuse=calculator]'); await p.waitForTimeout(100);
  const t3 = await p.evaluate(() => offeredTools().map(t => t.name));
  ok('C-16 outils basculés individuellement (convert_units seul)', t3.join() === 'convert_units', t3);
  await p.fill('#prompt', 'Convert 3 feet to cm'); await p.click('#run'); await p.waitForFunction(() => R && R.end && S.phase === 'ready', null, {timeout: 180000}); await p.waitForTimeout(800);
  const t4 = await p.evaluate(() => ({tools: R.tools, sysHas: (R.toolSys || '').includes('"convert_units"') && !(R.toolSys || '').includes('"calculator"'), flow: [...document.querySelectorAll('#rfTool .rfn')].map(e => e.className.replace('rfn ', '') + ' : ' + e.innerText.replace(/\n/g, ' ')), head: document.querySelector('#rfTool .rfh')?.innerText}));
  ok('C-17 génération avec outils : consigne système avec le seul outil coché ; flux OUTILS affiché', t4.tools && t4.sysHas && t4.flow.length === 6, t4);
  // Flux OUTILS complet : proposition saisie dans l'atelier Outils, réellement exécutée puis réinjectée dans le LLM
  await p.click('[data-mode=tools]'); await p.selectOption('#tTool', 'convert_units'); await p.selectOption('#tMode', 'args'); await p.fill('#tArgs', '{"value": 3, "from": "ft", "to": "cm"}'); await p.click('#tCall'); await p.waitForTimeout(200);
  await p.fill('#prompt', 'Convert 3 feet to cm').catch(() => {}); await p.evaluate(() => { $('prompt').value = 'Convert 3 feet to cm'; });
  await p.click('#tInject'); await p.waitForFunction(() => R && R.end && S.phase === 'ready', null, {timeout: 180000}); await p.waitForTimeout(900);
  const t5 = await p.evaluate(() => ({flow: [...document.querySelectorAll('#rfTool .rfn')].map(e => e.className.replace('rfn ', '') + ' : ' + e.innerText.replace(/\n/g, ' ')), sent: R.sent.map(m => m.role).join(',')}));
  textes.flux_outils = t5;
  ok('C-18 flux OUTILS : proposition → autorisation → outil → résultat → retour au contexte (exécution réelle)', t5.flow.slice(1).every(x => x.startsWith('done')) && /tool/.test(t5.sent), t5);
  await (await p.$('#memBox')).screenshot({path: outDir + '/apres-4.0-8-ressources-flux-outils.png'});
  await p.click('[data-tinfo=convert_units]'); await p.waitForSelector('#tiTools'); textes.popup_outil = await p.evaluate(() => document.getElementById('modalBody').innerText.slice(0, 1500));
  await p.screenshot({path: outDir + '/apres-4.0-9-popup-outil.png'}); await close(p);
  ok('C-19 fenêtre de l\'outil : fonction, schéma, arguments, règle, historique ; « pas un serveur MCP »', /Schéma d'entrée/.test(textes.popup_outil) && /Historique d'exécution/.test(textes.popup_outil) && /pas un serveur MCP/.test(textes.popup_outil) && /exécuté/.test(textes.popup_outil), textes.popup_outil.slice(0, 300));
  await p.click('[data-rsel="' + col.id + '"]'); await p.click('[data-rinfo="' + col.id + '"]'); await p.waitForSelector('#ciEmb'); textes.popup_collection = await p.evaluate(() => document.getElementById('modalBody').innerText.slice(0, 1500));
  await p.screenshot({path: outDir + '/apres-4.0-10-popup-collection.png'}); await close(p);
  const before8 = await p.evaluate(id => ({lib: DOCS.map(d => d.name + ':' + d.state), cols: X.cols.map(c => c.name + ':' + colStats(c.id).chunks), rsel: [...RSEL], tools: offeredTools().map(t => t.name), embcol: EMB_COL}), col.id);
  await ctx.close();
  // C6. Persistance après rechargement (nouvelle ouverture du navigateur)
  ctx = await launch(); p = await page(ctx, after, errs);
  const after8 = await p.evaluate(() => ({lib: DOCS.map(d => d.name + ':' + d.state), cols: X.cols.map(c => c.name + ':' + colStats(c.id).chunks), rsel: [...RSEL], tools: offeredTools().map(t => t.name), embcol: EMB_COL, checked: [...document.querySelectorAll('#resCols input:checked')].map(i => i.dataset.rsel)}));
  textes.persistance = {avant: before8, apres: after8};
  ok('C-20 persistance après rechargement : bibliothèque, collections, sélection, outils, destination', JSON.stringify(before8.lib) === JSON.stringify(after8.lib) && JSON.stringify(before8.cols) === JSON.stringify(after8.cols) && before8.rsel.join() === after8.rsel.join() && after8.checked.join() === after8.rsel.join() && before8.tools.join() === after8.tools.join() && before8.embcol === after8.embcol, textes.persistance);
  await p.screenshot({path: outDir + '/apres-4.0-11-inference-apres-rechargement.png'});
  // C7. Supprimer le document source n'efface pas la connaissance indexée
  await p.click('[data-mode=docs]'); const did = await p.evaluate(() => DOCS.find(d => d.name === 'cours-electrotechnique.pdf').id); await p.click('[data-ddel="' + did + '"]'); await p.waitForTimeout(300);
  const del = await p.evaluate(async id => { const [r] = await idbAll(LIB.db, ['texts']); return {lib: r.length, libHas: r.some(x => x.id === id), col: colDocs(X.cols.find(c => c.name === 'Électrotechnique').id).length, ch: colChunks(X.cols.find(c => c.name === 'Électrotechnique').id).length}; }, did);
  ok('C-21 document retiré de la bibliothèque : la connaissance indexée reste dans la collection', !del.libHas && del.col === 1 && del.ch === ix.n, del);
  await p.click('[data-mode=infer]'); await p.click('[data-rinfo="' + col.id + '"]'); await p.waitForSelector('#ciEmb'); const pc = await p.evaluate(() => document.getElementById('modalBody').innerText); await close(p);
  ok('C-22 fenêtre de la collection : « source supprimée (connaissance conservée) »', /source supprimée \(connaissance conservée\)/.test(pc), pc.slice(0, 400));
  ok('Z-01 aucune erreur JavaScript pendant toute la recette', !errs.length, errs);
  fs.writeFileSync(outDir + '/textes.json', JSON.stringify(textes, null, 1));
  fs.writeFileSync(outDir + '/resultats.txt', res.map(r => r.join(' · ')).join('\n') + '\n\n' + res.filter(r => r[0] === 'PASS').length + ' PASS / ' + res.filter(r => r[0] === 'FAIL').length + ' FAIL\n');
  console.log(res.filter(r => r[0] === 'PASS').length + ' PASS / ' + res.filter(r => r[0] === 'FAIL').length + ' FAIL');
  await ctx.close();
  function v1chunks() { return v1.chunks; }
})().catch(e => { console.error('ARRÊT', e); fs.writeFileSync(outDir + '/resultats.txt', res.map(r => r.join(' · ')).join('\n') + '\nARRÊT ' + e.message); process.exit(1); });

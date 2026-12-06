// Recette NEXUS 3.10 : documents disponibles pour le RAG. Vrai encodeur MiniLM-L6 v2 (FP32, onnx Chroma), vrai IndexedDB, file://.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const [before, after, outDir] = process.argv.slice(2); const T = '/root/t/tools/', DD = '/root/t/d39/';
fs.mkdirSync(outDir, {recursive: true});
const RT = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(f => '/root/enc/rt/' + f), MI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => '/root/enc/mini/' + f);
const res = []; const ok = (id, pass, info = '') => res.push([pass ? 'PASS' : 'FAIL', id, typeof info === 'string' ? info : JSON.stringify(info)]);
const overlap = ({rootId, sel}) => { const root = document.getElementById(rootId); const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; };
  const els = [...root.querySelectorAll(sel)].filter(vis); const bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue; const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) bad.push((a.id || a.className + ':' + a.textContent.slice(0, 20)) + ' × ' + (b.id || b.className + ':' + b.textContent.slice(0, 20))); }
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('défilement horizontal');
  return bad; };
const SEL_DOC = 'section.box, .bar, .dtile, .drow, .bar button, .dpipe .stg, .dubtns button', SEL_EMB = 'section.box, .bar, #eFlow .efc', SEL_INF = '#ragSk .ghostrow, #ragSk button, #ragSk .idxflow';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (file, opt = {}) => { const ctx = await b.newContext(opt.ctx || { viewport: { width: 1366, height: 900 } }); if (opt.lang) await ctx.addInitScript(l => localStorage.setItem('nexus.lang', l), opt.lang);
    const p = await ctx.newPage(); const errs = [], net = []; p.on('pageerror', e => errs.push(e.message)); ctx.on('request', r => { if (!/^(file|blob|data):/.test(r.url())) net.push(r.url()); });
    await p.goto('file://' + file); await p.waitForFunction(() => X.persist !== null); await p.waitForTimeout(800); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    return {ctx, p, errs, net}; };
  const loadEnc = async p => { await p.setInputFiles('#fileInput', RT); await p.click('[data-mode=embed]'); await p.evaluate(() => { importTarget = 'minilm'; encActive = 'minilm'; renderAll(); }); await p.setInputFiles('#fileInput', MI); await p.evaluate(() => { encActive = 'minilm'; renderAll(); }); await p.click('#eBtnLoad'); await p.waitForFunction(() => E.phase === 'ready', null, {timeout: 120000}); };
  const activatePdf = async p => { await p.click('[data-mode=acquire]'); await p.setInputFiles('#toolInput', ['pdf.min.mjs', 'pdf.worker.min.mjs'].map(n => T + n)); await p.waitForFunction(() => DTS.pdf.state === 'verified', null, {timeout: 30000}); await p.click('[data-tool-on=pdf]'); await p.waitForFunction(() => DTS.pdf.state === 'active', null, {timeout: 60000}); };
  const addDocs = async (p, files) => { await p.click('[data-mode=docs]'); await p.setInputFiles('#dFileInput', files); await p.waitForFunction(n => DOCS.length >= n && !DQ.busy && DOCS.every(d => d.state === 'ready' || d.state === 'err'), files.length, {timeout: 30000}); };
  const sel = async (p, name) => { await p.click('[data-mode=docs]'); await p.click('.drow[data-doc] >> text=' + name); await p.waitForTimeout(100); };
  const btns = (p, id) => p.evaluate(id => [...document.querySelectorAll('#' + id + ' button')].map(x => x.textContent + (x.classList.contains('on') ? ' [allumé]' : '') + (x.disabled ? ' [grisé]' : '')), id);
  const ragRows = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#ragSk [data-k]')].map(e => [e.dataset.k, e.textContent])));
  const idle = p => p.waitForFunction(() => !X.busy, null, {timeout: 180000});
  const textes = {};
  // ---------- AVANT (3.9) : le cas de Lo ----------
  { const {ctx, p, errs} = await mk(before); await loadEnc(p); await activatePdf(p); await addDocs(p, ['/root/t/texte.pdf']); await sel(p, 'texte.pdf');
    await p.click('#dToEmb'); await p.waitForTimeout(200); textes.avant_destination = await btns(p, 'efDst');
    await p.click('#eRun'); await p.waitForFunction(() => E.last, null, {timeout: 60000}); await p.waitForTimeout(300);
    const r = await p.evaluate(() => ({vecteurs_page: E.last.res.length, docs_index: X.docs.length, rag: ragBlocker()}));
    await p.click('[data-mode=infer]'); await p.waitForTimeout(200); const rr = await ragRows(p); textes.avant_inference_ragDocs = rr.ragDocs; textes.avant_inference_ragEnc = rr.ragEnc;
    ok('AVANT-3.9 cas de Lo : PDF encodé vers « Similarité » → index vide, RAG indisponible', r.vecteurs_page === 3 && r.docs_index === 0 && /index vide/.test(r.rag), {...r, ...rr});
    await (await p.$('#ragSk')).screenshot({path: outDir + '/avant-3.9-inference-index-rag.png'});
    await p.click('[data-mode=embed]'); await (await p.$('#eFlow')).screenshot({path: outDir + '/avant-3.9-embedding-destination.png'});
    ok('AVANT-3.9 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  // ---------- APRÈS (3.10) ----------
  { const {ctx, p, errs, net} = await mk(after);
    // E : sans encodeur, tout est refusé avec la raison
    await addDocs(p, [DD + 'notes.txt']); await sel(p, 'notes.txt');
    const e0 = await p.evaluate(() => ({btn: document.getElementById('dToIdx').textContent, dis: document.getElementById('dToIdx').disabled, warn: document.querySelector('#dUse .warn')?.textContent}));
    await p.click('[data-mode=index]'); const x0 = await p.evaluate(() => ({t: document.getElementById('xFromDocs').textContent, dis: document.getElementById('xFromDocs').disabled}));
    ok('E-01 sans encodeur : « Indexer pour le RAG » et « Depuis Documents » grisés, raison affichée', e0.dis && x0.dis && /aucun encodeur chargé/.test(e0.warn), {e0, x0});
    await loadEnc(p); await activatePdf(p); await addDocs(p, ['/root/t/texte.pdf']);
    await sel(p, 'texte.pdf'); await p.click('#dToEmb'); await p.waitForTimeout(200);
    const d0 = await btns(p, 'efDst'); textes.apres_destination = d0;
    ok('A-01 destinations : Similarité (allumée) et « Index · RAG (IndexedDB) » choisissable', d0[0] === '● Similarité (cette page) [allumé]' && d0[1] === 'Index · RAG (IndexedDB)' && /non implémenté \[grisé\]/.test(d0[2]), d0);
    await p.click('#eRun'); await p.waitForFunction(() => E.last, null, {timeout: 60000});
    ok('A-02 destination Similarité : comportement inchangé (vecteurs dans la page, index vide)', await p.evaluate(() => E.last.res.length === 3 && X.docs.length === 0));
    await p.evaluate(() => [...document.querySelectorAll('#efDst button')].find(x => /Index · RAG/.test(x.textContent)).click()); await p.waitForTimeout(150);
    const d1 = await btns(p, 'efDst'), run = await p.textContent('#eRun'); textes.apres_destination_index = d1; textes.apres_bouton = run;
    ok('A-03 Index · RAG allumé, bouton « ▶ Encoder et indexer »', d1[1] === '● Index · RAG (IndexedDB) [allumé]' && run === '▶ Encoder et indexer', {d1, run});
    await p.click('#eRun'); await p.waitForTimeout(80); const during = await p.textContent('#eSrcNote'); textes.apres_pendant = during;
    await idle(p); await p.waitForTimeout(200);
    const n1 = await p.textContent('#eSrcNote'); const ix1 = await p.evaluate(() => ({docs: X.docs.map(d => d.name), chunks: X.chunks.length, persist: X.persist}));
    textes.apres_note_indexation = n1;
    ok('A-04 « Encoder et indexer » : le PDF entier est dans l\'index (IndexedDB)', ix1.docs.includes('texte.pdf') && ix1.chunks > 0 && ix1.persist === true, ix1);
    ok('A-05 ligne d\'état : « texte.pdf indexé : N passage(s) → disponible pour le RAG (Inférence) »', /^texte\.pdf indexé : \d+ passage\(s\) → disponible pour le RAG \(Inférence\)$/.test(n1.trim()), n1);
    await p.screenshot({path: outDir + '/apres-3.10-1-embedding-indexe.png'}); await (await p.$('#eFlow')).screenshot({path: outDir + '/apres-3.10-1b-embedding-destination.png'});
    let o = await p.evaluate(overlap, {rootId: 'viewEmb', sel: SEL_EMB}); ok('A-06 aucun chevauchement (Embedding)', !o.length, o);
    const rg = await p.evaluate(async () => { const r = await ragRetrieve('Quand le relais R17 coupe-t-il le chauffage ?'); return {blocker: ragBlocker(), classement: r.ranked.map(x => x.doc + ' #' + x.n + ' · cos ' + x.s.toFixed(3) + ' · ' + x.state)}; });
    textes.apres_recherche_rag_1_document = rg;
    ok('A-07 RAG : plus bloqué ; la recherche (vrai MiniLM) compare la question aux passages du PDF', rg.blocker === null && rg.classement.length > 0 && /^texte\.pdf #/.test(rg.classement[0]), rg);
    // Documents
    await sel(p, 'texte.pdf'); const b1 = await p.evaluate(() => ({row: document.querySelector('.drow.on .dst').textContent, btn: document.getElementById('dToIdx').textContent, dis: document.getElementById('dToIdx').disabled}));
    ok('B-01 Documents : texte.pdf porte « ◆ indexé », bouton « ◆ Indexé pour le RAG » grisé', /● texte prêt ◆ indexé/.test(b1.row) && b1.btn === '◆ Indexé pour le RAG' && b1.dis, b1);
    await sel(p, 'notes.txt'); const b2 = await p.evaluate(() => ({btn: document.getElementById('dToIdx').textContent, dis: document.getElementById('dToIdx').disabled}));
    await p.click('#dToIdx'); await idle(p); await p.waitForTimeout(200);
    const b3 = await p.evaluate(() => ({row: document.querySelector('.drow.on .dst').textContent, note: document.querySelector('#dUse .esrcnote')?.textContent, docs: X.docs.map(d => d.name)}));
    textes.apres_documents_bouton = b2; textes.apres_documents_note = b3.note;
    ok('B-02 « ⇢ Indexer pour le RAG » : notes.txt indexé, badge et compte rendu', b2.btn === '⇢ Indexer pour le RAG' && !b2.dis && b3.docs.includes('notes.txt') && /◆ indexé/.test(b3.row) && /^notes\.txt indexé : \d+ passage\(s\) → disponible pour le RAG \(Inférence\)$/.test(b3.note), {b2, b3});
    await p.screenshot({path: outDir + '/apres-3.10-2-documents-indexes.png'});
    o = await p.evaluate(overlap, {rootId: 'viewDoc', sel: SEL_DOC}); ok('B-03 aucun chevauchement (Documents)', !o.length, o);
    // doublon : même contenu indexé depuis Embedding
    await p.click('[data-mode=embed]'); await p.evaluate(() => [...document.querySelectorAll('#efSrc button')].find(x => /notes\.txt/.test(x.textContent)).click()); await p.waitForTimeout(100);
    const src = await btns(p, 'efSrc'); await p.click('#eRun'); await idle(p); await p.waitForTimeout(150); const n2 = await p.textContent('#eSrcNote');
    ok('B-04 même document réindexé : refusé comme doublon, signalé « déjà dans l\'index »', /^notes\.txt déjà dans l'index \(même contenu\) : \d+ passage\(s\) → disponible pour le RAG/.test(n2.trim()) && await p.evaluate(() => X.docs.length) === 2 && src.some(x => /● notes\.txt ◆/.test(x)), {n2, src});
    // Index : ＋ Depuis Documents
    await addDocs(p, [DD + 'page.html', DD + 'data.json']); await p.click('[data-mode=index]'); await p.waitForTimeout(150);
    const c0 = await p.evaluate(() => ({t: document.getElementById('xFromDocs').textContent, dis: document.getElementById('xFromDocs').disabled, title: document.getElementById('xFromDocs').title}));
    await p.click('#xFromDocs'); await idle(p); await p.waitForTimeout(200);
    const c1 = await p.evaluate(() => ({t: document.getElementById('xFromDocs').textContent, dis: document.getElementById('xFromDocs').disabled, docs: X.docs.map(d => d.name), hint: document.getElementById('xHint').textContent}));
    textes.apres_index_bouton_avant = c0; textes.apres_index_bouton_apres = c1;
    ok('C-01 Index : « ＋ Depuis Documents (2) » indexe les 2 documents prêts non indexés, puis se grise', c0.t === '＋ Depuis Documents (2)' && !c0.dis && c1.docs.includes('page.html') && c1.docs.includes('data.json') && c1.dis && c1.t === '＋ Depuis Documents', {c0, c1});
    await p.screenshot({path: outDir + '/apres-3.10-3-index-depuis-documents.png'});
    // Inférence
    await p.click('[data-mode=infer]'); await p.waitForTimeout(250); const rr = await ragRows(p); textes.apres_inference = rr;
    ok('D-01 Inférence : « Index RAG : 4 document(s) · texte.pdf, notes.txt, page.html, data.json »', rr.ragDocs === 'Index RAG : 4 document(s) · texte.pdf, notes.txt, page.html, data.json', rr.ragDocs);
    ok('D-02 Inférence : encodeur réellement chargé affiché', rr.ragEnc === 'encodeur : MiniLM-L6 v2 chargé', rr.ragEnc);
    ok('D-03 bouton RAG actif (index prêt)', !(await p.$eval('#ragToggle', x => x.disabled)));
    await (await p.$('#ragSk')).screenshot({path: outDir + '/apres-3.10-4-inference-index-rag.png'}); await p.screenshot({path: outDir + '/apres-3.10-4b-inference.png'});
    o = await p.evaluate(overlap, {rootId: 'viewInfer', sel: SEL_INF}); ok('D-04 aucun chevauchement (carte INDEX · RAG)', !o.length, o);
    const rg2 = await p.evaluate(async () => { const r = await ragRetrieve('Que faut-il ouvrir avant l\'arrosage ?'); return r.ranked.slice(0, 4).map(x => x.doc + ' #' + x.n + ' · cos ' + x.s.toFixed(3) + ' · ' + x.state); });
    textes.apres_recherche_rag_4_documents = rg2;
    ok('D-08 recherche RAG sur 4 documents (vrai MiniLM) : « Que faut-il ouvrir avant l\'arrosage ? » → page.html en tête', /^page\.html/.test(rg2[0]), rg2);
    // persistance
    await p.reload(); await p.waitForFunction(() => X.persist !== null); await p.waitForTimeout(800); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    const rr2 = await ragRows(p); ok('D-05 après rechargement : l\'index (IndexedDB) garde les 4 documents', rr2.ragDocs === 'Index RAG : 4 document(s) · texte.pdf, notes.txt, page.html, data.json', rr2.ragDocs);
    ok('D-06 aucune requête réseau', net.length === 0, net); ok('D-07 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  // ---------- téléphone et anglais ----------
  for (const [n, opt] of [['tel-390', {ctx: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, deviceScaleFactor: 2}}], ['en-GB', {lang: 'en-GB'}]]) {
    const {ctx, p, errs} = await mk(after, opt); await loadEnc(p); await addDocs(p, [DD + 'notes.txt']); await sel(p, 'notes.txt'); await p.click('#dToIdx'); await idle(p); await p.waitForTimeout(250);
    let o = await p.evaluate(overlap, {rootId: 'viewDoc', sel: SEL_DOC}); ok(n + ' F-01 aucun chevauchement (Documents)', !o.length, o);
    if (n === 'tel-390') { const small = await p.evaluate(() => [...document.querySelectorAll('#dUse button')].filter(e => e.offsetWidth && e.getBoundingClientRect().height < 44).map(e => e.textContent)); ok('tel-390 F-02 boutons ≥ 44 px', !small.length, small); }
    await (await p.$('#dUseBox')).screenshot({path: outDir + '/apres-3.10-' + n + '-documents-utilisation.png'});
    if (n === 'en-GB') { const t = await p.evaluate(() => document.getElementById('dUse').innerText.replace(/\n+/g, ' / ')); textes.en_GB_documents = t;
      ok('en-GB F-03 Documents en anglais', /Indexed for RAG/.test(t) && /notes\.txt indexed: \d+ passage\(s\) → available for RAG \(Inference\)/.test(t) && !/indexé|disponible/.test(t), t); }
    await p.click('[data-mode=embed]'); await p.evaluate(() => [...document.querySelectorAll('#efDst button')][1].click()); await p.waitForTimeout(200);
    o = await p.evaluate(overlap, {rootId: 'viewEmb', sel: SEL_EMB}); ok(n + ' F-04 aucun chevauchement (Embedding, destination Index)', !o.length, o);
    if (n === 'en-GB') { const t = {dst: await p.evaluate(() => document.getElementById('efDst').innerText.replace(/\n/g, ' / ')), run: await p.textContent('#eRun')}; textes.en_GB_embedding = t; ok('en-GB F-05 destination et bouton en anglais', /Similarity \(this page\)/.test(t.dst) && /● Index · RAG/.test(t.dst) && t.run === '▶ Encode and index', t); }
    await (await p.$('#eFlow')).screenshot({path: outDir + '/apres-3.10-' + n + '-embedding.png'});
    await p.click('[data-mode=infer]'); await p.waitForTimeout(300); const rr = await ragRows(p);
    o = await p.evaluate(overlap, {rootId: 'viewInfer', sel: SEL_INF}); ok(n + ' F-06 aucun chevauchement (INDEX · RAG)', !o.length, o);
    if (n === 'en-GB') { textes.en_GB_inference = rr; ok('en-GB F-07 Inférence en anglais', rr.ragDocs === 'RAG index: 1 document(s) · notes.txt' && rr.ragEnc === 'encoder: MiniLM-L6 v2 loaded', rr); }
    await (await p.$('#ragSk')).screenshot({path: outDir + '/apres-3.10-' + n + '-inference-index-rag.png'});
    ok(n + ' F-08 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  await b.close();
  fs.writeFileSync(outDir + '/textes-avant-apres.json', JSON.stringify(textes, null, 1));
  for (const r of res) console.log(r[0], r[1], r[2] ? '· ' + r[2].slice(0, 500) : '');
  console.log(res.filter(r => r[0] === 'PASS').length + '/' + res.length + ' PASS');
})();

const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const [before, after, outDir] = process.argv.slice(2); const T = '/root/t/tools/', DD = '/root/t/d39/';
fs.mkdirSync(outDir, {recursive: true});
const res = []; const ok = (id, pass, info = '') => res.push([pass ? 'PASS' : 'FAIL', id, typeof info === 'string' ? info : JSON.stringify(info)]);
const overlap = ({rootId, sel}) => { const root = document.getElementById(rootId); const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; };
  const clip = root.getBoundingClientRect(); const els = [...root.querySelectorAll(sel)].filter(vis); const bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue; const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) bad.push((a.id || a.className + ':' + a.textContent.slice(0, 20)) + ' × ' + (b.id || b.className + ':' + b.textContent.slice(0, 20))); }
  // les éléments d'une liste qui défile peuvent sortir de leur cadre : on contrôle aussi qu'aucun cadre ne déborde de la vue horizontalement
  const out = [...root.querySelectorAll('section.box')].filter(vis).filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map(e => e.id);
  return bad.concat(out.map(x => x + ' déborde à droite'));
};
const SEL_DOC = 'section.box, .bar, .dtile, .drow, .bar button, .dpipe .stg', SEL_EMB = 'section.box, .bar, #eFlow .efc';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (file, opt = {}) => { const ctx = await b.newContext(opt.ctx || { viewport: { width: 1366, height: 900 } }); if (opt.lang) await ctx.addInitScript(l => localStorage.setItem('nexus.lang', l), opt.lang);
    const p = await ctx.newPage(); const errs = [], net = []; p.on('pageerror', e => errs.push(e.message)); p.on('request', r => { if (!/^(file|blob|data):/.test(r.url())) net.push(r.url()); });
    await p.goto('file://' + file); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    return {ctx, p, errs, net}; };
  const activate = async (p, ids, back) => { await p.click('[data-mode=acquire]'); await p.setInputFiles('#toolInput', ['pdf.min.mjs', 'pdf.worker.min.mjs', 'tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'eng.traineddata.gz', 'fra.traineddata.gz'].map(n => T + n)); await p.waitForFunction(() => DTS.pdf.state === 'verified' && DTS.ocr.state === 'verified', null, {timeout: 30000});
    for (const id of ids) { await p.click('[data-tool-on=' + id + ']'); await p.waitForFunction(id => DTS[id].state === 'active', id, {timeout: 90000}); } await p.click('[data-mode=' + back + ']'); await p.waitForTimeout(300); };
  const srcBtns = p => p.evaluate(() => [...document.querySelectorAll('#efSrc button')].map(x => x.textContent + (x.classList.contains('on') ? ' [allumé]' : '') + (x.disabled ? ' [grisé]' : '')));
  const tiles = p => p.evaluate(() => [...document.querySelectorAll('#dSrc .dtile')].map(x => x.querySelector('b').textContent + ' · ' + x.querySelector('small').textContent + (x.classList.contains('off') ? ' [grisé→outils]' : x.classList.contains('na') ? ' [non implémenté]' : ' [actif]')));
  const states = p => p.evaluate(() => [...document.querySelectorAll('#dList .drow')].map(r => r.querySelector('.dnm').textContent + ' : ' + r.querySelector('.dst').textContent));
  const pickTile = async (p, name, files) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(n => [...document.querySelectorAll('#dSrc .dtile')].find(x => x.querySelector('b').textContent === n).click(), name)]); await fc.setFiles(files); };
  const textes = {};
  // ---------- AVANT (3.8) ----------
  { const {ctx, p, errs} = await mk(before);
    textes.avant_onglets = await p.evaluate(() => [...document.querySelectorAll('#modes button')].map(x => x.textContent));
    await activate(p, ['pdf', 'ocr'], 'embed'); textes.avant_source_embedding = await srcBtns(p);
    await (await p.$('#eFlow')).screenshot({ path: outDir + '/avant-3.8-embedding-source.png' });
    await p.screenshot({ path: outDir + '/avant-3.8-onglets.png', clip: {x: 0, y: 0, width: 1366, height: 60} });
    ok('AVANT-3.8 pas d\'onglet Documents', !textes.avant_onglets.includes('Documents'), textes.avant_onglets);
    ok('AVANT-3.8 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  // ---------- APRÈS (3.9) ----------
  { const {ctx, p, errs, net} = await mk(after);
    const tabs = await p.evaluate(() => [...document.querySelectorAll('#modes button')].map(x => x.textContent)); textes.apres_onglets = tabs;
    ok('A-01 onglet « Documents » entre Inférence et Embedding', tabs[0] === 'Inférence' && tabs[1] === 'Documents' && tabs[2] === 'Embedding', tabs);
    await p.screenshot({ path: outDir + '/apres-3.9-onglets.png', clip: {x: 0, y: 0, width: 1366, height: 60} });
    const hb = await p.evaluate(() => { const r = document.querySelector('#modes').getBoundingClientRect(); const o = [...document.querySelectorAll('header > *:not(#modes)')].filter(e => e.offsetWidth).filter(e => { const q = e.getBoundingClientRect(); return Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1; }).map(e => e.id || e.className); return o; });
    ok('A-02 en-tête : les onglets ne chevauchent rien', !hb.length, hb);
    await p.click('[data-mode=docs]'); await p.waitForTimeout(200);
    const t0 = await tiles(p); textes.apres_sources_sans_outil = t0;
    ok('A-03 sans outil : 4 sources actives, PDF / PDF scanné / Images grisés « outil non chargé », DOCX non implémenté',
      t0.filter(x => x.endsWith('[actif]')).length === 4 && t0.some(x => /^PDF · outil PDF non chargé \[grisé/.test(x)) && t0.some(x => /^PDF scanné · outil PDF \+ OCR non chargé/.test(x)) && t0.some(x => /^Images · OCR · outil OCR non chargé/.test(x)) && t0.some(x => /^DOCX · non implémenté \[non implémenté\]/.test(x)), t0);
    await p.screenshot({ path: outDir + '/apres-3.9-1-documents-vide.png' });
    await p.evaluate(() => [...document.querySelectorAll('#dSrc .dtile')].find(x => x.querySelector('b').textContent === 'PDF').click()); await p.waitForTimeout(200);
    ok('A-04 clic sur PDF grisé : ouvre Téléchargement → Outils', await p.evaluate(() => S.view) === 'acquire');
    await p.click('[data-mode=embed]'); await p.waitForTimeout(200); const e0 = await srcBtns(p); textes.apres_source_embedding_vide = e0;
    ok('A-05 Embedding sans document : « ● Texte saisi » et « Documents : aucun texte prêt »', e0[0] === '● Texte saisi [allumé]' && e0.some(x => /^Documents : aucun texte prêt/.test(x)), e0);
    await activate(p, ['pdf', 'ocr'], 'docs');
    const t1 = await tiles(p); textes.apres_sources_outils_actifs = t1;
    ok('A-06 outils actifs : 7 sources actives, DOCX seul grisé', t1.filter(x => x.endsWith('[actif]')).length === 7 && t1.some(x => /DOCX.*non implémenté/.test(x)), t1);
    // Collage
    await p.evaluate(() => [...document.querySelectorAll('#dSrc .dtile')].find(x => x.querySelector('b').textContent === 'Texte collé').click()); await p.waitForTimeout(150);
    await p.fill('#dpName', 'consigne.txt'); await p.fill('#dpText', 'Fermer la serre à 19 h.\n\nVérifier le niveau de la cuve chaque lundi.'); await p.click('#dpGo');
    await p.waitForFunction(() => DOCS.length === 1 && DOCS[0].state === 'ready', null, {timeout: 10000});
    // Plusieurs fichiers : on interrompt pour montrer « en attente »
    // 4 fichiers choisis d'un coup puis clic immédiat sur « Interrompre » (même tâche JavaScript : les fichiers texte se lisent en quelques ms)
    const four = ['notes.txt', 'vide.txt', 'data.json', 'page.html'].map(n => [n, fs.readFileSync(DD + n, 'utf8')]);
    await p.evaluate(fl => { const dt = new DataTransfer(); for (const [n, t] of fl) dt.items.add(new File([t], n)); const i = document.getElementById('dFileInput'); i.files = dt.files; i.dispatchEvent(new Event('change')); document.getElementById('dStop').click(); }, four); await p.waitForFunction(() => !DQ.busy, null, {timeout: 10000}); await p.waitForTimeout(100);
    const s1 = await states(p); textes.apres_etats_apres_interruption = s1;
    ok('B-01 interruption : document en cours terminé, les suivants restent « ○ en attente »', s1.filter(x => /en attente$/.test(x)).length >= 2 && s1.some(x => /● texte prêt$/.test(x)), s1);
    const runLabel = await p.textContent('#dRun'); ok('B-02 bouton « ▶ Traiter (n) » actif avec le nombre en attente', /^▶ Traiter \(\d\)$/.test(runLabel) && !(await p.$eval('#dRun', x => x.disabled)), runLabel);
    await p.screenshot({ path: outDir + '/apres-3.9-2-en-attente.png' });
    // état « en cours » : PDF scanné (OCR, lent) observé pendant le traitement
    await pickTile(p, 'PDF scanné', ['/root/t/scan.pdf']);
    await p.waitForFunction(() => DOCS.some(d => d.state === 'run'), null, {timeout: 10000});
    const sRun = await states(p); const stRun = await p.evaluate(() => [1, 2, 3, 4].map(k => document.getElementById('dS' + k).className));
    textes.apres_etats_pendant_traitement = sRun;
    ok('B-03 état « ◌ en cours » visible, étape en cours allumée', sRun.some(x => /◌ en cours$/.test(x)) && stRun.some(c => /live/.test(c)), {sRun, stRun});
    await p.screenshot({ path: outDir + '/apres-3.9-3-en-cours.png' });
    await p.waitForFunction(() => !DQ.busy && DOCS.every(d => d.state === 'ready' || d.state === 'err'), null, {timeout: 120000});
    await pickTile(p, 'PDF', ['/root/t/texte.pdf']); await pickTile(p, 'Images · OCR', ['/root/t/scan.png']);
    await p.waitForFunction(() => DOCS.length === 8 && !DQ.busy && DOCS.every(d => d.state === 'ready' || d.state === 'err'), null, {timeout: 120000});
    const det = await p.evaluate(() => DOCS.map(d => ({n: d.name, st: d.state, how: d.how, err: d.err, txt: (d.text || '').slice(0, 90)})));
    textes.apres_documents_traites = det; const by = n => det.find(d => d.n === n);
    ok('C-01 texte collé → texte prêt', by('consigne.txt').st === 'ready' && /cuve/.test(by('consigne.txt').txt), by('consigne.txt'));
    ok('C-02 .txt → texte prêt (UTF-8)', by('notes.txt').st === 'ready' && /UTF-8/.test(by('notes.txt').how) && /relais R17/.test(by('notes.txt').txt), by('notes.txt'));
    ok('C-03 .json → texte prêt', by('data.json').st === 'ready' && /Lumen/.test(by('data.json').txt), by('data.json'));
    ok('C-04 .html → texte prêt, scripts et styles retirés', by('page.html').st === 'ready' && /vanne V3/.test(by('page.html').txt) && !/secret|color:red/.test(by('page.html').txt), by('page.html'));
    ok('C-05 PDF → texte prêt (pdf.js)', by('texte.pdf').st === 'ready' && /pdf\.js 4\.10\.38 · 2 page/.test(by('texte.pdf').how) && /relais R17/.test(by('texte.pdf').txt), by('texte.pdf'));
    ok('C-06 PDF scanné → texte prêt (page lue par OCR)', by('scan.pdf').st === 'ready' && /1 par OCR/.test(by('scan.pdf').how) && /R17/.test(by('scan.pdf').txt), by('scan.pdf'));
    ok('C-07 image → texte prêt (Tesseract)', by('scan.png').st === 'ready' && /OCR · Tesseract/.test(by('scan.png').how) && /R17/.test(by('scan.png').txt), by('scan.png'));
    ok('C-08 fichier vide → « ✗ erreur » avec la raison et ↻ Réessayer', by('vide.txt').st === 'err' && /aucun texte trouvé/.test(by('vide.txt').err) && await p.$('[data-dretry]') !== null, by('vide.txt'));
    const leg = await p.textContent('#dLeg'); textes.apres_legende = leg; ok('C-09 légende des 4 états avec compteurs', /○ en attente 0.*◌ en cours 0.*● texte prêt 7.*✗ erreur 1/.test(leg), leg);
    // sélection d'un document : pipeline et aperçu
    await p.click('.drow[data-doc] >> text=texte.pdf'); await p.waitForTimeout(150);
    const pipe = await p.evaluate(() => [1, 2, 3, 4].map(k => document.getElementById('dS' + k).className.replace('stg ', '') + ' | ' + document.getElementById('dV' + k).textContent + ' | ' + document.getElementById('dN' + k).textContent));
    const prev = await p.textContent('#dPrev'); textes.apres_traitement_texte_pdf = pipe;
    ok('C-10 traitement du document sélectionné : 4 étapes faites', pipe.every(x => /^done/.test(x)) && /^done \| pdf\.js \|/.test(pipe[1]) && /● prêt/.test(pipe[3]), pipe);
    ok('C-11 aperçu : texte extrait du PDF', /relais R17 coupe le chauffage/.test(prev), prev.slice(0, 120));
    let o = await p.evaluate(overlap, {rootId: 'viewDoc', sel: SEL_DOC}); ok('C-12 aucun chevauchement (vue Documents, bureau)', !o.length, o);
    await p.screenshot({ path: outDir + '/apres-3.9-4-documents-traites.png' });
    // Embedding
    await p.click('#dToEmb'); await p.waitForTimeout(250);
    const r1 = await p.evaluate(() => ({vue: S.view, textes: document.getElementById('eTexts').value, note: document.getElementById('eSrcNote').innerText}));
    const e1 = await srcBtns(p); textes.apres_source_embedding_avec_documents = e1; textes.apres_note_embedding = r1.note;
    ok('D-01 « Utiliser dans Embedding » : vue Embedding, texte du PDF dans « Textes à encoder »', r1.vue === 'embed' && /relais R17 coupe le chauffage/.test(r1.textes), r1);
    ok('D-02 SOURCE : documents listés, celui choisi allumé, erreur grisée, accès à l\'onglet', e1.includes('● texte.pdf [allumé]') && e1.some(x => /^▤ /.test(x)) && e1.some(x => /\+ 4 autre\(s\)/.test(x)) && e1.some(x => /^＋ Documents…/.test(x)), e1);
    ok('D-03 ligne d\'état : nom du document et passages copiés', /texte\.pdf sélectionné \(onglet Documents\) : 3 passage\(s\) sur 3 copiés dans « Textes à encoder »/.test(r1.note), r1.note);
    await p.screenshot({ path: outDir + '/apres-3.9-5-embedding-source.png' }); await (await p.$('#eFlow')).screenshot({ path: outDir + '/apres-3.9-5b-embedding-chaine.png' });
    await p.evaluate(() => [...document.querySelectorAll('#efSrc button')].find(x => x.textContent === '▤ scan.png').click()); await p.waitForTimeout(150);
    const r2 = await p.evaluate(() => document.getElementById('eTexts').value); const e2 = await srcBtns(p);
    ok('D-04 clic sur un autre document dans SOURCE : il remplace le texte et s\'allume', /R17/i.test(r2) && e2.includes('● scan.png [allumé]') && e2.includes('▤ texte.pdf'), {r2, e2});
    o = await p.evaluate(overlap, {rootId: 'viewEmb', sel: SEL_EMB}); ok('D-05 aucun chevauchement (vue Embedding)', !o.length, o);
    await p.click('#eTexts'); await p.keyboard.press('End'); await p.keyboard.type(' (modifié)'); await p.waitForTimeout(150);
    ok('D-06 texte modifié à la main : la source repasse à « ● Texte saisi »', (await srcBtns(p))[0] === '● Texte saisi [allumé]');
    // retrait d'un document utilisé
    await p.evaluate(() => [...document.querySelectorAll('#efSrc button')].find(x => x.textContent === '▤ scan.png').click()); await p.click('[data-mode=docs]'); await p.waitForTimeout(100);
    const id = await p.evaluate(() => DOCS.find(d => d.name === 'scan.png').id); await p.click('[data-ddel=' + id + ']'); await p.click('[data-mode=embed]'); await p.waitForTimeout(150);
    const e3 = await srcBtns(p); ok('D-07 document retiré : il disparaît de SOURCE, la source repasse à « Texte saisi »', !e3.some(x => /scan\.png/.test(x)) && e3[0] === '● Texte saisi [allumé]', e3);
    // réessayer
    await p.click('[data-mode=docs]'); await p.click('[data-dretry]'); await p.waitForFunction(() => !DQ.busy, null, {timeout: 10000});
    ok('D-08 ↻ Réessayer relance le traitement (même raison si le fichier est toujours vide)', await p.evaluate(() => DOCS.find(d => d.name === 'vide.txt').state) === 'err');
    ok('D-09 aucune requête réseau', net.length === 0, net);
    ok('D-10 aucune erreur JavaScript', !errs.length, errs);
    // vues voisines intactes
    for (const v of ['infer', 'index', 'acquire']) { await p.click('[data-mode=' + v + ']'); await p.waitForTimeout(150); }
    ok('D-11 navigation Inférence / Index / Téléchargement sans erreur', !errs.length, errs); await ctx.close(); }
  // ---------- téléphone et anglais ----------
  for (const [n, opt] of [['tel-390', {ctx: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, deviceScaleFactor: 2}}], ['en-GB', {lang: 'en-GB'}]]) {
    const {ctx, p, errs} = await mk(after, opt); await activate(p, ['pdf'], 'docs');
    await pickTile(p, n === 'en-GB' ? 'Text files' : 'Fichiers texte', [DD + 'notes.txt', DD + 'vide.txt']); await pickTile(p, 'PDF', ['/root/t/texte.pdf']);
    await p.waitForFunction(() => DOCS.length === 3 && !DQ.busy, null, {timeout: 30000}); await p.click('.drow[data-doc] >> text=texte.pdf'); await p.waitForTimeout(250);
    let o = await p.evaluate(overlap, {rootId: 'viewDoc', sel: SEL_DOC}); ok(n + ' E-01 aucun chevauchement (Documents)', !o.length, o);
    if (n === 'tel-390') { const small = await p.evaluate(() => [...document.querySelectorAll('#viewDoc .dtile, #viewDoc .bar button, #viewDoc .dbtns button')].filter(e => e.offsetWidth && e.getBoundingClientRect().height < 44).map(e => e.textContent)); ok('tel-390 E-02 cibles tactiles ≥ 44 px', !small.length, small);
      const hs = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); ok('tel-390 E-03 pas de défilement horizontal', hs); }
    await p.screenshot({ path: outDir + '/apres-3.9-' + n + '-documents.png', fullPage: true });
    if (n === 'en-GB') { const t = await p.evaluate(() => document.getElementById('viewDoc').innerText.replace(/\n+/g, ' / '));
      textes.en_GB_documents = t;
      const fr = (t.replace(/relais R17 coupe le chauffage[^/]*|La pompe P2[^/]*|Le relais[^/]*|température[^/]*/g, '').match(/\b(en attente|en cours|texte prêt|erreur|caractères|ligne\(s\)|aucun texte trouvé|Fichiers|Traiter|Vider|Utiliser|sélectionnable|non chargé|non implémenté|PRÊT|FICHIER|OUTIL|TEXTE EXTRAIT|Sélectionner|perdus)\b/g) || []);
      ok('en-GB E-02 vue Documents en anglais (hors contenu des fichiers)', !fr.length && /Process|text ready|Text files|selectable in Embedding/.test(t), {francais_restant: fr, extrait: t.slice(0, 600)}); }
    await p.click('#dToEmb'); await p.waitForTimeout(250);
    o = await p.evaluate(overlap, {rootId: 'viewEmb', sel: SEL_EMB}); ok(n + ' E-04 aucun chevauchement (Embedding avec documents)', !o.length, o);
    if (n === 'en-GB') { const t = await p.evaluate(() => ({src: document.getElementById('efSrc').innerText.replace(/\n/g, ' / '), note: document.getElementById('eSrcNote').innerText})); textes.en_GB_embedding = t;
      ok('en-GB E-05 SOURCE et ligne d\'état en anglais', /Typed text/.test(t.src) && /✗ error/.test(t.src) && /selected \(Documents tab\)/.test(t.note) && !/sélectionné|copiés/.test(t.note), t); }
    await (await p.$('#eFlow')).screenshot({ path: outDir + '/apres-3.9-' + n + '-embedding-chaine.png' });
    ok(n + ' E-06 aucune erreur JavaScript', !errs.length, errs); await ctx.close(); }
  await b.close();
  fs.writeFileSync(outDir + '/textes-avant-apres.json', JSON.stringify(textes, null, 1));
  for (const r of res) console.log(r[0], r[1], r[2] ? '· ' + r[2].slice(0, 500) : '');
  console.log(res.filter(r => r[0] === 'PASS').length + '/' + res.length + ' PASS');
})();

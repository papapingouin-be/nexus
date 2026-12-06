// [Adaptée pour la 1.3 : référence = 1.2 (passée en 2e argument), version 1.3 neutralisée, éléments propres au téléphone (☰, puce CPU/GPU, ▾, ⋯, masqués sur ordinateur) retirés de la comparaison texte ; rien d'autre ne change]
// Recette NEXUS 1.2 — langue de l'interface (fr = référence, en-GB). Chrome (Playwright), file://, vrais workers, hors ligne.
// LLM : PACK DE TEST à poids aléatoires (fenêtre 4096). Encodeur : all-MiniLM-L6-v2 réel. Corpus : corpus-rag.
// Les attentes portent sur l'état de l'application (S.phase, E.phase, X, CIR, EXS), jamais sur un texte affiché.
// Usage : node recette120.js nexus-v1.2.html nexus-v1.1.html LANGDIR
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const DIR = __dirname, HTML = process.argv[2], HTML11 = process.argv[3], LANGDIR = process.argv[4];
const SHOTS = path.join(DIR, 'shots120-on-1.3'); fs.mkdirSync(SHOTS, { recursive: true });
const TMP = path.join(DIR, 'tmp120'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const M = p => path.join(DIR, 'modelsdir', p);
const LLM = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(M).concat(['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => path.join(DIR, 'testpack_long', f)));
const MINI = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'model.onnx'].map(f => path.join(DIR, 'minilm_real', f));
const CORPUS = ['atelier-nord-relais-R17.txt', 'serre-lumen-arrosage.txt', 'station-borealis-guide.txt'].map(f => path.join(DIR, '..', 'corpus', f));
const results = [];
const rec = (id, status, proof) => { results.push({ id, status, proof }); console.log(`${status.padEnd(12)} ${id} — ${proof}`); };
const ORT_WARN = /VerifyEachNodeIsAssignedToAnEp|onnxruntime.*\[W:/;
const VIEWS = ['infer', 'embed', 'index', 'tools', 'circuits', 'exercises'];

// Détecteur de français visible (hors zones de données déclarées par I18N.zones et zones de données connues)
const SCAN = `(() => {
  const FR = /[àâçéèêëîïôûùüÿœÀÉÈ]|(?<![\\p{L}])(le|la|les|des|du|de|un|une|et|est|pas|pour|sur|avec|dans|aucun|aucune|au|aux|ou|par|ce|cette|sans|selon|puis|plus|vers|chaque|depuis|entre|fichier|fichiers|couches|mémoire|graine|tirage|appel|appels|étapes|vue|Charger|lecture|données)(?![\\p{L}])/u;
  const EXTRA = '#tokTryOut,#cFlyLayer,#tLog table.xt td,#modalBody>div>button,[contenteditable]';
  const vis = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { if (e.hidden) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; } return el.getClientRects().length > 0; };
  const typed = [...document.querySelectorAll('textarea,input:not([type=file]):not([type=checkbox]):not([type=radio])')].map(e => e.value.trim()).filter(v => v.length > 3);
  const out = new Map(), add = (s, w) => { if (typed.some(v => s.includes(v) || (s.trim().length > 8 && v.includes(s.trim())))) return; s = s.trim().replace(/\\s+/g, ' '); if (/^[{[]/.test(s)) { try { JSON.parse(s); return; } catch {} } const t = s.replace(/“[^”]*”|«[^»]*»/g, ''); if (s && FR.test(t)) out.set(s.slice(0, 160), w); };
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) {
    const p = n.parentElement; if (!p || p.closest(I18N.zones.deep) || p.matches(I18N.zones.self) || p.closest(EXTRA) || !vis(p)) continue;
    add(n.data, p.id || p.tagName.toLowerCase() + '.' + (p.className || ''));
  }
  for (const el of document.body.querySelectorAll('[title],[placeholder],[aria-label]')) {
    const host = el.matches('textarea,input') ? el.parentElement : el;   // l'indication d'un champ est de l'interface, son contenu non
    if (!host || host.closest(I18N.zones.deep) || host.closest(EXTRA) || !vis(el)) continue;
    for (const a of ['title', 'placeholder', 'aria-label']) if (el.hasAttribute(a) && !(el.getAttribute('data-i18n-off') || '').split(' ').includes(a)) add(el.getAttribute(a), (el.id || el.tagName.toLowerCase()) + '@' + a);
  }
  return [...out.entries()];
})()`;

async function open(label, url = HTML, vp = { width: 1366, height: 768 }) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const P = { browser, ctx, page, errors: [], net: [], label };
  const err = t => { if (!ORT_WARN.test(t)) P.errors.push(t); };
  page.on('pageerror', e => err('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') err('console: ' + m.text()); });
  page.on('worker', w => w.on('console', m => { if (m.type() === 'error') err('worker: ' + m.text()); }));
  ctx.on('request', r => { const u = r.url(); if (!/^(file|blob|data):/.test(u)) P.net.push(u); });
  P.ev = (f, a) => page.evaluate(f, a);
  P.view = v => page.click(`#modes button[data-mode=${v}]`);
  P.scan = () => page.evaluate(SCAN);
  P.close = () => P.ev(() => { const d = document.getElementById('modal'); if (d.open) d.close(); });
  P.idle = (t = 180000) => page.waitForFunction(() => S.phase !== 'running' && S.phase !== 'stopping' && S.phase !== 'loading', null, { timeout: t });
  P.loadLLM = async () => { await P.view('infer'); await page.setInputFiles('#fileInput', LLM); await page.click('#btnLoad'); await page.waitForFunction(() => S.phase === 'ready', null, { timeout: 180000 }); };
  P.run = async (opt = {}) => { await P.ev(o => startRun(o), opt); await page.waitForTimeout(100); await P.idle(); return P.ev(() => ({ ids: R.outIds.slice(), text: R.text, end: R.end, prompt: R.promptIds.slice(), seed: R.gen.seed })); };
  P.dl = async (click) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); const f = path.join(TMP, P.label + '-' + d.suggestedFilename()); await d.saveAs(f); return { name: d.suggestedFilename(), text: fs.readFileSync(f, 'utf8') }; };
  await page.goto(url.startsWith('file:') ? url : 'file://' + url); await page.waitForFunction(() => typeof X !== 'undefined' && X.persist !== null);
  return P;
}
const reset = async P => { await P.ev(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('nexus.')) localStorage.removeItem(k); }); await P.ev(() => clearIndex()); await P.page.reload(); await P.page.waitForFunction(() => X.persist !== null); };
// texte visible d'une vue, normalisé (version et sélecteur de langue retirés)
const viewText = async (P, v) => { await P.view(v); await P.page.waitForTimeout(120); return P.ev(() => { const c = document.body.cloneNode(true); c.querySelectorAll('#langSel,#langFile,script,style,#devChip,#btnMenu,.box>.fold,.bar>.more').forEach(e => e.remove()); return c.innerText.replace(/\b1\.[123](?!\d)/g, 'V').replace(/\s+/g, ' '); }); };
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && a.length === b.length ? null : '…' + JSON.stringify(a.slice(Math.max(0, i - 40), i + 40)) + ' ≠ …' + JSON.stringify(b.slice(Math.max(0, i - 40), i + 40)); };

(async () => {
  // ================= L-01 français inchangé par rapport à la 1.1 =================
  {
    const A = await open('v11', HTML11), B = await open('v12');
    await reset(A); await reset(B);
    const diffs = [];
    for (const v of VIEWS) { const a = await viewText(A, v), b = await viewText(B, v); const d = firstDiff(a, b); if (d) diffs.push(v + ' : ' + d); }
    for (const [fn, arg] of [['openSettings'], ['openLearn'], ['openContract'], ['openAbout', 'guide'], ['openAbout', 'limits']]) {
      const get = P => P.ev(([f, a]) => { window[f](a); return new Promise(r => setTimeout(() => r((document.getElementById('gLang')?.closest('label')?.remove(), document.getElementById('modalBody')).innerText.replace(/\b1\.[123](?!\d)/g, 'V').replace(/\s+/g, ' ')), 400)); }, [fn, arg]);
      const a = await get(A), b = await get(B); await A.close(); await B.close();
      const d = firstDiff(a, b); if (d) diffs.push(fn + (arg ? '(' + arg + ')' : '') + ' : ' + d);
    }
    const lang = await B.ev(() => ({ lang: I18N.lang, html: document.documentElement.lang, sel: document.getElementById('langSel').value, opts: [...document.getElementById('langSel').options].map(o => o.textContent) }));
    // différences attendues : ligne 1.1 de l'historique et ligne « Langues » des limites
    const unexpected = diffs.filter(d => !/^openAbout\(limits\)/.test(d));
    rec('L-01 (français identique à la 1.1)', unexpected.length === 0 && lang.lang === 'fr' && lang.sel === 'fr' && A.errors.length + B.errors.length === 0 ? 'PASS' : 'FAIL',
      `6 vues au repos + 5 fenêtres comparées texte à texte (version et sélecteur retirés) : ${unexpected.length} différence inattendue${unexpected.length ? ' — ' + unexpected.join(' | ') : ''} ; différence attendue : ${diffs.filter(d => !unexpected.includes(d)).map(d => d.split(' : ')[0]).join(', ') || 'aucune'} (ligne « Langues » ajoutée aux limites) ; langue au démarrage ${lang.lang}, <html lang="${lang.html}">, sélecteur ${lang.opts.join(' / ')} ; erreurs ${A.errors.length + B.errors.length}`);
    await A.browser.close(); await B.browser.close();
  }

  // ================= L-02 fichiers de langue =================
  const P = await open('main'); const page = P.page; await reset(P);
  {
    const fr = JSON.parse(fs.readFileSync(path.join(LANGDIR, 'fr.json'), 'utf8')), en = JSON.parse(fs.readFileSync(path.join(LANGDIR, 'en-GB.json'), 'utf8'));
    const emb = await P.ev(() => ({ fr: NEXUS_LANGS.fr, en: NEXUS_LANGS['en-GB'], cfr: I18N.check(NEXUS_LANGS.fr), cen: I18N.check(NEXUS_LANGS['en-GB']) }));
    const same = JSON.stringify(emb.fr) === JSON.stringify(fr) && JSON.stringify(emb.en) === JSON.stringify(en);
    const kf = Object.keys(fr.strings), ke = Object.keys(en.strings);
    const miss = kf.filter(k => !(k in en.strings)), extra = ke.filter(k => !(k in fr.strings)), empty = ke.filter(k => !String(en.strings[k]).trim());
    const ph = kf.filter(k => fr.strings[k].includes('{}') && !en.strings[k].includes('{}'));
    rec('L-02 (fichiers de langue complets)', same && !miss.length && !extra.length && !empty.length && !ph.length && !emb.cfr.length && !emb.cen.length && fr.reference === 'fr' && en.lang === 'en-GB' ? 'PASS' : 'FAIL',
      `fr.json et en-GB.json identiques aux langues intégrées au HTML : ${same ? 'oui' : 'NON'} ; clés fr ${kf.length}, en-GB ${ke.length} ; manquantes ${miss.length}, inconnues ${extra.length}, vides ${empty.length}, repère {} perdu ${ph.length} ; contrôle I18N.check : fr ${emb.cfr.length} erreur, en-GB ${emb.cen.length} erreur`);
  }

  // ================= L-05 (partie fr) : référence de génération en français =================
  await P.loadLLM();
  const setGen = o => P.ev(o => { Object.assign(gen, o); renderAll(); }, o);
  await setGen({ sample: true, temperature: 1, top_k: 0, top_p: 1, penalty: 1, max: 24, seed: 4242 });
  await page.fill('#prompt', 'Explique la photosynthèse en une phrase.');
  const genFr = await P.run();
  await P.view('tools'); await page.click('#tCall'); await page.waitForTimeout(600);
  const exFr = await P.dl(() => page.click('#tExport')).catch(e => ({ err: e.message }));

  // ================= L-03 bascule, persistance, html lang =================
  const t0 = Date.now(); await page.selectOption('#langSel', 'en-GB'); await page.waitForFunction(() => I18N.lang === 'en-GB'); const swMs = Date.now() - t0;
  const exEn = await P.dl(() => page.click('#tExport')).catch(e => ({ err: e.message }));
  const l3a = await P.ev(() => ({ html: document.documentElement.lang, ls: localStorage.getItem('nexus.lang'), run: document.getElementById('run').textContent, ph: document.getElementById('prompt').placeholder }));
  await page.reload(); await page.waitForFunction(() => typeof I18N !== 'undefined' && X.persist !== null);
  const l3b = await P.ev(() => ({ lang: I18N.lang, html: document.documentElement.lang, sel: document.getElementById('langSel').value, phase: S.phase }));
  await page.screenshot({ path: path.join(SHOTS, '120-en-accueil.png') });
  rec('L-03 (choix, persistance)', l3a.html === 'en-GB' && l3a.ls === 'en-GB' && l3b.lang === 'en-GB' && l3b.sel === 'en-GB' && l3b.html === 'en-GB' ? 'PASS' : 'FAIL',
    `bascule en ${swMs} ms (mesuré côté test) ; <html lang="${l3a.html}">, nexus.lang = ${l3a.ls} ; bouton « ${l3a.run.trim()} », invite « ${l3a.ph} » ; après rechargement : langue ${l3b.lang}, sélecteur ${l3b.sel}`);

  // L-03b : choix aussi possible depuis ⚙ (retour fr puis en-GB par la liste des paramètres)
  await P.ev(() => openSettings()); await page.selectOption('#gLang', 'fr'); await page.waitForFunction(() => I18N.lang === 'fr');
  await page.selectOption('#gLang', 'en-GB'); await page.waitForFunction(() => I18N.lang === 'en-GB');
  const l3c = await P.ev(() => ({ lab: document.getElementById('gLang').closest('label').firstChild.textContent, foot: document.getElementById('langSel').selectedOptions[0].textContent, r: document.getElementById('langSel').getBoundingClientRect().toJSON() }));
  await page.screenshot({ path: path.join(SHOTS, '120b-en-parametres.png') }); await P.close();
  rec('L-03b (choix depuis ⚙ et repère 🌐)', l3c.foot.startsWith('🌐') && l3c.r.left < 300 && l3c.r.bottom <= 768 && /Language/.test(l3c.lab) ? 'PASS' : 'FAIL', `⚙ → « ${l3c.lab} » : fr puis en-GB appliqués aussitôt ; barre du bas « ${l3c.foot} » à x=${Math.round(l3c.r.left)}, y=${Math.round(l3c.r.top)} (1366×768)`);

  // ================= L-04 parcours complet en anglais =================
  const found = new Map(); const note = (where, list) => { for (const [s, w] of list) if (!found.has(s)) found.set(s, where + ' · ' + w); };
  const scanAll = async where => note(where, await P.scan());
  const modal = async (where, fn, ...args) => { try { await P.ev(([f, a]) => window[f](...a), [fn, args]); await page.waitForTimeout(350); await scanAll(where); } catch (e) { found.set('(échec ' + fn + ' : ' + e.message.slice(0, 80) + ')', where); } await P.close(); };
  const steps = [];
  try {
    for (const v of VIEWS) { await P.view(v); await page.waitForTimeout(150); await scanAll('vue ' + v + ' (repos)'); }
    steps.push('6 vues au repos');
    // Inférence : chargement + génération + inspecteurs
    await P.loadLLM(); await scanAll('inférence chargée');
    await setGen({ sample: true, temperature: 1, top_k: 0, top_p: 1, penalty: 1, max: 24, seed: 4242 });
    await page.fill('#prompt', 'Explique la photosynthèse en une phrase.');
    var genEn = await P.run(); await scanAll('inférence après génération');
    await page.screenshot({ path: path.join(SHOTS, '121-en-inference.png') });
    for (const f of ['openTelemetry', 'openEvents', 'openArch', 'openKV', 'openSettings', 'openLearn', 'openContract', 'openDecoder', 'openSelection', 'openContext', 'openTokenizer', 'openWeights', 'openStorage', 'openRamScale', 'openBench']) await modal(f, f);
    for (const id of ['stIn', 'stEmb', 'stBlk', 'stHead']) await modal('openStage ' + id, 'openStage', id);
    for (const t of ['guide', 'data', 'trace', 'limits']) { await modal('openAbout ' + t, 'openAbout', t); }
    await P.ev(() => openAbout('limits')); await page.waitForTimeout(400); await page.screenshot({ path: path.join(SHOTS, '122-en-about-limits.png') }); await P.close();
    steps.push('LLM (pack de test) chargé, génération, 15 inspecteurs, 4 étages, 4 onglets ⓘ');
    // Encodeur
    await P.view('embed'); await P.ev(() => { importTarget = 'minilm'; encActive = 'minilm'; });
    await page.setInputFiles('#fileInput', MINI); await page.click('#eBtnLoad'); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 120000 });
    await scanAll('encodeur chargé');
    await page.click('#eRun').catch(() => {}); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 120000 }); await page.waitForTimeout(500); await scanAll('encodeur après calcul');
    for (const f of ['openEmbVectors', 'openEncArch', 'openEncCard']) await modal(f, f);
    await page.screenshot({ path: path.join(SHOTS, '123-en-encodeur.png') });
    steps.push('MiniLM réel chargé, calcul, 3 inspecteurs');
    // Index + recherche
    await P.view('index'); await page.setInputFiles('#xFileInput', CORPUS); await page.waitForFunction(() => !X.busy && X.docs.length === 3, null, { timeout: 120000 });
    await scanAll('index construit');
    await page.fill('#xQuery', 'How long is the warranty?'); await page.click('#xSearch'); await page.waitForFunction(() => !X.busy, null, { timeout: 60000 }); await page.waitForTimeout(400);
    await scanAll('index après recherche'); await modal('openIdxLog', 'openIdxLog');
    await page.screenshot({ path: path.join(SHOTS, '124-en-index.png') });
    steps.push('index de 3 documents, recherche, journal');
    // RAG
    await P.view('infer'); await P.ev(() => { rag.on = true; Object.assign(rag, { k: 3, min: 0.2, budget: 400 }); renderAll(); });
    await page.fill('#prompt', 'How long is the warranty of the R-17 relay?'); await P.run(); await scanAll('RAG');
    await modal('openRag', 'openRag'); await modal('openCompare', 'openCompare');
    await P.ev(() => { rag.on = false; renderAll(); });
    steps.push('génération avec RAG, sources, comparaison');
    // Outils
    await P.view('tools'); await page.click('#tCall'); await page.waitForTimeout(600); await scanAll('outils après appel');
    await page.screenshot({ path: path.join(SHOTS, '125-en-outils.png') });
    steps.push('appel d\'outil');
    // Circuits
    await P.view('circuits'); await scanAll('circuits');
    const circ = await P.ev(() => BUILTIN_CIRCUITS.map(c => c.id));
    await P.ev(id => { CIR.sel = id; CIR.states = {}; renderAll(); }, circ[0]);
    await page.fill('#cQ', 'What is 12.5 * 4?').catch(() => {});
    await page.click('#cRun'); await page.waitForTimeout(200); await page.waitForFunction(() => !CIR.running, null, { timeout: 180000 }); await page.waitForTimeout(300);
    await scanAll('circuit exécuté');
    for (const n of await P.ev(() => [...document.querySelectorAll('[data-node]')].map(g => g.dataset.node).slice(0, 6))) await modal('openNode ' + n, 'openNode', n);
    await page.click('#cReplay').catch(() => {}); await page.waitForTimeout(1500); await scanAll('relecture du circuit');
    await page.screenshot({ path: path.join(SHOTS, '126-en-circuits.png') });
    steps.push('circuit exécuté, nœuds, relecture');
    // Exercices
    await P.view('exercises');
    const exIds = await P.ev(() => BUILTIN_EX.map(e => e.id));
    for (const id of exIds) { await P.ev(i => { EXS.sel = i; renderAll(); }, id); await page.waitForTimeout(60); await scanAll('exercice ' + id); }
    for (const id of ['m11-appel-outil', 'm08-sens', 'm02-premiere-consigne']) { await P.ev(i => { EXS.sel = i; renderAll(); }, id); await page.click('#exRun'); await page.waitForTimeout(150); await page.waitForFunction(() => !EXS.running, null, { timeout: 300000 }); await scanAll('exercice exécuté ' + id); }
    await page.screenshot({ path: path.join(SHOTS, '127-en-exercices.png') });
    steps.push('17 fiches d\'exercices, 3 exécutés');
  } catch (e) { steps.push('ARRÊT : ' + e.message.split('\n')[0]); }
  const TYPED = ['Explique la photosynthèse en une phrase.'];   // consigne saisie par le test : une donnée, affichée telle quelle (animation)
  const missAll = await P.ev(() => I18N.missing), missTyped = missAll.filter(([s]) => TYPED.includes(s.trim())), miss = missAll.filter(([s]) => s.trim().length > 2 && !TYPED.includes(s.trim()));
  const left = [...found.entries()];
  fs.writeFileSync(path.join(DIR, 'recette120-on-1.3-restes.txt'), left.map(([s, w]) => w + '\t' + s).join('\n') + '\n\n# I18N.missing\n' + miss.map(([s, n]) => n + '\t' + s).join('\n') + '\n');
  const stopped = steps.some(s => s.startsWith('ARRÊT'));
  rec('L-04 (parcours complet en anglais)', !stopped && left.length === 0 && miss.length === 0 ? 'PASS' : 'FAIL',
    `${steps.join(' ; ')} ; textes visibles encore en français hors zones de données : ${left.length}${left.length ? ' — ' + left.slice(0, 8).map(([s, w]) => '« ' + s.slice(0, 70) + ' » (' + w + ')').join(' | ') : ''} ; textes non reconnus par le traducteur (I18N.missing, hors morceaux de 1-2 caractères = tokens et hors consigne saisie par le test, laissée en français comme prévu : ${missAll.length - miss.length}) : ${miss.length}${miss.length ? ' — ' + miss.slice(0, 5).map(([s]) => '« ' + s.slice(0, 70) + ' »').join(' | ') : ''} ; textes examinés : ${await P.ev(() => I18N.count)}`);

  // ================= L-05 données intactes =================
  {
    const sameGen = genEn && JSON.stringify(genEn.ids) === JSON.stringify(genFr.ids) && genEn.text === genFr.text && JSON.stringify(genEn.prompt) === JSON.stringify(genFr.prompt);
    // export : mêmes clés, aucune valeur anglaise de l'interface (comparaison des chaînes non horodatées)
    let expOk = false, expProof = '';
    if (exFr.text && exEn.text) {
      const strs = o => { const out = new Set(); (function w(x) { if (typeof x === 'string') out.add(x); else if (x && typeof x === 'object') for (const k in x) { out.add('#' + k); w(x[k]); } })(o); return out; };
      const a = strs(JSON.parse(exFr.text)), b = strs(JSON.parse(exEn.text));
      const onlyEn = [...b].filter(s => !a.has(s) && !/^\d{4}-\d\d-\d\dT|^[0-9a-f]{16,}$|^\d/.test(s)), onlyFr = [...a].filter(s => !b.has(s) && !/^\d{4}-\d\d-\d\dT|^[0-9a-f]{16,}$|^\d/.test(s));
      const enUI = await P.ev(l => l.filter(s => s !== I18N.tr(s) ? false : Object.values(NEXUS_LANGS['en-GB'].strings).includes(s) && !Object.values(NEXUS_LANGS.fr.strings).includes(s)), [...b]);
      expOk = onlyEn.length === 0 && onlyFr.length === 0 && enUI.length === 0;
      expProof = `export du journal d'outils en fr puis, juste après la bascule, en en-GB : ${a.size} chaînes et clés ; différences hors horodatages : ${onlyFr.length + onlyEn.length} ; chaînes propres à l'export anglais (hors horodatages et nombres) : ${onlyEn.length}${onlyEn.length ? ' ' + JSON.stringify(onlyEn.slice(0, 4)) : ''} ; chaînes de l'interface anglaise dans l'export : ${enUI.length}`;
    } else expProof = 'export indisponible : ' + (exFr.err || exEn.err);
    rec('L-05 (données et exports non traduits)', sameGen && expOk ? 'PASS' : 'FAIL',
      `même consigne, même graine 4242 en fr puis en en-GB : IDs de la consigne ${genFr.prompt.length}/${genEn ? genEn.prompt.length : '?'} identiques ${genEn && JSON.stringify(genEn.prompt) === JSON.stringify(genFr.prompt) ? 'oui' : 'NON'}, ${genFr.ids.length} IDs produits identiques ${sameGen ? 'oui' : 'NON'}, texte identique ${genEn && genEn.text === genFr.text ? 'oui' : 'NON'} ; ${expProof}`);
  }

  // ================= L-06 retour au français =================
  {
    await page.selectOption('#langSel', 'fr'); await page.waitForFunction(() => I18N.lang === 'fr');
    const st = await P.ev(() => ({ ls: localStorage.getItem('nexus.lang'), html: document.documentElement.lang }));
    const left = [];
    for (const v of VIEWS) { await P.view(v); await page.waitForTimeout(100); const t = await P.ev(() => document.querySelector('main') ? document.querySelector('main').innerText : document.body.innerText); for (const w of ['Load', 'Settings', 'Generate', 'Search', 'Exercises', 'Index', 'Run ', 'Tools', 'Encoder', 'none']) if (new RegExp('(^|\\W)' + w + '(\\W|$)').test(t)) left.push(v + ':' + w); }
    // comparaison stricte : page neuve en fr vs page revenue en fr (vues au repos)
    const Q = await open('fr2'); await Q.ev(() => localStorage.removeItem('nexus.lang')); await reset(Q); for (const v of VIEWS) { await Q.view(v); await Q.page.waitForTimeout(80); }
    const R2 = await open('ret'); await R2.ev(() => localStorage.setItem('nexus.lang', 'en-GB')); await R2.page.reload(); await R2.page.waitForFunction(() => X.persist !== null && I18N.lang === 'en-GB');
    for (const v of VIEWS) { await R2.view(v); await R2.page.waitForTimeout(80); }
    await R2.page.selectOption('#langSel', 'fr'); await R2.page.waitForFunction(() => I18N.lang === 'fr');
    await Q.page.waitForTimeout(2000); await R2.page.waitForTimeout(2000);
    const diffs = []; for (const v of VIEWS) { const a = await viewText(Q, v), b = await viewText(R2, v); const d = firstDiff(a, b); if (d) diffs.push(v + ' : ' + d); }
    rec('L-06 (retour au français)', st.ls === null && st.html === 'fr' && diffs.length === 0 ? 'PASS' : 'FAIL',
      `après le parcours anglais : nexus.lang effacé, <html lang="${st.html}"> ; mots anglais repérés dans les vues : ${left.length ? left.join(', ') + ' (à examiner : données ou noms propres possibles)' : 'aucun'} ; page passée par l'anglais puis revenue au français comparée à une page neuve, 6 vues : ${diffs.length} différence${diffs.length ? ' — ' + diffs.join(' | ') : ''}`);
    await Q.browser.close(); await R2.browser.close();
  }

  // ================= L-07 import d'un fichier de langue =================
  {
    const en = JSON.parse(fs.readFileSync(path.join(LANGDIR, 'en-GB.json'), 'utf8'));
    const eo = { ...en, lang: 'eo', name: 'Esperanto (essai)', strings: { ...en.strings } }; eo.strings[Object.keys(eo.strings)[0]] = 'Saluton';
    const fGood = path.join(TMP, 'eo.json'); fs.writeFileSync(fGood, JSON.stringify(eo));
    const bad1 = { ...en, lang: 'xx', strings: { ...en.strings } }; delete bad1.strings[Object.keys(bad1.strings)[3]]; bad1.strings['ui.inconnue'] = 'x';
    const fBad1 = path.join(TMP, 'bad-keys.json'); fs.writeFileSync(fBad1, JSON.stringify(bad1));
    const fBad2 = path.join(TMP, 'bad-json.json'); fs.writeFileSync(fBad2, '{"format": "nexus-lang", ');
    const fBad3 = path.join(TMP, 'bad-format.json'); fs.writeFileSync(fBad3, JSON.stringify({ hello: 1 }));
    const imp = async f => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.selectOption('#langSel', '*')]); await fc.setFiles(f); await page.waitForTimeout(500); return P.ev(() => ({ lang: I18N.lang, hint: document.getElementById('hint').textContent, opts: [...document.getElementById('langSel').options].map(o => o.value), lp: !!localStorage.getItem('nexus.langpack') })); };
    const b1 = await imp(fBad1), b2 = await imp(fBad2), b3 = await imp(fBad3);
    const g = await imp(fGood);
    await page.reload(); await page.waitForFunction(() => X.persist !== null && typeof I18N !== 'undefined');
    const g2 = await P.ev(() => ({ lang: I18N.lang, opts: [...document.getElementById('langSel').options].map(o => o.value) }));
    // effacement par Paramètres → données locales
    const rows = await P.ev(() => LS_KEYS.filter(r => /nexus\.lang/.test(r[0])).map(r => r[0]));
    await P.ev(() => I18N.forget()); const g3 = await P.ev(() => ({ lang: I18N.lang, opts: [...document.getElementById('langSel').options].map(o => o.value), lp: localStorage.getItem('nexus.langpack') }));
    const refused = [b1, b2, b3].every(b => /refusé|refused/i.test(b.hint) && !b.opts.includes('xx'));
    rec('L-07 (import d\'un fichier de langue)', refused && /2 clé|1 clé/.test(b1.hint) && g.lang === 'eo' && g.lp && g2.lang === 'eo' && g2.opts.includes('eo') && rows.length === 2 && g3.lang === 'fr' && !g3.opts.includes('eo') && g3.lp === null ? 'PASS' : 'FAIL',
      `clé manquante + clé inconnue → « ${b1.hint.slice(0, 160)} » ; JSON coupé → « ${b2.hint.slice(0, 90)} » ; autre format → « ${b3.hint.slice(0, 90)} » ; fichier valide « eo » → ${g.lang}, « ${g.hint.slice(0, 80)} », conservé après rechargement : ${g2.lang} (${g2.opts.join(', ')}) ; lignes de ⓘ › Données : ${rows.join(', ')} ; oubli → ${g3.lang}, options ${g3.opts.join(', ')}`);
  }

  // ================= L-08 surcoût de la traduction (observé) =================
  {
    await P.loadLLM(); await setGen({ sample: false, max: 64, seed: 7 }); await page.fill('#prompt', 'Count from one to twenty.');
    const tps = async () => { const r = []; for (let i = 0; i < 3; i++) { await P.run(); r.push(await P.ev(() => { const n = R.outIds.length; const t = R.tLast && R.tFirst ? (R.tLast - R.tFirst) : null; return t ? (n - 1) / t * 1000 : null; })); } return r.filter(x => x).sort((a, b) => a - b)[1] ?? null; };
    await page.selectOption('#langSel', 'fr'); await page.waitForFunction(() => I18N.lang === 'fr'); const fr = await tps();
    await page.selectOption('#langSel', 'en-GB'); await page.waitForFunction(() => I18N.lang === 'en-GB'); const en = await tps();
    rec('L-08 (surcoût en anglais, observé)', 'OBSERVÉ', fr && en ? `débit de décodage médian sur 3 runs de 64 tokens (pack de test, CPU) : fr ${fr.toFixed(1)} tok/s, en-GB ${en.toFixed(1)} tok/s (écart ${((en / fr - 1) * 100).toFixed(1)} %) — mesure indicative, non contractuelle` : 'horodatages R.tFirst/R.tEnd indisponibles : non mesuré');
  }

  // ================= L-UI géométrie en anglais =================
  {
    const issues = [];
    for (const vp of [{ width: 1366, height: 768 }, { width: 1700, height: 950 }, { width: 900, height: 700 }]) {
      await page.setViewportSize(vp);
      for (const v of VIEWS) {
        await P.view(v); await page.waitForTimeout(120);
        const g = await P.ev(() => { const W = innerWidth, o = []; if (document.documentElement.scrollWidth > W + 1) o.push('défilement horizontal ' + document.documentElement.scrollWidth); { const r = document.getElementById('langSel').getBoundingClientRect(); if (r.width < 20 || r.right > W + 1 || r.bottom > innerHeight + 1) o.push('sélecteur de langue hors cadre'); } const h = document.querySelector('header'); if (h) for (const e of h.querySelectorAll('button,select,.brand')) { const r = e.getBoundingClientRect(); if (r.width > 1 && (r.right > W + 1 || r.left < -1)) o.push((e.id || e.className) + ' hors cadre'); } for (const b of document.querySelectorAll('button')) { if (!b.getClientRects().length || b.closest('[hidden]')) continue; if (b.scrollWidth > b.clientWidth + 2 && getComputedStyle(b).overflow === 'hidden') o.push('bouton tronqué « ' + b.textContent.trim().slice(0, 30) + ' »'); } return o; });
        if (g.length) issues.push(vp.width + ' ' + v + ' : ' + g.join(', '));
      }
      await P.view('infer'); await page.screenshot({ path: path.join(SHOTS, `128-en-${vp.width}.png`) });
    }
    const wide = issues.filter(i => !/^900 /.test(i) || /sélecteur/.test(i));
    rec('L-UI (mise en page en anglais)', wide.length === 0 ? 'PASS' : 'FAIL', `6 vues × 1366, 1700 et 900 px : ${issues.length ? issues.join(' | ') : 'aucun débordement, aucun bouton tronqué'}${issues.length && !wide.length ? ' (900 px seulement, comme en 1.1)' : ''} ; captures shots120/128-en-*.png`);
  }

  rec('OFF-01 (hors ligne)', P.net.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales pendant toute la recette : ${P.net.length}${P.net.length ? ' ' + P.net.slice(0, 3).join(', ') : ''}`);
  rec('ERR (erreurs console)', P.errors.length === 0 ? 'PASS' : 'FAIL', `${P.errors.length} erreur${P.errors.length ? ' — ' + P.errors.slice(0, 3).join(' | ') : ''}`);
  await P.browser.close();
  const c = s => results.filter(r => r.status === s).length;
  console.log(`\nRÉSUMÉ recette120 : ${c('PASS')} PASS, ${c('FAIL')} FAIL, ${c('OBSERVÉ')} OBSERVÉ`);
  fs.writeFileSync(path.join(DIR, 'recette120-on-1.3-results.json'), JSON.stringify(results, null, 1));
})().catch(e => { console.error('ÉCHEC SCRIPT', e); process.exit(1); });

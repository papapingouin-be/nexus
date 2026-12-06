// Recette NEXUS 0.71 — contrôles de génération (graine, paramètres figés et visibles, arrêt et reprise).
// Chromium (Playwright), file://, vrai worker, PACK DE TEST LLM à poids aléatoires (texte sans aucun sens).
// Ce qui est vérifié : reproductibilité par graine, tirage observé, reprise exacte (greedy et tirage), arrêt sans sortie tardive.
// Ce qui ne l'est pas : le comportement de SmolLM2 réel (NON EXÉCUTÉ ici).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const DIR = __dirname, HTML = process.argv[2];
const VER = process.env.VER || '0.71';
const SHOTS = path.join(DIR, 'shots071'); fs.mkdirSync(SHOTS, { recursive: true });
const M = p => path.join(DIR, 'modelsdir', p);
// Pack de test à 64 couches (même générateur, NL=64) : environ 13 ms par pas, pour que ■ arrive pendant le calcul.
const ALL = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(M).concat(['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => path.join(DIR, 'testpack_slow', f)));
const results = [];
const rec = (id, status, proof) => { results.push({ id, status, proof }); console.log(`${status.padEnd(12)} ${id} — ${proof}`); };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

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
  const phase = (re, t = 60000) => page.waitForFunction(r => new RegExp(r).test(document.getElementById('phase').textContent), re.source, { timeout: t });
  const geom = async ids => ev(ids => {
    const W = innerWidth, H = innerHeight, out = [];
    for (const id of ids) { const e = document.getElementById(id); if (!e || e.hidden) continue; const r = e.getBoundingClientRect(); if (r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || r.top < -1 || r.width < 2 || r.height < 2) out.push(id + ' hors cadre ' + JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))); }
    const boxes = ['storage', 'ramBox', 'cpuBox', 'inBox', 'outBox'].map(id => [id, document.getElementById(id).getBoundingClientRect()]);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, A] = boxes[i], [b, B] = boxes[j]; if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) out.push('chevauchement ' + a + '/' + b); }
    if (document.documentElement.scrollWidth > W + 1) out.push('défilement horizontal');
    for (const e of document.querySelectorAll('#viewInfer .stg, #viewInfer .cell, #viewInfer .tokbar, .metrics>div')) if (e.offsetParent && e.scrollHeight > e.clientHeight + 2) out.push((e.id || e.className) + ' contenu coupé');
    return out;
  }, ids);
  const UI = ['run', 'stop', 'resume', 'clear', 'ragToggle', 'ragCompare', 'genLine', 'btnTelemetry', 'prompt', 'output', 'hint'];
  // Lance un run et renvoie ses IDs et sa graine
  const run = async (opt = {}) => { await ev(o => startRun(o), opt); await phase(/TERMINÉ|refusée|ERREUR/); return ev(() => ({ ids: R.outIds.slice(), end: R.end, seed: R.gen.seed, gen: R.gen, no: R.no, prompt: R.promptIds.length, text: R.text })); };
  const resume = async () => { await ev(() => resumeRun()); await phase(/TERMINÉ|refusée|ERREUR/); return ev(() => ({ ids: R.outIds.slice(), end: R.end, seed: R.gen.seed, no: R.no, prompt: R.promptIds.length, resume: R.resume && { of: R.resume.of, n0: R.resume.n0, ids: R.resume.ids }, text: R.text, out: document.getElementById('output').textContent, prev: document.querySelector('#output .prev')?.textContent ?? null })); };
  const setGen = g => ev(g => { Object.assign(gen, g); renderAll(); }, g);

  await page.goto('file://' + HTML);
  await page.waitForTimeout(300);
  const s0 = await ev(() => ({ title: document.title, line: document.getElementById('genLine').textContent, resume: document.getElementById('resume').disabled }));
  let g = await geom(UI);
  await page.screenshot({ path: path.join(SHOTS, '60-commandes-repos.png') });
  rec('GEN-NAV', s0.title.includes(VER) && /⚙ tirage · T 0.2 · top-k 50 · top-p 0.9 · pén. 1.1 · max 128 · graine auto/.test(s0.line) && s0.resume && g.length === 0 ? 'PASS' : 'FAIL', `paramètres du prochain run visibles sous la saisie : « ${s0.line} » ; ⏵ Reprendre désactivé au départ ; géométrie ${g.length ? g.join('; ') : 'OK'}`);

  await page.setInputFiles('#fileInput', ALL); await page.click('#btnLoad'); await phase(/PRÊT/, 120000);
  await page.fill('#prompt', 'Explain how a relay works in three simple sentences.');

  // GEN-01 : paramètres figés au lancement
  await setGen({ sample: true, temperature: 1, top_k: 0, top_p: 1, penalty: 1, max: 30, seed: 1234 });
  await ev(() => startRun()); await page.waitForFunction(() => R && R.steps.length >= 2);
  await ev(() => { gen.temperature = 1.7; gen.max = 5; gen.seed = 1; renderAll(); });
  await phase(/TERMINÉ/);
  const r1 = await ev(() => ({ gen: R.gen, n: R.outIds.length, cfg: document.getElementById('selCfg').textContent, meta: document.getElementById('outMeta').textContent, rows: NEXUS_measures().filter(x => x.name === 'Paramètres et graine').map(x => x.v) }));
  await page.screenshot({ path: path.join(SHOTS, '61-graine-run.png') });
  rec('GEN-01 (paramètres figés)', r1.gen.temperature === 1 && r1.gen.max === 30 && r1.gen.seed === 1234 && r1.n > 5 && r1.n <= 30 && /graine 1234/.test(r1.cfg) && /graine 1234/.test(r1.meta) && r1.rows[0] && /graine 1234/.test(r1.rows[0]) ? 'PASS' : 'FAIL', `réglages modifiés pendant le run (T 1.7, max 5, graine 1) sans effet sur le run en cours : ${r1.n} IDs, T ${r1.gen.temperature}, graine ${r1.gen.seed} ; SÉLECTION « ${r1.cfg.split('entropie')[0].trim()} » ; sortie « ${r1.meta} » ; ⌁ Mesures « ${r1.rows[0]} »`);

  // GEN-02 : reproductibilité par graine
  await setGen({ sample: true, temperature: 1, top_k: 0, top_p: 1, penalty: 1, max: 30, seed: 1234 });
  const a1 = await run(), a2 = await run();
  await setGen({ seed: 99 }); const b1 = await run();
  await setGen({ seed: null }); const c1 = await run();
  await setGen({ seed: c1.seed }); const c2 = await run();
  await setGen({ seed: null }); const c3 = await run();
  rec('GEN-02 (reproductibilité)', same(a1.ids, a2.ids) && !same(a1.ids, b1.ids) && same(c1.ids, c2.ids) && c1.seed !== c3.seed && c1.gen.seedAuto ? 'PASS' : 'FAIL', `T=1, sans filtre, 30 IDs : graine 1234 deux fois → IDs identiques (${same(a1.ids, a2.ids)}) [${a1.ids.slice(0, 8).join(' ')} …] ; graine 99 → IDs différents (${!same(a1.ids, b1.ids)}) [${b1.ids.slice(0, 8).join(' ')} …] ; graine auto tirée ${c1.seed}, réutilisée → mêmes IDs (${same(c1.ids, c2.ids)}) ; run auto suivant : autre graine ${c3.seed}`);

  // GEN-03 : tirage observé, cohérent avec l'ID reçu
  const d3 = await ev(() => R.steps.map(s => ({ id: s.id, d: s.sel.draw, kept: s.sel.chosen.kept, pf: s.sel.chosen.pFinal, top: s.sel.top.map(c => [c.id, c.pFinal]) })));
  const ok3 = d3.every(s => s.d && s.d.chosen === s.id && s.d.u >= 0 && s.d.u < 1 && s.kept && s.pf > 0);
  // vérification indépendante sur les pas où le choix tombe dans les 8 premiers candidats : cumul des p après filtres
  let checked = 0, agree = 0;
  for (const s of d3) { let cum = 0, pick = null; for (const [id, p] of s.top) { cum += p; if (s.d.u < cum) { pick = id; break; } } if (pick !== null) { checked++; if (pick === s.id) agree++; } }
  rec('GEN-03 (tirage observé)', ok3 && checked > 0 && agree === checked ? 'PASS' : 'FAIL', `${d3.length} pas : u ∈ [0,1[ exposé à chaque pas, ID choisi par NEXUS = ID reçu par la page, toujours parmi les candidats gardés ; recalcul indépendant du cumul sur ${checked} pas (choix dans le top 8) : ${agree}/${checked} concordants`);

  // GEN-04 : greedy = argmax, déterministe
  await setGen({ sample: false, penalty: 1.1, max: 25 });
  const gA = await run(), gB = await run();
  const r4 = await ev(() => R.steps.every(s => s.sel.chosen.rankAdj === 1 && s.sel.draw.u === null));
  rec('GEN-04 (greedy)', same(gA.ids, gB.ids) && r4 && gA.seed === null ? 'PASS' : 'FAIL', `greedy, pénalité 1.1 : deux runs identiques (${same(gA.ids, gB.ids)}), chaque ID est le 1er après pénalité (${r4}), aucune graine ni u (${gA.seed})`);

  // GEN-05 : arrêt propre
  await setGen({ sample: true, temperature: 1, top_k: 0, top_p: 1, penalty: 1, max: 300, seed: 4242 });
  // ■ déclenché dès que la page a reçu le 6e ID (équivalent d'un clic à cet instant)
  await ev(() => { const o = window.onStep; window.onStep = d => { o(d); if (R.outIds.length === 6 && S.phase === 'running') { window.onStep = o; document.getElementById('stop').click(); } }; startRun(); });
  await phase(/TERMINÉ/, 20000); await setGen({ max: 20 });
  const st1 = await ev(() => ({ n: R.outIds.length, n0: R.nAtStop, lat: R.tStopAck - R.tStopReq, meas: NEXUS_measures().find(x => /Arrêt : demande/.test(x.name))?.v, ack: R.stopAck, end: R.end, ph: S.phase, loaded: !!S.loaded, out: document.getElementById('output').textContent, prompt: document.getElementById('prompt').disabled, res: document.getElementById('resume').disabled, title: document.getElementById('resume').title }));
  await page.waitForTimeout(1500);
  const st2 = await ev(() => ({ n: R.outIds.length, fly: document.querySelectorAll('#anim > *').length }));
  await page.screenshot({ path: path.join(SHOTS, '62-arret-reprise-possible.png') });
  rec('GEN-05 (arrêt propre)', st1.end === 'arrêt' && st1.ph === 'ready' && st1.loaded && st1.n === st2.n && st1.n < 300 && st1.lat >= 0 && st1.meas && !st1.prompt && !st1.res && /Reprendre/.test(st1.out) && st2.fly === 0 ? 'PASS' : 'FAIL', `■ cliqué avec ${st1.n0} IDs reçus par la page : fin « ${st1.end} » à ${st1.n} IDs sur 300 (accusé du worker au pas ${st1.ack}, ${st1.lat.toFixed(0)} ms après le clic ; ⌁ Mesures « ${st1.meas} »), aucun ID ni paquet tardif 1,5 s après (${st2.n} IDs, ${st2.fly} paquet), modèle conservé, saisie réactivée ; ⏵ actif : « ${st1.title} »`);

  // GEN-06 : reprise exacte en greedy (limite)
  await setGen({ sample: false, penalty: 1.1, max: 40 });
  const full = await run();
  await setGen({ max: 15 }); const part = await run();
  await setGen({ max: 25 }); const cont = await resume();
  await page.screenshot({ path: path.join(SHOTS, '63-reprise.png') });
  const joined = part.ids.concat(cont.ids);
  rec('GEN-06 (reprise exacte, greedy)', part.end === 'limite' && same(joined, full.ids) && cont.prompt === part.prompt + 15 && cont.resume.of === part.no && cont.prev === part.text && cont.text.startsWith(part.text) ? 'PASS' : 'FAIL', `run de 40 IDs d'un trait vs 15 (« limite ») puis ⏵ +25 : séquences identiques (${same(joined, full.ids)}) ; prefill de reprise sur ${cont.prompt} IDs = prompt ${part.prompt} + 15 ; texte repris affiché à l'identique puis prolongé (${cont.text.length} caractères)`);

  // GEN-07 : reprise exacte avec tirage et graine
  await setGen({ sample: true, temperature: 1, top_k: 0, top_p: 1, penalty: 1.1, max: 40, seed: 777 });
  const sf = await run();
  await setGen({ max: 15 }); const sp = await run();
  await setGen({ max: 25, seed: null }); const sc = await resume();
  rec('GEN-07 (reprise exacte, tirage)', same(sp.ids.concat(sc.ids), sf.ids) && sc.seed === 777 ? 'PASS' : 'FAIL', `graine 777, T=1, pénalité 1.1 : 40 IDs d'un trait = 15 + ⏵ 25 (${same(sp.ids.concat(sc.ids), sf.ids)}) ; la reprise garde la graine du run repris (${sc.seed}) même si le réglage est revenu sur « auto »`);

  // GEN-08 : reprise après ■ (deux reprises enchaînées)
  await setGen({ max: 150, seed: 31337 });
  const tf = await run();
  await ev(() => { const o = window.onStep; window.onStep = d => { o(d); if (R.outIds.length === 8 && S.phase === 'running') { window.onStep = o; stopRun(); } }; startRun(); }); await phase(/TERMINÉ/, 20000);
  const t1 = await ev(() => ({ ids: R.outIds.slice(), end: R.end }));
  await setGen({ max: 10 }); const t2 = await resume();
  await setGen({ max: Math.max(1, tf.ids.length - t1.ids.length - 10) }); const t3 = await resume();
  const chain = t1.ids.concat(t2.ids, t3.ids);
  rec('GEN-08 (arrêt puis reprises)', t1.end === 'arrêt' && same(chain, tf.ids) && t3.resume.n0 === t1.ids.length + 10 ? 'PASS' : 'FAIL', `■ après ${t1.ids.length} IDs, ⏵ +10, ⏵ +${tf.ids.length - t1.ids.length - 10} : ${chain.length} IDs identiques au run de ${tf.ids.length} d'un trait (fin « ${tf.end} ») (${same(chain, tf.ids)}) ; 2e reprise sur ${t3.resume.n0} IDs déjà produits`);

  // GEN-09 : refus de reprise justifiés
  await setGen({ max: 600 });
  const f1 = await ev(() => ({ dis: document.getElementById('resume').disabled, t: document.getElementById('resume').title }));
  await setGen({ max: 20 });
  await page.click('#btnLoad'); await phase(/DÉCHARGÉ/, 10000); await page.click('#btnLoad'); await phase(/PRÊT/, 120000);
  const f2 = await ev(() => ({ dis: document.getElementById('resume').disabled, t: document.getElementById('resume').title }));
  await ev(() => resumeRun()); const f3 = await ev(() => ({ hint: document.getElementById('hint').textContent, ph: S.phase }));
  rec('GEN-09 (refus de reprise)', f1.dis && /fenêtre/.test(f1.t) && f2.dis && /rechargé/.test(f2.t) && f3.ph === 'ready' ? 'PASS' : 'FAIL', `sortie max 600 : « ${f1.t} » ; après déchargement/rechargement : « ${f2.t} » ; appel forcé : « ${f3.hint} », session prête`);

  // GEN-10 : réglage de la graine dans ⚙ et persistance
  await page.click('#genLine'); await page.waitForSelector('#gS');
  await page.fill('#gS', '2026'); await page.selectOption('#gMode', '1'); await page.click('#gSave');
  await page.reload(); await page.waitForTimeout(300);
  const p10 = await ev(() => ({ seed: gen.seed, line: document.getElementById('genLine').textContent }));
  rec('GEN-10 (réglage de la graine)', p10.seed === 2026 && /graine 2026/.test(p10.line) ? 'PASS' : 'FAIL', `⚙ → graine 2026 → Appliquer → rechargement de la page : « ${p10.line} »`);
  await ev(() => { gen.seed = null; saveGen(); });

  // GEN-UI : géométrie
  await page.setInputFiles('#fileInput', ALL); await page.click('#btnLoad'); await phase(/PRÊT/, 120000);
  await setGen({ max: 12, seed: 5 }); await run();
  for (const [w, h, id] of [[1366, 768, '1366×768'], [1700, 900, '1700×900']]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400);
    g = await geom(UI); await page.screenshot({ path: path.join(SHOTS, '64-ui-' + w + '.png') });
    rec('GEN-UI (' + id + ')', g.length === 0 ? 'PASS' : 'FAIL', g.length ? g.join('; ') : 'barre de commande (⏵) et ligne des paramètres sous la saisie visibles ; aucun débordement, chevauchement ni coupure');
  }
  await page.setViewportSize({ width: 900, height: 900 }); await page.waitForTimeout(400);
  const n9 = await ev(() => document.documentElement.scrollWidth <= innerWidth + 1);
  rec('GEN-UI (900 px)', n9 ? 'PASS' : 'FAIL', 'une colonne, sans défilement horizontal');

  rec('OFF-01*', net.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales émises : ${net.length}`);
  rec('ERR', errors.length === 0 ? 'PASS' : 'FAIL', `erreurs JS/console : ${errors.length}${errors.length ? ' — ' + errors.slice(0, 3).join(' | ') : ''}`);
  fs.writeFileSync(path.join(DIR, 'recette071.json'), JSON.stringify(results, null, 1));
  await browser.close();
})().catch(e => { console.log('ÉCHEC DU SCRIPT', e); process.exit(1); });

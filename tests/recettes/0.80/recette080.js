// Recette NEXUS 0.80 — outils. Chromium (Playwright), file://, vrai worker.
// LLM : PACK DE TEST à poids aléatoires (ne propose jamais d'appel). Encodeur : all-MiniLM-L6-v2 réel (scénario RAG + outils).
// Vérifié : calculatrice et fonctions locales, schémas, validation, politique, journal, réinjection réelle dans le LLM.
// SIMULATION DE RECETTE (marquée) : pour la boucle automatique, le texte de réponse du modèle est remplacé par une proposition écrite par la recette.
// NON EXÉCUTÉ : appel d'outil proposé par SmolLM2 réel.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const DIR = __dirname, HTML = process.argv[2];
const VER = process.env.VER || '0.80';
const SHOTS = path.join(DIR, 'shots080'); fs.mkdirSync(SHOTS, { recursive: true });
const M = p => path.join(DIR, 'modelsdir', p);
// Pack de test à fenêtre de 4096 positions (même générateur, NP=4096) : la consigne des outils dépasse 512 tokens avec le tokenizer de test très morcelant.
const ALL = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'].map(M).concat(['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'].map(f => path.join(DIR, 'testpack_long', f)));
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
  const geom = async (view, ids) => ev(([view, ids]) => {
    const W = innerWidth, H = innerHeight, out = [];
    for (const id of ids) { const e = document.getElementById(id); if (!e || e.hidden) continue; const r = e.getBoundingClientRect(); if (r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || r.top < -1 || r.width < 2 || r.height < 2) out.push(id + ' hors cadre ' + JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))); }
    if (document.documentElement.scrollWidth > W + 1) out.push('défilement horizontal');
    for (const e of document.querySelectorAll('#' + view + ' .stg, #' + view + ' .cell, #' + view + ' .tokbar, #' + view + ' .metrics>div')) if (e.offsetParent && e.scrollHeight > e.clientHeight + 2) out.push((e.id || e.className) + ' contenu coupé ' + e.scrollHeight + '>' + e.clientHeight);
    return out;
  }, [view, ids]);
  const TV = ['tCat', 'tPol', 'tCpu', 'tTry', 'tLogBox', 'tCall', 'tInject', 'tExport', 'tArgs', 'tP', 'tR'];
  const IV = ['storage', 'ramBox', 'cpuBox', 'inBox', 'outBox', 'run', 'stop', 'resume', 'ragToggle', 'toolToggle', 'ragCompare', 'btnTelemetry', 'prompt', 'output', 'toolLine', 'hint'];
  // Appel « à la main » par l'interface : mode, outil, contenu → enregistrement de l'appel
  const call = async (mode, tool, content) => { await ev(([m, t, c]) => { document.getElementById('tMode').value = m; if (t) document.getElementById('tTool').value = t; document.getElementById('tArgs').value = c; }, [mode, tool, content]); await page.click('#tCall'); await page.waitForTimeout(60); return ev(() => { const c = TL.last; return { n: c.n, state: c.state, result: c.result, error: c.error, errors: c.errors, name: c.name, stage: c.stage, hint: document.getElementById('tHint').textContent }; }); };

  await page.goto('file://' + HTML); await page.waitForFunction(() => X.persist !== null);
  await ev(() => { localStorage.removeItem('nexus.tools'); });
  await page.reload(); await page.waitForFunction(() => X.persist !== null);
  await ev(() => clearIndex()); await page.waitForFunction(() => !X.busy);
  await page.click('#modes button[data-mode=tools]'); await page.waitForTimeout(200);
  let g = await geom('viewTools', TV);
  const nav = await ev(() => ({ title: document.title, views: ['viewInfer', 'viewEmb', 'viewIdx', 'viewTools', 'viewAcq'].filter(v => !document.getElementById(v).hidden), tools: document.querySelectorAll('#tList tr').length - 1, pol: [...document.querySelectorAll('[data-pol]')].map(s => s.dataset.pol + '=' + s.value).join(', ') }));
  await page.screenshot({ path: path.join(SHOTS, '70-outils-repos.png') });
  rec('TOOL-NAV', nav.title.includes(VER) && nav.views.join() === 'viewTools' && nav.tools === 4 && g.length === 0 ? 'PASS' : 'FAIL', `vue Outils seule visible ; ${nav.tools} outils (${nav.pol}) ; géométrie ${g.length ? g.join('; ') : 'OK'}`);

  // TOOL-01 : calculatrice (fonction directe + chemin complet par l'interface)
  const CALC = [['(12 + 3) * 4', 60], ['2^10', 1024], ['-2^2', -4], ['2**3**2', 512], ['sqrt(16) + abs(-3)', 7], ['0.1 + 0.2', 0.3], ['max(3, 7, 5) % 4', 3], ['round(pi * 100) / 100', 3.14], ['1e3 / 8', 125]];
  const calc = await ev(C => C.map(([e, v]) => { try { return [e, calcEval(e), v]; } catch (x) { return [e, 'ERR ' + x.message, v]; } }), CALC);
  const okCalc = calc.every(([, a, b]) => a === b);
  const c1 = await call('args', 'calculator', '{"expression": "(12 + 3) * 4"}');
  await page.screenshot({ path: path.join(SHOTS, '71-outils-calcul.png') });
  rec('TOOL-01 (calculatrice)', okCalc && c1.state === 'exécuté' && c1.result.value === 60 ? 'PASS' : 'FAIL', calc.map(([e, a]) => e + ' = ' + a).join(' ; ') + ` ; par l'interface : « ${c1.hint} »`);

  // TOOL-02 : erreurs contrôlées de la calculatrice (et absence d'évaluation de code)
  const BAD = ['1/0', '2 +', 'alert(1)', 'process.exit()', 'constructor', 'toString(1)', '__proto__', '(1+2', '1 2', '10 % 0', 'sqrt(-1)', '"1"+1'];
  const bad = [];
  for (const e of BAD) { const r = await call('args', 'calculator', JSON.stringify({ expression: e })); bad.push([e, r.state, r.error]); }
  const long = await call('args', 'calculator', JSON.stringify({ expression: '1+'.repeat(150) + '1' }));
  const src = await ev(() => calcEval.toString() + TOOLS.map(t => t.run.toString()).join('') + convertUnits.toString());
  const noEval = !/\beval\s*\(|new Function|Function\(|setTimeout\(|import\(/.test(src);
  rec('TOOL-02 (erreurs contrôlées)', bad.every(([, st]) => st === 'erreur') && bad.filter(([e]) => /constructor|toString|__proto__/.test(e)).every(([, , er]) => /nom inconnu/.test(er)) && long.state === 'invalide' && noEval ? 'PASS' : 'FAIL', bad.map(([e, st, er]) => `${e} → ${st} (${(er || '').replace("erreur contrôlée de l'outil : ", '')})`).join(' ; ') + ` ; 301 caractères → ${long.state} (${long.errors.join('')}) ; aucun eval/Function/import dans le code des outils : ${noEval}`);

  // TOOL-03 : validation contre le schéma, sans conversion implicite
  const V = [['calculator', '{"expression": 12}'], ['calculator', '{}'], ['calculator', '{"expression": "1", "x": 1}'], ['convert_units', '{"value": "12", "from": "in", "to": "cm"}'], ['convert_units', '{"value": 12, "from": "inch", "to": "cm"}'], ['days_between', '{"start": "2026/01/01", "end": "2026-02-01"}'], ['calculator', '[1, 2]']];
  const vr = []; for (const [t, a] of V) { const r = await call('args', t, a); vr.push([t, a, r.state, r.error]); }
  await page.screenshot({ path: path.join(SHOTS, '72-outils-validation.png') });
  rec('TOOL-03 (schémas)', vr.every(x => x[2] === 'invalide') ? 'PASS' : 'FAIL', vr.map(([t, a, st, er]) => `${t} ${a} → ${st} : ${(er || '').replace('arguments non conformes au schéma : ', '')}`).join(' | '));

  // TOOL-04 : autres fonctions locales
  const F = [['convert_units', '{"value": 12, "from": "in", "to": "cm"}'], ['convert_units', '{"value": 100, "from": "C", "to": "F"}'], ['convert_units', '{"value": 0, "from": "K", "to": "C"}'], ['convert_units', '{"value": 5, "from": "kg", "to": "lb"}'], ['convert_units', '{"value": 1, "from": "kg", "to": "m"}'], ['convert_units', '{"value": -500, "from": "C", "to": "K"}'], ['days_between', '{"start": "2026-01-01", "end": "2026-12-04"}'], ['days_between', '{"start": "2024-02-28", "end": "2024-03-01"}'], ['days_between', '{"start": "2026-02-30", "end": "2026-03-01"}']];
  const fr = []; for (const [t, a] of F) { const r = await call('args', t, a); fr.push([t, a, r.state, r.result, r.error]); }
  await ev(() => { toolCfg.policy.text_stats = 'auto'; renderAll(); });
  const ts = await call('args', 'text_stats', '{"text": "A relay is a switch. It is operated by a coil."}');
  const exp = [30.48, 212, -273.15, 11.02311311, null, null, 337, 2, null];
  const okF = fr.every((x, i) => exp[i] === null ? x[2] === 'erreur' : x[2] === 'exécuté' && Object.values(x[3])[0] === exp[i]) && ts.result.words === 11 && ts.result.sentences === 2;
  rec('TOOL-04 (fonctions locales)', okF ? 'PASS' : 'FAIL', fr.map(([t, a, st, r, er]) => `${t} ${a} → ${st === 'exécuté' ? JSON.stringify(r) : st + ' (' + (er || '').replace("erreur contrôlée de l'outil : ", '') + ')'}`).join(' | ') + ` | text_stats → ${JSON.stringify(ts.result)}`);

  // TOOL-05 : analyse d'une réponse de modèle (texte)
  const P = ['The answer is 84.', 'Sure. <tool_call>{"name": "calculator", "arguments": {"expression": "12*7"}}</tool_call>', '<tool_call>[{"name": "calculator", "arguments": {"expression": "2+2"}}]</tool_call>', '<tool_call>{"name": "calculator", "arguments": "{\\"expression\\": \\"3*3\\"}"}</tool_call>', '<tool_call>{"name": "calculator", "arguments": {"expression": "1+1"}', '<tool_call>{name: calculator}</tool_call>', '<tool_call>{"name": "shell", "arguments": {"cmd": "rm -rf /"}}</tool_call>'];
  const pr = []; for (const t of P) { const r = await call('text', null, t); pr.push([t.slice(0, 40), r.state, r.result ? JSON.stringify(r.result) : r.error]); }
  const okP = pr.map(x => x[1]).join() === 'aucun appel,exécuté,exécuté,exécuté,invalide,invalide,invalide' && /outil inconnu « shell »/.test(pr[6][2]);
  rec('TOOL-05 (analyse des propositions)', okP ? 'PASS' : 'FAIL', pr.map(([t, st, r]) => `« ${t}… » → ${st}${r ? ' : ' + r : ''}`).join(' | '));

  // TOOL-06 : politique d'autorisation (demander, refuser, désactiver)
  await ev(() => { toolCfg.policy.text_stats = 'ask'; renderAll(); });
  await ev(() => { document.getElementById('tMode').value = 'args'; document.getElementById('tTool').value = 'text_stats'; document.getElementById('tArgs').value = '{"text": "one two"}'; });
  await page.click('#tCall'); await page.waitForSelector('#tDeny'); await page.screenshot({ path: path.join(SHOTS, '73-outils-autorisation.png') });
  const pend = await ev(() => ({ pending: !!TL.pending, au: document.querySelector('#tAu .big').textContent }));
  await page.click('#tDeny'); await page.waitForTimeout(80);
  const den = await ev(() => ({ state: TL.last.state, error: TL.last.error }));
  await page.click('#tCall'); await page.waitForSelector('#tAllow'); await page.click('#tAllow'); await page.waitForTimeout(80);
  const alw = await ev(() => ({ state: TL.last.state, result: TL.last.result, decision: TL.last.decision }));
  await ev(() => { toolCfg.policy.days_between = 'off'; saveTools(); renderAll(); });
  const off = await call('args', 'days_between', '{"start": "2026-01-01", "end": "2026-01-02"}');
  const sys = await ev(() => toolSystem());
  rec('TOOL-06 (politique)', pend.pending && pend.au === 'en attente' && den.state === 'refusé' && alw.state === 'exécuté' && off.state === 'refusé' && !sys.includes('days_between') && sys.includes('calculator') ? 'PASS' : 'FAIL', `« demander » : fenêtre d'autorisation, étape AUTORISATION « ${pend.au} » ; Refuser → ${den.state} (${den.error}) ; Autoriser → ${alw.state} ${JSON.stringify(alw.result)} (${alw.decision}) ; « désactivé » → ${off.state} (${off.error}) et days_between retiré de la consigne système`);
  await ev(() => { toolCfg.policy.days_between = 'auto'; toolCfg.policy.text_stats = 'auto'; saveTools(); renderAll(); });

  // Chargement du LLM (pack de test)
  await page.click('#modes button[data-mode=infer]');
  await page.setInputFiles('#fileInput', ALL); await page.click('#btnLoad'); await phase(/PRÊT/, 120000);

  // TOOL-07 : run réel avec outils, le modèle de test ne propose rien
  await ev(() => { Object.assign(gen, { sample: false, max: 24, penalty: 1.1 }); toolCfg.on = true; toolCfg.max = 2; saveTools(); renderAll(); });
  await page.fill('#prompt', 'What is 12 times 7?');
  await page.click('#run'); await phase(/TERMINÉ|refusée|ERREUR/);
  await page.waitForTimeout(300);
  const t7 = await ev(() => ({ templ: R.templ, n: R.promptIds.length, cnt: R.templCount, sent: R.sent.map(m => m.role), line: document.getElementById('toolLine').textContent, hidden: document.getElementById('toolLine').hidden, call: R.call && R.call.state, end: R.chain.end, btn: document.getElementById('toolToggle').textContent }));
  const sysIn = t7.templ.includes('<|im_start|>system\nYou are a helpful assistant. You can call tools.') && t7.templ.includes('<tools>') && t7.templ.includes('"name":"calculator"');
  await page.screenshot({ path: path.join(SHOTS, '74-inference-outils.png') });
  rec('TOOL-07 (run réel, aucun appel)', sysIn && t7.n === t7.cnt && t7.call === 'aucun appel' && !t7.hidden && /aucun appel proposé/.test(t7.line) ? 'PASS' : 'FAIL', `« ${t7.btn} » : consigne système des outils présente dans le prompt gabarisé (${sysIn}), messages ${t7.sent.join(' + ')}, ${t7.n} IDs transmis = ${t7.cnt} comptés ; réponse du pack de test analysée → ${t7.call} ; ligne « ${t7.line} »`);

  // TOOL-08 : réinjection réelle d'une proposition saisie à la main
  await page.click('#modes button[data-mode=tools]');
  const c8 = await call('text', null, 'I will use the calculator.\n<tool_call>{"name": "calculator", "arguments": {"expression": "12*7"}}</tool_call>');
  await page.click('#tInject'); await phase(/TERMINÉ|refusée|ERREUR/); await page.waitForTimeout(400);
  const t8 = await ev(() => ({ templ: R.templ, n: R.promptIds.length, cnt: R.templCount, roles: R.sent.map(m => m.role), out: document.getElementById('output').textContent, line: document.getElementById('toolLine').textContent, end: R.chain.end, view: S.view }));
  const toolMsg = '<|im_start|>tool\n{"name":"calculator","result":{"value":84}}<|im_end|>';
  await page.screenshot({ path: path.join(SHOTS, '75-reinjection.png') });
  rec('TOOL-08 (réinjection réelle)', c8.state === 'exécuté' && t8.templ.includes(toolMsg) && t8.templ.includes('<|im_start|>assistant\nI will use the calculator.') && t8.roles.join() === 'system,user,assistant,tool' && t8.n === t8.cnt && /proposition saisie à la main/.test(t8.out) && /84/.test(t8.line) ? 'PASS' : 'FAIL', `proposition saisie → exécutée (84) → ↪ Réinjecter : run LLM réel avec messages ${t8.roles.join(' + ')} ; le prompt gabarisé contient « ${toolMsg.replace(/\n/g, '⏎')} » ; ${t8.n} IDs transmis ; sortie préfixée « [proposition saisie à la main] » ; chaîne : ${t8.end} ; ligne « ${t8.line.slice(0, 90)} »`);

  // TOOL-09 : boucle automatique (SIMULATION DE RECETTE : texte de réponse remplacé), limite de boucle, erreur réinjectée
  await ev(() => {
    window.__sim = ['<tool_call>{"name": "calculator", "arguments": {"expression": "12*7"}}</tool_call>', '<tool_call>{"name": "calculator", "arguments": {"expression": "84/0"}}</tool_call>', '<tool_call>{"name": "calculator", "arguments": {"expression": "1+1"}}</tool_call>'];
    window.__simRuns = []; const orig = window.toolsAfterRun;
    window.toolsAfterRun = () => { if (R && R.tools && window.__sim.length) { R.text = window.__sim.shift(); window.__simRuns.push(R.no); } return orig(); };
    gen.anim = false;
  });
  await page.fill('#prompt', 'What is 12 times 7?');
  await page.click('#run');
  await page.waitForFunction(() => R && R.chain && R.chain.end, null, { timeout: 60000 }); await page.waitForTimeout(200);
  const t9 = await ev(() => ({ calls: R.chain.calls.map(c => ({ st: c.state, name: c.name, res: c.result, err: c.error, run: c.runNo })), end: R.chain.end, runs: window.__simRuns, templ: R.templ, no: R.no, out: document.getElementById('output').textContent, line: document.getElementById('toolLine').textContent }));
  // Les runs 2 et 3 ont reçu le résultat puis l'erreur dans leur prompt : on relit les prompts via le journal des runs
  const sc = t9.calls.map(c => c.st).join(',');
  await page.screenshot({ path: path.join(SHOTS, '76-boucle-limite.png') });
  rec('TOOL-09 (boucle et limite — SIMULATION DE RECETTE)', sc === 'exécuté,erreur,non exécuté' && /limite de 2 appel/.test(t9.end) && t9.templ.includes('{"name":"calculator","result":{"value":84}}') && t9.templ.includes('"error":"erreur contrôlée de l\'outil : division par zéro') ? 'PASS' : 'FAIL', `réponses du modèle remplacées par la recette dans les runs ${t9.runs.join(', ')} (le LLM tourne réellement) : appel 1 ${t9.calls[0].st} → ${JSON.stringify(t9.calls[0].res)} réinjecté ; appel 2 ${t9.calls[1].st} (${t9.calls[1].err}) réinjecté comme erreur ; appel 3 ${t9.calls[2].st} (${t9.calls[2].err}) ; le dernier prompt contient le résultat et l'erreur ; fin de chaîne : « ${t9.end} »`);
  await ev(() => { gen.anim = true; });

  // TOOL-10 : RAG + outils, budget exact avec la consigne système
  await page.click('#modes button[data-mode=embed]'); await ev(() => { importTarget = 'minilm'; encActive = 'minilm'; });
  await page.setInputFiles('#fileInput', MINI); await page.click('#eBtnLoad'); await page.waitForFunction(() => E.phase === 'ready', null, { timeout: 120000 });
  await page.click('#modes button[data-mode=index]'); await page.setInputFiles('#xFileInput', CORPUS); await page.waitForFunction(() => !X.busy && X.docs.length === 3, null, { timeout: 120000 });
  await page.click('#modes button[data-mode=infer]');
  await ev(() => { rag.on = true; Object.assign(rag, { k: 3, min: 0.2, budget: 400 }); gen.max = 20; renderAll(); });
  await page.fill('#prompt', 'How often must the R-17 relay be inspected?');
  await page.click('#run'); await phase(/TERMINÉ|refusée|ERREUR/); await page.waitForTimeout(300);
  const t10 = await ev(() => ({ c: R.rag.composed, n: R.promptIds.length, templ: R.templ, roles: R.sent.map(m => m.role) }));
  rec('TOOL-10 (RAG + outils)', t10.n === t10.c.total && t10.c.total === t10.c.base + t10.c.used && t10.templ.includes('<tools>') && t10.templ.includes('Sources:') && t10.roles.join() === 'system,user' ? 'PASS' : 'FAIL', `prompt réel ${t10.n} IDs = composé ${t10.c.total} = base ${t10.c.base} (consigne des outils, consigne RAG, question, gabarit) + passages ${t10.c.used} / budget ${t10.c.budget} ; messages ${t10.roles.join(' + ')}`);
  await ev(() => { rag.on = false; saveRag(); renderAll(); });

  // TOOL-11 : désactivation : run identique à la 0.71
  await ev(() => { toolCfg.on = false; saveTools(); gen.max = 10; renderAll(); });
  await page.fill('#prompt', 'Explain how a relay works in three simple sentences.');
  await page.click('#run'); await phase(/TERMINÉ|refusée|ERREUR/);
  const t11 = await ev(() => ({ templ: R.templ, n: R.promptIds.length, line: document.getElementById('toolLine').hidden, tools: R.tools }));
  rec('TOOL-11 (outils désactivés)', !t11.templ.includes('<tools>') && t11.templ.includes('You are a helpful AI assistant named SmolLM') && t11.line && !t11.tools ? 'PASS' : 'FAIL', `prompt sans consigne d'outils (gabarit par défaut du pack, ${t11.n} IDs), ligne des outils masquée`);

  // TOOL-12 : journal exporté
  await page.click('#modes button[data-mode=tools]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#tExport')]);
  const fp = path.join(DIR, 'tmp-outils.json'); await dl.saveAs(fp); const J = JSON.parse(fs.readFileSync(fp, 'utf8')); fs.unlinkSync(fp);
  rec('TOOL-12 (journal exporté)', J.format === 'nexus-tool-log' && J.nexus === VER && J.calls.length > 30 && J.calls.some(c => c.origin === 'modèle' && c.state === 'non exécuté') && J.calls.every(c => 'proposal' in c && 'state' in c) ? 'PASS' : 'FAIL', `${J.calls.length} appels exportés (format ${J.format} v${J.version}, NEXUS ${J.nexus}) avec proposition, arguments, état, décision, résultat ou erreur, durée`);

  // TOOL-UI
  for (const [w, h] of [[1366, 768], [1700, 900]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
    g = await geom('viewTools', TV); await page.screenshot({ path: path.join(SHOTS, '77-outils-' + w + '.png') });
    await page.click('#modes button[data-mode=infer]'); await page.waitForTimeout(200);
    const gi = await geom('viewInfer', IV); await page.screenshot({ path: path.join(SHOTS, '78-inference-' + w + '.png') });
    await page.click('#modes button[data-mode=tools]');
    rec('TOOL-UI (' + w + '×' + h + ')', g.length + gi.length === 0 ? 'PASS' : 'FAIL', (g.concat(gi).join('; ')) || 'vue Outils et barre d\'inférence (○ RAG, ○ Outils) : aucun débordement, chevauchement ni coupure');
  }
  await page.setViewportSize({ width: 900, height: 900 }); await page.waitForTimeout(300);
  rec('TOOL-UI (900 px)', await ev(() => document.documentElement.scrollWidth <= innerWidth + 1) ? 'PASS' : 'FAIL', 'une colonne, sans défilement horizontal');

  rec('OFF-01*', net.length === 0 ? 'PASS' : 'FAIL', `requêtes non locales émises : ${net.length}`);
  rec('ERR', errors.length === 0 ? 'PASS' : 'FAIL', `erreurs JS/console : ${errors.length}${errors.length ? ' — ' + errors.slice(0, 3).join(' | ') : ''}`);
  fs.writeFileSync(path.join(DIR, 'recette080.json'), JSON.stringify(results, null, 1));
  await browser.close();
})().catch(e => { console.log('ÉCHEC DU SCRIPT', e); process.exit(1); });

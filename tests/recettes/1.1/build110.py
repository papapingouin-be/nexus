"""nexus-v1.1.html = nexus-v1.0.html + vue Exercices + calcul GPU (WebGPU) avec repli CPU et banc CPU/GPU.
Moteurs inchangés en CPU ; en GPU, seul le backend demandé à ONNX Runtime Web change (même fichier JSEP).
Usage : build110.py nexus-v1.0.html nexus-v1.1.html [SHA256_DE_LA_1.0] [OCTETS_DE_LA_1.0]"""
import sys, os
SRC, OUT = sys.argv[1], sys.argv[2]
SHA10 = sys.argv[3] if len(sys.argv) > 3 else '4609448a9d72e1d480b6818880dd7f324bdc0b3cc3b7378249115ec75db31ad8'
SIZE10 = sys.argv[4] if len(sys.argv) > 4 else '376 703'
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
src = lambda n: open(os.path.join(D, n), encoding='utf-8').read()
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:140]); s = s.replace(old, new)

# ---------- version ----------
for a, b in [('<title>NEXUS · 1.0</title>', '<title>NEXUS · 1.1</title>'), ('/* NEXUS 1.0 — feuille de style unique', '/* NEXUS 1.1 — feuille de style unique'),
             ('letter-spacing:1px;color:var(--dim)">1.0</small>', 'letter-spacing:1px;color:var(--dim)">1.1</small>'), ('<span>LOCAL · NEXUS 1.0</span>', '<span>LOCAL · NEXUS 1.1</span>'),
             ('   NEXUS 1.0 — laboratoire pédagogique local', '   NEXUS 1.1 — laboratoire pédagogique local'), ("const VERSION = '1.0';", "const VERSION = '1.1';"),
             ('<span>Transformers.js 3.8.1 · ONNX Runtime Web (WASM)</span>', '<span>Transformers.js 3.8.1 · ONNX Runtime Web (WASM ou WebGPU)</span>')]: rep(a, b)

# ---------- vue Exercices ----------
rep('<button data-mode="circuits">Circuits</button>', '<button data-mode="circuits">Circuits</button><button data-mode="exercises">Exercices</button>')
rep('<input hidden id="cFileInput" type="file" accept=".json,application/json">', '<input hidden id="cFileInput" type="file" accept=".json,application/json">\n' + src('ex.html'))
rep("  $('btnSettings').disabled = isBusy(); $('btnArch').disabled = !S.loaded;\n}", "  $('btnSettings').disabled = isBusy(); $('btnArch').disabled = !S.loaded;\n  const eb = $('engineBadge'); if (eb) { const g = S.loaded && S.device?.used === 'webgpu'; eb.textContent = g ? '◆ GPU · WebGPU' : S.loaded ? '▦ CPU · WASM' : 'MOTEUR RÉEL · local'; eb.classList.toggle('gpu', !!g); eb.title = g ? 'Calcul du LLM sur GPU (WebGPU)' : 'Moteur d\\'exécution : CPU (WASM) ou GPU (WebGPU) au chargement'; }\n}")
rep('\n@media (max-width:999px){\n', '\n' + src('v110.css') + '@media (max-width:999px){\n')
rep("$('viewTools').hidden = v !== 'tools'; $('viewCir').hidden = v !== 'circuits';", "$('viewTools').hidden = v !== 'tools'; $('viewCir').hidden = v !== 'circuits'; $('viewEx').hidden = v !== 'exercises';")
rep('function renderAll() { renderRag(); renderHeader(); renderStorage(); renderRam(); renderCpu(); renderTokens(); renderMetrics(); renderControls(); if (S.view === \'acquire\') renderAcq(); renderEmb(); renderIdx(); renderTools(); renderCir(); }',
    'function renderAll() { renderRag(); renderHeader(); renderStorage(); renderRam(); renderCpu(); renderTokens(); renderMetrics(); renderControls(); if (S.view === \'acquire\') renderAcq(); renderEmb(); renderIdx(); renderTools(); renderCir(); renderEx(); renderDev(); }')
# les modes restent bloqués pendant un exercice ou un banc
rep("b.disabled = isBusy() || dl.busy || encBusy() || X.busy || CIR.running; });", "b.disabled = isBusy() || dl.busy || encBusy() || X.busy || CIR.running || EXS.running || GB.running; });")
rep("function switchView(v) {\n  if (isBusy() || dl.busy || encBusy() || X.busy || CIR.running) return;", "function switchView(v) {\n  if (isBusy() || dl.busy || encBusy() || X.busy || CIR.running || ((EXS.running || GB.running) && v !== 'exercises')) return;")
# un run d'exercice n'utilise pas l'historique de conversation et ne le modifie pas
rep("let messages = opt.messages || (gen.history && !useRag && !useTools ?", "let messages = opt.messages || (gen.history && !useRag && !useTools && !opt.exercise ?")
rep("R.circuit = !!opt.circuit; R.onEnd = opt.onEnd || null;", "R.circuit = !!opt.circuit; R.exercise = !!opt.exercise; R.onEnd = opt.onEnd || null;")
rep("if (gen.history && !R.rag && !R.tools) { S.history =", "if (gen.history && !R.rag && !R.tools && !R.exercise) { S.history =")
# sortie en direct dans la vue Exercices
rep("  renderStep(d); renderRam(); renderMetrics();\n}", "  renderStep(d); renderRam(); renderMetrics(); exLive();\n}")
# tokenizer à la demande (requêtes numérotées)
rep("send('tokens', {text: d.text, ids,", "send('tokens', {req: d.req ?? null, text: d.text, ids,")
rep("case 'tokens': showTryTokens(d); break;", "case 'tokens': if (d.req != null && tokPending.has(d.req)) { tokPending.get(d.req).res(d); tokPending.delete(d.req); } else showTryTokens(d); break;")
rep("} catch (e) { stopper = null; cur = null; send('error', {text: e.stack || String(e), during: d.type}); }", "} catch (e) { stopper = null; cur = null; send('error', {text: e.stack || String(e), during: d.type, req: d.req ?? null}); }")
rep("case 'error': if (d.during === 'tokenize' && S.loaded) {", "case 'error': if (d.during === 'tokenize' && d.req != null && tokPending.has(d.req)) { tokPending.get(d.req).rej(Error(d.text.split('\\n')[0])); tokPending.delete(d.req); } else if (d.during === 'tokenize' && S.loaded) {")

# ---------- GPU : worker ----------
rep("""        g = await lib.pipeline('text-generation', d.repo.replace('https://huggingface.co/', ''), {device: 'wasm', dtype: 'q4', progress_callback: p => send('progress', {file: p.file, status: p.status})});""",
"""        /* 1.1 : backend demandé (WASM ou WebGPU). En WebGPU, on lit l'adaptateur réel ; en cas d'absence ou d'échec
           de création de la session, repli explicite sur WASM, signalé à la page (jamais silencieux). */
        let device = d.device === 'webgpu' ? 'webgpu' : 'wasm', fallback = null, adapter = null;
        if (device === 'webgpu') {
          try {
            if (!self.navigator?.gpu) throw Error('API WebGPU absente dans le worker');
            /* 1.1.1 : requestAdapter peut renvoyer null sans options alors que la page voit WebGPU (cas Android observé) :
               on essaie plusieurs options et on rapporte la réponse exacte de chaque essai. */
            const tries = [undefined, {powerPreference: 'high-performance'}, {powerPreference: 'low-power'}];
            let a = null; const why = [];
            for (const o of tries) {
              const r = await Promise.race([navigator.gpu.requestAdapter(o).catch(e => 'exception : ' + ((e && e.message) || e)), new Promise(res => setTimeout(() => res('délai'), 4000))]);
              if (r && typeof r === 'object') { a = r; break; }
              why.push((o ? JSON.stringify(o) : 'sans option') + ' → ' + (r === 'délai' ? 'pas de réponse en 4 s' : typeof r === 'string' ? r : 'null'));
            }
            if (!a) throw Error('requestAdapter (worker) : ' + why.join(' ; '));
            const i = a.info || {};
            adapter = {vendor: i.vendor || '', architecture: i.architecture || '', description: i.description || '', fallback: !!(a.isFallbackAdapter ?? i.isFallbackAdapter), f16: a.features.has('shader-f16'), maxBuffer: a.limits?.maxBufferSize ?? null};
          } catch (e) { fallback = e.message; device = 'wasm'; send('log', {text: 'Worker : WebGPU indisponible (' + e.message + ') → repli sur WASM'}); }
        }
        if (device === 'webgpu') lib.env.backends.onnx.logLevel = 'error';   // avertissements d'attribution de nœuds : journal seulement
        const mkPipe = dev => lib.pipeline('text-generation', d.repo.replace('https://huggingface.co/', ''), {device: dev, dtype: 'q4', ...(dev === 'webgpu' ? {session_options: {logSeverityLevel: 3}} : {}), progress_callback: p => send('progress', {file: p.file, status: p.status})});
        try { g = await mkPipe(device); }
        catch (e) {
          if (device !== 'webgpu') throw e;
          fallback = 'création de la session WebGPU impossible : ' + String(e.message || e).split('\\n')[0]; device = 'wasm';
          send('log', {text: 'Worker : ' + fallback + ' → repli sur WASM'});
          g = await mkPipe('wasm');
        }
        devInfo = {requested: d.device === 'webgpu' ? 'webgpu' : 'wasm', used: device, fallback, adapter};""")
rep("  const observed = new Set(); const NativeMemory = WebAssembly.Memory;\n", "  const observed = new Set(); const NativeMemory = WebAssembly.Memory; let devInfo = null;\n", 2)
# la ligne ci-dessus existe dans les deux workers : le second n'utilise pas devInfo, sans effet.
rep("""          for (const k in out) if (k.startsWith('present')) { const t = out[k]; try { kvBytes += t.data.byteLength; if (inWasm === null) inWasm = [...observed].some(m => m.buffer === t.data.buffer); } catch {} if (k.endsWith('.key')) layers++; shape = t.dims; dtype = t.type; }
          if (cur) cur.pass = {phase, n, past, ms, e0, e1, logits: out.logits?.dims, kv: layers ? {bytes: kvBytes, layers, shape, dtype, inWasm} : null};""",
"""          let loc = 'cpu';
          for (const k in out) if (k.startsWith('present')) { const t = out[k];
            /* 1.1 : en WebGPU, les tenseurs present.* restent sur le GPU (gpu-buffer) : on ne les relit pas (copie coûteuse) ;
               la taille vient alors des dimensions × taille du type (EST côté page). */
            if (t.location && t.location !== 'cpu' && t.location !== 'cpu-pinned') { loc = 'gpu'; kvBytes += t.dims.reduce((x, y) => x * y, 1) * (({float32: 4, float16: 2, int8: 1, uint8: 1})[t.type] || 4); }
            else { try { kvBytes += t.data.byteLength; if (inWasm === null) inWasm = [...observed].some(m => m.buffer === t.data.buffer); } catch {} }
            if (k.endsWith('.key')) layers++; shape = t.dims; dtype = t.type; }
          if (cur) cur.pass = {phase, n, past, ms, e0, e1, logits: out.logits?.dims, kv: layers ? {bytes: kvBytes, layers, shape, dtype, inWasm, loc} : null};""")
rep("send('ready', {io, raw, vocabTok,", "send('ready', {device: devInfo, io, raw, vocabTok,")

# ---------- GPU : page ----------
rep("worker.postMessage({type: 'load', repo: p.repo, files:", "S.reqDevice = devSelDevice();\n    worker.postMessage({type: 'load', device: S.reqDevice, repo: p.repo, files:")
rep("S.loaded = null; S.arch = null; S.limit = null;", "S.loaded = null; S.device = null; S.arch = null; S.limit = null;")
rep("clearTimeout(loadDeadline); S.sessionNo++; S.loaded = p.id;", "clearTimeout(loadDeadline); S.sessionNo++; S.loaded = p.id; S.device = d.device || {requested: 'wasm', used: 'wasm', fallback: null, adapter: null};")
rep("      setPhase('ready', 'PRÊT'); log('Session prête en ' + fmt(S.loadMs / 1000) + ' s');\n      hint('Session prête (' + fmt(S.loadMs / 1000, 1) + ' s). Écrire une demande puis ▶.');",
    "      setPhase('ready', 'PRÊT'); log('Session prête en ' + fmt(S.loadMs / 1000) + ' s · ' + devName(S.device.used) + (S.device.fallback ? ' (repli : ' + S.device.fallback + ')' : ''));\n      hint(S.device.fallback ? 'GPU demandé mais indisponible : calcul sur CPU (' + S.device.fallback + ').' : 'Session prête (' + fmt(S.loadMs / 1000, 1) + ' s, ' + devName(S.device.used) + '). Écrire une demande puis ▶.', S.device.fallback ? 'warn' : '');")
rep("""  add('Session', 'Backend', S.loaded ? 'ONNX Runtime WASM · CPU · 1 thread' : null, 'obs', 'configuration envoyée au runtime (numThreads = 1)');""",
"""  add('Session', 'Backend', S.loaded ? (S.device?.used === 'webgpu' ? 'ONNX Runtime WebGPU · GPU' : 'ONNX Runtime WASM · CPU · 1 thread') : null, 'obs', S.device?.used === 'webgpu' ? 'session créée avec device « webgpu » (opérations non prises en charge par WebGPU : exécutées sur CPU par ONNX Runtime)' : 'configuration envoyée au runtime (numThreads = 1)');
  add('Session', 'Backend demandé', S.loaded ? devName(S.device?.requested) + (S.device?.fallback ? ' → repli : ' + S.device.fallback : '') : null, 'obs', 'choix de l\\'utilisateur au chargement, repli signalé par le worker');
  add('Session', 'Adaptateur WebGPU', S.loaded && S.device?.adapter ? adapterText(S.device.adapter) + (S.device.adapter.f16 ? ' · shader-f16' : '') : null, 'obs', 'GPUAdapter.info lu dans le worker' + (S.device?.adapter?.fallback ? ' : adaptateur LOGICIEL, sans valeur pour juger un vrai GPU' : ''));
  add('Session', 'Mémoire du GPU', null, 'nd', 'aucune API de mesure de la mémoire GPU dans le navigateur');""")
rep("""  add('Données identifiées', 'Cache K/V observé', r && r.kv ? fmt(r.kv.bytes, 0) + ' o' : null, 'obs',""",
    """  add('Données identifiées', r && r.kv && r.kv.loc === 'gpu' ? 'Cache K/V (sur le GPU)' : 'Cache K/V observé', r && r.kv ? fmt(r.kv.bytes, 0) + ' o' : null, r && r.kv && r.kv.loc === 'gpu' ? 'est' : 'obs', r && r.kv && r.kv.loc === 'gpu' ? 'tenseurs present.* restés dans la mémoire du GPU : dimensions observées × taille du type, non relus' :""")
rep("""    $('vKV').innerHTML = bytes(R.kv.bytes) + ' ' + T.obs;""", """    $('vKV').innerHTML = bytes(R.kv.bytes) + ' ' + (R.kv.loc === 'gpu' ? T.est + ' <small>GPU</small>' : T.obs);""")
rep("""' · vocab ' + fmt(a.vocab, 0) : 'Aucun modèle en RAM') + ' · GPU non utilisé';""", """' · vocab ' + fmt(a.vocab, 0) : 'Aucun modèle en RAM') + (S.device?.used === 'webgpu' ? ' · calcul sur GPU : ' + adapterText(S.device.adapter) : S.device?.fallback ? ' · GPU demandé, repli CPU' : ' · GPU non utilisé');
  const gpuOn = S.device?.used === 'webgpu';
  $('cpuTtl').textContent = gpuOn ? '◆ GPU · ONNX Runtime WebGPU' : S.device?.fallback ? '▦ CPU · GPU demandé, repli (voir ⌁ Mesures)' : '▦ CPU · ONNX Runtime WASM · 1 thread';
  $('cpuBox').classList.toggle('gpu', gpuOn);""")
rep('<span class="ttl">▦ CPU · ONNX Runtime WASM · 1 thread</span>', '<span class="ttl" id="cpuTtl">▦ CPU · ONNX Runtime WASM · 1 thread</span>')
rep('<div class="actions"><button id="btnLoad" disabled>Charger</button><button id="btnManage">Gérer</button></div>',
    '<div class="actions"><button id="btnLoad" disabled>Charger</button><button id="btnManage">Gérer</button><select id="devSel" aria-label="Backend de calcul"><option value="wasm">CPU</option><option value="webgpu">GPU</option></select></div>')
rep('<button id="btnEvents" title="Journal des événements réels et relecture d\'un pas">◷ Événements</button>',
    '<button id="btnBench" title="CPU ou GPU : banc de mesure sur cette machine">⚖ GPU</button>\n  <button id="btnEvents" title="Journal des événements réels et relecture d\'un pas">◷ Événements</button>')
rep("""  return {nexus: VERSION, runtime: 'Transformers.js 3.8.1 · ONNX Runtime Web WASM · 1 thread', llm: p ?""",
    """  return {nexus: VERSION, runtime: 'Transformers.js 3.8.1 · ONNX Runtime Web ' + (S.device?.used === 'webgpu' ? 'WebGPU' : 'WASM · 1 thread'), device: S.device || null, llm: p ?""")

# ---------- À propos (1.0) mis à jour ----------
rep("  ['0.90', '359 960', 'd6b5a5dbed6635543c7fbcd6cbf33ed6503bbe84f51d858a2d0e72baa42a1a47', 'circuits orchestrés, trace, relecture'],\n];",
    "  ['0.90', '359 960', 'd6b5a5dbed6635543c7fbcd6cbf33ed6503bbe84f51d858a2d0e72baa42a1a47', 'circuits orchestrés, trace, relecture'],\n  ['1.0', '" + SIZE10 + "', '" + SHA10 + "', 'recette globale, guide, données, traçabilité'],\n];")
rep("  ['nexus.circuit', 'Circuit sélectionné', () => { CIR.sel = 'rag'; }],\n];",
    "  ['nexus.circuit', 'Circuit sélectionné', () => { CIR.sel = 'rag'; }],\n  ['nexus.device', 'Backend de calcul préféré (CPU ou GPU)', () => { devPref = 'wasm'; }],\n  ['nexus.exercises', 'Exercices personnels (créés ou importés)', () => { EXS.user = []; if (!allEx().some(e => e.id === EXS.sel)) EXS.sel = BUILTIN_EX[0].id; }],\n  ['nexus.exprogress', 'Exercices : progression, prédictions, réponses, derniers résultats', () => { EXS.prog = {}; EXS.out = {}; }],\n  ['nexus.exercise', 'Exercice sélectionné', () => { EXS.sel = BUILTIN_EX[0].id; }],\n];")
rep("""    S_('7. Circuits', ['Vue Circuits : choisir « RAG » ou « LLM + outils », vérifier, ▶.', 'Suivre les transferts typés, puis ↻ Rejouer la trace (aucun calcul). Exporter la trace.'], 'circuits');""",
    """    S_('7. Circuits', ['Vue Circuits : choisir « RAG » ou « LLM + outils », vérifier, ▶.', 'Suivre les transferts typés, puis ↻ Rejouer la trace (aucun calcul). Exporter la trace.'], 'circuits') +
    S_('8. Exercices', ['Vue Exercices : choisir un exercice (rangés par module du cours), lire l\\'objectif et la consigne.', 'Écrire sa consigne et sa prédiction, ▶ Lancer : le vrai moteur tourne avec les réglages imposés.', 'Comparer critère par critère au résultat attendu (MÉCANISME, MODÈLE ou MESURE). Exporter ses résultats.'], 'exercises') +
    S_('9. CPU ou GPU', ['Vue Inférence, STOCKAGE : choisir CPU ou GPU avant Charger. Sans WebGPU, NEXUS repasse sur CPU et le dit.', '⚖ GPU : banc de mesure (chauffe + 3 runs par backend), valeurs observées sur cette machine uniquement.'], 'infer');""")
rep("""r('WebGPU', yes(e.webgpu) + (e.webgpu ? ' · ' + esc(e.gpuAdapter || '') : '') + ' — non utilisé par NEXUS')""",
    """r('WebGPU', yes(e.webgpu) + (e.webgpu ? ' · ' + esc(e.gpuAdapter || '') : '') + ' — ' + (S.device?.used === 'webgpu' ? 'utilisé par le LLM : ' + esc(adapterText(S.device.adapter)) : 'non utilisé par la session en cours'))""")
rep("""'</table>' +
    '<h4>Navigateur et matériel</h4>'""", """r('Calcul du LLM', S.loaded ? devName(S.device?.used) + (S.device?.fallback ? ' (GPU demandé, repli : ' + esc(S.device.fallback) + ')' : '') : 'non chargé', '') + '</table>' +
    '<h4>Navigateur et matériel</h4>'""")
rep("NEXUS <b>' + VERSION + '</b> · Transformers.js 3.8.1 · ONNX Runtime Web (WASM, CPU, 1 thread).", "NEXUS <b>' + VERSION + '</b> · Transformers.js 3.8.1 · ONNX Runtime Web (WASM, CPU, 1 thread ; ou WebGPU pour le LLM).")
rep("""  ['Calcul', 'CPU uniquement, ONNX Runtime WASM, 1 thread. En file:// la page n\\'est pas isolée (cross-origin), donc pas de threads WASM. WebGPU n\\'est ni testé ni utilisé (jalon V0.4x non réalisé).'],""",
    """  ['Calcul', 'CPU par défaut (ONNX Runtime WASM, 1 thread : en file:// la page n\\'est pas isolée, donc pas de threads WASM). GPU (WebGPU) au choix pour le LLM seulement, avec repli CPU signalé. WebGPU testé uniquement sur un adaptateur logiciel (SwiftShader) avec un pack de test : aucun gain de vitesse n\\'est établi, à mesurer sur votre machine (⚖ GPU). L\\'encodeur reste sur CPU.'],
  ['Exercices', 'Les résultats attendus de type MODÈLE n\\'ont pas été vérifiés avec SmolLM2 réel. Les critères ne jugent pas le sens d\\'une réponse : seulement des faits observés (IDs, fin, tokens, sources, mesures).'],""")
rep("""  ['Mémoire', 'La mémoire WASM est observée ; le cache K/V est estimé (tenseurs JS du worker, hors mémoire WASM) ; activations et buffers internes : non exposés (N.D.).'],""",
    """  ['Mémoire', 'La mémoire WASM est observée ; le cache K/V est estimé (tenseurs JS du worker, hors mémoire WASM ; sur GPU, calculé depuis les dimensions) ; mémoire du GPU, activations et buffers internes : non exposés (N.D.).'],""")
rep("function renderAbout() {", "function renderAbout() {\n  if (typeof GB !== 'undefined' && GB.running) return;", 1)

# ---------- modules et liaisons ----------
rep("""/* =====================================================================
   LIAISONS
   ===================================================================== */""", src('v110.js') + """
/* =====================================================================
   LIAISONS
   ===================================================================== */
$('exRun').onclick = exRun; $('exStop').onclick = exStop; $('exInfer').onclick = () => switchView('infer');
$('exFromRun').onclick = exFromRun; $('exExport').onclick = exExport; $('exImport').onclick = () => $('exFileInput').click();
$('exFileInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) exImportFile(f); };
$('exDelete').onclick = () => { const ex = curEx(); if (BUILTIN_EX.includes(ex) || EXS.running) return; EXS.user = EXS.user.filter(u => u.id !== ex.id); delete EXS.prog[ex.id]; EXS.sel = BUILTIN_EX[0].id; saveExUser(); saveExProg(); exHint('Exercice personnel supprimé.'); renderAll(); };
$('exResults').onclick = () => download('nexus-' + VERSION + '-resultats-exercices.json', exResultsSheet());
$('exLearn').onclick = () => popup('Exercices', exLearn());
$('devSel').onclick = e => e.stopPropagation();
$('devSel').onchange = e => { e.stopPropagation(); if (S.loaded) return; devPref = $('devSel').value; saveDev(); hint('Prochain chargement : ' + devName(devPref) + (devPref === 'webgpu' ? ' (repli automatique sur CPU si WebGPU est indisponible).' : '.')); renderAll(); };
$('btnBench').onclick = openBench;""")
rep("$('btnAbout').onclick = () => openAbout();", "$('btnAbout').onclick = () => openAbout();\nrenderAll();")
open(OUT, 'w', encoding='utf-8').write(s); print('ok', len(s.encode('utf-8')))

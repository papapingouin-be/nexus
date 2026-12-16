/* =====================================================================
   RENDU
   ===================================================================== */
function hint(text, cls = '') { const h = $('hint'); h.textContent = text; h.className = cls; h.title = text; }
function showOutput(text, tail = '') {
  const o = $('output'); o.textContent = '';
  const cp = R && R.chainPrefix;
  if (!text && !tail && !cp) { o.innerHTML = '<span class="note">' + (S.loaded ? 'La réponse s\'affichera ici, fragment par fragment, à partir des IDs réellement choisis.' : 'Aucune session : choisir un dossier puis charger un modèle depuis STOCKAGE.') + '</span>'; return; }
  if (cp) { const p = document.createElement('span'); p.className = 'prev chainp'; p.title = 'Échanges précédents de cette question (réponses du modèle et appels d\'outils)'; p.textContent = cp; o.append(p); }
  if (R && R.resume && text && R.resume.text0 && text.startsWith(R.resume.text0)) { const p = document.createElement('span'); p.className = 'prev'; p.title = 'Texte produit par le run n°' + R.resume.of + ' (avant la reprise)'; p.textContent = R.resume.text0; o.append(p, text.slice(R.resume.text0.length)); }
  else o.append(text);
  if (tail) { const s = document.createElement('span'); s.className = 'end'; s.textContent = tail; o.append(s); }
  o.scrollTop = o.scrollHeight;
}
function renderAll() { mediaRenderInfo(); renderAssembler(); renderHistory(); const hb = $('harnessToggle'); if (hb) hb.textContent = 'Harnais · ' + (harnessOn() ? 'ON' : 'OFF'); const cb = $('constrainToggle'); if (cb) cb.textContent = 'Contrainte · ' + (constrainOn() ? 'ON' : 'OFF'); const cmpb = $('compareHarness'); if (cmpb) cmpb.disabled = isBusy(); renderRag(); renderCockpit(); renderSituation(); renderDocTools(); renderDocs(); renderHeader(); renderStorage(); renderRam(); renderCpu(); renderTokens(); renderMetrics(); renderControls(); if (S.view === 'acquire') renderAcq(); renderEmb(); renderIdx(); renderTools(); renderCir(); renderEx(); renderDev(); renderVecLab(); renderSqlLab(); if (window.NXAteliers) renderAteliers(); if (typeof svgDraw === 'function') svgDraw(); }   // 4.74 : zone SVG découpée visible dès le choix du mode
function renderHeader() {
  document.querySelectorAll('#modes button').forEach(b => { b.classList.toggle('on', b.dataset.mode === S.view); b.disabled = isBusy() || dl.busy || encBusy() || X.busy || CIR.running || EXS.running || GB.running; });
  $('btnSettings').disabled = isBusy(); $('btnArch').disabled = !S.loaded;
  if (typeof renderAltRow === 'function') renderAltRow();   // 4.106 : choix du moteur LLM
  if (typeof window.llmRenderSummary === 'function') window.llmRenderSummary();   // 4.109 : résumé de la configuration du LLM
  if (window.NX6) navRender();   // 6.0 : étapes du parcours et résumé de la configuration active
  if (window.NX6) mmRender();   // 6.0 : Modèles et moteurs
  const eb = $('engineBadge'); if (eb) { const g = S.loaded && S.device?.used === 'webgpu'; eb.textContent = g ? '◆ GPU · WebGPU' : S.loaded ? '▦ CPU · WASM' : 'MOTEUR RÉEL · local'; eb.classList.toggle('gpu', !!g); eb.title = g ? 'Calcul du LLM sur GPU (WebGPU)' : 'Moteur d\'exécution : CPU (WASM) ou GPU (WebGPU) au chargement'; }
}
function renderStorage() {
  $('folderName').textContent = dest ? dest.name : totalBytes() ? 'Fichiers importés' : 'Aucun dossier';
  $('diskMeta').textContent = bytes(totalBytes()) + ' connus';
  const p = packById(activeId);
  const b = $('btnLoad');
  if (S.loaded) { b.textContent = 'Décharger'; b.disabled = isBusy(); }
  else { b.textContent = 'Charger'; b.disabled = isBusy() || !p || (!isAltPack(p) && (!isComplete(p) || !runtimeReady())) || dl.busy; b.title = p && !isAltPack(p) && missingFor(p).length ? 'Manquant : ' + missingFor(p).join(', ') : 'Charger ' + (p?.name || ''); }
  $('transferStatus').textContent = S.phase === 'loading' ? 'stockage → RAM' : S.loaded ? 'session prête' : 'hors session';
  if (typeof renderDossierBtn === 'function') renderDossierBtn();   // 4.110
}
const dtypeBytes = t => ({float32: 4, float16: 2, int8: 1, uint8: 1, bfloat16: 2})[t] || 4;
function onRam(d) {
  S.wasm = d.wasm; S.wasmN = d.n; S.wHeap = d.heap;
  if (R && d.tag === 'run-start') { R.mem.open = true; R.mem.start = d.wasm; R.mem.peak = d.wasm; }
  if (R && R.mem.open) {
    R.mem.samples.push({t: w2p(d.t) - R.t0, wasm: d.wasm, kv: R.kv ? R.kv.bytes : 0, tag: d.tag});
    if (d.wasm != null) R.mem.peak = Math.max(R.mem.peak ?? 0, d.wasm);
    if (d.tag === 'run-end') { R.mem.end = d.wasm; R.mem.open = false; }
  }
  renderRam();
}
const stats = a => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), q = p => b[Math.min(b.length - 1, Math.floor(p * (b.length - 1) + 0.5))]; return {n: b.length, min: b[0], med: q(0.5), p90: q(0.9), max: b.at(-1), mean: a.reduce((x, y) => x + y, 0) / a.length}; };
/* Décomposition du délai au premier token, sur une horloge commune (performance.timeOrigin) :
   ▶ → gabarit reçu → début du passage prefill (worker) → fin du passage → 1er ID reçu par la page. */
function ttftParts(r = R) {
  if (!r || r.tFirst == null || !r.prefill || r.prefill.e0 == null || r.tTpl == null) return null;
  const b0 = w2p(r.prefill.e0), b1 = w2p(r.prefill.e1);
  return {total: r.tFirst - r.t0, parts: [
    ['Envoi de la demande au worker', r.tRecv - r.t0, 'clic ▶ (page) → réception par le worker', '#4f6f86'],
    ['Gabarit et tokenisation', r.tTpl - r.tRecv, 'worker : réception → IDs du prompt prêts', 'var(--amber)'],
    ['Préparation des tenseurs', b0 - r.tTpl, 'worker : IDs prêts → début de forward() (bibliothèque)', '#6d8aa0'],
    ['Passage prefill (calcul)', b1 - b0, 'worker : durée de forward()', 'var(--purple)'],
    ['Sélection, décodage, envoi', r.tFirst - b1, 'fin de forward() (worker) → 1er ID reçu par la page', 'var(--green)']]};
}
function runSummary(r = R) {
  if (!r) return null;
  const dec = r.steps.filter(s => s.pass && s.pass.phase === 'decode').map(s => s.pass.ms);
  const n = r.outIds.length;
  return {no: r.no, model: r.model, prompt: r.promptIds.length, n, end: r.end || '—', ttft: r.tFirst != null ? r.tFirst - r.t0 : null,
    pre: r.prefill ? r.prefill.n / (r.prefill.ms / 1000) : null, preMs: r.prefill ? r.prefill.ms : null,
    dec: n > 1 && r.tLast > r.tFirst ? (n - 1) / ((r.tLast - r.tFirst) / 1000) : null, fwd: stats(dec), itl: stats(r.itl),
    kvPeak: r.kvPeak || null, wasmStart: r.mem.start, wasmPeak: r.mem.peak, wasmEnd: r.mem.end, dur: r.tEnd != null ? r.tEnd - r.t0 : null,
    gen: r.gen ? genText(r.gen) : '—', seed: r.gen?.seed ?? null, resumeOf: r.resume?.of ?? null, ids: r.outIds.slice(0, 2048)};
}
function archiveRun() { if (!R || R.archived) return; R.archived = true; S.runs.push(runSummary(R)); if (S.runs.length > 12) S.runs.shift(); }
/* Registre des mesures : chaque valeur affichée avec sa nature, sa source et son horloge. Reconstruit à la demande depuis l'état courant
   (rien n'est conservé d'un run à l'autre en dehors de l'historique résumé). */
function measures() {
  const rows = [], a = S.arch, r = R, now = performance.now();
  const add = (grp, name, v, nat, src, clock = '—') => rows.push({grp, name, v: v == null || v === '' ? '—' : String(v), nat: v == null || v === '' ? 'nd' : nat, src, clock});
  const ms = x => x == null ? null : fmt(x, 1) + ' ms';
  add('Session', 'Modèle en RAM', S.loaded ? packById(S.loaded).name : null, 'obs', 'pack chargé par l\'utilisateur');
  add('Session', 'Chargement (Charger → prêt)', S.loadMs != null ? fmt(S.loadMs / 1000, 2) + ' s' : null, 'obs', 'clic Charger → message « ready »', 'page');
  add('Session', 'Backend', S.loaded ? (S.device?.used === 'webgpu' ? 'ONNX Runtime WebGPU · GPU' : 'ONNX Runtime WASM · CPU · ' + thrText()) : null, 'obs', S.device?.used === 'webgpu' ? 'session créée avec device « webgpu » (opérations non prises en charge par WebGPU : exécutées sur CPU par ONNX Runtime)' : 'numThreads demandé = ' + (S.device?.threads?.requested ?? 1) + ', lu après création de la session = ' + (S.device?.threads?.used ?? 1) + ' (crossOriginIsolated = ' + !!S.device?.threads?.coi + ')');
  add('Session', 'Backend demandé', S.loaded ? devName(S.device?.requested) + (S.device?.fallback ? ' → repli : ' + S.device.fallback : '') : null, 'obs', 'choix de l\'utilisateur au chargement, repli signalé par le worker');
  add('Session', 'Adaptateur WebGPU', S.loaded && S.device?.adapter ? adapterText(S.device.adapter) + (S.device.adapter.f16 ? ' · shader-f16' : '') : null, 'obs', 'GPUAdapter.info lu dans le worker' + (S.device?.adapter?.fallback ? ' : adaptateur LOGICIEL, sans valeur pour juger un vrai GPU' : ''));
  add('Session', 'Mémoire du GPU', null, 'nd', 'aucune API de mesure de la mémoire GPU dans le navigateur');
  add('Session', 'Paramètres', S.loaded && S.params ? fmt(S.params.total, 0) : null, 'est', 'formule sur config.json (architecture de type Llama)');
  add('Mémoire allouée', 'Capacité WASM du worker (actuelle)', S.wasm != null ? fmt(S.wasm, 0) + ' o' : null, 'obs', 'WebAssembly.Memory.buffer.byteLength, ' + (S.wasmN ?? 0) + ' mémoire(s)', 'worker');
  add('Mémoire allouée', 'Capacité WASM à la fin du chargement', S.wasmLoad != null ? fmt(S.wasmLoad, 0) + ' o' : null, 'obs', 'idem, au message « ready »', 'worker');
  add('Mémoire allouée', 'Heap JS de la page', S.heap != null ? fmt(S.heap, 0) + ' o' : null, 'obs', 'performance.memory.usedJSHeapSize (Chromium, non standard, page seule)', 'page');
  add('Mémoire allouée', 'Heap JS du worker', S.wHeap != null ? fmt(S.wHeap, 0) + ' o' : null, 'obs', S.wHeap != null ? 'performance.memory dans le worker' : 'performance.memory absent dans le worker', 'worker');
  add('Mémoire allouée', 'Mesure détaillée par contexte', null, 'nd', 'measureUserAgentSpecificMemory exige crossOriginIsolated' + (S.caps ? ' (= ' + S.caps.coi + ')' : ''));
  add('Mémoire allouée', 'RAM physique du système', null, 'nd', 'inaccessible depuis une page web');
  add('Données identifiées', 'Poids (fichiers ONNX)', S.loaded ? fmt(weightBytes(), 0) + ' o' : null, 'obs', 'File.size sur disque, pas la représentation en RAM');
  add('Données identifiées', r && r.kv && r.kv.loc === 'gpu' ? 'Cache K/V (sur le GPU)' : 'Cache K/V observé', r && r.kv ? fmt(r.kv.bytes, 0) + ' o' : null, r && r.kv && r.kv.loc === 'gpu' ? 'est' : 'obs', r && r.kv && r.kv.loc === 'gpu' ? 'tenseurs present.* restés dans la mémoire du GPU : dimensions observées × taille du type, non relus' : 'somme des tenseurs present.* du dernier passage' + (r && r.kv && r.kv.inWasm != null ? (r.kv.inWasm ? ', situés dans la mémoire WASM' : ', tableaux JS hors mémoire WASM') : ''), 'worker');
  add('Données identifiées', 'Cache K/V estimé', r && r.kvPositions ? fmt(kvEstimate(r.kvPositions, dtypeBytes(r.kv?.dtype)), 0) + ' o' : null, 'est', '2 × B × L × Hkv × D × T × S, config.json, T = positions en cache');
  add('Données identifiées', 'Pic K/V du run', r && r.kvPeak ? fmt(r.kvPeak, 0) + ' o' : null, 'obs', 'maximum des tenseurs present.* observés pendant le run', 'worker');
  add('Données identifiées', 'IDs du contexte', r ? fmt(memParts().ids, 0) + ' o' : null, 'est', 'nombre d\'IDs × 8 octets (int64)');
  add('Données identifiées', 'Activations, buffers', null, 'nd', 'non exposés par ONNX Runtime Web');
  if (r) {
    const sm = runSummary(r), tp = ttftParts(r);
    add('Run n°' + r.no, 'IDs du prompt (gabarit inclus)', r.promptIds.length || null, 'obs', 'tenseur input_ids du premier passage', 'worker');
    add('Run n°' + r.no, 'IDs générés', r.outIds.length, 'obs', 'IDs reçus par la page' + (r.resume ? ' (reprise du run n°' + r.resume.of + ', ' + r.resume.n0 + ' IDs déjà produits)' : ''));
    if (r.tStopReq != null) add('Run n°' + r.no, 'Arrêt : demande → accusé du worker', r.tStopAck != null ? ms(r.tStopAck - r.tStopReq) + ' · ' + r.nAtStop + ' → ' + r.outIds.length + ' IDs' : null, 'obs', 'clic ■ (page) → message stopAck (horloge du worker alignée) ; IDs reçus au clic puis au total', 'page + worker');
    if (r.gen) add('Run n°' + r.no, 'Paramètres et graine', genText(r.gen) + (r.gen.seedAuto ? ' (graine tirée pour ce run)' : ''), 'obs', 'valeurs figées au lancement et envoyées au worker');
    add('Run n°' + r.no, 'Délai au 1er ID (TTFT)', sm.ttft != null ? ms(sm.ttft) : null, 'obs', 'clic ▶ → 1er ID reçu', 'page');
    if (tp) for (const [n, v, src] of tp.parts) add('Run n°' + r.no, '· ' + n, ms(v), 'obs', src, 'page + worker (timeOrigin)');
    add('Run n°' + r.no, 'Passage prefill', sm.preMs != null ? ms(sm.preMs) + ' · ' + r.prefill.n + ' positions' : null, 'obs', 'forward() mesuré dans le worker', 'worker');
    add('Run n°' + r.no, 'Débit prefill', sm.pre != null ? fmt(sm.pre, 0) + ' pos/s' : null, 'obs', 'positions / durée du passage prefill', 'worker');
    add('Run n°' + r.no, 'Passage decode (médiane)', sm.fwd ? ms(sm.fwd.med) + ' · ' + sm.fwd.n + ' passages' : null, 'obs', 'forward() mesuré dans le worker', 'worker');
    add('Run n°' + r.no, 'Intervalle entre IDs (médiane)', sm.itl ? ms(sm.itl.med) : null, 'obs', 'écart entre deux IDs reçus par la page', 'page');
    add('Run n°' + r.no, 'Débit decode moyen', sm.dec != null ? fmt(sm.dec, 2) + ' tok/s' : null, 'obs', '(n − 1) / (dernier ID − premier ID)', 'page');
    add('Run n°' + r.no, 'Débit glissant 8 s (dernier)', r.rate.length ? fmt(r.rate.at(-1), 2) + ' tok/s' : null, 'obs', 'IDs reçus dans les 8 dernières secondes', 'page');
    add('Run n°' + r.no, 'Capacité WASM début → max relevé → fin', r.mem.start != null ? bytes(r.mem.start) + ' → ' + bytes(r.mem.peak) + ' → ' + (r.mem.end != null ? bytes(r.mem.end) : 'en cours') : null, 'obs', 'relevés du worker : début, chaque ID, chaque seconde, fin', 'worker');
    add('Run n°' + r.no, 'Durée du run', sm.dur != null ? ms(sm.dur) : null, 'obs', 'clic ▶ → fin', 'page');
  }
  add('Encodeur', 'Encodeur en RAM', E.loaded ? E.info.name + ' · ' + E.info.weight : null, 'obs', 'session encodeur indépendante (autre worker)');
  add('Encodeur', 'Chargement (Charger → prêt)', E.loadMs != null && E.loaded ? fmt(E.loadMs / 1000, 2) + ' s' : null, 'obs', 'clic Charger → message « ready » du worker encodeur', 'page');
  add('Encodeur', 'Capacité WASM du worker encodeur', E.wasm != null ? fmt(E.wasm, 0) + ' o' : null, 'obs', 'WebAssembly.Memory.buffer.byteLength du worker encodeur (distincte de celle du LLM)', 'worker');
  add('Encodeur', 'Paramètres de l\'encodeur', E.info?.params ? fmt(E.info.params.total, 0) : null, 'est', 'formule BERT sur config.json, sans pooler');
  if (E.last) { const r0 = E.last.res[E.sel]; add('Encodeur', 'Dernier encodage', E.last.res.length + ' texte(s) · ' + fmt(E.last.ms, 1) + ' ms', 'obs', 'clic ▶ Encoder → dernier vecteur reçu', 'page'); add('Encodeur', 'Passage du texte sélectionné', fmt(r0.ms.fwd, 2) + ' ms · ' + r0.T + ' tokens', 'obs', 'durée de model(…) dans le worker encodeur', 'worker'); }
  for (const x of specLoadedList().filter(x => x.key)) {   // 4.57 : mémoire des modèles spécialisés (MMS-TTS, Whisper, Florence-2)
    add(x.name, 'Capacité WASM du worker ' + x.name, x.wasm != null ? fmt(x.wasm, 0) + ' o' : null, 'obs', 'WebAssembly.Memory.buffer.byteLength du worker ' + x.name + ' (distincte de celle du LLM)', 'worker');
    add(x.name, 'Mémoire WASM ajoutée au chargement', x.delta != null ? fmt(x.delta, 0) + ' o' : null, 'obs', 'delta avant/après le chargement ; inclut le runtime et des copies temporaires', 'worker');
    add(x.name, 'Poids en RAM', x.est ? '≈ ' + fmt(x.est, 0) + ' o' : null, 'est', 'taille des fichiers .onnx chargés en fp32 (4 o/paramètre)');
  }
  add('Index', 'Documents / passages', X.persist === null ? null : X.docs.length + ' / ' + X.chunks.length, 'obs', 'index en mémoire de la page, copie de IndexedDB');
  add('Index', 'Persistance', X.persist === null ? null : X.persist ? 'IndexedDB' : 'indisponible', X.persist ? 'obs' : 'nd', X.persist ? 'base « nexus-index » de l\'origine de la page' : (X.err || ''));
  add('Index', 'Usage / quota de l\'origine', X.estimate ? bytes(X.estimate.usage) + ' / ' + bytes(X.estimate.quota) : null, 'obs', 'navigator.storage.estimate() : tout le stockage de l\'origine, pas seulement l\'index');
  if (r && r.rag && !r.rag.pending) {
    if (r.rag.lexical) add('RAG n°' + r.no, 'Requête TF-IDF', r.rag.qT + ' termes distincts', 'obs', 'Calcul local sans encodeur', 'page');
    else add('RAG n°' + r.no, 'Encodage de la requête', fmt(r.rag.embMs, 1) + ' ms · ' + r.rag.qT + ' tokens encodeur', 'obs', 'encEmbed (worker encodeur) mesuré par la page', 'page');
    add('RAG n°' + r.no, 'Recherche', fmt(r.rag.searchMs, 2) + ' ms · ' + r.rag.n + ' passages', 'obs', 'produits scalaires dans la page (force brute)', 'page');
    if (r.rag.composed) { add('RAG n°' + r.no, 'Passages injectés', r.rag.composed.inc.length + ' / ' + r.rag.cand.length + ' candidats', 'obs', 'composition dans le worker LLM'); add('RAG n°' + r.no, 'Tokens de passages / budget', r.rag.composed.used + ' / ' + r.rag.composed.budget, r.rag.composed.est ? 'est' : 'obs', r.rag.composed.est ? 'estimation du moteur alternatif' : 'différence de longueur du prompt gabarisé avec et sans passages (tokenizer du LLM)', 'worker'); }
  }
  if (r && r.tools) {
    add('Outils n°' + r.no, 'Consigne des outils', r.toolSys ? r.toolSys.length + ' caractères (' + enabledTools().length + ' outils)' : null, 'obs', 'message système ajouté au prompt (compté dans les IDs du prompt)');
    if (r.call) add('Outils n°' + r.no, 'Proposition analysée', callText(r.call) + ' · ' + r.call.state, 'obs', 'balise <tool_call> dans la réponse, JSON, schéma, politique');
    if (r.call && r.call.ms != null) add('Outils n°' + r.no, 'Exécution de l\'outil', fmt(r.call.ms, 3) + ' ms', 'obs', 'fonction locale mesurée par la page', 'page');
    if (r.chain) add('Outils n°' + r.no, 'Appels dans la chaîne', r.chain.calls.filter(c => c.state !== 'aucun appel').length + ' / ' + toolCfg.max + ' max', 'obs', 'limite de boucle par question');
  }
  if (CIR.last) {
    const L = CIR.last.ctx;
    add('Circuit', 'Dernière exécution', '« ' + CIR.last.circuit.name + ' » · ' + (L.result ? 'réponse obtenue' : L.stop || '—'), 'obs', 'moteur de circuits (page)');
    add('Circuit', 'Étapes / appels LLM / tokens générés', L.steps + ' / ' + L.llm + ' / ' + L.tokens, 'obs', 'compteurs bornés par les limites du circuit (' + L.lim.maxSteps + ' / ' + L.lim.maxLLM + ' / ' + L.lim.maxTokens + ')');
    add('Circuit', 'Durée totale', L.ms != null ? fmt(L.ms, 0) + ' ms' : null, 'obs', 'clic ▶ Exécuter → fin', 'page');
  }
  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');
  return rows;
}
window.NEXUS_measures = measures;
function kvEstimate(T, bytesPerEl) {
  const a = S.arch; if (!a || !(a.layers > 0 && a.kvHeads > 0 && a.headDim > 0 && T > 0)) return null;
  return 2 * 1 * a.layers * a.kvHeads * a.headDim * T * bytesPerEl;
}
function weightBytes() { const p = packById(S.loaded); if (!p) return 0; return p.urls.filter(([n]) => n.endsWith('.onnx')).reduce((s, [n]) => s + (fileOf(p, n)?.size || 0), 0); }
function memParts() {
  const w = S.loaded ? weightBytes() : 0;
  const kv = R && R.kv ? R.kv.bytes : 0;
  const ctxN = R ? R.promptIds.length + R.outIds.length : 0;
  const ids = S.loaded ? ctxN * 8 : 0;
  return {w, kv, ids, ctxN};
}
function renderRam() {
  S.heap = performance.memory?.usedJSHeapSize ?? null;
  const m = memParts();
  $('ramMeta').innerHTML = 'Alloué · WASM du worker : <b style="color:#e8f6fb">' + (S.wasm == null ? '—' : bytes(S.wasm)) + '</b> ' + (S.wasm == null ? T.nd : T.obs) + (E.wasm != null ? ' · encodeur (autre worker) : ' + bytes(E.wasm) : '') + ' · Système : inconnu ' + T.nd;
  const sp = specLoadedList(), cell = document.getElementById('cellSpec'), rc = document.getElementById('ramCells');   // 4.56 : cellule visible seulement si chargé
  if (cell && rc) { cell.style.display = sp.length ? '' : 'none'; rc.classList.toggle('spec', sp.length > 0); $('vSpec').textContent = sp.length ? 'chargé' : ''; $('nSpec').textContent = sp.map(x => x.name + ' · ' + x.backend + ' · ' + specSizeText(x)).join(' / '); }
  const ramNote = document.querySelector('#ramBox .memnote'); if (ramNote) ramNote.textContent = 'taille non représentée, non mesurée' + specRamNote();   // 4.55 : modèles spécialisés, backend réel, sur une ligne visible
  $('heapCap').textContent = 'Heap JS de la page (Chromium, non standard) : ' + (S.heap == null ? 'indisponible' : bytes(S.heap));
  const vals = [[m.w, 'var(--purple)', 'Poids (fichier ONNX)'], [m.kv, 'repeating-linear-gradient(90deg,var(--kv) 0 2px,#1a5560 2px 4px)', 'Cache K/V (observé)'], [m.ids, 'var(--amber)', 'IDs du contexte (int64)']];
  /* 4.58 : poids estimés des modèles spécialisés (fichiers .onnx fp32, autre worker) dessinés à la même échelle, en hachures (EST). */
  const spEst = sp.filter(x => x.est > 0), spNoEst = sp.filter(x => !(x.est > 0)), estBytes = spEst.reduce((s, x) => s + x.est, 0);
  const known = vals.reduce((s, v) => s + v[0], 0) + estBytes;
  /* 4.72 : échelle commune = la mémoire totale déclarée (navigator.deviceMemory), pour que les estimations gardent une proportion réelle. */
  const memTot = (navigator.deviceMemory || 0) * 1024 ** 3;
  const scale = Math.max(known, S.wasm || 0, memTot);
  /* 4.56 : marqueur des modèles spécialisés chargés sans estimation possible, juste après le Poids. Largeur fixe, taille non mesurée. */
  const spMark = spNoEst.length ? '<i class="spmark" style="width:6px;flex:none;background:#8fd0ff" title="' + esc(spNoEst.map(x => x.name + ' (' + x.backend + ') · ' + specSizeText(x)).join(', ') + ' · marqueur, pas une échelle') + '"></i>' : '';
  $('scaleEmpty').hidden = scale > 0 || sp.length > 0;
  /* la place du marqueur (6 px) est réservée dans la barre : sans cela, un Poids à 100 % le repousse hors de la barre */
  const wFor = v => spMark ? 'calc((100% - 6px) * ' + (v / (scale || 1)) + ')' : (100 * v / (scale || 1)) + '%';
  const estSeg = estBytes ? '<i class="spest" style="width:' + wFor(estBytes) + ';background:repeating-linear-gradient(135deg,#8fd0ff 0 3px,#24465a 3px 6px)" title="' + esc(spEst.map(x => x.name + ' · poids en RAM ≈ ' + bytes(x.est)).join(', ') + ' · ESTIMÉ (fichiers .onnx chargés en fp32), worker séparé du LLM, même échelle') + '"></i>' : '';
  const segHtml = vals.map(([v, c, n], k) => (k === 1 ? estSeg + spMark : '') + '<i style="width:' + wFor(v) + ';background:' + c + '" title="' + esc(n + ' · ' + bytes(v)) + '"></i>').join('');
  $('scaleSegs').innerHTML = scale ? segHtml : spMark;   // sans donnée mesurée, seul le marqueur reste visible
  const fr = $('scaleWasm'); fr.hidden = !(S.wasm && scale); if (!fr.hidden) { fr.style.width = (100 * S.wasm / scale) + '%'; fr.querySelector('span').textContent = 'capacité WASM ' + bytes(S.wasm); }
  $('scaleCap').textContent = (S.loaded ? 'fine : alloué (WASM) · épaisse : données identifiées · non additionnées' : 'Tailles connues · échelle commune en octets') + (estBytes ? ' · hachures bleues : ' + spEst.map(x => x.name).join(', ') + ' ≈ ' + bytes(estBytes) + ' estimé (EST), autre worker' : '') + (spNoEst.length ? ' · marqueur bleu : modèle spécialisé chargé, taille non mesurée' : '');
  const P = S.loaded ? S.params : null;
  $('vW').innerHTML = m.w ? bytes(m.w) + ' ' + T.obs + (P ? ' · ' + fmtP(P.total) + ' ' + T.est : '') : '—';
  $('nW').textContent = m.w ? (P ? 'fichier · paramètres estimés (config) · ≈ ' + fmt(8 * m.w / P.total, 1) + ' bits/param.' : 'taille du fichier, pas l\'occupation RAM') : 'taille des fichiers ONNX';
  if (R && R.kv) {
    const est = kvEstimate(R.kvPositions, dtypeBytes(R.kv.dtype));
    $('vKV').innerHTML = bytes(R.kv.bytes) + ' ' + (R.kv.loc === 'gpu' ? T.est + ' <small>GPU</small>' : T.obs);
    $('nKV').textContent = 'formule ' + (est === R.kv.bytes ? '= ' : '≠ ') + bytes(est) + ' (EST) · ' + R.kvPositions + ' pos.' + (S.phase === 'running' || S.phase === 'stopping' ? '' : ' · libération non observée');
  } else { const pp = kvEstimate(1, 4); $('vKV').innerHTML = S.loaded ? '0 position ' + T.obs : '—'; $('nKV').textContent = S.loaded ? (pp ? '+' + bytes(pp) + ' par position (EST, fp32)' : 'rempli au prefill, +1 position par pas') : 'tenseurs present.* observés'; }
  const lim = S.limit; const used = m.ctxN; const cached = R && R.kvPositions ? R.kvPositions : 0;
  $('vCtx').textContent = (S.loaded ? used : '—') + ' / ' + (lim || '—');
  $('ctxGauge').querySelector('i').style.width = lim ? Math.min(100, 100 * used / lim) + '%' : '0';
  $('ctxGauge').querySelector('u').style.width = lim ? Math.min(100, 100 * cached / lim) + '%' : '0';
  $('nCtx').textContent = S.loaded ? 'prompt ' + (R ? R.promptIds.length : 0) + ' + générés ' + (R ? R.outIds.length : 0) + ' · en cache K/V : ' + cached + ' · IDs ≈ ' + bytes(m.ids) : 'positions logiques (IDs)';
  const seq = R ? [...R.promptIds.map((id, i) => [id, 'ctx' + (R.promptSpecial[i] ? ' sp' : '')]), ...R.outIds.map(id => [id, 'gen'])].slice(-14) : [];
  $('ctxStrip').innerHTML = seq.length ? seq.map(([id, c]) => '<span class="chip ' + c + '">' + id + '</span>').join('') : '<span class="chip ghost">—</span>';
}
/* Paramètres estimés depuis config.json (architecture de type Llama : attention GQA, MLP à porte). EST. */
function paramEstimate(a) {
  if (!a || !['llama', 'qwen2', 'mistral'].includes(a.model_type)) return null;
  const d = a.hidden, H = a.heads, K = a.kvHeads, D = a.headDim, I = a.inter, V = a.vocab, L = a.layers;
  if (![d, H, K, D, I, V, L].every(x => x > 0)) return null;
  const attL = d * H * D + 2 * d * K * D + H * D * d + (a.model_type === 'qwen2' ? H * D + 2 * K * D : 0);
  const mlpL = 3 * d * I, normL = 2 * d, emb = V * d, head = a.tie ? 0 : V * d;
  return {emb, attL, mlpL, att: attL * L, mlp: mlpL * L, norm: normL * L + d, head, tie: !!a.tie, L, total: emb + (attL + mlpL + normL) * L + d + head};
}
const fmtP = n => n >= 1e9 ? fmt(n / 1e9, 2) + ' G' : n >= 1e6 ? fmt(n / 1e6, 1) + ' M' : n >= 1e3 ? fmt(n / 1e3, 1) + ' k' : String(n);
function renderWeights() {
  const P = S.loaded ? S.params : null;
  const set = (id, txt, title) => { const e = $(id); e.textContent = txt; e.title = title; };
  if (!P) { ['wbEmb', 'wbAtt', 'wbMlp', 'wbHead'].forEach(id => set(id, 'W', 'Paramètres appris, lus en RAM à chaque passage')); return; }
  set('wbEmb', 'W ' + fmtP(P.emb), 'Table d\'embedding : ' + fmt(P.emb, 0) + ' paramètres (estimés depuis config.json). Un passage n\'en lit que les lignes des IDs traités.');
  set('wbAtt', 'W ' + fmtP(P.att), 'W_q, W_k, W_v, W_o : ' + fmtP(P.attL) + ' par couche × ' + P.L + ' couches (estimé)');
  set('wbMlp', 'W ' + fmtP(P.mlp), 'MLP (porte, montée, descente) : ' + fmtP(P.mlpL) + ' par couche × ' + P.L + ' couches (estimé)');
  set('wbHead', P.tie ? 'W = emb' : 'W ' + fmtP(P.head), P.tie ? 'Tête de sortie partagée avec la table d\'embedding (tie_word_embeddings) : aucun paramètre en plus, la même matrice est relue' : 'Matrice de sortie : ' + fmt(P.head, 0) + ' paramètres (estimé)');
}
function renderCpu() {
  renderWeights();
  const p = packById(S.loaded), a = S.arch;
  /* 4.70 : Florence-2 en calcul sur le CPU : la capacité WASM de son worker est citée si le worker la renvoie. */
  const specTxt = SPEC.vis && SPEC.vis.phase === 'busy' ? 'Florence-2 calcule sur le CPU (WASM)' + (SPEC.vis.wasm ? ' · capacité WASM ' + bytes(SPEC.vis.wasm) : '') + ' · ' : '';
  $('cpuMeta').textContent = specTxt + (p ? p.name + (a?.note ? ' · ' + a.note : '') + ' · ' + a.layers + ' couches · d=' + a.hidden + ' · vocab ' + fmt(a.vocab, 0) : 'Aucun modèle en RAM') + (S.device?.used === 'webgpu' ? ' · calcul sur GPU : ' + adapterText(S.device.adapter) : S.device?.fallback ? ' · GPU demandé, repli CPU' : ' · GPU non utilisé');
  const gpuOn = S.device?.used === 'webgpu';
  $('cpuTtl').textContent = gpuOn ? '◆ GPU · ONNX Runtime WebGPU' : S.device?.fallback ? '▦ CPU · GPU demandé, repli (voir ⌁ Mesures)' : '▦ CPU · ONNX Runtime WASM · ' + thrText();
  renderCores();
  $('cpuBox').classList.toggle('gpu', gpuOn); $('laneGpu').classList.toggle('on', gpuOn); $('laneCpu').classList.toggle('on', !gpuOn);
  /* 2.2.1 : seul le matériel réellement utilisé est affiché. Avant chargement : le GPU seulement si Chrome en fournit un. */
  { /* 2.8 : GPU et VRAM seulement avec un adaptateur réel (lu par la page). Sinon cachés, pas seulement marqués. */ const showGpu = gpuOn || (!S.loaded && devPref === 'webgpu' && !!window.nexusAdapter); $('laneGpu').hidden = !showGpu; $('laneCpu').hidden = false; $('vramBox').hidden = !showGpu; if ($('vramState')) $('vramState').textContent = 'active'; $('sched').classList.toggle('solo', !showGpu); }
  $('nL').textContent = a ? a.layers : 'L';
  const L = a ? Math.min(a.layers, 48) : 0; const lay = $('layers');
  if (lay.children.length !== L) lay.innerHTML = Array.from({length: L}, () => '<i></i>').join('');
  if (!a) { $('embNote').textContent = 'ID → ligne d\'une table apprise'; $('headBig').textContent = '—'; }
  else { $('embNote').textContent = 'table ' + fmt(a.vocab, 0) + ' × ' + a.hidden + ' (config) · valeurs non lues'; if (!R || !R.steps.length) $('headBig').textContent = fmt(a.vocab, 0) + ' scores'; }
  matInit();
  if (!R || !R.pass) renderAttention(null);
}
function clearPipeline() {
  $('inBig').textContent = '—'; $('inStrip').innerHTML = ''; $('inNote').textContent = 'IDs lus dans le contexte';
  $('cands').innerHTML = '<p class="mini" style="margin:auto 0">À chaque pas : les 8 candidats les plus probables selon le modèle, avec leur probabilité brute puis après filtres. Données réelles.</p>'; $('selCfg').innerHTML = ''; $('bigId').textContent = '—'; $('bigPiece').textContent = '·'; $('bigP').textContent = '—';
  $('decBody').textContent = 'ID → fragment de texte'; $('headNote').textContent = 'un score par token du vocabulaire';
  document.querySelectorAll('.stg.live').forEach(e => e.classList.remove('live'));
  $('embVec').innerHTML = ''; renderAttention(null);
}
function renderPass(ps = R.pass, i = R.steps.length) {
  if (!ps) return;
  const a = S.arch;
  ['stIn', 'stEmb', 'stBlk', 'stHead'].forEach(id => $(id).classList.add('live'));
  if (ps.phase === 'prefill') {
    $('inBig').textContent = ps.n + ' IDs';
    $('inStrip').innerHTML = R.promptIds.slice(-6).map((id, i, arr) => '<span class="chip ctx">' + id + '</span>').join('');
    $('inNote').textContent = 'PREFILL : positions 0…' + (ps.n - 1) + ' en un seul passage';
  } else {
    const id = R.outIds[i - 1];
    $('inBig').textContent = 'ID ' + (id ?? '?');
    $('inStrip').innerHTML = '<span class="chip gen">' + esc(showPiece(R.outPieces[i - 1])) + '</span>';
    $('inNote').textContent = 'DECODE : 1 nouvel ID, position ' + ps.past + ' ; ' + ps.past + ' positions déjà en cache';
  }
  // Vecteur d'embedding : forme illustrative (déterministe d'après l'ID), aucune valeur lue.
  const seed = ps.phase === 'prefill' ? (R.promptIds.at(-1) || 1) : (R.outIds[i - 1] || 1);
  $('embVec').innerHTML = Array.from({length: 16}, (_, i) => '<i style="height:' + (15 + ((seed * 37 + i * 61) % 85)) + '%"></i>').join('');
  renderAttention(ps);
  matStep(i);
  if (Anim.replaying === null) $('phase').textContent = '● ' + (ps.phase === 'prefill' ? 'PREFILL · ' + ps.n + ' positions' : 'DECODE · pas ' + (i + 1));
}
function renderStep(d) {
  ['stIn', 'stEmb', 'stBlk', 'stHead'].forEach(id => $(id).classList.remove('live'));
  const ps = d.pass;
  if (ps) {
    $('headBig').textContent = fmt(d.sel?.V ?? S.arch?.vocab ?? 0, 0) + ' scores';
    $('headNote').innerHTML = 'logits [' + (ps.logits || []).join(', ') + '] ' + T.obs + (ps.phase === 'prefill' && ps.n > 1 ? ' · seul le dernier vecteur sert au choix' : '') + ' · passage ' + fmt(ps.ms, 0) + ' ms ' + T.obs;
  }
  const s = d.sel;
  if (s) {
    const G = R.gen || gen;
    $('selCfg').innerHTML = (G.sample ? 'tirage · T=' + G.temperature + ' · top-k=' + (G.top_k || '∞') + ' · top-p=' + G.top_p + ' · graine ' + G.seed : 'greedy (argmax)') + (G.penalty !== 1 ? ' · pénalité ' + G.penalty : '') + '<span>entropie du modèle ' + fmt(s.entropy, 2) + ' bits · gardés ' + fmt(s.nKeep, 0) + ' (' + fmt(100 * s.massKeptRaw, 1) + ' % de la masse brute)</span>';
    let rows = s.top.slice();
    if (!rows.some(c => c.id === d.id) && s.chosen) rows = rows.slice(0, 7).concat([{id: d.id, piece: d.piece, rank: s.chosen.rank, pRaw: s.chosen.pRaw, pFinal: s.chosen.pFinal, kept: s.chosen.kept}]);
    const maxP = Math.max(...rows.map(c => Math.max(c.pRaw, c.pFinal)), 1e-9);
    $('cands').innerHTML = rows.map(c => '<div class="cand ' + (c.kept ? '' : 'excl ') + (c.id === d.id ? 'pick' : '') + '" title="rang ' + c.rank + ' · ID ' + c.id + ' · p modèle ' + fmt(100 * c.pRaw, 2) + ' % · p après filtres ' + fmt(100 * c.pFinal, 2) + ' %"><span class="pc">' + esc(showPiece(c.piece)) + '</span><span class="bars"><u style="width:' + (100 * c.pRaw / maxP) + '%"></u><s style="width:' + (100 * c.pFinal / maxP) + '%"></s></span><span class="pv">' + pct(c.pRaw) + ' → <b>' + pct(c.pFinal) + '</b></span></div>').join('');
  }
  $('bigId').textContent = d.id;
  $('bigPiece').textContent = showPiece(d.piece);
  $('bigPiece').title = d.special ? 'token spécial' : 'morceau de texte associé à cet ID';
  $('bigP').innerHTML = s ? 'p tirage ' + pct(s.chosen.pFinal) + ' · modèle ' + pct(s.chosen.pRaw) + '<br>rang ' + s.chosen.rank + ' du modèle' + (s.draw && s.draw.u != null ? ' · u = ' + s.draw.u.toFixed(4) : '') + (d.special ? ' · spécial' : '') : '—';
  const st = $('stOut'); st.classList.remove('flash'); void st.offsetWidth; st.classList.add('flash');
  $('decBody').innerHTML = '<span class="id">' + d.id + '</span> → ' + (d.frag ? '<span class="fr">' + esc(showPiece(d.frag)) + '</span>' : d.special ? '<span class="muted">aucun caractère (token spécial' + (S.eos.includes(d.id) ? ' de fin' : '') + ')</span>' : d.held ? '<span class="muted">octets en attente (caractère incomplet)</span>' : '<span class="muted">aucun caractère</span>');
}
function renderTokens() {
  if (!R || !R.promptIds.length) { $('tokStrip').innerHTML = '<span class="chip ghost">—</span>'; $('tokNote').textContent = 'gabarit de conversation + texte → tokens → IDs'; $('inMeta').textContent = 'texte'; return; }
  const n = R.promptIds.length;
  $('tokStrip').innerHTML = R.promptIds.slice(-10).map((id, k) => { const i = n - Math.min(10, n) + k; return '<span class="chip ' + (R.promptSpecial[i] ? 'sp' : 'ctx') + '">' + esc(showPiece(R.promptPieces[i])) + '<small>' + id + '</small></span>'; }).join('');
  $('tokNote').innerHTML = n + ' tokens réellement envoyés au moteur ' + T.obs + ' · dont ' + R.promptSpecial.filter(Boolean).length + ' spéciaux · gabarit inclus — cliquer pour tout voir';
  $('inMeta').textContent = R.prompt.length + ' caractères → ' + n + ' tokens' + (R.rag?.composed ? ' (dont ' + R.rag.composed.used + ' de passages RAG)' : '');
}
/* Assembleur de contexte (phase 3, passation §7) : répartition du contexte du dernier run.
   Les tokens réels viennent du tokenizer (promptIds) ; la répartition entre sources est EST (caractères),
   sauf les passages RAG, dont le nombre de tokens exact est donné par composeRag. */
const ASM_COL = {system: '#6aa3c9', rag: '#b07ad6', hist: '#d6a34a', prompt: '#6cc46c', reserve: '#777', free: 'transparent'};
function renderAssembler() {
  const box = $('assemblerBox'); if (!box) return;
  if (!R || !R.messages || !R.messages.length) { box.innerHTML = '<span class="meta">Aucun run pour l\'instant. Le prochain run affichera ici le contexte assemblé.</span>'; $('asmMeta').textContent = '—'; return; }
  const win = S.limit || null, reserve = R.gen?.max ?? gen.max;
  const real = R.promptIds?.length || 0;
  const msgs = R.messages, last = msgs.length - 1;
  const chars = m => String(m.content ?? '').length;
  const sysC = msgs.filter(m => m.role === 'system').reduce((a, m) => a + chars(m), 0);
  const histC = msgs.slice(0, last).filter(m => m.role !== 'system').reduce((a, m) => a + chars(m), 0);
  const promptC = last >= 0 && msgs[last].role !== 'system' ? chars(msgs[last]) : 0;
  const rag = R.rag?.composed, ragTok = rag ? rag.used : 0;
  const total = real || Math.ceil((sysC + histC + promptC) / 4);
  const rest = Math.max(0, total - ragTok), cSum = sysC + histC + promptC || 1;
  const seg = [
    {k: 'system', label: 'Instructions (message système)', tok: Math.round(rest * sysC / cSum), est: true},
    {k: 'rag', label: 'Passages RAG', tok: ragTok, est: !!rag?.est},
    {k: 'hist', label: 'Historique transmis', tok: Math.round(rest * histC / cSum), est: true},
    {k: 'prompt', label: 'Demande', tok: Math.max(0, rest - Math.round(rest * sysC / cSum) - Math.round(rest * histC / cSum)), est: true},
  ];
  const cap = win || (total + reserve);
  const free = Math.max(0, cap - total - reserve);
  const pct = v => (100 * v / cap).toFixed(3) + '%';
  const bar = seg.filter(x => x.tok > 0).map(x => '<i title="' + esc(x.label) + ' · ' + x.tok + ' tok' + (x.est ? ' (EST)' : '') + '" style="display:inline-block;height:100%;width:' + pct(x.tok) + ';background:' + ASM_COL[x.k] + '"></i>').join('')
    + '<i title="Réserve de génération · ' + reserve + ' tok" style="display:inline-block;height:100%;width:' + pct(reserve) + ';background:' + ASM_COL.reserve + '"></i>'
    + '<i title="Libre" style="display:inline-block;height:100%;width:' + pct(free) + ';background:' + ASM_COL.free + '"></i>';
  const legend = seg.map(x => '<span style="color:' + ASM_COL[x.k] + '">■</span> ' + esc(x.label) + ' : ' + x.tok + ' tok' + (x.est ? ' <small>(EST)</small>' : '')).join(' · ')
    + ' · <span style="color:' + ASM_COL.reserve + '">■</span> réserve : ' + reserve + ' tok';
  const inc = rag ? rag.inc || [] : [], exc = rag ? rag.exc || [] : [];
  const passages = !rag ? '<p class="meta">RAG inactif pour ce run : aucun passage retenu ou écarté.</p>' :
    '<p><b>Retenus</b> (' + inc.length + ') : ' + (inc.map(x => esc(x.label || ('passage ' + x.i)) + ' <small>' + x.tok + ' tok</small>').join(' · ') || 'aucun') + '</p>'
    + '<p><b>Écartés</b> (' + exc.length + ') : ' + (exc.map(x => 'passage ' + x.i + ' <small>' + x.tok + ' tok · dépasse le budget</small>').join(' · ') || 'aucun') + '</p>';
  box.innerHTML = '<div style="display:flex;height:12px;border:1px solid #555;border-radius:3px;overflow:hidden;margin:6px 0;background:#1a1a1a">' + bar + '</div>'
    + '<p class="meta">' + legend + '</p>'
    + '<details class="mini"><summary>Détail : budget, RAG, avant et après tokenisation</summary>'
    + '<p><b>Budget</b> : fenêtre ' + (win ?? 'inconnue') + ' · utilisé ' + total + (real ? '' : ' (EST)') + ' · réserve ' + reserve + ' · libre ' + (win ? free : '—') + (rag ? ' · budget RAG ' + rag.budget : '') + '</p>'
    + passages
    + '<p class="meta">Avant tokenisation : ' + msgs.length + ' message(s), ' + (sysC + histC + promptC) + ' caractères (hors gabarit). Après : ' + (real ? real + ' tokens réels, gabarit inclus' : 'pas encore tokenisé') + '.</p></details>';
  $('asmMeta').textContent = total + ' tok utilisés' + (win ? ' / ' + win : '');
}
/* Historique actif (phase 3, passation §12) : choix des messages transmis, limite par nombre ou par budget,
   suppression, nouvelle conversation, mémorisation explicite. Limite EST (caractères / 4) pour le budget. */
let histCfg = {mode: 'none', n: 6, budget: 512, inject: true};   /* inject : injection dans le prompt, indépendante de l'enregistrement (gen.history) */
let histHelp = false;   /* explication repliée : visible seulement sur « ? » */
try { Object.assign(histCfg, JSON.parse(localStorage.getItem('nexus.histcfg') || '{}')); } catch {}
const saveHistCfg = () => { try { localStorage.setItem('nexus.histcfg', JSON.stringify(histCfg)); } catch {} };
/* Messages d'historique réellement transmis au prochain run (hors message utilisateur courant). */
/* Sélection : messages retenus par la limite (nombre ou budget), avant l'interrupteur d'injection. */
function histSelection() {
  const sys = S.history.filter(m => m.role === 'system');
  let arr = S.history.filter(m => m.role !== 'system' && !m.off);
  if (histCfg.mode === 'count') arr = histCfg.n > 0 ? arr.slice(-histCfg.n) : [];
  if (histCfg.mode === 'budget') { let tot = 0; const keep = []; for (let i = arr.length - 1; i >= 0; i--) { const t = Math.ceil(String(arr[i].content ?? '').length / 4); if (tot + t > histCfg.budget) break; tot += t; keep.unshift(arr[i]); } arr = keep; }
  return [...sys, ...arr];
}
function histSelect() {
  return histSelection().map(({role, content}) => ({role, content}));
}
/* Injection : ce qui part réellement dans le prochain prompt (interrupteur et outils pris en compte). */
function histPrepared(useTools = harnessOn() && offeredTools().length > 0) {
  if (!histCfg.inject || !gen.history || useTools) return [];
  return histSelect();
}
/* Dernier run : nombre de messages d'historique réellement envoyés (null avant tout run ou après « Nouvelle conversation »). */
let lastInjN = null;
function renderHistory() {
  const box = $('histPanel'); if (!box) return;
  const busy = isBusy(), h = S.history, sentArr = histPrepared().filter(m => m.role !== 'system');
  const recN = h.filter(m => m.role !== 'system').length, selN = gen.history ? histSelect().filter(m => m.role !== 'system').length : 0;
  const toks = h.map(m => Math.ceil(String(m.content ?? '').length / 4)), maxT = Math.max(1, ...toks);
  const sentTok = sentArr.reduce((a, m) => a + Math.ceil(String(m.content ?? '').length / 4), 0);
  let memoN = 0; try { memoN = JSON.parse(localStorage.getItem('nexus.memo') || '[]').length; } catch {}
  $('histMeta').textContent = h.length ? (gen.history ? 'enregistrés ' + recN + ' · sélectionnés ' + selN + ' · injectés ' + (lastInjN == null ? '—' : lastInjN) + ' (dernier run) · ' + sentTok + ' tok (EST)' : 'historique désactivé') : '—';
  if (S.view !== 'history') return;
  const selected = new Set(histSelection());
  const cyan = '#61c9eb', dim = '#304558', green = '#57e7b5';
  const chip = (k, label) => '<button type="button" id="hm-' + k + '" data-hmode="' + k + '"' + (busy ? ' disabled' : '') + ' style="border-radius:999px;padding:3px 10px;margin-right:4px;border:1px solid ' + (histCfg.mode === k ? cyan : dim) + ';background:' + (histCfg.mode === k ? cyan + '33' : 'transparent') + ';color:' + (histCfg.mode === k ? '#e8f4fa' : '#9fb8c6') + ';box-shadow:' + (histCfg.mode === k ? '0 0 10px ' + cyan + '88' : 'none') + '">' + label + '</button>';
  const help = '<button type="button" data-hhelp="1" title="Explication" style="border-radius:999px;width:26px;height:26px;padding:0;border:1px solid ' + cyan + ';color:' + cyan + '">?</button>';
  const head = '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0">'
    + '<label class="mini" style="color:#9fb8c6"><input type="checkbox" id="hInj"' + (histCfg.inject ? ' checked' : '') + (busy ? ' disabled' : '') + '> Injecter dans le prompt</label> '
    + '<span class="mini" style="color:#9fb8c6">Limite :</span> ' + chip('none', 'aucune') + chip('count', 'N derniers') + chip('budget', 'budget tokens')
    + ' <input id="hVal" type="number" min="0" value="' + (histCfg.mode === 'budget' ? histCfg.budget : histCfg.n) + '" style="width:70px"' + (busy || histCfg.mode === 'none' ? ' disabled' : '') + '> ' + help + '</div>';
  const explain = histHelp ? '<div class="mini" style="border:1px dashed ' + dim + ';border-radius:8px;padding:8px;margin:6px 0;color:#9fb8c6">Le modèle ne retient rien d\'une question à l\'autre : l\'historique est simplement renvoyé dans le prompt. Cochez les messages à envoyer, et limitez-les par nombre ou par budget. « Mémoriser » garde une copie de la conversation dans ce navigateur.</div>' : '';
  const win = S.limit || null, userSent = sentArr.filter(m => m.role === 'user').length;
  let pairs = 0; sentArr.forEach((m, k) => { if (m.role === 'assistant' && sentArr[k - 1] && sentArr[k - 1].role === 'user') pairs++; });
  const qPct = userSent ? Math.round(100 * pairs / userSent) : 0, qtyPct = win ? 100 * sentTok / win : 0;
  const bar = (pct, c) => '<div style="height:8px;background:#0a1620;border-radius:4px;overflow:hidden;border:1px solid ' + dim + '"><i style="display:block;height:100%;width:' + Math.min(100, pct).toFixed(1) + '%;background:' + c + ';box-shadow:0 0 8px ' + c + '"></i></div>';
  const gauge = h.length ? '<div style="border:1px solid ' + dim + ';border-radius:8px;padding:8px;margin:6px 0;display:grid;grid-template-columns:1fr 1fr;gap:10px">'
    + '<div><div class="mini" style="color:#9fb8c6">Quantité prévue au prochain envoi</div>' + bar(qtyPct, cyan) + '<div class="mini">' + sentTok + ' tok (EST)' + (win ? ' sur ' + win + ' · ' + qtyPct.toFixed(1) + ' %' : '') + '</div></div>'
    + '<div><div class="mini" style="color:#9fb8c6">Demandes suivies d’une réponse</div>' + bar(qPct, green) + '<div class="mini">' + pairs + ' sur ' + userSent + ' demande(s) suivies d\'une réponse · ' + qPct + ' %</div></div></div>' : '';
  const actions = '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0;align-items:center">'
    + '<button id="hNew" type="button"' + (busy ? ' disabled' : '') + '>↺ Nouvelle conversation</button>'
    + '<button id="hMem" type="button"' + (busy || !h.length ? ' disabled' : '') + ' title="' + (h.length ? 'Garder une copie de cette conversation' : 'Disponible après le premier échange') + '">◆ Mémoriser cette conversation</button>'
    + (h.length ? '' : '<span class="mini" style="color:#9fb8c6">disponible après le premier échange</span>')
    + '<span class="mini" style="color:#9fb8c6">mémorisées : ' + memoN + ' (stockage local)</span></div>';
  let content;
  if (!h.length) {
    content = '<p class="mini">Aucun échange enregistré. Activez l’enregistrement puis posez une question dans Exécution.</p>';
  } else {
    const cards = h.map((m, i) => {
      const on = !m.off, col = m.role === 'user' ? green : m.role === 'assistant' ? cyan : '#b07ad6', t = toks[i];
      return '<div style="display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:6px 8px;margin:5px 0;border:1px solid ' + col + ';border-radius:8px;background:linear-gradient(90deg,' + col + '22,transparent);box-shadow:0 0 10px ' + col + '44;opacity:' + (on ? 1 : 0.45) + '">'
        + '<input type="checkbox" data-hsend="' + i + '"' + (on ? ' checked' : '') + (busy ? ' disabled' : '') + ' title="Envoyer ce message au modèle">'
        + '<div style="min-width:0"><div style="font:11px ui-monospace,monospace;color:' + col + ';letter-spacing:.08em;text-transform:uppercase">' + esc(m.role) + ' · ' + t + ' tok (EST) · ' + (!on ? 'exclu' : !selected.has(m) ? 'hors limite' : !sentArr.length ? 'en pause' : 'prévu') + '</div>'
        + '<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px">' + esc(String(m.content ?? '').slice(0, 140)) + '</div>'
        + '<div style="height:4px;margin-top:5px;background:#0a1620;border-radius:2px;overflow:hidden"><i style="display:block;height:100%;width:' + (100 * t / maxT).toFixed(1) + '%;background:' + col + ';box-shadow:0 0 8px ' + col + '"></i></div></div>'
        + '<button data-hdel="' + i + '" type="button"' + (busy ? ' disabled' : '') + '>supprimer</button></div>';
    }).join('');
    const limit = histCfg.mode === 'none' ? 'aucune limite' : histCfg.mode === 'count' ? 'les ' + histCfg.n + ' derniers messages' : 'au plus ' + histCfg.budget + ' tokens (EST)';
    content = '<div class="mini" style="color:#9fb8c6;margin:4px 0">Ce qui part vers le modèle : ' + sentArr.length + ' message(s), ' + sentTok + ' tok (EST) · ' + limit + '.</div>' + cards;
  }
  box.innerHTML = head + explain + gauge + actions + content;
  if (window.NXAteliers) renderHistoryPreview(sentArr);
}
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'hInj') { histCfg.inject = t.checked; saveHistCfg(); renderAll(); return; }
  if (t.id === 'hVal') { const v = Math.max(0, parseInt(t.value, 10) || 0); if (histCfg.mode === 'budget') histCfg.budget = v; else histCfg.n = v; saveHistCfg(); renderHistory(); }
  else if (t.dataset.hsend != null) { const m = S.history[+t.dataset.hsend]; if (m) m.off = !t.checked; renderHistory(); }
});
document.addEventListener('click', e => {
  const t = e.target;
  if (t.dataset.hhelp != null) { histHelp = !histHelp; renderHistory(); return; }
  if (t.dataset.hmode != null) { if (isBusy()) return; histCfg.mode = t.dataset.hmode; saveHistCfg(); renderHistory(); return; }
  if (t.dataset.hdel != null) { if (isBusy()) return; S.history.splice(+t.dataset.hdel, 1); renderAll(); }
  else if (t.id === 'hNew') { if (isBusy() || (S.history.length && !confirm('Vider les échanges en cours ? Les copies mémorisées seront conservées.'))) return; S.history = []; lastInjN = null; renderAll(); hint('Nouvelle conversation : historique vidé.'); }
  else if (t.id === 'hMem') {
    if (isBusy() || !S.history.length) return;
    let list = []; try { list = JSON.parse(localStorage.getItem('nexus.memo') || '[]'); } catch {}
    list.push({t: new Date().toISOString(), msgs: S.history.map(({role, content, off}) => ({role, content, off: !!off}))});
    if (list.length > 20) list = list.slice(-20);
    try { localStorage.setItem('nexus.memo', JSON.stringify(list)); hint('Conversation mémorisée (' + list.length + ' au total, stockage local).'); } catch { hint('Mémorisation impossible : stockage local plein.', 'err'); }
    renderHistory();
  }
});
function renderMetrics() {
  const n = R ? R.outIds.length : 0;
  $('mTok').querySelector('b').textContent = n + ' / ' + (R?.gen ? R.gen.max : gen.max) + (R?.resume ? ' (+' + R.resume.n0 + ')' : '');
  $('mTtft').querySelector('b').textContent = R && R.tFirst ? fmt((R.tFirst - R.t0) / 1000, 2) + ' s' : '—';
  $('mPre').querySelector('b').textContent = R && R.prefill ? fmt(R.prefill.n / (R.prefill.ms / 1000), 0) + ' pos/s' : '—';
  $('mDec').querySelector('b').textContent = R && n > 1 ? fmt((n - 1) / ((R.tLast - R.tFirst) / 1000), 2) + ' tok/s' : '—';
  $('mEnd').querySelector('b').textContent = R && R.end ? R.end : (S.phase === 'running' ? 'en cours' : '—');
  const pts = R ? R.rate : []; const mx = Math.max(1, ...pts);
  $('rateSvg').innerHTML = pts.length > 1 ? '<polyline fill="none" stroke="#42eab0" stroke-width="1.5" points="' + pts.map((v, i) => (i * 120 / Math.max(1, pts.length - 1)).toFixed(1) + ',' + (19 - v / mx * 17).toFixed(1)).join(' ') + '"/><text x="118" y="8" text-anchor="end" fill="#86a6b6" font-size="7">' + fmt(pts.at(-1), 1) + ' tok/s</text>' : '';
  $('outMeta').textContent = R ? 'run n°' + R.no + (R.resume ? ' (reprise du n°' + R.resume.of + ')' : '') + ' · ' + (R.end ? 'terminé · ' + R.end : 'génération') + (R.text ? ' · ' + R.text.length + ' caractères' : '') + (R.gen?.seed != null ? ' · graine ' + R.gen.seed : R.gen ? ' · greedy' : '') : '—';
  $('outMeta').title = R && R.gen ? 'Paramètres du run n°' + R.no + ' : ' + genText(R.gen) : '';
}
function renderControls() {
  $('run').disabled = IN.mode === 'image' ? entreeBlocksRun() : (S.phase !== 'ready' || CIR.running);   // 4.71 : mode Image isolé, sans LLM
  $('stop').disabled = S.phase !== 'running';
  const rb = resumeBlocker(); $('resume').disabled = !!rb; $('resume').title = rb ? 'Reprise impossible : ' + rb : 'Continuer le run n°' + R.no + ' : prefill sur ' + (R.promptIds.length + R.outIds.length) + ' IDs puis ' + gen.max + ' tokens au plus' + (R.gen?.seed != null && gen.sample ? ', même graine (' + R.gen.seed + ')' : '');
  $('genLine').textContent = '⚙ ' + genText({...gen, seed: gen.sample ? gen.seed : null});
  $('genLine').title = 'Prochain run : ' + genText(gen) + (gen.sample && gen.seed == null ? ' (graine nouvelle à chaque run, affichée ensuite)' : '') + ' — cliquer pour modifier';
  $('clear').disabled = isBusy();
  $('prompt').disabled = isBusy();
  if (S.phase === 'idle' && !S.loaded) {
    const p = packById(activeId);
    if (!totalBytes()) hint('Étape 1 : STOCKAGE → Gérer → choisir ou importer le dossier des modèles.');
    else if (p && missingFor(p).length) hint('Pack incomplet · manquant : ' + missingFor(p).join(', '), 'warn');
    else if (p) hint('Étape 2 : STOCKAGE → Charger ' + p.name + '.');
  }
}

/* ----- Illustrations (ILL) : structure exacte, valeurs pédagogiques ----- */
const DEMO_W = [[2, -1, 1], [0, 2, -1], [1, 1, 0]];
function matInit() {
  if ($('mmW').children.length) return;
  $('mmW').innerHTML = DEMO_W.flat().map(v => '<i>' + v + '</i>').join('');
  $('mmX').innerHTML = '<i>1</i><i>2</i><i>3</i>'; $('mmY').innerHTML = DEMO_W.map(r => '<i>' + (r[0] * 1 + r[1] * 2 + r[2] * 3) + '</i>').join('');
}
function matStep(k) {
  matInit();
  const x = [1 + k % 3, 2, (k % 5) - 2];
  const y = DEMO_W.map(r => r.reduce((s, w, i) => s + w * x[i], 0));
  [...$('mmX').children].forEach((e, i) => e.textContent = x[i]);
  [...$('mmY').children].forEach((e, i) => e.textContent = y[i]);
  $('mmNote').textContent = 'ex. : (' + DEMO_W[0].map((w, i) => w + '×' + x[i]).join(') + (') + ') = ' + y[0] + ' · W ne change pas';
  const mm = $('mm'); mm.classList.remove('flash'); void mm.offsetWidth; mm.classList.add('flash');
}
function renderAttention(ps) {
  const svg = $('attSvg'); const N = 6;
  let end = ps ? ps.past + ps.n : 0; const start = Math.max(0, end - N);
  const qs = ps ? (ps.phase === 'prefill' ? Array.from({length: Math.min(N, ps.n)}, (_, i) => end - Math.min(N, ps.n) + i) : [end - 1]) : [];
  let h = '';
  const cols = ps ? Math.min(N, end) : N, cs = 13, x0 = 30, y0 = 12;
  for (let r = 0; r < cols; r++) for (let c = 0; c < cols; c++) {
    const qp = start + r, kp = start + c; const active = qs.includes(qp); const allowed = kp <= qp;
    const fromCache = ps && ps.phase === 'decode' && kp < ps.past;
    h += '<rect x="' + (x0 + c * cs) + '" y="' + (y0 + r * cs) + '" width="' + (cs - 2) + '" height="' + (cs - 2) + '" fill="' + (!allowed ? '#0d1624' : active ? (fromCache ? '#2a7f8c' : '#3aa9d0') : '#1d4054') + '" stroke="' + (active && allowed ? '#9af6ff' : '#2a4a60') + '" stroke-width=".7"/>';
  }
  if (ps) for (let c = 0; c < cols; c++) h += '<text x="' + (x0 + c * cs + 5) + '" y="9" fill="#8fb9c9" font-size="6" text-anchor="middle">' + (start + c) + '</text>';
  h += '<text x="2" y="' + (y0 + 20) + '" fill="#9fd7e8" font-size="7">Q</text><text x="2" y="' + (y0 + 30) + '" fill="#6f8fa0" font-size="5.5">req.</text><text x="' + (x0 + cols * cs + 3) + '" y="18" fill="#9fd7e8" font-size="7">K</text>';
  svg.innerHTML = h;
  $('attNote').textContent = !ps ? 'positions : clés (colonnes) × requêtes (lignes)' : ps.phase === 'prefill' ? 'prefill : ' + ps.n + ' requêtes à la fois, masque causal ; K/V écrits' : 'decode : 1 requête, ' + ps.past + ' K/V relus du cache + 1 écrit';
}
let layerTimer = null;
function sweepLayers(dur = 260) {
  clearInterval(layerTimer); const els = [...$('layers').children]; let i = 0;
  layerTimer = setInterval(() => { els.forEach(e => e.classList.remove('on')); if (i >= els.length) { clearInterval(layerTimer); return; } els[i++].classList.add('on'); }, Math.max(8, dur / Math.max(1, els.length)));
}


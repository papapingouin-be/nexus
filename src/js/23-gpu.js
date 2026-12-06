/* =====================================================================
   GPU — préférence de backend, informations d'adaptateur, banc CPU/GPU
   ===================================================================== */
let devPref = 'wasm';
try { const v = localStorage.getItem('nexus.device'); if (v === 'webgpu' || v === 'wasm') devPref = v; } catch {}
const saveDev = () => { try { localStorage.setItem('nexus.device', devPref); } catch {} };
const devSelDevice = () => { const v = document.getElementById('devSel')?.value; return v === 'webgpu' || v === 'wasm' ? v : devPref; };
const devName = d => d === 'webgpu' ? 'GPU · WebGPU' : 'CPU · WASM';
const adapterText = a => !a ? '—' : [a.vendor, a.architecture, a.description].filter(Boolean).join(' · ') + (a.fallback ? ' (adaptateur logiciel de repli)' : '') || 'sans description';
const GB = {running: false, abort: false, last: null, step: ''};
const waitUntil = (f, ms) => new Promise((res, rej) => { const t0 = performance.now(); const k = setInterval(() => { if (f()) { clearInterval(k); res(); } else if (performance.now() - t0 > ms) { clearInterval(k); rej(Error('délai dépassé (' + Math.round(ms / 1000) + ' s)')); } }, 50); });
function benchRun(prompt, max) {
  return new Promise(async (res, rej) => { const ok = await startRun({text: prompt, gen: {...EX_BASE, max}, rag: false, tools: false, exercise: true, onEnd: r => res(r)}); if (!ok) rej(Error('run refusé : ' + $('hint').textContent)); });
}
async function gpuBench({prompt = 'Explain how a relay works in three simple sentences.', max = 24, reps = 3, quiet = false} = {}) {
  const p = packById(activeId);
  if (GB.running || isBusy() || CIR.running || !p || !isComplete(p) || !runtimeReady()) throw Error('banc impossible : modèle occupé ou fichiers manquants');
  GB.running = true; GB.abort = false;
  const keep = devPref, wasLoaded = !!S.loaded;
  const B = {format: 'nexus-gpu-bench', version: 1, nexus: VERSION, created: new Date().toISOString(), model: p.name, prompt, max, reps, gen: 'greedy · max ' + max, dev: {}, sameIds: null, firstDiff: null, ratio: null, aborted: null};
  const step = t => { GB.step = t; if (!quiet) hint(t); log('Banc CPU/GPU · ' + t); renderEx(); };
  try {
    for (const dev of ['wasm', 'webgpu']) {
      if (GB.abort) { B.aborted = 'arrêt demandé'; break; }
      if (S.loaded) { unloadModel(); }
      const D = B.dev[dev] = {requested: dev, used: null, fallback: null, adapter: null, loadMs: null, warm: null, runs: [], det: null, error: null};
      step('chargement ' + devName(dev) + '…');
      devPref = dev; loadModel();
      try { await waitUntil(() => S.phase === 'ready' || S.phase === 'error' || S.phase === 'idle', 200000); } catch (e) { D.error = e.message; continue; }
      if (S.phase !== 'ready') { D.error = $('hint').textContent || 'erreur de chargement'; continue; }
      Object.assign(D, {used: S.device.used, fallback: S.device.fallback, adapter: S.device.adapter, loadMs: S.loadMs});
      for (let i = 0; i <= reps; i++) {
        if (GB.abort) { B.aborted = 'arrêt demandé'; break; }
        step(devName(D.used) + (i ? ' · run mesuré ' + i + ' / ' + reps : ' · run de chauffe'));
        const r = await benchRun(prompt, max); const sm = runSummary(r);
        const x = {ttft: sm.ttft, preMs: sm.preMs, decMed: sm.fwd ? sm.fwd.med : null, decRate: sm.dec, n: r.outIds.length, prompt: r.promptIds.length, ids: r.outIds.slice(), end: r.end};
        if (i === 0) D.warm = x; else D.runs.push(x);
      }
      if (D.runs.length) { D.det = D.runs.every(x => firstDiff(x.ids, D.runs[0].ids) < 0) && firstDiff(D.warm.ids, D.runs[0].ids) < 0; for (const k of ['ttft', 'preMs', 'decMed', 'decRate']) { const s = stats(D.runs.map(x => x[k]).filter(v => v != null)); D[k] = s ? {med: s.med, min: s.min, max: s.max, n: s.n} : null; } }
    }
  } catch (e) { B.aborted = e.message; }
  const C = B.dev.wasm, G = B.dev.webgpu;
  if (C?.runs.length && G?.runs.length && C.used === 'wasm' && G.used === 'webgpu') {
    const k = firstDiff(C.runs[0].ids, G.runs[0].ids); B.sameIds = k < 0; B.firstDiff = k;
    if (C.decRate && G.decRate) B.ratio = {decode: G.decRate.med / C.decRate.med, prefill: C.preMs.med / G.preMs.med, ttft: C.ttft.med / G.ttft.med};
  }
  GB.running = false; GB.last = B; GB.step = '';
  if (S.loaded) unloadModel();
  devPref = keep; saveDev();
  if (wasLoaded && !B.aborted) { loadModel(); try { await waitUntil(() => S.phase !== 'loading', 200000); } catch {} }
  if (!quiet) hint('Banc CPU/GPU terminé' + (B.aborted ? ' (' + B.aborted + ')' : '') + ' : ⚖ GPU pour le détail.');
  renderAll();
  return B;
}
const msCell = s => s ? fmt(s.med, 1) + ' ms <small>[' + fmt(s.min, 1) + ' – ' + fmt(s.max, 1) + ']</small> ' + T.obs : '— ' + T.nd;
function benchTable(B) {
  const C = B.dev.wasm || {}, G = B.dev.webgpu || {};
  const col = (D, f) => D.error ? '<span class="t nd">N.D.</span> <small>' + esc(D.error) + '</small>' : !D.runs?.length ? '—' : f(D);
  const row = (n, f) => '<tr><td>' + n + '</td><td>' + col(C, f) + '</td><td>' + col(G, f) + '</td></tr>';
  const soft = G.adapter?.fallback;
  return '<table class="abT exBench"><tr><th>' + esc(B.model) + ' · ' + esc(B.gen) + ' · ' + B.reps + ' runs mesurés (médiane [min – max])</th><th>CPU demandé</th><th>GPU demandé</th></tr>' +
    row('Backend réellement utilisé', D => devName(D.used) + ' ' + T.obs + (D.fallback ? '<br><small>repli : ' + esc(D.fallback) + '</small>' : '')) +
    row('Adaptateur', D => D.used === 'webgpu' ? esc(adapterText(D.adapter)) + ' ' + T.obs : '—') +
    row('Chargement', D => fmt(D.loadMs / 1000, 2) + ' s ' + T.obs) +
    row('TTFT', D => msCell(D.ttft)) + row('Passage prefill', D => msCell(D.preMs) + ' <small>' + D.runs[0].prompt + ' pos.</small>') + row('Passage decode (médiane)', D => msCell(D.decMed)) +
    row('Débit decode', D => D.decRate ? fmt(D.decRate.med, 2) + ' tok/s ' + T.obs : '—') +
    row('IDs identiques d\'un run à l\'autre', D => D.det ? 'oui' : 'non') +
    row('Mémoire du GPU', () => '<span class="t nd">N.D.</span> <small>aucune API</small>') + '</table>' +
    '<p>' + (B.sameIds == null ? 'Comparaison CPU/GPU impossible : un des deux backends n\'a pas tourné comme demandé.' : 'IDs CPU et GPU : <b>' + (B.sameIds ? 'identiques' : 'différents dès le pas ' + (B.firstDiff + 1)) + '</b>.') +
    (B.ratio ? ' Rapport GPU/CPU du débit decode : <b>× ' + fmt(B.ratio.decode, 2) + '</b> ; prefill : × ' + fmt(B.ratio.prefill, 2) + ' ; TTFT : × ' + fmt(B.ratio.ttft, 2) + ' ' + T.obs + ' <small>(rapports de médianes observées, cette machine, cette demande ; > 1 = GPU plus rapide)</small>' : '') + '</p>' +
    (soft ? '<p class="exErr">Adaptateur logiciel de repli (calcul WebGPU émulé sur le CPU) : ces chiffres ne disent rien d\'un vrai GPU.</p>' : '') + (B.aborted ? '<p class="exErr">Banc interrompu : ' + esc(B.aborted) + '</p>' : '');
}
function openBench() {
  const B = GB.last, p = packById(activeId), ok = !!p && isComplete(p) && runtimeReady();
  popup('CPU ou GPU ? Banc de mesure', '<p>Le banc décharge le modèle, le charge sur <b>CPU (WASM, 1 thread)</b> puis sur <b>GPU (WebGPU)</b>, fait un run de chauffe puis 3 runs mesurés par backend (glouton, 24 tokens, même demande), et compare uniquement des valeurs observées sur cette machine. Préférence actuelle : <b>' + devName(devPref) + '</b>.</p>' +
    '<p>WebGPU dans ce navigateur : ' + (navigator.gpu ? 'API présente' : 'API absente') + ' ' + T.obs + '.</p>' +
    (B ? benchTable(B) + '<p><button id="gbExport">⇣ Exporter le banc (JSON)</button></p>' : '<p class="mini">Aucun banc lancé dans cette session.</p>') +
    '<p><button id="gbGo" class="go" ' + (ok && !isBusy() && !GB.running && !CIR.running && !EXS.running ? '' : 'disabled') + '>▶ Lancer le banc</button> <small class="mini">' + (ok ? 'Prompt : celui de la vue Inférence.' : 'Fichiers du LLM ou du runtime manquants.') + '</small></p>' +
    '<h4>À retenir</h4><ul><li>Le GPU n\'accélère que s\'il a assez de travail parallèle : gros modèles, longs prompts. Un modèle de 135 M à un seul flux peut aller plus vite sur CPU.</li><li>Les IDs peuvent différer entre CPU et GPU : l\'ordre des additions flottantes change les arrondis, et un choix serré peut basculer.</li><li>La mémoire du GPU n\'est pas mesurable depuis une page web (N.D.). Le cache K/V reste sur le GPU : sa taille est calculée à partir des dimensions des tenseurs (EST).</li></ul>');
  if ($('gbGo')) $('gbGo').onclick = async () => { $('modal').close(); try { await gpuBench({prompt: $('prompt').value.trim() || undefined}); } catch (e) { hint(e.message, 'err'); } openBench(); };
  if ($('gbExport')) $('gbExport').onclick = () => download('nexus-banc-cpu-gpu.json', GB.last);
}
function renderDev() {
  const s = $('devSel'); if (!s) return;
  s.value = devPref; s.disabled = !!S.loaded || isBusy() || GB.running;
  s.title = S.loaded ? 'Calcul en cours de session : ' + devName(S.device?.used) + (S.device?.fallback ? ' (repli : ' + S.device.fallback + ')' : '') + '. Décharger pour changer.' : 'Backend du prochain chargement : CPU (WASM, 1 thread) ou GPU (WebGPU, repli automatique sur CPU si indisponible)';
  const b = $('btnBench'); if (b) b.disabled = isBusy() || GB.running || EXS.running;
  if (typeof mobDev === 'function') mobDev();
}


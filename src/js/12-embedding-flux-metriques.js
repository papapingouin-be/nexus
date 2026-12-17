/* =====================================================================
   V3.11 — CHEMIN DES FLUX ET MÉTRIQUES RÉELLES (vue Embedding). Aucune valeur inventée : « — » tant que rien n'est mesuré.
   ① SOURCE → ② TEXTE (passages) → ③ VECTEURS (encodeur, appareil réel) → ④ DESTINATION (page ou IndexedDB).
   ===================================================================== */
let encDevPref = 'wasm'; try { if (localStorage.getItem('nexus.encDevice') === 'webgpu') encDevPref = 'webgpu'; } catch {}
let FP = null;   // dernier passage dans le chemin : {mode, run, step, src, n, done, dim, ms, fwd, how, dst, err}
function encDevText(dv) {
  if (!dv) return '—';
  if (dv.used !== 'webgpu') return 'CPU · WASM · 1 thread';
  const a = dv.adapter || {}, soft = a.fallback || /swiftshader/i.test(a.description + ' ' + a.architecture + ' ' + a.vendor);
  return 'GPU · WebGPU · ' + ([a.vendor, a.architecture].filter(Boolean).join(' ') || 'adaptateur sans nom') + (soft ? ' (adaptateur logiciel, pas un vrai GPU)' : '');
}
function encFbHtml(t) {   // raison du repli : partie fixe traduite, réponses exactes du navigateur affichées telles quelles
  const m = /^(.*?) · essais : (.*)$/.exec(t), c = /^(création de la session WebGPU impossible :) (.*)$/.exec(t);
  return m ? '<span>' + esc(m[1]) + '</span> · <span>essais :</span> <code>' + esc(m[2]) + '</code>' : c ? '<span>' + esc(c[1]) + '</span> <code>' + esc(c[2]) + '</code>' : '<span>' + esc(t) + '</span>';
}
function embSrcInfo() {
  const d = EMB_SRC.kind === 'doc' ? dDocOf(EMB_SRC.id) : null;
  return d ? {name: d.name, chars: d.text.length} : {name: 'Texte saisi', chars: $('eTexts').value.length, typed: true};
}

/* V3.10 : destination Index · RAG. Source document → son texte entier ; Texte saisi → le texte de la zone, comme un document. */
function embAnimate() {
  const r = E.last?.res[E.sel]; if (!r) return;
  const steps = [['eTokSt', 'eEncSt', r.T + ' IDs', 'ctx'], ['eEncSt', 'eHidSt', '[' + r.dims.join('×') + ']', 'data'], ['eHidSt', 'ePoolSt', 'moyenne', 'data'], ['ePoolSt', 'eNormSt', '|v|=' + fmt(r.normPre, 2), 'data'], ['eNormSt', 'eVecSt', r.dim + ' dim', 'out'], ['eVecSt', 'eSimBox', 'cos', 'out']];
  steps.forEach(([a, b, t, k], i) => later(() => { fly(t, a, b, k, 520); if (i === 0) fly('W', 'eCellW', 'eEncSt', 'weight', 520); }, i * 420));
}
function renderEmb() {
  if (S.view !== 'embed') return;
  renderEmbStorage(); renderEmbRam(); renderEmbPipe(); renderEmbSim();
  $('eRun').disabled = E.phase !== 'ready' || X.busy || (EMB_DST === 'index' && !colById(EMB_COL));
  { const C = colById(EMB_COL); $('eRun').innerHTML = EMB_DST === 'index' ? '<span>▶ Indexer dans</span> <code>' + esc(C ? C.name : '?') + '</code>' : '▶ Encoder';
    $('eRun').title = EMB_DST === 'index' ? 'Mode Production : les textes cochés sont découpés, vectorisés et enregistrés dans la collection de destination' : 'Mode Expérimentation : rien n\'est enregistré'; }
  $('eTexts').disabled = encBusy();
  const p = packById(E.loaded || encActive);
  const pre = p?.enc?.prefix || {}; const hasPre = !!(pre.query || pre.passage);
  $('eRole').disabled = encBusy() || !hasPre;
  [...$('eRole').options].forEach(o => { o.textContent = o.value === 'none' ? 'sans préfixe' : (pre[o.value] ? '« ' + pre[o.value] + '»' : o.value + ' (aucun préfixe)'); });
  $('ePhase').textContent = '● ' + (E.label || 'VEILLE'); $('ePhase').className = E.phase === 'error' ? 'err' : encBusy() ? 'busy' : '';
  $('eBtnArch').disabled = !E.loaded;
  if (E.phase === 'idle' && !E.loaded) {
    const q = packById(encActive);
    if (!q) embHint('Choisissez un encodeur dans Modèles et moteurs → Texte vers vecteur.');
    else if (!totalBytes()) embHint('Étape 1 : STOCKAGE → Gérer → importer le dossier (runtime à la racine, encodeur dans le sous-dossier minilm/ ou e5small/).');
    else if (q && missingFor(q).length) embHint(q.name + ' incomplet · manquant : ' + missingFor(q).join(', '), 'warn');
    else if (q) embHint('Étape 2 : Charger ' + q.name + ' (session indépendante du LLM).');
  }
}
function renderEmbStorage() {
  $('eFolder').textContent = dest ? dest.name : totalBytes() ? 'Fichiers importés' : 'Aucun dossier';
  $('eDiskMeta').textContent = bytes(totalBytes()) + ' connus';
  $('ePackLines').innerHTML = encPacks().map(p => {
    const st = E.loaded === p.id ? '<span class="ram">EN RAM</span>' : isComplete(p) ? '<span class="ok">complet · ' + (encWeight(p) === 'model.onnx' ? 'FP32' : 'INT8') + '</span>' : isPresent(p) ? '<span class="st">partiel</span>' : '<span class="st">absent</span>';
    return '<div class="packline" data-enc="' + p.id + '" style="cursor:pointer"><span>' + (p.id === encActive ? '▸ ' : '') + esc(p.name) + '</span>' + st + '</div>';
  }).join('') + '<div class="packline"><span>Runtime 3.8.1</span>' + (runtimeReady() ? '<span class="ok">complet</span>' : '<span class="st">' + RUNTIME.filter(n => rootFiles.get(n)).length + '/3</span>') + '</div>';
  document.querySelectorAll('[data-enc]').forEach(el => el.onclick = e => { e.stopPropagation(); if (E.loaded || encBusy()) return; encActive = el.dataset.enc; renderAll(); });
  const b = $('eBtnLoad'); const p = packById(encActive);
  if (E.loaded) { b.textContent = 'Décharger'; b.disabled = encBusy(); }
  else { b.textContent = 'Charger'; b.disabled = encBusy() || !p || !isComplete(p) || !runtimeReady(); b.title = p && missingFor(p).length ? 'Manquant : ' + missingFor(p).join(', ') : 'Charger ' + (p?.name || ''); }
  $('eTransfer').textContent = E.phase === 'loading' ? 'stockage → RAM' : E.loaded ? 'session prête' : 'hors session';
}
function renderEmbRam() {
  if (S.view !== 'embed') return;
  const I = E.info; const vecB = E.last ? E.last.res.reduce((s, r) => s + r.vec.byteLength, 0) : 0;
  $('eRamMeta').innerHTML = 'Alloué · WASM de l\'encodeur : <b style="color:#e8f6fb">' + (E.wasm == null ? '—' : bytes(E.wasm)) + '</b> ' + (E.wasm == null ? T.nd : T.obs) + (S.wasm != null ? ' · LLM (autre worker) : ' + bytes(S.wasm) : '') + ' · Système : inconnu ' + T.nd;
  $('eVW').innerHTML = I ? bytes(I.size) + ' ' + T.obs + (I.params ? ' · ' + fmtP(I.params.total) + ' ' + T.est : '') : '—';
  $('eNW').textContent = I ? I.weight + ' · ' + I.dtype.toUpperCase() + (I.params ? ' · ≈ ' + fmt(8 * I.size / I.params.total, 1) + ' bits/param.' : '') : 'fichier ONNX de l\'encodeur';
  $('eVVec').innerHTML = E.last ? bytes(vecB) + ' ' + T.obs : '—';
  $('eNVec').textContent = E.last ? E.last.res.length + ' × ' + E.last.res[0].dim + ' × 4 o (float32), en mémoire de la page' : 'vecteurs calculés (page)';
  const pk = packById(E.loaded || encActive);
  $('eCellCfg').classList.toggle('ghostc', !E.loaded);   // V3.6 : valeurs de la fiche du modèle tant que rien n'est chargé
  $('eVCfg').textContent = pk?.enc ? 'moyenne masquée · L2' : '—';
  $('eNCfg').textContent = pk?.enc ? (E.loaded ? '' : 'd\'après la fiche du modèle, non chargé · ') + 'max ' + pk.enc.maxTokens + ' tokens · ' + (pk.enc.prefix?.query ? 'préfixes « query: » / « passage: »' : 'sans préfixe') + ' · ' + pk.enc.src : 'pooling, normalisation';
  const scale = Math.max(I ? I.size : 0, E.wasm || 0, vecB);
  $('eScaleEmpty').hidden = scale > 0;
  $('eScaleSegs').innerHTML = scale ? [[I ? I.size : 0, 'var(--purple)', 'Poids (fichier ONNX)'], [vecB, 'var(--green)', 'Vecteurs (page)']].map(([v, c, n]) => '<i style="width:' + (100 * v / scale) + '%;background:' + c + '" title="' + esc(n + ' · ' + bytes(v)) + '"></i>').join('') : '';
  const fr = $('eScaleWasm'); fr.hidden = !(E.wasm && scale); if (!fr.hidden) fr.style.width = (100 * E.wasm / scale) + '%';
}
const heatColor = (v, m) => { const x = Math.max(-1, Math.min(1, v / (m || 1))); return x >= 0 ? 'rgba(255,179,71,' + (0.12 + 0.88 * x).toFixed(3) + ')' : 'rgba(57,220,255,' + (0.12 - 0.88 * x).toFixed(3) + ')'; };
function vecBars(v, n = 48) { const k = Math.min(n, v.length); let m = 1e-9; for (let i = 0; i < k; i++) m = Math.max(m, Math.abs(v[i])); let h = ''; for (let i = 0; i < k; i++) { const x = v[i] / m; h += '<b title="dim ' + i + ' : ' + v[i].toFixed(5) + '"><i style="height:' + (50 * Math.abs(x)).toFixed(1) + '%;' + (x >= 0 ? 'bottom:50%' : 'top:50%') + ';background:' + (x >= 0 ? 'var(--amber)' : 'var(--cyan)') + '"></i></b>'; } return h; }
/* V3.6 : flux Source → Outil → Destination. Seules les options réellement disponibles sont actives ;
   les autres sont grisées « non implémenté ». L'état de la chaîne lit E (encodeur), encActive et ragBlocker(). */

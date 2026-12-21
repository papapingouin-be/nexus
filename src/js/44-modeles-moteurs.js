const AVV = {lib: null, tts: null, ctx: null, src: null, raf: 0, playing: false};   /* tts : Kokoro chargé dans la page (52) */
/* =====================================================================
   NEXUS 6.0 · « Modèles et moteurs » : l'unique endroit où l'on choisit
   la transformation, le modèle, le moteur et la cible de calcul, puis où l'on charge.
   Visuel : maquette de référence de Lo (11-modeles-moteurs-6-0.css), sans dégradation.
   Données : état réel du moteur. Rien n'est simulé :
   - tailles des poids = taille des fichiers .onnx présents (OBS) ;
   - capacité WASM = mémoire linéaire relevée par le worker (OBS) ; travail = capacité − poids (EST) ;
   - threads = valeur lue dans la session (OBS) ou demandée au prochain chargement ;
   - charge CPU/GPU, RAM totale, VRAM : non accessibles depuis le navigateur (N.D.).
   Les commandes passent par les fonctions existantes (modSetChoice, altSetEngine, devSel, encDevPref,
   loadModel, encLoad, specLoad…) : aucun second chemin de chargement.
   ===================================================================== */
const MM_TASKS = [
  {id: 'stt', label: 'Parole → texte', icons: ['i-wave', 'i-text'], kind: 'STT', artIn: 'audio', artOut: 'sheet', inName: 'Signal audio', outName: 'Transcription'},
  {id: 'txt', label: 'Texte → texte', icons: ['i-text', 'i-text'], kind: 'LLM', artIn: 'sheet', artOut: 'sheet', inName: 'Demande', outName: 'Réponse'},
  {id: 'vis', label: 'Image → texte', icons: ['i-image', 'i-text'], kind: 'Vision', artIn: 'picture', artOut: 'sheet', inName: 'Image', outName: 'Description'},
  {id: 'tts', label: 'Texte → parole', icons: ['i-text', 'i-wave'], kind: 'TTS', artIn: 'sheet', artOut: 'audio', inName: 'Texte', outName: 'Voix de synthèse'},
  {id: 'enc', label: 'Texte → vecteur', icons: ['i-text', 'i-vector'], kind: 'Embedding', artIn: 'sheet', artOut: 'embedding', inName: 'Passages', outName: 'Vecteurs'},
  {id: 'img', label: 'Texte → image', icons: ['i-text', 'i-image'], kind: 'Image', artIn: 'sheet', artOut: 'picture', inName: 'Consigne', outName: 'Image générée'},
];
const MM_ENGINES = [
  {id: 'onnx', value: 'local', name: 'ONNX Runtime', fmt: 'ONNX', note: 'Transformers.js · fichiers du dossier'},
  {id: 'wllama', value: 'alt-wllama', name: 'wllama', fmt: 'GGUF', note: 'llama.cpp en WASM · iframe isolée'},
  {id: 'webllm', value: 'alt-webllm', name: 'WebLLM', fmt: 'MLC', note: 'MLC · WebGPU · iframe isolée'},
  {id: 'mediapipe', value: null, name: 'MediaPipe LLM', fmt: 'LiteRT', note: 'non intégré à NEXUS'},
];
const MM = {task: 'txt', sig: {}, pop: null};
try { const t = localStorage.getItem('nexus.mmTask'); if (MM_TASKS.some(x => x.id === t)) MM.task = t; } catch {}
const mmTask = (id = MM.task) => MM_TASKS.find(t => t.id === id);
const mmIco = (id, cls = 'mm-ico') => '<svg class="' + cls + '" aria-hidden="true"><use href="#mm-' + id + '"></use></svg>';
const mmTag = k => '<i class="mm-t ' + k + '">' + ({obs: 'OBS', est: 'EST', nd: 'N.D.', ill: 'ILL'})[k] + '</i>';
const mmMo = n => n == null ? '—' : bytes(n);
const mmShort = p => p ? p.name.split(' · ')[0] : 'Aucun';
const mmHasGpu = () => !!navigator.gpu;

/* ---------- état réel, par transformation ---------- */
function mmCandidates(t) {
  if (t.id === 'txt') { const e = altEngineValue(); return e === 'local' ? PACKS.filter(p => p.kind === 'LLM' && !isAltPack(p)) : [packById(e)]; }
  return PACKS.filter(p => p.kind === t.kind);
}
function mmCurrentId(t) {
  if (t.id === 'txt') return TXT_NONE ? '' : activeId;
  if (t.id === 'enc') return encActive;
  if (MOD_CHOICE[t.id] === '') return '';
  return slotPack(t.id)?.id || MOD_CHOICE[t.id] || (t.id === 'img' ? 'janus' : SPEC_TASK[t.id]?.pack) || '';
}
const mmUsable = p => !!p && (isAltPack(p) || (runtimeReady() && isComplete(p)));
function mmState(t) {
  if (t.id === 'txt') return txtState();
  if (t.id === 'enc') return modState({id: 'enc'});
  if (t.id === 'img') return MOD_CHOICE.img === '' ? {code: 'aucun', text: 'aucun modèle choisi'} : imgState();
  return specState(t.id);
}
const mmIsLoaded = t => ['en mémoire', 'calcul'].includes(mmState(t).code);
const mmIsLoading = t => mmState(t).code === 'chargement';
function mmLocked(t) {
  if (t.id === 'txt') return !!(S.loaded || isBusy());
  if (t.id === 'enc') return !!(E.loaded || encBusy());
  if (t.id === 'img') return !!IMG.w;
  return !!(SPEC[t.id] && (SPEC[t.id].w || SPEC[t.id].phase === 'loading'));
}
function mmEngineId(t) {
  if (t.id !== 'txt') return 'onnx';
  const v = altEngineValue(); return v === 'alt-wllama' ? 'wllama' : v === 'alt-webllm' ? 'webllm' : 'onnx';
}
/* Appareil : celui de la session si le modèle est chargé, sinon celui du prochain chargement. */
function mmDevice(t) {
  const eng = mmEngineId(t);
  if (t.id === 'txt') {
    if (S.loaded && S.device) return {dev: S.device.used === 'webgpu' ? 'webgpu' : 'wasm', live: true, fallback: S.device.fallback, adapter: S.device.adapter};
    return {dev: eng === 'wllama' ? 'wasm' : eng === 'webllm' ? 'webgpu' : devSelDevice(), live: false};
  }
  if (t.id === 'enc') {
    if (E.loaded && E.dev) return {dev: E.dev.used === 'webgpu' ? 'webgpu' : 'wasm', live: true, fallback: E.dev.fallback, adapter: E.dev.adapter};
    return {dev: encDevPref === 'webgpu' ? 'webgpu' : 'wasm', live: false};
  }
  if (t.id === 'img') return {dev: 'webgpu', live: mmIsLoaded(t)};
  return {dev: 'wasm', live: mmIsLoaded(t)};
}
function mmTargets(t) {
  const eng = mmEngineId(t), gpu = mmHasGpu(), noGpu = 'WebGPU absent sur ce navigateur';
  if (t.id === 'txt' && eng === 'wllama') return {cpu: {ok: true}, gpu: {ok: false, why: 'wllama : CPU uniquement'}};
  if (t.id === 'txt' && eng === 'webllm') return {cpu: {ok: false, why: 'WebLLM : WebGPU uniquement'}, gpu: {ok: gpu, why: gpu ? '' : noGpu}};
  if (t.id === 'txt' || t.id === 'enc') return {cpu: {ok: true}, gpu: {ok: gpu, why: gpu ? '' : noGpu}};
  if (t.id === 'img') return {cpu: {ok: false, why: 'Janus-Pro : WebGPU requis'}, gpu: {ok: gpu, why: gpu ? '' : noGpu}};
  return {cpu: {ok: true}, gpu: {ok: false, why: 'NEXUS exécute ce modèle en WASM'}};
}
/* Poids : somme des fichiers .onnx / .onnx_data présents (taille mesurée par le navigateur). */
function mmWeights(p) {
  if (!p || isAltPack(p)) return null;
  let n = 0; for (const [f] of p.urls) if (/\.onnx(_data)?$/.test(f)) n += fileOf(p, f)?.size || 0;
  return n || null;
}
function mmWasm(t) {
  if (t.id === 'txt') return S.loaded ? S.wasm ?? null : null;
  if (t.id === 'enc') return E.loaded ? E.wasm ?? null : null;
  if (SPEC[t.id]) return SPEC[t.id].w ? SPEC[t.id].wasm ?? null : null;
  return null;
}
function mmThreads(t) {
  const d = mmDevice(t);
  if (d.dev === 'webgpu') return {n: 1, obs: false, note: 'le CPU prépare et commande le GPU'};
  if (t.id === 'txt') {
    if (S.loaded && S.device?.threads) return {n: S.device.threads.used || 1, obs: true, req: S.device.threads.requested};
    if (mmEngineId(t) === 'wllama') return {n: ALT_CFG.threads || 1, obs: false};
    return {n: thrPref, obs: false};
  }
  if (t.id === 'enc') return {n: 1, obs: false};
  return {n: null, obs: false};
}
const mmOthers = t => modLoadedList().filter(n => {
  const p = packById(mmCurrentId(t));
  return !(mmIsLoaded(t) && ((t.id === 'txt' && /^LLM/.test(n)) || (t.id === 'enc' && n === 'encodeur') || (SPEC_NAME[t.id] && n === SPEC_NAME[t.id]) || (t.id === 'img' && n === 'Janus-Pro-1B') || (p && n.includes(p.name))));
});

/* ---------- commandes : elles passent par les fonctions existantes ---------- */
function mmSetModel(t, id) {
  if (mmLocked(t)) return;
  if (t.id === 'txt') {
    if (!id) { modSetChoice('txt', ''); return; }
    if (isAltPack(packById(id))) { altSetEngine(id); return; }
    if (altEngineValue() !== 'local') altSetEngine('local');
    if (TXT_NONE) { TXT_NONE = false; try { localStorage.setItem('nexus.txtNone', '0'); } catch {} }
    modSetChoice('txt', id); return;
  }
  if (t.id === 'enc') { encActive = id; renderAll(); return; }
  modSetChoice(t.id, id);
}
function mmSetEngine(t, value) {
  if (t.id !== 'txt' || !value || mmLocked(t)) return;
  if (TXT_NONE && value === 'local') { TXT_NONE = false; try { localStorage.setItem('nexus.txtNone', '0'); } catch {} }
  altSetEngine(value);
}
function mmSetTarget(t, dev) {
  if (mmLocked(t)) return;
  if (t.id === 'txt' && mmEngineId(t) === 'onnx') { const s = $('devSel'); s.value = dev; s.dispatchEvent(new Event('change')); renderAll(); return; }
  if (t.id === 'enc') { encDevPref = dev; try { localStorage.setItem('nexus.encDevice', dev); } catch {} renderAll(); }
}
function mmLoad(t) {
  const p = packById(mmCurrentId(t));
  if (!mmUsable(p)) return;
  if (t.id === 'txt') { if (!S.loaded && !isBusy()) loadModel(); }
  else if (t.id === 'enc') { if (!E.loaded && !encBusy()) encLoad(); }
  else { if (MOD_CHOICE[t.id] === undefined) MOD_CHOICE[t.id] = p.id; specLoad(t.id); }
  renderAll();
}
function mmUnload(t) {
  if (t.id === 'txt') { if (S.loaded && !isBusy()) unloadModel(); }
  else if (t.id === 'enc') { if (E.loaded && !encBusy()) encUnload(); }
  else if (t.id === 'img') imgUnload();
  else specUnload(t.id);
  renderAll();
}
function mmOpen(task, packId) {
  if (task && mmTask(task)) { MM.task = task; try { localStorage.setItem('nexus.mmTask', task); } catch {} }
  if (packId) mmSetModel(mmTask(), packId);
  switchView('models');
  mmRender(true);
}

/* ---------- rendu : panneau de configuration ---------- */
function mmControlsHtml() {
  const t = mmTask(), locked = mmLocked(t), cur = mmCurrentId(t), eng = mmEngineId(t), dv = mmDevice(t), tg = mmTargets(t);
  const tasks = MM_TASKS.map(x => {
    // La coche suit la catégorie ouverte. La couleur suit le choix effectif, même dans une autre catégorie.
    const id = mmCurrentId(x), pack = packById(id), st = mmState(x).code;
    const loading = st === 'chargement' || (x.id === 'txt' && S.phase === 'loading');
    const loaded = st === 'en mémoire' || st === 'calcul';
    const state = !id ? '' : st === 'erreur' ? 'error' : loading ? 'loading' : loaded ? 'loaded' : mmUsable(pack) ? 'selected' : '';
    const status = {selected: 'Modèle sélectionné', loaded: 'Modèle chargé', loading: 'Chargement', error: 'Erreur'}[state];
    const title = status ? status + ' · ' + mmShort(pack) : id ? 'Modèle indisponible' : 'Aucun modèle';
    return '<label class="mm-choice mm-type" data-state="' + state + '" title="' + esc(title) + '"><input class="mm-sr" type="radio" name="mmTask" value="' + x.id + '" aria-label="' + esc(x.label + ' · ' + title) + '"' + (x.id === t.id ? ' checked' : '') + '>' +
      '<span class="mm-pictos">' + mmIco(x.icons[0]) + mmIco('i-right') + mmIco(x.icons[1]) + '</span><span>' + esc(x.label) + '</span>' +
      '<span class="mm-tick">' + mmIco('i-tick') + '</span></label>';
  }).join('');
  /* 02 · modèles : présents = choisissables ; absents = proposés au téléchargement */
  /* Liste courte : modèles présents + modèle choisi ; les autres sont résumés en une ligne vers Téléchargement. */
  const all = mmCandidates(t), shown = all.filter(p => mmUsable(p) || p.id === cur || all.length <= 2), rest = all.filter(p => !shown.includes(p));
  const models = shown.map(p => {
    const ok = mmUsable(p), meta = isAltPack(p) ? 'réseau' : ok ? bytes(packBytes(p)) : '';
    if (!ok) return '<div class="mm-choice mm-option mm-model mm-unavailable"><b>' + esc(mmShort(p)) + '</b>' + (runtimeReady() || isComplete(p) ? '' : '') +
      '<button type="button" class="mm-go" data-mmdl="' + esc(p.id) + '" title="Ouvrir Téléchargement sur ce modèle">' + (isComplete(p) ? 'runtime manquant ›' : 'Télécharger ›') + '</button></div>';
    return '<label class="mm-choice mm-option mm-model" title="' + esc(p.name + (p.note ? ' · ' + p.note : '')) + '"><input class="mm-sr" type="radio" name="mmModel" value="' + esc(p.id) + '"' + (p.id === cur ? ' checked' : '') + (locked ? ' disabled' : '') + '><b>' + esc(mmShort(p)) + '</b>' + (p.id === KOKORO_ID ? mmLangLink() : '') + '<span class="mm-meta">' + esc(meta) + '</span></label>';
  }).join('') + (rest.length ? '<div class="mm-choice mm-option mm-model mm-more"><span>' + rest.length + ' autre' + (rest.length > 1 ? 's' : '') + ' modèle' + (rest.length > 1 ? 's' : '') + ' au catalogue</span><button type="button" class="mm-go" data-mmdl="' + esc(rest[0].id) + '" title="' + esc(rest.map(mmShort).join(', ')) + '">Téléchargement ›</button></div>' : '') + ('<label class="mm-choice mm-option mm-model"><input class="mm-sr" type="radio" name="mmModel" value=""' + (cur === '' ? ' checked' : '') + (locked ? ' disabled' : '') + '><b>Aucun</b><span class="mm-meta">rien ne se charge</span></label>');
  const modelHint = locked ? 'Décharger le modèle pour en changer.' : !runtimeReady() && t.id !== 'txt' ? 'Runtime Transformers.js absent : il se télécharge dans Téléchargement.' : t.id === 'txt' && eng !== 'onnx' ? 'Le moteur ' + (eng === 'wllama' ? 'wllama' : 'WebLLM') + ' prend Qwen3 sur le réseau (cache du navigateur).' : 'Taille : fichiers présents dans le dossier.';
  /* 03 · moteurs : tous visibles ; ceux qui ne servent pas cette transformation restent verrouillés */
  const engines = MM_ENGINES.map(e => {
    const can = e.value && (t.id === 'txt' || e.id === 'onnx');
    const why = !e.value ? e.note : !can ? 'Texte → texte seulement' : e.id === 'webllm' && !mmHasGpu() ? 'WebGPU absent' : '';
    if (!can || (e.id === 'webllm' && !mmHasGpu())) return '<div class="mm-choice mm-option mm-engine mm-unavailable" title="' + esc(e.note) + '"><b>' + esc(e.name) + '</b>' + mmIco('i-lock') + '<span class="mm-why">' + esc(why) + '</span><span class="mm-meta">' + e.fmt + '</span></div>';
    return '<label class="mm-choice mm-option mm-engine" title="' + esc(e.note) + '"><input class="mm-sr" type="radio" name="mmEngine" value="' + e.value + '"' + (e.id === eng ? ' checked' : '') + (locked || t.id !== 'txt' ? ' disabled' : '') + '><b>' + esc(e.name) + '</b><span class="mm-meta">' + e.fmt + '</span></label>';
  }).join('');
  const engHint = t.id === 'txt' ? 'Le moteur détermine le format du fichier utilisé.' : 'wllama et WebLLM sont proposés en mode Texte → texte.';
  /* 04 · cible de calcul */
  const dev = (k, d) => {
    const o = tg[k], on = dv.dev === d;
    if (!o.ok) return '<div class="mm-choice mm-device' + (k === 'gpu' ? ' mm-gpu' : '') + ' mm-unavailable" title="' + esc(o.why) + '">' + mmIco('i-lock') + '<span><b>' + (k === 'gpu' ? 'GPU' : 'CPU') + '</b><small>' + esc(o.why) + '</small></span></div>';
    const fixed = locked || !(t.id === 'enc' || (t.id === 'txt' && mmEngineId(t) === 'onnx'));
    return '<label class="mm-choice mm-device' + (k === 'gpu' ? ' mm-gpu' : '') + '"><input class="mm-sr" type="radio" name="mmTarget" value="' + d + '"' + (on ? ' checked' : '') + (fixed && !on ? ' disabled' : '') + '>' + mmIco(k === 'gpu' ? 'i-gpu' : 'i-cpu') + '<span><b>' + (k === 'gpu' ? 'GPU' : 'CPU') + '</b><small>' + (k === 'gpu' ? 'WebGPU' : 'WASM') + '</small></span></label>';
  };
  let fine = '';
  if (t.id === 'txt' && eng === 'onnx') {
    const N = hwCoreCount(), th = mmThreads(t), dis = locked || dv.dev === 'webgpu';
    fine = '<div class="mm-fine"><span>Threads WASM</span><select id="mmThr" aria-label="Threads WASM"' + (dis ? ' disabled' : '') + '>' + Array.from({length: N}, (_, i) => '<option value="' + (i + 1) + '"' + ((S.loaded ? th.req || th.n : thrPref) === i + 1 ? ' selected' : '') + '>' + (i + 1) + '</option>').join('') + '</select><span>sur ' + N + ' cœurs logiques</span></div>';
  } else if (t.id === 'txt') fine = '<div class="mm-fine"><button type="button" class="mm-link" data-mmalt>Réglages du moteur (URL GGUF, MLC, n_ctx, threads)</button></div>';
  const devHint = dv.live && dv.fallback ? 'GPU demandé, repli sur CPU : ' + dv.fallback : locked ? 'Décharger le modèle pour changer de cible.' : t.id === 'txt' && eng === 'onnx' ? 'WebGPU : repli automatique sur CPU si le GPU refuse la session.' : '';
  return '<section><fieldset><legend class="mm-selection"><span class="mm-num">01</span> Entrée et sortie</legend><div class="mm-pick">' + tasks + '</div></fieldset></section>' +
    '<section><fieldset><legend class="mm-selection"><span class="mm-num">02</span> Modèle</legend><div class="mm-options">' + models + '</div><p class="mm-hint">' + esc(modelHint) + '</p></fieldset></section>' +
    '<section><fieldset><legend class="mm-selection"><span class="mm-num">03</span> Moteur d’inférence</legend><div class="mm-options">' + engines + '</div><p class="mm-hint">' + esc(engHint) + '</p></fieldset></section>' +
    '<section><fieldset><legend class="mm-selection"><span class="mm-num">04</span> Cible de calcul</legend><div class="mm-pick">' + dev('cpu', 'wasm') + dev('gpu', 'webgpu') + '</div>' + fine + (devHint ? '<p class="mm-hint">' + esc(devHint) + '</p>' : '') + '</fieldset></section>' +
    '';   // 05 · action : barre fixe (mmActionHtml)
}
/* Barre d'action, toujours visible en bas du panneau : état réel du modèle choisi et action principale. */
function mmActionHtml() {
  const t = mmTask(), cur = mmCurrentId(t), st = mmState(t), p = packById(cur), cls = st.code === 'en mémoire' || st.code === 'calcul' ? 'mm-ok' : st.code === 'chargement' ? 'mm-warn' : st.code === 'erreur' ? 'mm-bad' : '';
  const lbl = MOD_LABEL[st.code] || st.code;
  let act;
  if (!cur) act = '<button type="button" class="mm-btn" disabled>Charger en mémoire</button>';
  else if (mmIsLoaded(t)) act = '<button type="button" class="mm-btn mm-quiet" data-mmact="unload"' + (st.code === 'calcul' || (t.id === 'txt' && isBusy()) ? ' disabled' : '') + '>Décharger</button>';
  else if (st.code === 'chargement') act = '<button type="button" class="mm-btn" disabled>Chargement…</button>';
  else if (!mmUsable(p)) act = '<button type="button" class="mm-btn" data-mmdl="' + esc(cur) + '">Télécharger ›</button>';
  else act = '<button type="button" class="mm-btn" data-mmact="load"' + ((t.id === 'txt' && isBusy()) || (t.id === 'enc' && encBusy()) || (t.id === 'img' && !mmHasGpu()) ? ' disabled' : '') + '>Charger en mémoire</button>';
  const go = !mmIsLoaded(t) ? '' : '<button type="button" class="mm-btn mm-quiet" data-mmgo="infer">Exécution ›</button>' + (t.id === 'enc' ? '<button type="button" class="mm-btn mm-quiet" data-mmgo="embed">Embedding ›</button>' : '');
  return '<div class="mm-act"><div class="mm-state ' + cls + '"><b>' + esc(cur ? lbl.charAt(0).toUpperCase() + lbl.slice(1) : 'Aucun modèle') + '</b><br>' + esc(cur ? st.text : 'rien ne sera chargé') + '</div>' + act + go + '</div>';
}

/* ---------- rendu : parcours et infrastructure ---------- */
function mmInput(t) {
  const q = s => '<span class="mm-quote">« ' + esc(s.length > 46 ? s.slice(0, 45) + '…' : s) + ' »</span>';
  const pr = ($('prompt')?.value || '').trim();
  if (t.id === 'stt') return MEDIA.kind === 'son' && MEDIA.name ? [MEDIA.name, 'fichier choisi dans Exécution'] : ['Micro ou fichier', '<span class="mm-dim">aucun son choisi</span>'];
  if (t.id === 'vis') return MEDIA.kind === 'image' && MEDIA.name ? [MEDIA.name, 'image choisie dans Exécution'] : ['Image', '<span class="mm-dim">aucune image choisie</span>'];
  if (t.id === 'txt' || t.id === 'img') return [t.inName, pr ? q(pr) : '<span class="mm-dim">zone de saisie vide</span>'];
  if (t.id === 'tts') return ['Texte', 'la réponse du LLM'];
  return ['Passages', DOCS.length ? DOCS.length + ' document(s) dans la bibliothèque' : '<span class="mm-dim">bibliothèque vide</span>'];
}
function mmOutput(t) {
  const out = ($('output')?.textContent || '').trim();
  if (t.id === 'txt' && out && S.runs.length) return '<span class="mm-quote">« ' + esc(out.length > 46 ? out.slice(0, 45) + '…' : out) + ' »</span>';
  return {stt: 'texte, ajouté à la demande', vis: 'texte en anglais', tts: 'échantillons audio', enc: 'un vecteur par passage', img: 'pixels', txt: '<span class="mm-dim">aucune réponse pour l’instant</span>'}[t.id];
}
function mmBoardHtml() {
  const t = mmTask(), p = packById(mmCurrentId(t)), eng = MM_ENGINES.find(e => e.id === mmEngineId(t)), d = mmDevice(t), gpu = d.dev === 'webgpu';
  const loaded = mmIsLoaded(t), busy = mmState(t).code === 'calcul', w = mmWeights(p), cap = mmWasm(t), th = mmThreads(t), N = hwCoreCount();
  const [inName, inCap] = mmInput(t);
  const node = (role, pop, art, name, cap2, cable) => '<div class="mm-node"><h3 class="mm-role"><button type="button" data-mmpop="' + pop + '">' + role + '<span aria-hidden="true" class="mm-info">i</span></button></h3>' +
    '<div class="mm-art" aria-hidden="true"><svg class="mm-artwork" viewBox="0 0 200 160" aria-hidden="true"><use href="#mm-' + art + '"></use></svg>' + (cable ? '<span class="mm-cable"><i></i></span>' : '') + '</div>' +
    '<strong>' + name + '</strong><div class="mm-caption">' + cap2 + '</div></div>';
  const fmtTxt = p ? (isAltPack(p) ? eng.fmt + ' · réseau' : eng.fmt + ' · ' + (w ? bytes(w) : 'fichiers absents')) : 'aucun modèle';
  const devTxt = gpu ? 'WebGPU · GPU' : 'WASM · CPU';
  const flow = '<div class="mm-flow">' +
    node('Entrée', 'prepare', t.artIn, esc(inName), inCap, true) +
    node('Modèle', 'weights', 'layers', esc(p ? mmShort(p) : 'Aucun'), esc(fmtTxt), true) +
    node('Moteur', 'engine', 'runtime', esc(eng.name), esc(devTxt) + (d.live && d.fallback ? ' · <span class="mm-dim">repli</span>' : ''), true) +
    node('Sortie', 'result', t.artOut, esc(t.outName), mmOutput(t), false) + '</div>';
  const junction = '<div class="mm-junction" aria-hidden="true"><div class="mm-wire mm-leftwire' + (gpu ? ' mm-offline' : '') + '"><span>WASM</span><i></i></div><div class="mm-wire mm-rightwire' + (gpu ? '' : ' mm-offline') + '"><span>WebGPU</span><i></i></div></div>';
  /* CPU */
  const cpuOn = !gpu && loaded, cpuStatus = !p ? 'Au repos' : gpu ? (loaded ? 'Appui' : 'Au repos') : busy ? 'Calcul' : loaded ? 'Actif' : 'Prévu';
  const nChips = Math.min(N, 16), lit = gpu ? (loaded ? 1 : 0) : th.n || 0;
  const chips = Array.from({length: nChips}, (_, i) => '<span class="' + (i < lit ? (loaded ? 'mm-busy' : 'mm-plan') : '') + '">' + String(i + 1).padStart(2, '0') + '</span>').join('');
  const last = S.runs.length ? S.runs[S.runs.length - 1] : null;
  const rate = t.id === 'txt' && !gpu && last && last.dec ? '<span>Débit <b class="mm-load">' + fmt(last.dec, 1) + ' tok/s</b>' + mmTag('obs') + '</span>' : '<span title="Le navigateur ne donne pas la charge du processeur">Charge <b class="mm-load">N.D.</b></span>';
  const thrTxt = gpu ? '<b>1 thread</b> de commande' : th.n ? '<b>' + thrPlural(th.n) + '</b>' + (th.obs ? mmTag('obs') : loaded ? '' : ' <small>prévus</small>') : '<b>threads</b> ' + mmTag('nd');
  const ramBudget = cap ? bytes(cap) : '—';
  let meter, legend;
  if (gpu) {
    meter = '<div class="mm-meter mm-idle" aria-hidden="true"></div>';
    legend = '<p class="mm-legend">Le CPU prépare les données en RAM. Les poids vont en VRAM.</p>';
  } else if (cap && w) {
    const wp = Math.min(100, 100 * w / cap), sp = Math.max(0, 100 - wp);
    meter = '<div class="mm-meter" aria-hidden="true" style="--w:' + wp.toFixed(2) + '%;--scratch:' + sp.toFixed(2) + '%"><i></i><i></i></div>';
    legend = '<div class="mm-legend"><span>Poids <b>' + bytes(w) + '</b>' + mmTag('obs') + '</span><span>Travail <b>' + bytes(Math.max(0, cap - w)) + '</b>' + mmTag('est') + '</span><span>Libre <b class="mm-nd">N.D.</b></span></div>';
  } else if (w) {
    meter = '<div class="mm-meter mm-np" title="Capacité inconnue : barre hachurée, pas à l’échelle" aria-hidden="true" style="--w:' + (loaded ? 100 : 62) + '%;--scratch:0%"><i></i><i></i></div>';
    legend = '<div class="mm-legend"><span>' + (loaded ? 'Poids' : 'Poids à charger') + ' <b>' + bytes(w) + '</b>' + mmTag('obs') + '</span><span>Travail <b class="mm-nd">N.D.</b></span><span>Capacité <b class="mm-nd">' + (loaded ? 'N.D.' : 'au chargement') + '</b></span></div>';
  } else {
    meter = '<div class="mm-meter mm-idle" aria-hidden="true"></div>';
    legend = '<p class="mm-legend">' + (p && isAltPack(p) ? 'Poids pris sur le réseau : taille non connue avant le chargement.' : 'Aucun poids présent pour ce modèle.') + '</p>';
  }
  const others = mmOthers(t);
  const cpu = '<article class="mm-hardware' + (cpuOn || (!gpu && p) ? '' : ' mm-sleep') + '"><h3>' + mmIco('i-cpu') + 'CPU <small>Processeur</small><button type="button" class="mm-info" data-mmpop="cores" aria-label="Comprendre le CPU">i</button><span class="mm-status">' + cpuStatus + '</span></h3>' +
    '<div class="mm-stats"><span>' + thrTxt + ' · ' + N + ' cœurs logiques' + mmTag('obs') + '</span>' + rate + '</div>' +
    '<div class="mm-chips" aria-hidden="true" style="grid-template-columns:repeat(' + nChips + ',1fr)">' + chips + '</div>' +
    '<div class="mm-bridge" aria-hidden="true">' + mmIco('i-exchange') + '</div>' +
    '<div class="mm-memory"><h3>' + mmIco('i-ram') + 'RAM <small>Mémoire système</small><button type="button" class="mm-info" data-mmpop="budget" aria-label="Comprendre la mémoire">i</button><span class="mm-amount"><small>Capacité WASM</small>' + ramBudget + '</span></h3>' + meter + legend +
    (others.length ? '<p class="mm-legend" style="margin-top:6px">Aussi en mémoire : ' + esc(others.join(', ')) + '</p>' : '') + '</div></article>';
  /* GPU */
  const ad = d.adapter, gpuOn = gpu && loaded, gStatus = !mmHasGpu() ? 'Absent' : gpuOn ? (busy ? 'Calcul' : 'Actif') : gpu && p ? 'Prévu' : 'Au repos';
  const gStats = !mmHasGpu() ? 'WebGPU absent sur ce navigateur.' : gpuOn ? '<span><b>Calcul parallèle</b> · ' + esc(ad ? adapterText(ad) : 'WebGPU') + (ad ? mmTag('obs') : '') + '</span><span>Charge <b class="mm-load">N.D.</b></span>' : gpu ? 'WebGPU choisi : le GPU recevra le calcul au chargement.' : 'Aucun calcul envoyé au GPU.';
  const blk = '<span>' + '<i></i>'.repeat(24) + '</span>';
  const gw = gpu && w ? w : null;
  const vMeter = gpuOn && gw ? '<div class="mm-meter mm-np" title="Capacité VRAM inconnue : barre hachurée, pas à l’échelle" aria-hidden="true" style="--w:100%;--scratch:0%"><i></i><i></i></div>' : '<div class="mm-meter mm-idle" aria-hidden="true"></div>';
  const vLegend = gpuOn ? '<div class="mm-legend"><span>Poids <b>' + (gw ? '≈ ' + bytes(gw) : 'N.D.') + '</b>' + mmTag(gw ? 'est' : 'nd') + '</span><span>Tampons <b class="mm-nd">N.D.</b></span><span>Capacité <b class="mm-nd">N.D.</b></span></div>'
    : '<p class="mm-legend">' + (gpu && p ? 'Au chargement, les poids' + (w ? ' (' + bytes(w) + ')' : '') + ' seront copiés vers le GPU.' : 'Aucun poids ni tampon alloué au GPU.') + '</p>';
  const gpuCard = '<article class="mm-hardware mm-graphics' + (gpuOn || (gpu && p) ? '' : ' mm-sleep') + '"><h3>' + mmIco('i-gpu') + 'GPU <small>Processeur graphique</small><button type="button" class="mm-info" data-mmpop="cores" aria-label="Comprendre le GPU">i</button><span class="mm-status">' + gStatus + '</span></h3>' +
    '<div class="mm-stats' + (gpuOn ? '' : ' mm-idle') + '">' + gStats + '</div>' +
    '<div class="mm-chips mm-blocks" aria-hidden="true">' + blk + blk + blk + blk + '</div>' +
    '<div class="mm-bridge" aria-hidden="true">' + mmIco('i-exchange') + '</div>' +
    '<div class="mm-memory"><h3>' + mmIco('i-ram') + 'VRAM <small>Mémoire graphique</small><button type="button" class="mm-info" data-mmpop="budget" aria-label="Comprendre la mémoire">i</button><span class="mm-amount">' + (gpuOn ? 'N.D.' : '—') + '</span></h3>' + vMeter + vLegend + '</div></article>';
  return flow + junction + '<div class="mm-machines">' + cpu + gpuCard + '</div>';
}
const MM_PREP = {stt: 'L’audio est converti en spectrogramme.', txt: 'La demande est découpée en tokens.', vis: 'L’image est redimensionnée puis découpée en régions.', tts: 'La phrase est convertie en sons élémentaires.', enc: 'Le texte est découpé en tokens.', img: 'La consigne est encodée en vecteurs.'};
const MM_DO = {stt: 'transcrit le message', txt: 'génère la réponse token par token', vis: 'décrit la scène en quelques mots', tts: 'synthétise la voix à partir de ces sons', enc: 'représente le sens du texte par une suite de nombres', img: 'construit l’image en plusieurs étapes'};
function mmLessonHtml() {
  const t = mmTask(), p = packById(mmCurrentId(t)), eng = MM_ENGINES.find(e => e.id === mmEngineId(t)), d = mmDevice(t), gpu = d.dev === 'webgpu', w = mmWeights(p), th = mmThreads(t), loaded = mmIsLoaded(t);
  if (!p) return 'Aucun modèle choisi pour <strong>' + esc(t.label) + '</strong> : rien ne sera chargé.';
  if (!mmUsable(p)) return 'Les fichiers de <strong>' + esc(mmShort(p)) + '</strong> ne sont pas dans le dossier. Ils se téléchargent depuis <strong>Téléchargement</strong>.';
  const wt = w ? '<span class="mm-weights">' + bytes(w) + ' de poids</span>' : '<span class="mm-weights">poids</span>';
  const where = gpu ? 'en VRAM' : 'en RAM', who = '<span class="mm-target">' + (gpu ? 'GPU' : 'CPU') + '</span>';
  const how = gpu ? ' via WebGPU. Le CPU prépare les données.' : th.n ? ' avec ' + thrPlural(th.n) + ' WASM.' : ' en WASM.';
  return esc(MM_PREP[t.id]) + ' <strong>' + esc(eng.name) + '</strong> ' + (loaded ? 'a chargé les ' : 'chargera les ') + wt + ' ' + where + '. Le ' + who + ' ' + esc(MM_DO[t.id]) + how +
    (d.live && d.fallback ? ' <span class="mm-dim">GPU demandé, repli sur CPU.</span>' : '');
}

/* ---------- fiches ⓘ : une seule popover, contenu calculé à l'ouverture ---------- */
const MM_SPECTRO = '<div class="mm-example"><div class="mm-label">Spectrogramme simplifié · fréquence ↑ · illustration ' + '<i class="mm-t ill">ILL</i></div><svg class="mm-spectrum" viewBox="0 0 400 86" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="mm-timbre" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#b388ff" stop-opacity=".1"/><stop offset=".6" stop-color="#25c8e8" stop-opacity=".52"/><stop offset="1" stop-color="#9dffff"/></linearGradient><pattern id="mm-timebins" width="4" height="86" patternUnits="userSpaceOnUse"><path d="M1 0v86" stroke="#051621" opacity=".6"/></pattern></defs><rect width="400" height="86" fill="#121e32"/><g fill="url(#mm-timbre)"><path d="M12 86V62l12-30 6 17 10-24 14 14 10-5 5 38 6-14 3 28ZM86 86V39l8-5 9 10 5-33 10 9 16-8 12 41 12-11 5 44ZM179 86l10-65 12 28 11 4 2-36 17 3 10 46 8-17 8 37ZM275 86V32l14 7 11 11 6-20 13 14 5-34 10 22 9 20 17-11 20 45Z"/></g><g fill="none" stroke="#bef8ff" stroke-width="2.3"><path id="mm-vowel" d="M17 76q32-20 52-1m19 2q20-18 40-7t31 3m29 0q1-3 15-2t35-5l11 6m32-2q18-11 39-2t48-3"/><use href="#mm-vowel" y="-8" opacity=".76"/><use href="#mm-vowel" y="-17" opacity=".41"/><use href="#mm-vowel" y="-26" opacity=".26"/></g><rect width="400" height="86" fill="url(#mm-timebins)"/></svg><div class="mm-scale"><span>0 s</span><span>Temps →</span><span>fin</span></div></div>';
const mmGist = parts => '<div class="mm-example mm-gist">' + parts.map(esc).join(mmIco('i-right')) + '</div>';
function mmPopHtml(kind) {
  const t = mmTask(), p = packById(mmCurrentId(t)), eng = MM_ENGINES.find(e => e.id === mmEngineId(t)), d = mmDevice(t), gpu = d.dev === 'webgpu', w = mmWeights(p), cap = mmWasm(t), th = mmThreads(t);
  const h = (title, accent, body) => ({title, accent, body});
  if (kind === 'choisir') return h('Bien choisir modèle, moteur et cible', 'var(--mint)',
    '<p><strong>1 · Le modèle.</strong> Partez de la transformation voulue (texte → texte pour un chat, par exemple), puis prenez le plus petit modèle qui remplit la tâche. Son poids, affiché ci-dessus, dit ce qu’il occupe en mémoire. Un modèle plus grand ne garantit pas une meilleure réponse pour votre cas.</p>' +
    '<p><strong>2 · Le moteur.</strong> Le format du fichier décide du moteur : ONNX pour ONNX Runtime, GGUF pour wllama (CPU uniquement), MLC pour WebLLM (GPU uniquement). Changer de moteur revient donc à changer de famille de fichiers. Choisissez celui dont les fichiers sont présents dans le dossier.</p>' +
    '<p><strong>3 · CPU ou GPU.</strong> WASM tourne sur le processeur et la RAM ; il fonctionne sur tout navigateur. WebGPU confie le calcul au GPU et place les poids en VRAM ; il exige un navigateur et un GPU compatibles. Si WebGPU est absent, NEXUS l’indique (N.D.) et seul WASM reste disponible.</p>' +
    '<p><strong>4 · Vérifier après chargement.</strong> Le choix affiché n’est pas toujours celui qui s’exécute : lisez l’appareil de la session. Si le GPU est refusé, le calcul revient au CPU.</p>' +
    '<p><strong>Conseils pratiques</strong></p>' +
    '<p>• Testez d’abord un petit modèle en CPU : c’est le cas le plus sûr.<br>• Passez à WebGPU seulement si le modèle est lourd et que votre GPU est compatible.<br>• Ne chargez pas plusieurs gros modèles à la fois : ils se partagent la même mémoire (« Aussi en mémoire »).<br>• Déchargez les modèles inutilisés pour libérer la mémoire.<br>• Pour un comparatif, mesurez le temps de réponse sur votre propre machine : NEXUS ne publie pas de chiffre de vitesse.</p>' +
    '<p class="mm-fine">Étiquettes : <b>OBS</b> mesuré, <b>EST</b> estimé, <b>N.D.</b> non disponible dans un navigateur. Charge du CPU et du GPU, RAM totale et VRAM ne sont pas lisibles depuis une page web.</p>');
  if (kind === 'help') return h('Lire le schéma', 'var(--cyan)',
    '<p><strong>1 · Choisissez une transformation.</strong> Le signal d’entrée et le résultat attendu déterminent la famille de modèles proposée. Un point vert signale une transformation dont le modèle est en mémoire.</p>' +
    '<p><strong>2 · Choisissez le modèle.</strong> Les poids sont les valeurs apprises pendant l’entraînement. Un modèle absent du dossier se télécharge depuis Téléchargement.</p>' +
    '<p><strong>3 · Choisissez le moteur.</strong> Il lit les poids et exécute les opérations du modèle. En mode texte → texte, ONNX Runtime, wllama (GGUF) et WebLLM (MLC) lisent des formats différents.</p>' +
    '<p><strong>4 · Choisissez la cible.</strong> WASM utilise le CPU et la RAM. WebGPU confie le calcul principal au GPU ; le CPU prépare toujours les données en RAM. La ligne pointillée indique le chemin non retenu.</p>' +
    '<p><strong>5 · Chargez.</strong> Le schéma passe alors des valeurs prévues aux valeurs de la session.</p>' +
    '<p class="mm-fine">Étiquettes : <b>OBS</b> mesuré, <b>EST</b> estimé, <b>N.D.</b> non disponible dans un navigateur, <b>ILL</b> illustration. La RAM totale, la VRAM et la charge du CPU ou du GPU ne sont pas lisibles depuis une page web.</p>');
  if (kind === 'prepare') {
    const body = {
      stt: '<p>Le signal audio indique comment le son varie dans le temps. Pour Whisper, on le transforme en <strong>spectrogramme</strong>. Plus une zone est claire, plus la fréquence est présente à cet instant.</p>' + MM_SPECTRO,
      txt: '<p>Le moteur prépare la demande avec le format de conversation du modèle. Le <strong>tokeniseur</strong> associe ensuite un numéro à chaque morceau de texte. Un mot peut occuper plusieurs tokens.</p>' + mmGist(['Demande', 'Tokens', 'Modèle']),
      vis: '<p>Le système met les pixels à la taille et à l’échelle attendues par le modèle. Il en extrait des <strong>caractéristiques visuelles</strong>.</p>' + mmGist(['Image', 'Pixels normalisés', 'Vision']),
      tts: '<p>Le système transforme les mots en <strong>phonèmes</strong>, les sons élémentaires de la parole. Le modèle s’appuie sur cette séquence pour produire la voix.</p>' + mmGist(['Phrase', 'Phonèmes', 'Modèle']),
      enc: '<p>Le texte est découpé en <strong>tokens</strong>. Le modèle calcule une représentation de chacun en tenant compte des mots qui l’entourent, puis les réunit en un vecteur.</p>' + mmGist(['Passage', 'Tokens', 'Modèle']),
      img: '<p>Un encodeur transforme la consigne en <strong>vecteurs</strong>. Ces nombres guident la génération de l’image.</p>' + mmGist(['Consigne', 'Vecteurs', 'Modèle']),
    }[t.id];
    return h('Que reçoit le modèle ?', 'var(--cyan)', body + '<p class="mm-fine">Changer de transformation modifie la préparation des données et la liste des modèles proposés.</p>');
  }
  if (kind === 'weights') {
    const c = mmCandidates(t).filter(x => !isAltPack(x)).map(x => [x, mmWeights(x)]), max = Math.max(1, ...c.map(([, n]) => n || 0));
    const rows = c.length ? c.map(([x, n]) => '<div class="mm-compare">' + esc(mmShort(x)) + '<b>' + (n ? bytes(n) : 'absent') + '</b><div class="mm-track"><i style="width:' + (n ? (100 * n / max).toFixed(1) : 0) + '%"></i></div></div>').join('') : '<div class="mm-label">Poids pris sur le réseau par le moteur : taille connue après chargement.</div>';
    return h('Que contient le modèle ?', 'var(--purple)', '<p>Les <strong>poids</strong> sont les nombres appris pendant l’entraînement. Le moteur les utilise pour transformer l’entrée en résultat. Leur taille dépend du nombre de paramètres et de la précision choisie.</p>' +
      '<div class="mm-example"><div class="mm-label">Taille des fichiers de poids · ' + esc(t.label) + ' ' + mmTag('obs') + '</div>' + rows + '</div>' +
      (p && w ? '<p>Pour <strong>' + esc(mmShort(p)) + '</strong>, les poids occupent <strong>' + bytes(w) + '</strong> en ' + (gpu ? 'VRAM' : 'RAM') + '. Il faut aussi de la place pour les données du calcul.</p>' : '') +
      '<p class="mm-fine">Un fichier plus léger facilite le chargement. Sa taille seule ne prédit ni la vitesse ni la qualité du résultat.</p>');
  }
  if (kind === 'engine') {
    const gist = eng.id === 'wllama' ? ['Fichier GGUF', 'wllama', 'WASM sur CPU'] : eng.id === 'webllm' ? ['Modèle MLC', 'WebLLM', 'WebGPU sur GPU'] : ['Fichier ONNX', 'ONNX Runtime', gpu ? 'WebGPU sur GPU' : 'WASM sur CPU'];
    const txt = eng.id === 'wllama' ? '<p>wllama ouvre la version GGUF du modèle dans une iframe isolée. Cette configuration utilise uniquement le CPU.</p>'
      : eng.id === 'webllm' ? '<p>WebLLM exécute un modèle compilé au format MLC, uniquement sur le GPU (WebGPU), dans une iframe isolée.</p>'
      : '<p>Avec ce moteur, vous pouvez garder le même modèle et changer la cible de calcul. Les poids passent alors de la RAM à la VRAM.</p>';
    return h('Que fait le moteur ?', 'var(--amber)', '<p>Le moteur lit le fichier du modèle, prépare la mémoire et organise les opérations à exécuter. Son choix dépend du <strong>format du fichier</strong> et des moyens de calcul disponibles.</p>' + mmGist(gist) + txt +
      '<p class="mm-fine">En WebGPU, ONNX Runtime peut confier au CPU, nœud par nœud, les opérations que le GPU ne prend pas en charge. NEXUS ne mesure pas ce partage.' + (d.live && d.fallback ? ' Session actuelle : GPU refusé, repli complet sur CPU (' + esc(d.fallback) + ').' : '') + '</p>');
  }
  if (kind === 'result') {
    const body = {
      stt: 'Le modèle prédit des fragments de texte à partir du spectrogramme. Le décodeur les assemble pour former la transcription, ajoutée à la demande dans Exécution.',
      txt: 'Le modèle propose des suites possibles. À chaque étape, le système retient un token et le réinjecte pour produire la suite. Le détail (logits, sélection) est dans Exécution.',
      vis: 'Le modèle génère une légende à partir des caractéristiques de l’image. Elle peut omettre des détails ou en inventer. Florence-2 décrit en anglais.',
      tts: 'Le résultat est une suite d’échantillons sonores. Le lecteur audio de la sortie les convertit en son.',
      enc: 'Le résultat est un vecteur de nombres. On le compare à ceux des documents encodés par le même modèle pour retrouver des textes proches (RAG, Vecteurs).',
      img: 'Le modèle affine une représentation de l’image à partir de bruit. Un décodeur la convertit en pixels.',
    }[t.id];
    return h('Comment lire la sortie ?', 'var(--mint)', '<p>' + esc(body) + '</p>');
  }
  if (kind === 'cores') {
    return h('Qui effectue les calculs ?', 'var(--cyan)', '<p>Le <strong>CPU</strong> traite les étapes générales et coordonne le run. Le <strong>GPU</strong> peut effectuer en parallèle un grand nombre d’opérations similaires, par exemple des multiplications de matrices.</p>' +
      (gpu ? mmGist(['CPU', 'WebGPU', 'GPU']) + '<p>Un thread CPU prépare les données et commande le GPU. Les blocs bleus illustrent le parallélisme ' + mmTag('ill') + ', sans compter les unités physiques.</p>'
        : mmGist([th.n ? thrPlural(th.n) + ' WASM' : 'threads WASM', hwCoreCount() + ' cœurs logiques']) + '<p>Une case par cœur logique déclaré par le navigateur ' + mmTag('obs') + '. Les cases éclairées comptent les threads de la session ; en contour, ceux demandés pour le prochain chargement. Le système choisit les cœurs : leur position est illustrative.</p>') +
      '<p class="mm-fine">Le multithread WASM exige une page isolée (crossOriginIsolated : ' + (self.crossOriginIsolated ? 'oui' : 'non') + '). Sinon ONNX Runtime revient à un thread. La charge du CPU et du GPU n’est pas lisible depuis le navigateur.</p>');
  }
  /* budget */
  const parts = gpu ? '<div class="mm-part"><span>Poids en VRAM</span><b>' + (w ? '≈ ' + bytes(w) : 'N.D.') + '</b></div><div class="mm-part">Capacité VRAM<b>N.D.</b></div>'
    : '<div class="mm-part"><span>Poids en RAM</span><b>' + (w ? bytes(w) : '—') + '</b></div><div class="mm-part">Données de travail<b>' + (cap && w ? '≈ ' + bytes(Math.max(0, cap - w)) : 'N.D.') + '</b></div><div class="mm-part">Capacité WASM du worker<b>' + (cap ? bytes(cap) : '—') + '</b></div>';
  return h('Où vont les données ?', 'var(--purple)', '<p>La <strong>RAM</strong> est la mémoire de travail du système. La <strong>VRAM</strong> désigne la mémoire utilisée par le GPU. Selon le matériel, ces deux espaces peuvent partager les mêmes composants.</p>' +
    '<div class="mm-example">' + parts + '</div>' +
    '<p>Les poids restent disponibles pendant l’inférence. L’espace de travail contient les entrées, les résultats intermédiaires et les caches (K/V pour un LLM).</p>' +
    '<p class="mm-fine">Poids : taille des fichiers ' + mmTag('obs') + '. Capacité WASM : mémoire linéaire relevée par le worker après chargement ' + mmTag('obs') + '. Travail : capacité moins poids ' + mmTag('est') + '. RAM totale et VRAM : non accessibles depuis le navigateur ' + mmTag('nd') + '.</p>');
}
function mmShowPop(kind) {
  const el = $('mmPop'); if (!el) return;
  const c = mmPopHtml(kind); MM.pop = kind;
  el.style.setProperty('--accent', c.accent);
  el.innerHTML = '<h2 id="mmPopTitle">' + esc(c.title) + '<button type="button" data-mmclose aria-label="Fermer">' + mmIco('i-close') + '</button></h2>' + c.body;
  if (typeof el.showPopover === 'function') { try { el.showPopover(); } catch {} }
  else popup(c.title, c.body);   // navigateur sans popover : fenêtre NEXUS
}

/* ---------- rendu global ---------- */
function mmSet(id, html, force) {
  const el = $(id); if (!el) return;
  if (!force && MM.sig[id] === html) return;
  const a = document.activeElement, keep = a && el.contains(a) ? {name: a.name, value: a.value, id: a.id, mm: a.dataset?.mmact} : null;
  MM.sig[id] = html; el.innerHTML = html;
  if (keep) { const f = (keep.id && $(keep.id)) || (keep.name && el.querySelector('[name="' + keep.name + '"][value="' + CSS.escape(keep.value || '') + '"]')) || (keep.mm && el.querySelector('[data-mmact="' + keep.mm + '"]')); if (f) f.focus(); }
}
function mmRender(force) {
  const v = $('viewModels'); if (!v || (S.view !== 'models' && !force)) return;
  const t = mmTask(), d = mmDevice(t), anim = $('mmAnimate')?.checked !== false && mmIsLoaded(t);
  v.classList.toggle('mm-anim', !!anim);
  v.querySelector('.mm-form').classList.toggle('mm-gpu', d.dev === 'webgpu');
  const u = $('mmUnloadAll'); if (u) u.disabled = !modAnyLoaded() || isBusy();
  mmSet('mmControls', mmControlsHtml(), force);
  mmSet('mmAction', mmActionHtml(), force);
  mmSet('mmBoard', mmBoardHtml(), force);
  mmSet('mmLesson', mmLessonHtml(), force);
  if (MM.pop && $('mmPop')?.matches?.(':popover-open')) { const c = mmPopHtml(MM.pop); const b = $('mmPop'); const s = '<h2 id="mmPopTitle">' + esc(c.title) + '<button type="button" data-mmclose aria-label="Fermer">' + mmIco('i-close') + '</button></h2>' + c.body; if (b.innerHTML !== s) b.innerHTML = s; }
}
(function mmBind() {
  const v = $('viewModels'); if (!v) return;
  v.addEventListener('change', e => {
    const el = e.target, t = mmTask();
    if (el.name === 'mmTask') { MM.task = el.value; try { localStorage.setItem('nexus.mmTask', el.value); } catch {} mmRender(true); return; }
    if (el.name === 'mmModel') mmSetModel(t, el.value);
    else if (el.name === 'mmEngine') mmSetEngine(t, el.value);
    else if (el.name === 'mmTarget') mmSetTarget(t, el.value);
    else if (el.id === 'mmThr') { const s = $('thrSel'); s.value = el.value; s.dispatchEvent(new Event('change')); renderAll(); }
    else if (el.id === 'mmAnimate') { /* rendu ci-dessous */ }
    mmRender(true);
  });
  v.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const t = mmTask();
    if (b.dataset.mmdl) { selectedAcq = b.dataset.mmdl; dl.msg = ''; switchView('acquire'); return; }
    if (b.dataset.mmact === 'load') return mmLoad(t);
    if (b.dataset.mmact === 'unload') return mmUnload(t);
    if (b.dataset.mmgo) return switchView(b.dataset.mmgo);
    if (b.dataset.mmpop) return mmShowPop(b.dataset.mmpop);
    if (b.hasAttribute('data-mmclose')) { const p = $('mmPop'); MM.pop = null; if (p.hidePopover) try { p.hidePopover(); } catch {} return; }
    if (b.hasAttribute('data-mmalt')) return openAltSettings();
    if (b.id === 'mmUnloadAll') { modUnloadAll(); mmRender(true); }
  });
  $('mmPop')?.addEventListener('toggle', e => { if (e.newState === 'closed') MM.pop = null; });
  /* Les workers changent d'état sans toujours passer par renderAll : relecture légère tant que la vue est ouverte. */
  setInterval(() => { if (S.view === 'models' && !document.hidden) mmRender(); }, 700);
})();

/* [FR] discret à côté de Kokoro 82M : affiche les langues des voix Kokoro installées (sans nouvelle interface). */
function mmLangLink() {
  const langs = [...new Set(PACKS.filter(p => p.kind === 'Voix Kokoro' && isComplete(p)).map(p => p.lang))];
  const txt = langs.length ? 'Langues installées : ' + langs.join(', ') : 'Aucune voix Kokoro installée.';
  return ' <button type="button" class="mm-lang" aria-expanded="false" title="Langues installées pour Kokoro 82M">[FR]</button><span class="mm-langs" hidden>' + esc(txt) + '</span>';
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.mm-lang'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const s = b.nextElementSibling; if (!s) return;
  s.hidden = !s.hidden; b.setAttribute('aria-expanded', String(!s.hidden));
});

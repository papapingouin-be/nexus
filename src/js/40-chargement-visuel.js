/* =====================================================================
   NEXUS 4.59 · mise en mémoire du LLM, visible pendant le chargement
   Panneau fixe, affiché seulement pendant la phase « loading ». Chaque étape vient d'un message réel du worker :
   boot, mark (config, wasm, js, session), read (fichier ouvert), progress (octets lus par Transformers.js), ram (capacité WASM).
   Aucune progression simulée : la création de la session ONNX n'expose pas d'avancement, elle est affichée en durée écoulée,
   avec la capacité WASM relevée par le worker quand elle arrive.
   Délai : 600 s + 1 s par Mo de fichiers .onnx (au lieu de 180 s fixes), rappelé dans le panneau et dans le message d'erreur.
   ===================================================================== */
/* 4.68 : liste de tous les modèles sélectionnés (LLM, Whisper, MMS-TTS, Florence-2, Janus), avec leur état réel. */
function lvModelsHtml() {
  const rows = MOD_SLOTS.map(sl => {
    const cur = modCurrentId(sl.slot), code = slotState(sl.slot).code, name = modShort(packById(cur));
    return '<li class="' + (code === 'calcul' || code === 'chargement' ? 'cur' : code === 'en mémoire' ? 'done' : '') + '"><b>' + esc(sl.label) + '</b> · ' + esc(name) + ' · <i>' + esc(MOD_LABEL[code] || code) + '</i></li>';
  }).join('');
  return '<h6>Modèles à traiter · ' + MOD_SLOTS.length + ' types</h6><ul class="lvmods">' + rows + '</ul>';
}
const LV = {specOnly: false, on: false, t0: 0, limit: 0, weights: 0, stage: '', files: new Map(), timer: null, wasm0: null};
const LV_STAGES = [
  ['boot', 'Worker démarré'],
  ['config', 'config.json lu'],
  ['wasm', 'Runtime WASM validé'],
  ['js', 'Transformers.js importé'],
  ['read', 'Lecture des poids (.onnx)'],
  ['session', 'Mise en mémoire : session ONNX'],
];
/* Limite de chargement en millisecondes, d'après la taille réelle des fichiers .onnx du pack. */
function loadLimitMs(p) {
  const w = p ? p.urls.filter(([n]) => /\.onnx(_data)?$/.test(n)).reduce((s, [n]) => s + (fileOf(p, n)?.size || 0), 0) : 0;
  return {ms: 600000 + Math.round(w / 1e6) * 1000, weights: w};
}
function lvCss() {
  if (document.getElementById('lvCss')) return;
  const st = document.createElement('style'); st.id = 'lvCss';
  st.textContent = '#loadViz{position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:50;width:min(560px,92vw);background:#08141e;border:1px solid #2e5b70;border-radius:8px;padding:10px 12px;box-shadow:0 6px 24px #000a;font:11px var(--mono);color:#bed3df}' +
    '#loadViz h5{margin:0 0 6px;font-size:12px;color:#e8f6fb;display:flex;justify-content:space-between;gap:8px}#loadViz ol{list-style:none;margin:0 0 8px;padding:0}#loadViz li{padding:1px 0;color:#5f7d8c}#loadViz li.done{color:#9fe3b0}#loadViz li.cur{color:#ffd27a}' +
    '#loadViz .lvbar{position:relative;height:10px;background:#11222e;border-radius:3px;overflow:hidden;margin:3px 0 2px}#loadViz .lvbar i{position:absolute;left:0;top:0;bottom:0;background:var(--purple,#b47cff);transition:width .3s}' +
    '#loadViz .lvbar.ind i{width:100%;background:repeating-linear-gradient(135deg,#ffd27a 0 6px,#5a4a20 6px 12px);background-size:34px 100%;animation:lvmv 1s linear infinite}@keyframes lvmv{to{background-position:34px 0}}' +
    '#loadViz .lvt{display:flex;justify-content:space-between;gap:8px;color:#86a6b6}';
  document.head.appendChild(st);
}
function loadVizStart(p) {
  lvCss();
  const L = loadLimitMs(p);
  Object.assign(LV, {specOnly: false, on: true, t0: performance.now(), limit: L.ms, weights: L.weights, stage: '', done: new Set(), files: new Map(), name: p.name, wasm0: null});
  let el = document.getElementById('loadViz');
  if (!el) { el = document.createElement('div'); el.id = 'loadViz'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
  el.hidden = false;
  clearInterval(LV.timer); LV.timer = setInterval(loadVizRender, 500);
  loadVizRender();
}
function loadVizStop() {
  LV.on = false; clearInterval(LV.timer); LV.timer = null;
  const el = document.getElementById('loadViz'); if (el) el.hidden = true;
  /* 4.72 : un chargement spécialisé mis en attente pendant le LLM reprend le panneau dès que le LLM a fini. */
  if (!LV.specOnly && LV_SPEC_QUEUE.length) lvSpecShow(LV_SPEC_QUEUE[0], LV_SPEC_PACK[LV_SPEC_QUEUE[0]]);
}
const lvStage = k => { if (!LV.done.has(k)) { LV.done.add(k); } };
/* Appelé pour chaque message du worker LLM pendant la phase « loading ». */
function loadVizEvent(d) {
  if (!LV.on) return;
  if (d.type === 'boot') lvStage('boot');
  else if (d.type === 'mark') { lvStage('boot'); if (d.name === 'config' || d.name === 'wasm' || d.name === 'js') lvStage(d.name); if (d.name === 'session') { lvStage('read'); lvStage('session'); } }
  else if (d.type === 'read') { const f = LV.files.get(d.name) || {}; LV.files.set(d.name, {total: d.size, loaded: f.loaded || 0}); }
  else if (d.type === 'progress' && d.file) {
    const n = String(d.file).split('/').pop(), f = LV.files.get(n) || {total: d.total || 0, loaded: 0};
    if (d.total) f.total = d.total;
    if (d.loaded != null) f.loaded = d.loaded;
    if (d.status === 'done') f.loaded = f.total;
    LV.files.set(n, f);
  }
  else if (d.type === 'ram' && d.wasm) { if (LV.wasm0 == null) LV.wasm0 = d.wasm; }
  loadVizRender();
}
function lvRead() {
  let tot = 0, got = 0;
  for (const [n, f] of LV.files) if (/\.onnx(_data)?$/.test(n)) { tot += f.total || 0; got += Math.min(f.loaded || 0, f.total || 0); }
  return {tot, got};
}
function loadVizRender() {
  const el = document.getElementById('loadViz'); if (!el || !LV.on) return;
  const el_ms = performance.now() - LV.t0, rd = lvRead();
  const readDone = rd.tot > 0 && rd.got >= rd.tot;
  if (readDone) lvStage('read');
  const cur = LV_STAGES.find(([k]) => !LV.done.has(k))?.[0];
  const li = LV_STAGES.map(([k, lab]) => {
    const cls = LV.done.has(k) ? 'done' : k === cur ? 'cur' : '';
    let extra = '';
    if (k === 'read' && rd.tot) extra = ' · ' + bytes(rd.got) + ' / ' + bytes(rd.tot) + ' (' + fmt(100 * rd.got / rd.tot, 0) + ' %) ' + T.obs;
    if (k === 'session' && cls === 'cur') extra = ' · en cours, avancement non exposé par ONNX Runtime ' + T.nd;
    return '<li class="' + cls + '">' + (cls === 'done' ? '✓ ' : cls === 'cur' ? '▸ ' : '○ ') + esc(lab) + extra + '</li>';
  }).join('');
  const inSession = LV.done.has('read') && !LV.done.has('session');
  const readBar = '<div class="lvt"><span>Poids lus depuis le disque</span><span>' + (rd.tot ? fmt(100 * rd.got / rd.tot, 0) + ' %' : 'en attente') + '</span></div><div class="lvbar"><i style="width:' + (rd.tot ? 100 * rd.got / rd.tot : 0) + '%"></i></div>';
  const sesBar = '<div class="lvt"><span>Mise en mémoire (création de la session)</span><span>' + (LV.done.has('session') ? 'terminée' : inSession ? 'en cours' : 'à venir') + '</span></div><div class="lvbar' + (inSession ? ' ind' : '') + '"><i style="width:' + (LV.done.has('session') || inSession ? 100 : 0) + '%"></i></div>';
  const wasm = S.wasm ? 'capacité WASM du worker ' + bytes(S.wasm) + ' (OBS)' : 'capacité WASM : pas encore relevée';
  const timeBar = '<div class="lvt"><span>Temps écoulé ' + fmt(el_ms / 1000, 0) + ' s</span><span>limite ' + fmt(LV.limit / 1000, 0) + ' s (600 s + 1 s par Mo de poids, ' + bytes(LV.weights) + ')</span></div><div class="lvbar"><i style="width:' + Math.min(100, 100 * el_ms / LV.limit) + '%;background:#4b6b7b"></i></div>';
  /* 4.77 : la liste des modèles à traiter est en tête de panneau ; chaque modèle passe à son tour (étapes, poids lus, mise en mémoire). */
  el.innerHTML = '<h5><span>Chargement · ' + esc(LV.name || '') + '</span><span>' + esc(wasm) + '</span></h5>' + lvModelsHtml() + '<ol>' + li + '</ol>' + readBar + sesBar + timeBar;
}
/* 4.74 : chargement d'un modèle spécialisé (Whisper, MMS-TTS, Florence-2) : même panneau que le texte, mêmes étapes et même barre de temps.
   Le worker spécialisé n'envoie pas d'octets lus : la barre de lecture reste « en attente » au lieu d'être inventée. */
const LV_SPEC_QUEUE = [], LV_SPEC_PACK = {};
function lvSpecShow(name, p) {
  if (!LV_SPEC_QUEUE.includes(name)) LV_SPEC_QUEUE.push(name);
  if (p) LV_SPEC_PACK[name] = p;
  if (LV.on && !LV.specOnly) return;   // le LLM a la priorité ; la file reprend après
  lvCss();
  if (LV.specOnly && LV.timer) { LV.name = LV_SPEC_QUEUE.join(', '); LV.done = new Set(['boot']); LV.files = new Map(); loadVizRender(); return; }
  const L = p ? loadLimitMs(p) : {ms: 0, weights: 0};
  Object.assign(LV, {specOnly: true, on: true, t0: performance.now(), limit: L.ms, weights: L.weights, stage: '', done: new Set(['boot']), files: new Map(), name: LV_SPEC_QUEUE.join(', '), wasm0: null});
  let el = document.getElementById('loadViz');
  if (!el) { el = document.createElement('div'); el.id = 'loadViz'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
  el.hidden = false; clearInterval(LV.timer); LV.timer = setInterval(loadVizRender, 500); loadVizRender();
}
function lvSpecHide(name) {
  const i = LV_SPEC_QUEUE.indexOf(name); if (i >= 0) LV_SPEC_QUEUE.splice(i, 1);
  if (!LV_SPEC_QUEUE.length && LV.specOnly) loadVizStop();
  else if (LV.specOnly) { LV.name = LV_SPEC_QUEUE.join(', '); loadVizRender(); }
}
/* Étape en cours, pour le message de délai dépassé. */
function loadVizStageText() {
  const cur = LV_STAGES.find(([k]) => !LV.done.has(k));
  return cur ? cur[1] : 'fin du chargement';
}

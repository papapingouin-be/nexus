/* =====================================================================
   NEXUS 4.59 · mise en mémoire du LLM, visible pendant le chargement
   Panneau fixe, affiché seulement pendant la phase « loading ». Chaque étape vient d'un message réel du worker :
   boot, mark (config, wasm, js, session), read (fichier ouvert), progress (octets lus par Transformers.js), ram (capacité WASM).
   Aucune progression simulée : la création de la session ONNX n'expose pas d'avancement, elle est affichée en durée écoulée,
   avec la capacité WASM relevée par le worker quand elle arrive.
   Délai : 600 s + 1 s par Mo de fichiers .onnx (au lieu de 180 s fixes), rappelé dans le panneau et dans le message d'erreur.
   ===================================================================== */
/* 4.78 : file de chargement. Chaque modèle demandé est une tâche : en attente, en cours, terminé ou erreur.
   Le statut vient de la file (pas de l'état mémoire), et le fichier nommé est celui que le worker vient d'ouvrir. */
const LV = {on: false, t0: 0, limit: 0, weights: 0, timer: null, wasm0: null, files: new Map(), done: new Set(), curFile: '', name: ''};
const LV_JOBS = [];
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
  const w = p && p.urls ? p.urls.filter(([n]) => /\.onnx(_data)?$/.test(n)).reduce((s, [n]) => s + (fileOf(p, n)?.size || 0), 0) : 0;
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

const LV_KIND = {LLM: 'Texte', stt: 'Parole', tts: 'Voix', vis: 'Vision', img: 'Image'};
function lvCurrent() { return LV_JOBS.find(j => j.status === 'en cours') || null; }
function lvEnsureEl() {
  lvCss();
  let el = document.getElementById('loadViz');
  if (!el) { el = document.createElement('div'); el.id = 'loadViz'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
  return el;
}
/* Démarre une tâche : remet à zéro les étapes, les fichiers et la barre de temps pour ce modèle. */
function lvStartJob(j) {
  j.status = 'en cours'; j.t0 = performance.now();
  Object.assign(LV, {on: true, t0: j.t0, limit: j.limit, weights: j.weights, name: j.label, done: new Set(['boot']), files: new Map(), curFile: '', wasm0: null});
  const el = lvEnsureEl(); el.hidden = false;
  clearInterval(LV.timer); LV.timer = setInterval(loadVizRender, 500); loadVizRender();
}
/* Ajoute une tâche ; elle démarre tout de suite si aucune autre ne tourne. */
function lvAddJob(name, kind, p) {
  const L = p ? loadLimitMs(p) : {ms: 0, weights: 0};
  const j = {name, kind, label: kind === 'LLM' ? name : (LV_KIND[kind] || kind) + ' · ' + name, status: 'attente', limit: L.ms, weights: L.weights};
  LV_JOBS.push(j);
  if (!lvCurrent()) lvStartJob(j); else loadVizRender();
  return j;
}
/* Termine une tâche et passe à la suivante. Quand la file est vide, le panneau se ferme. */
function lvEndJob(j, ok = true) {
  if (!j || j.status === 'terminé' || j.status === 'erreur') return;
  j.status = ok ? 'terminé' : 'erreur';
  const next = LV_JOBS.find(x => x.status === 'attente');
  if (next) lvStartJob(next);
  else if (!LV_JOBS.some(x => x.status === 'en cours')) { clearInterval(LV.timer); LV.timer = null; LV.on = false; LV_JOBS.length = 0; const el = document.getElementById('loadViz'); if (el) el.hidden = true; }
  else loadVizRender();
}
function loadVizStart(p) { lvAddJob(p.name, 'LLM', p).llm = true; }
function loadVizStop() { const j = LV_JOBS.find(x => x.kind === 'LLM' && x.status === 'en cours'); if (j) lvEndJob(j, true); }
const lvStage = k => { if (LV.on) LV.done.add(k); };
/* Message d'un worker (LLM ou spécialisé) pendant son chargement. */
function loadVizEvent(d) {
  if (!LV.on) return;
  if (d.type === 'boot') lvStage('boot');
  else if (d.type === 'mark') { lvStage('boot'); if (d.name === 'config' || d.name === 'wasm' || d.name === 'js') lvStage(d.name); if (d.name === 'session') { lvStage('read'); lvStage('session'); } }
  else if (d.type === 'read') { LV.curFile = String(d.name); const f = LV.files.get(d.name) || {}; LV.files.set(d.name, {total: d.size, loaded: f.loaded || 0}); }
  else if (d.type === 'progress' && d.file) {
    const n = String(d.file).split('/').pop(); LV.curFile = n;
    const f = LV.files.get(n) || {total: d.total || 0, loaded: 0};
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
/* Liste de tâches : chaque modèle avec son statut réel. */
function lvJobsHtml() {
  const icon = {'attente': '○', 'en cours': '▸', 'terminé': '✓', 'erreur': '✕'};
  const rows = LV_JOBS.map(j => '<li class="' + (j.status === 'en cours' ? 'cur' : j.status === 'terminé' ? 'done' : '') + '">' + icon[j.status] + ' ' + esc(j.label) + ' <i>· ' + esc(j.status) + '</i></li>').join('');
  const n = LV_JOBS.filter(j => j.status === 'terminé').length;
  return '<h6>Modèles à traiter · ' + n + ' / ' + LV_JOBS.length + ' terminé(s)</h6><ol class="lvjobs">' + rows + '</ol>';
}
function loadVizRender() {
  const el = document.getElementById('loadViz'); if (!el || !LV.on) return;
  const cur = lvCurrent(), el_ms = performance.now() - LV.t0, rd = lvRead();
  if (rd.tot > 0 && rd.got >= rd.tot) lvStage('read');
  const nextStage = LV_STAGES.find(([k]) => !LV.done.has(k))?.[0];
  const li = LV_STAGES.map(([k, lab]) => {
    const c = LV.done.has(k) ? 'done' : k === nextStage ? 'cur' : '';
    let extra = '';
    if (k === 'read' && rd.tot) extra = ' · ' + bytes(rd.got) + ' / ' + bytes(rd.tot) + ' (' + fmt(100 * rd.got / rd.tot, 0) + ' %)';
    if (k === 'session' && c === 'cur') extra = ' · en cours (avancement non exposé par ONNX Runtime)';
    return '<li class="' + c + '">' + (c === 'done' ? '✓ ' : c === 'cur' ? '▸ ' : '○ ') + esc(lab) + extra + '</li>';
  }).join('');
  const pct = rd.tot ? fmt(100 * rd.got / rd.tot, 0) + ' %' : 'en attente';
  const readBar = '<div class="lvt"><span>Poids lus : ' + esc(LV.curFile || 'aucun fichier ouvert') + '</span><span>' + pct + '</span></div><div class="lvbar' + (rd.tot ? '' : ' ind') + '"><i style="width:' + (rd.tot ? 100 * rd.got / rd.tot : 100) + '%"></i></div>';
  const inSession = LV.done.has('read') && !LV.done.has('session');
  const sesBar = '<div class="lvt"><span>Mise en mémoire (création de la session)</span><span>' + (LV.done.has('session') ? 'terminée' : inSession ? 'en cours' : 'à venir') + '</span></div><div class="lvbar' + (inSession ? ' ind' : '') + '"><i style="width:' + (LV.done.has('session') ? 100 : 0) + '%"></i></div>';
  const timeBar = '<div class="lvt"><span>Temps écoulé ' + fmt(el_ms / 1000, 0) + ' s</span><span>limite ' + fmt(LV.limit / 1000, 0) + ' s</span></div><div class="lvbar"><i style="width:' + Math.min(100, 100 * el_ms / (LV.limit || 1)) + '%"></i></div>';
  const wasm = S.wasm ? 'capacité WASM du worker ' + bytes(S.wasm) : 'capacité WASM : pas encore relevée';
  el.innerHTML = '<h5><span>Chargement · ' + esc(cur ? cur.label : LV.name) + '</span><span>' + esc(wasm) + '</span></h5>' +
    lvJobsHtml() + '<h6>Étapes · ' + esc(cur ? cur.label : '') + '</h6><ol>' + li + '</ol>' + readBar + sesBar + timeBar;
}
/* Chargement d'un modèle spécialisé : tâche de la file. Le worker envoie les mêmes messages que le LLM. */
function lvSpecShow(mid, p) { return lvAddJob(p ? p.name : (SPEC_NAME[mid] || mid), mid, p); }
function lvSpecHide(mid, ok = true) {
  const j = LV_JOBS.find(x => x.kind === mid && (x.status === 'en cours' || x.status === 'attente'));
  lvEndJob(j, ok);
}

/* Étape en cours, pour le message de délai dépassé. */
function loadVizStageText() {
  const cur = LV_STAGES.find(([k]) => !LV.done.has(k));
  return cur ? cur[1] : 'fin du chargement';
}

/* =====================================================================
   NEXUS 4.59 · mise en mémoire du LLM, visible pendant le chargement
   Panneau fixe, affiché seulement pendant la phase « loading ». Chaque étape vient d'un message réel du worker :
   boot, mark (config, wasm, js, session), read (fichier ouvert), progress (octets lus par Transformers.js), ram (capacité WASM).
   Aucune progression simulée : la création de la session ONNX n'expose pas d'avancement, elle est affichée en durée écoulée,
   avec la capacité WASM relevée par le worker quand elle arrive.
   Délai : 600 s + 1 s par Mo de fichiers .onnx (au lieu de 180 s fixes), rappelé dans le panneau et dans le message d'erreur.
   ===================================================================== */
/* 4.79 : panneau de chargement stable. Chaque chargement (LLM, voix, audio, image) est une tâche avec son propre état.
   Les tâches en parallèle s'affichent chacune, avec chaque fichier et sa progression.
   La vue n'est reconstruite que si la structure change (tâche, étape, fichier nouveau) : les barres se mettent à jour sur place,
   donc les animations ne redémarrent pas à chaque message. */
const LV_JOBS = [];
let LV_TIMER = null, LV_SIG = '';
const LV_STAGES = [
  ['boot', 'Worker démarré'],
  ['config', 'config.json lu'],
  ['wasm', 'Runtime WASM validé'],
  ['js', 'Transformers.js importé'],
  ['read', 'Lecture des poids (.onnx)'],
  ['session', 'Mise en mémoire : session ONNX'],
];
const LV_KIND = {LLM: '', stt: 'Parole · ', tts: 'Voix · ', vis: 'Vision · ', img: 'Image · '};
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

function lvActive() { return LV_JOBS.filter(j => j.status === 'en cours'); }
function lvEnsureEl() {
  lvCss();
  let el = document.getElementById('loadViz');
  if (!el) { el = document.createElement('div'); el.id = 'loadViz'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
  return el;
}
function lvJob(kind) { for (let i = LV_JOBS.length - 1; i >= 0; i--) if (LV_JOBS[i].kind === kind && LV_JOBS[i].status === 'en cours') return LV_JOBS[i]; return null; }
/* 4.84 : file d'attente. Un seul chargement à la fois : sur téléphone, deux chargements
   en parallèle dépassent la mémoire et la page est arrêtée par le système. */
var LV_GATE = {busy: false, queue: []};
function lvGateOpen(kind, name, start) {
  if (!LV_GATE.busy) { LV_GATE.busy = true; lvGateStart(start, kind); return; }
  const label = (LV_KIND[kind] || '') + name;
  LV_JOBS.push({kind, label, status: 'en attente', limit: 0, weights: 0, t0: 0, t1: 0, files: new Map(), done: new Set(['boot'])});
  LV_GATE.queue.push({kind, name, start});
  logPush('info', 'chargement', 'en attente : ' + name + ' (' + LV_GATE.queue.length + ' devant)');
  lvEnsureEl().hidden = false;
  if (!LV_TIMER) LV_TIMER = setInterval(lvTick, 500);
  loadVizRender();
}
/* 4.88 : la sécurité de la file est dans le minuteur seulement, pas dans le rendu (sinon elle fait avancer la file deux fois à la fin d'un chargement). */
function lvTick() {
  if (LV_GATE.busy && !lvActive().length) lvGateNext();
  loadVizRender();
}
function lvGateStart(start, kind) {
  start();
  if (!lvJob(kind)) lvGateNext();   // le chargement n'a rien démarré (déjà chargé, fichiers absents) : on passe au suivant
}
function lvGateNext() {
  const n = LV_GATE.queue.shift();
  if (!n) { LV_GATE.busy = false; return; }
  LV_GATE.busy = true;
  lvGateStart(n.start, n.kind);
}
/* 4.89 : journal propre à chaque chargement (affiché dans sa carte) + le journal général */
function lvLog(j, msg, level = 'info') {
  if (j) { j.log = (j.log || []).concat([logStamp(new Date()) + '  ' + msg]).slice(-10); j.logN = (j.logN || 0) + 1; }
  logPush(level, 'chargement ' + (j ? j.kind : ''), msg);
}
function lvAddJob(name, kind, p) {
  const L = p ? loadLimitMs(p) : {ms: 0, weights: 0};
  const queued = LV_JOBS.find(x => x.kind === kind && x.status === 'en attente' && x.label.endsWith(name));
  if (queued) {   // ce chargement attendait son tour : il prend la place de la ligne « en attente »
    queued.status = 'en cours'; queued.limit = L.ms; queued.weights = L.weights; queued.t0 = performance.now();
    lvLog(queued, 'début · limite ' + (L.ms ? Math.round(L.ms / 1000) + ' s' : '?'));
    loadVizRender(); return queued;
  }
  for (let i = LV_JOBS.length - 1; i >= 0; i--) if (LV_JOBS[i].kind === kind && LV_JOBS[i].status !== 'en cours' && LV_JOBS[i].status !== 'en attente') LV_JOBS.splice(i, 1);
  const j = {kind, label: (LV_KIND[kind] ?? (kind + ' · ')) + name, status: 'en cours', limit: L.ms, weights: L.weights, t0: performance.now(), t1: 0, files: new Map(), done: new Set(['boot'])};
  LV_JOBS.push(j);
  lvLog(j, 'début · limite ' + (L.ms ? Math.round(L.ms / 1000) + ' s' : '?'));
  lvEnsureEl().hidden = false;
  if (!LV_TIMER) LV_TIMER = setInterval(lvTick, 500);
  loadVizRender(); return j;
}
function lvEndJob(j, ok = true) {
  if (!j || j.status !== 'en cours') return;
  j.status = ok ? 'terminé' : 'erreur'; j.t1 = performance.now();
  lvLog(j, (ok ? 'terminé' : 'erreur') + ' après ' + Math.round((j.t1 - j.t0) / 1000) + ' s', ok ? 'info' : 'erreur');
  if (j.kind === 'LLM' || true) j.done.add('session');
  loadVizRender();
  lvGateNext();   // le suivant de la file démarre maintenant
  if (!lvActive().length) {
    clearInterval(LV_TIMER); LV_TIMER = null;
    setTimeout(() => { if (!lvActive().length) { const el = document.getElementById('loadViz'); if (el) el.hidden = true; LV_JOBS.length = 0; LV_SIG = ''; } }, 4000);
  }
}
function loadVizStart(p) { lvAddJob(p.name, 'LLM', p); }
function loadVizStop() { lvEndJob(lvJob('LLM'), true); }
function lvSpecShow(mid, p) { return lvAddJob(p ? p.name : (SPEC_NAME[mid] || mid), mid, p); }
function lvSpecHide(mid, ok = true) { lvEndJob(lvJob(mid), ok); }
/* Message d'un worker pendant son chargement : routé vers la tâche de ce worker (LLM, stt, tts, vis). */
function loadVizEvent(d, kind = 'LLM') {
  const j = lvJob(kind); if (!j) return;
  if (d.type === 'log') { j.fwd = (j.fwd || 0) + 1; if (j.fwd > 400) return; lvLog(j, String(d.text || ''), d.level === 'erreur' ? 'erreur' : d.level === 'attention' ? 'attention' : 'info'); return; }   // 4.90 : messages du moteur
  if (d.type === 'error') logPush('erreur', 'worker ' + kind, String(d.message || d.error || 'erreur du worker'));
  if (d.type === 'boot') j.done.add('boot');
  else if (d.type === 'mark') { if (d.wasm) j.wasm = d.wasm; lvLog(j, 'étape : ' + d.name + (d.wasm ? ' · WASM ' + Math.round(d.wasm / 1048576) + ' Mo' : '')); j.done.add('boot'); if (d.name === 'config' || d.name === 'wasm' || d.name === 'js') j.done.add(d.name); if (d.name === 'session') { j.done.add('read'); j.done.add('session'); } }
  else if (d.type === 'read') { const n = String(d.name); if (j.curFile !== n) lvLog(j, 'lecture : ' + n + (d.size ? ' (' + Math.round(d.size / 1048576) + ' Mo)' : '') + (d.wasm ? ' · mémoire WASM ' + Math.round(d.wasm / 1048576) + ' Mo' : '')); j.curFile = n; const f = j.files.get(n) || {loaded: 0}; j.files.set(n, {total: d.size, loaded: f.loaded || 0}); }
  else if (d.type === 'progress' && d.file) {
    const n = String(d.file).split('/').pop(); j.curFile = n;
    const f = j.files.get(n) || {total: d.total || 0, loaded: 0};
    if (d.total) f.total = d.total;
    if (d.loaded != null) f.loaded = d.loaded;
    if (d.status === 'done') f.loaded = f.total;
    j.files.set(n, f);
    /* 4.85 : jalons de lecture dans le journal (25, 50, 75, 100 %), pour savoir où la page s'arrête */
    if (f.total > 0) {
      const pct = Math.floor(f.loaded / f.total * 100), mark = pct >= 100 ? 100 : pct >= 75 ? 75 : pct >= 50 ? 50 : pct >= 25 ? 25 : 0;
      f.mark = f.mark || 0;
      if (mark > f.mark) { f.mark = mark; lvLog(j, n + ' : ' + mark + ' % (' + Math.round(f.loaded / 1048576) + ' / ' + Math.round(f.total / 1048576) + ' Mo)' + (d.wasm ? ' · mémoire WASM ' + Math.round(d.wasm / 1048576) + ' Mo' : '')); }
    }
  }
  else return;
  loadVizRender();
}
function lvReadOf(j) {
  let tot = 0, got = 0;
  for (const [n, f] of j.files) if (/\.onnx(_data)?$/.test(n)) { tot += f.total || 0; got += Math.min(f.loaded || 0, f.total || 0); }
  return {tot, got};
}
/* Rendu : structure reconstruite seulement si elle change ; sinon mise à jour des valeurs sur place. */
function loadVizRender() {
  const el = document.getElementById('loadViz'); if (!el || !LV_JOBS.length) return;
  const act = lvActive(), now = performance.now();
  const sig = JSON.stringify([LV_JOBS.map(j => [j.label, j.status]), act.map((j, i) => [i, [...j.done].sort(), [...j.files.keys()].sort(), j.status, j.logN || 0]), act.map(j => j.files.size ? 1 : 0)]);
  if (sig !== LV_SIG) {
    LV_SIG = sig;
    const icon = {'en cours': '▸', 'terminé': '✓', 'erreur': '✕'};
    const jobs = LV_JOBS.map(j => '<li class="' + (j.status === 'en cours' ? 'cur' : j.status === 'terminé' ? 'done' : '') + '">' + icon[j.status] + ' ' + esc(j.label) + ' <i>· ' + esc(j.status) + '</i></li>').join('');
    const blocks = act.map((j, i) => {
      const rd = lvReadOf(j);
      const stages = LV_STAGES.map(([k, lab]) => {
        const nxt = LV_STAGES.find(([kk]) => !j.done.has(kk))?.[0];
        const c = j.done.has(k) ? 'done' : k === nxt ? 'cur' : '';
        return '<li class="' + c + '">' + (c === 'done' ? '✓ ' : c === 'cur' ? '▸ ' : '○ ') + esc(lab) + '</li>';
      }).join('');
      const files = [...j.files.keys()].map((n, fi) => '<div class="lvt"><span>' + esc(n) + ' <small data-k="fs-' + i + '-' + fi + '"></small></span><span data-k="fp-' + i + '-' + fi + '"></span></div><div class="lvbar"><i data-k="fb-' + i + '-' + fi + '" style="width:0%"></i></div>').join('') ||
        '<div class="lvt"><span>Aucun fichier ouvert pour l\'instant</span><span></span></div>';
      return '<section class="lvcard" style="border:1px solid #334155;border-radius:8px;padding:8px;margin:8px 0"><h6>' + esc(j.label) + '</h6><ol>' + stages + '</ol>' +
        '<div class="lvt"><span>Mémoire WASM du worker</span><span data-k="wm-' + i + '"></span></div>' +
        '<div class="lvt"><span>Poids lus (.onnx) : total</span><span data-k="rd-' + i + '"></span></div><div class="lvbar' + (rd.tot ? '' : ' ind') + '"><i data-k="rdb-' + i + '" style="width:0%"></i></div>' +
        files +
        '<div class="lvt"><span>Mise en mémoire (session ONNX)</span><span data-k="ses-' + i + '"></span></div><div class="lvbar' + (j.done.has('read') && !j.done.has('session') ? ' ind' : '') + '"><i style="width:' + (j.done.has('session') ? 100 : 0) + '%"></i></div>' +
        '<div class="lvt"><span data-k="t-' + i + '"></span><span>limite ' + fmt(j.limit / 1000, 0) + ' s</span></div><div class="lvbar"><i data-k="tb-' + i + '" style="width:0%"></i></div>' +
        '<pre class="lvlog" style="white-space:pre-wrap;font:11px/1.4 ui-monospace,Menlo,Consolas,monospace;background:#020617;border-radius:6px;padding:6px;max-height:120px;overflow:auto;margin:6px 0 0">' + esc((j.log || []).join('\n')) + '</pre></section>';
    }).join('');
    el.innerHTML = '<h5><span>Chargement</span><span>' + esc(S.wasm ? 'capacité WASM ' + bytes(S.wasm) : 'capacité WASM : pas encore relevée') + '</span></h5>' +
      '<h6>Modèles à traiter · ' + LV_JOBS.filter(j => j.status === 'terminé').length + ' / ' + LV_JOBS.length + ' terminé(s)</h6><ul class="lvjobs">' + jobs + '</ul>' + blocks;
  }
  /* mise à jour des valeurs sans reconstruire la vue */
  const set = (k, v) => { const e = el.querySelector('[data-k="' + k + '"]'); if (e && e.textContent !== v) e.textContent = v; };
  const setW = (k, w) => { const e = el.querySelector('[data-k="' + k + '"]'); if (e) e.style.width = w; };
  act.forEach((j, i) => {
    const rd = lvReadOf(j), el_ms = now - j.t0;
    set('rd-' + i, rd.tot ? bytes(rd.got) + ' / ' + bytes(rd.tot) + ' · ' + fmt(100 * rd.got / rd.tot, 0) + ' %' : 'en attente');
    setW('rdb-' + i, (rd.tot ? 100 * rd.got / rd.tot : 0) + '%');
    [...j.files.keys()].forEach((n, fi) => {
      const f = j.files.get(n), pct = f.total ? 100 * Math.min(f.loaded || 0, f.total) / f.total : 0;
      set('fs-' + i + '-' + fi, '· ' + bytes(f.loaded || 0) + ' / ' + bytes(f.total || 0) + (n === j.curFile ? ' · en cours' : ''));
      set('fp-' + i + '-' + fi, fmt(pct, 0) + ' %');
      setW('fb-' + i + '-' + fi, pct + '%');
    });
    set('ses-' + i, j.done.has('session') ? 'terminée' : j.done.has('read') ? 'en cours (avancement non exposé)' : 'à venir');
    set('t-' + i, 'Temps écoulé ' + fmt(el_ms / 1000, 0) + ' s');
    set('wm-' + i, j.wasm ? bytes(j.wasm) : 'pas encore mesurée');
    setW('tb-' + i, Math.min(100, 100 * el_ms / (j.limit || 1)) + '%');
  });
}

/* Étape en cours, pour le message de délai dépassé. */
function loadVizStageText() {
  const cur = LV_STAGES.find(([k]) => !LV.done.has(k));
  return cur ? cur[1] : 'fin du chargement';
}

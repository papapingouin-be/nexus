"""nexus-v1.4.html = nexus-v1.3.html + GPU exécuté dans la page (thread principal) lorsque le choix est GPU.
Le worker reste utilisé pour le CPU. Le code d'inférence (nexusWorker) est le même : seul le mode strict (pas de repli
silencieux dans la page) et l'enveloppe de page (InlineWorker) sont ajoutés. Aucune autre fonction n'est modifiée.
Usage : build140.py nexus-v1.3.html nexus-v1.4.html"""
import sys
SRC, OUT = sys.argv[1], sys.argv[2]
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:140]); s = s.replace(old, new)

# ---- version
for a, b in [('<title>NEXUS · 1.3</title>', '<title>NEXUS · 1.4</title>'), ('/* NEXUS 1.3 — feuille de style unique', '/* NEXUS 1.4 — feuille de style unique'),
             ('<small style="font:11px var(--mono);letter-spacing:1px;color:var(--dim)">1.3</small>', '<small style="font:11px var(--mono);letter-spacing:1px;color:var(--dim)">1.4</small>'),
             ('<span>LOCAL · NEXUS 1.3</span>', '<span>LOCAL · NEXUS 1.4</span>'), ('   NEXUS 1.3 — laboratoire pédagogique local', '   NEXUS 1.4 — laboratoire pédagogique local'),
             ("const VERSION = '1.3';", "const VERSION = '1.4';")]:
    rep(a, b)

# ---- worker : mode strict (GPU demandé par la page) : pas de repli dans le worker, message « gpuFallback » à la page
rep("""          } catch (e) { fallback = e.message; device = 'wasm'; send('log', {text: 'Worker : WebGPU indisponible (' + e.message + ') → repli sur WASM'}); }""",
    """          } catch (e) { fallback = e.message; if (d.strict) { send('gpuFallback', {text: fallback}); return; } device = 'wasm'; send('log', {text: 'Worker : WebGPU indisponible (' + e.message + ') → repli sur WASM'}); }""")
rep("""          if (device !== 'webgpu') throw e;
          fallback = 'création de la session WebGPU impossible : ' + String(e.message || e).split('\\n')[0]; device = 'wasm';""",
    """          if (device !== 'webgpu') throw e;
          if (d.strict) { send('gpuFallback', {text: 'création de la session WebGPU impossible : ' + String(e.message || e).split('\\n')[0]}); return; }
          fallback = 'création de la session WebGPU impossible : ' + String(e.message || e).split('\\n')[0]; device = 'wasm';""")

# ---- page : enveloppe qui exécute le même code dans la page
INLINE = r'''/* 1.4 : GPU dans la page (thread principal). Le même code que le worker (nexusWorker) est exécuté ici, avec un faux « self »
   et des ponts vers postMessage et setInterval. Raison : sur certains téléphones, requestAdapter() renvoie null dans le worker
   alors que la page voit WebGPU. Le CPU reste dans le worker. Le fetch local est restauré dès que la session est prête. */
class InlineWorker {
  constructor() {
    this.inline = true; this.dead = false; this.onmessage = null; this.onerror = null; this.onmessageerror = null;
    this.timers = []; this.fetch0 = window.fetch; this.mem0 = WebAssembly.Memory;
    const me = this;
    const scope = {navigator, performance, crossOriginIsolated: window.crossOriginIsolated, indexedDB: window.indexedDB, onmessage: null, addEventListener() {}};
    Object.defineProperty(scope, 'fetch', {get: () => window.fetch, set: f => { window.fetch = f; }, configurable: true});
    this.scope = scope;
    const post = data => { if (me.dead) return; setTimeout(() => { if (!me.dead && me.onmessage) me.onmessage({data}); }, 0); };
    const timer = (fn, ms) => { const id = window.setInterval(fn, ms); me.timers.push(id); return id; };
    try { new Function('self', 'postMessage', 'setInterval', 'return (' + nexusWorker.toString() + ')();')(scope, post, timer); }
    catch (e) { this.restoreGlobals(); throw e; }
  }
  postMessage(data) {
    if (this.dead) return;
    setTimeout(() => { const h = this.scope.onmessage; if (!this.dead && h) h({data}); }, 0);
  }
  restoreGlobals() { if (window.fetch !== this.fetch0) window.fetch = this.fetch0; }
  terminate() {
    if (this.dead) return;
    const h = this.scope.onmessage; if (h) { try { h({data: {type: 'stop'}}); } catch {} }
    this.dead = true; this.timers.forEach(id => clearInterval(id)); this.timers = [];
    this.restoreGlobals(); WebAssembly.Memory = this.mem0;
  }
}
'''
rep("let worker = null, workerURL = null, loadDeadline = null, stopDeadline = null;",
    INLINE + "let worker = null, workerURL = null, loadDeadline = null, stopDeadline = null;")

# ---- chargement : choix du backend (page pour GPU, worker pour CPU), et relance CPU si le GPU est refusé
i = s.index('function loadModel() {'); j = s.index('\nfunction unloadModel()', i)
NEW_LOAD = r'''let pendingFallback = null;   // motif du repli GPU -> CPU, affiché quand la session CPU est prête
function loadModel() {
  const p = packById(activeId);
  if (isBusy() || S.loaded || !p || p.kind !== 'LLM' || missingFor(p).length || dl.busy) return;
  S.loadT0 = performance.now(); S.loadMs = null; S.loadMarks = {}; pendingFallback = null;
  setPhase('loading', 'CHARGEMENT'); hint('Initialisation du worker et lecture locale des fichiers…'); renderAll();
  startWorker(p, devSelDevice());
}
function startWorker(p, device) {
  try {
    const gpu = device === 'webgpu';
    if (gpu) worker = new InlineWorker();
    else { workerURL = URL.createObjectURL(new Blob([WORKER_SOURCE], {type: 'text/javascript'})); worker = new Worker(workerURL); }
    worker.onerror = e => { e.preventDefault(); fail('Worker : ' + (e.message || 'erreur sans détail (origine file:// ou initialisation)') + ' · ' + (e.filename || '') + ':' + (e.lineno || 0)); };
    worker.onmessageerror = () => fail('Worker : transfert des fichiers impossible');
    worker.onmessage = ({data}) => onWorker(data, p);
    clearTimeout(loadDeadline); loadDeadline = setTimeout(() => fail('Initialisation > 180 s'), 180000);
    const names = [...p.urls.map(([n]) => basename(n)), ...RUNTIME];
    S.reqDevice = device;
    worker.postMessage({type: 'load', device, strict: gpu, repo: p.repo, files: names.map(n => [n, RUNTIME.includes(n) ? rootFiles.get(n) : fileOf(p, n)])});
  } catch (e) { fail(String(e)); }
}
/* GPU refusé dans la page : on libère l'enveloppe (fetch et mémoire restaurés) et on charge sur CPU dans le worker. */
function onGpuFallback(text, p) {
  if (!worker || !worker.inline) return;
  pendingFallback = text;
  log('GPU : ' + text + ' → session CPU (worker)');
  releaseWorker();
  startWorker(p, 'wasm');
}'''
s = s[:i] + NEW_LOAD + s[j:]

# ---- messages : gpuFallback, restauration du fetch à « ready », motif du repli affiché
rep("    case 'log': log(d.text); if (S.phase === 'loading') hint(d.text); break;",
    "    case 'log': log(d.text); if (S.phase === 'loading') hint(d.text); break;\n    case 'gpuFallback': onGpuFallback(d.text, p); break;")
rep("S.device = d.device || {requested: 'wasm', used: 'wasm', fallback: null, adapter: null};",
    "S.device = d.device || {requested: 'wasm', used: 'wasm', fallback: null, adapter: null}; if (pendingFallback) { S.device = {requested: 'webgpu', used: 'wasm', fallback: pendingFallback, adapter: null}; pendingFallback = null; } if (worker && worker.restoreGlobals) worker.restoreGlobals();")
open(OUT, 'w', encoding='utf-8').write(s); print('écrit', OUT, len(s.encode('utf-8')), 'octets')

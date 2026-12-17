/* =====================================================================
   0.50 — EMBEDDING DOCUMENTAIRE
   Session ENCODEUR indépendante du LLM : son propre worker, sa propre mémoire WASM,
   son propre tokenizer. Rien n'est partagé avec l'embedding interne du LLM
   (table de lookup ID → vecteur à l'entrée du décodeur).
   Chaîne observée : texte (+ préfixe éventuel) → tokenizer → IDs → encodeur (1 passage,
   attention bidirectionnelle, pas de cache K/V) → last_hidden_state [1, T, d]
   → pooling (moyenne masquée) → normalisation L2 → vecteur de dimension d.
   ===================================================================== */
function nexusEncoderWorker() {
  const observed = new Set(); const NativeMemory = WebAssembly.Memory; let devInfo = null;
  try { WebAssembly.Memory = new Proxy(NativeMemory, {construct(t, a) { const m = Reflect.construct(t, a); observed.add(m); return m; }}); } catch {}
  function observeResult(r) { const inst = r.instance || r; for (const x of Object.values(inst.exports || {})) if (x instanceof NativeMemory) observed.add(x); return r; }
  for (const key of ['instantiate', 'instantiateStreaming']) { const fn = WebAssembly[key]; if (fn) WebAssembly[key] = async (...a) => observeResult(await fn.apply(WebAssembly, a)); }
  const send = (type, data = {}, tr) => postMessage({type, ...data}, tr || []);
  const epoch = () => performance.timeOrigin + performance.now();
  const wasmBytes = () => { let n = 0; for (const m of observed) n += m.buffer.byteLength; return n; };
  const reportRam = (tag = null) => send('ram', {wasm: observed.size ? wasmBytes() : null, n: observed.size, t: epoch(), tag});
  const mark = name => send('mark', {name, t: epoch()});
  let lib = null, tok = null, model = null, specials = new Set();
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const raw = id => { try { return tok.model.convert_ids_to_tokens([Number(id)])[0]; } catch { return '?'; } };

  self.onmessage = async ({data: d}) => {
    try {
      if (d.type === 'load') {
        const files = new Map(d.files), local = n => files.get(n); const original = fetch.bind(self);
        self.fetch = async (...args) => {
          const u = String(args[0]?.url || args[0]);
          if (u.startsWith(d.repo + '/') || u.startsWith('https://local.invalid/')) {
            const n = new URL(u).pathname.split('/').pop(), f = local(n);
            if (!f) return new Response(null, {status: 404});
            send('read', {name: n, size: f.size});
            return new Response(f, {headers: {'Content-Length': String(f.size), 'Content-Type': n.endsWith('.json') ? 'application/json' : 'application/octet-stream'}});
          }
          if (u.startsWith('blob:') || u.startsWith('data:')) return original(...args);
          throw Error('Accès réseau interdit : ' + u);
        };
        mark('start');
        const cfg = JSON.parse(await local('config.json').text()); mark('config');
        let tcfg = {}; try { tcfg = JSON.parse(await local('tokenizer_config.json').text()); } catch {}
        const bytes = new Uint8Array(await local('ort-wasm-simd-threaded.jsep.wasm').arrayBuffer());
        if (!WebAssembly.validate(bytes)) throw Error('WASM invalide');
        mark('wasm');
        const url = async n => URL.createObjectURL(new Blob([(await local(n).text()).replace(/import\.meta\.url/g, JSON.stringify('https://local.invalid/'))], {type: 'text/javascript'}));
        const glue = await url('ort-wasm-simd-threaded.jsep.mjs'); const wasm = URL.createObjectURL(new Blob([bytes], {type: 'application/wasm'}));
        lib = await import(await url('transformers.min.js')); mark('js');
        lib.env.allowLocalModels = false; lib.env.useBrowserCache = false;
        Object.assign(lib.env.backends.onnx.wasm, {numThreads: 1, proxy: false, wasmPaths: {mjs: glue, wasm}, wasmBinary: bytes, initTimeout: 60000});
        const repoId = d.repo.replace('https://huggingface.co/', '');
        tok = await lib.AutoTokenizer.from_pretrained(repoId);
        /* V3.11 : mode GPU (WebGPU) demandé par la page ; repli explicite sur CPU (WASM) avec la raison exacte. */
        let device = d.device === 'webgpu' ? 'webgpu' : 'wasm', fallback = null, adapter = null;
        if (device === 'webgpu') {
          try {
            if (!self.navigator?.gpu) throw Error('API WebGPU absente dans le worker de l\'encodeur');
            const tries = [undefined, {powerPreference: 'high-performance'}, {powerPreference: 'low-power'}]; let a = null; const why = [];
            for (const o of tries) {
              const r = await Promise.race([navigator.gpu.requestAdapter(o).catch(e => 'exception : ' + ((e && e.message) || e)), new Promise(res => setTimeout(() => res('délai'), 4000))]);
              if (r && typeof r === 'object') { a = r; break; }
              why.push((o ? JSON.stringify(o) : 'sans option') + ' → ' + (r === 'délai' ? 'pas de réponse en 4 s' : typeof r === 'string' ? r : 'null'));
            }
            if (!a) throw Error('aucun adaptateur WebGPU fourni par le navigateur · essais : ' + why.join(' ; '));
            const i = a.info || {};
            adapter = {vendor: i.vendor || '', architecture: i.architecture || '', description: i.description || '', fallback: !!(a.isFallbackAdapter ?? i.isFallbackAdapter)};
          } catch (e) { fallback = e.message; device = 'wasm'; send('log', {text: 'Encodeur : WebGPU indisponible (' + e.message + ') → repli sur CPU (WASM)'}); }
        }
        if (device === 'webgpu') lib.env.backends.onnx.logLevel = 'error';
        try { model = await lib.AutoModel.from_pretrained(repoId, {device, dtype: d.dtype, ...(device === 'webgpu' ? {session_options: {logSeverityLevel: 3, preferredOutputLocation: 'gpu-buffer'}} : {})}); }
        catch (e) {
          if (device !== 'webgpu') throw e;
          fallback = 'création de la session WebGPU impossible : ' + String(e.message || e).split('\n')[0]; device = 'wasm';
          send('log', {text: 'Encodeur : ' + fallback + ' → repli sur CPU (WASM)'});
          model = await lib.AutoModel.from_pretrained(repoId, {device: 'wasm', dtype: d.dtype});
        }
        const dev = {requested: d.device === 'webgpu' ? 'webgpu' : 'wasm', used: device, fallback, adapter};
        mark('session');
        /* Empreinte du fichier de poids : identifie l'encodeur qui a produit les vecteurs (l'index s'y réfère). */
        const sha = hex(await crypto.subtle.digest('SHA-256', await local(d.weight).arrayBuffer())); mark('hash');
        specials = new Set((tok.all_special_ids || []).map(Number));
        const sess = model.sessions ? (model.sessions.model || Object.values(model.sessions)[0]) : null;
        const io = sess ? {inputs: [...(sess.inputNames || [])], outputs: [...(sess.outputNames || [])]} : null;
        const rawCfg = {}; for (const [k, v] of Object.entries(cfg)) if (v === null || ['number', 'string', 'boolean'].includes(typeof v)) rawCfg[k] = v;
        let vocabTok = null; try { vocabTok = tok.model.vocab?.length ?? tok.model.tokens_to_ids?.size ?? null; } catch {}
        reportRam();
        send('ready', {dev, io, raw: rawCfg, sha, vocabTok, tokClass: tcfg.tokenizer_class || '?', modelClass: (cfg.architectures || ['?'])[0],
          specialList: [...specials].sort((a, b) => a - b).map(id => [id, raw(id)]),
          cfg: {type: cfg.model_type, layers: cfg.num_hidden_layers, hidden: cfg.hidden_size, heads: cfg.num_attention_heads, inter: cfg.intermediate_size, vocab: cfg.vocab_size, pos: cfg.max_position_embeddings, types: cfg.type_vocab_size ?? 0}});
      } else if (d.type === 'embed') {
        /* Un texte à la fois (batch = 1) : pas de remplissage, le masque ne contient que des 1 ; il est quand même appliqué. */
        const items = d.items;
        for (let i = 0; i < items.length; i++) {
          const it = items[i]; const full = (d.prefix || '') + it.text;
          const t0 = performance.now();
          /* Troncature faite par NEXUS : Transformers.js 3.8.1 coupe la séquence APRÈS l'ajout des tokens spéciaux et perd le
             token de fin ([SEP], </s>). La référence (sentence-transformers) le conserve : on garde donc les tokens spéciaux finaux. */
          const encFull = tok(full, {truncation: false});
          const Tfull = encFull.input_ids.dims.at(-1);
          let enc = encFull;
          if (Tfull > d.maxLen) {
            const ids = Array.from(encFull.input_ids.data, Number); let tail = 0;
            while (tail < ids.length - 1 && specials.has(ids[ids.length - 1 - tail])) tail++;
            const cut = a => [...a.slice(0, d.maxLen - tail), ...a.slice(a.length - tail)];
            const mk = a => new lib.Tensor('int64', BigInt64Array.from(a.map(BigInt)), [1, a.length]);
            const keep = cut(ids);
            enc = {input_ids: mk(keep), attention_mask: mk(keep.map(() => 1))};
            if (encFull.token_type_ids) enc.token_type_ids = mk(cut(Array.from(encFull.token_type_ids.data, Number)));
          }
          const t1 = performance.now();
          const out = await model(enc);
          const t2 = performance.now();
          let H = out.last_hidden_state ?? out.token_embeddings ?? Object.values(out)[0];
          /* V3.12 : en WebGPU, la sortie reste dans un tampon du GPU (preferredOutputLocation) ; getData() attend la fin du calcul
             puis copie le tenseur dans la mémoire du CPU. Ce temps est mesuré à part. Les autres sorties sur GPU sont libérées. */
          let dlMs = null, loc = 'cpu';
          { const ot = H.ort_tensor;
            if (ot && ot.location === 'gpu-buffer') {
              for (const v of Object.values(out)) if (v !== H && v?.ort_tensor?.location === 'gpu-buffer') try { v.ort_tensor.dispose(); } catch {}
              const ta = performance.now(); const data = await ot.getData(true); dlMs = performance.now() - ta; H = new lib.Tensor(ot.type, data, ot.dims); loc = 'gpu-buffer';
            } }
          const t2b = t2 + (dlMs || 0);
          let upB = 0; for (const k of ['input_ids', 'attention_mask', 'token_type_ids']) if (enc[k]) upB += enc[k].data.length * 8;   // int64 : 8 octets
          const [, T, dim] = H.dims; const h = H.data; const mask = enc.attention_mask.data;
          const pooled = new Float64Array(dim); let cnt = 0;
          for (let t = 0; t < T; t++) { const m = Number(mask[t]); if (!m) continue; cnt += m; for (let j = 0; j < dim; j++) pooled[j] += h[t * dim + j] * m; }
          let nrm = 0; for (let j = 0; j < dim; j++) { pooled[j] /= Math.max(cnt, 1e-9); nrm += pooled[j] * pooled[j]; } nrm = Math.sqrt(nrm);
          const vec = new Float32Array(dim); for (let j = 0; j < dim; j++) vec[j] = pooled[j] / Math.max(nrm, 1e-12);
          const t3 = performance.now();
          /* Contrôle croisé : mêmes opérations par les fonctions de la bibliothèque (mean_pooling + normalize). */
          let libDiff = null;
          try { const ref = lib.mean_pooling(H, enc.attention_mask).normalize(2, -1).data; libDiff = 0; for (let j = 0; j < dim; j++) libDiff = Math.max(libDiff, Math.abs(ref[j] - vec[j])); } catch {}
          const res = {req: d.req, i, key: it.key, T, Tfull, dim, ms: {tok: t1 - t0, fwd: t2 - t1, dl: dlMs, pool: t3 - t2b}, loc, bytes: {up: upB, down: T * dim * 4}, normPre: nrm, libDiff, dims: H.dims, out: Object.keys(out)};
          if (d.detail) {
            const ids = Array.from(enc.input_ids.data, Number);
            res.ids = ids; res.pieces = ids.map(raw); res.special = ids.map(x => specials.has(x)); res.full = full;
            res.tt = enc.token_type_ids ? Array.from(enc.token_type_ids.data, Number) : null;
            const TT = Math.min(T, 48), DD = Math.min(dim, 32); const heat = new Float32Array(TT * DD);
            for (let t = 0; t < TT; t++) for (let j = 0; j < DD; j++) heat[t * DD + j] = h[t * dim + j];
            const tokNorm = new Float32Array(T); for (let t = 0; t < T; t++) { let s = 0; for (let j = 0; j < dim; j++) s += h[t * dim + j] ** 2; tokNorm[t] = Math.sqrt(s); }
            res.heat = heat; res.heatT = TT; res.heatD = DD; res.tokNorm = tokNorm; res.pooled = Float32Array.from(pooled);
          }
          res.vec = vec;
          send('vec', res, [vec.buffer]);
        }
        reportRam('embed-end');
        send('embedDone', {req: d.req});
      }
    } catch (e) { send('error', {text: e.stack || String(e), during: d.type, req: d.req}); }
  };
  send('boot'); setInterval(reportRam, 1000);
  self.addEventListener('unhandledrejection', e => send('error', {text: 'Worker encodeur : ' + (e.reason?.stack || String(e.reason))}));
}
const ENC_WORKER_SOURCE = '(' + nexusEncoderWorker.toString() + ')()';

/* ---------------- État et API de la session encodeur (page) ---------------- */
const E = {phase: 'idle', loaded: null, info: null, wasm: null, wasmN: null, loadT0: 0, loadMs: null, marks: {}, req: 0, pending: new Map(), last: null, sel: 0, runs: 0};
let encWorker = null, encURL = null, encDeadline = null;
let encActive = 'minilm';
const encPacks = () => PACKS.filter(p => p.kind === 'Embedding');
const encBusy = () => E.phase === 'loading' || E.phase === 'busy';
function encRelease() {
  clearTimeout(encDeadline);
  for (const [, p] of E.pending) p.reject(Error('session encodeur fermée'));
  E.pending.clear();
  if (encWorker) encWorker.terminate(); encWorker = null;
  if (encURL) URL.revokeObjectURL(encURL); encURL = null;
  E.loaded = null; E.info = null; E.wasm = null; E.wasmN = null; E.marks = {}; E.dev = null;
}
function encSetPhase(p, label) { E.phase = p; E.label = label; log('Encodeur · ' + label); }
function encFail(text) { encRelease(); encSetPhase('error', 'ERREUR'); E.err = text.split('\n')[0]; log(text); embHint('Encodeur : ' + E.err, 'err'); renderAll(); }
function encLoad() {
  const p = packById(encActive);
  if (encBusy() || E.loaded || !p || p.kind !== 'Embedding' || missingFor(p).length) return;
  E.loadT0 = performance.now(); E.loadMs = null; E.marks = {}; E.err = null; E.last = null;
  encSetPhase('loading', 'CHARGEMENT'); embHint('Encodeur : worker indépendant, lecture locale des fichiers…'); renderAll();
  try {
    encURL = URL.createObjectURL(new Blob([ENC_WORKER_SOURCE], {type: 'text/javascript'}));
    encWorker = new Worker(encURL);
    encWorker.onerror = e => { e.preventDefault(); encFail('Worker encodeur : ' + (e.message || 'erreur sans détail')); };
    encWorker.onmessage = ({data}) => onEncWorker(data, p);
    encDeadline = setTimeout(() => encFail('Initialisation de l\'encodeur > 180 s'), 180000);
    const w = encWeight(p);
    const names = [...p.urls.map(([n]) => basename(n)).filter(n => !n.endsWith('.onnx')), w, ...RUNTIME];
    const files = names.map(n => [n, RUNTIME.includes(n) ? rootFiles.get(n) : fileOf(p, n)]);
    E.devReq = encDevPref; encWorker.postMessage({type: 'load', device: encDevPref, repo: p.repo, weight: w, dtype: w === 'model.onnx' ? 'fp32' : 'q8', files});
  } catch (e) { encFail(String(e)); }
}
function encUnload() {
  if (encBusy() || !E.loaded) return;
  encRelease(); encSetPhase('idle', 'DÉCHARGÉ'); embHint('Encodeur déchargé : worker et mémoire WASM libérés. Les vecteurs déjà calculés restent affichés.'); renderAll();
}
/* Fichier de poids présent pour un pack encodeur : version INT8 du catalogue, sinon FP32. */
function encWeight(p) { for (const n of [basename(p.urls.find(([u]) => u.endsWith('.onnx'))[0]), ...(p.alt || [])]) if (fileOf(p, n)?.size > 0) return n; return null; }
function onEncWorker(d, p) {
  switch (d.type) {
    case 'boot': log('Worker encodeur démarré'); break;
    case 'ram': E.wasm = d.wasm; E.wasmN = d.n; if (S.view === 'embed') renderEmbRam(); break;
    case 'mark': E.marks[d.name] = w2p(d.t) - E.loadT0; break;
    case 'read': log('Encodeur · lecture locale · ' + d.name + ' · ' + bytes(d.size)); if (S.view === 'embed') { pulse('eWireLoad'); fly(d.name, 'eStorage', d.name.endsWith('.onnx') ? 'eCellW' : 'eRam', d.name.endsWith('.onnx') ? 'weight' : 'ctx', 700); } break;
    case 'log': log(d.text); break;
    case 'ready': {
      clearTimeout(encDeadline); E.loadMs = performance.now() - E.loadT0; E.loaded = p.id;
      const w = encWeight(p);
      E.info = {...d, pack: p.id, name: p.name, weight: w, dtype: w === 'model.onnx' ? 'fp32' : 'q8', size: fileOf(p, w)?.size || 0, enc: p.enc, dim: d.cfg.hidden, params: bertParams(d.cfg)};
      E.wasmLoad = E.wasm; E.dev = d.dev || {requested: 'wasm', used: 'wasm', fallback: null, adapter: null};
      log('Encodeur · mode ' + (E.dev.requested === 'webgpu' ? 'GPU' : 'CPU') + ' · appareil utilisé : ' + encDevText(E.dev) + (E.dev.fallback ? ' · repli : ' + E.dev.fallback : ''));
      encSetPhase('ready', 'PRÊT'); embHint('Encodeur prêt en ' + fmt(E.loadMs / 1000, 1) + ' s. Écrire des textes (un par ligne) puis ▶ Encoder.');
      renderAll(); break;
    }
    case 'vec': { const q = E.pending.get(d.req); if (q) { q.out[d.i] = d; q.onItem?.(d, q.out.filter(Boolean).length, q.n); } break; }
    case 'embedDone': { const q = E.pending.get(d.req); if (q) { E.pending.delete(d.req); q.resolve(q.out); } break; }
    case 'error': {
      const q = d.req != null ? E.pending.get(d.req) : null;
      if (q) { E.pending.delete(d.req); q.reject(Error(d.text.split('\n')[0])); if (E.phase === 'busy') encSetPhase('ready', 'PRÊT'); }
      else encFail(d.text);
      break;
    }
  }
}
/* Encode des textes. role : 'query' ou 'passage' (préfixe E5 selon la carte du modèle), 'none' : aucun préfixe. */
function encEmbed(texts, {role = 'query', detail = false, onItem = null} = {}) {
  if (!encWorker || !E.loaded || E.phase !== 'ready' && E.phase !== 'busy') return Promise.reject(Error('aucun encodeur chargé'));
  const p = packById(E.loaded); const prefix = role === 'none' ? '' : (p.enc.prefix?.[role] || '');
  const req = ++E.req;
  return new Promise((resolve, reject) => {
    E.pending.set(req, {resolve, reject, onItem, out: [], n: texts.length});
    encWorker.postMessage({type: 'embed', req, items: texts.map((t, i) => ({key: i, text: t})), prefix, maxLen: p.enc.maxTokens, detail});
  });
}
/* Paramètres d'un encodeur de type BERT (sans couche « pooler », absente de la sortie last_hidden_state). EST. */
function bertParams(c) {
  if (!c || !['bert', 'xlm-roberta', 'roberta'].includes(c.type)) return null;
  const d = c.hidden, I = c.inter, V = c.vocab, P = c.pos, Ty = c.types || 0, L = c.layers;
  if (![d, I, V, P, L].every(x => x > 0)) return null;
  const emb = V * d + P * d + Ty * d + 2 * d;
  const attL = 4 * (d * d + d) + 2 * d, mlpL = d * I + I + I * d + d + 2 * d;
  return {emb, attL, mlpL, L, total: emb + (attL + mlpL) * L};
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const norm2 = a => Math.sqrt(dot(a, a));
/* Cosinus complet (a·b / |a||b|) : calculé explicitement, même si les vecteurs sont normalisés (le produit scalaire suffit alors). */
const cosine = (a, b) => dot(a, b) / (norm2(a) * norm2(b));

/* ---------------- Vue Embedding ---------------- */
const EMB_EXAMPLES = {
  en: ['A relay is an electrically operated switch.', 'An electromagnet pulls a contact to open or close a circuit.', 'The cat is sleeping on the sofa.', 'Un relais est un interrupteur commandé électriquement.', 'Paris is the capital of France.'],
};
function embHint(text, cls = '') { const h = $('eHint'); if (!h) return; h.textContent = text; h.className = cls; h.title = text; }
async function embRun() {
  if (E.phase !== 'ready') return;
  if (EMB_DST === 'index') { await embIndex(); return; }
  IDX_MSG = IDX_MSG && IDX_MSG.from === 'embed' ? null : IDX_MSG;
  const texts = $('eTexts').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 8);
  if (!texts.length) { embHint('Aucun texte : écrire au moins une ligne.', 'warn'); return; }
  const role = $('eRole').value;
  encSetPhase('busy', 'ENCODAGE'); cancelFlow(); renderAll();
  const t0 = performance.now(); const runNo = ++E.runs;
  FP = {mode: 'sim', run: true, step: 3, src: embSrcInfo(), n: texts.length, done: 0, dim: null, ms: null, dev: E.dev}; renderEmbPath();
  fly(texts.length + ' texte(s)', 'eInBox', 'eTokSt', 'data', 500);
  try {
    const out = await encEmbed(texts, {role, detail: true, onItem: (d, k, n) => { embHint('Encodage ' + k + ' / ' + n + '…'); FP.done = k; renderEmbPath(); }});
    const ms = performance.now() - t0;
    Object.assign(FP, {run: false, step: 5, dim: out[0].dim, ms, fwd: out.reduce((a, r) => a + r.ms.fwd, 0)});
    E.last = {no: runNo, role, texts, res: out, ms, pack: E.loaded, prefix: packById(E.loaded).enc.prefix?.[role] || ''};
    E.sel = Math.min(E.sel, out.length - 1);
    encSetPhase('ready', 'PRÊT');
    embHint(out.length + ' vecteur(s) de ' + out[0].dim + ' dimensions en ' + fmt(ms, 0) + ' ms. Cliquer une ligne de la matrice pour suivre ce texte dans la chaîne.');
    embAnimate();
  } catch (e) { if (E.loaded) encSetPhase('ready', 'PRÊT'); embHint('Encodage impossible : ' + e.message, 'err'); if (FP && FP.run) Object.assign(FP, {run: false, err: e.message}); }
  renderAll();
}

/* Une requête dans Exécution reste indépendante des lots et des collections de l’atelier Embedding. */
async function runVector(text) {
  const target = $('vectorResult'), pack = packById(E.loaded);
  target.textContent = 'Encodage de la requête…';
  encSetPhase('busy', 'ENCODAGE'); renderAll();
  try {
    const start = performance.now();
    const [r] = await encEmbed([text], {role: 'query', detail: true});
    const ms = performance.now() - start, prefix = pack.enc.prefix?.query || '';
    target.innerHTML = '<div class="resultStats"><strong>' + r.vec.length + ' dimensions</strong><span>Norme L2 · ' + fmt(norm2(r.vec), 4) +
      '</span><span>' + r.T + ' tokens</span><span>' + fmt(ms, 1) + ' ms</span></div>' +
      '<div class="vbars">' + vecBars(r.vec) + '</div><p>48 premières coordonnées · <b>positives</b> et <em>négatives</em>. Ces valeurs décrivent le texte. Les poids du modèle restent inchangés.</p>' +
      '<details><summary>Voir la saisie et toutes les coordonnées</summary><pre></pre></details>';
    target.querySelector('pre').textContent = mmShort(pack) + ' · ' + prefix + text + '\n\n' + JSON.stringify(Array.from(r.vec));
  } catch (e) { target.textContent = 'Encodage impossible · ' + e.message; }
  finally {
    if (E.loaded && E.phase === 'busy') encSetPhase('ready', 'PRÊT');
    renderAll();
  }
}

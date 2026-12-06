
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
  const observed = new Set(); const NativeMemory = WebAssembly.Memory;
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
        model = await lib.AutoModel.from_pretrained(repoId, {device: 'wasm', dtype: d.dtype});
        mark('session');
        /* Empreinte du fichier de poids : identifie l'encodeur qui a produit les vecteurs (l'index s'y réfère). */
        const sha = hex(await crypto.subtle.digest('SHA-256', await local(d.weight).arrayBuffer())); mark('hash');
        specials = new Set((tok.all_special_ids || []).map(Number));
        const sess = model.sessions ? (model.sessions.model || Object.values(model.sessions)[0]) : null;
        const io = sess ? {inputs: [...(sess.inputNames || [])], outputs: [...(sess.outputNames || [])]} : null;
        const rawCfg = {}; for (const [k, v] of Object.entries(cfg)) if (v === null || ['number', 'string', 'boolean'].includes(typeof v)) rawCfg[k] = v;
        let vocabTok = null; try { vocabTok = tok.model.vocab?.length ?? tok.model.tokens_to_ids?.size ?? null; } catch {}
        reportRam();
        send('ready', {io, raw: rawCfg, sha, vocabTok, tokClass: tcfg.tokenizer_class || '?', modelClass: (cfg.architectures || ['?'])[0],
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
          const H = out.last_hidden_state ?? out.token_embeddings ?? Object.values(out)[0];
          const [, T, dim] = H.dims; const h = H.data; const mask = enc.attention_mask.data;
          const pooled = new Float64Array(dim); let cnt = 0;
          for (let t = 0; t < T; t++) { const m = Number(mask[t]); if (!m) continue; cnt += m; for (let j = 0; j < dim; j++) pooled[j] += h[t * dim + j] * m; }
          let nrm = 0; for (let j = 0; j < dim; j++) { pooled[j] /= Math.max(cnt, 1e-9); nrm += pooled[j] * pooled[j]; } nrm = Math.sqrt(nrm);
          const vec = new Float32Array(dim); for (let j = 0; j < dim; j++) vec[j] = pooled[j] / Math.max(nrm, 1e-12);
          const t3 = performance.now();
          /* Contrôle croisé : mêmes opérations par les fonctions de la bibliothèque (mean_pooling + normalize). */
          let libDiff = null;
          try { const ref = lib.mean_pooling(H, enc.attention_mask).normalize(2, -1).data; libDiff = 0; for (let j = 0; j < dim; j++) libDiff = Math.max(libDiff, Math.abs(ref[j] - vec[j])); } catch {}
          const res = {req: d.req, i, key: it.key, T, Tfull, dim, ms: {tok: t1 - t0, fwd: t2 - t1, pool: t3 - t2}, normPre: nrm, libDiff, dims: H.dims, out: Object.keys(out)};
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
  E.loaded = null; E.info = null; E.wasm = null; E.wasmN = null; E.marks = {};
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
    encWorker.postMessage({type: 'load', repo: p.repo, weight: w, dtype: w === 'model.onnx' ? 'fp32' : 'q8', files});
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
      E.wasmLoad = E.wasm;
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
  const texts = $('eTexts').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 8);
  if (!texts.length) { embHint('Aucun texte : écrire au moins une ligne.', 'warn'); return; }
  const role = $('eRole').value;
  encSetPhase('busy', 'ENCODAGE'); cancelFlow(); renderAll();
  const t0 = performance.now(); const runNo = ++E.runs;
  fly(texts.length + ' texte(s)', 'eInBox', 'eTokSt', 'data', 500);
  try {
    const out = await encEmbed(texts, {role, detail: true, onItem: (d, k, n) => { embHint('Encodage ' + k + ' / ' + n + '…'); }});
    const ms = performance.now() - t0;
    E.last = {no: runNo, role, texts, res: out, ms, pack: E.loaded, prefix: packById(E.loaded).enc.prefix?.[role] || ''};
    E.sel = Math.min(E.sel, out.length - 1);
    encSetPhase('ready', 'PRÊT');
    embHint(out.length + ' vecteur(s) de ' + out[0].dim + ' dimensions en ' + fmt(ms, 0) + ' ms. Cliquer une ligne de la matrice pour suivre ce texte dans la chaîne.');
    embAnimate();
  } catch (e) { if (E.loaded) encSetPhase('ready', 'PRÊT'); embHint('Encodage impossible : ' + e.message, 'err'); }
  renderAll();
}
function embAnimate() {
  const r = E.last?.res[E.sel]; if (!r) return;
  const steps = [['eTokSt', 'eEncSt', r.T + ' IDs', 'ctx'], ['eEncSt', 'eHidSt', '[' + r.dims.join('×') + ']', 'data'], ['eHidSt', 'ePoolSt', 'moyenne', 'data'], ['ePoolSt', 'eNormSt', '|v|=' + fmt(r.normPre, 2), 'data'], ['eNormSt', 'eVecSt', r.dim + ' dim', 'out'], ['eVecSt', 'eSimBox', 'cos', 'out']];
  steps.forEach(([a, b, t, k], i) => later(() => { fly(t, a, b, k, 520); if (i === 0) fly('W', 'eCellW', 'eEncSt', 'weight', 520); }, i * 420));
}
function renderEmb() {
  if (S.view !== 'embed') return;
  renderEmbStorage(); renderEmbRam(); renderEmbPipe(); renderEmbSim();
  $('eRun').disabled = E.phase !== 'ready';
  $('eTexts').disabled = encBusy();
  const p = packById(E.loaded || encActive);
  const pre = p?.enc?.prefix || {}; const hasPre = !!(pre.query || pre.passage);
  $('eRole').disabled = encBusy() || !hasPre;
  [...$('eRole').options].forEach(o => { o.textContent = o.value === 'none' ? 'sans préfixe' : (pre[o.value] ? '« ' + pre[o.value] + '»' : o.value + ' (aucun préfixe)'); });
  $('ePhase').textContent = '● ' + (E.label || 'VEILLE'); $('ePhase').className = E.phase === 'error' ? 'err' : encBusy() ? 'busy' : '';
  $('eBtnArch').disabled = !E.loaded;
  if (E.phase === 'idle' && !E.loaded) {
    const q = packById(encActive);
    if (!totalBytes()) embHint('Étape 1 : STOCKAGE → Gérer → importer le dossier (runtime à la racine, encodeur dans le sous-dossier minilm/ ou e5small/).');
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
  $('eVCfg').textContent = pk?.enc ? 'moyenne masquée · L2' : '—';
  $('eNCfg').textContent = pk?.enc ? 'max ' + pk.enc.maxTokens + ' tokens · ' + (pk.enc.prefix?.query ? 'préfixes « query: » / « passage: »' : 'sans préfixe') + ' · ' + pk.enc.src : 'pooling, normalisation';
  const scale = Math.max(I ? I.size : 0, E.wasm || 0, vecB);
  $('eScaleEmpty').hidden = scale > 0;
  $('eScaleSegs').innerHTML = scale ? [[I ? I.size : 0, 'var(--purple)', 'Poids (fichier ONNX)'], [vecB, 'var(--green)', 'Vecteurs (page)']].map(([v, c, n]) => '<i style="width:' + (100 * v / scale) + '%;background:' + c + '" title="' + esc(n + ' · ' + bytes(v)) + '"></i>').join('') : '';
  const fr = $('eScaleWasm'); fr.hidden = !(E.wasm && scale); if (!fr.hidden) fr.style.width = (100 * E.wasm / scale) + '%';
}
const heatColor = (v, m) => { const x = Math.max(-1, Math.min(1, v / (m || 1))); return x >= 0 ? 'rgba(255,179,71,' + (0.12 + 0.88 * x).toFixed(3) + ')' : 'rgba(57,220,255,' + (0.12 - 0.88 * x).toFixed(3) + ')'; };
function vecBars(v, n = 48) { const k = Math.min(n, v.length); let m = 1e-9; for (let i = 0; i < k; i++) m = Math.max(m, Math.abs(v[i])); let h = ''; for (let i = 0; i < k; i++) { const x = v[i] / m; h += '<b title="dim ' + i + ' : ' + v[i].toFixed(5) + '"><i style="height:' + (50 * Math.abs(x)).toFixed(1) + '%;' + (x >= 0 ? 'bottom:50%' : 'top:50%') + ';background:' + (x >= 0 ? 'var(--amber)' : 'var(--cyan)') + '"></i></b>'; } return h; }
function renderEmbPipe() {
  const I = E.info, r = E.last?.res[E.sel];
  $('eCpuMeta').textContent = I ? I.name + ' · ' + I.dtype.toUpperCase() + ' · ' + I.cfg.layers + ' couches · d=' + I.cfg.hidden + ' · vocab ' + fmt(I.cfg.vocab, 0) + ' · session indépendante du LLM' : 'Aucun encodeur en RAM';
  $('eNL').textContent = I ? I.cfg.layers : 'L';
  if (!r) {
    $('eTokBig').textContent = '—'; $('eTokStrip').innerHTML = ''; $('eTokNote').textContent = 'texte → tokens du vocabulaire de l\'encodeur → IDs';
    $('eHeat').innerHTML = ''; $('eHidBig').textContent = '—'; $('eHidNote').textContent = 'un vecteur par token (contextualisé)';
    $('ePoolBars').innerHTML = ''; $('ePoolNote').textContent = 'moyenne des vecteurs, masque d\'attention appliqué';
    $('eNormBars').innerHTML = ''; $('eNormNote').textContent = 'division par la norme L2';
    $('eVecBig').textContent = '—'; $('eVecNote').textContent = 'vecteur final';
    renderEncMask(null); return;
  }
  $('eTokBig').textContent = r.T + ' IDs';
  $('eTokStrip').innerHTML = r.pieces.slice(0, 14).map((pc, i) => '<span class="chip ' + (r.special[i] ? 'sp' : 'ctx') + '">' + esc(showPiece(pc)) + '<small>' + r.ids[i] + '</small></span>').join('');
  $('eTokNote').innerHTML = (E.last.prefix ? 'préfixe « ' + esc(E.last.prefix) + '» inclus · ' : '') + r.special.filter(Boolean).length + ' spéciaux ' + T.obs + (r.Tfull > r.T ? ' · <b style="color:var(--amber)">tronqué : ' + r.Tfull + ' → ' + r.T + '</b>' : '');
  renderEncMask(r);
  let m = 1e-9; for (const x of r.heat) m = Math.max(m, Math.abs(x));
  let h = ''; for (let t = 0; t < r.heatT; t++) { h += '<div>'; for (let j = 0; j < r.heatD; j++) h += '<i style="background:' + heatColor(r.heat[t * r.heatD + j], m) + '"></i>'; h += '</div>'; }
  $('eHeat').innerHTML = h; $('eHeat').title = 'Valeurs réelles de last_hidden_state : ' + r.heatT + ' premiers tokens × ' + r.heatD + ' premières dimensions (sur ' + r.dim + '). Orange positif, cyan négatif, échelle ±' + m.toFixed(3);
  $('eHidBig').textContent = '[' + r.dims.join(' × ') + ']';
  $('eHidNote').innerHTML = 'sortie ' + esc(r.out.join(', ')) + ' ' + T.obs + ' · ' + r.heatT + ' tok × ' + r.heatD + ' dim affichés · passage ' + fmt(r.ms.fwd, 1) + ' ms';
  $('ePoolBars').innerHTML = vecBars(r.pooled);
  $('ePoolNote').innerHTML = 'Σ / ' + r.T + ' positions (masque = 1) · |v| = ' + fmt(r.normPre, 4) + ' ' + T.obs;
  $('eNormBars').innerHTML = vecBars(r.vec);
  $('eNormNote').innerHTML = 'v / ' + fmt(r.normPre, 4) + ' → |v| = ' + fmt(norm2(r.vec), 6) + ' ' + T.obs;
  $('eVecBig').textContent = r.dim + ' dim';
  $('eVecNote').innerHTML = 'float32 · ' + bytes(r.vec.byteLength) + '<br>écart bibliothèque ' + (r.libDiff == null ? '—' : r.libDiff.toExponential(1)) + ' ' + T.obs;
}
function renderEncMask(r) {
  const svg = $('eMaskSvg'); const N = 6; const n = r ? Math.min(N, r.T) : N; const cs = 13, x0 = 22, y0 = 10; let h = '';
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) h += '<rect x="' + (x0 + b * cs) + '" y="' + (y0 + a * cs) + '" width="' + (cs - 2) + '" height="' + (cs - 2) + '" fill="' + (r ? '#3aa9d0' : '#1d4054') + '"/>';
  h += '<text x="2" y="' + (y0 + 20) + '" fill="#9fd7e8" font-size="7">Q</text><text x="' + (x0 + n * cs + 3) + '" y="18" fill="#9fd7e8" font-size="7">K</text>';
  svg.innerHTML = h;
  $('eEncNote').textContent = r ? 'chaque token voit tous les autres (' + r.T + ' × ' + r.T + ') · 1 seul passage · pas de cache K/V' : 'attention bidirectionnelle : pas de masque causal';
}
function renderEmbSim() {
  const L = E.last; const box = $('eSim');
  if (!L) { box.innerHTML = '<p class="mini">Les similarités cosinus entre les vecteurs calculés s\'afficheront ici. Une valeur ne dit rien seule : on compare des classements. Pour E5, la carte du modèle indique que les scores se concentrent entre 0,7 et 1.</p>'; $('eSimMeta').textContent = '—'; return; }
  const n = L.res.length; const V = L.res.map(r => r.vec);
  let h = '<table class="simt"><tr><th></th>' + L.texts.map((_, j) => '<th>' + (j + 1) + '</th>').join('') + '<th class="tx">texte</th></tr>';
  for (let i = 0; i < n; i++) {
    h += '<tr class="' + (i === E.sel ? 'on' : '') + '" data-row="' + i + '"><th>' + (i + 1) + '</th>';
    for (let j = 0; j < n; j++) { const c = cosine(V[i], V[j]); h += '<td style="background:' + heatColor(c, 1) + '" title="cos(' + (i + 1) + ',' + (j + 1) + ') = ' + c.toFixed(6) + '">' + c.toFixed(3) + '</td>'; }
    h += '<td class="tx" title="' + esc(L.texts[i]) + '">' + esc(L.texts[i]) + '</td></tr>';
  }
  h += '</table>';
  const s = E.sel, rk = L.res.map((r, j) => [j, cosine(V[s], V[j])]).filter(([j]) => j !== s).sort((a, b) => b[1] - a[1]);
  h += '<div class="mini">Plus proches de <b>' + (s + 1) + '</b> : ' + rk.map(([j, c]) => (j + 1) + ' (' + c.toFixed(3) + ')').join(' › ') + ' ' + T.obs + '</div>';
  box.innerHTML = h;
  box.querySelectorAll('[data-row]').forEach(tr => tr.onclick = () => { E.sel = Number(tr.dataset.row); cancelFlow(); renderEmb(); embAnimate(); });
  $('eSimMeta').textContent = n + ' × ' + n + ' · cos = a·b / (|a|·|b|) · ' + (L.prefix ? 'préfixe « ' + L.prefix + '»' : 'sans préfixe');
}
/* Vérifications numériques visibles (inspecteur) : norme 1, cos(a,a) = 1, symétrie, produit scalaire = cosinus, accord avec la bibliothèque, déterminisme. */
function embChecks() {
  const L = E.last; if (!L) return null;
  const V = L.res.map(r => r.vec); let normErr = 0, selfErr = 0, symErr = 0, dotErr = 0, lib = 0;
  for (let i = 0; i < V.length; i++) {
    normErr = Math.max(normErr, Math.abs(norm2(V[i]) - 1)); selfErr = Math.max(selfErr, Math.abs(cosine(V[i], V[i]) - 1)); lib = Math.max(lib, L.res[i].libDiff ?? 0);
    for (let j = 0; j < V.length; j++) { symErr = Math.max(symErr, Math.abs(cosine(V[i], V[j]) - cosine(V[j], V[i]))); dotErr = Math.max(dotErr, Math.abs(dot(V[i], V[j]) - cosine(V[i], V[j]))); }
  }
  return {normErr, selfErr, symErr, dotErr, lib};
}
function openEmbVectors() {
  const L = E.last; const c = embChecks();
  if (!L) { popup('Vecteurs', '<p>Aucun vecteur calculé.</p>'); return; }
  const r = L.res[E.sel];
  popup('Vecteurs · texte ' + (E.sel + 1), '<p><b>Texte envoyé à l\'encodeur</b> ' + T.obs + ' : <code>' + esc(r.full) + '</code></p>' +
    '<h4>Tokens réels</h4><div class="toks">' + r.pieces.map((pc, i) => '<span class="chip ' + (r.special[i] ? 'sp' : 'ctx') + '" title="ID ' + r.ids[i] + (r.tt ? ' · type ' + r.tt[i] : '') + ' · norme du vecteur de sortie ' + r.tokNorm[i].toFixed(3) + '">' + esc(showPiece(pc)) + '<small>' + r.ids[i] + '</small></span>').join('') + '</div>' +
    '<h4>Mesures</h4><table><tr><th>Étape</th><th>Valeur</th><th>Nature</th></tr>' +
    [['Tokens (après troncature)', r.T + (r.Tfull > r.T ? ' (texte complet : ' + r.Tfull + ')' : ''), 'obs'], ['Sortie de l\'encodeur', '[' + r.dims.join(', ') + '] · ' + r.out.join(', '), 'obs'], ['Durée tokenisation', fmt(r.ms.tok, 2) + ' ms', 'obs'], ['Durée du passage (forward)', fmt(r.ms.fwd, 2) + ' ms', 'obs'], ['Durée pooling + normalisation', fmt(r.ms.pool, 3) + ' ms', 'obs'], ['Norme avant normalisation', fmt(r.normPre, 6), 'obs'], ['Norme après', fmt(norm2(r.vec), 8), 'obs'], ['Écart max. avec mean_pooling + normalize de la bibliothèque', r.libDiff == null ? '—' : r.libDiff.toExponential(2), 'obs']].map(([a, b, n]) => '<tr><td>' + a + '</td><td>' + esc(b) + '</td><td>' + T[n] + '</td></tr>').join('') + '</table>' +
    '<h4>Contrôles sur les ' + L.res.length + ' vecteurs</h4><table><tr><th>Propriété</th><th>Écart max.</th></tr><tr><td>|v| = 1</td><td>' + c.normErr.toExponential(1) + '</td></tr><tr><td>cos(a, a) = 1</td><td>' + c.selfErr.toExponential(1) + '</td></tr><tr><td>cos(a, b) = cos(b, a)</td><td>' + c.symErr.toExponential(1) + '</td></tr><tr><td>a·b = cos(a, b) (vecteurs normalisés)</td><td>' + c.dotErr.toExponential(1) + '</td></tr><tr><td>accord avec la bibliothèque</td><td>' + c.lib.toExponential(1) + '</td></tr></table>' +
    '<h4>Vecteur complet (' + r.dim + ' valeurs, float32)</h4><pre>' + Array.from(r.vec, x => x.toFixed(5)).join(' ') + '</pre>' +
    '<p class="muted">Toutes ces valeurs sont lues dans les tenseurs réels du worker encodeur. Rien n\'est tiré de l\'embedding interne du LLM.</p>');
}
function openEncArch() {
  const I = E.info; if (!I) return;
  const P = I.params, p = packById(I.pack);
  popup('Architecture de l\'encodeur', '<p>' + esc(I.name) + ' · ' + esc(I.weight) + ' (' + bytes(I.size) + ') · classe ' + esc(I.modelClass) + ' · tokenizer ' + esc(I.tokClass) + '</p>' +
    '<p>SHA-256 des poids ' + T.obs + ' : <code>' + I.sha + '</code></p>' +
    '<h4>Graphe ONNX ' + T.obs + '</h4><p>Entrées : ' + (I.io ? I.io.inputs.map(x => '<code>' + esc(x) + '</code>').join(' ') : '—') + '<br>Sorties : ' + (I.io ? I.io.outputs.map(x => '<code>' + esc(x) + '</code>').join(' ') : '—') + '</p>' +
    '<h4>Configuration</h4><table><tr><td>Couches</td><td>' + I.cfg.layers + '</td></tr><tr><td>Dimension d</td><td>' + I.cfg.hidden + '</td></tr><tr><td>Têtes</td><td>' + I.cfg.heads + '</td></tr><tr><td>MLP</td><td>' + I.cfg.inter + '</td></tr><tr><td>Vocabulaire (config / tokenizer)</td><td>' + I.cfg.vocab + ' / ' + (I.vocabTok ?? '—') + '</td></tr><tr><td>Positions max (config)</td><td>' + I.cfg.pos + '</td></tr><tr><td>Tokens max utilisés</td><td>' + p.enc.maxTokens + ' (' + esc(p.enc.src) + ')</td></tr></table>' +
    (P ? '<h4>Paramètres ' + T.est + '</h4><p>embeddings ' + fmt(P.emb, 0) + ' + ' + P.L + ' × (attention ' + fmt(P.attL, 0) + ' + MLP ' + fmt(P.mlpL, 0) + ') = <b>' + fmt(P.total, 0) + '</b> (sans couche « pooler », non utilisée ici)</p>' : '') +
    '<h4>Différences avec le LLM</h4><ul><li>Attention <b>bidirectionnelle</b> : chaque token voit toute la phrase. Pas de masque causal.</li><li>Un seul passage par texte, <b>aucun cache K/V</b>, aucune boucle de génération.</li><li>Sortie : un vecteur par token. NEXUS en fait la moyenne (pooling), puis le normalise.</li><li>Le tokenizer et le vocabulaire sont propres à l\'encodeur : les IDs ne sont pas ceux de SmolLM2.</li></ul>' +
    '<h4>Tokens spéciaux</h4><div class="toks">' + I.specialList.map(([id, t]) => '<span class="chip sp">' + esc(t) + '<small>' + id + '</small></span>').join('') + '</div>' +
    '<h4>config.json</h4><pre>' + esc(JSON.stringify(I.raw, null, 1)) + '</pre>');
}
function openEncCard() {
  const rows = encPacks().map(p => '<tr><td><b>' + esc(p.name) + '</b><br><span class="muted">' + esc(p.repo.replace(HF, '')) + '</span></td><td>' + esc(p.enc.license) + '</td><td>' + esc(p.enc.base) + '</td><td>moyenne masquée, L2, max ' + p.enc.maxTokens + (p.enc.prefix?.query ? ', « query: » / « passage: »' : '') + '</td><td>' + esc(p.enc.status) + '</td></tr>').join('');
  popup('Encodeurs du catalogue', '<table><tr><th>Pack</th><th>Licence</th><th>Modèle de base</th><th>Usage (carte du modèle)</th><th>État dans NEXUS</th></tr>' + rows + '</table>' +
    '<p class="muted">URL, licences et réglages vérifiés en ligne le 4 décembre 2026 sur les pages Hugging Face des dépôts (Xenova/…) et des modèles de base. Le dépôt Xenova/all-MiniLM-L6-v2 et le dépôt Xenova/multilingual-e5-small ne contiennent pas le dossier <code>1_Pooling</code> : le pooling est donc fixé par NEXUS d\'après la carte du modèle de base.</p>');
}

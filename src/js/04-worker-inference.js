/* =====================================================================
   WORKER D'INFÉRENCE
   Socle de la V0.28 conservé : Worker créé depuis un Blob, runtime et poids
   servis depuis les File locaux par interception de fetch, aucun accès réseau.
   Ajouts 0.30 (instrumentation, sans changer les dépendances) :
   - sélection du token entièrement exécutée par NEXUS (pénalité, T, top-k, top-p),
     car Transformers.js 3.8.1 n'applique pas top-p (TopPLogitsWarper commenté) ;
   - observation de chaque passage (prefill/decode) et des tenseurs present.* (cache K/V) ;
   - fragment de texte exact produit par chaque ID (décodage incrémental) ;
   - arrêt coopératif (InterruptableStoppingCriteria) qui conserve le modèle.
   ===================================================================== */
function nexusWorker() {
  const observed = new Set(); const NativeMemory = WebAssembly.Memory; let devInfo = null;
  try { WebAssembly.Memory = new Proxy(NativeMemory, {construct(t, a) { const m = Reflect.construct(t, a); observed.add(m); return m; }}); } catch {}
  function observeResult(r) { const inst = r.instance || r; for (const x of Object.values(inst.exports || {})) if (x instanceof NativeMemory) observed.add(x); return r; }
  for (const key of ['instantiate', 'instantiateStreaming']) { const fn = WebAssembly[key]; if (fn) WebAssembly[key] = async (...a) => observeResult(await fn.apply(WebAssembly, a)); }
  const send = (type, data = {}) => postMessage({type, ...data});
  const wasmBytes = () => { let n = 0; for (const m of observed) n += m.buffer.byteLength; return n; };
  const epoch = () => performance.timeOrigin + performance.now();   // horloge commune page/worker (ms depuis 1970)
  const reportRam = (tag = null) => send('ram', {wasm: observed.size ? wasmBytes() : null, n: observed.size, heap: self.performance?.memory?.usedJSHeapSize ?? null, t: epoch(), tag});
  const mark = name => send('mark', {name, t: epoch()});
  let g = null, lib = null, stopper = null, cur = null, specials = new Set();

  const piece = id => {
    try { const t = g.tokenizer.decode([Number(id)], {skip_special_tokens: false}); if (!t.includes('�')) return t; return g.tokenizer.model.convert_ids_to_tokens([Number(id)])[0]; }
    catch { return '?'; }
  };
  function softmaxInto(src, dst) { let m = -Infinity; for (let i = 0; i < src.length; i++) if (src[i] > m) m = src[i]; let s = 0; for (let i = 0; i < src.length; i++) { const e = src[i] === -Infinity ? 0 : Math.exp(src[i] - m); dst[i] = e; s += e; } for (let i = 0; i < dst.length; i++) dst[i] /= s; return dst; }

  /* Sélection du prochain ID, appliquée aux logits réels du modèle (0.71 : NEXUS fait aussi le tirage).
     Ordre (convention Hugging Face) : pénalité de répétition → température → top-k → top-p → tirage.
     Tirage : u = H(graine, index du pas) ∈ [0, 1[ ; on parcourt les candidats gardés par probabilité décroissante
     et on prend le premier dont la probabilité cumulée dépasse u. Même graine et même index → même u : un run
     est reproductible, et une reprise continue exactement la même suite de tirages.
     Les logits sont ensuite réduits à l'ID choisi : Transformers.js (mode glouton) ne fait que le recopier. */
  const unit = (seed, i) => { let t = ((seed >>> 0) ^ Math.imul(i + 1, 0x9E3779B1)) >>> 0; for (let r = 0; r < 2; r++) { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); t = (x ^ (x >>> 14)) >>> 0; } return t / 4294967296; };
  /* Contrainte sur les noms d'outils (harnais, étape C). Interrupteur « Contrainte outils », OFF par défaut.
     Quand le texte se termine par un nom d'outil en cours d'écriture (« "name": "calc… »), seuls les jetons qui
     prolongent un nom proposé (ou qui referment ce nom par un guillemet) gardent une probabilité ; les autres
     passent à -∞. S'il ne reste aucun jeton admissible, rien n'est masqué. NON VALIDÉ sur SmolLM2 (aucun modèle
     testable dans le conteneur). */
  let pieceCache = null;
  function constrainToolName(z, V, names) {
    if (!cur.out.length) return;   /* premier pas : rien n'est encore généré (decode([]) lève « token_ids must be a non-empty array ») */
    const txt = g.tokenizer.decode(cur.out, {skip_special_tokens: true});
    const m = /<tool_call>\s*\{\s*"name"\s*:\s*"([A-Za-z_]*)$/.exec(txt);
    if (!m) return;
    if (!pieceCache || pieceCache.g !== g || pieceCache.arr.length !== V) { const arr = new Array(V); for (let i = 0; i < V; i++) { try { arr[i] = g.tokenizer.decode([i], {skip_special_tokens: false}); } catch { arr[i] = ''; } } pieceCache = {g, arr}; }
    const partial = m[1], ok = new Uint8Array(V); let n = 0;
    for (let i = 0; i < V; i++) { const t = partial + pieceCache.arr[i]; if (names.some(nm => nm.startsWith(t) || t === nm + '"')) { ok[i] = 1; n++; } }
    if (!n) return;
    for (let i = 0; i < V; i++) if (!ok[i]) z[i] = -Infinity;
  }
  // Grammaire SVG optionnelle. Chaque choix se fait sur les logits du moteur.
  // Les fragments finissent par un séparateur pour distinguer, par exemple, 8 et 80.
  function* svgGrammar(rule, max) {
    const range = (start, end) => Array.from({length: Math.floor((end-start)/8)+1}, (_,i) => start+i*8);
    const attr = function* (name, values) {
      const field = yield values.map(v => name + '="' + v + '"');
      return field.split('"')[1];
    };
    const position = range(16, 192);
    const size = range(24, 136);
    const middle = rule.centered ? [128] : range(64, 192);
    for (;;) {
      const tag = (yield rule.tags.map(t => t + ' ')).trim();
      if (tag === 'rect') {
        const x = Number(yield* attr('x', rule.centered ? range(16,104) : position));
        const y = Number(yield* attr(' y', rule.centered ? (rule.square ? [x] : range(16,104)) : position));
        const w = yield* attr(' width', rule.centered ? [256-2*x] : size.filter(s=>s<=256-x && (!rule.square || s<=256-y)));
        yield* attr(' height', rule.square ? [w] : rule.centered ? [256-2*y] : size.filter(s=>s<=256-y));
      } else if (tag === 'circle' || tag === 'ellipse') {
        const cx = Number(yield* attr('cx', middle)), cy = Number(yield* attr(' cy', middle));
        const rx = Math.min(cx,256-cx), ry = Math.min(cy,256-cy);
        if (tag === 'circle') yield* attr(' r', range(16,Math.min(rx,ry)));
        else { yield* attr(' rx',range(16,rx)); yield* attr(' ry',range(16,ry)); }
      } else if (tag === 'line') {
        yield* attr('x1',range(8,104)); yield* attr(' y1',position);
        yield* attr(' x2',range(136,248)); yield* attr(' y2',position);
        yield* attr(' stroke-width',[2,4,6,8,12,16]);
      } else {
        const point = (xs,ys) => xs.flatMap(x => ys.map(y => x + ',' + y));
        yield point([96,128,160],[16,32,48]).map(p => 'points="' + p + ' ');
        yield point([208,224,240],[192,208,224]).map(p => p + ' ');
        yield point([16,32,48],[192,208,224]).map(p => p + '"');
      }
      yield* attr(tag === 'line' ? ' stroke' : ' fill', rule.fills);
      const close = '/>\n</svg>';
      const more = max - cur.step >= 55 && rule.tags.length > 1;
      if ((yield more ? [close, '/>\n  <'] : [close]) === close) return;
    }
  }
  function svgAllowed(guide) {
    while (true) {
      if (!guide.options) {
        const next = guide.grammar.next(guide.chosen);
        if (next.done) return null;
        guide.options = next.value.map(value => ({value, ids:guide.encode(value)}));
        guide.start = cur.out.length;
      }
      const n = cur.out.length - guide.start;
      if (n) guide.options = guide.options.filter(o => o.ids[n-1] === cur.out.at(-1));
      if (!guide.options.length) throw Error('Décodage SVG interrompu · jeton inattendu.');
      const done = guide.options.find(o => o.ids.length === n);
      if (!done) return new Set(guide.options.map(o => o.ids[n]));
      guide.chosen = done.value;
      guide.options = null;
    }
  }
  function makeSelector(G) {
    return (inputIds, logits) => {
      const z = logits[0].data, V = z.length;
      if (G.toolNames?.length && cur) constrainToolName(z, V, G.toolNames);
      const pRaw = softmaxInto(z, new Float32Array(V));
      // Conserver les probabilités brutes pour le panneau de calcul avant le masque SVG.
      if (cur.svgGuide) {
        const allowed = svgAllowed(cur.svgGuide);
        if (allowed) for (let i = 0; i < V; i++) if (!allowed.has(i)) z[i] = -Infinity;
      }
      let Hraw = 0; for (let i = 0; i < V; i++) if (pRaw[i] > 0) Hraw -= pRaw[i] * Math.log2(pRaw[i]);
      if (G.penalty !== 1) for (const id of new Set(inputIds[0])) { const t = Number(id); z[t] = z[t] < 0 ? z[t] * G.penalty : z[t] / G.penalty; }
      if (G.sample && G.temperature !== 1) for (let i = 0; i < V; i++) z[i] /= G.temperature;
      const pAdj = softmaxInto(z, new Float32Array(V));
      let order = []; for (let i = 0; i < V; i++) if (pAdj[i] > 1e-9) order.push(i);
      order.sort((a, b) => pAdj[b] - pAdj[a]);
      const kept = new Uint8Array(V); let nKeep;
      if (!G.sample) { nKeep = 1; }
      else {
        nKeep = order.length; const filtering = G.top_k > 0 || G.top_p < 1;
        if (G.top_k > 0) nKeep = Math.min(nKeep, G.top_k);
        if (G.top_p < 1) { let mk = 0; for (let k = 0; k < nKeep; k++) mk += pAdj[order[k]]; let cum = 0; for (let k = 0; k < nKeep; k++) { cum += pAdj[order[k]] / mk; if (cum >= G.top_p) { nKeep = k + 1; break; } } }
        if (!filtering) nKeep = V;
      }
      let massKept = 0;
      if (nKeep >= V) { kept.fill(1); massKept = 1; }
      else { for (let k = 0; k < nKeep; k++) { kept[order[k]] = 1; massKept += pAdj[order[k]]; } }
      const pFinal = i => kept[i] ? (G.sample ? pAdj[i] / massKept : 1) : 0;
      // Tirage (ou argmax en mode greedy)
      const idx = (cur.offset || 0) + cur.step;
      let chosen = order.length ? order[0] : 0, u = null;
      if (G.sample) {
        u = unit(G.seed, idx); let cum = 0, last = chosen; chosen = -1;
        for (let k = 0; k < order.length; k++) { const id = order[k]; if (!kept[id]) continue; last = id; cum += pFinal(id); if (u < cum) { chosen = id; break; } }
        if (chosen < 0) chosen = last;   // arrondi flottant : dernier candidat gardé
      }
      // Affichage : les 8 meilleurs candidats selon le modèle brut, et ce que les filtres en font.
      const topRaw = [];
      for (let i = 0; i < V; i++) { if (topRaw.length < 8 || pRaw[i] > pRaw[topRaw[topRaw.length - 1]]) { let j = topRaw.length; while (j > 0 && pRaw[topRaw[j - 1]] < pRaw[i]) j--; topRaw.splice(j, 0, i); if (topRaw.length > 8) topRaw.pop(); } }
      const rawRank = id => { let r = 1; const q = pRaw[id]; for (let i = 0; i < V; i++) if (pRaw[i] > q) r++; return r; };
      const top = topRaw.map((id, r) => ({id, rank: r + 1, pRaw: pRaw[id], pAdj: pAdj[id], pFinal: pFinal(id), kept: !!kept[id]}));
      cur.sel = {V, entropy: Hraw, nKeep: Math.min(nKeep, V), massKeptRaw: null, top, draw: {u, idx, chosen, seed: G.sample ? G.seed : null}, lookup: id => ({rank: rawRank(id), rankAdj: order.indexOf(id) + 1, pRaw: pRaw[id], pAdj: pAdj[id], pFinal: pFinal(id), kept: !!kept[id]})};
      let mr = 0; if (nKeep < V) for (let k = 0; k < nKeep; k++) mr += pRaw[order[k]]; else mr = 1; cur.sel.massKeptRaw = mr;
      for (let i = 0; i < V; i++) z[i] = -Infinity; z[chosen] = 0;
      return logits;
    };
  }

  /* RAG (0.70) : on ajoute les passages candidats dans l'ordre du classement tant que le nombre EXACT de tokens qu'ils
     occupent dans le prompt (gabarit compris) reste dans le budget. Le budget est réduit si la fenêtre de contexte l'exige. */
  function composeRag(r, limit, maxNew) {
    const sys = r.system ? [{role: 'system', content: r.system}] : [];   // 0.80 : consigne des outils, comptée dans le budget
    const hist = r.history || [];   // étape 2 : tours précédents, comptés dans le budget avant les passages
    const tmpl = content => g.tokenizer.apply_chat_template([...sys, ...hist, {role: 'user', content}], {tokenize: true, add_generation_prompt: true, return_tensor: false, return_dict: false}).length;
    const build = blocks => r.instruction + '\n\n' + (blocks.length ? 'Sources:\n\n' + blocks.join('\n\n') : 'Sources: none found.') + '\n\nQuestion: ' + r.question;
    const base = tmpl(build([]));
    const avail = limit ? limit - maxNew - base : Infinity;
    const budget = Math.max(0, Math.min(r.budget, avail));
    const blocks = [], inc = [], exc = []; let used = 0;
    r.passages.forEach((p, i) => {
      const block = '[' + (inc.length + 1) + '] (' + p.source + ')\n' + p.text;
      const t = tmpl(build([...blocks, block])) - base;
      if (t <= budget) { inc.push({i, label: inc.length + 1, tok: t - used}); blocks.push(block); used = t; }
      else exc.push({i, tok: tmpl(build([block])) - base, reason: 'budget'});
    });
    const content = build(blocks);
    send('rag', {inc, exc, base, avail: isFinite(avail) ? avail : null, budget, used, total: tmpl(content), content, t: epoch()});
    return [...sys, ...hist, {role: 'user', content}];
  }

  self.onmessage = async ({data: d}) => {
    if (d.type === 'stop') { if (stopper) { stopper.interrupt(); send('stopAck', {step: cur ? cur.step : null, t: epoch()}); send('log', {text: 'Worker : arrêt coopératif reçu après ' + (cur ? cur.step : '?') + ' ID(s)'}); } return; }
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
        send('log', {text: 'Worker : lecture config'});
        mark('start');
        const cfg = JSON.parse(await local('config.json').text()); mark('config');
        const bytes = new Uint8Array(await local('ort-wasm-simd-threaded.jsep.wasm').arrayBuffer());
        if (!WebAssembly.validate(bytes)) throw Error('WASM invalide');
        mark('wasm');
        /* 4.33 : les threads WASM d'ONNX Runtime sont des workers créés par « new Worker(new URL(import.meta.url)) » dans la colle .mjs.
           Cette occurrence garde l'URL réelle du module (blob:), les autres pointent vers l'origine fictive locale. */
        const url = async n => URL.createObjectURL(new Blob([(await local(n).text()).replace(/new Worker\(new URL\(import\.meta\.url\)/g, 'new Worker(new URL(__NEXUS_SELF_URL__)').replace(/import\.meta\.url/g, JSON.stringify('https://local.invalid/')).replace(/__NEXUS_SELF_URL__/g, 'import.meta.url')], {type: 'text/javascript'}));
        const glue = await url('ort-wasm-simd-threaded.jsep.mjs'); const wasm = URL.createObjectURL(new Blob([bytes], {type: 'application/wasm'}));
        send('log', {text: 'Worker : import JS'}); lib = await import(await url('transformers.min.js')); send('log', {text: 'Worker : JS prêt'}); mark('js');
        lib.env.allowLocalModels = false; lib.env.useBrowserCache = false;
        /* 4.33 : threads demandés par la page (CPU seulement). ONNX Runtime repasse à 1 si la page n'est pas isolée
           (crossOriginIsolated, SharedArrayBuffer) et écrit alors 1 dans env.wasm.numThreads : c'est cette valeur qui est rapportée. */
        const thrReq = d.device === 'webgpu' ? 1 : Math.max(1, Math.min(64, Math.floor(Number(d.threads) || 1)));
        Object.assign(lib.env.backends.onnx.wasm, {numThreads: thrReq, proxy: false, wasmPaths: {mjs: glue, wasm}, wasmBinary: bytes, initTimeout: 60000});
        send('log', {text: 'Worker : création session ONNX · dtype ' + (d.dtype || 'q4') + (d.ext ? ' · poids séparés (' + d.ext + ' fichier' + (d.ext > 1 ? 's' : '') + ' .onnx_data)' : '')});
        /* 1.1 : backend demandé (WASM ou WebGPU). En WebGPU, on lit l'adaptateur réel ; en cas d'absence ou d'échec
           de création de la session, repli explicite sur WASM, signalé à la page (jamais silencieux). */
        let device = d.device === 'webgpu' ? 'webgpu' : 'wasm', fallback = null, adapter = null;
        if (device === 'webgpu') {
          try {
            if (!self.navigator?.gpu) throw Error('API WebGPU absente dans le worker');
            /* 1.1.1 : requestAdapter peut renvoyer null sans options alors que la page voit WebGPU (cas Android observé) :
               on essaie plusieurs options et on rapporte la réponse exacte de chaque essai. */
            const tries = [undefined, {powerPreference: 'high-performance'}, {powerPreference: 'low-power'}];
            let a = null; const why = [];
            for (const o of tries) {
              const r = await Promise.race([navigator.gpu.requestAdapter(o).catch(e => 'exception : ' + ((e && e.message) || e)), new Promise(res => setTimeout(() => res('délai'), 4000))]);
              if (r && typeof r === 'object') { a = r; break; }
              why.push((o ? JSON.stringify(o) : 'sans option') + ' → ' + (r === 'délai' ? 'pas de réponse en 4 s' : typeof r === 'string' ? r : 'null'));
            }
            if (!a) throw Error('WebGPU présent dans la page mais Chrome ne fournit aucun adaptateur sur cet appareil (Chrome peut bloquer WebGPU sur ce GPU : voir chrome://gpu, section Dawn « Blocklisted ») · essais : ' + why.join(' ; '));
            const i = a.info || {};
            adapter = {vendor: i.vendor || '', architecture: i.architecture || '', description: i.description || '', fallback: !!(a.isFallbackAdapter ?? i.isFallbackAdapter), f16: a.features.has('shader-f16'), maxBuffer: a.limits?.maxBufferSize ?? null};
          } catch (e) { fallback = e.message; if (d.strict) { send('gpuFallback', {text: fallback}); return; } device = 'wasm'; send('log', {text: 'Worker : WebGPU indisponible (' + e.message + ') → repli sur WASM'}); }
        }
        if (device === 'webgpu') lib.env.backends.onnx.logLevel = 'error';   // avertissements d'attribution de nœuds : journal seulement
        const mkPipe = dev => lib.pipeline('text-generation', d.repo.replace('https://huggingface.co/', ''), {device: dev, dtype: d.dtype || 'q4', ...(d.ext ? {use_external_data_format: d.ext} : {}), ...(dev === 'webgpu' ? {session_options: {logSeverityLevel: 3}} : {}), progress_callback: p => send('progress', {file: p.file, status: p.status, loaded: p.loaded ?? null, total: p.total ?? null})});
        try { g = await mkPipe(device); }
        catch (e) {
          if (device !== 'webgpu') throw e;
          if (d.strict) { send('gpuFallback', {text: 'création de la session WebGPU impossible : ' + String(e.message || e).split('\n')[0]}); return; }
          fallback = 'création de la session WebGPU impossible : ' + String(e.message || e).split('\n')[0]; device = 'wasm';
          send('log', {text: 'Worker : ' + fallback + ' → repli sur WASM'});
          g = await mkPipe('wasm');
        }
        devInfo = {requested: d.device === 'webgpu' ? 'webgpu' : 'wasm', used: device, fallback, adapter, threads: {requested: thrReq, used: Number(lib.env.backends.onnx.wasm.numThreads) || 1, coi: !!self.crossOriginIsolated, sab: typeof SharedArrayBuffer !== 'undefined'}};
        mark('session');
        specials = new Set((g.tokenizer.all_special_ids || []).map(Number));
        /* Observation de chaque passage du modèle (sans modifier le calcul). */
        const model = g.model, forward = model.forward.bind(model);
        model.forward = async inputs => {
          await new Promise(r => setTimeout(r, 0));          // laisse passer un message « stop »
          const n = inputs.input_ids.dims.at(-1), total = inputs.attention_mask ? inputs.attention_mask.dims.at(-1) : n, past = total - n;
          const phase = past === 0 ? 'prefill' : 'decode';
          if (cur && phase === 'prefill') { const ids = Array.from(inputs.input_ids.data, Number); send('prompt', {ids, pieces: ids.map(piece), special: ids.map(i => specials.has(i))}); }
          send('pass', {phase, n, past});
          const t0 = performance.now(), e0 = epoch(); const out = await forward(inputs); const ms = performance.now() - t0, e1 = epoch();
          let kvBytes = 0, layers = 0, shape = null, dtype = null, inWasm = null;
          let loc = 'cpu';
          for (const k in out) if (k.startsWith('present')) { const t = out[k];
            /* 1.1 : en WebGPU, les tenseurs present.* restent sur le GPU (gpu-buffer) : on ne les relit pas (copie coûteuse) ;
               la taille vient alors des dimensions × taille du type (EST côté page). */
            if (t.location && t.location !== 'cpu' && t.location !== 'cpu-pinned') { loc = 'gpu'; kvBytes += t.dims.reduce((x, y) => x * y, 1) * (({float32: 4, float16: 2, int8: 1, uint8: 1})[t.type] || 4); }
            else { try { kvBytes += t.data.byteLength; if (inWasm === null) inWasm = [...observed].some(m => m.buffer === t.data.buffer); } catch {} }
            if (k.endsWith('.key')) layers++; shape = t.dims; dtype = t.type; }
          if (cur) cur.pass = {phase, n, past, ms, e0, e1, logits: out.logits?.dims, kv: layers ? {bytes: kvBytes, layers, shape, dtype, inWasm, loc} : null};
          return out;
        };
        reportRam();
        const gc = model.generation_config || {}; const eos = [].concat(gc.eos_token_id ?? cfg.eos_token_id ?? []).map(Number);
        const sess = model.sessions ? (model.sessions.model || Object.values(model.sessions)[0]) : null;
        const io = sess ? {inputs: [...(sess.inputNames || [])], outputs: [...(sess.outputNames || [])]} : null;
        const raw = {}; for (const [k, v] of Object.entries(cfg)) if (v === null || ['number', 'string', 'boolean'].includes(typeof v)) raw[k] = v;
        let vocabTok = null; try { vocabTok = g.tokenizer.model.vocab?.length ?? g.tokenizer.model.tokens_to_ids?.size ?? null; } catch {}
        send('ready', {device: devInfo, io, raw, vocabTok, specialList: [...specials].sort((a, b) => a - b).map(id => [id, piece(id)]), caps: {coi: !!self.crossOriginIsolated, uasm: typeof performance.measureUserAgentSpecificMemory === 'function', workerHeap: !!self.performance?.memory}, limit: cfg.max_position_embeddings || null, eos, cfg: {model_type: cfg.model_type, layers: cfg.num_hidden_layers, heads: cfg.num_attention_heads, kvHeads: cfg.num_key_value_heads ?? cfg.num_attention_heads, headDim: cfg.head_dim ?? (cfg.hidden_size / cfg.num_attention_heads), headDimSrc: cfg.head_dim != null ? 'config' : 'hidden/heads', kvHeadsSrc: cfg.num_key_value_heads != null ? 'config' : 'heads', hidden: cfg.hidden_size, inter: cfg.intermediate_size, vocab: cfg.vocab_size, maxPos: cfg.max_position_embeddings, tie: cfg.tie_word_embeddings, rope: cfg.rope_theta, note: cfg._nexus_note || null}});
      } else if (d.type === 'tokenize') {
        const ids = Array.from(g.tokenizer.encode(d.text, {add_special_tokens: false}), Number);
        send('tokens', {req: d.req ?? null, text: d.text, ids, pieces: ids.map(piece), special: ids.map(i => specials.has(i)), back: g.tokenizer.decode(ids, {skip_special_tokens: false})});
      } else if (d.type === 'run') {
        reportRam('run-start');
        const G = d.gen; let messages = d.messages; const tRecv = epoch();
        if (d.resume) {
          /* Reprise (0.71) : on repart des IDs exacts (prompt + réponse déjà produite), sans re-tokeniser le texte.
             Le cache K/V n'est pas conservé entre deux appels : il est reconstruit par un nouveau prefill. */
          const ids = d.resume.ids.map(Number);
          send('templated', {text: g.tokenizer.decode(ids, {skip_special_tokens: false}), count: ids.length, tRecv, t: epoch(), resume: true});
          if (d.limit && ids.length + G.max > d.limit) throw Error('Reprise : séquence (' + ids.length + ' tokens) + sortie max (' + G.max + ') > fenêtre de contexte (' + d.limit + ').');
          const prev = d.resume.out.map(Number);
          cur = {sel: null, pass: null, out: [...prev], printed: g.tokenizer.decode(prev, {skip_special_tokens: true}).replace(/�+$/, ''), step: 0, offset: prev.length};
        } else {
          const prefix = d.svgPrefix || '';
          const encode = s => Array.from(g.tokenizer.encode(s, {add_special_tokens: false}), Number);
          const prefixIds = prefix ? encode(prefix) : [];
          if (d.rag) messages = composeRag(d.rag, d.limit, G.max + prefixIds.length);
          const templ = g.tokenizer.apply_chat_template(messages, {tokenize: false, add_generation_prompt: true});
          const enc = g.tokenizer.apply_chat_template(messages, {tokenize: true, add_generation_prompt: true, return_tensor: false, return_dict: false});
          const ids = prefix ? [...enc, ...prefixIds] : enc;
          send('templated', {text: templ + prefix, count: ids.length, tRecv, t: epoch()});
          if (d.limit && ids.length + G.max > d.limit) throw Error('Entrée (' + ids.length + ' tokens) + sortie max (' + G.max + ') > fenêtre de contexte (' + d.limit + ').');
          cur = {sel: null, pass: null, out: [], printed: '', step: 0, offset: 0};
          if (prefix) {
            cur.svgInput = ids;
            if (d.svgGuide) cur.svgGuide = {grammar:svgGrammar(d.svgGuide, G.max), encode};
          }
        }
        stopper = new lib.InterruptableStoppingCriteria();
        const streamer = new lib.TextStreamer(g.tokenizer, {skip_prompt: true, skip_special_tokens: true,
          token_callback_function: ids => {
            for (const big of ids) {
              const id = Number(big); cur.out.push(id);
              const full = g.tokenizer.decode(cur.out, {skip_special_tokens: true});
              const stable = full.replace(/�+$/, '');
              let frag, replace = false;
              if (stable.startsWith(cur.printed)) frag = stable.slice(cur.printed.length); else { frag = stable; replace = true; }
              cur.printed = stable;
              if (cur.svgInput && stable.includes('</svg>') && !stopper.interrupted) {
                cur.svgComplete = true;
                stopper.interrupt();
              }
              const sel = cur.sel ? {V: cur.sel.V, entropy: cur.sel.entropy, nKeep: cur.sel.nKeep, massKeptRaw: cur.sel.massKeptRaw, top: cur.sel.top.map(c => ({...c, piece: piece(c.id)})), chosen: cur.sel.lookup(id), draw: cur.sel.draw} : null;
              send('step', {i: cur.step++, id, piece: piece(id), special: specials.has(id), frag, replace, held: full.length !== stable.length, sel, pass: cur.pass});
              cur.sel = null; cur.pass = null;
            }
            reportRam();
          },
          callback_function: () => {}});
        /* do_sample: false — le choix est déjà fait par makeSelector ; la bibliothèque prend l'argmax, c'est-à-dire l'ID choisi. */
        const opts = {max_new_tokens: G.max, do_sample: false, streamer, stopping_criteria: stopper,
          temperature: 1, top_k: 0, top_p: 1, repetition_penalty: 1, no_repeat_ngram_size: 0,
          logits_processor: [makeSelector(G)]};
        let finalText;
        if (d.resume || cur.svgInput) {
          const ids = cur.svgInput || d.resume.ids.map(Number), n = ids.length;
          await g.model.generate({input_ids: new lib.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, n]), attention_mask: new lib.Tensor('int64', new BigInt64Array(n).fill(1n), [1, n]), ...opts});
          finalText = g.tokenizer.decode(cur.out, {skip_special_tokens: true});
        } else {
          const r = await g(messages, opts);
          const v = r[0].generated_text; finalText = Array.isArray(v) ? v.at(-1).content : String(v);
        }
        const interrupted = stopper.interrupted && !cur.svgComplete; stopper = null;
        reportRam('run-end');
        send('done', {text: finalText, interrupted, n: cur.out.length - cur.offset});
        cur = null;
      }
    } catch (e) { stopper = null; cur = null; send('error', {text: e.stack || String(e), during: d.type, req: d.req ?? null}); }
  };
  send('boot'); setInterval(reportRam, 1000);
  self.addEventListener('unhandledrejection', e => send('error', {text: 'Worker : ' + (e.reason?.stack || String(e.reason))}));
}
const WORKER_SOURCE = '(' + nexusWorker.toString() + ')()';

/* 1.4 : GPU dans la page (thread principal). Le même code que le worker (nexusWorker) est exécuté ici, avec un faux « self »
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
let worker = null, workerURL = null, loadDeadline = null, stopDeadline = null;
function releaseWorker() {
  clearTimeout(loadDeadline); clearTimeout(stopDeadline);
  if (worker) worker.terminate(); worker = null;
  if (workerURL) URL.revokeObjectURL(workerURL); workerURL = null;
  S.loaded = null; S.device = null; S.arch = null; S.limit = null; S.wasm = null; S.wasmN = null; S.wHeap = null; S.wasmLoad = null; S.io = null; S.raw = null; S.specialList = []; S.vocabTok = null; S.loadMarks = {};
}
const w2p = t => t - performance.timeOrigin;   // temps du worker (époque) → performance.now() de la page
function setPhase(p, label) { S.phase = p; const el = $('phase'); el.textContent = '● ' + label; el.className = p === 'error' ? 'err' : isBusy() ? 'busy' : ''; log(label); if (typeof renderCores === 'function') renderCores(); }
function fail(text) {
  if (typeof loadVizStop === 'function') loadVizStop();
  const wasRunning = S.phase === 'running' || S.phase === 'stopping';
  releaseWorker(); cancelFlow();
  setPhase('error', 'ERREUR');
  if (R) { R.end = 'erreur'; R.tEnd = R.tEnd ?? performance.now(); R.mem.open = false; }
  if (wasRunning && R?.svg) svgInfo('Génération SVG interrompue par une erreur du moteur.', 'err');
  else showOutput(wasRunning ? R?.text || '' : '', '\n[Erreur] ' + text.split('\n')[0]);
  log(text); hint('Erreur : ' + text.split('\n')[0], 'err'); renderAll();
  if (CMP?.active) cmpAbort('erreur');
  endRun();
}

/* Erreur pendant une génération (ex. contexte trop long) : la session reste chargée. */
function runFail(text) {
  clearTimeout(stopDeadline); cancelFlow();
  if (R) { R.end = 'refus'; R.tEnd = performance.now(); R.mem.open = false; trace('end', {reason: 'refus'}); }
  $('prompt').classList.remove('sent');
  setPhase('ready', 'PRÊT · demande refusée');
  if (R?.svg) svgInfo('Génération refusée · vérifiez les paramètres de génération.', 'err');
  else showOutput(R?.text || '', '[Demande non exécutée] ' + text.split('\n')[0]);
  log(text); hint(text.split('\n')[0], 'err'); renderAll();
  if (CMP?.active) cmpAbort('demande refusée');
  endRun();
}
let pendingFallback = null;   // motif du repli GPU -> CPU, affiché quand la session CPU est prête
/* 4.84 : le LLM passe par la file d'attente (40-chargement-visuel.js), un seul chargement à la fois. */
function loadModel() {
  if (TXT_NONE) { hint('Texte : « aucun » est choisi. Choisis un LLM dans Paramètres pour le charger.', 'warn'); return; }   /* 4.105 */
  const p = packById(activeId);
  if (isBusy() || S.loaded || !p || p.kind !== 'LLM' || (!isAltPack(p) && missingFor(p).length) || dl.busy) return;   /* 4.106 : un moteur iframe n'a pas de fichiers locaux */
  if (LV_GATE.queue.some(q => q.kind === 'LLM')) return;
  lvGateOpen('LLM', p.name, () => loadModelNow());
}
function loadModelNow() {
  const p = packById(activeId);
  if (!p) return;
  /* 4.92 : les modèles de modalité (vision, voix) sont libérés avant le LLM, pour ne pas garder deux gros modèles en mémoire. */
  /* 4.103 : choix de Lo (« garder les deux ») : le LLM ne décharge plus les modèles spécialisés (Florence-2, Whisper, MMS-TTS). */
  S.loadT0 = performance.now(); S.loadMs = null; S.loadMarks = {}; pendingFallback = null;
  setPhase('loading', 'CHARGEMENT'); hint('Initialisation du worker et lecture locale des fichiers…'); renderAll();
  loadVizStart(p);   // 4.59 : panneau de mise en mémoire (40-chargement-visuel.js)
  if (isAltPack(p)) { altStart(p); return; }   /* 4.106 : nouvelle approche (iframe isolée, 42-moteurs-iframe.js) */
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
    /* 4.59 : limite proportionnelle aux poids (600 s + 1 s par Mo de .onnx) au lieu de 180 s fixes ; le message dit le temps attendu et l'étape. */
    const lim = loadLimitMs(p);
    clearTimeout(loadDeadline); loadDeadline = setTimeout(() => fail('Initialisation interrompue après ' + fmt((performance.now() - S.loadT0) / 1000, 0) + ' s d\'attente (limite ' + fmt(lim.ms / 1000, 0) + ' s = 600 s + 1 s par Mo pour ' + bytes(lim.weights) + ' de poids) · étape en cours : ' + loadVizStageText()), lim.ms);
    const names = [...p.urls.map(([n]) => basename(n)), ...RUNTIME];
    S.reqDevice = device;
    /* 4.108 : dtype du pack (q4 par défaut) et nombre de fichiers de poids séparés (.onnx_data, .onnx_data_1…) */
    const extN = p.urls.filter(([n]) => /\.onnx_data(_\d+)?$/.test(n)).length;
    worker.postMessage({type: 'load', device, threads: thrPref, strict: gpu, repo: p.repo, dtype: p.dtype || 'q4', ext: extN, files: names.map(n => [n, RUNTIME.includes(n) ? rootFiles.get(n) : fileOf(p, n)])});
  } catch (e) { fail(String(e)); }
}
/* GPU refusé dans la page : on libère l'enveloppe (fetch et mémoire restaurés) et on charge sur CPU dans le worker. */
function onGpuFallback(text, p) {
  if (!worker || !worker.inline) return;
  pendingFallback = text;
  log('GPU : ' + text + ' → session CPU (worker)');
  releaseWorker();
  startWorker(p, 'wasm');
}
function unloadModel() {
  if (isBusy() || !S.loaded) return;
  releaseWorker(); cancelFlow(); setPhase('idle', 'DÉCHARGÉ · worker terminé'); clearPipeline(); if (!R) showOutput(''); hint('Modèle déchargé : le worker et sa mémoire WASM ont été libérés.'); renderAll();
}

function onWorker(d, p) {
  if (S.phase === 'loading') loadVizEvent(d);
  switch (d.type) {
    case 'boot': log('Worker démarré'); break;
    case 'ram': onRam(d); break;
    case 'mark': S.loadMarks[d.name] = w2p(d.t) - S.loadT0; break;
    case 'tokens': if (d.req != null && tokPending.has(d.req)) { tokPending.get(d.req).res(d); tokPending.delete(d.req); } else showTryTokens(d); break;
    case 'log': log(d.text); if (S.phase === 'loading') hint(d.text); break;
    case 'gpuFallback': onGpuFallback(d.text, p); break;
    case 'read': log('Lecture locale · ' + d.name + ' · ' + bytes(d.size)); flowRead(d.name); break;
    case 'progress': if (d.status === 'done' || d.status === 'ready') log('Transformers.js · ' + (d.file || '') + ' · ' + d.status); break;
    case 'ready':
      clearTimeout(loadDeadline); loadVizStop(); S.sessionNo++; S.loaded = p.id; S.device = d.device || {requested: 'wasm', used: 'wasm', fallback: null, adapter: null}; if (pendingFallback) { S.device = {...S.device, requested: 'webgpu', used: 'wasm', fallback: pendingFallback, adapter: null}; pendingFallback = null; } if (worker && worker.restoreGlobals) worker.restoreGlobals(); S.arch = d.cfg; S.params = paramEstimate(d.cfg); S.io = d.io; S.raw = d.raw; S.specialList = d.specialList || []; S.vocabTok = d.vocabTok; S.caps = d.caps; S.wasmLoad = S.wasm; S.limit = d.limit; S.eos = d.eos; S.loadMs = performance.now() - S.loadT0;
      setPhase('ready', 'PRÊT'); log('Session prête en ' + fmt(S.loadMs / 1000) + ' s · ' + devName(S.device.used) + (S.device.fallback ? ' (repli : ' + S.device.fallback + ')' : ''));
      hint(S.device.fallback ? 'GPU demandé mais indisponible : calcul sur CPU (' + S.device.fallback + ').' : 'Session prête (' + fmt(S.loadMs / 1000, 1) + ' s, ' + devName(S.device.used) + '). Écrire une demande puis ▶.', S.device.fallback ? 'warn' : '');
      if (d.cfg.note) log('Note du pack : ' + d.cfg.note);
      if (!R) showOutput('');
      clearPipeline();
      renderAll(); break;
    case 'templated': if (R) { R.tRecv = w2p(d.tRecv); R.tTpl = w2p(d.t); R.tTempl = performance.now(); R.templ = d.text; R.templCount = d.count; trace('templated', {count: d.count, resume: !!d.resume}); } break;
    case 'prompt': if (R) { R.promptIds = d.ids; R.promptPieces = d.pieces; R.promptSpecial = d.special; renderTokens(); trace('prompt', {n: d.ids.length}); } break;
    case 'pass': if (R) { R.pass = {phase: d.phase, n: d.n, past: d.past, t: performance.now()}; renderPass(); trace('pass', {phase: d.phase, n: d.n, past: d.past}); } break;
    case 'rag': onRagComposed(d); break;
    case 'stopAck': if (R) { R.stopAck = d.step; R.tStopAck = w2p(d.t); if (S.view === 'infer') fly('accusé d\'arrêt · ' + (d.step ?? 0) + ' ID', 'stOut', 'output', 'next', 500); } break;   // 4.54 : événement réel
    case 'step': onStep(d); break;
    case 'done': onDone(d); break;
    case 'error': if (d.during === 'tokenize' && d.req != null && tokPending.has(d.req)) { tokPending.get(d.req).rej(Error(d.text.split('\n')[0])); tokPending.delete(d.req); } else if (d.during === 'tokenize' && S.loaded) { const o = $('tokTryOut'); if (o) o.textContent = 'Erreur : ' + d.text.split('\n')[0]; } else if (d.during === 'run' && S.loaded) runFail(d.text); else fail(d.text); break;
  }
}

/* ---------------- Harnais (interrupteur maître) ----------------
 * ON (défaut) : comportement inchangé (profil, RAG, outils selon les réglages).
 * OFF : aucun message système, pas de RAG, pas d'outils : le modèle reçoit seulement
 * la demande, mise en forme par le gabarit de chat. Mémorisé dans localStorage. */
const harnessOn = () => { try { return localStorage.getItem('nexus.harness') !== 'off'; } catch { return true; } };
/* Contrainte sur les noms d'outils (étape C) : OFF par défaut, non validée sur SmolLM2. */
const constrainOn = () => { try { return localStorage.getItem('nexus.constrain') === 'on'; } catch { return false; } };
function setConstrain(on) { try { localStorage.setItem('nexus.constrain', on ? 'on' : 'off'); } catch {} }
function setHarness(on) { try { localStorage.setItem('nexus.harness', on ? 'on' : 'off'); } catch {} }
/* Comparaison (harnais, étape D) : même demande, même graine, harnais OFF puis ON. Résultats dans le journal. */
function compareHarness() {
  if (S.phase !== 'ready') { hint('Comparaison : attendre la fin du run en cours.', 'warn'); return; }
  const text = String($('prompt').value).trim();
  if (!text) { hint('Demande vide : rien à comparer.', 'warn'); return; }
  const prev = harnessOn(), seed = 4242, out = {};
  const restore = () => setHarness(prev);
  const finish = () => { restore(); const same = out.off === out.on; log('Comparaison OFF/ON (graine ' + seed + ') · ' + (same ? 'sorties identiques' : 'sorties différentes') + '\nOFF : ' + out.off + '\nON : ' + out.on); hint(same ? 'Comparaison : sorties identiques.' : 'Comparaison : sorties différentes (détail dans le journal).', ''); renderAll(); };
  setHarness(false);
  const ok = startRun({text, seed, onEnd: r => {
    out.off = r.text;
    setTimeout(() => {
      setHarness(true);
      if (!startRun({text, seed, onEnd: r2 => { out.on = r2.text; finish(); }})) { restore(); hint('Comparaison interrompue : le run ON n\'a pas pu démarrer.', 'err'); }
    }, 50);
  }});
  if (!ok) { restore(); hint('Comparaison non lancée.', 'err'); }
}

/* ---------------- Génération ---------------- */
async function startRun(opt = {}) {
  if (S.phase !== 'ready' || !worker) return false;
  if (CIR.running && !opt.circuit) { hint('Un circuit est en cours d\'exécution (vue Circuits).', 'warn'); return false; }
  if (!opt.svg && !CONVO.done && S.view === 'infer') {
    selectOutput('texte');
    if (IN.mode !== 'texte') entreeSetMode('texte');
  }
  const text = String(opt.text ?? $('prompt').value).trim();
  if (!text) { hint('Demande vide : rien à envoyer au modèle.', 'warn'); return false; }
  const request = opt.svg ? opt.svgInstruction + '\n\nDrawing request: ' + text : text;
  const harness = harnessOn();
  let useRag = !harness || opt.messages ? false : (opt.rag ?? ragOn()), ragSkip = null;
  const useTools = harness && (opt.tools ?? (offeredTools().length > 0 && !opt.cmp));
  if (useTools && !opt.messages && !enabledTools().length) { hint('Outils activés mais aucun outil autorisé (vue Outils → politique).', 'err'); return false; }
  if (useRag && !opt.ragFound) { const why = ragBlocker(); if (why) {
    if (opt.rag) { hint('RAG impossible : ' + why + '. Désactiver le RAG ou compléter la chaîne.', 'err'); return false; }
    /* V3.4 : RAG activé mais chaîne incomplète : on génère sans documents, avec un avertissement d'une ligne. */
    useRag = false; ragSkip = why; log('RAG ignoré : ' + why);
  } }
  if (!opt.cmp && CMP?.active) cmpAbort('nouveau run manuel');
  /* Étape 2 : l'historique est injecté avec le RAG (il précède les passages dans le budget). Avec outils, il reste exclu pour l'instant. */
  let messages = opt.messages || (gen.history && !useTools && !opt.exercise ? [...histPrepared(useTools), {role: 'user', content: request}] : [{role: 'user', content: request}]);
  /* Mémoire épisodique (phase 4) : seulement les épisodes validés réellement récupérés, dans le message système. */
  const epis = harness && epiOn() && !opt.messages && !opt.exercise ? await epiRetrieve(text).catch(() => []) : [];
  if (epis.length && S.view === 'infer') fly('épisodes · ' + epis.length, 'memBox', 'tokBar', 'mem', 600);   // 4.54 : épisodes réellement récupérés
  if (harness) messages = mergeSystemMessages(messages, [buildSystemPrompt(useTools), epis.length ? epiBlock(epis) : ''].filter(Boolean).join('\n\n'));
  else messages = messages.filter(m => m.role !== 'system');   /* harnais OFF : aucun message système */
  const toolSys = messages.find(m => m.role === 'system')?.content || null;
  R = newRun(text); R.svg = !!opt.svg; R.svgPrefix = opt.svgPrefix || ''; R.svgGuide = opt.svgGuide || null; R.messages = messages; R.no = ++S.runNo; R.model = packById(S.loaded)?.name || '?'; R.cmp = !!opt.cmp; R.session = S.sessionNo; R.gen = runGen(opt.seed, opt.gen ? {...gen, ...opt.gen} : gen);
  R.circuit = !!opt.circuit; R.exercise = !!opt.exercise; R.onEnd = opt.onEnd || null;
  R.sent = messages; R.tools = useTools; R.toolSys = toolSys;
  /* Compteur réel : messages d'historique effectivement envoyés (hors message système et question courante). */
  R.injN = opt.messages || opt.exercise ? 0 : messages.filter(m => m.role === 'user' || m.role === 'assistant').length - 1;
  R.epi = epis.map(e => ({id: e.id, titre: e.titre, date: e.date}));
  if (useTools && constrainOn()) R.gen = {...R.gen, toolNames: offeredTools().map(t => t.name)};
  if (S.view === 'infer') { if (toolSys && messages[0]?.role === 'system') fly('system · ' + toolSys.length + ' car.', 'insBox', 'tokBar', 'ins', 600); const nh = messages.filter(x => x.role === 'assistant').length; if (nh && !useTools) fly('historique · ' + nh + ' rép.', 'memBox', 'tokBar', 'mem', 600); } R.chain = useTools ? (opt.chain || {calls: [], end: null}) : null; R.chainPrefix = opt.prefix || '';
  if (useRag && opt.ragFound) {
    /* Circuit : la recherche a déjà été faite par les composants ENCODEUR et RECHERCHE. */
    R.rag = opt.ragFound; R.rag.pending = false;
    const f = R.rag;
    RF = {no:R.no, stage:'ctx', qc:text.length, dim:f.qvec.length, qT:f.qT, embMs:f.embMs,
      lexical:f.lexical, cols:f.cols, n:f.n, searchMs:f.searchMs, cand:f.cand.length};
    renderResFlow();
    trace('ragFound', {n:f.n, cand:f.cand.length, top:f.ranked[0]?.s ?? null, circuit:!!opt.circuit});
  } else if (useRag) {
    const run = R;
    R.rag = {question: text, pending: true}; cancelFlow(); clearPipeline(); showOutput('');
    $('prompt').classList.add('sent'); setPhase('running', 'RECHERCHE'); hint('RAG : encodage de la requête et recherche dans l\'index…'); renderAll();
    RF = {no: R.no, stage: 'enc', qc: text.length}; renderResFlow(); fly('requête', 'prompt', 'rfEnc', 'io', 450);
    trace('ragQuery', {chars: text.length});
    let found;
    try { found = await ragRetrieve(text); }
    catch (e) { if (RF) { RF.errAt = RF_ORDER.indexOf(RF.stage); RF.stage = 'err'; RF.err = e.message; renderResFlow(); } if (R === run && !run.aborted) runFail('Recherche impossible : ' + e.message); return; }
    if (R !== run || run.aborted) return;
    R.rag = found; R.rag.pending = false;
    trace('ragFound', {n: found.n, cand: found.cand.length, top: found.ranked[0]?.s ?? null});
    renderRag();
  }
  cancelFlow(); clearPipeline(); showOutput('');
  $('prompt').classList.add('sent');
  setPhase('running', 'TOKENISATION'); if (ragSkip) hint('RAG ignoré : ' + ragSkip + '. Génération sans documents.', 'warn one'); else hint(R.rag ? 'RAG : composition du prompt (budget compté par le tokenizer du LLM), puis tokenisation…' : 'Gabarit de conversation appliqué, tokenisation en cours…');
  $('stOut').removeAttribute('data-end'); $('loopline').classList.remove('stopped');
  trace('submit', {chars: text.length, text: text.slice(0, 40)});
  const ragMsg = R.rag ? {question: request, budget: R.rag.budget, instruction: R.rag.instruction, system: R.toolSys, history: messages.filter(m => m.role === 'user' || m.role === 'assistant').slice(0, -1), passages: R.rag.cand.map(x => ({source: x.doc + ' §' + x.n, text: x.text}))} : null;
  lastInjN = R.injN;
  worker.postMessage({type: 'run', messages: nexusToolMessages(messages), rag: ragMsg, limit: S.limit, gen: R.gen, svgPrefix: R.svgPrefix, svgGuide: R.svgGuide});
  log('Run n°' + R.no + (R.circuit ? ' (circuit)' : '') + ' · ' + genText(R.gen));
  renderAll();
  return true;
}
/* Fin d'un run, quelle qu'en soit la cause : prévient l'appelant (composant LLM d'un circuit). */
function endRun() { const r = R, f = r && r.onEnd; if (f) { r.onEnd = null; setTimeout(() => f(r), 0); } }
/* Reprise (0.71) : continuer une réponse interrompue par ■ ou par la limite de tokens. On renvoie les IDs exacts
   (prompt + réponse déjà produite) ; le worker refait un prefill sur cette séquence puis continue. Avec la même graine,
   les tirages continuent la même suite (u dépend de l'index global du pas) : la réponse reprise est celle qu'aurait
   donnée un run sans interruption, aux arrondis près du calcul (prefill au lieu de pas incrémentaux). */
function resumeBlocker(r = R) {
  if (!r) return 'aucun run';
  if (r.svg) return 'relancez le dessin dans la sortie SVG';
  if (CIR.running) return 'circuit en cours';
  if (S.phase !== 'ready' || !worker) return 'session non prête';
  if (r.session !== S.sessionNo) return 'le modèle a été rechargé depuis ce run';
  if (r.end !== 'arrêt' && r.end !== 'limite') return r.end === 'EOS' ? 'le modèle a terminé (EOS)' : 'run terminé par « ' + (r.end || 'en cours') + ' »';
  if (!r.outIds.length) return 'aucun ID produit : relancer plutôt que reprendre';
  if (!r.promptIds.length) return 'prompt non observé';
  if (S.limit && r.promptIds.length + r.outIds.length + gen.max > S.limit) return 'fenêtre de contexte insuffisante (' + (r.promptIds.length + r.outIds.length) + ' + ' + gen.max + ' > ' + S.limit + ')';
  return null;
}
function resumeRun() {
  const prev = R, why = resumeBlocker(prev);
  if (why) { hint('Reprise impossible : ' + why + '.', 'warn'); return; }
  if (CMP?.active) cmpAbort('reprise manuelle');
  const ids = prev.promptIds.concat(prev.outIds), outAll = (prev.resume ? prev.resume.out : []).concat(prev.outIds);
  R = newRun(prev.prompt); R.messages = prev.messages; R.no = ++S.runNo; R.model = prev.model; R.session = S.sessionNo; R.rag = prev.rag;
  R.sent = prev.sent; R.tools = prev.tools; R.toolSys = prev.toolSys; R.chain = prev.chain; R.chainPrefix = prev.chainPrefix;
  R.gen = runGen(prev.gen && prev.gen.seed != null ? prev.gen.seed : null);
  R.resume = {of: prev.no, out: outAll, n0: outAll.length, text0: prev.text, ids: ids.length};
  R.text = prev.text;
  cancelFlow(); clearPipeline(); showOutput(R.text);
  $('prompt').classList.add('sent');
  setPhase('running', 'REPRISE'); hint('Reprise du run n°' + prev.no + ' : prefill sur ' + ids.length + ' IDs (prompt ' + prev.promptIds.length + ' + réponse ' + prev.outIds.length + '), puis decode.');
  $('stOut').removeAttribute('data-end'); $('loopline').classList.remove('stopped');
  trace('submit', {chars: 0, text: '(reprise du run n°' + prev.no + ')', resume: prev.no});
  worker.postMessage({type: 'run', resume: {ids, out: outAll}, limit: S.limit, gen: R.gen});
  log('Run n°' + R.no + ' · reprise du run n°' + prev.no + ' · ' + genText(R.gen));
  renderAll();
}
function onStep(d) {
  if (!R) return;
  const now = performance.now();
  if (R.tFirst === null) { R.tFirst = now; log('Premier ID · ' + fmt((now - R.t0) / 1000) + ' s après ▶'); }
  else R.itl.push(now - R.tLast);
  R.tLast = now;
  if (d.pass) { if (d.pass.phase === 'prefill') R.prefill = d.pass; if (d.pass.kv) { R.kv = d.pass.kv; R.kvPositions = d.pass.past + d.pass.n; R.kvPeak = Math.max(R.kvPeak, d.pass.kv.bytes); R.kvLog.push({i: d.i, T: R.kvPositions, obs: d.pass.kv.bytes, est: kvEstimate(R.kvPositions, dtypeBytes(d.pass.kv.dtype)), ms: d.pass.ms, phase: d.pass.phase}); } }
  if (d.pass) trace('passEnd', {phase: d.pass.phase, n: d.pass.n, past: d.pass.past, ms: d.pass.ms, logits: d.pass.logits, kvBytes: d.pass.kv?.bytes ?? null, kvLoc: d.pass.kv?.loc, kvPos: d.pass.past + d.pass.n});
  if (d.sel) trace('select', {V: d.sel.V, nKeep: d.sel.nKeep, id: d.id, p: d.sel.chosen.pFinal, rank: d.sel.chosen.rank});
  trace('token', {id: d.id, piece: d.piece, special: d.special, eos: S.eos.includes(d.id)});
  trace(d.frag ? 'frag' : 'nofrag', {text: d.frag, held: d.held, special: d.special});
  R.outIds.push(d.id); R.outPieces.push(d.piece); R.frags.push(d.frag);
  R.steps.push({i: d.i, id: d.id, piece: d.piece, special: d.special, frag: d.frag, sel: d.sel, pass: d.pass, t: now - R.t0});
  if (d.replace) R.text = d.frag; else R.text += d.frag;
  setPhase('running', 'DECODE · pas ' + (d.i + 1));
  if (!R.svg) showOutput(R.text);
  renderStep(d); renderRam(); renderMetrics(); exLive();
}
/* Validateur de sortie (harnais, étape B) : contrôle générique de la sortie brute, non bloquant.
 * Renvoie la liste des anomalies (vide = rien à signaler). Ne modifie jamais le texte. */
function validateOutput(text, run) {
  const issues = [], t = String(text ?? '');
  if (!t.trim()) issues.push('sortie vide');
  if (/<\|im_(start|end)\|>|<\|endoftext\|>/.test(t)) issues.push('jeton de gabarit visible dans la sortie');
  const opens = (t.match(/<tool_call>/g) || []).length, closes = (t.match(/<\/tool_call>/g) || []).length;
  if (opens !== closes) issues.push('balises <tool_call> déséquilibrées (' + opens + ' ouvertures, ' + closes + ' fermetures)');
  if (opens && !run.tools) issues.push('balise <tool_call> alors qu\'aucun outil n\'était proposé');
  if (run.end === 'limite') issues.push('limite de tokens atteinte');
  return issues;
}
function onDone(d) {
  clearTimeout(stopDeadline);
  if (!R) return;
  const last = R.outIds.at(-1);
  R.end = d.interrupted ? 'arrêt' : (last != null && S.eos.includes(last)) ? 'EOS' : R.outIds.length >= R.gen.max ? 'limite' : 'fin';
  if (R.outIds.length !== d.n) log('Contrôle : ' + d.n + ' IDs annoncés par le worker, ' + R.outIds.length + ' reçus par la page.');
  if (R.text.trim() !== d.text.trim()) log('Contrôle : texte final de la bibliothèque différent du décodage incrémental (affiché : décodage incrémental).');
  R.tEnd = performance.now(); archiveRun();
  const convo = CONVO.done; CONVO.done = null;   /* 4.104 : conversation en attente de la réponse */
  if (convo) convo(!d.interrupted); else if (!d.interrupted && typeof ttsAuto === 'function') ttsAuto();
  if (R.svg) {
    if (d.interrupted) svgInfo('Génération interrompue.');
    else R.svgCode = svgAuto();
  }
  if (gen.history && !R.exercise && !R.cmp && (!R.svg || R.svgCode)) {
    /* Enregistrement complet : la conversation stockée ne dépend pas de la sélection envoyée au modèle (limite). */
    const answer = R.svg ? R.svgCode : R.resume ? R.text : d.text;
    if (R.resume && S.history.at(-1)?.role === 'assistant') S.history = [...S.history.slice(0, -1), {role: 'assistant', content: answer}];
    else S.history = [...S.history.filter(m => m.role !== 'system'), {role: 'user', content: R.prompt}, {role: 'assistant', content: answer}];
  }
  $('prompt').classList.remove('sent');
  if (d.interrupted) cancelFlow();
  R.check = validateOutput(R.text, R); if (R.check.length) log('Validation de sortie : ' + R.check.join(' ; '));
  trace('end', {reason: R.end});
  setPhase('ready', 'TERMINÉ · ' + R.end);
  hint(R.end === 'EOS' ? 'Fin par le token spécial de fin (EOS) : le modèle a « choisi » de s\'arrêter.' : R.end === 'limite' ? 'Fin par la limite de tokens (réglable dans ⚙) : ⏵ Reprendre continue la réponse.' : R.end === 'arrêt' ? 'Arrêt coopératif après ' + R.outIds.length + ' ID(s) : le modèle reste chargé ; ⏵ Reprendre continue la réponse.' : 'Génération terminée.');
  if (!R.svg) showOutput(R.text, R.end === 'arrêt' ? '\n[Arrêt demandé après ' + R.outIds.length + ' ID(s) · ⏵ Reprendre pour continuer]' : R.end === 'limite' ? '\n[Limite de ' + R.gen.max + ' tokens · ⏵ Reprendre pour continuer]' : '');
  renderAll();
  cmpAfterRun();
  toolsAfterRun();
  endRun();
}
function stopRun() {
  if (S.phase !== 'running' || !worker) return;
  if (R?.svg) svgInfo('Génération interrompue.');
  if (R && R.rag && R.rag.pending) {
    R.aborted = true; R.end = 'arrêt'; R.tEnd = performance.now(); $('prompt').classList.remove('sent');
    setPhase('ready', 'TERMINÉ · arrêt'); hint('Arrêt pendant la recherche : rien n\'a été envoyé au modèle.'); showOutput('', '[Arrêt pendant la recherche RAG]');
    if (CMP?.active) cmpAbort('arrêt demandé'); renderAll(); endRun(); return;
  }
  setPhase('stopping', 'ARRÊT…'); worker.postMessage({type: 'stop'}); if (R) { R.tStopReq = performance.now(); R.nAtStop = R.outIds.length; } hint('Arrêt demandé : fin après le pas en cours…'); renderAll();
  stopDeadline = setTimeout(() => {
    if (S.phase !== 'stopping') return;
    const keep = R?.text || ''; releaseWorker(); cancelFlow(); if (R) { R.end = 'arrêt forcé'; R.tEnd = performance.now(); R.mem.open = false; archiveRun(); }
    setPhase('idle', 'ARRÊT FORCÉ · modèle déchargé'); if (!R?.svg) showOutput(keep, '\n[Arrêt forcé : le worker a été terminé, le modèle est déchargé. Recharger depuis STOCKAGE.]');
    hint('Le calcul ne répondait pas : worker terminé, modèle déchargé.', 'warn'); renderAll(); endRun();
  }, 5000);
}
function clearAll() {
  if (isBusy()) return;
  R = null; S.history = []; lastInjN = null; cancelFlow(); $('prompt').value = ''; showOutput(''); clearPipeline(); renderAll(); hint('Effacé. L\'historique de conversation est vidé.');
}


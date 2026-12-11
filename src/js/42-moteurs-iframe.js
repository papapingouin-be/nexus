/* =====================================================================
   4.106 · MOTEURS EN IFRAME ISOLÉE (nouvelle approche de chargement du LLM texte)
   Reprise du banc « nouveaux moteurs V4 » qui a chargé Qwen3 0.6B Q4 et généré une réponse sur smartphone :
   - chaque moteur tourne dans une iframe sandbox (allow-scripts allow-same-origin), créée au chargement
     et supprimée au déchargement ; l'iframe envoie un battement toutes les 0,7 s ;
   - sans battement ni message pendant N s (30 s par défaut), le chargement ou la génération est arrêté ;
   - Wllama (llama.cpp en WASM, CPU) charge un GGUF depuis une URL ; sans URL, recherche d'un GGUF Q4
     dans des dépôts Hugging Face connus ; import du moteur depuis jsDelivr, puis esm.sh en secours ;
   - WebLLM (MLC, WebGPU) charge un modèle par son identifiant de catalogue ; AUTO = premier Qwen3 0.6B ;
   - journal persistant (localStorage, export JSONL) et, si le navigateur le permet, écriture directe
     dans un dossier choisi (File System Access API).
   L'ancien chemin (Transformers.js + fichiers locaux, 04-worker-inference.js) n'est pas modifié :
   les deux moteurs apparaissent comme des choix du LLM texte (pseudo-packs ALT_PACKS).
   L'objet IframeEngine imite l'interface d'un Worker (postMessage, terminate, onmessage) et produit
   les mêmes messages que le worker d'inférence (boot, log, progress, ready, templated, step, done, error),
   pour que la génération, l'arrêt et l'affichage existants fonctionnent sans changement.
   Ce moteur télécharge depuis le réseau (Hugging Face, CDN) : c'est voulu, contrairement à l'ancien chemin.
   ===================================================================== */
/* ALT_PACKS et isAltPack sont définis dans 02-packs-stockage.js (utilisés dès le démarrage par packById). */
const ALT_DEFAULT = {gguf: '', mlc: 'AUTO', nCtx: 1024, threads: 1, stallS: 30, noThink: true};
let ALT_CFG = (() => { try { return {...ALT_DEFAULT, ...JSON.parse(localStorage.getItem('nexus.altCfg') || '{}')}; } catch { return {...ALT_DEFAULT}; } })();
const altSaveCfg = () => { try { localStorage.setItem('nexus.altCfg', JSON.stringify(ALT_CFG)); } catch {} };

/* ---------------- Journal persistant (localStorage + dossier facultatif) ---------------- */
const ALT_LOG_KEY = 'nexus.altLog', ALT_LOG_MAX = 800;
let ALT_LOG = (() => { try { return JSON.parse(localStorage.getItem(ALT_LOG_KEY) || '[]'); } catch { return []; } })();
let altFolder = null, altWriteChain = Promise.resolve();
function altLog(type, extra = {}) {
  const item = {ts: new Date().toISOString(), type, ...extra};
  ALT_LOG.push(item); if (ALT_LOG.length > ALT_LOG_MAX) ALT_LOG = ALT_LOG.slice(-ALT_LOG_MAX);
  try { localStorage.setItem(ALT_LOG_KEY, JSON.stringify(ALT_LOG)); } catch {}
  if (altFolder) {
    const h = altFolder;
    altWriteChain = altWriteChain.then(async () => {
      const f = await h.getFileHandle('nexus-moteurs-journal.jsonl', {create: true});
      const old = await f.getFile(); const w = await f.createWritable({keepExistingData: true});
      await w.seek(old.size); await w.write(JSON.stringify(item) + '\n'); await w.close();
    }).catch(e => { altFolder = null; log('Moteur iframe : écriture dans le dossier impossible (' + (e.message || e) + ') · journal gardé dans le navigateur'); });
  }
}
function altExport() {
  const blob = new Blob([ALT_LOG.map(x => JSON.stringify(x)).join('\n') + '\n'], {type: 'application/x-ndjson'});
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = 'nexus-moteurs-' + new Date().toISOString().replace(/[:.]/g, '-') + '.jsonl'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}
/* Reprise après un arrêt brutal de la page (mémoire saturée sur téléphone) : le dernier chargement ou run en cours est noté. */
const ALT_ACTIVE_KEY = 'nexus.altActive';
const altMarkActive = v => { try { if (v) localStorage.setItem(ALT_ACTIVE_KEY, JSON.stringify(v)); else localStorage.removeItem(ALT_ACTIVE_KEY); } catch {} };
(function altCheckInterrupted() {
  let prev = null; try { prev = JSON.parse(localStorage.getItem(ALT_ACTIVE_KEY) || 'null'); } catch {}
  if (!prev) return;
  altMarkActive(null); altLog('interrupted_previous', prev);
  setTimeout(() => { try { logPush('attention', 'moteur iframe', 'La page s\'est fermée pendant « ' + prev.what + ' » (' + prev.engine + ', ' + prev.ts + '). Cause probable : mémoire du téléphone. Journal : ⚙ Moteur.'); } catch {} }, 0);
})();

/* ---------------- Code exécuté dans l'iframe ---------------- */
function nexusAltChild() {
  const tell = (type, data = {}) => parent.postMessage({nexusAlt: true, type, ...data}, '*');
  setInterval(() => tell('heartbeat'), 700);
  const fmtE = e => String(e?.stack || e?.message || e);
  let engine = null, kind = null, abort = null, wl = null;
  async function importAny(urls) {
    const errors = [];
    for (const url of urls) {
      try { tell('log', {text: 'import du moteur : ' + url}); const m = await import(url); tell('log', {text: 'moteur importé : ' + url}); return m; }
      catch (e) { errors.push(url + ' : ' + fmtE(e).slice(0, 250)); tell('trace', {ev: 'import_error', url, message: fmtE(e).slice(0, 400)}); tell('log', {text: 'import refusé : ' + url + ' · ' + String(e?.message || e).slice(0, 200), level: 'attention'}); }
    }
    throw Error('Tous les imports du moteur ont échoué : ' + errors.join(' | '));
  }
  async function findGGUF() {
    const repos = ['Qwen/Qwen3-0.6B-GGUF', 'bartowski/Qwen_Qwen3-0.6B-GGUF', 'unsloth/Qwen3-0.6B-GGUF'];
    for (const repo of repos) {
      try {
        tell('log', {text: 'recherche d\'un GGUF Q4 dans ' + repo});
        const r = await fetch('https://huggingface.co/api/models/' + repo + '/tree/main?recursive=true'); if (!r.ok) continue;
        const list = await r.json();
        const f = list.find(x => /Q4_K_M\.gguf$/i.test(x.path || '')) || list.find(x => /Q4[^/]*\.gguf$/i.test(x.path || ''));
        if (f) return 'https://huggingface.co/' + repo + '/resolve/main/' + f.path.split('/').map(encodeURIComponent).join('/') + '?download=true';
      } catch (e) { tell('trace', {ev: 'discovery_error', repo, message: fmtE(e)}); }
    }
    throw Error('Aucun GGUF Q4 trouvé automatiquement. Renseigner une URL directe dans ⚙ Moteur.');
  }
  /* 4.107 : Wllama crée ses workers en « module » depuis un blob. Quand la page est ouverte comme fichier (file://, content://),
     l'origine est nulle et Chrome refuse ce worker module sans message clair. Son code n'utilise ni import ni export :
     on le lance en worker classique, comme l'ancien moteur de NEXUS. */
  const NativeWorker = self.Worker;
  if (self.origin === 'null' || location.protocol === 'about:' && parent.location.protocol !== 'http:' && parent.location.protocol !== 'https:') {
    self.Worker = function (url, opts) { const o = {...(opts || {})}; if (String(url).startsWith('blob:') && o.type === 'module') { delete o.type; tell('log', {text: 'worker Wllama lancé en mode classique (page ouverte comme fichier)'}); } return new NativeWorker(url, o); };
    self.Worker.prototype = NativeWorker.prototype;
  }
  /* 4.110 : téléchargement du GGUF par morceaux reprenables. Sur le téléphone de Lo, le flux unique (4.107) s'arrêtait à 75 %
     (« TypeError: network error ») : une coupure réseau faisait tout échouer. Ici, une coupure reprend à l'octet atteint
     (en-tête Range) ; 6 échecs consécutifs sans progrès arrêtent. Si le serveur ignore Range, on repart de zéro. */
  async function downloadGGUF(url, file, tell) {
    const parts = []; let loaded = 0, total = 0, fails = 0, last = 0;
    for (;;) {
      try {
        const r = await fetch(url, loaded ? {headers: {Range: 'bytes=' + loaded + '-'}} : {});
        if (!r.ok) throw Error('HTTP ' + r.status);
        if (loaded && r.status !== 206) { tell('log', {text: 'serveur sans reprise (HTTP ' + r.status + ') : nouveau téléchargement depuis 0', level: 'attention'}); parts.length = 0; loaded = 0; last = 0; }
        if (!total) total = Number(r.headers.get('content-length')) || 0;
        const reader = r.body.getReader();
        for (;;) {
          const {done, value} = await reader.read(); if (done) break;
          parts.push(value); loaded += value.length; fails = 0;
          if (loaded - last > 4e6) { last = loaded; tell('progress', {file, status: 'progress', loaded, total}); }
        }
        if (total && loaded < total) throw Error('flux fermé à ' + loaded + ' octets sur ' + total);
        tell('progress', {file, status: 'progress', loaded, total});
        return new Blob(parts);
      } catch (e) {
        if (++fails > 6) throw Error('téléchargement GGUF abandonné après 6 reprises sans progrès à ' + Math.round(loaded / 1048576) + ' Mo : ' + (e.message || e));
        tell('log', {text: 'coupure à ' + Math.round(loaded / 1048576) + ' Mo (' + String(e.message || e).slice(0, 120) + ') → reprise dans ' + (3 * fails) + ' s', level: 'attention'});
        await new Promise(res => setTimeout(res, 3000 * fails));
      }
    }
  }
  const chatml = msgs => msgs.map(m => '<|im_start|>' + m.role + '\n' + m.content + '<|im_end|>\n').join('') + '<|im_start|>assistant\n';
  async function load(cfg) {
    kind = cfg.engine; const t0 = performance.now();
    if (kind === 'wllama') {
      const url = cfg.gguf || await findGGUF(); tell('trace', {ev: 'model_url', url}); tell('log', {text: 'GGUF : ' + url});
      /* 4.107 : le fichier ESM du paquet (autonome, sans import) d'abord ; la version « +esm » réécrite par jsDelivr a échoué sur le téléphone de Lo. */
      const mod = await importAny(['https://cdn.jsdelivr.net/npm/@wllama/wllama@2.4.0/esm/index.js', 'https://unpkg.com/@wllama/wllama@2.4.0/esm/index.js', 'https://cdn.jsdelivr.net/npm/@wllama/wllama@2/+esm', 'https://esm.sh/@wllama/wllama@2?bundle']);
      const Wllama = mod.Wllama || mod.default?.Wllama; if (typeof Wllama !== 'function') throw Error('API Wllama introuvable');
      const base = 'https://cdn.jsdelivr.net/npm/@wllama/wllama@2.4.0/esm';
      engine = new Wllama({'single-thread/wllama.wasm': base + '/single-thread/wllama.wasm', 'multi-thread/wllama.wasm': base + '/multi-thread/wllama.wasm'});
      wl = mod;
      const file = decodeURIComponent(url.split('?')[0].split('/').pop() || 'model.gguf');
      tell('log', {text: 'téléchargement et mise en mémoire du GGUF (n_ctx ' + cfg.nCtx + ', ' + cfg.threads + ' thread(s))'});
      const lc = {n_ctx: cfg.nCtx, n_threads: cfg.threads};
      const progressCb = p => tell('progress', {file, status: 'progress', loaded: p.loaded, total: p.total});
      /* 4.110 : cache Wllama (OPFS) quand la page a une origine normale ; sinon, ou si le cache est refusé, téléchargement par morceaux reprenables. */
      let viaCache = self.origin !== 'null';
      if (viaCache) {
        try { await engine.loadModelFromUrl(url, {...lc, progressCallback: progressCb}); }
        catch (e) {
          if (!/SecurityError|unsafe|getDirectory|storage|OPFS|not allowed|NotAllowed|network|Failed to fetch|NetworkError|TypeError/i.test(String(e?.name) + ' ' + String(e?.message))) throw e;
          tell('log', {text: 'cache du navigateur refusé ou réseau coupé (' + String(e?.message || e).slice(0, 120) + ') → téléchargement par morceaux', level: 'attention'});
          viaCache = false;
        }
      } else tell('log', {text: 'page sans origine normale : cache du navigateur non utilisé → téléchargement par morceaux'});
      if (!viaCache) {
        const blob = await downloadGGUF(url, file, tell);
        tell('log', {text: 'GGUF reçu (' + Math.round(blob.size / 1048576) + ' Mo) → mise en mémoire'});
        await engine.loadModel([blob], lc);
      }
      tell('progress', {file, status: 'done'});
      let meta = {}, hp = {}; try { const m = engine.getModelMetadata(); meta = m.meta || {}; hp = m.hparams || {}; } catch {}
      const arch = meta['general.architecture'] || 'gguf', g = k => Number(meta[arch + '.' + k]) || null;
      let ctx = cfg.nCtx; try { ctx = engine.getLoadedContextInfo()?.n_ctx || ctx; } catch {}
      let mt = false; try { mt = engine.isMultithread(); } catch {}
      tell('ready', {ms: performance.now() - t0, url, limit: ctx, multithread: mt, name: meta['general.name'] || file,
        cfg: {model_type: arch, layers: hp.nLayer || g('block_count'), heads: g('attention.head_count'), kvHeads: g('attention.head_count_kv'), headDim: g('attention.key_length'), headDimSrc: 'GGUF', kvHeadsSrc: 'GGUF',
          hidden: hp.nEmbd || g('embedding_length'), inter: g('feed_forward_length'), vocab: hp.nVocab || null, maxPos: hp.nCtxTrain || g('context_length'), tie: null, rope: g('rope.freq_base'), note: 'GGUF chargé par Wllama (iframe) : ' + file}});
    } else if (kind === 'webllm') {
      if (!navigator.gpu) throw Error('WebGPU indisponible dans ce navigateur');
      const adapter = await navigator.gpu.requestAdapter(); if (!adapter) throw Error('Aucun adaptateur WebGPU');
      tell('log', {text: 'adaptateur WebGPU prêt'});
      const webllm = await importAny(['https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm/+esm', 'https://esm.sh/@mlc-ai/web-llm?bundle']);
      const list = webllm.prebuiltAppConfig?.model_list || [], ids = list.map(x => x.model_id);
      const cands = ids.filter(x => /qwen3.*0[.\-]6b/i.test(x));
      const want = cfg.mlc && cfg.mlc !== 'AUTO' ? cfg.mlc : null;
      if (want && !ids.includes(want)) throw Error('Identifiant MLC absent du catalogue WebLLM installé : ' + want + ' · Qwen disponibles : ' + ids.filter(x => /qwen/i.test(x)).slice(0, 20).join(', '));
      const selected = want || cands[0];
      if (!selected) throw Error('Aucun Qwen3 0.6B dans le catalogue WebLLM installé. Modèles Qwen : ' + ids.filter(x => /qwen/i.test(x)).slice(0, 20).join(', '));
      tell('trace', {ev: 'model_selected', id: selected}); tell('log', {text: 'modèle MLC : ' + selected});
      const rec = list.find(x => x.model_id === selected) || {};
      let lastText = '';
      engine = await webllm.CreateMLCEngine(selected, {initProgressCallback: p => { lastText = p.text || lastText; tell('progress', {file: selected, status: p.progress >= 1 ? 'done' : 'progress', loaded: Math.round((p.progress || 0) * 1000), total: 1000, text: p.text}); }});
      tell('log', {text: 'WebLLM : ' + (lastText || 'aucun message de chargement') + ' · durée ' + Math.round(performance.now() - t0) + ' ms'});
      /* 4.110 : « prêt » seulement si le modèle produit des tokens ; un chargement éclair sans octets était suspect (2 s, 0 Mo). */
      const probe = await engine.chat.completions.create({messages: [{role: 'user', content: 'Dis oui.'}], max_tokens: 4, temperature: 0});
      const nTok = probe.usage?.completion_tokens ?? (probe.choices?.[0]?.message?.content ? 1 : 0);
      tell('log', {text: 'WebLLM : essai de génération, ' + nTok + ' token(s) produit(s)'});
      if (!nTok) throw Error('WebLLM : modèle chargé mais aucune génération (sortie : ' + JSON.stringify(probe.choices?.[0]?.message?.content || '').slice(0, 80) + ')');
      const ctx = rec.overrides?.context_window_size || null;
      tell('ready', {ms: performance.now() - t0, url: selected, limit: ctx, name: selected, vram: rec.vram_required_MB || null,
        cfg: {model_type: 'mlc', layers: null, heads: null, kvHeads: null, headDim: null, hidden: null, inter: null, vocab: null, maxPos: ctx, tie: null, rope: null, note: 'modèle MLC chargé par WebLLM (iframe) : ' + selected}});
    } else throw Error('Moteur inconnu : ' + kind);
  }
  async function run(d) {
    const G = d.gen, t0 = performance.now(); let i = 0, n = 0, printed = '';
    const send = (frag, id) => { tell('step', {i: i++, id: id ?? -1, piece: frag, special: false, frag, replace: false, held: false, sel: null, pass: null}); n++; };
    abort = new AbortController();
    if (kind === 'wllama') {
      let prompt;
      try { prompt = await engine.formatChat(d.messages, true); } catch { prompt = chatml(d.messages); }
      tell('templated', {text: prompt, count: null, tRecv: performance.timeOrigin + t0, t: performance.timeOrigin + performance.now()});
      try { const ids = await engine.tokenize(prompt, true); tell('templated', {text: prompt, count: ids.length, tRecv: performance.timeOrigin + t0, t: performance.timeOrigin + performance.now()});
        if (d.limit && ids.length + G.max > d.limit) throw Object.assign(Error('Entrée (' + ids.length + ' tokens) + sortie max (' + G.max + ') > contexte chargé (n_ctx ' + d.limit + '). Augmenter n_ctx dans ⚙ Moteur puis recharger.'), {refus: true}); }
      catch (e) { if (e.refus) throw e; }
      const sampling = G.sample ? {temp: G.temperature, top_k: G.top_k || 0, top_p: G.top_p, penalty_repeat: G.penalty} : {temp: 0, top_k: 1, penalty_repeat: G.penalty};
      let interrupted = false;
      try {
        await engine.createCompletion(prompt, {nPredict: G.max, sampling, abortSignal: abort.signal,
          onNewToken: (token, piece, currentText) => { const s = String(currentText).replace(/�+$/, ''); if (s.length > printed.length && s.startsWith(printed)) { send(s.slice(printed.length), token); printed = s; } else if (!s.startsWith(printed)) { tell('step', {i: i++, id: token, piece: s, special: false, frag: s, replace: true, held: false, sel: null, pass: null}); n++; printed = s; } else { send('', token); } }});
      } catch (e) { if (abort.signal.aborted || /abort/i.test(e?.name || '') || /abort/i.test(e?.message || '')) interrupted = true; else throw e; }
      interrupted = interrupted || abort.signal.aborted;
      tell('done', {text: printed, interrupted, n, ms: performance.now() - t0});
    } else {
      tell('templated', {text: d.messages.map(m => m.role + ' : ' + m.content).join('\n'), count: null, tRecv: performance.timeOrigin + t0, t: performance.timeOrigin + performance.now()});
      const opt = {messages: d.messages, max_tokens: G.max, temperature: G.sample ? G.temperature : 0, top_p: G.sample ? G.top_p : 1, stream: true, stream_options: {include_usage: true}};
      if (G.sample && G.penalty !== 1) opt.repetition_penalty = G.penalty;
      if (G.seed != null) opt.seed = G.seed;
      const chunks = await engine.chat.completions.create(opt);
      let usage = null;
      for await (const c of chunks) { const f = c.choices?.[0]?.delta?.content || ''; if (f) { printed += f; send(f); } if (c.usage) usage = c.usage; }
      tell('done', {text: printed, interrupted: abort.signal.aborted, n, usage, ms: performance.now() - t0});
    }
    abort = null;
  }
  async function tokenize(d) {
    if (kind !== 'wllama') throw Error('Tokenisation non disponible avec WebLLM');
    const ids = await engine.tokenize(d.text, true); const pieces = [];
    for (const id of ids) { try { pieces.push(await engine.detokenize([id], true)); } catch { pieces.push('?'); } }
    tell('tokens', {req: d.req ?? null, text: d.text, ids, pieces, special: ids.map(() => false), back: await engine.detokenize(ids, true)});
  }
  window.addEventListener('message', async e => {
    if (e.source !== parent || !e.data || !e.data.nexusAltCmd) return;
    const d = e.data;
    if (d.type === 'stop') { if (abort) abort.abort(); if (kind === 'webllm' && engine) { try { engine.interruptGenerate(); } catch {} } tell('stopAck', {step: null, t: performance.timeOrigin + performance.now()}); return; }
    if (d.type === 'unload') { try { if (engine?.exit) await engine.exit(); else if (engine?.unload) await engine.unload(); } catch {} tell('unloaded'); return; }
    try {
      if (d.type === 'load') await load(d.cfg);
      else if (d.type === 'run') await run(d);
      else if (d.type === 'tokenize') await tokenize(d);
    } catch (err) { abort = null; tell('error', {text: fmtE(err), during: d.type, req: d.req ?? null, refus: !!err?.refus}); }
  });
  window.addEventListener('unhandledrejection', e => tell('trace', {ev: 'unhandledrejection', message: fmtE(e.reason).slice(0, 400)}));
  tell('boot');
}

/* ---------------- Enveloppe côté page : se comporte comme un Worker ---------------- */
class IframeEngine {
  constructor(p, cfg) {
    this.iframe = true; this.dead = false; this.onmessage = null; this.onerror = null; this.onmessageerror = null;
    this.p = p; this.cfg = cfg; this.lastBeat = Date.now(); this.what = 'chargement'; this.queue = []; this.booted = false;
    const f = this.frame = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin'); f.setAttribute('aria-hidden', 'true'); f.title = 'moteur ' + cfg.engine;
    f.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
    f.srcdoc = '<!doctype html><html><head><meta charset="utf-8"></head><body><script>(' + nexusAltChild.toString() + ')();</' + 'script></body></html>';
    this.onMsg = e => {
      if (this.dead || !e.data || !e.data.nexusAlt || e.source !== f.contentWindow) return;
      this.lastBeat = Date.now();
      const d = e.data;
      if (d.type === 'heartbeat') return;
      if (d.type === 'boot') { this.booted = true; this.queue.splice(0).forEach(m => this.post(m)); }
      if (d.type === 'trace') { const {type, nexusAlt, ev, ...rest} = d; altLog(ev, {engine: cfg.engine, ...rest}); if (d.ev === 'model_selected' || d.ev === 'model_url') log('Moteur ' + cfg.engine + ' · ' + (d.id || d.url)); return; }
      if (d.type === 'unloaded') return;
      if (d.type === 'progress') { if (d.status === 'done' || Math.random() < 0.05) altLog('progress', {engine: cfg.engine, file: d.file, loaded: d.loaded, total: d.total, text: d.text}); }
      else if (d.type === 'log') altLog('log', {engine: cfg.engine, text: d.text});
      else if (d.type === 'ready') { this.what = 'prêt'; altMarkActive(null); altLog('ready', {engine: cfg.engine, ms: Math.round(d.ms), url: d.url, limit: d.limit, name: d.name}); }
      else if (d.type === 'done') { altMarkActive(null); altLog('run_done', {engine: cfg.engine, n: d.n, ms: Math.round(d.ms || 0), interrupted: d.interrupted, usage: d.usage || null}); }
      else if (d.type === 'error') { altMarkActive(null); altLog('error', {engine: cfg.engine, during: d.during, text: String(d.text).slice(0, 600)}); }
      if (this.onmessage) this.onmessage({data: altTranslate(d, this)});
    };
    window.addEventListener('message', this.onMsg);
    /* Battement : sans aucun message de l'iframe pendant stallS secondes, on arrête (comme le banc). */
    this.watch = setInterval(() => {
      if (this.dead) return;
      if (Date.now() - this.lastBeat > cfg.stallS * 1000 && this.onerror) {
        altLog('stall', {engine: cfg.engine, what: this.what, s: cfg.stallS});
        const h = this.onerror; this.onerror = null;
        h({message: 'Moteur ' + cfg.engine + ' (iframe) : aucun signe de vie depuis ' + cfg.stallS + ' s pendant « ' + this.what + ' »', filename: 'iframe', lineno: 0, preventDefault() {}});
      }
    }, 2000);
    document.body.appendChild(f);
  }
  post(m) { if (!this.dead && this.frame.contentWindow) this.frame.contentWindow.postMessage({nexusAltCmd: true, ...m}, '*'); }
  postMessage(m) {
    if (this.dead) return;
    if (m.type === 'run') {
      this.what = 'génération'; altMarkActive({engine: this.cfg.engine, what: 'génération', ts: new Date().toISOString()});
      let messages = m.messages;
      if (m.rag) messages = altComposeRag(m.rag, m.limit, m.gen.max, this);
      if (this.cfg.noThink) messages = altNoThink(messages);
      altLog('run_start', {engine: this.cfg.engine, messages: messages.length, max: m.gen.max});
      m = {type: 'run', messages, limit: m.limit, gen: m.gen};
    } else if (m.type === 'load') { altMarkActive({engine: this.cfg.engine, what: 'chargement', ts: new Date().toISOString()}); altLog('load_start', {engine: this.cfg.engine, cfg: {...this.cfg}}); }
    if (!this.booted) this.queue.push(m); else this.post(m);
  }
  terminate() {
    if (this.dead) return;
    this.post({type: 'unload'});
    this.dead = true; clearInterval(this.watch); window.removeEventListener('message', this.onMsg);
    const f = this.frame; setTimeout(() => f.remove(), 300);   // laisse le moteur libérer sa mémoire, puis supprime l'iframe
    altMarkActive(null); altLog('terminate', {engine: this.cfg.engine});
  }
}
/* Messages de l'iframe → messages du worker d'inférence (mêmes noms et champs). */
function altTranslate(d, w) {
  const x = {...d}; delete x.nexusAlt;
  if (d.type === 'ready') {
    const gpu = w.cfg.engine === 'webllm';
    x.device = {requested: gpu ? 'webgpu' : 'wasm', used: gpu ? 'webgpu' : 'wasm', fallback: null, adapter: null, engine: w.cfg.engine, threads: gpu ? null : {requested: w.cfg.threads, used: d.multithread ? w.cfg.threads : 1, coi: !!self.crossOriginIsolated, sab: typeof SharedArrayBuffer !== 'undefined'}};
    x.io = null; x.raw = {source: d.url, n_ctx: d.limit, moteur: w.cfg.engine}; x.vocabTok = d.cfg?.vocab ?? null; x.specialList = [];
    x.caps = {coi: !!self.crossOriginIsolated, uasm: false, workerHeap: false}; x.eos = [];
    const p = w.p; if (p && d.name) p.loadedName = d.name;
  }
  if (d.type === 'error' && d.refus) x.during = 'run';
  return x;
}
/* RAG sans le tokenizer du moteur : budget en tokens ESTIMÉ (≈ 3,5 caractères par token). Même événement « rag » que le worker. */
function altComposeRag(r, limit, maxNew, w) {
  const est = s => Math.ceil(String(s).length / 3.5);
  const sys = r.system ? [{role: 'system', content: r.system}] : [], hist = r.history || [];
  const build = blocks => r.instruction + '\n\n' + (blocks.length ? 'Sources:\n\n' + blocks.join('\n\n') : 'Sources: none found.') + '\n\nQuestion: ' + r.question;
  const tmpl = c => [...sys, ...hist, {role: 'user', content: c}].reduce((s, m) => s + est(m.content) + 4, 3);
  const base = tmpl(build([])), avail = limit ? limit - maxNew - base : Infinity, budget = Math.max(0, Math.min(r.budget, avail));
  const blocks = [], inc = [], exc = []; let used = 0;
  r.passages.forEach((p, i) => {
    const block = '[' + (inc.length + 1) + '] (' + p.source + ')\n' + p.text, t = tmpl(build([...blocks, block])) - base;
    if (t <= budget) { inc.push({i, label: inc.length + 1, tok: t - used}); blocks.push(block); used = t; }
    else exc.push({i, tok: tmpl(build([block])) - base, reason: 'budget'});
  });
  const content = build(blocks);
  if (w.onmessage) w.onmessage({data: {type: 'rag', inc, exc, base, avail: isFinite(avail) ? avail : null, budget, used, total: tmpl(content), content, t: performance.timeOrigin + performance.now(), est: true}});
  return [...sys, ...hist, {role: 'user', content}];
}
/* Qwen3 : « /no_think » dans le dernier message utilisateur coupe le bloc de raisonnement <think>. */
function altNoThink(messages) {
  const out = messages.map(m => ({...m})); const u = [...out].reverse().find(m => m.role === 'user');
  if (u && !/\/no_think\b/.test(u.content)) u.content += ' /no_think';
  return out;
}

/* Lancement du chargement par la nouvelle approche (appelé par loadModelNow pour un pseudo-pack). */
function altStart(p) {
  try {
    const cfg = {engine: p.engine, gguf: String(ALT_CFG.gguf || '').trim(), mlc: String(ALT_CFG.mlc || 'AUTO').trim() || 'AUTO', nCtx: Math.max(256, Math.min(32768, Number(ALT_CFG.nCtx) || 1024)), threads: Math.max(1, Math.min(16, Number(ALT_CFG.threads) || 1)), stallS: Math.max(10, Math.min(600, Number(ALT_CFG.stallS) || 30)), noThink: !!ALT_CFG.noThink};
    if (cfg.engine === 'webllm' && !navigator.gpu) { fail('WebLLM demande WebGPU, absent dans ce navigateur. Choisir « ' + ALT_PACKS[0].name + ' » (CPU) ou l\'ancien moteur.'); return; }
    worker = new IframeEngine(p, cfg);
    worker.onerror = e => { e.preventDefault(); fail(e.message || 'Moteur iframe : erreur sans détail'); };
    worker.onmessage = ({data}) => onWorker(data, p);
    S.reqDevice = cfg.engine === 'webllm' ? 'webgpu' : 'wasm';
    /* Limite globale de sécurité : 30 min ; le vrai garde-fou est le battement (cfg.stallS). */
    clearTimeout(loadDeadline); loadDeadline = setTimeout(() => fail('Chargement ' + p.name + ' interrompu après 30 min'), 1800000);
    log('Moteur iframe ' + cfg.engine + ' · ' + (cfg.engine === 'wllama' ? (cfg.gguf || 'GGUF : détection automatique') : 'MLC : ' + cfg.mlc) + ' · arrêt sans signe de vie après ' + cfg.stallS + ' s');
    hint('Moteur ' + cfg.engine + ' en iframe isolée : import du moteur et téléchargement des poids (réseau)…');
    worker.postMessage({type: 'load', cfg});
  } catch (e) { fail('Moteur iframe : ' + (e.message || e)); }
}

/* ---------------- Configuration (zone PARAMÈTRES › Moteur) ---------------- */
function altEngineValue() { const p = packById(activeId); return !TXT_NONE && isAltPack(p) ? p.id : 'local'; }
let altLastLocal = 'smol';
function renderAltRow() {
  const sel = document.getElementById('engSel'); if (!sel) return;
  const v = altEngineValue(); if (sel.value !== v) sel.value = v;
  sel.disabled = !!(S.loaded || isBusy());
  const b = document.getElementById('btnAltCfg'); if (b) b.disabled = isBusy();
}
function altSetEngine(v) {
  if (S.loaded || isBusy()) { hint('Décharger le LLM avant de changer de moteur.', 'warn'); renderAll(); return; }
  const cur = packById(activeId); if (cur && !isAltPack(cur)) altLastLocal = cur.id;
  if (v === 'local') { activeId = packById(altLastLocal) ? altLastLocal : 'smol'; log('Moteur LLM : Transformers.js (fichiers locaux)'); }
  else { activeId = v; TXT_NONE = false; try { localStorage.setItem('nexus.txtNone', '0'); } catch {} log('Moteur LLM : ' + packById(v).name + ' (iframe isolée)'); }
  try { localStorage.setItem('nexus.altEngine', v); } catch {}
  renderAll();
}
function openAltSettings() {
  const c = ALT_CFG, num = (id, label, v, min, max, help) => '<label>' + label + '<input id="' + id + '" type="number" min="' + min + '" max="' + max + '" step="1" value="' + v + '"><small>' + help + '</small></label>';
  const last = ALT_LOG.slice(-40).map(x => JSON.stringify(x)).join('\n');
  popup('Moteur LLM · nouvelle approche (iframe isolée)',
    '<p class="muted">Deux façons de charger le LLM texte coexistent. <b>Transformers.js</b> (ancien chemin) lit les fichiers .onnx téléchargés dans le dossier, sans réseau. <b>Wllama</b> et <b>WebLLM</b> (nouvelle approche, reprise du banc qui a généré une réponse avec Qwen3 0.6B Q4 sur smartphone) tournent chacun dans une iframe isolée et téléchargent les poids depuis le réseau, avec un cache du navigateur.</p>' +
    '<label>Moteur du LLM texte<select id="aEng"><option value="local">Transformers.js · fichiers locaux (ancien)</option>' + ALT_PACKS.map(p => '<option value="' + p.id + '">' + esc(p.name) + ' · iframe</option>').join('') + '</select><small>aussi dans PARAMÈTRES › Calcul ; décharger le LLM avant de changer</small></label>' +
    '<label>URL GGUF (Wllama)<input id="aGguf" type="text" style="background:#071725;border:1px solid #28617a;border-radius:3px;padding:3px 5px;width:100%;color:inherit;box-sizing:border-box" placeholder="https://huggingface.co/.../resolve/main/...Q4_K_M.gguf" value="' + esc(c.gguf) + '"><small>vide = recherche automatique d\'un GGUF Q4 dans Qwen/Qwen3-0.6B-GGUF, bartowski, unsloth</small></label>' +
    '<label>Identifiant MLC (WebLLM)<input id="aMlc" type="text" style="background:#071725;border:1px solid #28617a;border-radius:3px;padding:3px 5px;width:100%;color:inherit;box-sizing:border-box" value="' + esc(c.mlc) + '"><small>AUTO = premier Qwen3 0.6B du catalogue WebLLM installé ; un identifiant absent est signalé, jamais simulé</small></label>' +
    num('aCtx', 'Contexte chargé n_ctx (Wllama)', c.nCtx, 256, 32768, 'mémoire du cache K/V : plus petit = moins de RAM ; le banc smartphone utilisait 256 ; prompt + tokens max doivent tenir dedans') +
    num('aThr', 'Threads (Wllama)', c.threads, 1, 16, '1 = comme le banc ; plus de 1 seulement si la page est isolée (crossOriginIsolated : ' + (self.crossOriginIsolated ? 'oui' : 'non') + ')') +
    num('aMax', 'Tokens max générés', gen.max, 1, 1024, 'même réglage que ⚙ Paramètres de génération (gen.max)') +
    num('aStall', 'Arrêt sans signe de vie (s)', c.stallS, 10, 600, 'l\'iframe envoie un battement toutes les 0,7 s ; sans message pendant ce délai, le chargement ou la génération est arrêté') +
    '<label><input id="aNoThink" type="checkbox" ' + (c.noThink ? 'checked' : '') + ' style="width:auto"> Qwen3 sans raisonnement (/no_think ajouté à la demande)</label>' +
    '<p><button id="aSave">Appliquer</button> <button id="aReset">Valeurs par défaut</button></p>' +
    '<h4>Journal des moteurs (' + ALT_LOG.length + ' entrées, gardé dans ce navigateur)</h4>' +
    '<p><button id="aFolder">Écrire aussi dans un dossier…</button> <button id="aExport">Exporter JSONL</button> <button id="aClear">Effacer</button> <small id="aFolderState">' + (altFolder ? 'dossier : ' + esc(altFolder.name) : window.showDirectoryPicker ? 'aucun dossier' : 'ce navigateur ne permet pas d\'écrire dans un dossier : utiliser Exporter') + '</small></p>' +
    '<pre style="max-height:220px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere">' + esc(last || '(vide)') + '</pre>');
  $('aEng').value = altEngineValue(); $('aEng').disabled = !!(S.loaded || isBusy());
  $('aSave').onclick = () => {
    const n = (id, a, b, d) => { const v = Math.round(Number($(id).value)); return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
    ALT_CFG = {gguf: $('aGguf').value.trim(), mlc: $('aMlc').value.trim() || 'AUTO', nCtx: n('aCtx', 256, 32768, 1024), threads: n('aThr', 1, 16, 1), stallS: n('aStall', 10, 600, 30), noThink: $('aNoThink').checked};
    altSaveCfg(); const m = n('aMax', 1, 1024, gen.max); if (m !== gen.max) { gen.max = m; saveGen(); }
    altLog('config', {cfg: {...ALT_CFG}, max: gen.max});
    if (!$('aEng').disabled && $('aEng').value !== altEngineValue()) altSetEngine($('aEng').value);
    $('modal').close(); log('Moteur iframe : ' + JSON.stringify(ALT_CFG)); renderAll();
  };
  $('aReset').onclick = () => { ALT_CFG = {...ALT_DEFAULT}; altSaveCfg(); $('modal').close(); renderAll(); };
  $('aExport').onclick = altExport;
  $('aClear').onclick = () => { ALT_LOG = []; try { localStorage.removeItem(ALT_LOG_KEY); } catch {} $('modal').close(); openAltSettings(); };
  $('aFolder').onclick = async () => {
    if (!window.showDirectoryPicker) { $('aFolderState').textContent = 'non pris en charge par ce navigateur : utiliser Exporter JSONL'; return; }
    try { altFolder = await window.showDirectoryPicker({mode: 'readwrite'}); $('aFolderState').textContent = 'dossier : ' + altFolder.name + ' · écriture directe de nexus-moteurs-journal.jsonl'; altLog('folder_selected', {name: altFolder.name}); }
    catch (e) { $('aFolderState').textContent = 'choix annulé ou refusé : ' + (e.message || e); }
  };
}
(function altBind() {
  const sel = document.getElementById('engSel');
  if (sel) { sel.onclick = e => e.stopPropagation(); sel.onchange = e => { e.stopPropagation(); altSetEngine(sel.value); }; }
  const b = document.getElementById('btnAltCfg'); if (b) b.onclick = e => { e.stopPropagation(); openAltSettings(); };
  /* Choix mémorisé : on le rétablit au démarrage (le pseudo-pack n'a rien à télécharger). */
  let v = null; try { v = localStorage.getItem('nexus.altEngine'); } catch {}
  if (v && packById(v) && isAltPack(packById(v)) && !TXT_NONE) activeId = v;
  renderAltRow();
})();

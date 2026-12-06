# NEXUS 3.11 = 3.10 + Embedding : métriques réelles et chemin des flux (Source → Texte → Vecteurs → Destination)
#              + mode GPU de l'encodeur (WebGPU, repli CPU signalé). Pas de banc d'essai.
import sys, json, re, os, hashlib
SRC, OUT, I18N_IN, I18N_OUT = sys.argv[1:5]
h = open(SRC, encoding='utf-8').read()
def rep(old, new):
    global h
    assert h.count(old) == 1, (h.count(old), old[:90]); h = h.replace(old, new)

# ---------- 1. Worker encodeur : WebGPU demandé → adaptateur réel ou repli WASM (jamais silencieux) ----------
rep('''        model = await lib.AutoModel.from_pretrained(repoId, {device: 'wasm', dtype: d.dtype});
        mark('session');''', '''        /* V3.11 : mode GPU (WebGPU) demandé par la page ; repli explicite sur CPU (WASM) avec la raison exacte. */
        let device = d.device === 'webgpu' ? 'webgpu' : 'wasm', fallback = null, adapter = null;
        if (device === 'webgpu') {
          try {
            if (!self.navigator?.gpu) throw Error('API WebGPU absente dans le worker de l\\'encodeur');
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
        try { model = await lib.AutoModel.from_pretrained(repoId, {device, dtype: d.dtype, ...(device === 'webgpu' ? {session_options: {logSeverityLevel: 3}} : {})}); }
        catch (e) {
          if (device !== 'webgpu') throw e;
          fallback = 'création de la session WebGPU impossible : ' + String(e.message || e).split('\\n')[0]; device = 'wasm';
          send('log', {text: 'Encodeur : ' + fallback + ' → repli sur CPU (WASM)'});
          model = await lib.AutoModel.from_pretrained(repoId, {device: 'wasm', dtype: d.dtype});
        }
        const dev = {requested: d.device === 'webgpu' ? 'webgpu' : 'wasm', used: device, fallback, adapter};
        mark('session');''')
rep('''        send('ready', {io, raw: rawCfg, sha, vocabTok,''', '''        send('ready', {dev, io, raw: rawCfg, sha, vocabTok,''')
rep('''    encWorker.postMessage({type: 'load', repo: p.repo, weight: w, dtype: w === 'model.onnx' ? 'fp32' : 'q8', files});''',
    '''    E.devReq = encDevPref; encWorker.postMessage({type: 'load', device: encDevPref, repo: p.repo, weight: w, dtype: w === 'model.onnx' ? 'fp32' : 'q8', files});''')
rep('''      E.wasmLoad = E.wasm;
      encSetPhase('ready', 'PRÊT');''', '''      E.wasmLoad = E.wasm; E.dev = d.dev || {requested: 'wasm', used: 'wasm', fallback: null, adapter: null};
      log('Encodeur · mode ' + (E.dev.requested === 'webgpu' ? 'GPU' : 'CPU') + ' · appareil utilisé : ' + encDevText(E.dev) + (E.dev.fallback ? ' · repli : ' + E.dev.fallback : ''));
      encSetPhase('ready', 'PRÊT');''')
rep('''  E.loaded = null; E.info = null; E.wasm = null; E.wasmN = null; E.marks = {};''', '''  E.loaded = null; E.info = null; E.wasm = null; E.wasmN = null; E.marks = {}; E.dev = null;''')

# ---------- 2. Carte « Chaîne » : chemin des flux, étape, calcul ----------
rep('''  <div class="esrcnote" id="eSrcNote" hidden></div>''', '''  <div class="epath" id="ePath"></div>
  <div class="estep" id="eStep">—</div>
  <div class="edev"><b>CALCUL</b><span class="edevb" id="eDevBtns"></span><span id="eDev">—</span></div>
  <div class="esrcnote" id="eSrcNote" hidden></div>''')
rep('''  <span class="ttl">▦ CPU · ENCODEUR DOCUMENTAIRE · ONNX Runtime WASM · 1 thread</span>''', '''  <span class="ttl" id="eCpuTtl">▦ CPU · ENCODEUR DOCUMENTAIRE · ONNX Runtime WASM · 1 thread</span>''')
rep('''  $('viewEmb').classList.toggle('rest', !r); renderEmbFlow();   // V3.6''', '''  $('viewEmb').classList.toggle('rest', !r); renderEmbFlow();   // V3.6
  { const g = E.dev?.used === 'webgpu'; $('eCpu').classList.toggle('gpu', g); $('eCpuTtl').textContent = g ? '◆ GPU · ENCODEUR DOCUMENTAIRE · ONNX Runtime WebGPU' : '▦ CPU · ENCODEUR DOCUMENTAIRE · ONNX Runtime WASM · 1 thread'; }''')
rep('''  const why = ragBlocker(), ld = E.loaded ? packById(E.loaded) : null;
  $('eChain').className''', '''  renderEmbPath();
  const why = ragBlocker(), ld = E.loaded ? packById(E.loaded) : null;
  $('eChain').className''')

rep('''/* V3.10 : destination Index · RAG.''', '''/* =====================================================================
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
function renderEmbPath() {
  const box = $('ePath'); if (!box) return;
  const f = FP, J = f && f.mode === 'index' && f.run ? X.job : null;
  if (J) { f.step = {extraction: 1, 'découpage': 2, encodage: 3, stockage: 4}[J.step] || f.step; f.n = J.n ?? f.n; f.done = J.done ?? f.done; }
  const st = k => !f ? 'idle' : f.err && f.step === k ? 'bad' : f.run && f.step === k ? 'live' : f.step > k || !f.run && !f.err ? 'done' : 'idle';
  const ms = v => v == null ? '—' : fmt(v, v < 10 ? 1 : 0) + ' ms';
  const dv = f?.dev || E.dev, dshort = dv ? (dv.used === 'webgpu' ? 'GPU · WebGPU' : 'CPU · WASM') : '—';
  const node = (k, t, v, s) => '<div class="epn ' + st(k) + '" id="eP' + k + '"><b>' + t + '</b><span>' + v + '</span><small>' + s + '</small></div>';
  const ar = '<span class="epa">→</span>';
  let n1 = '—', s1 = 'nom, caractères', n2 = '—', s2 = 'découpage en passages', n3 = '—', s3 = 'encodeur · appareil', n4 = EMB_DST === 'index' ? '<span>Index · RAG</span>' : '<span>Similarité (cette page)</span>', s4 = EMB_DST === 'index' ? 'IndexedDB, lu par le RAG' : 'en mémoire de la page, non conservé';
  if (f) {
    n1 = f.src.typed ? '<span>Texte saisi</span>' : '<code>' + esc(f.src.name) + '</code>'; s1 = fmt(f.src.chars, 0) + ' <span>caractères</span>';
    if (f.n != null) n2 = f.n + ' <span>passage(s)</span>';
    s2 = f.mode === 'index' ? '<span>découpage de l\\'Index :</span> ' + esc(chunkCfg.mode) + ' · ' + chunkCfg.size + (f.msChunk != null ? ' · ' + ms(f.msChunk) : '') : '<span>une ligne = un passage (8 au plus)</span>';
    n3 = f.dim ? f.n + ' × ' + f.dim : f.run && f.step === 3 ? (f.done || 0) + ' / ' + (f.n ?? '?') : f.dup ? '<span>aucun nouvel encodage</span>' : '—';
    s3 = (f.ms != null ? '<span>encodage</span> ' + ms(f.ms) + (f.n ? ' · ' + ms(f.ms / f.n) + ' <span>/ passage</span>' : '') + ' · ' : '') + dshort;
    if (f.mode === 'index') { n4 = '<span>IndexedDB</span>'; s4 = f.dup ? '<span>déjà dans l\\'index (même contenu)</span>' : f.added ? '+1 <span>document</span> · ' + f.added + ' <span>passage(s)</span> · <span>stockage</span> ' + ms(f.msStore) + ' · <span>index :</span> ' + X.docs.length + ' doc / ' + X.chunks.length + ' pass.' : f.run ? '<span>en attente du stockage</span>' : '—'; }
    else if (!f.run && f.dim) s4 = '<span>matrice de similarité calculée, non conservée</span>';
  }
  box.innerHTML = node(1, '① SOURCE', n1, s1) + ar + node(2, '② TEXTE', n2, s2) + ar + node(3, '③ VECTEURS', n3, s3) + ar + node(4, '④ DESTINATION', n4, s4);
  const NAMES = ['', '① SOURCE', '② TEXTE', '③ VECTEURS', '④ DESTINATION'];
  $('eStep').className = 'estep ' + (f ? f.err ? 'err' : f.run ? 'live' : 'ok' : '');
  $('eStep').innerHTML = !f ? '<span>Étape : en attente ·</span> ' + (EMB_DST === 'index' ? '▶ Encoder et indexer' : '▶ Encoder')
    : f.err ? '<span>Arrêt à l\\'étape</span> ' + NAMES[f.step] + ' : ' + esc(f.err)
    : f.run ? '<span>Étape en cours :</span> ' + NAMES[f.step] + (f.step === 3 && f.n ? ' · <span>encodage</span> ' + (f.done || 0) + ' / ' + f.n : '')
    : '<span>Terminé :</span> ' + (f.dup ? '<span>déjà dans l\\'index, rien de nouveau</span>' : f.n + ' <span>passage(s)</span> · ' + f.dim + ' <span>dimensions</span> · ' + ms(f.ms) + ' · ' + dshort) + ' ' + T.obs;
  // Calcul : mode choisi et appareil réellement utilisé
  const busy = encBusy() || X.busy;
  $('eDevBtns').innerHTML = ['wasm', 'webgpu'].map(v => '<button type="button" class="efc ' + (encDevPref === v ? 'on' : '') + '" data-encdev="' + v + '"' + (busy ? ' disabled' : '') + ' title="' + esc(v === 'webgpu' ? 'Encodeur sur le GPU (WebGPU) ; repli sur CPU si indisponible. S\\'applique au chargement.' : 'Encodeur sur le CPU (WASM, 1 thread). S\\'applique au chargement.') + '">' + (encDevPref === v ? '● ' : '') + (v === 'webgpu' ? 'GPU' : 'CPU') + '</button>').join('');
  $('eDevBtns').querySelectorAll('[data-encdev]').forEach(b => b.onclick = e => { e.stopPropagation(); if (encBusy() || X.busy) return; encDevPref = b.dataset.encdev; try { localStorage.setItem('nexus.encDevice', encDevPref); } catch {} renderAll(); });
  const mode = d => d === 'webgpu' ? 'GPU' : 'CPU', ed = E.dev, de = $('eDev');
  de.className = ed?.fallback ? 'warn' : ed?.used === 'webgpu' ? 'gpu' : '';
  de.innerHTML = !E.loaded || !ed ? '<span>mode choisi :</span> ' + mode(encDevPref) + ' · <span>appareil : — (encodeur non chargé)</span>' + (encDevPref === 'webgpu' ? ' · <span>repli sur CPU si le GPU est indisponible</span>' : '')
    : '<span>mode :</span> ' + mode(ed.requested) + ' · <span>appareil utilisé :</span> ' + esc(encDevText(ed)) + (ed.fallback ? ' · <span>repli :</span> ' + encFbHtml(ed.fallback) : ed.requested === 'wasm' ? ' · <span>mode CPU choisi</span>' : '') + ' ' + T.obs +
      (encDevPref !== ed.requested ? ' · <span>prochain chargement :</span> ' + mode(encDevPref) + ' <span>(Décharger puis Charger)</span>' : '');
  de.title = de.textContent;
}

/* V3.10 : destination Index · RAG.''')

# ---------- 3. Instrumentation de « ▶ Encoder » (similarité) ----------
rep('''  const t0 = performance.now(); const runNo = ++E.runs;
  fly(texts.length + ' texte(s)', 'eInBox', 'eTokSt', 'data', 500);
  try {
    const out = await encEmbed(texts, {role, detail: true, onItem: (d, k, n) => { embHint('Encodage ' + k + ' / ' + n + '…'); }});
    const ms = performance.now() - t0;''', '''  const t0 = performance.now(); const runNo = ++E.runs;
  FP = {mode: 'sim', run: true, step: 3, src: embSrcInfo(), n: texts.length, done: 0, dim: null, ms: null, dev: E.dev}; renderEmbPath();
  fly(texts.length + ' texte(s)', 'eInBox', 'eTokSt', 'data', 500);
  try {
    const out = await encEmbed(texts, {role, detail: true, onItem: (d, k, n) => { embHint('Encodage ' + k + ' / ' + n + '…'); FP.done = k; renderEmbPath(); }});
    const ms = performance.now() - t0;
    Object.assign(FP, {run: false, step: 4, dim: out[0].dim, ms, fwd: out.reduce((a, r) => a + r.ms.fwd, 0)});''')
rep('''  } catch (e) { if (E.loaded) encSetPhase('ready', 'PRÊT'); embHint('Encodage impossible : ' + e.message, 'err'); }''',
    '''  } catch (e) { if (E.loaded) encSetPhase('ready', 'PRÊT'); embHint('Encodage impossible : ' + e.message, 'err'); if (FP && FP.run) Object.assign(FP, {run: false, err: e.message}); }''')

# ---------- 4. Instrumentation de « ▶ Encoder et indexer » ----------
rep('''  embHint(''); await indexForRag([it], 'embed');
}''', '''  embHint('');
  FP = {mode: 'index', run: true, step: 1, src: d && d.state === 'ready' ? {name: d.name, chars: d.text.length} : {name: 'Texte saisi', chars: it.text.length, typed: true}, n: null, done: 0, dim: null, ms: null, dev: E.dev};
  renderEmbPath();
  const out = await indexForRag([it], 'embed'), r = out && out[0], J = X.lastJob;
  if (!r) Object.assign(FP, {run: false, err: IDX_MSG ? IDX_MSG.html.replace(/<[^>]+>/g, '') : '?'});
  else if (r.st === 'added' && J) Object.assign(FP, {run: false, step: 4, n: J.n, dim: X.meta.encoder?.dim, ms: J.ms.enc, msChunk: J.ms.chunk, msStore: J.ms.store, added: r.n});
  else if (r.st === 'dup') Object.assign(FP, {run: false, step: 4, n: r.n, dup: true});
  else Object.assign(FP, {run: false, err: 'non indexé : ' + ($('xHint').textContent || '?')});
  renderAll();
}''')
rep('''$('eTexts').addEventListener('input', () => { if (EMB_SRC.kind !== 'text') {''', '''$('eTexts').addEventListener('input', () => { if (FP && !FP.run) { FP = null; renderEmbPath(); } if (EMB_SRC.kind !== 'text') {''')

# ---------- CSS ----------
i = h.index('</style>'); h = h[:i] + '''
/* V3.11 : chemin des flux et calcul de l'encodeur (vue Embedding) */
.epath{display:grid;grid-template-columns:minmax(0,1fr) 12px minmax(0,1fr) 12px minmax(0,1.15fr) 12px minmax(0,1.15fr);gap:3px;align-items:stretch;margin-top:3px}
.epn{border:1px solid #2d6a80;border-radius:3px;background:#0a1d2b;padding:2px 6px;min-width:0;display:flex;flex-direction:column;gap:0}
.epn b{font:bold 9.5px var(--mono);color:#8fe6ff;letter-spacing:.5px}
.epn>span{font:bold 11.5px var(--mono);color:#e8f6ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.epn>span code{font:inherit;color:inherit}
.epn small{font:9.5px var(--mono);color:var(--dim);overflow-wrap:anywhere}
.epn.idle{opacity:.55}.epn.live{border-color:var(--amber);box-shadow:0 0 10px #ffb34744 inset}.epn.live b{color:var(--amber)}.epn.done{border-color:#2f7c62}.epn.bad{border-color:#a3404c}
.epa{align-self:center;text-align:center;color:#6fa8bf;font-size:11px}
.estep{font:10.5px var(--mono);color:var(--dim)}.estep.live{color:var(--amber)}.estep.ok{color:#9ff0cf}.estep.err{color:#ff8a95}
.edev{display:flex;flex-wrap:wrap;align-items:center;gap:3px 6px;font:10.5px var(--mono);color:#cfe5ee}
.edev>b{font:bold 9.5px var(--mono);letter-spacing:.5px;color:#8fe6ff}
.edevb{display:flex;gap:3px}.edevb .efc{min-height:22px;padding:0 8px}
#eDev{flex:1;min-width:0;overflow-wrap:anywhere}#eDev code{font:inherit;color:inherit}#eDev.warn{color:var(--amber)}#eDev.gpu{color:#ff9be6}
#eCpu.gpu{border-color:#c24fa8;background:linear-gradient(145deg,#2a0f24ee,#07121e)}#eCpu.gpu>.ttl{color:#ff9be6}
@media (max-width:640px){.epath{grid-template-columns:minmax(0,1fr)}.epa{transform:rotate(90deg);justify-self:start;padding-left:8px}.edevb .efc{min-height:44px;min-width:64px}.epn>span{white-space:normal;overflow-wrap:anywhere}}
''' + h[i:]

NEW = {
 'ui.p_source_v311': ('① SOURCE', '① SOURCE'), 'ui.p_texte_v311': ('② TEXTE', '② TEXT'), 'ui.p_vecteurs_v311': ('③ VECTEURS', '③ VECTORS'), 'ui.p_dest_v311': ('④ DESTINATION', '④ DESTINATION'),
 'ui.nom_caracteres_v311': ('nom, caractères', 'name, characters'), 'ui.decoupage_passages_v311': ('découpage en passages', 'split into passages'),
 'ui.encodeur_appareil_v311': ('encodeur · appareil', 'encoder · device'), 'ui.index_rag_v311': ('Index · RAG', 'Index · RAG'),
 'ui.idb_lu_rag_v311': ('IndexedDB, lu par le RAG', 'IndexedDB, read by RAG'), 'ui.memoire_page_v311': ('en mémoire de la page, non conservé', 'in page memory, not kept'),
 'ui.decoupage_index_v311': ('découpage de l\'Index :', 'Index splitting:'), 'ui.une_ligne_v311': ('une ligne = un passage (8 au plus)', 'one line = one passage (8 at most)'),
 'ui.aucun_nouvel_v311': ('aucun nouvel encodage', 'no new encoding'), 'ui.encodage_v311': ('encodage', 'encoding'), 'ui.par_passage_v311': ('/ passage', '/ passage'),
 'ui.document_v311': ('document', 'document'), 'ui.stockage_v311': ('stockage', 'storage'), 'ui.index_v311': ('index :', 'index:'),
 'ui.attente_stockage_v311': ('en attente du stockage', 'waiting for storage'), 'ui.matrice_v311': ('matrice de similarité calculée, non conservée', 'similarity matrix computed, not kept'),
 'ui.etape_attente_v311': ('Étape : en attente ·', 'Step: waiting ·'), 'ui.arret_etape_v311': ('Arrêt à l\'étape', 'Stopped at step'),
 'ui.etape_en_cours_v311': ('Étape en cours :', 'Current step:'), 'ui.termine_v311': ('Terminé :', 'Done:'), 'ui.deja_rien_v311': ('déjà dans l\'index, rien de nouveau', 'already in the index, nothing new'),
 'ui.dimensions_v311': ('dimensions', 'dimensions'), 'ui.calcul_v311': ('CALCUL', 'COMPUTE'),
 'ui.gpu_tt_v311': ('Encodeur sur le GPU (WebGPU) ; repli sur CPU si indisponible. S\'applique au chargement.', 'Encoder on the GPU (WebGPU); falls back to CPU if unavailable. Applies at load.'),
 'ui.cpu_tt_v311': ('Encodeur sur le CPU (WASM, 1 thread). S\'applique au chargement.', 'Encoder on the CPU (WASM, 1 thread). Applies at load.'),
 'ui.mode_choisi_v311': ('mode choisi :', 'chosen mode:'), 'ui.appareil_non_charge_v311': ('appareil : — (encodeur non chargé)', 'device: — (encoder not loaded)'),
 'ui.repli_si_v311': ('repli sur CPU si le GPU est indisponible', 'falls back to CPU if the GPU is unavailable'),
 'ui.mode_v311': ('mode :', 'mode:'), 'ui.appareil_utilise_v311': ('appareil utilisé :', 'device used:'), 'ui.repli_v311': ('repli :', 'fallback:'),
 'ui.mode_cpu_choisi_v311': ('mode CPU choisi', 'CPU mode chosen'), 'ui.prochain_v311': ('prochain chargement :', 'next load:'), 'ui.decharger_v311': ('(Décharger puis Charger)', '(Unload then Load)'),
 'ui.gpu_ttl_v311': ('◆ GPU · ENCODEUR DOCUMENTAIRE · ONNX Runtime WebGPU', '◆ GPU · DOCUMENT ENCODER · ONNX Runtime WebGPU'),
 'ui.adapt_logiciel_v311': ('(adaptateur logiciel, pas un vrai GPU)', '(software adapter, not a real GPU)'),
 'ui.aucun_adapt_v311': ('aucun adaptateur WebGPU fourni par le navigateur', 'no WebGPU adapter provided by the browser'),
 'ui.essais_v311': ('essais :', 'attempts:'),
 'ui.api_absente_v311': ('API WebGPU absente dans le worker de l\'encodeur', 'WebGPU API missing in the encoder worker'),
 'ui.creation_impossible_v311': ('création de la session WebGPU impossible :', 'cannot create the WebGPU session:'),
 'ui.texte_saisi2_v311': ('Texte saisi', 'Typed text'), 'ui.passage_s2_v311': ('passage(s)', 'passage(s)'), 'ui.caracteres2_v311': ('caractères', 'characters'),
}
line = [l for l in h.split('\n') if l.startswith('const NEXUS_LANGS = ')][0]
m = re.match(r'const NEXUS_LANGS = (.*), NEXUS_LANG_ADDED = (.*);$', line)
L = json.loads(m.group(1)); A = json.loads(m.group(2))
frv = set(L['fr']['strings'].values()); added = []
for k, (fr, en) in NEW.items():
    if fr in frv: continue
    L['fr']['strings'][k] = fr; L['en-GB']['strings'][k] = en; added.append(k); frv.add(fr)
A['3.11'] = added
h = h.replace(line, 'const NEXUS_LANGS = ' + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ', NEXUS_LANG_ADDED = ' + json.dumps(A, ensure_ascii=False, separators=(',', ':')) + ';')
os.makedirs(I18N_OUT, exist_ok=True)
for lg in ['fr', 'en-GB']:
    src = json.load(open(os.path.join(I18N_IN, lg + '.json'), encoding='utf-8')); src['strings'] = L[lg]['strings']
    json.dump(src, open(os.path.join(I18N_OUT, lg + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(OUT, 'w', encoding='utf-8').write(h)
print('ok', len(h.encode()), hashlib.sha256(h.encode()).hexdigest(), 'clés', len(added))

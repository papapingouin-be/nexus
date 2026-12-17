/* =====================================================================
   PACKS ET STOCKAGE (logique reprise de la V0.28, même disposition de dossier)
   Le pack SmolLM2 135M et le runtime sont à la racine du dossier ;
   les autres packs dans un sous-dossier portant leur identifiant.
   ===================================================================== */
const REQUIRED = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json', 'onnx/model_q4.onnx'];
const RUNTIME = ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'];
const HF = 'https://huggingface.co/';
const CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
const basename = n => n.split('/').pop();
const mkPack = (id, name, kind, repoId, weight, lang, note) => ({id, name, kind, lang, note, verified: false, repo: HF + repoId,
  urls: [...['config.json', 'tokenizer.json', 'tokenizer_config.json'], ...(kind === 'LLM' ? ['generation_config.json'] : []), 'onnx/' + weight].map(n => [n, HF + repoId + '/resolve/main/' + n])});
const PACKS = [
  {id: 'smol', name: 'SmolLM2 135M · Q4', kind: 'LLM', lang: 'EN', verified: true, root: true, repo: HF + 'onnx-community/SmolLM2-135M-Instruct-ONNX-MHA', urls: REQUIRED.map(n => [n, HF + 'onnx-community/SmolLM2-135M-Instruct-ONNX-MHA/resolve/main/' + n])},
  /* Tailles exactes des fichiers du paquet npm @huggingface/transformers@3.8.1 (contrôle d'intégrité du téléchargement). */
  {id: 'runtime', name: 'Transformers.js 3.8.1', kind: 'Runtime', lang: '', verified: true, root: true, urls: RUNTIME.map(n => [n, CDN + n]),
   sizes: {'transformers.min.js': 888173, 'ort-wasm-simd-threaded.jsep.mjs': 44484, 'ort-wasm-simd-threaded.jsep.wasm': 21596019}},
  mkPack('smol360', 'SmolLM2 360M · Q4', 'LLM', 'onnx-community/SmolLM2-360M-Instruct-ONNX', 'model_q4.onnx', 'EN', 'a produit du texte sur des versions antérieures (captures), non revalidé'),
  mkPack('qwen05', 'Qwen2.5 0.5B · Q4', 'LLM', 'onnx-community/Qwen2.5-0.5B-Instruct', 'model_q4.onnx', 'FR / EN', 'jamais validé dans NEXUS'),
  mkPack('qwen3', 'Qwen3 0.6B · Q4', 'LLM', 'onnx-community/Qwen3-0.6B-ONNX', 'model_q4.onnx', 'FR / EN', 'dépôt et fichier vérifiés sur huggingface.co (919 Mo) ; jamais validé dans NEXUS ; gabarit à vérifier (balises de raisonnement)'),
  /* 4.108 : même Qwen3 0.6B, en q4f16 avec poids séparés (graphe 0,3 Mo + model_q4f16.onnx_data 570 Mo, dépôt econetworkai).
     Moins de mémoire au chargement que model_q4.onnx (877 Mo en un seul fichier, embeddings en fp32) ; configuration et tokenizer
     du dépôt onnx-community (même modèle). Fichiers non vérifiés depuis le conteneur (huggingface.co fermé). */
  {id: 'qwen3x', name: 'Qwen3 0.6B · q4f16 poids séparés', kind: 'LLM', lang: 'FR / EN', verified: false, dtype: 'q4f16', repo: HF + 'onnx-community/Qwen3-0.6B-ONNX',
   note: 'q4f16 + poids externes : ~570 Mo au lieu de 877 ; conseillé sur GPU ; non validé dans NEXUS',
   urls: [...['config.json', 'tokenizer.json', 'tokenizer_config.json', 'generation_config.json'].map(n => [n, HF + 'onnx-community/Qwen3-0.6B-ONNX/resolve/main/' + n]),
     ...['onnx/model_q4f16.onnx', 'onnx/model_q4f16.onnx_data'].map(n => [n, HF + 'econetworkai/Qwen3-0.6B-ONNX-external-data/resolve/main/' + n])]},
  mkPack('smol17', 'SmolLM2 1.7B · Q4', 'LLM', 'HuggingFaceTB/SmolLM2-1.7B-Instruct', 'model_q4.onnx', 'EN', 'URL et données externes ONNX à vérifier'),
  /* Encodeurs documentaires (0.50). Vérifié en ligne le 4 décembre 2026 : URL des dépôts, fichiers onnx/, licences, réglages de la carte du modèle de base.
     Les dépôts Xenova n'ont pas de dossier 1_Pooling : le pooling est fixé ici d'après la carte du modèle de base. */
  {...mkPack('minilm', 'MiniLM-L6 v2', 'Embedding', 'Xenova/all-MiniLM-L6-v2', 'model_quantized.onnx', 'EN', 'encodeur 384 dim · vecteurs vérifiés sur poids réels FP32'), alt: ['model.onnx'],
   enc: {pooling: 'mean', normalize: true, maxTokens: 256, prefix: {}, license: 'Apache-2.0', base: 'sentence-transformers/all-MiniLM-L6-v2', src: 'carte : 256 word pieces, moyenne, L2',
     status: 'vecteurs testés sur les poids réels (FP32) ; fichier INT8 du dépôt non testé ici'}},
  {...mkPack('e5small', 'E5-small multilingue', 'Embedding', 'Xenova/multilingual-e5-small', 'model_quantized.onnx', 'FR / EN', 'encodeur 384 dim · préfixes query/passage · non testé sur poids réels'), alt: ['model.onnx'],
   enc: {pooling: 'mean', normalize: true, maxTokens: 512, prefix: {query: 'query: ', passage: 'passage: '}, license: 'MIT (modèle de base ; pas de licence affichée sur le dépôt Xenova)', base: 'intfloat/multilingual-e5-small', src: 'carte : 512 tokens, moyenne, L2, préfixes',
     status: 'chemin testé sur un pack de test ; poids réels NON EXÉCUTÉ'}},
];
/* 4.106 : pseudo-packs de la nouvelle approche (moteurs en iframe isolée, 42-moteurs-iframe.js). Hors PACKS : rien à télécharger dans le dossier. */
const ALT_PACKS = [
  {id: 'alt-wllama', engine: 'wllama', name: 'Qwen3 GGUF · Wllama', kind: 'LLM', lang: 'FR / EN', verified: false, urls: [], repo: '',
   note: 'moteur en iframe isolée · llama.cpp WASM (CPU) · poids GGUF téléchargés depuis une URL (Hugging Face)'},
  {id: 'alt-webllm', engine: 'webllm', name: 'Qwen3 MLC · WebLLM', kind: 'LLM', lang: 'FR / EN', verified: false, urls: [], repo: '',
   note: 'moteur en iframe isolée · MLC WebLLM (WebGPU) · modèle du catalogue WebLLM'},
];
const isAltPack = p => !!(p && p.engine);
const rootFiles = new Map();          // fichiers de la racine (runtime + SmolLM2 135M)
const subFiles = new Map();           // id de pack → Map(basename → File)
const packFiles = p => p.root ? rootFiles : (subFiles.get(p.id) || subFiles.set(p.id, new Map()).get(p.id));
const packById = id => PACKS.find(p => p.id === id) || ALT_PACKS.find(p => p.id === id);   // 4.106 : pseudo-packs des moteurs iframe
const fileOf = (p, n) => packFiles(p).get(basename(n));
/* Un pack encodeur est complet avec la version INT8 du catalogue OU la version FP32 (model.onnx) du même dépôt. */
const hasFile = (p, n) => fileOf(p, n)?.size > 0 || (!!p.alt && n.endsWith('.onnx') && p.alt.some(a => fileOf(p, a)?.size > 0));
const packBytes = p => [...new Set([...p.urls.map(([n]) => basename(n)), ...(p.alt || [])])].reduce((s, n) => s + (fileOf(p, n)?.size || 0), 0);
const isComplete = p => p.urls.every(([n]) => hasFile(p, n));
const isPresent = p => p.urls.some(([n]) => hasFile(p, n));
const runtimePack = packById('runtime');
const runtimeReady = () => isComplete(runtimePack);
const missingFor = p => [...p.urls.filter(([n]) => !hasFile(p, n)).map(([n]) => basename(n)), ...RUNTIME.filter(n => !(rootFiles.get(n)?.size > 0))];
const totalBytes = () => { const all = new Set([...rootFiles.values(), ...[...subFiles.values()].flatMap(m => [...m.values()])]); let s = 0; for (const f of all) s += f.size; return s; };

let dest = null;              // FileSystemDirectoryHandle autorisé
let activeId = 'smol';        // pack LLM sélectionné
let selectedAcq = 'smol';     // pack affiché dans la vue téléchargement
let importTarget = 'smol';
let dl = {busy: false, abort: null, rows: new Map(), msg: ''};

async function scanPack(p) {
  if (!dest) return;
  let d; try { d = p.root ? dest : await dest.getDirectoryHandle(p.id); } catch { return; }
  const m = packFiles(p);
  for (const n of [...p.urls.map(([u]) => basename(u)), ...(p.alt || [])]) { try { const f = await (await d.getFileHandle(n)).getFile(); if (f.size) m.set(n, f); } catch {} }
}
async function chooseDest() {
  try {
    if (!window.showDirectoryPicker) throw Error('Sélection de dossier indisponible dans ce navigateur : utilisez « Importer un dossier existant ».');
    const chosen = await window.showDirectoryPicker({mode: 'readwrite'});
    dest = chosen; rootFiles.clear(); subFiles.clear(); dl.rows.clear();
    for (const p of PACKS) await scanPack(p);
    await toolScanFolder();
    log('Dossier autorisé · ' + dest.name);
    autoSelect(); renderAll();
  } catch (e) { if (e.name !== 'AbortError') { dl.msg = String(e.message || e); log(dl.msg); renderAll(); } }
}
function importFiles(list, packId) {
  const p = packById(packId) || packById('smol');
  if (dl.busy || (p.kind === 'Embedding' ? (E.loaded || encBusy()) : (S.phase === 'loading' || S.phase === 'running' || S.loaded))) return;
  // Un dossier NEXUS peut contenir plusieurs config.json et tokenizer.json.
  // Une sélection manuelle de fichiers conserve la destination explicite.
  const entries = Array.from(list, f => ({f, path:(f.webkitRelativePath || '').split('/').slice(1)}));
  const workspace = entries.some(({f,path}) => path.length === 1 && RUNTIME.includes(f.name))
    && entries.some(({path}) => path.length > 1 && PACKS.some(x => x.id === path[0]));
  const ignored = [], received = new Map();
  for (const {f,path} of entries) {
    if (DTOOL_FILE.has(f.name)) { toolAdd(f).then(() => renderAll()); continue; }
    if (RUNTIME.includes(f.name) && path.length <= 1) { rootFiles.set(f.name,f); continue; }
    const sub = path.length > 1 && path[0] !== 'onnx';
    const target = sub ? PACKS.find(x => x.id === path[0]) : workspace ? packById('smol') : p;
    const valid = target && target.kind !== 'Runtime' &&
      (target.urls.some(([u]) => basename(u) === f.name) || target.alt?.includes(f.name));
    const busy = target?.kind === 'Embedding' ? E.loaded || encBusy() : S.loaded || isBusy();
    if (!valid || busy || path.length > (sub ? 3 : 2) ||
        (path.length === 3 && path[1] !== 'onnx')) { ignored.push(f.name); continue; }
    packFiles(target).set(f.name, f);
    received.set(target.name, (received.get(target.name) || 0) + 1);
  }
  for (const [name,n] of received) log('Import · ' + name + ' · ' + n + ' fichier(s) de modèle');
  if (ignored.length) log('Import · ' + ignored.length + ' fichier(s) ignoré(s)');
  autoSelect(); renderAll();
}
function autoSelect() {
  const a = packById(activeId); if (!a || !isComplete(a)) { const c = PACKS.find(p => p.kind === 'LLM' && isComplete(p)); if (c) activeId = c.id; }
  const e = packById(encActive); if (!E.loaded && encActive !== '' && (!e || !isComplete(e))) { const c = PACKS.find(p => p.kind === 'Embedding' && isComplete(p)); if (c) encActive = c.id; }
}

async function downloadPack() {
  const p = packById(selectedAcq);
  if (dl.busy || S.loaded || isBusy()) return;
  if (!dest) { await chooseDest(); if (!dest) return; }
  dl.busy = true; dl.abort = new AbortController(); dl.msg = ''; renderAcq();
  try {
    const d = p.root ? dest : await dest.getDirectoryHandle(p.id, {create: true}); const m = packFiles(p);
    for (const [path, url] of p.urls) {
      const n = basename(path); if (m.get(n)?.size) continue;
      const r = {bytes: 0, total: 0, status: 'connexion'}; dl.rows.set(p.id + '/' + n, r); renderAcq();
      let writer = null;
      try {
        const res = await fetch(url, {signal: dl.abort.signal});
        if (!res.ok) throw Error('HTTP ' + res.status);
        /* Content-Length peut être la taille COMPRESSÉE (gzip/br, ex. jsDelivr) alors que fetch livre le corps
           décompressé ; l'en-tête Content-Encoding est souvent invisible (CORS). On ne s'y fie donc pas seul. */
        const expected = p.sizes?.[n] || 0, announced = Number(res.headers.get('content-length')) || 0;
        r.total = expected || announced; r.announced = announced; r.expected = expected;
        const h = await d.getFileHandle(n, {create: true}); writer = await h.createWritable();
        const reader = res.body.getReader(); const t0 = performance.now(); r.status = 'transfert';
        for (;;) { const {done, value} = await reader.read(); if (done) break; await writer.write(value); r.bytes += value.byteLength; r.rate = r.bytes / Math.max(.001, (performance.now() - t0) / 1000); renderAcqRows(); }
        if (expected && r.bytes !== expected) throw Error(n + ' : ' + r.bytes + ' octets reçus, ' + expected + ' attendus pour la version 3.8.1');
        if (!expected && announced && r.bytes < announced) throw Error(n + ' : transfert incomplet (' + r.bytes + ' / ' + announced + ' octets)');
        if (!expected && announced && r.bytes > announced) log(n + ' : ' + announced + ' octets annoncés (transfert compressé), ' + r.bytes + ' reçus après décompression');
        await writer.close(); writer = null;
        const f = await h.getFile(); if (f.size !== r.bytes) throw Error('taille écrite incorrecte');
        m.set(n, f); r.status = 'OK'; log('Téléchargé · ' + n + ' · ' + bytes(f.size));
      } catch (e) { if (writer) await writer.abort().catch(() => {}); r.status = 'échec'; throw e; }
    }
    dl.msg = 'Acquisition terminée.';
  } catch (e) { dl.msg = (e.name === 'AbortError' ? 'Interrompu' : 'Bloqué') + ' : ' + (e.message || e) + '. Le fichier partiel est abandonné ; relancer pour le retélécharger, ou utiliser le lien manuel.'; log(dl.msg); }
  finally { dl.busy = false; dl.abort = null; autoSelect(); renderAll(); }
}


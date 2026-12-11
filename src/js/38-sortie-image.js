/* =====================================================================
   NEXUS 4.37 · phase 6 · sortie image : Texte → image (Janus-Pro-1B, WebGPU uniquement)
   - Grisée si navigator.gpu est absent : aucun repli CPU, aucune image simulée.
   - Chargement uniquement sur clic (« charger » dans la boîte SORTIE) ; déchargement par « décharger » ou « Tout décharger ».
   - Prompt = texte de la zone de saisie (anglais recommandé). Image affichée seulement si le modèle a produit un Blob.

   ÉTAT DE VÉRIFICATION (à lire avant toute conclusion) :
   - Écrit dans un conteneur sans accès à huggingface.co et sans GPU : AUCUN chargement, AUCUNE génération exécutée.
   - Noms de fichiers du dépôt onnx-community/Janus-Pro-1B-ONNX : NON vérifiés en ligne (huggingface.co refusé par le proxy
     de ce conteneur). Corrigé en 4.39 d'après la convention de nommage du paquet Transformers.js 3.8.1 : nom = sous-graphe
     + suffixe de dtype (fp32 = aucun suffixe). Seul « image_decode_fp32.onnx » est confirmé absent (erreur « Entry not found »).
   - API Transformers.js 3.8.1 : MultiModalityCausalLM, generate_images, RawImage.toBlob : vérifiées dans le paquet npm,
     pas exécutées. Le modèle de chat « text_to_image » n'apparaît pas dans le paquet : à vérifier dans le dépôt.
   ===================================================================== */
const JANUS = {pack: 'janus', repo: 'https://huggingface.co/onnx-community/Janus-Pro-1B-ONNX'};
const JANUS_FILES = ['config.json', 'generation_config.json', 'preprocessor_config.json', 'processor_config.json', 'tokenizer.json', 'tokenizer_config.json',
  'onnx/prepare_inputs_embeds_q4.onnx', 'onnx/language_model_q4.onnx', 'onnx/lm_head_fp16.onnx', 'onnx/gen_head_fp16.onnx', 'onnx/gen_img_embeds_fp16.onnx', 'onnx/image_decode.onnx'];
/* Catalogue : ajouté aux packs existants. Non vérifié depuis le conteneur. */
PACKS.push(
  {id: 'janus', name: 'Janus-Pro-1B · image (WebGPU)', kind: 'Image', lang: 'prompt EN recommandé', verified: false, repo: JANUS.repo,
   note: 'phase 6 · WebGPU requis · dépôt et fichiers non vérifiés ici ; non testé avec de vrais poids',
   urls: JANUS_FILES.map(n => [n, JANUS.repo + '/resolve/main/' + n])},
);

const IMG = {phase: 'idle', err: '', w: null, url: null, pending: null};

/* Worker Janus : WebGPU seulement. Même principe que nexusSpecWorker (fichiers locaux, réseau interdit). */
function nexusJanusWorker() {
  const send = (type, data = {}, tr = []) => postMessage({type, ...data}, tr);
  let lib = null, model = null, processor = null;
  self.onmessage = async ({data: d}) => {
    try {
      if (d.type === 'load') {
        if (!self.navigator?.gpu) throw Error('WebGPU absent dans le worker : génération impossible (pas de repli CPU)');
        const adapter = await self.navigator.gpu.requestAdapter();
        if (!adapter) throw Error('aucun adaptateur WebGPU fourni par le navigateur');
        const files = new Map(d.files), local = n => files.get(n); const original = fetch.bind(self);
        self.fetch = async (...args) => {
          const u = String(args[0]?.url || args[0]);
          if (u.startsWith(d.repo + '/') || u.startsWith('https://local.invalid/')) {
            const n = new URL(u).pathname.split('/').pop(), f = local(n);
            if (!f) return new Response(null, {status: 404});
            return new Response(f, {headers: {'Content-Length': String(f.size), 'Content-Type': n.endsWith('.json') ? 'application/json' : 'application/octet-stream'}});
          }
          if (u.startsWith('blob:') || u.startsWith('data:')) return original(...args);
          throw Error('Accès réseau interdit : ' + u);
        };
        const bytes = new Uint8Array(await local('ort-wasm-simd-threaded.jsep.wasm').arrayBuffer());
        if (!WebAssembly.validate(bytes)) throw Error('WASM invalide');
        const url = async n => URL.createObjectURL(new Blob([(await local(n).text()).replace(/import\.meta\.url/g, JSON.stringify('https://local.invalid/'))], {type: 'text/javascript'}));
        const glue = await url('ort-wasm-simd-threaded.jsep.mjs'); const wasm = URL.createObjectURL(new Blob([bytes], {type: 'application/wasm'}));
        lib = await import(await url('transformers.min.js'));
        lib.env.allowLocalModels = false; lib.env.useBrowserCache = false;
        Object.assign(lib.env.backends.onnx.wasm, {numThreads: 1, proxy: false, wasmPaths: {mjs: glue, wasm}, wasmBinary: bytes, initTimeout: 60000});
        const repoId = d.repo.replace('https://huggingface.co/', '');
        if (typeof lib.MultiModalityCausalLM !== 'function') throw Error('classe Janus absente de Transformers.js : génération impossible');
        processor = await lib.AutoProcessor.from_pretrained(repoId);
        /* dtypes par sous-graphe : valeurs à vérifier sur le dépôt réel. */
        model = await lib.MultiModalityCausalLM.from_pretrained(repoId, {
          device: 'webgpu',
          dtype: {prepare_inputs_embeds: 'q4', language_model: 'q4', lm_head: 'fp16', gen_head: 'fp16', gen_img_embeds: 'fp16', image_decode: 'fp32'},
          progress_callback: p => send('progress', {file: p.file, status: p.status}),
        });
        send('ready', {device: 'webgpu'});
      } else if (d.type === 'run') {
        const t0 = performance.now();
        const inputs = await processor([{role: '<|User|>', content: d.prompt}], {chat_template: 'text_to_image'});
        const NUM_IMAGE_TOKENS = 576;   // grille 24 x 24 de Janus-Pro
        /* API Transformers.js 3.8.1 (lue dans le paquet npm) : generate_images renvoie une liste de RawImage. */
        const images = await model.generate_images({...inputs, min_new_tokens: NUM_IMAGE_TOKENS, max_new_tokens: NUM_IMAGE_TOKENS, do_sample: true});
        const first = images?.[0];
        if (!first || typeof first.toBlob !== 'function') throw Error('sortie de génération non reconnue : aucune image produite');
        const blob = await first.toBlob('image/png');
        send('result', {blob, ms: performance.now() - t0});
      }
    } catch (e) { send('error', {text: String((e && e.message) || e)}); }
  };
}

function imgState() {
  const p = packById(JANUS.pack);
  if (!navigator.gpu) return {code: 'absent', text: 'WebGPU absent sur cette page'};
  if (!p || !runtimeReady() || !isComplete(p)) return {code: 'absent', text: (p ? p.name : 'Janus-Pro-1B') + ' · non téléchargé'};
  if (IMG.phase === 'loading') return {code: 'chargement', text: 'chargement en cours'};
  if (IMG.phase === 'error') return {code: 'erreur', text: 'erreur : ' + IMG.err};
  if (IMG.phase === 'busy') return {code: 'calcul', text: p.name + ' · génération en cours'};
  if (IMG.phase === 'ready') return {code: 'en mémoire', text: p.name + ' · WebGPU'};
  return {code: 'stocké', text: p.name + ' · téléchargé, non chargé'};
}

/* Une entrée dans la boîte SORTIE : grisée sans WebGPU, sans pack ou sans runtime ; sinon chargeable à la demande. */
function imgItem() {
  const off = t => '<span class="mod in" title="' + esc(t) + '">○ 🖼 Texte → image</span>';
  if (!navigator.gpu) return off('WebGPU absent sur cette page : Janus-Pro-1B ne peut pas tourner ici (aucun repli CPU)');
  if (!runtimeReady()) return off('Runtime Transformers.js absent : à télécharger (page Téléchargement)');
  const p = packById(JANUS.pack);
  if (!p || !isComplete(p)) return off('Non téléchargé : ' + (p ? p.name : 'Janus-Pro-1B') + ' (page Téléchargement)');
  if (IMG.phase === 'loading') return '<span class="mod in">… 🖼 Texte → image (chargement)</span>';
  if (IMG.phase === 'busy') return '<span class="mod on">● 🖼 Texte → image (génération)</span>';
  if (IMG.phase === 'ready') return '<button type="button" class="mod on" data-act="img-gen" title="Génère une image à partir du texte de la zone de saisie">🖼 Générer depuis la saisie</button><button type="button" class="mod in" data-act="img-unload" title="Libérer la mémoire de Janus-Pro-1B">décharger</button>';
  const why = IMG.phase === 'error' ? ' · erreur : ' + esc(IMG.err) : '';
  return '<button type="button" class="mod in" data-act="img-load" title="Charger Janus-Pro-1B (WebGPU) en mémoire, à la demande">○ 🖼 Texte → image · charger' + why + '</button>';
}

function imgLoad() {
  if (IMG.w) return;
  const p = packById(JANUS.pack);
  if (!navigator.gpu) return specInfo('WebGPU absent : génération d\'image indisponible.', 'err');
  if (!runtimeReady() || !p || !isComplete(p)) return specInfo('Modèle non disponible : ' + (p ? p.name : 'Janus-Pro-1B') + ' (téléchargement incomplet).', 'err');
  IMG.phase = 'loading'; IMG.err = ''; renderAll();
  IMG.url = URL.createObjectURL(new Blob(['(' + nexusJanusWorker.toString() + ')()'], {type: 'text/javascript'}));
  const w = new Worker(IMG.url); IMG.w = w;
  w.onmessage = ({data: d}) => {
    if (d.type === 'ready') { IMG.phase = 'ready'; log('Modèle image prêt (Janus-Pro-1B, WebGPU)'); renderAll(); return; }
    if (d.type === 'progress') return;
    const pen = IMG.pending; IMG.pending = null;
    if (d.type === 'error') {
      if (pen) { IMG.phase = 'ready'; pen.rej(Error(d.text)); renderAll(); }
      else imgFail(d.text);
      return;
    }
    IMG.phase = 'ready'; if (pen) pen.res(d); renderAll();
  };
  w.onerror = e => imgFail(e.message || 'erreur du worker');
  const files = [...p.urls.map(([n]) => [basename(n), fileOf(p, n)]), ...RUNTIME.map(n => [n, rootFiles.get(n)])];
  w.postMessage({type: 'load', repo: p.repo, files});
}
function imgFail(text) {
  if (IMG.w) IMG.w.terminate(); IMG.w = null; if (IMG.url) URL.revokeObjectURL(IMG.url); IMG.url = null;
  IMG.phase = 'error'; IMG.err = String(text).split('\n')[0]; log('Modèle image : ' + IMG.err); specInfo(IMG.err, 'err'); renderAll();
}
function imgUnload() {
  if (IMG.w) IMG.w.terminate(); if (IMG.url) URL.revokeObjectURL(IMG.url);
  IMG.w = null; IMG.url = null; IMG.pending = null; IMG.phase = 'idle'; renderAll();
}

function imgInfo(text, cls = '') {
  const host = document.getElementById('output'); if (!host) return;
  let info = document.getElementById('imgInfo');
  if (!info) { info = document.createElement('div'); info.id = 'imgInfo'; host.after(info); }
  info.textContent = text; info.className = cls;
}

/* Génération : le prompt vient de la zone de saisie. Seule une vraie sortie Blob est affichée. */
async function imgGenerate() {
  const prompt = (document.getElementById('prompt').value || '').trim();
  if (!prompt) return imgInfo('Écrivez d\'abord la description de l\'image dans la zone de saisie (anglais recommandé).', 'err');
  if (IMG.phase !== 'ready' || !IMG.w) return imgInfo('Chargez d\'abord Janus-Pro-1B (bouton « charger » de la boîte SORTIE).', 'err');
  IMG.phase = 'busy'; renderAll(); imgInfo('Génération en cours (WebGPU)…');
  try {
    fly(prompt.length + ' car. → image', 'prompt', 'output', 'io', 700);   // 4.54 : prompt réellement envoyé au générateur
    const d = await new Promise((res, rej) => { IMG.pending = {res, rej}; IMG.w.postMessage({type: 'run', prompt}); });
    const host = document.getElementById('output'); let gal = document.getElementById('imgGallery');
    if (!gal) { gal = document.createElement('div'); gal.id = 'imgGallery'; host.after(gal); }
    const fig = document.createElement('figure');
    const img = document.createElement('img'); img.alt = prompt; img.src = URL.createObjectURL(d.blob);
    const cap = document.createElement('figcaption'); cap.textContent = prompt + ' · ' + Math.round(d.ms) + ' ms de calcul (Janus-Pro-1B, WebGPU)';
    const info = document.createElement('small'); info.style.display = 'block';
    img.onload = () => { info.textContent = 'sortie-image.png · ' + d.blob.size + ' octets · ' + img.naturalWidth + ' × ' + img.naturalHeight + ' px'; };
    info.textContent = 'sortie-image.png · ' + d.blob.size + ' octets';
    const dl = document.createElement('a'); dl.href = img.src; dl.download = 'sortie-image.png'; dl.textContent = '⬇ Télécharger l\'image';
    fig.append(img, cap, info, dl); gal.prepend(fig);
    imgInfo('Image générée : ' + Math.round(d.ms) + ' ms de calcul.');
  } catch (e) { imgInfo('Génération impossible : ' + e.message, 'err'); }
  renderAll();
}

document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act="img-gen"]'); if (b) imgGenerate();
});

/* 4.38 · sortie matricielle : emplacement réservé pour un petit modèle CPU.
   Aucun modèle n'est choisi ici : rien n'est généré par cet emplacement. */
const RASTER_CPU = {slot: true, name: 'petit modèle image CPU (à choisir)'};
function rasterSlotHtml() {
  return '<span class="mod in" title="Emplacement réservé : ' + esc(RASTER_CPU.name) + '. Aucun modèle branché, aucune image produite par cette voie.">○ CPU · ' + esc(RASTER_CPU.name) + ' · non branché</span>';
}

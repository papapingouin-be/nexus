/* =====================================================================
   NEXUS 4.36 · modèles spécialisés (phases 3 à 5) et récapitulatif (phase 7)
   Chaque modèle a son propre worker, chargé à la demande par un clic, déchargé par son bouton.
   Runtime : Transformers.js 3.8.1 du pack « runtime » (même chemin que l'encodeur, 11-embedding.js).
   Modèles : packs STT / TTS / Vision du catalogue ci-dessous, téléchargés par la page Téléchargement.

   ÉTAT DE VÉRIFICATION (à lire avant toute conclusion) :
   - Code écrit dans un conteneur sans accès à huggingface.co : AUCUN chargement de modèle, AUCUNE inférence n'ont été exécutés.
   - Les noms de fichiers des dépôts listés ci-dessous ne sont pas vérifiés : huggingface.co est inaccessible depuis le conteneur (CONNECT 403).
     processor_config.json a été retiré : Lo a constaté un 404 sur Florence-2-base-ft. Un fichier absent provoque une erreur explicite.
   - Français : Whisper est forcé en français ; MMS-TTS français est le modèle TTS retenu ; Florence-2 décrit en anglais.
   ===================================================================== */
const SPEC_TASK = {
  stt: {pack: 'whisper', task: 'automatic-speech-recognition', ic: '🎙', lab: 'Son'},
  tts: {pack: 'mmsfra', task: 'text-to-speech', ic: '🔊', lab: 'Son'},
  vis: {pack: 'florence', task: 'florence', ic: '🖼', lab: 'Image → texte'},
};
const SPEC_FILES = {
  whisper: ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/encoder_model.onnx', 'onnx/decoder_model_merged.onnx'],
  mmsfra: ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model.onnx'],
  florence: ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/vision_encoder.onnx', 'onnx/embed_tokens.onnx', 'onnx/encoder_model.onnx', 'onnx/decoder_model_merged.onnx'],
};
/* Catalogue : ajouté aux packs existants. Dépôts et fichiers NON vérifiés depuis le conteneur. */
PACKS.push(
  {id: 'whisper', name: 'Whisper Tiny · parole', kind: 'STT', lang: 'multilingue (FR forcé)', verified: false, repo: HF + 'onnx-community/whisper-tiny',
   note: 'phase 3 · dépôt et fichiers non vérifiés ici ; non testé avec de vrais poids',
   urls: SPEC_FILES.whisper.map(n => [n, HF + 'onnx-community/whisper-tiny/resolve/main/' + n])},
  {id: 'mmsfra', name: 'MMS-TTS français · voix', kind: 'TTS', lang: 'FR', verified: false, repo: HF + 'Xenova/mms-tts-fra',
   note: 'phase 4 · dépôt et fichiers non vérifiés ici ; non testé avec de vrais poids',
   urls: SPEC_FILES.mmsfra.map(n => [n, HF + 'Xenova/mms-tts-fra/resolve/main/' + n])},
  {id: 'florence', name: 'Florence-2 base · vision', kind: 'Vision', lang: 'sortie EN', verified: false, repo: HF + 'onnx-community/Florence-2-base-ft',
   note: 'phase 5 · dépôt et fichiers non vérifiés ici ; non testé avec de vrais poids',
   urls: SPEC_FILES.florence.map(n => [n, HF + 'onnx-community/Florence-2-base-ft/resolve/main/' + n])},
);

/* Kokoro 82M : deuxième voix de synthèse, anglaise, dans le même catalogue (pack « kokoro82 »).
   Fichiers listés d'après kokoro-js 1.2.1 (dtype q8 → onnx/model_quantized.onnx) : NON vérifiés sur le dépôt, non testés avec de vrais poids.
   Pas de worker : le module kokoro-js tourne dans la page (52-avatar-voix-6-9.js). Français : toujours MMS-TTS. */
const KOKORO_ID = 'kokoro82', KOKORO_REPO = 'onnx-community/Kokoro-82M-v1.0-ONNX';
/* Voix officielles de Kokoro-82M, par langue. Noms d'après la liste publiée avec le modèle : NON vérifiés sur le dépôt depuis ce conteneur.
   La voix française ff_siwis passe par eSpeak-NG (phonèmes) ; les voix anglaises par le phonémiseur de kokoro-js. */
const KOKORO_CATALOG = [
  {lang: 'Anglais (États-Unis)', voices: ['af_alloy', 'af_aoede', 'af_bella', 'af_heart', 'af_jessica', 'af_kore', 'af_nicole', 'af_nova', 'af_river', 'af_sarah', 'af_sky', 'am_adam', 'am_echo', 'am_eric', 'am_fenrir', 'am_liam', 'am_michael', 'am_onyx', 'am_puck', 'am_santa']},
  {lang: 'Anglais (Royaume-Uni)', voices: ['bf_alice', 'bf_emma', 'bf_isabella', 'bf_lily', 'bm_daniel', 'bm_fable', 'bm_george', 'bm_lewis']},
  /* Français : phonèmes produits par eSpeak-NG (fr-fr), chargé au premier usage depuis un CDN (52-avatar-voix-6-9.js). */
  {lang: 'Français', voices: ['ff_siwis']},
];
/* Un fichier de voix Kokoro : tenseur float32 510 × 1 × 256 (d'après kokoro-js). Import refusé si la taille ne correspond pas. */
const KOKORO_VOICE_BYTES = 510 * 256 * 4;
const KOKORO_VOICE_DEFAULT = 'af_heart';
const KOKORO_CUSTOM_KEY = 'nexus.kokoroCustom';
/* Pack d'une voix : un fichier, dans le gestionnaire commun (téléchargement, stockage, présence). Pas un modèle : kind « Voix Kokoro ». */
const kvPack = (v, lang, custom = false) => ({id: 'kv-' + v, name: v, kind: 'Voix Kokoro', lang, verified: false, root: false, repo: HF + KOKORO_REPO,
  note: custom ? 'voix personnelle importée · fichier local' : 'voix officielle Kokoro-82M · non vérifiée sur le dépôt',
  urls: [[v + '.bin', HF + KOKORO_REPO + '/resolve/main/voices/' + v + '.bin']]});
function kokoroCustomList() { try { return JSON.parse(localStorage.getItem(KOKORO_CUSTOM_KEY) || '[]'); } catch { return []; } }
function kokoroCustomSave(list) { try { localStorage.setItem(KOKORO_CUSTOM_KEY, JSON.stringify(list)); } catch {} }
const kvPackOf = name => PACKS.find(p => p.kind === 'Voix Kokoro' && p.name === name) || null;
/* Voix installées (fichier présent). */
function kokoroInstalled() { return PACKS.filter(p => p.kind === 'Voix Kokoro' && isComplete(p)).map(p => p.name); }
/* Voix choisie : celle de Modèles et moteurs si elle est installée, sinon af_heart, sinon la première installée. */
function kokoroVoice() {
  const inst = kokoroInstalled(); let v = null; try { v = localStorage.getItem('nexus.kokoroVoice'); } catch {}
  if (inst.includes(v)) return v;
  return inst.includes(KOKORO_VOICE_DEFAULT) ? KOKORO_VOICE_DEFAULT : (inst[0] || KOKORO_VOICE_DEFAULT);
}
function kokoroSetVoice(v) { try { localStorage.setItem('nexus.kokoroVoice', v); } catch {} }
/* Incrémenté à chaque déchargement de la voix : une synthèse ou un chargement en cours le voit et ne remet rien en service. */
let KOKORO_EPOCH = 0;
PACKS.push(
  /* Modèle seul : les voix sont des fichiers à part (kvPack). */
  {id: KOKORO_ID, name: 'Kokoro 82M · voix anglaises', kind: 'TTS', lang: 'EN', verified: false, repo: HF + KOKORO_REPO,
   note: 'fichiers d\'après kokoro-js 1.2.1 ; non vérifiés sur le dépôt ; non testé avec de vrais poids',
   urls: ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'].map(n => [n, HF + KOKORO_REPO + '/resolve/main/' + n])},
  ...KOKORO_CATALOG.flatMap(g => g.voices.map(v => kvPack(v, g.lang))),
  ...kokoroCustomList().map(c => kvPack(c.id, c.lang, true)),
);
/* Phonèmes français : fichiers d'eSpeak-NG 0.3.5 (paquet npm @echogarden/espeak-ng-emscripten, GPL-3.0), téléchargés avec la voix
   française dans le stockage local, comme les autres fichiers de NEXUS. Rien n'est hébergé dans le dépôt. */
const ESPEAK_NPM = 'https://cdn.jsdelivr.net/npm/@echogarden/espeak-ng-emscripten@0.3.5/';
{
  const ff = kvPackOf('ff_siwis');
  if (ff) ff.urls.push(['espeak-ng.js', ESPEAK_NPM + 'espeak-ng.js'], ['espeak-ng.data', ESPEAK_NPM + 'espeak-ng.data']);
  if (ff) ff.note = 'voix française officielle · phonèmes eSpeak-NG téléchargés avec elle · non testée avec de vrais poids dans NEXUS';
}

const SPEC = {stt: {phase: 'idle'}, tts: {phase: 'idle'}, vis: {phase: 'idle'}};
let sttRec = null, sttChunks = [];

/* Worker générique : une seule tâche par worker (ASR, TTS ou Florence-2). Source sérialisée comme l'encodeur. */
function nexusSpecWorker() {
  const send = (type, data = {}, tr = []) => postMessage({type, ...data}, tr);
  let lib = null, pipe = null, proc = null, task = null;
  self.onmessage = async ({data: d}) => {
    try {
      if (d.type === 'load') {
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
        task = d.task; const repoId = d.repo.replace('https://huggingface.co/', '');
        if (task === 'florence') {
          /* 4.111 : CPU (wasm) ou GPU (webgpu), choisi dans « Configuration du LLM ». Pas de repli silencieux : une erreur remonte. */
          const dev = d.device === 'webgpu' ? 'webgpu' : 'wasm';
          send('log', {text: 'Florence-2 : début du chargement · backend ' + dev + ' · WebGPU dans le worker : ' + (navigator.gpu ? 'oui' : 'non')});
          pipe = await lib.Florence2ForConditionalGeneration.from_pretrained(repoId, {dtype: 'fp32', device: dev});
          send('log', {text: 'Florence-2 : modèle créé (poids lus)'});
          proc = await lib.AutoProcessor.from_pretrained(repoId);
          send('log', {text: 'Florence-2 : processeur prêt'});
        } else {
          pipe = await lib.pipeline(task, repoId, {dtype: 'fp32', device: d.device === 'webgpu' ? 'webgpu' : 'wasm'});
        }
        send('ready', {task});
      } else if (d.type === 'run') {
        const t0 = performance.now(); let text = null, audio = null, sr = null;
        if (task === 'automatic-speech-recognition') {
          const out = await pipe(d.audio, {language: 'french', task: 'transcribe'}); text = out.text;
        } else if (task === 'text-to-speech') {
          const out = await pipe(d.text); audio = Float32Array.from(out.audio); sr = out.sampling_rate;
        } else if (task === 'florence') {
          /* 4.111 : étapes écrites dans le journal (localStorage) pour localiser une chute de la page sur téléphone. */
          const img = await lib.RawImage.fromBlob(d.blob), P = '<MORE_DETAILED_CAPTION>';
          send('log', {text: 'Florence-2 : image lue (' + img.width + '×' + img.height + ')'});
          const inputs = await proc(img, proc.construct_prompts(P));
          send('log', {text: 'Florence-2 : entrées préparées, première génération lancée'});
          const ids = await pipe.generate({...inputs, max_new_tokens: 128});
          send('log', {text: 'Florence-2 : génération terminée en ' + Math.round((performance.now() - t0) / 1000) + ' s'});
          const gen = proc.batch_decode(ids, {skip_special_tokens: false})[0];
          text = proc.post_process_generation(gen, P, img.size)[P];
        } else throw Error('tâche inconnue : ' + task);
        const ms = performance.now() - t0;
        if (audio) send('result', {audio, sr, ms}, [audio.buffer]);
        else send('result', {text, ms});
      }
    } catch (e) { send('error', {text: String((e && e.message) || e)}); }
  };
}

function specState(mid) {
  if (MOD_CHOICE[mid] === '') return {code: 'aucun', text: 'aucun modèle choisi'};
  const cfg = SPEC_TASK[mid], p = slotPack(mid) || packById(cfg.pack), st = SPEC[mid];
  if (!p || !runtimeReady() || !isComplete(p)) return {code: 'absent', text: (p ? p.name : '') + ' · non téléchargé'};
  if (st.phase === 'loading') return {code: 'chargement', text: p.name + ' · chargement en cours'};
  if (st.phase === 'error') return {code: 'erreur', text: 'erreur : ' + (st.err || '')};
  if (st.phase === 'busy') return {code: 'calcul', text: p.name + ' · calcul en cours'};
  if (st.phase === 'ready') return {code: 'en mémoire', text: p.name + ' · ' + (st.device === 'webgpu' ? 'WebGPU' : 'WASM') + (st.ms ? ' · dernier calcul ' + Math.round(st.ms) + ' ms' : '')};
  return st.unl ? {code: 'déchargé', text: p.name + ' · déchargé, fichiers gardés'} : {code: 'stocké', text: p.name + ' · téléchargé, non chargé'};
}
const SPEC_NAME = {stt: 'Whisper', tts: 'MMS-TTS', vis: 'Florence-2'};
function modLoadedList() {
  const out = [];
  /* 4.66 : le LLM de texte manquait dans le récapitulatif, alors que le mode Image l'utilise pour répondre. */
  if (S.loaded && (S.phase === 'ready' || S.phase === 'running' || S.phase === 'stopping')) out.push('LLM · ' + (packById(S.loaded)?.name || S.loaded));
  if (E && E.loaded && (E.phase === 'ready' || E.phase === 'busy')) out.push('encodeur');
  for (const k of Object.keys(SPEC_TASK)) if (SPEC[k].w) out.push(SPEC_NAME[k]);
  if (IMG.w && (IMG.phase === 'ready' || IMG.phase === 'busy')) out.push('Janus-Pro-1B');
  return out;
}

/* 4.56 : liste structurée des modèles chargés, avec leur backend réel (pour la cellule RAM). */
function specLoadedList() {
  /* bytes : taille réelle des fichiers stockés (File.size), « téléchargée (mesurée) ». Mémoire chargée : non mesurée. */
  const out = [];
  if (E && E.loaded && (E.phase === 'ready' || E.phase === 'busy')) out.push({name: 'encodeur', backend: 'WASM · CPU', bytes: packBytes(packById(encActive)) || 0});
  for (const k of Object.keys(SPEC_TASK)) if (SPEC[k].w) { const p = slotPack(k) || packById(SPEC_TASK[k].pack); out.push({key: k, name: SPEC_NAME[k], backend: SPEC[k].device === 'webgpu' ? 'WebGPU · GPU' : 'WASM · CPU', bytes: packBytes(p) || 0, delta: SPEC[k].wasmDelta ?? null, wasm: SPEC[k].wasm ?? null, est: specWeightEst(p)}); }
  if (IMG.w && (IMG.phase === 'ready' || IMG.phase === 'busy')) out.push({name: 'Janus-Pro-1B', backend: 'WebGPU · GPU', bytes: 0});
  return out;
}
/* 4.57 : poids en RAM estimés. Le worker charge en dtype fp32 les fichiers .onnx fp32 du pack (onnx/model.onnx, etc.) :
   4 octets par paramètre dans le fichier comme en mémoire, donc poids en RAM ≈ taille des .onnx (File.size).
   Ne compte ni activations, ni buffers du runtime, ni copie temporaire du modèle pendant la création de la session. */
function specWeightEst(p) {
  if (!p) return null;
  let n = 0; for (const [f] of p.urls) if (/\.onnx(_data)?$/.test(f)) n += fileOf(p, f)?.size || 0;
  return n || null;
}
/* Valeur principale de la mémoire chargée : delta mesuré si le worker l'a relevé, sinon estimation, sinon « non mesurée ». */
const specMemText = x => x.delta != null ? 'mémoire WASM ajoutée au chargement ' + bytes(x.delta) + ' (mesurée, delta : peut inclure d\'autres allocations)' + (x.est ? ' · taille des poids ≈ ' + bytes(x.est) + ' (estimée)' : '')
  : x.est ? 'taille des poids ≈ ' + bytes(x.est) + ' (estimée à partir des fichiers ONNX) · mémoire chargée non mesurée' : 'mémoire chargée non mesurée';
const specSizeText = x => (x.bytes ? 'téléchargée ' + bytes(x.bytes) + ' (mesurée)' : 'taille non disponible') + ' · ' + specMemText(x);
/* 4.55 : modèles spécialisés en mémoire, avec leur backend réel (WASM = CPU, WebGPU = GPU). */
function specRamNote() {
  const parts = [];
  if (E && E.loaded && (E.phase === 'ready' || E.phase === 'busy')) parts.push('encodeur (WASM, CPU)');
  for (const k of Object.keys(SPEC_TASK)) if (SPEC[k].w) parts.push(SPEC_NAME[k] + (SPEC[k].device === 'webgpu' ? ' (WebGPU, GPU)' : ' (WASM, CPU)'));
  if (IMG.w && (IMG.phase === 'ready' || IMG.phase === 'busy')) parts.push('Janus-Pro-1B (WebGPU, GPU)');
  return parts.length ? ' · modèles spécialisés en mémoire : ' + parts.join(', ') : '';
}
/* Une modalité dans la boîte ENTRÉE ou SORTIE : grisée tant que le pack ou le runtime manque, sinon chargeable ou active. */
function specItem(mid) {
  if (mid === 'img') return imgItem();   // phase 6 : grisée sans WebGPU (38-sortie-image.js)
  const cfg = SPEC_TASK[mid], p = slotPack(mid) || packById(cfg.pack), st = SPEC[mid];
  const off = t => '<span class="mod in" title="' + esc(t) + '">○ ' + cfg.ic + ' ' + cfg.lab + '</span>';
  if (!runtimeReady()) return off('Runtime Transformers.js absent : à télécharger (page Téléchargement)');
  if (MOD_CHOICE[mid] === '') return off('Aucun modèle choisi (Modèles et moteurs)');
  if (!isComplete(p)) return off('Non téléchargé : ' + p.name + ' (page Téléchargement)');
  if (st.phase === 'loading') return '<span class="mod in">… ' + cfg.ic + ' ' + cfg.lab + ' (chargement)</span>';
  if (st.phase === 'busy') return '<span class="mod on">● ' + cfg.ic + ' ' + cfg.lab + ' (calcul)</span>';
  if (st.phase === 'ready') {
    const act = mid === 'stt' ? '<button type="button" class="mod on" data-act="stt-mic">🎙 Micro</button><button type="button" class="mod on" data-act="stt-file">Fichier audio</button>'
      : mid === 'vis' ? '<button type="button" class="mod ' + (IN.mode === 'image' ? 'on' : 'in') + '" data-inmode="image">🖼 Image</button><button type="button" class="mod on" data-act="vis-file">Choisir une image</button>'
      : '<button type="button" class="mod on" data-act="tts-read">▷ Lire la réponse</button>';
    return act + '<button type="button" class="mod in" data-act="' + mid + '-unload" title="Libérer la mémoire de ce modèle">décharger</button>';
  }
  const why = st.phase === 'error' ? ' · erreur : ' + st.err : '';
  return '<button type="button" class="mod in" data-act="' + mid + '-load" title="Charger ce modèle en mémoire (à la demande)">○ ' + cfg.ic + ' ' + cfg.lab + ' · charger' + esc(why) + '</button>';
}

function specInfo(text, cls = '') {
  const host = document.getElementById('inMods'); if (!host) return;
  let info = document.getElementById('modInfo');
  if (!info) { info = document.createElement('div'); info.id = 'modInfo'; host.after(info); }
  info.textContent = text; info.className = cls;
}

/* 4.84 : chaque chargement passe par la file (40-chargement-visuel.js), un seul à la fois. */
function specLoad(mid) {
  if (mid === 'img') return imgLoad();   // phase 6 : Janus-Pro-1B (38-sortie-image.js)
  const st0 = SPEC[mid];
  if (!st0 || st0.w || LV_GATE.queue.some(q => q.kind === mid)) return;
  const p0 = slotPack(mid);
  lvGateOpen(mid, p0 ? p0.name : (SPEC_NAME[mid] || mid), () => specLoadNow(mid));
}
function specLoadNow(mid) {
  /* 4.92 : comme la 4.40, un seul modèle par type en mémoire : celui qui est chargé est libéré avant. */
  for (const k of Object.keys(SPEC_TASK)) if (k !== mid && SPEC[k] && SPEC[k].w) { specUnload(k); log('Modèle ' + k + ' libéré avant le chargement de ' + mid); }
  const cfg = SPEC_TASK[mid], p = slotPack(mid), st = SPEC[mid];
  if (st.pack && st.pack !== (p && p.id)) specUnload(mid);   // changer de voix libère l'ancienne (MMS-TTS ↔ Kokoro), worker ou pas
  if (st.w) return;
  if (!p || !runtimeReady()) return specInfo('Modèle non disponible : ' + (p ? p.name : mid) + ' (téléchargement incomplet).', 'err');
  if (mid === 'tts' && p.id === KOKORO_ID) return kokoroLoadNow(p);
  st.phase = 'loading'; st.err = ''; st.pack = p.id; st.device = specDeviceOf(mid); st.unl = false; renderAll(); lvSpecShow(mid, p);
  st.url = URL.createObjectURL(new Blob(['(' + nexusSpecWorker.toString() + ')()'], {type: 'text/javascript'}));
  const w = new Worker(st.url); st.w = w;
  w.onmessage = ({data: d}) => {
    if (st.w !== w) return;
    loadVizEvent(d, mid);   // 4.75 : même panneau et même métrique que le texte
    if (d.type === 'log') { if (!lvJob(mid)) log(d.text); return; }
    if (d.wasm > 0) st.wasm = d.wasm;   // 4.57 : capacité WASM actuelle du worker (relevée au « ready » et à chaque résultat)
    if (d.type === 'ready') { lvSpecHide(mid, true); st.phase = 'ready'; st.wasmLoad = d.wasm > 0 ? d.wasm : null; st.wasmDelta = d.wasm > 0 ? d.wasm - (d.wasmBefore || 0) : null; if (mid === 'vis' && typeof mediaSyncVis === 'function') mediaSyncVis(); log('Modèle ' + mid + ' prêt (' + p.name + ')' + (st.wasmDelta != null ? ' · mémoire WASM du worker ' + bytes(st.wasmDelta) : '')); renderAll(); return; }
    if (d.type !== 'result' && d.type !== 'error') return;
    const pen = st.pending; st.pending = null;
    if (d.type === 'error') { if (pen) { st.phase = 'ready'; pen.rej(Error(d.text)); renderAll(); } else specFail(mid, d.text); return; }
    /* 4.102 : seul un résultat de calcul change la phase. Avant, tout message (progression, journal, lecture) passait ici et remettait « prêt » pendant le chargement ou après un déchargement. */
    if (d.type !== 'result' || st.w !== w) return;
    st.phase = 'ready'; st.ms = d.ms; if (pen) pen.res(d);
    if (st.releaseAfter) { st.releaseAfter = false; if (mid === 'tts' && OUT.mode !== 'son') { specUnload('tts'); log('MMS-TTS déchargé après la synthèse (sortie Son quittée)'); return; } }
    renderAll();
  };
  w.onerror = e => specFail(mid, (e.message || 'erreur du worker'));
  const files = [...p.urls.map(([n]) => [basename(n), fileOf(p, n)]), ...RUNTIME.map(n => [n, rootFiles.get(n)])];
  w.postMessage({type: 'load', task: cfg.task, repo: p.repo, files, device: st.device});
}
/* 4.111 · backend par modèle (Whisper, MMS-TTS, Florence-2) : CPU (WASM) par défaut, GPU (WebGPU) si choisi et disponible.
   Choix mémorisé dans ce navigateur, appliqué au prochain chargement. */
function specDevPref(mid) { try { return localStorage.getItem('nexus.specDev.' + mid) === 'gpu' ? 'gpu' : 'cpu'; } catch { return 'cpu'; } }
function specDeviceOf(mid) { return specDevPref(mid) === 'gpu' && navigator.gpu ? 'webgpu' : 'wasm'; }
function specSetDev(mid, v) { try { localStorage.setItem('nexus.specDev.' + mid, v === 'gpu' ? 'gpu' : 'cpu'); } catch {} }
function specFail(mid, text) {
  const st = SPEC[mid];
  if (st.w) st.w.terminate(); st.w = null; if (st.url) URL.revokeObjectURL(st.url); st.url = null; st.wasm = st.wasmLoad = st.wasmDelta = null;
  lvSpecHide(mid, false); st.phase = 'error'; st.err = String(text).split('\n')[0]; log('Modèle ' + mid + ' : ' + st.err); specInfo(st.err, 'err'); renderAll();
}
function specUnload(mid) {
  if (mid === 'img') return imgUnload();
  const st = SPEC[mid]; if (!st) return;
  if (mid === 'tts') kokoroRelease();   // Kokoro vit dans la page, pas dans un worker : libéré ici
  if (st.pending) { st.pending.rej(Error('modèle déchargé')); st.pending = null; }
  if (st.w) st.w.terminate(); if (st.url) URL.revokeObjectURL(st.url);
  st.w = null; st.url = null; st.pending = null; st.phase = 'idle'; st.ms = null; st.unl = true; st.pack = null; st.wasm = st.wasmLoad = st.wasmDelta = null; if (mid === 'vis' && typeof mediaSyncVis === 'function') mediaSyncVis(); renderAll();
}
/* Envoie une requête au worker du modèle et attend son résultat. */
function specRun(mid, msg, tr) {
  const st = SPEC[mid];
  if (mid === 'tts' && st.pack === KOKORO_ID) return kokoroRun(msg);
  if (!st.w || st.phase !== 'ready') return Promise.reject(Error('modèle non chargé'));
  st.phase = 'busy'; renderAll();
  return new Promise((res, rej) => { st.pending = {res, rej}; st.w.postMessage({type: 'run', ...msg}, tr || []); });
}

/* Décodage audio → 16 kHz mono (format attendu par Whisper). Décodage navigateur, sans réseau. */
async function specDecode(blob) {
  const ctx = new AudioContext({sampleRate: 16000});
  try { const buf = await ctx.decodeAudioData(await blob.arrayBuffer()); return {data: new Float32Array(buf.getChannelData(0)), dur: buf.duration}; }
  finally { ctx.close(); }
}
/* 4.61 : le son choisi s'affiche dans la boîte ENTRÉE (lecteur, durée, état) et, une fois transcrit, part au LLM (41-entree-media.js). */
async function sttFromBlob(blob, name = 'enregistrement') {
  if (!SPEC.stt.w) return specInfo('Chargez d\'abord Whisper (bouton « charger » de la rangée ENTRÉE).', 'err');
  if (IN.mode === 'image') entreeSetMode('texte');
  mediaStart('son', blob, name);
  MEDIA.busy = true; renderAll();
  specInfo('Transcription de « ' + name + ' » en cours…');
  try {
    const {data, dur} = await specDecode(blob);
    mediaSet('calcul', 'transcription en cours (Whisper, ' + dur.toFixed(1) + ' s d\'audio)…');
    const d = await specRun('stt', {audio: data}, [data.buffer]);
    const ta = document.getElementById('prompt'), t = (d.text || '').trim(); var t0ok = !!t, t0text = t;
    if (IN.mode === 'son') $('mediaTextPanel').textContent = t;
    else ta.value = ta.value.trim() ? ta.value.trim() + ' ' + t : t;
    fly(t.split(/\s+/).filter(Boolean).length + ' mots · son → texte', 'inMedia', IN.mode === 'son' ? 'mediaTextPanel' : 'prompt', 'io', 700);   // 4.51 : chemin réel, compté sur le texte transcrit
    specInfo('Transcrit : ' + dur.toFixed(1) + ' s d\'audio, ' + Math.round(d.ms) + ' ms de calcul.');
    if (t) mediaReady('transcrit · ' + Math.round(d.ms) + ' ms');
    else mediaSet('erreur', 'transcription vide : rien à envoyer');
  } catch (e) { specInfo('Transcription impossible : ' + e.message, 'err'); mediaSet('erreur', 'transcription impossible : ' + e.message); }
  MEDIA.busy = false; renderAll();
  /* 4.104 : son entrée + voix sortie = conversation. Un modèle à la fois : Whisper, puis SmolLM2, puis MMS-TTS. */
  if (t0ok && OUT.mode === 'son') convoTurn(t0text);
}

/* 4.104 : résolu par onDone (04-worker-inference.js) quand la réponse du LLM est terminée. */
var CONVO = {done: null};
function waitFor(cond, ms) {
  return new Promise(res => { const t0 = Date.now(); const id = setInterval(() => { if (cond()) { clearInterval(id); res(true); } else if (Date.now() - t0 > ms) { clearInterval(id); res(false); } }, 250); });
}
async function convoTurn(text) {
  specUnload('stt');
  log('Conversation : Whisper déchargé avant le LLM');
  if (S.phase !== 'ready') {
    const lp = TXT_NONE ? null : packById(activeId);
    if (!lp || lp.kind !== 'LLM' || missingFor(lp).length) return specInfo('Conversation : choisis un LLM texte dans Modèles et moteurs (SmolLM2) et télécharge-le.', 'err');
    loadModel();
    const ok = await waitFor(() => S.phase === 'ready', 900000);
    if (!ok) return specInfo('Conversation : SmolLM2 n\'est pas chargé (choisis-le dans Modèles et moteurs, puis charge-le).', 'err');
  }
  const answered = new Promise(res => { CONVO.done = res; });
  const started = await startRun({text});
  if (!started) { CONVO.done = null; return specInfo('Conversation : la réponse n\'a pas démarré.', 'err'); }
  const okRun = await answered;
  if (!okRun) return specInfo('Conversation : réponse interrompue, pas de voix.', 'err');
  unloadModel();
  log('Conversation : SmolLM2 déchargé avant MMS-TTS');
  specLoad('tts');
  if (!await waitFor(() => SPEC.tts.phase === 'ready', 900000)) return specInfo('Conversation : MMS-TTS n\'a pas pu se charger.', 'err');
  ttsReadLast();
}
async function sttMicToggle() {
  if (sttRec) { sttRec.stop(); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({audio: true}); }
  catch (e) { return specInfo('Micro refusé ou indisponible : ' + e.message, 'err'); }
  sttChunks = []; const mr = new MediaRecorder(stream); sttRec = mr;
  mr.ondataavailable = e => { if (e.data.size) sttChunks.push(e.data); };
  mr.onstop = () => {
    stream.getTracks().forEach(t => t.stop());
    const blob = new Blob(sttChunks, {type: mr.mimeType}); sttRec = null; renderAll();
    sttFromBlob(blob, 'micro');
  };
  mr.start(); specInfo('Enregistrement… cliquez de nouveau sur « Micro » pour arrêter.'); renderAll();
}

/* 4.62 : image choisie = aperçu, nom et dimensions dans la boîte ENTRÉE (mode Image), ▶ Générer actif.
   La description (Florence-2, anglais) est calculée au clic sur ▶ Générer (41-entree-media.js, imageGenerate). */
async function visFromFile(file) {
  /* 4.96 : image choisie avant Florence-2 : elle attend, Florence-2 se charge (plus de refus). */
  /* 4.98 : choisir une image ne charge plus de modèle. L'image s'affiche ; Florence-2 se charge seulement sur action. */
  entreeSetMode('image');
  mediaStart('image', file, file.name);
  const ok = SPEC.vis.w && SPEC.vis.phase === 'ready';
  mediaSyncVis();
  specInfo(ok ? 'Image prête à décrire.' : 'Chargez Florence-2 dans Modèles et moteurs.', ok ? 'ok' : '');
  renderAll();
}

/* Lecture de la dernière réponse : MMS-TTS français, lecteur audio sous la sortie. */
function wavBlob(f32, sr) {
  const n = f32.length, b = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, sr, true); b.setUint32(28, sr * 2, true);
  b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, f32[i])); b.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([b], {type: 'audio/wav'});
}
async function ttsReadLast(input = R?.text || '') {
  const txt = input.trim();
  if (!txt) return;
  const pl = $('ttsPlayer');
  ttsClearPlayer();
  $('audioInfo').textContent = 'Synthèse de la voix…';
  try {
    const d = await specRun('tts', {text: txt.slice(0, 1000)}, []);
    if (OUT.mode !== 'son') return;
    $('audioInfo').textContent = txt.length > 1000 ? 'Lecture des 1 000 premiers caractères.' : 'Voix de synthèse';
    const au = document.createElement('audio'); au.controls = true; au.src = URL.createObjectURL(wavBlob(d.audio, d.sr));
    au.autoplay = true; au.play().catch(() => specInfo('Lecture automatique bloquée par le navigateur : utiliser ▷ du lecteur.', ''));   // 4.55 : lecture dès que le son est prêt
    const small = document.createElement('small'); small.textContent = ' ' + (d.audio.length / d.sr).toFixed(1) + ' s d\'audio · ' + Math.round(d.ms) + ' ms de calcul';
    pl.append(au, small);
  } catch (e) { $('audioInfo').textContent = 'Lecture impossible · ' + e.message; }
  renderAll();
}

/* 4.55 : après une génération complète, la voix démarre seulement si le modèle est chargé. */
/* 4.60 : seulement quand la sortie choisie est Son (avant, la voix était aussi calculée en sortie Texte). */
function ttsAuto() { if (OUT.mode === 'son' && SPEC.tts && SPEC.tts.phase === 'ready') ttsReadLast(); }
function ttsClearPlayer() {
  const pl = $('ttsPlayer'), au = pl.querySelector('audio');
  if (au) { au.pause(); URL.revokeObjectURL(au.src); }
  pl.replaceChildren();
}

/* Délégation d'événements : les boutons sont recréés à chaque rendu. */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a.endsWith('-load')) specLoad(a.split('-')[0]);
  else if (a.endsWith('-unload')) specUnload(a.split('-')[0]);
  else if (a === 'stt-mic') sttMicToggle();
  else if (a === 'stt-file') document.getElementById('sttFile').click();
  else if (a === 'vis-file') document.getElementById('visFile').click();
  else if (a === 'tts-read') ttsReadLast();
});
(function specInitInputs() {
  const mk = (id, accept, fn) => { const i = document.createElement('input'); i.type = 'file'; i.id = id; i.accept = accept; i.hidden = true; i.onchange = () => { const f = i.files[0]; i.value = ''; if (f) fn(f); }; document.body.appendChild(i); };
  mk('sttFile', 'audio/*', f => sttFromBlob(f, f.name));
  mk('visFile', 'image/*', f => visFromFile(f));
})();

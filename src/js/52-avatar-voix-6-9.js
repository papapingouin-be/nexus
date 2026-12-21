/* =====================================================================
   NEXUS 6.13 · onglet Avatar : lecture des réponses et bouche.
   L'Avatar n'a pas sa propre configuration : il utilise le moteur TTS choisi dans Modèles et moteurs › Texte → parole.
   - MMS-TTS français (pack mmsfra) : worker, comme « Lire la réponse ».
   - Kokoro 82M (pack kokoro82, voix anglaises) : kokoro-js dans la page ; les fichiers du pack sont placés dans le cache
     du navigateur sous les URL que lit kokoro-js, puis le modèle est chargé sans réseau pour les poids.
     Le module kokoro-js lui-même vient de jsDelivr au premier chargement. Le français reste sur MMS-TTS.
   La bouche suit l'amplitude du son (approximatif, pas de phonèmes). Si la voix échoue, le texte reste dans le chat.
   Pas d'ElevenLabs, pas de clonage de voix, pas de Supertonic.
   ===================================================================== */
/* AVV est déclaré dans 44-modeles-moteurs.js ; KOKORO_* dans 37-modeles-specialises.js (lus au chargement). */
const AVV_LIB = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm';
const AVV_TEST = {kokoro: 'Hello. This is a test of the NEXUS avatar voice.', mms: 'Bonjour. Ceci est un test de la voix de l’avatar NEXUS.'};
function avvStatus(text, cls = '') { const s = $('avVoiceStatus'); if (s) { s.textContent = text; s.className = 'av-status ' + cls; } }
function avvMouth(a) {
  if (typeof avgSetMorph !== 'function' || !AVG.loaded) return;
  avgSetMorph('jawOpen', Math.min(1, a * 1.2));
  avgSetMorph('vowel_AA', Math.min(1, a * 0.6));
}
/* Moteur réel = pack TTS choisi dans Modèles et moteurs (slotPack). null si aucun pack TTS n'est téléchargé. */
function avvEngine() { const p = slotPack('tts'); return p ? (p.id === KOKORO_ID ? 'kokoro' : 'mms') : null; }
/* Attente du pack TTS choisi : même chemin que « Lire la réponse » (specLoad, file de chargement, états du gestionnaire). */
async function avvEnsure() {
  const p = slotPack('tts');
  if (!p) throw Error('aucune voix téléchargée (Modèles et moteurs › Texte → parole)');
  if (p.id === KOKORO_ID && !kokoroInstalled().length) throw Error('aucune voix Kokoro installée (Téléchargement › Voix Kokoro)');
  const st = SPEC.tts;
  if (st.phase === 'ready' && st.pack === p.id) return;
  if (st.phase !== 'idle') specUnload('tts');   // autre voix chargée, ou erreur à effacer avant un nouvel essai
  specLoad('tts');
  const ok = await waitFor(() => SPEC.tts.phase === 'ready' || SPEC.tts.phase === 'error', 900000);
  if (!ok || SPEC.tts.phase !== 'ready') throw Error(SPEC.tts.err || 'la voix n’a pas pu se charger');
}
/* Texte long : découpé en morceaux de phrases (au plus ~200 caractères), synthétisé un par un.
   Entre deux morceaux, la boucle d'événements respire : la page ne reste plus figée (popup « attendre » de Chrome). */
function avvChunks(text, max = 200) {
  const sents = (String(text).replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]*/g) || []).map(x => x.trim()).filter(Boolean);
  const out = [];
  for (let sent of sents) {
    while (sent.length > max) {
      let cut = sent.lastIndexOf(' ', max); if (cut < 1) cut = max;
      out.push(sent.slice(0, cut).trim()); sent = sent.slice(cut).trim();
    }
    const last = out[out.length - 1];
    if (last && last.length + sent.length + 1 <= max) out[out.length - 1] = last + ' ' + sent;
    else if (sent) out.push(sent);
  }
  return out;
}
/* Renvoie {data: Float32Array, sr} : la voix du pack choisi. Arrêt (avvStop) entre deux morceaux : la synthèse s'interrompt. */
async function avvSynth(text, seq = AVV.seq) {
  await avvEnsure();
  const eng = avvEngine(), parts = avvChunks(text), outs = [], pause = [];
  let sr = 0;
  for (let i = 0; i < parts.length; i++) {
    if (seq !== AVV.seq) throw Error('arrêt demandé');
    avvStatus('Synthèse ' + (i + 1) + ' / ' + parts.length + ' (' + (eng === 'kokoro' ? 'Kokoro 82M' : 'MMS-TTS français') + ')…');
    const d = await specRun('tts', {text: parts[i]}, []);
    sr = d.sr; outs.push(d.audio);
    await new Promise(r => setTimeout(r, 0));   // pause de la boucle d'événements entre deux morceaux
  }
  if (!outs.length) throw Error('texte vide');
  const gap = new Float32Array(Math.round(sr * 0.15));   // 150 ms de silence entre morceaux
  const total = outs.reduce((n, o) => n + o.length, 0) + gap.length * (outs.length - 1);
  const data = new Float32Array(total);
  let off = 0; outs.forEach((o, i) => { data.set(o, off); off += o.length; if (i < outs.length - 1) off += gap.length; });
  return {data, sr};
}
function avvEnd() {
  AVV.playing = false;
  if (AVV.raf) cancelAnimationFrame(AVV.raf);
  AVV.raf = 0; AVV.src = null;
  avvMouth(0);
  const stop = $('avVoiceStop'); if (stop) stop.hidden = true;
}
function avvStop() {
  AVV.seq = (AVV.seq || 0) + 1;   // annule une synthèse en cours
  if (AVV.src) { try { AVV.src.onended = null; AVV.src.stop(); } catch {} }
  avvEnd();
  avvStatus('Lecture arrêtée.');
}
async function avvSpeak(text) {
  const clean = String(text || '').trim(); if (!clean) return;
  avvStop();
  const seq = AVV.seq;
  let out;
  try { out = await avvSynth(clean, seq); }
  catch (e) { if (seq === AVV.seq) avvStatus('Voix non disponible : ' + (e && e.message || e) + '. Le texte reste dans le chat.', 'err'); return; }
  if (seq !== AVV.seq) return;   // arrêt pendant la synthèse : pas de lecture
  const sr = out.sr, data = out.data;
  AVV.ctx = AVV.ctx || new (window.AudioContext || window.webkitAudioContext)();
  await AVV.ctx.resume();
  const buf = AVV.ctx.createBuffer(1, data.length, sr);
  buf.copyToChannel(data, 0);
  const src = AVV.ctx.createBufferSource();
  src.buffer = buf; src.connect(AVV.ctx.destination);
  // Enveloppe d'amplitude : une valeur toutes les 20 ms
  const frame = Math.max(1, Math.round(sr * 0.02)), env = [];
  for (let i = 0; i < data.length; i += frame) {
    let s = 0; const end = Math.min(i + frame, data.length);
    for (let j = i; j < end; j++) s += data[j] * data[j];
    env.push(Math.sqrt(s / Math.max(1, end - i)));
  }
  let peak = 1e-6; for (const v of env) if (v > peak) peak = v;
  const t0 = AVV.ctx.currentTime;
  AVV.playing = true; AVV.src = src;
  const stop = $('avVoiceStop'); if (stop) stop.hidden = false;
  src.onended = () => { if (AVV.src === src) { avvEnd(); avvStatus('Lecture terminée.', 'ok'); } };
  src.start();
  avvStatus('Lecture. Bouche : amplitude du son, approximative.');
  const tick = () => {
    if (!AVV.playing) return;
    const idx = Math.floor((AVV.ctx.currentTime - t0) * 50);
    avvMouth(idx >= 0 && idx < env.length ? env[idx] / peak : 0);
    AVV.raf = requestAnimationFrame(tick);
  };
  tick();
}

/* Bouton « Dire la phrase de test » et « Arrêter la voix » de la vue Avatar. */
(function avvBind() {
  const t = $('avVoiceTest'); if (!t) return;
  t.onclick = () => avvSpeak(AVV_TEST[avvEngine() || 'mms']);
  $('avVoiceStop').onclick = () => avvStop();
})();
/* Choix de la voix Kokoro : sélecteur placé dans Téléchargement › Voix Kokoro. Seules les voix installées sont proposées. */
function kokoroVoiceHtml() {
  const cur = kokoroVoice(), inst = PACKS.filter(p => p.kind === 'Voix Kokoro' && isComplete(p));
  if (!inst.length) return '<div class="mm-voice"><span class="mini">Aucune voix Kokoro installée : Téléchargement › Voix Kokoro.</span></div>';
  const langs = [...new Set(inst.map(p => p.lang))];
  return '<div class="mm-voice"><label>Voix Kokoro <select id="mmKokoroVoice">'
    + langs.map(l => '<optgroup label="' + esc(l) + '">' + inst.filter(p => p.lang === l).map(p => '<option value="' + esc(p.name) + '"' + (p.name === cur ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</optgroup>').join('')
    + '</select></label></div>';
}
document.addEventListener('change', e => { if (e.target && e.target.id === 'mmKokoroVoice') kokoroSetVoice(e.target.value); });

/* Copie les fichiers du pack dans le cache du navigateur, aux URL que lit kokoro-js (transformers.js : « transformers-cache » ;
   voix : « kokoro-voices »). Aucun réseau pour les poids une fois cette copie faite. */
async function kokoroCacheFiles(p) {
  const main = await caches.open('transformers-cache'), voices = await caches.open('kokoro-voices');
  for (const [n] of p.urls) {
    const f = fileOf(p, n);
    if (!f) throw Error('fichier absent du pack : ' + n);
    const url = HF + KOKORO_REPO + '/resolve/main/' + n;
    const headers = {'Content-Type': n.endsWith('.json') ? 'application/json' : 'application/octet-stream', 'Content-Length': String(f.size)};
    await (n.startsWith('voices/') ? voices : main).put(url, new Response(f, {headers}));
  }
}
/* Fichier de voix dans le cache du navigateur, à l'URL que kokoro-js lit (« kokoro-voices »). Sans réseau une fois copié. */
async function kokoroCacheVoice(vp) {
  const f = fileOf(vp, vp.urls[0][0]);
  if (!f) throw Error('fichier de voix absent : ' + vp.name);
  const c = await caches.open('kokoro-voices');
  await c.put(vp.urls[0][1], new Response(f, {headers: {'Content-Type': 'application/octet-stream', 'Content-Length': String(f.size)}}));
}
/* Libère Kokoro : la référence, puis les sessions ONNX du modèle. Les fichiers du pack restent. */
function kokoroRelease() {
  KOKORO_EPOCH++;
  const m = AVV.tts; AVV.tts = null;
  if (m) kokoroDispose(m);
}
function kokoroDispose(m) {
  const inner = m && m.model;
  if (inner && typeof inner.dispose === 'function') Promise.resolve().then(() => inner.dispose()).catch(() => {});
}
async function kokoroLoadNow(p) {
  const st = SPEC.tts;
  if (st.phase === 'ready' && st.pack === p.id) return;
  if (st.w) specUnload('tts');   // MMS-TTS (worker) remplacé par Kokoro
  const epoch = KOKORO_EPOCH;
  st.phase = 'loading'; st.err = ''; st.pack = p.id; st.device = 'wasm'; st.unl = false; renderAll(); lvSpecShow('tts', p);
  try {
    await kokoroCacheFiles(p);
    AVV.lib = AVV.lib || await import(AVV_LIB);
    const model = await AVV.lib.KokoroTTS.from_pretrained(KOKORO_REPO, {dtype: 'q8', device: 'wasm'});
    if (epoch !== KOKORO_EPOCH) { kokoroDispose(model); lvSpecHide('tts', false); return; }   // déchargé pendant le chargement : la file se libère
    const vp = kvPackOf(kokoroVoice()); if (vp && isComplete(vp)) await kokoroCacheVoice(vp);
    if (epoch !== KOKORO_EPOCH) { kokoroDispose(model); lvSpecHide('tts', false); return; }
    AVV.tts = model; st.phase = 'ready'; lvSpecHide('tts', true); log('Modèle tts prêt (' + p.name + ')');
  } catch (e) {
    if (epoch !== KOKORO_EPOCH) { lvSpecHide('tts', false); return; }
    AVV.tts = null; st.phase = 'error'; st.err = String((e && e.message) || e).split('\n')[0];
    lvSpecHide('tts', false); log('Modèle tts : ' + st.err); specInfo(st.err, 'err');
  }
  renderAll();
}
/* Phonèmes français : eSpeak-NG lu depuis le stockage local (fichiers de la voix ff_siwis, téléchargés avec elle).
   Lecture de la chaîne UTF-8 dans la mémoire WASM, puis libération du pointeur ; « _ » retirés. */
let ESPEAK = null;
async function frenchPhonemes(text) {
  if (!ESPEAK) {
    const p = kvPackOf('ff_siwis');
    const js = p && fileOf(p, 'espeak-ng.js'), data = p && fileOf(p, 'espeak-ng.data');
    if (!js || !data) throw Error('eSpeak-NG absent : télécharger la voix française ff_siwis (Téléchargement › Voix Kokoro)');
    const jsUrl = URL.createObjectURL(new Blob([await js.text()], {type: 'text/javascript'}));
    const bytes = await data.arrayBuffer();   /* fichier stocké lu en mémoire : pas de fetch d'URL blob (refusé depuis une page file://) */
    const M = await ((await import(jsUrl)).default)({getPreloadedPackage: () => bytes});
    const w = new M.eSpeakNGWorker();
    w.set_voice('French', 'fr-fr');
    ESPEAK = {M, w};
  }
  const {M, w} = ESPEAK;
  const p = w.text_to_phonemes(String(text), 1);
  let end = p.ptr; while (M.HEAPU8[end] !== 0) end++;
  const s = new TextDecoder('utf-8').decode(M.HEAPU8.subarray(p.ptr, end));
  M._free(p.ptr);
  return s.replace(/_/g, '');
}
/* Synthèse Kokoro avec la voix choisie : même forme de résultat que le worker MMS ({audio, sr, ms}). */
async function kokoroRun(msg) {
  const st = SPEC.tts, model = AVV.tts;
  if (!model || st.phase !== 'ready') throw Error('modèle non chargé');
  const vp = kvPackOf(kokoroVoice());
  if (!vp || !isComplete(vp)) throw Error('voix Kokoro absente');
  await kokoroCacheVoice(vp);
  const epoch = KOKORO_EPOCH;
  st.phase = 'busy'; renderAll();
  const t0 = performance.now();
  let a;
  try {
    if (vp.lang === 'Français') {
      /* Français : phonèmes eSpeak-NG → tokenizer Kokoro (déjà chargé) → generate_from_ids, comme generate() de kokoro-js. */
      const ph = await frenchPhonemes(msg.text || '');
      const {input_ids} = model.tokenizer(ph, {truncation: true});
      a = await model.generate_from_ids(input_ids, {voice: vp.name});
    } else a = await model.generate(String(msg.text || ''), {voice: vp.name});
  }
  catch (e) { if (epoch === KOKORO_EPOCH) { st.phase = 'ready'; renderAll(); } throw e; }
  if (epoch !== KOKORO_EPOCH) throw Error('synthèse interrompue (voix déchargée)');
  st.phase = 'ready'; st.ms = performance.now() - t0; renderAll();
  return {audio: a.audio, sr: a.sampling_rate, ms: st.ms};
}

/* ---------- Téléchargement › Voix Kokoro : voix officielles et voix personnelles ----------
   Chaque voix est un pack du gestionnaire commun : « Télécharger › » appelle downloadPack (même file, même états, même stockage). */
function kvMsg(text, cls = '') { const m = $('kvMsg'); if (m) { m.textContent = text; m.className = 'mini ' + cls; } }
function kvState(p) {
  const r = dl.rows.get(p.id + '/' + p.urls[0][0]);
  if (isComplete(p)) return '<span class="ok">téléchargée · ' + bytes(packBytes(p)) + '</span>';
  if (r && r.status === 'échec') return '<span class="bad">échec</span>';
  if (r && r.status !== 'OK') return '<span>en cours · ' + bytes(r.bytes) + '</span>';
  return '<span>absente</span>';
}
function renderKokoroVoices() {
  const box = $('kvList'); if (!box) return;
  box.innerHTML = KOKORO_CATALOG.map(g => '<h4 class="kv-lang">' + esc(g.lang) + '</h4><div class="kv-grid">' + g.voices.map(v => {
    const p = kvPackOf(v);
    return '<div class="kv-row"><b>' + esc(v) + '</b> ' + kvState(p) + (isComplete(p) ? '' : ' <button type="button" class="mm-go" data-kvdl="' + esc(v) + '"' + (dl.busy ? ' disabled' : '') + '>Télécharger ›</button>') + '</div>';
  }).join('') + '</div>').join('');
  box.innerHTML += kokoroVoiceHtml();
  box.querySelectorAll('[data-kvdl]').forEach(b => b.onclick = () => kokoroDownloadVoice(b.dataset.kvdl));
  renderKokoroCustom();
}
function kokoroDownloadVoice(v) {
  const p = kvPackOf(v); if (!p || dl.busy) return;
  selectedAcq = p.id; downloadPack();
}
function renderKokoroCustom() {
  const box = $('kvCustom'); if (!box || box.dataset.built) { renderKokoroCustomList(); return; }
  box.dataset.built = '1';
  box.innerHTML = '<h4 class="kv-lang">Voix personnelle</h4>'
    + '<p class="mini">Fichier de voix Kokoro (.bin, 510 × 256 float32, ' + KOKORO_VOICE_BYTES + ' octets). Import local : nom et langue demandés. Seules les voix anglaises sont utilisables.</p>'
    + '<div class="frow"><input id="kvName" placeholder="nom : a-z, 0-9, _" maxlength="30"> <select id="kvLang"><option>Anglais (États-Unis)</option><option>Anglais (Royaume-Uni)</option></select> <input type="file" id="kvFile" accept=".bin"> <button type="button" id="kvImport">Importer</button></div>'
    + '<p class="mini" id="kvMsg"></p><div id="kvCustomList"></div>';
  $('kvImport').onclick = () => kokoroImportVoice();
  renderKokoroCustomList();
}
function renderKokoroCustomList() {
  const box = $('kvCustomList'); if (!box) return;
  const list = kokoroCustomList();
  box.innerHTML = list.length ? list.map(c => '<div class="frow kv-row"><b>' + esc(c.id) + '</b> <span>' + esc(c.lang) + ' · ' + (isComplete(kvPackOf(c.id)) ? '<span class="ok">importée</span>' : '<span>absente (fichier non retrouvé)</span>') + '</span></div>').join('') : '';
}
async function kokoroImportVoice() {
  const name = ($('kvName').value || '').trim(), lang = $('kvLang').value, file = ($('kvFile').files || [])[0];
  if (!/^[a-z0-9_]{2,30}$/.test(name)) return kvMsg('Nom refusé : minuscules, chiffres et _ (2 à 30 caractères).', 'bad');
  if (kvPackOf(name)) return kvMsg('Ce nom existe déjà.', 'bad');
  if (!file) return kvMsg('Choisir un fichier .bin.', 'bad');
  if (file.size !== KOKORO_VOICE_BYTES) return kvMsg('Fichier refusé : ' + file.size + ' octets, ' + KOKORO_VOICE_BYTES + ' attendus pour une voix Kokoro.', 'bad');
  const p = kvPack(name, lang, true);
  PACKS.push(p);
  packFiles(p).set(name + '.bin', file);
  kokoroCustomSave([...kokoroCustomList(), {id: name, lang}]);
  if (dest) {
    try {
      const d = await dest.getDirectoryHandle(p.id, {create: true});
      const w = await (await d.getFileHandle(name + '.bin', {create: true})).createWritable();
      await w.write(file); await w.close();
      kvMsg('Voix « ' + name + ' » importée et enregistrée dans le dossier choisi.', 'ok');
    } catch (e) { kvMsg('Voix importée en mémoire seulement : écriture dans le dossier impossible (' + (e.message || e) + ').', 'bad'); }
  } else kvMsg('Voix importée en mémoire. Choisir un dossier (Stockage local) pour la garder après rechargement.', 'ok');
  renderAll();
}

/* ---------- Vue Avatar : tête personnalisée (GLB) et liste lisible des voix installées ---------- */
function renderAvVoices() {
  const box = $('avVoices'); if (!box) return;
  const inst = PACKS.filter(p => p.kind === 'Voix Kokoro' && isComplete(p));
  box.innerHTML = '<p class="mini"><b>Voix installées</b> · lecture seule, le choix se fait dans Modèles et moteurs › Texte → parole</p>'
    + (inst.length ? inst.map(p => '<div class="frow"><b>' + esc(p.name) + '</b> <span>' + esc(p.lang) + ' · installée · ' + bytes(packBytes(p)) + '</span></div>').join('') : '<div class="frow"><span>Aucune voix Kokoro installée.</span></div>')
    + '<div class="frow"><span>MMS-TTS français · ' + (isComplete(packById('mmsfra')) ? 'installé' : 'non installé') + '</span></div>';
}
(function avHeadBind() {
  const f = $('avHeadFile'); if (!f) return;
  f.onchange = () => {
    const file = f.files[0]; if (!file) return;
    if (AVG.loaded) return avgStatus('Une tête est déjà chargée : recharger la page pour en choisir une autre.', 'err');
    avtCheckHead(file).then(ok => {
      if (!ok) return;
      avgLoad(URL.createObjectURL(file)).then(() => { if (AVG.loaded) avgStatus('Tête personnalisée chargée : ' + file.name + '. La bouche ne bouge que si le GLB a les déformations jawOpen et vowel_AA.', 'ok'); });
    });
  };
})();
/* Téléchargement et Avatar se redessinent avec le reste de l'interface, seulement quand leur vue est ouverte. */
const _renderAllBase2 = renderAll;
renderAll = function () {
  _renderAllBase2();
  if (S.view === 'acquire') renderKokoroVoices();
  if (S.view === 'avatar') renderAvVoices();
};

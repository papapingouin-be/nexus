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
  const st = SPEC.tts;
  if (st.phase === 'ready' && st.pack === p.id) return;
  if (st.phase !== 'idle') specUnload('tts');   // autre voix chargée, ou erreur à effacer avant un nouvel essai
  specLoad('tts');
  const ok = await waitFor(() => SPEC.tts.phase === 'ready' || SPEC.tts.phase === 'error', 900000);
  if (!ok || SPEC.tts.phase !== 'ready') throw Error(SPEC.tts.err || 'la voix n’a pas pu se charger');
}
/* Renvoie {data: Float32Array, sr} : la voix du pack choisi (specRun route vers Kokoro ou le worker MMS). */
async function avvSynth(text) {
  await avvEnsure();
  const eng = avvEngine();
  avvStatus('Synthèse en cours (' + (eng === 'kokoro' ? 'Kokoro 82M' : 'MMS-TTS français') + ')…');
  const d = await specRun('tts', {text: text.slice(0, 1000)}, []);
  return {data: d.audio, sr: d.sr};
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
  try { out = await avvSynth(clean); }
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
/* Choix de la voix Kokoro : une ligne compacte dans la liste standard de Texte → parole. Mémorisé, lu à chaque synthèse. */
function kokoroVoiceHtml() {
  const cur = kokoroVoice();
  return '<div class="mm-voice"><label>Voix Kokoro (anglais) <select id="mmKokoroVoice">'
    + KOKORO_VOICES.map(([id, lab]) => '<option value="' + id + '"' + (id === cur ? ' selected' : '') + '>' + esc(lab) + '</option>').join('')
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
    AVV.tts = model; st.phase = 'ready'; lvSpecHide('tts', true); log('Modèle tts prêt (' + p.name + ')');
  } catch (e) {
    if (epoch !== KOKORO_EPOCH) { lvSpecHide('tts', false); return; }
    AVV.tts = null; st.phase = 'error'; st.err = String((e && e.message) || e).split('\n')[0];
    lvSpecHide('tts', false); log('Modèle tts : ' + st.err); specInfo(st.err, 'err');
  }
  renderAll();
}
/* Synthèse Kokoro avec la voix choisie : même forme de résultat que le worker MMS ({audio, sr, ms}). */
function kokoroRun(msg) {
  const st = SPEC.tts, model = AVV.tts;
  if (!model || st.phase !== 'ready') return Promise.reject(Error('modèle non chargé'));
  const epoch = KOKORO_EPOCH;
  st.phase = 'busy'; renderAll();
  const t0 = performance.now();
  return model.generate(String(msg.text || ''), {voice: kokoroVoice()}).then(a => {
    if (epoch !== KOKORO_EPOCH) throw Error('synthèse interrompue (voix déchargée)');
    st.phase = 'ready'; st.ms = performance.now() - t0; renderAll();
    return {audio: a.audio, sr: a.sampling_rate, ms: st.ms};
  }, e => { if (epoch === KOKORO_EPOCH) { st.phase = 'ready'; renderAll(); } throw e; });
}

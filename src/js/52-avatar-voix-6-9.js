/* =====================================================================
   NEXUS 6.13 · onglet Avatar : voix, bouche.
   Le moteur et la voix sont ceux du gestionnaire commun : Modèles et moteurs › Texte → parole (même choix, mêmes états).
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
/* Panneau « Voix de l’avatar » : rendu dans Modèles et moteurs › Texte → parole. Pas de second choix de moteur ici. */
function avatarCfgHtml() {
  return '<div class="mm-avcfg" data-i18n-off="">'
    + '<p class="mm-avcfg-ttl"><b>Voix de l’avatar</b> · sortie de la réponse vers la tête 3D</p>'
    + '<div class="mm-avcfg-row"><label>Voix <select id="avVoice" disabled></select></label></div>'
    + '<dl class="av-guide">'
    +   '<dt>1 · Modèle IA</dt><dd><span id="avgGuideModel"></span></dd>'
    +   '<dt>2 · Tête 3D</dt><dd><span id="avgGuideHead"></span></dd>'
    +   '<dt>3 · Moteur vocal</dt><dd><span id="avgGuideVoice"></span></dd>'
    +   '<dt>4 · Langue</dt><dd><span id="avgGuideLang"></span></dd>'
    +   '<dt>5 · Sortie audio</dt><dd><span id="avgGuideAudio"></span></dd>'
    +   '<dt>6 · Synchronisation labiale</dt><dd><span id="avgGuideLips"></span></dd>'
    +   '<dt>7 · Animation</dt><dd>Aucune animation décorative : la tête ne bouge que pendant la lecture.</dd>'
    + '</dl>'
    + '<div class="mm-avcfg-row"><button type="button" id="avDemoBtn">Configuration de démonstration</button></div>'
    + '</div>';
}
function avvRefreshVoiceMenu() {
  const v = $('avVoice'); if (!v) return;
  const eng = avvEngine();
  if (eng === 'kokoro') {
    const cur = kokoroVoice();
    v.innerHTML = KOKORO_VOICES.map(([id, lab]) => '<option value="' + id + '"' + (id === cur ? ' selected' : '') + '>' + esc(lab) + '</option>').join('');
    v.disabled = false;
  } else {
    v.innerHTML = '<option>' + esc(eng ? 'MMS-TTS français · une voix' : 'Aucune voix téléchargée') + '</option>';
    v.disabled = true;
  }
}
/* Choix de la voix Kokoro : mémorisé, lu à chaque synthèse. Le fichier de la voix est dans le pack commun. */
document.addEventListener('change', e => {
  if (!e.target || e.target.id !== 'avVoice' || avvEngine() !== 'kokoro') return;
  kokoroSetVoice(e.target.value); avgRefreshGuide();
});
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
  if (typeof avgRefreshGuide === 'function') setTimeout(avgRefreshGuide, 0);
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
  catch (e) { if (seq === AVV.seq) avvStatus('Voix non disponible : ' + (e && e.message || e) + '. Le texte reste dans le chat.', 'err'); avgRefreshGuide(); return; }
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
  if (typeof avgRefreshGuide === 'function') avgRefreshGuide();
  const tick = () => {
    if (!AVV.playing) return;
    const idx = Math.floor((AVV.ctx.currentTime - t0) * 50);
    avvMouth(idx >= 0 && idx < env.length ? env[idx] / peak : 0);
    AVV.raf = requestAnimationFrame(tick);
  };
  tick();
}
/* Configuration de démonstration : tête de test, puis phrase de test avec la voix choisie dans Modèles et moteurs. */
async function avvDemo() {
  if (!avvEngine()) return avvStatus('Aucune voix téléchargée : Modèles et moteurs › Texte → parole.', 'err');
  if (!AVG.loaded && typeof avgLoad === 'function') await avgLoad();
  avvSpeak(AVV_TEST[avvEngine()]);
}
(function avvBind() {
  const t = $('avVoiceTest'); if (!t) return;
  t.onclick = () => avvSpeak(AVV_TEST[avvEngine() || 'mms']);
  $('avVoiceStop').onclick = () => avvStop();
  avvRefreshVoiceMenu();
})();
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#avDemoBtn')) avvDemo(); });
/* Modèles et moteurs se redessine : le panneau voix et la carte sont remis à jour à chaque rendu. */
const _mmRenderBase = mmRender;
mmRender = function (force) { _mmRenderBase(force); avvRefreshVoiceMenu(); if (typeof avgRefreshGuide === 'function') avgRefreshGuide(); };
/* Carte de configuration : chaque ligne lit l'état réel (modèle chargé, tête, voix). */
function avgRefreshGuide() {
  const set = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
  const llmOn = S.loaded && (S.phase === 'ready' || S.phase === 'running' || S.phase === 'stopping');
  set('avgGuideModel', llmOn
    ? '<b>Chargé ✓</b> ' + esc((packById(S.loaded) || {}).name || S.loaded) + '. Le chat l’utilise.'
    : '<b>Requis.</b> Aucun modèle chargé : choisir et charger le modèle du chat ci-dessus.');
  set('avgGuideHead', AVG.loaded
    ? '<b>Chargée ✓</b> Tête 3D dans la vue Avatar. Cliquer « Tester les déformations ».'
    : '<b>Test.</b> Pas encore chargée. Cliquer « Charger la tête de test » dans la vue Avatar.');
  set('avgGuideVoice', avvVoiceLine());
  const eng = avvEngine();
  set('avgGuideLang', eng === 'kokoro'
    ? 'Voix anglaises (Kokoro 82M). Le français reste sur MMS-TTS.'
    : eng === 'mms' ? 'Français (MMS-TTS).' : 'Aucune voix : le texte reste dans le chat.');
}
/* Ligne 3 : moteur, appareil, état. Taille : N.D. (non mesurée ici). */
function avvVoiceLine() {
  const eng = avvEngine();
  if (!eng) return '<b>Requis.</b> Aucune voix téléchargée : Modèles et moteurs › Texte → parole.';
  const st = SPEC.tts || {};
  const state = st.phase === 'ready' && st.pack === slotPack('tts').id ? '<b>Chargé ✓</b>'
    : st.phase === 'busy' ? '<b>En cours.</b>' : st.phase === 'loading' ? '<b>Chargement…</b>'
    : st.phase === 'error' ? '<b>Erreur.</b> ' + esc(st.err || '') : '<b>Disponible.</b> Se charge au premier test.';
  return state + ' ' + (eng === 'kokoro' ? 'Kokoro 82M · anglais · Apache-2.0' : 'MMS-TTS français · local, sans réseau une fois téléchargé')
    + ' · rôle : voix (texte → son) · appareil : ' + (st.device === 'webgpu' ? 'GPU (WebGPU)' : 'CPU (WASM)') + '.';
}
/* Lignes 4 à 8 : état réel (lecture en cours, tête chargée, voix utilisée). */
function avgRefreshRest() {
  const set = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
  const eng = avvEngine(), ready = !!eng && SPEC.tts.phase === 'ready' && SPEC.tts.pack === slotPack('tts').id;
  set('avgGuideAudio', AVV.playing
    ? '<b>En cours.</b> Lecture de la voix (' + (eng === 'kokoro' ? 'Kokoro 82M' : 'MMS-TTS') + ').'
    : (ready ? '<b>Prête ✓</b> Voix chargée. « Dire la phrase de test » ou « Lire les réponses ».'
             : '<b>Manquante.</b> La voix n’est pas chargée : la charger dans Modèles et moteurs › Texte → parole.'));
  set('avgGuideLips', !AVG.loaded
    ? '<b>En attente.</b> Charger la tête de test dans la vue Avatar.'
    : (ready
      ? '<b>Active ✓</b> La mâchoire suit l’amplitude du son. Approximative, pas de phonèmes.'
      : '<b>En attente de voix.</b> Pas de mouvement tant que la voix n’est pas chargée. Approximative, pas de phonèmes.'));
}
const _avgRefreshGuideBase = avgRefreshGuide;
avgRefreshGuide = function () { _avgRefreshGuideBase(); avgRefreshRest(); };

/* ---------- Kokoro dans le gestionnaire commun ----------
   Pas de carte ni de bouton propres : la ligne, les états (absent, stocké, chargement, en mémoire, erreur) et le
   bouton « Télécharger › » viennent du gestionnaire (PACKS, mmState, specState, specLoad). Ici seulement le chargement
   dans la page et la synthèse. */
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
  renderAll(); if (typeof avgRefreshGuide === 'function') avgRefreshGuide();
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

/* =====================================================================
   NEXUS 6.9 · onglet Avatar : voix Kokoro et bouche.
   Kokoro (kokoro-js 1.2.1, Apache-2.0) est chargé depuis jsDelivr au premier usage, avec le modèle
   onnx-community/Kokoro-82M-v1.0-ONNX (Hugging Face). Connexion requise au premier usage.
   La bouche suit l'amplitude du son (approximatif, pas de phonèmes). Les voix Kokoro de cette version sont anglaises.
   Si la voix échoue, le texte reste dans le chat. Pas de Supertonic, pas d'ElevenLabs.
   ===================================================================== */
const AVV = {lib: null, tts: null, ctx: null, src: null, raf: 0, playing: false};
const AVV_LIB = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm';
const AVV_MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const AVV_VOICE = 'af_heart';
const AVV_TEST = 'Hello. This is a test of the NEXUS avatar voice.';
function avvStatus(text, cls = '') { const s = $('avVoiceStatus'); if (s) { s.textContent = text; s.className = 'av-status ' + cls; } }
function avvMouth(a) {
  if (typeof avgSetMorph !== 'function' || !AVG.loaded) return;
  avgSetMorph('jawOpen', Math.min(1, a * 1.2));
  avgSetMorph('vowel_AA', Math.min(1, a * 0.6));
}
async function avvEngine() {
  if (AVV.tts) return AVV.tts;
  avvStatus('Chargement de Kokoro : au premier usage, téléchargement du modèle (connexion requise).');
  if (!AVV.lib) AVV.lib = await import(AVV_LIB);
  AVV.tts = await AVV.lib.KokoroTTS.from_pretrained(AVV_MODEL, {dtype: 'q8', device: 'wasm'});
  return AVV.tts;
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
  if (AVV.src) { try { AVV.src.onended = null; AVV.src.stop(); } catch {} }
  avvEnd();
  avvStatus('Lecture arrêtée.');
}
async function avvSpeak(text) {
  const clean = String(text || '').trim(); if (!clean) return;
  avvStop();
  let tts;
  try { tts = await avvEngine(); }
  catch (e) { avvStatus('Voix non disponible : ' + (e && e.message || e) + '. Le texte reste dans le chat.', 'err'); return; }
  avvStatus('Synthèse en cours…');
  let audio;
  try { audio = await tts.generate(clean, {voice: AVV_VOICE}); }
  catch (e) { avvStatus('Synthèse échouée : ' + (e && e.message || e) + '. Le texte reste dans le chat.', 'err'); return; }
  const sr = audio.sampling_rate, data = audio.audio;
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
(function avvBind() {
  const t = $('avVoiceTest'); if (!t) return;
  t.onclick = () => avvSpeak(AVV_TEST);
  $('avVoiceStop').onclick = () => avvStop();
})();
/* Carte de configuration : chaque ligne lit l'état réel (modèle chargé, tête, voix). */
function avgRefreshGuide() {
  const set = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
  const llmOn = S.loaded && (S.phase === 'ready' || S.phase === 'running' || S.phase === 'stopping');
  set('avgGuideModel', llmOn
    ? '<b>Chargé ✓</b> ' + esc((packById(S.loaded) || {}).name || S.loaded) + '. Le chat l’utilise.'
    : '<b>Requis.</b> Aucun modèle chargé. Charger un modèle dans Modèles et moteurs.');
  set('avgGuideHead', AVG.loaded
    ? '<b>Chargée ✓</b> Tête GNM dans la vue. Cliquer « Tester les déformations ».'
    : '<b>Test.</b> Pas encore chargée. Cliquer « Charger la tête de test » dans la vue.');
  set('avgGuideVoice', AVV.tts
    ? '<b>Prêt ✓</b> Kokoro 82M est en mémoire. Cliquer « Dire la phrase de test ».'
    : (AVV.lib
      ? '<b>Disponible.</b> Kokoro est importé, le modèle se charge au premier test.'
      : '<b>Disponible.</b> Kokoro 82M se charge au premier test (connexion requise). Voix anglaises. Pour le français : MMS-TTS dans Modèles et moteurs › Texte → parole, non relié à l’avatar.'));
}
/* Lignes 4 à 8 : état réel (lecture en cours, tête chargée, voix utilisée). */
function avgRefreshRest() {
  const set = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
  set('avgGuideAudio', AVV.playing
    ? '<b>En cours.</b> Lecture de la voix Kokoro.'
    : (AVV.tts ? '<b>Prête ✓</b> Voix Kokoro chargée. « Dire la phrase de test » ou « Lire les réponses ».'
               : '<b>Prête.</b> La voix se charge au premier essai (connexion requise).'));
  set('avgGuideLips', (AVG.loaded && AVV.tts)
    ? '<b>Active ✓</b> La mâchoire suit l’amplitude du son. Approximative, pas de phonèmes.'
    : '<b>En attente.</b> Tête et voix doivent être chargées. Approximative : amplitude du son, pas les phonèmes.');
}
const _avgRefreshGuideBase = avgRefreshGuide;
avgRefreshGuide = function () { _avgRefreshGuideBase(); avgRefreshRest(); };
(function avgGuideBind() {
  const b = $('avCfgBtn'); if (!b) return;
  b.addEventListener('click', avgRefreshGuide);
})();

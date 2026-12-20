/* =====================================================================
   NEXUS 6.12 · onglet Avatar : moteur vocal, voix, bouche.
   Deux moteurs au choix dans la configuration :
   - Kokoro 82M (kokoro-js 1.2.1, Apache-2.0) : chargé depuis jsDelivr au premier usage, modèle
     onnx-community/Kokoro-82M-v1.0-ONNX (Hugging Face). Voix anglaises. La voix française ff_siwis
     exige des phonèmes français (espeak-ng fr-fr) : non branchée (voir la carte, ligne 3).
   - MMS-TTS français : le modèle déjà présent dans Modèles et moteurs › Texte → parole (pack mmsfra),
     chargé par le même chemin que la lecture de la réponse (specLoad / specRun).
   La bouche suit l'amplitude du son (approximatif, pas de phonèmes). Si la voix échoue, le texte reste dans le chat.
   Pas d'ElevenLabs, pas de clonage de voix, pas de Supertonic.
   ===================================================================== */
/* AVV et KOKORO_KEY sont déclarés dans 44-modeles-moteurs.js, lu au chargement par Modèles et moteurs (évite l'erreur « before initialization ») */
const AVV_LIB = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm';
const AVV_MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
/* Voix Kokoro utilisables telles quelles (anglais). Chaque nom figure dans la table de kokoro-js 1.2.1. */
const AVV_VOICES = [['af_heart', 'af_heart · anglais US, femme'], ['af_bella', 'af_bella · anglais US, femme'], ['bf_emma', 'bf_emma · anglais UK, femme'], ['am_michael', 'am_michael · anglais US, homme'], ['bm_george', 'bm_george · anglais UK, homme']];
const AVV_TEST = {kokoro: 'Hello. This is a test of the NEXUS avatar voice.', mms: 'Bonjour. Ceci est un test de la voix de l’avatar NEXUS.'};
function avvStatus(text, cls = '') { const s = $('avVoiceStatus'); if (s) { s.textContent = text; s.className = 'av-status ' + cls; } }
function avvMouth(a) {
  if (typeof avgSetMorph !== 'function' || !AVG.loaded) return;
  avgSetMorph('jawOpen', Math.min(1, a * 1.2));
  avgSetMorph('vowel_AA', Math.min(1, a * 0.6));
}
/* Configuration : moteur et voix, lus dans les menus de la popup. */
function avvReadCfg() {
  const e = $('avEngine'), v = $('avVoice');
  if (e) AVV.engine = e.value === 'mms' ? 'mms' : 'kokoro';
  if (v && v.value && v.value !== 'mms') AVV.voice = v.value;
  avvRefreshVoiceMenu();
  avgRefreshGuide();
}
/* Panneau « Voix de l’avatar » : rendu dans Modèles et moteurs › Texte → parole (data-i18n-off : texte toujours en français). */
function avatarCfgHtml() {
  const eng = AVV.engine === 'mms' ? 'mms' : 'kokoro';
  return '<div class="mm-avcfg" data-i18n-off="">'
    + '<p class="mm-avcfg-ttl"><b>Voix de l’avatar</b> · sortie de la réponse vers la tête 3D</p>'
    + '<div class="mm-avcfg-row"><label>Moteur <select id="avEngine">'
    +   '<option value="mms"' + (eng === 'mms' ? ' selected' : '') + '>MMS-TTS français (défaut, local)</option>'
    +   '<option value="kokoro"' + (eng === 'kokoro' ? ' selected' : '') + '>Kokoro 82M (voix non françaises)</option>'
    + '</select></label> <label>Voix <select id="avVoice"></select></label></div>'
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
  if (AVV.engine === 'mms') {
    v.innerHTML = '<option value="mms">MMS-TTS français · une voix</option>';
    v.disabled = true;
  } else {
    const cur = AVV.voice;
    v.innerHTML = AVV_VOICES.map(([id, lab]) => '<option value="' + id + '"' + (id === cur ? ' selected' : '') + '>' + esc(lab) + '</option>').join('')
      + '<option value="ff_siwis" disabled>ff_siwis · français : phonèmes non branchés</option>';
    v.disabled = false;
  }
}
/* Moteur Kokoro : importé et chargé au premier usage. */
async function avvKokoro() {
  if (AVV.tts) return AVV.tts;
  avvStatus('Chargement de Kokoro : au premier usage, téléchargement du modèle (connexion requise).');
  if (!AVV.lib) AVV.lib = await import(AVV_LIB);
  AVV.tts = await AVV.lib.KokoroTTS.from_pretrained(AVV_MODEL, {dtype: 'q8', device: 'wasm'});
  try { localStorage.setItem(KOKORO_KEY, '1'); } catch {}
  return AVV.tts;
}
/* Moteur MMS-TTS français : même chemin que « Lire la réponse ». Refusé si le pack n'est pas téléchargé. */
async function avvMms() {
  if (SPEC.tts && SPEC.tts.phase === 'ready') return;
  if (!slotPack('tts')) throw Error('MMS-TTS français non téléchargé (Modèles et moteurs › Texte → parole)');
  avvStatus('Chargement de MMS-TTS français (modèle local, dans le navigateur).');
  specLoad('tts');
  const ok = await waitFor(() => SPEC.tts.phase === 'ready' || SPEC.tts.phase === 'error', 900000);
  if (!ok || SPEC.tts.phase !== 'ready') throw Error(SPEC.tts.err || 'MMS-TTS n’a pas pu se charger');
}
/* Renvoie {data: Float32Array, sr} : la voix du moteur choisi. */
async function avvSynth(text) {
  if (AVV.engine === 'mms') {
    await avvMms();
    avvStatus('Synthèse en cours (MMS-TTS français)…');
    const d = await specRun('tts', {text: text.slice(0, 1000)}, []);
    return {data: d.audio, sr: d.sr};
  }
  const tts = await avvKokoro();
  avvStatus('Synthèse en cours (Kokoro, voix ' + AVV.voice + ')…');
  const a = await tts.generate(text, {voice: AVV.voice});
  return {data: a.audio, sr: a.sampling_rate};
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
  let out;
  try { out = await avvSynth(clean); }
  catch (e) { avvStatus('Voix non disponible : ' + (e && e.message || e) + '. Le texte reste dans le chat.', 'err'); avgRefreshGuide(); return; }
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
/* Configuration de démonstration : moteur MMS-TTS français, tête de test, phrase de test. */
async function avvDemo() {
  const e = $('avEngine'); if (e) e.value = 'mms';
  AVV.engine = 'mms'; avvRefreshVoiceMenu(); avgRefreshGuide();
  if (!AVG.loaded && typeof avgLoad === 'function') await avgLoad();
  avvSpeak(AVV_TEST.mms);
}
(function avvBind() {
  const t = $('avVoiceTest'); if (!t) return;
  t.onclick = () => avvSpeak(AVV_TEST[AVV.engine] || AVV_TEST.kokoro);
  $('avVoiceStop').onclick = () => avvStop();
  avvReadCfg();
})();
/* Phase de capture : la valeur est lue avant le redessin de Modèles et moteurs. */
document.addEventListener('change', e => {
  const t = e.target; if (!t || (t.id !== 'avEngine' && t.id !== 'avVoice')) return;
  if (t.id === 'avEngine') AVV.engine = t.value === 'mms' ? 'mms' : 'kokoro';
  else if (t.value && t.value !== 'mms') AVV.voice = t.value;
  avvRefreshVoiceMenu(); avgRefreshGuide();
}, true);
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
  set('avgGuideLang', AVV.engine === 'mms'
    ? 'Français (MMS-TTS).'
    : 'Voix non françaises (Kokoro). Le français passe par MMS-TTS ; ff_siwis non branchée.');
}
/* Ligne 3 : moteur, appareil, état. Taille : N.D. (non mesurée ici). */
function avvVoiceLine() {
  if (AVV.engine === 'mms') {
    const st = SPEC.tts || {};
    const state = st.phase === 'ready' ? '<b>Chargé ✓</b>' : st.phase === 'busy' ? '<b>En cours.</b>' : st.phase === 'loading' ? '<b>Chargement…</b>' : (slotPack('tts') ? '<b>Disponible.</b> Se charge au premier test.' : '<b>Requis.</b> Télécharger MMS-TTS français dans Modèles et moteurs › Texte → parole.');
    return state + ' MMS-TTS français · rôle : voix (texte → son) · appareil : ' + (st.device === 'webgpu' ? 'GPU (WebGPU)' : 'CPU (WASM)') + ' · local, sans réseau une fois téléchargé.';
  }
  const state = AVV.tts ? '<b>Chargé ✓</b>' : (AVV.lib ? '<b>Disponible.</b> Modèle chargé au premier test.' : '<b>Disponible.</b> Se charge au premier test (connexion requise).');
  return state + ' Kokoro 82M · rôle : voix (texte → son) · appareil : CPU (WASM) · Apache-2.0.';
}
/* Lignes 4 à 8 : état réel (lecture en cours, tête chargée, voix utilisée). */
function avgRefreshRest() {
  const set = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
  const ready = AVV.engine === 'mms' ? !!(SPEC.tts && SPEC.tts.phase === 'ready') : !!AVV.tts;
  set('avgGuideAudio', AVV.playing
    ? '<b>En cours.</b> Lecture de la voix (' + (AVV.engine === 'mms' ? 'MMS-TTS' : 'Kokoro') + ').'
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

/* ---------- Kokoro dans Modèles et moteurs et dans Téléchargement ----------
   Même vocabulaire que les autres modèles de NEXUS : états absent / stocké / chargement / en mémoire / erreur
   (MOD_LABEL), bouton « Télécharger › » quand le modèle est absent. Kokoro n'est pas un pack de fichiers :
   transformers.js le télécharge une fois dans le cache du navigateur ; l'état « stocké » est mémorisé après succès. */
function kokoroState() {
  if (AVV.tts) return {code: 'en mémoire', text: 'Kokoro 82M · en mémoire'};
  if (AVV.preparing) return {code: 'chargement', text: 'Kokoro 82M · chargement en cours'};
  if (AVV.error) return {code: 'erreur', text: 'erreur : ' + AVV.error};
  let ok = false; try { ok = localStorage.getItem(KOKORO_KEY) === '1'; } catch {}
  return ok ? {code: 'stocké', text: 'Kokoro 82M · téléchargé, non chargé'}
            : {code: 'absent', text: 'Kokoro 82M · non téléchargé'};
}
async function kokoroPrepare() {
  if (AVV.tts || AVV.preparing) return;
  AVV.preparing = true; AVV.error = ''; kokoroRefresh();
  try { await avvKokoro(); try { localStorage.setItem(KOKORO_KEY, '1'); } catch {} }
  catch (e) { AVV.error = (e && e.message) || String(e); }
  AVV.preparing = false; kokoroRefresh();
}
function kokoroLabel(st) { return (typeof MOD_LABEL !== 'undefined' && MOD_LABEL[st.code]) || st.code; }
/* Ligne du catalogue de Modèles et moteurs (même forme que les autres modèles). */
function kokoroRowHtml() {
  const k = kokoroState();
  if (k.code === 'absent')
    return '<div class="mm-choice mm-option mm-model mm-unavailable" title="' + esc(k.text) + '"><b>Kokoro 82M</b><button type="button" class="mm-go" data-kokoro-prep="1"' + (AVV.preparing ? ' disabled' : '') + '>Télécharger ›</button></div>';
  return '<div class="mm-choice mm-option mm-model" title="' + esc(k.text) + '"><b>Kokoro 82M</b><span class="mm-meta">' + esc(kokoroLabel(k)) + '</span></div>';
}
/* Carte de Téléchargement, même forme qu'un modèle du catalogue. */
function kokoroDlHtml() {
  const k = kokoroState();
  return '<div class="frow kokoro-dl"><b>Kokoro 82M</b> <span>' + esc(kokoroLabel(k)) + '</span>'
    + (k.code === 'absent' ? ' <button type="button" class="mm-go" data-kokoro-prep="1"' + (AVV.preparing ? ' disabled' : '') + '>Télécharger ›</button>' : '') + '</div>';
}
function kokoroRefresh() {
  const dl = $('kokoroDl'); if (dl) dl.innerHTML = kokoroDlHtml();
  if (S.view === 'models' && typeof mmRender === 'function') mmRender(true);
  avgRefreshGuide();
}
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-kokoro-prep]')) kokoroPrepare(); });
(function kokoroInit() { const dl = $('kokoroDl'); if (dl) dl.innerHTML = kokoroDlHtml(); })();

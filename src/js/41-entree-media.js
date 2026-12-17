/* Exécution depuis une saisie texte, une image ou un enregistrement. */
var MEDIA = {kind: null, name: '', url: null, blob: null, state: '', note: '', busy: false, auto: localStorage.getItem('nexus.mediaAuto') !== '0'};
const MEDIA_LABEL = {son: '🎙 ENTRÉE · son', image: '🖼 ENTRÉE · image'};

function mediaHost() {
  let h = document.getElementById('inMedia');
  if (!h) {
    const ta = document.getElementById('prompt'); if (!ta) return null;
    h = document.createElement('div'); h.id = 'inMedia'; h.hidden = true; ta.before(h);
  }
  return h;
}
/* Le média a son propre aperçu. La saisie de texte reste intacte. */
function entreeSetMode(m) {
  if (m !== 'texte') selectOutput('texte');
  if (m !== IN.mode) {
    IN.mode = m;
    mediaClear(true);
    $('modInfo')?.remove();
  }
  mediaRender(); renderAll();
}
/* Début de prise en charge : la boîte ENTRÉE passe au type du média et le montre. */
function mediaStart(kind, blob, name) {
  mediaClear(true);
  MEDIA.kind = kind; MEDIA.name = name || (kind === 'son' ? 'son' : 'image'); MEDIA.blob = blob; MEDIA.url = URL.createObjectURL(blob);
  MEDIA.state = 'lecture'; MEDIA.note = kind === 'son' ? 'décodage du son…' : 'lecture de l\'image…';
  mediaRender(); return MEDIA;
}
function mediaSet(state, note) { if (!MEDIA.kind) return; MEDIA.state = state; MEDIA.note = note; mediaRender(); }
/* 4.100 : le message d'une image choisie suit l'état réel de Florence-2 (il restait figé sur « pas prêt »). */
function mediaSyncVis() {
  if (MEDIA.kind !== 'image' || MEDIA.busy) return;
  if (SPEC.vis && SPEC.vis.w && SPEC.vis.phase === 'ready') mediaSet('prêt', 'image choisie · cliquez sur Décrire');
  else mediaSet('attente', 'image choisie · chargez Florence-2 dans Modèles et moteurs');
}
function mediaClear(keepText) {
  $('mediaTextPanel').textContent = '';
  if (MEDIA.url) URL.revokeObjectURL(MEDIA.url);
  MEDIA.kind = null; MEDIA.name = ''; MEDIA.url = null; MEDIA.blob = null; MEDIA.state = ''; MEDIA.note = ''; MEDIA.busy = false;
  mediaRender();
  if (!keepText) document.getElementById('prompt')?.focus();
}
function mediaRender() {
  const box = document.getElementById('inBox'), h = mediaHost(); if (!box || !h) return;
  const ttl = box.querySelector('.ttl'), k = MEDIA.kind, imgMode = IN.mode === 'image';
  box.classList.toggle('media-son', k === 'son'); box.classList.toggle('media-image', k === 'image');
  box.classList.toggle('mode-image', imgMode);
  box.classList.toggle('mode-voice', IN.mode === 'son');
  if (ttl) ttl.textContent = k ? MEDIA_LABEL[k] : IN.mode === 'son' ? MEDIA_LABEL.son : imgMode ? '🖼 ENTRÉE · image' : '⌨ ENTRÉE';
  if (!k) {
    if (IN.mode === 'son') {
      h.hidden = false;
      h.textContent = 'Choisissez un enregistrement avec « Transcrire un fichier » ou utilisez le micro.';
      return;
    }
    if (!imgMode) { h.hidden = true; h.replaceChildren(); return; }
    /* Mode Image sans image : la boîte propose de choisir le fichier. */
    h.hidden = false; h.replaceChildren();
    const pick = document.createElement('button'); pick.type = 'button'; pick.className = 'mod on impick'; pick.textContent = 'Choisir une image';
    pick.onclick = () => document.getElementById('visFile')?.click();
    const txt = document.createElement('small'); txt.textContent = 'Aucune image. Le texte saisi est repris au retour en mode Texte.';
    h.append(pick, txt); return;
  }
  h.hidden = false;
  /* Le lecteur ou l'aperçu n'est recréé que si le média change (sinon la lecture en cours serait coupée). */
  let view = h.querySelector('.imview');
  if (!view || view.dataset.url !== MEDIA.url) {
    h.replaceChildren();
    if (k === 'son') { view = document.createElement('audio'); view.controls = true; view.preload = 'metadata'; }
    else { view = document.createElement('img'); view.alt = 'image choisie : ' + MEDIA.name; }
    view.className = 'imview'; view.dataset.url = MEDIA.url; view.src = MEDIA.url;
    if (k === 'image') view.onload = () => { MEDIA.dims = view.naturalWidth + ' × ' + view.naturalHeight + ' px'; mediaRenderInfo(); };
    if (k === 'son') view.onloadedmetadata = () => { if (isFinite(view.duration)) { MEDIA.dur = view.duration; mediaRenderInfo(); } };
    const info = document.createElement('div'); info.className = 'iminfo';
    const x = document.createElement('button'); x.type = 'button'; x.className = 'imx'; x.textContent = '✕'; x.title = 'Retirer le média (le texte de la saisie reste)'; x.setAttribute('aria-label', x.title);
    x.onclick = () => { mediaClear(); $('modInfo')?.remove(); renderAll(); };
    h.append(view, info, x);
  }
  mediaRenderInfo();
}
function mediaRenderInfo() {
  const h = document.getElementById('inMedia'), info = h && h.querySelector('.iminfo'); if (!info || !MEDIA || !MEDIA.kind) return;
  const meta = MEDIA.kind === 'son' ? (MEDIA.dur ? MEDIA.dur.toFixed(1) + ' s' : '') : (MEDIA.dims || '');
  const ready = S.phase === 'ready' && !CIR.running;
  const isSon = MEDIA.kind === 'son' && OUT.mode === 'texte' && IN.mode === 'texte';
  info.innerHTML = '<b>' + esc(MEDIA.name) + '</b>' + (meta ? ' <small>' + esc(meta) + '</small>' : '') +
    '<span class="imst" data-st="' + esc(MEDIA.state) + '">' + esc(MEDIA.note) + '</span>' +
    (isSon ? '<label class="imauto" title="Envoie la demande au LLM dès que le texte du son est prêt"><input type="checkbox" id="mediaAuto"' + (MEDIA.auto ? ' checked' : '') + '> envoyer dès que prêt</label>' : '') +
    (isSon && MEDIA.state === 'prêt' && !MEDIA.sent && ready ? ' <button type="button" class="mod on" id="mediaSend">▶ Envoyer au LLM</button>' : '');
  const cb = info.querySelector('#mediaAuto'); if (cb) cb.onchange = () => { MEDIA.auto = cb.checked; localStorage.setItem('nexus.mediaAuto', cb.checked ? '1' : '0'); };
  const send = info.querySelector('#mediaSend'); if (send) send.onclick = () => mediaSend();
}
/* Son : le texte transcrit est dans la zone de saisie ; il part tout de suite si le LLM est prêt et l'envoi automatique coché. */
function mediaReady(note) {
  MEDIA.sent = false;
  if (OUT.mode !== 'texte' || IN.mode === 'son') { mediaSet('prêt', note); return; }
  const llm = S.phase === 'ready' && !CIR.running;
  if (MEDIA.auto && llm) { mediaSet('prêt', note + ' · envoyé au LLM'); mediaSend(); return; }
  mediaSet('prêt', note + (llm ? ' · texte modifiable, puis ▶ Envoyer au LLM' : S.phase === 'running' ? ' · une génération est en cours : relancer ensuite' : ' · aucun LLM prêt : charger un modèle de texte (Modèles et moteurs)'));
}
async function mediaSend() {
  if (!MEDIA.kind || MEDIA.sent) return;
  MEDIA.sent = true; mediaRenderInfo();
  const ok = await startRun();
  if (ok === false) { MEDIA.sent = false; mediaSet('prêt', 'envoi refusé : voir le message sous la saisie'); }
}
/* Florence-2 décrit l’image sans passer par le modèle de conversation. */
async function imageGenerate() {
  if (MEDIA.kind !== 'image' || MEDIA.busy) return;
  const blob = MEDIA.blob, name = MEDIA.name;
  if (!(SPEC.vis && SPEC.vis.w && SPEC.vis.phase === 'ready')) {
    /* 4.101 : diagnostic — état réel de Florence-2 au moment du refus, écrit dans le journal. */
    logPush('info', 'ENTRÉE', 'Générer refusé · Florence-2 : worker=' + !!(SPEC.vis && SPEC.vis.w) + ' · phase=' + (SPEC.vis && SPEC.vis.phase) + ' · unl=' + (SPEC.vis && SPEC.vis.unl) + ' · mode=' + IN.mode + ' · média=' + MEDIA.kind + '/' + MEDIA.state);
    mediaSet('erreur', 'Florence-2 n\'est pas prêt : charger le modèle image (rangée ENTRÉE)'); return;
  }
  MEDIA.busy = true; mediaSet('calcul', 'description en cours (Florence-2)…');
  /* 4.64 : pendant tout le calcul (pas seulement au début), le paquet image part de ENTRÉE vers la case CPU
     à chaque tour, et la case CPU est marquée « calc » tant que le worker n'a pas répondu. */
  const t0 = performance.now(), cpu = document.getElementById('cpuBox');
  const tick = () => { fly('image → CPU (WASM)', 'inMedia', 'cpuBox', 'data', 800); mediaSet('calcul', 'description en cours (Florence-2, CPU WASM) · ' + Math.round((performance.now() - t0) / 1000) + ' s'); };
  let timer = null;
  try {
    cpu?.classList.add('calc'); tick(); timer = setInterval(tick, 900);
    const d = await specRun('vis', {blob});
    clearInterval(timer); timer = null; cpu?.classList.remove('calc');
    if (MEDIA.blob !== blob) return;   // image retirée ou remplacée pendant le calcul
    const desc = (d.text || '').trim();
    if (!desc) { mediaSet('erreur', 'description vide : rien à envoyer'); return; }
    /* 4.71 : mode Image isolé. La description de Florence-2 va dans SORTIE, sans passer par le LLM de texte. */
    $('mediaTextPanel').textContent = desc;
    specInfo('Description affichée dans SORTIE · ' + Math.round(d.ms) + ' ms de calcul.');
    MEDIA.busy = false; mediaSet('prêt', 'décrite · ' + Math.round(d.ms) + ' ms · affichée dans SORTIE');
  } catch (e) {
    if (MEDIA.blob === blob) mediaSet('erreur', 'description impossible : ' + e.message);
    specInfo('Description impossible : ' + e.message, 'err');
  } finally {
    if (timer) clearInterval(timer); cpu?.classList.remove('calc');
    MEDIA.busy = false; renderAll();
  }
}
function executionBusy() {
  return navLocked() || !!sttRec || MEDIA.busy || [SPEC.tts, SPEC.vis, SPEC.stt, IMG].some(s => ['busy','loading'].includes(s.phase));
}
/* Le bouton et le raccourci clavier utilisent la même opération et les mêmes prérequis. */
function executionPlan() {
  const text = $('prompt').value.trim(), kind = outputKind();
  if (IN.mode === 'son') return {
    task: 'stt', label: 'Transcrire un fichier', ready: SPEC.stt.phase === 'ready' && !!SPEC.stt.w,
    missing: 'Chargez Whisper pour transcrire un enregistrement.',
    help: 'Fichier audio ou micro → Whisper → transcription', run: () => $('sttFile').click()
  };
  if (IN.mode === 'image') return {
    task: 'vis', label: 'Décrire', ready: SPEC.vis.phase === 'ready' && !!SPEC.vis.w,
    missing: 'Chargez Florence-2 pour décrire une image.', empty: MEDIA.kind !== 'image' && 'Choisissez une image.',
    help: 'Image → Florence-2 → description en anglais', run: imageGenerate
  };
  if (kind === 'vecteur') return {
    task: 'enc', label: 'Générer le vecteur', ready: !!E.loaded && E.phase === 'ready',
    missing: 'Chargez un encodeur dans « Texte → Vecteur ».', empty: !text && 'Saisissez le texte à encoder.',
    help: 'Texte → ' + mmShort(packById(E.loaded)) + ' → vecteur de requête. Aucun ajout à la base.',
    run: () => runVector(text)
  };
  if (kind === 'son') return {
    task: 'tts', label: 'Synthétiser', ready: SPEC.tts.phase === 'ready' && !!SPEC.tts.w,
    missing: 'Chargez MMS-TTS pour lire la saisie.', empty: !text && 'Saisissez le texte à lire.',
    help: 'Texte → MMS-TTS → audio WAV · 1 000 premiers caractères', run: () => ttsReadLast(text)
  };
  if (kind === 'png') return {
    task: 'img', label: 'Créer le PNG', ready: IMG.phase === 'ready' && !!IMG.w,
    missing: mmHasGpu() ? 'Chargez Janus-Pro pour créer une image.' : 'Janus-Pro nécessite WebGPU, indisponible ici.',
    empty: !text && 'Décrivez l’image à créer.', help: 'Description en anglais → Janus-Pro → image PNG', run: imgGenerate
  };
  if (kind === 'svg') {
    const source = looksLikeSvg(text);
    return {
      task: 'txt', label: source ? 'Afficher le SVG' : 'Générer le SVG', ready: source || S.phase === 'ready',
      missing: 'Collez un SVG ou chargez un modèle de texte pour en générer un.',
      empty: !text && 'Décrivez une image ou collez le code SVG.',
      help: source ? 'Vérification locale du code SVG fourni.' : 'Le modèle produit le dessin. NEXUS vérifie le code SVG avant l’aperçu.',
      run: () => source ? svgShow(text) : svgGenerate(text)
    };
  }
  return {task: 'txt', label: 'Générer', ready: S.phase === 'ready', missing: 'Chargez un modèle de texte pour générer une réponse.', help: '', run: () => startRun()};
}
function renderExecution() {
  if (S.view !== 'infer') return;
  const kind = outputKind(), plan = executionPlan(), busy = executionBusy();
  $('viewInfer').classList.toggle('textRun', kind === 'texte' && IN.mode === 'texte');
  const why = busy ? 'Traitement en cours…' : !plan.ready ? plan.missing : plan.empty;
  $('run').disabled = !!why;
  $('run').textContent = '▶ ' + plan.label;
  $('run').title = why || 'Ctrl + Entrée';
  const showDevice = plan.task !== 'txt' && plan.ready;
  const gpu = plan.task === 'img' || (plan.task === 'enc' && E.dev?.used === 'webgpu');
  $('runDevice').hidden = !showDevice;
  $('runDevice').textContent = gpu ? 'WebGPU' : 'CPU · WASM';
  $('runHelp').textContent = why || plan.help;
  $('runGuide').hidden = !why && !plan.help;
  $('runConfig').hidden = plan.ready || busy;
  $('runConfig').onclick = () => { OUT.configureSvg = kind === 'svg'; mmOpen(plan.task); };
  $('clear').disabled = busy;
  $('prompt').disabled = busy;
  $('mediaTextPanel').hidden = IN.mode === 'texte';
  $('svgGuideRow').hidden = kind !== 'svg' || looksLikeSvg($('prompt').value.trim()) || !S.loaded || isAltPack(packById(S.loaded));
  $('svgGuide').disabled = busy;
  $('outMods').querySelectorAll('button').forEach(b => b.disabled = busy);
  $('inMods').querySelectorAll('button').forEach(b => b.disabled = busy && !(sttRec && b.dataset.act === 'stt-mic'));
  for (const [k, panel] of Object.entries({vecteur:'vectorPanel', svg:'svgPanel', png:'imgPanel', son:'audioPanel'})) {
    $(panel).hidden = k !== kind;
  }
  $('readReply').hidden = R?.svg || !R?.text || SPEC.tts.phase !== 'ready' || busy;
}
function runEntree() {
  if (executionBusy()) return;
  const plan = executionPlan();
  if (!plan.ready || plan.empty) return renderExecution();
  if (isMobile()) mobFold($('outBox'), false);
  return plan.run();
}
function clearExecution() {
  if (executionBusy()) return;
  if (outputKind() === 'texte' && IN.mode === 'texte') return clearAll();
  if (IN.mode !== 'texte') { mediaClear(true); $('modInfo')?.remove(); }
  else $('prompt').value = '';
  if (outputKind() === 'png') {
    $('imgGallery').querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src));
    $('imgGallery').replaceChildren(); imgInfo('');
  }
  if (outputKind() === 'son') { ttsClearPlayer(); $('audioInfo').textContent = ''; }
  if (outputKind() === 'svg') { $('svgOut').replaceChildren(); svgInfo(''); }
  if (outputKind() === 'vecteur') $('vectorResult').replaceChildren();
  renderAll();
}

/* Glisser-déposer d'un son ou d'une image sur la boîte ENTRÉE : même chemin que les boutons de la rangée. */
(function mediaDrop() {
  const box = document.getElementById('inBox'); if (!box) return;
  const kindOf = f => f && f.type ? (f.type.startsWith('audio/') ? 'son' : f.type.startsWith('image/') ? 'image' : null) : null;
  box.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file' && /^(audio|image)\//.test(i.type))) { e.preventDefault(); box.classList.add('imdrop'); } });
  box.addEventListener('dragleave', () => box.classList.remove('imdrop'));
  box.addEventListener('drop', e => {
    const f = e.dataTransfer?.files?.[0], k = kindOf(f); box.classList.remove('imdrop');
    if (k && executionBusy()) { e.preventDefault(); return; }
    if (!k) return;
    e.preventDefault();
    if (k === 'son') { if (!SPEC.stt.w) return specInfo('Son déposé · chargez Whisper dans Modèles et moteurs.', 'err'); sttFromBlob(f, f.name); }
    else visFromFile(f);   /* 4.98 : pas de chargement automatique */
  });
})();

/* Boutons de mode de la rangée ENTRÉE : ⌨ Texte et 🖼 Image. */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-inmode]'); if (!b) return;
  entreeSetMode(b.dataset.inmode);
});

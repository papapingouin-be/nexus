/* =====================================================================
   NEXUS 4.62 (4.63 : animation CPU pendant la description) · ENTRÉE : mode Image complet, de l'aperçu à la sortie
   Avant (4.61) : une image choisie était décrite tout de suite, la zone de texte restait visible,
   et l'état « description en cours » pouvait rester affiché.
   Maintenant :
   - ENTRÉE a un mode : ⌨ Texte, 🎙 Son (4.61), 🖼 Image. En mode Image la zone de texte est masquée ;
     sans image, la boîte propose « Choisir une image » ;
   - une image choisie s'affiche avec son nom et ses dimensions, et ▶ Générer devient actif
     (si un LLM est prêt) ; rien n'est calculé avant ce clic ;
   - ▶ Générer décrit l'image (Florence-2, en anglais), ajoute la description au message puis lance
     la génération : même chemin d'animation et même sortie SORTIE que pour le texte ;
   - tout calcul de description se termine par un état final (prêt ou erreur) et libère le bouton ;
   - le son (4.61) garde son comportement : transcription, puis envoi dès que prêt si coché.
   ===================================================================== */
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
/* Changer de mode ENTRÉE : le texte saisi est mis de côté pendant le mode Image et rendu au retour. */
function entreeSetMode(m) {
  const ta = document.getElementById('prompt');
  if (m === 'image' && IN.mode !== 'image') { IN.saved = ta ? ta.value : IN.saved; IN.mode = 'image'; }
  else if (m !== 'image' && IN.mode === 'image') { IN.mode = 'texte'; mediaClear(true); if (ta) ta.value = IN.saved; }
  mediaRender(); renderAll();
}
/* Le bouton ▶ Générer est actif en mode Image seulement quand une image est choisie et qu'aucun calcul n'est en cours. */
function entreeBlocksRun() { return IN.mode === 'image' && (MEDIA.kind !== 'image' || MEDIA.busy); }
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
  if (SPEC.vis && SPEC.vis.w && SPEC.vis.phase === 'ready') mediaSet('prêt', 'image choisie · ▶ Générer pour la décrire et l\'envoyer au LLM');
  else mediaSet('attente', 'image choisie · charge Florence-2 (rangée ENTRÉE) puis ▶ Générer');
}
function mediaClear(keepText) {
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
  if (ttl) ttl.textContent = k ? MEDIA_LABEL[k] : imgMode ? '🖼 ENTRÉE · image' : '⌨ ENTRÉE';
  if (!k) {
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
    x.onclick = () => mediaClear();
    h.append(view, info, x);
  }
  mediaRenderInfo();
}
/* 4.67 : le mode Image ne tient que si Florence-2 est chargé. Sinon ENTRÉE repasse au texte, et Générer n'est plus bloqué.
   Appelé à chaque rendu (renderAll), pas seulement quand un média change. */
function mediaRenderInfo() {
  const h = document.getElementById('inMedia'), info = h && h.querySelector('.iminfo'); if (!info || !MEDIA || !MEDIA.kind) return;
  const meta = MEDIA.kind === 'son' ? (MEDIA.dur ? MEDIA.dur.toFixed(1) + ' s' : '') : (MEDIA.dims || '');
  const ready = S.phase === 'ready' && !CIR.running;
  const isSon = MEDIA.kind === 'son';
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
  const llm = S.phase === 'ready' && !CIR.running;
  if (MEDIA.auto && llm) { mediaSet('prêt', note + ' · envoyé au LLM'); mediaSend(); return; }
  mediaSet('prêt', note + (llm ? ' · texte modifiable, puis ▶ Envoyer au LLM' : S.phase === 'running' ? ' · une génération est en cours : relancer ensuite' : ' · aucun LLM prêt : charger un modèle de texte (PARAMÈTRES › Modalités ›  ⌨ ▶)'));
}
async function mediaSend() {
  if (!MEDIA.kind || MEDIA.sent) return;
  MEDIA.sent = true; mediaRenderInfo();
  const ok = await startRun();
  if (ok === false) { MEDIA.sent = false; mediaSet('prêt', 'envoi refusé : voir le message sous la saisie'); }
}
/* Bouton ▶ Générer en mode Image : décrit l'image (Florence-2), ajoute la description au message, puis lance la génération.
   L'état « calcul » se termine toujours (finally) : pas de « description en cours » figé. */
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
    showOutput('Description de « ' + name + ' » (Florence-2, en anglais) : ' + desc);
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
/* Bouton ▶ Générer : en mode Image, la description puis l'envoi ; sinon la génération habituelle. */
function runEntree() {
  if (IN.mode === 'image' && MEDIA.kind === 'image') return imageGenerate();
  /* 4.71 : SORTIE Image · Vectorielle : la consigne SVG est ajoutée pour le seul envoi, pas dans la saisie. */
  if (OUT.mode === 'image' && OUT.sub === 'vectorielle') {
    const t = (document.getElementById('prompt').value || '').trim();
    return t ? startRun({text: t + '\n\nRéponds uniquement avec le code SVG, qui commence par la balise svg avec xmlns="http://www.w3.org/2000/svg" et viewBox, et finit par la balise de fermeture svg. Pas de balise img, pas de texte autour.'}) : startRun();
  }
  return startRun();
}

/* Glisser-déposer d'un son ou d'une image sur la boîte ENTRÉE : même chemin que les boutons de la rangée. */
(function mediaDrop() {
  const box = document.getElementById('inBox'); if (!box) return;
  const kindOf = f => f && f.type ? (f.type.startsWith('audio/') ? 'son' : f.type.startsWith('image/') ? 'image' : null) : null;
  box.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file' && /^(audio|image)\//.test(i.type))) { e.preventDefault(); box.classList.add('imdrop'); } });
  box.addEventListener('dragleave', () => box.classList.remove('imdrop'));
  box.addEventListener('drop', e => {
    const f = e.dataTransfer?.files?.[0], k = kindOf(f); box.classList.remove('imdrop');
    if (!k) return;
    e.preventDefault();
    if (k === 'son') { if (!SPEC.stt.w) return specInfo('Son déposé : charger d\'abord Whisper (🎙 Son · charger, rangée ENTRÉE).', 'err'); sttFromBlob(f, f.name); }
    else visFromFile(f);   /* 4.98 : pas de chargement automatique */
  });
})();

/* Boutons de mode de la rangée ENTRÉE : ⌨ Texte et 🖼 Image. */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-inmode]'); if (!b) return;
  entreeSetMode(b.dataset.inmode);
});

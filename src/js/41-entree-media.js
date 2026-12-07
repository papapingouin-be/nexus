/* =====================================================================
   NEXUS 4.61 · ENTRÉE : le média choisi est pris en charge tout de suite
   Avant : un son ou une image choisi dans ENTRÉE était converti en texte dans un petit bandeau,
   puis restait en attente d'un clic sur « Générer ». La boîte ENTRÉE ne montrait pas le média.
   Maintenant :
   - la boîte ENTRÉE s'adapte au type de média : titre « 🎙 ENTRÉE · son » ou « 🖼 ENTRÉE · image »,
     lecteur audio ou aperçu de l'image, nom, durée ou dimensions, état du calcul (lecture, transcription, prêt) ;
   - dès que le texte est prêt (transcription Whisper ou description Florence-2), la demande part au LLM
     si une session est prête et que « envoyer dès que prêt » est coché (coché par défaut, mémorisé) ;
   - sans LLM chargé, le texte reste dans la zone de saisie et l'état dit quoi faire ;
   - un son ou une image peut aussi être déposé (glisser-déposer) sur la boîte ENTRÉE ;
   - ✕ retire le média et rend la boîte ENTRÉE au texte (le texte déjà écrit reste modifiable).
   ===================================================================== */
var MEDIA = {kind: null, name: '', url: null, state: '', note: '', auto: localStorage.getItem('nexus.mediaAuto') !== '0'};
const MEDIA_LABEL = {son: '🎙 ENTRÉE · son', image: '🖼 ENTRÉE · image'};

function mediaHost() {
  let h = document.getElementById('inMedia');
  if (!h) {
    const ta = document.getElementById('prompt'); if (!ta) return null;
    h = document.createElement('div'); h.id = 'inMedia'; h.hidden = true; ta.before(h);
  }
  return h;
}
/* Début de prise en charge : la boîte ENTRÉE passe au type du média et le montre. */
function mediaStart(kind, blob, name) {
  mediaClear(true);
  MEDIA.kind = kind; MEDIA.name = name || (kind === 'son' ? 'son' : 'image'); MEDIA.url = URL.createObjectURL(blob);
  MEDIA.state = 'lecture'; MEDIA.note = kind === 'son' ? 'décodage du son…' : 'lecture de l\'image…';
  mediaRender(); return MEDIA;
}
function mediaSet(state, note) { if (!MEDIA.kind) return; MEDIA.state = state; MEDIA.note = note; mediaRender(); }
function mediaClear(keepText) {
  if (MEDIA.url) URL.revokeObjectURL(MEDIA.url);
  MEDIA.kind = null; MEDIA.name = ''; MEDIA.url = null; MEDIA.state = ''; MEDIA.note = '';
  mediaRender();
  if (!keepText) document.getElementById('prompt')?.focus();
}
function mediaRender() {
  const box = document.getElementById('inBox'), h = mediaHost(); if (!box || !h) return;
  const ttl = box.querySelector('.ttl'), k = MEDIA.kind;
  box.classList.toggle('media-son', k === 'son'); box.classList.toggle('media-image', k === 'image');
  if (ttl) ttl.textContent = k ? MEDIA_LABEL[k] : '⌨ ENTRÉE';
  if (!k) { h.hidden = true; h.replaceChildren(); return; }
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
function mediaRenderInfo() {
  const h = document.getElementById('inMedia'), info = h && h.querySelector('.iminfo'); if (!info || !MEDIA || !MEDIA.kind) return;
  const meta = MEDIA.kind === 'son' ? (MEDIA.dur ? MEDIA.dur.toFixed(1) + ' s' : '') : (MEDIA.dims || '');
  const ready = S.phase === 'ready' && !CIR.running;
  info.innerHTML = '<b>' + esc(MEDIA.name) + '</b>' + (meta ? ' <small>' + esc(meta) + '</small>' : '') +
    '<span class="imst" data-st="' + esc(MEDIA.state) + '">' + esc(MEDIA.note) + '</span>' +
    '<label class="imauto" title="Envoie la demande au LLM dès que le texte du média est prêt"><input type="checkbox" id="mediaAuto"' + (MEDIA.auto ? ' checked' : '') + '> envoyer dès que prêt</label>' +
    (MEDIA.state === 'prêt' && !MEDIA.sent && ready ? ' <button type="button" class="mod on" id="mediaSend">▶ Envoyer au LLM</button>' : '');
  const cb = info.querySelector('#mediaAuto'); if (cb) cb.onchange = () => { MEDIA.auto = cb.checked; localStorage.setItem('nexus.mediaAuto', cb.checked ? '1' : '0'); };
  const send = info.querySelector('#mediaSend'); if (send) send.onclick = () => mediaSend();
}
/* Le texte du média est dans la zone de saisie : il part tout de suite si le LLM est prêt et l'envoi automatique coché. */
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
    else { if (!SPEC.vis.w) return specInfo('Image déposée : charger d\'abord Florence-2 (🖼 Image · charger, rangée ENTRÉE).', 'err'); visFromFile(f); }
  });
})();

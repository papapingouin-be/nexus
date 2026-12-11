/* =====================================================================
   4.109 · CONFIGURATION DU LLM : une seule popup
   Regroupe le choix du modèle texte, du moteur, du calcul (CPU ou GPU, threads)
   et la situation de la recette (1 à 6). La zone PARAMÈTRES affiche un résumé
   et ouvre cette popup. Les contrôles d'origine (devSel, thrSel, engSel) restent
   dans la page, masqués : la popup les pilote, leurs gestionnaires d'origine font le reste.
   ===================================================================== */
function llmSummary() {
  const dev = devSelDevice() === 'webgpu' ? 'GPU' : 'CPU';
  const thr = devSelDevice() === 'webgpu' ? '' : ' · ' + thrPref + ' thr';
  if (TXT_NONE) return dev + thr + ' · aucun LLM';
  const p = packById(activeId), eng = isAltPack(p) ? (p.engine === 'wllama' ? 'Wllama' : 'WebLLM') : 'ONNX';
  return dev + thr + ' · ' + (isAltPack(p) ? 'Qwen3' : p.name.split(' · ')[0]) + ' · ' + eng;
}
/* 4.110 · Autres modèles (image, son) : état, moyen de les obtenir, et calcul réel. Le choix CPU/GPU ci-dessus ne les concerne pas.
   Florence-2, Whisper et MMS-TTS tournent en CPU (WASM) dans cette version ; Janus-Pro-1B exige WebGPU. Pas de réglage GPU pour eux. */
function otherModelsHtml() {
  const rt = runtimeReady() ? 'runtime Transformers.js : téléchargé' : 'runtime Transformers.js : <b>à télécharger une fois</b>';
  const gpuOk = !!navigator.gpu;
  /* Florence-2, Whisper, MMS-TTS : CPU ou GPU au choix (un seul moteur chacun, Transformers.js). Janus : GPU seul. */
  const rows = [
    ['vis', 'florence', 'Image → texte (Florence-2)', 'Dans ENTRÉE, choisir Image puis ▶ Générer. Téléphone : à vérifier par une génération réelle.'],
    ['stt', 'whisper', 'Son → texte (Whisper)', 'Dans ENTRÉE, choisir Son.'],
    ['tts', 'mmsfra', 'Texte → son (MMS-TTS)', 'Dans SORTIE, choisir Son.'],
  ];
  const li = rows.map(([slot, pid, name, use]) => {
    const p = packById(pid), got = p && isComplete(p), loaded = !!(SPEC[slot] && SPEC[slot].w);
    const st = got ? '<b>téléchargé</b>' : '<b>non téléchargé</b> : ↓ Téléchargement, pack « ' + esc(p ? p.name.split(' · ')[0] : pid) + ' »';
    const cur = specDevPref(slot) === 'gpu' && gpuOk ? 'gpu' : 'cpu';
    const sel = '<select id="omDev-' + slot + '"' + (loaded ? ' disabled' : '') + ' aria-label="Calcul ' + esc(name) + '">' +
      '<option value="cpu"' + (cur === 'cpu' ? ' selected' : '') + '>CPU (WASM)</option>' +
      '<option value="gpu"' + (cur === 'gpu' ? ' selected' : '') + (gpuOk ? '' : ' disabled') + '>GPU (WebGPU)' + (gpuOk ? '' : ' : absent ici') + '</option></select>';
    /* 4.111 : GPU de Florence essayé sur téléphone : la page redémarre après le chargement. Mention tant que ce n'est pas réglé. */
    const warn = slot === 'vis' ? '<br><b>GPU testé sur téléphone : la page redémarre après le chargement. Garder CPU.</b>' : '';
    return '<li><b>' + esc(name) + '</b> · ' + st + '<br>Calcul : ' + sel + warn +
      '<br><small class="muted">' + use + (loaded ? ' Décharger pour changer le calcul.' : '') + '</small></li>';
  }).join('');
  const janus = '<li><b>Texte → image (Janus-Pro-1B)</b> · ' + (packById('janus') && isComplete(packById('janus')) ? '<b>téléchargé</b>' : '<b>non téléchargé</b> : ↓ Téléchargement, pack « Janus-Pro-1B »') +
    '<br>Calcul : <b>GPU (WebGPU) seul</b>' + (gpuOk ? '' : ' · <b>absent sur cette page</b>') +
    '<br><small class="muted">Dans SORTIE, choisir Image puis charger.</small></li>';
  return '<p class="muted"><small>Un téléchargement (↓ Téléchargement), puis un choix ici, puis ▶ dans PARAMÈTRES › Modalités. Rien ne se charge sans clic.' + (runtimeReady() ? '' : ' Runtime Transformers.js à télécharger une fois.') + '</small></p><ul class="muted" style="margin:2px 0 4px 16px;font-size:11px">' + li + janus + '</ul>';
  return '<p class="muted"><small>Étapes : 1) ' + rt + ' (↓ Téléchargement, une seule fois). 2) Télécharger chaque modèle voulu. 3) Le choisir et le charger dans PARAMÈTRES › Modalités (▶). Rien ne se charge sans clic.</small></p><ul class="muted" style="margin:2px 0 4px 16px;font-size:11px">' + li + '</ul>';
}
function llmBusyNote() { return (S.loaded || isBusy()) ? '<p class="muted">Décharger le LLM pour changer ces réglages.</p>' : ''; }
function openLlmConfig() {
  const locked = !!(S.loaded || isBusy());
  const engVal = altEngineValue(), alt = engVal !== 'local';
  /* Liste des modèles ONNX téléchargés, plus « aucun ». Avec un moteur iframe, le modèle est imposé par le moteur. */
  const onnxIds = modOptions('txt').filter(id => id === '' || !isAltPack(packById(id)));
  const curOnnx = TXT_NONE ? '' : (alt ? '' : activeId);
  const txtOpts = onnxIds.map(id => '<option value="' + esc(id) + '"' + (id === curOnnx ? ' selected' : '') + '>' +
    esc(id === '' ? 'aucun (pas de LLM texte)' : packById(id).name) + '</option>').join('') + (alt ? '<option selected value="">' + esc(packById(activeId).name) + ' (fixé par le moteur)</option>' : '');
  const thrOpts = [...$('thrSel').options].map(o => '<option value="' + o.value + '"' + (o.value == thrPref ? ' selected' : '') + '>' + esc(o.textContent) + '</option>').join('');
  popup('Configuration du LLM',
    '<p class="muted">Un seul endroit pour le modèle, le moteur, le calcul et la situation. Les réglages se changent avant le chargement.</p>' + llmBusyNote() +
    '<h4>1 · Modèle texte</h4><label>Modèle ONNX<select id="lcModel"' + (locked || alt ? ' disabled' : '') + '>' + txtOpts + '</select><small>' + (alt ? 'le moteur iframe charge son propre Qwen3 (GGUF ou MLC) : repasser en ONNX local pour choisir un modèle ONNX' : 'ONNX local : peut faire planter le téléphone faute de mémoire (877 Mo observés sur Android) ; « aucun » ne charge aucun LLM texte') + '</small></label>' +
    '<h4>2 · Moteur</h4><label>Moteur du LLM<select id="lcEng"' + (locked ? ' disabled' : '') + '>' +
      '<option value="local"' + (engVal === 'local' ? ' selected' : '') + '>ONNX local (fichiers Transformers.js, ancien)</option>' +
      ALT_PACKS.map(p => '<option value="' + p.id + '"' + (engVal === p.id ? ' selected' : '') + '>' + esc(p.name) + ' (iframe, réseau)</option>').join('') +
      '</select><small>ONNX : fichiers du dossier NEXUS · Wllama / WebLLM : poids pris sur le réseau. Téléphone : Wllama testé (462 Mo, OK) ; WebLLM non vérifié (aucun poids lu dans le journal).</small></label>' +
    '<h4>3 · Calcul</h4><div class="prefgrid pg2">' +
      '<label>Backend<select id="lcDev"' + (locked ? ' disabled' : '') + '><option value="wasm"' + (devSelDevice() !== 'webgpu' ? ' selected' : '') + '>CPU (WASM)</option><option value="webgpu"' + (devSelDevice() === 'webgpu' ? ' selected' : '') + '>GPU (WebGPU)</option></select></label>' +
      '<label>Threads CPU<select id="lcThr"' + (locked ? ' disabled' : '') + '>' + thrOpts + '</select></label></div>' +
    '<small class="muted">Ce choix ne vaut que pour le LLM texte. GPU : repli automatique sur CPU si WebGPU est indisponible (dit dans le journal). Threads : sans effet sur GPU.</small>' +
    '<h4>4 · Autres modèles (image, son)</h4>' + otherModelsHtml() +
    '<h4>5 · Situation de la recette</h4>' + situTable() +
    '<p><button id="lcAlt" type="button">Réglages du moteur iframe (URL GGUF, MLC, n_ctx, journal)…</button></p>');
  const bindChange = (id, fn) => { const el = $(id); if (el) el.onchange = () => { fn(el.value); renderAll(); openLlmConfig(); }; };
  bindChange('lcModel', v => {
    if (v === '') { modSetChoice('txt', ''); return; }
    if (altEngineValue() !== 'local') altSetEngine('local');   /* d'abord le moteur ONNX, sinon il réécrit le modèle choisi */
    if (TXT_NONE) { TXT_NONE = false; try { localStorage.setItem('nexus.txtNone', '0'); } catch {} }
    modSetChoice('txt', v);
  });
  bindChange('lcEng', v => altSetEngine(v));
  bindChange('lcDev', v => { $('devSel').value = v; $('devSel').dispatchEvent(new Event('change')); });
  if ($('lcAlt')) $('lcAlt').onclick = () => openAltSettings();
  ['vis', 'stt', 'tts'].forEach(slot => { const s = $('omDev-' + slot); if (s) s.onchange = () => { specSetDev(slot, s.value); openLlmConfig(); }; });
  bindChange('lcThr', v => { $('thrSel').value = v; $('thrSel').dispatchEvent(new Event('change')); });
}
/* La zone PARAMÈTRES : une ligne de résumé qui ouvre la popup. Les anciens contrôles restent masqués. */
(function llmBind() {
  const row = document.querySelector('#prefsBox .calcrow'); if (!row || document.getElementById('btnLlmCfg')) return;
  row.style.display = 'none';
  const b = document.createElement('button'); b.type = 'button'; b.id = 'btnLlmCfg'; b.className = 'llm-cfg-btn';
  b.title = 'Modèle, moteur, CPU ou GPU, et situation de la recette';
  b.onclick = e => { e.stopPropagation(); openLlmConfig(); };
  row.parentNode.insertBefore(b, row.nextSibling);
  const sum = () => { b.textContent = '⚙ ' + llmSummary(); b.disabled = isBusy(); };
  sum(); window.llmRenderSummary = sum;
})();
/* 4.110 · bouton « Choix du dossier » (ligne des boutons de PARAMÈTRES, avant ⏏) : rouge clignotant tant qu'aucun dossier
   n'est choisi, vert ensuite. Dossier = dossier des modèles (chooseDest) ; sans sélecteur de dossier (ex. Android),
   on passe par l'import de dossier existant (fichiers importés = dossier choisi). */
function dossierChosen() { return !!dest || totalBytes() > 0; }
function renderDossierBtn() {
  const b = $('btnDossier'); if (!b) return;
  const ok = dossierChosen();
  b.className = 'dossier-btn ' + (ok ? 'ok' : 'need');
  b.disabled = isBusy();
  b.title = ok ? 'Dossier des modèles : ' + (dest ? dest.name : 'fichiers importés') + ' · cliquer pour en choisir un autre' : 'Aucun dossier choisi : cliquer pour choisir le dossier des modèles';
}
(function dossierBind() {
  const b = document.getElementById('btnDossier'); if (!b) return;
  b.onclick = e => {
    e.stopPropagation();
    if (window.showDirectoryPicker) chooseDest();
    else { importTarget = activeId || 'smol'; $('folderInput').click(); }
  };
  renderDossierBtn();
})();

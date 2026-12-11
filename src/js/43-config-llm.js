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
    '<h4>1 · Modèle texte</h4><label>Modèle ONNX<select id="lcModel"' + (locked || alt ? ' disabled' : '') + '>' + txtOpts + '</select><small>' + (alt ? 'le moteur iframe charge son propre Qwen3 (GGUF ou MLC) : repasser en ONNX local pour choisir un modèle ONNX' : 'Qwen3 q4f16 à poids séparés : le moins gourmand en mémoire ; « aucun » ne charge aucun LLM texte') + '</small></label>' +
    '<h4>2 · Moteur</h4><label>Moteur du LLM<select id="lcEng"' + (locked ? ' disabled' : '') + '>' +
      '<option value="local"' + (engVal === 'local' ? ' selected' : '') + '>ONNX local (fichiers Transformers.js, ancien)</option>' +
      ALT_PACKS.map(p => '<option value="' + p.id + '"' + (engVal === p.id ? ' selected' : '') + '>' + esc(p.name) + ' (iframe, réseau)</option>').join('') +
      '</select><small>ONNX : fichiers du dossier NEXUS · Wllama / WebLLM : poids pris sur le réseau</small></label>' +
    '<h4>3 · Calcul</h4><div class="prefgrid pg2">' +
      '<label>Backend<select id="lcDev"' + (locked ? ' disabled' : '') + '><option value="wasm"' + (devSelDevice() !== 'webgpu' ? ' selected' : '') + '>CPU (WASM)</option><option value="webgpu"' + (devSelDevice() === 'webgpu' ? ' selected' : '') + '>GPU (WebGPU)</option></select></label>' +
      '<label>Threads CPU<select id="lcThr"' + (locked ? ' disabled' : '') + '>' + thrOpts + '</select></label></div>' +
    '<small class="muted">GPU : repli automatique sur CPU si WebGPU est indisponible (dit dans le journal). Threads : sans effet sur GPU.</small>' +
    '<h4>4 · Situation de la recette</h4>' + situTable() +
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

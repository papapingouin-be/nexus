/* =====================================================================
   NEXUS 4.36 · multimodal · phases 1 à 7
   Phase 1 : bande « Modèles spécialisés » (une carte par modèle) et étiquettes Sens / Mains.
   Phase 2 : registre des modèles spécialisés, avec états lus sur le moteur réel.
   Phases 3 à 5 : Son (Whisper), Son de sortie (MMS-TTS français), Image (Florence-2) : voir 37-modeles-specialises.js.
   Phase 6 : génération d'image (Janus-Pro-1B, WebGPU seul) : voir 38-sortie-image.js. Grisée sans WebGPU.
   Phase 7 : récapitulatif des modèles chargés, déchargement global.
   Aucun modèle n'est chargé au démarrage. Les modalités sans implémentation sont grisées et n'ont aucune commande.
   ===================================================================== */
const MODALITES = [
  {id: 'enc', kind: 'Embedding', label: 'Encodeur documentaire', phase: 2, real: true, note: 'MiniLM / E5 · déjà en service (phase 2 : lecture de son état)'},
  {id: 'stt', kind: 'STT', label: 'Parole → texte (Whisper)', phase: 3, real: true, note: 'Whisper Tiny · français · phase 3'},
  {id: 'tts', kind: 'TTS', label: 'Texte → parole (MMS-TTS fra)', phase: 4, real: true, note: 'MMS-TTS français · phase 4 (Kokoro non retenu pour l\'instant)'},
  {id: 'vis', kind: 'Vision', label: 'Image → texte (Florence-2)', phase: 5, real: true, note: 'Florence-2 base · phase 5 · description en anglais'},
  {id: 'img', kind: 'Image', label: 'Texte → image (Janus-Pro-1B)', phase: 6, real: true, note: 'Janus-Pro-1B · phase 6 · WebGPU requis, grisée sans WebGPU · non testé avec de vrais poids'},
];

/* État d'un modèle, lu sur le moteur réel. Jamais simulé. */
function modState(m) {
  if (m.id === 'enc') {
    const p = packById(encActive);
    if (!p) return {code: 'absent', text: 'pack inconnu'};
    if (E.phase === 'loading') return {code: 'chargement', text: 'chargement en cours'};
    if (E.phase === 'error') return {code: 'erreur', text: 'erreur : ' + (E.err || '')};
    if (E.loaded && (E.phase === 'ready' || E.phase === 'busy')) return {code: 'en mémoire', text: p.name + ' · ' + (E.dev?.used === 'webgpu' ? 'WebGPU' : 'WASM')};
    if (isComplete(p)) return {code: 'stocké', text: p.name + ' · téléchargé, non chargé'};
    return {code: 'absent', text: p.name + ' · non téléchargé'};
  }
  if (m.id === 'img') return imgState();
  if (SPEC_TASK[m.id]) return specState(m.id);
  return {code: 'absent', text: 'non implémentée · phase ' + m.phase};
}

function renderModBand() {
  const host = document.getElementById('modCards'); if (!host) return;
  host.innerHTML = MODALITES.map(m => {
    const s = modState(m), ready = s.code === 'en mémoire' || s.code === 'stocké';
    let act = '';
    if (s.code === 'en mémoire') act = '<button type="button" class="mc-act" data-modunload="' + m.id + '">Décharger</button>';
    else if (s.code === 'stocké' && (SPEC_TASK[m.id] || m.id === 'img')) act = '<button type="button" class="mc-act" data-modload="' + m.id + '">Charger</button>';
    return '<div class="modcard' + (ready ? ' ready' : '') + '" title="' + esc(m.note) + '"><b>' + esc(m.label) + '</b><span>état : ' + esc(s.code) + '</span><small>' + esc(s.text) + '</small>' + act + '</div>';
  }).join('');
  /* Phase 7 : récapitulatif de tous les modèles en mémoire, et déchargement global. */
  const loaded = modLoadedList();
  const sum = document.createElement('div'); sum.className = 'modsum';
  sum.innerHTML = '<span>' + (loaded.length ? loaded.length + ' modèle(s) en mémoire : ' + esc(loaded.join(', ')) : 'Aucun modèle en mémoire') +
    '. Mémoire GPU : non accessible depuis le navigateur. Mémoire WASM : voir le panneau RAM.</span>' +
    (loaded.length ? ' <button type="button" class="mc-act" data-modunload="all">Tout décharger</button>' : '');
  host.appendChild(sum);
  host.querySelectorAll('[data-modunload]').forEach(b => b.onclick = () => {
    const id = b.dataset.modunload;
    if (id === 'all') { encUnload(); for (const k of Object.keys(SPEC_TASK)) specUnload(k); imgUnload(); return; }
    if (id === 'enc') encUnload(); else specUnload(id);
  });
  host.querySelectorAll('[data-modload]').forEach(b => b.onclick = () => specLoad(b.dataset.modload));
}

/* Étiquettes d'entrée et de sortie : deux familles, « Sens » (texte, son, image) et « Mains » (outils, données, actions). */
function modInHtml() {
  return '<span class="mod fam">SENS</span><span class="mod on">⌨ Texte</span>' + specItem('stt') + specItem('vis') +
    '<span class="mod fam">DOCS</span>' + ni('docin', 'Documents joints') + ni('vid', 'Vidéo');
}
function modOutHtml(usedLen) {
  return '<span class="mod fam">SENS</span><span class="mod on">● Texte</span>' + specItem('tts') + specItem('img') +
    '<span class="mod fam">MAINS</span><span class="mod ' + (usedLen ? 'on' : 'in') + '" title="Le modèle peut proposer un appel d\'outil en JSON quand au moins un outil est proposé">' + (usedLen ? '● ' : '○ ') + 'Appel d\'outil (JSON)</span>' +
    ni('struct', 'Données structurées') + ni('acto', 'Actions externes');
}

/* =====================================================================
   NEXUS 4.35 · multimodal · phase 1 et 2
   Phase 1 : bande « Modèles spécialisés » (une carte par modèle) et étiquettes Sens / Mains.
   Phase 2 : registre des modèles spécialisés, avec états lus sur le moteur réel.
   Aucun modèle n'est chargé ici. Les modalités sans implémentation sont grisées et n'ont aucune commande.
   ===================================================================== */
const MODALITES = [
  {id: 'enc', kind: 'Embedding', label: 'Encodeur documentaire', phase: 2, real: true, note: 'MiniLM / E5 · déjà en service (phase 2 : lecture de son état)'},
  {id: 'stt', kind: 'STT', label: 'Parole → texte (Whisper)', phase: 3, real: false, note: 'Whisper Tiny · français · phase 3'},
  {id: 'tts', kind: 'TTS', label: 'Texte → parole (Kokoro)', phase: 4, real: false, note: 'Kokoro 82M · repli MMS-TTS fra · phase 4'},
  {id: 'vis', kind: 'Vision', label: 'Image → texte (Florence-2)', phase: 5, real: false, note: 'Florence-2 base · phase 5'},
  {id: 'img', kind: 'Image', label: 'Texte → image (Janus-Pro-1B)', phase: 6, real: false, note: 'WebGPU seulement · phase 6'},
];

/* État d'un modèle, lu sur le moteur réel. Jamais simulé. */
function modState(m) {
  if (!m.real) return {code: 'absent', text: 'à venir · phase ' + m.phase};
  const p = packById(encActive);
  if (!p) return {code: 'absent', text: 'pack inconnu'};
  if (E.phase === 'loading') return {code: 'chargement', text: 'chargement en cours'};
  if (E.phase === 'error') return {code: 'erreur', text: 'erreur : ' + (E.err || '')};
  if (E.loaded && (E.phase === 'ready' || E.phase === 'busy')) return {code: 'en mémoire', text: p.name + ' · ' + (E.dev?.used === 'webgpu' ? 'WebGPU' : 'WASM')};
  if (isComplete(p)) return {code: 'stocké', text: p.name + ' · téléchargé, non chargé'};
  return {code: 'absent', text: p.name + ' · non téléchargé'};
}

function renderModBand() {
  const host = document.getElementById('modCards'); if (!host) return;
  host.innerHTML = MODALITES.map(m => {
    const s = modState(m), ready = m.real && (s.code === 'en mémoire' || s.code === 'stocké');
    const act = m.id === 'enc' && s.code === 'en mémoire' ? '<button type="button" class="mc-act" data-modunload="1">Décharger</button>' : '';
    return '<div class="modcard' + (ready ? ' ready' : '') + '" title="' + esc(m.note) + '"><b>' + esc(m.label) + '</b><span>état : ' + esc(s.code) + '</span><small>' + esc(s.text) + '</small>' + act + '</div>';
  }).join('');
  const u = host.querySelector('[data-modunload]');
  if (u) u.onclick = () => encUnload();
}

/* Étiquettes d'entrée et de sortie : deux familles, « Sens » (texte, son, image) et « Mains » (outils, données, actions). */
function modInHtml() {
  const audio = MODALITES.find(m => m.id === 'stt'), image = MODALITES.find(m => m.id === 'vis');
  const off = (m, label, icon) => '<span class="mod in" title="Non disponible : ' + esc(m.note) + '">○ ' + icon + ' ' + label + '</span>';
  return '<span class="mod fam">SENS</span><span class="mod on">⌨ Texte</span>' + off(audio, 'Son', '🎙') + off(image, 'Image', '🖼') +
    '<span class="mod fam">DOCS</span>' + ni('docin', 'Documents joints') + ni('vid', 'Vidéo');
}
function modOutHtml(usedLen) {
  const audio = MODALITES.find(m => m.id === 'tts'), image = MODALITES.find(m => m.id === 'img');
  const off = (m, label, icon) => '<span class="mod in" title="Non disponible : ' + esc(m.note) + '">○ ' + icon + ' ' + label + '</span>';
  return '<span class="mod fam">SENS</span><span class="mod on">● Texte</span>' + off(audio, 'Son', '🔊') + off(image, 'Image', '🖼') +
    '<span class="mod fam">MAINS</span><span class="mod ' + (usedLen ? 'on' : 'in') + '" title="Le modèle peut proposer un appel d\'outil en JSON quand au moins un outil est proposé">' + (usedLen ? '● ' : '○ ') + 'Appel d\'outil (JSON)</span>' +
    ni('struct', 'Données structurées') + ni('acto', 'Actions externes');
}

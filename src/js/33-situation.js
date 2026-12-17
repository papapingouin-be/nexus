/* La recette décrit les réglages du prochain envoi au modèle de texte. */
const SITU_POS = {
  1: {label: 'Question isolée', harness: false, hist: false},
  2: {label: 'Conversation directe', harness: false, hist: true},
  3: {label: 'Conversation avec harnais', harness: true, hist: true},
  4: {label: 'Consignes sans historique', harness: true, hist: false},
  5: {label: 'Cours et outils', harness: true, hist: false, rag: true, tools: true},
  6: {label: 'Interroger un cours', harness: true, hist: false, rag: true}
};
function situState() {
  const harness = harnessOn();
  return {harness, hist: !!gen.history, rag: harness && ragOn(), tools: harness && offeredTools().length > 0};
}
function situLevel() {
  const state = situState();
  if (state.hist && !histCfg.inject) return 0;
  return Number(Object.keys(SITU_POS).find(k => Object.entries(state).every(([key, val]) => !!SITU_POS[k][key] === val)) || 0);
}
function situBlock(p) {
  if (p.rag && !ragOn()) return 'Sélectionnez un cours indexé dans les ressources.';
  if (p.rag && ragBlocker()) return ragBlocker();
  if (p.tools && !enabledTools().length) return 'Autorisez au moins un outil dans Outils.';
  return '';
}
function situApply(n) {
  const p = SITU_POS[n];
  if (!p || navLocked() || situBlock(p)) return;
  setHarness(p.harness);
  gen.history = p.hist; saveGen();
  if (p.hist) { histCfg.inject = true; saveHistCfg(); }
  if (!p.rag) { RSEL.clear(); saveRsel(); }
  toolCfg.use = {};
  if (p.tools) enabledTools().forEach(t => toolCfg.use[t.name] = true);
  toolSync(); saveTools();
  renderAll();
}
function situSummary(s) {
  const hist = !s.hist ? 'historique en pause' : s.tools || !histCfg.inject ? 'historique enregistré, hors contexte' : 'historique inclus';
  return ['Harnais ' + (s.harness ? 'actif' : 'inactif'), hist, s.rag ? 'RAG actif' : 'sans RAG', s.tools ? 'outils proposés' : 'sans outils'].join(' · ');
}
function situTable() {
  const cur = situLevel(), state = situState();
  const options = Object.entries(SITU_POS).map(([k, p]) => {
    const why = situBlock(p);
    return '<button type="button" data-situ="' + k + '" aria-pressed="' + (+k === cur) + '"' + (navLocked() || why ? ' disabled' : '') + '><b>' +
      p.label + (+k === cur ? ' · actuelle' : '') + '</b><small>' + esc(situSummary(p)) + (why ? '<br>' + esc(why) : '') + '</small></button>';
  });
  return '<div class="situSummary"><strong>Prochain envoi au modèle de texte · ' + (SITU_POS[cur]?.label || 'Personnalisée') + '</strong><br>' +
    esc(situSummary(state)) + (state.rag && ragBlocker() ? '<br>RAG indisponible · ' + esc(ragBlocker()) : '') + '</div>' +
    '<p>Choisissez une recette pour appliquer ses réglages. Mettre l’historique en pause conserve vos échanges.</p>' +
    '<div class="situList">' + options.join('') + '</div><small>Les recettes sans RAG décochent les cours. « Cours et outils » propose tous les outils autorisés.</small>';
}
function situPopup() { popup('Situation de la recette', situTable()); }
function renderSituation() {
  const pill = $('situPill');
  if (pill) {
    pill.title = situSummary(situState());
    pill.innerHTML = 'Situation de la recette <b>' + (SITU_POS[situLevel()]?.label || 'Personnalisée') + '</b>';
  }
  if ($('modal').open && $('modalBody').querySelector('.situList')) $('modalBody').innerHTML = '<h3>Situation de la recette</h3>' + situTable();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-situ]');
  if (b) situApply(+b.dataset.situ);
  else if (e.target.closest('[data-situhelp]')) situPopup();
});

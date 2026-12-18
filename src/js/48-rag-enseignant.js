/* =====================================================================
   NEXUS 6.2 — VUE D'ENSEMBLE DU RAG (enseignant)
   Vue pédagogique de haut niveau : quels cours sont en mémoire, combien de passages,
   et le chemin d'une question jusqu'au modèle. Lit l'index existant (X, collection EMB_COL) sans le modifier.
   Aucune mesure n'est estimée : tout chiffre vient de l'index ; à défaut, « — ».
   ===================================================================== */
function renderRagOverview() {
  const box = $('ragOverview'); if (!box) return;
  const docs = colDocs(EMB_COL), chunks = colChunks(EMB_COL);
  const per = new Map(); for (const c of chunks) per.set(c.doc, (per.get(c.doc) || 0) + 1);
  const dim = X.meta.encoder?.dim, nDocs = docs.length, nChunks = chunks.length;
  const list = nDocs
    ? '<ul class="ragDocs">' + docs.map(d => '<li><b>' + esc(d.name || 'Sans nom') + '</b><span>' +
        (per.get(d.id) ?? 0) + ' passage' + ((per.get(d.id) ?? 0) > 1 ? 's' : '') + '</span></li>').join('') + '</ul>'
    : '<p class="mini">Aucun cours n’est encore en mémoire. Importez un support, puis indexez-le.</p>';
  const step = (n, t, v) => '<div class="ragStep"><span class="ragNum">' + n + '</span><b>' + t + '</b><small>' + v + '</small></div>';
  box.innerHTML =
    '<section class="nxPanel ragOverview"><h2>Votre RAG · vue d’ensemble</h2>' +
    '<div class="ragKpis"><div><b>' + nDocs + '</b><small>cours en mémoire</small></div>' +
    '<div><b>' + nChunks + '</b><small>passages</small></div>' +
    '<div><b>' + (dim || '—') + '</b><small>dimensions par vecteur</small></div></div>' +
    list +
    '<div class="ragFlow">' +
      step(1, 'Cours', nDocs ? nDocs + ' document' + (nDocs > 1 ? 's' : '') : 'à importer') +
      step(2, 'Passages', nChunks ? nChunks + ' morceau' + (nChunks > 1 ? 'x' : '') : 'à découper') +
      step(3, 'Vecteurs', dim ? dim + ' nombres chacun' : 'à encoder') +
      step(4, 'Question', 'les passages les plus proches sont donnés au modèle') +
    '</div>' +
    '<p class="mini">Chaque question est transformée en vecteur, comparée aux passages, puis les meilleurs passages sont ajoutés au contexte du modèle. Les chiffres viennent de l’index, sans estimation.</p>' +
    '</section>';
}

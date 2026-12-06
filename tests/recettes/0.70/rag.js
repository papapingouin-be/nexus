
/* =====================================================================
   0.70 — RAG
   requête → encodeur (rôle « query ») → similarité avec chaque passage de l'index → top-k au-dessus du seuil
   → composition du prompt dans le worker LLM, passage par passage, tant que le budget de tokens (compté par
   le tokenizer du LLM) le permet → inférence ordinaire. Les poids du LLM ne changent pas.
   ===================================================================== */
const DEFAULT_RAG = {on: false, k: 3, min: 0.2, budget: 400,
  instruction: 'Answer the question using only the sources below. Cite the source numbers like [1]. If the sources do not contain the answer, say that you do not know.'};
let rag = {...DEFAULT_RAG};
try { Object.assign(rag, JSON.parse(localStorage.getItem('nexus.rag') || '{}')); } catch {}
const saveRag = () => { try { localStorage.setItem('nexus.rag', JSON.stringify(rag)); } catch {} };
let CMP = null;                 // comparaison avec / sans RAG en cours ou terminée
function ragBlocker() {
  if (!E.loaded) return 'aucun encodeur chargé (vue Embedding)';
  if (E.phase !== 'ready') return 'encodeur occupé';
  if (!X.chunks.length) return 'index vide (vue Index)';
  const c = idxCompat(); if (!c.ok) return c.why;
  return null;
}
/* Étape de recherche, exécutée dans la page avant l'envoi au worker LLM. */
async function ragRetrieve(question) {
  const t0 = performance.now();
  const [qr] = await encEmbed([question], {role: 'query'});
  const t1 = performance.now();
  const s = searchIndex(qr.vec, rag.k, rag.min);
  const ranked = s.all.slice(0, Math.max(10, rag.k)).map((x, i) => ({rank: i + 1, id: x.c.id, doc: docOf(x.c.doc)?.name || '?', n: x.c.n, start: x.c.start, end: x.c.end, s: x.s,
    state: i >= rag.k ? 'hors top-k' : x.s < rag.min ? 'sous le seuil' : 'candidat'}));
  const cand = ranked.filter(x => x.state === 'candidat').map(x => ({...x, text: chunkText_(X.chunks.find(c => c.id === x.id))}));
  return {question, prefix: X.meta.encoder.prefixQuery, qvec: qr.vec, qT: qr.T, embMs: t1 - t0, searchMs: s.ms, n: s.n, ranked, cand, k: rag.k, min: rag.min, budget: rag.budget, instruction: rag.instruction, enc: X.meta.encoder.name};
}
function onRagComposed(d) {
  if (!R || !R.rag) return;
  R.rag.composed = d;
  for (const x of d.inc) { const c = R.rag.cand[x.i]; c.state = 'injecté'; c.label = x.label; c.tok = x.tok; const r = R.rag.ranked.find(y => y.id === c.id); if (r) { r.state = 'injecté'; r.label = x.label; r.tok = x.tok; } }
  for (const x of d.exc) { const c = R.rag.cand[x.i]; c.state = 'dépasse le budget'; c.tok = x.tok; const r = R.rag.ranked.find(y => y.id === c.id); if (r) { r.state = 'dépasse le budget'; r.tok = x.tok; } }
  trace('rag', {inc: d.inc.length, exc: d.exc.length, used: d.used, budget: d.budget});
  fly(d.inc.length + ' passage(s) · ' + d.used + ' tok', 'ragBar', 'tokBar', 'ctx', 650);
  renderRag();
}
function renderRag() {
  const b = $('ragBody'); if (!b) return;
  const why = ragBlocker();
  $('ragToggle').textContent = 'RAG : ' + (rag.on ? 'activé' : 'désactivé'); $('ragToggle').classList.toggle('on', rag.on);
  $('ragToggle').disabled = isBusy(); $('ragCompare').disabled = S.phase !== 'ready' || !!why;
  $('ragCompare').title = why ? 'Comparaison impossible : ' + why : 'Même question, sans puis avec RAG, en greedy';
  $('ragBar').classList.toggle('off', !rag.on);
  const r = R && R.rag;
  if (r && r.composed) {
    const c = r.composed;
    b.innerHTML = r.ranked.slice(0, 5).map(x => '<span class="chip ' + (x.state === 'injecté' ? 'ctx' : 'ghost') + '" title="' + esc(x.doc + ' #' + x.n + ' · ' + x.state) + '">' + (x.label ? '[' + x.label + '] ' : '') + x.s.toFixed(2) + '</span>').join('');
    $('ragNote').innerHTML = 'requête ' + r.qT + ' tok → ' + r.qvec.length + ' dim · ' + r.n + ' passages comparés · ' + c.inc.length + ' injecté(s), ' + c.used + ' / ' + c.budget + ' tok ' + T.obs + (c.exc.length ? ' · ' + c.exc.length + ' hors budget' : '') + ' — cliquer pour le détail';
  } else if (r) { b.innerHTML = '<span class="chip ghost">recherche…</span>'; $('ragNote').textContent = 'encodage de la requête et recherche dans l\'index'; }
  else if (rag.on) { b.innerHTML = why ? '<span class="chip ghost">indisponible</span>' : '<span class="chip ghost">prêt</span>'; $('ragNote').textContent = why ? 'RAG indisponible : ' + why : 'top-' + rag.k + ' · seuil ' + rag.min + ' · budget ' + rag.budget + ' tokens · ' + X.chunks.length + ' passages indexés (' + (X.meta.encoder?.name || '?') + ')'; }
  else { b.innerHTML = '<span class="chip ghost">désactivé</span>'; $('ragNote').textContent = 'génération sans documents : le modèle ne dispose que de ses poids'; }
  // Sources sous la réponse
  const sl = $('srcLine');
  if (r && r.composed) {
    const inj = r.cand.filter(x => x.state === 'injecté');
    sl.hidden = false;
    sl.innerHTML = '<b>Sources injectées</b> ' + T.obs + ' : ' + (inj.length ? inj.map(x => '[' + x.label + '] ' + esc(x.doc) + ' §' + x.n + ' (' + x.s.toFixed(2) + ')').join(' · ') : 'aucune (rien au-dessus du seuil ou du budget) : le modèle a reçu « Sources: none found. »');
  } else sl.hidden = true;
}
function openRag() {
  const r = R && R.rag; const why = ragBlocker();
  const set = '<h4>Réglages</h4><label>Activer le RAG <input type="checkbox" id="rOn" ' + (rag.on ? 'checked' : '') + '><small>' + (why ? 'indisponible : ' + esc(why) : 'encodeur et index compatibles') + '</small></label>' +
    '<label>Passages candidats (top-k) <input type="number" id="rK" min="1" max="10" value="' + rag.k + '"><small>les k passages les plus proches de la requête</small></label>' +
    '<label>Seuil de similarité <input type="number" id="rMin" min="-1" max="1" step="0.05" value="' + rag.min + '"><small>en dessous, un passage n\'est pas proposé. Un score ne prouve pas que la réponse est dans le passage.</small></label>' +
    '<label>Budget de contexte (tokens) <input type="number" id="rBud" min="0" max="6000" step="50" value="' + rag.budget + '"><small>tokens du LLM réservés aux passages, comptés par son tokenizer ; réduit si la fenêtre de contexte l\'exige</small></label>' +
    '<p>Consigne placée avant les sources (anglais : SmolLM2 est un modèle anglophone) :</p><textarea id="rIns" style="height:64px;flex:none">' + esc(rag.instruction) + '</textarea><p><button id="rSave">Enregistrer</button> <button id="rReset">Valeurs par défaut</button></p>';
  if (!r) { popup('RAG · génération augmentée par recherche', set + '<p class="muted">Aucun run avec RAG pour l\'instant.</p>' + ragLearn()); bindRagSet(); return; }
  const c = r.composed;
  const rows = r.ranked.map(x => '<tr class="' + (x.state === 'injecté' ? 'inj' : '') + '"><td>' + x.rank + '</td><td><span class="scb"><i style="width:' + Math.max(0, 100 * x.s).toFixed(0) + '%"></i></span> ' + x.s.toFixed(4) + '</td><td>' + esc(x.doc) + ' §' + x.n + ' <span class="muted">[' + x.start + '–' + x.end + '[</span></td><td>' + (x.tok ?? '—') + '</td><td>' + (x.label ? '[' + x.label + '] ' : '') + esc(x.state) + '</td></tr>').join('');
  popup('RAG · run n°' + R.no, '<h4>1. Requête ' + T.obs + '</h4><p><code>' + esc((r.prefix || '') + r.question) + '</code> → ' + r.qT + ' tokens de l\'encodeur → vecteur ' + r.qvec.length + ' dim (' + esc(r.enc) + ') · encodage ' + fmt(r.embMs, 1) + ' ms</p><div class="vbars" style="height:40px">' + vecBars(r.qvec, 96) + '</div>' +
    '<h4>2. Recherche ' + T.obs + '</h4><p>Produit scalaire avec ' + r.n + ' passages (vecteurs normalisés : = cosinus) en ' + fmt(r.searchMs, 2) + ' ms · top-' + r.k + ' · seuil ' + r.min + '</p><table class="ragt"><tr><th>rang</th><th>score</th><th>passage</th><th>tokens LLM</th><th>état</th></tr>' + rows + '</table>' +
    (c ? '<h4>3. Budget de contexte ' + T.obs + '</h4><p>Consigne et question : ' + c.base + ' tokens (gabarit inclus) · passages injectés : <b>' + c.used + '</b> / budget ' + c.budget + ' tokens' + (c.budget < r.budget ? ' (réduit de ' + r.budget + ' pour tenir dans la fenêtre : ' + (S.limit || '?') + ' − ' + gen.max + ' sortie max − ' + c.base + ')' : '') + ' · prompt total : <b>' + c.total + '</b> tokens' + (S.limit ? ' / fenêtre ' + S.limit : '') + '</p><div class="stack">' + [[c.base, 'var(--amber)', 'consigne, question, gabarit'], [c.used, 'var(--green)', 'passages']].map(([v, col, n]) => '<i style="width:' + (100 * v / Math.max(1, S.limit || c.total)) + '%;background:' + col + '" title="' + n + ' · ' + v + ' tokens"></i>').join('') + '</div>' +
      '<h4>4. Message envoyé au LLM ' + T.obs + '</h4><pre>' + esc(c.content) + '</pre>' + (R.templ ? '<details><summary>Texte complet après gabarit (' + (R.templCount ?? '?') + ' tokens)</summary><pre>' + esc(R.templ) + '</pre></details>' : '') : '<p>Composition en cours…</p>') +
    set + ragLearn());
  bindRagSet();
}
const ragLearn = () => '<h4>À retenir</h4><ul><li>Le RAG ne modifie pas le modèle : il <b>ajoute du texte</b> au prompt. Le LLM lit les passages comme le reste de sa demande.</li><li>La recherche compare des vecteurs produits par un <b>autre modèle</b> (l\'encodeur). Un bon score signifie « sens proche », pas « contient la réponse ».</li><li>Les passages consomment des tokens : moins de place pour la question, la réponse, et un prefill plus long.</li><li>Le RAG <b>ne garantit pas</b> l\'absence d\'hallucination : le modèle peut ignorer, mal lire ou mélanger les sources. Vérifier avec « ⇄ Comparer » et les sources affichées.</li></ul>';
function bindRagSet() {
  const save = () => { rag = {on: $('rOn').checked, k: Math.max(1, Math.min(10, Number($('rK').value) || 3)), min: Math.max(-1, Math.min(1, Number($('rMin').value))), budget: Math.max(0, Math.min(6000, Number($('rBud').value) || 0)), instruction: $('rIns').value.trim() || DEFAULT_RAG.instruction}; saveRag(); renderRag(); hint('Réglages RAG enregistrés.'); };
  $('rSave').onclick = () => { save(); $('modal').close(); };
  $('rReset').onclick = () => { rag = {...DEFAULT_RAG, on: rag.on}; saveRag(); renderRag(); openRag(); };
}
/* Comparaison : même question, même session, sélection greedy (déterministe), sans puis avec RAG. */
function startCompare() {
  if (S.phase !== 'ready' || ragBlocker()) return;
  const text = $('prompt').value.trim(); if (!text) { hint('Demande vide.', 'warn'); return; }
  CMP = {q: text, runs: [], sample: gen.sample, t: Date.now(), active: true};
  gen.sample = false;
  hint('Comparaison : 1/2 sans RAG (greedy)…');
  startRun({rag: false, cmp: true});
}
function cmpSnapshot(r) { return {no: r.no, rag: !!r.rag, text: r.text, end: r.end, n: r.outIds.length, prompt: r.promptIds.length, ttft: r.tFirst != null ? r.tFirst - r.t0 : null, prefill: r.prefill ? r.prefill.ms : null, sources: r.rag ? r.rag.cand.filter(x => x.state === 'injecté').map(x => '[' + x.label + '] ' + x.doc + ' §' + x.n + ' (' + x.s.toFixed(2) + ')') : [], used: r.rag?.composed?.used ?? 0}; }
function cmpAfterRun() {
  if (!CMP || !CMP.active || !R || !R.cmp) return;
  if (R.end === 'arrêt' || R.end === 'refus' || R.end === 'erreur' || R.end === 'arrêt forcé') { cmpAbort('run n°' + R.no + ' terminé par « ' + R.end + ' »'); return; }
  CMP.runs.push(cmpSnapshot(R));
  if (CMP.runs.length === 1) { hint('Comparaison : 2/2 avec RAG (greedy)…'); setTimeout(() => { if (CMP && CMP.active && S.phase === 'ready') startRun({rag: true, cmp: true}); }, 200); }
  else { gen.sample = CMP.sample; CMP.active = false; hint('Comparaison terminée : sans RAG ' + CMP.runs[0].n + ' IDs, avec RAG ' + CMP.runs[1].n + ' IDs.'); openCompare(); }
}
function cmpAbort(why) { if (!CMP || !CMP.active) return; gen.sample = CMP.sample; CMP.active = false; CMP.aborted = why; hint('Comparaison interrompue : ' + why, 'warn'); }
function openCompare() {
  if (!CMP || CMP.runs.length < 2) { popup('Comparaison', '<p>Aucune comparaison terminée.</p>'); return; }
  const [a, b] = CMP.runs;
  const col = x => '<td style="vertical-align:top;width:50%"><pre style="max-height:34vh">' + esc(x.text || '∅') + '</pre><p class="muted">run n°' + x.no + ' · prompt ' + x.prompt + ' tokens' + (x.rag ? ' (dont passages ' + x.used + ')' : '') + ' · ' + x.n + ' IDs générés · fin « ' + esc(x.end) + ' » · TTFT ' + (x.ttft != null ? fmt(x.ttft, 0) + ' ms' : '—') + ' · prefill ' + (x.prefill != null ? fmt(x.prefill, 0) + ' ms' : '—') + '</p>' + (x.rag ? '<p><b>Sources :</b> ' + (x.sources.length ? esc(x.sources.join(' · ')) : 'aucune') + '</p>' : '') + '</td>';
  popup('Avec ou sans RAG · « ' + CMP.q.slice(0, 60) + ' »', '<p>Même modèle, même session, même question, sélection <b>greedy</b> (déterministe) pour les deux runs ' + T.obs + '. Seul le prompt change.</p><table><tr><th>Sans RAG</th><th>Avec RAG</th></tr><tr>' + col(a) + col(b) + '</tr></table>' +
    '<p class="muted">À vérifier par vous : la réponse avec RAG est-elle soutenue par les sources citées ? Une réponse fausse peut citer une source ; une question sans réponse dans le corpus doit conduire à « je ne sais pas ». NEXUS ne juge pas l\'exactitude.</p>');
}

"""Construit nexus-v0.50.html à partir de nexus-v0.33.html (inchangé) et des fragments src/emb.*."""
import sys, re
SRC, OUT, D = sys.argv[1], sys.argv[2], '/home/user/work/src/'
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, (n, old[:90])
    s = s.replace(old, new)

# Version
rep('<title>NEXUS · 0.33</title>', '<title>NEXUS · 0.50</title>')
rep('/* NEXUS 0.33 — feuille de style unique', '/* NEXUS 0.50 — feuille de style unique')
rep('letter-spacing:1px;color:var(--dim)">0.33</small>', 'letter-spacing:1px;color:var(--dim)">0.50</small>')
rep('<span>LOCAL · NEXUS 0.33</span>', '<span>LOCAL · NEXUS 0.50</span>')
rep('   NEXUS 0.33 — laboratoire pédagogique local', '   NEXUS 0.50 — laboratoire pédagogique local')
rep("const VERSION = '0.33';", "const VERSION = '0.50';")

# Navigation : la vue Embedding fonctionne réellement (session encodeur), elle entre dans la navigation.
rep('<button data-mode="acquire">Téléchargement</button></nav>', '<button data-mode="embed">Embedding</button><button data-mode="acquire">Téléchargement</button></nav>')

# CSS
css = open(D + 'emb.css', encoding='utf-8').read()
rep('@media (max-width:999px){', css + '\n@media (max-width:999px){\n .view{grid-template-rows:none}\n header{height:auto;flex-wrap:wrap;padding:4px 12px}\n .epipe,.ipipe{grid-template-columns:minmax(0,1fr);gap:6px}.ecells{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}')

# HTML de la vue
rep('<main id="viewAcq" hidden>', open(D + 'emb.html', encoding='utf-8').read() + '\n<main id="viewAcq" hidden>')

# Catalogue : encodeurs avec licence, modèle de base, réglages issus de la carte du modèle.
rep("""  mkPack('minilm', 'MiniLM-L6 · INT8', 'Embedding', 'Xenova/all-MiniLM-L6-v2', 'model_quantized.onnx', 'EN', 'acquisition seulement (V0.5x)'),
  mkPack('e5small', 'Multilingual E5-small · INT8', 'Embedding', 'Xenova/multilingual-e5-small', 'model_quantized.onnx', 'FR / EN', 'acquisition seulement (V0.5x)'),""",
"""  /* Encodeurs documentaires (0.50). Vérifié en ligne le 4 décembre 2026 : URL des dépôts, fichiers onnx/, licences, réglages de la carte du modèle de base.
     Les dépôts Xenova n'ont pas de dossier 1_Pooling : le pooling est fixé ici d'après la carte du modèle de base. */
  {...mkPack('minilm', 'MiniLM-L6 v2', 'Embedding', 'Xenova/all-MiniLM-L6-v2', 'model_quantized.onnx', 'EN', 'encodeur 384 dim · vecteurs vérifiés sur poids réels FP32'), alt: ['model.onnx'],
   enc: {pooling: 'mean', normalize: true, maxTokens: 256, prefix: {}, license: 'Apache-2.0', base: 'sentence-transformers/all-MiniLM-L6-v2', src: 'carte : 256 word pieces, moyenne, L2',
     status: 'vecteurs testés sur les poids réels (FP32) ; fichier INT8 du dépôt non testé ici'}},
  {...mkPack('e5small', 'E5-small multilingue', 'Embedding', 'Xenova/multilingual-e5-small', 'model_quantized.onnx', 'FR / EN', 'encodeur 384 dim · préfixes query/passage · non testé sur poids réels'), alt: ['model.onnx'],
   enc: {pooling: 'mean', normalize: true, maxTokens: 512, prefix: {query: 'query: ', passage: 'passage: '}, license: 'MIT (modèle de base ; pas de licence affichée sur le dépôt Xenova)', base: 'intfloat/multilingual-e5-small', src: 'carte : 512 tokens, moyenne, L2, préfixes',
     status: 'chemin testé sur un pack de test ; poids réels NON EXÉCUTÉ'}},""")

# Fichiers de poids alternatifs (FP32) acceptés pour les encodeurs.
rep("const fileOf = (p, n) => packFiles(p).get(basename(n));",
    "const fileOf = (p, n) => packFiles(p).get(basename(n));\n/* Un pack encodeur est complet avec la version INT8 du catalogue OU la version FP32 (model.onnx) du même dépôt. */\nconst hasFile = (p, n) => fileOf(p, n)?.size > 0 || (!!p.alt && n.endsWith('.onnx') && p.alt.some(a => fileOf(p, a)?.size > 0));")
rep("const packBytes = p => p.urls.reduce((s, [n]) => s + (fileOf(p, n)?.size || 0), 0);",
    "const packBytes = p => [...new Set([...p.urls.map(([n]) => basename(n)), ...(p.alt || [])])].reduce((s, n) => s + (fileOf(p, n)?.size || 0), 0);")
rep("const isComplete = p => p.urls.every(([n]) => fileOf(p, n)?.size > 0);", "const isComplete = p => p.urls.every(([n]) => hasFile(p, n));")
rep("const isPresent = p => p.urls.some(([n]) => fileOf(p, n)?.size > 0);", "const isPresent = p => p.urls.some(([n]) => hasFile(p, n));")
rep("const missingFor = p => [...p.urls.filter(([n]) => !(fileOf(p, n)?.size > 0)).map(([n]) => basename(n)),",
    "const missingFor = p => [...p.urls.filter(([n]) => !hasFile(p, n)).map(([n]) => basename(n)),")
rep("  for (const [path] of p.urls) { const n = basename(path); try {",
    "  for (const n of [...p.urls.map(([u]) => basename(u)), ...(p.alt || [])]) { try {")
rep("""function importFiles(list, packId) {
  if (S.phase === 'loading' || S.phase === 'running' || S.loaded || dl.busy) return;
  const p = packById(packId) || packById('smol'); const m = packFiles(p); let n = 0, ignored = [];""",
"""function importFiles(list, packId) {
  const p = packById(packId) || packById('smol');
  if (dl.busy || (p.kind === 'Embedding' ? (E.loaded || encBusy()) : (S.phase === 'loading' || S.phase === 'running' || S.loaded))) return;
  const m = packFiles(p); let n = 0, ignored = [];""")
rep("    else if (p.kind !== 'Runtime' && p.urls.some(([u]) => basename(u) === f.name)) { m.set(f.name, f); n++; }",
    "    else if (p.kind !== 'Runtime' && (p.urls.some(([u]) => basename(u) === f.name) || (p.alt || []).includes(f.name))) { m.set(f.name, f); n++; }")
rep("function autoSelect() { const a = packById(activeId); if (!a || !isComplete(a)) { const c = PACKS.find(p => p.kind === 'LLM' && isComplete(p)); if (c) activeId = c.id; } }",
    "function autoSelect() {\n  const a = packById(activeId); if (!a || !isComplete(a)) { const c = PACKS.find(p => p.kind === 'LLM' && isComplete(p)); if (c) activeId = c.id; }\n  const e = packById(encActive); if (!E.loaded && (!e || !isComplete(e))) { const c = PACKS.find(p => p.kind === 'Embedding' && isComplete(p)); if (c) encActive = c.id; }\n}")

# Animations : utilisables dans toutes les vues (un paquet n'est dessiné que si ses deux extrémités sont visibles).
rep("function later(fn, ms) { const e = flowEpoch; setTimeout(() => { if (e === flowEpoch && S.view === 'infer') fn(); }, ms); }",
    "function later(fn, ms) { const e = flowEpoch, v = S.view; setTimeout(() => { if (e === flowEpoch && S.view === v) fn(); }, ms); }")
rep("  if (!gen.anim || S.view !== 'infer') return;\n  const shell = $('anim');", "  if (!gen.anim) return;\n  const shell = $('anim');")

# Vues
rep("""  S.view = v; cancelFlow();
  $('viewInfer').hidden = v !== 'infer'; $('viewAcq').hidden = v !== 'acquire';""",
"""  S.view = v; cancelFlow();
  $('viewInfer').hidden = v !== 'infer'; $('viewAcq').hidden = v !== 'acquire'; $('viewEmb').hidden = v !== 'embed';""")
rep("function renderAll() { renderHeader(); renderStorage(); renderRam(); renderCpu(); renderTokens(); renderMetrics(); renderControls(); if (S.view === 'acquire') renderAcq(); }",
    "function renderAll() { renderHeader(); renderStorage(); renderRam(); renderCpu(); renderTokens(); renderMetrics(); renderControls(); if (S.view === 'acquire') renderAcq(); renderEmb(); }")
rep("document.querySelectorAll('#modes button').forEach(b => { b.classList.toggle('on', b.dataset.mode === S.view); b.disabled = isBusy() || dl.busy; });",
    "document.querySelectorAll('#modes button').forEach(b => { b.classList.toggle('on', b.dataset.mode === S.view); b.disabled = isBusy() || dl.busy || encBusy(); });")
rep("function switchView(v) {\n  if (isBusy() || dl.busy) return;", "function switchView(v) {\n  if (isBusy() || dl.busy || encBusy()) return;")

# Gestionnaire de stockage : encodeurs sélectionnables, import permis pendant qu'un LLM est chargé.
rep("""      (p.kind === 'LLM' ? '<button data-use="' + p.id + '" ' + (S.loaded || isBusy() ? 'disabled' : '') + '>' + (activeId === p.id ? '● actif' : 'Sélectionner') + '</button> ' : '') +
      '<button data-imp="' + p.id + '" ' + (S.loaded || isBusy() ? 'disabled' : '') + '>Importer</button> <button data-dl="' + p.id + '">Télécharger…</button></td></tr>';""",
"""      (p.kind === 'LLM' ? '<button data-use="' + p.id + '" ' + (S.loaded || isBusy() ? 'disabled' : '') + '>' + (activeId === p.id ? '● actif' : 'Sélectionner') + '</button> ' : '') +
      (p.kind === 'Embedding' ? '<button data-enc-use="' + p.id + '" ' + (E.loaded || encBusy() ? 'disabled' : '') + '>' + (encActive === p.id ? '● encodeur actif' : 'Sélectionner') + '</button> ' : '') +
      '<button data-imp="' + p.id + '" ' + ((p.kind === 'Embedding' ? E.loaded || encBusy() : S.loaded || isBusy()) ? 'disabled' : '') + '>Importer</button> <button data-dl="' + p.id + '">Télécharger…</button></td></tr>';""")
rep("  document.querySelectorAll('[data-use]').forEach(b => b.onclick = () => { activeId = b.dataset.use; renderAll(); openStorage(); });",
    "  document.querySelectorAll('[data-use]').forEach(b => b.onclick = () => { activeId = b.dataset.use; renderAll(); openStorage(); });\n  document.querySelectorAll('[data-enc-use]').forEach(b => b.onclick = () => { encActive = b.dataset.encUse; renderAll(); openStorage(); });")
rep("Disposition attendue : runtime et SmolLM2 135M à la racine du dossier ; autres packs dans un sous-dossier nommé par leur identifiant (smol360, qwen05…).",
    "Disposition attendue : runtime et SmolLM2 135M à la racine du dossier ; autres packs dans un sous-dossier nommé par leur identifiant (smol360, qwen05, minilm, e5small…). Un encodeur accepte <code>model_quantized.onnx</code> (INT8, catalogue) ou <code>model.onnx</code> (FP32) du même dépôt.")

# Vue téléchargement : charger un encodeur depuis la vue d'acquisition.
rep("  $('acqLoad').disabled = dl.busy || !!S.loaded || p.kind !== 'LLM' || !isComplete(p) || !runtimeReady();",
    "  $('acqLoad').disabled = dl.busy || !isComplete(p) || !runtimeReady() || (p.kind === 'LLM' ? !!S.loaded : p.kind === 'Embedding' ? !!E.loaded || encBusy() : true);")
rep("$('acqLoad').onclick = () => { activeId = selectedAcq; switchView('infer'); loadModel(); };",
    "$('acqLoad').onclick = () => { const p = packById(selectedAcq); if (p.kind === 'Embedding') { encActive = p.id; switchView('embed'); encLoad(); } else { activeId = selectedAcq; switchView('infer'); loadModel(); } };")
rep("Seul SmolLM2 135M Q4 est la référence du projet. Les autres entrées sont <b>non vérifiées</b> : fichiers, compatibilité et licence à contrôler avant usage.",
    "SmolLM2 135M Q4 est la référence du projet pour la génération. Les encodeurs MiniLM et E5 ont leurs URL et licences vérifiées (voir Embedding → Catalogue encodeurs). Les autres LLM restent <b>non vérifiés</b>.")

# Registre des mesures : la session encodeur a ses propres lignes.
rep("  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');",
"""  add('Encodeur', 'Encodeur en RAM', E.loaded ? E.info.name + ' · ' + E.info.weight : null, 'obs', 'session encodeur indépendante (autre worker)');
  add('Encodeur', 'Chargement (Charger → prêt)', E.loadMs != null && E.loaded ? fmt(E.loadMs / 1000, 2) + ' s' : null, 'obs', 'clic Charger → message « ready » du worker encodeur', 'page');
  add('Encodeur', 'Capacité WASM du worker encodeur', E.wasm != null ? fmt(E.wasm, 0) + ' o' : null, 'obs', 'WebAssembly.Memory.buffer.byteLength du worker encodeur (distincte de celle du LLM)', 'worker');
  add('Encodeur', 'Paramètres de l\\'encodeur', E.info?.params ? fmt(E.info.params.total, 0) : null, 'est', 'formule BERT sur config.json, sans pooler');
  if (E.last) { const r0 = E.last.res[E.sel]; add('Encodeur', 'Dernier encodage', E.last.res.length + ' texte(s) · ' + fmt(E.last.ms, 1) + ' ms', 'obs', 'clic ▶ Encoder → dernier vecteur reçu', 'page'); add('Encodeur', 'Passage du texte sélectionné', fmt(r0.ms.fwd, 2) + ' ms · ' + r0.T + ' tokens', 'obs', 'durée de model(…) dans le worker encodeur', 'worker'); }
  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');""")

# Comprendre : distinguer embedding interne et embedding documentaire.
rep("    '<h4>Ce qui ne se passe pas</h4>",
    "    '<h4>Deux « embeddings » différents</h4><p>L\\'<b>embedding interne</b> du LLM est une table : un ID → une ligne de ' + (a ? a.hidden : 'd') + ' nombres, à l\\'entrée du réseau. L\\'<b>embedding documentaire</b> (vue Embedding) est le résultat d\\'un autre modèle, un encodeur : un texte entier → un seul vecteur, comparable par similarité cosinus. Les deux n\\'ont ni les mêmes poids, ni le même tokenizer.</p>' +\n    '<h4>Ce qui ne se passe pas</h4>")

# Code JS de l'encodeur et liaisons
js = open(D + 'emb.js', encoding='utf-8').read()
rep("""/* =====================================================================
   LIAISONS
   ===================================================================== */""", js + """
/* =====================================================================
   LIAISONS
   ===================================================================== */
$('eBtnLoad').onclick = e => { e.stopPropagation(); E.loaded ? encUnload() : encLoad(); };
$('eBtnManage').onclick = e => { e.stopPropagation(); importTarget = encActive; openStorage(); };
$('eStorage').onclick = () => { importTarget = encActive; openStorage(); };
$('eRun').onclick = embRun;
$('eTexts').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); embRun(); } });
$('eExamples').onclick = () => { if (encBusy()) return; $('eTexts').value = EMB_EXAMPLES.en.join('\\n'); embHint('Exemples chargés : deux définitions proches, une phrase sans rapport, une traduction française, un fait. ▶ Encoder.'); };
$('eCard').onclick = openEncCard; $('eBtnVec').onclick = openEmbVectors; $('eBtnArch').onclick = openEncArch;
$('eCellW').onclick = openEncArch; $('eCellVec').onclick = openEmbVectors; $('eCellCfg').onclick = openEncCard; $('eHidSt').onclick = openEmbVectors; $('eVecSt').onclick = openEmbVectors; $('eTokSt').onclick = openEmbVectors;""")
open(OUT, 'w', encoding='utf-8').write(s)
print('ok', len(s))

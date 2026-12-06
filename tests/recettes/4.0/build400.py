# NEXUS 4.0 = 3.12 + réorganisation : bibliothèque de textes persistante (Documents), atelier Embedding fusionné avec l'Index
# (découpage → vectorisation → indexation → collections), base vectorielle v2 en collections avec sauvegarde/migration/restauration,
# carte RESSOURCES DU MODÈLE dans Inférence (collections + outils, flux réels). L'onglet Index disparaît du menu.
import sys, json, re, os, hashlib
SRC, OUT, I18N_IN, I18N_OUT = sys.argv[1:5]
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src400')
h = open(SRC, encoding='utf-8').read()
def rep(old, new, n=1):
    global h
    assert h.count(old) == n, (h.count(old), old[:110]); h = h.replace(old, new)
def cut(a, b, new):   # remplace de a (inclus) à b (exclu)
    global h
    i = h.index(a); assert h.count(a) == 1, a[:80]; j = h.index(b, i); h = h[:i] + new + h[j:]
def delfn(name):
    global h
    for pre in ('\nasync function ' + name + '(', '\nfunction ' + name + '('):
        if h.count(pre) == 1:
            i = h.index(pre); j = h.index('\n}\n', i); body = h[i + 1:j + 2]
            assert '\nfunction ' not in body and '\nasync function ' not in body and '\nconst ' not in body and '\nlet ' not in body, (name, body[:200])
            h = h[:i] + h[j + 2:]; return
    raise AssertionError('fonction introuvable ' + name)
src = lambda n: open(os.path.join(D, n), encoding='utf-8').read()

# ---------------- CSS ----------------
i = h.index('</style>'); h = h[:i] + src('style.css') + h[i:]

# ---------------- Menu : l'onglet Index disparaît ----------------
rep('<button data-mode="index">Index</button>', '')

# ---------------- Inférence : RESSOURCES DU MODÈLE ----------------
cut('  <section class="box" id="ragSk">', '\n  </div>\n\n </div>\n\n <section class="box" id="cpuBox">',
'''  <section class="box" id="ragSk"><span class="ttl">◈ RESSOURCES DU MODÈLE</span><span class="meta" id="resMeta">—</span>
   <div class="res2">
    <div class="rescol" id="resK"><div class="rh"><b>CONNAISSANCES · RAG</b><button type="button" id="ragLink" title="Réglages RAG, passages retrouvés et injectés">⚙</button></div><div class="rtree" id="resCols"></div></div>
    <div class="rescol" id="resT"><div class="rh"><b>OUTILS · SIMULATION MCP</b><button type="button" id="resToolLink" title="Atelier des outils (vue Outils)">⚙</button></div><div class="rtree" id="resTools"></div></div>
   </div>
   <div class="rleg" id="resLeg"></div>
   <div class="rflow" id="rfRag" hidden></div>
   <div class="rflow" id="rfTool" hidden></div>
   <button id="ragToggle" type="button" hidden>○ RAG</button>
  </section>''')

# ---------------- Documents ----------------
rep('<span class="ttl">▤ DOCUMENTS · état du traitement</span>', '<span class="ttl">▤ BIBLIOTHÈQUE DE TEXTES · persistante</span>')
rep('<span class="ttl">▦ TRAITEMENT · fichier → outil → texte → prêt</span>', '<span class="ttl">▦ TRAITEMENT · fichier → conversion → texte → bibliothèque</span>')
rep('<div class="stg" id="dS2"><h4><span>2 · OUTIL</span></h4><div class="big" id="dV2">—</div><small id="dN2">lecture UTF-8, pdf.js ou OCR</small></div>',
    '<div class="stg" id="dS2"><h4><span>2 · CONVERSION</span><i class="t obs">OBS</i></h4><div class="big" id="dV2">—</div><div id="dBr"></div><small id="dN2">branche réellement prise</small></div>')
rep('<div class="stg" id="dS4"><h4><span>4 · PRÊT</span></h4><div class="big" id="dV4">—</div><small id="dN4">sélectionnable dans Embedding</small></div>',
    '<div class="stg" id="dS4"><h4><span>4 · BIBLIOTHÈQUE</span></h4><div class="big" id="dV4">—</div><small id="dN4">IndexedDB · visible dans Embedding</small></div>')
rep('<section class="box" id="dUseBox"><span class="ttl">⇢ UTILISATION</span>', '<section class="box" id="dUseBox"><span class="ttl">ⓘ MÉTADONNÉES · UTILISATION</span>')
rep('<button id="dClear">Vider la liste</button>', '<button id="dClear">Vider la bibliothèque</button>')
rep("  {id: 'docx', ic: 'W', name: 'DOCX', ext: 'non implémenté', na: true},",
"""  {id: 'example', ic: '✦', name: 'Corpus d\\'exemple', ext: '3 textes fictifs (anglais)'},
  {id: 'docx', ic: 'W', name: 'DOCX', ext: 'non implémenté', na: true},
  {id: 'office', ic: '▦', name: 'Bureautique', ext: '.odt .xlsx .pptx', na: true},
  {id: 'web', ic: '⌘', name: 'Page web (URL)', ext: 'téléchargement d\\'une page', na: true},""")
rep("  if (id === 'paste') { docPaste(); return; }", "  if (id === 'paste') { docPaste(); return; }\n  if (id === 'example') { docAdd(EXAMPLE_CORPUS.map(d => ({name: d.name, raw: d.text, src: 'corpus d\\'exemple intégré (fictif)'}))); return; }")
# Progression réelle des pages PDF (pdf.js puis OCR des pages sans texte)
rep('async function pdfExtract(f) {', 'async function pdfExtract(f, onPage) {')
rep("    const page = await doc.getPage(i); const c = await page.getTextContent();", "    const page = await doc.getPage(i); const c = await page.getTextContent(); let po = false;")
rep("t = (await ocrImage(cv)).text; byOcr++; }", "t = (await ocrImage(cv)).text; byOcr++; po = true; }")
rep("    text += t + '\\n\\n';\n  }", "    text += t + '\\n\\n'; onPage?.(i, doc.numPages, po);\n  }")
rep('async function extractFile(f) {', 'async function extractFile(f, onPage) {')
rep("return await pdfExtract(f); }", "return await pdfExtract(f, onPage); }")

# ---------------- Embedding ----------------
cut(' <section class="box" id="eFlow">', ' <section class="box" id="eCpu">',
''' <section class="box" id="eFlow"><span class="ttl">⇢ CHAÎNE · ① SOURCE → ② DÉCOUPAGE → ③ VECTORISATION → ④ INDEXATION → ⑤ DESTINATION</span>
  <div class="emode" id="eMode"></div>
  <div class="eflow">
   <div class="efg"><b>① SOURCE · bibliothèque de textes</b><div class="efo" id="efSrc"></div></div><span class="efa">→</span>
   <div class="efg"><b>⑤ DESTINATION</b><div class="efo" id="efDst"></div></div>
  </div>
  <div class="epath" id="ePath"></div>
  <div class="eres"><b>③ MOTEUR · ressources</b><span class="erl">ENCODEUR</span><span class="efo" id="efTool"></span><span class="erl">CALCUL</span><span class="edevb" id="eDevBtns"></span><span id="eDev">—</span></div>
  <div class="estep" id="eStep">—</div>
  <div class="esrcnote" id="eSrcNote" hidden></div>
  <div class="echain" id="eChain">—</div>
 </section>
''')
rep('''  <div class="egpu" id="eGpuMech" hidden></div>''', '''  <small class="ehw" id="eHw">③ MOTEUR DE VECTORISATION · RAM : carte ▥ RAM · ENCODEUR · VRAM : <b>non mesurable dans le navigateur</b> <i class="t nd">N.D.</i></small>
  <div class="efeed" id="eFeed" hidden></div>
  <div class="egpu" id="eGpuMech" hidden></div>''')
rep(''' <div class="io">
  <section class="box" id="eInBox">''', ''' <div class="io eio3">
  <section class="box" id="eChk"><span class="ttl">✂ ② DÉCOUPAGE · avant la vectorisation</span><span class="meta" id="eChkMeta">—</span>
   <div class="erow mini"><label>méthode <select id="xMode"><option value="phrases">phrases</option><option value="fixe">fenêtre fixe</option></select></label><label>taille <input id="xSize" type="number" min="50" max="4000" step="50"></label><label>chevauchement <input id="xOverlap" type="number" min="0" max="1000" step="10"></label><span class="dim">unité : caractères</span></div>
   <div class="eband" id="eBand"></div>
   <small id="eChkNote">—</small>
   <div id="xPassMeta">—</div>
   <div id="xPass" class="xlist"></div>
  </section>
  <section class="box" id="eDst"><span class="ttl">⛁ ④ INDEXATION · ⑤ DESTINATION · base vectorielle</span><span class="meta" id="xIdxMeta">—</span>
   <div class="erow"><input id="eColName" maxlength="60" placeholder="nom de la nouvelle collection"><button id="eColNew">＋ Créer la collection</button><button id="xImportIdx" title="Importer un fichier JSON (format v1 ou v2) comme nouvelle collection">⇡ Importer</button></div>
   <div class="etree" id="eTree"></div>
   <div class="erec" id="eRec"></div>
   <div class="cells xcells">
    <div class="cell"><b><i class="sw" style="background:var(--amber)"></i>Contenu</b><span class="v" id="xVDocs">—</span><small>textes et positions conservés</small></div>
    <div class="cell"><b><i class="sw" style="background:var(--green)"></i>Vecteurs</b><span class="v" id="xVVec">—</span><small id="xNVec">vecteurs float32</small></div>
    <div class="cell"><b><i class="sw" style="background:var(--purple)"></i>Encodeur de la base</b><span class="v" id="xVEnc">—</span><small id="xNEnc">un seul encodeur pour toute la base</small></div>
    <button class="cell" id="xCellStore"><b><i class="sw" style="background:var(--cyan)"></i>Persistance</b><span class="v" id="xVStore">—</span><small id="xNStore">stockage du navigateur</small></button>
   </div>
   <div class="erow"><button id="xExport" title="Exporter la collection de destination (fichier JSON : textes, positions, vecteurs, signature de l'encodeur)">⇣ Exporter la destination</button><button id="xReindex" title="Redécouper et réencoder toute la base avec l'encodeur chargé">↻ Tout réindexer</button><button id="xClear">Vider la base</button><button id="xDetails">Détails</button></div>
   <div class="ebak" id="eBak"></div>
   <span id="xHint"></span>
  </section>
 </div>
 <div class="io eio4">
  <section class="box" id="eInBox">''')
rep('''   <div id="eSim" class="esim"></div>
  </section>
 </div>''', '''   <div id="eSim" class="esim"></div>
  </section>
  <section class="box" id="xQueryBox"><span class="ttl">⌕ RECHERCHE D'ESSAI</span><span class="meta">top 5 · cosinus · rien n'est envoyé au LLM</span>
   <div class="erow"><select id="xScope" title="Portée de la recherche"></select><input id="xQuery" placeholder="question ou mots-clés" style="flex:1;min-width:0;background:#06111b;border:1px solid #2b5870;padding:4px 6px"><button id="xSearch">Chercher</button></div>
   <div id="xResults" class="xlist"></div></section>
 </div>''')
rep('''  <button class="go" id="eRun" disabled>▶ Encoder</button>
  <span id="ePhase">● VEILLE</span>''', '''  <button class="go" id="eRun" disabled>▶ Encoder</button>
  <button id="xStop" disabled>■ Interrompre</button>
  <span id="ePhase">● VEILLE</span>''')
# Ancienne vue Index retirée (ses fonctions sont dans Embedding)
cut('<main id="viewIdx" class="view" hidden>', '<input hidden id="xFileInput"', '')
rep('<input hidden id="xFileInput" type="file" multiple accept=".txt,.md,.markdown,.csv,.tsv,.json,.log,.html,.htm,.xml,.pdf,.docx,.png,.jpg,.jpeg,.webp,.bmp">\n', '')
rep("$('viewIdx').hidden = v !== 'index'; ", '')

# ---------------- JavaScript : anciennes définitions remplacées ----------------
for fn in ['idbInit', 'indexDocs', 'deleteDoc', 'clearIndex', 'reindexAll', 'exportIndex', 'importIndex', 'searchIndex', 'idxTrySearch', 'renderIdx', 'renderIdxJob', 'openPaste',
           'ragBlocker', 'ragRetrieve', 'updateRagZone', 'renderEmbPath', 'embIndex', 'renderEmbFlow', 'docAdd', 'docRun', 'docRemove', 'renderDocs', 'idxBlocker', 'indexForRag']:
    delfn(fn)
rep("const chunkId = (docId, c) => docId.slice(0, 16) + ':' + c.start + '-' + c.end;\n", '')
rep("let EMB_DST = 'sim', IDX_MSG = null;    // IDX_MSG : dernier compte rendu d'indexation lancé hors de la vue Index\n", '')
rep("const docIndexed = d => !!(d && d.sha && X.docs.some(x => x.id === d.sha));\n", '')
rep("const docOf = id => X.docs.find(d => d.id === id);\nconst chunkText_ = c => { const d = docOf(c.doc); return d ? d.text.slice(c.start, c.end) : ''; };\n", '')
rep('/* ---------- IndexedDB ---------- */', src('core.js') + src('index.js') + src('render.js') + '\n/* ---------- IndexedDB ---------- */')

# startRun : RAG si au moins une collection est cochée ; outils si au moins un outil est coché
rep("let useRag = opt.messages ? false : (opt.rag ?? rag.on), ragSkip = null;", "let useRag = opt.messages ? false : (opt.rag ?? ragOn()), ragSkip = null;")
rep("const useTools = opt.tools ?? (toolCfg.on && !opt.cmp);", "const useTools = opt.tools ?? (offeredTools().length > 0 && !opt.cmp);")
rep("    fly('requête', 'prompt', 'ragBar', 'data', 450);", "    RF = {no: R.no, stage: 'enc', qc: text.length}; renderResFlow(); fly('requête', 'prompt', 'rfEnc', 'data', 450);")
rep("    catch (e) { if (R === run && !run.aborted) runFail('Recherche impossible : ' + e.message); return; }", "    catch (e) { if (RF) { RF.errAt = RF_ORDER.indexOf(RF.stage); RF.stage = 'err'; RF.err = e.message; renderResFlow(); } if (R === run && !run.aborted) runFail('Recherche impossible : ' + e.message); return; }")
rep("  fly(d.inc.length + ' passage(s) · ' + d.used + ' tok', 'ragBar', 'tokBar', 'ctx', 650);",
    "  RAGLAST = R.rag; if (RF && RF.no === R.no) { Object.assign(RF, {stage: 'done', inc: d.inc.length, used: d.used, budget: d.budget}); renderResFlow(); fly(d.inc.length + ' passage(s)', 'rfPass', 'rfCtx', 'ctx', 400); }\n  fly(d.inc.length + ' passage(s) · ' + d.used + ' tok', 'rfCtx', 'tokBar', 'ctx', 650);")
rep("  $('ragToggle').textContent = (rag.on ? '● ' : '○ ') + 'RAG'; $('ragToggle').classList.toggle('on', rag.on); $('ragToggle').title = rag.on ? 'RAG activé — cliquer pour désactiver' : 'Activer la recherche dans l\\'index avant la génération';", "  const ron = ragOn();")
rep("  $('ragBar').classList.toggle('off', !rag.on);", "  $('ragBar').classList.toggle('off', !ron);")
rep("  else if (rag.on) { b.innerHTML", "  else if (ron) { b.innerHTML")
rep("""'<h4>Réglages</h4><label>Activer le RAG <input type="checkbox" id="rOn" ' + (rag.on ? 'checked' : '') + '><small>' + (why ? 'indisponible : ' + esc(why) : 'encodeur et index compatibles') + '</small></label>' +""",
    """'<h4>Réglages</h4><p>Collections interrogées : ' + (ragCols().length ? ragCols().map(c => '<code>' + esc(c.name) + '</code>').join(', ') : '<span>aucune</span>') + ' <small>(à cocher dans Ressources du modèle)</small>' + (why && ragOn() ? ' · <small>indisponible : ' + esc(why) + '</small>' : '') + '</p>' +""")
rep("rag = {on: $('rOn').checked, k:", "rag = {on: false, k:")
rep("$('ragToggle').onclick = () => { if (isBusy()) return; rag.on = !rag.on; saveRag(); const why = ragBlocker(); hint(rag.on ? (why ? 'RAG activé mais indisponible : ' + why : 'RAG activé : la question sera d\\'abord cherchée dans l\\'index.') : 'RAG désactivé.', rag.on && why ? 'warn' : ''); renderAll(); };",
    "$('ragToggle').onclick = () => { if (isBusy()) return; if (RSEL.size) RSEL.clear(); else X.cols.forEach(c => { if (colChunks(c.id).length) RSEL.add(c.id); }); saveRsel(); renderAll(); };\n$('resToolLink').onclick = () => switchView('tools');")
# Outils : une case par outil (Inférence) ; la politique auto/ask/off reste dans la vue Outils
rep("const enabledTools = () => TOOLS.filter(t => toolCfg.policy[t.name] !== 'off');",
    "const enabledTools = () => TOOLS.filter(t => toolCfg.policy[t.name] !== 'off');\nif (!toolCfg.use) { toolCfg.use = {}; if (toolCfg.on) enabledTools().forEach(t => toolCfg.use[t.name] = true); }\ntoolSync();")
rep("  const list = enabledTools().map(t => ({name: t.name, description: t.desc, parameters: t.schema}));", "  const list = (offeredTools().length ? offeredTools() : enabledTools()).map(t => ({name: t.name, description: t.desc, parameters: t.schema}));")
rep("  c.stage = 'validation'; c.errors = validateArgs(tool.schema, p.args);", "  if (origin === 'modèle' && !offeredTools().includes(tool)) { c.stage = 'analyse'; return done('refusé', 'outil non proposé au modèle (décoché dans Ressources du modèle)'); }\n  c.stage = 'validation'; c.errors = validateArgs(tool.schema, p.args);")
rep("  const msgs = run.sent.concat([{role: 'assistant', content: run.text}, {role: 'tool', content: toolMessage(c)}]);", "  c.reinj = true; renderResFlow();\n  const msgs = run.sent.concat([{role: 'assistant', content: run.text}, {role: 'tool', content: toolMessage(c)}]);")
rep("function renderTools() {\n  renderToolLine();", "function renderTools() {\n  renderToolLine(); renderResTools(); renderResFlow();")
rep("$('toolToggle').onclick = () => { if (isBusy()) return; toolCfg.on = !toolCfg.on; saveTools();", "$('toolToggle').onclick = () => { if (isBusy()) return; const on = !offeredTools().length; toolCfg.use = {}; if (on) enabledTools().forEach(t => toolCfg.use[t.name] = true); toolSync(); saveTools();")
rep("$('tOn').onchange = () => { toolCfg.on = $('tOn').checked; saveTools(); renderAll(); };", "$('tOn').onchange = () => { toolCfg.use = {}; if ($('tOn').checked) enabledTools().forEach(t => toolCfg.use[t.name] = true); toolSync(); saveTools(); renderAll(); };")
rep("  document.querySelectorAll('[data-pol]').forEach(s => s.onchange = () => { toolCfg.policy[s.dataset.pol] = s.value; saveTools(); renderAll(); });", "  document.querySelectorAll('[data-pol]').forEach(s => s.onchange = () => { toolCfg.policy[s.dataset.pol] = s.value; toolSync(); saveTools(); renderAll(); });")

rep("  const ch = {calls: [c], manual: true, end: null};", "  const ch = {calls: [c], manual: true, end: null}; c.reinj = true;")
# Embedding : bouton et fin d'un passage en Expérimentation
rep("  $('eRun').textContent = EMB_DST === 'index' ? '▶ Encoder et indexer' : '▶ Encoder';\n  $('eRun').title = EMB_DST === 'index' ? 'Destination Index · RAG : ' + (EMB_SRC.kind === 'doc' ? 'le document entier' : 'le texte saisi') + ' est découpé, encodé et enregistré pour le RAG' : '';",
    "  { const C = colById(EMB_COL); $('eRun').innerHTML = EMB_DST === 'index' ? '<span>▶ Indexer dans</span> <code>' + esc(C ? C.name : '?') + '</code>' : '▶ Encoder';\n    $('eRun').title = EMB_DST === 'index' ? 'Mode Production : les textes cochés sont découpés, vectorisés et enregistrés dans la collection de destination' : 'Mode Expérimentation : rien n\\'est enregistré'; }")
rep("    Object.assign(FP, {run: false, step: 4, dim: out[0].dim, ms, fwd:", "    Object.assign(FP, {run: false, step: 5, dim: out[0].dim, ms, fwd:")
rep("  $('eRun').disabled = E.phase !== 'ready' || X.busy;", "  $('eRun').disabled = E.phase !== 'ready' || X.busy || (EMB_DST === 'index' && !colById(EMB_COL));")

# Circuits : la recherche n'utilise que les collections cochées dans Inférence
rep("    ready: () => { if (!X.chunks.length) return 'index vide (vue Index)'; if (!E.loaded) return 'aucun encodeur chargé'; const c = idxCompat(); return c.ok ? null : c.why; },",
    "    ready: () => { const cs = ragCols(); if (!cs.length) return 'aucune collection sélectionnée (Inférence → Ressources du modèle)'; if (!cs.some(c => colChunks(c.id).length)) return 'collection(s) sélectionnée(s) vide(s)'; if (!E.loaded) return 'aucun encodeur chargé'; const c = idxCompat(); return c.ok ? null : c.why; },")
rep("      const P = n.params, s = searchIndex(I.vecteur.vec, P.k, P.seuil);", "      const P = n.params, s = searchIndex(I.vecteur.vec, P.k, P.seuil, new Set(ragCols().map(c => c.id)));")

# Gestionnaires d'événements
rep("""$('xImport').onclick = () => $('xFileInput').click();
$('xFileInput').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) indexDocs(fs.map(f => ({name: f.name, file: f}))); };
$('xPaste').onclick = openPaste;
""", '')
i = h.index("$('xFromDocs').onclick = "); j = h.index('\n', i); h = h[:i] + h[j + 1:]
i = h.index("$('xExample').onclick = "); j = h.index('\n', i); h = h[:i] + h[j + 1:]
rep("$('xReindex').onclick = reindexAll; $('xClear').onclick = clearIndex;",
    "$('xReindex').onclick = reindexAll; $('xClear').onclick = () => { if (!X.docs.length) return; popup('Vider la base vectorielle', '<p>' + X.docs.length + ' document(s) et ' + X.chunks.length + ' passage(s) seront effacés de toutes les collections (les collections restent, vides). La bibliothèque de textes n\\'est pas touchée.</p><p><button id=\"xcGo\" class=\"danger\">Vider la base</button> <button id=\"xcNo\">Annuler</button></p>'); $('xcGo').onclick = () => { $('modal').close(); clearIndex(); }; $('xcNo').onclick = () => $('modal').close(); };")
rep("$('xExport').onclick = exportIndex; $('xImportIdx').onclick = () => $('xIdxInput').click();", "$('xExport').onclick = exportIndex; $('xImportIdx').onclick = () => { IMP_TARGET = null; $('xIdxInput').click(); };")
rep("$('xIdxInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importIndex(f, X.chunks.length && E.info && !sameSig(X.meta.encoder, encSig()) ? 'replace' : 'merge'); };",
    "$('xIdxInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; const t = IMP_TARGET; IMP_TARGET = null; if (f) importIndex(f, t); };\n$('eColNew').onclick = async () => { const c = await colCreate($('eColName').value); if (c) { $('eColName').value = ''; EMB_COL = c.id; saveEmbCol(); renderAll(); } };\n$('eColName').onkeydown = e => { if (e.key === 'Enter') $('eColNew').click(); };\n$('xScope').onchange = () => { XSCOPE = $('xScope').value; };")
rep("try { localStorage.setItem('nexus.chunk', JSON.stringify(chunkCfg)); } catch {} renderIdx(); };", "try { localStorage.setItem('nexus.chunk', JSON.stringify(chunkCfg)); } catch {} renderAll(); };")
rep("$('dClear').onclick = () => { if (DQ.busy) return; DOCS = []; DQ.sel = null; if (EMB_SRC.kind === 'doc') { EMB_SRC = {kind: 'text'}; EMB_NOTE = null; } renderAll(); };", "$('dClear').onclick = () => { if (DQ.busy) return; docClearAsk(); };")

# Textes qui renvoyaient à l'ancienne vue Index
rep("  ['nexus.chunk', 'Découpage des documents (vue Index)', () => { chunkCfg = {...DEFAULT_CHUNK}; }],",
    "  ['nexus.chunk', 'Découpage des documents (vue Embedding)', () => { chunkCfg = {...DEFAULT_CHUNK}; }],\n  ['nexus.ragcols', 'Collections sélectionnées pour le RAG (Inférence)', () => { RSEL = new Set(); }],\n  ['nexus.embcol', 'Collection de destination (Embedding)', () => { EMB_COL = X.cols[0]?.id || null; }],")
rep("S_('4. Un index local', ['Vue Index : ajouter des fichiers texte (exemple : dossier <code>corpus-rag</code>).', 'Observer le découpage, l\\'encodage de chaque passage, le stockage IndexedDB. Exporter, réimporter.'], 'index')",
    "S_('4. Un index local', ['Vue Documents : transformer des fichiers en texte (exemple : dossier <code>corpus-rag</code>). Vue Embedding, mode Production : choisir les textes et une collection.', 'Observer le découpage, l\\'encodage de chaque passage, l\\'enregistrement IndexedDB. Exporter, réimporter une collection.'], 'embed')")
rep("instructions: 'Prérequis : encodeur chargé et corpus-rag indexé (vue Index), LLM chargé.", "instructions: 'Prérequis : encodeur chargé, corpus-rag indexé dans une collection (vue Embedding, mode Production) et cochée dans Inférence, LLM chargé.")

# ---------------- Langues ----------------
NEW = json.load(open(os.path.join(D, 'i18n.json'), encoding='utf-8')) if os.path.exists(os.path.join(D, 'i18n.json')) else {}
line = [l for l in h.split('\n') if l.startswith('const NEXUS_LANGS = ')][0]
m = re.match(r'const NEXUS_LANGS = (.*), NEXUS_LANG_ADDED = (.*);$', line)
L = json.loads(m.group(1)); A = json.loads(m.group(2))
frv = set(L['fr']['strings'].values()); added = []
for k, (fr, en) in NEW.items():
    if fr in frv: continue
    L['fr']['strings'][k] = fr; L['en-GB']['strings'][k] = en; added.append(k); frv.add(fr)
A['4.0'] = added
h = h.replace(line, 'const NEXUS_LANGS = ' + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ', NEXUS_LANG_ADDED = ' + json.dumps(A, ensure_ascii=False, separators=(',', ':')) + ';')
os.makedirs(I18N_OUT, exist_ok=True)
for lg in ['fr', 'en-GB']:
    s_ = json.load(open(os.path.join(I18N_IN, lg + '.json'), encoding='utf-8')); s_['strings'] = L[lg]['strings']
    json.dump(s_, open(os.path.join(I18N_OUT, lg + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(OUT, 'w', encoding='utf-8').write(h)
print('ok', len(h.encode()), hashlib.sha256(h.encode()).hexdigest(), 'clés', len(added))

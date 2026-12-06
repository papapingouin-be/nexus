"""nexus-v0.60.html = nexus-v0.50.html + indexation (src/idx.*)."""
import sys, json, os
SRC, OUT, D = sys.argv[1], sys.argv[2], '/home/user/work/src/'
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:90]); s = s.replace(old, new)
for a, b in [('<title>NEXUS · 0.50</title>', '<title>NEXUS · 0.60</title>'), ('/* NEXUS 0.50 — feuille de style unique', '/* NEXUS 0.60 — feuille de style unique'),
             ('letter-spacing:1px;color:var(--dim)">0.50</small>', 'letter-spacing:1px;color:var(--dim)">0.60</small>'), ('<span>LOCAL · NEXUS 0.50</span>', '<span>LOCAL · NEXUS 0.60</span>'),
             ('   NEXUS 0.50 — laboratoire pédagogique local', '   NEXUS 0.60 — laboratoire pédagogique local'), ("const VERSION = '0.50';", "const VERSION = '0.60';")]: rep(a, b)
rep('<button data-mode="embed">Embedding</button>', '<button data-mode="embed">Embedding</button><button data-mode="index">Index</button>')
rep('\n@media (max-width:999px){\n', open(D + 'idx.css', encoding='utf-8').read() + '\n@media (max-width:999px){\n .top.xtop,.xpipe{grid-template-columns:minmax(0,1fr)}.xcells{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}#xDocs,#xIdx{max-height:none}#viewIdx{grid-template-rows:none}\n')
rep('<main id="viewAcq" hidden>', open(D + 'idx.html', encoding='utf-8').read() + '\n<main id="viewAcq" hidden>')
corpus = [{'name': n, 'text': open('/home/user/work/corpus/' + n, encoding='utf-8').read()} for n in ['atelier-nord-relais-R17.txt', 'serre-lumen-arrosage.txt', 'station-borealis-guide.txt']]
js = open(D + 'idx.js', encoding='utf-8').read().replace('__CORPUS__', json.dumps(corpus, ensure_ascii=False))
rep("$('viewInfer').hidden = v !== 'infer'; $('viewAcq').hidden = v !== 'acquire'; $('viewEmb').hidden = v !== 'embed';",
    "$('viewInfer').hidden = v !== 'infer'; $('viewAcq').hidden = v !== 'acquire'; $('viewEmb').hidden = v !== 'embed'; $('viewIdx').hidden = v !== 'index';")
rep("if (S.view === 'acquire') renderAcq(); renderEmb(); }", "if (S.view === 'acquire') renderAcq(); renderEmb(); renderIdx(); }")
rep("function switchView(v) {\n  if (isBusy() || dl.busy || encBusy()) return;", "function switchView(v) {\n  if (isBusy() || dl.busy || encBusy() || X.busy) return;")
rep("b.disabled = isBusy() || dl.busy || encBusy(); });", "b.disabled = isBusy() || dl.busy || encBusy() || X.busy; });")
# Registre des mesures
rep("  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');",
"""  add('Index', 'Documents / passages', X.persist === null ? null : X.docs.length + ' / ' + X.chunks.length, 'obs', 'index en mémoire de la page, copie de IndexedDB');
  add('Index', 'Persistance', X.persist === null ? null : X.persist ? 'IndexedDB' : 'indisponible', X.persist ? 'obs' : 'nd', X.persist ? 'base « nexus-index » de l\\'origine de la page' : (X.err || ''));
  add('Index', 'Usage / quota de l\\'origine', X.estimate ? bytes(X.estimate.usage) + ' / ' + bytes(X.estimate.quota) : null, 'obs', 'navigator.storage.estimate() : tout le stockage de l\\'origine, pas seulement l\\'index');
  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');""")
rep("""/* =====================================================================
   LIAISONS
   ===================================================================== */""", js + """
/* =====================================================================
   LIAISONS
   ===================================================================== */
$('xImport').onclick = () => $('xFileInput').click();
$('xFileInput').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) indexDocs(fs.map(f => ({name: f.name, file: f}))); };
$('xPaste').onclick = openPaste;
$('xExample').onclick = () => indexDocs(EXAMPLE_CORPUS.map(d => ({name: d.name, text: d.text, how: 'corpus d\\'exemple intégré (fictif)'})));
$('xStop').onclick = () => { X.cancel = true; idxHint('Interruption demandée : fin après le lot en cours.', 'warn'); };
$('xReindex').onclick = reindexAll; $('xClear').onclick = clearIndex; $('xDetails').onclick = openIdxLog; $('xCellStore').onclick = openIdxLog;
$('xExport').onclick = exportIndex; $('xImportIdx').onclick = () => $('xIdxInput').click();
$('xIdxInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importIndex(f, X.chunks.length && E.info && !sameSig(X.meta.encoder, encSig()) ? 'replace' : 'merge'); };
$('xSearch').onclick = idxTrySearch; $('xQuery').onkeydown = e => { if (e.key === 'Enter') idxTrySearch(); };
const saveChunk = () => { chunkCfg = {mode: $('xMode').value, size: Math.max(50, Math.min(4000, Number($('xSize').value) || DEFAULT_CHUNK.size)), overlap: Math.max(0, Math.min(1000, Number($('xOverlap').value) || 0))}; try { localStorage.setItem('nexus.chunk', JSON.stringify(chunkCfg)); } catch {} renderIdx(); };
['xMode', 'xSize', 'xOverlap'].forEach(id => $(id).onchange = saveChunk);""")
rep("showOutput(''); clearPipeline(); renderAll(); animState();", "showOutput(''); clearPipeline(); renderAll(); animState(); idbInit();")
open(OUT, 'w', encoding='utf-8').write(s); print('ok', len(s))

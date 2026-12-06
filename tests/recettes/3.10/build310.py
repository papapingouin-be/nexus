# NEXUS 3.10 = 3.9 + documents disponibles pour le RAG :
#  1. Embedding : destination « Index · RAG (IndexedDB) » choisissable ; « ▶ Encoder et indexer » indexe le document entier
#  2. Documents : « ⇢ Indexer pour le RAG » + badge « ◆ indexé »
#  3. Index : « ＋ Depuis Documents »
#  4. Inférence : carte INDEX · RAG = liste des documents indexés (+ encodeur réellement chargé)
import sys, json, re, os, hashlib
SRC, OUT, I18N_IN, I18N_OUT = sys.argv[1:5]
h = open(SRC, encoding='utf-8').read()
def rep(old, new):
    global h
    assert h.count(old) == 1, (h.count(old), old[:90]); h = h.replace(old, new)

# ---------- logique commune : indexer des textes et rendre compte document par document ----------
rep('''function renderDocs() {''', '''/* V3.10 : indexation pour le RAG depuis Embedding, Documents ou Index. Même chaîne que la vue Index (indexDocs) :
   découpage selon les réglages de l'Index, encodage « passage », enregistrement IndexedDB, lu par le RAG d'Inférence. */
let EMB_DST = 'sim', IDX_MSG = null;    // IDX_MSG : dernier compte rendu d'indexation lancé hors de la vue Index
const docIndexed = d => !!(d && d.sha && X.docs.some(x => x.id === d.sha));
function idxBlocker() {
  if (!E.loaded || !E.info) return 'aucun encodeur chargé (vue Embedding)';
  if (E.phase !== 'ready') return 'encodeur occupé';
  if (X.busy) return 'indexation déjà en cours';
  const c = idxCompat(); if (!c.ok) return c.why;
  return null;
}
async function indexForRag(items, from) {
  const why = idxBlocker(); if (why) { IDX_MSG = {from, cls: 'err', html: '<span>Indexation impossible :</span> <span>' + esc(why) + '</span>'}; renderAll(); return null; }
  const before = new Set(X.docs.map(x => x.id)), shas = await Promise.all(items.map(it => sha256Hex(normText(it.text))));
  const names = items.map(it => '<code>' + esc(it.name) + '</code>').join(', ');
  IDX_MSG = {from, cls: '', html: '<span>Indexation de</span> ' + names + '…'};
  const tick = setInterval(() => { const J = X.job; if (J && J.n) { IDX_MSG = {from, cls: '', html: '<span>Indexation de</span> <code>' + esc(J.name) + '</code> <span>· passages encodés</span> ' + J.done + ' / ' + J.n}; renderAll(); } }, 250);
  renderAll();
  try { await indexDocs(items.map(it => ({name: it.name, text: it.text, how: it.how}))); } finally { clearInterval(tick); }
  const out = items.map((it, i) => ({name: it.name, sha: shas[i], st: X.docs.some(x => x.id === shas[i]) ? (before.has(shas[i]) ? 'dup' : 'added') : 'failed', n: X.chunks.filter(c => c.doc === shas[i]).length}));
  const ok = out.filter(r => r.st !== 'failed'), bad = out.filter(r => r.st === 'failed');
  IDX_MSG = {from, cls: bad.length ? (ok.length ? 'warn' : 'err') : 'ok', html: out.map(r => '<code>' + esc(r.name) + '</code> ' + (r.st === 'added' ? '<span>indexé :</span> ' + r.n + ' <span>passage(s) → disponible pour le RAG (Inférence)</span>'
      : r.st === 'dup' ? '<span>déjà dans l\\'index (même contenu) :</span> ' + r.n + ' <span>passage(s) → disponible pour le RAG (Inférence)</span>' : '<span>non indexé :</span> <span>' + esc($('xHint').textContent || '?') + '</span>')).join(' · ')};
  log('Index RAG · ' + out.map(r => r.name + ' : ' + r.st + ' (' + r.n + ' passages)').join(' · '));
  renderAll(); return out;
}
function renderDocs() {''')

# ---------- 1. Embedding : destination choisissable ----------
rep('''  $('efDst').innerHTML = opt('● Similarité (cette page)', 'on', '', '').replace(' disabled', '') +
    opt('IndexedDB (vue Index)', '', 'index', 'Index vectoriel du navigateur') +''',
'''  const dIdx = EMB_DST === 'index';
  $('efDst').innerHTML = opt((dIdx ? '' : '● ') + 'Similarité (cette page)', dIdx ? '' : 'on', busy || X.busy ? '' : 'dst:sim', 'Vecteurs gardés dans cette page : matrice de similarité, perdus au rechargement') +
    opt((dIdx ? '● ' : '') + 'Index · RAG (IndexedDB)', dIdx ? 'on' : '', busy || X.busy ? '' : 'dst:index', 'Le document entier est découpé, encodé et enregistré dans l\\'index lu par le RAG (Inférence)') +''')
rep('''    if (a === 'docs') { switchView('docs'); return; }''', '''    if (a === 'docs') { switchView('docs'); return; }
    if (a === 'dst:sim' || a === 'dst:index') { EMB_DST = a.slice(4); renderAll(); return; }''')
# ligne d'état : compte rendu d'indexation (prioritaire quand il vient d'Embedding)
rep('''  const sn = $('eSrcNote'); sn.hidden = !EMB_NOTE || EMB_SRC.kind === 'text' && EMB_NOTE.cls !== 'err' && EMB_NOTE.cls !== '';
  if (EMB_NOTE) { sn.className = 'esrcnote ' + EMB_NOTE.cls; sn.innerHTML = EMB_NOTE.html; }''',
'''  const sn = $('eSrcNote'), N = IDX_MSG && IDX_MSG.from === 'embed' ? IDX_MSG : EMB_NOTE;
  sn.hidden = !N || N === EMB_NOTE && EMB_SRC.kind === 'text' && EMB_NOTE.cls !== 'err' && EMB_NOTE.cls !== '';
  if (N) { sn.className = 'esrcnote ' + N.cls; sn.innerHTML = N.html; }''')
rep('''  $('eRun').disabled = E.phase !== 'ready';''', '''  $('eRun').disabled = E.phase !== 'ready' || X.busy;
  $('eRun').textContent = EMB_DST === 'index' ? '▶ Encoder et indexer' : '▶ Encoder';
  $('eRun').title = EMB_DST === 'index' ? 'Destination Index · RAG : ' + (EMB_SRC.kind === 'doc' ? 'le document entier' : 'le texte saisi') + ' est découpé, encodé et enregistré pour le RAG' : '';''')
rep('''async function embRun() {
  if (E.phase !== 'ready') return;''', '''async function embRun() {
  if (E.phase !== 'ready') return;
  if (EMB_DST === 'index') { await embIndex(); return; }
  IDX_MSG = IDX_MSG && IDX_MSG.from === 'embed' ? null : IDX_MSG;''')
rep('''function embAnimate() {''', '''/* V3.10 : destination Index · RAG. Source document → son texte entier ; Texte saisi → le texte de la zone, comme un document. */
async function embIndex() {
  const d = EMB_SRC.kind === 'doc' ? dDocOf(EMB_SRC.id) : null;
  const it = d && d.state === 'ready' ? {name: d.name, text: d.text, how: d.how + ' · onglet Documents'} : {name: 'texte-saisi.txt', text: $('eTexts').value, how: 'texte saisi (vue Embedding)'};
  if (!it.text.trim()) { embHint('Aucun texte : écrire au moins une ligne.', 'warn'); return; }
  embHint(''); await indexForRag([it], 'embed');
}
function embAnimate() {''')
rep('''$('eTexts').addEventListener('input', () => { if (EMB_SRC.kind !== 'text') { EMB_SRC = {kind: 'text'}; EMB_NOTE = null; renderEmbFlow(); } });''',
    '''$('eTexts').addEventListener('input', () => { if (EMB_SRC.kind !== 'text') { EMB_SRC = {kind: 'text'}; EMB_NOTE = null; IDX_MSG = null; renderEmbFlow(); renderEmb(); } });''')

# ---------- 2. Documents : empreinte, badge, bouton ----------
rep('''        d.step = 4; d.state = 'ready';''', '''        d.sha = await sha256Hex(text);   // V3.10 : même empreinte que l'index (SHA-256 du texte normalisé) → badge « ◆ indexé »
        d.step = 4; d.state = 'ready';''')
rep('''    return '<div class="drow' + (d.id === DQ.sel ? ' on' : '') + '" data-doc="' + d.id + '" role="button" tabindex="0"><span class="dst ' + d.state + '">' + DOC_STATE[d.state] + '</span>''',
    '''    return '<div class="drow' + (d.id === DQ.sel ? ' on' : '') + '" data-doc="' + d.id + '" role="button" tabindex="0"><span class="dst ' + d.state + '">' + DOC_STATE[d.state] + (docIndexed(d) ? ' <span class="dix">◆ indexé</span>' : '') + '</span>''')
rep('''  $('dUse').innerHTML = (d && d.state === 'ready' ? '<p><code>' + esc(d.name) + '</code></p><button class="go" id="dToEmb"' + (encBusy() ? ' disabled' : '') + '>⇢ Utiliser dans Embedding</button><p class="dim">Ses ' + d.pass.lines.length + ' premier(s) passage(s) remplissent « Textes à encoder ».</p>'
      : '<p class="dim">Sélectionner un document « texte prêt » pour l\\'utiliser dans Embedding.</p>') +''',
'''  const ib = idxBlocker(), ixd = docIndexed(d), im = IDX_MSG && IDX_MSG.from === 'docs' ? IDX_MSG : null;
  $('dUse').innerHTML = (d && d.state === 'ready' ? '<p><code>' + esc(d.name) + '</code></p><div class="dubtns"><button class="go" id="dToEmb"' + (encBusy() || X.busy ? ' disabled' : '') + '>⇢ Utiliser dans Embedding</button>' +
        '<button id="dToIdx"' + (ixd || ib ? ' disabled' : '') + ' title="' + esc(ixd ? 'Déjà dans l\\'index lu par le RAG' : ib ? 'Indexation impossible : ' + ib : 'Découper, encoder et enregistrer le document entier dans l\\'index lu par le RAG') + '">' + (ixd ? '◆ Indexé pour le RAG' : '⇢ Indexer pour le RAG') + '</button></div>' +
        '<p class="dim">Ses ' + d.pass.lines.length + ' premier(s) passage(s) remplissent « Textes à encoder ».</p>' + (ixd || !ib || X.busy ? '' : '<p class="warn">Indexer : ' + esc(ib) + '</p>')
      : '<p class="dim">Sélectionner un document « texte prêt » pour l\\'utiliser dans Embedding.</p>') + (im ? '<p class="esrcnote ' + im.cls + '">' + im.html + '</p>' : '') +''')
rep('''  if ($('dToEmb')) $('dToEmb').onclick = () => { embUseDoc(d.id); switchView('embed'); };''',
    '''  if ($('dToEmb')) $('dToEmb').onclick = () => { embUseDoc(d.id); switchView('embed'); };
  if ($('dToIdx')) $('dToIdx').onclick = () => indexForRag([{name: d.name, text: d.text, how: d.how + ' · onglet Documents'}], 'docs');''')
rep('''  $('dStop').disabled = !DQ.busy || DQ.stop; $('dClear').disabled = DQ.busy || !DOCS.length;''',
    '''  $('dStop').disabled = !DQ.busy || DQ.stop; $('dClear').disabled = DQ.busy || X.busy || !DOCS.length;''')
# Embedding : badge dans la colonne SOURCE
rep('''      return d.state === 'ready' ? opt((on ? '● ' : '▤ ') + '<code>' + esc(d.name) + '</code>', on ? 'on' : '', busy ? '' : 'doc:' + d.id, 'Texte prêt : ' + d.pass.total + ' passage(s) · ' + d.how)''',
    '''      return d.state === 'ready' ? opt((on ? '● ' : '▤ ') + '<code>' + esc(d.name) + '</code>' + (docIndexed(d) ? ' ◆' : ''), on ? 'on' : '', busy || X.busy ? '' : 'doc:' + d.id, 'Texte prêt : ' + d.pass.total + ' passage(s) · ' + d.how + (docIndexed(d) ? ' · ◆ indexé pour le RAG' : ''))''')

# ---------- 3. Index : « ＋ Depuis Documents » ----------
rep('''<button id="xPaste">Coller un texte</button>''', '''<button id="xPaste">Coller un texte</button><button id="xFromDocs" title="Indexer les documents « texte prêt » de l'onglet Documents">＋ Depuis Documents</button>''')
rep('''  $('xStop').disabled = !X.busy; $('xReindex').disabled''', '''  const toIdx = DOCS.filter(d => d.state === 'ready' && !docIndexed(d));
  $('xFromDocs').disabled = X.busy || !ready || !cp.ok || !toIdx.length;
  $('xFromDocs').textContent = '＋ Depuis Documents' + (toIdx.length ? ' (' + toIdx.length + ')' : '');
  $('xFromDocs').title = toIdx.length ? 'Indexer : ' + toIdx.map(d => d.name).join(', ') : 'Aucun document « texte prêt » non indexé dans l\\'onglet Documents';
  $('xStop').disabled = !X.busy; $('xReindex').disabled''')
rep('''$('xPaste').onclick = openPaste;''', '''$('xPaste').onclick = openPaste;
$('xFromDocs').onclick = () => { const L = DOCS.filter(d => d.state === 'ready' && !docIndexed(d)); if (L.length) indexForRag(L.map(d => ({name: d.name, text: d.text, how: d.how + ' · onglet Documents'})), 'index'); };''')

# ---------- 4. Inférence : liste des documents indexés, encodeur réel ----------
rep('''  set('ragDocs', nDocs ? 'documents : ' + nDocs + ' (mesuré, index en mémoire)' : 'documents : — (ajouter dans Index)', nDocs);''',
'''  { const e = document.querySelector('#ragSk [data-k="ragDocs"]');   // V3.10 : noms des documents indexés (données : jamais traduits)
    if (e) { e.classList.toggle('on', !!nDocs); e.title = nDocs ? X.docs.map(d => d.name + ' · ' + X.chunks.filter(c => c.doc === d.id).length + ' passages').join('\\n') : '';
      e.innerHTML = nDocs ? '<span>Index RAG :</span> ' + nDocs + ' <span>document(s) ·</span> ' + X.docs.map(d => '<code>' + esc(d.name) + '</code>').join(', ') : '<span>documents : — (ajouter dans Index)</span>'; } }''')
rep('''  set('ragEnc', 'encodeur : — (MiniLM, à charger dans Embedding)', false);''',
    '''  set('ragEnc', E.loaded && E.info ? 'encodeur : ' + packById(E.loaded).name + ' chargé' + (X.meta.encoder && X.chunks.length && !sameSig(X.meta.encoder, encSig()) ? ' (différent de celui de l\\'index)' : '') : 'encodeur : — (MiniLM, à charger dans Embedding)', !!E.loaded);''')

# ---------- CSS ----------
i = h.index('</style>'); h = h[:i] + '''
/* V3.10 : documents disponibles pour le RAG */
.dix{color:#c9a7ff;font:10.5px var(--mono)}
.dubtns{display:flex;flex-wrap:wrap;gap:6px}
.duse .warn{color:var(--amber)}
#ragSk [data-k="ragDocs"]{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ragSk [data-k="ragDocs"] code{font:inherit;color:inherit}
@media (max-width:640px){.dubtns button{min-height:44px}#ragSk [data-k="ragDocs"]{white-space:normal;overflow-wrap:anywhere}}
''' + h[i:]

NEW = {
 'ui.index_rag_idb_v310': ('Index · RAG (IndexedDB)', 'Index · RAG (IndexedDB)'),
 'ui.similarite_page_v310': ('Similarité (cette page)', 'Similarity (this page)'),
 'ui.vecteurs_gardes_v310': ('Vecteurs gardés dans cette page : matrice de similarité, perdus au rechargement', 'Vectors kept in this page: similarity matrix, lost on reload'),
 'ui.doc_entier_decoupe_v310': ('Le document entier est découpé, encodé et enregistré dans l\'index lu par le RAG (Inférence)', 'The whole document is split, encoded and saved in the index read by RAG (Inference)'),
 'ui.encoder_indexer_v310': ('▶ Encoder et indexer', '▶ Encode and index'),
 'ui.encoder_v310': ('▶ Encoder', '▶ Encode'),
 'ui.indexation_impossible_v310': ('Indexation impossible :', 'Cannot index:'),
 'ui.indexation_de_v310': ('Indexation de', 'Indexing'),
 'ui.passages_encodes_v310': ('· passages encodés', '· passages encoded'),
 'ui.indexe_v310': ('indexé :', 'indexed:'),
 'ui.passages_dispo_rag_v310': ('passage(s) → disponible pour le RAG (Inférence)', 'passage(s) → available for RAG (Inference)'),
 'ui.deja_index_v310': ('déjà dans l\'index (même contenu) :', 'already in the index (same content):'),
 'ui.non_indexe_v310': ('non indexé :', 'not indexed:'),
 'ui.aucun_encodeur_v310': ('aucun encodeur chargé (vue Embedding)', 'no encoder loaded (Embedding view)'),
 'ui.encodeur_occupe_v310': ('encodeur occupé', 'encoder busy'),
 'ui.indexation_en_cours_v310': ('indexation déjà en cours', 'indexing already in progress'),
 'ui.badge_indexe_v310': ('◆ indexé', '◆ indexed'),
 'ui.indexer_rag_v310': ('⇢ Indexer pour le RAG', '⇢ Index for RAG'),
 'ui.indexe_rag_v310': ('◆ Indexé pour le RAG', '◆ Indexed for RAG'),
 'ui.deja_dans_index_tt_v310': ('Déjà dans l\'index lu par le RAG', 'Already in the index read by RAG'),
 'ui.decouper_encoder_tt_v310': ('Découper, encoder et enregistrer le document entier dans l\'index lu par le RAG', 'Split, encode and save the whole document in the index read by RAG'),
 'ui.indexer_v310': ('Indexer :', 'Index:'),
 'ui.depuis_documents_v310': ('＋ Depuis Documents', '＋ From Documents'),
 'ui.indexer_docs_tt_v310': ('Indexer les documents « texte prêt » de l\'onglet Documents', 'Index the “text ready” documents of the Documents tab'),
 'ui.aucun_doc_non_indexe_v310': ('Aucun document « texte prêt » non indexé dans l\'onglet Documents', 'No unindexed “text ready” document in the Documents tab'),
 'ui.index_rag_v310': ('Index RAG :', 'RAG index:'),
 'ui.document_s_point_v310': ('document(s) ·', 'document(s) ·'),
 'ui.documents_ajouter_v310': ('documents : — (ajouter dans Index)', 'documents: — (add in Index)'),
 'ui.charge_v310': ('chargé', 'loaded'),
 'ui.different_index_v310': ('(différent de celui de l\'index)', '(different from the index one)'),
 'ui.indexe_pour_rag_tt_v310': ('◆ indexé pour le RAG', '◆ indexed for RAG'),
 'ui.texte_saisi_emb_v310': ('texte saisi (vue Embedding)', 'typed text (Embedding view)'),
 'ui.onglet_documents_how_v310': ('· onglet Documents', '· Documents tab'),
 'ui.dest_index_tt_v310': ('Destination Index · RAG :', 'Destination Index · RAG:'),
 'ui.le_document_entier_v310': ('le document entier', 'the whole document'),
 'ui.le_texte_saisi_v310': ('le texte saisi', 'the typed text'),
 'ui.est_decoupe_v310': ('est découpé, encodé et enregistré pour le RAG', 'is split, encoded and saved for RAG'),
}
line = [l for l in h.split('\n') if l.startswith('const NEXUS_LANGS = ')][0]
m = re.match(r'const NEXUS_LANGS = (.*), NEXUS_LANG_ADDED = (.*);$', line)
L = json.loads(m.group(1)); A = json.loads(m.group(2))
frv = set(L['fr']['strings'].values()); added = []
for k, (fr, en) in NEW.items():
    if fr in frv: continue
    L['fr']['strings'][k] = fr; L['en-GB']['strings'][k] = en; added.append(k); frv.add(fr)
A['3.10'] = added
h = h.replace(line, 'const NEXUS_LANGS = ' + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ', NEXUS_LANG_ADDED = ' + json.dumps(A, ensure_ascii=False, separators=(',', ':')) + ';')
os.makedirs(I18N_OUT, exist_ok=True)
for lg in ['fr', 'en-GB']:
    src = json.load(open(os.path.join(I18N_IN, lg + '.json'), encoding='utf-8')); src['strings'] = L[lg]['strings']
    json.dump(src, open(os.path.join(I18N_OUT, lg + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(OUT, 'w', encoding='utf-8').write(h)
print('ok', len(h.encode()), hashlib.sha256(h.encode()).hexdigest(), 'clés', len(added))

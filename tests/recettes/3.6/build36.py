# NEXUS 3.6 = 3.5 + vue Embedding refaite (référence visuelle : onglet Inférence)
import sys, json, re, os, hashlib
SRC, OUT, I18N_IN, I18N_OUT = sys.argv[1:5]
h = open(SRC, encoding='utf-8').read()
def rep(old, new):
    global h
    assert h.count(old) == 1, (h.count(old), old[:90]); h = h.replace(old, new)

# A2 : colonne « lecture / hors session » retirée ; overlay des échanges propre à la vue Embedding
rep('''  <div class="transfer"><span>lecture</span><i class="wire" id="eWireLoad"></i><small id="eTransfer">hors session</small></div>
  <section class="box" id="eRam">''', '''  <section class="box" id="eRam">''')
# B + A6 : flux Source → Outil → Destination et état de la chaîne, sous la ligne haute
rep(''' <section class="box" id="eCpu">''', ''' <section class="box" id="eFlow"><span class="ttl">⇢ CHAÎNE · SOURCE → OUTIL → DESTINATION</span>
  <div class="eflow">
   <div class="efg"><b>SOURCE</b><div class="efo" id="efSrc"></div></div><span class="efa">→</span>
   <div class="efg"><b>OUTIL</b><div class="efo" id="efTool"></div></div><span class="efa">→</span>
   <div class="efg"><b>DESTINATION</b><div class="efo" id="efDst"></div></div>
  </div>
  <div class="echain" id="eChain">—</div>
 </section>
 <section class="box" id="eCpu">''')
rep(''' <div class="bar">
  <button class="go" id="eRun" disabled>▶ Encoder</button>''', ''' <div class="xchg" id="eXchg" hidden aria-live="off"><div class="xh"><b>ÉCHANGES EN COURS</b><small id="eTransfer">hors session</small></div><i class="wire" id="eWireLoad"></i><ol id="eXchgList"></ol></div>
 <div class="bar">
  <button class="go" id="eRun" disabled>▶ Encoder</button>''')

# Overlay : une liste par vue (Inférence, Embedding)
rep('''var XCH = {items: [], t: 0, raf: 0, timer: 0};''', '''var XCH = {items: [], t: 0, raf: 0, timer: 0, lists: {infer: [], embed: []}, ts: {infer: 0, embed: 0}};''')
rep('''  output: 'txt out', stBlk: 'couches', storage: 'stockage', ramBox: 'RAM', ragBar: 'RAG', toolLine: 'outils'};''',
    '''  output: 'txt out', stBlk: 'couches', storage: 'stockage', ramBox: 'RAM', ragBar: 'RAG', toolLine: 'outils',
  eStorage: 'stockage', eRam: 'RAM', eCellW: 'poids', eTexts: 'textes', eTokSt: 'TOKENIZER', eEncSt: 'encodeur', eHidSt: 'sortie par token',
  ePoolSt: 'pooling', eNormSt: 'normalisation L2', eVecSt: 'vecteur', eSimBox: 'similarité'};''')
rep('''function xchPush(text, from, to) {
  XCH.items.unshift({text: String(text ?? ''), from, to}); if (XCH.items.length > 6) XCH.items.length = 6;
  XCH.t = performance.now();''', '''function xchPush(text, from, to) {
  let v = 'infer'; try { if (S.view === 'embed') v = 'embed'; } catch {}
  const L = XCH.lists[v]; L.unshift({text: String(text ?? ''), from, to}); if (L.length > 6) L.length = 6;
  XCH.ts[v] = XCH.t = performance.now();''')
rep('''  XCH.raf = 0; const box = document.getElementById('xchg'); if (!box) return;
  let busy = false; try { busy = isBusy(); } catch {}
  const live = XCH.items.length && (busy || performance.now() - XCH.t < 4000);''', '''  XCH.raf = 0; let v = 'infer'; try { if (S.view === 'embed') v = 'embed'; } catch {}
  const other = document.getElementById(v === 'embed' ? 'xchg' : 'eXchg'); if (other) other.hidden = true;
  const box = document.getElementById(v === 'embed' ? 'eXchg' : 'xchg'); if (!box) return;
  XCH.items = XCH.lists[v];
  let busy = false; try { busy = v === 'embed' ? encBusy() : isBusy(); } catch {}
  const live = XCH.items.length && (busy || performance.now() - XCH.ts[v] < 4000);''')
rep('''  const bar = document.getElementById('stop')?.parentNode, r = bar && bar.getBoundingClientRect();''',
    '''  const bar = document.getElementById(v === 'embed' ? 'eRun' : 'stop')?.parentNode, r = bar && bar.getBoundingClientRect();''')
rep('''  document.getElementById('xchgList').innerHTML = XCH.items.map''', '''  document.getElementById(v === 'embed' ? 'eXchgList' : 'xchgList').innerHTML = XCH.items.map''')
rep('''  if (S.view === 'infer') xchPush(text, fromId, toId);''', '''  if (S.view === 'infer' || S.view === 'embed') xchPush(text, fromId, toId);''')

# A3 : pooling / normalisation en gris tant qu'aucun encodeur n'est chargé
rep('''  $('eVCfg').textContent = pk?.enc ? 'moyenne masquée · L2' : '—';
  $('eNCfg').textContent = pk?.enc ? 'max ' + pk.enc.maxTokens''', '''  $('eCellCfg').classList.toggle('ghostc', !E.loaded);   // V3.6 : valeurs de la fiche du modèle tant que rien n'est chargé
  $('eVCfg').textContent = pk?.enc ? 'moyenne masquée · L2' : '—';
  $('eNCfg').textContent = pk?.enc ? (E.loaded ? '' : 'd\\'après la fiche du modèle, non chargé · ') + 'max ' + pk.enc.maxTokens''')

# A4 : carte CPU réduite au repos (aucun vecteur calculé)
rep('''function renderEmbPipe() {
  const I = E.info, r = E.last?.res[E.sel];''', '''function renderEmbPipe() {
  const I = E.info, r = E.last?.res[E.sel];
  $('viewEmb').classList.toggle('rest', !r); renderEmbFlow();   // V3.6''')

# B + A6 : rendu du flux et de l'état de la chaîne (lit l'état réel : E, encActive, ragBlocker)
rep('''function renderEmbPipe() {''', '''/* V3.6 : flux Source → Outil → Destination. Seules les options réellement disponibles sont actives ;
   les autres sont grisées « non implémenté ». L'état de la chaîne lit E (encodeur), encActive et ragBlocker(). */
function renderEmbFlow() {
  const busy = encBusy();
  const opt = (label, cls, act, title) => '<button type="button" class="efc ' + cls + '"' + (act ? ' data-ef="' + act + '"' : ' disabled') + (title ? ' title="' + esc(title) + '"' : '') + '>' + label + '</button>';
  $('efSrc').innerHTML = opt('● Texte saisi', 'on', '', 'Textes à encoder, ci-dessous') .replace(' disabled', '') +
    opt('Fichiers texte · JSON (vue Index)', '', 'index', 'Ajout de fichiers .txt, .md, .csv, .json, .html dans la vue Index') +
    opt('PDF / DOCX : non implémenté', 'na', '', '');
  $('efTool').innerHTML = encPacks().map(p => {
    const st = E.loaded === p.id ? 'EN RAM' : isComplete(p) ? 'complet' : isPresent(p) ? 'partiel' : 'absent';
    return opt((p.id === (E.loaded || encActive) ? '● ' : '') + esc(p.name) + ' · ' + st, p.id === (E.loaded || encActive) ? 'on' : '', E.loaded || busy ? '' : 'enc:' + p.id, '');
  }).join('');
  $('efDst').innerHTML = opt('● Similarité (cette page)', 'on', '', '').replace(' disabled', '') +
    opt('IndexedDB (vue Index)', '', 'index', 'Index vectoriel du navigateur') +
    opt('Base vectorielle externe : non implémenté', 'na', '', '');
  document.querySelectorAll('#eFlow [data-ef]').forEach(b => b.onclick = e => {
    e.stopPropagation(); const a = b.dataset.ef; if (!a) return;
    if (a === 'index') { switchView('index'); return; }
    if (a.startsWith('enc:') && !E.loaded && !encBusy()) { encActive = a.slice(4); renderAll(); }
  });
  const why = ragBlocker(), ld = E.loaded ? packById(E.loaded) : null;
  $('eChain').className = 'echain ' + (ld ? (why ? 'warn' : 'ok') : 'off');
  $('eChain').textContent = ld ? 'Encodeur chargé : ' + ld.name + ' · ' + (why ? 'RAG indisponible : ' + why : 'RAG possible (' + (rag.on ? 'activé' : 'désactivé') + ')')
    : (E.phase === 'loading' ? 'Encodeur en cours de chargement · RAG indisponible' : 'Encodeur non chargé · RAG indisponible');
}
function renderEmbPipe() {''')

CSS = '''
/* ===== V3.6 : vue Embedding, sur le modèle de l'onglet Inférence ===== */
@media (min-width:641px){
 #viewEmb>.top{grid-template-columns:270px minmax(0,1fr)}
 #viewEmb{grid-template-rows:auto auto minmax(0,1fr) minmax(150px,31%) auto}
 #viewEmb.rest{grid-template-rows:auto auto max-content minmax(0,1fr) auto}
 #viewEmb.rest #eCpu .stg{min-height:0}
 #viewEmb.rest #eCpu .epipe{height:150px}
 #viewEmb.rest #eMaskSvg{max-height:70px}
}
#eStorage>.ttl{white-space:nowrap}
#eFlow{display:flex;flex-direction:column;gap:4px}
.eflow{display:grid;grid-template-columns:minmax(0,1fr) 14px minmax(0,1fr) 14px minmax(0,1fr);gap:4px;align-items:start}
.efg{display:flex;flex-direction:column;gap:3px;min-width:0}
.efg>b{font:bold 9.5px var(--mono);letter-spacing:.5px;color:#8fe6ff}
.efo{display:flex;flex-wrap:wrap;gap:3px}
.efa{color:var(--dim);align-self:center;text-align:center}
.efc{font-size:11px;min-height:26px;padding:2px 7px}
.efc.on{border-color:#3fb6d8;color:#bff2ff;background:#0d2a3a}
.efc.na,.efc:disabled:not(.on){color:#4f5f6d;border-style:dashed;font-style:italic;cursor:default}
.efc.na{text-decoration:line-through;opacity:.7}
.echain{font:10.5px var(--mono);color:var(--dim)}.echain.ok{color:var(--green)}.echain.warn{color:var(--amber)}.echain.off{color:#8a9bb0}
#eCellCfg.ghostc .v,#eCellCfg.ghostc small{color:#4f5f6d;font-style:italic}
@media (max-width:640px){
 .eflow{grid-template-columns:minmax(0,1fr)}.efa{transform:rotate(90deg);justify-self:start;padding-left:8px}
 .efc{min-height:40px;font-size:13px}
 #viewEmb>.bar{position:static;margin:0;box-shadow:none;background:none;border-top:0;padding:6px 0 0}
 .bar>#eHint{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 #viewEmb.rest #eCpu .stg{min-height:0}
 #viewEmb.rest #eMaskSvg{max-height:90px}
 #viewEmb.rest #eCpu .vbars,#viewEmb.rest #eCpu .heat{min-height:0;height:auto}
}
'''
i = h.index('</style>'); h = h[:i] + CSS + h[i:]

# Langues
NEW = {
 'ui.chaine_source_outil_destination': ('⇢ CHAÎNE · SOURCE → OUTIL → DESTINATION', '⇢ CHAIN · SOURCE → TOOL → DESTINATION'),
 'ui.source_v36': ('SOURCE', 'SOURCE'),
 'ui.outil_v36': ('OUTIL', 'TOOL'),
 'ui.destination_v36': ('DESTINATION', 'DESTINATION'),
 'ui.texte_saisi_v36': ('● Texte saisi', '● Typed text'),
 'ui.textes_a_encoder_ci_dessous': ('Textes à encoder, ci-dessous', 'Texts to encode, below'),
 'ui.fichiers_texte_json_vue_index': ('Fichiers texte · JSON (vue Index)', 'Text files · JSON (Index view)'),
 'ui.ajout_de_fichiers_vue_index': ('Ajout de fichiers .txt, .md, .csv, .json, .html dans la vue Index', 'Add .txt, .md, .csv, .json, .html files in the Index view'),
 'ui.pdf_docx_non_implemente': ('PDF / DOCX : non implémenté', 'PDF / DOCX: not implemented'),
 'ui.similarite_cette_page': ('● Similarité (cette page)', '● Similarity (this page)'),
 'ui.indexeddb_vue_index': ('IndexedDB (vue Index)', 'IndexedDB (Index view)'),
 'ui.index_vectoriel_du_navigateur': ('Index vectoriel du navigateur', 'Browser vector index'),
 'ui.base_vectorielle_externe_non_implemente_v36': ('Base vectorielle externe : non implémenté', 'External vector database: not implemented'),
 'ui.encodeur_charge_v36': ('Encodeur chargé', 'Encoder loaded'),
 'ui.rag_indisponible_v36': ('RAG indisponible', 'RAG unavailable'),
 'ui.rag_possible_v36': ('RAG possible', 'RAG possible'),
 'ui.encodeur_non_charge_rag_indisponible': ('Encodeur non chargé · RAG indisponible', 'Encoder not loaded · RAG unavailable'),
 'ui.encodeur_en_cours_de_chargement_rag_indisponible': ('Encodeur en cours de chargement · RAG indisponible', 'Encoder loading · RAG unavailable'),
 'ui.d_apres_la_fiche_du_modele_non_charge': ("d'après la fiche du modèle, non chargé", 'from the model card, not loaded'),
 'ui.encodeur_v36': ('encodeur', 'encoder'),
 'ui.sortie_par_token_v36': ('sortie par token', 'output per token'),
 'ui.vecteur_v36': ('vecteur', 'vector'),
 'ui.similarite_v36': ('similarité', 'similarity'),
 'ui.textes_v36': ('textes', 'texts'),
 'ui.activé_v36': ('activé', 'enabled'),
 'ui.desactive_v36': ('désactivé', 'disabled'),
}
line = [l for l in h.split('\n') if l.startswith('const NEXUS_LANGS = ')][0]
m = re.match(r'const NEXUS_LANGS = (.*), NEXUS_LANG_ADDED = (.*);$', line)
L = json.loads(m.group(1)); A = json.loads(m.group(2))
frv = set(L['fr']['strings'].values()); added = []
for k, (fr, en) in NEW.items():
    if fr in frv: print('déjà connu :', fr); continue
    L['fr']['strings'][k] = fr; L['en-GB']['strings'][k] = en; added.append(k)
A['3.6'] = added
h = h.replace(line, 'const NEXUS_LANGS = ' + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ', NEXUS_LANG_ADDED = ' + json.dumps(A, ensure_ascii=False, separators=(',', ':')) + ';')
os.makedirs(I18N_OUT, exist_ok=True)
for lg in ['fr', 'en-GB']:
    src = json.load(open(os.path.join(I18N_IN, lg + '.json'), encoding='utf-8')); src['strings'] = L[lg]['strings']
    json.dump(src, open(os.path.join(I18N_OUT, lg + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(OUT, 'w', encoding='utf-8').write(h)
print('ok', len(h.encode()), hashlib.sha256(h.encode()).hexdigest(), 'clés', len(added))

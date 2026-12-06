# NEXUS 3.7 = 3.6 + outils documentaires optionnels (PDF : pdf.js ; OCR : Tesseract.js)
import sys, json, re, os, hashlib
SRC, OUT, I18N_IN, I18N_OUT, TOOLSJS = sys.argv[1:6]
h = open(SRC, encoding='utf-8').read()
def rep(old, new, cnt=1):
    global h
    assert h.count(old) == cnt, (h.count(old), old[:90]); h = h.replace(old, new)
tools = open(TOOLSJS, encoding='utf-8').read()

# Code des outils, juste avant l'extraction
rep('/* ---------- Extraction ---------- */', tools + '\n/* ---------- Extraction ---------- */')
# Extraction : PDF et images passent par les outils quand ils sont actifs
rep('''  if (!TEXT_EXT.includes(ext)) throw Error('extraction non disponible dans le navigateur pour « .' + ext + ' » (PDF, DOCX… exigent une bibliothèque non incluse) : convertir en texte');''',
'''  if (ext === 'pdf') { if (!toolActive('pdf')) throw Error('outil PDF non chargé (Téléchargement → Outils documentaires)'); return await pdfExtract(f); }
  if (OCR_EXT.includes(ext)) { if (!toolActive('ocr')) throw Error('outil OCR non chargé (Téléchargement → Outils documentaires)'); const r = await ocrImage(f); return {text: r.text, how: 'OCR · Tesseract.js 5.1.1 · eng+fra · confiance ' + Math.round(r.conf) + ' %', warn: r.conf < 60 ? 'confiance OCR faible : relire le texte extrait' : null}; }
  if (!TEXT_EXT.includes(ext)) throw Error('extraction non disponible dans le navigateur pour « .' + ext + ' » (DOCX… exige une bibliothèque non incluse) : convertir en texte');''')
rep('''accept=".txt,.md,.markdown,.csv,.tsv,.json,.log,.html,.htm,.xml,.pdf,.docx">''', '''accept=".txt,.md,.markdown,.csv,.tsv,.json,.log,.html,.htm,.xml,.pdf,.docx,.png,.jpg,.jpeg,.webp,.bmp">''')
# Vue Téléchargement : panneau des outils
i = h.index('<main id="viewAcq" hidden>'); j = h.index('\n</main>', i)
h = h[:j] + '''
 <section class="box" id="toolBox"><span class="ttl">◈ OUTILS DOCUMENTAIRES · OPTIONNELS</span><span class="meta">aucun téléchargement sans clic</span>
  <p class="mini">Ces bibliothèques ne sont pas incluses dans NEXUS. Avant tout téléchargement : taille, source et licence de chaque fichier. Chaque fichier est contrôlé (taille exacte et SHA-256) avant activation.</p>
  <div class="tcards" id="toolCards"></div>
 </section>''' + h[j:]
rep('<input hidden id="xIdxInput"', '<input hidden id="toolInput" type="file" multiple accept=".js,.mjs,.gz">\n<input hidden id="xIdxInput"')
# Dossier : recherche de outils/ ; import de dossier : fichiers d'outils reconnus
rep('''    for (const p of PACKS) await scanPack(p);''', '''    for (const p of PACKS) await scanPack(p);
    await toolScanFolder();''')
rep('''    else ignored.push(f.name);''', '''    else if (DTOOL_FILE.has(f.name)) { toolAdd(f).then(() => renderAll()); n++; }
    else ignored.push(f.name);''')
rep('function renderAll() { renderRag();', 'function renderAll() { renderRag(); renderDocTools();')
rep('''$('acqFilesBtn').onclick =''', '''$('toolInput').onchange = async e => { for (const f of [...e.target.files]) { if (!DTOOL_FILE.has(f.name)) { log('Outils · fichier ignoré : ' + f.name); continue; } await toolAdd(f); } e.target.value = ''; renderAll(); };
$('acqFilesBtn').onclick =''')
# Flux Embedding : PDF et images selon l'état réel des outils
rep('''    opt('PDF / DOCX : non implémenté', 'na', '', '');''', '''    (toolActive('pdf') ? opt('PDF (vue Index)', '', 'index', 'Outil PDF actif : pdf.js 4.10.38') : opt('PDF : outil non chargé', 'off', 'tools', 'Téléchargement → Outils documentaires')) +
    (toolActive('ocr') ? opt('Images · OCR (vue Index)', '', 'index', 'Outil OCR actif : Tesseract.js 5.1.1') : opt('Images · OCR : outil non chargé', 'off', 'tools', 'Téléchargement → Outils documentaires')) +
    opt('DOCX : non implémenté', 'na', '', '');''')
rep('''    if (a === 'index') { switchView('index'); return; }''', '''    if (a === 'index') { switchView('index'); return; }
    if (a === 'tools') { switchView('acquire'); setTimeout(() => $('toolBox')?.scrollIntoView({block: 'nearest'}), 50); return; }''')

CSS = '''
/* ===== V3.7 : outils documentaires (PDF, OCR) ===== */
#toolBox{grid-column:1/-1;border-color:#2f5f9e;background:linear-gradient(135deg,#071426 0%,#0a1b33 55%,#120a2a 100%)}
#toolBox>.ttl{color:#9fd8ff}
.tcards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.tcard{position:relative;border:1px solid #2b5870;border-radius:10px;padding:10px 12px;background:#050f1dcc;display:flex;flex-direction:column;gap:6px;overflow:hidden}
.tcard:before{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,transparent 0 3px,#3fb6d80a 3px 4px)}
.tcard.active{border-color:#2fd39a;box-shadow:0 0 18px #2fd39a33,inset 0 0 22px #2fd39a14}
.tcard.verified{border-color:#3fb6d8;box-shadow:0 0 14px #3fb6d822}
.tcard.download,.tcard.verify{border-color:#ffb347;box-shadow:0 0 16px #ffb34733}
.tcard.error{border-color:#ff5d6c;box-shadow:0 0 14px #ff5d6c33}
.tcard.absent,.tcard.partial{filter:saturate(.55)}
.thead{display:flex;gap:10px;align-items:center}.thead>div:last-child{display:flex;flex-direction:column;gap:2px;min-width:0}
.thead b{font:bold 13px var(--mono);color:#dff4ff;letter-spacing:.5px}.thead small{color:var(--dim);font-size:11px}
.tringw{flex:none;width:64px;height:64px}
.tring{width:64px;height:64px}.tring .tr0{fill:none;stroke:#12314a;stroke-width:6}
.tring .tr1{fill:none;stroke:#3fb6d8;stroke-width:6;stroke-linecap:round;transition:stroke-dasharray .25s}
.tring .tr1.active{stroke:#2fd39a}.tring .tr1.download,.tring .tr1.verify{stroke:#ffb347}.tring .tr1.error{stroke:#ff5d6c}.tring .tr1.absent{stroke:#34506a}
.tring text{font:bold 12px var(--mono);fill:#cfe9f5}
.tstate{font:bold 10.5px var(--mono);letter-spacing:.5px;text-transform:uppercase;color:#8a9bb0}
.tstate.active{color:#2fd39a}.tstate.verified{color:#3fb6d8}.tstate.download,.tstate.verify{color:#ffb347}.tstate.error{color:#ff5d6c}
@media (prefers-reduced-motion:no-preference){.tcard.download .tstate,.tcard.verify .tstate{animation:tblink 1s steps(2) infinite}}
@keyframes tblink{50%{opacity:.45}}
.tmeta{display:grid;grid-template-columns:auto minmax(0,1fr);gap:1px 10px;margin:0;font-size:11px}.tmeta dt{color:var(--dim)}.tmeta dd{margin:0;color:#cfe5ee;overflow-wrap:anywhere}
.tfiles{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;font:10.5px var(--mono)}
.tfiles li{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:8px;color:#8a9bb0;border-left:2px solid #24425a;padding-left:6px}
.tfiles li small{grid-column:1/-1;color:#5d7484;font-size:9.5px}
.tfiles li.ok{color:#bff2e0;border-left-color:#2fd39a}.tfiles li.ko{color:#ffb0b7;border-left-color:#ff5d6c}
.tprog{font:10.5px var(--mono);color:#ffd08a;min-height:13px}.terr{font:11px var(--mono);color:#ff8a95;overflow-wrap:anywhere}
.tbtns{display:flex;gap:6px;flex-wrap:wrap}.tbtns button{min-height:32px}
.efc.off{color:#6f8394;border-style:dashed;font-style:italic}
@media (max-width:640px){.tcards{grid-template-columns:minmax(0,1fr)}.tbtns button{min-height:44px;flex:1 1 auto}.tmeta,.tfiles{font-size:12px}}
'''
i = h.index('</style>'); h = h[:i] + CSS + h[i:]

NEW = {
 'ui.outils_documentaires_optionnels': ('◈ OUTILS DOCUMENTAIRES · OPTIONNELS', '◈ DOCUMENT TOOLS · OPTIONAL'),
 'ui.aucun_telechargement_sans_clic': ('aucun téléchargement sans clic', 'no download without a click'),
 'ui.ces_bibliotheques_ne_sont_pas_incluses': ('Ces bibliothèques ne sont pas incluses dans NEXUS. Avant tout téléchargement : taille, source et licence de chaque fichier. Chaque fichier est contrôlé (taille exacte et SHA-256) avant activation.', 'These libraries are not included in NEXUS. Before any download: size, source and licence of each file. Each file is checked (exact size and SHA-256) before activation.'),
 'ui.extraction_pdf_v37': ('Extraction PDF', 'PDF extraction'),
 'ui.ocr_texte_dans_les_images': ('OCR · texte dans les images', 'OCR · text in images'),
 'ui.texte_des_pdf_pages': ('texte des PDF (pages qui contiennent du texte)', 'text of PDFs (pages that contain text)'),
 'ui.images_png_jpg_webp_ocr': ("images PNG, JPG, WEBP et pages PDF scannées (avec l'outil PDF) · anglais + français", 'PNG, JPG, WEBP images and scanned PDF pages (with the PDF tool) · English + French'),
 'ui.taille_v37': ('Taille', 'Size'), 'ui.source_v37': ('Source', 'Source'), 'ui.licence_v37': ('Licence', 'Licence'), 'ui.rangement_v37': ('Rangement', 'Storage'),
 'ui.fichiers_v37': ('fichiers', 'files'),
 'ui.cdn_jsdelivr_paquets_npm': ('cdn.jsdelivr.net (paquets npm)', 'cdn.jsdelivr.net (npm packages)'),
 'ui.memoire_de_la_page_session': ('mémoire de la page (session)', 'page memory (session)'),
 'ui.dossier_des_modeles_outils': ('dossier des modèles → outils/', 'model folder → outils/'),
 'ui.non_charge_v37': ('non chargé', 'not loaded'), 'ui.incomplet_v37': ('incomplet', 'incomplete'), 'ui.telechargement_v37': ('téléchargement', 'downloading'),
 'ui.verification_v37': ('vérification', 'checking'), 'ui.verifie_v37': ('vérifié', 'verified'), 'ui.actif_v37': ('actif', 'active'), 'ui.erreur_v37': ('erreur', 'error'),
 'ui.telecharger_v37': ('⇣ Télécharger', '⇣ Download'), 'ui.activer_v37': ('◈ Activer', '◈ Activate'), 'ui.desactiver_v37': ('■ Désactiver', '■ Deactivate'),
 'ui.interrompre_v37': ('■ Interrompre', '■ Stop'), 'ui.importer_les_fichiers_v37': ('＋ Importer les fichiers', '＋ Import the files'),
 'ui.sha_256_attendu': ('SHA-256 attendu', 'expected SHA-256'),
 'ui.pdf_vue_index': ('PDF (vue Index)', 'PDF (Index view)'), 'ui.pdf_outil_non_charge': ('PDF : outil non chargé', 'PDF: tool not loaded'),
 'ui.images_ocr_vue_index': ('Images · OCR (vue Index)', 'Images · OCR (Index view)'), 'ui.images_ocr_outil_non_charge': ('Images · OCR : outil non chargé', 'Images · OCR: tool not loaded'),
 'ui.docx_non_implemente': ('DOCX : non implémenté', 'DOCX: not implemented'),
 'ui.telechargement_outils_documentaires': ('Téléchargement → Outils documentaires', 'Download → Document tools'),
 'ui.outil_pdf_non_charge_err': ('outil PDF non chargé (Téléchargement → Outils documentaires)', 'PDF tool not loaded (Download → Document tools)'),
 'ui.outil_ocr_non_charge_err': ('outil OCR non chargé (Téléchargement → Outils documentaires)', 'OCR tool not loaded (Download → Document tools)'),
 'ui.extraction_pdf_ocr_v37': ('extraction PDF / OCR', 'PDF extraction / OCR'),
 'ui.pdf_actif': ('PDF actif', 'PDF active'), 'ui.pdf_non_charge': ('PDF non chargé', 'PDF not loaded'), 'ui.ocr_actif': ('OCR actif', 'OCR active'), 'ui.ocr_non_charge': ('OCR non chargé', 'OCR not loaded'),
 'ui.activation_v37': ('activation', 'activation'),
 'ui.reseau_inaccessible_v37': ('réseau inaccessible', 'network unreachable'),
 'ui.verifier_la_connexion_ou_importer': ('Vérifier la connexion, ou importer les fichiers à la main', 'Check the connection, or import the files by hand'),
}
line = [l for l in h.split('\n') if l.startswith('const NEXUS_LANGS = ')][0]
m = re.match(r'const NEXUS_LANGS = (.*), NEXUS_LANG_ADDED = (.*);$', line)
L = json.loads(m.group(1)); A = json.loads(m.group(2))
frv = set(L['fr']['strings'].values()); added = []
for k, (fr, en) in NEW.items():
    if fr in frv: continue
    L['fr']['strings'][k] = fr; L['en-GB']['strings'][k] = en; added.append(k)
A['3.7'] = added
h = h.replace(line, 'const NEXUS_LANGS = ' + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ', NEXUS_LANG_ADDED = ' + json.dumps(A, ensure_ascii=False, separators=(',', ':')) + ';')
os.makedirs(I18N_OUT, exist_ok=True)
for lg in ['fr', 'en-GB']:
    src = json.load(open(os.path.join(I18N_IN, lg + '.json'), encoding='utf-8')); src['strings'] = L[lg]['strings']
    json.dump(src, open(os.path.join(I18N_OUT, lg + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(OUT, 'w', encoding='utf-8').write(h)
print('ok', len(h.encode()), hashlib.sha256(h.encode()).hexdigest(), 'clés', len(added))

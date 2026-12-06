# NEXUS 3.8 = 3.7 + PDF / image lus directement dans la vue Embedding (source de la chaîne)
import sys, json, re, os, hashlib
SRC, OUT, I18N_IN, I18N_OUT = sys.argv[1:5]
h = open(SRC, encoding='utf-8').read()
def rep(old, new):
    global h
    assert h.count(old) == 1, (h.count(old), old[:90]); h = h.replace(old, new)
rep('''  $('efSrc').innerHTML = opt('● Texte saisi', 'on', '', 'Textes à encoder, ci-dessous') .replace(' disabled', '') +
    opt('Fichiers texte · JSON (vue Index)', '', 'index', 'Ajout de fichiers .txt, .md, .csv, .json, .html dans la vue Index') +
    (toolActive('pdf') ? opt('PDF (vue Index)', '', 'index', 'Outil PDF actif : pdf.js 4.10.38') : opt('PDF : outil non chargé', 'off', 'tools', 'Téléchargement → Outils documentaires')) +
    (toolActive('ocr') ? opt('Images · OCR (vue Index)', '', 'index', 'Outil OCR actif : Tesseract.js 5.1.1') : opt('Images · OCR : outil non chargé', 'off', 'tools', 'Téléchargement → Outils documentaires')) +''',
'''  const sk = EMB_SRC.kind, doc = k => sk === k ? '● ' + (k === 'pdf' ? 'PDF' : 'Image') + ' · <code>' + esc(EMB_SRC.name) + '</code>' : (k === 'pdf' ? 'PDF' : 'Images · OCR');
  $('efSrc').innerHTML = opt((sk === 'text' ? '● ' : '') + 'Texte saisi', sk === 'text' ? 'on' : '', '', 'Textes à encoder, ci-dessous').replace(' disabled', '') +
    opt('Fichiers texte · JSON (vue Index)', '', 'index', 'Ajout de fichiers .txt, .md, .csv, .json, .html dans la vue Index') +
    (toolActive('pdf') ? opt(doc('pdf'), sk === 'pdf' ? 'on' : '', busy ? '' : 'doc:pdf', 'Choisir un PDF : son texte remplit « Textes à encoder » (pdf.js 4.10.38)') : opt('PDF : outil non chargé', 'off', 'tools', 'Téléchargement → Outils documentaires')) +
    (toolActive('ocr') ? opt(doc('img'), sk === 'img' ? 'on' : '', busy ? '' : 'doc:img', 'Choisir une image : le texte lu par OCR remplit « Textes à encoder » (Tesseract.js 5.1.1)') : opt('Images · OCR : outil non chargé', 'off', 'tools', 'Téléchargement → Outils documentaires')) +''')
rep('''  <div class="echain" id="eChain">—</div>''', '''  <div class="esrcnote" id="eSrcNote" hidden></div>
  <div class="echain" id="eChain">—</div>''')
rep('''  const why = ragBlocker(), ld = E.loaded ? packById(E.loaded) : null;
  $('eChain').className''', '''  const sn = $('eSrcNote'); sn.hidden = !EMB_NOTE || EMB_SRC.kind === 'text' && EMB_NOTE.cls !== 'err' && EMB_NOTE.cls !== '';
  if (EMB_NOTE) { sn.className = 'esrcnote ' + EMB_NOTE.cls; sn.innerHTML = EMB_NOTE.html; }
  const why = ragBlocker(), ld = E.loaded ? packById(E.loaded) : null;
  $('eChain').className''')
i = h.index('</style>'); h = h[:i] + '''
/* V3.8 : lecture d'un PDF / d'une image dans Embedding */
.esrcnote{font:10.5px var(--mono);color:#cfe5ee;overflow-wrap:anywhere}.esrcnote.ok{color:#9ff0cf}.esrcnote.warn{color:var(--amber)}.esrcnote.err{color:#ff8a95}
.esrcnote code,.efc code{font:inherit;color:inherit}
''' + h[i:]
rep('''    if (a === 'index') { switchView('index'); return; }
    if (a === 'tools')''', '''    if (a === 'index') { switchView('index'); return; }
    if (a === 'doc:pdf' || a === 'doc:img') { const i = $('eDocInput'); i.accept = a === 'doc:pdf' ? '.pdf,application/pdf' : OCR_EXT.map(x => '.' + x).join(','); i.click(); return; }
    if (a === 'tools')''')
rep('''function renderEmbFlow() {''', '''/* V3.8 : source des textes de la vue Embedding. Un PDF (pdf.js) ou une image (OCR) est lu ici, sans changer de vue :
   le texte extrait est découpé (paragraphes, puis phrases) et les 8 premiers passages remplissent « Textes à encoder ». */
let EMB_SRC = {kind: 'text'}, EMB_NOTE = null;   // EMB_NOTE : ligne d'état de la dernière lecture (le nom du fichier est une donnée : jamais traduit)
function docToLines(text, max) {
  const paras = String(text).split(/\\n\\s*\\n/).map(s => s.replace(/\\s+/g, ' ').trim()).filter(s => s.length > 2);
  let parts = paras; if (parts.length < max) parts = paras.flatMap(p => p.split(/(?<=[.!?])\\s+/)).map(s => s.trim()).filter(s => s.length > 2);
  return {lines: parts.slice(0, max), total: parts.length};
}
async function embReadDoc(f) {
  if (!f || encBusy()) return;
  const kind = /\\.pdf$/i.test(f.name) ? 'pdf' : 'img';
  EMB_NOTE = {cls: '', html: '<span>Lecture de</span> <code>' + esc(f.name) + '</code>…'}; renderEmbFlow(); xchPush(f.name, kind === 'pdf' ? 'efSrc' : 'efSrc', 'eTexts');
  try {
    const ex = await extractFile(f); const {lines, total} = docToLines(ex.text, 8);
    if (!lines.length) throw Error('aucun texte trouvé' + (ex.warn ? ' (' + ex.warn + ')' : ''));
    $('eTexts').value = lines.join('\\n'); EMB_SRC = {kind, name: f.name, how: ex.how, n: lines.length, total};
    log('Embedding · source ' + f.name + ' · ' + ex.how + ' · ' + lines.length + ' passage(s) sur ' + total);
    EMB_NOTE = {cls: ex.warn ? 'warn' : 'ok', html: '<code>' + esc(f.name) + '</code> <span>lu : ' + esc(ex.how) + ' · ' + lines.length + ' passage(s) sur ' + total + ' copiés dans « Textes à encoder »' + (ex.warn ? ' · ' + esc(ex.warn) : '') + '</span>'};
    embHint('');
  } catch (e) { EMB_NOTE = {cls: 'err', html: '<span>Lecture impossible :</span> <code>' + esc(f.name) + '</code> <span>' + esc(e.message || e) + '</span>'}; }
  renderAll();
}
function renderEmbFlow() {''')
rep('''$('eTexts').addEventListener('keydown',''', '''$('eDocInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; embReadDoc(f); };
$('eTexts').addEventListener('input', () => { if (EMB_SRC.kind !== 'text') { EMB_SRC = {kind: 'text'}; EMB_NOTE = null; renderEmbFlow(); } });
$('eTexts').addEventListener('keydown',''')
rep('''$('eExamples').onclick = () => { if (encBusy()) return; ''', '''$('eExamples').onclick = () => { if (encBusy()) return; EMB_SRC = {kind: 'text'}; EMB_NOTE = null; ''')
rep('<input hidden id="toolInput"', '<input hidden id="eDocInput" type="file">\n<input hidden id="toolInput"')
XN = {'efSrc': 'source'}
rep("  ePoolSt: 'pooling',", "  efSrc: 'source', ePoolSt: 'pooling',")

NEW = {
 'ui.texte_saisi_v38': ('Texte saisi', 'Typed text'),
 'ui.images_ocr_v38': ('Images · OCR', 'Images · OCR'),
 'ui.image_v38': ('Image', 'Image'),
 'ui.choisir_un_pdf_v38': ('Choisir un PDF : son texte remplit « Textes à encoder » (pdf.js 4.10.38)', 'Choose a PDF: its text fills “Texts to encode” (pdf.js 4.10.38)'),
 'ui.choisir_une_image_v38': ('Choisir une image : le texte lu par OCR remplit « Textes à encoder » (Tesseract.js 5.1.1)', 'Choose an image: the text read by OCR fills “Texts to encode” (Tesseract.js 5.1.1)'),
 'ui.lecture_de_v38': ('Lecture de', 'Reading'),
 'ui.lu_v38': ('lu :', 'read:'),
 'ui.passage_s_sur_v38': ('passage(s) sur', 'passage(s) out of'),
 'ui.copies_dans_textes_a_encoder': ('copiés dans « Textes à encoder »', 'copied into “Texts to encode”'),
 'ui.lecture_impossible_v38': ('Lecture impossible', 'Cannot read'),
 'ui.aucun_texte_trouve_v38': ('aucun texte trouvé', 'no text found'),
 'ui.source_v38': ('source', 'source'),
}
line = [l for l in h.split('\n') if l.startswith('const NEXUS_LANGS = ')][0]
m = re.match(r'const NEXUS_LANGS = (.*), NEXUS_LANG_ADDED = (.*);$', line)
L = json.loads(m.group(1)); A = json.loads(m.group(2))
frv = set(L['fr']['strings'].values()); added = []
for k, (fr, en) in NEW.items():
    if fr in frv: continue
    L['fr']['strings'][k] = fr; L['en-GB']['strings'][k] = en; added.append(k)
A['3.8'] = added
h = h.replace(line, 'const NEXUS_LANGS = ' + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ', NEXUS_LANG_ADDED = ' + json.dumps(A, ensure_ascii=False, separators=(',', ':')) + ';')
os.makedirs(I18N_OUT, exist_ok=True)
for lg in ['fr', 'en-GB']:
    src = json.load(open(os.path.join(I18N_IN, lg + '.json'), encoding='utf-8')); src['strings'] = L[lg]['strings']
    json.dump(src, open(os.path.join(I18N_OUT, lg + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(OUT, 'w', encoding='utf-8').write(h)
print('ok', len(h.encode()), hashlib.sha256(h.encode()).hexdigest(), 'clés', len(added))

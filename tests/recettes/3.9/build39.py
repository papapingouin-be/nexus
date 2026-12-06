# NEXUS 3.9 = 3.8 + onglet Documents (chaque source → texte ; un document « texte prêt » est sélectionnable dans Embedding)
import sys, json, re, os, hashlib
SRC, OUT, I18N_IN, I18N_OUT = sys.argv[1:5]
h = open(SRC, encoding='utf-8').read()
def rep(old, new):
    global h
    assert h.count(old) == 1, (h.count(old), old[:90]); h = h.replace(old, new)

# 1. Onglet dans l'en-tête, entre Inférence et Embedding
rep('<button data-mode="infer" class="on">Inférence</button><button data-mode="embed">Embedding</button>',
    '<button data-mode="infer" class="on">Inférence</button><button data-mode="docs">Documents</button><button data-mode="embed">Embedding</button>')

# 2. Vue Documents (même gabarit que les autres vues : haut à deux cadres, traitement, deux cadres, barre)
rep('<main id="viewEmb" class="view" hidden>', '''<main id="viewDoc" class="view" hidden>
 <div class="top xtop">
  <section class="box" id="dSrcBox">
   <span class="ttl">⇲ SOURCES · ce qui peut devenir du texte</span><span class="meta" id="dSrcMeta">—</span>
   <div class="dsrc" id="dSrc"></div>
  </section>
  <section class="box" id="dListBox">
   <span class="ttl">▤ DOCUMENTS · état du traitement</span><span class="meta" id="dListMeta">—</span>
   <div class="dleg" id="dLeg"></div>
   <div id="dList" class="xlist"></div>
  </section>
 </div>
 <section class="box" id="dPipeBox">
  <span class="ttl">▦ TRAITEMENT · fichier → outil → texte → prêt</span><span class="meta" id="dJob">au repos</span>
  <div class="pipe dpipe">
   <div class="stg" id="dS1"><h4><span>1 · FICHIER</span><i class="t obs">OBS</i></h4><div class="big" id="dV1">—</div><small id="dN1">nom, type, taille</small></div>
   <div class="ar">→</div>
   <div class="stg" id="dS2"><h4><span>2 · OUTIL</span></h4><div class="big" id="dV2">—</div><small id="dN2">lecture UTF-8, pdf.js ou OCR</small></div>
   <div class="ar">→</div>
   <div class="stg" id="dS3"><h4><span>3 · TEXTE</span><i class="t obs">OBS</i></h4><div class="big" id="dV3">—</div><small id="dN3">caractères et lignes</small></div>
   <div class="ar">→</div>
   <div class="stg" id="dS4"><h4><span>4 · PRÊT</span></h4><div class="big" id="dV4">—</div><small id="dN4">sélectionnable dans Embedding</small></div>
  </div>
 </section>
 <div class="io">
  <section class="box" id="dPrevBox"><span class="ttl">¶ TEXTE EXTRAIT</span><span class="meta" id="dPrevMeta">—</span><pre id="dPrev" class="dprev"></pre></section>
  <section class="box" id="dUseBox"><span class="ttl">⇢ UTILISATION</span><span class="meta" id="dUseMeta">—</span><div id="dUse" class="duse"></div></section>
 </div>
 <div class="bar">
  <button class="go" id="dRun" disabled>▶ Traiter</button>
  <button id="dStop" disabled>■ Interrompre</button>
  <span id="dHint"></span>
  <span class="spacer"></span>
  <button id="dClear">Vider la liste</button>
 </div>
</main>
<input hidden id="dFileInput" type="file" multiple>

<main id="viewEmb" class="view" hidden>''')

rep("$('viewInfer').hidden = v !== 'infer';", "$('viewInfer').hidden = v !== 'infer'; $('viewDoc').hidden = v !== 'docs';")

# 3. CSS
i = h.index('</style>'); h = h[:i] + '''
/* V3.9 : onglet Documents */
#viewDoc{grid-template-rows:minmax(170px,1fr) auto minmax(150px,1fr) auto}
#viewDoc>.top{min-height:0}
#dSrcBox,#dListBox,#dPrevBox,#dUseBox{display:flex;flex-direction:column;gap:5px;min-height:0}
#dSrcBox{border-color:#7a5d33}#dSrcBox>.ttl{color:#ffd08a}#dListBox{border-color:#2f7c62}#dListBox>.ttl{color:#8ff0c8}
#dPipeBox{display:flex;flex-direction:column;gap:6px;border-color:#327f97;padding-top:14px}
.dsrc{display:grid;grid-template-columns:repeat(auto-fill,minmax(122px,1fr));gap:5px;overflow:auto;min-height:0;align-content:start}
.dtile{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:4px 7px;text-align:left;min-height:46px;min-width:0;border:1px solid #2d6a80;border-radius:4px;background:#0a1d2b}
.dtile .di{font:bold 13px var(--mono);color:#8fe6ff}
.dtile b{font-size:11px;color:#e8f6ff}.dtile small{font:9.5px var(--mono);color:var(--dim);overflow-wrap:anywhere;max-width:100%}
.dtile.off{border-style:dashed}.dtile.off b{color:#8fa4b4}.dtile.off .di{color:#6f8394}.dtile.off small{color:var(--amber)}
.dtile.na{border-style:dashed;opacity:.55;cursor:default}.dtile.na b{text-decoration:line-through;color:#6f8394}.dtile.na .di{color:#4f5f6d}
.dleg{display:flex;flex-wrap:wrap;gap:3px 12px;font:10.5px var(--mono);color:var(--dim)}
.dleg b{font-weight:normal}
.drow{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:1px 8px;align-items:center;padding:3px 5px;border-bottom:1px solid #1d3a4b;cursor:pointer}
.drow.on{background:#0d2a3a;box-shadow:inset 2px 0 0 #3fb6d8}
.dst{font:10.5px var(--mono);white-space:nowrap}
.dst.wait,.dleg .wait{color:#8fa4b4}.dst.run,.dleg .run{color:var(--amber)}.dst.ready,.dleg .ready{color:var(--green)}.dst.err,.dleg .err{color:#ff8a95}
.dnm{font:11px var(--mono);color:#e8f6ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.drow small{grid-column:2/3;font:10px var(--mono);color:var(--dim);overflow-wrap:anywhere;min-width:0}.drow small.err{color:#ff8a95}
.dbtns{grid-column:3;grid-row:1/3;display:flex;gap:3px}.dbtns button{padding:0 6px;min-height:24px}
.dempty{font-size:11px;color:var(--dim);padding:6px 2px}
.dpipe{grid-template-columns:minmax(0,1fr) 14px minmax(0,1fr) 14px minmax(0,1fr) 14px minmax(0,1fr);min-height:86px}
.dpipe .stg{cursor:default}.dpipe .stg.done{border-color:#2f7c62}.dpipe .stg.bad{border-color:#a3404c}.dpipe .stg .big{font-size:13px;overflow-wrap:anywhere}
.dpipe .stg small code{font:inherit;color:#cfe5ee}
.dprev{flex:1;min-height:0;overflow:auto;margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:11px var(--mono);color:#cfe5ee;background:#06111b;border:1px solid #1d3a4b;padding:5px}
.duse{display:flex;flex-direction:column;gap:6px;font-size:11.5px;color:#cfe5ee;overflow:auto;min-height:0}
.duse p{margin:0}.duse code{font:11px var(--mono);color:#e8f6ff}.duse .dim{color:var(--dim)}.duse button{align-self:flex-start}
#dHint{flex:1;min-width:0;font:11px var(--mono);color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#dHint.warn{color:var(--amber)}#dHint.err{color:var(--red)}
.efc code{display:inline-block;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom}
@media (min-width:1000px) and (max-width:1599px){#modes{gap:3px}#modes button{padding:4px 5px}}   /* un onglet de plus : l'en-tête garde la même hauteur qu'en 3.8 */
@media (max-width:999px){#viewDoc{grid-template-rows:none}.dpipe{grid-template-columns:minmax(0,1fr)}#dPrevBox,#dUseBox{min-height:200px}}
@media (max-width:640px){#viewDoc>.bar{position:static;margin:0;box-shadow:none;background:none;border-top:0;padding:6px 0 0}.dsrc{grid-template-columns:repeat(2,minmax(0,1fr))}.dtile{min-height:50px}.dbtns button{min-height:44px;min-width:44px}.drow{padding:6px 4px}.dprev{max-height:45vh;min-height:140px}#dHint{white-space:normal;flex:1 1 100%;order:9}}
''' + h[i:]

# 4. Logique
rep('''/* V3.8 : source des textes de la vue Embedding.''', '''/* =====================================================================
   V3.9 — ONGLET DOCUMENTS
   Chaque source devient du texte : fichier → outil (UTF-8, pdf.js, OCR) → texte → prêt.
   États : wait (en attente) · run (en cours) · ready (texte prêt) · err (erreur).
   Un document « texte prêt » devient une SOURCE sélectionnable dans la vue Embedding.
   Les documents restent dans la mémoire de la page (perdus au rechargement).
   ===================================================================== */
const DOC_SRC = [
  {id: 'paste', ic: '✎', name: 'Texte collé', ext: 'saisie au clavier'},
  {id: 'text', ic: '¶', name: 'Fichiers texte', ext: '.txt .md .csv .tsv .log .xml', acc: '.txt,.md,.markdown,.csv,.tsv,.log,.xml'},
  {id: 'json', ic: '{ }', name: 'JSON', ext: '.json', acc: '.json,application/json'},
  {id: 'html', ic: '</>', name: 'HTML', ext: '.html .htm · DOMParser', acc: '.html,.htm'},
  {id: 'pdf', ic: '▤', name: 'PDF', ext: '.pdf · pdf.js', acc: '.pdf,application/pdf', need: ['pdf']},
  {id: 'scan', ic: '▧', name: 'PDF scanné', ext: '.pdf · pdf.js + OCR', acc: '.pdf,application/pdf', need: ['pdf', 'ocr']},
  {id: 'img', ic: '◩', name: 'Images · OCR', ext: '.png .jpg .webp .bmp', need: ['ocr']},
  {id: 'docx', ic: 'W', name: 'DOCX', ext: 'non implémenté', na: true},
];
const DOC_STATE = {wait: '○ en attente', run: '◌ en cours', ready: '● texte prêt', err: '✗ erreur'};
let DOCS = [], DOC_N = 0; const DQ = {busy: false, stop: false, sel: null};
const dDocOf = id => DOCS.find(d => d.id === id);
function docSrcOk(s) { return !s.na && (s.need || []).every(toolActive); }
function docKind(name) { const e = (name.split('.').pop() || '').toLowerCase(); return e === 'pdf' ? 'PDF' : OCR_EXT.includes(e) ? 'Image' : e === 'json' ? 'JSON' : e === 'html' || e === 'htm' ? 'HTML' : TEXT_EXT.includes(e) ? 'Texte' : e.toUpperCase() || '?'; }
function docTool(d) { if (!d.file) return 'saisie'; const k = docKind(d.name); return k === 'PDF' ? (d.how ? (/par OCR/.test(d.how) ? 'pdf.js + OCR' : 'pdf.js') : toolActive('ocr') ? 'pdf.js (+ OCR)' : 'pdf.js') : k === 'Image' ? 'Tesseract.js' : k === 'HTML' ? 'DOMParser' : 'UTF-8'; }
function docAdd(items) {
  for (const it of items) { const d = {id: 'd' + (++DOC_N), name: it.name, file: it.file || null, raw: it.raw ?? null, size: it.file ? it.file.size : new TextEncoder().encode(it.raw || '').length, state: 'wait', step: 0}; DOCS.push(d); DQ.sel = d.id; }
  log('Documents · ' + items.length + ' document(s) ajouté(s), en attente'); renderAll(); docRun();
}
async function docRun() {
  if (DQ.busy) return; DQ.busy = true; DQ.stop = false; renderAll();
  try {
    let d;
    while (!DQ.stop && (d = DOCS.find(x => x.state === 'wait'))) {
      d.state = 'run'; d.step = 1; d.err = null; DQ.sel = d.id; renderDocs(); const t0 = performance.now();
      await new Promise(r => setTimeout(r, 0));
      try {
        d.step = 2; renderDocs();
        const r = d.file ? await extractFile(d.file) : {text: d.raw, how: 'texte collé', warn: null};
        d.step = 3; const text = normText(r.text || '');
        if (!text) throw Error('aucun texte trouvé' + (r.warn ? ' (' + r.warn + ')' : ''));
        d.text = text; d.how = r.how; d.warn = r.warn; d.lines = text.split('\\n').length; d.pass = docToLines(text, 8);
        d.step = 4; d.state = 'ready';
        log('Documents · ' + d.name + ' · ' + r.how + ' · ' + text.length + ' caractères · texte prêt');
      } catch (e) { d.state = 'err'; d.err = String(e && e.message || e); log('Documents · ' + d.name + ' · erreur : ' + d.err); }
      d.ms = performance.now() - t0; if (DQ.sel === d.id) DQ.sel = d.id; renderDocs();
    }
  } finally { DQ.busy = false; renderAll(); }
}
function docRemove(id) {
  const d = dDocOf(id); if (!d || d.state === 'run') return;
  DOCS = DOCS.filter(x => x !== d); if (DQ.sel === id) DQ.sel = DOCS.length ? DOCS[DOCS.length - 1].id : null;
  if (EMB_SRC.kind === 'doc' && EMB_SRC.id === id) { EMB_SRC = {kind: 'text'}; EMB_NOTE = null; }
  renderAll();
}
function docPaste() {
  popup('Texte collé', '<p><input id="dpName" placeholder="nom du document" style="width:100%;background:#071725;border:1px solid #28617a;padding:4px" value="texte-colle.txt"></p><textarea id="dpText" style="height:40vh"></textarea><p><button id="dpGo">Ajouter ce texte</button></p>');
  $('dpGo').onclick = () => { const t = $('dpText').value, n = $('dpName').value.trim() || 'texte-colle.txt'; $('modal').close(); if (t.trim()) docAdd([{name: n, raw: t}]); };
}
function docPick(id) {
  const s = DOC_SRC.find(x => x.id === id); if (!s || s.na) return;
  if (!docSrcOk(s)) { switchView('acquire'); setTimeout(() => $('toolBox')?.scrollIntoView({block: 'nearest'}), 50); return; }
  if (id === 'paste') { docPaste(); return; }
  const i = $('dFileInput'); i.accept = s.acc || OCR_EXT.map(x => '.' + x).join(','); i.click();
}
/* Un document prêt devient la source de la vue Embedding : ses 8 premiers passages remplissent « Textes à encoder ». */
function embUseDoc(id) {
  const d = dDocOf(id); if (!d || d.state !== 'ready' || encBusy()) return;
  const {lines, total} = d.pass; $('eTexts').value = lines.join('\\n');
  EMB_SRC = {kind: 'doc', id: d.id, name: d.name, how: d.how, n: lines.length, total};
  EMB_NOTE = {cls: d.warn ? 'warn' : 'ok', html: '<code>' + esc(d.name) + '</code> <span>sélectionné (onglet Documents) :</span> <span>' + lines.length + ' passage(s) sur ' + total + ' copiés dans « Textes à encoder »</span>' + (d.warn ? ' · <span>' + esc(d.warn) + '</span>' : '')};
  log('Embedding · source ' + d.name + ' (onglet Documents) · ' + lines.length + ' passage(s) sur ' + total); embHint(''); renderAll();
}
function renderDocs() {
  if (S.view !== 'docs') return;
  const n = k => DOCS.filter(d => d.state === k).length, act = DOC_SRC.filter(docSrcOk).length;
  $('dSrcMeta').textContent = act + ' active(s) sur ' + DOC_SRC.length;
  $('dSrc').innerHTML = DOC_SRC.map(s => {
    const ok = docSrcOk(s), cls = s.na ? 'na' : ok ? '' : 'off';
    const sub = s.na ? 'non implémenté' : ok ? s.ext : 'outil ' + s.need.filter(t => !toolActive(t)).map(t => t === 'pdf' ? 'PDF' : 'OCR').join(' + ') + ' non chargé';
    const tip = s.na ? 'Non implémenté : convertir en texte ou en PDF' : ok ? (s.id === 'paste' ? 'Coller un texte' : 'Choisir un ou plusieurs fichiers : ' + s.ext) + (s.id === 'scan' ? ' · les pages sans texte sont lues par OCR' : '') : 'Téléchargement → Outils documentaires';
    return '<button type="button" class="dtile ' + cls + '" data-dsrc="' + s.id + '"' + (s.na ? ' disabled' : '') + ' title="' + esc(tip) + '"><span class="di">' + esc(s.ic) + '</span><b>' + esc(s.name) + '</b><small>' + esc(sub) + '</small></button>';
  }).join('');
  $('dSrc').querySelectorAll('[data-dsrc]').forEach(b => b.onclick = () => docPick(b.dataset.dsrc));
  $('dListMeta').textContent = DOCS.length + ' document(s) · ' + n('ready') + ' prêt(s)';
  $('dLeg').innerHTML = ['wait', 'run', 'ready', 'err'].map(k => '<span class="' + k + '">' + DOC_STATE[k] + ' <b>' + n(k) + '</b></span>').join('');
  $('dList').innerHTML = DOCS.length ? DOCS.map(d => {
    const info = d.state === 'err' ? '<small class="err">' + esc(d.err) + '</small>'
      : d.state === 'ready' ? '<small>' + esc(d.how) + ' · ' + fmt(d.text.length, 0) + ' caractères' + (d.warn ? ' · ' + esc(d.warn) : '') + '</small>'
      : '<small>' + esc(docKind(d.name)) + ' · ' + bytes(d.size) + ' · ' + esc(docTool(d)) + '</small>';
    const btns = (d.state === 'err' ? '<button data-dretry="' + d.id + '" title="Réessayer">↻</button>' : '') + (d.state !== 'run' ? '<button data-ddel="' + d.id + '" title="Retirer de la liste">✕</button>' : '');
    return '<div class="drow' + (d.id === DQ.sel ? ' on' : '') + '" data-doc="' + d.id + '" role="button" tabindex="0"><span class="dst ' + d.state + '">' + DOC_STATE[d.state] + '</span><code class="dnm">' + esc(d.name) + '</code>' + '<span class="dbtns">' + btns + '</span>' + info + '</div>';
  }).join('') : '<div class="dempty">Aucun document. Choisir une source à gauche.</div>';
  $('dList').querySelectorAll('[data-doc]').forEach(r => r.onclick = e => { if (e.target.closest('button')) return; DQ.sel = r.dataset.doc; renderDocs(); });
  $('dList').querySelectorAll('[data-ddel]').forEach(b => b.onclick = () => docRemove(b.dataset.ddel));
  $('dList').querySelectorAll('[data-dretry]').forEach(b => b.onclick = () => { const d = dDocOf(b.dataset.dretry); if (d) { d.state = 'wait'; d.err = null; d.step = 0; docRun(); renderAll(); } });
  // Traitement du document sélectionné
  const d = dDocOf(DQ.sel), st = (k, cls, v, nt) => { const e = $('dS' + k); e.className = 'stg ' + cls; $('dV' + k).textContent = v; $('dN' + k).innerHTML = nt; };
  $('dJob').textContent = DQ.busy ? 'en cours · ' + (DOCS.find(x => x.state === 'run')?.name || '') : n('wait') ? n('wait') + ' en attente' : 'au repos';
  if (!d) { st(1, '', '—', 'nom, type, taille'); st(2, '', '—', 'lecture UTF-8, pdf.js ou OCR'); st(3, '', '—', 'caractères et lignes'); st(4, '', '—', 'sélectionnable dans Embedding'); }
  else {
    const cls = k => d.state === 'err' && d.step === k ? 'bad' : d.state === 'run' && d.step === k ? 'live' : d.step > k || d.state === 'ready' ? 'done' : '';
    st(1, cls(1), docKind(d.name) + ' · ' + bytes(d.size), '<code>' + esc(d.name) + '</code>');
    st(2, cls(2), docTool(d), d.how ? esc(d.how) : d.state === 'run' && d.step === 2 ? 'lecture en cours…' : d.state === 'err' ? 'échec' : 'en attente');
    st(3, cls(3), d.text ? fmt(d.text.length, 0) + ' car.' : '—', d.text ? d.lines + ' ligne(s)' + (d.warn ? ' · ' + esc(d.warn) : '') : d.state === 'err' ? esc(d.err) : 'caractères et lignes');
    st(4, cls(4), d.state === 'ready' ? '● prêt' : d.state === 'err' ? '✗ erreur' : '—', d.state === 'ready' ? d.pass.total + ' passage(s) · sélectionnable dans Embedding' + (d.ms != null ? ' · ' + fmt(d.ms, 0) + ' ms' : '') : 'sélectionnable dans Embedding');
  }
  $('dPrevMeta').textContent = d ? (d.text ? fmt(d.text.length, 0) + ' caractères' : DOC_STATE[d.state]) : '—';
  $('dPrev').textContent = d?.text || '';
  const ready = DOCS.filter(x => x.state === 'ready');
  $('dUseMeta').textContent = ready.length + ' sélectionnable(s) dans Embedding';
  $('dUse').innerHTML = (d && d.state === 'ready' ? '<p><code>' + esc(d.name) + '</code></p><button class="go" id="dToEmb"' + (encBusy() ? ' disabled' : '') + '>⇢ Utiliser dans Embedding</button><p class="dim">Ses ' + d.pass.lines.length + ' premier(s) passage(s) remplissent « Textes à encoder ».</p>'
      : '<p class="dim">Sélectionner un document « texte prêt » pour l\\'utiliser dans Embedding.</p>') +
    '<p class="dim">Embedding : colonne SOURCE de la carte « Chaîne ». Un document prêt y apparaît ; les autres y sont grisés avec leur état.</p>' +
    '<p class="dim">Les documents restent dans la page : ils sont perdus au rechargement.</p>';
  if ($('dToEmb')) $('dToEmb').onclick = () => { embUseDoc(d.id); switchView('embed'); };
  const w = n('wait');
  $('dRun').textContent = '▶ Traiter' + (w ? ' (' + w + ')' : ''); $('dRun').disabled = DQ.busy || !w;
  $('dStop').disabled = !DQ.busy || DQ.stop; $('dClear').disabled = DQ.busy || !DOCS.length;
  $('dHint').className = n('err') ? 'warn' : ''; $('dHint').textContent = DQ.stop && DQ.busy ? 'Arrêt après le document en cours' : n('err') ? n('err') + ' document(s) en erreur : voir la raison dans la liste' : DOCS.length ? '' : 'Choisir une source : le texte extrait apparaît ici, puis dans Embedding';
}

/* V3.8 : source des textes de la vue Embedding.''')

rep("function renderAll() { renderRag(); renderDocTools();", "function renderAll() { renderRag(); renderDocTools(); renderDocs();")

# 5. Embedding : la colonne SOURCE liste les documents de l'onglet Documents
rep('''  const sk = EMB_SRC.kind, doc = k => sk === k ? '● ' + (k === 'pdf' ? 'PDF' : 'Image') + ' · <code>' + esc(EMB_SRC.name) + '</code>' : (k === 'pdf' ? 'PDF' : 'Images · OCR');
  $('efSrc').innerHTML = opt((sk === 'text' ? '● ' : '') + 'Texte saisi', sk === 'text' ? 'on' : '', '', 'Textes à encoder, ci-dessous').replace(' disabled', '') +
    opt('Fichiers texte · JSON (vue Index)', '', 'index', 'Ajout de fichiers .txt, .md, .csv, .json, .html dans la vue Index') +
    (toolActive('pdf') ? opt(doc('pdf'), sk === 'pdf' ? 'on' : '', busy ? '' : 'doc:pdf', 'Choisir un PDF : son texte remplit « Textes à encoder » (pdf.js 4.10.38)') : opt('PDF : outil non chargé', 'off', 'tools', 'Téléchargement → Outils documentaires')) +
    (toolActive('ocr') ? opt(doc('img'), sk === 'img' ? 'on' : '', busy ? '' : 'doc:img', 'Choisir une image : le texte lu par OCR remplit « Textes à encoder » (Tesseract.js 5.1.1)') : opt('Images · OCR : outil non chargé', 'off', 'tools', 'Téléchargement → Outils documentaires')) +
    opt('DOCX : non implémenté', 'na', '', '');''',
'''  const sk = EMB_SRC.kind, MAXD = 4, shown = DOCS.slice(-MAXD);   // V3.9 : documents traités dans l'onglet Documents
  $('efSrc').innerHTML = opt((sk === 'text' ? '● ' : '') + 'Texte saisi', sk === 'text' ? 'on' : '', '', 'Textes à encoder, ci-dessous').replace(' disabled', '') +
    shown.map(d => {
      const on = sk === 'doc' && EMB_SRC.id === d.id;
      return d.state === 'ready' ? opt((on ? '● ' : '▤ ') + '<code>' + esc(d.name) + '</code>', on ? 'on' : '', busy ? '' : 'doc:' + d.id, 'Texte prêt : ' + d.pass.total + ' passage(s) · ' + d.how)
        : opt('<code>' + esc(d.name) + '</code> <span>' + DOC_STATE[d.state] + '</span>', 'off', '', d.state === 'err' ? d.err : 'Onglet Documents');
    }).join('') +
    (DOCS.length > MAXD ? opt('+ ' + (DOCS.length - MAXD) + ' autre(s) : onglet Documents', '', 'docs', '') : '') +
    opt(DOCS.length ? '＋ Documents…' : 'Documents : aucun texte prêt', DOCS.length ? '' : 'off', 'docs', 'Onglet Documents : transformer un fichier (texte, JSON, HTML, PDF, image) en texte');''')
rep('''    if (a === 'doc:pdf' || a === 'doc:img') { const i = $('eDocInput'); i.accept = a === 'doc:pdf' ? '.pdf,application/pdf' : OCR_EXT.map(x => '.' + x).join(','); i.click(); return; }''',
    '''    if (a === 'docs') { switchView('docs'); return; }
    if (a.startsWith('doc:')) { embUseDoc(a.slice(4)); return; }''')

# 6. Évènements
rep('''$('eDocInput').onchange =''', '''$('dFileInput').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) docAdd(fs.map(f => ({name: f.name, file: f}))); };
$('dRun').onclick = () => docRun();
$('dStop').onclick = () => { DQ.stop = true; renderDocs(); };
$('dClear').onclick = () => { if (DQ.busy) return; DOCS = []; DQ.sel = null; if (EMB_SRC.kind === 'doc') { EMB_SRC = {kind: 'text'}; EMB_NOTE = null; } renderAll(); };
$('eDocInput').onchange =''')

NEW = {
 'ui.documents_v39': ('Documents', 'Documents'),
 'ui.sources_ce_qui_v39': ('⇲ SOURCES · ce qui peut devenir du texte', '⇲ SOURCES · what can become text'),
 'ui.documents_etat_v39': ('▤ DOCUMENTS · état du traitement', '▤ DOCUMENTS · processing state'),
 'ui.traitement_v39': ('▦ TRAITEMENT · fichier → outil → texte → prêt', '▦ PROCESSING · file → tool → text → ready'),
 'ui.1_fichier_v39': ('1 · FICHIER', '1 · FILE'),
 'ui.2_outil_v39': ('2 · OUTIL', '2 · TOOL'),
 'ui.3_texte_v39': ('3 · TEXTE', '3 · TEXT'),
 'ui.4_pret_v39': ('4 · PRÊT', '4 · READY'),
 'ui.nom_type_taille_v39': ('nom, type, taille', 'name, type, size'),
 'ui.lecture_utf8_v39': ('lecture UTF-8, pdf.js ou OCR', 'UTF-8 reading, pdf.js or OCR'),
 'ui.caracteres_et_lignes_v39': ('caractères et lignes', 'characters and lines'),
 'ui.selectionnable_emb_v39': ('sélectionnable dans Embedding', 'selectable in Embedding'),
 'ui.texte_extrait_v39': ('¶ TEXTE EXTRAIT', '¶ EXTRACTED TEXT'),
 'ui.utilisation_v39': ('⇢ UTILISATION', '⇢ USE'),
 'ui.traiter_v39': ('▶ Traiter', '▶ Process'),
 'ui.vider_la_liste_v39': ('Vider la liste', 'Clear the list'),
 'ui.texte_colle_v39': ('Texte collé', 'Pasted text'),
 'ui.saisie_au_clavier_v39': ('saisie au clavier', 'typed in'),
 'ui.fichiers_texte_v39': ('Fichiers texte', 'Text files'),
 'ui.pdf_scanne_v39': ('PDF scanné', 'Scanned PDF'),
 'ui.non_implemente_v39': ('non implémenté', 'not implemented'),
 'ui.outil_v39': ('outil', 'tool'),
 'ui.non_charge_v39': ('non chargé', 'not loaded'),
 'ui.active_s_sur_v39': ('active(s) sur', 'active out of'),
 'ui.en_attente_v39': ('○ en attente', '○ waiting'),
 'ui.en_cours_v39': ('◌ en cours', '◌ in progress'),
 'ui.texte_pret_v39': ('● texte prêt', '● text ready'),
 'ui.erreur_v39': ('✗ erreur', '✗ error'),
 'ui.document_s_v39': ('document(s)', 'document(s)'),
 'ui.pret_s_v39': ('prêt(s)', 'ready'),
 'ui.caracteres_v39': ('caractères', 'characters'),
 'ui.aucun_document_v39': ('Aucun document. Choisir une source à gauche.', 'No document. Choose a source on the left.'),
 'ui.au_repos_v39': ('au repos', 'idle'),
 'ui.en_attente2_v39': ('en attente', 'waiting'),
 'ui.en_cours2_v39': ('en cours', 'in progress'),
 'ui.lecture_en_cours_v39': ('lecture en cours…', 'reading…'),
 'ui.echec_v39': ('échec', 'failed'),
 'ui.ligne_s_v39': ('ligne(s)', 'line(s)'),
 'ui.pret_v39': ('● prêt', '● ready'),
 'ui.passage_s_v39': ('passage(s)', 'passage(s)'),
 'ui.selectionnable_s_v39': ('sélectionnable(s) dans Embedding', 'selectable in Embedding'),
 'ui.utiliser_dans_emb_v39': ('⇢ Utiliser dans Embedding', '⇢ Use in Embedding'),
 'ui.ses_v39': ('Ses', 'Its'),
 'ui.premiers_passages_v39': ('premier(s) passage(s) remplissent « Textes à encoder ».', 'first passage(s) fill “Texts to encode”.'),
 'ui.selectionner_doc_v39': ('Sélectionner un document « texte prêt » pour l\'utiliser dans Embedding.', 'Select a “text ready” document to use it in Embedding.'),
 'ui.emb_colonne_v39': ('Embedding : colonne SOURCE de la carte « Chaîne ». Un document prêt y apparaît ; les autres y sont grisés avec leur état.', 'Embedding: SOURCE column of the “Chain” card. A ready document appears there; the others are greyed with their state.'),
 'ui.perdus_v39': ('Les documents restent dans la page : ils sont perdus au rechargement.', 'Documents stay in the page: they are lost on reload.'),
 'ui.arret_apres_v39': ('Arrêt après le document en cours', 'Stopping after the current document'),
 'ui.docs_en_erreur_v39': ('document(s) en erreur : voir la raison dans la liste', 'document(s) in error: see the reason in the list'),
 'ui.choisir_une_source_v39': ('Choisir une source : le texte extrait apparaît ici, puis dans Embedding', 'Choose a source: the extracted text appears here, then in Embedding'),
 'ui.retirer_v39': ('Retirer de la liste', 'Remove from the list'),
 'ui.reessayer_v39': ('Réessayer', 'Retry'),
 'ui.coller_un_texte_v39': ('Coller un texte', 'Paste a text'),
 'ui.choisir_fichiers_v39': ('Choisir un ou plusieurs fichiers :', 'Choose one or more files:'),
 'ui.pages_sans_texte_v39': ('les pages sans texte sont lues par OCR', 'pages without text are read by OCR'),
 'ui.convertir_v39': ('Non implémenté : convertir en texte ou en PDF', 'Not implemented: convert to text or PDF'),
 'ui.ajouter_ce_texte_v39': ('Ajouter ce texte', 'Add this text'),
 'ui.selectionne_v39': ('sélectionné (onglet Documents) :', 'selected (Documents tab):'),
 'ui.autres_v39': ('autre(s) : onglet Documents', 'more: Documents tab'),
 'ui.plus_documents_v39': ('＋ Documents…', '＋ Documents…'),
 'ui.aucun_texte_pret_v39': ('Documents : aucun texte prêt', 'Documents: no text ready'),
 'ui.onglet_documents_v39': ('Onglet Documents', 'Documents tab'),
 'ui.onglet_doc_transformer_v39': ('Onglet Documents : transformer un fichier (texte, JSON, HTML, PDF, image) en texte', 'Documents tab: turn a file (text, JSON, HTML, PDF, image) into text'),
 'ui.texte_pret_tt_v39': ('Texte prêt', 'Text ready'),
 'ui.saisie_v39': ('saisie', 'typed'),
 'ui.texte_v39': ('Texte', 'Text'),
 'ui.texte_colle_how_v39': ('texte collé', 'pasted text'),
 'ui.arret_v39': ('■ Interrompre', '■ Stop'),
}
line = [l for l in h.split('\n') if l.startswith('const NEXUS_LANGS = ')][0]
m = re.match(r'const NEXUS_LANGS = (.*), NEXUS_LANG_ADDED = (.*);$', line)
L = json.loads(m.group(1)); A = json.loads(m.group(2))
frv = set(L['fr']['strings'].values()); added = []
for k, (fr, en) in NEW.items():
    if fr in frv: continue
    L['fr']['strings'][k] = fr; L['en-GB']['strings'][k] = en; added.append(k); frv.add(fr)
A['3.9'] = added
h = h.replace(line, 'const NEXUS_LANGS = ' + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ', NEXUS_LANG_ADDED = ' + json.dumps(A, ensure_ascii=False, separators=(',', ':')) + ';')
os.makedirs(I18N_OUT, exist_ok=True)
for lg in ['fr', 'en-GB']:
    src = json.load(open(os.path.join(I18N_IN, lg + '.json'), encoding='utf-8')); src['strings'] = L[lg]['strings']
    json.dump(src, open(os.path.join(I18N_OUT, lg + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(OUT, 'w', encoding='utf-8').write(h)
print('ok', len(h.encode()), hashlib.sha256(h.encode()).hexdigest(), 'clés', len(added))

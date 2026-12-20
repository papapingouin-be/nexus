/* =====================================================================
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
  {id: 'example', ic: '✦', name: 'Corpus d\'exemple', ext: '3 textes fictifs (anglais)'},
  {id: 'office', ic: 'W', name: 'Bureautique', ext: '.docx .odt .odp .xlsx .ods .pptx · ZIP + XML', acc: '.docx,.odt,.odp,.xlsx,.ods,.pptx'},
  {id: 'any', ic: '∗', name: 'Autre fichier', ext: 'texte UTF-8 détecté, sinon refusé', acc: '*/*'},
  {id: 'web', ic: '⌘', name: 'Page web (URL)', ext: 'téléchargement d\'une page', na: true},
];
const DOC_STATE = {wait: '○ en attente', run: '◌ en cours', ready: '● texte prêt', err: '✗ erreur'};
let DOCS = [], DOC_N = 0; const DQ = {busy: false, stop: false, sel: null};
const dDocOf = id => DOCS.find(d => d.id === id);
function docSrcOk(s) { return !s.na && (s.need || []).every(toolActive); }
function docKind(name) { const e = (name.split('.').pop() || '').toLowerCase(); return e === 'pdf' ? 'PDF' : OCR_EXT.includes(e) ? 'Image' : e === 'json' ? 'JSON' : e === 'html' || e === 'htm' ? 'HTML' : TEXT_EXT.includes(e) ? 'Texte' : e.toUpperCase() || '?'; }
function docTool(d) { if (!d.file) return 'saisie'; const k = docKind(d.name); return k === 'PDF' ? (d.how ? (/par OCR/.test(d.how) ? 'pdf.js + OCR' : 'pdf.js') : toolActive('ocr') ? 'pdf.js (+ OCR)' : 'pdf.js') : k === 'Image' ? 'Tesseract.js' : k === 'HTML' ? 'DOMParser' : OFFICE_EXT.includes((d.name.split('.').pop() || '').toLowerCase()) ? 'ZIP + XML (navigateur)' : ['csv', 'tsv'].includes((d.name.split('.').pop() || '').toLowerCase()) ? 'CSV → « colonne : valeur »' : 'UTF-8'; }
function docPaste() {
  popup('Texte collé', '<p><input id="dpName" placeholder="nom du document" style="width:100%;background:#071725;border:1px solid #28617a;padding:4px" value="texte-colle.txt"></p><textarea id="dpText" style="height:40vh"></textarea><p><button id="dpGo">Ajouter ce texte</button></p>');
  $('dpGo').onclick = () => { const t = $('dpText').value, n = $('dpName').value.trim() || 'texte-colle.txt'; $('modal').close(); if (t.trim()) docAdd([{name: n, raw: t}]); };
}
function docPick(id) {
  const s = DOC_SRC.find(x => x.id === id); if (!s || s.na) return;
  if (!docSrcOk(s)) { switchView('acquire'); setTimeout(() => $('toolBox')?.scrollIntoView({block: 'nearest'}), 50); return; }
  if (id === 'paste') { docPaste(); return; }
  if (id === 'example') { docAdd(EXAMPLE_CORPUS.map(d => ({name: d.name, raw: d.text, src: 'corpus d\'exemple intégré (fictif)'}))); return; }
  const i = $('dFileInput'); i.accept = s.acc || OCR_EXT.map(x => '.' + x).join(','); i.click();
}
/* Un document prêt devient la source de la vue Embedding : ses 8 premiers passages remplissent « Textes à encoder ». */
function embUseDoc(id) {
  const d = dDocOf(id); if (!d || d.state !== 'ready' || encBusy()) return;
  const {lines, total} = d.pass; $('eTexts').value = lines.join('\n');
  EMB_SRC = {kind: 'doc', id: d.id, name: d.name, how: d.how, n: lines.length, total};
  EMB_NOTE = {cls: d.warn ? 'warn' : 'ok', html: '<code>' + esc(d.name) + '</code> <span>sélectionné (onglet Documents) :</span> <span>' + lines.length + ' passage(s) sur ' + total + ' copiés dans « Textes à encoder »</span>' + (d.warn ? ' · <span>' + esc(d.warn) + '</span>' : '')};
  log('Embedding · source ' + d.name + ' (onglet Documents) · ' + lines.length + ' passage(s) sur ' + total); embHint(''); renderAll();
}
/* V3.10 : indexation pour le RAG depuis Embedding, Documents ou Index. Même chaîne que la vue Index (indexDocs) :
   découpage selon les réglages de l'Index, encodage « passage », enregistrement IndexedDB, lu par le RAG d'Inférence. */

/* V3.8 : source des textes de la vue Embedding. Un PDF (pdf.js) ou une image (OCR) est lu ici, sans changer de vue :
   le texte extrait est découpé (paragraphes, puis phrases) et les 8 premiers passages remplissent « Textes à encoder ». */
let EMB_SRC = {kind: 'text'}, EMB_NOTE = null;   // EMB_NOTE : ligne d'état de la dernière lecture (le nom du fichier est une donnée : jamais traduit)
function docToLines(text, max) {
  const paras = String(text).split(/\n\s*\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(s => s.length > 2);
  let parts = paras; if (parts.length < max) parts = paras.flatMap(p => p.split(/(?<=[.!?])\s+/)).map(s => s.trim()).filter(s => s.length > 2);
  return {lines: parts.slice(0, max), total: parts.length};
}
async function embReadDoc(f) {
  if (!f || encBusy()) return;
  const kind = /\.pdf$/i.test(f.name) ? 'pdf' : 'img';
  EMB_NOTE = {cls: '', html: '<span>Lecture de</span> <code>' + esc(f.name) + '</code>…'}; renderEmbFlow(); xchPush(f.name, kind === 'pdf' ? 'efSrc' : 'efSrc', 'eTexts');
  try {
    const ex = await extractFile(f); const {lines, total} = docToLines(ex.text, 8);
    if (!lines.length) throw Error('aucun texte trouvé' + (ex.warn ? ' (' + ex.warn + ')' : ''));
    $('eTexts').value = lines.join('\n'); EMB_SRC = {kind, name: f.name, how: ex.how, n: lines.length, total};
    log('Embedding · source ' + f.name + ' · ' + ex.how + ' · ' + lines.length + ' passage(s) sur ' + total);
    EMB_NOTE = {cls: ex.warn ? 'warn' : 'ok', html: '<code>' + esc(f.name) + '</code> <span>lu : ' + esc(ex.how) + ' · ' + lines.length + ' passage(s) sur ' + total + ' copiés dans « Textes à encoder »' + (ex.warn ? ' · ' + esc(ex.warn) : '') + '</span>'};
    embHint('');
  } catch (e) { EMB_NOTE = {cls: 'err', html: '<span>Lecture impossible :</span> <code>' + esc(f.name) + '</code> <span>' + esc(e.message || e) + '</span>'}; }
  renderAll();
}
/* V3.12 : mécanisme en mode GPU. Mesures du worker pour le texte sélectionné (OBS) ; tailles des tenseurs calculées
   à partir de leurs dimensions. Le temps de calcul du GPU seul n'est pas mesurable ici : il est compris dans ② et ④. */
function renderEmbGpu() {
  const g = E.dev?.used === 'webgpu', box = $('eGpuMech'); $('eCpu').classList.toggle('gpumode', g); $('viewEmb').classList.toggle('gpumode', g); box.hidden = !g; if (!g) return;
  const a = E.dev.adapter || {}, soft = a.fallback || /swiftshader/i.test(a.description + ' ' + a.architecture + ' ' + a.vendor);
  const L = E.last, r = L?.res[E.sel], I = E.info, ms = v => v == null ? '—' : fmt(v, v < 10 ? 1 : 0) + ' ms';
  const head = '<div class="eghead"><span>Adaptateur WebGPU :</span> <code>' + esc([a.vendor, a.architecture, a.description].filter(Boolean).join(' · ') || 'sans nom') + '</code>' + (soft ? ' · <b class="soft">adaptateur logiciel : le CPU imite un GPU, les temps ne représentent pas un vrai GPU</b>' : '') + '</div>';
  const st = (cls, lane, name, v, s) => '<div class="egs ' + cls + '"><b>' + lane + '</b><span>' + name + '</span><em>' + v + '</em><small>' + s + '</small></div>';
  const m = r?.ms || {}, b = r?.bytes || {}, ar = '<i class="ega">→</i>';
  const steps = st('cpu', '① CPU', '<span>découpage en tokens + tenseurs int64</span>', ms(m.tok), r ? r.T + ' IDs' : '<span>texte → IDs, masque</span>') + ar +
    st('up', '② CPU → GPU', '<span>envoi des tenseurs + lancement du calcul</span>', ms(m.fwd), r ? bytes(b.up) + ' <span>(IDs, masque, types)</span>' : '<span>tenseurs d\'entrée</span>') + ar +
    st('gpu', '③ GPU', (I ? I.cfg.layers + ' ' : '') + '<span>couches de l\'encodeur (attention + MLP)</span>', '<span>non mesuré seul</span>', '<span>compris dans ② et ④</span>') + ar +
    st('down', '④ GPU → CPU', '<span>attente de fin du calcul + copie du résultat</span>', ms(m.dl), r ? '[' + r.dims.join('×') + '] float32 · ' + bytes(b.down) : '<span>sortie par token</span>') + ar +
    st('cpu', '⑤ CPU', '<span>pooling + normalisation L2</span>', ms(m.pool), r ? r.dim + ' dim' : '<span>vecteur final</span>');
  let bar = '<div class="egbar empty"></div><div class="egleg"><span>Répartition du temps : après ▶ Encoder</span></div>';
  if (r && m.dl != null) {
    const parts = [['cpu', m.tok, 'CPU'], ['up', m.fwd, 'CPU → GPU'], ['down', m.dl, 'GPU → CPU'], ['cpu2', m.pool, 'CPU']], tot = parts.reduce((s, p) => s + p[1], 0);
    bar = '<div class="egbar">' + parts.map(p => '<i class="' + p[0] + '" style="width:' + Math.max(.6, 100 * p[1] / tot).toFixed(2) + '%" title="' + esc(p[2] + ' · ' + fmt(p[1], 1) + ' ms')+ '"></i>').join('') + '</div>' +
      '<div class="egleg"><span>Répartition (texte ' + (E.sel + 1) + ') :</span> ' + parts.map(p => '<span class="' + p[0] + '">' + ({cpu: '①', up: '②', down: '④', cpu2: '⑤'})[p[0]] + ' ' + fmt(p[1], 1) + ' ms (' + fmt(100 * p[1] / tot, 1) + ' %)</span>').join(' · ') + ' · <span>total</span> ' + fmt(tot, 1) + ' ms ' + T.obs + '</div>' +
      '<div class="egrows"><span>Par texte, ① · ② · ④ · ⑤ :</span> ' + L.res.map((x, i) => '<span' + (i === E.sel ? ' class="on"' : '') + '>n°' + (i + 1) + ' ' + [x.ms.tok, x.ms.fwd, x.ms.dl, x.ms.pool].map(v => v == null ? '—' : fmt(v, 1)).join(' · ') + ' ms</span>').join(' ; ') + ' · <span>le 1er passage inclut la première exécution sur le GPU</span></div>';
  }
  box.innerHTML = head + '<div class="egsteps">' + steps + '</div>' + bar;
}
function renderEmbPipe() {
  const I = E.info, r = E.last?.res[E.sel];
  $('viewEmb').classList.toggle('rest', !r); renderEmbFlow(); renderEmbGpu();   // V3.6, V3.12
  { const g = E.dev?.used === 'webgpu'; $('eCpu').classList.toggle('gpu', g); $('eCpuTtl').textContent = g ? '◆ GPU · ENCODEUR DOCUMENTAIRE · ONNX Runtime WebGPU' : '▦ CPU · ENCODEUR DOCUMENTAIRE · ONNX Runtime WASM · 1 thread'; }
  $('eCpuMeta').textContent = I ? I.name + ' · ' + I.dtype.toUpperCase() + ' · ' + I.cfg.layers + ' couches · d=' + I.cfg.hidden + ' · vocab ' + fmt(I.cfg.vocab, 0) + ' · session indépendante du LLM' : 'Aucun encodeur en RAM';
  $('eNL').textContent = I ? I.cfg.layers : 'L';
  if (!r) {
    $('eTokBig').textContent = '—'; $('eTokStrip').innerHTML = ''; $('eTokNote').textContent = 'texte → tokens du vocabulaire de l\'encodeur → IDs';
    $('eHeat').innerHTML = ''; $('eHidBig').textContent = '—'; $('eHidNote').textContent = 'un vecteur par token (contextualisé)';
    $('ePoolBars').innerHTML = ''; $('ePoolNote').textContent = 'moyenne des vecteurs, masque d\'attention appliqué';
    $('eNormBars').innerHTML = ''; $('eNormNote').textContent = 'division par la norme L2';
    $('eVecBig').textContent = '—'; $('eVecNote').textContent = 'vecteur final';
    renderEncMask(null); return;
  }
  $('eTokBig').textContent = r.T + ' IDs';
  $('eTokStrip').innerHTML = r.pieces.slice(0, 14).map((pc, i) => '<span class="chip ' + (r.special[i] ? 'sp' : 'ctx') + '">' + esc(showPiece(pc)) + '<small>' + r.ids[i] + '</small></span>').join('');
  $('eTokNote').innerHTML = (E.last.prefix ? 'préfixe « ' + esc(E.last.prefix) + '» inclus · ' : '') + r.special.filter(Boolean).length + ' spéciaux ' + T.obs + (r.Tfull > r.T ? ' · <b style="color:var(--amber)">tronqué : ' + r.Tfull + ' → ' + r.T + '</b>' : '');
  renderEncMask(r);
  let m = 1e-9; for (const x of r.heat) m = Math.max(m, Math.abs(x));
  let h = ''; for (let t = 0; t < r.heatT; t++) { h += '<div>'; for (let j = 0; j < r.heatD; j++) h += '<i style="background:' + heatColor(r.heat[t * r.heatD + j], m) + '"></i>'; h += '</div>'; }
  $('eHeat').innerHTML = h; $('eHeat').title = 'Valeurs réelles de last_hidden_state : ' + r.heatT + ' premiers tokens × ' + r.heatD + ' premières dimensions (sur ' + r.dim + '). Orange positif, cyan négatif, échelle ±' + m.toFixed(3);
  $('eHidBig').textContent = '[' + r.dims.join(' × ') + ']';
  $('eHidNote').innerHTML = 'sortie ' + esc(r.out.join(', ')) + ' ' + T.obs + ' · ' + r.heatT + ' tok × ' + r.heatD + ' dim affichés · passage ' + fmt(r.ms.fwd, 1) + ' ms';
  $('ePoolBars').innerHTML = vecBars(r.pooled);
  $('ePoolNote').innerHTML = 'Σ / ' + r.T + ' positions (masque = 1) · |v| = ' + fmt(r.normPre, 4) + ' ' + T.obs;
  $('eNormBars').innerHTML = vecBars(r.vec);
  $('eNormNote').innerHTML = 'v / ' + fmt(r.normPre, 4) + ' → |v| = ' + fmt(norm2(r.vec), 6) + ' ' + T.obs;
  $('eVecBig').textContent = r.dim + ' dim';
  $('eVecNote').innerHTML = 'float32 · ' + bytes(r.vec.byteLength) + '<br>écart bibliothèque ' + (r.libDiff == null ? '—' : r.libDiff.toExponential(1)) + ' ' + T.obs;
}
function renderEncMask(r) {
  const svg = $('eMaskSvg'); const N = 6; const n = r ? Math.min(N, r.T) : N; const cs = 13, x0 = 22, y0 = 10; let h = '';
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) h += '<rect x="' + (x0 + b * cs) + '" y="' + (y0 + a * cs) + '" width="' + (cs - 2) + '" height="' + (cs - 2) + '" fill="' + (r ? '#3aa9d0' : '#1d4054') + '"/>';
  h += '<text x="2" y="' + (y0 + 20) + '" fill="#9fd7e8" font-size="7">Q</text><text x="' + (x0 + n * cs + 3) + '" y="18" fill="#9fd7e8" font-size="7">K</text>';
  svg.innerHTML = h;
  $('eEncNote').textContent = r ? 'chaque token voit tous les autres (' + r.T + ' × ' + r.T + ') · 1 seul passage · pas de cache K/V' : 'attention bidirectionnelle : pas de masque causal';
}
function renderEmbSim() {
  const L = E.last; const box = $('eSim');
  if (!L) { box.innerHTML = '<p class="mini">Les similarités cosinus entre les vecteurs calculés s\'afficheront ici. Une valeur ne dit rien seule : on compare des classements. Pour E5, la carte du modèle indique que les scores se concentrent entre 0,7 et 1.</p>'; $('eSimMeta').textContent = '—'; return; }
  const n = L.res.length; const V = L.res.map(r => r.vec);
  let h = '<table class="simt"><tr><th></th>' + L.texts.map((_, j) => '<th>' + (j + 1) + '</th>').join('') + '<th class="tx">texte</th></tr>';
  for (let i = 0; i < n; i++) {
    h += '<tr class="' + (i === E.sel ? 'on' : '') + '" data-row="' + i + '"><th>' + (i + 1) + '</th>';
    for (let j = 0; j < n; j++) { const c = cosine(V[i], V[j]); h += '<td style="background:' + heatColor(c, 1) + '" title="cos(' + (i + 1) + ',' + (j + 1) + ') = ' + c.toFixed(6) + '">' + c.toFixed(3) + '</td>'; }
    h += '<td class="tx" title="' + esc(L.texts[i]) + '">' + esc(L.texts[i]) + '</td></tr>';
  }
  h += '</table>';
  const s = E.sel, rk = L.res.map((r, j) => [j, cosine(V[s], V[j])]).filter(([j]) => j !== s).sort((a, b) => b[1] - a[1]);
  h += '<div class="mini">Plus proches de <b>' + (s + 1) + '</b> : ' + rk.map(([j, c]) => (j + 1) + ' (' + c.toFixed(3) + ')').join(' › ') + ' ' + T.obs + '</div>';
  box.innerHTML = h;
  box.querySelectorAll('[data-row]').forEach(tr => tr.onclick = () => { E.sel = Number(tr.dataset.row); cancelFlow(); renderEmb(); embAnimate(); });
  $('eSimMeta').textContent = n + ' × ' + n + ' · cos = a·b / (|a|·|b|) · ' + (L.prefix ? 'préfixe « ' + L.prefix + '»' : 'sans préfixe');
}
/* Vérifications numériques visibles (inspecteur) : norme 1, cos(a,a) = 1, symétrie, produit scalaire = cosinus, accord avec la bibliothèque, déterminisme. */
function embChecks() {
  const L = E.last; if (!L) return null;
  const V = L.res.map(r => r.vec); let normErr = 0, selfErr = 0, symErr = 0, dotErr = 0, lib = 0;
  for (let i = 0; i < V.length; i++) {
    normErr = Math.max(normErr, Math.abs(norm2(V[i]) - 1)); selfErr = Math.max(selfErr, Math.abs(cosine(V[i], V[i]) - 1)); lib = Math.max(lib, L.res[i].libDiff ?? 0);
    for (let j = 0; j < V.length; j++) { symErr = Math.max(symErr, Math.abs(cosine(V[i], V[j]) - cosine(V[j], V[i]))); dotErr = Math.max(dotErr, Math.abs(dot(V[i], V[j]) - cosine(V[i], V[j]))); }
  }
  return {normErr, selfErr, symErr, dotErr, lib};
}
function openEmbVectors() {
  const L = E.last; const c = embChecks();
  if (!L) { popup('Vecteurs', '<p>Aucun vecteur calculé.</p>'); return; }
  const r = L.res[E.sel];
  popup('Vecteurs · texte ' + (E.sel + 1), '<p><b>Texte envoyé à l\'encodeur</b> ' + T.obs + ' : <code>' + esc(r.full) + '</code></p>' +
    '<h4>Tokens réels</h4><div class="toks">' + r.pieces.map((pc, i) => '<span class="chip ' + (r.special[i] ? 'sp' : 'ctx') + '" title="ID ' + r.ids[i] + (r.tt ? ' · type ' + r.tt[i] : '') + ' · norme du vecteur de sortie ' + r.tokNorm[i].toFixed(3) + '">' + esc(showPiece(pc)) + '<small>' + r.ids[i] + '</small></span>').join('') + '</div>' +
    '<h4>Mesures</h4><table><tr><th>Étape</th><th>Valeur</th><th>Nature</th></tr>' +
    [['Tokens (après troncature)', r.T + (r.Tfull > r.T ? ' (texte complet : ' + r.Tfull + ')' : ''), 'obs'], ['Sortie de l\'encodeur', '[' + r.dims.join(', ') + '] · ' + r.out.join(', '), 'obs'], ['Durée tokenisation', fmt(r.ms.tok, 2) + ' ms', 'obs'], ['Durée du passage (forward)', fmt(r.ms.fwd, 2) + ' ms', 'obs'], ['Durée pooling + normalisation', fmt(r.ms.pool, 3) + ' ms', 'obs'], ['Norme avant normalisation', fmt(r.normPre, 6), 'obs'], ['Norme après', fmt(norm2(r.vec), 8), 'obs'], ['Écart max. avec mean_pooling + normalize de la bibliothèque', r.libDiff == null ? '—' : r.libDiff.toExponential(2), 'obs']].map(([a, b, n]) => '<tr><td>' + a + '</td><td>' + esc(b) + '</td><td>' + T[n] + '</td></tr>').join('') + '</table>' +
    '<h4>Contrôles sur les ' + L.res.length + ' vecteurs</h4><table><tr><th>Propriété</th><th>Écart max.</th></tr><tr><td>|v| = 1</td><td>' + c.normErr.toExponential(1) + '</td></tr><tr><td>cos(a, a) = 1</td><td>' + c.selfErr.toExponential(1) + '</td></tr><tr><td>cos(a, b) = cos(b, a)</td><td>' + c.symErr.toExponential(1) + '</td></tr><tr><td>a·b = cos(a, b) (vecteurs normalisés)</td><td>' + c.dotErr.toExponential(1) + '</td></tr><tr><td>accord avec la bibliothèque</td><td>' + c.lib.toExponential(1) + '</td></tr></table>' +
    '<h4>Vecteur complet (' + r.dim + ' valeurs, float32)</h4><pre>' + Array.from(r.vec, x => x.toFixed(5)).join(' ') + '</pre>' +
    '<p class="muted">Toutes ces valeurs sont lues dans les tenseurs réels du worker encodeur. Rien n\'est tiré de l\'embedding interne du LLM.</p>');
}
function openEncArch() {
  const I = E.info; if (!I) return;
  const P = I.params, p = packById(I.pack);
  popup('Architecture de l\'encodeur', '<p>' + esc(I.name) + ' · ' + esc(I.weight) + ' (' + bytes(I.size) + ') · classe ' + esc(I.modelClass) + ' · tokenizer ' + esc(I.tokClass) + '</p>' +
    '<p>SHA-256 des poids ' + T.obs + ' : <code>' + I.sha + '</code></p>' +
    '<h4>Graphe ONNX ' + T.obs + '</h4><p>Entrées : ' + (I.io ? I.io.inputs.map(x => '<code>' + esc(x) + '</code>').join(' ') : '—') + '<br>Sorties : ' + (I.io ? I.io.outputs.map(x => '<code>' + esc(x) + '</code>').join(' ') : '—') + '</p>' +
    '<h4>Configuration</h4><table><tr><td>Couches</td><td>' + I.cfg.layers + '</td></tr><tr><td>Dimension d</td><td>' + I.cfg.hidden + '</td></tr><tr><td>Têtes</td><td>' + I.cfg.heads + '</td></tr><tr><td>MLP</td><td>' + I.cfg.inter + '</td></tr><tr><td>Vocabulaire (config / tokenizer)</td><td>' + I.cfg.vocab + ' / ' + (I.vocabTok ?? '—') + '</td></tr><tr><td>Positions max (config)</td><td>' + I.cfg.pos + '</td></tr><tr><td>Tokens max utilisés</td><td>' + p.enc.maxTokens + ' (' + esc(p.enc.src) + ')</td></tr></table>' +
    (P ? '<h4>Paramètres ' + T.est + '</h4><p>embeddings ' + fmt(P.emb, 0) + ' + ' + P.L + ' × (attention ' + fmt(P.attL, 0) + ' + MLP ' + fmt(P.mlpL, 0) + ') = <b>' + fmt(P.total, 0) + '</b> (sans couche « pooler », non utilisée ici)</p>' : '') +
    '<h4>Différences avec le LLM</h4><ul><li>Attention <b>bidirectionnelle</b> : chaque token voit toute la phrase. Pas de masque causal.</li><li>Un seul passage par texte, <b>aucun cache K/V</b>, aucune boucle de génération.</li><li>Sortie : un vecteur par token. NEXUS en fait la moyenne (pooling), puis le normalise.</li><li>Le tokenizer et le vocabulaire sont propres à l\'encodeur : les IDs ne sont pas ceux de SmolLM2.</li></ul>' +
    '<h4>Tokens spéciaux</h4><div class="toks">' + I.specialList.map(([id, t]) => '<span class="chip sp">' + esc(t) + '<small>' + id + '</small></span>').join('') + '</div>' +
    '<h4>config.json</h4><pre>' + esc(JSON.stringify(I.raw, null, 1)) + '</pre>');
}
function openEncCard() {
  const rows = encPacks().map(p => '<tr><td><b>' + esc(p.name) + '</b><br><span class="muted">' + esc(p.repo.replace(HF, '')) + '</span></td><td>' + esc(p.enc.license) + '</td><td>' + esc(p.enc.base) + '</td><td>moyenne masquée, L2, max ' + p.enc.maxTokens + (p.enc.prefix?.query ? ', « query: » / « passage: »' : '') + '</td><td>' + esc(p.enc.status) + '</td></tr>').join('');
  popup('Encodeurs du catalogue', '<table><tr><th>Pack</th><th>Licence</th><th>Modèle de base</th><th>Usage (carte du modèle)</th><th>État dans NEXUS</th></tr>' + rows + '</table>' +
    '<p class="muted">URL, licences et réglages vérifiés en ligne le 4 décembre 2026 sur les pages Hugging Face des dépôts (Xenova/…) et des modèles de base. Le dépôt Xenova/all-MiniLM-L6-v2 et le dépôt Xenova/multilingual-e5-small ne contiennent pas le dossier <code>1_Pooling</code> : le pooling est donc fixé par NEXUS d\'après la carte du modèle de base.</p>');
}



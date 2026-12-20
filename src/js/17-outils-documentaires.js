/* =====================================================================
   NEXUS 3.7 — OUTILS DOCUMENTAIRES OPTIONNELS : PDF (pdf.js) et OCR (Tesseract.js)
   - Rien n'est téléchargé sans clic : « ⇣ Télécharger » affiche avant la taille, la source et la licence de chaque fichier.
   - Chaque fichier est vérifié (taille exacte + SHA-256 attendu) avant de pouvoir activer l'outil.
   - Fichiers rangés dans le dossier des modèles, sous-dossier outils/ (comme le runtime) ; sans dossier : en mémoire, pour la session.
   - États : non chargé · téléchargement · vérification · vérifié · actif · erreur. La progression affichée est celle des octets reçus.
   ===================================================================== */
const TOOL_CDN = 'https://cdn.jsdelivr.net/npm/';
const DTOOLS = [
  {id: 'pdf', name: 'Extraction PDF', lib: 'pdf.js 4.10.38 · Mozilla', what: 'texte des PDF (pages qui contiennent du texte)', files: [
    {n: 'pdf.min.mjs', u: 'pdfjs-dist@4.10.38/build/pdf.min.mjs', size: 352645, sha: '27fc2a057a00f92a4334ad06e17dbd7259912954e9fb7f76400bcca5fd190a9c', lic: 'Apache-2.0'},
    {n: 'pdf.worker.min.mjs', u: 'pdfjs-dist@4.10.38/build/pdf.worker.min.mjs', size: 1375838, sha: '1baa1844c89c80a5b2797c916e75ab29254be46d8e9cb53cb6364d7aad84be36', lic: 'Apache-2.0'}]},
  {id: 'ocr', name: 'OCR · texte dans les images', lib: 'Tesseract.js 5.1.1', what: 'images PNG, JPG, WEBP et pages PDF scannées (avec l\'outil PDF) · anglais + français', files: [
    {n: 'tesseract.min.js', u: 'tesseract.js@5.1.1/dist/tesseract.min.js', size: 66695, sha: 'a8e29918d098b2b06e1012bdaeffb4aec0445c5d5654709023e0bd1f442a80e8', lic: 'Apache-2.0'},
    {n: 'worker.min.js', u: 'tesseract.js@5.1.1/dist/worker.min.js', size: 123724, sha: 'aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc', lic: 'Apache-2.0'},
    {n: 'tesseract-core-simd-lstm.wasm.js', u: 'tesseract.js-core@5.1.1/tesseract-core-simd-lstm.wasm.js', size: 3938657, sha: 'ce20eda9533cbed1e6c2b4276fbae1e0adc61b6754b5513084be601787b457cf', lic: 'Apache-2.0'},
    {n: 'eng.traineddata.gz', u: '@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz', size: 2952873, sha: '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91', lic: 'Apache-2.0 (tessdata)'},
    {n: 'fra.traineddata.gz', u: '@tesseract.js-data/fra@1.0.0/4.0.0_best_int/fra.traineddata.gz', size: 707406, sha: 'd611139672b3752c7097e671e4a1d9209dfd37f2aeb081ef6487fba3351e9255', lic: 'Apache-2.0 (tessdata)'}]},
  /* 4.34 : moteur SQLite de la vue SQL. Version « inline » : le binaire WASM est inclus dans le script (base64), un seul fichier. */
  {id: 'sql', name: 'SQLite · vue SQL', lib: 'sql.js 1.17.0', what: 'console SQL locale de la vue SQL : tables, requêtes, export .db', files: [
    {n: 'sql-wasm-inline.js', u: 'sql.js@1.17.0/dist/sql-wasm-inline.js', size: 981105, sha: 'b2e4d04078fbf750e1d8d4b5b1a6e8e704aa770b88ff2a9a424838ba4ae95259', lic: 'MIT'}]},
];
const DTOOL_FILE = new Map(DTOOLS.flatMap(t => t.files.map(f => [f.n, [t, f]])));
const DTS = Object.fromEntries(DTOOLS.map(t => [t.id, {state: 'absent', files: new Map(), ok: new Map(), got: 0, err: '', lib: null, worker: null, abort: null, mem: false, note: ''}]));
const toolBytes = t => t.files.reduce((s, f) => s + f.size, 0);
const toolActive = id => DTS[id]?.state === 'active';
const TOOL_STATE = {absent: 'non chargé', partial: 'incomplet', download: 'téléchargement', verify: 'vérification', verified: 'vérifié', active: 'actif', error: 'erreur'};
const blobURLOf = (b, type) => URL.createObjectURL(b instanceof Blob ? new Blob([b], {type}) : new Blob([b], {type}));
async function sha256Blob(b) { const d = await crypto.subtle.digest('SHA-256', await b.arrayBuffer()); return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function dtoolRecount(t) {
  const s = DTS[t.id]; if (s.state === 'download' || s.state === 'verify' || s.state === 'active') return;
  const n = t.files.filter(f => s.ok.get(f.n)).length;
  s.state = s.err ? 'error' : n === t.files.length ? 'verified' : n ? 'partial' : 'absent';
}
/* Ajoute un fichier (téléchargé, importé ou trouvé dans outils/) après contrôle de sa taille et de son empreinte. */
async function toolAdd(file, quiet) {
  const hit = DTOOL_FILE.get(file.name); if (!hit) return false;
  const [t, f] = hit, s = DTS[t.id]; if (s.state === 'active') return true;
  // Certains clones Windows ont traduit LF en CRLF. Le fichier rétabli
  // doit encore avoir exactement la taille et le SHA-256 de la publication.
  if (/\.m?js$/.test(f.n) && file.size > f.size && file.size <= 2 * f.size) {
    file = new File([(await file.text()).replace(/\r\n/g, '\n')], f.n, {type:file.type});
  }
  if (file.size !== f.size) { s.ok.set(f.n, false); s.err = f.n + ' : ' + file.size + ' octets, ' + f.size + ' attendus'; log('Outil ' + t.name + ' · ' + s.err); dtoolRecount(t); return false; }
  const h = await sha256Blob(file);
  if (h !== f.sha) { s.ok.set(f.n, false); s.err = f.n + ' : empreinte SHA-256 différente de celle attendue'; log('Outil ' + t.name + ' · ' + s.err); dtoolRecount(t); return false; }
  s.files.set(f.n, file); s.ok.set(f.n, true); if (t.files.every(x => s.ok.get(x.n) !== false)) s.err = ''; if (!quiet) log('Outil ' + t.name + ' · ' + f.n + ' vérifié (taille et SHA-256)');
  dtoolRecount(t); return true;
}
async function toolScanFolder() {
  if (!dest) return; let d; try { d = await dest.getDirectoryHandle('outils'); } catch { return; }
  for (const n of DTOOL_FILE.keys()) { try { const f = await (await d.getFileHandle(n)).getFile(); await toolAdd(f, true); } catch {} }
  DTOOLS.forEach(dtoolRecount);
}
async function toolDownload(id) {
  const t = DTOOLS.find(x => x.id === id), s = DTS[id]; if (!t || ['download', 'verify', 'active'].includes(s.state)) return;
  if (!dest && window.showDirectoryPicker) { await chooseDest(); }
  let dir = null; if (dest) { try { dir = await dest.getDirectoryHandle('outils', {create: true}); } catch (e) { log('Dossier outils/ non accessible : ' + (e.message || e)); } }
  s.mem = !dir; s.err = ''; s.state = 'download'; s.abort = new AbortController(); s.got = t.files.filter(f => s.ok.get(f.n)).reduce((a, f) => a + f.size, 0); renderDocTools();
  try {
    for (const f of t.files) {
      if (s.ok.get(f.n)) continue;
      const url = TOOL_CDN + f.u; log('Outil ' + t.name + ' · téléchargement · ' + url);
      let res; try { res = await fetch(url, {signal: s.abort.signal}); } catch (e) { if (e.name === 'AbortError') throw e; throw Error(f.n + ' : réseau inaccessible (' + (e.message || e) + '). Vérifier la connexion, ou importer les fichiers à la main'); }
      if (!res.ok) throw Error(f.n + ' : HTTP ' + res.status);
      const reader = res.body.getReader(), parts = []; let got = 0;
      for (;;) { const {done, value} = await reader.read(); if (done) break; parts.push(value); got += value.byteLength; s.got += value.byteLength; s.cur = f.n; renderToolProgress(t); if (got > f.size) throw Error(f.n + ' : plus de ' + f.size + ' octets reçus'); }
      const blob = new Blob(parts);
      s.state = 'verify'; renderDocTools();
      const file = new File([blob], f.n);
      if (!(await toolAdd(file))) throw Error(s.err || f.n + ' : contrôle refusé');
      if (dir) { const h = await dir.getFileHandle(f.n, {create: true}); const w = await h.createWritable(); await w.write(blob); await w.close(); s.files.set(f.n, await h.getFile()); }
      s.state = 'download'; renderDocTools();
    }
    s.state = ''; dtoolRecount(t);
    log('Outil ' + t.name + ' · ' + (s.state === 'verified' ? 'tous les fichiers vérifiés' : 'incomplet') + (s.mem ? ' · gardés en mémoire pour cette session (aucun dossier autorisé)' : ' · rangés dans outils/'));
  } catch (e) { s.err = (e.name === 'AbortError' ? 'interrompu' : (e.message || String(e))); s.state = ''; dtoolRecount(t); log('Outil ' + t.name + ' · échec · ' + s.err); }
  finally { s.abort = null; renderAll(); }
}
async function toolActivate(id) {
  const t = DTOOLS.find(x => x.id === id), s = DTS[id]; if (!t || s.state !== 'verified') return;
  s.state = 'verify'; s.note = 'activation'; renderDocTools();
  try {
    if (id === 'sql') {
      /* Script classique : il définit la fonction globale initSqlJs ; le WASM inclus est compilé localement, sans requête réseau. */
      if (typeof initSqlJs === 'undefined') await new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = blobURLOf(s.files.get('sql-wasm-inline.js'), 'text/javascript'); sc.onload = ok; sc.onerror = () => ko(Error('sql-wasm-inline.js non chargé')); document.head.append(sc); });
      s.lib = await initSqlJs();
    } else if (id === 'pdf') {
      const lib = await import(blobURLOf(s.files.get('pdf.min.mjs'), 'text/javascript'));
      lib.GlobalWorkerOptions.workerSrc = blobURLOf(s.files.get('pdf.worker.min.mjs'), 'text/javascript');
      s.lib = lib;
    } else {
      if (typeof Tesseract === 'undefined') await new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = blobURLOf(s.files.get('tesseract.min.js'), 'text/javascript'); sc.onload = ok; sc.onerror = () => ko(Error('tesseract.min.js non chargé')); document.head.append(sc); });
      /* Le worker de Tesseract ne peut pas lire les blob: de la page (origine opaque en file://) : un seul script autonome
         contient les données de langue (base64), le cœur WASM et le worker ; fetch des .traineddata est servi depuis ces données. */
      const b64 = f => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(f); });
      const L = {'eng.traineddata.gz': await b64(s.files.get('eng.traineddata.gz')), 'fra.traineddata.gz': await b64(s.files.get('fra.traineddata.gz'))};
      const pre = 'const NX_L=' + JSON.stringify(L) + ';const NX_F=self.fetch.bind(self);self.fetch=(u,o)=>{const k=String(u).split("/").pop();if(NX_L[k]){const s=atob(NX_L[k]),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return Promise.resolve(new Response(a));}return Promise.reject(new Error("NEXUS : aucune requête réseau depuis l\'OCR"))};\n';
      const wurl = URL.createObjectURL(new Blob([pre, await s.files.get('tesseract-core-simd-lstm.wasm.js').text(), '\n', await s.files.get('worker.min.js').text()], {type: 'text/javascript'}));
      s.worker = await Tesseract.createWorker(['eng', 'fra'], 1, {workerPath: wurl, corePath: 'nexus-local-core.js', langPath: 'https://nexus.local/tessdata', workerBlobURL: false, cacheMethod: 'none', gzip: true,
        logger: m => { s.note = m.status + (m.progress ? ' ' + Math.round(100 * m.progress) + ' %' : ''); renderToolProgress(t); }});
    }
    s.state = 'active'; s.err = ''; s.note = ''; log('Outil ' + t.name + ' · actif (' + t.lib + ', fichiers locaux vérifiés)');
  } catch (e) { s.state = ''; s.err = 'activation : ' + (e.message || e); dtoolRecount(t); log('Outil ' + t.name + ' · ' + s.err); }
  renderAll();
}
async function toolDeactivate(id) {
  const s = DTS[id]; if (s.state !== 'active') return;
  if (s.worker) { try { await s.worker.terminate(); } catch {} s.worker = null; }
  if (id === 'sql') sqlClose('moteur SQLite désactivé');
  s.lib = null; s.state = 'verified'; log('Outil ' + DTOOLS.find(t => t.id === id).name + ' · désactivé'); renderAll();
}
/* Extraction réelle, appelée par extractFile (vue Index). */
const OCR_EXT = ['png', 'jpg', 'jpeg', 'webp', 'bmp'];
async function ocrImage(src) { const r = await DTS.ocr.worker.recognize(src); return {text: r.data.text || '', conf: r.data.confidence}; }
async function pdfExtract(f, onPage) {
  const doc = await DTS.pdf.lib.getDocument({data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false}).promise;
  let text = '', byOcr = 0, empty = 0;
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      try {
        const c = await page.getTextContent();
        let t = c.items.map(x => (x.str || '') + (x.hasEOL ? '\n' : '')).join('');
        const po = !t.trim() && toolActive('ocr');
        if (po) {
          const vp = page.getViewport({scale: 2});
          const cv = document.createElement('canvas');
          cv.width = vp.width; cv.height = vp.height;
          try {
            await page.render({canvasContext: cv.getContext('2d'), viewport: vp}).promise;
            t = (await ocrImage(cv)).text; byOcr++;
          } finally { cv.width = cv.height = 0; }
        }
        if (!t.trim()) empty++;
        text += t + '\n\n'; onPage?.(i, doc.numPages, po);
      } finally { page.cleanup(); }
    }
    const warn = empty ? empty + ' page(s) sans texte' + (byOcr ? ' malgré l’OCR' : ' · activez l’OCR puis relancez la lecture') : null;
    return {text, how: 'PDF · pdf.js 4.10.38 · ' + doc.numPages + ' page(s)' + (byOcr ? ' · ' + byOcr + ' par OCR' : ''), warn};
  } finally { await doc.destroy(); }
}

/* ----- Panneau des outils (vue Téléchargement) ----- */
function toolRing(p, st) {
  const r = 26, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, p));
  return '<svg class="tring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="' + r + '" class="tr0"/><circle cx="32" cy="32" r="' + r + '" class="tr1 ' + st + '" stroke-dasharray="' + (c * v).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 32 32)"/><text x="32" y="36" text-anchor="middle">' + Math.round(100 * v) + ' %</text></svg>';
}
function renderToolProgress(t) {
  const s = DTS[t.id], el = document.querySelector('.tcard[data-tool="' + t.id + '"]'); if (!el) return;
  const tot = toolBytes(t), p = s.state === 'download' ? s.got / tot : s.state === 'active' || s.state === 'verified' ? 1 : t.files.filter(f => s.ok.get(f.n)).reduce((a, f) => a + f.size, 0) / tot;
  el.querySelector('.tringw').innerHTML = toolRing(p, s.state);
  const pr = el.querySelector('.tprog'); if (pr) pr.textContent = s.state === 'download' ? bytes(s.got) + ' / ' + bytes(tot) + (s.cur ? ' · ' + s.cur : '') : s.note || '';
}
function renderDocTools() {
  const box = $('toolCards'); if (!box) return;
  box.innerHTML = DTOOLS.map(t => {
    const s = DTS[t.id], st = s.state, busy = st === 'download' || st === 'verify';
    const files = t.files.map(f => '<li class="' + (s.ok.get(f.n) ? 'ok' : s.ok.get(f.n) === false ? 'ko' : '') + '"><span>' + (s.ok.get(f.n) ? '✓ ' : s.ok.get(f.n) === false ? '✗ ' : '○ ') + esc(f.n) + '</span><span>' + bytes(f.size) + ' · ' + esc(f.lic) + '</span><small title="SHA-256 attendu">SHA-256 ' + f.sha.slice(0, 16) + '…</small></li>').join('');
    const btn = st === 'active' ? '<button data-tool-off="' + t.id + '">■ Désactiver</button>'
      : st === 'verified' ? '<button class="go" data-tool-on="' + t.id + '">◈ Activer</button>'
      : busy ? '<button data-tool-stop="' + t.id + '"' + (s.abort ? '' : ' disabled') + '>■ Interrompre</button>'
      : '<button class="go" data-tool-dl="' + t.id + '">⇣ Télécharger · ' + bytes(toolBytes(t) - t.files.filter(f => s.ok.get(f.n)).reduce((a, f) => a + f.size, 0)) + '</button>';
    return '<div class="tcard ' + st + '" data-tool="' + t.id + '"><div class="thead"><div class="tringw"></div><div><b>' + esc(t.name) + '</b><small>' + esc(t.lib) + '</small><span class="tstate ' + st + '">● ' + TOOL_STATE[st] + '</span></div></div>' +
      '<p class="mini">' + esc(t.what) + '</p>' +
      '<dl class="tmeta"><dt>Taille</dt><dd>' + bytes(toolBytes(t)) + ' (' + t.files.length + ' fichiers)</dd><dt>Source</dt><dd>cdn.jsdelivr.net (paquets npm)</dd><dt>Licence</dt><dd>' + esc([...new Set(t.files.map(f => f.lic))].join(' · ')) + '</dd><dt>Rangement</dt><dd>' + (s.mem ? 'mémoire de la page (session)' : 'dossier des modèles → outils/') + '</dd></dl>' +
      '<ul class="tfiles">' + files + '</ul>' +
      '<div class="tprog">' + (s.err ? '' : esc(s.note || '')) + '</div>' + (s.err ? '<div class="terr">' + esc(s.err) + '</div>' : '') +
      '<div class="tbtns">' + btn + '<button data-tool-imp="' + t.id + '"' + (busy || st === 'active' ? ' disabled' : '') + '>＋ Importer les fichiers</button></div></div>';
  }).join('');
  DTOOLS.forEach(renderToolProgress);
  box.querySelectorAll('[data-tool-dl]').forEach(b => b.onclick = () => toolDownload(b.dataset.toolDl));
  box.querySelectorAll('[data-tool-on]').forEach(b => b.onclick = () => toolActivate(b.dataset.toolOn));
  box.querySelectorAll('[data-tool-off]').forEach(b => b.onclick = () => toolDeactivate(b.dataset.toolOff));
  box.querySelectorAll('[data-tool-stop]').forEach(b => b.onclick = () => DTS[b.dataset.toolStop].abort?.abort());
  box.querySelectorAll('[data-tool-imp]').forEach(b => b.onclick = () => $('toolInput').click());
  const ocr = document.querySelector('#ragRows [data-k="ragOCR"]');
  if (ocr) { const on = toolActive('pdf') || toolActive('ocr'); ocr.textContent = 'extraction PDF / OCR : ' + (toolActive('pdf') ? 'PDF actif' : 'PDF non chargé') + ' · ' + (toolActive('ocr') ? 'OCR actif' : 'OCR non chargé'); ocr.classList.toggle('na', !on); ocr.classList.toggle('on', on); }
}

/* ---------- Extraction ---------- */
const TEXT_EXT = ['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'log', 'html', 'htm', 'xml'];
async function extractFile(f, onPage) {
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') { if (!toolActive('pdf')) throw Error('outil PDF non chargé (Téléchargement → Outils documentaires)'); return await pdfExtract(f, onPage); }
  if (OCR_EXT.includes(ext)) { if (!toolActive('ocr')) throw Error('outil OCR non chargé (Téléchargement → Outils documentaires)'); const r = await ocrImage(f); return {text: r.text, how: 'OCR · Tesseract.js 5.1.1 · eng+fra · confiance ' + Math.round(r.conf) + ' %', warn: r.conf < 60 ? 'confiance OCR faible : relire le texte extrait' : null}; }
  if (AUDIO_EXT.includes(ext)) throw Error('audio « .' + ext + ' » : transcription non reliée à Mes documents dans cette version');
  if (OFFICE_EXT.includes(ext)) return await officeExtract(f, ext);
  if (ext === 'csv' || ext === 'tsv') return csvToText(await f.text(), ext === 'tsv' ? '\t' : null);
  if (!TEXT_EXT.includes(ext)) {
    const u8 = new Uint8Array(await f.arrayBuffer());
    if (!sniffText(u8)) throw Error('format non lu : « .' + ext + ' » n\'est ni du texte UTF-8, ni un PDF, une image ou un document Office');
    return {text: new TextDecoder().decode(u8), how: 'texte détecté (UTF-8) · extension .' + ext, warn: null};
  }
  let text = await f.text(); let how = 'texte UTF-8 (File.text)';
  if (ext === 'html' || ext === 'htm') { const d = new DOMParser().parseFromString(text, 'text/html'); d.querySelectorAll('script,style,noscript').forEach(e => e.remove()); text = d.body?.textContent || ''; how = 'HTML → texte (DOMParser, scripts et styles retirés)'; }
  const bad = (text.match(/�/g) || []).length;
  return {text, how, warn: bad ? bad + ' caractère(s) illisible(s) : le fichier n\'est peut-être pas en UTF-8' : null};
}
const normText = t => t.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
async function sha256Hex(str) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }

/* ---------- Découpage ----------
   « phrases » : on accumule des phrases entières jusqu'à la taille cible ; le passage suivant reprend les dernières
   phrases du précédent jusqu'au chevauchement demandé. « fixe » : fenêtres de taille fixe, coupées sur une espace.
   Les positions [début, fin[ renvoient au texte normalisé du document : la provenance est exacte. */
function sentenceSpans(text) {
  const spans = []; const re = /[^.!?…\n]+(?:[.!?…]+["'»)\]]*|\n+|$)/g; let m;
  while ((m = re.exec(text))) { if (!m[0]) { re.lastIndex++; continue; } let s = m.index, e = m.index + m[0].length; while (s < e && /\s/.test(text[s])) s++; while (e > s && /\s/.test(text[e - 1])) e--; if (e > s) spans.push([s, e]); if (re.lastIndex >= text.length) break; }
  return spans;
}
function fixedSpans(text, a, b, size, overlap) {
  const out = []; let s = a;
  while (s < b) {
    let e = Math.min(b, s + size);
    if (e < b) { const ws = text.lastIndexOf(' ', e); if (ws > s + size * 0.6) e = ws; }
    let s2 = s, e2 = e; while (s2 < e2 && /\s/.test(text[s2])) s2++; while (e2 > s2 && /\s/.test(text[e2 - 1])) e2--;
    if (e2 > s2) out.push([s2, e2]);
    if (e >= b) break;
    let ns = Math.max(e - overlap, s + 1); if (overlap > 0) { const ws = text.indexOf(' ', ns); if (ws > 0 && ws < e) ns = ws + 1; }
    s = ns;
  }
  return out;
}
function chunkText(text, cfg) {
  const size = Math.max(50, cfg.size | 0), overlap = Math.max(0, Math.min(size - 10, cfg.overlap | 0));
  let spans = [];
  if (cfg.mode === 'fixe') spans = fixedSpans(text, 0, text.length, size, overlap);
  else {
    const sents = sentenceSpans(text).flatMap(([s, e]) => e - s > size ? fixedSpans(text, s, e, size, overlap) : [[s, e]]);
    let i = 0;
    while (i < sents.length) {
      let j = i; while (j + 1 < sents.length && sents[j + 1][1] - sents[i][0] <= size) j++;
      spans.push([sents[i][0], sents[j][1]]);
      if (j + 1 >= sents.length) break;
      /* Le passage suivant commence à la première phrase (après i) dont la fin du passage courant est à moins de « overlap » caractères. */
      let k = j + 1;
      if (overlap > 0) for (let b = i + 1; b <= j; b++) if (sents[j][1] - sents[b][0] <= overlap) { k = b; break; }
      i = k;
    }
  }
  return spans.map(([s, e], n) => ({n, start: s, end: e, text: text.slice(s, e)}));
}

/* ---------- Indexation d'un document ---------- */
/* Réindexation : même texte stocké, découpage courant, encodeur chargé. Remplace tous les passages. */

/* ---------- Export / import (fichier JSON) ---------- */
const f32ToB64 = v => { const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const b64ToF32 = s => { const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new Float32Array(b.buffer); };
function vecChecksum(chunks) { let h = 2166136261 >>> 0; for (const c of [...chunks].sort((a, b) => a.id < b.id ? -1 : 1)) { const u = new Uint8Array(c.vec.buffer, c.vec.byteOffset, c.vec.byteLength); for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; } } return h.toString(16).padStart(8, '0'); }

/* ---------- Recherche par similarité (brute force sur tous les passages) ---------- */

/* ---------- Rendu de la vue Index ---------- */
function idxHint(text, cls = '') { const h = $('xHint'); if (!h) return; h.textContent = text; h.className = cls; h.title = text; }
function openIdxLog() {
  const e = X.meta.encoder;
  popup('Index · détails', '<table><tr><th>Grandeur</th><th>Valeur</th><th>Nature</th></tr>' +
    [['Documents / passages', X.docs.length + ' / ' + X.chunks.length, 'obs'], ['Vecteurs (float32)', bytes(X.chunks.length * (e?.dim || 0) * 4), 'obs'], ['Encodeur de l\'index', e ? e.name + ' · ' + e.weight + ' · ' + e.dim + ' dim · préfixe passage « ' + e.prefixPassage + '» · SHA-256 ' + e.sha : '—', e ? 'obs' : 'nd'], ['Découpage', X.meta.chunking ? JSON.stringify(X.meta.chunking) : '—', 'obs'],
      ['Persistance', X.persist ? 'IndexedDB (stockage du navigateur pour l\'origine de la page)' : 'indisponible : ' + (X.err || '?'), X.persist ? 'obs' : 'nd'], ['Rechargement au démarrage', X.loadMs != null ? fmt(X.loadMs, 0) + ' ms' : '—', 'obs'],
      ['Usage / quota de l\'origine', X.estimate ? bytes(X.estimate.usage) + ' / ' + bytes(X.estimate.quota) : '—', X.estimate ? 'obs' : 'nd'], ['Stockage persistant accordé', X.persisted == null ? '—' : X.persisted ? 'oui' : 'non (le navigateur peut l\'effacer en cas de manque de place)', X.persisted == null ? 'nd' : 'obs'],
      ['Somme de contrôle des vecteurs', X.chunks.length ? vecChecksum(X.chunks) : '—', 'obs']].map(([a, b, n]) => '<tr><td>' + a + '</td><td>' + esc(b) + '</td><td>' + T[n] + '</td></tr>').join('') + '</table>' +
    '<h4>À savoir</h4><ul><li>IndexedDB est le stockage <b>du navigateur</b> pour l\'origine de cette page (en file://, toutes les pages locales peuvent partager la même origine selon le navigateur). Ce n\'est pas le dossier des modèles.</li><li>Effacer les données du site efface l\'index : <b>exporter</b> pour garder une copie (fichier JSON avec textes, positions, vecteurs et signature de l\'encodeur).</li><li>Un index ne sert qu\'avec <b>le même encodeur</b> (même fichier de poids, même préfixe) : sinon les vecteurs ne sont pas comparables.</li><li>Les documents ne quittent jamais ce navigateur.</li></ul>' +
    '<h4>Journal de l\'index</h4><pre data-i18n>' + esc(X.log.join('\n')) + '</pre>');
}



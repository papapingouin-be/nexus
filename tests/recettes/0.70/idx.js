
/* =====================================================================
   0.60 — INDEXATION
   document importé → extraction → découpage → encodage (encodeur documentaire, rôle « passage »)
   → stockage des vecteurs et métadonnées dans IndexedDB (navigateur, origine de la page).
   Chaque passage garde sa provenance : document (SHA-256 du texte), position (début–fin en caractères),
   stratégie de découpage et empreinte de l'encodeur qui a produit son vecteur.
   ===================================================================== */
const IDX_FORMAT = 'nexus-index', IDX_VERSION = 1;
const X = {docs: [], chunks: [], meta: {encoder: null, chunking: null}, db: null, persist: null, err: null, busy: false, cancel: false, job: null, sel: null, estimate: null, persisted: null, loadMs: null, lastSearch: null, log: []};
const DEFAULT_CHUNK = {mode: 'phrases', size: 500, overlap: 100};
let chunkCfg = {...DEFAULT_CHUNK};
try { Object.assign(chunkCfg, JSON.parse(localStorage.getItem('nexus.chunk') || '{}')); } catch {}
const EXAMPLE_CORPUS = __CORPUS__;

/* ---------- IndexedDB ---------- */
function idbReq(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
function idbTx(stores, mode, fn) { return new Promise((res, rej) => { const tx = X.db.transaction(stores, mode); const out = fn(tx); tx.oncomplete = () => res(out); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || Error('transaction annulée')); }); }
async function idbInit() {
  const t0 = performance.now();
  try {
    if (!window.indexedDB) throw Error('IndexedDB absent de ce navigateur');
    X.db = await new Promise((res, rej) => {
      const r = indexedDB.open('nexus-index', 1);
      r.onupgradeneeded = () => { const db = r.result; db.createObjectStore('docs', {keyPath: 'id'}); db.createObjectStore('chunks', {keyPath: 'id'}).createIndex('doc', 'doc'); db.createObjectStore('meta', {keyPath: 'k'}); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(Error('base bloquée par un autre onglet'));
    });
    const [docs, chunks, meta] = await idbTx(['docs', 'chunks', 'meta'], 'readonly', tx => [tx.objectStore('docs').getAll(), tx.objectStore('chunks').getAll(), tx.objectStore('meta').getAll()].map(idbReq)).then(ps => Promise.all(ps));
    X.docs = docs.sort((a, b) => a.added - b.added); X.chunks = chunks.sort((a, b) => a.doc === b.doc ? a.n - b.n : 0);
    for (const m of meta) X.meta[m.k] = m.v;
    X.persist = true; X.loadMs = performance.now() - t0;
    idxLog('Index rechargé depuis IndexedDB : ' + X.docs.length + ' document(s), ' + X.chunks.length + ' passage(s) en ' + fmt(X.loadMs, 0) + ' ms');
  } catch (e) { X.persist = false; X.err = String(e.message || e); idxLog('Persistance indisponible : ' + X.err + '. Export/import par fichier seulement.'); }
  await idxEstimate(); renderAll();
}
async function idxEstimate() {
  try { const e = await navigator.storage?.estimate?.(); X.estimate = e ? {usage: e.usage, quota: e.quota} : null; } catch { X.estimate = null; }
  try { X.persisted = await navigator.storage?.persisted?.() ?? null; } catch { X.persisted = null; }
}
async function idxSaveMeta() { if (!X.persist) return; await idbTx(['meta'], 'readwrite', tx => { const st = tx.objectStore('meta'); st.put({k: 'encoder', v: X.meta.encoder}); st.put({k: 'chunking', v: X.meta.chunking}); }); }
function idxLog(t) { X.log.unshift(new Date().toLocaleTimeString('fr-BE') + ' · ' + t); if (X.log.length > 200) X.log.length = 200; log('Index · ' + t); }

/* ---------- Signature de l'encodeur : les vecteurs de deux encodeurs différents ne sont pas comparables ---------- */
function encSig() {
  if (!E.info) return null; const p = packById(E.info.pack);
  return {pack: p.id, name: p.name, weight: E.info.weight, dtype: E.info.dtype, sha: E.info.sha, dim: E.info.dim, pooling: 'mean', normalize: true, maxTokens: p.enc.maxTokens, prefixPassage: p.enc.prefix?.passage || '', prefixQuery: p.enc.prefix?.query || ''};
}
const sameSig = (a, b) => !!a && !!b && a.sha === b.sha && a.dim === b.dim && a.prefixPassage === b.prefixPassage && a.pooling === b.pooling && a.maxTokens === b.maxTokens;
function idxCompat() {
  if (!X.chunks.length) return {ok: true, empty: true};
  if (!E.info) return {ok: false, why: 'aucun encodeur chargé'};
  if (!sameSig(X.meta.encoder, encSig())) return {ok: false, why: 'index produit par ' + (X.meta.encoder ? X.meta.encoder.name + ' (' + X.meta.encoder.weight + ', ' + X.meta.encoder.sha.slice(0, 8) + '…)' : 'un encodeur inconnu') + ', encodeur chargé : ' + E.info.name + ' (' + E.info.weight + ', ' + E.info.sha.slice(0, 8) + '…). Réindexer ou charger le même encodeur.'};
  return {ok: true};
}

/* ---------- Extraction ---------- */
const TEXT_EXT = ['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'log', 'html', 'htm', 'xml'];
async function extractFile(f) {
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  if (!TEXT_EXT.includes(ext)) throw Error('extraction non disponible dans le navigateur pour « .' + ext + ' » (PDF, DOCX… exigent une bibliothèque non incluse) : convertir en texte');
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
const chunkId = (docId, c) => docId.slice(0, 16) + ':' + c.start + '-' + c.end;
async function indexDocs(sources) {
  if (X.busy) return;
  if (E.phase !== 'ready') { idxHint('Charger d\'abord un encodeur (vue Embedding) : les passages doivent être encodés.', 'warn'); return; }
  const cp = idxCompat(); if (!cp.ok) { idxHint('Index incompatible : ' + cp.why, 'err'); return; }
  X.busy = true; X.cancel = false; renderAll();
  const sig = encSig(); let added = 0, skipped = [], failed = [];
  try {
    for (let k = 0; k < sources.length && !X.cancel; k++) {
      const src = sources[k]; const J = X.job = {name: src.name, k: k + 1, of: sources.length, step: 'extraction', t0: performance.now(), ms: {}};
      renderIdx(); fly(src.name, 'xDocs', 'xExtr', 'data', 450);
      let ex;
      try { ex = src.file ? await extractFile(src.file) : {text: src.text, how: src.how || 'texte collé', warn: null}; }
      catch (e) { failed.push(src.name + ' : ' + e.message); idxLog('Refusé · ' + src.name + ' · ' + e.message); continue; }
      const text = normText(ex.text);
      if (!text) { failed.push(src.name + ' : aucun texte extrait'); continue; }
      const id = await sha256Hex(text); J.ms.extr = performance.now() - J.t0;
      const dup = X.docs.find(d => d.id === id);
      if (dup) { skipped.push(src.name + ' = ' + dup.name); idxLog('Doublon ignoré · ' + src.name + ' a le même contenu (SHA-256) que ' + dup.name); continue; }
      J.chars = text.length; J.bytes = new TextEncoder().encode(text).length; J.how = ex.how; J.warn = ex.warn;
      J.step = 'découpage'; renderIdx(); later(() => fly(J.chars + ' car.', 'xExtr', 'xChunk', 'data', 450), 0);
      const t1 = performance.now(); const parts = chunkText(text, chunkCfg); J.ms.chunk = performance.now() - t1; J.n = parts.length; J.done = 0;
      J.step = 'encodage'; renderIdx(); fly(parts.length + ' passages', 'xChunk', 'xEnc', 'ctx', 450);
      const t2 = performance.now(); const vecs = [];
      for (let b = 0; b < parts.length && !X.cancel; b += 8) {
        const batch = parts.slice(b, b + 8);
        const res = await encEmbed(batch.map(c => c.text), {role: 'passage', onItem: () => { J.done++; renderIdxJob(); }});
        vecs.push(...res);
      }
      if (X.cancel) { idxLog('Interrompu pendant ' + src.name + ' : rien n\'est enregistré pour ce document'); break; }
      J.ms.enc = performance.now() - t2;
      J.step = 'stockage'; renderIdx(); fly(parts.length + ' × ' + sig.dim, 'xEnc', 'xStore', 'out', 450);
      const now = Date.now();
      const doc = {id, name: src.name, type: src.type || (src.file ? src.file.type || 'text/plain' : 'text/plain'), size: src.file ? src.file.size : J.bytes, chars: text.length, text, how: ex.how, warn: ex.warn, added: now, chunking: {...chunkCfg}, encoder: sig.sha};
      const chunks = parts.map((c, i) => ({id: chunkId(id, c), doc: id, n: c.n, start: c.start, end: c.end, tokens: vecs[i].T, tokensFull: vecs[i].Tfull, vec: vecs[i].vec}));
      const t3 = performance.now();
      if (!X.meta.encoder || !X.chunks.length) { X.meta.encoder = sig; X.meta.chunking = {...chunkCfg}; }
      if (X.persist) await idbTx(['docs', 'chunks', 'meta'], 'readwrite', tx => { tx.objectStore('docs').put(doc); const st = tx.objectStore('chunks'); for (const c of chunks) st.put(c); tx.objectStore('meta').put({k: 'encoder', v: X.meta.encoder}); tx.objectStore('meta').put({k: 'chunking', v: X.meta.chunking}); });
      J.ms.store = performance.now() - t3;
      X.docs.push(doc); X.chunks.push(...chunks); X.sel = id; added++;
      const tr = chunks.filter(c => c.tokensFull > c.tokens).length;
      idxLog('Indexé · ' + src.name + ' · ' + text.length + ' car. → ' + chunks.length + ' passages · encodage ' + fmt(J.ms.enc, 0) + ' ms · stockage ' + fmt(J.ms.store, 0) + ' ms' + (tr ? ' · ' + tr + ' passage(s) tronqué(s) par l\'encodeur' : ''));
      X.lastJob = {...J};
    }
  } catch (e) { failed.push(String(e.message || e)); idxLog('Erreur : ' + (e.message || e)); }
  finally { X.busy = false; X.job = null; await idxEstimate(); }
  idxHint((added ? added + ' document(s) indexé(s). ' : '') + (skipped.length ? skipped.length + ' doublon(s) ignoré(s) : ' + skipped.join(', ') + '. ' : '') + (failed.length ? 'Refusé : ' + failed.join(' ; ') : '') + (X.cancel ? ' Interrompu.' : ''), failed.length ? 'warn' : '');
  renderAll();
}
async function deleteDoc(id) {
  if (X.busy) return; const d = X.docs.find(x => x.id === id); if (!d) return;
  const keys = X.chunks.filter(c => c.doc === id).map(c => c.id);
  X.busy = true;
  try { if (X.persist) await idbTx(['docs', 'chunks'], 'readwrite', tx => { tx.objectStore('docs').delete(id); const st = tx.objectStore('chunks'); for (const k of keys) st.delete(k); }); }
  catch (e) { X.busy = false; idxHint('Suppression impossible : ' + (e.message || e), 'err'); renderAll(); return; }
  X.busy = false;
  X.docs = X.docs.filter(x => x.id !== id); X.chunks = X.chunks.filter(c => c.doc !== id);
  if (!X.chunks.length) { X.meta.encoder = null; X.meta.chunking = null; await idxSaveMeta(); }
  if (X.sel === id) X.sel = X.docs[0]?.id || null;
  idxLog('Supprimé · ' + d.name + ' et ses ' + keys.length + ' passages'); await idxEstimate(); renderAll();
}
async function clearIndex() {
  if (X.busy) return;
  X.busy = true;
  try { if (X.persist) await idbTx(['docs', 'chunks', 'meta'], 'readwrite', tx => { tx.objectStore('docs').clear(); tx.objectStore('chunks').clear(); tx.objectStore('meta').clear(); }); }
  catch (e) { X.busy = false; idxHint('Effacement impossible : ' + (e.message || e), 'err'); renderAll(); return; }
  X.busy = false;
  const n = X.docs.length; X.docs = []; X.chunks = []; X.meta = {encoder: null, chunking: null}; X.sel = null; X.lastSearch = null;
  idxLog('Index vidé (' + n + ' document(s))'); idxHint('Index vidé : ' + n + ' document(s) et leurs passages effacés.'); await idxEstimate(); renderAll();
}
/* Réindexation : même texte stocké, découpage courant, encodeur chargé. Remplace tous les passages. */
async function reindexAll() {
  if (X.busy || !X.docs.length) return;
  if (E.phase !== 'ready') { idxHint('Charger un encodeur avant de réindexer.', 'warn'); return; }
  const docs = X.docs.slice(); X.busy = true;
  try { if (X.persist) await idbTx(['docs', 'chunks', 'meta'], 'readwrite', tx => { tx.objectStore('docs').clear(); tx.objectStore('chunks').clear(); tx.objectStore('meta').clear(); }); }
  finally { X.busy = false; }
  X.docs = []; X.chunks = []; X.meta = {encoder: null, chunking: null};
  idxLog('Réindexation de ' + docs.length + ' document(s) avec ' + E.info.name + ' · découpage ' + chunkCfg.mode + ' ' + chunkCfg.size + '/' + chunkCfg.overlap);
  await indexDocs(docs.map(d => ({name: d.name, text: d.text, how: d.how, type: d.type})));
}

/* ---------- Export / import (fichier JSON) ---------- */
const f32ToB64 = v => { const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const b64ToF32 = s => { const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new Float32Array(b.buffer); };
function vecChecksum(chunks) { let h = 2166136261 >>> 0; for (const c of [...chunks].sort((a, b) => a.id < b.id ? -1 : 1)) { const u = new Uint8Array(c.vec.buffer, c.vec.byteOffset, c.vec.byteLength); for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; } } return h.toString(16).padStart(8, '0'); }
function exportIndex() {
  if (!X.docs.length) return null;
  const obj = {format: IDX_FORMAT, version: IDX_VERSION, nexus: VERSION, created: new Date().toISOString(), encoder: X.meta.encoder, chunking: X.meta.chunking, checksum: vecChecksum(X.chunks),
    docs: X.docs.map(d => ({id: d.id, name: d.name, type: d.type, size: d.size, chars: d.chars, how: d.how, added: d.added, chunking: d.chunking, text: d.text})),
    chunks: X.chunks.map(c => ({id: c.id, doc: c.doc, n: c.n, start: c.start, end: c.end, tokens: c.tokens, tokensFull: c.tokensFull, vec: f32ToB64(c.vec)}))};
  const json = JSON.stringify(obj);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], {type: 'application/json'})); a.download = 'nexus-index-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  idxLog('Exporté · ' + X.docs.length + ' document(s), ' + X.chunks.length + ' passages, ' + bytes(json.length) + ', somme de contrôle des vecteurs ' + obj.checksum);
  return obj;
}
async function importIndex(file, mode = 'merge') {
  if (X.busy) return;
  X.busy = true; renderAll(); const t0 = performance.now(); let msg = '', cls = '';
  try {
    const o = JSON.parse(await file.text());
    if (o.format !== IDX_FORMAT) throw Error('ce fichier n\'est pas un index NEXUS');
    if (o.version !== IDX_VERSION) throw Error('version de format ' + o.version + ' non prise en charge (attendu ' + IDX_VERSION + ')');
    if (!o.encoder || !(o.encoder.dim > 0)) throw Error('signature d\'encodeur absente');
    if (mode === 'merge' && X.chunks.length && !sameSig(X.meta.encoder, o.encoder)) throw Error('encodeur différent de celui de l\'index actuel (' + o.encoder.name + ' ' + o.encoder.sha.slice(0, 8) + '… ≠ ' + X.meta.encoder.name + ' ' + X.meta.encoder.sha.slice(0, 8) + '…) : choisir « Remplacer » ou réindexer');
    const docs = [], chunks = []; let bad = 0;
    for (const d of o.docs) { if (await sha256Hex(d.text) !== d.id) { bad++; continue; } docs.push({...d, encoder: o.encoder.sha}); }
    const ok = new Set(docs.map(d => d.id));
    for (const c of o.chunks) { if (!ok.has(c.doc)) continue; const v = b64ToF32(c.vec); if (v.length !== o.encoder.dim) throw Error('vecteur de ' + v.length + ' valeurs pour une dimension ' + o.encoder.dim); chunks.push({...c, vec: v}); }
    const sum = vecChecksum(chunks);
    if (!bad && o.checksum && sum !== o.checksum) throw Error('somme de contrôle des vecteurs différente (' + sum + ' ≠ ' + o.checksum + ')');
    if (mode === 'replace') { if (X.persist) await idbTx(['docs', 'chunks', 'meta'], 'readwrite', tx => { tx.objectStore('docs').clear(); tx.objectStore('chunks').clear(); tx.objectStore('meta').clear(); }); X.docs = []; X.chunks = []; X.meta = {encoder: null, chunking: null}; }
    const have = new Set(X.docs.map(d => d.id)); const newDocs = docs.filter(d => !have.has(d.id)); const nd = new Set(newDocs.map(d => d.id)); const newChunks = chunks.filter(c => nd.has(c.doc));
    if (!X.meta.encoder || !X.chunks.length) { X.meta.encoder = o.encoder; X.meta.chunking = o.chunking; }
    if (X.persist) await idbTx(['docs', 'chunks', 'meta'], 'readwrite', tx => { const sd = tx.objectStore('docs'), sc = tx.objectStore('chunks'); for (const d of newDocs) sd.put(d); for (const c of newChunks) sc.put(c); tx.objectStore('meta').put({k: 'encoder', v: X.meta.encoder}); tx.objectStore('meta').put({k: 'chunking', v: X.meta.chunking}); });
    X.docs.push(...newDocs); X.chunks.push(...newChunks); X.sel = newDocs[0]?.id || X.sel;
    X.lastImport = {docs: newDocs.length, chunks: newChunks.length, dup: docs.length - newDocs.length, bad, checksum: sum, ms: performance.now() - t0};
    msg = 'Importé : ' + newDocs.length + ' document(s), ' + newChunks.length + ' passages' + (docs.length - newDocs.length ? ', ' + (docs.length - newDocs.length) + ' doublon(s) ignoré(s)' : '') + (bad ? ', ' + bad + ' document(s) rejeté(s) (texte altéré : SHA-256 différent)' : '') + ' · somme de contrôle ' + sum + ' · encodeur ' + o.encoder.name + '.';
    if (bad) cls = 'warn'; idxLog(msg);
  } catch (e) { msg = 'Import refusé : ' + (e.message || e); cls = 'err'; idxLog(msg); }
  finally { X.busy = false; await idxEstimate(); }
  idxHint(msg, cls); renderAll();
}

/* ---------- Recherche par similarité (brute force sur tous les passages) ---------- */
function searchIndex(qvec, k = 5, minScore = -1) {
  const t0 = performance.now();
  const scored = X.chunks.map(c => ({c, s: dot(qvec, c.vec)}));
  scored.sort((a, b) => b.s - a.s);
  const ms = performance.now() - t0;
  return {ms, n: scored.length, all: scored, top: scored.filter(x => x.s >= minScore).slice(0, k)};
}
const docOf = id => X.docs.find(d => d.id === id);
const chunkText_ = c => { const d = docOf(c.doc); return d ? d.text.slice(c.start, c.end) : ''; };
async function idxTrySearch() {
  const q = $('xQuery').value.trim(); if (!q) return;
  const cp = idxCompat(); if (!X.chunks.length) { idxHint('Index vide.', 'warn'); return; }
  if (!cp.ok) { idxHint('Recherche impossible : ' + cp.why, 'err'); return; }
  const t0 = performance.now();
  const [r] = await encEmbed([q], {role: 'query'});
  const t1 = performance.now();
  const s = searchIndex(r.vec, 5);
  X.lastSearch = {q, vec: r.vec, T: r.T, embMs: t1 - t0, ...s, prefix: X.meta.encoder.prefixQuery};
  fly('requête · ' + r.dim + ' dim', 'xQueryBox', 'xStore', 'data', 500);
  renderIdx();
}

/* ---------- Rendu de la vue Index ---------- */
function idxHint(text, cls = '') { const h = $('xHint'); if (!h) return; h.textContent = text; h.className = cls; h.title = text; }
function renderIdx() {
  if (S.view !== 'index') return;
  const cp = idxCompat();
  // Documents
  const rows = X.docs.map(d => { const ch = X.chunks.filter(c => c.doc === d.id); return '<tr class="' + (d.id === X.sel ? 'on' : '') + '" data-doc="' + d.id + '"><td title="' + esc(d.name) + '">' + esc(d.name) + '</td><td>' + bytes(d.size) + '</td><td>' + fmt(d.chars, 0) + '</td><td>' + ch.length + '</td><td>' + (ch.some(c => c.tokensFull > c.tokens) ? '<span style="color:var(--amber)" title="au moins un passage dépasse la limite de l\'encodeur">tronq.</span>' : 'ok') + '</td><td><button data-del="' + d.id + '" ' + (X.busy ? 'disabled' : '') + ' title="Supprimer ce document et ses passages">×</button></td></tr>'; }).join('');
  $('xDocList').innerHTML = X.docs.length ? '<table class="xt"><tr><th>document</th><th>taille</th><th>car.</th><th>pass.</th><th>enc.</th><th></th></tr>' + rows + '</table>' : '<p class="mini">Aucun document. Importer des fichiers texte (.txt, .md, .csv, .json, .html) ou coller un texte. Rien n\'est envoyé à l\'extérieur : tout reste dans ce navigateur.</p>';
  document.querySelectorAll('[data-doc]').forEach(tr => tr.onclick = e => { if (e.target.closest('[data-del]')) return; X.sel = tr.dataset.doc; renderIdx(); });
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => deleteDoc(b.dataset.del));
  $('xDocMeta').textContent = X.docs.length + ' document(s) · ' + bytes(X.docs.reduce((s, d) => s + new TextEncoder().encode(d.text).length, 0)) + ' de texte';
  // Index
  const vb = X.chunks.length * (X.meta.encoder?.dim || 0) * 4;
  $('xVDocs').innerHTML = X.docs.length + ' doc. · ' + X.chunks.length + ' passages ' + T.obs;
  $('xVVec').innerHTML = X.chunks.length ? bytes(vb) + ' ' + T.obs : '—';
  $('xNVec').textContent = X.chunks.length ? X.chunks.length + ' × ' + X.meta.encoder.dim + ' × 4 o (float32)' : 'vecteurs float32';
  $('xVEnc').innerHTML = X.meta.encoder ? esc(X.meta.encoder.name) + ' · ' + esc(X.meta.encoder.dtype.toUpperCase()) : '—';
  $('xNEnc').innerHTML = X.meta.encoder ? 'SHA-256 ' + X.meta.encoder.sha.slice(0, 12) + '… · ' + (cp.ok ? '<span style="color:var(--green)">= encodeur chargé</span>' : '<span style="color:var(--amber)">' + (E.info ? '≠ encodeur chargé' : 'encodeur non chargé') + '</span>') : 'empreinte de l\'encodeur';
  $('xVStore').innerHTML = X.persist === null ? '…' : X.persist ? 'IndexedDB ' + T.obs : '<span style="color:var(--amber)">indisponible</span>';
  $('xNStore').textContent = X.persist ? (X.estimate ? 'origine : ' + bytes(X.estimate.usage) + ' / quota ' + bytes(X.estimate.quota) : 'quota inconnu') + (X.persisted != null ? ' · ' + (X.persisted ? 'persistant' : 'effaçable par le navigateur') : '') : (X.err || '');
  $('xIdxMeta').textContent = X.meta.chunking ? 'découpage ' + X.meta.chunking.mode + ' · ' + X.meta.chunking.size + ' car. · chevauchement ' + X.meta.chunking.overlap : 'index vide';
  // Pipeline
  renderIdxJob();
  // Passages du document sélectionné
  const d = docOf(X.sel); const ch = d ? X.chunks.filter(c => c.doc === d.id).sort((a, b) => a.n - b.n) : [];
  $('xPassMeta').textContent = d ? d.name + ' · ' + ch.length + ' passages' : '—';
  $('xPass').innerHTML = d ? ch.map(c => { const prev = ch[c.n - 1]; const ov = prev && prev.end > c.start ? prev.end - c.start : 0; const t = d.text.slice(c.start, c.end); return '<div class="psg"><b>#' + c.n + '</b> <span class="muted">[' + c.start + '–' + c.end + '[ · ' + c.tokens + ' tok' + (c.tokensFull > c.tokens ? ' (tronqué, ' + c.tokensFull + ')' : '') + (ov ? ' · chevauche ' + ov + ' car.' : '') + '</span><br>' + (ov ? '<u>' + esc(t.slice(0, ov)) + '</u>' + esc(t.slice(ov)) : esc(t)) + '</div>'; }).join('') : '<p class="mini">Choisir un document pour voir ses passages, leurs positions exactes dans le texte, leur nombre de tokens et le chevauchement (souligné).</p>';
  // Recherche d'essai
  const L = X.lastSearch;
  $('xResults').innerHTML = L ? '<div class="mini">« ' + esc((L.prefix || '') + L.q) + ' » → ' + L.T + ' tokens → vecteur ' + L.vec.length + ' dim · encodage ' + fmt(L.embMs, 0) + ' ms · comparaison à ' + L.n + ' passages en ' + fmt(L.ms, 2) + ' ms ' + T.obs + '</div>' + L.top.map((x, i) => '<div class="hit"><span class="sc" style="background:' + heatColor(x.s, 1) + '">' + x.s.toFixed(3) + '</span> <b>' + (i + 1) + '.</b> ' + esc(docOf(x.c.doc)?.name || '?') + ' <span class="muted">#' + x.c.n + ' [' + x.c.start + '–' + x.c.end + '[</span><br>' + esc(chunkText_(x.c).slice(0, 220)) + '</div>').join('') : '<p class="mini">Recherche d\'essai : la requête est encodée par le même encodeur' + (X.meta.encoder?.prefixQuery ? ' (préfixe « ' + X.meta.encoder.prefixQuery + '»)' : '') + ', puis comparée à chaque passage (produit scalaire de vecteurs normalisés = cosinus). Les meilleurs passages s\'affichent avec leur score et leur position.</p>';
  // Contrôles
  const ready = E.phase === 'ready';
  $('xImport').disabled = X.busy || !ready || !cp.ok; $('xPaste').disabled = X.busy || !ready || !cp.ok; $('xExample').disabled = X.busy || !ready || !cp.ok;
  $('xStop').disabled = !X.busy; $('xReindex').disabled = X.busy || !ready || !X.docs.length;
  $('xExport').disabled = X.busy || !X.docs.length; $('xImportIdx').disabled = X.busy; $('xClear').disabled = X.busy || !X.docs.length;
  $('xSearch').disabled = X.busy || !ready || !X.chunks.length || !cp.ok; $('xQuery').disabled = X.busy;
  $('xMode').value = chunkCfg.mode; $('xSize').value = chunkCfg.size; $('xOverlap').value = chunkCfg.overlap; ['xMode', 'xSize', 'xOverlap'].forEach(id => $(id).disabled = X.busy);
  if (!X.busy && !$('xHint').textContent) idxHint(!E.loaded ? 'Étape 1 : charger un encodeur dans la vue Embedding. Étape 2 : importer des documents.' : !cp.ok ? 'Index incompatible : ' + cp.why : X.docs.length ? 'Index prêt : ' + X.chunks.length + ' passages. Essayer une recherche à droite.' : 'Importer des fichiers texte, coller un texte ou charger le corpus d\'exemple.');
}
function renderIdxJob() {
  if (S.view !== 'index') return;
  const J = X.job || X.lastJob; const on = st => X.job && X.job.step === st;
  ['xExtr', 'xChunk', 'xEnc', 'xStore'].forEach((id, i) => $(id).classList.toggle('live', on(['extraction', 'découpage', 'encodage', 'stockage'][i])));
  $('xExtrV').textContent = J?.chars != null ? fmt(J.chars, 0) + ' car.' : '—';
  $('xExtrN').innerHTML = J?.chars != null ? esc(J.name) + ' · ' + bytes(J.bytes) + ' UTF-8 · ' + esc(J.how || '') + (J.warn ? ' · <span style="color:var(--amber)">' + esc(J.warn) + '</span>' : '') + ' · SHA-256 du texte = identifiant' : 'fichier → texte normalisé (NFC, fins de ligne) → SHA-256';
  $('xChunkV').textContent = J?.n != null ? J.n + ' passages' : '—';
  $('xChunkN').textContent = 'stratégie « ' + chunkCfg.mode + ' » · cible ' + chunkCfg.size + ' car. · chevauchement ' + chunkCfg.overlap + (J?.ms?.chunk != null ? ' · ' + fmt(J.ms.chunk, 1) + ' ms' : '');
  $('xEncV').textContent = J?.n != null ? (J.done ?? 0) + ' / ' + J.n : '—';
  $('xEncBar').style.width = J?.n ? (100 * (J.done || 0) / J.n) + '%' : '0';
  $('xEncN').textContent = (E.info ? E.info.name + (E.info.enc?.prefix?.passage ? ' · préfixe « ' + E.info.enc.prefix.passage + '»' : '') : 'encodeur non chargé') + (J?.ms?.enc != null ? ' · ' + fmt(J.ms.enc, 0) + ' ms' : '');
  $('xStoreV').textContent = X.chunks.length + ' vecteurs';
  $('xStoreN').textContent = (X.persist ? 'IndexedDB « nexus-index »' : 'mémoire de la page seulement') + (J?.ms?.store != null ? ' · écriture ' + fmt(J.ms.store, 0) + ' ms' : '');
  $('xJob').textContent = X.job ? 'document ' + X.job.k + ' / ' + X.job.of + ' · ' + X.job.step : X.lastJob ? 'dernier : ' + X.lastJob.name : 'au repos';
}
function openPaste() {
  popup('Coller un texte', '<p><input id="pName" placeholder="nom du document" style="width:100%;background:#071725;border:1px solid #28617a;padding:4px" value="texte-colle.txt"></p><textarea id="pText" style="height:40vh"></textarea><p><button id="pGo">Indexer ce texte</button></p>');
  $('pGo').onclick = () => { const t = $('pText').value; const n = $('pName').value.trim() || 'texte-colle.txt'; $('modal').close(); if (t.trim()) indexDocs([{name: n, text: t, how: 'texte collé'}]); };
}
function openIdxLog() {
  const e = X.meta.encoder;
  popup('Index · détails', '<table><tr><th>Grandeur</th><th>Valeur</th><th>Nature</th></tr>' +
    [['Documents / passages', X.docs.length + ' / ' + X.chunks.length, 'obs'], ['Vecteurs (float32)', bytes(X.chunks.length * (e?.dim || 0) * 4), 'obs'], ['Encodeur de l\'index', e ? e.name + ' · ' + e.weight + ' · ' + e.dim + ' dim · préfixe passage « ' + e.prefixPassage + '» · SHA-256 ' + e.sha : '—', e ? 'obs' : 'nd'], ['Découpage', X.meta.chunking ? JSON.stringify(X.meta.chunking) : '—', 'obs'],
      ['Persistance', X.persist ? 'IndexedDB (stockage du navigateur pour l\'origine de la page)' : 'indisponible : ' + (X.err || '?'), X.persist ? 'obs' : 'nd'], ['Rechargement au démarrage', X.loadMs != null ? fmt(X.loadMs, 0) + ' ms' : '—', 'obs'],
      ['Usage / quota de l\'origine', X.estimate ? bytes(X.estimate.usage) + ' / ' + bytes(X.estimate.quota) : '—', X.estimate ? 'obs' : 'nd'], ['Stockage persistant accordé', X.persisted == null ? '—' : X.persisted ? 'oui' : 'non (le navigateur peut l\'effacer en cas de manque de place)', X.persisted == null ? 'nd' : 'obs'],
      ['Somme de contrôle des vecteurs', X.chunks.length ? vecChecksum(X.chunks) : '—', 'obs']].map(([a, b, n]) => '<tr><td>' + a + '</td><td>' + esc(b) + '</td><td>' + T[n] + '</td></tr>').join('') + '</table>' +
    '<h4>À savoir</h4><ul><li>IndexedDB est le stockage <b>du navigateur</b> pour l\'origine de cette page (en file://, toutes les pages locales peuvent partager la même origine selon le navigateur). Ce n\'est pas le dossier des modèles.</li><li>Effacer les données du site efface l\'index : <b>exporter</b> pour garder une copie (fichier JSON avec textes, positions, vecteurs et signature de l\'encodeur).</li><li>Un index ne sert qu\'avec <b>le même encodeur</b> (même fichier de poids, même préfixe) : sinon les vecteurs ne sont pas comparables.</li><li>Les documents ne quittent jamais ce navigateur.</li></ul>' +
    '<h4>Journal de l\'index</h4><pre>' + esc(X.log.join('\n')) + '</pre>');
}

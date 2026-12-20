/* =====================================================================
   NEXUS 4.0 — RÉORGANISATION
   Documents (bibliothèque de textes, IndexedDB « nexus-library ») → Embedding (découpage → vectorisation → indexation)
   → base vectorielle en collections (IndexedDB « nexus-index » v2) → Inférence (ressources du modèle : collections + outils).
   - Un seul encodeur pour toute la base (signature X.meta.encoder) : pas d'espaces vectoriels mélangés.
   - Avant la migration v1 → v2 : copie complète vérifiée dans « nexus-index-sauvegarde-v1 », exportable et restaurable.
   - Identifiants : document = collection:SHA-256 ; passage = collection/SHA-256[0:16]:début-fin → pas de collision entre collections.
   - Supprimer un texte de la bibliothèque ne touche pas à la base vectorielle.
   ===================================================================== */
const IDX_DB = 'nexus-index', IDX_DBV = 2, IDX_BAK = 'nexus-index-sauvegarde-v1', LIB_DB = 'nexus-library', COL_DEF = 'default';
X.cols = []; X.bak = null; X.migr = null; X.lastRec = null;
const colDocId = (col, sha) => col + ':' + sha;
const chunkId = (col, sha, c) => col + '/' + sha.slice(0, 16) + ':' + c.start + '-' + c.end;
const colById = id => X.cols.find(c => c.id === id);
const colDocs = id => X.docs.filter(d => d.collection === id);
const colChunks = id => X.chunks.filter(c => c.collection === id);
const newColId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const U8LEN = new WeakMap(); const utf8Len = d => { let v = U8LEN.get(d); if (v == null) { v = new TextEncoder().encode(d.text || '').length; U8LEN.set(d, v); } return v; };
function colStats(id) {
  let n = 0; for (const c of X.chunks) if (c.collection === id) n++;
  const d = colDocs(id), dim = X.meta.encoder?.dim || 0;
  return {docs: d.length, chunks: n, vecBytes: n * dim * 4, textBytes: d.reduce((s, x) => s + utf8Len(x), 0)};
}
function dlBlob(name, text, type = 'application/json') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- IndexedDB : ouverture, version, migration v1 → v2 ---------- */
function idbOpen(name, ver, up) {
  return new Promise((res, rej) => {
    const r = ver ? indexedDB.open(name, ver) : indexedDB.open(name);
    r.onupgradeneeded = e => { if (up) up(r.result, r.transaction, e); else if (e.oldVersion === 0) r.transaction.abort(); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error || Error('ouverture impossible')); r.onblocked = () => rej(Error('base bloquée par un autre onglet'));
  });
}
function idbAll(db, stores) { const tx = db.transaction(stores, 'readonly'); return Promise.all(stores.map(s => idbReq(tx.objectStore(s).getAll()))); }
async function idbVer(name) {
  if (indexedDB.databases) { try { const x = (await indexedDB.databases()).find(d => d.name === name); return x ? x.version : 0; } catch {} }
  return await new Promise(res => { const r = indexedDB.open(name); r.onupgradeneeded = e => { if (e.oldVersion === 0) r.transaction.abort(); }; r.onsuccess = () => { const v = r.result.version; r.result.close(); res(v); }; r.onerror = () => res(0); });
}
function idbUpgrade(db, tx, ev) {
  const has = n => db.objectStoreNames.contains(n), now = Date.now();
  const sd = has('docs') ? tx.objectStore('docs') : db.createObjectStore('docs', {keyPath: 'id'});
  const sc = has('chunks') ? tx.objectStore('chunks') : db.createObjectStore('chunks', {keyPath: 'id'});
  if (!sc.indexNames.contains('doc')) sc.createIndex('doc', 'doc');
  const sm = has('meta') ? tx.objectStore('meta') : db.createObjectStore('meta', {keyPath: 'k'});
  const cs = has('collections') ? tx.objectStore('collections') : db.createObjectStore('collections', {keyPath: 'id'});
  if (!sd.indexNames.contains('collection')) sd.createIndex('collection', 'collection');
  if (!sc.indexNames.contains('collection')) sc.createIndex('collection', 'collection');
  /* Migration dans la transaction de mise à niveau (atomique : en cas d'échec, la base reste en v1). */
  sd.getAll().onsuccess = e1 => {
    const docs = e1.target.result.filter(d => !d.collection);
    sc.getAll().onsuccess = e2 => {
      const chunks = e2.target.result.filter(c => !c.collection);
      for (const d of docs) { sd.delete(d.id); sd.put({...d, sha: d.id, id: colDocId(COL_DEF, d.id), collection: COL_DEF}); }
      for (const c of chunks) { sc.delete(c.id); sc.put({...c, id: COL_DEF + '/' + c.id, doc: colDocId(COL_DEF, c.doc), collection: COL_DEF}); }
      const mig = ev.oldVersion ? {from: ev.oldVersion, to: IDX_DBV, date: new Date(now).toISOString(), docs: docs.length, chunks: chunks.length, checksum: vecChecksum(chunks)} : null;
      cs.get(COL_DEF).onsuccess = e3 => { if (!e3.target.result) cs.put({id: COL_DEF, name: 'Par défaut', created: now, updated: now, migrated: mig}); };
      if (mig) sm.put({k: 'migration', v: mig});
    };
  };
}
/* Sauvegarde complète de la base v1 avant toute migration, relue et vérifiée (comptes + somme de contrôle des vecteurs). */
async function idbBackupV1() {
  const src = await idbOpen(IDX_DB); let docs = [], chunks = [], meta = [];
  try { const st = ['docs', 'chunks', 'meta'].filter(s => src.objectStoreNames.contains(s)); const r = st.length ? await idbAll(src, st) : [];
    [docs, chunks, meta] = ['docs', 'chunks', 'meta'].map(s => st.includes(s) ? r[st.indexOf(s)] : []); } finally { src.close(); }
  const info = {k: 'info', date: new Date().toISOString(), from: IDX_DB + ' v1', nexus: VERSION, docs: docs.length, chunks: chunks.length, checksum: vecChecksum(chunks), encoder: (meta.find(m => m.k === 'encoder') || {}).v || null};
  if (!docs.length && !chunks.length) return {...info, empty: true};
  const b = await idbOpen(IDX_BAK, 1, db => { for (const s of ['docs', 'chunks']) db.createObjectStore(s, {keyPath: 'id'}); for (const s of ['meta', 'info']) db.createObjectStore(s, {keyPath: 'k'}); });
  try {
    await new Promise((res, rej) => { const tx = b.transaction(['docs', 'chunks', 'meta', 'info'], 'readwrite'); for (const s of ['docs', 'chunks', 'meta', 'info']) tx.objectStore(s).clear();
      for (const d of docs) tx.objectStore('docs').put(d); for (const c of chunks) tx.objectStore('chunks').put(c); for (const m of meta) tx.objectStore('meta').put(m); tx.objectStore('info').put(info);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || Error('transaction annulée')); });
    const [d2, c2] = await idbAll(b, ['docs', 'chunks']);
    if (d2.length !== docs.length || c2.length !== chunks.length || vecChecksum(c2) !== info.checksum) throw Error('la copie relue diffère de l\'original');
  } finally { b.close(); }
  return info;
}
async function bakRead() {
  if (await idbVer(IDX_BAK) <= 0) return null;
  const b = await idbOpen(IDX_BAK); try { if (!b.objectStoreNames.contains('info')) return null; const [inf] = await idbAll(b, ['info']); return inf[0] || null; } finally { b.close(); }
}
async function bakLoad() { const b = await idbOpen(IDX_BAK); try { const [docs, chunks, meta] = await idbAll(b, ['docs', 'chunks', 'meta']); return {docs, chunks, meta}; } finally { b.close(); } }
async function idbInit() {
  const t0 = performance.now(), iso0 = new Date().toISOString();
  try {
    if (!window.indexedDB) throw Error('IndexedDB absent de ce navigateur');
    if (await idbVer(IDX_DB) === 1) {
      idxLog('Base v1 trouvée : sauvegarde complète avant la migration v1 → v2…');
      try { X.bak = await idbBackupV1(); } catch (e) { throw Error('migration suspendue : la sauvegarde a échoué (' + (e.message || e) + '). La base v1 n\'est pas modifiée.'); }
      if (!X.bak.empty) idxLog('Sauvegarde v1 vérifiée : ' + X.bak.docs + ' document(s), ' + X.bak.chunks + ' passage(s), somme de contrôle ' + X.bak.checksum + ' (base « ' + IDX_BAK + ' »)');
    }
    X.db = await idbOpen(IDX_DB, IDX_DBV, idbUpgrade);
    const [docs, chunks, meta, cols] = await idbAll(X.db, ['docs', 'chunks', 'meta', 'collections']);
    X.docs = docs.sort((a, b) => a.added - b.added); X.chunks = chunks.sort((a, b) => a.doc === b.doc ? a.n - b.n : 0);
    X.cols = cols.sort((a, b) => a.created - b.created);
    for (const m of meta) { if (m.k === 'migration') X.migr = m.v; else X.meta[m.k] = m.v; }
    if (!X.bak || X.bak.empty) X.bak = (await bakRead()) || X.bak;
    X.persist = true; X.loadMs = performance.now() - t0;
    if (X.migr && X.bak && !X.bak.empty && X.migr.date >= iso0) idxLog('Migration v1 → v2 : ' + X.migr.docs + ' document(s) et ' + X.migr.chunks + ' passage(s) placés dans « Par défaut » · somme ' + X.migr.checksum + (X.migr.checksum === X.bak.checksum ? ' = sauvegarde' : ' ≠ sauvegarde ' + X.bak.checksum));
    idxLog('Base vectorielle rechargée : ' + X.cols.length + ' collection(s), ' + X.docs.length + ' document(s), ' + X.chunks.length + ' passage(s) en ' + fmt(X.loadMs, 0) + ' ms');
  } catch (e) { X.persist = false; X.err = String(e.message || e); idxLog('Persistance indisponible : ' + X.err); }
  if (!X.cols.length && !X.persist) X.cols = [{id: COL_DEF, name: 'Par défaut', created: Date.now(), updated: Date.now(), mem: true}];
  for (const id of [...RSEL]) if (!colById(id)) RSEL.delete(id);
  if (!colById(EMB_COL)) EMB_COL = X.cols[0]?.id || null;
  await libInit();
  await idxEstimate(); renderAll();
}

/* ---------- Sauvegarde v1 : export (format lisible par la 3.12) et restauration ---------- */
async function bakExport() {
  const B = await bakLoad(), enc = (B.meta.find(m => m.k === 'encoder') || {}).v, ch = (B.meta.find(m => m.k === 'chunking') || {}).v;
  const obj = {format: IDX_FORMAT, version: 1, nexus: VERSION, created: new Date().toISOString(), backup: X.bak?.date || null, encoder: enc, chunking: ch, checksum: vecChecksum(B.chunks),
    docs: B.docs.map(d => ({id: d.id, name: d.name, type: d.type, size: d.size, chars: d.chars, how: d.how, added: d.added, chunking: d.chunking, text: d.text})),
    chunks: B.chunks.map(c => ({id: c.id, doc: c.doc, n: c.n, start: c.start, end: c.end, tokens: c.tokens, tokensFull: c.tokensFull, vec: f32ToB64(c.vec)}))};
  const json = JSON.stringify(obj); dlBlob('nexus-index-sauvegarde-v1-' + String(X.bak?.date || '').slice(0, 10) + '.json', json);
  idxLog('Sauvegarde v1 exportée (format v1, lisible par la 3.12) : ' + obj.docs.length + ' document(s), ' + obj.chunks.length + ' passages, ' + bytes(json.length) + ', somme ' + obj.checksum);
  idxHint('Sauvegarde v1 exportée : ' + obj.docs.length + ' document(s), ' + obj.chunks.length + ' passages, somme de contrôle ' + obj.checksum + '.');
  return obj;
}
async function bakRestore() {
  if (X.busy || !X.bak || X.bak.empty) return null;
  const B = await bakLoad(), enc = (B.meta.find(m => m.k === 'encoder') || {}).v, chk = (B.meta.find(m => m.k === 'chunking') || {}).v;
  if (X.chunks.length && enc && !sameSig(X.meta.encoder, enc)) { idxHint('Restauration refusée : la sauvegarde vient d\'un autre encodeur (' + enc.name + ') que la base actuelle. Un seul encodeur par base.', 'err'); return null; }
  const d = new Date(), col = await colCreate('Restauration v1 · ' + d.toISOString().slice(0, 10) + ' ' + d.toTimeString().slice(0, 8)); if (!col) return null;
  const docs = B.docs.map(x => ({...x, sha: x.id, id: colDocId(col.id, x.id), collection: col.id}));
  const chunks = B.chunks.map(c => ({...c, id: col.id + '/' + c.id, doc: colDocId(col.id, c.doc), collection: col.id}));
  const first = !X.chunks.length; X.busy = true; renderAll();
  try { if (X.persist) await idbTx(['docs', 'chunks', 'meta'], 'readwrite', tx => { for (const x of docs) tx.objectStore('docs').put(x); for (const c of chunks) tx.objectStore('chunks').put(c); if (first && enc) { tx.objectStore('meta').put({k: 'encoder', v: enc}); tx.objectStore('meta').put({k: 'chunking', v: chk || null}); } }); }
  catch (e) { X.busy = false; idxHint('Restauration impossible : ' + (e.message || e), 'err'); renderAll(); return null; }
  X.busy = false; if (first && enc) { X.meta.encoder = enc; X.meta.chunking = chk || null; }
  X.docs.push(...docs); X.chunks.push(...chunks);
  const sum = vecChecksum(chunks), ok = sum === X.bak.checksum && docs.length === X.bak.docs && chunks.length === X.bak.chunks;
  const msg = 'Sauvegarde v1 restaurée dans « ' + col.name + ' » : ' + docs.length + ' document(s), ' + chunks.length + ' passages, somme ' + sum + (ok ? ' = sauvegarde' : ' ≠ sauvegarde ' + X.bak.checksum);
  idxLog(msg); idxHint(msg, ok ? '' : 'err'); await idxEstimate(); colsChanged(); renderAll();
  return {col: col.id, docs: docs.length, chunks: chunks.length, checksum: sum, ok};
}

/* ---------- Collections : créer, renommer, supprimer, déplacer, exporter, importer, réindexer ---------- */
async function colPut(c) { if (X.persist) await idbTx(['collections'], 'readwrite', tx => tx.objectStore('collections').put(c)); }
function colNameOk(name, except) {
  name = String(name || '').trim(); if (!name) return 'nom vide'; if (name.length > 60) return 'nom trop long (60 caractères au plus)';
  if (X.cols.some(c => c.id !== except && c.name.toLowerCase() === name.toLowerCase())) return 'une collection porte déjà ce nom';
  return null;
}
function colsChanged() { try { BCH?.postMessage({t: 'cols'}); } catch {} }
async function colCreate(name) {
  const why = colNameOk(name); if (why) { idxHint('Collection non créée : ' + why, 'err'); renderAll(); return null; }
  const now = Date.now(), c = {id: newColId(), name: String(name).trim(), created: now, updated: now};
  try { await colPut(c); } catch (e) { idxHint('Collection non créée : ' + (e.message || e), 'err'); renderAll(); return null; }
  X.cols.push(c); idxLog('Collection créée · ' + c.name); colsChanged(); renderAll(); return c;
}
async function colTouch(id) { const c = colById(id); if (!c) return; c.updated = Date.now(); try { await colPut(c); } catch {} }
async function colRename(id, name) {
  const c = colById(id); if (!c) return false; const why = colNameOk(name, id); if (why) { idxHint('Renommage refusé : ' + why, 'err'); renderAll(); return false; }
  const old = c.name; c.name = String(name).trim(); c.updated = Date.now();
  try { await colPut(c); } catch (e) { c.name = old; idxHint('Renommage impossible : ' + (e.message || e), 'err'); renderAll(); return false; }
  idxLog('Collection renommée · « ' + old + ' » → « ' + c.name + ' »'); colsChanged(); renderAll(); return true;
}
async function colDelete(id) {
  const c = colById(id); if (!c || X.busy) return false;
  const dk = colDocs(id).map(d => d.id), ck = colChunks(id).map(x => x.id);
  X.busy = true;
  try { if (X.persist) await idbTx(['docs', 'chunks', 'collections'], 'readwrite', tx => { for (const k of dk) tx.objectStore('docs').delete(k); for (const k of ck) tx.objectStore('chunks').delete(k); tx.objectStore('collections').delete(id); }); }
  catch (e) { X.busy = false; idxHint('Suppression impossible : ' + (e.message || e), 'err'); renderAll(); return false; }
  X.busy = false; X.docs = X.docs.filter(d => d.collection !== id); X.chunks = X.chunks.filter(x => x.collection !== id); X.cols = X.cols.filter(x => x.id !== id);
  if (RSEL.delete(id)) saveRsel(); if (EMB_COL === id) EMB_COL = X.cols[0]?.id || null; if (docOf(X.sel) == null) X.sel = null;
  if (!X.chunks.length) { X.meta.encoder = null; X.meta.chunking = null; await idxSaveMeta(); }
  idxLog('Collection supprimée · ' + c.name + ' : ' + dk.length + ' document(s), ' + ck.length + ' passage(s) et leurs vecteurs'); idxHint('Collection « ' + c.name + ' » supprimée (' + dk.length + ' document(s), ' + ck.length + ' passages).');
  colsChanged(); await idxEstimate(); renderAll(); return true;
}
function colAskDelete(id) {
  const c = colById(id); if (!c) return; const s = colStats(id);
  popup('Supprimer la collection', '<p><code>' + esc(c.name) + '</code></p><p>' + s.docs + ' document(s) · ' + s.chunks + ' passage(s) · ' + s.chunks + ' vecteur(s) · ' + bytes(s.vecBytes + s.textBytes) + '</p>' +
    '<p class="warn">Les textes, passages et vecteurs de cette collection seront effacés de la base vectorielle. La bibliothèque de textes (onglet Documents) n\'est pas touchée.</p>' +
    '<p><button id="cDelGo" class="danger">Supprimer définitivement</button> <button id="cDelNo">Annuler</button></p>');
  $('cDelGo').onclick = () => { $('modal').close(); colDelete(id); }; $('cDelNo').onclick = () => $('modal').close();
}
function colAskRename(id) {
  const c = colById(id); if (!c) return;
  popup('Renommer la collection', '<p><input id="cRenIn" maxlength="60" style="width:100%;background:#071725;border:1px solid #28617a;padding:4px" value="' + esc(c.name) + '"></p><p><button id="cRenGo">Renommer</button> <button id="cRenNo">Annuler</button></p>');
  $('cRenGo').onclick = async () => { const v = $('cRenIn').value; $('modal').close(); await colRename(id, v); }; $('cRenNo').onclick = () => $('modal').close();
}
async function docMove(docId, toCol) {
  const d = docOf(docId), to = colById(toCol); if (!d || !to || d.collection === toCol || X.busy) return false;
  const nid = colDocId(toCol, d.sha); if (docOf(nid)) { idxHint('Déplacement refusé : « ' + to.name + ' » contient déjà ce texte (même SHA-256).', 'err'); renderAll(); return false; }
  const ch = X.chunks.filter(c => c.doc === docId), from = d.collection;
  const nd = {...d, id: nid, collection: toCol}, nc = ch.map(c => ({...c, id: chunkId(toCol, d.sha, c), doc: nid, collection: toCol}));
  X.busy = true;
  try { if (X.persist) await idbTx(['docs', 'chunks'], 'readwrite', tx => { tx.objectStore('docs').delete(docId); for (const c of ch) tx.objectStore('chunks').delete(c.id); tx.objectStore('docs').put(nd); for (const c of nc) tx.objectStore('chunks').put(c); }); }
  catch (e) { X.busy = false; idxHint('Déplacement impossible : ' + (e.message || e), 'err'); renderAll(); return false; }
  X.busy = false; X.docs = X.docs.map(x => x === d ? nd : x); const old = new Set(ch.map(c => c.id)); X.chunks = X.chunks.filter(c => !old.has(c.id)).concat(nc);
  if (X.sel === docId) X.sel = nid; await colTouch(from); await colTouch(toCol);
  idxLog('Déplacé · ' + d.name + ' (' + nc.length + ' passages) : « ' + (colById(from)?.name || from) + ' » → « ' + to.name + ' »'); colsChanged(); renderAll(); return true;
}
function colExport(id) {
  const c = colById(id), docs = colDocs(id), chunks = colChunks(id); if (!c || !docs.length) return null;
  const pre = id.length + 1, rows = chunks.map(x => ({id: x.id.slice(pre), doc: x.doc.slice(pre), n: x.n, start: x.start, end: x.end, tokens: x.tokens, tokensFull: x.tokensFull, vec: x.vec}));
  const obj = {format: IDX_FORMAT, version: 2, nexus: VERSION, created: new Date().toISOString(), collection: {name: c.name, created: c.created}, encoder: X.meta.encoder, chunking: X.meta.chunking, checksum: vecChecksum(rows),
    docs: docs.map(d => ({id: d.sha, name: d.name, type: d.type, size: d.size, chars: d.chars, how: d.how, added: d.added, chunking: d.chunking, text: d.text})),
    chunks: rows.map(r => ({...r, vec: f32ToB64(r.vec)}))};
  const json = JSON.stringify(obj); dlBlob('nexus-collection-' + c.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) + '-' + new Date().toISOString().slice(0, 10) + '.json', json);
  idxLog('Collection exportée · ' + c.name + ' · ' + docs.length + ' document(s), ' + chunks.length + ' passages, ' + bytes(json.length) + ', somme ' + obj.checksum);
  return obj;
}
const exportIndex = () => colExport(EMB_COL);
function uniqueColName(n) { n = String(n || 'Collection importée').trim().slice(0, 50) || 'Collection importée'; let k = 1, v = n; while (colNameOk(v)) v = n + ' (' + (++k) + ')'; return v; }
async function importIndex(file, target = null) {
  if (X.busy) return null;
  X.busy = true; renderAll(); const t0 = performance.now(); let msg = '', cls = '', res = null;
  try {
    const o = JSON.parse(await file.text());
    if (o.format !== IDX_FORMAT) throw Error('ce fichier n\'est pas un index NEXUS');
    if (o.version !== 1 && o.version !== 2) throw Error('version de format ' + o.version + ' non prise en charge (attendu 1 ou 2)');
    if (!o.encoder || !(o.encoder.dim > 0)) throw Error('signature d\'encodeur absente');
    if (X.chunks.length && !sameSig(X.meta.encoder, o.encoder)) throw Error('encodeur différent de celui de la base (' + o.encoder.name + ' ' + o.encoder.sha.slice(0, 8) + '… ≠ ' + X.meta.encoder.name + ' ' + X.meta.encoder.sha.slice(0, 8) + '…) : un seul encodeur par base');
    const docs = [], chunks = []; let bad = 0;
    for (const d of o.docs) { if (await sha256Hex(d.text) !== d.id) { bad++; continue; } docs.push(d); }
    const ok = new Set(docs.map(d => d.id));
    for (const c of o.chunks) { if (!ok.has(c.doc)) continue; const v = b64ToF32(c.vec); if (v.length !== o.encoder.dim) throw Error('vecteur de ' + v.length + ' valeurs pour une dimension ' + o.encoder.dim); chunks.push({...c, vec: v}); }
    const sum = vecChecksum(chunks);
    if (!bad && o.checksum && sum !== o.checksum) throw Error('somme de contrôle des vecteurs différente (' + sum + ' ≠ ' + o.checksum + ')');
    X.busy = false;
    const col = colById(target) || await colCreate(uniqueColName(o.collection?.name || file.name.replace(/\.json$/i, '')));
    X.busy = true; if (!col) throw Error('collection de destination impossible à créer');
    const have = new Set(colDocs(col.id).map(d => d.sha));
    const nd = docs.filter(d => !have.has(d.id)).map(d => ({...d, sha: d.id, id: colDocId(col.id, d.id), collection: col.id, encoder: o.encoder.sha}));
    const ns = new Set(nd.map(d => d.sha)), nc = chunks.filter(c => ns.has(c.doc)).map(c => ({...c, id: col.id + '/' + c.id, doc: colDocId(col.id, c.doc), collection: col.id}));
    if (!X.meta.encoder || !X.chunks.length) { X.meta.encoder = o.encoder; X.meta.chunking = o.chunking; }
    if (X.persist) await idbTx(['docs', 'chunks', 'meta'], 'readwrite', tx => { const sd = tx.objectStore('docs'), sc = tx.objectStore('chunks'); for (const d of nd) sd.put(d); for (const c of nc) sc.put(c); tx.objectStore('meta').put({k: 'encoder', v: X.meta.encoder}); tx.objectStore('meta').put({k: 'chunking', v: X.meta.chunking}); });
    X.docs.push(...nd); X.chunks.push(...nc); X.sel = nd[0]?.id || X.sel; await colTouch(col.id);
    X.lastImport = res = {col: col.id, docs: nd.length, chunks: nc.length, dup: docs.length - nd.length, bad, checksum: sum, ms: performance.now() - t0};
    msg = 'Importé dans « ' + col.name + ' » : ' + nd.length + ' document(s), ' + nc.length + ' passages' + (docs.length - nd.length ? ', ' + (docs.length - nd.length) + ' doublon(s) ignoré(s)' : '') + (bad ? ', ' + bad + ' document(s) rejeté(s) (texte altéré : SHA-256 différent)' : '') + ' · somme de contrôle ' + sum + ' · encodeur ' + o.encoder.name + '.';
    if (bad) cls = 'warn'; idxLog(msg); colsChanged();
  } catch (e) { msg = 'Import refusé : ' + (e.message || e); cls = 'err'; idxLog(msg); }
  finally { X.busy = false; await idxEstimate(); }
  idxHint(msg, cls); renderAll(); return res;
}
async function deleteDoc(id) {
  if (X.busy) return; const d = docOf(id); if (!d) return;
  const keys = X.chunks.filter(c => c.doc === id).map(c => c.id);
  X.busy = true;
  try { if (X.persist) await idbTx(['docs', 'chunks'], 'readwrite', tx => { tx.objectStore('docs').delete(id); const st = tx.objectStore('chunks'); for (const k of keys) st.delete(k); }); }
  catch (e) { X.busy = false; idxHint('Suppression impossible : ' + (e.message || e), 'err'); renderAll(); return; }
  X.busy = false;
  X.docs = X.docs.filter(x => x.id !== id); X.chunks = X.chunks.filter(c => c.doc !== id);
  if (!X.chunks.length) { X.meta.encoder = null; X.meta.chunking = null; await idxSaveMeta(); }
  if (X.sel === id) X.sel = null; await colTouch(d.collection);
  idxLog('Retiré de « ' + (colById(d.collection)?.name || '?') + ' » · ' + d.name + ' et ses ' + keys.length + ' passages'); colsChanged(); await idxEstimate(); renderAll();
}
async function clearIndex() {
  if (X.busy) return;
  X.busy = true;
  try { if (X.persist) await idbTx(['docs', 'chunks', 'meta'], 'readwrite', tx => { tx.objectStore('docs').clear(); tx.objectStore('chunks').clear(); tx.objectStore('meta').delete('encoder'); tx.objectStore('meta').delete('chunking'); }); }
  catch (e) { X.busy = false; idxHint('Effacement impossible : ' + (e.message || e), 'err'); renderAll(); return; }
  X.busy = false;
  const n = X.docs.length; X.docs = []; X.chunks = []; X.meta = {encoder: null, chunking: null}; X.sel = null; X.lastSearch = null;
  idxLog('Base vectorielle vidée (' + n + ' document(s)) ; les collections restent, vides'); idxHint('Base vidée : ' + n + ' document(s) et leurs passages effacés. Les collections restent (vides).'); colsChanged(); await idxEstimate(); renderAll();
}
/* Réindexation : même texte stocké, découpage courant, encodeur chargé. Chaque document reste dans sa collection. */
async function reindexCols(ids) {
  if (X.busy) return;
  if (E.phase !== 'ready') { idxHint('Charger un encodeur avant de réindexer.', 'warn'); return; }
  const all = !ids, set = new Set(ids || X.cols.map(c => c.id)), docs = X.docs.filter(d => set.has(d.collection)); if (!docs.length) return;
  const others = X.chunks.some(c => !set.has(c.collection));
  if (others && !sameSig(X.meta.encoder, encSig())) { idxHint('Réindexation d\'une seule collection refusée : l\'encodeur chargé n\'est pas celui de la base. Un seul encodeur par base : réindexer toute la base.', 'err'); return; }
  X.busy = true;
  const dk = docs.map(d => d.id), dset = new Set(dk), ck = X.chunks.filter(c => dset.has(c.doc)).map(c => c.id);
  try { if (X.persist) await idbTx(['docs', 'chunks', 'meta'], 'readwrite', tx => { for (const k of dk) tx.objectStore('docs').delete(k); for (const k of ck) tx.objectStore('chunks').delete(k); if (all) { tx.objectStore('meta').delete('encoder'); tx.objectStore('meta').delete('chunking'); } }); }
  finally { X.busy = false; }
  X.docs = X.docs.filter(d => !dset.has(d.id)); X.chunks = X.chunks.filter(c => !dset.has(c.doc)); if (all || !X.chunks.length) X.meta = {encoder: null, chunking: null};
  idxLog('Réindexation de ' + docs.length + ' document(s) avec ' + E.info.name + ' · découpage ' + chunkCfg.mode + ' ' + chunkCfg.size + '/' + chunkCfg.overlap);
  for (const id of set) { const L = docs.filter(d => d.collection === id); if (L.length) await indexDocs(L.map(d => ({name: d.name, text: d.text, how: d.how, type: d.type, lib: d.lib || null})), id); }
}
const reindexAll = () => reindexCols(null);

/* ---------- Bibliothèque de textes (onglet Documents), persistante ---------- */
const LIB = {db: null, ok: null, err: null};
async function libInit() {
  try {
    LIB.db = await idbOpen(LIB_DB, 1, db => db.createObjectStore('texts', {keyPath: 'id'}));
    const [rows] = await idbAll(LIB.db, ['texts']); rows.sort((a, b) => a.created - b.created);
    for (const r of rows) { if (DOCS.some(d => d.id === r.id)) continue; const d = {...r}; if (d.state === 'run') d.state = 'wait'; if (d.text) { d.pass = docToLines(d.text, 8); d.lines = d.text.split('\n').length; } DOCS.push(d); }
    LIB.ok = true; log('Bibliothèque · ' + rows.length + ' document(s) rechargé(s) depuis IndexedDB « ' + LIB_DB + ' »');
    for (const d of DOCS) if (!rows.some(r => r.id === d.id)) libPut(d);   // documents ajoutés avant l'ouverture de la base
  } catch (e) { LIB.ok = false; LIB.err = String(e.message || e); log('Bibliothèque · persistance indisponible : ' + LIB.err); }
}
const libRec = d => ({id: d.id, name: d.name, kind: docKind(d.name), file: d.file || null, raw: d.raw ?? null, size: d.size, state: d.state === 'run' ? 'wait' : d.state, err: d.err || null, text: d.text ?? null, how: d.how || null, warn: d.warn || null,
  sha: d.sha || null, path: d.path || null, pg: d.pg || null, ms: d.ms ?? null, src: d.src || (d.file ? 'fichier' : 'saisie'), edited: !!d.edited, created: d.created || Date.now(), updated: Date.now()});
function libTx(fn) { return new Promise((res, rej) => { const tx = LIB.db.transaction(['texts'], 'readwrite'); fn(tx.objectStore('texts')); tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || Error('transaction annulée')); }); }
async function libPut(d) { if (!LIB.ok) return; try { await libTx(st => st.put(libRec(d))); } catch (e) { LIB.err = String(e.message || e); log('Bibliothèque · écriture impossible : ' + LIB.err); } }
async function libDel(ids) { if (!LIB.ok) return; try { await libTx(st => { for (const id of ids) st.delete(id); }); } catch (e) { LIB.err = String(e.message || e); log('Bibliothèque · suppression impossible : ' + LIB.err); } }
const docCols = d => d && d.sha ? X.docs.filter(x => x.sha === d.sha).map(x => colById(x.collection)?.name || x.collection) : [];
const docIndexed = d => docCols(d).length > 0;
function docPath(d) { const k = docKind(d.name); return k === 'PDF' ? 'pdf' : k === 'Image' ? 'img' : k === 'HTML' ? 'html' : 'txt'; }
function docEdit(id) {
  const d = dDocOf(id); if (!d || d.state !== 'ready') return;
  popup('Modifier le texte', '<p><code>' + esc(d.name) + '</code></p><textarea id="deText" style="height:46vh">' + esc(d.text) + '</textarea><p><button id="deGo">Enregistrer</button> <button id="deNo">Annuler</button></p><p class="dim">Le texte modifié remplace le texte extrait dans la bibliothèque. Les collections déjà indexées ne changent pas : réindexer pour en tenir compte.</p>');
  $('deNo').onclick = () => $('modal').close();
  $('deGo').onclick = async () => { const t = normText($('deText').value); $('modal').close(); if (!t || t === d.text) return; d.text = t; d.sha = await sha256Hex(t); d.lines = t.split('\n').length; d.pass = docToLines(t, 8); d.edited = true; await libPut(d); log('Documents · ' + d.name + ' · texte modifié à la main · ' + t.length + ' caractères'); renderAll(); };
}
function docExport(id) {
  const d = dDocOf(id); if (!d || !d.text) return;
  const n = /\.(txt|md)$/i.test(d.name) ? d.name : d.name.replace(/\.[^.]+$/, '') + '.txt';
  dlBlob(n, d.text, 'text/plain;charset=utf-8'); log('Documents · ' + d.name + ' exporté en texte (' + n + ')');
}
function docRedo(id) { const d = dDocOf(id); if (!d || d.state === 'run' || (!d.file && d.raw == null)) return; d.state = 'wait'; d.err = null; d.step = 0; d.pg = null; d.edited = false; libPut(d); renderAll(); docRun(); }

/* ---------- Embedding : mode, sources multiples, collection de destination ---------- */
let EMB_COL = null; try { EMB_COL = localStorage.getItem('nexus.embcol') || null; } catch {}
const EMB_SEL = new Set(); let EMB_TYPED = false;
const saveEmbCol = () => { try { localStorage.setItem('nexus.embcol', EMB_COL || ''); } catch {} };
const EEXP = new Set(), REXP = new Set();

/* ---------- Inférence : collections sélectionnées pour le RAG, outils proposés ---------- */
let RSEL = new Set(); try { RSEL = new Set(JSON.parse(localStorage.getItem('nexus.ragcols') || '[]')); } catch {}
const saveRsel = () => { try { localStorage.setItem('nexus.ragcols', JSON.stringify([...RSEL])); } catch {} };
const ragCols = () => X.cols.filter(c => RSEL.has(c.id));
const ragOn = () => ragCols().length > 0;
const COLST = {avail: 'disponible', sel: 'sélectionné', loaded: 'chargé', ready: 'prêt', incomp: 'incompatible'};
const COLST_TIP = {avail: 'dans la base vectorielle, non cochée : ignorée par la recherche', sel: 'cochée ; encodeur non chargé (vue Embedding) : pas encore interrogeable', loaded: 'cochée ; encodeur en RAM et compatible ; LLM non chargé',
  ready: 'cochée ; encodeur et LLM prêts : interrogée à la prochaine question', incomp: 'l\'encodeur chargé n\'est pas celui de la base : ignorée'};
function colState(c) {
  if (!RSEL.has(c.id)) return 'avail';
  if (!E.loaded || !E.info) return 'sel';
  if (X.chunks.length && !sameSig(X.meta.encoder, encSig())) return 'incomp';
  return S.loaded ? 'ready' : 'loaded';
}
let BCH = null; try { BCH = new BroadcastChannel('nexus'); BCH.onmessage = async e => { if (e.data?.t === 'cols' && X.db && !X.busy) { const [docs, chunks, meta, cols] = await idbAll(X.db, ['docs', 'chunks', 'meta', 'collections']); X.docs = docs.sort((a, b) => a.added - b.added); X.chunks = chunks; X.cols = cols.sort((a, b) => a.created - b.created); for (const m of meta) if (m.k !== 'migration') X.meta[m.k] = m.v; renderAll(); } }; } catch {}
/* ---------- Indexation (mode Production d'Embedding) : découpage → vectorisation → indexation → collection ---------- */
async function indexDocs(sources, col = EMB_COL) {
  if (X.busy) return;
  if (E.phase !== 'ready') { idxHint('Charger d\'abord un encodeur (vue Embedding) : les passages doivent être encodés.', 'warn'); return; }
  const C = colById(col); if (!C) { idxHint('Aucune collection de destination : en créer une.', 'err'); return; }
  const cp = idxCompat(); if (!cp.ok) { idxHint('Base incompatible : ' + cp.why, 'err'); return; }
  X.busy = true; X.cancel = false; renderAll();
  const sig = encSig(); let added = 0, skipped = [], failed = [];
  try {
    for (let k = 0; k < sources.length && !X.cancel; k++) {
      const src = sources[k]; const J = X.job = {name: src.name, col, k: k + 1, of: sources.length, step: 'extraction', t0: performance.now(), ms: {}};
      renderIdxJob(); fly(src.name, 'eP1', 'eP2', 'data', 450);
      let ex;
      try { ex = src.file ? await extractFile(src.file) : {text: src.text, how: src.how || 'texte collé', warn: null}; }
      catch (e) { failed.push(src.name + ' : ' + e.message); idxLog('Refusé · ' + src.name + ' · ' + e.message); continue; }
      const text = normText(ex.text);
      if (!text) { failed.push(src.name + ' : aucun texte extrait'); continue; }
      const sha = await sha256Hex(text), id = colDocId(col, sha); J.ms.extr = performance.now() - J.t0;
      const dup = X.docs.find(d => d.id === id);
      if (dup) { skipped.push(src.name + ' = ' + dup.name); idxLog('Doublon ignoré · ' + src.name + ' : « ' + C.name + ' » contient déjà ce texte (' + dup.name + ')'); continue; }
      J.chars = text.length; J.bytes = new TextEncoder().encode(text).length; J.how = ex.how; J.warn = ex.warn; J.text = text;
      J.step = 'découpage'; renderIdxJob();
      const t1 = performance.now(); const parts = chunkText(text, chunkCfg); J.ms.chunk = performance.now() - t1; J.n = parts.length; J.done = 0; J.spans = parts.map(c => [c.start, c.end]);
      later(() => fly(parts.length + ' passages', 'eP2', 'eP3', 'ctx', 450), 0);
      J.step = 'encodage'; renderIdxJob();
      const t2 = performance.now(); const vecs = [];
      for (let b = 0; b < parts.length && !X.cancel; b += 8) {
        const batch = parts.slice(b, b + 8); J.cur = b;
        fly(batch.length + ' passage(s)', 'eChk', 'eTokSt', 'data', 420);
        const res = await encEmbed(batch.map(c => c.text), {role: 'passage', onItem: () => { J.done++; J.cur = Math.min(J.done, parts.length - 1); renderIdxJob(); }});
        vecs.push(...res); fly(res.length + ' × ' + sig.dim, 'eVecSt', 'eDst', 'out', 420);
      }
      if (X.cancel) { idxLog('Interrompu pendant ' + src.name + ' : rien n\'est enregistré pour ce document'); break; }
      J.ms.enc = performance.now() - t2;
      J.step = 'stockage'; renderIdxJob(); fly(parts.length + ' × ' + sig.dim, 'eP3', 'eP4', 'out', 450);
      const now = Date.now();
      const doc = {id, sha, collection: col, lib: src.lib || null, name: src.name, type: src.type || (src.file ? src.file.type || 'text/plain' : 'text/plain'), size: src.file ? src.file.size : J.bytes, chars: text.length, text, how: ex.how, warn: ex.warn, added: now, chunking: {...chunkCfg}, encoder: sig.sha};
      const chunks = parts.map((c, i) => ({id: chunkId(col, sha, c), doc: id, collection: col, n: c.n, start: c.start, end: c.end, tokens: vecs[i].T, tokensFull: vecs[i].Tfull, vec: vecs[i].vec}));
      const t3 = performance.now();
      if (!X.meta.encoder || !X.chunks.length) { X.meta.encoder = sig; X.meta.chunking = {...chunkCfg}; }
      if (X.persist) await idbTx(['docs', 'chunks', 'meta'], 'readwrite', tx => { tx.objectStore('docs').put(doc); const st = tx.objectStore('chunks'); for (const c of chunks) st.put(c); tx.objectStore('meta').put({k: 'encoder', v: X.meta.encoder}); tx.objectStore('meta').put({k: 'chunking', v: X.meta.chunking}); });
      J.ms.store = performance.now() - t3; J.stored = chunks.length;
      X.docs.push(doc); X.chunks.push(...chunks); X.sel = id; added++; await colTouch(col);
      const L = chunks[chunks.length - 1]; X.lastRec = {...L, docName: doc.name, colName: C.name, text: text.slice(L.start, L.end)};
      later(() => fly(C.name, 'eP4', 'eP5', 'out', 450), 0);
      const tr = chunks.filter(c => c.tokensFull > c.tokens).length;
      idxLog('Indexé dans « ' + C.name + ' » · ' + src.name + ' · ' + text.length + ' car. → ' + chunks.length + ' passages · encodage ' + fmt(J.ms.enc, 0) + ' ms · stockage ' + fmt(J.ms.store, 0) + ' ms' + (tr ? ' · ' + tr + ' passage(s) tronqué(s) par l\'encodeur' : ''));
      X.lastJob = {...J};
    }
  } catch (e) { failed.push(String(e.message || e)); idxLog('Erreur : ' + (e.message || e)); }
  finally { X.busy = false; X.job = null; await idxEstimate(); }
  idxHint((added ? added + ' document(s) indexé(s) dans « ' + C.name + ' ». ' : '') + (skipped.length ? skipped.length + ' doublon(s) ignoré(s) : ' + skipped.join(', ') + '. ' : '') + (failed.length ? 'Refusé : ' + failed.join(' ; ') : '') + (X.cancel ? ' Interrompu.' : ''), failed.length ? 'warn' : '');
  if (added) colsChanged();
  renderAll();
}
let EMB_DST = 'sim', IDX_MSG = null;
function idxBlocker() {
  if (!E.loaded || !E.info) return 'aucun encodeur chargé (vue Embedding)';
  if (E.phase !== 'ready') return 'encodeur occupé';
  if (X.busy) return 'indexation déjà en cours';
  if (!colById(EMB_COL)) return 'aucune collection de destination';
  const c = idxCompat(); if (!c.ok) return c.why;
  return null;
}
async function indexForRag(items, from, col = EMB_COL) {
  const why = idxBlocker(); if (why) { IDX_MSG = {from, cls: 'err', html: '<span>Indexation impossible :</span> <span>' + esc(why) + '</span>'}; renderAll(); return null; }
  const C = colById(col), shas = await Promise.all(items.map(it => sha256Hex(normText(it.text)))), before = new Set(colDocs(col).map(x => x.sha));
  IDX_MSG = {from, cls: '', html: '<span>Indexation de</span> ' + items.map(it => '<code>' + esc(it.name) + '</code>').join(', ') + '…'};
  renderAll();
  await indexDocs(items.map(it => ({name: it.name, text: it.text, how: it.how, lib: it.lib || null})), col);
  const out = items.map((it, i) => { const id = colDocId(col, shas[i]), has = !!docOf(id); return {name: it.name, sha: shas[i], st: has ? (before.has(shas[i]) ? 'dup' : 'added') : 'failed', n: X.chunks.filter(c => c.doc === id).length}; });
  const ok = out.filter(r => r.st !== 'failed'), bad = out.filter(r => r.st === 'failed');
  IDX_MSG = {from, cls: bad.length ? (ok.length ? 'warn' : 'err') : 'ok', html: out.map(r => '<code>' + esc(r.name) + '</code> ' + (r.st === 'added' ? '<span>indexé :</span> ' + r.n + ' <span>passage(s) → collection</span> <code>' + esc(C.name) + '</code>'
      : r.st === 'dup' ? '<span>déjà dans la collection (même contenu) :</span> ' + r.n + ' <span>passage(s)</span>' : '<span>non indexé :</span> <span>' + esc($('xHint').textContent || '?') + '</span>')).join(' · ')};
  log('Indexation · ' + C.name + ' · ' + out.map(r => r.name + ' : ' + r.st + ' (' + r.n + ' passages)').join(' · '));
  renderAll(); return out;
}
/* Mode Production : les documents cochés de la bibliothèque (et/ou le texte saisi) vont dans la collection choisie. */
async function embIndex() {
  const C = colById(EMB_COL); if (!C) { embHint('Choisir ou créer une collection de destination.', 'warn'); return; }
  const items = DOCS.filter(d => EMB_SEL.has(d.id) && d.state === 'ready').map(d => ({name: d.name, text: d.text, how: d.how + ' · bibliothèque', lib: d.id}));
  if (EMB_TYPED) { const t = $('eTexts').value; if (t.trim()) items.push({name: 'texte-saisi.txt', text: t, how: 'texte saisi (vue Embedding)'}); }
  if (!items.length) { embHint('Aucun texte : cocher un document de la bibliothèque (SOURCE) ou « Texte saisi ».', 'warn'); return; }
  embHint('');
  FP = {mode: 'index', run: true, step: 1, src: {name: items.length > 1 ? items.length + ' documents' : items[0].name, chars: items.reduce((s, i) => s + i.text.length, 0), typed: items.length === 1 && !items[0].lib, many: items.length}, n: null, done: 0, dim: null, ms: null, dev: E.dev, col: C.name};
  renderEmbPath();
  const out = await indexForRag(items, 'embed', C.id), J = X.lastJob;
  if (!out) Object.assign(FP, {run: false, err: IDX_MSG ? IDX_MSG.html.replace(/<[^>]+>/g, '') : '?'});
  else {
    const add = out.filter(r => r.st === 'added'), dup = out.filter(r => r.st === 'dup');
    if (add.length || dup.length) Object.assign(FP, {run: false, step: 5, n: J ? J.n : dup[0]?.n, dim: X.meta.encoder?.dim, ms: J?.ms.enc, msChunk: J?.ms.chunk, msStore: J?.ms.store, added: add.reduce((s, r) => s + r.n, 0), addedDocs: add.length, dup: !add.length, dupDocs: dup.length});
    else Object.assign(FP, {run: false, err: 'non indexé : ' + ($('xHint').textContent || '?')});
  }
  renderAll();
}

/* ---------- Recherche (cosinus, force brute) limitée aux collections demandées ---------- */
function searchIndex(qvec, k = 5, minScore = -1, cols = null) {
  const t0 = performance.now(), pool = cols ? X.chunks.filter(c => cols.has(c.collection)) : X.chunks;
  const scored = pool.map(c => ({c, s: dot(qvec, c.vec)}));
  scored.sort((a, b) => b.s - a.s);
  return {ms: performance.now() - t0, n: scored.length, all: scored, top: scored.filter(x => x.s >= minScore).slice(0, k), cols: cols ? [...cols] : null};
}
const docOf = id => X.docs.find(d => d.id === id);
const chunkText_ = c => { const d = docOf(c.doc); return d ? d.text.slice(c.start, c.end) : ''; };
let XSCOPE = 'all';
async function idxTrySearch() {
  const q = $('xQuery').value.trim(); if (!q) return;
  const cols = XSCOPE === 'all' ? null : new Set([XSCOPE]), pool = cols ? colChunks(XSCOPE).length : X.chunks.length;
  if (!pool) { idxHint('Rien à chercher : collection vide.', 'warn'); return; }
  const cp = idxCompat(); if (!cp.ok) { idxHint('Recherche impossible : ' + cp.why, 'err'); return; }
  const t0 = performance.now(); const [r] = await encEmbed([q], {role: 'query'}); const t1 = performance.now();
  const s = searchIndex(r.vec, 5, -1, cols);
  X.lastSearch = {q, vec: r.vec, T: r.T, embMs: t1 - t0, ...s, prefix: X.meta.encoder.prefixQuery, scope: XSCOPE};
  fly('requête · ' + r.dim + ' dim', 'xQueryBox', 'eDst', 'data', 500);
  renderAll();
}

/* ---------- RAG (Inférence) : seules les collections cochées sont interrogées ---------- */
function ragBlocker() {
  const cs = ragCols(); if (!cs.length) return 'aucune collection sélectionnée (Ressources du modèle)';
  if (!E.loaded) return 'aucun encodeur chargé (vue Embedding)';
  if (E.phase !== 'ready') return 'encodeur occupé';
  if (!cs.some(c => X.chunks.some(x => x.collection === c.id))) return 'collection(s) sélectionnée(s) vide(s)';
  const c = idxCompat(); if (!c.ok) return c.why;
  return null;
}
let RF = null;   // flux RAG observé : {no, stage, q, dim, embMs, n, cols, searchMs, cand, inc, used, budget, err}
const RF_ORDER = ['q', 'enc', 'vec', 'cols', 'rank', 'pass', 'ctx'];
async function ragRetrieve(question, scope = ragCols(), track = true) {
  const cols = new Set(scope.filter(c => colState(c) !== 'incomp').map(c => c.id));
  const t0 = performance.now();
  if (track && RF) { RF.stage = 'enc'; renderResFlow(); }
  const [qr] = await encEmbed([question], {role: 'query'});
  const t1 = performance.now();
  if (track && RF) { Object.assign(RF, {stage: 'cols', dim: qr.vec.length, qT: qr.T, embMs: t1 - t0, cols: [...cols].map(id => colById(id)?.name || id)}); renderResFlow(); fly(qr.vec.length + ' dim', 'rfEnc', 'rfVec', 'mem', 380); later(() => fly(cols.size + ' coll.', 'rfVec', 'rfCols', 'mem', 380), 380); }
  const s = searchIndex(qr.vec, rag.k, rag.min, cols);
  const ranked = s.all.slice(0, Math.max(10, rag.k)).map((x, i) => ({rank: i + 1, id: x.c.id, doc: docOf(x.c.doc)?.name || '?', col: colById(x.c.collection)?.name || x.c.collection, n: x.c.n, start: x.c.start, end: x.c.end, s: x.s,
    state: i >= rag.k ? 'hors top-k' : x.s < rag.min ? 'sous le seuil' : 'candidat'}));
  const cand = ranked.filter(x => x.state === 'candidat').map(x => ({...x, text: chunkText_(X.chunks.find(c => c.id === x.id))}));
  if (track && RF) { Object.assign(RF, {stage: 'pass', n: s.n, searchMs: s.ms, cand: cand.length}); renderResFlow(); later(() => fly(s.n + ' pass.', 'rfCols', 'rfRank', 'mem', 380), 760); later(() => fly(cand.length + ' cand.', 'rfRank', 'rfPass', 'mem', 380), 1140); }
  return {question, prefix: X.meta.encoder.prefixQuery, qvec: qr.vec, qT: qr.T, embMs: t1 - t0, searchMs: s.ms, n: s.n, ranked, cand, k: rag.k, min: rag.min, budget: rag.budget, instruction: rag.instruction, enc: X.meta.encoder.name, cols: [...cols].map(id => colById(id)?.name || id)};
}
const dstamp = t => { const d = new Date(t), z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); };
let RAGLAST = null;
/* ---------- Inférence : carte RESSOURCES DU MODÈLE (collections à gauche, outils à droite) ---------- */
function updateRagZone() {
  const box = $('resCols'); if (!box) return;
  const busy = isBusy(), sel = ragCols();
  box.innerHTML = X.cols.length ? X.cols.map(c => {
    const st = colState(c), s = colStats(c.id), exp = REXP.has(c.id), on = RSEL.has(c.id);
    const sub = exp ? '<div class="rsub">' + (s.docs ? colDocs(c.id).map(d => '<div><code>' + esc(d.name) + '</code><small>' + X.chunks.filter(x => x.doc === d.id).length + ' <span>pass.</span></small></div>').join('') : '<div class="dim">vide</div>') + '</div>' : '';
    return '<div class="rrow st-' + st + (on ? ' on' : '') + '"><button type="button" class="rx" data-rexp="' + esc(c.id) + '" title="Déplier / replier">' + (exp ? '▾' : '▸') + '</button>' +
      '<label class="rck"><input type="checkbox" data-rsel="' + esc(c.id) + '"' + (on ? ' checked' : '') + (busy ? ' disabled' : '') + '><code>' + esc(c.name) + '</code></label>' +
      '<span class="rpill ' + st + '" title="' + esc(COLST_TIP[st]) + '">' + COLST[st] + '</span><button type="button" class="ri" data-rinfo="' + esc(c.id) + '" title="Détail de la collection">ⓘ</button>' +
      '<small class="rnum">' + s.docs + ' <span>doc</span> · ' + s.chunks + ' <span>pass.</span> · ' + s.chunks + ' <span>vec</span></small></div>' + sub;
  }).join('') : '<p class="rempty">Aucune collection : Embedding → mode Production → créer une collection.</p>';
  box.querySelectorAll('[data-rexp]').forEach(b => b.onclick = () => { const id = b.dataset.rexp; REXP.has(id) ? REXP.delete(id) : REXP.add(id); updateRagZone(); });
  box.querySelectorAll('[data-rsel]').forEach(i => i.onchange = () => { if (isBusy()) return; i.checked ? RSEL.add(i.dataset.rsel) : RSEL.delete(i.dataset.rsel); saveRsel(); const why = ragOn() ? ragBlocker() : null; hint(ragOn() ? (why ? 'RAG : ' + why + ' (génération sans documents tant que ce n\'est pas résolu).' : 'RAG : ' + ragCols().length + ' collection(s) interrogée(s) avant la génération.') : 'Aucune collection sélectionnée : génération sans recherche.', why ? 'warn' : ''); renderAll(); });
  box.querySelectorAll('[data-rinfo]').forEach(b => b.onclick = () => openColInfo(b.dataset.rinfo));
  renderResTools();
  const off = TOOLS.filter(t => toolCfg.policy[t.name] !== 'off'), used = offeredTools();
  $('resMeta').textContent = X.cols.length + ' collection(s) · ' + sel.length + ' sélectionnée(s)';
  $('resLeg').innerHTML = Object.keys(COLST).map(k => '<span class="rpill ' + k + '" title="' + esc(COLST_TIP[k]) + '">' + COLST[k] + '</span>').join('') + '<span class="rpill ni" title="Composant affiché pour situer le concept ; aucune commande">◌ non implémenté</span><small>flux : seulement pendant les traitements réels</small>';
  const tg = $('ragToggle'); if (tg) { tg.disabled = isBusy(); tg.textContent = (ragOn() ? '● ' : '○ ') + 'RAG'; }
  renderResFlow();
}
function renderResTools() {
  const box = $('resTools'); if (!box) return; const busy = isBusy();
  box.innerHTML = TOOLS.map(t => {
    const pol = toolCfg.policy[t.name], off = pol === 'off', on = !off && !!toolCfg.use?.[t.name], n = TL.log.filter(c => c.name === t.name && c.state === 'exécuté').length;
    const st = off ? 'désactivé dans Outils' : on ? (pol === 'ask' ? 'proposé · demande' : 'proposé · auto') : 'non proposé';
    return '<div class="rrow' + (on ? ' on' : '') + (off ? ' off' : '') + '"><label class="rck"><input type="checkbox" data-tuse="' + t.name + '"' + (on ? ' checked' : '') + (off || busy ? ' disabled' : '') + '><code>' + t.name + '</code></label>' +
      '<span class="rpill ' + (on ? 'ready' : off ? 'incomp' : 'avail') + '" title="' + n + ' appel(s) exécuté(s) dans cette session">' + st + (n ? ' · ' + n : '') + '</span><button type="button" class="ri" data-tinfo="' + t.name + '" title="Fonction, schéma, principe, historique">ⓘ</button></div>';
  }).join('') + '<small class="rnote">fonctions JavaScript locales : simulation de la forme MCP, pas un serveur MCP</small>';
  box.querySelectorAll('[data-tuse]').forEach(i => i.onchange = () => { if (isBusy()) return; toolCfg.use = {...(toolCfg.use || {}), [i.dataset.tuse]: i.checked}; toolSync(); saveTools(); hint(offeredTools().length ? 'Outils proposés au modèle : ' + offeredTools().map(t => t.name).join(', ') + ' (consigne système ajoutée au prompt).' : 'Aucun outil proposé au modèle.'); renderAll(); });
  box.querySelectorAll('[data-tinfo]').forEach(b => b.onclick = () => openToolInfo(b.dataset.tinfo));
}
const offeredTools = () => enabledTools().filter(t => !!toolCfg.use?.[t.name]);
function toolSync() { toolCfg.on = offeredTools().length > 0; }
/* Flux détaillés : ils ne s'affichent qu'à partir d'un traitement réel et suivent ses étapes. */
function renderResFlow() {
  const fr = $('rfRag'), ft = $('rfTool'); if (!fr || !ft) return;
  const ms = v => v == null ? '' : ' · ' + fmt(v, v < 10 ? 1 : 0) + ' ms';
  if (RF) {
    const live = RF.stage !== 'done' && RF.stage !== 'err', i = RF.stage === 'done' ? 99 : RF_ORDER.indexOf(RF.stage);
    const node = (k, id, t, v) => { const j = RF_ORDER.indexOf(k); const cls = RF.stage === 'err' && j >= (RF.errAt ?? 99) ? 'bad' : j < i ? 'done' : j === i ? 'live' : 'idle'; return '<div class="rfn ' + cls + '" id="' + id + '" title="' + esc(t + ' : ' + v.replace(/<[^>]+>/g, '')) + '"><b>' + t + '</b><small>' + v + '</small></div>'; };
    const ar = '<i class="rfa">→</i>';
    fr.hidden = false;
    fr.innerHTML = '<div class="rfh"><b>FLUX RAG</b> <span>' + (live ? 'en cours' : RF.stage === 'err' ? 'erreur' : 'dernier run') + '</span> · <span>run n°</span>' + RF.no + '</div><div class="rfl">' +
      node('q', 'rfQ', 'question', RF.qc + ' <span>car.</span>') + ar + node('enc', 'rfEnc', RF.lexical ? 'TF-IDF' : 'encodeur doc.', RF.lexical ? RF.qT + ' termes' : RF.embMs != null ? (RF.qT + ' tok' + ms(RF.embMs)) : '—') + ar +
      node('vec', 'rfVec', 'vecteur', RF.dim ? RF.dim + ' dim' : '—') + ar + node('cols', 'rfCols', RF.lexical ? 'texte actif' : 'collections actives', RF.cols ? RF.cols.map(n => '<code>' + esc(n) + '</code>').join(', ') : '—') + ar +
      node('rank', 'rfRank', 'recherche · classement', RF.n != null ? RF.n + ' <span>pass.</span>' + ms(RF.searchMs) : '—') + ar + node('pass', 'rfPass', 'passages retenus', RF.inc != null ? RF.inc + ' / ' + RF.cand : RF.cand != null ? RF.cand + ' <span>cand.</span>' : '—') + ar +
      node('ctx', 'rfCtx', 'contexte du LLM', RF.used != null ? RF.used + ' / ' + RF.budget + ' tok' : '—') + '</div>' + (RF.err ? '<small class="err">' + esc(RF.err) + '</small>' : '');
  } else fr.hidden = true;
  const ch = R && R.chain, c = TL.pending && TL.pending.origin === 'modèle' ? TL.pending : ch ? ch.calls.filter(x => x.state !== 'aucun appel').at(-1) : null;
  if (ch && R.tools) {
    const running = S.phase === 'running' && R.tools, none = !c;
    const reach = s => c && ['proposition', 'analyse', 'validation', 'autorisation', 'exécution', 'résultat'].indexOf(c.stage) >= ['proposition', 'analyse', 'validation', 'autorisation', 'exécution', 'résultat'].indexOf(s);
    const st = {llm: running && !c ? 'live' : R.text ? 'done' : 'live'};
    st.prop = !c ? 'idle' : c.state === 'invalide' && c.stage === 'analyse' ? 'bad' : 'done';
    st.auth = !c || !reach('validation') ? 'idle' : TL.pending === c ? 'live' : c.state === 'refusé' || (c.state === 'invalide' && c.stage === 'validation') || c.state === 'non exécuté' ? 'bad' : 'done';
    st.tool = !c || !reach('exécution') ? 'idle' : c.state === 'erreur' ? 'bad' : c.state === 'exécuté' ? 'done' : 'live';
    st.res = c && (c.state === 'exécuté' || c.state === 'erreur') ? (c.state === 'exécuté' ? 'done' : 'bad') : 'idle';
    st.ctx = c && c.reinj ? (running ? 'live' : 'done') : 'idle';
    const node = (k, id, t, v) => '<div class="rfn ' + st[k] + '" id="' + id + '" title="' + esc(t + ' : ' + v.replace(/<[^>]+>/g, '')) + '"><b>' + t + '</b><small>' + v + '</small></div>', ar = '<i class="rfa">→</i>';
    ft.hidden = false;
    ft.innerHTML = '<div class="rfh"><b>FLUX OUTILS</b> <span>' + (running || TL.pending ? 'en cours' : 'dernier run') + '</span> · ' + offeredTools().length + ' <span>outil(s) proposé(s)</span>' + (none && R.end ? ' · <span>aucun appel proposé par le modèle</span>' : '') + '</div><div class="rfl">' +
      node('llm', 'tfLlm', 'LLM', 'run n°' + R.no) + ar + node('prop', 'tfProp', 'proposition d\'appel', c ? '<code>' + esc(c.name || '?') + '</code>' : '—') + ar +
      node('auth', 'tfAuth', 'validation · autorisation', c && reach('validation') ? (TL.pending === c ? 'en attente' : c.decision ? (c.state === 'refusé' ? 'refusé' : 'autorisé') : c.errors?.length ? c.errors.length + ' erreur(s)' : 'conforme') : '—') + ar +
      node('tool', 'tfTool', 'outil local', c && c.ms != null ? '<code>' + esc(c.name) + '()</code> · ' + fmt(c.ms, 3) + ' ms' : '—') + ar + node('res', 'tfRes', 'résultat', c && c.state === 'exécuté' ? '<code>' + esc(JSON.stringify(c.result).slice(0, 30)) + '</code>' : c && c.state === 'erreur' ? 'erreur' : '—') + ar +
      node('ctx', 'tfCtx', 'retour au contexte', c && c.reinj ? 'message « tool »' : '—') + '</div>';
    const key = Object.values(st).join(), prev = renderResFlow.tk;
    if (prev && prev !== key) { const ids = ['tfLlm', 'tfProp', 'tfAuth', 'tfTool', 'tfRes', 'tfCtx'], ks = Object.keys(st), was = prev.split(',');
      ks.forEach((k, i) => { if (i && st[k] === 'done' && was[i] !== 'done') fly(k, ids[i - 1], ids[i], 'next', 380); }); }
    renderResFlow.tk = key;
  } else { ft.hidden = true; renderResFlow.tk = null; }
}
function openColInfo(id) {
  const c = colById(id); if (!c) return; const s = colStats(id), e = X.meta.encoder, st = colState(c), r = (R && R.rag && R.rag.ranked) ? R.rag : RAGLAST;
  const docs = colDocs(id).map(d => { const n = X.chunks.filter(x => x.doc === d.id).length, lib = DOCS.find(x => x.id === d.lib) || DOCS.find(x => x.sha === d.sha);
    return '<tr><td><code>' + esc(d.name) + '</code></td><td class="num">' + fmt(d.chars, 0) + '</td><td class="num">' + n + '</td><td>' + esc(d.how || '') + '</td><td>' + (lib ? 'bibliothèque : présent' : '<span class="dim">bibliothèque : source supprimée (connaissance conservée)</span>') + '</td></tr>'; }).join('');
  const inj = r && r.ranked ? r.ranked.filter(x => x.col === c.name) : [];
  popup('Collection · ' + c.name, '<p><span class="rpill ' + st + '">' + COLST[st] + '</span> ' + esc(COLST_TIP[st]) + '</p>' +
    '<table><tr><th>Grandeur</th><th>Valeur</th><th>Nature</th></tr>' + [['Documents', s.docs, 'obs'], ['Passages', s.chunks, 'obs'], ['Vecteurs', s.chunks + (e ? ' × ' + e.dim + ' × 4 o (float32) = ' + bytes(s.vecBytes) : ''), 'obs'], ['Texte conservé', bytes(s.textBytes), 'obs'],
      ['Encodeur (commun à la base)', e ? e.name + ' · ' + e.weight + ' · ' + e.dim + ' dim · SHA-256 ' + e.sha.slice(0, 12) + '…' : '—', e ? 'obs' : 'nd'], ['Identifiant', c.id, 'obs'], ['Créée', dstamp(c.created), 'obs'], ['Modifiée', dstamp(c.updated), 'obs']]
      .map(([a, b, n]) => '<tr><td>' + a + '</td><td>' + esc(String(b)) + '</td><td>' + T[n] + '</td></tr>').join('') + '</table>' +
    (c.migrated ? '<p class="dim">Créée par la migration v1 → v2 : ' + c.migrated.docs + ' document(s), ' + c.migrated.chunks + ' passage(s) repris de l\'index 3.x.</p>' : '') +
    '<h4>Documents</h4>' + (docs ? '<table><tr><th>document</th><th>car.</th><th>pass.</th><th>provenance</th><th>source</th></tr>' + docs + '</table>' : '<p class="dim">Collection vide.</p>') +
    '<h4>Dernière recherche RAG dans cette collection ' + T.obs + '</h4>' + (inj.length ? '<table><tr><th>rang</th><th>score</th><th>passage</th><th>état</th></tr>' + inj.map(x => '<tr><td>' + x.rank + '</td><td>' + x.s.toFixed(4) + '</td><td><code>' + esc(x.doc) + '</code> §' + x.n + '</td><td>' + esc(x.state) + '</td></tr>').join('') + '</table>' : '<p class="dim">Aucune.</p>') +
    '<p><button id="ciEmb">Gérer dans Embedding</button></p>');
  $('ciEmb').onclick = () => { $('modal').close(); EMB_DST = 'index'; EMB_COL = id; saveEmbCol(); switchView('embed'); };
}
function openToolInfo(name) {
  const t = toolByName(name); if (!t) return; const pol = toolCfg.policy[name], on = !!toolCfg.use?.[name] && pol !== 'off', H = TL.log.filter(c => c.name === name);
  popup('Outil · ' + name, '<p><span class="rpill ' + (on ? 'ready' : 'avail') + '">' + (on ? 'proposé au modèle' : 'non proposé') + '</span> · <b>simulation MCP</b> : fonction JavaScript locale, sans réseau ; NEXUS reprend seulement la forme d\'un appel d\'outil (nom, schéma JSON, arguments, résultat). Ce n\'est pas un serveur MCP.</p>' +
    '<h4>Fonction</h4><p><code>' + esc(name) + '()</code> · ' + esc(t.title) + '</p><pre data-i18n-off>' + esc(t.desc) + '</pre>' +
    '<h4>Schéma d\'entrée</h4><pre data-i18n-off>' + esc(JSON.stringify(t.schema, null, 1)) + '</pre>' +
    '<h4>Arguments d\'exemple</h4><pre data-i18n-off>' + esc(JSON.stringify(t.example)) + '</pre>' +
    '<h4>Principe d\'autorisation</h4><p>' + esc(POLICY[pol]) + ' · <span>limite :</span> ' + toolCfg.max + ' <span>appel(s) par question</span> · <span>à changer dans la vue Outils</span></p>' +
    '<h4>Historique d\'exécution ' + T.obs + '</h4>' + (H.length ? '<table><tr><th>n°</th><th>origine</th><th>arguments</th><th>état</th><th>résultat ou erreur</th><th>ms</th></tr>' + H.map(c => '<tr><td>' + c.n + '</td><td>' + (c.origin === 'modèle' ? 'modèle · run ' + c.runNo : esc(c.origin)) + '</td><td><code>' + esc(JSON.stringify(c.args)) + '</code></td><td>' + esc(c.state) + '</td><td><code>' + esc(resultText(c)) + '</code></td><td>' + (c.ms != null ? fmt(c.ms, 3) : '—') + '</td></tr>').join('') + '</table>' : '<p class="dim">Aucun appel dans cette session.</p>') +
    '<p><button id="tiTools">Atelier des outils (vue Outils)</button></p>');
  $('tiTools').onclick = () => { $('modal').close(); switchView('tools'); };
}

/* ---------- Embedding : chemin ① SOURCE → ② DÉCOUPAGE → ③ VECTORISATION → ④ INDEXATION → ⑤ DESTINATION ---------- */
function renderEmbPath() {
  const box = $('ePath'); if (!box) return;
  const f = FP, J = f && f.mode === 'index' && f.run ? X.job : null, prod = EMB_DST === 'index', C = colById(EMB_COL);
  if (J) { f.step = {extraction: 1, 'découpage': 2, encodage: 3, stockage: 4}[J.step] || f.step; f.n = J.n ?? f.n; f.done = J.done ?? f.done; f.cur = J; }
  const st = k => !f ? 'idle' : f.err && f.step === k ? 'bad' : f.run && f.step === k ? 'live' : f.mode === 'sim' && k === 4 ? 'skip' : f.step > k || !f.run && !f.err ? 'done' : 'idle';
  const ms = v => v == null ? '—' : fmt(v, v < 10 ? 1 : 0) + ' ms';
  const dv = f?.dev || E.dev, dshort = dv ? (dv.used === 'webgpu' ? 'GPU · WebGPU' : 'CPU · WASM') : '—';
  const node = (k, t, v, s) => '<div class="epn ' + st(k) + '" id="eP' + k + '"><b>' + t + '</b><span>' + v + '</span><small>' + s + '</small></div>';
  const ar = '<span class="epa">→</span>';
  let n1 = '—', s1 = 'bibliothèque ou texte saisi', n2 = '—', s2 = prod ? esc(chunkCfg.mode) + ' · ' + chunkCfg.size + ' <span>car.</span> · <span>chev.</span> ' + chunkCfg.overlap : '<span>une ligne = un passage (8 au plus)</span>', n3 = '—', s3 = dshort,
    n4 = prod ? '<span>texte + vecteur + métadonnées</span>' : '<span>non enregistré</span>', s4 = prod ? 'IndexedDB' : '<span>mode Expérimentation</span>', n5 = prod ? (C ? '<code>' + esc(C.name) + '</code>' : '<span>aucune collection</span>') : '<span>Similarité (cette page)</span>', s5 = prod ? (C ? colStats(C.id).docs + ' doc · ' + colStats(C.id).chunks + ' pass.' : '<span>créer une collection</span>') : '<span>en mémoire de la page, non conservé</span>';
  if (f) {
    n1 = f.src.typed ? '<span>Texte saisi</span>' : f.src.many ? f.src.many + ' <span>documents</span>' : '<code>' + esc(f.src.name) + '</code>'; s1 = fmt(f.src.chars, 0) + ' <span>caractères</span>' + (J && J.of > 1 ? ' · <span>document</span> ' + J.k + ' / ' + J.of : '');
    if (f.n != null) n2 = f.n + ' <span>passage(s)</span>';
    if (f.mode === 'index' && f.msChunk != null) s2 += ' · ' + ms(f.msChunk);
    n3 = f.dim ? f.n + ' × ' + f.dim : f.run && f.step === 3 ? (f.done || 0) + ' / ' + (f.n ?? '?') : f.dup ? '<span>aucun nouvel encodage</span>' : '—';
    s3 = (f.ms != null ? '<span>encodage</span> ' + ms(f.ms) + (f.n ? ' · ' + ms(f.ms / f.n) + ' <span>/ passage</span>' : '') + ' · ' : '') + dshort;
    if (f.mode === 'index') {
      if (!f.run && f.added) { n4 = f.added + ' <span>enregistrement(s)</span>'; s4 = '<span>stockage</span> ' + ms(f.msStore); }
      else if (f.run && f.step === 4) n4 = '<span>écriture IndexedDB…</span>';
      if (f.dup) s5 = '<span>déjà dans la collection (même contenu)</span>';
      else if (!f.run && f.added) s5 = '+' + f.addedDocs + ' <span>document(s)</span> · +' + f.added + ' <span>passage(s)</span>';
      n5 = '<code>' + esc(f.col || '?') + '</code>';
    } else if (!f.run && f.dim) s5 = '<span>matrice de similarité calculée, non conservée</span>';
  }
  box.innerHTML = node(1, '① SOURCE', n1, s1) + ar + node(2, '② DÉCOUPAGE', n2, s2) + ar + node(3, '③ VECTORISATION', n3, s3) + ar + node(4, '④ INDEXATION', n4, s4) + ar + node(5, '⑤ DESTINATION', n5, s5);
  const NAMES = ['', '① SOURCE', '② DÉCOUPAGE', '③ VECTORISATION', '④ INDEXATION', '⑤ DESTINATION'];
  $('eStep').className = 'estep ' + (f ? f.err ? 'err' : f.run ? 'live' : 'ok' : '');
  $('eStep').innerHTML = !f ? '<span>Étape : en attente ·</span> ' + (prod ? '<span>▶ Indexer</span>' : '▶ Encoder')
    : f.err ? '<span>Arrêt à l\'étape</span> ' + NAMES[f.step] + ' : ' + esc(f.err)
    : f.run ? '<span>Étape en cours :</span> ' + NAMES[f.step] + (f.step === 3 && f.n ? ' · <span>encodage</span> ' + (f.done || 0) + ' / ' + f.n : '')
    : '<span>Terminé :</span> ' + (f.dup ? '<span>déjà dans la collection, rien de nouveau</span>' : f.n + ' <span>passage(s)</span> · ' + f.dim + ' <span>dimensions</span> · ' + ms(f.ms) + ' · ' + dshort) + ' ' + T.obs;
  // Ressources du moteur : calcul choisi et appareil réellement utilisé
  const busy = encBusy() || X.busy;
  $('eDevBtns').innerHTML = ['wasm', 'webgpu'].map(v => '<button type="button" class="efc ' + (encDevPref === v ? 'on' : '') + '" data-encdev="' + v + '"' + (busy ? ' disabled' : '') + ' title="' + esc(v === 'webgpu' ? 'Encodeur sur le GPU (WebGPU) ; repli sur CPU si indisponible. S\'applique au chargement.' : 'Encodeur sur le CPU (WASM, 1 thread). S\'applique au chargement.') + '">' + (encDevPref === v ? '● ' : '') + (v === 'webgpu' ? 'GPU' : 'CPU') + '</button>').join('');
  $('eDevBtns').querySelectorAll('[data-encdev]').forEach(b => b.onclick = e => { e.stopPropagation(); if (encBusy() || X.busy) return; encDevPref = b.dataset.encdev; try { localStorage.setItem('nexus.encDevice', encDevPref); } catch {} renderAll(); });
  const mode = d => d === 'webgpu' ? 'GPU' : 'CPU', ed = E.dev, de = $('eDev');
  de.className = ed?.fallback ? 'warn' : ed?.used === 'webgpu' ? 'gpu' : '';
  de.innerHTML = !E.loaded || !ed ? '<span>mode choisi :</span> ' + mode(encDevPref) + ' · <span>appareil : — (encodeur non chargé)</span>' + (encDevPref === 'webgpu' ? ' · <span>repli sur CPU si le GPU est indisponible</span>' : '')
    : '<span>mode :</span> ' + mode(ed.requested) + ' · <span>appareil utilisé :</span> ' + esc(encDevText(ed)) + (ed.fallback ? ' · <span>repli :</span> ' + encFbHtml(ed.fallback) : ed.requested === 'wasm' ? ' · <span>mode CPU choisi</span>' : '') + ' ' + T.obs +
      (encDevPref !== ed.requested ? ' · <span>prochain chargement :</span> ' + mode(encDevPref) + ' <span>(Décharger puis Charger)</span>' : '');
  de.title = de.textContent;
}
function renderEmbFlow() {
  const busy = encBusy() || X.busy, prod = EMB_DST === 'index';
  const opt = (label, cls, act, title) => '<button type="button" class="efc ' + cls + '"' + (act ? ' data-ef="' + act + '"' : ' disabled') + (title ? ' title="' + esc(title) + '"' : '') + '>' + label + '</button>';
  $('eMode').innerHTML = '<button type="button" class="emb ' + (prod ? '' : 'on') + '" data-ef="' + (busy ? '' : 'dst:sim') + '"' + (busy ? ' disabled' : '') + '><b>◇ Expérimentation</b><small>observer et comparer · rien n\'est enregistré</small></button>' +
    '<button type="button" class="emb ' + (prod ? 'on' : '') + '" data-ef="' + (busy ? '' : 'dst:index') + '"' + (busy ? ' disabled' : '') + '><b>◆ Production</b><small>enregistrer dans une collection</small></button>';
  const sk = EMB_SRC.kind, ready = DOCS.filter(d => d.state === 'ready'), other = DOCS.filter(d => d.state !== 'ready');
  const inDst = d => !!(d.sha && colById(EMB_COL) && docOf(colDocId(EMB_COL, d.sha)));
  const mark = d => { const L = docCols(d); return L.length ? ' <span class="ix" title="' + esc('Déjà indexé dans : ' + L.join(', ')) + '">◆</span>' : ''; };
  if (prod) {
    $('efSrc').innerHTML = opt((EMB_TYPED ? '☑ ' : '☐ ') + 'Texte saisi', EMB_TYPED ? 'on' : '', busy ? '' : 'typed', 'Textes à encoder, ci-dessous') +
      ready.map(d => { const on = EMB_SEL.has(d.id); return opt((on ? '☑ ' : '☐ ') + '<code>' + esc(d.name) + '</code>' + mark(d), (on ? 'on' : '') + (inDst(d) ? ' indst' : ''), busy ? '' : 'sel:' + d.id, fmt(d.text.length, 0) + ' caractères · ' + d.how + (docCols(d).length ? ' · ◆ indexé dans : ' + docCols(d).join(', ') : '')); }).join('') +
      other.map(d => opt('<code>' + esc(d.name) + '</code> <span>' + DOC_STATE[d.state] + '</span>', 'off', '', d.state === 'err' ? d.err : 'Onglet Documents')).join('') +
      (ready.length > 1 ? opt('Tout', '', busy ? '' : 'all', '') + opt('Aucun', '', busy ? '' : 'none', '') : '') + opt(DOCS.length ? '＋ Documents…' : 'Bibliothèque vide : onglet Documents', DOCS.length ? '' : 'off', 'docs', 'Onglet Documents : transformer un fichier en texte');
  } else {
    $('efSrc').innerHTML = opt((sk === 'text' ? '● ' : '') + 'Texte saisi', sk === 'text' ? 'on' : '', '', 'Textes à encoder, ci-dessous').replace(' disabled', '') +
      ready.map(d => { const on = sk === 'doc' && EMB_SRC.id === d.id; return opt((on ? '● ' : '▤ ') + '<code>' + esc(d.name) + '</code>' + mark(d), on ? 'on' : '', busy ? '' : 'doc:' + d.id, 'Texte prêt : ' + d.pass.total + ' passage(s) · ' + d.how); }).join('') +
      other.map(d => opt('<code>' + esc(d.name) + '</code> <span>' + DOC_STATE[d.state] + '</span>', 'off', '', d.state === 'err' ? d.err : 'Onglet Documents')).join('') +
      opt(DOCS.length ? '＋ Documents…' : 'Bibliothèque vide : onglet Documents', DOCS.length ? '' : 'off', 'docs', 'Onglet Documents : transformer un fichier en texte');
  }
  $('efTool').innerHTML = encPacks().map(p => {
    const st = E.loaded === p.id ? 'EN RAM' : isComplete(p) ? 'complet' : isPresent(p) ? 'partiel' : 'absent';
    return opt((p.id === (E.loaded || encActive) ? '● ' : '') + esc(p.name) + ' · ' + st, p.id === (E.loaded || encActive) ? 'on' : '', E.loaded || encBusy() ? '' : 'enc:' + p.id, '');
  }).join('');
  $('efDst').innerHTML = prod ? X.cols.map(c => opt((c.id === EMB_COL ? '● ' : '○ ') + '<code>' + esc(c.name) + '</code> <small>' + colStats(c.id).docs + ' doc</small>', c.id === EMB_COL ? 'on' : '', busy ? '' : 'col:' + c.id, 'Collection de destination')).join('') + opt('＋ Nouvelle collection', '', busy ? '' : 'newcol', 'Carte DESTINATION ci-dessous') + opt('Base vectorielle externe : non implémenté', 'na', '', '')
    : opt('● Similarité (cette page)', 'on', '', 'Vecteurs gardés dans cette page : matrice de similarité, perdus au rechargement').replace(' disabled', '') + opt('Collections : mode Production', 'off', '', '');
  document.querySelectorAll('#eFlow [data-ef]').forEach(b => b.onclick = e => {
    e.stopPropagation(); const a = b.dataset.ef; if (!a) return;
    if (a === 'docs') { switchView('docs'); return; }
    if (a === 'dst:sim' || a === 'dst:index') { EMB_DST = a.slice(4); FP = null; renderAll(); return; }
    if (a.startsWith('doc:')) { embUseDoc(a.slice(4)); return; }
    if (a.startsWith('sel:')) { const id = a.slice(4); EMB_SEL.has(id) ? EMB_SEL.delete(id) : EMB_SEL.add(id); renderAll(); return; }
    if (a === 'typed') { EMB_TYPED = !EMB_TYPED; renderAll(); return; }
    if (a === 'all') { ready.forEach(d => EMB_SEL.add(d.id)); renderAll(); return; }
    if (a === 'none') { EMB_SEL.clear(); EMB_TYPED = false; renderAll(); return; }
    if (a.startsWith('col:')) { EMB_COL = a.slice(4); saveEmbCol(); renderAll(); return; }
    if (a === 'newcol') { $('eColName').focus(); $('eDst').scrollIntoView({block: 'nearest'}); return; }
    if (a.startsWith('enc:') && !E.loaded && !encBusy()) { encActive = a.slice(4); renderAll(); }
  });
  const sn = $('eSrcNote'), N = IDX_MSG && IDX_MSG.from === 'embed' ? IDX_MSG : EMB_NOTE;
  sn.hidden = !N || N === EMB_NOTE && (prod || EMB_SRC.kind === 'text' && EMB_NOTE.cls !== 'err' && EMB_NOTE.cls !== '');
  if (N) { sn.className = 'esrcnote ' + N.cls; sn.innerHTML = N.html; }
  renderEmbPath();
  const why = ragBlocker(), ld = E.loaded ? packById(E.loaded) : null, nsel = ragCols().length;
  $('eChain').className = 'echain ' + (ld ? (why && nsel ? 'warn' : 'ok') : 'off');
  $('eChain').textContent = ld ? 'Encodeur chargé : ' + ld.name + ' · ' + (nsel ? (why ? 'RAG indisponible : ' + why : 'RAG possible : ' + nsel + ' collection(s) sélectionnée(s) dans Inférence') : 'RAG : aucune collection sélectionnée dans Inférence')
    : (E.phase === 'loading' ? 'Encodeur en cours de chargement · RAG indisponible' : 'Encodeur non chargé · RAG indisponible');
}
/* Carte DÉCOUPAGE : passages calculés pour la source (même fonction chunkText que l'indexation), bande avec chevauchements. */
function chunkPreview() {
  const J = X.job; if (J && J.spans) return {name: J.name, text: J.text, spans: J.spans, cur: J.done < J.n ? J.done : null, done: J.done, live: true};
  if (EMB_DST === 'index') {
    const d = DOCS.find(x => EMB_SEL.has(x.id) && x.state === 'ready');
    const t = d ? d.text : EMB_TYPED ? normText($('eTexts').value) : ''; if (!t) return null;
    return {name: d ? d.name : 'Texte saisi', text: t, spans: chunkText(t, chunkCfg).map(c => [c.start, c.end]), cur: null};
  }
  const d = docOf(X.sel); if (d) return {name: d.name, text: d.text, spans: X.chunks.filter(c => c.doc === d.id).sort((a, b) => a.n - b.n).map(c => [c.start, c.end]), cur: null, stored: true, col: colById(d.collection)?.name};
  return null;
}
function renderEmbChunk() {
  const P = chunkPreview(), band = $('eBand');
  $('eChkMeta').textContent = chunkCfg.mode + ' · ' + chunkCfg.size + ' car. · chev. ' + chunkCfg.overlap;
  if (!P) { band.innerHTML = '<div class="dim">Choisir une source (mode Production) ou un document d\'une collection : ses passages apparaissent ici.</div>'; $('eChkNote').textContent = 'unité réelle : caractères (le découpage compte des caractères ; l\'encodeur compte ensuite des tokens)'; return; }
  const L = Math.max(1, P.text.length), sp = P.spans, pct = v => (100 * v / L).toFixed(3) + '%';
  let h = '<div class="ebl">';
  sp.forEach(([s, e], i) => { const cls = P.cur === i ? 'cur' : P.live && i < P.done ? 'done' : ''; h += '<i class="eseg l' + (i % 2) + ' ' + cls + '" style="left:' + pct(s) + ';width:' + pct(e - s) + '" title="#' + i + ' [' + s + '–' + e + '[ · ' + (e - s) + ' car."></i>'; });
  sp.forEach(([s], i) => { if (i && sp[i - 1][1] > s) h += '<i class="eov" style="left:' + pct(s) + ';width:' + pct(sp[i - 1][1] - s) + '" title="chevauchement ' + (sp[i - 1][1] - s) + ' car."></i>'; });
  h += '</div>'; band.innerHTML = h;
  const ov = sp.slice(1).map((x, i) => Math.max(0, sp[i][1] - x[0])), om = ov.length ? Math.round(ov.reduce((a, b) => a + b, 0) / ov.length) : 0;
  $('eChkNote').innerHTML = '<code>' + esc(P.name) + '</code> · ' + fmt(P.text.length, 0) + ' <span>car.</span> → <b>' + sp.length + '</b> <span>passage(s)</span> · <span>chevauchement moyen</span> ' + om + ' <span>car.</span>' + (P.cur != null ? ' · <span>passage courant</span> ' + (P.cur + 1) + ' / ' + sp.length : '') + (P.stored ? ' · <span>découpage enregistré dans</span> <code>' + esc(P.col || '') + '</code>' : ' · <span>calculé par</span> <code>chunkText()</code>') + ' ' + T.obs;
}
/* Carte INDEXATION · DESTINATION : arbre de la base vectorielle, gestion des collections, enregistrement réel. */
function renderEmbDst() {
  const busy = X.busy || encBusy(), e = X.meta.encoder, cp = idxCompat();
  $('eTree').innerHTML = X.cols.length ? X.cols.map(c => {
    const s = colStats(c.id), exp = EEXP.has(c.id), on = c.id === EMB_COL;
    const docs = exp ? '<div class="etsub">' + (s.docs ? colDocs(c.id).map(d => { const n = X.chunks.filter(x => x.doc === d.id).length;
      return '<div class="etd' + (d.id === X.sel ? ' on' : '') + '" data-edoc="' + esc(d.id) + '"><code>' + esc(d.name) + '</code><small>' + n + ' <span>pass.</span> · ' + fmt(d.chars, 0) + ' <span>car.</span></small>' +
        (X.cols.length > 1 ? '<select data-emove="' + esc(d.id) + '"' + (busy ? ' disabled' : '') + ' title="Déplacer vers une autre collection"><option value="">déplacer…</option>' + X.cols.filter(x => x.id !== c.id).map(x => '<option value="' + esc(x.id) + '">→ ' + esc(x.name) + '</option>').join('') + '</select>' : '') +
        '<button type="button" data-edel="' + esc(d.id) + '"' + (busy ? ' disabled' : '') + ' title="Retirer ce document et ses passages de la collection">×</button></div>'; }).join('') : '<div class="dim">vide</div>') + '</div>' : '';
    return '<div class="etc' + (on ? ' on' : '') + '"><button type="button" class="rx" data-eexp="' + esc(c.id) + '">' + (exp ? '▾' : '▸') + '</button>' +
      '<label class="rck"><input type="radio" name="eDstCol" data-ecol="' + esc(c.id) + '"' + (on ? ' checked' : '') + (busy ? ' disabled' : '') + '><code>' + esc(c.name) + '</code></label>' +
      '<small class="rnum">' + s.docs + ' <span>doc</span> · ' + s.chunks + ' <span>pass.</span> · ' + s.chunks + ' <span>vec</span> · ' + bytes(s.vecBytes + s.textBytes) + ' · ' + (e && s.chunks ? esc(e.name) : '—') + '</small>' +
      '<span class="etb"><button type="button" data-eren="' + esc(c.id) + '"' + (busy ? ' disabled' : '') + ' title="Renommer">✎</button><button type="button" data-eexpo="' + esc(c.id) + '"' + (busy || !s.docs ? ' disabled' : '') + ' title="Exporter la collection (JSON)">⇣</button><button type="button" data-eimp="' + esc(c.id) + '"' + (busy ? ' disabled' : '') + ' title="Importer un fichier JSON dans cette collection">⇡</button>' +
      '<button type="button" data-ereidx="' + esc(c.id) + '"' + (busy || !s.docs || E.phase !== 'ready' ? ' disabled' : '') + ' title="Redécouper et réencoder les documents de cette collection">↻</button><button type="button" data-erm="' + esc(c.id) + '"' + (busy ? ' disabled' : '') + ' title="Supprimer la collection (confirmation)">🗑</button></span></div>' + docs;
  }).join('') : '<p class="dim">Aucune collection.</p>';
  const T_ = $('eTree');
  T_.querySelectorAll('[data-eexp]').forEach(b => b.onclick = () => { const id = b.dataset.eexp; EEXP.has(id) ? EEXP.delete(id) : EEXP.add(id); renderEmbDst(); });
  T_.querySelectorAll('[data-ecol]').forEach(i => i.onchange = () => { EMB_COL = i.dataset.ecol; saveEmbCol(); renderAll(); });
  T_.querySelectorAll('[data-eren]').forEach(b => b.onclick = () => colAskRename(b.dataset.eren));
  T_.querySelectorAll('[data-eexpo]').forEach(b => b.onclick = () => colExport(b.dataset.eexpo));
  T_.querySelectorAll('[data-eimp]').forEach(b => b.onclick = () => { IMP_TARGET = b.dataset.eimp; $('xIdxInput').click(); });
  T_.querySelectorAll('[data-ereidx]').forEach(b => b.onclick = () => reindexCols([b.dataset.ereidx]));
  T_.querySelectorAll('[data-erm]').forEach(b => b.onclick = () => colAskDelete(b.dataset.erm));
  T_.querySelectorAll('[data-edoc]').forEach(r => r.onclick = ev => { if (ev.target.closest('button,select')) return; X.sel = r.dataset.edoc; renderAll(); });
  T_.querySelectorAll('[data-emove]').forEach(s => s.onchange = () => { if (s.value) docMove(s.dataset.emove, s.value); });
  T_.querySelectorAll('[data-edel]').forEach(b => b.onclick = () => deleteDoc(b.dataset.edel));
  $('eColNew').disabled = busy;
  const R_ = X.lastRec;
  $('eRec').innerHTML = R_ ? '<b>④ INDEXATION</b> <span>dernier enregistrement écrit</span> ' + T.obs + ' : <code>{id: "' + esc(R_.id.length > 46 ? R_.id.slice(0, 22) + '…' + R_.id.slice(-18) : R_.id) + '", collection: "' + esc(R_.colName) + '", n: ' + R_.n + ', [' + R_.start + '–' + R_.end + '[, tokens: ' + R_.tokens + ', vec: Float32Array(' + R_.vec.length + ') [' + [...R_.vec.slice(0, 3)].map(v => v.toFixed(3)).join(', ') + ', …]}</code> <span class="dim">« ' + esc(R_.text.slice(0, 80)) + (R_.text.length > 80 ? '…' : '') + ' »</span>'
    : '<b>④ INDEXATION</b> <span>chaque passage est enregistré avec son texte (positions), son vecteur et ses métadonnées (document, collection, rang, tokens).</span>';
  const B = X.bak, M = X.migr;
  $('eBak').innerHTML = B && !B.empty ? '<span>Sauvegarde avant migration v1 → v2 :</span> ' + esc(String(B.date).slice(0, 19).replace('T', ' ')) + ' · ' + B.docs + ' <span>doc</span> · ' + B.chunks + ' <span>pass.</span> · <span>somme</span> <code>' + B.checksum + '</code>' + (M ? (M.checksum === B.checksum ? ' · <span class="ok">migration vérifiée</span>' : ' · <span class="err">migration ≠ sauvegarde</span>') : '') +
      ' <button type="button" id="eBakExp"' + (busy ? ' disabled' : '') + ' title="Fichier JSON au format v1 : réimportable ici ou dans la 3.12">⇣ JSON v1</button><button type="button" id="eBakRes"' + (busy ? ' disabled' : '') + ' title="Recopier la sauvegarde dans une nouvelle collection">↺ Restaurer</button>'
    : M ? '<span>Migration v1 → v2 :</span> ' + M.docs + ' <span>doc</span> · ' + M.chunks + ' <span>pass.</span>' : '<span>Base créée en v2 : aucune migration nécessaire.</span>';
  if ($('eBakExp')) { $('eBakExp').onclick = bakExport; $('eBakRes').onclick = bakRestore; }
  $('xScope').innerHTML = '<option value="all">toutes les collections</option>' + X.cols.map(c => '<option value="' + esc(c.id) + '"' + (XSCOPE === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');
  if (XSCOPE !== 'all' && !colById(XSCOPE)) XSCOPE = 'all'; $('xScope').value = XSCOPE;
}
let IMP_TARGET = null;
function renderIdx() {
  if (S.view === 'docs' && X.job) {
    const j = X.job;
    $('courseStatus').textContent = j.name + ' · ' + j.step + (j.n ? ' · ' + j.done + ' / ' + j.n : '');
  }
  if (S.view !== 'embed') return;
  const cp = idxCompat(), prod = EMB_DST === 'index';
  $('viewEmb').classList.toggle('prod', prod);
  renderEmbDst(); renderEmbChunk(); renderIdxJob();
  const vb = X.chunks.length * (X.meta.encoder?.dim || 0) * 4;
  $('xVDocs').innerHTML = X.cols.length + ' coll. · ' + X.docs.length + ' doc. · ' + X.chunks.length + ' pass. ' + T.obs;
  $('xVVec').innerHTML = X.chunks.length ? bytes(vb) + ' ' + T.obs : '—';
  $('xNVec').textContent = X.chunks.length ? X.chunks.length + ' × ' + X.meta.encoder.dim + ' × 4 o (float32)' : 'vecteurs float32';
  $('xVEnc').innerHTML = X.meta.encoder ? esc(X.meta.encoder.name) + ' · ' + esc(X.meta.encoder.dtype.toUpperCase()) : '—';
  $('xNEnc').innerHTML = X.meta.encoder ? 'SHA-256 ' + X.meta.encoder.sha.slice(0, 12) + '… · ' + (cp.ok ? '<span style="color:var(--green)">= encodeur chargé</span>' : '<span style="color:var(--amber)">' + (E.info ? '≠ encodeur chargé' : 'encodeur non chargé') + '</span>') : 'un seul encodeur pour toute la base';
  $('xVStore').innerHTML = X.persist === null ? '…' : X.persist ? 'IndexedDB ' + T.obs : '<span style="color:var(--amber)">indisponible</span>';
  $('xNStore').textContent = X.persist ? (X.estimate ? 'origine : ' + bytes(X.estimate.usage) + ' / quota ' + bytes(X.estimate.quota) : 'quota inconnu') + (X.persisted != null ? ' · ' + (X.persisted ? 'persistant' : 'effaçable par le navigateur') : '') : (X.err || '');
  $('xIdxMeta').textContent = 'IndexedDB v2 · ' + X.cols.length + ' coll. · ' + (X.meta.encoder ? X.meta.encoder.name : 'encodeur non fixé');
  const d = docOf(X.sel); const ch = d ? X.chunks.filter(c => c.doc === d.id).sort((a, b) => a.n - b.n) : [];
  $('xPassMeta').innerHTML = d ? '<span>Passages enregistrés :</span> <code>' + esc(d.name) + '</code> · ' + ch.length + ' · <code>' + esc(colById(d.collection)?.name || '') + '</code>' : '<span>Passages enregistrés : cliquer un document dans l\'arbre de la destination</span>';
  $('xPass').innerHTML = d ? ch.map(c => { const prev = ch[c.n - 1]; const ov = prev && prev.end > c.start ? prev.end - c.start : 0; const t = d.text.slice(c.start, c.end); return '<div class="psg"><b>#' + c.n + '</b> <span class="muted">[' + c.start + '–' + c.end + '[ · ' + c.tokens + ' tok' + (c.tokensFull > c.tokens ? ' (tronqué, ' + c.tokensFull + ')' : '') + (ov ? ' · chevauche ' + ov + ' car.' : '') + '</span><br>' + (ov ? '<u>' + esc(t.slice(0, ov)) + '</u>' + esc(t.slice(ov)) : esc(t)) + '</div>'; }).join('') : '';
  const L = X.lastSearch;
  $('xResults').innerHTML = L ? '<div class="mini">« ' + esc((L.prefix || '') + L.q) + ' » → ' + L.T + ' tokens → vecteur ' + L.vec.length + ' dim · encodage ' + fmt(L.embMs, 0) + ' ms · comparaison à ' + L.n + ' passages en ' + fmt(L.ms, 2) + ' ms ' + T.obs + '</div>' + L.top.map((x, i) => '<div class="hit"><span class="sc" style="background:' + heatColor(x.s, 1) + '">' + x.s.toFixed(3) + '</span> <b>' + (i + 1) + '.</b> <code>' + esc(docOf(x.c.doc)?.name || '?') + '</code> <span class="muted">#' + x.c.n + ' [' + x.c.start + '–' + x.c.end + '[ · ' + esc(colById(x.c.collection)?.name || '') + '</span><br>' + esc(chunkText_(x.c).slice(0, 220)) + '</div>').join('') : '<p class="mini">Recherche d\'essai (rien n\'est envoyé au LLM) : la requête est encodée par le même encodeur, puis comparée aux passages de la portée choisie (produit scalaire de vecteurs normalisés = cosinus).</p>';
  const ready = E.phase === 'ready';
  $('xStop').disabled = !X.busy; $('xReindex').disabled = X.busy || !ready || !X.docs.length;
  $('xExport').disabled = X.busy || !colDocs(EMB_COL).length; $('xImportIdx').disabled = X.busy; $('xClear').disabled = X.busy || !X.docs.length;
  $('xSearch').disabled = X.busy || !ready || !X.chunks.length || !cp.ok; $('xQuery').disabled = X.busy;
  $('xMode').value = chunkCfg.mode; $('xSize').value = chunkCfg.size; $('xOverlap').value = chunkCfg.overlap; ['xMode', 'xSize', 'xOverlap'].forEach(id => $(id).disabled = X.busy);
}
function renderIdxJob() {
  if (S.view !== 'embed') return;
  renderEmbPath(); renderEmbChunk();
  const J = X.job, fd = $('eFeed');
  if (J && J.n) {
    const k = Math.min(J.done, J.n), cur = J.spans && J.spans[Math.min(J.cur ?? J.done, J.n - 1)], t = cur ? J.text.slice(cur[0], cur[1]) : '';
    fd.hidden = false;
    fd.innerHTML = '<b>INDEXATION</b> <code>' + esc(J.name) + '</code> → <code>' + esc(colById(J.col)?.name || '') + '</code> · <span>passages encodés</span> ' + k + ' / ' + J.n + ' ' + T.obs + '<div class="pbar"><i style="width:' + (100 * k / J.n).toFixed(1) + '%"></i></div><small>« ' + esc(t.slice(0, 140)) + (t.length > 140 ? '…' : '') + ' »</small>';
  } else fd.hidden = true;
}

/* ---------- Documents : bibliothèque persistante ---------- */
function docAdd(items) {
  for (const it of items) {
    const d = {id: 't' + Date.now().toString(36) + (++DOC_N).toString(36), name: it.name, file: it.file || null, raw: it.raw ?? null, size: it.file ? it.file.size : new TextEncoder().encode(it.raw || '').length, state: 'wait', step: 0, src: it.src || (it.file ? 'fichier' : 'saisie'), created: Date.now()};
    DOCS.push(d); DQ.sel = d.id; libPut(d);
  }
  log('Documents · ' + items.length + ' document(s) ajouté(s), en attente'); renderAll(); docRun();
}
async function docRun() {
  if (DQ.busy) return; DQ.busy = true; DQ.stop = false; renderAll();
  try {
    let d;
    while (!DQ.stop && (d = DOCS.find(x => x.state === 'wait'))) {
      d.state = 'run'; d.step = 1; d.err = null; d.pg = null; d.path = docPath(d); DQ.sel = d.id; renderDocs(); const t0 = performance.now();
      await new Promise(r => setTimeout(r, 0));
      try {
        d.step = 2; renderDocs();
        let last = 0;
        const r = d.file ? await extractFile(d.file, (k, n, ocr) => { d.pg = {k, n, ocr: (d.pg?.ocr || 0) + (ocr ? 1 : 0)}; const t = performance.now(); if (t - last > 120 || k === n) { last = t; renderDocs(); } }) : {text: d.raw, how: 'texte collé', warn: null};
        d.step = 3; const text = normText(r.text || '');
        if (!text) throw Error('aucun texte trouvé' + (r.warn ? ' (' + r.warn + ')' : ''));
        d.text = text; d.how = r.how; d.warn = r.warn; d.lines = text.split('\n').length; d.pass = docToLines(text, 8);
        d.sha = await sha256Hex(text);
        d.step = 4; d.state = 'ready';
        log('Documents · ' + d.name + ' · ' + r.how + ' · ' + text.length + ' caractères · texte prêt');
      } catch (e) { d.state = 'err'; d.err = String(e && e.message || e); log('Documents · ' + d.name + ' · erreur : ' + d.err); }
      d.ms = performance.now() - t0; await libPut(d); renderDocs();
    }
  } finally { DQ.busy = false; renderAll(); }
}
function docRemove(id) {
  const d = dDocOf(id); if (!d || d.state === 'run') return;
  DOCS = DOCS.filter(x => x !== d); if (DQ.sel === id) DQ.sel = DOCS.length ? DOCS[DOCS.length - 1].id : null;
  if (EMB_SRC.kind === 'doc' && EMB_SRC.id === id) { EMB_SRC = {kind: 'text'}; EMB_NOTE = null; }
  EMB_SEL.delete(id); libDel([id]);
  log('Documents · ' + d.name + ' retiré de la bibliothèque' + (docIndexed(d) ? ' (sa connaissance reste indexée dans : ' + docCols(d).join(', ') + ')' : ''));
  renderAll();
}
function docClearAsk() {
  const L = DOCS.filter(d => d.state !== 'run'); if (!L.length) return;
  popup('Vider la bibliothèque', '<p>' + L.length + ' document(s) seront retirés de la bibliothèque de textes.</p><p class="dim">Les collections de la base vectorielle ne sont pas touchées : ce qui a été indexé reste disponible pour le RAG.</p><p><button id="dcGo" class="danger">Vider la bibliothèque</button> <button id="dcNo">Annuler</button></p>');
  $('dcNo').onclick = () => $('modal').close();
  $('dcGo').onclick = () => { $('modal').close(); const ids = L.map(d => d.id); DOCS = DOCS.filter(d => d.state === 'run'); DQ.sel = null; EMB_SEL.clear(); if (EMB_SRC.kind === 'doc') { EMB_SRC = {kind: 'text'}; EMB_NOTE = null; } libDel(ids); log('Documents · bibliothèque vidée (' + ids.length + ')'); renderAll(); };
}
const DOC_BR = [['pdf', 'PDF (texte)', 'pdf.js · extraction'], ['ocrp', 'page PDF sans texte', 'OCR · Tesseract.js'], ['img', 'Image', 'OCR · Tesseract.js'], ['html', 'HTML', 'DOMParser · extraction'], ['txt', 'TXT · MD · CSV · JSON', 'lecture directe UTF-8']];
function docBranches(d) {
  const used = new Set(), p = d ? d.path || docPath(d) : null;
  if (p === 'pdf') { used.add('pdf'); if (d.pg?.ocr || /par OCR/.test(d.how || '')) used.add('ocrp'); } else if (p) used.add(p);
  const ocrMiss = d && p === 'pdf' && /sans texte/.test(d.warn || '');
  return '<div class="dbr">' + DOC_BR.map(([k, a, b]) => { const on = used.has(k), cls = !d ? '' : on ? (d.state === 'run' ? 'live' : d.state === 'err' ? 'bad' : 'on') : k === 'ocrp' && ocrMiss ? 'miss' : 'off';
    return '<div class="dbn ' + cls + '"><span>' + a + '</span><i>→</i><b>' + b + '</b>' + (on && k !== 'ocrp' && d.pg && d.state === 'run' ? '<em>page ' + d.pg.k + ' / ' + d.pg.n + '</em>' : on && k === 'ocrp' && d.pg?.ocr ? '<em>' + d.pg.ocr + ' page(s)</em>' : k === 'ocrp' && ocrMiss ? '<em>OCR non chargé</em>' : '') + '</div>'; }).join('') + '<div class="dbt"><i>⇒</i><b>TEXTE</b></div></div>';
}
function renderDocs() {
  if (S.view !== 'docs') return;
  const n = k => DOCS.filter(d => d.state === k).length, act = DOC_SRC.filter(docSrcOk).length, impl = DOC_SRC.filter(s => !s.na).length;
  $('dSrcMeta').textContent = act + ' / ' + impl + ' active(s) · ' + (DOC_SRC.length - impl) + ' prévue(s)';
  $('dSrc').innerHTML = DOC_SRC.filter(s => !s.na).map(s => {
    const ok = docSrcOk(s), cls = s.na ? 'na' : ok ? '' : 'off';
    const sub = s.na ? 'non implémenté' : ok ? s.ext : 'outil ' + s.need.filter(t => !toolActive(t)).map(t => t === 'pdf' ? 'PDF' : 'OCR').join(' + ') + ' non chargé';
    const tip = s.na ? 'Prévu, non implémenté : convertir en texte ou en PDF' : ok ? (s.id === 'paste' ? 'Coller un texte' : s.id === 'example' ? 'Ajouter trois textes fictifs à la bibliothèque' : 'Choisir un ou plusieurs fichiers : ' + s.ext) + (s.id === 'scan' ? ' · les pages sans texte sont lues par OCR' : '') : 'Téléchargement → Outils documentaires';
    return '<button type="button" class="dtile ' + cls + '" data-dsrc="' + s.id + '"' + (s.na ? ' disabled' : '') + ' title="' + esc(tip) + '"><span class="di">' + esc(s.ic) + '</span><b>' + esc(s.name) + '</b><small>' + esc(sub) + '</small></button>';
  }).join('');
  $('dSrc').querySelectorAll('[data-dsrc]').forEach(b => b.onclick = () => docPick(b.dataset.dsrc));
  $('dListMeta').textContent = DOCS.length + ' document(s) · ' + n('ready') + ' prêt(s) · ' + (LIB.ok ? 'IndexedDB « ' + LIB_DB + ' »' : LIB.ok === false ? 'non persistant : ' + LIB.err : '…');
  $('dLeg').innerHTML = ['wait', 'run', 'ready', 'err'].map(k => '<span class="' + k + '">' + DOC_STATE[k] + ' <b>' + n(k) + '</b></span>').join('');
  $('dList').innerHTML = DOCS.length ? DOCS.map(d => {
    const info = d.state === 'err' ? '<small class="err">' + esc(d.err) + '</small>'
      : '<small>' + esc(docKind(d.name)) + ' · ' + bytes(d.size) + (d.state === 'ready' ? ' · ' + esc(d.how) + ' · ' + fmt(d.text.length, 0) + ' <span>car.</span>' + (d.edited ? ' · <span>modifié à la main</span>' : '') + (d.warn ? ' · ' + esc(d.warn) : '') : ' · ' + esc(docTool(d))) + '</small>';
    const cols = docCols(d), redo = d.file || d.raw != null;
    const btns = (d.state === 'ready' ? '<button data-dedit="' + d.id + '" title="Modifier le texte">✎</button><button data-dexp="' + d.id + '" title="Exporter le texte (.txt)">⇣</button>' : '') +
      (d.state !== 'run' && redo ? '<button data-dretry="' + d.id + '" title="' + esc(d.edited ? 'Retraiter depuis la source (remplace le texte modifié)' : 'Retraiter depuis la source') + '">↻</button>' : '') +
      (d.state !== 'run' ? '<button data-ddel="' + d.id + '" title="Supprimer de la bibliothèque (ce qui est déjà indexé reste dans ses collections)">✕</button>' : '');
    return '<div class="drow' + (d.id === DQ.sel ? ' on' : '') + '" data-doc="' + d.id + '" role="button" tabindex="0"><span class="dst ' + d.state + '">' + DOC_STATE[d.state] + (cols.length ? ' <span class="dix" title="' + esc('Indexé dans : ' + cols.join(', ')) + '">◆ ' + cols.length + '</span>' : '') + '</span><code class="dnm">' + esc(d.name) + '</code>' + '<span class="dbtns">' + btns + '</span>' + info + '</div>';
  }).join('') : '<div class="dempty">Les textes importés apparaîtront ici.</div>';
  $('dList').querySelectorAll('[data-doc]').forEach(r => r.onclick = e => { if (e.target.closest('button')) return; DQ.sel = r.dataset.doc; renderDocs(); });
  $('dList').onkeydown = e => { if (e.target.matches('[data-doc]') && ['Enter', ' '].includes(e.key)) { e.preventDefault(); e.target.click(); } };
  $('dList').querySelectorAll('[data-ddel]').forEach(b => b.onclick = () => docRemove(b.dataset.ddel));
  $('dList').querySelectorAll('[data-dretry]').forEach(b => b.onclick = () => docRedo(b.dataset.dretry));
  $('dList').querySelectorAll('[data-dedit]').forEach(b => b.onclick = () => docEdit(b.dataset.dedit));
  $('dList').querySelectorAll('[data-dexp]').forEach(b => b.onclick = () => docExport(b.dataset.dexp));
  const d = dDocOf(DQ.sel), st = (k, cls, v, nt) => { const e = $('dS' + k); e.className = 'stg ' + cls; $('dV' + k).textContent = v; $('dN' + k).innerHTML = nt; };
  $('dJob').textContent = DQ.busy ? 'en cours · ' + (DOCS.find(x => x.state === 'run')?.name || '') : n('wait') ? n('wait') + ' en attente' : 'au repos';
  $('dBr').innerHTML = docBranches(d);
  if (!d) { st(1, '', '—', 'nom, type, taille'); st(2, '', '—', 'branche réellement prise'); st(3, '', '—', 'caractères et lignes'); st(4, '', '—', 'IndexedDB · visible dans Embedding'); }
  else {
    const cls = k => d.state === 'err' && d.step === k ? 'bad' : d.state === 'run' && d.step === k ? 'live' : d.step > k || d.state === 'ready' ? 'done' : '';
    st(1, cls(1), docKind(d.name) + ' · ' + bytes(d.size), '<code>' + esc(d.name) + '</code>');
    st(2, cls(2), docTool(d), d.how ? esc(d.how) : d.state === 'run' && d.step === 2 ? (d.pg ? 'page ' + d.pg.k + ' / ' + d.pg.n : 'lecture en cours…') : d.state === 'err' ? 'échec' : 'en attente');
    st(3, cls(3), d.text ? fmt(d.text.length, 0) + ' car.' : '—', d.text ? d.lines + ' ligne(s)' + (d.warn ? ' · ' + esc(d.warn) : '') : d.state === 'err' ? esc(d.err) : 'caractères et lignes');
    st(4, cls(4), d.state === 'ready' ? '● enregistré' : d.state === 'err' ? '✗ erreur' : '—', d.state === 'ready' ? (LIB.ok ? '<span>bibliothèque IndexedDB</span>' : '<span>mémoire de la page</span>') + ' · <span>visible dans Embedding</span>' + (d.ms != null ? ' · ' + fmt(d.ms, 0) + ' ms' : '') : 'IndexedDB · visible dans Embedding');
  }
  $('dPrevMeta').innerHTML = d ? (d.text ? fmt(d.text.length, 0) + ' <span>caractères</span> · <span>id</span> <code>' + esc(d.id) + '</code>' + (d.sha ? ' · SHA-256 <code>' + d.sha.slice(0, 12) + '…</code>' : '') : DOC_STATE[d.state]) : '—';
  $('dPrev').textContent = d?.text || '';
  const ready = DOCS.filter(x => x.state === 'ready'), cols = docCols(d);
  $('dUseMeta').textContent = ready.length + ' visible(s) dans Embedding';
  $('dUse').innerHTML = (d && d.state === 'ready' ? '<p><code>' + esc(d.name) + '</code></p><dl class="dmeta"><dt>id</dt><dd><code>' + esc(d.id) + '</code></dd><dt>format</dt><dd>' + esc(docKind(d.name)) + ' · ' + bytes(d.size) + '</dd><dt>provenance</dt><dd>' + esc(d.how) + (d.edited ? ' · <span>modifié à la main</span>' : '') + '</dd><dt>état</dt><dd>' + DOC_STATE[d.state] + '</dd><dt>créé</dt><dd>' + dstamp(d.created || Date.now()) + '</dd><dt>indexé</dt><dd>' + (cols.length ? cols.map(c => '<code>' + esc(c) + '</code>').join(', ') : '<span>non</span>') + '</dd></dl>' +
      '<div class="dubtns"><button class="go" id="dToEmb"' + (encBusy() || X.busy ? ' disabled' : '') + '>⇢ Ouvrir dans Embedding</button></div>'
      : '<p class="dim">Sélectionner un document « texte prêt » pour voir ses métadonnées.</p>') +
    '<p class="dim">Documents ne fait que produire du texte. Le découpage, la vectorisation et l\'indexation se font dans Embedding (mode Production).</p>' +
    '<p class="dim">' + (LIB.ok ? 'La bibliothèque est enregistrée dans ce navigateur (IndexedDB « nexus-library ») : elle reste après un rechargement.' : 'Bibliothèque non persistante : ' + esc(LIB.err || '…')) + '</p>';
  if ($('dToEmb')) $('dToEmb').onclick = () => openCourseIndex(d);
  const w = n('wait');
  $('dRun').textContent = '▶ Traiter' + (w ? ' (' + w + ')' : ''); $('dRun').disabled = DQ.busy || !w;
  $('dStop').disabled = !DQ.busy || DQ.stop; $('dClear').disabled = DQ.busy || X.busy || !DOCS.length;
  $('dHint').textContent = DQ.stop && DQ.busy ? 'Arrêt après le document en cours' : n('err') ? n('err') + ' document(s) en erreur' : '';
  if (window.NXAteliers) renderCourse();
}

/* 4.0 : barre d'actions d'Embedding sous la zone qui défile (bureau), dans le flux (téléphone). Même mécanisme qu'Inférence (3.4) :
   la vue Embedding défile désormais, la barre ne recouvre donc jamais un cadre. Mêmes boutons, mêmes identifiants. */
(() => { const v = document.getElementById('viewEmb'), bar = v && v.querySelector(':scope>.bar'); if (!bar) return;
  const mq = matchMedia('(max-width:640px)');
  const put = () => { if (mq.matches) { if (bar.parentNode !== v) { v.appendChild(bar); bar.classList.remove('infbar'); } }
    else if (bar.previousElementSibling !== v) { v.after(bar); bar.classList.add('infbar'); } };
  put(); if (mq.addEventListener) mq.addEventListener('change', put); })();


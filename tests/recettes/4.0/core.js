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

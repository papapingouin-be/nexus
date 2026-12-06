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
async function ragRetrieve(question) {
  const cols = new Set(ragCols().filter(c => colState(c) !== 'incomp').map(c => c.id));
  const t0 = performance.now();
  if (RF) { RF.stage = 'enc'; renderResFlow(); }
  const [qr] = await encEmbed([question], {role: 'query'});
  const t1 = performance.now();
  if (RF) { Object.assign(RF, {stage: 'cols', dim: qr.vec.length, qT: qr.T, embMs: t1 - t0, cols: [...cols].map(id => colById(id)?.name || id)}); renderResFlow(); fly(qr.vec.length + ' dim', 'rfEnc', 'rfVec', 'data', 380); later(() => fly(cols.size + ' coll.', 'rfVec', 'rfCols', 'data', 380), 380); }
  const s = searchIndex(qr.vec, rag.k, rag.min, cols);
  const ranked = s.all.slice(0, Math.max(10, rag.k)).map((x, i) => ({rank: i + 1, id: x.c.id, doc: docOf(x.c.doc)?.name || '?', col: colById(x.c.collection)?.name || x.c.collection, n: x.c.n, start: x.c.start, end: x.c.end, s: x.s,
    state: i >= rag.k ? 'hors top-k' : x.s < rag.min ? 'sous le seuil' : 'candidat'}));
  const cand = ranked.filter(x => x.state === 'candidat').map(x => ({...x, text: chunkText_(X.chunks.find(c => c.id === x.id))}));
  if (RF) { Object.assign(RF, {stage: 'pass', n: s.n, searchMs: s.ms, cand: cand.length}); renderResFlow(); later(() => fly(s.n + ' pass.', 'rfCols', 'rfRank', 'data', 380), 760); later(() => fly(cand.length + ' cand.', 'rfRank', 'rfPass', 'ctx', 380), 1140); }
  return {question, prefix: X.meta.encoder.prefixQuery, qvec: qr.vec, qT: qr.T, embMs: t1 - t0, searchMs: s.ms, n: s.n, ranked, cand, k: rag.k, min: rag.min, budget: rag.budget, instruction: rag.instruction, enc: X.meta.encoder.name, cols: [...cols].map(id => colById(id)?.name || id)};
}

/* =====================================================================
   NEXUS 4.34 — VUE SQL (SQL Lab)
   SQLite exécuté dans la page (sql.js, WebAssembly). Le moteur est un outil optionnel (Téléchargement →
   outils), contrôlé par taille et SHA-256 avant activation : aucun script n'est chargé depuis Internet.
   - « Données NEXUS » copie l'index réel (collections, documents, passages et vecteurs en BLOB float32)
     et les vecteurs de la vue Vecteurs dans une base neuve. C'est une copie : le RAG ne lit pas SQL.
   - Fonctions ajoutées à SQLite : cosine(a, b), dot(a, b), dims(v), vec_json(v [, n]) sur des BLOB float32.
   - Lecture seule par défaut (PRAGMA query_only) : SQLite refuse lui-même toute écriture.
   ===================================================================== */
const SQ = {db: null, name: '', sel: '', n: 0, last: [], log: [], m: {in: null, out: null, ms: null}, busy: false};
const sqlEngine = () => toolActive('sql') ? DTS.sql.lib : null;
function sqlLog(t) { SQ.log.unshift(new Date().toLocaleTimeString('fr-BE') + ' · ' + t); if (SQ.log.length > 150) SQ.log.length = 150; log('SQL · ' + t); const el = $('sqLog'); if (el) el.textContent = SQ.log.join('\n'); }
const sqlIdent = s => '"' + String(s).replaceAll('"', '""') + '"';

/* ---------- Vecteurs en BLOB : float32 little-endian, 4 octets par composante ---------- */
const f32Blob = v => { const a = Float32Array.from(v); return new Uint8Array(a.buffer); };
function blobF32(b) {
  if (!(b instanceof Uint8Array) || !b.byteLength || b.byteLength % 4) return null;
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}
function sqlAddFunctions(db) {
  const two = (a, b) => { const x = blobF32(a), y = blobF32(b); return x && y && x.length === y.length ? [x, y] : null; };
  db.create_function('cosine', (a, b) => { const p = two(a, b); if (!p) return null; let d = 0, aa = 0, bb = 0; for (let i = 0; i < p[0].length; i++) { d += p[0][i] * p[1][i]; aa += p[0][i] ** 2; bb += p[1][i] ** 2; } return aa && bb ? d / Math.sqrt(aa * bb) : null; });
  db.create_function('dot', (a, b) => { const p = two(a, b); if (!p) return null; let d = 0; for (let i = 0; i < p[0].length; i++) d += p[0][i] * p[1][i]; return d; });
  db.create_function('dims', a => { const x = blobF32(a); return x ? x.length : null; });
  db.create_function('vec_json', (a, n) => { const x = blobF32(a); if (!x) return null; const k = Math.max(1, Math.min(x.length, Number(n) || 8)); return '[' + Array.from(x.slice(0, k), v => +v.toFixed(5)).join(', ') + (k < x.length ? ', …' : '') + ']'; });
}

/* ---------- Base active ---------- */
function sqlClose(why) { if (SQ.db) { try { SQ.db.close(); } catch {} SQ.db = null; SQ.name = ''; SQ.sel = ''; SQ.last = []; if (why) sqlLog('Base fermée · ' + why); } }
function sqlSet(db, name) {
  sqlClose(); sqlAddFunctions(db); SQ.db = db; SQ.name = name; SQ.sel = ''; SQ.last = [];
  sqlLog('Base ouverte : ' + name); renderSqlLab(); sqlShow([]);
}
function sqlNew() { const L = sqlEngine(); if (!L) return; if (SQ.db && !confirm('Remplacer la base active ?')) return; sqlSet(new L.Database(), 'nouvelle.db'); }
/* Copie des données réelles de NEXUS. Les lignes viennent de X (index en mémoire, copie de IndexedDB) et de VL (vue Vecteurs). */
function sqlFromNexus() {
  const L = sqlEngine();
  if (!L) { sqlLog('Moteur SQLite non actif : l\'activer dans le cadre « MOTEUR SQLite »'); renderSqlLab(); return; }
  if (SQ.db && !confirm('Remplacer la base active par une copie des données NEXUS ?')) return;
  const t0 = performance.now(), db = new L.Database();
  db.run(`CREATE TABLE collections(id TEXT PRIMARY KEY, nom TEXT NOT NULL, creee TEXT);
CREATE TABLE documents(id TEXT PRIMARY KEY, collection TEXT REFERENCES collections(id), nom TEXT, type TEXT, caracteres INTEGER, ajoute TEXT, sha256 TEXT);
CREATE TABLE passages(id TEXT PRIMARY KEY, document TEXT REFERENCES documents(id), collection TEXT REFERENCES collections(id), rang INTEGER, debut INTEGER, fin INTEGER, tokens INTEGER, texte TEXT, vec BLOB);
CREATE TABLE encodeur(cle TEXT PRIMARY KEY, valeur TEXT);
CREATE TABLE vecteurs_lab(id TEXT, texte TEXT, groupe TEXT, dimensions INTEGER, vec BLOB);
CREATE INDEX passages_document ON passages(document);`);
  const iso = t => t ? new Date(t).toISOString() : null;
  db.run('BEGIN');
  try {
    const cols = X.cols;
    let st = db.prepare('INSERT INTO collections VALUES (?,?,?)'); for (const c of cols) st.run([c.id, c.name, iso(c.created)]); st.free();
    st = db.prepare('INSERT INTO documents VALUES (?,?,?,?,?,?,?)'); for (const d of X.docs) st.run([d.id, d.collection ?? null, d.name, d.type ?? null, d.chars ?? d.text?.length ?? null, iso(d.added), d.sha ?? null]); st.free();
    st = db.prepare('INSERT INTO passages VALUES (?,?,?,?,?,?,?,?,?)'); for (const c of X.chunks) st.run([c.id, c.doc, c.collection ?? null, c.n, c.start, c.end, c.tokens ?? null, chunkText_(c), f32Blob(c.vec)]); st.free();
    st = db.prepare('INSERT INTO encodeur VALUES (?,?)'); for (const [k, v] of Object.entries(X.meta.encoder || {})) st.run([k, String(v)]); st.free();
    st = db.prepare('INSERT INTO vecteurs_lab VALUES (?,?,?,?,?)'); for (const r of VL.rows) st.run([r.id, r.text, r.group, r.embedding.length, f32Blob(r.embedding)]); st.free();
    db.run('COMMIT');
  } catch (e) { db.run('ROLLBACK'); db.close(); sqlLog('Copie impossible · ' + e.message); return; }
  sqlSet(db, 'nexus-donnees.db');
  sqlLog('Copie NEXUS · ' + X.docs.length + ' document(s), ' + X.chunks.length + ' passage(s), ' + VL.rows.length + ' vecteur(s) de la vue Vecteurs · ' + fmt(performance.now() - t0, 0) + ' ms');
  if (!X.chunks.length && !VL.rows.length) sqlLog('Aucune donnée vectorielle dans NEXUS pour l\'instant : indexer des documents (vue Embedding), puis recommencer. Les tables sont créées vides.');
  $('sqText').value = X.chunks.length ? SQL_EX[1].sql : 'SELECT name, sql FROM sqlite_master WHERE type = \'table\';';
  sqlRun();
}

/* ---------- Exemples pédagogiques (sur les tables de « Données NEXUS ») ---------- */
const SQL_EX = [
  {t: 'Lister les tables', sql: 'SELECT name, type FROM sqlite_master WHERE type IN (\'table\', \'view\') ORDER BY name;', why: 'sqlite_master est le catalogue : SQLite y range la définition de chaque table.'},
  {t: 'Passages par document (JOIN + GROUP BY)', sql: 'SELECT d.nom, COUNT(p.id) AS passages, SUM(p.tokens) AS tokens\nFROM documents d LEFT JOIN passages p ON p.document = d.id\nGROUP BY d.id ORDER BY passages DESC;', why: 'JOIN relie chaque passage à son document ; GROUP BY regroupe, COUNT et SUM résument chaque groupe.'},
  {t: 'Un vecteur vu de près', sql: 'SELECT id, dims(vec) AS dimensions, length(vec) AS octets, vec_json(vec, 8) AS debut\nFROM passages LIMIT 5;', why: 'Un vecteur est stocké en BLOB : 4 octets par nombre (float32). dims() compte les nombres, vec_json() montre les premiers.'},
  {t: 'Voisins d\'un passage (cosinus)', sql: 'SELECT b.id, round(cosine(a.vec, b.vec), 4) AS cosinus, substr(b.texte, 1, 80) AS texte\nFROM passages a, passages b\nWHERE a.id = (SELECT id FROM passages LIMIT 1) AND b.id <> a.id\nORDER BY cosinus DESC LIMIT 5;', why: 'La recherche vectorielle en une requête : calculer le cosinus avec chaque ligne, trier, garder les premiers. Force brute, comme NEXUS.'},
  {t: 'Question vectorisée → passages (RAG en SQL)', sql: 'SELECT round(cosine(q.vec, p.vec), 4) AS cosinus, substr(p.texte, 1, 100) AS texte\nFROM requete q, passages p\nORDER BY cosinus DESC LIMIT 5;', why: 'Exige « ⌕ Vectoriser une question » : la question encodée est rangée dans la table requete. C\'est l\'étape de recherche du RAG.'},
  {t: 'Plan d\'une requête indexée', sql: 'EXPLAIN QUERY PLAN SELECT * FROM passages WHERE document = (SELECT id FROM documents LIMIT 1);', why: 'SEARCH … USING INDEX : SQLite saute aux bonnes lignes. Un ORDER BY cosine(…) n\'a pas d\'index : il lit toutes les lignes (SCAN).'},
  {t: 'Écriture refusée en lecture seule', sql: 'DELETE FROM passages;', why: 'Avec « lecture seule » cochée, SQLite refuse (attempt to write a readonly database). Décocher pour écrire dans la copie.'},
];

/* ---------- Exécution ---------- */
function sqlShow(r, isQuery = false) {
  SQ.last = r; const box = $('sqResults'); if (!box) return; box.replaceChildren(); let total = 0;
  r.forEach((x, i) => {
    total += x.values.length;
    const h = document.createElement('div'); h.className = 'mini'; h.textContent = 'Résultat ' + (i + 1) + ' · ' + x.values.length + ' ligne(s)' + (x.values.length > 500 ? ' · 500 premières affichées' : ''); box.append(h);
    const tb = document.createElement('table'); tb.className = 'xt sqt'; const hr = tb.createTHead().insertRow();
    for (const c of x.columns) { const th = document.createElement('th'); th.textContent = c; hr.append(th); }
    const body = tb.createTBody();
    for (const v of x.values.slice(0, 500)) { const tr = body.insertRow(); for (const c of v) { const td = tr.insertCell(); if (c === null) { td.textContent = 'NULL'; td.className = 'sqnull'; } else if (c instanceof Uint8Array) { td.textContent = 'BLOB · ' + c.length + ' o' + (c.length % 4 ? '' : ' · ' + c.length / 4 + ' float32'); td.className = 'sqnull'; } else td.textContent = String(c); } }
    box.append(tb);
  });
  $('sqSummary').textContent = r.length ? total + ' ligne(s)' : !SQ.db ? '—' : isQuery ? '0 ligne : aucune ligne ne correspond (ou table vide)' : 'instruction exécutée';
  if (!r.length && isQuery && SQ.db) box.innerHTML = '<p class="mini">0 ligne.</p>';
  $('sqCsv').disabled = !r.length;
}
function sqlRun(prefix = '') {
  if (!SQ.db) return;
  const q = prefix + $('sqText').value; if (!q.trim()) return;
  const ro = $('sqRo').checked; SQ.n++; SQ.m.in = vlBytes(q); let t = performance.now();
  try {
    SQ.db.run('PRAGMA query_only = ' + (ro ? 'ON' : 'OFF'));
    if (ro && /^\s*(pragma|attach|detach|vacuum)\b/im.test(q)) throw Error('commande d\'administration : décocher « lecture seule » pour la lancer');
    t = performance.now(); const r = SQ.db.exec(q); SQ.m.ms = performance.now() - t;
    SQ.m.out = vlBytes(JSON.stringify(r, (k, v) => v instanceof Uint8Array ? '[BLOB ' + v.length + ']' : v));
    sqlShow(r, /^\s*(select|with|explain|values|pragma)\b/i.test(q)); sqlLog('OK · ' + fmt(SQ.m.ms, 2) + ' ms · ' + q.replace(/\s+/g, ' ').slice(0, 140));
  } catch (e) {
    SQ.m.ms = performance.now() - t; SQ.m.out = null; sqlShow([]);
    const hint = /readonly/i.test(e.message) ? ' (lecture seule : écriture refusée par SQLite)' : /no such table: requete/i.test(e.message) ? ' (cliquer d\'abord « ⌕ Vectoriser une question »)' : '';
    $('sqSummary').textContent = 'Erreur : ' + e.message + hint; sqlLog('ERREUR · ' + e.message + hint);
  }
  renderSqlLab();
}
async function sqlVecQuestion() {
  if (!SQ.db) return;
  const q = $('sqVecText').value; if (!q.trim()) { sqlLog('Écrire une question à vectoriser'); return; }
  if (!E.loaded || E.phase !== 'ready') { sqlLog('Vectorisation impossible : aucun encodeur prêt (vue Embedding → Charger)'); return; }
  const sig = encSig(), base = X.meta.encoder;
  if (base && !sameSig(base, sig)) sqlLog('Attention : l\'index a été produit par ' + base.name + ', l\'encodeur chargé est ' + sig.name + ' : cosinus sans signification');
  try {
    SQ.busy = true; renderSqlLab();
    const t0 = performance.now(), [r] = await vlEmbed([q.trim()], 'query'), ms = performance.now() - t0;
    SQ.db.run('PRAGMA query_only = OFF');
    SQ.db.run('CREATE TABLE IF NOT EXISTS requete(id INTEGER PRIMARY KEY, texte TEXT, encodeur TEXT, vec BLOB)');
    SQ.db.run('DELETE FROM requete'); SQ.db.run('INSERT INTO requete(texte, encodeur, vec) VALUES (?,?,?)', [q.trim(), sig.name, f32Blob(r.vec)]);
    sqlLog('Question vectorisée : ' + r.vec.length + ' nombres en ' + fmt(ms, 0) + ' ms (rôle « requête »' + (sig.prefixQuery ? ', préfixe « ' + sig.prefixQuery + ' »' : '') + ') · rangée dans la table requete');
    $('sqText').value = SQL_EX[4].sql; $('sqEx').value = '4'; sqlExplain(4);
  } catch (e) { sqlLog('Vectorisation impossible · ' + e.message); }
  finally { SQ.busy = false; renderSqlLab(); }
  sqlRun();
}
function sqlExplain(i) { const x = SQL_EX[i]; $('sqExNote').textContent = x ? x.why : '—'; }
function sqlDownload(data, name, type) { const u = URL.createObjectURL(new Blob([data], {type})), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
function sqlIdb(mode, fn) {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('nexus-sql-lab', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('db'); r.onerror = () => ko(r.error);
    r.onsuccess = () => { const d = r.result, tx = d.transaction('db', mode), q = fn(tx.objectStore('db')); tx.oncomplete = () => { d.close(); ok(q.result); }; tx.onerror = tx.onabort = () => { d.close(); ko(tx.error || Error('transaction annulée')); }; };
  });
}

/* ---------- Rendu ---------- */
function renderSqlLab() {
  if (S.view !== 'sql' || !$('viewSql')) return;
  const s = DTS.sql, st = s.state, on = st === 'active', busy = st === 'download' || st === 'verify';
  $('sqEngMeta').innerHTML = on ? 'actif · sql.js 1.17.0 ' + T.obs : TOOL_STATE[st];
  $('sqEngInfo').textContent = on ? 'Moteur SQLite actif, exécuté dans cette page (WebAssembly).' + (SQ.db ? '' : ' Créer une base : « Données NEXUS » pour explorer l\'index réel.')
    : st === 'verified' ? 'Fichier vérifié (taille et SHA-256) : cliquer « Activer ».'
    : busy ? (st === 'download' ? 'Téléchargement : ' + bytes(s.got) + ' / ' + bytes(toolBytes(DTOOLS.find(t => t.id === 'sql'))) : 'Vérification…')
    : (s.err ? 'Erreur : ' + s.err + '. ' : '') + 'Moteur absent. Télécharger (981 Ko, sur votre clic) ou importer le fichier sql-wasm-inline.js de sql.js 1.17.0.';
  $('sqEngDl').hidden = on || st === 'verified'; $('sqEngDl').disabled = busy;
  $('sqEngImp').hidden = on; $('sqEngImp').disabled = busy;
  $('sqEngOn').hidden = st !== 'verified';
  document.querySelectorAll('[data-sqdb]').forEach(b => b.disabled = !on || SQ.busy || (!SQ.db && !['sqNexus', 'sqNew', 'sqOpen', 'sqRestore'].includes(b.id)));
  $('sqVecText').disabled = $('sqVecQ').disabled = !on || !SQ.db || SQ.busy || !E.loaded || E.phase !== 'ready';
  $('sqVecQ').title = E.loaded ? 'Encode une question avec ' + (E.info?.name || 'l\'encodeur') + ' et la range dans la table requete' : 'Charger d\'abord un encodeur (vue Embedding)';
  $('sqDbName').textContent = SQ.db ? SQ.name : 'aucune base';
  // tables
  const tb = $('sqTables'); tb.replaceChildren(); let size = null;
  if (SQ.db) {
    try {
      const r = SQ.db.exec("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name");
      for (const [n, t] of r[0]?.values || []) {
        let c = ''; try { c = ' · ' + SQ.db.exec('SELECT COUNT(*) FROM ' + sqlIdent(n))[0].values[0][0]; } catch {}
        const b = document.createElement('button'); b.type = 'button'; b.className = 'vlitem' + (n === SQ.sel ? ' on' : ''); b.textContent = (t === 'view' ? '◇ ' : '▦ ') + n + c;
        b.onclick = () => { SQ.sel = n; $('sqText').value = 'SELECT * FROM ' + sqlIdent(n) + ' LIMIT 100;'; sqlRun(); };
        tb.append(b);
      }
      size = SQ.db.exec('PRAGMA page_count')[0].values[0][0] * SQ.db.exec('PRAGMA page_size')[0].values[0][0];
      $('sqStruct').textContent = SQ.sel ? SQ.sel + '\n' + (SQ.db.exec('PRAGMA table_info(' + sqlIdent(SQ.sel) + ')')[0]?.values || []).map(v => '  ' + v[1] + ' · ' + (v[2] || '—') + (v[5] ? ' · clé' : '')).join('\n') : '';
    } catch (e) { sqlLog('Lecture du catalogue impossible · ' + e.message); }
  } else $('sqStruct').textContent = '';
  $('sqMetrics').innerHTML = [['Taille de la base', bytes(size), T.obs], ['Requête', bytes(SQ.m.in), T.obs], ['Résultat (JSON)', bytes(SQ.m.out), T.obs], ['Durée SQL', SQ.m.ms == null ? '—' : fmt(SQ.m.ms, 2) + ' ms', T.obs], ['Requêtes', SQ.n, T.obs]]
    .map(([a, b, t]) => '<div class="metric"><span>' + esc(a) + ' ' + t + '</span><strong>' + esc(String(b)) + '</strong></div>').join('');
  $('sqLog').textContent = SQ.log.join('\n');
}

/* ---------- Liaisons ---------- */
(() => {
  if (!$('viewSql')) return;
  $('sqEx').innerHTML = '<option value="">Exemples…</option>' + SQL_EX.map((x, i) => '<option value="' + i + '">' + esc(x.t) + '</option>').join('');
  $('sqEx').onchange = e => { const x = SQL_EX[e.target.value]; if (!x) return; $('sqText').value = x.sql; sqlExplain(+e.target.value); };
  $('sqEngDl').onclick = () => toolDownload('sql');
  $('sqEngImp').onclick = () => $('toolInput').click();
  $('sqEngOn').onclick = async () => { await toolActivate('sql'); if (toolActive('sql')) sqlLog('Moteur SQLite actif (sql.js 1.17.0, fichier local vérifié)'); renderSqlLab(); };
  $('sqNexus').onclick = sqlFromNexus; $('sqNew').onclick = sqlNew;
  $('sqOpen').onclick = () => $('sqFile').click();
  $('sqFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; const L = sqlEngine(); if (!f || !L) return;
    try { if (SQ.db && !confirm('Remplacer la base active ?')) return; const d = new L.Database(new Uint8Array(await f.arrayBuffer())); try { d.exec('SELECT name FROM sqlite_master'); } catch (x) { d.close(); throw Error('fichier non SQLite (' + x.message + ')'); } sqlSet(d, f.name); }
    catch (x) { sqlLog('Ouverture refusée · ' + x.message); }
  };
  $('sqSave').onclick = () => { if (!SQ.db) return; const d = SQ.db.export(); sqlAddFunctions(SQ.db); sqlDownload(d, SQ.name || 'nexus.db', 'application/x-sqlite3'); sqlLog('Export .db · ' + bytes(d.length)); };
  $('sqPersist').onclick = async () => { if (!SQ.db) return; try { const d = SQ.db.export(); sqlAddFunctions(SQ.db); await sqlIdb('readwrite', s => s.put({name: SQ.name, data: d, saved: Date.now()}, 'active')); sqlLog('Sauvegardé dans ce navigateur (IndexedDB « nexus-sql-lab ») · ' + bytes(d.length)); } catch (e) { sqlLog('Sauvegarde impossible · ' + (e.message || e)); } };
  $('sqRestore').onclick = async () => { const L = sqlEngine(); if (!L) return; try { const r = await sqlIdb('readonly', s => s.get('active')); if (!r) throw Error('aucune sauvegarde'); if (SQ.db && !confirm('Remplacer la base active ?')) return; sqlSet(new L.Database(r.data), r.name); } catch (e) { sqlLog('Restauration impossible · ' + (e.message || e)); } };
  $('sqCheck').onclick = () => { if (!SQ.db) return; try { sqlShow(SQ.db.exec('PRAGMA integrity_check')); sqlLog('Contrôle d\'intégrité exécuté'); } catch (e) { sqlLog('ERREUR · ' + e.message); } };
  $('sqSchema').onclick = () => { $('sqText').value = 'SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL;'; sqlRun(); };
  $('sqRun').onclick = () => sqlRun(); $('sqPlan').onclick = () => sqlRun('EXPLAIN QUERY PLAN ');
  $('sqClearTxt').onclick = () => { $('sqText').value = ''; $('sqText').focus(); };
  $('sqText').onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); sqlRun(); } };
  $('sqVecQ').onclick = sqlVecQuestion;
  $('sqCsv').onclick = () => {
    const cell = x => '"' + (x instanceof Uint8Array ? 'BLOB ' + x.length + ' o' : String(x ?? '')).replaceAll('"', '""') + '"';
    SQ.last.forEach((r, i) => sqlDownload('﻿' + [r.columns, ...r.values].map(v => v.map(cell).join(';')).join('\r\n'), 'resultats' + (SQ.last.length > 1 ? '-' + (i + 1) : '') + '.csv', 'text/csv;charset=utf-8'));
  };
})();

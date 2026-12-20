/* =====================================================================
   NEXUS 4.34 — VUE VECTEURS (Vector Lab)
   Explorer une base vectorielle : vecteurs réels de l'index NEXUS, textes encodés ici par l'encodeur NEXUS,
   import JSON ou démo synthétique (ILL). Projection ACP 2D/3D pour voir, recherche sur les vecteurs complets.
   - Un seul encodeur par base : la signature de l'encodeur (encSig) accompagne les vecteurs. Une requête « Sens »
     n'est comparée qu'à une base produite par le même encodeur (sameSig), sinon elle est refusée avec la raison.
   - Les vecteurs sont des copies : cette vue ne modifie jamais l'index du RAG.
   ===================================================================== */
const VL_MAX = {n: 5000, dim: 2048, total: 2000000};
const VL_COLORS = ['#39dcff', '#b477ff', '#42eab0', '#ff6fd8', '#9af6ff', '#c8e86b', '#ff9a6b', '#8fa8ff'];
const VL_HIT = '#ffb347';
const VL = {rows: [], coords: [], groups: [], sig: null, kind: '', source: '', sel: -1, nb: [], q: {active: false, hits: new Set(), epoch: 0, last: null},
  inB: 0, outB: 0, pcaMs: 0, searchMs: 0, variance: 0, yaw: .5, pitch: .3, zoom: 1, screen: [], busy: false, embedder: null, log: []};
const vlBytes = x => new TextEncoder().encode(typeof x === 'string' ? x : JSON.stringify(x)).length;
function vlLog(t) { VL.log.unshift(new Date().toLocaleTimeString('fr-BE') + ' · ' + t); if (VL.log.length > 120) VL.log.length = 120; log('Vecteurs · ' + t); const el = $('vlLog'); if (el) el.textContent = VL.log.join('\n'); }
function vlHint(t, cls = '') { const el = $('vlQStatus'); if (!el) return; el.textContent = t; el.className = 'mini ' + cls; }

/* ---------- Validation des lignes importées ---------- */
function vlNormalize(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error('tableau de vecteurs attendu');
  if (rows.length > VL_MAX.n) throw Error(rows.length + ' vecteurs : la limite est ' + VL_MAX.n);
  const d = rows[0]?.embedding?.length;
  if (!Number.isInteger(d) || d < 1 || d > VL_MAX.dim) throw Error('dimension ' + d + ' : de 1 à ' + VL_MAX.dim + ' attendue');
  if (rows.length * d > VL_MAX.total) throw Error(rows.length + ' × ' + d + ' nombres : la limite est ' + VL_MAX.total);
  return rows.map((r, i) => {
    const e = r?.embedding;
    if (!(Array.isArray(e) || ArrayBuffer.isView(e)) || e.length !== d) throw Error('ligne ' + (i + 1) + ' : ' + (e?.length ?? 0) + ' composantes, ' + d + ' attendues');
    for (const x of e) if (typeof x !== 'number' || !Number.isFinite(x) || Math.abs(x) > 3.4e38) throw Error('ligne ' + (i + 1) + ' : valeur non numérique ou infinie');
    return {id: String(r.id ?? i + 1), text: String(r.text ?? r.id ?? i + 1), group: String(r.group ?? 'Sans groupe'), embedding: Float32Array.from(e)};
  });
}

/* ---------- ACP : centrage puis itération de puissance (3 axes, 25 itérations), sur les vecteurs complets ---------- */
function vlPca(rows) {
  const n = rows.length; if (!n) return {coords: [], variance: 0};
  const d = rows[0].embedding.length, mean = new Float64Array(d), Xc = rows.map(r => Float64Array.from(r.embedding));
  for (const x of Xc) for (let j = 0; j < d; j++) mean[j] += x[j] / n;
  let total = 0; for (const x of Xc) for (let j = 0; j < d; j++) { x[j] -= mean[j]; total += x[j] * x[j]; }
  const basis = [], out = Array.from({length: n}, () => [0, 0, 0]); let captured = 0, captured2 = 0;
  const orth = a => {
    for (const b of basis) { let s = 0; for (let j = 0; j < d; j++) s += a[j] * b[j]; for (let j = 0; j < d; j++) a[j] -= s * b[j]; }
    let nn = 0; for (let j = 0; j < d; j++) nn += a[j] * a[j]; nn = Math.sqrt(nn); if (nn < 1e-14) return false;
    for (let j = 0; j < d; j++) a[j] /= nn; return true;
  };
  for (let k = 0; k < Math.min(3, d, n - 1); k++) {
    let v = Float64Array.from({length: d}, (_, j) => Math.sin((j + 1) * (k + 1) * 1.739) + Math.cos((j + 1) * .517));
    if (!orth(v)) break;
    for (let it = 0; it < 25; it++) {
      const w = new Float64Array(d);
      for (const x of Xc) { let s = 0; for (let j = 0; j < d; j++) s += x[j] * v[j]; for (let j = 0; j < d; j++) w[j] += x[j] * s; }
      if (!orth(w)) break; v = w;
    }
    basis.push(v);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < d; j++) s += Xc[i][j] * v[j]; out[i][k] = s; captured += s * s; }
    if (k < 2) captured2 = captured;
  }
  let scale = 0; for (const p of out) scale = Math.max(scale, Math.hypot(...p));
  // Réutiliser le repère du cours. La question ne déplace aucun passage.
  const project = q => {
    if (!total || !scale || q.length !== d) return null;
    const point = [0,0,0];
    basis.forEach((axis,k) => {
      for (let j = 0; j < d; j++) point[k] += (q[j]-mean[j])*axis[j]/scale;
    });
    return point;
  };
  return {coords: out.map(p => p.map(x => x / (scale || 1))), project,
    variance2: total ? Math.min(100, 100*captured2/total) : null,
    variance: total ? Math.min(100, 100*captured/total) : null};
}

/* ---------- Mesures : cosinus complet et distance euclidienne ---------- */
function vlScore(a, b, m) {
  let d = 0, aa = 0, bb = 0, e = 0;
  for (let j = 0; j < a.length; j++) { d += a[j] * b[j]; aa += a[j] * a[j]; bb += b[j] * b[j]; e += (a[j] - b[j]) ** 2; }
  return m === 'cos' ? (aa && bb ? Math.max(-1, Math.min(1, d / Math.sqrt(aa * bb))) : null) : Math.sqrt(e);
}
function vlRank(v, m) {
  if (!VL.rows.length) throw Error('base vide');
  const d = VL.rows[0].embedding.length;
  if (!(Array.isArray(v) || ArrayBuffer.isView(v)) || v.length !== d) throw Error('vecteur de ' + d + ' composantes attendu, ' + (v?.length ?? 0) + ' reçues');
  for (const x of v) if (typeof x !== 'number' || !Number.isFinite(x)) throw Error('composante non numérique ou infinie');
  if (m === 'cos' && !Array.prototype.some.call(v, x => x !== 0)) throw Error('le cosinus est indéfini pour un vecteur nul');
  return VL.rows.map((r, i) => ({i, s: vlScore(v, r.embedding, m)})).filter(r => r.s !== null).sort((a, b) => m === 'cos' ? b.s - a.s : a.s - b.s);
}
const vlFold = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function vlTextRank(q) {
  const terms = [...new Set(vlFold(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean))];
  if (!terms.length) throw Error('saisir au moins un mot');
  return VL.rows.map((r, i) => { const t = vlFold(r.text + ' ' + r.group + ' ' + r.id); return {i, s: terms.filter(w => t.includes(w)).length / terms.length}; }).filter(r => r.s > 0).sort((a, b) => b.s - a.s || a.i - b.i);
}

/* ---------- Remplacement de la base de la vue ---------- */
function vlSet(rows, {source, kind, sig = null, inB = 0, terms = null}) {
  const valid = rows.length ? vlNormalize(rows) : [];
  if (terms && (!Array.isArray(terms) || terms.length !== valid[0]?.embedding.length || terms.some(w => typeof w !== 'string'))) throw Error('Vocabulaire de dimensions incompatibles.');
  const t = performance.now(), p = vlPca(valid);
  vlQueryClear();
  Object.assign(VL, {rows: valid, coords: p.coords, variance: p.variance, variance2: p.variance2, project: p.project, pcaMs: performance.now() - t, source, kind: valid.length ? kind : '', sig: valid.length ? sig : null,
    terms, inB, outB: 0, searchMs: 0, sel: -1, nb: [], groups: [...new Set(valid.map(r => r.group))]});
  if (valid.length) vlLog(valid.length + ' vecteurs de ' + valid[0].embedding.length + ' dimensions · ' + source + ' · ACP ' + fmt(VL.pcaMs, 1) + ' ms');
  renderVecLab();
}
function vlFromIndex() {
  if (!X.chunks.length) { vlHint('L\'index NEXUS est vide : vue Embedding → indexer des documents, puis revenir.', 'warn'); return; }
  const by = $('vlGroupBy').value, pool = X.chunks.slice(0, VL_MAX.n);
  const rows = pool.map(c => { const d = docOf(c.doc); return {id: c.id, text: chunkText_(c) || c.id, group: by === 'col' ? (colById(c.collection)?.name || c.collection) : (d?.name || c.doc), embedding: c.vec}; });
  vlSet(rows, {source: 'Index NEXUS · ' + X.docs.length + ' document(s), ' + pool.length + (X.chunks.length > pool.length ? ' / ' + X.chunks.length : '') + ' passage(s)', kind: 'nexus', sig: X.meta.encoder ? {...X.meta.encoder} : null, inB: pool.length * (pool[0].vec.length * 4)});
  if (X.chunks.length > pool.length) vlLog('Index tronqué à ' + VL_MAX.n + ' passages (limite de la vue)');
}
function vlDemo() {
  let seed = 12345; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const themes = [['Électricité', 'Tension', 'Courant', 'Résistance', 'Transformateur', 'Triphasé', 'Puissance'], ['Informatique', 'SQL', 'JavaScript', 'Linux', 'Serveur', 'Réseau', 'Mémoire'],
    ['IA', 'Embedding', 'Token', 'Transformer', 'RAG', 'Inférence', 'Modèle'], ['Mécanique', 'Couple', 'Moteur', 'Vitesse', 'Engrenage', 'Force', 'Transmission']];
  const rows = [];
  themes.forEach((g, k) => { const c = Array.from({length: 48}, () => rnd() * 2 - 1); for (let i = 0; i < 36; i++) rows.push({id: k + '-' + i, text: g[1 + i % 6] + ' · document ' + (i + 1), group: g[0], embedding: c.map(x => x + (rnd() - .5) * .8)}); });
  vlSet(rows, {source: 'Démo synthétique · 4 groupes tirés au hasard autour de 4 centres (aucun encodeur)', kind: 'demo', inB: vlBytes(rows)});
}

/* ---------- Encodeur : celui de NEXUS (vue Embedding), ou une fonction fournie par l'API ---------- */
function vlEncBlocker(forQuery) {
  if (forQuery && VL.kind === 'lexical') return 'ces vecteurs TF-IDF utilisent un vocabulaire local. Recherchez des mots ou retournez dans Mes documents.';
  if (VL.embedder && forQuery) return null;
  if (!E.loaded || !E.info) return 'aucun encodeur chargé (vue Embedding → Charger)';
  if (E.phase !== 'ready') return 'encodeur occupé';
  if (forQuery && VL.kind === 'demo') return 'la démo est synthétique : aucun encodeur n\'a produit ces vecteurs, une question ne peut pas leur être comparée. Utiliser l\'index NEXUS ou encoder des textes.';
  const sig = encSig();
  if (VL.rows.length && VL.sig && !sameSig(VL.sig, sig)) return 'base produite par ' + VL.sig.name + ' (' + (VL.sig.sha || '').slice(0, 8) + '…), encodeur chargé : ' + sig.name + ' (' + (sig.sha || '').slice(0, 8) + '…). Les vecteurs de deux encodeurs ne sont pas comparables.';
  if (VL.rows.length && VL.rows[0].embedding.length !== sig.dim) return 'dimension de la base ' + VL.rows[0].embedding.length + ', encodeur ' + sig.dim;
  return null;
}
async function vlEmbed(texts, role) {
  encSetPhase('busy', 'ENCODAGE'); VL.busy = true; renderAll();
  try { return await encEmbed(texts, {role}); }
  finally { VL.busy = false; if (E.loaded) encSetPhase('ready', 'PRÊT'); renderAll(); }
}
async function vlEncodeAdd() {
  const texts = $('vlEncTexts').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 200);
  const note = $('vlEncNote');
  if (!texts.length) { note.textContent = 'Aucun texte : écrire au moins une ligne.'; return; }
  if (VL.rows.length && VL.kind !== 'enc' && VL.kind !== 'nexus') { note.textContent = 'La base actuelle (' + VL.source + ') ne vient pas d\'un encodeur : vider d\'abord la vue.'; return; }
  const why = vlEncBlocker(false); if (why) { note.textContent = 'Encodage impossible : ' + why; return; }
  const t0 = performance.now();
  try {
    const out = await vlEmbed(texts, 'passage'), ms = performance.now() - t0, g = $('vlEncGroup').value.trim() || 'Mes textes', sig = encSig();
    const base = VL.rows.map(r => ({id: r.id, text: r.text, group: r.group, embedding: r.embedding}));
    const add = out.map((r, i) => ({id: 'enc-' + Date.now().toString(36) + '-' + i, text: texts[i], group: g, embedding: r.vec}));
    vlSet(base.concat(add), {source: (VL.rows.length ? VL.source + ' + ' : '') + texts.length + ' texte(s) encodé(s) ici', kind: VL.kind || 'enc', sig, inB: VL.inB + vlBytes(texts)});
    note.textContent = texts.length + ' vecteur(s) de ' + out[0].dim + ' dimensions en ' + fmt(ms, 0) + ' ms · rôle « passage »' + (sig.prefixPassage ? ' (préfixe « ' + sig.prefixPassage + ' »)' : ' (sans préfixe)') + ' · ' + sig.name;
  } catch (e) { note.textContent = 'Encodage impossible : ' + e.message; }
}

/* ---------- Recherche ---------- */
function vlQueryClear() {
  VL.q.epoch++; VL.q.active = false; VL.q.hits.clear(); VL.q.last = null;
  if ($('vlQRes')) $('vlQRes').replaceChildren();
}
function vlModeHelp() {
  const m = $('vlQMode').value;
  $('vlQVec').hidden = m !== 'vector'; $('vlQText').hidden = m === 'vector';
  const why = m === 'semantic' ? vlEncBlocker(true) : null;
  vlHint(m === 'text' ? 'Mots : cherche les mots de la requête dans le texte, le groupe et l\'identifiant. Aucun modèle : « tension » ne trouve pas « voltage ».'
    : m === 'vector' ? 'Vecteur : coller un tableau JSON produit par le même encodeur que la base (même dimension).'
    : VL.embedder ? 'Sens : encodeur fourni par l\'API de la page (NexusVectorLab.setEmbedder).'
    : why ? 'Sens indisponible : ' + why : 'Sens : la question est encodée par ' + E.info.name + ' (rôle « requête »), puis comparée à chaque vecteur de la base.', why && m === 'semantic' ? 'warn' : '');
}
async function vlQuery() {
  vlQueryClear();
  const ep = VL.q.epoch, m = $('vlQMode').value, metric = $('vlMetric').value, q = $('vlQText').value.trim(), input = m === 'vector' ? $('vlQVec').value : q;
  const k = Math.max(1, Math.min(100, Math.floor(Number($('vlTop').value) || 5)));
  try {
    if (!VL.rows.length) throw Error('base vide : charger l\'index NEXUS, encoder des textes ou importer un fichier');
    if (!input.trim()) throw Error('saisir une requête');
    const t0 = performance.now(); let ranked, qv = null, embMs = 0;
    if (m === 'text') ranked = vlTextRank(q);
    else if (m === 'vector') { let v; try { v = JSON.parse(input); } catch { throw Error('JSON invalide'); } qv = Float32Array.from(v); ranked = vlRank(v, metric); }
    else {
      const why = vlEncBlocker(true); if (why) throw Error(why);
      vlHint('Encodage de la question…');
      const te = performance.now();
      qv = VL.embedder ? await VL.embedder(q) : (await vlEmbed([q], 'query'))[0].vec;
      embMs = performance.now() - te;
      if (ep !== VL.q.epoch) return;
      ranked = vlRank(qv, metric);
    }
    if (ep !== VL.q.epoch) return;
    const total = ranked.length; ranked = ranked.slice(0, k);
    VL.searchMs = performance.now() - t0; VL.q.active = true; VL.q.hits = new Set(ranked.map(r => r.i)); VL.sel = -1; VL.nb = [];
    VL.q.last = {m, metric, q, qv, embMs, ranked, total};
    const out = ranked.map(r => ({id: VL.rows[r.i].id, text: VL.rows[r.i].text, group: VL.rows[r.i].group, score: r.s}));
    VL.inB = vlBytes(input); VL.outB = vlBytes(out);
    const how = m === 'text' ? 'correspondance de mots' : metric === 'cos' ? 'cosinus (1 = même direction)' : 'distance euclidienne (0 = identiques)';
    vlHint(ranked.length + ' / ' + total + ' résultats · ' + how + ' · ' + VL.rows.length + ' comparaisons par force brute' + (m === 'semantic' ? ' · encodage ' + fmt(embMs, 0) + ' ms' : '') + ' · total ' + fmt(VL.searchMs, 1) + ' ms');
    vlLog('Recherche ' + ({text: 'mots', vector: 'vecteur', semantic: 'sens'})[m] + ' · ' + ranked.length + ' résultat(s) · ' + fmt(VL.searchMs, 1) + ' ms');
  } catch (e) { if (ep === VL.q.epoch) vlHint('Erreur : ' + e.message, 'err'); }
  renderVecLab();
}
function vlNeighbors() {
  if (VL.sel < 0) return;
  if (!VL.rows[VL.sel].embedding.some(Boolean) && $('vlMetric').value === 'cos') { vlHint('Le cosinus est indéfini pour ce vecteur nul.', 'warn'); return; }
  if (VL.q.active) { vlQueryClear(); vlHint('Voisins du passage sélectionné. Relancez la recherche pour revoir les candidats.'); }
  const m = $('vlMetric').value, k = Math.max(1, Math.min(100, Math.floor(Number($('vlTop').value) || 5))), t = performance.now();
  VL.nb = vlRank(VL.rows[VL.sel].embedding, m).filter(x => x.i !== VL.sel).slice(0, k);
  VL.searchMs = performance.now() - t; VL.outB = vlBytes(VL.nb.map(n => ({id: VL.rows[n.i].id, score: n.s})));
  vlLog('Voisins de ' + VL.rows[VL.sel].id + ' · ' + (m === 'cos' ? 'cosinus' : 'euclidienne') + ' · ' + fmt(VL.searchMs, 2) + ' ms');
  renderVecLab();
}
function vlChoose(i) { VL.sel = i; VL.nb = []; renderVecLab(); }

/* ---------- Import, export, sauvegarde ---------- */
async function vlImportFile(f) {
  try {
    if (f.size > 100 * 1024 * 1024) throw Error('fichier de plus de 100 Mo');
    const raw = JSON.parse(await f.text());
    const rows = Array.isArray(raw) ? raw : raw?.vectors;
    const sig = !Array.isArray(raw) && raw?.encoder && typeof raw.encoder.sha === 'string' ? raw.encoder : null;
    if (VL.rows.length && !confirm('Remplacer les vecteurs affichés ?')) return;
    const terms = !sig && raw?.terms || null;
    vlSet(rows, {source: f.name + (sig ? ' · ' + sig.name : terms ? ' · TF-IDF' : ' · encodeur inconnu'), kind: sig ? 'enc' : terms ? 'lexical' : 'import', terms, sig, inB: f.size});
  } catch (e) { vlHint('Import refusé : ' + e.message, 'err'); vlLog('Import refusé · ' + e.message); }
}
function vlExportObj() { return {format: 'nexus-vector-lab', version: 1, nexus: VERSION, source: VL.source, encoder: VL.sig, terms: VL.kind === 'lexical' ? VL.terms : undefined, vectors: VL.rows.map(r => ({id: r.id, text: r.text, group: r.group, embedding: Array.from(r.embedding)}))}; }
function vlExport() {
  if (!VL.rows.length) return;
  const s = JSON.stringify(vlExportObj()), u = URL.createObjectURL(new Blob([s], {type: 'application/json'})), a = document.createElement('a');
  a.href = u; a.download = 'nexus-vecteurs.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  VL.outB = vlBytes(s); vlLog('Export · ' + bytes(VL.outB)); renderVecLab();
}
function vlIdb(write, value) {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('nexus-vector-lab', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('store');
    r.onerror = () => ko(r.error);
    r.onsuccess = () => { const d = r.result, tx = d.transaction('store', write ? 'readwrite' : 'readonly'), st = tx.objectStore('store'), q = write ? st.put(value, 'current') : st.get('current');
      tx.oncomplete = () => { d.close(); ok(q.result); }; tx.onerror = tx.onabort = () => { d.close(); ko(tx.error || Error('transaction annulée')); }; };
  });
}
async function vlSave() { if (!VL.rows.length) return; try { await vlIdb(true, {...vlExportObj(), kind: VL.kind, saved: Date.now()}); vlLog('Sauvegardé dans ce navigateur (IndexedDB « nexus-vector-lab »)'); } catch (e) { vlLog('Sauvegarde impossible · ' + (e.message || e)); } }
async function vlRestore() {
  try {
    const v = await vlIdb(false); if (!v) throw Error('aucune sauvegarde');
    if (VL.rows.length && !confirm('Remplacer les vecteurs affichés par la sauvegarde ?')) return;
    vlSet(v.vectors, {source: v.source + ' · restauré', kind: v.kind || 'import', sig: v.encoder || null, terms: v.terms, inB: 0});
  } catch (e) { vlHint('Restauration impossible : ' + (e.message || e), 'err'); }
}

/* ---------- Rendu ---------- */
const vlColor = r => VL_COLORS[VL.groups.indexOf(r.group) % VL_COLORS.length] || VL_COLORS[0];
function vlMetrics() {
  const d = VL.rows[0]?.embedding.length || 0;
  return [['Vecteurs', VL.rows.length, T.obs], ['Dimensions', d, T.obs], ['Float32 (théorique)', bytes(VL.rows.length * d * 4), T.est], ['Entrée', bytes(VL.inB), T.obs], ['Sortie', bytes(VL.outB), T.obs], ['ACP', fmt(VL.pcaMs, 1) + ' ms', T.obs], ['Recherche', fmt(VL.searchMs, 2) + ' ms', T.obs]]
    .map(([a, b, t]) => '<div class="metric"><span>' + esc(a) + ' ' + t + '</span><strong>' + esc(String(b)) + '</strong></div>').join('');
}
function renderVecLab() {
  if (S.view !== 'vectors' || !$('viewVec')) return;
  const d = VL.rows[0]?.embedding.length || 0, encOk = !!E.loaded && E.phase === 'ready';
  $('vlMeta').innerHTML = VL.rows.length ? VL.rows.length + ' × ' + d + ' · ' + (VL.kind === 'demo' ? 'synthétique ' + T.ill : 'réel ' + T.obs) : 'vide';
  $('vlSig').innerHTML = !VL.rows.length ? 'Aucun vecteur. Commencer par « Index NEXUS » (vecteurs réels) ou « Démo synthétique ».'
    : '<b>Source :</b> ' + esc(VL.source) + '<br><b>Encodeur :</b> ' + (VL.sig ? esc(VL.sig.name) + ' · ' + esc(VL.sig.weight || '') + ' · ' + VL.sig.dim + ' dim · SHA-256 ' + esc((VL.sig.sha || '').slice(0, 12)) + '…' : VL.kind === 'lexical' ? 'aucun · vocabulaire TF-IDF du document' : VL.kind === 'demo' ? 'aucun (vecteurs tirés au hasard)' : 'inconnu (fichier sans signature)');
  $('vlFromIdx').disabled = VL.busy || !X.chunks.length; $('vlFromIdx').title = X.chunks.length ? 'Copier ' + X.chunks.length + ' passage(s) de l\'index NEXUS' : 'Index NEXUS vide (vue Embedding)';
  $('vlEncRun').disabled = VL.busy || !encOk;
  if (!encOk && $('vlEncNote').textContent === '—') $('vlEncNote').textContent = 'Charger d\'abord un encodeur (vue Embedding → Charger).';
  ['vlExport', 'vlSave', 'vlClear', 'vlToSql'].forEach(id => $(id).disabled = VL.busy || !VL.rows.length);
  $('vlQRun').disabled = VL.busy;
  $('vlQMeta').textContent = VL.q.last ? VL.q.hits.size + ' résultat(s)' : '—';
  vlModeHelpIfIdle();
  // métriques
  $('vlMetricsRow').innerHTML = vlMetrics();
  // résultats de la recherche
  const box = $('vlQRes'); box.replaceChildren();
  if (VL.q.last) {
    const L = VL.q.last;
    if (L.qv) { const info = document.createElement('div'); info.className = 'mini'; info.innerHTML = 'Vecteur de la requête : ' + L.qv.length + ' nombres (48 premiers ci-dessous ; ambre positif, cyan négatif)<div class="vbars vlqbars">' + vecBars(L.qv, 48) + '</div>'; box.append(info); }
    L.ranked.forEach((r, j) => {
      const b = document.createElement('button'), row = VL.rows[r.i]; b.type = 'button'; b.className = 'vlhit';
      const sc = L.m === 'text' ? Math.round(r.s * 100) + ' % des mots' : (L.metric === 'cos' ? r.s.toFixed(4) : r.s.toFixed(3));
      b.innerHTML = '<span>' + (j + 1) + '. ' + esc(row.text.slice(0, 160)) + ' <small>· ' + esc(row.group) + '</small></span><span class="vlsc">' + sc + '</span>';
      b.onclick = () => vlChoose(r.i); box.append(b);
    });
    if (!L.ranked.length) box.innerHTML = '<p class="mini">Aucun résultat.</p>';
  }
  // liste
  const f = vlFold($('vlFilter').value), list = $('vlList'); list.replaceChildren(); let shown = 0;
  VL.rows.forEach((r, i) => {
    if (f && !vlFold(r.text + ' ' + r.group).includes(f)) return; if (shown++ >= 400) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'vlitem' + (i === VL.sel ? ' on' : '') + (VL.q.hits.has(i) ? ' hit' : '');
    b.style.borderLeftColor = vlColor(r); b.textContent = r.text.slice(0, 120); b.title = r.group + ' · ' + r.id; b.onclick = () => vlChoose(i); list.append(b);
  });
  $('vlListMeta').textContent = VL.rows.length ? Math.min(shown, 400) + (shown > 400 ? ' / ' + shown : '') + ' affiché(s)' : '—';
  // légende
  $('vlLegend').innerHTML = VL.groups.slice(0, 24).map(g => '<span><i style="background:' + VL_COLORS[VL.groups.indexOf(g) % VL_COLORS.length] + '"></i>' + esc(g) + ' · ' + VL.rows.filter(r => r.group === g).length + '</span>').join('') + (VL.groups.length > 24 ? '<span>+' + (VL.groups.length - 24) + ' groupes</span>' : '');
  // inspecteur
  const r = VL.rows[VL.sel];
  $('vlSel').textContent = r ? 'ID ' + r.id + ' · ' + r.group : 'Sélectionner un point ou une ligne.';
  $('vlDetail').textContent = r ? r.text : '';
  $('vlHeat').innerHTML = r ? vecBars(r.embedding, 64) : '';
  $('vlVecInfo').textContent = r ? Math.min(64, r.embedding.length) + ' premières composantes sur ' + r.embedding.length + ' · longueur (norme) ' + fmt(Math.hypot(...r.embedding), 4) + (VL.kind === 'nexus' || VL.kind === 'enc' ? ' · l\'encodeur NEXUS normalise ses vecteurs : norme ≈ 1, le cosinus égale alors le produit scalaire' : '') : '';
  $('vlNear').disabled = $('vlDel').disabled = !r;
  $('vlInsMeta').textContent = r ? (VL.nb.length ? VL.nb.length + ' voisin(s)' : '') : '—';
  const nb = $('vlNeighbors'); nb.replaceChildren();
  VL.nb.forEach(n => { const e = document.createElement('button'); e.type = 'button'; e.className = 'vlhit'; e.innerHTML = '<span>' + esc(VL.rows[n.i].text.slice(0, 120)) + '</span><span class="vlsc">' + n.s.toFixed(4) + '</span>'; e.onclick = () => vlChoose(n.i); nb.append(e); });
  $('vlLog').textContent = VL.log.join('\n');
  if (window.NXAteliers) renderCourseWeights();
  vlDraw();
}
let vlHelpMode = null;
function vlModeHelpIfIdle() { const key = $('vlQMode').value + '|' + !!E.loaded + '|' + E.phase + '|' + VL.kind + '|' + !!VL.embedder; if (!VL.q.last && key !== vlHelpMode) { vlHelpMode = key; vlModeHelp(); } }

/* ---------- Dessin (Canvas 2D, perspective simple) ---------- */
function vlDraw() {
  const cv = $('vlCanvas'); if (!cv || S.view !== 'vectors') return;
  const ctx = cv.getContext('2d'), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  $('vlZoom').value = Math.round(VL.zoom * 100);
  const dp = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(w * dp) || cv.height !== Math.round(h * dp)) { cv.width = Math.round(w * dp); cv.height = Math.round(h * dp); }
  ctx.setTransform(dp, 0, 0, dp, 0, 0); ctx.clearRect(0, 0, w, h);
  const s = Math.min(w, h) * .40 * VL.zoom, flat = $('vlDim').value === '2', qa = VL.q.active, only = $('vlOnlyHits').checked;
  const proj = ([x, y, z]) => {
    if (flat) return {x: w / 2 + x * s, y: h / 2 - y * s, z: 0};
    const a = x * Math.cos(VL.yaw) + z * Math.sin(VL.yaw), b = -x * Math.sin(VL.yaw) + z * Math.cos(VL.yaw), c = y * Math.cos(VL.pitch) - b * Math.sin(VL.pitch), e = y * Math.sin(VL.pitch) + b * Math.cos(VL.pitch), f = 3 / (3 + e);
    return {x: w / 2 + a * s * f, y: h / 2 - c * s * f, z: e};
  };
  const line = (a, b, c) => { a = proj(a); b = proj(b); ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
  for (let i = -1; i <= 1.01; i += .25) { if (flat) { line([i, -1, 0], [i, 1, 0], '#12293a'); line([-1, i, 0], [1, i, 0], '#12293a'); } else { line([i, -1, -1], [i, -1, 1], '#12293a'); line([-1, -1, i], [1, -1, i], '#12293a'); } }
  [[[1, 0, 0], 'PC1'], [[0, 1, 0], 'PC2'], [[0, 0, 1], 'PC3']].slice(0, flat ? 2 : 3).forEach(([p, t]) => { line([0, 0, 0], p, '#3d6478'); const a = proj(p); ctx.fillStyle = '#86a6b6'; ctx.font = '11px ui-monospace,monospace'; ctx.fillText(t, a.x + 5, a.y - 5); });
  VL.screen = VL.coords.map((p, i) => ({...proj(p), i}));
  const query = qa && VL.q.last?.qv && VL.project?.(VL.q.last.qv);
  if (query && Math.hypot(...query) < 2) {
    const p = proj(query);
    if ($('vlLinks').checked) {
      ctx.setLineDash([4,5]); ctx.strokeStyle = '#ffbd6688';
      for (const i of VL.q.hits) {
        const b = VL.screen[i];
        ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(b.x,b.y); ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(Math.PI/4);
    ctx.fillStyle = '#b694ff'; ctx.fillRect(-6,-6,12,12); ctx.restore();
    ctx.fillStyle = '#cfbaff'; ctx.font = '600 12px system-ui';
    ctx.fillText('Requête',p.x+12,p.y+16);
  }
  if ($('vlLinks').checked && VL.sel >= 0 && !qa) { const a = VL.screen[VL.sel]; ctx.strokeStyle = '#42eab088'; for (const n of VL.nb) { const b = VL.screen[n.i]; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); } }
  const order = [...VL.screen].sort((a, b) => (qa ? Number(VL.q.hits.has(a.i)) - Number(VL.q.hits.has(b.i)) : 0) || b.z - a.z);
  for (const p of order) {
    const qh = VL.q.hits.has(p.i); if (qa && only && !qh) continue;
    const nb = VL.nb.some(n => n.i === p.i), me = p.i === VL.sel, r = me ? 8 : qh ? 7 : nb ? 5 : 3.3;
    ctx.fillStyle = qh ? VL_HIT : vlColor(VL.rows[p.i]);
    ctx.globalAlpha = qa && !qh && !me ? .32 : VL.sel < 0 || nb || qh || me ? .95 : .45;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    if (nb || qh || me) { ctx.strokeStyle = me ? '#ffffff' : qh ? '#ffe1b0' : '#42eab0'; ctx.lineWidth = qh ? 2 : 1; ctx.stroke(); ctx.lineWidth = 1; }
    if ($('vlLabels').checked || me) {
      ctx.font = '11px system-ui'; ctx.fillStyle = '#e2f1ff';
      const label = VL.rows[p.i].text.slice(0,32);
      ctx.fillText(label, Math.max(5,Math.min(w-ctx.measureText(label).width-8,p.x+10)),p.y-9);
    }
  }
  const variance = flat ? VL.variance2 : VL.variance;
  const kept = variance == null ? 'aucune dispersion' : fmt(variance, 1) + ' % de la variance';
  const msg = VL.rows.length ? 'ACP · ' + (flat ? '2D' : '3D') + ' · ' + kept + (qa ? ' · ' + VL.q.hits.size + ' / ' + VL.rows.length + ' résultats' : '') : 'Aucun vecteur à projeter.';
  $('vlOver').textContent = msg;
  $('vlPlotMeta').textContent = VL.rows.length ? kept : '—';
}

/* ---------- Liaisons ---------- */
(() => {
  if (!$('viewVec')) return;
  const cv = $('vlCanvas'); let drag = null;
  cv.onpointerdown = e => { drag = {x: e.clientX, y: e.clientY, moved: false}; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 1) drag.moved = true; if ($('vlDim').value === '3') { VL.yaw += dx * .008; VL.pitch += dy * .008; } drag.x = e.clientX; drag.y = e.clientY; vlDraw(); };
  cv.onpointerup = e => {
    if (drag && !drag.moved) { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const p = VL.screen.filter(p => !VL.q.active || !$('vlOnlyHits').checked || VL.q.hits.has(p.i)).map(p => ({...p, d: Math.hypot(p.x - x, p.y - y)})).sort((a, b) => a.d - b.d)[0];
      if (p && p.d < 14) vlChoose(p.i); }
    drag = null;
  };
  cv.onpointercancel = () => drag = null;
  const zoom = v => { VL.zoom = Math.max(.3, Math.min(5, v)); vlDraw(); };
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(VL.zoom * Math.exp(-e.deltaY * .001)); }, {passive: false});
  $('vlZoom').oninput = e => zoom(Number(e.target.value) / 100); $('vlZoomIn').onclick = () => zoom(VL.zoom * 1.25); $('vlZoomOut').onclick = () => zoom(VL.zoom / 1.25);
  $('vlReset').onclick = () => { VL.yaw = .5; VL.pitch = .3; VL.zoom = 1; vlDraw(); };
  ['vlDim', 'vlOnlyHits', 'vlLinks', 'vlLabels'].forEach(id => $(id).onchange = vlDraw);
  if (window.ResizeObserver) new ResizeObserver(() => vlDraw()).observe(cv);
  $('vlFilter').oninput = renderVecLab;
  $('vlFromIdx').onclick = () => { if (!VL.rows.length || confirm('Remplacer les vecteurs affichés par l\'index NEXUS ?')) vlFromIndex(); };
  $('vlDemo').onclick = () => { if (!VL.rows.length || confirm('Remplacer les vecteurs affichés par la démo synthétique ?')) vlDemo(); };
  $('vlEncRun').onclick = vlEncodeAdd;
  $('vlImport').onclick = () => $('vlFile').click();
  $('vlFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await vlImportFile(f); };
  $('vlExport').onclick = vlExport; $('vlSave').onclick = vlSave; $('vlRestore').onclick = vlRestore;
  $('vlClear').onclick = () => { if (confirm('Vider la vue ? L\'index NEXUS et la sauvegarde ne sont pas touchés.')) { vlSet([], {source: '', kind: ''}); vlLog('Vue vidée'); } };
  $('vlToSql').onclick = () => { switchView('sql'); sqlFromNexus(); };
  $('vlQMode').onchange = () => { vlQueryClear(); vlHelpMode = null; renderVecLab(); };
  $('vlQRun').onclick = vlQuery; $('vlQText').onkeydown = e => { if (e.key === 'Enter') vlQuery(); };
  $('vlQClear').onclick = () => { $('vlQText').value = ''; $('vlQVec').value = ''; vlQueryClear(); vlHelpMode = null; renderVecLab(); };
  $('vlMetric').onchange = () => { if (VL.sel >= 0 && VL.nb.length) vlNeighbors(); };
  $('vlNear').onclick = vlNeighbors;
  $('vlDel').onclick = () => { if (VL.sel < 0) return; const keep = VL.rows.filter((_, i) => i !== VL.sel); vlSet(keep, {source: VL.source + ' · modifié', kind: VL.kind, sig: VL.sig, terms: VL.terms, inB: VL.inB}); };
})();

/* API de la page (compatible avec le prototype Vector Lab 0.4). */
window.NexusVectorLab = {
  setEmbedder: fn => { if (fn !== null && typeof fn !== 'function') throw Error('fonction attendue'); VL.embedder = fn; vlHelpMode = null; renderVecLab(); },
  searchVector: (v, m = 'cos', k = 5) => vlRank(v, m).slice(0, Math.max(1, Math.min(100, k))).map(r => ({id: VL.rows[r.i].id, text: VL.rows[r.i].text, score: r.s})),
  load: rows => vlSet(rows, {source: 'API JavaScript', kind: 'import', inB: vlBytes(rows)}),
  getVectors: () => VL.rows.map(r => ({id: r.id, text: r.text, group: r.group, embedding: Array.from(r.embedding)})),
  similarity: (a, b, m = 'cos') => vlScore(a, b, m),
};

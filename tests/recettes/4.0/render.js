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
  $('resMeta').textContent = X.cols.length + ' collection(s) · ' + sel.length + ' sélectionnée(s) · ' + used.length + ' outil(s) proposé(s)';
  $('resLeg').innerHTML = Object.keys(COLST).map(k => '<span class="rpill ' + k + '" title="' + esc(COLST_TIP[k]) + '">' + COLST[k] + '</span>').join('') + '<small>flux RAG et OUTILS : visibles pendant les traitements réels</small>';
  const tg = $('ragToggle'); if (tg) { tg.disabled = isBusy(); tg.textContent = (ragOn() ? '● ' : '○ ') + 'RAG'; }
  renderResFlow();
}
function renderResTools() {
  const box = $('resTools'); if (!box) return; const busy = isBusy();
  box.innerHTML = TOOLS.map(t => {
    const pol = toolCfg.policy[t.name], off = pol === 'off', on = !off && !!toolCfg.use?.[t.name], n = TL.log.filter(c => c.name === t.name && c.state === 'exécuté').length;
    const st = off ? 'désactivé dans Outils' : on ? (pol === 'ask' ? 'proposé · demande' : 'proposé · auto') : 'non proposé';
    return '<div class="rrow' + (on ? ' on' : '') + (off ? ' off' : '') + '"><label class="rck"><input type="checkbox" data-tuse="' + t.name + '"' + (on ? ' checked' : '') + (off || busy ? ' disabled' : '') + '><code>' + t.name + '</code></label>' +
      '<span class="rpill ' + (on ? 'ready' : off ? 'incomp' : 'avail') + '" title="' + n + ' appel(s) exécuté(s) dans cette session">' + st + (n ? ' · ' + n : '') + '</span><button type="button" class="ri" data-tinfo="' + t.name + '" title="Fonction, schéma, règle, historique">ⓘ</button></div>';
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
      node('q', 'rfQ', 'question', RF.qc + ' <span>car.</span>') + ar + node('enc', 'rfEnc', 'encodeur doc.', RF.embMs != null ? (RF.qT + ' tok' + ms(RF.embMs)) : '—') + ar +
      node('vec', 'rfVec', 'vecteur', RF.dim ? RF.dim + ' dim' : '—') + ar + node('cols', 'rfCols', 'collections actives', RF.cols ? RF.cols.map(n => '<code>' + esc(n) + '</code>').join(', ') : '—') + ar +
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
    '<h4>Règle d\'autorisation</h4><p>' + esc(POLICY[pol]) + ' · <span>limite :</span> ' + toolCfg.max + ' <span>appel(s) par question</span> · <span>à changer dans la vue Outils</span></p>' +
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
  $('dSrc').innerHTML = DOC_SRC.map(s => {
    const ok = docSrcOk(s), cls = s.na ? 'na' : ok ? '' : 'off';
    const sub = s.na ? 'non implémenté' : ok ? s.ext : 'outil ' + s.need.filter(t => !toolActive(t)).map(t => t === 'pdf' ? 'PDF' : 'OCR').join(' + ') + ' non chargé';
    const tip = s.na ? 'Prévu, non implémenté : convertir en texte ou en PDF' : ok ? (s.id === 'paste' ? 'Coller un texte' : s.id === 'example' ? 'Ajouter trois textes fictifs à la bibliothèque' : 'Choisir un ou plusieurs fichiers : ' + s.ext) + (s.id === 'scan' ? ' · les pages sans texte sont lues par OCR' : '') : 'Téléchargement → Outils documentaires';
    return '<button type="button" class="dtile ' + cls + '" data-dsrc="' + s.id + '"' + (s.na ? ' disabled' : '') + ' title="' + esc(tip) + '"><span class="di">' + esc(s.ic) + '</span><b>' + esc(s.name) + '</b><small>' + esc(sub) + '</small></button>';
  }).join('') + '<div class="dsleg"><span class="ok">▣ implémenté</span><span class="na">┅ prévu, non implémenté</span><span class="off">▢ outil à charger (Téléchargement)</span></div>';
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
  }).join('') : '<div class="dempty">Bibliothèque vide. Choisir une source à gauche.</div>';
  $('dList').querySelectorAll('[data-doc]').forEach(r => r.onclick = e => { if (e.target.closest('button')) return; DQ.sel = r.dataset.doc; renderDocs(); });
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
  if ($('dToEmb')) $('dToEmb').onclick = () => { if (EMB_DST === 'index') EMB_SEL.add(d.id); else embUseDoc(d.id); switchView('embed'); };
  const w = n('wait');
  $('dRun').textContent = '▶ Traiter' + (w ? ' (' + w + ')' : ''); $('dRun').disabled = DQ.busy || !w;
  $('dStop').disabled = !DQ.busy || DQ.stop; $('dClear').disabled = DQ.busy || X.busy || !DOCS.length;
  $('dHint').className = n('err') ? 'warn' : ''; $('dHint').textContent = DQ.stop && DQ.busy ? 'Arrêt après le document en cours' : n('err') ? n('err') + ' document(s) en erreur : voir la raison dans la liste' : DOCS.length ? '' : 'Choisir une source : le texte extrait apparaît ici, puis dans Embedding';
}

/* 4.0 : barre d'actions d'Embedding sous la zone qui défile (bureau), dans le flux (téléphone). Même mécanisme qu'Inférence (3.4) :
   la vue Embedding défile désormais, la barre ne recouvre donc jamais un cadre. Mêmes boutons, mêmes identifiants. */
(() => { const v = document.getElementById('viewEmb'), bar = v && v.querySelector(':scope>.bar'); if (!bar) return;
  const mq = matchMedia('(max-width:640px)');
  const put = () => { if (mq.matches) { if (bar.parentNode !== v) { v.appendChild(bar); bar.classList.remove('infbar'); } }
    else if (bar.previousElementSibling !== v) { v.after(bar); bar.classList.add('infbar'); } };
  put(); if (mq.addEventListener) mq.addEventListener('change', put); })();

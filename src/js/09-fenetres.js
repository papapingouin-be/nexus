/* =====================================================================
   FENÊTRES (inspecteurs, réglages, pédagogie)
   ===================================================================== */
function popup(title, html) { $('modalBody').className = ''; $('modalBody').innerHTML = '<h3>' + esc(title) + '</h3>' + html; if (!$('modal').open) $('modal').showModal(); }
/* 1.5 : guide pour le réglage expérimental de Chrome. Une page web ne peut pas changer ce réglage : on l'explique seulement. */
function gpuHelp() { popup('Activer le GPU (WebGPU) dans Chrome', '<ol><li>Ouvre <b>chrome://flags</b> dans Chrome (colle l’adresse dans la barre).</li>' + '<li>Cherche <b>« Unsafe WebGPU »</b>.</li><li>Mets le réglage sur <b>Enabled</b>.</li><li>Relance Chrome, rouvre cette page.</li><li>Choisis <b>GPU</b>, puis <b>Charger</b>.</li></ol>' + '<p class="mini"><b>Réglage expérimental.</b> Chrome le propose pour tester WebGPU. Le GPU utilisé est celui de Chrome sur ton appareil : rien n’est garanti pour la vitesse. Sur un ordinateur sans GPU, Chrome utilise un calcul logiciel (SwiftShader), qui n’est pas plus rapide que le CPU.</p>' + '<p class="mini">Si Chrome ne fournit aucun adaptateur, le message de repli donne la raison. Certains appareils sont bloqués par Chrome : voir chrome://gpu, section Dawn, « Blocklisted ».</p>'); }
/* 2.4 : matériel lu par le navigateur. Rien n'est estimé : chaque valeur indique sa source ; la VRAM et la RAM totale ne sont pas accessibles. */
async function openHardware() {
  const na = 'non accessible depuis le navigateur';
  const rows = [];
  const row = (k, v, src) => rows.push('<tr><td>' + esc(k) + '</td><td>' + esc(v) + '</td><td>' + esc(src) + '</td></tr>');
  row('Cœurs logiques', navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : 'non fourni', 'navigator.hardwareConcurrency (cœurs logiques, pas physiques)');
  row('Mémoire déclarée', navigator.deviceMemory ? '≈ ' + navigator.deviceMemory + ' Go (arrondi)' : 'non fournie', 'navigator.deviceMemory : valeur arrondie, non précise');
  row('Navigateur', navigator.userAgent, 'navigator.userAgent');
  row('RAM totale du système', na, 'aucune API web');
  row('VRAM', na, 'aucune API web');
  if (!navigator.gpu) {
    row('WebGPU', 'absent dans cette page', 'navigator.gpu');
  } else {
    row('WebGPU', 'présent', 'navigator.gpu');
    try {
      const a = await navigator.gpu.requestAdapter();
      if (!a) row('Adaptateur', 'aucun', 'requestAdapter() : null (voir chrome://gpu)');
      else {
        const i = a.info || {};
        row('Fabricant', i.vendor || 'non fourni', 'adapter.info.vendor');
        row('Architecture', i.architecture || 'non fournie', 'adapter.info.architecture');
        row('Description', i.description || 'non fournie', 'adapter.info.description');
        row('Adaptateur logiciel', a.isFallbackAdapter === undefined ? 'non fourni' : a.isFallbackAdapter ? 'oui' : 'non', 'adapter.isFallbackAdapter');
        row('maxBufferSize', a.limits.maxBufferSize.toLocaleString('fr-BE') + ' o', 'limite, pas capacité : taille max d\'un tampon');
        row('maxStorageBufferBindingSize', a.limits.maxStorageBufferBindingSize.toLocaleString('fr-BE') + ' o', 'limite, pas capacité : taille max liée à un calcul');
      }
    } catch (e) { row('Adaptateur', 'erreur', String((e && e.message) || e)); }
  }
  popup('Matériel lu par le navigateur', '<p class="mini">Ce que la page peut lire. Une valeur absente est marquée, jamais remplacée par zéro.</p><table><tr><th>Grandeur</th><th>Valeur</th><th>Source</th></tr>' + rows.join('') + '</table>');
}
$('btnGpuHelp').onclick = e => { e.stopPropagation(); gpuHelp(); };
/* 1.6 : blocs GPU selon la largeur disponible (2 à 6). Les valeurs sont des exemples ; le nombre de blocs est illustratif. */
function fillGpuBlocks() {
  const box = document.getElementById('gpuBlocks'); if (!box) return;
  const k = Math.max(2, Math.min(6, Math.floor((box.clientWidth || 300) / 118)));
  let h = '';
  for (let i = 0; i < k; i++) {
    const last = k >= 3 && i === k - 1;
    const lab = last ? 'unité n' : ['unité 1', 'unité 2', 'unité 3', 'unité 4', 'unité 5', 'unité 6'][i];
    const a = 2 * i + 1, b = 2 * i + 2;
    const ins = last ? '<i>…</i><i>…</i>' : '<i>' + a + '</i><i>' + b + '</i>';
    const outs = last ? '<i>…</i><i>…</i>' : '<i>' + 2 * a + '</i><i>' + 2 * b + '</i>';
    h += '<div class="blk par"><b>' + lab + '</b><div class="cv">' + ins + '</div><div class="cv res">' + outs + '</div></div>';
  }
  box.innerHTML = h;
}
let gpuBlocksT = null;
window.addEventListener('resize', () => { clearTimeout(gpuBlocksT); gpuBlocksT = setTimeout(fillGpuBlocks, 120); });
fillGpuBlocks();

/* 2.4 : parcours réel d'un mot, en boucle (ordre des étapes, pas de durée mesurée) */
let schedStep = 0;
setInterval(() => { const sc = $('sched'); if (!sc || $('laneGpu').hidden || document.hidden) return; schedStep = schedStep % 6 + 1; sc.dataset.cur = schedStep; }, 1100);

$('modalClose').onclick = () => $('modal').close();

function openStorage() {
  const row = p => {
    const st = S.loaded === p.id ? 'EN RAM' : isComplete(p) ? 'complet' : isPresent(p) ? 'partiel · manque ' + missingFor(p).filter(n => !RUNTIME.includes(n)).join(', ') : 'absent';
    return '<tr><td><b>' + esc(p.name) + '</b>' + (p.verified ? '' : ' <span class="muted">⚠ non vérifié</span>') + '<br><span class="muted">' + esc(p.kind + (p.lang ? ' · ' + p.lang : '') + (p.note ? ' · ' + p.note : '')) + '</span></td><td>' + esc(st) + '</td><td>' + bytes(packBytes(p)) + '</td><td>' +
      (p.kind === 'LLM' ? '<button data-use="' + p.id + '" ' + (S.loaded || isBusy() ? 'disabled' : '') + '>' + (activeId === p.id ? '● actif' : 'Sélectionner') + '</button> ' : '') +
      (p.kind === 'Embedding' ? '<button data-enc-use="' + p.id + '" ' + (E.loaded || encBusy() ? 'disabled' : '') + '>' + (encActive === p.id ? '● encodeur actif' : 'Sélectionner') + '</button> ' : '') +
      '<button data-imp="' + p.id + '" ' + ((p.kind === 'Embedding' ? E.loaded || encBusy() : S.loaded || isBusy()) ? 'disabled' : '') + '>Importer</button> <button data-dl="' + p.id + '">Télécharger…</button></td></tr>';
  };
  popup('Stockage', '<p>Dossier : <b>' + esc(dest ? dest.name : 'aucun dossier autorisé') + '</b> · ' + bytes(totalBytes()) + ' de fichiers connus ' + T.obs + '. Capacité et type du volume : inconnus ' + T.nd + '.</p>' +
    '<p><button id="sDest" ' + (S.loaded || isBusy() ? 'disabled' : '') + '>▱ Choisir le dossier</button> <button id="sImp" ' + (S.loaded || isBusy() ? 'disabled' : '') + '>＋ Importer un dossier</button> ' +
    (S.loaded ? '<button id="sUnload" ' + (isBusy() ? 'disabled' : '') + '>⏏ Décharger ' + esc(packById(S.loaded).name) + '</button>' : '<button id="sLoad" ' + ($('btnLoad').disabled ? 'disabled' : '') + '>▶ Charger ' + esc(packById(activeId)?.name || '') + '</button>') + '</p>' +
    '<table><tr><th>Pack</th><th>État</th><th>Taille</th><th></th></tr>' + PACKS.map(row).join('') + '</table>' +
    '<p class="muted">Disposition attendue : runtime et SmolLM2 135M à la racine du dossier ; autres packs dans un sous-dossier nommé par leur identifiant (smol360, qwen05, minilm, e5small…). Un encodeur accepte <code>model_quantized.onnx</code> (INT8, catalogue) ou <code>model.onnx</code> (FP32) du même dépôt. Un fichier présent n\'est pas un modèle chargé ; le changement de modèle impose de décharger le précédent.</p>');
  $('sDest').onclick = () => { $('modal').close(); chooseDest(); };
  $('sImp').onclick = () => { importTarget = activeId || 'smol'; $('folderInput').click(); };
  if ($('sUnload')) $('sUnload').onclick = () => { $('modal').close(); unloadModel(); };
  if ($('sLoad')) $('sLoad').onclick = () => { $('modal').close(); loadModel(); };
  document.querySelectorAll('[data-use]').forEach(b => b.onclick = () => { activeId = b.dataset.use; renderAll(); openStorage(); });
  document.querySelectorAll('[data-enc-use]').forEach(b => b.onclick = () => { encActive = b.dataset.encUse; renderAll(); openStorage(); });
  document.querySelectorAll('[data-imp]').forEach(b => b.onclick = () => { importTarget = b.dataset.imp; $('folderInput').click(); });
  document.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => { selectedAcq = b.dataset.dl; $('modal').close(); switchView('acquire'); });
}
function tokTry() {
  if (!S.loaded) return '<h4>Essayer le tokenizer</h4><p class="muted">Charger un modèle pour tokeniser un texte libre.</p>';
  return '<h4>Essayer le tokenizer du modèle chargé ' + T.obs + '</h4><div class="tok-try"><input id="tokTryIn" value="Bonjour, comment ça marche ? Hello, how does it work?" aria-label="Texte à tokeniser"><button id="tokTryGo" ' + (S.phase !== 'ready' ? 'disabled title="Disponible hors génération"' : '') + '>Tokeniser</button></div><div id="tokTryOut" class="muted">Texte brut, sans gabarit ni token spécial ajouté. Comparer une phrase française et sa traduction anglaise.</div>' +
    '<p class="muted">Vocabulaire : ' + (S.arch ? fmt(S.arch.vocab, 0) + ' (config.json)' : '—') + (S.vocabTok != null ? ' · ' + fmt(S.vocabTok, 0) + ' entrées dans tokenizer.json' : '') + ' · tokens spéciaux : ' + (S.specialList.length ? S.specialList.map(([id, p]) => '<code>' + esc(p) + '</code>=' + id).join(', ') : '—') + '</p>';
}
function bindTokTry() { const b = $('tokTryGo'); if (!b) return; const go = () => { if (S.phase !== 'ready' || !worker) return; const t = $('tokTryIn').value; if (!t) return; $('tokTryOut').textContent = 'tokenisation…'; worker.postMessage({type: 'tokenize', text: t}); }; b.onclick = go; $('tokTryIn').onkeydown = e => { if (e.key === 'Enter') go(); }; }
function showTryTokens(d) {
  const o = $('tokTryOut'); if (!o) return;
  const chars = [...d.text].length, bytesN = new TextEncoder().encode(d.text).length;
  o.className = '';
  o.innerHTML = '<p>' + chars + ' caractères (' + bytesN + ' octets UTF-8) → <b>' + d.ids.length + ' tokens</b> · ' + fmt(chars / Math.max(1, d.ids.length), 2) + ' caractères par token · décodage des IDs = texte d\'origine : <b>' + (d.back === d.text ? 'oui' : 'non') + '</b></p><div class="toks">' +
    d.ids.map((id, i) => '<span class="chip ' + (d.special[i] ? 'sp' : 'ctx') + '" title="ID ' + id + '">' + esc(showPiece(d.pieces[i])) + '<small>' + id + '</small></span>').join('') + '</div>';
}
function openTokenizer() {
  if (!R || !R.promptIds.length) { popup('Tokenizer', '<p>Aucune tokenisation de prompt observée pour l\'instant. Lancer une génération : NEXUS affichera le texte réellement envoyé (avec le gabarit de conversation) et chaque token avec son ID.</p>' + tokTry() + learnTok()); bindTokTry(); return; }
  const toks = R.promptIds.map((id, i) => '<span class="chip ' + (R.promptSpecial[i] ? 'sp' : 'ctx') + '" title="ID ' + id + '">' + esc(showPiece(R.promptPieces[i])) + '<small>' + id + '</small></span>').join('');
  popup('Tokenizer · ce que le modèle reçoit vraiment', '<p>Votre texte : ' + R.prompt.length + ' caractères. Texte formaté par le <b>gabarit de conversation</b> du modèle ' + T.obs + ' :</p><pre>' + esc(R.templ || '—') + '</pre>' +
    '<p>' + R.promptIds.length + ' tokens transmis au moteur ' + T.obs + ' (lus dans le tenseur <code>input_ids</code> du premier passage). Encadrés en tirets : tokens spéciaux. ␣ = espace, ⏎ = retour à la ligne.</p><div class="toks">' + toks + '</div>' + tokTry() + learnTok());
  bindTokTry();
}
const learnTok = () => '<h4>À retenir</h4><ul><li>Un token n\'est pas un mot : c\'est une unité du vocabulaire appris (sous-mots BPE). Les mots fréquents tiennent en un token, les mots rares ou non anglais en plusieurs.</li><li>Le gabarit ajoute des balises (<code>&lt;|im_start|&gt;</code>…) et, pour SmolLM2, un message système implicite. Ces tokens comptent dans le contexte.</li><li>Seuls les IDs entrent dans le modèle ; le texte n\'existe plus à l\'intérieur.</li></ul>';
function openContext() {
  const a = S.arch;
  popup('Contexte et cache K/V', !R ? '<p>Aucune génération observée.</p>' :
    '<table><tr><th>Grandeur</th><th>Valeur</th><th>Nature</th></tr>' +
    '<tr><td>IDs du prompt (gabarit inclus)</td><td>' + R.promptIds.length + '</td><td>' + T.obs + '</td></tr>' +
    '<tr><td>IDs générés</td><td>' + R.outIds.length + '</td><td>' + T.obs + '</td></tr>' +
    '<tr><td>Contexte logique</td><td>' + (R.promptIds.length + R.outIds.length) + ' / ' + (S.limit || '?') + '</td><td>' + T.obs + ' (limite : config.json)</td></tr>' +
    '<tr><td>Positions présentes dans le cache K/V</td><td>' + (R.kvPositions ?? 0) + '</td><td>' + T.obs + '</td></tr></table>' +
    '<p>Le dernier ID choisi est dans le contexte mais pas encore dans le cache : il sera traité au passage suivant. C\'est pourquoi le cache a une position de moins que le contexte pendant la génération (et l\'ID final n\'y entre jamais).</p>' +
    '<h4>Tous les IDs</h4><div class="toks">' + R.promptIds.map((id, i) => '<span class="chip ' + (R.promptSpecial[i] ? 'sp' : 'ctx') + '">' + id + '</span>').join('') + R.outIds.map((id, i) => '<span class="chip gen" title="' + esc(showPiece(R.outPieces[i])) + '">' + id + '</span>').join('') + '</div>' +
    '<p class="muted">Historique de conversation : ' + (gen.history ? 'activé — les échanges précédents sont renvoyés comme texte dans le prompt ; c\'est la seule « mémoire » du modèle.' : 'désactivé — chaque demande est indépendante ; le modèle ne se souvient de rien.') + '</p>');
}
function openKV() {
  const a = S.arch; const T_ = R?.kvPositions || 0;
  const est32 = kvEstimate(T_, 4), est16 = kvEstimate(T_, 2);
  popup('Cache K/V', '<p>Pendant chaque passage, chaque couche calcule des clés (K) et des valeurs (V) pour les positions traitées. Le cache les conserve pour ne pas recalculer tout le contexte à chaque nouveau token : c\'est ce qui rend le decode rapide.</p>' +
    (R && R.kv ? '<h4>Observé ' + T.obs + '</h4><table><tr><td>Tenseurs</td><td>' + R.kv.layers + ' couches × (K, V) renvoyés par ONNX Runtime (<code>present.*</code>)</td></tr><tr><td>Forme d\'un tenseur</td><td>[' + R.kv.shape.join(', ') + '] = [batch, têtes K/V, positions, dimension]</td></tr><tr><td>Type</td><td>' + R.kv.dtype + '</td></tr><tr><td>Taille totale</td><td>' + bytes(R.kv.bytes) + ' (' + fmt(R.kv.bytes, 0) + ' octets)</td></tr></table>' : '<p>Rien d\'observé pour l\'instant (aucun passage).</p>') +
    (a ? '<h4>Formule ' + T.est + '</h4><p><code>M = 2 × B × L × Hkv × D × T × S</code> avec L=' + a.layers + ', Hkv=' + a.kvHeads + ' (num_key_value_heads), D=' + a.headDim + ', B=1, T=' + T_ + ' positions.</p><p>FP32 (S=4) : ' + bytes(est32) + ' · FP16 (S=2) : ' + bytes(est16) + '.' + (R && R.kv && est32 ? ' L\'observation (' + R.kv.dtype + ') ' + (Math.abs(R.kv.bytes - (R.kv.dtype === 'float16' ? est16 : est32)) < 1 ? 'coïncide avec la formule.' : 'diffère de la formule : architecture atypique ?') : '') + '</p>' : '') +
    (R && R.kvLog.length ? '<h4>Estimé et observé, passage par passage</h4><table><tr><th>pas</th><th>phase</th><th>T (positions)</th><th>observé ' + T.obs + '</th><th>formule ' + T.est + '</th><th>écart</th></tr>' + R.kvLog.slice(-12).map(k => '<tr><td>' + (k.i + 1) + '</td><td>' + k.phase + '</td><td>' + k.T + '</td><td>' + fmt(k.obs, 0) + '</td><td>' + (k.est == null ? '—' : fmt(k.est, 0)) + '</td><td>' + (k.est == null ? '—' : fmt(k.obs - k.est, 0)) + '</td></tr>').join('') + '</table><p>Pic du run : ' + bytes(R.kvPeak) + ' ' + T.obs + '. Emplacement des tenseurs : ' + (R.kv?.inWasm == null ? 'inconnu ' + T.nd : R.kv.inWasm ? 'dans la mémoire WASM ' + T.obs : '<b>tableaux JavaScript du worker, hors mémoire WASM</b> ' + T.obs + ' : ONNX Runtime Web recopie les sorties hors de sa mémoire, puis les recopie en entrée au passage suivant. Le cache n\'est donc pas « dans » la capacité WASM affichée.') + '</p>' : '') +
    '<h4>Cache estimé ≠ mémoire allouée</h4><p>La formule donne la taille <b>des données</b> du cache. La mémoire allouée (capacité WASM, heap JS) est une réservation globale : elle contient d\'autres choses (poids, buffers), peut contenir plusieurs copies, et ne rétrécit pas quand le cache est abandonné. On ne peut pas lire la part du cache dans la mémoire allouée.</p>' +
    '<p class="muted">Limites : la taille observée est celle des tenseurs logiques ; la réservation par l\'allocateur, les copies et la durée de conservation ne sont pas observées. La quantification Q4 concerne les poids, pas le cache. Après la fin, NEXUS affiche la dernière taille observée sans affirmer que la mémoire est libérée.</p>');
}
function openWeights() {
  const p = packById(S.loaded) || packById(activeId); const a = S.arch;
  popup('Poids du modèle', '<p>Fichier ONNX : <b>' + bytes(p ? p.urls.filter(([n]) => n.endsWith('.onnx')).reduce((s, [n]) => s + (fileOf(p, n)?.size || 0), 0) : 0) + '</b> ' + T.obs + ' (taille sur disque).</p>' +
    '<p>Les poids sont les nombres appris pendant l\'entraînement. Ils sont <b>lus</b> à chaque passage (embedding, projections Q/K/V/O, MLP, tête de sortie) et <b>ne changent jamais</b> pendant l\'inférence : utiliser le modèle ne l\'entraîne pas.</p>' +
    (a ? '<p>Architecture lue dans config.json ' + T.obs + ' : ' + a.layers + ' couches, dimension ' + a.hidden + ', ' + a.heads + ' têtes d\'attention dont ' + a.kvHeads + ' têtes K/V (GQA), MLP ' + a.inter + ', vocabulaire ' + fmt(a.vocab, 0) + ', ' + fmt(a.maxPos, 0) + ' positions' + (a.tie ? ', embedding et tête de sortie partagés' : '') + '.</p>' : '') +
    (S.params ? (() => { const P = S.params, tot = P.total, w = weightBytes(); const row = (n, v, use) => '<tr><td>' + n + '</td><td>' + fmt(v, 0) + '</td><td>' + fmt(100 * v / tot, 1) + ' %</td><td>' + use + '</td></tr>';
      return '<h4>Où sont utilisés les poids ' + T.est + '</h4><table><tr><th>Dépendance</th><th>Paramètres</th><th>Part</th><th>Lecture pendant un passage</th></tr>' +
        row('Embedding (table V × d)', P.emb, 'seulement les lignes des IDs traités (N au prefill, 1 en decode)' + (P.tie ? ' ; relue en entier par la tête de sortie' : '')) +
        row('Attention W_q, W_k, W_v, W_o', P.att, 'en entier, ' + P.L + ' couches, à chaque passage') +
        row('MLP (porte, montée, descente)', P.mlp, 'en entier, ' + P.L + ' couches, à chaque passage') +
        row('Normalisations', P.norm, 'en entier, à chaque passage') +
        (P.tie ? '<tr><td>Tête de sortie</td><td>0 (partagée)</td><td>—</td><td>réutilise la table d\'embedding : V × d valeurs lues à chaque passage</td></tr>' : row('Tête de sortie (V × d)', P.head, 'en entier, à chaque passage')) +
        '<tr><th>Total estimé</th><th>' + fmt(tot, 0) + '</th><th></th><th>' + (w ? '≈ ' + fmt(8 * w / tot, 2) + ' bits par paramètre dans le fichier (' + bytes(w) + ')' : '') + '</th></tr></table>' +
        '<p class="muted">Comptage calculé à partir de config.json pour une architecture de type Llama (attention groupée, MLP à porte), sans lire le fichier ONNX. Pour SmolLM2 135M, il doit donner 134 515 008. Un pack d\'architecture différente (comme le pack de test de la recette) peut s\'en écarter.</p>'; })() : '<p class="muted">Comptage des paramètres indisponible pour ce type de modèle.</p>') +
    '<p class="muted">La taille du fichier n\'est pas l\'occupation en RAM : ONNX Runtime peut dé-quantifier, copier ou réorganiser les données. La mémoire WASM observée englobe poids, cache et buffers sans détail.</p>');
}
function openSelection() {
  const last = R?.steps.at(-1);
  const hist = R ? R.steps.slice(-30).map(s => '<tr><td>' + (s.i + 1) + '</td><td>' + s.id + '</td><td>' + esc(showPiece(s.piece)) + '</td><td>' + (s.sel ? fmt(100 * s.sel.chosen.pRaw, 2) + ' %' : '—') + '</td><td>' + (s.sel ? fmt(100 * s.sel.chosen.pFinal, 2) + ' %' : '—') + '</td><td>' + (s.sel ? s.sel.chosen.rank + (s.sel.chosen.rankAdj !== s.sel.chosen.rank ? ' (' + s.sel.chosen.rankAdj + ' après pénalité/T)' : '') : '—') + '</td><td>' + (s.sel ? fmt(s.sel.entropy, 2) : '—') + '</td><td>' + (s.pass ? fmt(s.pass.ms, 0) : '—') + '</td><td>' + (s.sel && s.sel.draw && s.sel.draw.u != null ? s.sel.draw.u.toFixed(4) : '—') + '</td><td><button data-replay="' + s.i + '" ' + (isBusy() ? 'disabled' : '') + ' title="Relecture visuelle de ce pas">↻</button></td></tr>').join('') : '';
  popup('Sélection du prochain token', '<p>La tête de sortie donne un score (logit) à chacun des ' + (last?.sel ? fmt(last.sel.V, 0) : 'V') + ' tokens du vocabulaire. Les logits ne sont pas des probabilités : la fonction softmax les transforme en une distribution qui somme à 1. Puis une <b>règle de choix</b> désigne le prochain ID.</p>' +
    '<ol><li><b>Pénalité de répétition</b> (' + gen.penalty + ') : réduit le score des tokens déjà présents dans la séquence, prompt compris.</li><li><b>Température</b> (' + gen.temperature + ') : divise les logits ; &lt; 1 concentre, &gt; 1 aplatit.</li><li><b>Top-k</b> (' + (gen.top_k || 'désactivé') + ') : ne garde que les k plus probables.</li><li><b>Top-p</b> (' + gen.top_p + ') : garde le plus petit ensemble dont la probabilité cumulée atteint p.</li><li><b>Tirage</b> au hasard parmi les survivants, selon leur probabilité renormalisée. En mode greedy : le plus probable, sans hasard.</li></ol>' +
    '<p>Paramètres du run affiché : <b>' + esc(R?.gen ? genText(R.gen) : genText(gen)) + '</b>.</p>' +
    '<p>Mode actuel : <b>' + (gen.sample ? 'échantillonnage' : 'greedy') + '</b>. NEXUS exécute lui-même les étapes 1 à 5 sur les logits réels (Transformers.js 3.8.1 ignore top-p). Le tirage utilise un nombre u ∈ [0, 1[ calculé à partir de la graine et de l\'index du pas : on prend le premier candidat (par probabilité décroissante) dont la probabilité cumulée dépasse u. Barre fine : probabilité du modèle brut (T=1, sans pénalité). Barre épaisse : probabilité après filtres. Barré : exclu par les filtres.</p>' +
    (hist ? '<h4>Derniers pas ' + T.obs + '</h4><table><tr><th>pas</th><th>ID</th><th>token</th><th>p modèle</th><th>p après filtres</th><th>rang</th><th>entropie (bits)</th><th>passage (ms)</th><th>u</th><th></th></tr>' + hist + '</table>' : '') +
    '<p class="muted">Le hasard est reproductible : même graine, même prompt, mêmes paramètres → mêmes IDs (graine du run : ' + (R?.gen?.seed ?? '—') + '). Une probabilité élevée ne garantit pas l\'exactitude : le modèle prédit un texte plausible, il ne vérifie pas les faits.</p>');
  document.querySelectorAll('[data-replay]').forEach(b => b.onclick = () => replayStep(Number(b.dataset.replay)));
}
function openDecoder() {
  const rows = R ? R.steps.slice(-60).map(s => '<tr><td>' + (s.i + 1) + '</td><td>' + s.id + '</td><td>' + esc(showPiece(s.piece)) + '</td><td>' + (s.frag ? esc(showPiece(s.frag)) : '<span class="muted">' + (s.special ? 'spécial — rien' : 'rien (en attente)') + '</span>') + '</td></tr>').join('') : '';
  popup('Décodeur', '<p>Le décodeur convertit les IDs choisis en texte, avec le même vocabulaire que le tokenizer. NEXUS décode la séquence générée à chaque pas et affiche exactement le fragment ajouté par le nouvel ID ' + T.obs + '. Un ID peut ne produire aucun caractère (token spécial de fin, ou morceau d\'un caractère accentué codé sur plusieurs tokens) ; un autre peut en produire plusieurs.</p>' +
    (rows ? '<table><tr><th>pas</th><th>ID</th><th>token</th><th>fragment ajouté</th></tr>' + rows + '</table>' : '<p>Aucun ID généré.</p>') + '<p class="muted">Le décodeur ne nourrit ni le modèle ni le cache : seul l\'ID retourne dans le contexte.</p>');
}
function openStage(id) {
  const a = S.arch; const ps = R?.steps.at(-1)?.pass;
  const txt = {
    stIn: ['Entrée du passage', '<p>Le modèle traite des IDs, pas du texte. Au <b>prefill</b>, tout le prompt entre en un seul passage (calcul parallèle sur ' + (R?.prefill?.n ?? 'N') + ' positions). Ensuite, en <b>decode</b>, chaque passage ne reçoit qu\'un ID — le dernier choisi — et sa position ; le reste du contexte est déjà résumé dans le cache K/V.</p>' + (R?.prefill ? '<p>Prefill observé : ' + R.prefill.n + ' positions en ' + fmt(R.prefill.ms, 0) + ' ms ' + T.obs + '.</p>' : '')],
    stEmb: ['Embedding interne', '<p>L\'ID sert d\'index dans une table apprise de ' + (a ? fmt(a.vocab, 0) + ' lignes × ' + a.hidden + ' colonnes' : 'V lignes × d colonnes') + ' : on en extrait un vecteur. ' + T.ill + ' Les barres affichées montrent la forme d\'un vecteur, pas les valeurs réelles, que le runtime n\'expose pas.</p><p class="muted">À ne pas confondre avec un modèle d\'embedding documentaire (RAG, V0.5x), qui est un autre réseau.</p>'],
    stBlk: ['Blocs Transformer', '<p>' + (a ? a.layers : 'L') + ' blocs identiques en structure (poids différents), appliqués l\'un après l\'autre. Chacun : normalisation → <b>attention causale</b> (projections Q, K, V ; chaque position ne regarde que les positions précédentes) → ajout résiduel → normalisation → <b>MLP</b> (projections et non-linéarité) → ajout résiduel.</p>' + (a ? '<p>Ici ' + a.heads + ' têtes de requête partagent ' + a.kvHeads + ' têtes K/V (attention groupée, GQA), ce qui réduit le cache.</p>' : '') + '<p>' + T.ill + ' Le balayage des couches, le masque et la multiplication 3×3 sont des schémas synchronisés avec le début et la fin du passage réel ; les couches ne sont pas instrumentées une à une. Exemple vérifiable : W=[[2,−1,1],[0,2,−1],[1,1,0]], x=[1,2,3] → y=[3,1,3].</p>'],
    stHead: ['Tête de sortie', '<p>Le dernier vecteur est projeté sur le vocabulaire : un logit par token. ' + (ps ? 'Forme observée du tenseur : [' + (ps.logits || []).join(', ') + '] ' + T.obs + '. ' : '') + 'Au prefill, le modèle calcule des logits pour toutes les positions, mais seul le dernier sert à choisir le prochain token.</p>'],
  }[id];
  if (txt) popup(txt[0], txt[1]);
}
function memSpark(r) {
  const sm = r ? r.mem.samples.filter(x => x.wasm != null) : [];
  if (sm.length < 2) return '<p class="muted">Trace mémoire : aucun relevé de run pour l\'instant.</p>';
  const W = 560, H = 90, t1 = Math.max(1, sm.at(-1).t), mw = Math.max(...sm.map(x => x.wasm), 1), mk = Math.max(...sm.map(x => x.kv), 1);
  const line = (f, m, c, dash) => '<polyline fill="none" stroke="' + c + '" stroke-width="1.6" ' + (dash ? 'stroke-dasharray="4 3" ' : '') + 'points="' + sm.map(x => (6 + (W - 12) * x.t / t1).toFixed(1) + ',' + (H - 6 - (H - 24) * f(x) / m).toFixed(1)).join(' ') + '"/>';
  return '<h4>Trace du run n°' + r.no + ' ' + T.obs + '</h4><svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + line(x => x.wasm, mw, '#c6d7e2') + line(x => x.kv, mk, '#9af6ff', true) + '<text x="' + (W - 6) + '" y="11" text-anchor="end" fill="#86a6b6" font-size="10">' + fmt(t1 / 1000, 2) + ' s · ' + sm.length + ' relevés</text></svg>' +
    '<div class="legend"><span><i style="background:#c6d7e2"></i>capacité WASM allouée (haut = ' + bytes(mw) + ')</span><span><i style="background:#9af6ff"></i>cache K/V observé, tirets (haut = ' + bytes(mk) + ')</span><span>deux échelles distinctes : comparer les formes, pas les hauteurs</span></div>';
}
/* 4.57 : modèles spécialisés (MMS-TTS, Whisper, Florence-2), chacun dans son propre worker, distinct du worker LLM ci-dessus.
   Même partage que le reste de la fenêtre : alloué (OBS), delta au chargement (OBS), poids en RAM (EST), non disponible (N.D.). */
function specMemSection() {
  const sp = specLoadedList().filter(x => x.key);
  if (!sp.length) return '';
  const nd = 'non relevée', nat = (v, t) => v != null && v !== 0 ? t : T.nd;
  return '<h4>4 · Modèles spécialisés en mémoire</h4><p class="muted">Chaque modèle a son propre worker, séparé du worker LLM : ses octets ne sont pas dans la capacité WASM ci-dessus.</p>' +
    sp.map(x => '<table><tr><th colspan="4">' + esc(x.name) + ' · ' + esc(x.backend) + '</th></tr><tr><th>Grandeur</th><th>Valeur</th><th>Nature</th><th>Source et limite</th></tr>' +
      '<tr><td>Capacité WASM du worker</td><td>' + (x.wasm != null ? bytes(x.wasm) : nd) + '</td><td>' + nat(x.wasm, T.obs + ' alloué') + '</td><td>WebAssembly.Memory.buffer.byteLength, relevé au « ready » et à chaque résultat ; réservation, ne rétrécit pas</td></tr>' +
      '<tr><td>Ajoutée pendant le chargement</td><td>' + (x.delta != null ? bytes(x.delta) : nd) + '</td><td>' + nat(x.delta, T.obs + ' delta') + '</td><td>capacité après le chargement − avant ; inclut le runtime ONNX et la copie temporaire du modèle, donc plus grande que les poids</td></tr>' +
      '<tr><td>Poids en RAM</td><td>' + (x.est ? '≈ ' + bytes(x.est) : 'non estimable') + '</td><td>' + nat(x.est, T.est) + '</td><td>taille des fichiers .onnx (File.size), chargés en fp32 : 4 o par paramètre dans le fichier comme en mémoire</td></tr>' +
      '<tr><td>Fichiers téléchargés</td><td>' + (x.bytes ? bytes(x.bytes) : nd) + '</td><td>' + nat(x.bytes, T.obs) + '</td><td>File.size de tous les fichiers du pack (poids, config, tokenizer)</td></tr>' +
      '<tr><td>Activations, buffers, heap JS</td><td>indisponible</td><td>' + T.nd + '</td><td>non exposés par ONNX Runtime Web ; jamais remplacés par zéro</td></tr></table>').join('');
}
function openRamScale() {
  const m = memParts(), r = R;
  const kvEst = r && r.kvPositions ? kvEstimate(r.kvPositions, dtypeBytes(r.kv?.dtype)) : null;
  const scale = Math.max(S.wasm || 0, m.w + m.kv + m.ids, 1);
  const seg = (v, c, n) => v ? '<i style="width:' + (100 * v / scale) + '%;background:' + c + '" title="' + esc(n + ' · ' + bytes(v)) + '"></i>' : '';
  popup('Mémoire · alloué, observé, estimé',
    '<p>Trois questions différentes, à ne pas confondre : <b>combien le navigateur a réservé</b> (mémoire allouée), <b>quelles données on sait identifier</b> (poids, cache, IDs) et <b>ce qu\'on ne peut pas voir</b>.</p>' +
    (S.loaded ? '<div class="stack" title="Mémoire allouée">' + seg(S.wasm, '#c6d7e2', 'capacité WASM') + '</div><div class="stack" title="Données identifiées">' + seg(m.w, 'var(--purple)', 'poids (fichier)') + seg(m.kv, 'var(--kv)', 'K/V observé') + seg(m.ids, 'var(--amber)', 'IDs') + '</div>' +
      '<div class="legend"><span><i style="background:#c6d7e2"></i>alloué : capacité WASM ' + bytes(S.wasm) + '</span><span><i style="background:var(--purple)"></i>poids ' + bytes(m.w) + '</span><span><i style="background:var(--kv)"></i>K/V ' + bytes(m.kv) + '</span><span><i style="background:var(--amber)"></i>IDs ' + bytes(m.ids) + '</span><span>même échelle, non additionnées</span></div>' : '') +
    '<h4>1 · Mémoire allouée ' + T.obs + '</h4><table><tr><th>Grandeur</th><th>Valeur</th><th>Source</th></tr>' +
    '<tr><td>Capacité WASM du worker</td><td>' + bytes(S.wasm) + (S.wasmN ? ' (' + S.wasmN + ' mémoire' + (S.wasmN > 1 ? 's' : '') + ')' : '') + '</td><td>WebAssembly.Memory.buffer.byteLength</td></tr>' +
    '<tr><td>… à la fin du chargement</td><td>' + bytes(S.wasmLoad) + '</td><td>relevé au message « ready »</td></tr>' +
    (r && r.mem.start != null ? '<tr><td>… run n°' + r.no + ' : début → max relevé → fin</td><td>' + bytes(r.mem.start) + ' → ' + bytes(r.mem.peak) + ' → ' + (r.mem.end != null ? bytes(r.mem.end) : 'en cours') + '</td><td>relevés du worker</td></tr>' : '') +
    '<tr><td>Heap JS de la page</td><td>' + (S.heap == null ? 'indisponible ' + T.nd : bytes(S.heap)) + '</td><td>performance.memory (Chromium, non standard) ; n\'inclut pas le worker</td></tr>' +
    '<tr><td>Heap JS du worker</td><td>' + (S.wHeap == null ? 'indisponible ' + T.nd : bytes(S.wHeap)) + '</td><td>performance.memory dans le worker' + (S.wHeap == null ? ' : absent' : '') + '</td></tr>' +
    '<tr><td>Mesure détaillée par contexte</td><td>indisponible ' + T.nd + '</td><td>measureUserAgentSpecificMemory exige une page isolée (crossOriginIsolated' + (S.caps ? ' = ' + S.caps.coi : '') + '), impossible en file://</td></tr></table>' +
    '<p class="muted">La capacité WASM est une réservation : elle grandit par paliers et ne rétrécit jamais pendant la vie du worker. Une valeur stable après un run ne prouve ni une fuite ni une libération ; seul le déchargement (fin du worker) la rend au système.</p>' +
    '<h4>2 · Données identifiées</h4><table><tr><th>Grandeur</th><th>Valeur</th><th>Nature</th><th>Limite</th></tr>' +
    '<tr><td>Poids</td><td>' + bytes(m.w) + '</td><td>' + T.obs + '</td><td>taille du fichier ONNX, pas la représentation en RAM</td></tr>' +
    '<tr><td>Cache K/V observé</td><td>' + bytes(m.kv) + '</td><td>' + T.obs + '</td><td>tenseurs present.* du dernier passage' + (r && r.kv && r.kv.inWasm === false ? ' ; tableaux JS du worker, hors mémoire WASM' : '') + '</td></tr>' +
    '<tr><td>Cache K/V estimé</td><td>' + bytes(kvEst) + '</td><td>' + T.est + '</td><td>formule 2×B×L×Hkv×D×T×S (config.json)</td></tr>' +
    '<tr><td>IDs du contexte</td><td>' + bytes(m.ids) + '</td><td>' + T.est + '</td><td>' + m.ctxN + ' IDs × 8 octets (int64)</td></tr></table>' +
    '<h4>3 · Non disponible ' + T.nd + '</h4><p>Activations et buffers temporaires du runtime, occupation physique réelle, RAM totale et libre du système, mémoire des autres onglets. Aucune de ces valeurs n\'est remplacée par zéro ni déduite par soustraction.</p>' +
    specMemSection() +
    memSpark(r));
}
function openArch() {
  const a = S.arch; if (!a) return popup('Architecture', '<p>Aucun modèle chargé.</p>');
  const P = S.params, io = S.io;
  const kvPos32 = kvEstimate(1, 4), kvPos16 = kvEstimate(1, 2);
  const grp = list => { const kv = list.filter(n => /^(past_key_values|present)\./.test(n)); const other = list.filter(n => !kv.includes(n)); return other.map(n => '<code>' + esc(n) + '</code>').join(', ') + (kv.length ? ' + <b>' + kv.length + '</b> tenseurs de cache (<code>' + esc(kv[0]) + '</code> … <code>' + esc(kv.at(-1)) + '</code>)' : ''); };
  const raw = S.raw ? Object.entries(S.raw).filter(([k]) => !k.startsWith('_')) : [];
  const d = a.hidden, H = a.heads, K = a.kvHeads, D = a.headDim, I = a.inter, V = a.vocab;
  popup('Architecture · ' + esc(packById(S.loaded)?.name || ''),
    (a.note ? '<p class="muted">Note du pack : ' + esc(a.note) + '</p>' : '') +
    '<h4>Graphe ONNX réellement chargé ' + T.obs + '</h4>' + (io ? '<table><tr><td>Entrées</td><td>' + grp(io.inputs) + '</td></tr><tr><td>Sorties</td><td>' + grp(io.outputs) + '</td></tr></table><p>Le modèle ne garde rien entre deux appels : le cache entre par <code>past_key_values.*</code> et ressort, agrandi, par <code>present.*</code>. C\'est la bibliothèque qui le renvoie à chaque pas.</p>' : '<p class="muted">Noms d\'entrées et sorties non exposés par la session.</p>') +
    '<h4>Structure d\'un passage ' + T.est + '</h4><p class="muted">Déduite de config.json pour une architecture de type ' + esc(a.model_type) + ' (Llama : normalisation RMS, attention groupée, MLP à porte). Les formes sont celles des matrices, pas des valeurs lues.</p><ol>' +
    '<li><b>Embedding</b> : table ' + fmt(V, 0) + ' × ' + d + ' → un vecteur de ' + d + ' nombres par ID.</li>' +
    '<li><b>' + a.layers + ' blocs</b>, chacun : RMSNorm → attention (Q : ' + d + '→' + H + '×' + D + ' ; K et V : ' + d + '→' + K + '×' + D + ' ; sortie ' + H + '×' + D + '→' + d + ') → résiduel → RMSNorm → MLP (porte et montée ' + d + '→' + I + ', descente ' + I + '→' + d + ') → résiduel.</li>' +
    '<li><b>Normalisation finale</b> puis <b>tête</b> ' + d + ' → ' + fmt(V, 0) + (a.tie ? ' (matrice partagée avec l\'embedding)' : '') + '.</li></ol>' +
    '<h4>Grandeurs dérivées</h4><table><tr><th>Grandeur</th><th>Valeur</th><th>Nature</th><th>Calcul</th></tr>' +
    '<tr><td>Dimension par tête D</td><td>' + D + '</td><td>' + (a.headDimSrc === 'config' ? T.obs : T.est) + '</td><td>' + (a.headDimSrc === 'config' ? 'head_dim (config.json)' : 'hidden_size / num_attention_heads') + '</td></tr>' +
    '<tr><td>Têtes K/V (GQA)</td><td>' + K + ' pour ' + H + ' têtes de requête (1 pour ' + fmt(H / K, 2) + ')</td><td>' + (a.kvHeadsSrc === 'config' ? T.obs : T.est) + '</td><td>num_key_value_heads</td></tr>' +
    '<tr><td>Cache K/V par position</td><td>' + fmt(kvPos32, 0) + ' o en fp32 · ' + fmt(kvPos16, 0) + ' o en fp16</td><td>' + T.est + '</td><td>2 × L × Hkv × D × S = 2 × ' + a.layers + ' × ' + K + ' × ' + D + ' × S</td></tr>' +
    '<tr><td>Cache K/V à pleine fenêtre</td><td>' + bytes(kvEstimate(a.maxPos, 4)) + ' (fp32, ' + fmt(a.maxPos, 0) + ' positions)</td><td>' + T.est + '</td><td>même formule, T = max_position_embeddings</td></tr>' +
    '<tr><td>Économie due au GQA</td><td>cache ' + fmt(H / K, 2) + ' × plus petit qu\'avec ' + H + ' têtes K/V</td><td>' + T.est + '</td><td>H / Hkv</td></tr>' +
    (P ? '<tr><td>Paramètres</td><td>' + fmt(P.total, 0) + '</td><td>' + T.est + '</td><td>embedding + ' + a.layers + ' × (attention + MLP + normes) + tête</td></tr>' : '<tr><td>Paramètres</td><td>—</td><td>' + T.nd + '</td><td>type d\'architecture non pris en charge par l\'estimation</td></tr>') +
    '</table>' +
    (raw.length ? '<h4>config.json ' + T.obs + '</h4><table>' + raw.map(([k, v]) => '<tr><td><code>' + esc(k) + '</code></td><td>' + esc(String(v)) + '</td></tr>').join('') + '</table>' : ''));
}
function openContract() {
  popup('Contrat de mesure', '<p>Chaque valeur de NEXUS porte sa nature :</p><table>' +
    '<tr><td>' + T.obs + '</td><td><b>Observé</b> : mesuré ou lu tel quel (IDs, logits, probabilités, tenseurs K/V, durées des passages, tailles de fichiers, mémoire WASM).</td></tr>' +
    '<tr><td>' + T.est + '</td><td><b>Estimé</b> : calculé à partir d\'hypothèses écrites (formule du cache, octets des IDs).</td></tr>' +
    '<tr><td>' + T.ill + '</td><td><b>Illustratif</b> : schéma pédagogique synchronisé avec un événement réel, sans prétendre montrer l\'intérieur du runtime (vecteur d\'embedding, balayage des couches, matrice 3×3, masque d\'attention, paquets animés).</td></tr>' +
    '<tr><td>' + T.nd + '</td><td><b>Non disponible</b> : inaccessible depuis le navigateur (RAM système, charge CPU, températures, activations). Une valeur inconnue n\'est jamais affichée comme zéro.</td></tr></table>' +
    '<p>Les paquets animés partent à la réception d\'un événement réel du worker (lecture de fichier, tokenisation, début de passage, ID choisi, fragment décodé). Leur durée est fixe et ne représente pas un débit. À haut débit, ils sont agrégés ; les compteurs restent exacts.</p>');
}
function openLearn() {
  const a = S.arch;
  popup('Comprendre : du texte au texte', '<ol>' +
    '<li><b>Gabarit</b> — votre message est inséré dans un format de conversation appris par le modèle (balises de rôle, message système).</li>' +
    '<li><b>Tokenizer</b> — le texte devient une suite d\'IDs entiers (sous-mots).</li>' +
    '<li><b>Prefill</b> — tout le prompt passe dans le réseau en une fois ; chaque couche mémorise ses clés et valeurs dans le cache K/V.</li>' +
    '<li><b>Embedding</b> — chaque ID devient un vecteur de ' + (a ? a.hidden : 'd') + ' nombres.</li>' +
    '<li><b>Blocs</b> — ' + (a ? a.layers : 'L') + ' fois : attention causale (chaque position combine les informations des positions précédentes) puis MLP.</li>' +
    '<li><b>Logits</b> — le dernier vecteur donne un score à chaque token du vocabulaire.</li>' +
    '<li><b>Sélection</b> — softmax, filtres (pénalité, température, top-k, top-p) puis choix d\'un ID. C\'est ici qu\'intervient le hasard.</li>' +
    '<li><b>Boucle</b> — l\'ID choisi rejoint le contexte et repasse dans le réseau (decode), seul, grâce au cache. Arrêt : token de fin (EOS), limite ou demande.</li>' +
    '<li><b>Décodeur</b> — les IDs choisis redeviennent du texte, fragment par fragment.</li></ol>' +
    '<h4>Deux « embeddings » différents</h4><p>L\'<b>embedding interne</b> du LLM est une table : un ID → une ligne de ' + (a ? a.hidden : 'd') + ' nombres, à l\'entrée du réseau. L\'<b>embedding documentaire</b> (vue Embedding) est le résultat d\'un autre modèle, un encodeur : un texte entier → un seul vecteur, comparable par similarité cosinus. Les deux n\'ont ni les mêmes poids, ni le même tokenizer.</p>' +
    '<h4>Graine, arrêt et reprise</h4><p>Le « hasard » du tirage vient d\'une <b>graine</b> : avec la même graine, le même prompt et les mêmes paramètres, le modèle produit exactement les mêmes IDs. ■ Arrêter interrompt après le pas en cours sans décharger le modèle ; ⏵ Reprendre renvoie au modèle le prompt et les IDs déjà produits, qui sont relus d\'un coup (nouveau prefill), puis la génération continue.</p>' +
    '<h4>RAG (bouton « RAG »)</h4><p>Avant la génération, la question est encodée par l\'encodeur documentaire, comparée aux passages de l\'index, et les plus proches sont <b>recopiés dans le prompt</b>. Le modèle ne « consulte » rien : il lit un prompt plus long. Ses poids ne changent pas.</p>' +
    '<h4>Outils (bouton « Outils », vue Outils)</h4><p>Le modèle ne peut que <b>proposer</b> un appel, sous forme de texte. NEXUS le valide, applique la politique, exécute une fonction locale écrite dans NEXUS et renvoie le résultat au modèle dans un nouveau message. Aucun code écrit par le modèle n\'est exécuté.</p>' +
    '<h4>Circuits (vue Circuits)</h4><p>Un circuit assemble les composants (encodeur, recherche, prompt, LLM, outils) par des liens typés. NEXUS vérifie le circuit avant de l\'exécuter, n\'active que des composants opérationnels, borne les boucles, et enregistre une trace exportable et rejouable.</p>' +
    '<h4>Ce qui ne se passe pas</h4><ul><li>Les poids ne changent pas : le modèle n\'apprend rien en vous répondant.</li><li>Il n\'a pas de mémoire entre deux demandes, sauf si l\'historique est renvoyé (option ⚙).</li><li>Il ne consulte aucune source : il produit la suite la plus plausible selon son entraînement. Un petit modèle (135 M paramètres, surtout entraîné en anglais) se trompe souvent.</li></ul>' +
    '<h4>Références</h4><ul class="muted"><li>Vaswani et al., <i>Attention Is All You Need</i>, 2017 — arXiv:1706.03762</li><li>Sennrich et al., <i>Subword Units</i> (BPE), 2016 — arXiv:1508.07909</li><li>Ainslie et al., <i>GQA</i>, 2023 — arXiv:2305.13245</li><li>Holtzman et al., <i>Neural Text Degeneration</i> (top-p), 2020 — arXiv:1904.09751</li><li>Kwon et al., <i>PagedAttention</i>, 2023 — arXiv:2309.06180 (NEXUS ne l\'implémente pas)</li><li>Allal et al., <i>SmolLM2</i>, 2025 — arXiv:2502.02737</li><li>Hugging Face, Transformers.js et « Cache explanation » ; ONNX Runtime Web</li></ul><p class="muted">Liste de travail reprise du dossier de référence, non revérifiée en ligne pour cette version.</p>');
}
function openSettings() {
  const num = (id, label, v, min, max, step, help) => '<label>' + label + '<input id="' + id + '" type="number" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '"><small>' + help + '</small></label>';
  popup('Paramètres de génération', '<label>Langue / Language<select id="gLang" data-i18n-off="">' + I18N.options() + '</select><small>s\'applique tout de suite · aussi en bas à gauche de l\'écran (🌐) · ⇡ … pour importer un fichier de langue</small></label>' +
    '<p class="muted">Appliqués à la prochaine génération. Tous sont exécutés réellement et affichés dans la zone SÉLECTION.</p>' +
    '<label>Mode<select id="gMode"><option value="1" ' + (gen.sample ? 'selected' : '') + '>échantillonnage</option><option value="0" ' + (gen.sample ? '' : 'selected') + '>greedy</option></select><small>greedy : toujours le plus probable (déterministe)</small></label>' +
    num('gMax', 'Tokens max', gen.max, 1, 1024, 1, 'limite de génération (≠ fenêtre de contexte)') +
    num('gT', 'Température', gen.temperature, 0.05, 2, 0.05, 'SmolLM2 recommande 0,2') +
    num('gK', 'Top-k', gen.top_k, 0, 1000, 1, '0 = désactivé') +
    num('gP', 'Top-p', gen.top_p, 0.05, 1, 0.05, '1 = désactivé') +
    num('gR', 'Pénalité de répétition', gen.penalty, 1, 2, 0.05, '1 = aucune') +
    '<label>Graine du tirage<input id="gS" type="number" min="0" max="4294967295" step="1" placeholder="nouvelle à chaque run" value="' + (gen.seed ?? '') + '"><small>vide = graine nouvelle à chaque run (affichée sous la réponse). Même graine + même prompt + mêmes paramètres = mêmes IDs</small></label>' +
    (R && R.gen && R.gen.seed != null ? '<p><button id="gSeedLast">Reprendre la graine du run n°' + R.no + ' (' + R.gen.seed + ')</button></p>' : '') +
    '<label>Historique<select id="gH"><option value="0" ' + (gen.history ? '' : 'selected') + '>désactivé</option><option value="1" ' + (gen.history ? 'selected' : '') + '>renvoyer les échanges</option></select><small>montre que la « mémoire » n\'est que du texte renvoyé</small></label>' +
    '<label>Paquets animés<select id="gA"><option value="1" ' + (gen.anim ? 'selected' : '') + '>activés</option><option value="0" ' + (gen.anim ? '' : 'selected') + '>désactivés</option></select><small>sans effet sur les mesures</small></label>' +
    '<p><button id="gSave">Appliquer</button> <button id="gReset">Valeurs par défaut</button></p><p class="muted">Les paramètres sont figés au lancement de chaque run et affichés avec lui (sortie, ⌁ Mesures). ⏵ Reprendre utilise les réglages actuels et la graine du run repris.</p><p class="muted">Backend : ONNX Runtime WASM, CPU, ' + thrText() + '. Multithread : page isolée requise (crossOriginIsolated).</p>');
  $('gLang').onchange = () => I18N.set($('gLang').value);
  const clamp = (v, a, b, d) => { v = Number(v); return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
  $('gSave').onclick = () => {
    gen.sample = $('gMode').value === '1'; gen.max = Math.round(clamp($('gMax').value, 1, 1024, 128)); gen.temperature = clamp($('gT').value, 0.05, 2, 0.2);
    gen.top_k = Math.round(clamp($('gK').value, 0, 1000, 50)); gen.top_p = clamp($('gP').value, 0.05, 1, 0.9); gen.penalty = clamp($('gR').value, 1, 2, 1.1);
    const h = $('gH').value === '1'; if (h !== gen.history) S.history = []; gen.history = h; gen.anim = $('gA').value === '1';
    const sv = $('gS').value.trim(); gen.seed = sv === '' ? null : Math.round(clamp(sv, 0, 4294967295, 0)) >>> 0;
    saveGen(); $('modal').close(); log('Paramètres : ' + JSON.stringify(gen)); renderAll(); animState();
  };
  $('gReset').onclick = () => { gen = {...DEFAULT_GEN}; saveGen(); $('modal').close(); renderAll(); };
  if ($('gSeedLast')) $('gSeedLast').onclick = () => { $('gS').value = R.gen.seed; $('gMode').value = '1'; };
}
function decSpark(r) {
  const pts = r ? r.steps.filter(s => s.pass && s.pass.phase === 'decode').map(s => [s.pass.past, s.pass.ms]) : [];
  if (pts.length < 2) return '';
  const W = 560, H = 90, x0 = pts[0][0], x1 = Math.max(x0 + 1, pts.at(-1)[0]), mx = Math.max(...pts.map(p => p[1]), 0.001);
  return '<h4>Durée de chaque passage decode selon la longueur du cache ' + T.obs + '</h4><svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + pts.map(([x, y]) => '<circle r="1.8" fill="#b477ff" cx="' + (6 + (W - 12) * (x - x0) / (x1 - x0)).toFixed(1) + '" cy="' + (H - 6 - (H - 24) * y / mx).toFixed(1) + '"/>').join('') + '<text x="' + (W - 6) + '" y="11" text-anchor="end" fill="#86a6b6" font-size="10">max ' + fmt(mx, 1) + ' ms · positions en cache ' + x0 + ' → ' + x1 + '</text></svg>' +
    '<p class="muted">Chaque point est un passage réel. L\'attention relit tout le cache : sur un vrai modèle, le coût d\'un pas tend à croître avec la longueur du contexte ; les poids, eux, sont relus en entier à chaque pas quelle que soit la longueur.</p>';
}
function openTelemetry() {
  const r = R, sm = runSummary(r), tp = ttftParts(r), ms = x => x == null ? '—' : fmt(x, 1) + ' ms';
  const LM = S.loadMarks, lm = [['start', 'Worker démarré, lecture locale'], ['config', 'config.json lu'], ['wasm', 'binaire WASM validé'], ['js', 'runtime JS importé'], ['session', 'session ONNX créée (poids lus)']];
  let prev = 0; const loadRows = S.loadMs != null ? lm.filter(([k]) => LM[k] != null).map(([k, n]) => { const d = LM[k] - prev; prev = LM[k]; return '<tr><td>' + n + '</td><td>' + ms(LM[k]) + '</td><td>+' + ms(d) + '</td></tr>'; }).join('') + '<tr><td>Prêt (message reçu par la page)</td><td>' + ms(S.loadMs) + '</td><td>+' + ms(S.loadMs - prev) + '</td></tr>' : '';
  const st = (n, s) => '<tr><td>' + n + '</td><td>' + (s ? s.n : 0) + '</td><td>' + (s ? fmt(s.min, 1) : '—') + '</td><td>' + (s ? fmt(s.med, 1) : '—') + '</td><td>' + (s ? fmt(s.p90, 1) : '—') + '</td><td>' + (s ? fmt(s.max, 1) : '—') + '</td></tr>';
  const nat = {obs: T.obs, est: T.est, ill: T.ill, nd: T.nd};
  const rows = measures();
  popup('Mesures, provenance et performances',
    '<p>Chaque chronomètre a un point de départ écrit et une horloge : <b>page</b> (l\'interface), <b>worker</b> (là où le modèle calcule) ou les deux, alignées par <code>performance.timeOrigin</code> (précision de l\'ordre de la milliseconde). Les compteurs du run sont remis à zéro à chaque ▶ et gelés à la fin.</p>' +
    (r ? '<h4>Run n°' + r.no + ' · ' + esc(r.model) + ' · ' + (r.end || 'en cours') + '</h4>' : '<p>Aucun run pour l\'instant.</p>') +
    (tp ? '<p>Délai au premier ID : <b>' + ms(tp.total) + '</b> ' + T.obs + ', décomposé :</p><div class="stack">' + tp.parts.map(([n, v, , c]) => '<i style="width:' + Math.max(0, 100 * v / tp.total) + '%;background:' + c + '" title="' + esc(n + ' · ' + fmt(v, 1) + ' ms') + '"></i>').join('') + '</div>' +
      '<table><tr><th>Segment</th><th>Durée</th><th>Mesuré entre</th></tr>' + tp.parts.map(([n, v, src, c]) => '<tr><td><i style="display:inline-block;width:9px;height:9px;background:' + c + ';margin-right:5px"></i>' + n + '</td><td>' + ms(v) + '</td><td>' + src + '</td></tr>').join('') + '</table>' : '') +
    (sm && sm.fwd ? '<h4>Decode</h4><table><tr><th>Série (ms)</th><th>n</th><th>min</th><th>médiane</th><th>p90</th><th>max</th></tr>' + st('Passage forward() · worker', sm.fwd) + st('Intervalle entre IDs · page', sm.itl) + '</table>' +
      '<p>Débit decode moyen : <b>' + (sm.dec != null ? fmt(sm.dec, 2) + ' tok/s' : '—') + '</b> ' + T.obs + '. L\'écart entre l\'intervalle et le passage (médianes : ' + (sm.itl ? fmt(sm.itl.med - sm.fwd.med, 1) : '—') + ' ms) correspond au travail hors réseau de neurones : sélection sur ' + (S.arch ? fmt(S.arch.vocab, 0) : 'V') + ' logits, tirage, décodage, messages entre worker et page.</p>' : '') +
    decSpark(r) +
    (loadRows ? '<h4>Chargement de la session (horloge page + worker)</h4><table><tr><th>Étape</th><th>depuis Charger</th><th>durée</th></tr>' + loadRows + '</table>' : '') +
    (S.runs.length ? '<h4>Runs de cette page ' + T.obs + '</h4><table><tr><th>n°</th><th>modèle</th><th>prompt</th><th>générés</th><th>fin</th><th>TTFT</th><th>prefill</th><th>decode</th><th>K/V pic</th><th>WASM fin</th><th>paramètres</th></tr>' + S.runs.slice().reverse().map(x => '<tr><td>' + x.no + (x.resumeOf ? ' ⏵' + x.resumeOf : '') + '</td><td>' + esc(x.model.slice(0, 22)) + '</td><td>' + x.prompt + '</td><td>' + x.n + '</td><td>' + x.end + '</td><td>' + ms(x.ttft) + '</td><td>' + (x.pre != null ? fmt(x.pre, 0) + ' pos/s' : '—') + '</td><td>' + (x.dec != null ? fmt(x.dec, 2) + ' tok/s' : '—') + '</td><td>' + bytes(x.kvPeak) + '</td><td>' + bytes(x.wasmEnd) + '</td><td>' + esc(x.gen) + '</td></tr>').join('') + '</table><p class="muted">Pour comparer deux runs, garder le même modèle, le même prompt et les mêmes paramètres, et écarter le premier run après chargement (démarrage à froid). La vitesse ne dit rien de la justesse des réponses.</p>' : '') +
    '<h4>Toutes les valeurs et leur provenance</h4><table id="measTable"><tr><th>Groupe</th><th>Grandeur</th><th>Valeur</th><th>Nature</th><th>Source / méthode</th><th>Horloge</th></tr>' + rows.map(x => '<tr data-nat="' + x.nat + '"><td>' + esc(x.grp) + '</td><td>' + esc(x.name) + '</td><td>' + esc(x.v) + '</td><td>' + nat[x.nat] + '</td><td>' + esc(x.src) + '</td><td>' + esc(x.clock) + '</td></tr>').join('') + '</table>' +
    '<h4>Journal</h4><pre data-i18n>' + esc(logLines.join('\n')) + '</pre>');
}

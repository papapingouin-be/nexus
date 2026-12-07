/* =====================================================================
   1.0 — À PROPOS : guide, données et mémoire, traçabilité, limites connues
   Rien ici ne calcule de mesure nouvelle sur le modèle : on lit l'état réel de NEXUS et du navigateur.
   Chaque valeur d'environnement est marquée OBS (lue) ou N.D. (non exposée).
   ===================================================================== */
const HISTORY = [
  ['0.30', '107 912', '7a06d1dbd3ac33eb8e3b340191caf8fff23f549f26255f2abf8cefac4db46b40', 'socle technique file://, worker, chargement local'],
  ['0.31', '108 918', 'f54f1c12cb01b9432945f50cc768ce1468b3254bb0a7a3b034d2c2beda7f513f', 'téléchargement contrôlé par tailles exactes'],
  ['0.32', '126 117', 'ca50fbc9d615b4e65f32370440aaff6c0a687e5f379738761b6cc6e7c879d4a4', 'animations par événements réels, poids visibles'],
  ['0.33', '154 047', 'd73e965dce82d53e6caa68bebc7506d417c1b529e311f310dc43429a5cbf2643', 'mesures avec provenance, mémoire, inspecteurs'],
  ['0.50', '201 563', 'b8d68e95979373c77bd20aaa0e8015aa380996df8cd0bb6e762c9cb03128cfae', 'encodeur documentaire (MiniLM, E5)'],
  ['0.60', '244 498', '3eb60978e382bf5f7fe25ae512a3393249e81d7e1728b8ee0b73e776826be2ef', 'index local IndexedDB, export, import'],
  ['0.70', '264 128', '8ca3ba4f71757f98cd1cb65568f0ce4b8c7764e9837845e4c632923e3aefee55', 'RAG : top-k, budget exact, sources'],
  ['0.71', '275 447', 'a1d7fd0b069182b184283da4b0fab215362fb875dd4538f4cdff467f1357baf9', 'jalon 0.34 : graine, paramètres visibles, reprise exacte'],
  ['0.80', '311 718', 'cd1c4dcafc6472037f19ad937c2692939edc50114322d58e891767872b893310', 'outils locaux, schémas, autorisations'],
  ['0.90', '359 960', 'd6b5a5dbed6635543c7fbcd6cbf33ed6503bbe84f51d858a2d0e72baa42a1a47', 'circuits orchestrés, trace, relecture'],
  ['1.0', '376 703', '4609448a9d72e1d480b6818880dd7f324bdc0b3cc3b7378249115ec75db31ad8', 'recette globale, guide, données, traçabilité'],
  ['1.1', '456 564', '90660dbbdcf153f6cabb9d302e5432d40df618504e3a0edc6a182e90fa513c0a', 'exercices, calcul GPU (WebGPU), banc CPU/GPU'],
  ['1.2', '768 534', 'da34a6fab3e2dade0b1e3d16f90a576e3ea3d7372d2ef1be60c3bf37a75ac1e0', 'interface multilingue (français, anglais britannique)'],
];
const LS_KEYS = [
  ['nexus.gen', 'Paramètres de génération (⚙)', () => { gen = {...DEFAULT_GEN}; }],
  ['nexus.chunk', 'Découpage des documents (vue Embedding)', () => { chunkCfg = {...DEFAULT_CHUNK}; }],
  ['nexus.ragcols', 'Collections sélectionnées pour le RAG (Inférence)', () => { RSEL = new Set(); }],
  ['nexus.embcol', 'Collection de destination (Embedding)', () => { EMB_COL = X.cols[0]?.id || null; }],
  ['nexus.rag', 'Réglages RAG (top-k, seuil, budget, consigne)', () => { rag = {...DEFAULT_RAG}; }],
  ['nexus.tools', 'Outils : activation, limite, politiques', () => { toolCfg = JSON.parse(JSON.stringify(DEFAULT_TOOLCFG)); }],
  ['nexus.circuits', 'Circuits créés ou importés', () => { CIR.user = []; if (!allCircuits().some(c => c.id === CIR.sel)) CIR.sel = 'rag'; }],
  ['nexus.circuit', 'Circuit sélectionné', () => { CIR.sel = 'rag'; }],
  ['nexus.device', 'Backend de calcul préféré (CPU ou GPU)', () => { devPref = 'wasm'; }],
  ['nexus.threads', 'Threads CPU du moteur d\'inférence', () => { thrPref = hwCoreCount(); }],
  ['nexus.exercises', 'Exercices personnels (créés ou importés)', () => { EXS.user = []; if (!allEx().some(e => e.id === EXS.sel)) EXS.sel = BUILTIN_EX[0].id; }],
  ['nexus.exprogress', 'Exercices : progression, prédictions, réponses, derniers résultats', () => { EXS.prog = {}; EXS.out = {}; }],
  ['nexus.exercise', 'Exercice sélectionné', () => { EXS.sel = BUILTIN_EX[0].id; }],
  ['nexus.lang', 'Langue de l\'interface', () => { if (typeof I18N !== 'undefined') I18N.set('fr', false); }],
  ['nexus.langpack', 'Fichier de langue importé', () => { if (typeof I18N !== 'undefined') I18N.forget(); }],
];
const ABOUT = {tab: 'guide', env: null, armed: null};
const lsSize = k => { const v = localStorage.getItem(k); return v == null ? null : new Blob([k + v]).size; };
async function probeEnv() {
  const n = navigator, e = {
    protocol: location.protocol, userAgent: n.userAgent, cores: n.hardwareConcurrency ?? null, deviceMemory: n.deviceMemory ?? null,
    crossOriginIsolated: !!self.crossOriginIsolated, sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined', wasm: typeof WebAssembly === 'object',
    simd: null, webgpu: !!n.gpu, gpuAdapter: null, indexedDB: !!self.indexedDB, storage: null};
  try { e.simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { e.simd = null; }
  if (n.gpu) { try { const a = await Promise.race([n.gpu.requestAdapter(), new Promise(r => setTimeout(() => r('délai'), 1500))]); e.gpuAdapter = a === 'délai' ? 'pas de réponse en 1,5 s' : a ? 'adaptateur disponible' : 'aucun adaptateur'; } catch (x) { e.gpuAdapter = 'erreur : ' + (x.message || x); } }
  try { const s = await n.storage?.estimate?.(); e.storage = s ? {usage: s.usage, quota: s.quota} : null; } catch { e.storage = null; }
  return e;
}
function traceSheet() {
  return {format: 'nexus-traceability', version: 1, nexus: VERSION, created: new Date().toISOString(), history: HISTORY.map(([v, size, sha]) => ({version: v, bytes: Number(size.replace(/\s/g, '')), sha256: sha})),
    note: 'Un fichier ne peut pas contenir sa propre empreinte : celle de cette version figure dans son rapport de recette.',
    session: cirEnv(), environment: ABOUT.env, storage: LS_KEYS.map(([k]) => ({key: k, bytes: lsSize(k)})), index: {persist: X.persist, docs: X.docs.length, chunks: X.chunks.length}};
}
const yes = v => v == null ? '<span class="t nd">N.D.</span>' : v === true ? 'oui' : v === false ? 'non' : esc(v);
const tagO = '<span class="t obs">OBS</span>';
function aboutGuide() {
  const S_ = (t, steps, v) => '<div class="abScn"><b>' + t + '</b>' + (v ? ' <button class="abGo" data-go="' + v + '">Aller à la vue</button>' : '') + '<ol>' + steps.map(s => '<li>' + s + '</li>').join('') + '</ol></div>';
  return '<p>NEXUS montre ce qui se passe réellement dans un petit modèle de langage exécuté sur cette machine. Tout fonctionne hors ligne une fois les fichiers présents. Chaque valeur affichée porte son statut : <b>OBS</b> observée, <b>EST</b> estimée, <b>ILL</b> illustrative, <b>N.D.</b> indisponible.</p>' +
    S_('1. Charger un modèle', ['Vue Téléchargement : choisir un dossier, télécharger SmolLM2-135M (une seule fois) — ou vue Inférence : <i>Fichiers…</i> si vous les avez déjà.', 'Charger. La carte du modèle affiche son architecture réelle (couches, dimension, vocabulaire).'], 'acquire') +
    S_('2. Une génération, pas à pas', ['Vue Inférence : écrire une demande, ▶.', 'Suivre les paquets : gabarit → tokenizer → prefill → boucle de decode → décodeur.', '⌁ Mesures : TTFT découpé en segments, débit, mémoire. ■ arrête, ⏵ Reprendre continue exactement.', '⚙ : température, top-k, top-p, graine. Même graine + mêmes paramètres = même texte.'], 'infer') +
    S_('3. Du texte au vecteur', ['Vue Embedding : charger MiniLM ou E5, encoder deux phrases.', 'Comparer : IDs, vecteur de dimension réelle, similarité cosinus.'], 'embed') +
    S_('4. Un index local', ['Vue Documents : transformer des fichiers en texte (exemple : dossier <code>corpus-rag</code>). Vue Embedding, mode Production : choisir les textes et une collection.', 'Observer le découpage, l\'encodage de chaque passage, l\'enregistrement IndexedDB. Exporter, réimporter une collection.'], 'embed') +
    S_('5. RAG', ['Vue Inférence, ● RAG : poser une question du corpus, puis une question hors corpus.', 'Voir les passages classés, ceux retenus dans le budget exact, les sources. Comparer avec et sans RAG.'], 'infer') +
    S_('6. Outils', ['Vue Outils : essayer la calculatrice à la main, voir validation, autorisation, exécution.', '● Outils en Inférence : le modèle peut proposer un appel ; NEXUS l\'analyse, le valide et ne l\'exécute que si la politique le permet.'], 'tools') +
    S_('7. Circuits', ['Vue Circuits : choisir « RAG » ou « LLM + outils », vérifier, ▶.', 'Suivre les transferts typés, puis ↻ Rejouer la trace (aucun calcul). Exporter la trace.'], 'circuits') +
    S_('8. Exercices', ['Vue Exercices : choisir un exercice (rangés par module du cours), lire l\'objectif et la consigne.', 'Écrire sa consigne et sa prédiction, ▶ Lancer : le vrai moteur tourne avec les réglages imposés.', 'Comparer critère par critère au résultat attendu (MÉCANISME, MODÈLE ou MESURE). Exporter ses résultats.'], 'exercises') +
    S_('9. CPU ou GPU', ['Vue Inférence, STOCKAGE : choisir CPU ou GPU avant Charger. Sans WebGPU, NEXUS repasse sur CPU et le dit.', '⚖ GPU : banc de mesure (chauffe + 3 runs par backend), valeurs observées sur cette machine uniquement.'], 'infer');
}
function aboutData() {
  const rows = LS_KEYS.map(([k, d]) => { const s = lsSize(k); return '<tr><td><code>' + k + '</code></td><td>' + esc(d) + '</td><td class="num">' + (s == null ? '—' : bytes(s)) + ' ' + (s == null ? '' : tagO) + '</td><td>' + (s == null ? '' : '<button data-ls="' + k + '">Effacer</button>') + '</td></tr>'; }).join('');
  const st = X.estimate;
  const mem = [['LLM', S.loaded ? packById(S.loaded).name : null, S.loaded && !isBusy() ? '<button id="abUnLLM">⏏ Décharger</button>' : ''], ['Encodeur', E.loaded ? E.info?.name || 'chargé' : null, E.loaded && !encBusy() ? '<button id="abUnEnc">⏏ Décharger</button>' : '']];
  return '<h4>Mémoire de travail (cette page)</h4><table class="abT"><tr><th>Moteur</th><th>État</th><th></th></tr>' + mem.map(([a, b, c]) => '<tr><td>' + a + '</td><td>' + (b ? esc(b) + ' — chargé dans un worker' : 'non chargé') + '</td><td>' + c + '</td></tr>').join('') + '</table>' +
    '<p class="abNote">Décharger termine le worker : sa mémoire WASM est rendue au navigateur. Les fichiers de modèles ne sont jamais copiés par NEXUS dans le stockage du navigateur ; ils restent dans votre dossier.</p>' +
    '<h4>Stockage persistant du navigateur (origine file://)</h4><table class="abT"><tr><th>Clé</th><th>Contenu</th><th>Taille</th><th></th></tr>' + rows +
    '<tr><td><code>IndexedDB nexus-index</code></td><td>Index : ' + X.docs.length + ' document(s), ' + X.chunks.length + ' passage(s) avec vecteurs' + (X.persist ? '' : ' — persistance indisponible') + '</td><td class="num">' + (st ? bytes(st.usage) + ' ' + tagO : '<span class="t nd">N.D.</span>') + '</td><td>' + (X.chunks.length || X.docs.length ? '<button id="abIdx">Vider l\'index</button>' : '') + '</td></tr></table>' +
    '<p class="abNote">Taille IndexedDB : occupation totale de l\'origine selon <code>navigator.storage.estimate()</code>' + (st ? ' (quota ' + bytes(st.quota) + ')' : '') + '. Stockage persistant demandé : ' + yes(X.persisted) + '. Aucune donnée n\'est envoyée à l\'extérieur.</p>' +
    '<p><button id="abWipe" class="' + (ABOUT.armed === 'wipe' ? 'danger' : '') + '">' + (ABOUT.armed === 'wipe' ? 'Confirmer : tout effacer' : 'Tout effacer (réglages, circuits, index)') + '</button> <span id="abMsg" class="abNote"></span></p>';
}
function aboutTrace() {
  const e = ABOUT.env, env = cirEnv();
  const r = (k, v, t = tagO) => '<tr><td>' + k + '</td><td>' + v + '</td><td>' + (v.includes('N.D.') ? '' : t) + '</td></tr>';
  return '<h4>Cette version</h4><p>NEXUS <b>' + VERSION + '</b> · Transformers.js 3.8.1 · ONNX Runtime Web (WASM, CPU, ' + thrPlural(thrPref) + ' demandés pour le LLM, 1 si la page n\'est pas isolée ; ou WebGPU pour le LLM). Un fichier ne peut pas contenir sa propre empreinte : celle de ce fichier figure dans son rapport de recette (<code>rapport-nexus-v' + VERSION + '.md</code>).</p>' +
    '<h4>Versions précédentes (SHA-256 des fichiers livrés)</h4><table class="abT abH"><tr><th>Version</th><th>Octets</th><th>SHA-256</th><th>Apport</th></tr>' + HISTORY.map(([v, s, h, d]) => '<tr><td>' + v + '</td><td class="num">' + s + '</td><td><code title="' + h + '">' + h.slice(0, 16) + '…</code></td><td>' + esc(d) + '</td></tr>').join('') + '</table>' +
    '<h4>Session</h4><table class="abT">' + r('LLM', env.llm ? esc(env.llm.name) + ' · ' + env.llm.files.length + ' fichiers' : 'non chargé', '') + r('Encodeur', env.encoder ? esc(env.encoder.name + ' · ' + (env.encoder.weight || '')) + ' · SHA ' + esc((env.encoder.sig?.sha || '').slice(0, 12)) + '…' : 'non chargé', '') +
      r('Index', env.index.docs + ' doc., ' + env.index.chunks + ' passages' + (env.index.checksum ? ' · empreinte ' + esc(env.index.checksum) : ''), '') + r('Outils autorisés', esc(env.tools.enabled.join(', ') || 'aucun'), '') + r('Calcul du LLM', S.loaded ? devName(S.device?.used) + (S.device?.fallback ? ' (GPU demandé, repli : ' + esc(S.device.fallback) + ')' : '') : 'non chargé', '') + '</table>' +
    '<h4>Navigateur et matériel</h4>' + (e ? '<table class="abT">' + r('Protocole', esc(e.protocol)) + r('Cœurs logiques', yes(e.cores)) + r('Mémoire de l\'appareil (arrondie)', e.deviceMemory == null ? yes(null) : esc(e.deviceMemory + ' Go')) + r('WebAssembly / SIMD', yes(e.wasm) + ' / ' + yes(e.simd)) +
      r('Isolation cross-origin', yes(e.crossOriginIsolated) + (e.crossOriginIsolated ? '' : ' → threads WASM indisponibles en file://')) + r('WebGPU', yes(e.webgpu) + (e.webgpu ? ' · ' + esc(e.gpuAdapter || '') : '') + ' — ' + (S.device?.used === 'webgpu' ? 'utilisé par le LLM : ' + esc(adapterText(S.device.adapter)) : 'non utilisé par la session en cours')) +
      r('IndexedDB', yes(e.indexedDB)) + r('Navigateur', '<small>' + esc(e.userAgent) + '</small>') + '</table>' : '<p class="abNote">Lecture en cours…</p>') +
    '<p><button id="abSheet">⇣ Exporter la fiche de traçabilité (JSON)</button></p>';
}
const KNOWN_LIMITS = [
  ['Modèles validés', 'SmolLM2-135M-Instruct q4 est le modèle de référence. Les modèles plus grands (360M) et multilingues n\'ont pas été validés dans NEXUS.'],
  ['Calcul', 'CPU par défaut (ONNX Runtime WASM). LLM : autant de threads que de cœurs logiques par défaut (réglable à côté de CPU/GPU) ; en file:// la page n\'est pas isolée, ONNX Runtime revient donc à 1 thread. Encodeur : 1 thread. GPU (WebGPU) au choix pour le LLM seulement, avec repli CPU signalé. WebGPU testé uniquement sur un adaptateur logiciel (SwiftShader) avec un pack de test : aucun gain de vitesse n\'est établi, à mesurer sur votre machine (⚖ GPU). L\'encodeur reste sur CPU.'],
  ['Exercices', 'Les résultats attendus de type MODÈLE n\'ont pas été vérifiés avec SmolLM2 réel. Les critères ne jugent pas le sens d\'une réponse : seulement des faits observés (IDs, fin, tokens, sources, mesures).'],
  ['Mémoire', 'La mémoire WASM est observée ; le cache K/V est estimé (tenseurs JS du worker, hors mémoire WASM ; sur GPU, calculé depuis les dimensions) ; mémoire du GPU, activations et buffers internes : non exposés (N.D.).'],
  ['Qualité', 'Un modèle de 135 M de paramètres se trompe souvent, surtout en français. NEXUS montre le mécanisme, pas une réponse fiable.'],
  ['RAG', 'Le RAG ne supprime pas les hallucinations. Le budget de passages est exact pour le tokenizer du LLM, mais la pertinence dépend de l\'encodeur.'],
  ['Documents', 'Extraction : texte, Markdown, CSV, JSON, HTML. PDF et DOCX ne sont pas lus dans le navigateur : convertir en texte.'],
  ['Outils', 'SmolLM2-135M n\'est pas entraîné de façon fiable à l\'appel d\'outils : il propose rarement un appel valide. NEXUS le montre sans le corriger. Aucun code produit par le modèle n\'est exécuté.'],
  ['Circuits', 'Composants fixes (8 types). Pas d\'exécution parallèle : un seul LLM et un seul encodeur à la fois.'],
  ['Stockage', 'Le stockage du navigateur pour file:// dépend du navigateur : vérifié sous Chromium (Chrome), non testé ailleurs. Effacer les données du navigateur efface l\'index et les circuits : les exporter pour les conserver.'],
  ['Reproductibilité', 'Une même graine donne le même texte sur la même machine et la même version. Entre machines, des écarts infimes de calcul flottant restent possibles (non mesuré).'],
  ['Langues', 'Interface en français (référence) et en anglais britannique ; d\'autres langues par fichier nexus-lang. Ne sont jamais traduits : textes produits ou reçus par les modèles (consignes comprises, en anglais), saisies, documents, tokens, fichiers exportés (JSON) et valeurs mesurées (virgule décimale comprise). Les noms donnés par l\'utilisateur restent tels quels.'],
  ['Téléphone', 'Mise en page pour écran étroit (640 px et moins) : cadres empilés et repliables, menu ☰, barre d\'actions en bas. Vérifiée dans Chrome en émulation de téléphone (360 à 430 px), pas sur un vrai téléphone. Faire tourner un LLM dans un téléphone reste lourd (mémoire, batterie, chaleur).'],
  ['Recette', 'La recette automatique utilise des packs de test à poids aléatoires et MiniLM réel. SmolLM2 et E5 réels n\'ont pas pu être exécutés dans l\'environnement de recette : à valider sur votre machine.'],
];
const aboutLimits = () => '<table class="abT">' + KNOWN_LIMITS.map(([a, b]) => '<tr><td><b>' + a + '</b></td><td>' + esc(b) + '</td></tr>').join('') + '</table><p class="abNote">Le critère de réussite est de pouvoir utiliser et comprendre les mécanismes, pas le nombre de fonctionnalités.</p>';
function renderAbout() {
  if (typeof GB !== 'undefined' && GB.running) return;
  const T = [['guide', 'Guide'], ['data', 'Données et mémoire'], ['trace', 'Traçabilité'], ['limits', 'Limites connues']];
  popup('À propos de NEXUS ' + VERSION, '<div class="abTabs">' + T.map(([k, l]) => '<button data-ab="' + k + '" class="' + (ABOUT.tab === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div><div id="abBody">' +
    (ABOUT.tab === 'guide' ? aboutGuide() : ABOUT.tab === 'data' ? aboutData() : ABOUT.tab === 'trace' ? aboutTrace() : aboutLimits()) + '</div>');
  $('modalBody').classList.add('about');
  document.querySelectorAll('[data-ab]').forEach(b => b.onclick = () => { ABOUT.tab = b.dataset.ab; ABOUT.armed = null; renderAbout(); });
  document.querySelectorAll('.abGo').forEach(b => b.onclick = () => { $('modal').close(); switchView(b.dataset.go); });
  document.querySelectorAll('[data-ls]').forEach(b => b.onclick = () => { const k = b.dataset.ls, d = LS_KEYS.find(x => x[0] === k); localStorage.removeItem(k); d[2](); renderAll(); renderAbout(); $('abMsg').textContent = k + ' effacé ; valeurs par défaut rétablies.'; });
  if ($('abUnLLM')) $('abUnLLM').onclick = () => { unloadModel(); renderAbout(); };
  if ($('abUnEnc')) $('abUnEnc').onclick = () => { encUnload(); renderAbout(); };
  if ($('abIdx')) $('abIdx').onclick = async () => { await clearIndex(); renderAbout(); };
  if ($('abWipe')) $('abWipe').onclick = async () => {
    if (ABOUT.armed !== 'wipe') { ABOUT.armed = 'wipe'; renderAbout(); setTimeout(() => { if (ABOUT.armed === 'wipe') { ABOUT.armed = null; if ($('abWipe')) renderAbout(); } }, 6000); return; }
    ABOUT.armed = null; if (isBusy() || encBusy() || X.busy || CIR.running) { $('abMsg').textContent = 'Impossible : un calcul est en cours.'; return; }
    for (const [k, , reset] of LS_KEYS) { localStorage.removeItem(k); reset(); }
    await clearIndex(); renderAll(); renderAbout(); $('abMsg').textContent = 'Réglages, circuits et index effacés. Les fichiers de modèles de votre dossier ne sont pas touchés.';
  };
  if ($('abSheet')) $('abSheet').onclick = () => download('nexus-' + VERSION + '-tracabilite.json', traceSheet());
}
async function openAbout(tab) { if (tab) ABOUT.tab = tab; ABOUT.armed = null; renderAbout(); await idxEstimate(); ABOUT.env = await probeEnv(); if ($('modal').open && $('abBody')) renderAbout(); }

